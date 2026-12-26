// A small synthetic valley for the bird sandbox and the headless wildlife
// check: a pond, open turf, a shrubby slope, and perches like Flight World's
// (boulder tops, Polylepis crowns, flowering Puya spikes). It implements the
// same world interface that wildlife.js and sound.js use.

import { COVER, COVER_NAMES } from './scenery.js';

const sampleCoverClass = x=>x < -40 ? COVER.shrubAndHerb : COVER.paramo;
export const POND = { x: 30, z: -14, r: 24, level: -.3 };
export const SIZE = 300;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

export function terrain(x, z) {
  const base = 1.2 + .8 * Math.sin(x * .031) * Math.cos(z * .027) + .25 * Math.sin(x * .13 + z * .09) + Math.max(0, -x - 40) * .04;
  return lerp(base, POND.level - 1.6, smooth(POND.r + 6, POND.r - 6, Math.hypot(x - POND.x, z - POND.z)));
}
const inPond = (x, z) => Math.hypot(x - POND.x, z - POND.z) < POND.r;

// Boulders by the caracaras' turf and the cinclodes' shore, Polylepis near the
// finches, flowering Puya on the shrubby slope.
const ROCKS = [[-14, 36, .9], [-27, 23, 1.1], [-8, 26, .7], [39, 17, .8], [22, 19, .7], [4, -32, .8]];
const TREES = [[-2, -49, 5.2], [-19, -33, 6.4], [-60, 24, 5.6], [-70, -2, 4.8]];
const PUYAS = [[-53, 3, 2.3], [-67, 15, 2.7], [-58, 18, 2.1]];

export const PERCHES = [
  ...ROCKS.map(([x, z, h], i) => ({ id: `rock:${i}`, kind: 'rock', x, z, y: terrain(x, z) + h, height: h, size: h * 1.6 })),
  ...TREES.map(([x, z, h], i) => {
    const y = terrain(x, z);
    // Six branch tips around the top of the crown.
    const points = Array.from({ length: 6 }, (_, k) => {
      const a = k / 6 * Math.PI * 2 + i, r = h * (.16 + (k % 2) * .07);
      return { x: x + Math.cos(a) * r, y: y + h * (.9 - (k % 3) * .04), z: z + Math.sin(a) * r };
    });
    return { id: `tree:${i}`, kind: 'tree', x, z, y: y + h, height: h, points };
  }),
  ...PUYAS.map(([x, z, h], i) => {
    const y = terrain(x, z);
    const flowers = Array.from({ length: 5 }, (_, k) => {
      const a = k * 2.4 + i;
      return { x: x + Math.cos(a) * .14, y: y + h * (.62 + k * .07), z: z + Math.sin(a) * .14 };
    });
    return { id: `puya:${i}`, kind: 'puya', x, z, y: y + h, height: h, top: { x, y: y + h + .05, z }, flowers };
  }),
];

export const world = {
  width: SIZE, depth: SIZE,
  sampleHeight(x, z) {
    // Boulder tops are part of the ground, as in Flight World.
    let h = terrain(x, z);
    for (const p of PERCHES) if (p.kind === 'rock' && Math.hypot(x - p.x, z - p.z) < p.size * .45) h = Math.max(h, p.y - (Math.hypot(x - p.x, z - p.z) / (p.size * .45)) ** 2 * p.height * .4);
    return h;
  },
  sampleWater: inPond,
  sampleWaterLevel: (x, z) => inPond(x, z) ? POND.level : undefined,
  sampleCoverClass, sampleLandCover: x=>COVER_NAMES[sampleCoverClass(x)],
  perchesNear: (x, z, range) => PERCHES.filter(p => Math.hypot(p.x - x, p.z - z) <= range),
};
