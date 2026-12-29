#!/usr/bin/env python3
"""Build Flight World's bird calls and ambient loops from audio-sources.json.

  python3 experiments/flight/build-audio.py --download   # fetch missing raw files
  python3 experiments/flight/build-audio.py              # trim and encode clips
  Add --trail to either command for just the Llaviucu guan and jays.

Raw recordings go to dist/audio-sources/ (git-ignored). Clips and a manifest
with every credit go to data/audio/. Needs FFmpeg, NumPy and Pillow.
"""
import hashlib, json, subprocess, sys, time, urllib.request
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent
SOURCES = json.loads((ROOT / 'audio-sources.json').read_text())
RAW = ROOT / 'dist' / 'audio-sources'
QA = ROOT / 'dist' / 'audio-qa'
OUT = ROOT / 'data' / 'audio'
BIRD_RATE, AMBIENT_RATE = 32000, 32000
TRAIL_BIRDS = {'andean-guan': 'Andean Guan', 'turquoise-jay': 'Turquoise Jay'}

def trail_sources():
    return [s for s in SOURCES['birds'] if s['species'] in TRAIL_BIRDS]

def raw_path(item):
    suffix = Path(item['url'].split('?')[0]).suffix.lower() or '.bin'
    return RAW / f"{item['id']}{suffix}"

def download(trail_only=False):
    RAW.mkdir(parents=True, exist_ok=True)
    failed = []
    items = trail_sources() if trail_only else SOURCES['birds'] + SOURCES['ambient'] + SOURCES.get('frogs', []) + SOURCES.get('mammals', [])
    for item in items:
        target = raw_path(item)
        if target.exists() and target.stat().st_size:
            continue
        for attempt in range(4):
            try:
                request = urllib.request.Request(item['url'], headers={'User-Agent': 'cajas-expedition-audio-build/1.0'})
                with urllib.request.urlopen(request, timeout=90) as response:
                    data = response.read()
                break
            except Exception as error:  # Slow archive servers: wait and retry.
                print(f"{target.name}: attempt {attempt + 1} failed ({error})", flush=True)
                time.sleep(5 * (attempt + 1))
        else:
            failed.append(item['id'])
            continue
        target.write_bytes(data)
        print(f"{target.name:28} {len(data) / 1e6:6.2f} MB  {item.get('license')}", flush=True)
    if failed:
        sys.exit(f"Could not download: {', '.join(failed)}. Run --download again later.")


# Highpass per species: removes wind and handling rumble below each call.
HIGHPASS = {'caracara': 350, 'lapwing': 600, 'cinclodes': 1200, 'finch': 1500, 'metaltail': 1800,
            'teal': 450, 'grebe': 400, 'gull': 400}
# Lowpass per species: drops hiss above each call's range.
LOWPASS = {'caracara': 6500, 'lapwing': 7500, 'cinclodes': 10000, 'finch': 11000, 'metaltail': 14000,
           'teal': 7000, 'grebe': 4200, 'gull': 6500}
MAX_CLIP = {'song': 5.0, 'call': 2.2, 'flight': 2.2, 'alarm': 2.6, 'bout': 3.5}
CLIPS_PER_SOURCE = 5

def decode(path, rate, channels, filters=None):
    command = ['ffmpeg', '-v', 'error', '-i', str(path), '-ac', str(channels), '-ar', str(rate)]
    if filters:
        command += ['-af', filters]
    raw = subprocess.run(command + ['-f', 'f32le', '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, channels).copy()

def encode(samples, rate, path, bitrate):
    path.parent.mkdir(parents=True, exist_ok=True)
    channels = samples.shape[1]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(rate), '-ac', str(channels), '-i', '-',
                    '-c:a', 'libmp3lame', '-b:a', bitrate, '-ar', str(rate), str(path)],
                   input=np.ascontiguousarray(samples, dtype=np.float32).tobytes(), check=True, capture_output=True)

def envelope(mono, rate, frame=.01):
    n = int(rate * frame)
    frames = mono[:len(mono) // n * n].reshape(-1, n)
    rms = np.sqrt((frames ** 2).mean(axis=1) + 1e-12)
    kernel = np.ones(3) / 3
    return np.convolve(rms, kernel, mode='same'), frame

def find_calls(mono, rate, role, skip=(), threshold_db=10):
    """Bursts at least threshold_db (default 10 dB) above the recording's background, merged across
    short gaps, ranked by how far they stand out."""
    env, frame = envelope(mono, rate)
    floor = np.percentile(env, 25)
    threshold = max(floor * 10 ** (threshold_db / 20), env.max() * 10 ** (-32 / 20))
    loud = env > threshold
    for a, b in skip:
        loud[int(a / frame):int(b / frame)] = False
    gap = int({'song': .35, 'bout': .5}.get(role, .25) / frame)
    segments, start, quiet = [], None, 0
    for i, on in enumerate(loud):
        if on:
            if start is None:
                start = i
            quiet = 0
        elif start is not None:
            quiet += 1
            if quiet > gap:
                segments.append((start, i - quiet + 1)); start = None; quiet = 0
    if start is not None:
        segments.append((start, len(loud)))
    # Long runs (a chorus, a call train) are split into clips of at most
    # MAX_CLIP, each cut at the quietest moment near its end.
    longest, look = int(MAX_CLIP[role] / frame), int(.6 / frame)
    pieces = []
    for a, b in segments:
        while b - a > longest:
            window = env[a + longest - look:a + longest]
            cut_at = a + longest - look + int(np.argmin(window))
            pieces.append((a, cut_at))
            a = cut_at
        pieces.append((a, b))
    calls = []
    for a, b in pieces:
        if (b - a) * frame < .06:
            continue
        peak = env[a:b].max()
        calls.append({'start': a * frame, 'end': b * frame, 'snr': 20 * np.log10(peak / floor)})
    calls.sort(key=lambda c: -c['snr'])
    chosen = []
    for c in calls:
        if len(chosen) >= CLIPS_PER_SOURCE:
            break
        if all(c['end'] + .1 < o['start'] or c['start'] > o['end'] + .1 for o in chosen):
            chosen.append(c)
    return sorted(chosen, key=lambda c: c['start']), floor

def cut(mono, rate, start, end, pre=.06, post=.14, fades=(.015, .05)):
    a, b = max(0, int((start - pre) * rate)), min(len(mono), int((end + post) * rate))
    clip = mono[a:b].copy()
    fade_in, fade_out = (int(seconds * rate) for seconds in fades)
    clip[:fade_in] *= np.linspace(0, 1, fade_in)[:, None]
    clip[-fade_out:] *= np.linspace(1, 0, fade_out)[:, None]
    peak = np.abs(clip).max()
    return clip * (10 ** (-3 / 20) / peak if peak > 0 else 1)

def spectrogram_png(mono, rate, calls, path, title):
    """Spectrogram with the chosen calls boxed, for checking by eye."""
    from PIL import Image, ImageDraw
    n, hop = 1024, 256
    window = np.hanning(n)
    frames = np.lib.stride_tricks.sliding_window_view(mono[:, 0], n)[::hop] * window
    spec = 20 * np.log10(np.abs(np.fft.rfft(frames, axis=1)).T + 1e-9)
    spec = np.clip((spec - spec.max() + 70) / 70, 0, 1)[::-1]
    width = min(1600, spec.shape[1])
    image = Image.fromarray((spec * 255).astype(np.uint8)).resize((width, 260)).convert('RGB')
    draw = ImageDraw.Draw(image)
    seconds = len(mono) / rate
    for c in calls:
        x0, x1 = c['start'] / seconds * width, c['end'] / seconds * width
        draw.rectangle([x0, 2, x1, 257], outline=(255, 190, 40), width=2)
    for t in range(0, int(seconds) + 1, 5):
        x = t / seconds * width
        draw.line([x, 250, x, 259], fill=(120, 220, 255)); draw.text((x + 2, 238), f'{t}s', fill=(120, 220, 255))
    draw.text((6, 4), title, fill=(255, 255, 255))
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path)

def best_loop(stereo, rate, length, crossfade=2.0):
    """The steadiest stretch of a recording, made seamless by crossfading its
    tail into its head."""
    mono = stereo.mean(axis=1, keepdims=True)
    env, frame = envelope(mono, rate, .05)
    need = int((length + crossfade) / frame)
    margin = int(1 / frame)
    best, best_score = margin, np.inf
    for start in range(margin, max(margin + 1, len(env) - need - margin), 4):
        window = env[start:start + need]
        median = np.median(window)
        score = window.std() / (median + 1e-9) + 4 * max(0, window.max() / (median + 1e-9) - 2.5)
        if score < best_score:
            best, best_score = start, score
    a = int(best * frame * rate)
    total, overlap = int(length * rate), int(crossfade * rate)
    segment = stereo[a:a + total + overlap]
    if len(segment) < total + overlap:  # Short recording: loop what there is.
        total = len(segment) - overlap
    loop = segment[:total].copy()
    t = np.linspace(0, np.pi / 2, overlap)[:, None]
    loop[:overlap] = loop[:overlap] * np.sin(t) + segment[total:total + overlap] * np.cos(t)
    rms = np.sqrt((loop ** 2).mean())
    loop *= 10 ** (-20 / 20) / rms
    peak = np.abs(loop).max()
    if peak > .95:
        loop *= .95 / peak
    return loop, a / rate

AMBIENT_LENGTH = {'wind': 28, 'lake': 24, 'stream': 20, 'rain': 22}

def build_birds(manifest, items):
    for item in items:
        path = raw_path(item)
        species = item['species']
        hp = item.get('highpass') or HIGHPASS[species]
        lp = item.get('lowpass') or LOWPASS[species]
        if 'sha256' in item and hashlib.sha256(path.read_bytes()).hexdigest() != item['sha256']:
            raise ValueError(f"{item['id']}: source changed, check the licence and listen again before cutting")
        mono = decode(path, BIRD_RATE, 1, f'highpass=f={hp},highpass=f={hp},lowpass=f={lp},lowpass=f={lp}')
        if 'windows' in item:
            # Hand-picked boundaries include the quiet gaps and avoid the
            # next phrase or another species. Keep each phrase's own rhythm.
            calls = [{'start': start, 'end': end} for start, end in item['windows']]
            if not calls or not all(0 <= c['start'] < c['end'] <= len(mono) / BIRD_RATE for c in calls):
                raise ValueError(f"{item['id']}: invalid trim interval")
        else:
            role_for_search = 'song' if 'song' in item['roles'] else item['roles'][0]
            calls, _ = find_calls(mono[:, 0], BIRD_RATE, role_for_search, item.get('skip', ()), item.get('threshold_db', 10))
        spectrogram_png(mono, BIRD_RATE, calls, QA / f"{item['id']}.png", f"{item['id']} {species} {item['type']}")
        files = []
        for i, c in enumerate(calls):
            if 'windows' in item:
                # Longer ramps on the jays keep the recording's background
                # from switching in and out around a single whistled note.
                fades = (.075, .115) if species == 'turquoise-jay' else (.048, .069)
                clip = cut(mono, BIRD_RATE, c['start'], c['end'], 0, 0, fades)
            else:
                clip = cut(mono, BIRD_RATE, c['start'], c['end'])
            name = f"birds/{species}-{item['id'].lower()}-{i + 1}.mp3"
            encode(clip, BIRD_RATE, OUT / name, '64k')
            files.append({'file': name, 'duration': round(len(clip) / BIRD_RATE, 2), 'source': item['id']})
            if 'gain' in item:
                files[-1]['gain'] = item['gain']
        for role in item['roles']:
            manifest['birds'].setdefault(species, {}).setdefault(role, []).extend(files)
        manifest['credits'].append({'id': item['id'], 'title': f"{item['id']} · {item['type']}", 'author': item['recordist'],
            'license': item['license'], 'page': item['page'], 'use': TRAIL_BIRDS.get(species, species), 'where': item['locality'], 'clips': len(files)})
        if 'licenseUrl' in item:
            manifest['credits'][-1].update(licenseUrl=item['licenseUrl'], edits='Trimmed, filtered, faded and levelled')
        spans = ', '.join(f"{c['start']:.1f}-{c['end']:.1f}s" for c in calls)
        print(f"{item['id']:10} {species:10} {len(files)} clips  {spans}")

def build_trail():
    # Reuse the shipped ambience and older clips without downloading or
    # re-encoding them. Preserve the order of a complete build.
    path = OUT / 'manifest.json'
    manifest = json.loads(path.read_text())
    for key in TRAIL_BIRDS:
        manifest['birds'].pop(key, None)
    manifest['credits'] = [c for c in manifest['credits'] if c['use'] not in TRAIL_BIRDS.values()]
    build_birds(manifest, trail_sources())
    order = {s['id']: i for i, s in enumerate(SOURCES['birds'])}
    manifest['credits'].sort(key=lambda c: order.get(c['id'], len(order)))
    path.write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + '\n')

def build():
    # Locally mixed effects ship with the game and need no remote source.
    manifest = {'originals': SOURCES['originals'], 'birds': {}, 'ambient': {}, 'credits': []}
    build_birds(manifest, SOURCES['birds'])
    for item in SOURCES['ambient']:
        path, layer = raw_path(item), item['layer']
        stereo = decode(path, AMBIENT_RATE, 2)
        if layer == 'thunder':
            mono = stereo.mean(axis=1, keepdims=True)
            env, frame = envelope(mono, AMBIENT_RATE)
            on = np.where(env > env.max() * .02)[0]
            clip = cut(mono, AMBIENT_RATE, on[0] * frame, on[-1] * frame, .05, .4)
            name, bitrate = f"ambient/{item['id']}.mp3", '64k'
            window = [{'start': on[0] * frame, 'end': on[-1] * frame}]
        else:
            clip, start = best_loop(stereo, AMBIENT_RATE, AMBIENT_LENGTH[layer])
            window = [{'start': start, 'end': start + len(clip) / AMBIENT_RATE}]
            name, bitrate = f"ambient/{item['id']}.mp3", '80k'
        encode(clip, AMBIENT_RATE, OUT / name, bitrate)
        spectrogram_png(stereo.mean(axis=1, keepdims=True), AMBIENT_RATE, window, QA / f"{item['id']}.png", f"{item['id']} {item['title']}")
        manifest['ambient'].setdefault(layer, []).append({'file': name, 'duration': round(len(clip) / AMBIENT_RATE, 2), 'source': item['id']})
        manifest['credits'].append({'id': item['id'], 'title': item['title'], 'author': item['author'], 'license': item['license'],
            'page': item['page'], 'use': f'{layer} ambience'})
        print(f"{item['id']:14} {layer:8} {len(clip) / AMBIENT_RATE:5.1f} s")
    # Frogs: bouts of calls, each recording band-limited to its caller.
    for item in SOURCES.get('frogs', []):
        species, hp, lp = item['species'], item['highpass'], item['lowpass']
        mono = decode(raw_path(item), BIRD_RATE, 1, f'highpass=f={hp},highpass=f={hp},lowpass=f={lp},lowpass=f={lp}')
        calls, _ = find_calls(mono[:, 0], BIRD_RATE, 'bout', item.get('skip', ()), item.get('threshold_db', 10))
        spectrogram_png(mono, BIRD_RATE, calls, QA / f"{item['id']}.png", f"{item['id']} {item['latin']}")
        for i, c in enumerate(calls):
            clip = cut(mono, BIRD_RATE, c['start'], c['end'], .05, .25)
            name = f"frogs/{species}-{item['id']}-{i + 1}.mp3"
            encode(clip, BIRD_RATE, OUT / name, '48k')
            manifest.setdefault('frogs', {}).setdefault(species, []).append({'file': name, 'duration': round(len(clip) / BIRD_RATE, 2), 'source': item['id']})
        manifest['credits'].append({'id': item['id'], 'title': f"{item['latin']} · iNaturalist {item['id'][5:]}", 'author': item['recordist'],
            'license': item['license'], 'page': item['page'], 'use': f"frog chorus ({item['latin']})", 'where': item['locality'], 'clips': len(calls)})
        spans = ', '.join(f"{c['start']:.1f}-{c['end']:.1f}s" for c in calls)
        print(f"{item['id']:15} {species:12} {len(calls)} clips  {spans}")
    for item in SOURCES.get('mammals', []):
        path = raw_path(item)
        if hashlib.sha256(path.read_bytes()).hexdigest() != item['sha256']:
            raise ValueError(f"{item['id']}: check licence and source before cutting")
        hp, lp = item['highpass'], item['lowpass']
        mono = decode(path, BIRD_RATE, 1, f'highpass=f={hp},highpass=f={hp},lowpass=f={lp},lowpass=f={lp}')
        (start, end), = item['windows']
        clip = cut(mono, BIRD_RATE, start, end, 0, 0, item['fades'])
        name = f"llaviucu/{item['species']}.mp3"
        encode(clip, BIRD_RATE, OUT / name, '64k')
        manifest.setdefault('mammals', {})[item['species']] = {'call': [{'file': name,
            'duration': round(len(clip) / BIRD_RATE, 2), 'source': item['id'], 'gain': item['gain']}]}
        manifest['credits'].append({'id': item['id'], 'title': 'Culpeo · iNaturalist sound 869200',
            'author': item['recordist'], 'license': item['license'], 'licenseUrl': item['licenseUrl'],
            'page': item['page'], 'use': f"Culpeo ({item['latin']})", 'where': item['locality'], 'clips': 1,
            'edits': 'Trimmed, filtered, faded, levelled and encoded as a mono MP3.'})
    (OUT / 'manifest.json').write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + '\n')
    total = sum(f.stat().st_size for f in OUT.rglob('*.mp3'))
    print(f"\n{sum(1 for _ in OUT.rglob('*.mp3'))} clips, {total / 1e6:.2f} MB in {OUT.relative_to(ROOT)}")

if __name__ == '__main__':
    if '--download' in sys.argv:
        download('--trail' in sys.argv)
    elif '--trail' in sys.argv:
        build_trail()
    else:
        build()
