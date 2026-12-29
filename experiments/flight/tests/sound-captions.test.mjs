import test from 'node:test';
import assert from 'node:assert/strict';
import { CHIP_LIMIT, soundName, soundBearing, sideName, distanceName, createSoundFeed } from '../js/sound-captions.js';
import { species } from '../js/nature-guide.js';

const id = 'turquoise-jay', name = species.get(id).name;
const call = (extra = {}) => ({ kind: 'bird', id, role: 'call', duration: 1, ...extra });

test('a voice stays unidentified until its owner is photographed', () => {
  const unknown = soundName(call());
  assert.equal(unknown.title, 'Unidentified bird');
  assert.equal(unknown.state, 'unknown');
  assert.equal(soundName(call(), { heard: () => true }).state, 'heard');
  assert.doesNotMatch(JSON.stringify(soundName(call(), { heard: () => true })), new RegExp(name));
  assert.deepEqual([soundName(call(), { recorded: () => true })].map(s => [s.title, s.state])[0], [name, 'known']);
  assert.equal(soundName(call({ placed: true })).title, name, 'a bird chosen by name has nothing to hide');
  assert.equal(soundName({ kind: 'wings', id }).what, 'Wingbeats');
  assert.equal(soundName({ kind: 'splash', id }).title, 'Unidentified bird');
});
test('frogs need the chorus game, and weather is always named', () => {
  const frog = { kind: 'frog', id: 'gastrotheca' };
  assert.equal(soundName(frog).title, 'Unidentified frog');
  assert.equal(soundName(frog, { frogNamed: () => true }).title, 'Cuenca marsupial frog');
  assert.equal(soundName({ kind: 'thunder' }).title, 'Thunder');
  assert.equal(soundName({ kind: 'ambient', id: 'rain' }).title, 'Rain');
});
test('bearings follow the view through every quarter turn', () => {
  const eye = { x: 10, y: 5, z: -4 };
  for (const [fx, fz] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    const at = (forward, right) => ({ x: eye.x + fx*forward - fz*right, y: 5, z: eye.z + fz*forward + fx*right });
    const look = { x: fx, y: 0, z: fz };
    const near = (value, expected) => assert.ok(Math.abs(value - expected) < 1e-9, value + ' vs ' + expected);
    near(soundBearing(at(20, 0), eye, look).angle, 0);
    near(soundBearing(at(0, 20), eye, look).angle, Math.PI/2);
    near(soundBearing(at(0, -20), eye, look).angle, -Math.PI/2);
    near(Math.abs(soundBearing(at(-20, 0), eye, look).angle), Math.PI);
    near(soundBearing(at(12, 16), eye, look).distance, 20);
  }
  assert.ok(soundBearing({ x: 10, y: 40, z: -8 }, eye, { x: 0, z: -1 }).overhead);
  assert.equal(sideName(0), 'ahead');
  assert.equal(sideName(-1.5), 'to the left');
  assert.equal(sideName(3), 'behind you');
  assert.deepEqual([4, 47, 1240, Infinity].map(distanceName), ['Close by', '45 m', '1.2 km', '']);
});
test('one animal keeps one caption, and its wings never hide its voice', () => {
  const feed = createSoundFeed();
  feed.hear(call(), 0);
  feed.hear({ kind: 'wings', id, duration: 1 }, .5);
  assert.equal(feed.chips.length, 1);
  assert.equal(feed.chips[0].what, 'Call');
  feed.hear(call({ role: 'song' }), 2);
  assert.equal(feed.chips.length, 1);
  assert.equal(feed.chips[0].what, 'Song');
  assert.equal(feed.advance(3).length, 1);
  assert.equal(feed.advance(30).length, 0);
});
test('the list stays short and prefers voices to background sound', () => {
  const feed = createSoundFeed(), birds = [...species.keys()].filter(key => !key.includes(':')).slice(0, 6);
  feed.hear({ kind: 'ambient', id: 'rain', duration: 4 }, 0);
  birds.forEach((bird, i) => feed.hear(call({ id: bird, duration: 6 }), i * .1));
  assert.equal(feed.chips.length, CHIP_LIMIT);
  assert.ok(feed.chips.every(chip => chip.kind === 'bird'));
  // Weather speaks once, then keeps quiet for a while.
  const calm = createSoundFeed();
  assert.ok(calm.hear({ kind: 'ambient', id: 'rain' }, 0));
  calm.advance(20);
  assert.equal(calm.hear({ kind: 'ambient', id: 'rain' }, 40), null);
  assert.ok(calm.hear({ kind: 'ambient', id: 'rain' }, 120));
});
test('a new voice is marked, and a photograph renames the caption already on screen', () => {
  const recorded = new Set(), feed = createSoundFeed({ recorded: key => recorded.has(key) });
  assert.equal(feed.discover(id, 0), null);
  feed.hear(call(), 0);
  assert.equal(feed.discover(id, 0).fresh, true);
  assert.equal(feed.advance(5).length, 1);
  recorded.add(id);
  feed.rename();
  assert.equal(feed.chips[0].title, name);
  feed.clear();
  assert.equal(feed.chips.length, 0);
});
