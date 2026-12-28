import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSoundscape } from '../js/sound.js';
import { SPECIES, GUIDE_IDS } from '../js/birds.js';

const load = file => JSON.parse(readFileSync(new URL('../data/audio/' + file, import.meta.url)));
const original = { ...load('manifest.json'), ambient: {}, frogs: null };
const extra = load('avifauna/catalog.json');
const settle = () => new Promise(resolve => setImmediate(resolve));
const bird = kind => ({ kind, sp: SPECIES[kind], mode: 'perch', x: 907, y: 3430, z: 400 });

async function field(t) {
  const events = [], starts = [];
  let now = 0, ctx;
  t.mock.method(performance, 'now', () => now);
  t.mock.method(Math, 'random', () => .75);
  t.mock.method(globalThis, 'fetch', async url => ({
    ok: true, json: () => url.pathname.endsWith('manifest.json') ? original : extra,
    arrayBuffer: () => url.pathname,
  }));
  const param = () => ({ setTargetAtTime() {}, cancelScheduledValues() {} });
  const connect = node => node;
  class AudioContext extends EventTarget {
    constructor() { super(); ctx = this; }
    currentTime = 0;
    state = 'running';
    listener = { setPosition() {}, setOrientation() {} };
    createGain() { return { connect, gain: param() }; }
    createDynamicsCompressor() { return { connect, threshold: {}, knee: {}, ratio: {} }; }
    decodeAudioData(file) { return { file, duration: 2 }; }
    createBufferSource() {
      return { connect, playbackRate: {}, stop() {}, start() {
        if (ctx.blocked) throw new Error('blocked');
        starts.push(this.buffer.file);
      }};
    }
  }
  class PannerNode {
    constructor(ctx, options) { Object.assign(this, options); }
    connect = connect;
    positionX = param();
    positionY = param();
    positionZ = param();
  }
  for (const [key, value] of Object.entries({ window: { AudioContext }, PannerNode })) {
    const prior = globalThis[key];
    globalThis[key] = value;
    t.after(() => { if (prior === undefined) delete globalThis[key]; else globalThis[key] = prior; });
  }
  const world = { sampleHeight: () => 3428, sampleWater: () => false };
  const wildlife = { enabled: true, birds: new Set(), trailResidents: [] };
  const camera = { position: {x: 900, y: 3430, z: 400}, getWorldDirection: () => ({x: 1, y: 0, z: 0}) };
  const sound = createSoundscape({ world, wildlife, onBirdHeard: e => events.push(e) });
  await sound.credits();
  await sound.unlock();
  function tick(timeScale = 1) { now += 61000; sound.update(.1, { camera, timeScale }); }
  return { sound, events, starts, tick, wildlife, camera, ctx };
}

test('a nearby #63 calls naturally and reports the exact playable recording after start', async t => {
  const { sound, starts, events, wildlife, tick } = await field(t);
  const toucan = bird(GUIDE_IDS[63]);
  assert.equal(toucan.kind, 'mountain-toucan');
  const previews = await sound.fieldRecordings(toucan.kind);
  wildlife.birds.add(toucan);
  tick();
  tick();
  assert.deepEqual(events, []);
  await settle();
  assert.equal(starts.length, 1);
  assert.ok(previews.some(clip => new URL(clip.url).pathname === starts[0]));
  const file = extra.birds[63].call.find(c => starts[0].endsWith(c.file)).file;
  assert.deepEqual(events, [{id: toucan.kind, file, x: 907, y: 3430, z: 400}]);
});

test('all field species can be heard, including flight-only birds and the two resident trail species', async t => {
  const { events, wildlife, tick } = await field(t);
  for (const [number, id] of Object.entries(GUIDE_IDS)) {
    if (!SPECIES[id]) continue;
    const b = bird(id), roles = extra.birds[number] ?? original.birds[id];
    if (!roles.call && !roles.song && roles.flight) b.mode = 'air';
    wildlife.birds.add(b);
    tick();
    tick();
    await settle();
    wildlife.birds.clear();
  }
  for (const id of ['andean-guan', 'turquoise-jay']) {
    wildlife.trailResidents = [bird(id)];
    for (let i = 0; i < 14; i++) tick();
    await settle();
  }
  const expected = Object.values(GUIDE_IDS).filter(id => id !== 'condor' && id !== 'turkey-vulture');
  assert.deepEqual(events.map(e => e.id).sort(), expected.sort());
});

test('manual, placed, guided and faint calls still play without granting a hearing', async t => {
  const { starts, events, wildlife, tick } = await field(t);
  wildlife.trailResidents.push({ ...bird('andean-guan'), callRequested: true });
  wildlife.birds.add({ ...bird('finch'), source: 'lab' });
  wildlife.birds.add({ ...bird('mountain-toucan'), source: 'study' });
  wildlife.birds.add({ ...bird('mountain-toucan'), x: 1000 });
  wildlife.birds.add(bird('turkey-vulture'));
  tick();
  tick();
  await settle();
  assert.equal(starts.length, 4);
  assert.deepEqual(events, []);
});

test('the current listener, mute and wildlife state are checked after loading', async t => {
  const { sound, events, wildlife, tick, camera, ctx, starts } = await field(t);
  wildlife.birds.add(bird('mountain-toucan'));
  tick();
  tick();
  camera.position.x = 1200;
  await settle();
  camera.position.x = 900;
  tick();
  sound.setVolume(0);
  await settle();
  sound.setVolume(.8);
  tick();
  tick(0);
  await settle();
  tick();
  wildlife.birds.clear();
  await settle();
  assert.equal(starts.length, 4);
  wildlife.birds.add(bird('finch'));
  tick();
  tick();
  ctx.blocked = true;
  await settle();
  ctx.blocked = false;
  tick();
  sound.setCalls(false);
  await settle();
  assert.equal(starts.length, 4);
  assert.deepEqual(events, []);
});
