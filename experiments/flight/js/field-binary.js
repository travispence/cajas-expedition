// Compact binary codec for experiments/flight/data/field/sites.bin.
// Packs large polyline arrays and drainage bed-cut tables as TypedArrays while
// keeping small metadata (photos, geology, outlets, report) in a compact UTF-8 header.

const FDS_MAGIC = 0x31534446; // 'FDS1'

function countPolylinePoints(lines) {
  let total = 0;
  for (let i = 0; i < lines.length; i++) total += lines[i].length;
  return total;
}

export function encodeFieldSites(data) {
  const rivers = data.rivers ?? [];
  const channels = data.channels ?? [];
  const drainage = data.drainage ?? {};
  const dLines = drainage.lines ?? [];
  const bedCuts = drainage.bedCuts ?? [];
  const contourOffsets = drainage.contourOffsets ?? [];

  const metaObj = {
    grid: data.grid,
    geology: data.geology,
    riverNames: rivers.map(r => r.name ?? ''),
    photos: data.photos ?? [],
    spotHeights: data.spotHeights ?? [],
    crossings: data.crossings ?? [],
    drainage: {
      outlets: drainage.outlets ?? [],
      crossings: drainage.crossings ?? [],
      report: drainage.report ?? null,
    },
  };
  const metaBytes = new TextEncoder().encode(JSON.stringify(metaObj));
  const metaPad = (4 - (metaBytes.byteLength & 3)) & 3;

  const riverLines = rivers.map(r => r.line ?? []);
  const nRiverPts = countPolylinePoints(riverLines);
  const nChannelPts = countPolylinePoints(channels);
  const nDrainPts = countPolylinePoints(dLines);

  const nBed = bedCuts.length;
  const nContour = contourOffsets.length;
  const bedValPad = (4 - ((nBed * 2) & 3)) & 3;
  const contourValPad = (4 - ((nContour * 2) & 3)) & 3;

  const totalBytes =
    12 + // magic, version, metaLen
    metaBytes.byteLength + metaPad +
    4 + riverLines.length * 4 + nRiverPts * 8 +
    4 + channels.length * 4 + nChannelPts * 8 +
    4 + dLines.length * 4 + nDrainPts * 8 +
    4 + nBed * 4 + nBed * 2 + bedValPad +
    4 + nContour * 4 + nContour * 2 + contourValPad;

  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let off = 0;

  view.setUint32(off, FDS_MAGIC, true); off += 4;
  view.setUint32(off, 1, true); off += 4;
  view.setUint32(off, metaBytes.byteLength, true); off += 4;
  bytes.set(metaBytes, off); off += metaBytes.byteLength + metaPad;

  function writePolylines(lines) {
    view.setUint32(off, lines.length, true); off += 4;
    const lengths = new Uint32Array(buffer, off, lines.length); off += lines.length * 4;
    let totalPts = 0;
    for (let i = 0; i < lines.length; i++) {
      lengths[i] = lines[i].length;
      totalPts += lines[i].length;
    }
    const coords = new Int32Array(buffer, off, totalPts * 2); off += totalPts * 8;
    let p = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (let j = 0; j < line.length; j++) {
        coords[p++] = Math.round(line[j][0] * 100);
        coords[p++] = Math.round(line[j][1] * 100);
      }
    }
  }

  function writePairs(pairs) {
    view.setUint32(off, pairs.length, true); off += 4;
    const nodes = new Uint32Array(buffer, off, pairs.length); off += pairs.length * 4;
    const vals = new Int16Array(buffer, off, pairs.length); off += pairs.length * 2;
    for (let i = 0; i < pairs.length; i++) {
      nodes[i] = pairs[i][0];
      vals[i] = pairs[i][1];
    }
    off += (4 - ((pairs.length * 2) & 3)) & 3;
  }

  writePolylines(riverLines);
  writePolylines(channels);
  writePolylines(dLines);
  writePairs(bedCuts);
  writePairs(contourOffsets);

  return buffer;
}

export function decodeFieldSites(buffer) {
  const view = new DataView(buffer);
  let off = 0;
  const magic = view.getUint32(off, true); off += 4;
  if (magic !== FDS_MAGIC) throw new Error('Invalid field sites binary header.');
  const version = view.getUint32(off, true); off += 4;
  if (version !== 1) throw new Error(`Unsupported field sites binary version: ${version}`);
  const metaLen = view.getUint32(off, true); off += 4;
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, off, metaLen)));
  off += metaLen + ((4 - (metaLen & 3)) & 3);

  function readPolylines() {
    const count = view.getUint32(off, true); off += 4;
    const lengths = new Uint32Array(buffer, off, count); off += count * 4;
    let totalPts = 0;
    for (let i = 0; i < count; i++) totalPts += lengths[i];
    const coords = new Int32Array(buffer, off, totalPts * 2); off += totalPts * 8;
    const lines = new Array(count);
    let p = 0;
    for (let i = 0; i < count; i++) {
      const len = lengths[i];
      const line = new Array(len);
      for (let j = 0; j < len; j++) {
        line[j] = [coords[p++] / 100, coords[p++] / 100];
      }
      lines[i] = line;
    }
    return lines;
  }

  function readPairs() {
    const count = view.getUint32(off, true); off += 4;
    const nodes = new Uint32Array(buffer, off, count); off += count * 4;
    const vals = new Int16Array(buffer, off, count); off += count * 2;
    off += (4 - ((count * 2) & 3)) & 3;
    const out = new Array(count);
    for (let i = 0; i < count; i++) out[i] = [nodes[i], vals[i]];
    return out;
  }

  const riverLines = readPolylines();
  const channels = readPolylines();
  const dLines = readPolylines();
  const bedCuts = readPairs();
  const contourOffsets = readPairs();

  const rivers = meta.riverNames.map((name, i) => ({ name, line: riverLines[i] }));

  return {
    grid: meta.grid,
    geology: meta.geology,
    rivers,
    channels,
    crossings: meta.crossings,
    photos: meta.photos,
    spotHeights: meta.spotHeights,
    drainage: {
      lines: dLines,
      outlets: meta.drainage.outlets,
      bedCuts,
      contourOffsets,
      crossings: meta.drainage.crossings,
      report: meta.drainage.report,
    },
  };
}
