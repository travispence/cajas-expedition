import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Scene } from './vendor/three.module.js';
import { createWorld } from './js/world.js';
import { createPilot } from './js/motion.js';
import { CONDOR_PERCH_OFFSET } from './js/characters.js';
import { FLIGHT_CLEARANCE, resetFlightDynamics } from './js/flight-dynamics.js';
import { createCondorHandoff } from './js/condor-handoff.js';

const { values } = parseArgs({
  options: {
    before: { type: 'string', default: '939f0f5' },
    runs: { type: 'string', default: '11' },
    help: { type: 'boolean' },
  },
});
if (values.help) {
  console.log('node experiments/flight/bench-landing.mjs [--before REVISION] [--runs COUNT]');
  console.log('Compare the current planner with a Git revision at the five recorded Pixel 7 flight poses.');
  process.exit(0);
}
const runs = Number(values.runs);
assert.ok(Number.isSafeInteger(runs) && runs >= 1 && runs <= 500, '--runs must be an integer from 1 to 500');

// The first three points are the recorded open, cliff, and wooded approaches.
// Ruta 1 exercises a turn back to dry footing. The last point is the guided gate.
const cases = [
  {
    name: 'open',
    coordinates: [6245.254833995939, 1017.9673750610946, -3071.254833995939],
    heading: 0,
    accepted: true,
  },
  {
    name: 'cliff',
    coordinates: [4025, 989.5133728027349, -5768],
    heading: -2.99418061013785,
    accepted: true,
  },
  {
    name: 'dense',
    coordinates: [3338.243203277341, 919.8968309496522, -2735.3667234472928],
    heading: Math.PI / 6,
    accepted: false,
  },
  {
    name: 'ruta1',
    coordinates: [3417.833774009968, 924.7842041734871, -3001.184418670612],
    heading: .5360975200836636,
    cruising: true,
    accepted: true,
  },
  {
    name: 'guided',
    coordinates: [6032, 1118.2177734375, -3060],
    heading: Math.PI / 2,
    target: { x: 6200, z: -3060 },
    accepted: true,
  },
];

const repo = fileURLToPath(new URL('../../', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
const revision = git('rev-parse', '--verify', '--end-of-options', values.before + '^{commit}');
const moduleUrl = new URL('./js/condor-handoff.js', import.meta.url);
const historicalSource = git('show', revision + ':experiments/flight/js/condor-handoff.js').replace(
  /(\bfrom\s+)(['"])(\.\.?\/[^'"]+)\2/g,
  (_match, prefix, quote, path) => prefix + quote + new URL(path, moduleUrl).href + quote,
);
const { createCondorHandoff: createHistoricalHandoff } = await import(
  'data:text/javascript;base64,' + Buffer.from(historicalSource).toString('base64')
);

// This replay uses the bundled terrain and requires neither a server nor a DOM.
const previousFetch = globalThis.fetch;
globalThis.fetch = async input => {
  const url = new URL(input);
  assert.equal(url.protocol, 'file:', 'The bench only reads bundled assets');
  try {
    return new Response(await readFile(url));
  } catch (error) {
    if (error.code === 'ENOENT') return new Response(null, { status: 404 });
    throw error;
  }
};
let world;
try {
  const routes = JSON.parse(await readFile(new URL('./data/routes.json', import.meta.url), 'utf8'));
  world = await createWorld(new Scene(), { trailData: routes, withPlantTextures: false, withFieldSites: true, withWildFlora: true });
} finally {
  globalThis.fetch = previousFetch;
}

function request(factory, test) {
  const [x, y, z] = test.coordinates;
  const pilot = {
    ...createPilot(), x, y, z, mode: 'flight', heading: test.heading, pitch: .065, bank: 0,
    cruising: test.cruising ?? false, actualSpeed: 22,
  };
  resetFlightDynamics(pilot, { airspeed: 22 });
  const handoff = factory({ flightClearance: FLIGHT_CLEARANCE, perchOffset: CONDOR_PERCH_OFFSET, resetFlightDynamics });
  const start = performance.now();
  const result = test.target
    ? handoff.startGuidedLanding(pilot, world, { site: test.target })
    : handoff.startLanding(pilot, world);
  return {
    ms: performance.now() - start,
    decision: { result, phase: handoff.phase, site: handoff.site },
    handoff, pilot,
  };
}

function complete({ decision, handoff, pilot }) {
  if (!decision.result.ok) return null;
  for (let step = 1; step <= 600; step++) {
    const { event } = handoff.update(pilot, world, .05);
    if (event) {
      assert.equal(event, 'perched');
      return { seconds: step * .05, x: pilot.x, y: pilot.y, z: pilot.z, heading: pilot.heading };
    }
  }
  assert.fail('Accepted landing did not reach the perch within 30 simulated seconds');
}

function summarize(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  const round = n => Number(n.toFixed(3));
  return { medianMs: round(median), maximumMs: round(sorted.at(-1)), samplesMs: samples.map(round) };
}

try {
  const variants = { before: createHistoricalHandoff, after: createCondorHandoff };
  const results = cases.map(test => {
    const before = request(variants.before, test);
    const after = request(variants.after, test);
    assert.equal(before.decision.result.ok, test.accepted, test.name);
    assert.deepEqual(after.decision, before.decision, test.name);
    const touchdown = complete(after);
    assert.deepEqual(touchdown, complete(before), test.name);

    const durations = { before: [], after: [] };
    for (let i = 0; i < runs; i++) {
      const order = i % 2 ? ['after', 'before'] : ['before', 'after'];
      for (const side of order) {
        const run = request(variants[side], test);
        assert.deepEqual(run.decision, before.decision, test.name);
        durations[side].push(run.ms);
      }
    }
    return {
      ...test, ...after.decision, touchdown,
      before: summarize(durations.before), after: summarize(durations.after),
    };
  });
  console.log(JSON.stringify({
    environment: `Node ${process.versions.node} on ${process.platform}/${process.arch}`,
    before: revision, currentHead: git('rev-parse', 'HEAD'), runs, cases: results,
  }, null, 2));
} finally {
  world.dispose();
}
