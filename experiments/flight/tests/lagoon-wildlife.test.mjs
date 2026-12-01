import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from '../vendor/three.module.js';
import { fitShorelines } from '../js/shoreline.js';
import { createLagoonWildlife } from '../js/lagoon-wildlife.js';
import { sanitizePreferences } from '../js/preferences.js';

const dataPath = name => new URL('../data/' + name, import.meta.url);
const json = async name => JSON.parse(await readFile(dataPath(name)));
const meta = await json('terrain.json');
const shoreline = await json('shorelines.json');
const { nx, ny, cell } = meta;
const halfWidth = (nx - 1) * cell / 2;
const halfDepth = (ny - 1) * cell / 2;
const heights = new Float32Array(nx * ny);
const terrainBytes = await readFile(dataPath('terrain.bin'));
const terrain = new DataView(terrainBytes.buffer, terrainBytes.byteOffset, terrainBytes.byteLength);
for (let i = 0; i < heights.length; i++) heights[i] = (terrain.getUint16(i * 2, true) & 0x7fff) * .25;
const fitted = fitShorelines(shoreline, meta, heights, new Uint8Array(nx * ny));
const grid = (x, z) => [(x + halfWidth) / cell, (halfDepth - z) / cell];
const world = {
  lakes: meta.lakes.map((lake, i) => ({ ...lake, worldY: fitted.levels[i] - 3000 })),
  sampleWater: (x, z) => fitted.waterAt(...grid(x, z)) !== undefined,
  sampleHeight(x, z) {
    const [gx, gy] = grid(x, z);
    const ix = Math.floor(gx), iy = Math.floor(gy);
    const terrainHeight = fitted.heightAt(gx, gy, ix, iy, gx - ix + gy - iy <= 1 ? 0 : 1)
      ?? heights[Math.round(gy) * nx + Math.round(gx)];
    return terrainHeight - 3000;
  },
};

async function example(t, density) {
  t.mock.method(globalThis, 'fetch', async url => new Response(await readFile(url)));
  const camera = new THREE.PerspectiveCamera(65, 1.6);
  const wildlife = createLagoonWildlife(new THREE.Scene(), camera, world, { density });
  const { position, subject } = wildlife.prepareObservation(0);
  camera.position.copy(position).add(new THREE.Vector3(0, 1, 0));
  camera.lookAt(subject.x, subject.y, subject.z);
  const step = (time, pilot = position) => {
    wildlife.update(.05, time, pilot, true);
    return wildlife.diagnostics();
  };
  for (let i = 0; i < 50; i++) {
    if (step(0).flock.length) return { wildlife, position, step };
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  assert.fail('Teal model did not load');
}

test('teal count defaults conservatively and rejects a malformed stored count', () => {
  assert.equal(sanitizePreferences().tealCount, 8);
  assert.equal(sanitizePreferences({ tealCount: 32 }).tealCount, 32);
  assert.equal(sanitizePreferences({ tealCount: 500 }).tealCount, 8);
});

test('increasing flock density schedules arrivals and landings on fitted water', async t => {
  const { wildlife, step } = await example(t, 2);
  assert.equal(step(0).flock.filter(duck => duck.state === 'swim').length, 2);
  wildlife.setDensity(32);
  const visited = new Set();
  let flock;
  for (let time = .05; time < 62; time += .05) {
    ({ flock } = step(time));
    for (const duck of flock) {
      visited.add(duck.state);
      if (duck.state === 'swim') assert(world.sampleWater(duck.x, duck.z));
    }
  }
  assert(visited.has('approach'));
  assert(visited.has('landing'));
  assert.equal(flock.length, 32);
  assert.equal(flock.filter(duck => duck.state === 'swim').length, 32);
  wildlife.setDensity(2);
  assert.equal(step(62).flock.length, 2);
});

test('a spooked duck takes off, leaves, then flies back before rejoining the flock', async t => {
  const { position, step } = await example(t, 2);
  const visitor = new THREE.Vector3(position.x - 5, position.y, position.z);
  const states = [];
  for (let time = .05; time < 70; time += .05) {
    const state = step(time, time < .6 ? visitor : position).flock[0].state;
    if (states.at(-1) !== state) states.push(state);
  }
  assert.deepEqual(states, ['takeoff', 'flight', 'away', 'approach', 'landing', 'swim']);
});
