import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { finished } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { createGunzip, createGzip } from 'node:zlib';

const { values } = parseArgs({
  options: {
    root: { type: 'string', default: fileURLToPath(new URL('../', import.meta.url)) },
    out: { type: 'string' },
    label: { type: 'string' },
    seconds: { type: 'string', default: '180' },
    hz: { type: 'string', default: '60' },
    case: { type: 'string', multiple: true },
    score: { type: 'string' },
    survey: { type: 'boolean' },
    help: { type: 'boolean' },
  },
});
if (values.help) {
  console.log(`node tools/replay-shore-flock.mjs --root CHECKOUT --out OUTPUT [--label REVISION]
  Replay 8 and 32 birds at Toreadora, Unidas and Luspa on the chosen checkout's bundled world.
  Defaults to 180 seconds sampled at 60 Hz. Use --seconds N, --hz N or --case Toreadora:8.
  Run against both checkouts with separate --out directories.
node tools/replay-shore-flock.mjs --root HABITAT_CHECKOUT --score PRIOR_OUTPUT/frames.ndjson.gz --out OUTPUT
  Score previously recorded trajectories against the chosen checkout's shared shore habitat.
Use --survey --out OUTPUT to measure coverage and clear runs around every lake and island.`);
  process.exit(0);
}
assert.ok(values.out, 'Provide an output directory with --out');
const root = resolve(values.root), out = resolve(values.out);
const hz = Number(values.hz), seconds = Number(values.seconds);
assert.ok(Number.isInteger(hz) && hz >= 20 && hz <= 240, '--hz must be an integer from 20 to 240');
assert.ok(Number.isInteger(seconds) && seconds >= 30 && seconds <= 600, '--seconds must be an integer from 30 to 600');

const flight = pathToFileURL(join(root, 'experiments/flight') + sep);
const anchors = [
  { lake: 'Toreadora', x: 2923.39, z: -2473.82 },
  { lake: 'Unidas', x: 3501.39, z: -3100.16 },
  { lake: 'Luspa', x: -862.59, z: 691.39 },
];
const runs = anchors.flatMap(anchor => [8, 32].map(density => ({
  ...anchor, density, name: anchor.lake + ':' + density,
})));
for (const name of values.case ?? []) assert.ok(runs.some(run => run.name === name), 'Unknown --case ' + name);
const seed = 0x753a13;
const thresholds = [.01, .1, .3, .6, 1];
const nearBankMetres = 14;
const pocketGapMetres = 55;
const tuple = ['id', 'state', 'x', 'y', 'z', 'heading', 'speed', 'pairResponse', 'shoreResponse'];
const wetStates = new Set(['swim', 'takeoff', 'landing']);
const airStates = new Set(['approach', 'flight', 'landing']);
const distance = (a, b) => Math.hypot(a[2] - b[2], a[3] - b[3], a[4] - b[4]);
const yawDistance = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const file = name => new URL(name, flight);
const sourceSha256 = Object.fromEntries(await Promise.all(['lagoon-wildlife.js', 'shore-habitat.js', 'world.js'].map(async name =>
  [name, createHash('sha256').update(await readFile(file('js/' + name))).digest('hex')],
)));
const { Scene, PerspectiveCamera, Vector3 } = await import(file('vendor/three.module.js'));
const { createWorld } = await import(file('js/world.js'));
const { createLagoonWildlife } = await import(file('js/lagoon-wildlife.js'));
const trackData = JSON.parse(await readFile(file('data/routes.json'), 'utf8'));

const oldFetch = globalThis.fetch;
globalThis.fetch = async input => {
  const url = new URL(input);
  assert.equal(url.protocol, 'file:', 'Only bundled game files may be requested');
  assert.ok(fileURLToPath(url).startsWith(root + sep), 'Asset escaped the selected checkout');
  try {
    return new Response(await readFile(url));
  } catch (error) {
    if (error.code === 'ENOENT') return new Response(null, { status: 404 });
    throw error;
  }
};
const world = await createWorld(new Scene(), {
  trailData: trackData, withFieldSites: true, withPlantTextures: false,
});

function randomFrom(value) {
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 2 ** 32;
  };
}

function observerAt(anchor, lake) {
  if (anchor.lake === 'Toreadora') {
    return new Vector3(2938, world.sampleHeight(2938, -2474.5) + 1.85, -2474.5);
  }
  for (const radius of [20, 26, 32, 40, 50, 62]) {
    for (let i = 0; i < 24; i++) {
      const angle = i * Math.PI / 12;
      const x = anchor.x + Math.cos(angle) * radius, z = anchor.z + Math.sin(angle) * radius;
      if (world.sampleWater(x, z) || world.streams?.contains(x, z)) continue;
      const y = world.sampleHeight(x, z) + 1.85;
      if (Math.abs(y - lake.worldY) < 50) return new Vector3(x, y, z);
    }
  }
  assert.fail('No dry observer position found for ' + anchor.lake);
}

function newHabitatCounter() {
  return {
    wetSwimSamples: 0, denseSamples: 0, sparseSamples: 0, openSamples: 0,
    entriesFromCoverToOpen: 0, entriesIntoDense: 0, maximumDensity: 0, totalDensity: 0,
    fringeDistanceSamples: [], outlineDistanceSamples: [], shoreResponseSamples: 0,
    nearshorePocketGapSamples: 0, nearshoreLongBareSamples: 0, nearshoreAlongPatchSamples: 0,
    strongestShoreResponse: null, firstPocketFromCover: null, firstCoverExit: null,
  };
}

function shoreProfile(lake) {
  const patches = world.shoreHabitat?.patches.filter(patch => patch.lakeName === lake.name) ?? [];
  const rings = [lake.outline, ...(lake.islands ?? [])].map((points, ringIndex) => {
    let length = 0;
    const positions = points.map(([x, z]) => world.gridToWorld(x, z, lake.waterLevel));
    const segments = [];
    for (const [index, a] of positions.entries()) {
      const b = positions[(index + 1) % positions.length];
      const dx = b.x - a.x, dz = b.z - a.z;
      const metres = Math.hypot(dx, dz);
      if (!metres) continue;
      segments.push({ x: a.x, z: a.z, dx, dz, metres, station: length });
      length += metres;
    }
    return { segments, length, patches: patches.filter(patch => patch.ringIndex === ringIndex) };
  });
  return { rings, patches };
}

function measureBanks() {
  const field = world.shoreHabitat;
  assert.ok(field, 'Select a checkout with the shared reed field for --survey.');
  const offsets = [-3, -2, -1, -.6, .6, 1, 2, 3];
  const network = { metres: 0, covered: 0, bareRingMetres: 0, gaps: [] };
  const lakes = [];
  function gapStats(gaps) {
    const sorted = gaps.toSorted((a, b) => a - b);
    return { count: sorted.length, median: sorted[Math.floor(sorted.length * .5)] ?? null,
      p90: sorted[Math.floor(sorted.length * .9)] ?? null, max: sorted.at(-1) ?? null };
  }
  for (const [lakeIndex, lake] of world.meta.lakes.entries()) {
    const row = { lake: lake.name, lakeIndex, metres: 0, covered: 0, bareRingMetres: 0, gaps: [] };
    for (const { length, segments } of shoreProfile(lake).rings) {
      if (!length) continue;
      const count = Math.ceil(length / 2), step = length / count, occupied = new Uint8Array(count);
      let segment = 0;
      for (let i = 0; i < count; i++) {
        const at = (i + .5) * step;
        while (at > segments[segment].station + segments[segment].metres) segment++;
        const { x, z, dx, dz, station, metres } = segments[segment];
        const ux = dx / metres, uz = dz / metres, along = at - station;
        occupied[i] = offsets.some(d => field.densityAt(x + along*ux - d*uz, z + along*uz + d*ux) >= .12);
      }
      row.metres += length;
      row.covered += occupied.reduce((total, value) => total + value, 0) * step;
      const first = occupied.indexOf(1);
      if (first < 0) { row.bareRingMetres += length; continue; }
      let run = 0;
      for (let i = 1; i <= count; i++) {
        if (!occupied[(first + i) % count]) run++;
        else if (run) { row.gaps.push(run * step); run = 0; }
      }
    }
    for (const key of ['metres', 'covered', 'bareRingMetres']) network[key] += row[key];
    network.gaps.push(...row.gaps);
    lakes.push({ ...row, gaps: gapStats(row.gaps), patches: field.patches.filter(p => p.lakeIndex === lakeIndex).length });
  }
  return { patches: field.patches.length, plantedLakes: lakes.filter(l => l.patches).length,
    network: { ...network, gaps: gapStats(network.gaps) }, lakes };
}

function nearestOutline(profile, x, z) {
  let nearest;
  for (const [ringIndex, ring] of profile.rings.entries()) {
    for (const edge of ring.segments) {
      const { dx, dz, metres } = edge;
      const u = Math.max(0, Math.min(1, ((x - edge.x) * dx + (z - edge.z) * dz) / metres ** 2));
      const d2 = (x - edge.x - u * dx) ** 2 + (z - edge.z - u * dz) ** 2;
      if (!nearest || d2 < nearest.metresSquared) nearest = { metresSquared: d2, ringIndex, station: edge.station + u * metres };
    }
  }
  return nearest && { metres: Math.sqrt(nearest.metresSquared), ringIndex: nearest.ringIndex, station: nearest.station };
}

function openReach(profile, outline) {
  const { length, patches } = profile.rings[outline.ringIndex];
  if (!patches.length) return { kind: 'longBare', arcGapMetres: length };
  let before = length, after = length;
  const wrap = distance => ((distance % length) + length) % length;
  for (const { shoreStation, halfLength } of patches) {
    const offset = wrap(outline.station - shoreStation);
    if (Math.min(offset, length - offset) <= halfLength) return { kind: 'alongPatch', arcGapMetres: 0 };
    before = Math.min(before, wrap(outline.station - shoreStation - halfLength));
    after = Math.min(after, wrap(shoreStation - halfLength - outline.station));
  }
  const arcGapMetres = before + after;
  const kind = patches.length > 1 && arcGapMetres <= pocketGapMetres ? 'pocketGap' : 'longBare';
  return { kind, arcGapMetres };
}

function nearestReedFringe(profile, x, z) {
  let best;
  for (const patch of profile.patches) {
    const dx = x - patch.x, dz = z - patch.z;
    const long = patch.halfLength, short = patch.halfWidth;
    if (best && Math.max(Math.abs(dx), Math.abs(dz)) - Math.max(long, short) > best.metres) continue;
    const a = Math.abs(dx * patch.ux + dz * patch.uz);
    const b = Math.abs(dz * patch.ux - dx * patch.uz);
    if ((a / long) ** 2 + (b / short) ** 2 <= 1) {
      best = { metres: 0, patch };
      break;
    }
    // Nearest point on the oriented ellipse. Bisection solves the positive
    // Lagrange multiplier for points outside the occupied footprint.
    let lo = 0, hi = Math.max(long, short) * Math.hypot(a, b);
    const aa = long * long, bb = short * short;
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) / 2;
      if ((long * a / (aa + mid)) ** 2 + (short * b / (bb + mid)) ** 2 > 1) lo = mid;
      else hi = mid;
    }
    const t = (lo + hi) / 2;
    const metres = Math.hypot(a * t / (aa + t), b * t / (bb + t));
    if (!best || metres < best.metres) best = { metres, patch };
  }
  return best && {
    metres: best.metres, ringIndex: best.patch.ringIndex, shoreStation: best.patch.shoreStation,
    bankGrade: best.patch.bankGrade, fetchMetres: best.patch.fetch,
  };
}

function relateToShore(profile, bird) {
  const [, , x, y, z, heading] = bird;
  const water = world.sampleWaterLevel(x, z), terrain = world.sampleHeight(x, z);
  return {
    mappedWet: world.sampleWater(x, z), fittedWaterLevelMetres: water ?? null,
    waterlineOffsetMetres: Number.isFinite(water) ? y - water : null,
    terrainHeightMetres: terrain, terrainOffsetMetres: y - terrain,
    directionXZ: { x: Math.cos(heading), z: Math.sin(heading) },
    outline: nearestOutline(profile, x, z), reedFringe: nearestReedFringe(profile, x, z) ?? null,
  };
}

function measureHabitat(counter, previous, birds, profile, frame, time, sampleDistances) {
  const habitat = world.shoreHabitat;
  if (!habitat) return previous;
  const now = new Map();
  for (const bird of birds) {
    const [id, state, x, , z] = bird;
    if (state !== 'swim' || !world.sampleWater(x, z)) continue;
    const density = habitat.densityAt(x, z);
    const category = density >= .55 ? 'dense' : density > 0 ? 'sparse' : 'open';
    counter.wetSwimSamples++;
    counter[category + 'Samples']++;
    counter.totalDensity += density;
    counter.maximumDensity = Math.max(counter.maximumDensity, density);
    const last = previous.get(id);
    if (last && last.category !== 'open' && category === 'open') {
      counter.entriesFromCoverToOpen++;
      counter.firstCoverExit ??= { frame, timeSeconds: time, id, bird };
    }
    if (last && last.category !== 'dense' && category === 'dense') counter.entriesIntoDense++;
    const lastCoverSeconds = category === 'open' ? last?.lastCoverSeconds : time;
    const response = Math.abs(bird[8] ?? 0);
    if (response > 1e-6) {
      counter.shoreResponseSamples++;
      if (response > (counter.strongestShoreResponse?.magnitude ?? 0)) {
        counter.strongestShoreResponse = { magnitude: response, frame, timeSeconds: time,
          bird, environment: relateToShore(profile, bird) };
      }
    }
    if (sampleDistances) {
      const outline = nearestOutline(profile, x, z), fringe = nearestReedFringe(profile, x, z);
      if (outline) counter.outlineDistanceSamples.push(outline.metres);
      if (fringe) counter.fringeDistanceSamples.push(fringe.metres);
      if (outline && outline.metres <= nearBankMetres && category === 'open') {
        const reach = openReach(profile, outline);
        if (reach.kind === 'longBare') counter.nearshoreLongBareSamples++;
        else if (reach.kind === 'pocketGap') {
          counter.nearshorePocketGapSamples++;
          if (lastCoverSeconds !== undefined && time - lastCoverSeconds <= 12) {
            counter.firstPocketFromCover ??= { frame, timeSeconds: time, id, bird, lastCoverSeconds,
              outline, reedFringe: fringe, gapMetres: reach.arcGapMetres };
          }
        }
        else counter.nearshoreAlongPatchSamples++;
      }
    }
    now.set(id, { category, lastCoverSeconds });
  }
  return now;
}

function summarizeHabitat(counter) {
  if (!counter) return null;
  const { fringeDistanceSamples, outlineDistanceSamples, ...counts } = counter;
  function summary(values) {
    if (!values.length) return null;
    values.sort((a, b) => a - b);
    return { samples: values.length, minimum: values[0],
      median: values[Math.floor(values.length * .5)], p90: values[Math.floor(values.length * .9)] };
  }
  return { ...counts, distanceToReedFringeMetres: summary(fringeDistanceSamples),
    distanceToMappedShorelineMetres: summary(outlineDistanceSamples) };
}

function habitatCoverage(anchor) {
  if (!world.shoreHabitat) return null;
  const patches = world.shoreHabitat.patchesNear(anchor.x, anchor.z, 120)
    .filter(patch => patch.lakeName === anchor.lake);
  return {
    mappedPatchesWithin120Metres: patches.length,
    densePatchCentresWithin120Metres: patches.filter(patch => patch.density >= .55).length,
    maximumPatchCentreDensityWithin120Metres: patches.length ? Math.max(...patches.map(patch => patch.density)) : null,
    stationSpanMetres: patches.length ? [
      Math.min(...patches.map(patch => patch.shoreStation)),
      Math.max(...patches.map(patch => patch.shoreStation)),
    ] : null,
  };
}

function comparePairs(analysis, birds, frame, time) {
  const hit = thresholds.map(() => false);
  function witness(a, b, metres, horizontalMetres) {
    return { frame, timeSeconds: time, ids: [a[0], b[0]], metres, horizontalMetres,
      headingSeparationRadians: yawDistance(a[5], b[5]), birds: [a, b] };
  }
  for (let i = 0; i < birds.length; i++) {
    const a = birds[i];
    if (a[1] === 'away' || !Number.isFinite(a[2])) continue;
    for (let j = i + 1; j < birds.length; j++) {
      const b = birds[j];
      if (b[1] === 'away' || !Number.isFinite(b[2])) continue;
      const d = distance(a, b);
      const swimming = a[1] === 'swim' && b[1] === 'swim';
      if (d < (analysis.minimum?.metres ?? Infinity) || (swimming && d < (analysis.swimmingMinimum?.metres ?? Infinity))) {
        const record = witness(a, b, d, Math.hypot(a[2] - b[2], a[4] - b[4]));
        if (d < (analysis.minimum?.metres ?? Infinity)) analysis.minimum = record;
        if (swimming && d < (analysis.swimmingMinimum?.metres ?? Infinity)) analysis.swimmingMinimum = record;
      }
      if (time === 30 && a[0] === 2 && b[0] === 3) {
        analysis.reportedPairAt30Seconds = witness(a, b, d, Math.hypot(a[2] - b[2], a[4] - b[4]));
      }
      if (d >= thresholds.at(-1)) continue;
      for (let k = 0; k < thresholds.length; k++) if (d < thresholds[k]) {
        analysis.pairSamplesBelowMetres[k]++;
        hit[k] = true;
      }
    }
  }
  for (let k = 0; k < hit.length; k++) if (hit[k]) analysis.framesWithPairBelowMetres[k]++;
}

function measureTrack(analysis, now, previous, lakeLevel, frame, time) {
  const [id, state, x, y, z] = now;
  analysis.stateSamples[state] = (analysis.stateSamples[state] ?? 0) + 1;
  if (previous && previous[1] !== state) {
    const name = previous[1] + '->' + state;
    const event = analysis.transitions[name] ??= { count: 0, maximumStep: null, first: { frame, timeSeconds: time, id } };
    event.count++;
    if (Number.isFinite(previous[2]) && Number.isFinite(x)) {
      const metres = distance(now, previous);
      if (metres > (event.maximumStep?.metres ?? -1)) {
        event.maximumStep = { metres, frame, timeSeconds: time, id,
          headingDeltaRadians: yawDistance(previous[5], now[5]), before: previous, after: now };
      }
    }
  }
  if (state === 'away' || !Number.isFinite(x)) return;
  const wet = world.sampleWater(x, z);
  if (wetStates.has(state) && y - lakeLevel <= .35 && !wet) {
    analysis.lowDrySamples++;
    analysis.firstLowDrySample ??= { frame, timeSeconds: time, bird: now };
  }
  if (airStates.has(state)) {
    if (!wet) analysis.airborneSamplesOverLand++;
    const clearance = y - world.sampleHeight(x, z);
    if (clearance < -.01) {
      analysis.belowTerrainSamples++;
      if (clearance < (analysis.lowestClearance?.metres ?? 0)) {
        analysis.lowestClearance = { metres: clearance, frame, timeSeconds: time, bird: now };
      }
    }
  }
  if (!previous || previous[1] === 'away' || !Number.isFinite(previous[2])) return;
  const metres = distance(now, previous);
  if (metres > (analysis.maximumStep?.metres ?? -1)) {
    analysis.maximumStep = { metres, frame, timeSeconds: time, id, before: previous, after: now };
  }
  if (state === 'swim' && previous[1] === 'swim' && metres > (analysis.maximumSwimmingStep?.metres ?? -1)) {
    analysis.maximumSwimmingStep = { metres, frame, timeSeconds: time, id, before: previous, after: now };
  }
}

function compactPose(duck, index) {
  return [duck.id ?? index, duck.state, duck.x, duck.y, duck.z, duck.heading,
    duck.speed, duck.pairResponse, duck.shoreResponse];
}

async function recordRun(anchor, writeRow) {
  const lake = world.lakes.find(item => item.name === anchor.lake);
  assert.ok(lake, 'Missing mapped lake ' + anchor.lake);
  const observer = observerAt(anchor, lake);
  // An off-scene camera skips model posing, while using the production WebGL
  // flock model, clip lengths and simulation. The observer drives all behaviour.
  const camera = new PerspectiveCamera(65, 1.6);
  camera.position.set(0, 5000, 0);
  camera.lookAt(0, 6000, 0);
  const oldRandom = Math.random;
  Math.random = randomFrom(seed);
  try {
    const flock = createLagoonWildlife(new Scene(), camera, world, { density: anchor.density });
    flock.setCalls(false);
    if (anchor.lake === 'Toreadora') assert.ok(flock.prepareObservation(0), 'Toreadora observation unavailable');
    for (let attempt = 0; attempt < 120; attempt++) {
      flock.update(0, 0, observer, true);
      if (flock.diagnostics().flock.length) break;
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.equal(flock.diagnostics().lake, anchor.lake, 'Observer opened a different lake');
    assert.equal(flock.diagnostics().flock.length, anchor.density, 'Teal assets did not load');
    const habitat = world.shoreHabitat ? newHabitatCounter() : null;
    const profile = shoreProfile(lake);
    const analysis = {
      name: anchor.name, lake: anchor.lake, density: anchor.density,
      observer: { x: observer.x, y: observer.y, z: observer.z }, lakeLevelMetres: lake.worldY,
      minimum: null, swimmingMinimum: null, reportedPairAt30Seconds: null,
      pairSamplesBelowMetres: thresholds.map(() => 0), framesWithPairBelowMetres: thresholds.map(() => 0),
      stateSamples: {}, transitions: {}, lowDrySamples: 0, airborneSamplesOverLand: 0, belowTerrainSamples: 0,
      habitat, habitatCoverage: habitatCoverage(anchor), maximumConcurrent: 0, finalSwimming: 0,
      forageRoutes: flock.diagnostics().forageRoutes?.find(site => site.lake === anchor.lake)?.tracks ?? [],
    };
    let previous = new Map(), previousHabitat = new Map();
    for (let frame = 0; frame <= seconds * hz; frame++) {
      const time = frame / hz;
      flock.update(frame === 0 ? 0 : 1 / hz, time, observer, true);
      const diagnostics = flock.diagnostics();
      const birds = diagnostics.flock.map(compactPose);
      assert.equal(birds.length, anchor.density, 'Flock resized during a fixed-density run');
      analysis.maximumConcurrent = Math.max(analysis.maximumConcurrent, birds.filter(bird => bird[1] !== 'away').length);
      analysis.finalSwimming = birds.filter(bird => bird[1] === 'swim').length;
      comparePairs(analysis, birds, frame, time);
      if (time === 30 && analysis.reportedPairAt30Seconds) {
        analysis.reportedPairAt30Seconds.environment =
          analysis.reportedPairAt30Seconds.birds.map(bird => relateToShore(profile, bird));
      }
      for (const bird of birds) measureTrack(analysis, bird, previous.get(bird[0]), lake.worldY, frame, time);
      if (habitat) previousHabitat = measureHabitat(habitat, previousHabitat, birds,
        profile, frame, time, frame % Math.round(hz / 2) === 0);
      previous = new Map(birds.map(bird => [bird[0], bird]));
      await writeRow({ scenario: anchor.name, frame, timeSeconds: time,
        simulationTimeSeconds: diagnostics.simulationTime ?? diagnostics.siteTime ?? null, birds });
    }
    flock.quiet();
    analysis.habitat = summarizeHabitat(habitat);
    return analysis;
  } finally {
    Math.random = oldRandom;
  }
}

async function scoreExisting(path) {
  assert.ok(world.shoreHabitat, '--root must provide a shared shore habitat to score tracks');
  const input = createReadStream(path).pipe(createGunzip());
  const lines = createInterface({ input, crlfDelay: Infinity });
  const states = new Map();
  let source;
  for await (const line of lines) {
    const row = JSON.parse(line);
    if (!row.scenario) {
      source = row;
      assert.deepEqual(row.tuple, tuple, 'Unexpected replay format');
      continue;
    }
    if (!states.has(row.scenario)) {
      const anchor = runs.find(item => item.name === row.scenario);
      const lake = world.lakes.find(item => item.name === anchor?.lake);
      assert.ok(lake, 'Replay names an unknown lake');
      states.set(row.scenario, { result: newHabitatCounter(), previous: new Map(), profile: shoreProfile(lake) });
    }
    const state = states.get(row.scenario);
    state.previous = measureHabitat(state.result, state.previous, row.birds, state.profile,
      row.frame, row.timeSeconds, row.frame % Math.round(source.hz / 2) === 0);
    if (row.timeSeconds === 30) {
      state.reportedPairAt30Seconds = row.birds
        .filter(bird => (bird[0] === 2 || bird[0] === 3) && Number.isFinite(bird[2]))
        .map(bird => ({ bird, environment: relateToShore(state.profile, bird) }));
    }
    states.set(row.scenario, state);
  }
  assert.ok(source && states.size, 'Empty replay');
  return {
    habitatRoot: root, label: values.label ?? null, sourceSha256, source,
    runs: [...states].map(([name, state]) => {
      const anchor = runs.find(item => item.name === name);
      return { name, habitat: summarizeHabitat(state.result), habitatCoverage: habitatCoverage(anchor),
        reportedPairAt30Seconds: state.reportedPairAt30Seconds };
    }),
  };
}

async function writeXY(path, summary, framesPerSecond) {
  const windows = [];
  if (summary.runs.some(run => run.name === 'Toreadora:8')) {
    windows.push({ name: 'Original Toreadora pair at 30 seconds', scenario: 'Toreadora:8',
      ids: [2, 3], start: 27, end: 33, focus: 30, samples: [] });
  }
  for (const anchor of anchors) {
    const run = summary.runs.find(item => item.name === anchor.lake + ':8' && item.habitat);
    const pocket = run?.habitat.firstPocketFromCover;
    const event = pocket ?? run?.habitat.firstCoverExit;
    if (!event) continue;
    const [, , x, , z] = event.bird;
    windows.push({
      name: pocket ? 'Reed pocket opening' : 'Representative exit from reed cover', scenario: run.name,
      ids: [event.id], start: Math.max(0, (pocket ? pocket.lastCoverSeconds : event.timeSeconds) - 2),
      end: event.timeSeconds + 3, focus: event.timeSeconds, event,
      surroundingReedPatches: world.shoreHabitat.patchesNear(x, z, 30).filter(patch => patch.lakeName === anchor.lake),
      samples: [],
    });
  }
  const step = Math.round(framesPerSecond * .15);
  const lines = createInterface({ input: createReadStream(path).pipe(createGunzip()), crlfDelay: Infinity });
  for await (const line of lines) {
    const row = JSON.parse(line);
    for (const window of windows) {
      if (window.scenario !== row.scenario || row.timeSeconds < window.start || row.timeSeconds > window.end) continue;
      if (row.frame % step && Math.abs(row.timeSeconds - window.focus) > 1e-9) continue;
      for (const [id, state, x, y, z, heading, , , shoreResponse] of row.birds) {
        if (!window.ids.includes(id) || !Number.isFinite(x)) continue;
        window.samples.push({ timeSeconds: row.timeSeconds, id, state, x, y, z, headingRadians: heading,
          density: world.shoreHabitat?.densityAt(x, z) ?? null, shoreResponse });
      }
    }
  }
  await writeFile(join(out, 'xy.json'), JSON.stringify({
    intervalSeconds: step / framesPerSecond, axisX: 'east metered world coordinate', axisY: 'world Z in metres, positive south',
    windows,
  }, null, 2) + '\n');
}

try {
  await mkdir(out, { recursive: true });
  const output = join(out, 'summary.json');
  if (values.survey) {
    await writeFile(output, JSON.stringify(measureBanks(), null, 2) + '\n');
  } else if (values.score) {
    const summary = await scoreExisting(resolve(values.score));
    await writeFile(output, JSON.stringify(summary, null, 2) + '\n');
    await writeXY(resolve(values.score), summary, summary.source.hz);
  } else {
    const metadata = {
      root, label: values.label ?? null, sourceSha256, seconds, hz, intervalSeconds: 1 / hz, seed, tuple,
      units: { position: 'm', distance: 'm', heading: 'rad', time: 's', speed: 'm/s' },
      pairThresholdsMetres: thresholds,
      model: 'Production flock and bundled WebGL teal clips on fitted world terrain; rendering and calls omitted',
      habitatDefinition: 'Swimming on fitted wet water only. Open density 0; dense density >= .55. Opening entries count cover-to-open transitions for each tracked bird.',
      fringeDefinition: 'Fringe and source shoreline distances sampled at approximately 2 Hz. For open water within 14 m of the outline, gaps between reed stations <=55 m count as pocket gaps; wider or unbounded gaps count as long bare shore. These definitions do not infer why a bank was left bare.',
      continuityDefinition: 'Stable ID between adjacent active frames. Away intervals have no step distance.',
    };
    const gzip = createGzip({ level: 1 });
    const stream = createWriteStream(join(out, 'frames.ndjson.gz'));
    gzip.pipe(stream);
    const writeRow = row => gzip.write(JSON.stringify(row) + '\n') ? undefined : once(gzip, 'drain');
    await writeRow(metadata);
    const result = [];
    try {
      for (const anchor of runs) {
        if (values.case && !values.case.includes(anchor.name)) continue;
        console.error('Replaying', anchor.name);
        result.push(await recordRun(anchor, writeRow));
      }
    } finally {
      gzip.end();
      await finished(stream);
    }
    const summary = { ...metadata, runs: result };
    await writeFile(output, JSON.stringify(summary, null, 2) + '\n');
    await writeXY(join(out, 'frames.ndjson.gz'), summary, hz);
  }
  console.error('Saved', output);
} finally {
  globalThis.fetch = oldFetch;
  world.dispose();
}
