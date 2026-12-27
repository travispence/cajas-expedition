// Compare builds on a machine with limited memory. Each cohort of routes
// starts in a fresh browser. Keep the runs and their chronology for review.
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { combine } from './numbers.mjs';
import { loadCeiling, observeBlock, validateObservation } from './host-load.mjs';
import { blocks, pressureOrder, settings, localGame, matches, plan, sameView } from './plan.mjs';

const {
  values: {
    out,
    original,
    url,
    referencePolicy = 'stock',
    builds = 'original,high',
    block = '4',
    passes = '2',
    resume,
    'mirror-loads': mirror,
    'max-load': ceiling,
    ...args
  },
} = parseArgs({
  options: {
    resume: { type: 'boolean' },
    'mirror-loads': { type: 'boolean' },
    ...Object.fromEntries(
      [
        'out',
        'max-load',
        'original',
        'url',
        'referencePolicy',
        'builds',
        'block',
        'passes',
        'routes',
        'mode',
        'quality',
        'seed',
        'frames',
        'legs',
        'plantScale',
        'repeat',
        'warm',
        'width',
        'height',
        'layers',
        'density',
        'shot',
      ].map(k => [k, { type: 'string' }]),
    ),
  },
});
const maxLoad = loadCeiling(ceiling);
const firstPolicy = builds.split(',')[0];
const options = settings({ ...args, policy: args.plantScale !== undefined ? firstPolicy : referencePolicy });
if (args.plantScale !== undefined)
  assert.ok(
    !builds.split(',').some(b => b === 'original' || b === 'stock'),
    'Use current game presets for a slider comparison',
  );
assert.ok(out && ['route', 'pressure'].includes(options.mode), 'Supply --out and a route or pressure replay');
const names = builds.split(','),
  all = plan(options),
  routes = [...new Set(all.map(x => x.id))];
const queue = blocks(routes, names, Number(block), Number(passes));
if (mirror)
  assert.ok(
    options.mode === 'pressure' && Number(passes) % 4 === 0,
    'Use four passes or a multiple of four for --mirror-loads on a pressure comparison',
  );
if (names.includes('original')) assert.ok(original, 'Supply the unchanged game with --original');
for (const address of [original, url]) localGame(address);
const root = resolve(out),
  script = fileURLToPath(new URL('./benchmark.mjs', import.meta.url));
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const save = (path, obj) => {
  writeFileSync(path + '.tmp', JSON.stringify(obj, null, 1) + '\n');
  renameSync(path + '.tmp', path);
};
const log = join(root, 'order.json'),
  requestFile = join(root, 'request.json');
const request = {
  version: 1,
  ...(mirror ? { mirror: true } : {}),
  ...(maxLoad ? { maxLoad } : {}),
  options,
  names,
  block: Number(block),
  passes: Number(passes),
  original: original ? localGame(original).href : null,
  url: localGame(url).href,
};
if (resume) assert.deepEqual(read(requestFile), request, 'The comparison request changed');
else {
  assert.ok(!existsSync(root), 'Use a fresh output folder or --resume with identical settings');
  mkdirSync(root, { recursive: true });
  save(requestFile, request);
}
const history = resume && existsSync(log) ? read(log) : [];
assert.ok(history.length <= queue.length, 'Unexpected blocks in comparison history');
const firstViews = new Map();
let firstDevice;
for (let i = 0; i < queue.length; ) {
  const job = queue[i];
  const { build, routes } = job;
  const previous = history[i];
  const retry = (previous?.retry ?? 0) + (previous && !previous.end ? 1 : 0);
  assert.ok(Number.isSafeInteger(retry) && retry >= 0, 'Bad retry number');
  // Keep interrupted runs for inspection. A restarted block gets a new
  // browser and a complete warm-up on every route in the block.
  const folder = join('parts', String(i + 1).padStart(3, '0') + '-' + build + (retry ? '-retry' + retry : ''));
  const values = {
    ...args,
    ...(mirror ? { density: pressureOrder(options.density, job.pass).join(',') } : {}),
    url: localGame(build === 'original' ? original : url).href,
    policy: build === 'original' ? referencePolicy : build,
    routes: routes.join(','),
    out: join(root, folder),
  };
  if (previous?.end) {
    assert.equal(previous.folder, folder, 'Inconsistent block history');
    for (const key of Object.keys(job)) assert.deepEqual(previous[key], job[key], 'Changed block ' + key);
    if (maxLoad) validateObservation(previous.host, maxLoad);
  } else {
    const launch = [script, '--metrics-only', ...Object.entries(values).flatMap(([k, v]) => ['--' + k, v])];
    function start(loadBefore) {
      const row = (history[i] = { ...job, folder, retry, loadBefore });
      if (maxLoad) row.rejected = previous?.rejected ?? [];
      if (mirror) row.density = values.density;
      save(log, history);
      console.log('Block', i + 1, '/', queue.length, build, routes.join(','));
    }
    if (maxLoad) {
      const host = await observeBlock(maxLoad, before => {
        start(before);
        return new Promise((done, fail) => {
          const child = spawn(process.execPath, launch, { stdio: 'inherit' });
          child.on('error', fail);
          child.on('close', code => (code === 0 ? done() : fail(new Error('Failed block ' + folder))));
        });
      });
      history[i].host = host;
    } else {
      start(loadavg());
      const child = spawnSync(process.execPath, launch, { stdio: 'inherit' });
      if (child.error) throw child.error;
      assert.equal(child.status, 0, 'Failed block ' + folder);
    }
  }
  const meta = read(join(root, folder, 'run.json'));
  assert.ok(meta.end && !meta.errors.length, 'Unfinished run ' + folder);
  assert.equal(meta.url, values.url, 'Different server for ' + folder);
  assert.deepEqual(meta.config, settings(values), 'Different settings for ' + folder);
  firstDevice ??= meta;
  matches(firstDevice, { ...meta, config: { ...meta.config, policy: firstDevice.config.policy } }, folder);
  for (const { key } of plan(meta.config)) {
    const sample = read(join(root, folder, key + '.json'));
    if (firstViews.has(key)) sameView(firstViews.get(key), sample.snapshot.pose, folder + ' / ' + key);
    else firstViews.set(key, sample.snapshot.pose);
    assert.ok(
      sample.runs.length === options.repeat && sample.runs.every(r => r.samples.length === options.frames),
      'Incomplete ' + key,
    );
  }
  if (!previous?.end) {
    const { host, rejected } = history[i];
    if (host && !host.accepted) {
      rejected.push({ folder, start: meta.start, end: meta.end, host });
      save(log, history);
      console.log('Host load reached', host.peak.toFixed(2), 'during', folder, '· repeating the entire block');
      continue;
    }
    Object.assign(history[i], { start: meta.start, end: meta.end, loadAfter: host?.loadAfter ?? loadavg() });
    save(log, history);
  }
  i++;
}
// Report-compatible outputs reference the raw block for every repetition.
for (const name of names) {
  const entries = history.filter(j => j.build === name);
  const output = join(root, name);
  mkdirSync(output, { recursive: true });
  const [first, ...rest] = entries.map(j => read(join(root, j.folder, 'run.json')));
  for (const meta of rest) matches(first, meta, name);
  const config = { ...first.config, routes, repeat: Number(passes) * options.repeat };
  for (const { key, id } of all) {
    const data = entries
      .filter(j => j.routes.includes(id))
      .map(j => {
        const part = read(join(root, j.folder, key + '.json'));
        for (const run of part.runs)
          Object.assign(run, { pass: j.pass, block: j.block, place: j.place, source: j.folder });
        return part;
      });
    assert.equal(data.length, Number(passes), 'Missing block for ' + key);
    if (options.mode === 'pressure')
      for (const part of data) {
        for (const metric of ['marked', 'output'])
          assert.equal(part.stress[metric], data[0].stress[metric], 'Load changed for ' + key);
      }
    save(join(output, key + '.json'), combine(data));
  }
  save(join(output, 'run.json'), { ...first, config, serial: entries, end: entries.at(-1).end });
}
