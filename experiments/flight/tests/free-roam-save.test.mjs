import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFreeRoamSave, FREE_ROAM_KEY } from '../js/free-roam-save.js';

const world = {
  width: 1000,
  depth: 900,
  baseElevation: 3000,
  sampleHeight: x => x > 300 ? 100 + (x - 300) * 3 : 100,
  sampleWater: x => x > 150 && x < 220,
  sampleWaterLevel: x => x > 150 && x < 220 ? 125 : undefined,
};
const walk = { mode: 'walk', x: 60, y: 101.85, z: 40, heading: 0, pitch: -0.22 };
const flight = { ...walk, mode: 'flight', y: 144 };

function memoryStorage(entries = []) {
  const values = new Map(entries);
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}
const encoded = (pose, version = 1) => JSON.stringify({ version, pose });
const stored = pose => memoryStorage([[FREE_ROAM_KEY, encoded(pose)]]);

test('a first visit starts empty and a new visit finds the saved ground location', () => {
  const storage = memoryStorage([['cajas-expedition', 'guided journal']]);
  const save = createFreeRoamSave(world, { storage });
  assert.equal(save.initialPose, null);
  assert.equal(save.record({ ...walk, y: 110 }), true);
  assert.deepEqual(createFreeRoamSave(world, { storage }).initialPose, walk);
  assert.equal(storage.getItem('cajas-expedition'), 'guided journal');
});

test('an airborne resume preserves altitude and heading without flight momentum', () => {
  const storage = memoryStorage();
  const save = createFreeRoamSave(world, { storage });
  const aboveLake = { ...flight, x: 175 };
  assert.equal(save.record({ ...aboveLake, cruising: true, actualSpeed: 60, bank: .5 }), true);
  assert.deepEqual(createFreeRoamSave(world, { storage }).initialPose, aboveLake);
  assert.equal(save.record({ ...aboveLake, y: 126 }, { force: true }), false);
  assert.deepEqual(save.lastPose, aboveLake);
  assert.deepEqual(createFreeRoamSave(world, { storage }).initialPose, aboveLake);
});

test('a perched condor can resume on dry walkable ground', () => {
  const storage = memoryStorage();
  const save = createFreeRoamSave(world, { storage });
  assert.equal(save.record({ ...flight, y: 102 }, { perched: true }), true);
  assert.deepEqual(createFreeRoamSave(world, { storage }).initialPose, walk);
  assert.equal(save.record({ ...flight, x: 175, y: 127 }, { perched: true, force: true }), false);
});

test('walking into a mapped stream keeps the last dry bank for the next visit', () => {
  const streamed = { ...world, streams: { contains: (x, z) => x === 68 && z === walk.z } };
  const storage = stored(walk);
  const inStream = { ...walk, x: 68 };
  assert.equal(createFreeRoamSave(streamed, { storage }).record(inStream, { force: true }), false);
  assert.deepEqual(createFreeRoamSave(streamed, { storage }).initialPose, walk);
  assert.equal(createFreeRoamSave(streamed, { storage: stored(inStream) }).initialPose, null);
});

test('unusable saved coordinates and view modes fall back without changing the stored value', () => {
  for (const pose of [
    { ...walk, x: 175 },
    { ...walk, x: 320 },
    { ...walk, x: 440 },
    { ...walk, z: -390 },
    { ...walk, y: -4000 },
    { ...walk, pitch: '0' },
    { ...walk, heading: 7 },
    { ...walk, mode: 'orbit' },
    { ...flight, x: 175, y: 125 },
    { ...flight, y: 8001 },
  ]) {
    const storage = stored(pose);
    assert.equal(createFreeRoamSave(world, { storage }).initialPose, null);
    assert.equal(storage.getItem(FREE_ROAM_KEY), encoded(pose));
  }
});

test('periodic saves are throttled and an exit flush can record a small final move', () => {
  let time = 0;
  const storage = memoryStorage();
  const save = createFreeRoamSave(world, { storage, now: () => time });
  assert.equal(save.record(walk), true);
  time = 500;
  assert.equal(save.record({ ...walk, x: 80 }), false);
  time = 3000;
  assert.equal(save.record({ ...walk, x: 61 }), false);
  time = 6000;
  assert.equal(save.record({ ...walk, x: 80 }), true);
  assert.equal(save.record({ ...walk, x: 81 }, { force: true }), true);
  assert.equal(save.record({ ...walk, x: 81 }, { force: true }), false);
  assert.equal(createFreeRoamSave(world, { storage }).initialPose.x, 81);
});

test('a stale tab cannot overwrite a position saved by a newer tab', () => {
  const storage = stored(walk);
  const stale = createFreeRoamSave(world, { storage });
  const current = createFreeRoamSave(world, { storage });
  assert.equal(current.record({ ...walk, x: 70 }, { force: true }), true);
  assert.equal(stale.record({ ...walk, x: 120 }, { force: true }), false);
  assert.equal(createFreeRoamSave(world, { storage }).initialPose.x, 70);
});

test('corrupt storage recovers on a deliberate save and newer schema versions remain intact', () => {
  const storage = memoryStorage([[FREE_ROAM_KEY, '{junk']]);
  const save = createFreeRoamSave(world, { storage });
  assert.equal(save.initialPose, null);
  assert.equal(save.record(walk, { force: true }), true);
  assert.deepEqual(createFreeRoamSave(world, { storage }).initialPose, walk);

  storage.setItem(FREE_ROAM_KEY, encoded(walk, 2));
  const future = createFreeRoamSave(world, { storage });
  assert.equal(future.initialPose, null);
  assert.equal(future.record({ ...walk, x: 70 }, { force: true }), false);
  assert.equal(storage.getItem(FREE_ROAM_KEY), encoded(walk, 2));
});

test('blocked browser storage does not stop the current visit', () => {
  const denied = createFreeRoamSave(world, { storage: { getItem() { throw new Error('Denied'); } } });
  assert.equal(denied.initialPose, null);
  assert.equal(denied.record(walk, { force: true }), false);
  const full = createFreeRoamSave(world, { storage: {
    getItem: () => encoded(walk),
    setItem() { throw new Error('Quota'); },
  } });
  assert.deepEqual(full.initialPose, walk);
  assert.equal(full.record({ ...walk, x: 70 }, { force: true }), false);
});
