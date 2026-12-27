// World metres, radians, fixed simulation clock. These are game camera paths.
// Reuse a named field walk or the game's terrain sampling, never a test scene.
export const paths = {
  grass: { walk: [3360, -2709, 2.14, -0.25], travel: 4.6, pan: 0.45 },
  macro: { walk: [3047, -2552, 2.4, -0.37], flower: true, pan: 0.19 },
  grove: { station: 600, travel: 4.7, pan: 0.69 },
  shore: { walk: [3202.73, -2103.64, -0.53, -0.25], pan: 0.74, travel: 1.45 },
  flight: { flight: [3018, -2642, 11, 2.49, -0.31], travel: 175, pan: 0.18 },
  vista: { flight: [-2980, 1860, 1690, 0.86, -0.25], absolute: true, pan: 1.23 },
  storm: { station: 600, travel: 3.4, pan: 0.69, at: 28.5, hour: 15.3 },
  browse: { walk: [3047, -2552, 2.4, -0.69], pan: 0.18, bites: true },
  taller: { station: 599, travel: 4.7, pan: 0.56, art: true },
  mire: { wetland: true, pan: 0.67 },
  rock: { rocks: true, pan: 0.68 },
  slope: { walk: [2858, -2448, -0.58, -0.25], travel: 5.1, pan: 0.56 },
  glade: { walk: [3349, -2753, -2.9, -0.05], travel: 3.4, pan: 0.95 },
};
export const categories = {
  meadow: 'grass',
  tussock: 'grass',
  tuft: 'grass',
  flower: 'grass',
  wood: 'grove',
  shore: 'shore',
  puya: 'grass',
  understory: 'rock',
  taller: 'taller',
  shrub: 'grass',
  cushion: 'grass',
  sedge: 'rock',
  rush: 'stream',
};
export const mixed = ['grass', 'grove', 'shore', 'flight', 'storm', 'rock'];
export const levels = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 10];

export const survey = {
  // At 180 steps these cover the top running pace, a low pass along the
  // hill and a boosted crossing. Keep pitch and bearing still so the
  // relative motion of a streaming edge is particularly easy to see.
  sprint: { walk: [3018, -2642, 2.49, -0.165], travel: 148.5, pan: 0, steady: true },
  glide: { flight: [3018, -2642, 19, 2.49, -0.195], travel: 360, pan: 0, steady: true },
  boost: { flight: [2880, -2920, 71, 2.49, -0.284], travel: 900, pan: 0, steady: true },
  stream: {
    walk: [5861.33726088547, 2888.715171594611, 3.134271866620719, -0.29536575700547185],
    pan: 0.42,
    travel: 2.3,
  },
};
