import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceProgress, checkpointProgress, createProgress, loadProgress, saveProgress } from './js/expedition-progress.js';

const walk = { x: 340, y: 920, z: -520, heading: 1, pitch: -.1, mode: 'walk' };
const flight = { ...walk, y: 1150, mode: 'flight' };
const photo = { subject: 'unidas', location: { x: walk.x, z: walk.z }, fileName: 'Laguna-Unidas.png', atmosphere: 'daylight', sceneTime: '2026-06-15T12:50' };
const sky = { figure: 'yacana', sceneTime: '2026-06-16T01:30:00.000Z' };
const observedAt = Date.UTC(2026, 10, 30, 12);
const steps = [['toreadora', walk], ['unidas', walk], ['photo', walk, photo], ['ridge', flight], ['lookout', flight], ['sky', walk, sky]];
function run(count, progress = createProgress(walk)) {
  for (const [id, pose, details] of steps.slice(0, count)) progress = advanceProgress(progress, id, pose, details, observedAt);
  return progress;
}

function storage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

test('only the next objective in the required movement mode advances', () => {
  let state = createProgress(walk);
  for (const [id, pose, details] of steps) {
    const previous = state;
    const before = structuredClone(previous);
    assert.equal(advanceProgress(state, 'unknown', pose), state);
    if (id !== 'sky') assert.equal(advanceProgress(state, id, pose.mode === 'walk' ? flight : walk, details), state);
    state = advanceProgress(state, id, pose, details, observedAt);
    assert.equal(state.completed.at(-1), id);
    assert.equal(advanceProgress(state, id, pose, details), state);
    assert.deepEqual(previous, before);
  }
  assert.deepEqual(state.completed, steps.map(([id]) => id));
  assert.deepEqual(state.journal[2], { id: 'photo', timestamp: observedAt, ...photo });
  assert.deepEqual(state.journal[5], { id: 'sky', timestamp: observedAt, ...sky });
  assert.notEqual(state.journal[2].location, photo.location);
});

test('photo and sky events require usable journal metadata', () => {
  const atPhoto = run(2);
  for (const details of [undefined, {}, { ...photo, subject: 'unknown' }, { ...photo, fileName: '' },
    { ...photo, fileName: 'broken/photo.png' }, { ...photo, location: { x: 1e9, z: 0 } },
    { ...photo, sceneTime: '2026-02-30T12:50' }, { ...photo, atmosphere: 'unknown' }])
    assert.equal(advanceProgress(atPhoto, 'photo', walk, details), atPhoto);
  assert.equal(advanceProgress(atPhoto, 'photo', walk, { ...photo, sceneTime: observedAt }).completed.length, 3);
  const atSky = run(5);
  for (const details of [undefined, {}, { ...sky, figure: 'mayu' }, { ...sky, sceneTime: NaN }])
    assert.equal(advanceProgress(atSky, 'sky', flight, details), atSky);
});

test('replaying resets the route and keeps first discoveries', () => {
  const original = run(6);
  const replay = createProgress(walk, original);
  assert.deepEqual(replay.completed, []);
  assert.deepEqual(replay.pose, walk);
  assert.deepEqual(replay.journal, original.journal);
  assert.notEqual(replay.journal[2].location, original.journal[2].location);
  assert.deepEqual(run(6, replay).journal, original.journal);
});

test('safe checkpoints round-trip independently of preferences', () => {
  const store = storage();
  store.setItem('cajas-explorer-preferences-v2', 'preferences');
  assert.deepEqual(loadProgress(store), { status: 'empty', progress: null });
  const state = run(5);
  const pose = { ...walk, sceneTime: sky.sceneTime };
  const updated = checkpointProgress(state, pose);
  assert.deepEqual(updated.pose, pose);
  assert.equal(saveProgress(updated, store), true);
  assert.deepEqual(loadProgress(store), { status: 'ok', progress: updated });
  assert.equal(store.getItem('cajas-explorer-preferences-v2'), 'preferences');
  for (const change of [{ x: Infinity }, { z: 9940.1 }, { y: 8001 }, { pitch: 4 }, { mode: 'orbit' }])
    assert.equal(checkpointProgress(updated, { ...walk, ...change }), updated);
  assert.equal(checkpointProgress(state, { ...walk, sceneTime: 'invalid' }).pose.sceneTime, undefined);
  // The east strip includes x=12000. The west boundary has not moved.
  const valley = { ...updated, pose: { ...walk, x: 12000 } };
  store.setItem('cajas-expedition', JSON.stringify(valley));
  assert.deepEqual(loadProgress(store), { status: 'ok', progress: valley });
  for (const x of [-10000.1,13200.1]) {
    store.setItem('cajas-expedition', JSON.stringify({ ...updated, pose: { ...walk, x } }));
    assert.deepEqual(loadProgress(store), { status: 'ok', progress: { ...updated, pose: null } });
  }
});

test('corrupt or unsupported saves survive a normal save attempt', () => {
  const store = storage();
  const state = run(3);
  const invalid = [
    ['invalid', ''], ['invalid', '{'], ['invalid', JSON.stringify({ ...state, completed: ['photo'] })],
    ['invalid', JSON.stringify({ ...state, journal: state.journal.slice(0, 2) })],
    ['invalid', JSON.stringify({ ...state, journal: [...state.journal, state.journal[0]] })],
    ['invalid', JSON.stringify({ ...state, journal: state.journal.map(entry => ({ ...entry, timestamp: 'yesterday' })) })],
    ['unsupported', JSON.stringify({ ...state, schemaVersion: 2 })],
    ['unsupported', JSON.stringify({ ...state, expeditionVersion: 2 })],
  ];
  for (const [status, raw] of invalid) {
    store.setItem('cajas-expedition', raw);
    assert.deepEqual(loadProgress(store), { status, progress: null });
    assert.equal(saveProgress(state, store), false);
    assert.equal(store.getItem('cajas-expedition'), raw);
    assert.equal(saveProgress(createProgress(walk), store, { replaceExisting: true }), true);
    assert.deepEqual(loadProgress(store).progress, createProgress(walk));
  }
});

test('read denial and quota failure leave in-memory play usable', () => {
  const denied = { getItem() { throw new Error('Storage denied'); } };
  const full = { getItem: () => null, setItem() { throw new Error('Quota exceeded'); } };
  const state = createProgress(walk);
  assert.deepEqual(loadProgress(denied), { status: 'unavailable', progress: null });
  assert.equal(saveProgress(state, denied), false);
  assert.equal(saveProgress(state, full), false);
  assert.equal(advanceProgress(state, 'toreadora', walk).completed.length, 1);
});

test('a tab with an older checkpoint cannot overwrite a later photograph', () => {
  const store = storage();
  const atLake = run(2);
  assert(saveProgress(atLake, store, {expected:null}));
  const otherTab = loadProgress(store).progress;
  const captured = advanceProgress(atLake, 'photo', walk, photo);
  assert(saveProgress(captured, store, {expected:atLake}));
  assert.equal(saveProgress(checkpointProgress(otherTab, {...walk, x:360}), store, {expected:otherTab}), false);
  assert.deepEqual(loadProgress(store).progress, captured);
});
