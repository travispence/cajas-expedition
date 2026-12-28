import * as THREE from '../vendor/three.module.js';

import { ANDEAN, worldFigures } from './sky-traditions.js';

const DEG = Math.PI / 180;
const DAY = 86400000;
const J2000 = Date.UTC(2000, 0, 1, 12);
export const SKY_ZONE = 'America/Guayaquil';
export const SKY_RATES = [0, 1, 60, 600];
const dateFields = new Intl.DateTimeFormat('en-CA', {
  timeZone: SKY_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
export const skyTimeLabel = new Intl.DateTimeFormat('en-GB', {
  timeZone: SKY_ZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function localSkyDate(ms) {
  const p = Object.fromEntries(dateFields.formatToParts(ms).map(part => [part.type, part.value]));
  return p.year.padStart(4, '0') + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute;
}

export function parseSkyDate(value) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return NaN;
  if (globalThis.Temporal?.ZonedDateTime) {
    try {
      return Temporal.ZonedDateTime.from(value + '[' + SKY_ZONE + ']', { disambiguation: 'reject' })
        .epochMilliseconds;
    } catch {
      return NaN;
    }
  }
  // Resolve Ecuador wall time through the browser's IANA database, even when
  // its host timezone differs. Reject any invalid or skipped local minute.
  const wall = Date.parse(value + 'Z');
  if (!Number.isFinite(wall)) return NaN;
  const approximate = wall + 5 * 3600000;
  const offsets = new Set();
  for (const instant of [approximate - DAY, approximate + DAY]) {
    const parts = Object.fromEntries(dateFields.formatToParts(instant).map(p => [p.type, p.value]));
    // A probe one day past the last input date can have a five-digit year.
    const probe = Date.parse(localSkyDate(instant) + ':' + parts.second + 'Z');
    if (Number.isFinite(probe)) offsets.add(probe - instant);
  }
  const matches = [...offsets].map(offset => wall - offset).filter(instant => localSkyDate(instant) === value);
  return matches.length === 1 ? matches[0] : NaN;
}

export function createSkyClock(settings = {}, reduced = false, now = Date.now()) {
  let source = settings.source || 'tonight';
  let rate = SKY_RATES.includes(settings.rate) ? settings.rate : reduced ? 0 : 60;
  let anchorReal = now,
    anchorSky;
  const tonight = time => parseSkyDate(localSkyDate(time).slice(0, 10) + 'T21:00');
  if (source === 'live') rate = 1;
  anchorSky =
    source === 'custom' && Number.isFinite(settings.instant)
      ? settings.instant
      : source === 'live'
        ? now
        : tonight(now);
  const read = (time = Date.now()) => (source === 'live' ? time : anchorSky + (time - anchorReal) * rate);
  function set(nextSource, instant, speed, time = Date.now()) {
    source = nextSource;
    anchorReal = time;
    rate = speed;
    anchorSky = source === 'live' ? time : source === 'tonight' ? tonight(time) : instant;
  }
  return {
    read,
    get rate() {
      return rate;
    },
    get source() {
      return source;
    },
    now(time = Date.now()) {
      set('live', time, 1, time);
    },
    tonight(time = Date.now()) {
      set('tonight', 0, reduced ? 0 : 60, time);
    },
    enter(time = Date.now()) {
      set(source, anchorSky, rate, time);
    },
    leave(time = Date.now()) {
      if (source === 'custom') set(source, read(time), rate, time);
    },
    choose(instant, time = Date.now(), speed = rate) {
      if (Number.isFinite(instant)) set('custom', instant, speed, time);
    },
    setRate(speed, time = Date.now()) {
      if (SKY_RATES.includes(speed)) set('custom', read(time), speed, time);
    },
    settings() {
      return { source, rate, instant: source === 'custom' ? anchorSky : null };
    },
  };
}

const unit = (ra, dec) =>
  new THREE.Vector3(
    Math.cos(dec * DEG) * Math.cos(ra * DEG),
    Math.cos(dec * DEG) * Math.sin(ra * DEG),
    Math.sin(dec * DEG),
  );
const smithsonian = 'https://americanindian.si.edu/inkaroad/ancestors/creationstories/milky-way.html';
const andeanFigures = [
  {
    id: 'mayu',
    name: 'Mayu',
    title: 'Mayu · Celestial river',
    story:
      'In the Inka account, water moves between the Milky Way and rivers on Earth. Follow its pale band to find the animals in the dark dust.',
    source: smithsonian,
    credit: 'National Museum of the American Indian',
    anchors: [
      [266.4, -28.9],
      [305, 40],
      [100, 2],
      [153, -55],
      [20, 61],
      [280, -6],
    ],
  },
  {
    id: 'yacana',
    name: 'Yacana',
    title: 'Yacana · The llama',
    story:
      'In Quechua accounts from Peru, the mother llama takes shape in the dark dust of Mayu. Alpha and Beta Centauri mark her two bright eyes.',
    source: smithsonian,
    credit: 'National Museum of the American Indian',
    anchors: [[229, -57]],
  },
  {
    id: 'yutu',
    target: 'coalsack',
    name: 'Yutu',
    title: 'Yutu · The tinamou',
    story:
      'In the Inka sky, the dark Coalsack beside the Southern Cross takes the shape of a tinamou. Look for the gap in the bright Milky Way.',
    source: 'https://adsabs.harvard.edu/pdf/2020JAHH...23..390G',
    credit: 'Gullberg and colleagues, 2020',
    anchors: [[192.5, -62.6]],
  },
  {
    id: 'crux',
    target: 'cross',
    name: 'Southern Cross',
    title: 'Southern Cross · Chakana',
    story:
      'In her study of Saraguro floral offerings in Ecuador, Claudia Cartuche Flores connects the stepped chakana motif with the Southern Cross. The guide marks its four principal stars.',
    source: 'https://ojs.ehu.eus/index.php/ausart/article/download/11997/11694',
    credit: 'Claudia Cartuche Flores, 2014',
    anchors: [[186.4, -59.6]],
  },
  {
    id: 'pleiades',
    target: 'pleiades',
    name: 'Pleiades',
    title: 'Pleiades · A planting sign',
    story:
      'Quechua and Aymara farmers in parts of Peru and Bolivia observed the Pleiades before dawn in June. The cluster’s clarity helped inform potato planting dates.',
    source: 'https://ocp.ldeo.columbia.edu/res/div/ocp/pub/cane/OrloveEtAl2000.pdf',
    credit: 'Orlove, Chiang & Cane, 2000',
    anchors: [[56.8, 24.1]],
  },
];
export const SKY_FIGURES = [
  ...andeanFigures.map(item => ({ ...item, tradition: ANDEAN })),
  ...worldFigures,
].map(item => ({
  ...item,
  vectors: item.anchors.map(([ra, dec]) => unit(ra, dec)),
  strokes: item.lines?.map(line => line.map(([ra, dec]) => unit(ra, dec))),
}));

const sin = degrees => Math.sin(degrees * DEG);
const cos = degrees => Math.cos(degrees * DEG);
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
function rotZ(a) {
  return new THREE.Matrix3().set(Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1);
}
function precession(t) {
  // IAU 1976 equatorial precession from J2000, in arcseconds per Julian century.
  const zeta = ((2306.2181 * t + 0.30188 * t * t + 0.017998 * t ** 3) * DEG) / 3600;
  const z = ((2306.2181 * t + 1.09468 * t * t + 0.018203 * t ** 3) * DEG) / 3600;
  const theta = ((2004.3109 * t - 0.42665 * t * t - 0.041833 * t ** 3) * DEG) / 3600;
  const c = Math.cos(theta),
    s = Math.sin(theta);
  return rotZ(z)
    .multiply(new THREE.Matrix3().set(c, 0, -s, 0, 1, 0, s, 0, c))
    .multiply(rotZ(zeta));
}
function ecliptic(lon, lat, obliquity) {
  const x = cos(lat) * cos(lon),
    y = cos(lat) * sin(lon),
    z = sin(lat);
  return new THREE.Vector3(x, y * cos(obliquity) - z * sin(obliquity), y * sin(obliquity) + z * cos(obliquity));
}

export function skyAt(ms, latitude, longitude) {
  const d = (ms - J2000) / DAY,
    t = d / 36525;
  const sidereal = (280.46061837 + 360.98564736629 * d + 0.000387933 * t * t - t ** 3 / 38710000 + longitude) % 360;
  const h = cos(sidereal),
    k = sin(sidereal),
    c = cos(latitude),
    s = sin(latitude);
  // Rows are east, up and south in the simulator's world coordinates.
  const local = new THREE.Matrix3().set(-k, h, 0, c * h, c * k, s, s * h, s * k, -c);
  const worldFromStars = local.clone().multiply(precession(t));
  const obliquity = 23.439 - 0.00000036 * d;
  const g = 357.529 + 0.98560028 * d,
    q = 280.459 + 0.98564736 * d;
  const sun = ecliptic(q + 1.915 * sin(g) + 0.02 * sin(2 * g), 0, obliquity).applyMatrix3(local);
  const L = 218.316 + 13.176396 * d,
    M = 134.963 + 13.064993 * d,
    F = 93.272 + 13.22935 * d,
    D = L - q;
  const lon =
    L +
    6.289 * sin(M) +
    1.274 * sin(2 * D - M) +
    0.658 * sin(2 * D) +
    0.214 * sin(2 * M) -
    0.186 * sin(g) -
    0.114 * sin(2 * F);
  const lat = 5.128 * sin(F) + 0.28 * sin(M + F) + 0.277 * sin(M - F) + 0.173 * sin(2 * D - F);
  const distance = 385001 - 20905 * cos(M) - 3699 * cos(2 * D - M) - 2956 * cos(2 * D);
  const moon = ecliptic(lon, lat, obliquity).applyMatrix3(local);
  const phase = THREE.MathUtils.clamp((1 - sun.dot(moon)) * 0.5, 0, 1);
  moon.y -= 6378 / distance;
  moon.normalize(); // Topocentric parallax.
  const sunAltitude = Math.asin(sun.y) / DEG;
  const dark = 1 - smooth(-18, -3, sunAltitude),
    day = smooth(-10, 8, sunAltitude);
  const twilight = smooth(-18, -5, sunAltitude) * (1 - smooth(-4, 9, sunAltitude));
  const moonlight = phase * smooth(-0.02, 0.43, moon.y) * dark;
  return {
    ms,
    worldFromStars,
    starsFromWorld: worldFromStars.clone().transpose(),
    sun,
    moon,
    phase,
    moonRadius: 1737.4 / distance,
    moonlight,
    sunAltitude,
    dark,
    day,
    twilight,
  };
}

export function figureDirection(figure, frame) {
  let best,
    score = -Infinity;
  for (const v of figure.vectors) {
    const dir = v.clone().applyMatrix3(frame.worldFromStars);
    // Prefer a section of the river that leaves the mountain horizon in view.
    const rank = figure.vectors.length === 1 ? dir.y : -Math.abs(dir.y - 0.51);
    if (rank > score) {
      score = rank;
      best = dir;
    }
  }
  return best;
}

export function nextDarkView(figure, ms, geo) {
  for (let i = 1; i <= 96 * 366; i++) {
    const instant = ms + i * 900000,
      frame = skyAt(instant, geo.lat, geo.lon);
    if (frame.sunAltitude < -14 && figureDirection(figure, frame).y > sin(16)) return instant;
  }
  return null;
}

export async function loadSkyAtlas(software) {
  const image = new Image();
  image.src = new URL('../data/night-sky.webp', import.meta.url).href;
  await image.decode();
  if (software) {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    return {
      pixels: ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      width: canvas.width,
      height: canvas.height,
    };
  }
  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return { texture };
}
