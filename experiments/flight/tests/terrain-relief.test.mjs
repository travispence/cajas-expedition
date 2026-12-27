import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHillRelief, createHillRelief, COVER } from '../js/scenery.js';

const grid = { nx: 30, ny: 30, cell: 40 };
const ground = new Float32Array(900).fill(3850);
const water = new Uint8Array(900), cover = new Uint8Array(900);
water[9 * 30 + 9] = 1;
cover[22 * 30 + 22] = COVER.built;
const shore = { patchAt: (x,y) => x === 11 && y === 17 };
const build = settings => buildHillRelief(grid, ground, water, shore, cover, undefined, settings);

test('studio defaults match ordinary relief and zero coefficients retain the base grid', () => {
  const game = build();
  const studio = build({ broad: 46, fold: 17, shoulder: 6 });
  assert.deepEqual(game.samples, studio.samples);
  assert.deepEqual(game.cellFlags, studio.cellFlags);
  const plain = build({ broad: 0, fold: 0, shoulder: 0 });
  assert.ok(plain.samples.every(h => h === 3850));
  assert.ok(!plain.cellFlags.some(Boolean));
  for (const key of ['broad', 'fold', 'shoulder']) {
    const variant = build({ [key]: 0 });
    assert.notDeepEqual(variant.samples, game.samples);
  }
});

test('maximum generated relief preserves shoreline, water, edge and built anchors and matches worker interpolation', () => {
  const hills = build({ broad: 92, fold: 34, shoulder: 12 });
  const worker = createHillRelief(grid, hills.samples.slice(), hills.cellFlags.slice());
  for (const [x,y] of [[0,3],[13,29],[9,9],[11,17],[11,18],[12,17],[12,18],[22,22]]) {
    assert.equal(hills.elevation(x, y), 3850);
  }
  assert.ok(hills.cellFlags.some(Boolean));
  for (let y = 0; y < 29; y++) for (let x = 0; x < 29; x++) {
    assert.equal(worker.sample(x,y,.23,.6), hills.sample(x,y,.23,.6));
    const faces = hills.patchAt(x,y,0)?.land ?? [];
    for (let i = 0; i < faces.length; i += 9) {
      const avg = j => (faces[i+j] + faces[i+j+3] + faces[i+j+6]) / 3;
      assert.ok(Math.abs(hills.sample(x,y,avg(0)-x,avg(1)-y) - avg(2)) < .001);
    }
  }
});

test('an east extension keeps the surveyed relief under existing highland channels', () => {
  function relief(nx,originX) {
    const ny=30, count=nx*ny;
    return buildHillRelief({nx,ny,cell:40,originX},new Float32Array(count).fill(3850),
      new Uint8Array(count),{patchAt:()=>null},new Uint8Array(count));
  }
  const core=relief(31), wider=relief(39,15);
  for (let y=1;y<29;y++) {
    for (let x=24;x<=30;x++) assert.equal(wider.elevation(x,y),core.elevation(x,y));
  }
  assert.notEqual(wider.elevation(35,12),3850);
});
