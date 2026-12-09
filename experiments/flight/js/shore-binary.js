// Compact binary codecs for shore-bank-grades.bin and shorelines.bin (v2 pre-triangulated).
// Replaces ~8.2 MB of JSON parsing + startup ShapeUtils triangulation with direct TypedArray reads.
import { triangulateRings } from './shoreline.js';

const SBG_MAGIC = 0x31474253; // 'SBG1'
const SHL_MAGIC = 0x314c4853; // 'SHL1'

export function encodeBankGrades({ grid, spacing, raises = [], coarseRaises = [] }) {
  const nRaises = raises.length;
  const nCoarse = coarseRaises.length;
  const headerBytes = 4 + 4 + 7 * 8 + 8 + 4 + 4; // 80 bytes (8-byte aligned)
  const raisesNodesBytes = nRaises * 4;
  const raisesValsBytes = nRaises * 2;
  const padAfterRaises = (4 - ((raisesValsBytes) & 3)) & 3;
  const coarseNodesBytes = nCoarse * 4;
  const coarseValsBytes = nCoarse * 2;
  const totalBytes = headerBytes + raisesNodesBytes + raisesValsBytes + padAfterRaises + coarseNodesBytes + coarseValsBytes;

  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);
  let off = 0;
  view.setUint32(off, SBG_MAGIC, true); off += 4;
  view.setUint32(off, 1, true); off += 4;
  for (let i = 0; i < 7; i++) { view.setFloat64(off, grid[i], true); off += 8; }
  view.setFloat64(off, spacing, true); off += 8;
  view.setUint32(off, nRaises, true); off += 4;
  view.setUint32(off, nCoarse, true); off += 4;

  const raisesNodes = new Uint32Array(buffer, off, nRaises); off += raisesNodesBytes;
  const raisesValues = new Int16Array(buffer, off, nRaises); off += raisesValsBytes + padAfterRaises;
  for (let i = 0; i < nRaises; i++) {
    raisesNodes[i] = raises[i][0];
    raisesValues[i] = raises[i][1];
  }
  const coarseNodes = new Uint32Array(buffer, off, nCoarse); off += coarseNodesBytes;
  const coarseValues = new Int16Array(buffer, off, nCoarse);
  for (let i = 0; i < nCoarse; i++) {
    coarseNodes[i] = coarseRaises[i][0];
    coarseValues[i] = coarseRaises[i][1];
  }
  return buffer;
}

export function decodeBankGrades(buffer) {
  const view = new DataView(buffer);
  let off = 0;
  const magic = view.getUint32(off, true); off += 4;
  if (magic !== SBG_MAGIC) throw new Error('Invalid shore bank grades binary header.');
  const version = view.getUint32(off, true); off += 4;
  if (version !== 1) throw new Error(`Unsupported shore bank grades binary version: ${version}`);
  const grid = new Array(7);
  for (let i = 0; i < 7; i++) { grid[i] = view.getFloat64(off, true); off += 8; }
  const spacing = view.getFloat64(off, true); off += 8;
  const nRaises = view.getUint32(off, true); off += 4;
  const nCoarse = view.getUint32(off, true); off += 4;

  const raisesNodes = new Uint32Array(buffer, off, nRaises); off += nRaises * 4;
  const raisesValues = new Int16Array(buffer, off, nRaises); off += nRaises * 2;
  off += (4 - ((nRaises * 2) & 3)) & 3;
  const coarseNodes = new Uint32Array(buffer, off, nCoarse); off += nCoarse * 4;
  const coarseValues = new Int16Array(buffer, off, nCoarse);

  return {
    grid,
    spacing,
    raisesPacked: { nodes: raisesNodes, values: raisesValues },
    coarseRaisesPacked: { nodes: coarseNodes, values: coarseValues },
  };
}

export function encodeShorelines(data) {
  const { grid, levels, nodes, patches, surface, roundedEdges = [] } = data;
  const stride = grid[0] - 1;

  // Pre-triangulate every shoreline patch at build time so runtime skips ShapeUtils.triangulateShape.
  const baked = new Array(patches.length);
  for (let i = 0; i < patches.length; i++) {
    const [key, dry, ...wet] = patches[i];
    const land = [];
    for (const rings of dry) triangulateRings(rings, land);
    const wetGroups = [];
    let fullWaterLake = -1;
    for (const [lake, polygons] of wet) {
      if (!polygons) {
        fullWaterLake = lake;
      } else {
        const wCoords = [];
        const height = levels[lake];
        for (const rings of polygons) triangulateRings(rings, wCoords, height);
        if (wCoords.length) wetGroups.push([lake, wCoords]);
      }
    }
    baked[i] = { key, land, fullWaterLake, wetGroups };
  }

  let bytes = 0;
  bytes += 4 + 4; // magic + version (2)
  bytes += 7 * 8; // grid
  bytes += 8 + 8 + 4 + 4 + surface.origins.length * 16; // surface
  bytes += 4 + levels.length * 8; // levels
  bytes += 4 + nodes.length * 4;
  const padNodesH = (8 - (bytes & 7)) & 7;
  bytes += padNodesH + nodes.length * 8 + nodes.length;
  const padAfterNodes = (4 - (bytes & 3)) & 3;
  bytes += padAfterNodes;

  bytes += 4; // roundedEdgesCount
  for (const [, pts] of roundedEdges) bytes += 8 + pts.length * 8;

  // Pre-triangulated patches:
  // Uint32 patchCount, then per patch:
  //   Uint32 key, Uint16 landTriCount, Uint16 wetGroupCount, Int16 fullWaterLake (-1 if none), Uint16 pad
  //   Float32[landTriCount * 9]
  //   for each wetGroup: Uint16 lake, Uint16 triCount, Float32[triCount * 6] (x, y only; height = levels[lake])
  bytes += 4;
  for (let i = 0; i < baked.length; i++) {
    const { land, wetGroups } = baked[i];
    bytes += 12 + (land.length / 9) * 36;
    for (let g = 0; g < wetGroups.length; g++) {
      const triCount = wetGroups[g][1].length / 9;
      bytes += 4 + triCount * 24;
    }
  }

  const buffer = new ArrayBuffer(bytes);
  const view = new DataView(buffer);
  let off = 0;

  view.setUint32(off, SHL_MAGIC, true); off += 4;
  view.setUint32(off, 2, true); off += 4;
  for (let i = 0; i < 7; i++) { view.setFloat64(off, grid[i], true); off += 8; }

  view.setUint32(off, surface.size[0], true); off += 4;
  view.setUint32(off, surface.size[1], true); off += 4;
  view.setFloat64(off, surface.spacing, true); off += 8;
  view.setUint32(off, surface.directions, true); off += 4;
  view.setUint32(off, surface.origins.length, true); off += 4;
  for (let i = 0; i < surface.origins.length; i++) {
    const o = surface.origins[i];
    view.setInt32(off, o[0], true); off += 4;
    view.setInt32(off, o[1], true); off += 4;
    view.setInt32(off, o[2], true); off += 4;
    view.setInt32(off, o[3], true); off += 4;
  }

  view.setUint32(off, levels.length, true); off += 4;
  for (let i = 0; i < levels.length; i++) { view.setFloat64(off, levels[i], true); off += 8; }

  view.setUint32(off, nodes.length, true); off += 4;
  for (let i = 0; i < nodes.length; i++) { view.setUint32(off, nodes[i][0], true); off += 4; }
  off += padNodesH;
  for (let i = 0; i < nodes.length; i++) { view.setFloat64(off, nodes[i][1], true); off += 8; }
  for (let i = 0; i < nodes.length; i++) { view.setUint8(off, nodes[i][2]); off += 1; }
  off += padAfterNodes;

  view.setUint32(off, roundedEdges.length, true); off += 4;
  for (const [lake, pts] of roundedEdges) {
    view.setUint32(off, lake, true); off += 4;
    view.setUint32(off, pts.length, true); off += 4;
    for (let i = 0; i < pts.length; i++) {
      view.setFloat32(off, pts[i][0], true); off += 4;
      view.setFloat32(off, pts[i][1], true); off += 4;
    }
  }

  view.setUint32(off, baked.length, true); off += 4;
  for (let i = 0; i < baked.length; i++) {
    const { key, land, fullWaterLake, wetGroups } = baked[i];
    const landTris = land.length / 9;
    view.setUint32(off, key, true); off += 4;
    view.setUint16(off, landTris, true); off += 2;
    view.setUint16(off, wetGroups.length, true); off += 2;
    view.setInt16(off, fullWaterLake, true); off += 2;
    view.setUint16(off, 0, true); off += 2;
    for (let j = 0; j < land.length; j++) {
      view.setFloat32(off, land[j], true); off += 4;
    }
    for (let g = 0; g < wetGroups.length; g++) {
      const [lake, wCoords] = wetGroups[g];
      const triCount = wCoords.length / 9;
      view.setUint16(off, lake, true); off += 2;
      view.setUint16(off, triCount, true); off += 2;
      for (let j = 0; j < wCoords.length; j += 3) {
        view.setFloat32(off, wCoords[j], true); off += 4;
        view.setFloat32(off, wCoords[j + 1], true); off += 4;
      }
    }
  }
  void stride;
  return buffer;
}

export function decodeShorelines(buffer) {
  const view = new DataView(buffer);
  let off = 0;
  const magic = view.getUint32(off, true); off += 4;
  if (magic !== SHL_MAGIC) throw new Error('Invalid shorelines binary header.');
  const version = view.getUint32(off, true); off += 4;
  if (version !== 2) throw new Error(`Unsupported shorelines binary version: ${version}`);

  const grid = new Array(7);
  for (let i = 0; i < 7; i++) { grid[i] = view.getFloat64(off, true); off += 8; }
  const stride = grid[0] - 1;

  const size0 = view.getUint32(off, true); off += 4;
  const size1 = view.getUint32(off, true); off += 4;
  const spacing = view.getFloat64(off, true); off += 8;
  const directions = view.getUint32(off, true); off += 4;
  const originsCount = view.getUint32(off, true); off += 4;
  const origins = new Array(originsCount);
  for (let i = 0; i < originsCount; i++) {
    origins[i] = [
      view.getInt32(off, true),
      view.getInt32(off + 4, true),
      view.getInt32(off + 8, true),
      view.getInt32(off + 12, true),
    ];
    off += 16;
  }
  const surface = { size: [size0, size1], spacing, origins, directions };

  const levelsCount = view.getUint32(off, true); off += 4;
  const levels = new Array(levelsCount);
  for (let i = 0; i < levelsCount; i++) { levels[i] = view.getFloat64(off, true); off += 8; }

  const nodesCount = view.getUint32(off, true); off += 4;
  const nodeIndices = new Uint32Array(buffer, off, nodesCount); off += nodesCount * 4;
  off += (8 - (off & 7)) & 7;
  const nodeHeights = new Float64Array(buffer, off, nodesCount); off += nodesCount * 8;
  const nodeWet = new Uint8Array(buffer, off, nodesCount); off += nodesCount;
  off += (4 - (off & 3)) & 3;

  const nodes = new Array(nodesCount);
  for (let i = 0; i < nodesCount; i++) nodes[i] = [nodeIndices[i], nodeHeights[i], nodeWet[i]];

  const roundedEdgesCount = view.getUint32(off, true); off += 4;
  const roundedEdges = new Array(roundedEdgesCount);
  for (let i = 0; i < roundedEdgesCount; i++) {
    const lake = view.getUint32(off, true); off += 4;
    const ptCount = view.getUint32(off, true); off += 4;
    const pts = new Array(ptCount);
    for (let j = 0; j < ptCount; j++) {
      pts[j] = [view.getFloat32(off, true), view.getFloat32(off + 4, true)];
      off += 8;
    }
    roundedEdges[i] = [lake, pts];
  }

  const patchCount = view.getUint32(off, true); off += 4;
  const triangulatedPatches = new Array(patchCount);
  for (let i = 0; i < patchCount; i++) {
    const key = view.getUint32(off, true); off += 4;
    const landTris = view.getUint16(off, true); off += 2;
    const wetGroupCount = view.getUint16(off, true); off += 2;
    const fullWaterLake = view.getInt16(off, true); off += 2;
    off += 2; // pad
    const landLen = landTris * 9;
    const land = landLen ? new Float32Array(buffer, off, landLen) : [];
    off += landLen * 4;

    const water = [];
    const waterLakes = [];
    let waterHeight;
    if (fullWaterLake >= 0) {
      const height = levels[fullWaterLake];
      const index = Math.floor(key / 2), x = index % stride, y = Math.floor(index / stride);
      if (key % 2) water.push(x + 1, y, height, x + 1, y + 1, height, x, y + 1, height);
      else water.push(x, y, height, x + 1, y, height, x, y + 1, height);
      waterHeight = height;
      waterLakes.push(fullWaterLake);
    }
    for (let g = 0; g < wetGroupCount; g++) {
      const lake = view.getUint16(off, true); off += 2;
      const triCount = view.getUint16(off, true); off += 2;
      const height = levels[lake];
      for (let t = 0; t < triCount; t++) {
        water.push(
          view.getFloat32(off, true), view.getFloat32(off + 4, true), height,
          view.getFloat32(off + 8, true), view.getFloat32(off + 12, true), height,
          view.getFloat32(off + 16, true), view.getFloat32(off + 20, true), height,
        );
        off += 24;
        waterLakes.push(lake);
      }
    }
    triangulatedPatches[i] = { key, land, water, waterHeight, waterLakes };
  }

  return { grid, levels, nodes, surface, roundedEdges, triangulatedPatches };
}
