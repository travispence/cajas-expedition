// Spectacled / Andean bear (Tremarctos ornatus).
// Adapted from Majid Manzarpour's procedural brown bear, preserving its SDF,
// skinned plantigrade skeleton, facial anatomy and shell-fur renderer.
// The proportions and animation are an authored visual approximation.
import { bearRig, HEAD_O } from './rig.js';
import { sculptBear, eyeOf } from './sculpt.js';
import { bearRegions } from './regions.js';
import { bearCoat } from './coat.js';
import { motion } from './motion.js';
import { bearClaws } from './claws.js';

export default {
  id: 'spectacled-bear',
  name: 'Spectacled bear',
  latin: 'Tremarctos ornatus',
  group: 'paws',
  plan: 'quadruped',
  covering: 'fur',
  variants: [{ id: 'andean', name: 'Andean / spectacled bear', latin: 'Tremarctos ornatus' }],
  variation(R, o) {
    const sex = o.sex || (R() < 0.5 ? 'male' : 'female');
    const age = o.age || 'adult';
    const juv = age === 'juvenile' ? 1 : 0;
    const g = () => (R() + R() + R() - 1.5) / 1.5;
    const male = sex === 'male';
    return {
      sex, age, juv,
      variant: 'andean', coat: 'black',
      size: (male ? 0.94 : 0.83) * (1 + 0.025 * g()) * (juv ? 0.48 : 1),
      muzzle: (0.76 + 0.025 * g()) * (juv ? 0.75 : 1),
      headW: (male ? 1.08 : 1.04) * (1 + 0.02 * g()),
      ear: (1.12 + 0.045 * g()) * (juv ? 1.2 : 1),
      dish: 0.22,
      hump: 0,
      girth: (male ? 0.96 : 0.91) * (1 + 0.025 * g()),
      claw: 0.68 * (1 + 0.06 * g()),
      tail: 0.86,
      shag: 1.02 + 0.05 * g(),
      bleach: 0, collar: 0, coatWarmth: 0, coatLightness: 0,
      coatSeed: Math.floor(R() * 1000000),
      spectacleSeed: Math.floor(R() * 1000000),
      spectacleWidth: 1 + 0.12 * g(),
      bibWidth: 1 + 0.1 * g(),
      minThick: 0.005,
      warps: [
        { type: 'legs', k: 1.015 + 0.01 * g(), top: 0.5 },
        { type: 'length', k: 0.94 + 0.01 * g(), z0: -0.35, z1: 0.33 },
        { type: 'scaleAbout', c: HEAD_O, k: 1.09 * (juv ? 1.28 : 1), r0: 0.13, r1: 0.3 },
      ],
    };
  },
  rig: bearRig,
  sculpt: sculptBear,
  regions: bearRegions,
  coat: bearCoat,
  surfaces: bearClaws,
  eyeSpecs: (params) => [1, -1].map((side) => ({ side, spec: eyeOf(params), headOrigin: HEAD_O, bone: 'head', look: EYE_LOOK })),
  motion: {
    ...motion,
    // Retain the inherited gait mechanics; keep the resting head a little higher
    // so the characteristic cream facial pattern reads in the wildlife viewer.
    head: {
      ...motion.head,
      carriage: [[0, -0.035, 0.03, 0.24], [1, -0.075, 0.04, 0.35], [2.3, -0.09, 0.05, 0.35], [4.5, -0.1, 0.08, 0.3], [9, -0.1, 0.11, 0.28]],
    },
  },
  render: {
    markColor: [0.008, 0.007, 0.006],
    strandDensity: 650,
    clumpDensity: 0.7,
    clumpLen: [0.003, 0.026],
    fins: false,
    shellShadowRoot: 1,
  },
};

export const EYE_LOOK = {
  pupil: 'round', lids: 'mammal',
  iris: { inner: [0.02, 0.012, 0.007], mid: [0.032, 0.019, 0.011], hi: [0.05, 0.03, 0.016], outer: [0.012, 0.0075, 0.0045] },
  sclera: { color: [0.06, 0.042, 0.03], visible: false },
  lidColor: [0.012, 0.01, 0.009],
  pupilSize: [0.26, 0.44], cornea: 0.15, envSpecular: 0.1,
};
