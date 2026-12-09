import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  decodeBankGrades,
  decodeShorelines,
  encodeBankGrades,
  encodeShorelines,
} from '../js/shore-binary.js';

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

test('shorelines.bin round-trips grid, surface, levels, nodes, edges, and patches', async () => {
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
  assert.equal(decoded.patches.length, expected.patches.length);
  assert.equal(decoded.patches[0][0], expected.patches[0][0]);
  assert.equal(decoded.patches[0][1].length, expected.patches[0][1].length);
  const reencoded = encodeShorelines(expected);
  assert.equal(reencoded.byteLength, binBuf.byteLength);
});
