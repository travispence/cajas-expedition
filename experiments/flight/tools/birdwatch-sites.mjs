// From the repository root, run node experiments/flight/tools/birdwatch-sites.mjs
// Use --check to compare with the saved shortlist without writing to it.
import {readFile, writeFile} from 'node:fs/promises';
import {Scene, PerspectiveCamera} from '../vendor/three.module.js';
import {createWorld} from '../js/world.js';
import {createWildlife} from '../js/wildlife.js';
import {createLagoonWildlife} from '../js/lagoon-wildlife.js';
import {birdGuide, birdZones, fitsRange} from '../js/avifauna/guide.js';

const output = new URL('../js/avifauna/study-sites.js', import.meta.url);
const cell = 150; // wildlife.js CELL, in game metres
const birds = Object.values(birdZones).flat().sort((a,b) => a.number-b.number);
const periods = new Map(birds.map(b => [b, {month:b.months?.[0] ?? 12, dusk:b.nocturnal}]));
const candidates = new Map(birds.map(b => [b, []]));

// A stable species-specific tie breaker spreads similar species around the park.
function variation(number, ix, iz) {
  const seed = Math.imul(number, 73856093) ^ Math.imul(ix, 19349663) ^ Math.imul(iz, 83492791);
  return (Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0) / 4294967296;
}

function survey(world, wildlife) {
  const basins = world.lakes.filter(lake => lake.name);
  const left = world.centerX-world.width/2, right = world.centerX+world.width/2;
  const bottom = world.depth/2;
  let count = 0;
  for (let ix=Math.floor(left/cell); ix<=Math.floor(right/cell); ix++) {
    for (let iz=Math.floor(-bottom/cell); iz<=Math.floor(bottom/cell); iz++) {
      count++;
      const patches = wildlife.studyPatches(ix, iz);
      if (!patches.sky.length && !patches.water.length) continue;
      const x = (ix+.5)*cell, z = (iz+.5)*cell;
      const edge = Math.min(x-left, right-x, bottom-Math.abs(z));
      let distance = Infinity;
      for (const lake of basins) distance = Math.min(distance, Math.hypot(x-lake.worldX, z-lake.worldZ));
      const location = Math.min(1, edge/600) + 3/(1+distance/750);
      for (const [zone, points] of Object.entries(patches)) {
        if (!points.length) continue;
        for (const bird of birdZones[zone]) {
          let valid = 0, local = 0, cover = 0;
          for (const p of points) {
            if (!fitsRange(bird, p, periods.get(bird))) continue;
            valid++;
            if (p.region && bird.sites.some(s => s.includes(p.region))) local++;
            if ((zone==='forest' && p.forest) || (zone==='scrub' && p.scrub)) cover++;
          }
          if (!valid) continue;
          // Prefer many legal probes, especially in the requested vegetation.
          // A wholly local cell protects a random choice of probe at its edge.
          const score = location + Math.min(3, valid/4) + cover/valid +
            (local ? 100 + 10*local/valid : 0) + 2*variation(bird.number, ix, iz);
          candidates.get(bird).push({ix, iz, score, local});
        }
      }
    }
  }
  return count;
}

function shortlist(bird, firstChoices) {
  const options = candidates.get(bird);
  // A very dense piece of woodland may otherwise host dozens of first
  // choices. Rotate among comparable sites, retaining the region priority.
  for (const p of options) {
    const prior = firstChoices.get(p.ix+','+p.iz) ?? 0;
    p.score -= Math.min(9, 3*prior);
  }
  options.sort((a,b) => b.score-a.score);
  const chosen = [];
  // Prefer different parts of the basin. Relax spacing for narrow habitats.
  for (const gap of [5, 3, 1]) {
    for (const p of options) {
      // One ambient atlas resident per cell. A small named woodland can
      // otherwise give two species the same first entry and erase one.
      if (!chosen.length && firstChoices.has(p.ix+','+p.iz)) continue;
      if (chosen.some(q => Math.hypot(q.ix-p.ix, q.iz-p.iz)<gap)) continue;
      chosen.push(p);
      if (chosen.length===3) return chosen;
    }
  }
  throw Error('Too few distinct study cells for '+bird.id+' ('+chosen.length+')');
}

const scene = new Scene();
const routes = JSON.parse(await readFile(new URL('../data/routes.json', import.meta.url)));
globalThis.fetch = async url => new Response(await readFile(url));
const world = await createWorld(scene, {
  trailData:routes, withFieldSites:true, withEastValley:true, withMappedReaches:true,
  withGroves:true, withPlantTextures:false, withTerrainMesh:false, rockDensity:'off',
});
const lagoons = createLagoonWildlife(scene, new PerspectiveCamera(), world);
const wildlife = createWildlife(scene, world, {condors:false, lagoonAt:lagoons.lagoonAt});
try {
  const count = survey(world, wildlife);
  const rows = [];
  const firstChoices = new Map();
  let matches = 0;
  for (const bird of birds) {
    const chosen = shortlist(bird, firstChoices);
    if (chosen[0].local) matches++;
    const cells = chosen.map(p => [p.ix,p.iz]);
    const first = cells[0].join(',');
    firstChoices.set(first, (firstChoices.get(first) ?? 0)+1);
    rows.push('  '+bird.number+': '+JSON.stringify(cells)+', // '+bird.id);
  }
  const content = [
    '// Generated by tools/birdwatch-sites.mjs. ETAPA number to 150 m game cells.',
    '// These are simulated habitat choices, never field records.',
    'export const studySites = {', ...rows, '};', '',
  ].join('\n');
  console.log(count+' cells surveyed, '+rows.length+' of '+birdGuide.length+
    ' guide entries use study cells, '+matches+' first choices match a named region, '+
    firstChoices.size+' distinct starting cells.');
  if (process.argv.includes('--check')) {
    if (await readFile(output, 'utf8')!==content) throw Error('Regenerate '+output.pathname);
  } else {
    await writeFile(output, content);
  }
} finally {
  wildlife.dispose();
  world.dispose();
}
