// Bake local fills onto the streambed grid, with half steps at the waterline.
import { readFile, writeFile } from 'node:fs/promises';
import { Scene } from '../experiments/flight/vendor/three.module.js';
import { createWorld } from '../experiments/flight/js/world.js';
import { BED_DIVISIONS } from '../experiments/flight/js/scenery.js';
import { makeTrailFootprint } from '../experiments/flight/js/trail-surface.js';
import { encodeBankGrades } from '../experiments/flight/js/shore-binary.js';

const data = new URL('../experiments/flight/data/', import.meta.url);
const output = new URL('shore-bank-grades.json', data);
const outputBin = new URL('shore-bank-grades.bin', data);
const json = async file => JSON.parse(await readFile(new URL(file, data)));
const [shores, sites, routes] = await Promise.all(['shorelines.json', 'field/sites.json', 'routes.json'].map(json));
const [nx, ny, cell] = shores.grid;
const divisions = BED_DIVISIONS * 2;
const spacing = cell / divisions;
globalThis.fetch = async url => {
  if (url.href === output.href) return Response.json({ grid: shores.grid, spacing, raises: [] });
  try { return new Response(await readFile(url)); }
  catch (error) { if (error.code === 'ENOENT') return new Response(null, { status: 404 }); throw error; }
};

const world = await createWorld(new Scene(), { trailData: routes, withPlantTextures: false, withFieldSites: true });
const bankWidth = 45;
const extraApron = 20;
const toWorld = ([x, y]) => [x * cell - world.width / 2, world.depth / 2 - y * cell];
const lakeRings = lake => [lake.outline, ...(lake.islands ?? [])].map(ring => [...ring, ring[0]].map(toWorld));
const lakeLines = [{ lines: world.lakes.flatMap(lakeRings), width: 0 }];
const nearestShore = makeTrailFootprint(lakeLines, bankWidth + extraApron);
const rivers = sites.rivers.map(({name, line}, index) => ({
  width: name.startsWith('Río') ? 6.2 : 3.8,
  lines: [line, sites.drainage.lines[index]],
}));
const channels = {
  width: 2.1,
  lines: [...sites.channels, ...sites.drainage.lines.slice(rivers.length)],
};
const waterways = makeTrailFootprint([...rivers, channels], Math.SQRT2 * 2 * spacing + 10);
const gradedLakes = new Set();

function smoothstep(start, end, value) {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function gradeBanks(nodeSpacing, fine) {
  const gridDivisions = cell / nodeSpacing;
  const columns = (nx - 1) * gridDivisions + 1, rows = (ny - 1) * gridDivisions + 1;
  const support = Math.SQRT2 * nodeSpacing;
  const waterEdge = makeTrailFootprint(lakeLines, support + 0.5);
  const raises = new Map();
  for (const lake of world.lakes) {
    const pilotLake = lake.name === 'Toreadora' || lake.name === 'Unidas';
    // The pilot banks need the fine grid through the whole taper, including
    // the narrow dry ground on either side of the channels at Unidas.
    if (!fine && pilotLake) continue;
    const basinScale = smoothstep(150000, 650000, lake.area);
    const radius = fine && !pilotLake ? 19 : bankWidth + basinScale * extraApron;
    const rings = lakeRings(lake);
    const shore = makeTrailFootprint([{ lines: rings, width: 0 }], radius);
    const [xs, zs] = [0, 1].map(axis => rings[0].map(point => point[axis]));
    const left = Math.max(0, Math.floor((Math.min(...xs) + world.width / 2 - radius) / nodeSpacing));
    const right = Math.min(columns - 1, Math.ceil((Math.max(...xs) + world.width / 2 + radius) / nodeSpacing));
    const bottom = Math.max(0, Math.floor((world.depth / 2 - Math.max(...zs) - radius) / nodeSpacing));
    const top = Math.min(rows - 1, Math.ceil((world.depth / 2 - Math.min(...zs) + radius) / nodeSpacing));
    const maxFill = pilotLake ? 12 : 9;
    for (let row = bottom; row <= top; row++) {
      for (let column = left; column <= right; column++) {
        const x = column * nodeSpacing - world.width / 2, z = world.depth / 2 - row * nodeSpacing;
        const distance = shore.clearance(x, z) + 0.27; // clearance is measured from the edge of a tread.
        // Keep the full support of each raised node on dry land and out of channels.
        if (distance >= radius || distance > nearestShore.clearance(x, z) + 0.2701 ||
            waterEdge(x, z) || world.sampleWater(x, z)) continue;
        // The two grids share the correction through the 10–19 m band.
        const outer = smoothstep(10, 19, distance);
        const weight = pilotLake ? 1 : fine ? 1 - outer : outer;
        const gap = lake.worldY - world.sampleBase(x, z);
        if (gap <= 0) continue;
        // Give broad, shallow banks a longer grade. Taller fills retain their
        // original limit and need a wider transition across protected streams.
        const apron = basinScale * (1 - smoothstep(4, 9, gap));
        const bank = weight * smoothstep(support, support + 2.5, distance) *
          (1 - smoothstep(18 + 8 * apron, bankWidth + extraApron * apron, distance));
        const shoulder = 3.5 + 6.5 * smoothstep(2, 5, gap);
        const channel = smoothstep(support, support + shoulder, waterways.clearance(x, z));
        const rise = 0.12 * smoothstep(3, 12, distance);
        const raise = Math.round(100 * Math.min(maxFill, gap + rise) * bank * channel);
        if (raise < 5) continue;
        const key = row * columns + column;
        if (raise > (raises.get(key) ?? 0)) raises.set(key, raise);
        gradedLakes.add(lake.index);
      }
    }
  }
  return [...raises].sort((a, b) => a[0] - b[0]);
}

try {
  const raises = gradeBanks(spacing, true);
  const coarseRaises = gradeBanks(spacing * 2, false);
  const payload = { grid: shores.grid, spacing, raises, coarseRaises };
  await Promise.all([
    writeFile(output, JSON.stringify(payload) + '\n'),
    writeFile(outputBin, new Uint8Array(encodeBankGrades(payload))),
  ]);
  console.log(`Checked ${world.lakes.length} lakes and raised ${raises.length + coarseRaises.length} dry terrain nodes beside ${gradedLakes.size} of them.`);
} finally {
  world.dispose();
}
