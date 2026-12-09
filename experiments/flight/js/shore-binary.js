// Compact binary codecs for shore-bank-grades.bin and shorelines.bin.
// Replaces ~8.2 MB of JSON parsing on startup with direct TypedArray reads.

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
  // Pass 1: compute exact byte length.
  let bytes = 0;
  bytes += 4 + 4; // magic + version
  bytes += 7 * 8; // grid (Float64 x 7)
  // surface: size[2] (Uint32 x 2), spacing (Float64), directions (Uint32), originsCount (Uint32)
  bytes += 8 + 8 + 4 + 4;
  bytes += surface.origins.length * 4 * 4; // Int32 x 4 per origin
  // levels
  bytes += 4 + levels.length * 8; // Uint32 count + Float64 x N
  // nodes: Uint32 count + (Uint32 idx + Float64 h + Uint8 wet) -> store as 3 aligned arrays
  bytes += 4;
  bytes += nodes.length * 4; // nodeIndices (Uint32)
  const padNodesH = (8 - (bytes & 7)) & 7;
  bytes += padNodesH + nodes.length * 8; // nodeHeights (Float64)
  bytes += nodes.length; // nodeWet (Uint8)
  const padAfterNodes = (4 - (bytes & 3)) & 3;
  bytes += padAfterNodes;

  // roundedEdges: Uint32 count, then per edge: Uint32 lake, Uint32 pointCount, Float32 x (2 * pointCount)
  bytes += 4;
  for (const [, pts] of roundedEdges) {
    bytes += 8 + pts.length * 8;
  }

  // patches: Uint32 count, then per patch:
  //   Uint32 key, Uint16 dryPolyCount, Uint16 wetCount
  //   dry polys: Uint16 ringCount, per ring: Uint16 vertCount, Float32(x,y,h) x vertCount
  //   wet entries: Uint16 lake, Uint16 polyCount (0xFFFF = null full triangle),
  //     if polyCount !== 0xFFFF: per poly: Uint16 ringCount, per ring: Uint16 vertCount, Float32(x,y) x vertCount
  bytes += 4;
  for (const [, dry, ...wet] of patches) {
    bytes += 4 + 2 + 2;
    for (const rings of dry) {
      bytes += 2;
      for (const ring of rings) {
        bytes += 2 + ring.length * 12;
      }
    }
    for (const [, polygons] of wet) {
      bytes += 4;
      if (polygons) {
        for (const rings of polygons) {
          bytes += 2;
          for (const ring of rings) {
            bytes += 2 + ring.length * 8;
          }
        }
      }
    }
  }

  const buffer = new ArrayBuffer(bytes);
  const view = new DataView(buffer);
  let off = 0;

  view.setUint32(off, SHL_MAGIC, true); off += 4;
  view.setUint32(off, 1, true); off += 4;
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

  view.setUint32(off, patches.length, true); off += 4;
  for (const [key, dry, ...wet] of patches) {
    view.setUint32(off, key, true); off += 4;
    view.setUint16(off, dry.length, true); off += 2;
    view.setUint16(off, wet.length, true); off += 2;
    for (const rings of dry) {
      view.setUint16(off, rings.length, true); off += 2;
      for (const ring of rings) {
        view.setUint16(off, ring.length, true); off += 2;
        for (let i = 0; i < ring.length; i++) {
          const p = ring[i];
          view.setFloat32(off, p[0], true); off += 4;
          view.setFloat32(off, p[1], true); off += 4;
          view.setFloat32(off, p[2], true); off += 4;
        }
      }
    }
    for (const [lake, polygons] of wet) {
      view.setUint16(off, lake, true); off += 2;
      if (!polygons) {
        view.setUint16(off, 0xffff, true); off += 2;
      } else {
        view.setUint16(off, polygons.length, true); off += 2;
        for (const rings of polygons) {
          view.setUint16(off, rings.length, true); off += 2;
          for (const ring of rings) {
            view.setUint16(off, ring.length, true); off += 2;
            for (let i = 0; i < ring.length; i++) {
              const p = ring[i];
              view.setFloat32(off, p[0], true); off += 4;
              view.setFloat32(off, p[1], true); off += 4;
            }
          }
        }
      }
    }
  }
  return buffer;
}

export function decodeShorelines(buffer) {
  const view = new DataView(buffer);
  let off = 0;
  const magic = view.getUint32(off, true); off += 4;
  if (magic !== SHL_MAGIC) throw new Error('Invalid shorelines binary header.');
  const version = view.getUint32(off, true); off += 4;
  if (version !== 1) throw new Error(`Unsupported shorelines binary version: ${version}`);

  const grid = new Array(7);
  for (let i = 0; i < 7; i++) { grid[i] = view.getFloat64(off, true); off += 8; }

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
  const patches = new Array(patchCount);
  for (let i = 0; i < patchCount; i++) {
    const key = view.getUint32(off, true); off += 4;
    const dryPolyCount = view.getUint16(off, true); off += 2;
    const wetCount = view.getUint16(off, true); off += 2;
    const dry = new Array(dryPolyCount);
    for (let d = 0; d < dryPolyCount; d++) {
      const ringCount = view.getUint16(off, true); off += 2;
      const rings = new Array(ringCount);
      for (let r = 0; r < ringCount; r++) {
        const vertCount = view.getUint16(off, true); off += 2;
        const ring = new Array(vertCount);
        for (let v = 0; v < vertCount; v++) {
          ring[v] = [
            view.getFloat32(off, true),
            view.getFloat32(off + 4, true),
            view.getFloat32(off + 8, true),
          ];
          off += 12;
        }
        rings[r] = ring;
      }
      dry[d] = rings;
    }
    const entry = new Array(2 + wetCount);
    entry[0] = key;
    entry[1] = dry;
    for (let w = 0; w < wetCount; w++) {
      const lake = view.getUint16(off, true); off += 2;
      const polyCount = view.getUint16(off, true); off += 2;
      if (polyCount === 0xffff) {
        entry[2 + w] = [lake, null];
      } else {
        const polygons = new Array(polyCount);
        for (let p = 0; p < polyCount; p++) {
          const ringCount = view.getUint16(off, true); off += 2;
          const rings = new Array(ringCount);
          for (let r = 0; r < ringCount; r++) {
            const vertCount = view.getUint16(off, true); off += 2;
            const ring = new Array(vertCount);
            for (let v = 0; v < vertCount; v++) {
              ring[v] = [view.getFloat32(off, true), view.getFloat32(off + 4, true)];
              off += 8;
            }
            rings[r] = ring;
          }
          polygons[p] = rings;
        }
        entry[2 + w] = [lake, polygons];
      }
    }
    patches[i] = entry;
  }

  return { grid, levels, nodes, patches, surface, roundedEdges };
}
