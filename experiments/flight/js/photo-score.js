// Three stars for a species photo. The first is always earned with the
// record itself, so a distant or awkward shot still fills the page.
//   Found  · the camera can name it
//   Close  · it fills a good part of the picture
//   Framed · all of it is in the picture, on the crosshair or a third
export const STAR_GOAL = 3;
const CLOSE = .22;
const EDGE = .012;
const thirds = [1/3, 2/3];

export function ratePhoto(bounds, { plant = false } = {}) {
  if (!bounds) return { stars: 1, close: false, framed: false, tip: 'close' };
  const { x, y, width, height } = bounds;
  const size = Math.max(width, height);
  const cx = x + width/2, cy = y + height/2;
  const whole = x > EDGE && y > EDGE && x + width < 1 - EDGE && y + height < 1 - EDGE;
  const centred = Math.hypot(cx - .5, cy - .5) <= .15;
  const third = thirds.some(a => thirds.some(b => Math.hypot(cx - a, cy - b) <= .11));
  const close = size >= CLOSE;
  // A tree or a wall of moss can be larger than any frame. There the
  // composition is the part of it on the crosshair.
  const inside = plant && size > .8 && x < .4 && y < .4 && x + width > .6 && y + height > .6;
  const framed = inside || (whole && (centred || third));
  return { stars: 1 + Number(close) + Number(framed), close, framed,
    tip: !close ? 'close' : !framed ? (whole ? 'centre' : 'whole') : null };
}

export const tips = Object.freeze({
  close: 'Get closer or zoom in for another star',
  whole: 'Fit all of it in the picture for another star',
  centre: 'Put it on the crosshair for another star',
});

export const clampStars = value => Math.max(1, Math.min(STAR_GOAL, Math.round(Number(value)) || 1));
export const starText = (stars, goal = STAR_GOAL) => '★'.repeat(stars) + '☆'.repeat(Math.max(0, goal - stars));
export const starLabel = stars => stars + ' of ' + STAR_GOAL + ' stars';

// Records written before ratings existed keep their first star.
export const pageStars = page => page ? clampStars(page.stars ?? 1) : 0;

const ranks = [
  [0, 'Newcomer'], [5, 'Trail walker'], [15, 'Keen eye'], [30, 'Lake watcher'], [50, 'Field naturalist'],
  [80, 'Páramo guide'], [115, 'Forest listener'], [150, 'Keeper of the lakes'], [187, 'Voice of Cajas'],
];
// The last rank is always the whole list, even if more species are added.
export function rankFor(total, size = 187) {
  const steps = ranks.map(([at, name], i) => [i === ranks.length - 1 ? size : at, name]);
  let index = 0;
  while (index + 1 < steps.length && total >= steps[index + 1][0]) index++;
  const next = steps[index + 1];
  return { index, name: steps[index][1], from: steps[index][0],
    next: next && { name: next[1], at: next[0], left: next[0] - total } };
}

// What one saved exposure changed, in the order worth announcing.
export function photoGains({ added = [], improved = [], fresh = [], heard } = {}) {
  const gains = [];
  for (const id of added) if (heard?.has(id)) gains.push({ kind: 'voice', id, text: 'Matches a call you heard' });
  for (const { id } of improved) gains.push({ kind: 'best', id, text: 'Your best photo yet' });
  for (const { id, behaviors } of fresh) gains.push({ kind: 'behavior', id,
    text: (behaviors.length > 1 ? 'New behaviors · ' : 'New behavior · ') + behaviors.join(', ') });
  return gains;
}
