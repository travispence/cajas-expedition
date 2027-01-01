// What the player is hearing, shown beside the view: a direction, a rough
// distance and a name if they have earned it. A voice stays unidentified
// until its owner is photographed, exactly like the field journal.
import { species } from './nature-guide.js';

export const CHIP_LIMIT = 3;
const LINGER = 2.4, SHORTEST = 3.6;
const roles = { song: 'Song', call: 'Call', alarm: 'Alarm call', flight: 'Flight call', rattle: 'Rattle', contact: 'Contact call' };
const frogs = { pristimantis: 'Rain frog', gastrotheca: 'Cuenca marsupial frog', hyloxalus: 'Cajas rocket frog' };
const ambient = { rain: 'Rain', drip: 'Dripping water', hail: 'Hail', stream: 'Running water', lake: 'Lake water', wind: 'Strong wind' };
// Sounds of the same animal share a chip. Its voice says more than its wings.
const weight = { bird: 5, mammal: 5, frog: 4, thunder: 4, wings: 2, hum: 3, splash: 2, ambient: 1 };
const rest = { ambient: 90, thunder: 0 };

export function soundName(event, { recorded = () => false, heard = () => false, frogNamed = () => false } = {}) {
  const { kind, id, role } = event;
  if (kind==='mammal') {
    const known=recorded(id);
    return {title:known?species.get(id)?.name:'Unidentified mammal',what:'Bark',state:known?'known':'unknown',icon:'mammal'};
  }
  if (kind === 'thunder') return { title: 'Thunder', what: '', state: 'ambient', icon: 'storm' };
  if (kind === 'ambient') return { title: ambient[id] ?? 'Unknown sound', what: '', state: 'ambient', icon: id === 'wind' ? 'wind' : 'water' };
  if (kind === 'frog') {
    const known = frogNamed(id);
    return { title: known && frogs[id] || 'Unidentified frog', what: 'Call', state: known ? 'known' : 'unknown', icon: 'frog' };
  }
  const what = kind === 'wings' ? 'Wingbeats' : kind === 'hum' ? 'Humming wings' : kind === 'splash' ? 'Splash' : roles[role] ?? 'Call';
  // A placed bird was chosen by name, so there is nothing left to guess.
  const known = recorded(id) || event.placed;
  return { title: known && species.get(id)?.name || 'Unidentified bird', what,
    state: known ? 'known' : heard(id) ? 'heard' : 'unknown', icon: 'bird' };
}

// Relative to the way the camera looks: 0 is ahead, positive to the right.
export function soundBearing(source, eye, forward) {
  const dx = source.x - eye.x, dz = source.z - eye.z, dy = (source.y ?? eye.y) - eye.y;
  const flat = Math.hypot(dx, dz);
  let angle = Math.atan2(dx, -dz) - Math.atan2(forward.x, -forward.z);
  angle = Math.atan2(Math.sin(angle), Math.cos(angle));
  return { angle, distance: Math.hypot(flat, dy), overhead: dy > 4 && dy > flat * 1.4 };
}
export function sideName(angle) {
  const a = Math.abs(angle), side = angle < 0 ? 'left' : 'right';
  return a < .4 ? 'ahead' : a < 1.15 ? 'ahead to the ' + side : a < 2 ? 'to the ' + side : a < 2.75 ? 'behind to the ' + side : 'behind you';
}
export function distanceName(metres) {
  if (!Number.isFinite(metres)) return '';
  if (metres >= 1000) return (metres / 1000).toFixed(metres < 9500 ? 1 : 0) + ' km';
  return metres < 8 ? 'Close by' : Math.round(metres / 5) * 5 + ' m';
}

// Keep the few sounds worth reading. Repeats refresh the chip they started.
export function createSoundFeed(options = {}) {
  const chips = [], last = new Map();
  const rank = chip => weight[chip.kind] + (chip.fresh ? 3 : 0) + (chip.state === 'known' ? -.5 : 0);
  function hear(event, now) {
    const quiet = rest[event.kind];
    const key = event.kind === 'ambient' || event.kind === 'thunder' || event.kind === 'frog' || event.kind==='mammal'
      ? event.kind + ':' + (event.id ?? '') : 'bird:' + event.id;
    if (quiet && now - (last.get(key) ?? -Infinity) < quiet) return null;
    const duration = Math.max(.3, Math.min(12, event.duration || 1.5));
    let chip = chips.find(c => c.key === key);
    if (chip) {
      const lesser = weight[event.kind] < weight[chip.kind] && now < chip.until - LINGER;
      if (lesser) return chip;
    } else {
      chip = { key, born: now, count: 0, fresh: false };
      const entry = { ...chip, kind: event.kind, ...soundName(event, options) };
      if (chips.length >= CHIP_LIMIT) {
        const least = chips.reduce((a, b) => rank(b) < rank(a) ? b : a);
        if (rank(least) >= rank(entry) && now < least.until - LINGER) return null;
        chips.splice(chips.indexOf(least), 1);
      }
      chips.push(chip);
    }
    last.set(key, now);
    Object.assign(chip, { kind: event.kind, id: event.id, role: event.role, placed: event.placed, source: event.source ?? null,
      distance: event.distance, count: chip.count + 1, sounding: now + duration,
      until: Math.max(now + duration + LINGER, chip.born + SHORTEST) });
    return Object.assign(chip, soundName(event, options));
  }
  return {
    chips, hear,
    // The first time this voice reaches the journal.
    discover(id, now) {
      const chip = chips.find(c => c.key === 'bird:' + id);
      if (!chip) return null;
      chip.fresh = true;
      chip.until = Math.max(chip.until, now + 6);
      return chip;
    },
    // A photograph names every chip of that species at once.
    rename() { for (const chip of chips) Object.assign(chip, soundName(chip, options)); },
    advance(now) {
      for (let i = chips.length - 1; i >= 0; i--) if (now >= chips[i].until) chips.splice(i, 1);
      return chips;
    },
    clear() { chips.length = 0; },
  };
}

const drawings = {
  mammal: 'M6 13 5 4l6 5q3-1 5 0l6-5-1 9 2 3-6 1-4 5-4-5-5-1Z M9 13l2 1m5 0 2-1',
  bird: 'M4 17q4-1 6-5 3-6 9-5l4 2-4 1q0 7-7 9l-3 3m1-3-4 2M10 12q3 3 6 1',
  frog: 'M6 20q-3-6 3-9 0-4 3-3t4 0q3-1 3 3 6 3 3 9m-13-5q5 3 10 0M7 21h4m6 0h4',
  storm: 'M8 14a4 4 0 0 1 0-8 6 6 0 0 1 11 1 3.6 3.6 0 0 1 1 7m-5-4-4 6h4l-3 6',
  water: 'M4 11q3-3 5.5 0t5.5 0 5.5 0 3 0M4 17q3-3 5.5 0t5.5 0 5.5 0 3 0',
  wind: 'M4 10h12q3 0 3-3t-3-2M4 14h16q3 0 3 3t-3 2M4 18h8q2 0 2 2',
};
const svg = (name, content, box) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', box);
  el.setAttribute('class', name);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', content);
  el.append(path);
  return el;
};

export function makeSoundCaptions({ root, live, recorded, heard, frogNamed }) {
  const feed = createSoundFeed({ recorded, heard, frogNamed });
  const rows = new Map(), forward = {};
  let shown = false, painted = -Infinity, announced = 0;
  const clock = () => performance.now() / 1000;

  function build(chip) {
    const row = document.createElement('li'), dial = document.createElement('span'), copy = document.createElement('span');
    const wave = document.createElement('span'), title = document.createElement('strong'), detail = document.createElement('small');
    dial.className = 'sound-dial';
    wave.className = 'sound-wave';
    wave.append(...Array.from({ length: 4 }, () => document.createElement('i')));
    copy.className = 'sound-copy';
    copy.append(title, detail);
    dial.append(svg('sound-arrow', 'M0-19 5-11H-5Z', '-20 -20 40 40'), svg('sound-icon', drawings[chip.icon] ?? drawings.bird, '0 0 27 27'));
    row.append(dial, copy, wave);
    root.append(row);
    return { row, title, detail, arrow: dial.firstChild, icon: chip.icon };
  }
  const write = (el, value) => { if (el.textContent !== value) el.textContent = value; };

  function frame(camera, visible) {
    const now = clock();
    feed.advance(now);
    const show = visible && feed.chips.length > 0;
    if (shown !== show) { shown = show; root.hidden = !show; painted = -Infinity; }
    if (!show && !rows.size) return;
    if (now - painted < .08) return;
    painted = now;
    for (const [chip, row] of rows) if (!feed.chips.includes(chip) || !visible) { row.row.remove(); rows.delete(chip); }
    if (!visible) return;
    camera.getWorldDirection(forward.v ??= new camera.position.constructor());
    for (const chip of feed.chips) {
      let row = rows.get(chip);
      if (!row) rows.set(chip, row = build(chip));
      const at = chip.source && soundBearing(chip.source, camera.position, forward.v);
      const { dataset } = row.row;
      if (dataset.state !== chip.state) dataset.state = chip.state;
      row.row.toggleAttribute('data-sounding', now < chip.sounding);
      row.row.toggleAttribute('data-fresh', chip.fresh);
      write(row.title, chip.title);
      const note = chip.fresh ? 'New in journal' : chip.state === 'heard' ? 'Heard before' : '';
      write(row.detail, [chip.what, at && at.overhead ? 'Overhead' : distanceName(at?.distance ?? chip.distance), note].filter(Boolean).join(' · '));
      row.arrow.style.visibility = at ? '' : 'hidden';
      if (at) row.arrow.style.transform = 'rotate(' + Math.round(at.angle * 57.2958) + 'deg)';
    }
  }
  return {
    frame, hear: event => feed.hear(event, clock()),
    discover(id, camera) {
      const chip = feed.discover(id, clock());
      if (!chip || !live) return;
      camera.getWorldDirection(forward.v ??= new camera.position.constructor());
      const at = chip.source && soundBearing(chip.source, camera.position, forward.v);
      live.textContent = 'New bird voice ' + (at ? sideName(at.angle) : 'nearby') + '. Sketched in your field journal.' + (announced++ % 2 ? '\u00a0' : '');
    },
    rename: feed.rename,
    clear() { feed.clear(); for (const { row } of rows.values()) row.remove(); rows.clear(); root.hidden = true; shown = false; },
    state: () => feed.chips.map(({ key, title, state, fresh, what }) => ({ key, title, state, fresh, what })),
  };
}
