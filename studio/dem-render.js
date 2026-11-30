// Renders a landscape view from the Cajas DEM as layered screenprint strips, then plants it.
// DOM-free: the build script uses it in Node and the scene recipe uses it in the browser.

export const W = 960;
export const H = 540;
const HORIZON = 196;          // screen row of the horizontal (lens shifted, no keystone)
const NEAR = 2.2;
const FAR = 11000;
const EYE = 1.6;
const EARTH = 6371000;

const f1 = value => value.toFixed(1);

export function decodeTerrain(buffer, meta) {
  const raw = new Uint16Array(buffer);
  const height = new Float32Array(raw.length);
  const water = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    height[i] = (raw[i] & 0x7fff) / 4;
    water[i] = raw[i] >> 15;
  }
  return { ...meta, height, water };
}

// Grid coordinates: x east, y north, in cells.
function sampleHeight(t, x, y) {
  const x0 = Math.max(0, Math.min(t.nx - 2, Math.floor(x)));
  const y0 = Math.max(0, Math.min(t.ny - 2, Math.floor(y)));
  const fx = x - x0, fy = y - y0;
  const i = y0 * t.nx + x0;
  return t.height[i] * (1 - fx) * (1 - fy) + t.height[i + 1] * fx * (1 - fy)
    + t.height[i + t.nx] * (1 - fx) * fy + t.height[i + t.nx + 1] * fx * fy;
}

function isWater(t, x, y) {
  const i = Math.round(y) * t.nx + Math.round(x);
  return t.water[i] === 1;
}

function inside(t, x, y) {
  return x >= 1 && y >= 1 && x < t.nx - 2 && y < t.ny - 2;
}

// Terrain zones from slope, hollows, height and lake proximity. Polylepis keeps to sheltered
// slopes below about 4,000 m; wet cushion bog fills flats and lake margins; rock shows on steep ground.
// Deterministic value noise in grid cells, so a forest edge is the same from every viewpoint.
function hash(ix, iy) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function valueNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
function patchNoise(x, y) {
  return valueNoise(x / 9, y / 9) * .6 + valueNoise(x / 2.6 + 31, y / 2.6 + 17) * .4;
}

// How suited a cell is to Polylepis. In Cajas the woods keep to sheltered valleys, rocky slopes,
// cliff feet and lake margins, mostly below about 4,100 m; open flats and exposed ridges are páramo.
export function forestScore(t, x, y, h, slope, hollow, shore) {
  // Valley shelter over ~500 m, so whole valley sides qualify rather than every small gully.
  const wide = (sampleHeight(t, x + 12, y) + sampleHeight(t, x - 12, y) + sampleHeight(t, x, y + 12) + sampleHeight(t, x, y - 12)) / 4 - h;
  let score = Math.max(-.6, Math.min(.8, wide / 30)) + Math.max(-.2, Math.min(.3, hollow / 12));
  score += slope > 14 && slope < 40 ? .3 : slope < 7 ? -.6 : 0;
  if (shore && slope > 7) score += .5;
  score += h < 3700 ? .35 : h > 4000 ? -(h - 4000) / 120 : 0;
  return score + (patchNoise(x, y) - .5) * 1.3;
}

function zone(t, x, y) {
  if (isWater(t, x, y)) return 'water';
  const h = sampleHeight(t, x, y);
  const dx = (sampleHeight(t, x + 1, y) - sampleHeight(t, x - 1, y)) / (2 * t.cell);
  const dy = (sampleHeight(t, x, y + 1) - sampleHeight(t, x, y - 1)) / (2 * t.cell);
  const slope = Math.atan(Math.hypot(dx, dy)) * 180 / Math.PI;
  const around = (sampleHeight(t, x + 3, y) + sampleHeight(t, x - 3, y) + sampleHeight(t, x, y + 3) + sampleHeight(t, x, y - 3)) / 4;
  const hollow = around - h;
  let shore = false;
  for (const [ox, oy] of [[1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]]) if (isWater(t, x + ox, y + oy)) shore = true;
  const forest = forestScore(t, x, y, h, slope, hollow, shore);
  const kind = forest > 1.12 && slope < 44 ? 'woodland'
    : slope > 38 ? 'rock'
      : slope < 4.5 || shore ? 'wet' : 'tussock';
  return { kind, h, dx, dy, slope, forest };
}

export function zoneKind(t, x, y) {
  const z = zone(t, x, y);
  return z === 'water' ? 'water' : z.kind;
}

const palettes = {
  tussock: ['#d4ae63', '#b08f50', '#7f6a40'],
  wet: ['#9fa65d', '#7e8a4c', '#56633d'],
  woodland: ['#3f5434', '#31452b', '#223222'],
  rock: ['#a59a86', '#857c6d', '#5d574e'],
};

function mix(a, b, t) {
  const pa = a.match(/\w\w/g).map(v => parseInt(v, 16));
  const pb = b.match(/\w\w/g).map(v => parseInt(v, 16));
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

// The light, haze and sky for one view; seeded so each exploration feels like a different hour.
export function atmosphere(random) {
  const hour = random(0, 1);
  return {
    sunAzimuth: 60 + hour * 240,
    sunAltitude: 18 + Math.sin(hour * Math.PI) * 50,
    haze: random(3800, 9000),
    hazeColor: hour < .2 || hour > .85 ? '#c9b8a6' : '#b8c6c8',
    sky: hour < .2 || hour > .85 ? ['#8fa3b6', '#e3c9a6'] : ['#7f9fb8', '#d9e2dc'],
    hour,
  };
}

// Rasterise the view into a 2 px label grid: one paint and one distance per pixel.
export const RW = W / 2;
export const RH = H / 2;
const SLABS = [0, 12, 35, 90, 220, 550, 1400, 3500, Infinity];

export function project(t, view, light, random = Math.random) {
  const f = (W / 2) / Math.tan(view.fov / 2);
  const H0 = view.horizon ?? HORIZON;
  const eye = sampleHeight(t, view.x, view.y) + EYE + (view.lift ?? 0);
  const heading = view.heading * Math.PI / 180;
  const sun = [Math.sin(light.sunAzimuth * Math.PI / 180) * Math.cos(light.sunAltitude * Math.PI / 180),
    Math.cos(light.sunAzimuth * Math.PI / 180) * Math.cos(light.sunAltitude * Math.PI / 180),
    Math.sin(light.sunAltitude * Math.PI / 180)];
  const steps = 720;
  const distances = Array.from({ length: steps }, (_, k) => NEAR * (FAR / NEAR) ** (k / (steps - 1)));
  const labels = new Uint16Array(RW * RH);
  const depth = new Float32Array(RW * RH).fill(Infinity);
  const waterLevel = new Float32Array(RW * RH).fill(NaN);
  const paints = [];
  const paintIndex = new Map();
  const kinds = [];
  const skyline = new Float32Array(RW).fill(H);
  const label = (key, paint, kind) => {
    let index = paintIndex.get(key);
    if (index === undefined) {
      index = paints.push(paint);
      paintIndex.set(key, index);
      kinds[index] = kind;
    }
    return index;
  };
  const landPaint = (z, d) => {
    const haze = Math.min(1, Math.round((1 - Math.exp(-d / light.haze)) * 9) / 9);
    const normal = [-z.dx, -z.dy, 1];
    const lambert = (normal[0] * sun[0] + normal[1] * sun[1] + normal[2] * sun[2]) / Math.hypot(...normal);
    const level = lambert > .8 ? 0 : lambert > .52 ? 1 : 2;
    return { key: `${z.kind}${level}${haze}`, paint: mix(palettes[z.kind][level], light.hazeColor, haze * .92), kind: z.kind };
  };
  // Still water shows the sky near the horizon and its own colour close by.
  const skyWater = d => {
    const step = Math.min(3, Math.floor(d / 400));
    return label(`w${step}`, mix(mix(light.sky[1], '#5d8c96', .45), '#3f6c76', (3 - step) / 6), 'water');
  };
  // Ripple streaks: each row breaks the reflection where a slow wave of wind crosses it.
  const ripplePhase = Array.from({ length: RH }, () => random(0, Math.PI * 2));
  const rippleScale = random(.008, .022);
  const calm = random(.72, .95);

  for (let c = 0; c < RW; c++) {
    const angle = Math.atan(((c + .5) * 2 - W / 2) / f);
    const cos = Math.cos(angle);
    const ux = Math.sin(heading + angle), uy = Math.cos(heading + angle);
    let horizon = RH;
    const lakes = [];
    for (let k = 0; k < steps && horizon > 0; k++) {
      const d = distances[k];
      const x = view.x + ux * d / t.cell, y = view.y + uy * d / t.cell;
      if (!inside(t, x, y)) break;
      const ground = sampleHeight(t, x, y) - .87 * d * d / (2 * EARTH);
      const row = (H0 - f * (ground - eye) / (d * cos)) / 2;
      const first = Math.max(0, Math.ceil(row - .5));
      if (first >= horizon) continue;
      const z = zone(t, x, y);
      let index;
      let level = NaN;
      if (z === 'water') {
        index = skyWater(d);
        // Lake cells all hold the surveyed level; read the cell itself, not a blend with the bank.
        level = t.height[Math.round(y) * t.nx + Math.round(x)];
        if (!lakes.some(lake => Math.abs(lake.level - level) < .6)) lakes.push({ k, level });
      } else {
        const { key, paint, kind } = landPaint(z, d);
        index = label(key, paint, kind);
      }
      for (let r = first; r < horizon; r++) {
        labels[r * RW + c] = index;
        depth[r * RW + c] = d;
        waterLevel[r * RW + c] = level;
      }
      horizon = first;
    }
    skyline[c] = horizon * 2;

    // Reflections: land beyond the first water in this column, mirrored about the lake level and
    // seen from the real eye, is painted only onto visible water nearer than the land itself.
    // Each lake in the column reflects about its own surface, onto its own water only.
    for (const lake of lakes) {
    const mirrorEye = 2 * lake.level - eye;
    let reach = (2 * H0 - H) / 2;
    for (let k = lake.k + 1; k < steps; k++) {
      const d = distances[k];
      const x = view.x + ux * d / t.cell, y = view.y + uy * d / t.cell;
      if (!inside(t, x, y)) break;
      if (isWater(t, x, y)) continue;
      const ground = sampleHeight(t, x, y) - .87 * d * d / (2 * EARTH);
      if (ground < lake.level - .5) continue;
      const row = (H0 + f * (ground - mirrorEye) / (d * cos)) / 2;
      if (row <= reach) continue;
      const z = zone(t, x, y);
      if (z === 'water') continue;
      // Reflections soften detail: one shade per zone and light level, whatever the distance.
      const { key } = landPaint(z, d);
      const tone = key.slice(0, -String(key.match(/[\d.]+$/)?.[0] ?? '').length || undefined);
      const base = landPaint(z, 1200).paint;
      const index = label(`r${z.kind}${tone.slice(-1)}`, mix(mix(base, '#2c4e57', .4), light.sky[1], .1), 'reflection');
      for (let r = Math.max(0, Math.ceil(reach)); r < Math.min(RH, row); r++) {
        const at = r * RW + c;
        if (kinds[labels[at]] !== 'water' || depth[at] > d || Math.abs(waterLevel[at] - lake.level) > .6) continue;
        if (Math.sin(c * rippleScale * 2 + ripplePhase[r]) > calm) continue;
        labels[at] = index;
      }
      reach = row;
    }
    }
  }
  return { f, eye, labels, depth, paints, kinds, skyline, horizon: H0 };
}

// Marching squares over a binary mask, linked into closed rings in 2 px grid units.
function trace(mask, x0, y0, x1, y1) {
  const at = (x, y) => {
    if (x < x0 - 4 || x > x1 + 4 || y < y0 - 4 || y > y1 + 4) return 0;
    const cx = Math.max(0, Math.min(RW - 1, x)), cy = Math.max(0, Math.min(RH - 1, y));
    if ((cx !== x && (x < 0 ? x0 > 0 : x1 < RW - 1)) || (cy !== y && (y < 0 ? y0 > 0 : y1 < RH - 1))) return 0;
    return mask[cy * RW + cx] ? 1 : 0;
  };
  const next = new Map();
  const key = (x, y) => `${x},${y}`;
  const add = (a, b) => next.set(key(...a), b);
  for (let y = y0 - 5; y <= y1 + 4; y++) {
    for (let x = x0 - 5; x <= x1 + 4; x++) {
      const tl = at(x, y), tr = at(x + 1, y), br = at(x + 1, y + 1), bl = at(x, y + 1);
      const code = tl * 8 + tr * 4 + br * 2 + bl;
      if (code === 0 || code === 15) continue;
      // Edge midpoints in doubled units so they stay integers.
      const top = [2 * x + 1, 2 * y], right = [2 * x + 2, 2 * y + 1], bottom = [2 * x + 1, 2 * y + 2], left = [2 * x, 2 * y + 1];
      // Segments keep the filled side on the right.
      const segments = {
        1: [[left, bottom]], 2: [[bottom, right]], 3: [[left, right]], 4: [[right, top]], 5: [[left, top], [right, bottom]],
        6: [[bottom, top]], 7: [[left, top]], 8: [[top, left]], 9: [[top, bottom]], 10: [[top, right], [bottom, left]],
        11: [[top, right]], 12: [[right, left]], 13: [[right, bottom]], 14: [[bottom, left]],
      }[code];
      for (const [a, b] of segments) add(a, b);
    }
  }
  const rings = [];
  for (const [start] of next) {
    if (!next.has(start)) continue;
    const ring = [];
    let current = start;
    while (next.has(current)) {
      const point = next.get(current);
      next.delete(current);
      ring.push(point);
      current = key(...point);
    }
    if (ring.length > 3) rings.push(ring);
  }
  return rings;
}

// Douglas–Peucker, then two rounds of Chaikin corner cutting for soft, print-like edges.
function simplify(points, tolerance) {
  if (points.length < 4) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let worst = 0, index = -1;
    const [ax, ay] = points[a], [bx, by] = points[b];
    const length = Math.hypot(bx - ax, by - ay) || 1;
    for (let i = a + 1; i < b; i++) {
      const distance = Math.abs((bx - ax) * (ay - points[i][1]) - (ax - points[i][0]) * (by - ay)) / length;
      if (distance > worst) { worst = distance; index = i; }
    }
    if (worst > tolerance) { keep[index] = 1; stack.push([a, index], [index, b]); }
  }
  return points.filter((_, i) => keep[i]);
}

function chaikin(points) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i], [bx, by] = points[(i + 1) % points.length];
    out.push([ax * .75 + bx * .25, ay * .75 + by * .25], [ax * .25 + bx * .75, ay * .25 + by * .75]);
  }
  return out;
}

function ringPath(ring) {
  // Doubled half-pixel units → screen pixels (each raster pixel is 2 px).
  let points = simplify(ring.map(([x, y]) => [x, y]), 1.7);
  if (points.length < 3) return '';
  // Chaikin cuts a quarter off every edge, so split long edges first to keep corners where they are.
  const dense = [];
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i], [bx, by] = points[(i + 1) % points.length];
    const parts = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 14));
    for (let j = 0; j < parts; j++) dense.push([ax + (bx - ax) * j / parts, ay + (by - ay) * j / parts]);
  }
  points = chaikin(chaikin(dense));
  return 'M' + points.map(([x, y]) => `${(x).toFixed(1)} ${(y).toFixed(1)}`).join('L') + 'Z';
}

// Terrain drawn slab by slab from far to near; each slab is a base fill plus one path per paint.
export function terrainSlabs(p) {
  const slabOf = new Uint8Array(RW * RH);
  for (let i = 0; i < slabOf.length; i++) {
    const d = p.depth[i];
    let s = 0;
    while (d >= SLABS[s + 1]) s++;
    slabOf[i] = s;
  }
  const slabs = [];
  for (let s = SLABS.length - 2; s >= 0; s--) {
    const counts = new Map();
    let x0 = RW, y0 = RH, x1 = -1, y1 = -1;
    for (let i = 0; i < slabOf.length; i++) {
      if (!p.labels[i] || slabOf[i] !== s) continue;
      counts.set(p.labels[i], (counts.get(p.labels[i]) ?? 0) + 1);
      const x = i % RW, y = (i - x) / RW;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (!counts.size) { slabs.push({ s, markup: '' }); continue; }
    const order = [...counts].sort((a, b) => b[1] - a[1]);
    const shapes = [];
    const all = new Uint8Array(RW * RH);
    for (let i = 0; i < all.length; i++) all[i] = p.labels[i] && slabOf[i] === s ? 1 : 0;
    const base = p.paints[order[0][0] - 1];
    const baseRings = trace(all, x0, y0, x1, y1).map(ringPath).join('');
    shapes.push(`<path d="${baseRings}" fill="${base}" stroke="${base}" stroke-width="1.2" stroke-linejoin="round" fill-rule="evenodd"/>`);
    for (const [label, count] of order.slice(1)) {
      if (count < 4) continue;
      const mask = new Uint8Array(RW * RH);
      for (let i = 0; i < mask.length; i++) mask[i] = p.labels[i] === label && slabOf[i] === s ? 1 : 0;
      const d = trace(mask, x0, y0, x1, y1).map(ringPath).join('');
      const paint = p.paints[label - 1];
      if (d) shapes.push(`<path d="${d}" fill="${paint}" stroke="${paint}" stroke-width="1" stroke-linejoin="round" fill-rule="evenodd"/>`);
    }
    slabs.push({ s, markup: shapes.join('') });
  }
  return { slabs, slabOf };
}

export function slabIndex(d) {
  let s = 0;
  while (d >= SLABS[s + 1]) s++;
  return s;
}

// Real heights in metres and the height of each drawing in its 320-unit frame.
export const flora = {
  boulder: { metres: 1.1, frame: 100 },
  reeds: { metres: 1.3, frame: 100 },
  'paramo-tussock': { metres: .8, frame: 215 },
  'chuquiraga-sprig': { metres: .9, frame: 230 },
  'puya-spiral': { metres: 2.4, frame: 240 },
  'puya-rosette': { metres: 1.8, frame: 240 },
  'hypochaeris-single': { metres: .28, frame: 210 },
  'eryngium-star': { metres: .22, frame: 120 },
  'gentian-mat': { metres: .1, frame: 80 },
  'lupine-spires': { metres: .8, frame: 235 },
  'paramo-cushion': { metres: .35, frame: 120 },
  'pedicularis-spike': { metres: .4, frame: 200 },
  'clubmoss-green': { metres: .22, frame: 190 },
  'gynoxys-shrub': { metres: 2.6, frame: 220 },
  'polylepis-24': { metres: 6, frame: 240 },
  'polylepis-47': { metres: 6.5, frame: 240 },
  'polylepis-windswept-42': { metres: 5, frame: 230 },
  'polylepis-zigzag-3': { metres: 5.5, frame: 250 },
  'polylepis-leaning-28': { metres: 5, frame: 215 },
  'polylepis-zigzag-55': { metres: 5.5, frame: 240 },
};

// Weighted species for each zone, with an elevation window.
const communities = {
  tussock: [['paramo-tussock', 14], ['boulder', .7], ['chuquiraga-sprig', 2, 0, 4150], ['puya-spiral', .7, 3600, 4300], ['puya-rosette', .6],
    ['hypochaeris-single', 1.4], ['eryngium-star', .9], ['gentian-mat', 1.2], ['lupine-spires', .9, 0, 3950]],
  wet: [['paramo-cushion', 6], ['pedicularis-spike', 1.6], ['gentian-mat', 2], ['clubmoss-green', 1.4], ['paramo-tussock', 2.5]],
  woodland: [['polylepis-24', 3], ['polylepis-47', 3], ['polylepis-windswept-42', 1.5], ['polylepis-zigzag-3', 1.5],
    ['polylepis-leaning-28', 2], ['polylepis-zigzag-55', 1.5],
    ['gynoxys-shrub', 2.4], ['clubmoss-green', 1]],
  shallows: [['reeds', 1]],
  rock: [['boulder', 6], ['puya-rosette', 1], ['gentian-mat', 1], ['chuquiraga-sprig', .6], ['paramo-tussock', 2]],
};
const density = { tussock: .5, wet: .45, woodland: .85, rock: .35, water: 0, shallows: .55 };

function pick(list, elevation, random) {
  const usable = list.filter(([, , low = 0, high = 9999]) => elevation >= low && elevation <= high);
  let roll = random(0, usable.reduce((sum, [, weight]) => sum + weight, 0));
  for (const [id, weight] of usable) if ((roll -= weight) <= 0) return id;
  return usable[0][0];
}

export function plantings(t, view, p, random) {
  const found = [];
  const half = view.fov / 2;
  const heading = view.heading * Math.PI / 180;
  // Small plants fill the near ground; trees and shrubs carry further.
  const passes = [[0, 70, 1200, false], [12, 200, 2400, true]];
  // Reeds grow in stands: a slow seeded field along the shore decides where they are thick.
  const phase = [random(0, 6.3), random(0, 6.3), random(0, 6.3)];
  const reedStand = (x, y) => Math.sin(x * .55 + phase[0]) * Math.sin(y * .5 + phase[1]) + .6 * Math.sin((x - y) * .31 + phase[2]);
  for (const [nearest, furthest, tries, woody] of passes) {
    for (let i = 0; i < tries; i++) {
      const d = Math.sqrt(random(nearest ** 2 + 4, furthest ** 2));
      const angle = random(-half * 1.04, half * 1.04);
      const x = view.x + Math.sin(heading + angle) * d / t.cell;
      const y = view.y + Math.cos(heading + angle) * d / t.cell;
      if (!inside(t, x, y)) continue;
      let z = zone(t, x, y);
      if (z === 'water') {
        // Shallows: water with dry ground within about 50 m carries reeds.
        const bank = [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2], [.9, .9], [-.9, -.9], [.9, -.9], [-.9, .9]].some(([ox, oy]) => !isWater(t, x + ox, y + oy));
        const stand = reedStand(x, y);
        if (!bank || woody || stand < -.15 || random(0, 1) > Math.min(1, (stand + .15) / 1.3)) continue;
        z = { kind: 'shallows', h: sampleHeight(t, x, y) };
      }
      // Stray trees stand out in the grass beyond a ragged forest edge.
      const outlier = woody && z.kind !== 'woodland' && z.kind !== 'shallows' && z.forest > .8 && random(0, 1) < .22;
      if (woody !== (z.kind === 'woodland' || outlier)) continue;
      const kind = outlier ? 'woodland' : z.kind;
      if (random(0, 1) > density[kind]) continue;
      const species = pick(communities[kind], z.h, random);
      const info = flora[species];
      const depth = d * Math.cos(angle);
      const px = W / 2 + p.f * Math.tan(angle);
      const ground = z.h - .87 * d * d / (2 * EARTH);
      const py = p.horizon - p.f * (ground - p.eye) / depth;
      const tall = p.f * info.metres * random(.75, 1.25) / depth;
      if (tall < 3.2 || px < -60 || px > W + 60 || py > H + tall * .2) continue;
      const cx = Math.floor(px / 2), cy = Math.floor((py - 1) / 2);
      if (cx >= 0 && cx < RW && cy >= 0 && cy < RH && p.depth[cy * RW + cx] < d * .85) continue;   // hidden behind nearer ground
      const k = slabIndex(d);
      found.push({ species, x: px, y: py, scale: tall / info.frame, d, k, flip: random(0, 1) < .5, kind });
    }
  }
  // Keep foreground plants from stacking on the same spot.
  found.sort((a, b) => b.d - a.d);
  const kept = [];
  for (const plant of found) {
    const size = plant.scale * 120;
    if (kept.some(other => Math.abs(other.x - plant.x) < size * .55 && Math.abs(other.y - plant.y) < size * .2 && other.d < 60)) continue;
    kept.push(plant);
  }
  return kept;
}

export function compassName(heading) {
  return ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(heading / 22.5) % 16];
}

export const geometry = { HORIZON };

// Mulberry32, the same generator the Workbench uses, so the build and the browser agree per seed.
export function seededRandom(seed) {
  let state = seed >>> 0;
  return (min, max) => {
    state = (state + 0x6D2B79F5) >>> 0;
    let n = Math.imul(state ^ (state >>> 15), state | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return min + (((n ^ (n >>> 14)) >>> 0) / 4294967296) * (max - min);
  };
}

export const demMotion = `
@keyframes dem-gust {
  from, to { transform: skewX(0); }
  28% { transform: skewX(var(--lean)); }
  55% { transform: skewX(var(--back)); }
  78% { transform: skewX(var(--echo)); }
}
@keyframes dem-drift { from { transform: translateX(var(--from)); } to { transform: translateX(var(--to)); } }
@keyframes dem-glint { from, to { opacity: .08; } 50% { opacity: var(--o); } }
@media (prefers-reduced-motion: no-preference) {
  .dem-gust { animation: dem-gust var(--t) ease-in-out var(--d) 2; }
  .dem-drift { animation: dem-drift var(--t) ease-in-out both; }
  .dem-glint { animation: dem-glint var(--t) ease-in-out var(--d) 3; }
}`;

function fogPath(x, y, width, height, random) {
  const top = Array.from({ length: 9 }, (_, i) => [x + width * i / 8, y - height * random(.4, 1)]);
  const d = `M${f1(x)} ${f1(y)}` + top.map(([px, py], i) => {
    const [nx] = top[Math.min(8, i + 1)];
    return `Q${f1(px)} ${f1(py)} ${f1((px + nx) / 2)} ${f1(py + height * .15)}`;
  }).join('') + `L${f1(x + width)} ${f1(y + height * .35)}Q${f1(x + width / 2)} ${f1(y + height * .6)} ${f1(x)} ${f1(y + height * .35)}Z`;
  return d;
}

// Compose one seeded view. Returns the view's markup and a short description of where it stands.
export function composeView(t, random, mode = 'overlook') {
  const shore = mode === 'shore';
  const choices = shore ? t.shores : t.views;
  // Mulberry32's first draw clusters for some seeds; shore views skip it before choosing a lake.
  if (shore) random(0, 1);
  let base = choices[Math.floor(random(0, choices.length))];
  // A third of overlook seeds stand at a forest edge instead, looking into Polylepis woods.
  if (!shore && t.edges?.length && random(0, 1) < .34) base = t.edges[Math.floor(random(0, t.edges.length))];
  let x = base.x, y = base.y;
  if (shore) {
    // Walk down to the water's edge along the chosen heading and stop a few metres short.
    const theta = base.heading * Math.PI / 180;
    for (let d = 2; d < 160; d += 2) {
      if (!isWater(t, base.x + Math.sin(theta) * d / t.cell, base.y + Math.cos(theta) * d / t.cell)) continue;
      const stop = Math.max(0, d - random(4, 9));
      x = base.x + Math.sin(theta) * stop / t.cell;
      y = base.y + Math.cos(theta) * stop / t.cell;
      break;
    }
  } else {
    // A small step around the viewpoint, but never onto or right beside the water.
    x += random(-1.5, 1.5);
    y += random(-1.5, 1.5);
    for (const [ox, oy] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) if (isWater(t, x + ox, y + oy)) { x = base.x; y = base.y; }
  }
  // On a shore the eye stays low, the lens widens, and the horizon drops so the reflection has room.
  const view = shore
    ? { x, y, heading: (base.heading + random(-10, 10) + 360) % 360, fov: random(68, 80) * Math.PI / 180, lift: random(0, .6), horizon: random(228, 262) }
    : { x, y, heading: (base.heading + random(-14, 14) * (base.woods ? .35 : 1) + 360) % 360, fov: random(56, 68) * Math.PI / 180, lift: random(.5, 4) };
  const light = atmosphere(random);
  const p = project(t, view, light, random);
  const { slabs } = terrainSlabs(p);
  const plants = plantings(t, view, p, random);
  const gustSide = random(0, 1) < .5 ? -1 : 1;
  const gustStart = random(.2, 1.2);

  const byBand = new Map();
  for (const plant of plants) byBand.set(plant.k, [...(byBand.get(plant.k) ?? []), plant]);
  const boulder = plant => {
    // A lumpy rounded stone on its base line, lit from the sun's side, with a few lichen flecks.
    const lit = Math.sin((light.sunAzimuth - view.heading) * Math.PI / 180) > 0 ? 1 : -1;
    const rim = Array.from({ length: 10 }, (_, i) => {
      const a = Math.PI + i * Math.PI / 9;
      return [Math.cos(a) * 80 * random(.82, 1.08), Math.sin(a) * 100 * random(.7, 1.05)];
    });
    const outline = 'M' + rim.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L') + 'Z';
    const face = `M${f1(lit * -10)} -96Q${f1(lit * 70)} -84 ${f1(lit * 78)} -6L${f1(lit * 10)} -4Q${f1(lit * 4)} -50 ${f1(lit * -10)} -96Z`;
    const flecks = Array.from({ length: 4 }, () =>
      `<ellipse cx="${f1(random(-50, 50))}" cy="${f1(random(-70, -20))}" rx="${f1(random(5, 12))}" ry="${f1(random(3, 6))}" fill="${random(0, 1) < .5 ? '#c9c08a' : '#d8cf9e'}" opacity=".8"/>`).join('');
    const tone = ['#8d877b', '#7a7468', '#9a9384'][Math.floor(random(0, 3))];
    return `<g transform="translate(${f1(plant.x)} ${f1(plant.y)}) scale(${plant.scale.toFixed(4)})">`
      + `<ellipse cx="0" cy="2" rx="88" ry="10" fill="#2f2a22" opacity=".35"/><path d="${outline}" fill="${tone}"/>`
      + `<path d="${face}" fill="#c3bba9" opacity=".55"/>${flecks}</g>`;
  };
  const reeds = plant => {
    const stems = [];
    const lean = random(-12, 12);
    for (let i = 0; i < 11; i++) {
      const base = random(-26, 26);
      const top = -random(60, 100);
      const bend = lean + random(-10, 10);
      const tone = ['#7f7f4a', '#a39c6a', '#6c7445', '#b5aa78'][Math.floor(random(0, 4))];
      stems.push(`<path d="M${f1(base)} 0Q${f1(base + bend * .3)} ${f1(top * .6)} ${f1(base + bend)} ${f1(top)}" stroke="${tone}" stroke-width="${f1(random(2.2, 4))}"/>`);
      if (random(0, 1) < .3) stems.push(`<ellipse cx="${f1(base + bend * .95)}" cy="${f1(top * .9)}" rx="2.6" ry="9" fill="#6b5236" transform="rotate(${f1(bend * .4)} ${f1(base + bend * .95)} ${f1(top * .9)})"/>`);
    }
    const clump = stems.join('');
    return `<g transform="translate(${f1(plant.x)} ${f1(plant.y)}) scale(${plant.scale.toFixed(4)})" fill="none" stroke-linecap="round">`
      + `<g transform="scale(1 -.55)" opacity=".28">${clump}</g>${clump}</g>`;
  };
  const plantMarkup = plant => {
    if (plant.species === 'boulder') return boulder(plant);
    if (plant.species === 'reeds') return reeds(plant);
    const use = `<use href="#plant-${plant.species}" x="-160" y="-280" width="320" height="320" transform="scale(${(plant.flip ? -1 : 1) * plant.scale.toFixed(4)} ${plant.scale.toFixed(4)})"/>`;
    const moving = plant.scale * flora[plant.species].frame > 16 && plant.kind !== 'woodland';
    const inner = moving
      ? `<g class="dem-gust" style="--lean:${(gustSide * random(4, 11)).toFixed(1)}deg;--back:${(-gustSide * random(1, 4)).toFixed(1)}deg;--echo:${(gustSide * random(1, 5)).toFixed(1)}deg;`
        + `--t:${random(2.8, 3.6).toFixed(2)}s;--d:${(gustStart + (gustSide > 0 ? plant.x : W - plant.x) / W * 1.4).toFixed(2)}s">${use}</g>`
      : use;
    return `<g transform="translate(${f1(plant.x)} ${f1(plant.y)})">${inner}</g>`;
  };

  // Mist sits in a far slab and drifts; seeds decide whether a valley is clear or socked in.
  const mistSlab = random(0, 1) < .5 ? 5 : 6;
  const mistDensity = random(0, 1) < .45 ? random(.35, .7) : random(.08, .22);
  const drift = random(60, 160) * (random(0, 1) < .5 ? -1 : 1);
  let mistMarkup = '';
  {
    const level = Math.min(...p.skyline) + random(15, 60);
    for (let i = 0; i < 5; i++) {
      const width = random(260, 520);
      const x = random(-200, W);
      mistMarkup += `<g class="dem-drift" style="--from:${f1(-drift / 2)}px;--to:${f1(drift / 2)}px;--t:${random(7, 10).toFixed(2)}s">`
        + `<path d="${fogPath(x, level + random(-10, 30), width, random(18, 40), random)}" fill="#eef2ee" opacity="${(mistDensity * random(.6, 1)).toFixed(2)}" filter="url(#dem-soft)"/></g>`;
    }
  }

  // Grass strokes on near tussock and bog, sized by distance, so the foreground has texture.
  const hatch = new Map();
  for (let i = 0; i < 1400; i++) {
    const c = Math.floor(random(0, RW)), r = Math.floor(random(RH * .45, RH));
    const label = p.labels[r * RW + c];
    const kind = p.kinds[label];
    const d = p.depth[r * RW + c];
    if (!label || d > 60 || (kind !== 'tussock' && kind !== 'wet')) continue;
    const size = Math.min(26, p.f * .22 / d);
    if (size < 2) continue;
    const x = c * 2 + random(0, 2), y = r * 2 + random(0, 2);
    const lean = random(-.5, .5) * size;
    const tone = kind === 'wet' ? (random(0, 1) < .5 ? '#6c7a40' : '#b4b76d') : (random(0, 1) < .5 ? '#9a7a3f' : '#e6c47f');
    const slab = slabIndex(d);
    hatch.set(slab, (hatch.get(slab) ?? '') + `<path d="M${f1(x)} ${f1(y)}q${f1(lean * .3)} ${f1(-size * .6)} ${f1(lean)} ${f1(-size)}" stroke="${tone}" stroke-width="${Math.max(.5, size / 14).toFixed(2)}" opacity=".7"/>`);
  }

  // Canopy: beyond the near trees, woodland is drawn as overlapping crowns sampled from its pixels.
  // A crown is about 3.5 m across up close; far away one mark stands for a clump of trees.
  const sunRight = Math.sin((light.sunAzimuth - view.heading) * Math.PI / 180) > 0;
  const crowns = new Map();
  // Polylepis crowns are about 5–7 m across; far off, one mark stands for a clump.
  const crownRadius = d => Math.max(2.6, p.f * Math.max(3, d * .004) / d);
  const crownChance = d => 1.1 / (Math.PI * crownRadius(d) ** 2 / 4);
  // Spread a fixed budget over the whole view rather than spending it on the top rows.
  let expected = 0;
  for (let i = 0; i < RW * RH; i++) {
    const label = p.labels[i];
    if (label && p.kinds[label] === 'woodland' && p.depth[i] >= 90) expected += Math.min(1, crownChance(p.depth[i]));
  }
  const budget = Math.min(1, 2400 / Math.max(1, expected));
  for (let i = 0; i < RW * RH; i++) {
    const label = p.labels[i];
    if (!label || p.kinds[label] !== 'woodland') continue;
    const d = p.depth[i];
    if (d < 90) continue;
    if (random(0, 1) > crownChance(d) * budget) continue;
    const radius = crownRadius(d) * random(.75, 1.3);
    const c = i % RW, r = (i - c) / RW;
    const x = c * 2 + random(0, 2), base = r * 2 + random(0, 2);
    const lift = Math.min(radius * 1.6, p.f * 5 / d);
    const cy = base - lift;
    // Skip a crown that would poke over nearer ground in the same slab.
    const top = Math.max(0, Math.floor((cy - radius) / 2)) * RW + c;
    if (p.depth[top] < d * .9) continue;
    const haze = 1 - Math.exp(-d / light.haze);
    const body = mix(mix('#5d7a45', '#476539', random(0, 1)), light.hazeColor, haze * .9);
    const variant = Math.floor(random(0, 3));
    const sx = (sunRight ? -1 : 1) * radius / 50;
    const markup = `<use href="#dem-crown-${variant}" transform="translate(${f1(x)} ${f1(cy)}) scale(${sx.toFixed(3)} ${(radius / 50 * random(.8, 1)).toFixed(3)})" fill="${body}"/>`;
    const slab = slabIndex(d);
    if (!crowns.has(slab)) crowns.set(slab, []);
    crowns.get(slab).push({ d, markup });
  }
  // Crown shapes in a 100-unit frame: body, sunlit cap (left), and shade (right) for the sun on the left.
  const crownShape = lobes => {
    const body = lobes.map(([x, y, r]) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`).join('');
    const cap = lobes.filter(([x, y]) => x < 8 && y < 6).map(([x, y, r]) => `M${x - r * .8 - 6} ${y - 6}a${r * .62} ${r * .62} 0 1 0 ${r * 1.24} 0a${r * .62} ${r * .62} 0 1 0 ${-r * 1.24} 0`).join('');
    const shade = lobes.filter(([x, y]) => x > -8 || y > 8).map(([x, y, r]) => `M${x + 2} ${y + r * .15}a${r * .78} ${r * .78} 0 1 0 ${r * 1.56} 0a${r * .78} ${r * .78} 0 1 0 ${-r * 1.56} 0`).join('');
    return `<path d="${body}"/><path d="${shade}" fill="#0c170d" opacity=".3"/><path d="${cap}" fill="#f4e7b0" opacity=".26"/>`;
  };
  const crownDefs = `<defs>${[
    [[-22, 6, 26], [8, -14, 30], [24, 10, 24], [-4, 18, 22]],
    [[-26, 2, 22], [0, -18, 26], [20, -2, 26], [4, 18, 24]],
    [[-16, -6, 30], [18, -8, 24], [10, 16, 24], [-20, 18, 18]],
  ].map((lobes, index) => `<g id="dem-crown-${index}">${crownShape(lobes)}</g>`).join('')}</defs>`;

  const terrain = slabs.map(({ s, markup }) => {
    let out = `<g data-slab="${s}">${markup}</g>`;
    if (hatch.has(s)) out += `<g fill="none" stroke-linecap="round" aria-label="Grass texture">${hatch.get(s)}</g>`;
    if (s === mistSlab) out += `<g id="dem-mist" aria-label="Valley mist">${mistMarkup}</g>`;
    const items = [...(crowns.get(s) ?? []), ...(byBand.get(s) ?? []).map(plant => ({ d: plant.d, plant }))];
    if (items.length) out += items.sort((a, b) => b.d - a.d).map(item => item.markup ?? plantMarkup(item.plant)).join('');
    return out;
  }).join('');

  // Glints on visible lake water.
  let glints = '';
  for (let i = 0; i < 260; i++) {
    const c = Math.floor(random(0, RW)), r = Math.floor(random(0, RH));
    const label = p.labels[r * RW + c];
    if (!label || (p.kinds[label] !== 'water' && p.kinds[label] !== 'reflection')) continue;
    const d = p.depth[r * RW + c];
    const length = Math.max(3, 60 / Math.sqrt(d)) * random(.6, 1.6);
    glints += `<path class="dem-glint" d="M${f1(c * 2)} ${f1(r * 2)}h${f1(length)}" stroke="#eef4f2" stroke-width="${Math.max(.5, Math.min(1.6, 40 / d)).toFixed(2)}" opacity=".1"`
      + ` style="--o:${random(.35, .8).toFixed(2)};--t:${random(2.2, 3.6).toFixed(2)}s;--d:${random(0, 2).toFixed(2)}s"/>`;
  }

  // Sky and sun. The sun disc only appears when it lies inside the view.
  const relative = ((light.sunAzimuth - view.heading + 540) % 360) - 180;
  const sunX = W / 2 + p.f * Math.tan(relative * Math.PI / 180);
  const sunY = p.horizon - p.f * Math.tan(light.sunAltitude * Math.PI / 180);
  const sunVisible = Math.abs(relative) < 70 && sunX > -80 && sunX < W + 80;
  let clouds = '';
  for (let i = 0; i < 7; i++) {
    const y = random(12, p.horizon - 30);
    clouds += `<g class="dem-drift" style="--from:${f1(-drift)}px;--to:${f1(drift)}px;--t:${random(8, 12).toFixed(2)}s">`
      + `<ellipse cx="${f1(random(-80, W + 80))}" cy="${f1(y)}" rx="${f1(random(90, 260))}" ry="${f1(random(10, 26))}" fill="#f4f1ea" opacity="${random(.25, .6).toFixed(2)}" filter="url(#dem-soft)"/></g>`;
  }
  const sky = `<defs><linearGradient id="dem-sky" x2="0" y2="1"><stop stop-color="${light.sky[0]}"/>`
    + `<stop offset="${(p.horizon / H).toFixed(2)}" stop-color="${light.sky[1]}"/><stop offset="1" stop-color="${light.sky[1]}"/></linearGradient>`
    + `<radialGradient id="dem-sun"><stop stop-color="#fffbe8"/><stop offset=".12" stop-color="#fff4cf" stop-opacity=".9"/>`
    + `<stop offset="1" stop-color="#ffe7b0" stop-opacity="0"/></radialGradient></defs>`
    + `<rect width="${W}" height="${H}" fill="url(#dem-sky)"/>`
    + (sunVisible ? `<circle cx="${f1(sunX)}" cy="${f1(sunY)}" r="70" fill="url(#dem-sun)"/>` : '')
    + `<g id="dem-clouds" aria-label="Drifting cloud">${clouds}</g>`;

  // Mini-map: contours and lakes in grid units, flipped so north is up, with the view cone.
  const cone = [-1, 1].map(side => {
    const a = view.heading * Math.PI / 180 + side * view.fov / 2;
    return `${f1(view.x + Math.sin(a) * 160)} ${f1(t.ny - view.y - Math.cos(a) * 160)}`;
  });
  const scale = 150 / Math.max(t.nx, t.ny);
  const ground = Math.round(sampleHeight(t, view.x, view.y));
  const target = base.lake ? `Toward ${base.lake.split(' / ')[0]}` : base.woods ? 'Into the Polylepis' : 'Across the massif';
  const minimap = `<g id="dem-minimap" aria-label="Where this view stands" transform="translate(${W - 170} 14)">
    <rect x="-7" y="-7" width="166" height="192" rx="7" fill="#1b211d" opacity=".74"/>
    <g transform="scale(${scale.toFixed(4)})"><use href="#dem-map"/>
      <path d="M${f1(view.x)} ${f1(t.ny - view.y)}L${cone[0]}L${cone[1]}Z" fill="#f4d78b" opacity=".35"/>
      <circle cx="${f1(view.x)}" cy="${f1(t.ny - view.y)}" r="7" fill="#f4d78b" stroke="#1b211d" stroke-width="3"/></g>
    <text x="0" y="164" fill="#eef1e8" font-family="Avenir Next, Segoe UI, sans-serif" font-size="11" font-weight="600">${target}</text>
    <text x="0" y="178" fill="#c3cbbf" font-family="Avenir Next, Segoe UI, sans-serif" font-size="10">${ground.toLocaleString('en-US')} m · facing ${compassName(view.heading)}</text></g>`;

  const markup = `${crownDefs}<g id="dem-sky-layer" aria-label="Sky">${sky}</g>
  <g id="dem-terrain" aria-label="Terrain from the DEM, planted by zone">${terrain}</g>
  <g id="dem-glints" aria-label="Light on the lakes">${glints}</g>
  ${minimap}`;
  return {
    markup, view, light, plants: plants.length,
    summary: `${target}, from ${ground.toLocaleString('en-US')} m facing ${compassName(view.heading)}.`,
    sky: light.sky,
  };
}
