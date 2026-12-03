import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeReedHabitat } from '../js/shore-habitat.js';

function rectangle(left, right, top, bottom) {
  return [[left, top], [right, top], [right, bottom], [left, bottom]];
}

function fixture({ grade = 0.08, depth = 85, island = true } = {}) {
  const level = 12;
  const outline = rectangle(-110, 110, -depth, depth);
  const hole = rectangle(-32, 32, -24, 24);
  const cells = ring => ring.map(([x, z]) => [20 + x / 10, 20 - z / 10]);
  const meta = { nx: 41, ny: 41, cell: 10, lakes: [{ sourceId: 405, name: 'Fixture', outline: cells(outline),
    islands: island ? [cells(hole)] : [] }] };
  const insideIsland = (x, z) => island && Math.abs(x) < 32 && Math.abs(z) < 24;
  const sampleWater = (x, z) => Math.abs(x) < 110 && Math.abs(z) < depth && !insideIsland(x, z);
  const sampleHeight = (x, z) => {
    const outside = Math.hypot(Math.max(0, Math.abs(x) - 110), Math.max(0, Math.abs(z) - depth));
    const inside = insideIsland(x, z) ? Math.min(32 - Math.abs(x), 24 - Math.abs(z)) : 0;
    return level + grade * (outside + inside);
  };
  const sampleWaterLevel = (x, z) => sampleWater(x, z) ? level : undefined;
  return { meta, sampleWater, sampleHeight, sampleWaterLevel, level };
}

test('fitted shore patches are deterministic, wet, oriented and stable across rebuilds', () => {
  const input = fixture();
  const a = makeReedHabitat(input.meta, input), b = makeReedHabitat(structuredClone(input.meta), input);
  assert.ok(a.patches.length >= 6);
  assert.deepEqual(a.patches, b.patches);
  assert.equal(new Set(a.patches.map(patch => patch.seed)).size, a.patches.length);
  for (const p of a.patches) {
    assert.ok(input.sampleWater(p.x, p.z));
    assert.equal(p.y, input.level);
    assert.ok(Math.abs(Math.hypot(p.ux, p.uz) - 1) < 1e-10);
    assert.ok(p.halfLength > p.halfWidth && p.halfLength <= 10 && p.halfWidth <= 1.73);
    assert.ok(p.density > 0 && p.density <= 1);
    assert.ok(a.densityAt(p.x, p.z) >= p.density);
    const outer = Math.min(110 - Math.abs(p.x), 85 - Math.abs(p.z));
    const inner = Math.hypot(Math.max(0, Math.abs(p.x) - 32), Math.max(0, Math.abs(p.z) - 24));
    assert.ok(Math.min(outer, inner) < 2.6, 'pocket centre lies in the nearshore band');
  }
});

test('island shores can host pockets while dry islands, dry banks and deep interiors stay clear', () => {
  const input = fixture();
  const field = makeReedHabitat(input.meta, input);
  assert.ok(field.patches.some(p => p.ringIndex === 1));
  for (let x = -31; x <= 31; x++) {
    for (let z = -23; z <= 23; z++) assert.equal(field.densityAt(x, z), 0);
    assert.equal(field.densityAt(x, 86), 0);
  }
  assert.equal(field.densityAt(0, 55), 0);
});

test('gentle banks retain separate stands and metres of actual open water between them', () => {
  const input = fixture();
  const field = makeReedHabitat(input.meta, input);
  const covered = [];
  for (let x = -106; x <= 106; x++) {
    covered.push([1, 2, 3].some(offset => field.densityAt(x, -85 + offset) > 0.06));
  }
  const first = covered.indexOf(true), last = covered.lastIndexOf(true);
  let gap = 0, longest = 0, runs = 0;
  for (let i = first; i <= last; i++) {
    if (covered[i]) {
      if (!covered[i - 1]) runs++;
      gap = 0;
    } else {
      gap++;
      longest = Math.max(longest, gap);
    }
  }
  assert.ok(runs >= 2);
  assert.ok(longest >= 8);
  assert.ok(covered.filter(Boolean).length < covered.length / 2);
});

test('dry bank grade rejects steep shores and shorter fetch allows denser stands', () => {
  const steep = fixture({ grade: 0.8 });
  assert.equal(makeReedHabitat(steep.meta, steep).patches.length, 0);
  const enclosed = fixture({ depth: 12, island: false });
  const broad = fixture({ depth: 115, island: false });
  const sheltered = makeReedHabitat(enclosed.meta, enclosed).patches;
  const exposed = makeReedHabitat(broad.meta, broad).patches;
  assert.ok(sheltered.length && exposed.length);
  assert.ok(Math.max(...sheltered.map(p => p.density)) > Math.max(...exposed.map(p => p.density)) + 0.13);
});

test('the spatial lookup includes the taper without duplicating patches across tile edges', () => {
  const input = fixture();
  const field = makeReedHabitat(input.meta, input);
  const patch = field.patches.find(p => p.halfLength >= 4);
  const x = patch.x + patch.ux * patch.halfLength * 0.72;
  const z = patch.z + patch.uz * patch.halfLength * 0.72;
  const density = field.densityAt(x, z);
  assert.ok(density > 0 && density < patch.density);
  assert.ok(field.patchesNear(x, z, 0).includes(patch));
  const candidates = field.patchesNear(patch.x, patch.z, 120);
  assert.equal(candidates.length, new Set(candidates).size);
  assert.deepEqual(field.patchesNear(1000, 1000, 1), []);
  assert.deepEqual(field.patchesNear(patch.x, patch.z, -1), []);
  assert.equal(field.patchesNear(0, 0, Number.MAX_VALUE).length, field.patches.length);
});
