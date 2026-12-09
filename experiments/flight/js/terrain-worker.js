// Web Worker for parallel terrain chunk geometry construction.
// Rebuilds the lightweight terrain surface query functions once per worker,
// then streams finished chunk TypedArrays back to the main thread zero-copy.
import { BED_DIVISIONS, buildHillRelief, streambedSurface } from './scenery.js';
import { fitShorelines } from './shoreline.js';
import { decodeBankGrades, decodeShorelines } from './shore-binary.js';
import { cutCascadeBed, cutMeadowBank } from './meadow-bank.js';
import { osohuaycuBed } from './osohuaycu.js';
import { buildTerrainChunk } from './terrain-chunks.js';

let ctx = null;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

self.onmessage = ({ data }) => {
  if (data.type === 'init') {
    const {
      meta,
      BASE,
      terrainDetail,
      heights,
      water,
      coverClasses,
      colors,
      normals,
      shoreBuffer,
      bankGradesBuffer,
      reliefEntries,
      cascadeLines,
      osoProfiles,
      cutbank,
    } = data;
    const { nx, ny, cell } = meta;
    const width = (nx - 1) * cell;
    const depth = (ny - 1) * cell;
    const shoreData = decodeShorelines(shoreBuffer);
    const bankGrades = decodeBankGrades(bankGradesBuffer);
    const hCopy = new Float32Array(heights);
    const wCopy = new Uint8Array(water);
    const shore = fitShorelines(shoreData, meta, hCopy, wCopy);
    const previewTerrain = terrainDetail === 'preview';
    const hills = buildHillRelief(meta, hCopy, wCopy, shore, coverClasses, previewTerrain ? 5 : undefined);
    const hillCell = (x, y) => Boolean(hills.pattern(x, y));

    function originalGrid(gx, gy) {
      gx = clamp(gx, 0, nx - 1);
      gy = clamp(gy, 0, ny - 1);
      const ix = Math.min(nx - 2, Math.floor(gx));
      const iy = Math.min(ny - 2, Math.floor(gy));
      const fx = gx - ix;
      const fy = gy - iy;
      const side = fx + fy <= 1 ? 0 : 1;
      const fitted = shore.heightAt(gx, gy, ix, iy, side);
      if (fitted !== undefined) return fitted;
      return hills.sample(ix, iy, fx, fy);
    }

    const beds = streambedSurface(meta, reliefEntries, originalGrid, hillCell, shore.patchAt);
    const cutPatch = (x, y, side) => beds?.patchAt(x, y, side) ?? shore.patchAt(x, y, side);
    const cutGrid = (gx, gy) => originalGrid(gx, gy) - (beds?.depthAt(gx, gy) || 0);

    const bankDivisions = BED_DIVISIONS * 2;
    const coarseBankRaises = bankGrades.coarseRaisesPacked
      ? { ...bankGrades.coarseRaisesPacked, scale: -1 }
      : [];
    const hasCoarseRaises = (bankGrades.coarseRaisesPacked?.nodes.length ?? 0) > 0;
    const fineBankRaises =
      terrainDetail === 'compact' && hasCoarseRaises
        ? []
        : { ...bankGrades.raisesPacked, scale: -1 };
    const bankFills = previewTerrain
      ? null
      : streambedSurface(meta, fineBankRaises, cutGrid, hillCell, cutPatch, bankDivisions, coarseBankRaises);

    const drainageGrid = (gx, gy) => cutGrid(gx, gy) - (bankFills?.depthAt(gx, gy) || 0);
    const cascadeBed = cutCascadeBed(cascadeLines, meta, drainageGrid, hillCell);
    const osoBed = osohuaycuBed(osoProfiles, meta, drainageGrid, hillCell);
    const bedGrid = (gx, gy) =>
      drainageGrid(gx, gy) - (osoBed?.depthAt(gx, gy) || 0) - (cascadeBed?.depthAt(gx, gy) || 0);
    const meadowBank = cutMeadowBank(cutbank, meta, bedGrid, BASE, hillCell, new Map());
    const sampleGrid = (gx, gy) => bedGrid(gx, gy) - (meadowBank?.depthAt(gx, gy) || 0);
    const terrainPatch = (x, y, side) =>
      meadowBank?.patchAt(x, y, side) ??
      osoBed?.patchAt(x, y, side) ??
      cascadeBed?.patchAt(x, y, side) ??
      bankFills?.patchAt(x, y, side) ??
      cutPatch(x, y, side) ??
      hills.patchAt(x, y, side);

    ctx = {
      nx,
      ny,
      cell,
      width,
      depth,
      BASE,
      colors,
      normals,
      hills,
      shore,
      beds,
      bankFills,
      cascadeBed,
      osoBed,
      meadowBank,
      terrainPatch,
      sampleGrid,
    };
    self.postMessage({ type: 'ready' });
    return;
  }

  if (data.type === 'chunk') {
    const result = buildTerrainChunk({
      ...ctx,
      sx: data.sx,
      sy: data.sy,
      cw: data.cw,
      ch: data.ch,
    });
    self.postMessage(
      { type: 'chunk', id: data.id, result },
      [
        result.positions.buffer,
        result.normals.buffer,
        result.colors.buffer,
        result.indices.buffer,
      ],
    );
  }
};
