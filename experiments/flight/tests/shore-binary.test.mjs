import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  decodeBankGrades,
  decodeShorelines,
  encodeBankGrades,
  encodeShorelines,
} from '../js/shore-binary.js';
import { decodeFieldSites, encodeFieldSites } from '../js/field-binary.js';

const dataDir = new URL('../data/', import.meta.url);

test('shore-bank-grades.bin decodes identically to shore-bank-grades.json', async () => {
  const [jsonText, binBuf] = await Promise.all([
    readFile(new URL('shore-bank-grades.json', dataDir), 'utf8'),
    readFile(new URL('shore-bank-grades.bin', dataDir)),
  ]);
  const expected = JSON.parse(jsonText);
  const decoded = decodeBankGrades(binBuf.buffer.slice(binBuf.byteOffset, binBuf.byteOffset + binBuf.byteLength));
  assert.deepEqual(decoded.grid, expected.grid);
  assert.equal(decoded.spacing, expected.spacing);
  assert.equal(decoded.raisesPacked.nodes.length, expected.raises.length);
  assert.equal(decoded.coarseRaisesPacked.nodes.length, expected.coarseRaises.length);
  for (let i = 0; i < expected.raises.length; i++) {
    assert.equal(decoded.raisesPacked.nodes[i], expected.raises[i][0]);
    assert.equal(decoded.raisesPacked.values[i], expected.raises[i][1]);
  }
  for (let i = 0; i < expected.coarseRaises.length; i++) {
    assert.equal(decoded.coarseRaisesPacked.nodes[i], expected.coarseRaises[i][0]);
    assert.equal(decoded.coarseRaisesPacked.values[i], expected.coarseRaises[i][1]);
  }
  const reencoded = encodeBankGrades(expected);
  assert.equal(reencoded.byteLength, binBuf.byteLength);
});

test('shorelines.bin (v2 pre-triangulated) round-trips grid, surface, levels, nodes, edges, and triangulated patches', async () => {
  const [jsonText, binBuf] = await Promise.all([
    readFile(new URL('shorelines.json', dataDir), 'utf8'),
    readFile(new URL('shorelines.bin', dataDir)),
  ]);
  const expected = JSON.parse(jsonText);
  const decoded = decodeShorelines(binBuf.buffer.slice(binBuf.byteOffset, binBuf.byteOffset + binBuf.byteLength));
  assert.deepEqual(decoded.grid, expected.grid);
  assert.deepEqual(decoded.surface, expected.surface);
  assert.deepEqual(decoded.levels, expected.levels);
  assert.deepEqual(decoded.nodes, expected.nodes);
  assert.equal(decoded.roundedEdges.length, expected.roundedEdges.length);
  assert.equal(decoded.triangulatedPatches.length, expected.patches.length);
  assert.equal(decoded.triangulatedPatches[0].key, expected.patches[0][0]);
  assert(decoded.triangulatedPatches.every(p => p.land.length % 9 === 0 && p.water.length % 9 === 0));
  assert(decoded.triangulatedPatches.some(p => p.land instanceof Float32Array && p.land.length > 0));
  const reencoded = encodeShorelines(expected);
  assert.equal(reencoded.byteLength, binBuf.byteLength);
});

test('field/sites.bin round-trips identically to field/sites.json', async () => {
  const [jsonText, binBuf] = await Promise.all([
    readFile(new URL('field/sites.json', dataDir), 'utf8'),
    readFile(new URL('field/sites.bin', dataDir)),
  ]);
  const expected = JSON.parse(jsonText);
  const decoded = decodeFieldSites(binBuf.buffer.slice(binBuf.byteOffset, binBuf.byteOffset + binBuf.byteLength));
  assert.deepEqual(decoded.grid, expected.grid);
  assert.deepEqual(decoded.geology, expected.geology);
  assert.deepEqual(decoded.photos, expected.photos);
  assert.deepEqual(decoded.spotHeights, expected.spotHeights);
  assert.deepEqual(decoded.crossings, expected.crossings);
  assert.equal(decoded.rivers.length, expected.rivers.length);
  assert.equal(decoded.channels.length, expected.channels.length);
  assert.equal(decoded.drainage.lines.length, expected.drainage.lines.length);
  assert.deepEqual(decoded.drainage.bedCuts, expected.drainage.bedCuts);
  assert.deepEqual(decoded.drainage.contourOffsets, expected.drainage.contourOffsets);
  assert.deepEqual(decoded.drainage.outlets, expected.drainage.outlets);
  assert.deepEqual(decoded.drainage.report, expected.drainage.report);
  for (let i = 0; i < expected.drainage.lines.length; i++) {
    assert.equal(decoded.drainage.lines[i].length, expected.drainage.lines[i].length);
    for (let j = 0; j < expected.drainage.lines[i].length; j++) {
      assert(Math.abs(decoded.drainage.lines[i][j][0] - expected.drainage.lines[i][j][0]) < 1e-3);
      assert(Math.abs(decoded.drainage.lines[i][j][1] - expected.drainage.lines[i][j][1]) < 1e-3);
    }
  }
  const reencoded = encodeFieldSites(expected);
  assert.equal(reencoded.byteLength, binBuf.byteLength);
});
