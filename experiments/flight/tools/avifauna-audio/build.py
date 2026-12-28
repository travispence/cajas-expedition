"""Check the shipped MP3s, or reconstruct them from the licensed originals.

No network requests. Use Python 3.9+, NumPy, SciPy and soundfile >= 0.13
with MP3 support. See docs/gameplay/birds/recordings.md for the source ledger.
"""

import argparse
import hashlib
import json
import math
import re
from collections import defaultdict
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, resample_poly, sosfilt


ROOT = Path(__file__).resolve().parents[2] / "data/audio/avifauna"
RATE = 32000


def sustained(samples):
    """Strongest 50 ms of sound, so pure whistles don't dominate the mix."""
    block = RATE // 20
    frames = samples[:len(samples) // block * block].reshape(-1, block)
    return np.sqrt(np.max(np.mean(frames ** 2, axis=1)))


def prepare(path, source):
    if hashlib.sha256(path.read_bytes()).hexdigest() != source["sha256"]:
        raise ValueError(f"{path}: original changed, verify the license and cuts again")
    samples, original_rate = sf.read(path, dtype="float32", always_2d=True)
    gcd = math.gcd(RATE, original_rate)
    mono = resample_poly(samples.mean(axis=1), RATE // gcd, original_rate // gcd)
    high = butter(2, source["highpass"], btype="highpass", fs=RATE, output="sos")
    low = butter(2, source.get("lowpass", 13500), btype="lowpass", fs=RATE, output="sos")
    return sosfilt(np.vstack((high, high, low)), mono).astype(np.float32)


def excerpt(samples, clip):
    start = round(clip["start"] * RATE)
    length = round(clip["duration"] * RATE)
    cut = samples[start:start + length].copy()
    if length < 3200 or len(cut) != length:
        raise ValueError(f"Bad time selection for {clip['file']}")
    cut[:800] *= np.linspace(0, 1, 800)
    cut[-2240:] *= np.linspace(1, 0, 2240)
    peak = np.max(np.abs(cut))
    if not peak > 0:
        raise ValueError(f"Silent cut in {clip['file']}")
    return cut * min(.59 / peak, .195 / sustained(cut))


def validate_mp3(path, clip):
    data, rate = sf.read(path, dtype="float32")
    if rate != RATE or data.ndim != 1 or abs(len(data) / rate - clip["duration"]) > .01:
        raise ValueError(f"{path}: expected a {clip['duration']} s mono track at {RATE} Hz")
    peak = np.abs(data).max()
    if not .08 < peak < .99 or not np.all(np.isfinite(data)):
        raise ValueError(f"{path}: silent or clipped, peak {peak}")
    if sustained(data) > .25:
        raise ValueError(f"{path}: excessive sustained level")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--originals", type=Path, help="Directory of XC123.mp3 originals")
    parser.add_argument("--output", type=Path, help="Destination for rebuilt MP3s")
    args = parser.parse_args()
    if bool(args.originals) != bool(args.output):
        parser.error("Use --originals and --output together, or neither to just check")
    dest = args.output or ROOT
    catalog = json.loads((ROOT / "catalog.json").read_text(encoding="utf-8"))
    cuts = defaultdict(list)
    for row, roles in catalog["birds"].items():
        for clips in roles.values():
            for clip in clips:
                source = clip["source"]
                prefix = f"avifauna/{row}-{source.lower()}-"
                if not re.fullmatch(r"XC\d+", source) or not re.fullmatch(
                    re.escape(prefix) + r"\d+\.mp3", clip["file"]
                ):
                    raise ValueError(f"Unexpected file or ID in {clip}")
                cuts[source].append(clip)
    for source in catalog["credits"]:
        code = source["id"]
        if not re.fullmatch(r"CC BY(-NC)?(-SA)? [234]\.0", source["license"]):
            raise ValueError(f"{code}: review permissions before editing")
        clips = cuts.pop(code)
        if len(clips) != source["clips"]:
            raise ValueError(f"{code}: clip count disagrees with credits")
        if args.output:
            data = prepare(args.originals / f"{code}.mp3", source)
            dest.mkdir(parents=True, exist_ok=True)
        for clip in clips:
            path = dest / Path(clip["file"]).name
            if args.output:
                sf.write(path, excerpt(data, clip), RATE, compression_level=.79,
                         bitrate_mode="CONSTANT", format="MP3")
            validate_mp3(path, clip)
    if cuts:
        raise ValueError(f"Uncredited recordings: {list(cuts)}")
    print(f"Checked audio for {len(catalog['birds'])} birds from {len(catalog['credits'])} sources")


if __name__ == "__main__":
    main()
