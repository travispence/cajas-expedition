import test from 'node:test';
import assert from 'node:assert/strict';
import { ratePhoto, tips, clampStars, starText, starLabel, pageStars, rankFor, photoGains } from '../js/photo-score.js';
import { species } from '../js/nature-guide.js';

const box = (cx, cy, width, height = width) => ({ x: cx - width/2, y: cy - height/2, width, height });

test('every named subject earns a star, then size and composition earn the others', () => {
  assert.equal(ratePhoto(box(.2, .2, .05)).stars, 1);
  assert.deepEqual(ratePhoto(box(.5, .5, .1)), { stars: 2, close: false, framed: true, tip: 'close' });
  assert.deepEqual(ratePhoto(box(.5, .5, .4)), { stars: 3, close: true, framed: true, tip: null });
  assert.equal(ratePhoto(box(1/3, 2/3, .3)).stars, 3, 'a third is as good as the centre');
  assert.deepEqual(ratePhoto(box(.9, .5, .4)), { stars: 2, close: true, framed: false, tip: 'whole' });
  assert.equal(ratePhoto(box(.5, .22, .3)).tip, 'centre');
  for (const tip of ['close', 'whole', 'centre']) assert.ok(tips[tip]);
});
test('a plant larger than the picture is framed by the part under the crosshair', () => {
  const tree = box(.5, .5, 1.6);
  assert.equal(ratePhoto(tree, { plant: true }).stars, 3);
  assert.equal(ratePhoto(tree).stars, 2, 'an animal still has to fit');
  assert.equal(ratePhoto(null).stars, 1);
});
test('older records and damaged values keep between one and three stars', () => {
  assert.equal(pageStars(undefined), 0);
  assert.equal(pageStars({}), 1);
  assert.equal(pageStars({ stars: 3 }), 3);
  assert.deepEqual([0, 9, 'two', NaN, 2.2].map(clampStars), [1, 3, 1, 1, 2]);
  assert.equal(starText(2), '★★☆');
  assert.equal(starLabel(2), '2 of 3 stars');
});
test('ranks climb with the life list and finish with its last entry', () => {
  const size = species.size;
  assert.equal(size, 225);
  assert.equal(rankFor(size - 1).next.at, size);
  let previous = -1;
  for (let total = 0; total <= size; total++) {
    const rank = rankFor(total, size);
    assert.ok(rank.index >= previous && rank.from <= total);
    if (rank.next) assert.equal(rank.next.left, rank.next.at - total);
    assert.equal(!rank.next, total === size);
    previous = rank.index;
  }
  assert.equal(rankFor(210, 210).next, undefined);
  assert.ok(rankFor(187, 210).next);
});
test('a saved photo reports a matched call before a better picture or behavior', () => {
  const gains = photoGains({ added: ['a', 'b'], heard: new Map([['b', {}]]),
    improved: [{ id: 'c', from: 1, stars: 3 }], fresh: [{ id: 'd', behaviors: ['Feeding', 'Calling'] }] });
  assert.deepEqual(gains.map(g => g.kind + ':' + g.id), ['voice:b', 'best:c', 'behavior:d']);
  assert.match(gains[1].text, /best photo/i);
  assert.match(gains[2].text, /behaviors · Feeding, Calling/);
  assert.deepEqual(photoGains(), []);
});
