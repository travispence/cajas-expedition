import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { observeSource, watchGL } from '../../../tools/vegetation/counters.mjs';
import { loadCeiling, observeBlock, validateObservation } from '../../../tools/vegetation/host-load.mjs';

test('bank profiling separates the water mask and the dry planting pass without changing timed runs', () => {
  const file = 'js/meadow-bank.js';
  const sample = 'function wetFootprint(){} function update(){} function bankTufts(){}';
  assert.equal(observeSource(file, sample, false), sample);
  for (const name of ['update', 'wetFootprint', 'bankTufts']) {
    assert.ok(observeSource(file, sample, true).includes("watch('meadow-bank.js." + name + "'"));
  }
});
import * as T from '../vendor/three.module.js';
import { createViewBatches } from '../js/landscape-visibility.js';
import {
  aggregate,
  combine,
  capacities,
  passes,
  bestSettings,
  csv,
  limiter,
  stats,
  summarize,
  strongestDrop,
  sustainable,
  visibility,
} from '../../../tools/vegetation/numbers.mjs';
import {
  addScan,
  planting,
  roundTrip,
  pressureOrder,
  motionScans,
  scenePreferences,
  blocks,
  localGame,
  settings,
  plan,
  order,
  matches,
  sameView,
  matchStudies,
  verifyCounts,
} from '../../../tools/vegetation/plan.mjs';
import { study } from '../../../tools/vegetation/study.mjs';
import { capacityFigure } from '../../../tools/vegetation/figure.mjs';
import { pressure } from '../../../tools/vegetation/pressure.mjs';
import { classify } from '../../../tools/vegetation/group.mjs';
import { survey, paths, categories } from '../../../tools/vegetation/routes.mjs';

function run(n = 180, dt = 16.67, cpu = 3, gpu = 9) {
  return { samples: Array.from({ length: n }, () => ({ dt, cpu, gpu, calls: 108, tri: 390120 })) };
}

test('distance scan finds a shifted falloff and excludes unobserved or sparsely sampled bands', () => {
  const bins = Array.from({ length: 90 }, (_, i) => ({ meters: 5 * i + 2.5, n: 100, contrast: i < 66 ? 16 : 9 }));
  assert.equal(strongestDrop(bins).boundary, 330);
  assert.equal(strongestDrop(bins).drop, 7);
  bins[66].n = 0;
  assert.equal(strongestDrop(bins), null);
  assert.equal(strongestDrop(bins.filter(b => b.n)), null);
  bins[66].n = 1;
  for (const bin of bins) bin.n = 5;
  assert.equal(strongestDrop(bins), null);
  const window = bins.slice(63, 69);
  for (const bin of window) bin.n = 100;
  window[0].n = 200;
  window[0].contrast = 12;
  assert.equal(strongestDrop(window.reverse()).drop, 5);
});

test('moving results use elapsed frames, nearest ranks and the slowest one percent', () => {
  const r = run(180, 16);
  r.samples[4].dt = 112;
  r.samples[6].dt = 74;
  delete r.samples[9].gpu;
  const { dt, gpu, low, fps } = summarize([r]);
  assert.equal(gpu.n, 179);
  assert.equal(dt.p99, 74);
  assert.equal(dt.max, 112);
  assert.equal(dt.worst, 93);
  assert.equal(low, 1000 / 93);
  assert.ok(Math.abs(fps - 180000 / (178 * 16 + 112 + 74)) < 0.00001);
  assert.deepEqual(stats([]), {});
  assert.throws(() => summarize([]), /No measured/);
});

test('a missing GPU timer never becomes zero and skipped heavy frames cannot raise capacity', () => {
  const clean = run(),
    busy = run(180, 16.7, 9, 18.2),
    slow = run(180, 34, 5, 29);
  const disabled = run(180, 25, 20, null);
  const row = aggregate({ runs: [disabled] });
  assert.equal(row.gpu_mean, null);
  assert.equal(row.gpuSamples, 0);
  assert.match(limiter(row), /GPU unknown/);
  assert.ok(!sustainable([clean, busy], 60));
  assert.ok(sustainable([clean, busy], 45));
  assert.equal(limiter(aggregate({ runs: [busy] })), 'GPU');
  assert.equal(limiter(aggregate({ runs: [clean] })), '60 Hz ceiling');
  const data = [
    [6, clean],
    [0.5, clean],
    [1, busy],
    [2, disabled],
    [3, slow],
  ].map(([density, item]) => ({ density, runs: [clean, item] }));
  assert.deepEqual(capacities(data), { 60: 0.5, 45: 1, 30: 2 });
  assert.deepEqual(capacities([{ density: 1, runs: [slow] }]), { 60: null, 45: null, 30: null });
  assert.equal(csv([{ label: 'Water, "shore"', time: null }]), 'label,time\n"Water, ""shore""",\n');
});

test('memory-bounded replays counterbalance every route and combine intervals before computing rates', () => {
  const ids = ['grass', 'grove', 'shore', 'macro', 'glide', 'flight', 'sprint'];
  const names = ['original', 'stock', 'high'];
  const order = blocks(ids, names, 2, 2);
  assert.equal(order.length, 24);
  for (const id of ids) {
    const tasks = order.filter(t => t.routes.includes(id));
    const a = tasks.filter(t => !t.pass).map(t => t.build);
    const b = tasks.filter(t => t.pass).map(t => t.build);
    assert.deepEqual(a, b.reverse());
    assert.deepEqual(a.slice().sort(), names.slice().sort());
  }
  assert.deepEqual(
    order.filter(j => !j.pass && j.block < 3 && !j.place).map(j => j.build),
    names,
  );
  assert.throws(() => blocks(ids, names, 0, 1));
  assert.throws(() => blocks(ids, ['stock', 'stock'], 4, 1));
  assert.throws(() => blocks(ids, ['original', 'unrecognized'], 2, 2));
  const sample = (dt, discarded) => ({ runs: [run(150, dt)], summary: { discarded } });
  const pooled = combine([sample(20, 0), sample(60, 2)]);
  assert.equal(pooled.runs.length, 2);
  assert.equal(pooled.summary.discarded, 2);
  assert.equal(pooled.summary.fps, 25);
  assert.equal(pooled.summary.dt[0], 40);
  assert.equal(pooled.summary.dt[4], 60);
});

test('the middle tier follows the fixed medium scene and a low test does not force high shadows', () => {
  const medium = scenePreferences(settings({ quality: 'medium' }));
  assert.deepEqual(medium, {
    quality: 'auto',
    vegetationDetail: 'auto',
    waterDetail: 'auto',
    shadowDetail: 'auto',
    vegetation: true,
  });
  assert.equal(scenePreferences(settings({ quality: 'low' })).shadowDetail, 'low');
  assert.equal(scenePreferences(settings({ strategy: 'unshadowed' })).shadowDetail, 'low');
  assert.equal(scenePreferences(settings({ strategy: 'bare' })).vegetation, false);
  assert.equal(scenePreferences(settings({})).vegetationDetail, 'high');
});

test('the load plan binds each layer to an occupied route and refuses ambiguous inputs', () => {
  assert.equal(plan(settings({})).length, Object.keys(paths).length);
  const base = plan(
    settings({
      mode: 'pressure',
      routes: [...Object.keys(paths), 'stream'].join(','),
      layers: ['all', ...Object.keys(categories)].join(','),
    }),
  );
  assert.equal(base.length, (6 + Object.keys(categories).length) * 9);
  assert.equal(base.length, new Set(base.map(d => d.key)).size);
  assert.ok(base.some(d => d.id === 'stream' && d.layer === 'rush' && d.density === 10));
  assert.equal(survey.sprint.travel / 3, 49.5);
  assert.equal(survey.glide.travel / 3, 120);
  assert.equal(survey.boost.travel / 3, 300);
  for (const hz of [30, 45, 60]) {
    const config = settings({ mode: 'transition', routes: 'boost', hz: String(hz), frames: String(2 * hz) });
    assert.equal((survey.boost.travel * config.hz) / config.frames, 450);
  }
  assert.deepEqual(
    [order(0, 0), order(0, 1), order(1, 0)],
    [
      [0, 1],
      [1, 0],
      [1, 0],
    ],
  );
  assert.equal(localGame().port, '8794');
  for (const u of ['https://example.com', 'file:///', 'http://127.0.0.1@invalid.example'])
    assert.throws(() => localGame(u));
  for (const bad of [
    { frames: '0' },
    { quality: 'auto' },
    { density: '10,1,1.0' },
    { policy: 'missing' },
    { routes: 'missing' },
    { routes: 'grass', mode: 'transition' },
    { routes: 'sprint', hz: '30' },
    { routes: 'glide', mode: 'transition', hz: '15' },
    { mode: 'pressure', layers: 'rush', routes: 'grass' },
    { layers: 'wood,wood' },
    { reference: 'http://localhost/', repeat: '1' },
    { resume: true, mode: 'route' },
  ])
    assert.throws(() => plan(settings(bad)));
});

test('matching a visible count requires the same lens, clock, weather, hardware and preset', () => {
  const pose = {
    position: [1, 2, 3],
    rotation: [0, 0.6, 0, 0.8],
    fov: 62,
    near: 0.2,
    at: 12,
    weather: [0.4, 0.5, 0.34],
  };
  sameView(pose, structuredClone(pose));
  sameView(pose, { ...pose, at: 12.15, weather: [0.403, 0.505, 0.34] });
  for (const change of [
    { fov: 46 },
    { near: 0.1 },
    { at: 12.2 },
    { weather: null },
    { weather: [0.4, 0.54, 0.34] },
    { rotation: [0, 0, 0, 1] },
  ])
    assert.throws(() => sameView(pose, { ...pose, ...change }));
  const record = {
    browser: 'Chrome',
    device: { gpu: 'example', samples: 4, resolution: [1280, 720], dpr: 1 },
    config: settings({}),
  };
  matches(record, structuredClone(record));
  for (const change of [
    { config: settings({ seed: 333 }) },
    { config: settings({ policy: 'photo' }) },
    { device: { ...record.device, dpr: 2 } },
  ])
    assert.throws(() => matches(record, { ...record, ...change }));
  const d = visibility({
    resident: 10,
    total: { submitted: 17, visible: 5 },
    dist: { 2: { solid: 1 }, 30: { solid: 2 } },
    atLeastPixels: { 4: 3, 16: 1 },
    overdraw: { mean: 1.8 },
  });
  assert.deepEqual(
    [d.resident, d.submitted, d.visible, d.visible4, d.visible16, d.near12, d.near30],
    [10, 17, 5, 3, 1, 1, 3],
  );
  assert.deepEqual([d.visible64, d.visible256, d.visible1024], [0, 0, 0]);
});

test('the hidden bank is a negative control and never inflates a visible sedge limit', () => {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(64, 1, 0.1, 500);
  const trial = pressure({ T, scene, camera, world: {}, group: classify });
  const before = scene.onBeforeRender;
  trial.select('sedge', 64);
  assert.equal(scene.onBeforeRender, before);
  const stress = trial.stats();
  assert.ok(stress.culled);
  assert.equal(stress.marked, 0);
  assert.deepEqual(capacities([{ density: 64, runs: [run(12, 16.67, 1, 4)], stress }]), {
    60: null,
    45: null,
    30: null,
  });
  assert.throws(() => trial.select('rush', 64), /No active/);
  assert.throws(() => trial.select('all', 1), /No active/);
});

test('a packed crown pressure pass preserves the original buffers, restores them and selects only its species', () => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(65, 1.5, 0.1, 600);
  camera.updateMatrixWorld();
  const src = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 5);
  for (let i = 0; i < 5; i++) src.setMatrixAt(i, new T.Matrix4().makeTranslation(i - 2, 0, -11));
  const kind = new T.InstancedBufferAttribute(Uint8Array.from([0, 1, 2, 3, 4]), 1);
  src.geometry.setAttribute('plantKind', kind);
  const view = createViewBatches();
  const mesh = view.add(src, { mixed: true, upright: true, layer: 'shore' });
  scene.add(mesh);
  view.update(camera);
  const original = mesh.geometry;
  assert.equal(classify(mesh), 'tussock');
  const saved = original.attributes.stemRoot.array.slice();
  const world = { sampleBase: () => 0, sampleWater: () => false, onTrail: () => false };
  const trial = pressure({ T, scene, camera, world, group: classify });
  const before = scene.onBeforeRender;
  const draw = () => scene.onBeforeRender(null, scene, camera);
  for (const [layer, n] of [
    ['tuft', 2],
    ['shrub', 1],
    ['cushion', 1],
    ['puya', 1],
    ['tussock', 5],
    ['all', 5],
  ]) {
    trial.select(layer, 3);
    draw();
    assert.equal(trial.stats().marked, n);
    assert.equal(trial.stats().output, n * 3);
    assert.equal(mesh.count, 5 + 2 * n);
    assert.equal(mesh.geometry.instanceCount, mesh.count);
    const attrs = mesh.geometry.attributes;
    assert.equal(attrs.position, src.geometry.attributes.position);
    assert.notEqual(attrs.stemRoot, original.attributes.stemRoot);
    const generated = attrs.stemRoot.array.slice();
    trial.release();
    assert.equal(mesh.count, 5);
    assert.equal(mesh.geometry, original);
    draw();
    assert.deepEqual(mesh.geometry.attributes.stemRoot.array, generated);
    trial.reset();
    assert.deepEqual(original.attributes.stemRoot.array, saved);
    assert.equal(scene.onBeforeRender, before);
  }
  trial.select('all', 1);
  draw();
  assert.equal(mesh.geometry, original);
  trial.reset();
});

test('the comparison viewer pairs different policies but refuses mismatched paths and warmups', () => {
  const stock = {
    about: {
      browser: 'Chrome',
      device: { gpu: 'example', resolution: [1280, 720], dpr: 1, samples: 4 },
      config: settings({ routes: 'grass', policy: 'stock' }),
    },
    poses: { grass: { at: 41.25, position: [4, 1, -20], rotation: [0, 0, 0, 1], near: 0.15, fov: 65 } },
  };
  const high = structuredClone(stock);
  high.about.config.policy = 'high';
  matchStudies(stock, high);
  stock.motion = { frames: 90, warm: 16, hz: 30, poses: {} };
  high.motion = structuredClone(stock.motion);
  matchStudies(stock, high);
  for (const key of ['frames', 'warm', 'hz']) {
    const changed = structuredClone(high);
    changed.motion[key]++;
    assert.throws(() => matchStudies(stock, changed), /Different/);
  }
  for (const key of ['frames', 'repeat', 'warm']) {
    const changed = structuredClone(high);
    changed.about.config[key]++;
    assert.throws(() => matchStudies(stock, changed), /Different replay/);
  }
  high.poses.grass.at += 0.03;
  assert.throws(() => matchStudies(stock, high), /Capture time/);
  delete high.poses.grass;
  assert.throws(() => matchStudies(stock, high), /Missing audit/);
});

test('crossings match the heading, warmup and rate without mixing measurements from the same ridge', () => {
  const pass = { frames: 180, warm: 32 };
  const pose = { position: [1, 2, -10], rotation: [0, 0, 0, 1], at: 40.25, near: 0.18, fov: 66 };
  const motion = { ...pass, poses: {}, scans: {} };
  assert.equal(addScan(motion, 'boost', pass, pose), 'boost');
  const older = { ...pass, poses: { boost: pose } };
  assert.deepEqual(motionScans(older), motion.scans);
  assert.throws(() => addScan(motion, 'boost', { ...pass, hz: 60 }, pose), /Duplicate/);
  const top = { frames: 60, warm: 16, hz: 30 };
  assert.throws(() => addScan(motion, 'boost', top, { ...pose, fov: 45 }), /different fov/);
  assert.equal(addScan(motion, 'boost', top, pose), 'boost-30-60');
  assert.equal(addScan(motion, 'boost', { ...top, frames: 90 }, pose), 'boost-30-90');
  assert.deepEqual(motionScans(motion)['boost-30-60'], { route: 'boost', ...top });
});

test('the audit distinguishes program objects, shared stages and actual shader source changes', async () => {
  class GL {
    VERTEX_SHADER = 1;
    createShader() {
      return {};
    }
    shaderSource() {}
    attachShader() {}
    useProgram() {}
  }
  const scope = {
    window: {},
    WebGL2RenderingContext: GL,
    structuredClone,
    performance,
    TextEncoder,
    crypto: globalThis.crypto,
  };
  runInNewContext('(' + watchGL.toString() + ')(true)', scope);
  const gl = new GL();
  const variant = fragment => {
    const program = {};
    for (const [type, text] of [
      [1, 'vertex'],
      [2, fragment],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text);
      gl.attachShader(program, shader);
    }
    gl.useProgram(program);
    return scope.window.__vg.variant(program);
  };
  const [a, b, c] = await Promise.all([variant('blade'), variant('blade'), variant('crown')]);
  assert.notEqual(a.program, b.program);
  assert.equal(a.vertex, c.vertex);
  assert.equal(a.fragment, b.fragment);
  assert.notEqual(a.fragment, c.fragment);
  assert.match(a.fragment, /^[0-9a-f]{64}$/);
});

test('the printable chart keeps measured points on common axes and requires all six combined routes', () => {
  const sweep = ['grass', 'grove', 'shore', 'flight', 'rock', 'storm'].flatMap(id =>
    [0.5, 1, 2].map(density => ({ id, layer: 'all', density, dt_mean: 17 + 5 * density, visible4: 23 })),
  );
  const before = { sweep, about: { device: { resolution: [1280, 720] } }, title: 'Original' };
  const after = { sweep: sweep.slice(0, -2), title: 'A & B' };
  assert.equal(capacityFigure({ before, after }), null);
  after.sweep = sweep;
  const svg = capacityFigure({ before, after });
  assert.equal(svg.match(/<circle/g).length, 38);
  assert.ok(svg.includes('A &amp; B'));
  assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
});

test('the offline plant map only compares complete layers with reconciled pixel counts', t => {
  const root = mkdtempSync(join(tmpdir(), 'cajas-maps-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const compare = fileURLToPath(new URL('../../../tools/vegetation/compare.mjs', import.meta.url));
  const args = [compare, '--before', 'stock', '--after', 'high', '--out', 'result'];
  const build = () => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });
  const output = () => readFileSync(join(root, 'result', 'index.html'), 'utf8');
  for (const policy of ['stock', 'high']) {
    const folder = join(root, policy);
    mkdirSync(folder);
    const study = {
      routes: [{ id: 'grass', pixels: 45 }],
      batches: [
        { id: 'grass', category: 'wood', pixels: 37 },
        { id: 'grass', category: 'meadow', pixels: 8 },
      ],
      poses: { grass: { at: 40.25, position: [1, 2, 3], rotation: [0, 0, 0, 1], near: 0.18, fov: 65 } },
      about: {
        browser: 'Chrome',
        device: { resolution: [1280, 720], dpr: 1, samples: 4, gpu: 'test' },
        config: settings({ policy, routes: 'grass' }),
      },
      overall: {},
      transition: [],
      images: '.',
    };
    writeFileSync(join(folder, 'measures.json'), JSON.stringify(study));
    for (const file of ['routes.csv', 'batches.csv', 'grass.png']) writeFileSync(join(folder, file), file);
  }
  const missing = build();
  assert.equal(missing.status, 0, missing.stderr);
  assert.doesNotMatch(output(), /"plantPixels":/);
  for (const policy of ['stock', 'high']) writeFileSync(join(root, policy, 'grass-ids.png'), policy);
  writeFileSync(join(root, 'Field report.pdf'), '%PDF-1.7');
  args.push('--report', 'Field report.pdf');
  const full = build();
  assert.equal(full.status, 0, full.stderr);
  assert.match(output(), /"report":"Field%20report.pdf"/);
  assert.equal(readFileSync(join(root, 'result', 'Field report.pdf'), 'utf8'), '%PDF-1.7');
  args[args.length - 1] = 'wrong.html';
  assert.match(build().stderr, /Unexpected report extension/);
  args.splice(-2);
  assert.match(output(), /"plantPixels":\{"grass":\{"wood":37,"meadow":8\}/);
  assert.equal(readFileSync(join(root, 'result', 'views', 'after', 'grass-ids.png'), 'utf8'), 'high');
  const file = join(root, 'high', 'measures.json');
  const report = JSON.parse(readFileSync(file, 'utf8'));
  report.batches[0].pixels++;
  writeFileSync(file, JSON.stringify(report));
  assert.match(build().stderr, /Plant mask area differs/);
});

test('host-load controls preserve slow results and reject busy blocks without judging FPS', async () => {
  assert.equal(loadCeiling(), undefined);
  for (const value of ['0', 'foo', -1, 'Infinity']) assert.throws(() => loadCeiling(value), /positive/);
  const values = [15, 11, 6, 8, 5, 11];
  const read = () => [values.shift(), 4, 3];
  const waits = [];
  const slow = await observeBlock(8, () => ({ fps: 22 }), read, ms => waits.push(ms));
  assert.deepEqual(waits, [10000, 10000]);
  assert.deepEqual(slow.waiting, [15, 11]);
  assert.equal(slow.loadBefore[0], 6);
  assert.equal(slow.peak, 8);
  validateObservation(slow, 8);
  assert.throws(() => validateObservation({ ...slow, peak: 7 }, 8), /peak differs/);
  assert.throws(() => validateObservation(undefined, 8), /Missing/);
  const busy = await observeBlock(8, () => ({ fps: 60 }), read);
  assert.equal(busy.accepted, false);
  assert.throws(() => validateObservation(busy, 8), /exceeded/);
  await assert.rejects(observeBlock(8, () => Promise.reject(new Error('driver error')), () => [3]), /driver error/);
});

test('a chosen host load applies only to serial timing blocks', { skip: process.platform === 'win32' }, () => {
  const original = 'http://127.0.0.1:8796/experiments/flight/';
  for (const scope of ['quick', 'routes', 'full', 'extended']) {
    const jobs = study({ original, scope, 'max-load': '8.5' });
    const control = study({ original, scope });
    for (const [i, job] of jobs.entries()) {
      if (job.command === 'serial') assert.equal(job.options['max-load'], 8.5);
      else assert.deepEqual(job, control[i]);
      assert.equal(control[i].options['max-load'], undefined);
    }
  }
});

test('serial comparisons rebuild from complete blocks and reject changed requests and mismatched captures', t => {
  const root = mkdtempSync(join(tmpdir(), 'cajas-series-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const args = { routes: 'grass', frames: '2', repeat: '1', warm: '3' };
  const options = settings({ ...args, policy: 'stock' }),
    names = ['high', 'low'];
  const save = (name, d) => writeFileSync(join(root, name + '.json'), JSON.stringify(d));
  const url = localGame().href;
  const jobs = blocks(['grass'], names, 1, 1).map((job, i) => {
    const folder = join('parts', '00' + (i + 1) + '-' + job.build);
    mkdirSync(join(root, folder), { recursive: true });
    const config = settings({ ...args, policy: job.build });
    save(join(folder, 'run'), { browser: 'test', url, config, device: { gpu: 'fixture' }, end: 'done', errors: [] });
    const pose = { position: [1, 2, 3], rotation: [0, 0, 0, 1], near: 0.18, fov: 60, at: 0 };
    save(join(folder, 'grass'), { id: 'grass', runs: [run(2)], snapshot: { pose } });
    return { ...job, folder, end: 'done' };
  });
  save('order', jobs);
  save('request', { version: 1, options, names, block: 1, passes: 1, original: null, url });
  const execute = (extra = []) =>
    spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL('../../../tools/vegetation/serial.mjs', import.meta.url)),
        '--out',
        root,
        '--resume',
        '--builds',
        names.join(','),
        '--block',
        '1',
        '--passes',
        '1',
        ...Object.entries(args).flatMap(([k, v]) => ['--' + k, v]),
        ...extra,
      ],
      { encoding: 'utf8' },
    );
  const ok = execute();
  assert.equal(ok.status, 0, ok.stderr);
  const load = name => JSON.parse(readFileSync(join(root, name + '.json'), 'utf8'));
  assert.equal(load('high/grass').runs[0].source, jobs[0].folder);
  assert.match(execute(['--seed', '100']).stderr, /comparison request changed/);
  if (process.platform !== 'win32') {
    const args = ['--max-load', '8'];
    assert.match(execute(args).stderr, /comparison request changed/);
    const normal = load('request');
    save('request', { ...normal, maxLoad: 8 });
    assert.match(execute(args).stderr, /Missing host load/);
    const host = { loadBefore: [5], loadAfter: [6], samples: [[1000, 6]], peak: 6, accepted: true };
    save('order', jobs.map(row => ({ ...row, host })));
    const resume = execute(args);
    assert.equal(resume.status, 0, resume.stderr);
    save('request', normal);
    save('order', jobs);
  }
  const name = join(jobs[1].folder, 'grass');
  const changed = load(name);
  changed.snapshot.pose.fov++;
  save(name, changed);
  assert.match(execute().stderr, /different fov/);
});

test('route advice picks the highest passing detail on actual repeats and leaves untested budgets blank', () => {
  const trial = (policy, a, b = run(2, 40, 7, 8)) => ({
    about: { config: { policy } },
    routes: [
      { id: 'grass', ...passes(a) },
      { id: 'wood', ...passes([b]) },
    ],
  });
  const steady = run(12, 16.67, 4, 8);
  const plots = {
    before: trial('high', [steady], steady),
    base: trial('stock', [steady], steady),
    low: trial('low', [steady]),
    after: trial('high', [steady, run(12, 19, 5, 9)]),
    max: trial('photo', [steady, run(12, 16.67, 5, 29)]),
    ultra: trial('ultra', [steady, run(12, 16.67, 23, 9)]),
  };
  assert.deepEqual(bestSettings(plots), [
    { id: 'grass', target60: 'low', target45: 'after', target30: 'max' },
    { id: 'wood', target60: null, target45: null, target30: null },
  ]);
  assert.deepEqual(bestSettings({ before: plots.before, base: plots.base }), []);
  const archive = { about: { config: { policy: 'high' } }, routes: [{ id: 'grass' }] };
  assert.deepEqual(bestSettings({ before: plots.before, after: archive }), []);
});

test('the full replay recipe pairs 220 distinct pressure loads with the same cameras and policies for each renderer', () => {
  const original = 'http://127.0.0.1:8796/experiments/flight/';
  assert.throws(() => study({ original: 'http://127.0.0.1:8794/experiments/flight/' }));
  assert.throws(() => study({ original, scope: 'unknown' }));
  const quick = study({ original });
  assert.equal(quick[0].options.routes, 'grass,glide');
  assert.equal(quick.filter(q => q.options.mode === 'audit').length, 2);
  assert.ok(!quick.some(q => q.options.mode === 'pressure'));
  const all = study({ original, scope: 'full' });
  assert.equal(all[0].options.routes.split(',').length, 17);
  for (const k of ['original', 'high']) {
    const scans = all.filter(q => q.options.mode === 'transition' && q.options.out.startsWith(k + '/'));
    assert.equal(scans.length, 6);
    for (const hz of [30, 45, 60]) {
      const plans = scans.filter(q => (q.options.hz ?? 60) === hz);
      assert.equal(plans.filter(q => q.options.frames === hz * 3).length, 1);
      assert.equal(plans.find(q => q.options.frames === hz * 2).options.routes, 'boost');
    }
    const report = all.find(q => q.command === 'report' && q.options.label === k);
    assert.deepEqual(
      report.options.transition.split(','),
      scans.map(s => s.options.out),
    );
  }
  assert.equal(new Set(all.map(q => q.options.out)).size, all.length);
  assert.equal(all.at(-1).command, 'compare');
  const trials = (dir, mode) =>
    all
      .filter(q => q.options.mode === mode && q.options.out.startsWith(dir + '/'))
      .flatMap(({ options }) => plan(settings(options)).map(p => [p.key, options.url, options.policy]));
  for (const k of ['original', 'stock', 'high']) {
    const timing = trials(k, 'pressure');
    assert.deepEqual(timing, trials(k, 'count'));
    assert.equal(new Set(timing.map(r => r[0])).size, 220);
    assert.equal(timing.length, 220);
    for (const [key, url, policy] of timing) {
      assert.equal(url, localGame(k === 'original' ? original : undefined).href, key);
      assert.equal(policy, k === 'high' ? 'high' : 'stock', key);
    }
    assert.deepEqual(
      timing.map(r => r[0]),
      trials('original', 'pressure').map(r => r[0]),
    );
  }
  assert.equal(all.at(-1).options.max, 'photo/report');
  assert.equal(all.at(-1).options.after, 'high/report');
});

test('visibility audits reconcile separately by root, display batch and triangle at every pixel threshold', () => {
  const slice = {
    batches: 1,
    submitted: 150,
    geometry: 612,
    visible: 38,
    visibleTriangles: 72,
    pixels: 431,
    cutout: 550,
    blended: 0,
    shadow: 0,
  };
  const audit = {
    total: slice,
    layers: { flower: { ...slice } },
    draws: [{ instances: 150, tri: 612 }],
    byType: { flower: 38 },
    resident: 341,
    perType: { flower: 341 },
    atLeastPixels: { 1: 38, 4: 20, 16: 8, 64: 1 },
  };
  verifyCounts(audit, 'camera A');
  for (const field of [
    { resident: 340 },
    { draws: [{ instances: 150, tri: 619 }] },
    { byType: { flower: 37 } },
    { atLeastPixels: { 1: 38, 4: 3, 16: 5 } },
  ]) {
    assert.throws(() => verifyCounts({ ...audit, ...field }, 'camera B'), /camera B/);
  }
});

test('continuous route legs hold speed and apply only the five extensible game sliders', () => {
  const options = settings({ frames: 12, legs: 3, plantScale: '1.55', policy: 'photo' });
  assert.deepEqual(roundTrip(options), [0, 1 / 3, 2 / 3, 1, 1, 2 / 3, 1 / 3, 0, 0, 1 / 3, 2 / 3, 1]);
  assert.deepEqual(planting(options), {
    profile: 'photo',
    method: 'layered',
    density: { meadow: 1.55, tussock: 1.55, flower: 1.55, shore: 1.55, understory: 1.55 },
  });
  assert.deepEqual(planting(settings({ policy: 'stock' })), { profile: 'stock', method: 'original' });
  assert.equal(roundTrip(settings({})), undefined);
  for (const bad of [
    { plantScale: 2.05 },
    { plantScale: 0 },
    { plantScale: 1.21 },
    { plantScale: 2, mode: 'count' },
    { plantScale: 2, policy: 'stock' },
    { plantScale: 1.05, reference: 'http://localhost' },
    { legs: 0 },
    { legs: 1 },
    { legs: 2, frames: 3 },
    { legs: 2, frames: 2 },
    { legs: 3, mode: 'pressure' },
    { legs: 3, mode: 'audit' },
  ])
    assert.throws(() => settings(bad));
  const data = { config: options, browser: 'test', device: {} };
  assert.throws(() => matches(data, { ...data, config: { ...options, plantScale: 2 } }));
  assert.throws(() => matchStudies({ about: data }, { about: { ...data, config: { ...options, legs: 2 } } }), /legs/);
});

test('a fresh comparison can reverse the load sequence separately from the build order', () => {
  const order = [1, 4, 0.5, 2, 8, 1.5, 6, 3, 10];
  assert.deepEqual(pressureOrder(order, 0), order);
  assert.deepEqual(pressureOrder(order, 1), order);
  assert.deepEqual(pressureOrder(order, 2), order.slice().reverse());
  assert.deepEqual(pressureOrder(order, 3), order.slice().reverse());
  pressureOrder(order, 4).shift();
  assert.equal(order[0], 1);
});
test('extended replay interleaves all loads with separate, exactly matched visibility counts', () => {
  const original = 'http://127.0.0.1:8796/experiments/flight/';
  const jobs = study({ original, scope: 'extended', referencePolicy: 'high' });
  const serial = jobs.filter(j => j.command === 'serial').map(j => j.options);
  const [moving, ...sets] = serial;
  assert.equal(moving.passes * moving.repeat, 8);
  assert.equal(new Set(jobs.map(q => q.options.out)).size, jobs.length);
  const points = [];
  for (const options of sets) {
    assert.deepEqual(options.builds.split(',').sort(), ['high', 'original', 'stock']);
    assert.equal(options.referencePolicy, 'high');
    assert.equal(options.block, 1);
    assert.equal(options['mirror-loads'], true);
    assert.equal(options.passes, 4);
    assert.equal(options.frames, options.layers === 'all' ? 450 : 120);
    const { referencePolicy, ...args } = options;
    for (const { key } of plan(settings(args))) points.push(key);
  }
  assert.equal(points.length, 220);
  assert.equal(new Set(points).size, points.length);
  for (const name of ['original', 'stock', 'high']) {
    const report = jobs.find(j => j.command === 'report' && j.options.label === name).options;
    assert.deepEqual(
      report.pressure.split(','),
      sets.map(o => o.out + '/' + name),
    );
    const counts = report.count.split(',').flatMap(out => {
      const job = jobs.find(j => j.options.out === out);
      assert.equal(job.options.mode, 'count');
      assert.equal(job.options.policy, name === 'original' ? 'high' : name);
      return plan(settings(job.options)).map(b => b.key);
    });
    assert.deepEqual(counts.sort(), points.sort());
  }
});
