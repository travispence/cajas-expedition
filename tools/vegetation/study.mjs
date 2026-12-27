// One command from a pair of local players to an offline comparison.
// Keep the expensive camera, probe, visibility and stress passes separate.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { localGame, settings, plan } from './plan.mjs';
import { paths, survey } from './routes.mjs';
import { loadCeiling } from './host-load.mjs';

const roles = {
  original: 'before',
  stock: 'base',
  low: 'low',
  balanced: 'balanced',
  high: 'after',
  ultra: 'ultra',
  photo: 'max',
};
const sweep = '1,4,0.5,2,8,1.5,6,3,10';
const layers = 'meadow,tussock,flower,puya,shrub,cushion,wood,shore,understory,sedge,taller';
const loads = [
  { layers: 'all,' + layers, density: sweep },
  { routes: 'shore,flight,grove,grass', layers: 'all', density: '12,16,20' },
  { layers, density: '16,32' },
  {
    routes: 'grass,grove,shore,rock',
    layers: 'meadow,tussock,flower,puya,shrub,cushion,wood,shore,sedge',
    density: '64',
  },
  { routes: 'stream', layers: 'rush', density: sweep + ',16,32,64' },
  { routes: 'grass', layers: 'tuft', density: sweep + ',16,32,64' },
];

// In a long comparison interleave the three builds by camera and alternate
// their starting order. Independent count passes use the shorter recipe.
function pressureSeries(original, url, referencePolicy) {
  const each = sweep + ',16,32,64';
  return [
    ['grass,grove,shore,flight,storm,rock', 'all', sweep, 'original,high,stock'],
    ['shore,flight,grove,grass', 'all', '12,16,20', 'high,stock,original'],
    ['grass', 'meadow,tussock,tuft', each, 'original,high,stock'],
    ['grass', 'flower,puya,shrub,cushion', each, 'high,stock,original'],
    ['grove,shore,rock,stream', 'wood,shore,sedge,rush', each, 'stock,original,high'],
    ['rock,taller', 'understory,taller', sweep + ',16,32', 'original,stock,high'],
  ].map(([routes, layers, density, builds], i) => {
    const args = {
      mode: 'pressure',
      routes,
      layers,
      density,
      repeat: 1,
      frames: layers === 'all' ? 450 : 120,
      warm: layers === 'all' ? 60 : 42,
    };
    plan(settings(args));
    return {
      command: 'serial',
      options: {
        out: 'pressure-' + (i + 1),
        original,
        url,
        referencePolicy,
        builds,
        block: 1,
        passes: 4,
        'mirror-loads': true,
        ...args,
      },
    };
  });
}

export function study({ original, url, scope = 'quick', referencePolicy = 'stock', machine, 'max-load': ceiling }) {
  const maxLoad = loadCeiling(ceiling);
  assert.ok(['quick', 'routes', 'full', 'extended'].includes(scope), 'Use quick, routes, full or extended');
  assert.ok(original, 'Use --original with a second local game');
  const reference = localGame(original).href,
    current = localGame(url).href;
  assert.notEqual(reference, current, 'Choose two different player URLs');
  settings({ policy: referencePolicy });
  const quick = scope === 'quick',
    extended = scope === 'extended',
    full = extended || scope === 'full';
  const builds = extended
    ? ['high', 'original', 'photo', 'stock', 'low', 'balanced', 'ultra']
    : quick
      ? ['original', 'high']
      : ['original', 'high', 'stock', 'photo', 'balanced', 'ultra', 'low'];
  const routes = quick ? 'grass,glide' : Object.keys({ ...paths, ...survey }).join(',');
  const jobs = [];
  jobs.push({
    command: 'serial',
    options: {
      out: 'moving',
      url: current,
      original: reference,
      referencePolicy,
      builds: builds.join(','),
      routes,
      block: 4,
      passes: extended ? 4 : 2,
      repeat: quick ? 1 : 2,
      warm: 60,
      frames: 180,
    },
  });
  const series = extended ? pressureSeries(reference, current, referencePolicy) : [];
  jobs.push(...series);
  if (maxLoad) for (const job of jobs) job.options['max-load'] = maxLoad;
  const compare = { out: 'viewer' };
  if (machine) compare.machine = machine;
  for (const build of builds) {
    const base = build === 'original';
    const report = { label: build, out: build + '/report', route: 'moving/' + build };
    const add = (mode, options = {}, index = '') => {
      const out = build + '/' + mode + index;
      const task = {
        out,
        url: base ? reference : current,
        policy: base ? referencePolicy : build,
        mode,
        routes,
        ...options,
        'metrics-only': mode !== 'audit',
      };
      plan(settings(task));
      jobs.push({ command: 'benchmark', options: task });
      return out;
    };
    report.audit = add('audit');
    if (!quick) {
      report.probe = add('probe', { frames: 180, warm: 45, repeat: 1 });
      if (['original', 'stock', 'high', 'photo'].includes(build)) {
        report.paired = add('route', {
          strategy: 'paired',
          routes: 'grass,grove,storm,flight,rock,shore',
          repeat: 2,
          warm: 36,
          frames: 114,
        });
      }
    }
    if (base || build === 'high') {
      report.transition = add('transition', {
        routes: quick ? 'glide' : 'glide,boost,sprint',
        repeat: 1,
        warm: 32,
        frames: 180,
      });
      if (full) {
        for (const seconds of [3, 2]) {
          for (const hz of seconds === 3 ? [30, 45] : [30, 45, 60]) {
            const scan = {
              routes: seconds === 3 ? 'glide,boost,sprint' : 'boost',
              hz,
              frames: seconds * hz,
              warm: Math.round((32 * hz) / 60),
              repeat: 1,
            };
            report.transition += ',' + add('transition', scan, '-' + seconds + 's-' + hz);
          }
        }
      }
    }
    if (full && ['original', 'stock', 'high'].includes(build)) {
      const timings = series.map(s => s.options.out + '/' + build),
        counts = [];
      for (const [i, load] of loads.entries()) {
        const args = { routes: Object.keys(paths).join(','), frames: 90, warm: 26, repeat: 2, ...load };
        if (!extended) timings.push(add('pressure', args, i));
        counts.push(add('count', args, i));
      }
      report.pressure = timings.join(',');
      report.count = counts.join(',');
    }
    compare[roles[build]] = report.out;
    jobs.push({ command: 'report', options: report });
  }
  jobs.push({ command: 'compare', options: compare });
  return jobs;
}

function main() {
  const {
    values: { out, resume, ...v },
  } = parseArgs({
    options: {
      out: { type: 'string' },
      url: { type: 'string' },
      original: { type: 'string' },
      referencePolicy: { type: 'string' },
      scope: { type: 'string' },
      machine: { type: 'string' },
      'max-load': { type: 'string' },
      resume: { type: 'boolean' },
      'dry-run': { type: 'boolean' },
    },
  });
  const jobs = study(v);
  if (v['dry-run']) {
    console.log(JSON.stringify(jobs, null, 2));
    return;
  }
  assert.ok(out, 'Choose a new --out folder');
  const root = resolve(out),
    file = join(root, 'study.json');
  if (resume) assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), jobs, 'Resume with the original options');
  else {
    assert.ok(!existsSync(root), 'Use a new folder or --resume with the same study');
    mkdirSync(root, { recursive: true });
    writeFileSync(file, JSON.stringify(jobs, null, 2) + '\n');
  }
  for (const [index, { command, options }] of jobs.entries()) {
    const dir = join(root, options.out);
    if (resume && command === 'benchmark' && existsSync(dir)) {
      const metaFile = join(dir, 'run.json');
      const meta = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, 'utf8')) : null;
      if (meta) {
        assert.deepEqual(meta.config, settings(options), 'Settings differ in ' + dir);
        assert.equal(meta.url, options.url, 'Game changed in ' + dir);
        if (meta.end && !meta.errors.length) continue;
      }
      if (meta && ['pressure', 'count'].includes(options.mode)) options.resume = true;
      else renameSync(dir, dir + '-interrupted-' + Date.now());
    }
    if (resume && command === 'serial' && existsSync(join(dir, 'request.json'))) options.resume = true;
    const script = fileURLToPath(new URL('./' + command + '.mjs', import.meta.url));
    const args = Object.entries(options).flatMap(([key, val]) =>
      typeof val === 'boolean' ? (val ? ['--' + key] : []) : ['--' + key, String(val)],
    );
    console.log('Step', index + 1, '/', jobs.length, command, options.out);
    const result = spawnSync(process.execPath, [script, ...args], { cwd: root, stdio: 'inherit' });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, 'Failed step ' + options.out);
  }
  console.log('Open', join(root, 'viewer', 'index.html'));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
