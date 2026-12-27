// Build a portable, no-server comparison from the independent run reports.
// Image data is copied byte-for-byte, separate from the performance data.
import assert from 'node:assert/strict';
import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { matchStudies, motionScans } from './plan.mjs';
import { bestSettings, csv, targets, strongestDrop } from './numbers.mjs';
import { survey } from './routes.mjs';
import { capacityFigure } from './figure.mjs';
const { values: v } = parseArgs({
  options: Object.fromEntries(
    [
      'out',
      'before',
      'base',
      'low',
      'balanced',
      'after',
      'ultra',
      'max',
      'video',
      'machine',
      'archive',
      'report',
      'notes',
      'kit',
    ].map(k => [k, { type: 'string' }]),
  ),
});
assert.ok(v.out && v.before && v.after, 'Use --before and --after with report folders, and --out for the comparison');
const out = resolve(v.out);
const names = {
  before: 'Original',
  base: 'Base density',
  low: 'Low power',
  balanced: 'Balanced',
  after: 'High',
  ultra: 'Cinematic',
  max: 'Photography',
};
const labels = {
  photo: 'Photography',
  ultra: 'Cinematic',
  high: 'High',
  balanced: 'Balanced',
  low: 'Low power',
  stock: 'Base density',
};
const runs = {};
for (const key of Object.keys(names)) {
  if (!v[key]) continue;
  const dir = resolve(v[key]);
  const r = JSON.parse(readFileSync(join(dir, 'measures.json'), 'utf8'));
  assert.ok(
    typeof r.images === 'string' && r.routes.length && r.poses && r.overall,
    'Supply reports from matched route and audit runs',
  );
  if (key !== 'before') matchStudies(runs.before, r);
  r.title = key === 'before' ? names.before : (labels[r.about.config.policy] ?? r.label);
  runs[key] = r;
}
const ids = runs.before.about.config.routes;
const speeds = {};
for (const [key, { route, hz, frames }] of Object.entries(motionScans(runs.before.motion))) {
  if (!survey[route]?.steady || !runs.after.transition.some(b => b.id === key)) continue;
  speeds[key] = { route, hz, frames, mps: (hz * survey[route].travel) / frames };
}
const falloff = [];
for (const r of [runs.before, runs.after]) {
  r.edges = {};
  for (const id of Object.keys(speeds)) {
    const edge = strongestDrop(r.transition.filter(b => b.id === id));
    if (!edge) continue;
    r.edges[id] = edge;
    falloff.push({ build: r.title, id, ...speeds[id], ...edge });
  }
}
const copy = (src, dst) => {
  if (resolve(src) !== resolve(dst)) copyFileSync(src, dst, constants.COPYFILE_FICLONE);
};
mkdirSync(out, { recursive: true });
if (falloff.length) writeFileSync(join(out, 'distance.csv'), csv(falloff));
const choices = bestSettings(runs);
if (choices.length) {
  const rows = choices.map(x => {
    const row = { id: x.id };
    for (const fps of targets) row['preset' + fps] = runs[x['target' + fps]]?.title ?? null;
    return row;
  });
  writeFileSync(join(out, 'targets.csv'), csv(rows));
}
const plantMaps = Object.entries(runs).every(
  ([key, r]) => r.batches?.length && ids.every(id => existsSync(join(resolve(v[key], r.images), id + '-ids.png'))),
);
for (const [key, r] of Object.entries(runs)) {
  const images = resolve(v[key], r.images);
  const path = join(out, 'views', key);
  mkdirSync(path, { recursive: true });
  for (const id of ids) copy(join(images, id + '.png'), join(path, id + '.png'));
  if (plantMaps) {
    r.plantPixels = {};
    for (const id of ids) {
      const layers = {};
      for (const entry of r.batches.filter(b => b.id === id && b.pixels > 0)) {
        layers[entry.category] = (layers[entry.category] ?? 0) + entry.pixels;
      }
      assert.equal(
        Object.values(layers).reduce((s, p) => s + p, 0),
        r.routes.find(row => row.id === id).pixels,
        'Plant mask area differs in ' + key + ' / ' + id,
      );
      r.plantPixels[id] = layers;
      copy(join(images, id + '-ids.png'), join(path, id + '-ids.png'));
    }
  }
  for (const tag of [
    'routes',
    'repeats',
    'draws',
    'programs',
    'transfers',
    'streaming',
    'links',
    'sweep',
    'capacity',
    'memory',
    'textures',
    'classes',
    'batches',
    'controls',
    'transition',
    'distances',
  ]) {
    if (r[tag]?.length) copy(join(v[key], tag + '.csv'), join(path, tag + '.csv'));
  }
  // Omit runtime paths and intermediate traces. Keep the charts local.
  for (const tag of [
    'images',
    'series',
    'batches',
    'textures',
    'poses',
    'classes',
    'repeats',
    'draws',
    'programs',
    'transfers',
    'streaming',
    'links',
  ])
    delete r[tag];
}
const media = {};
const figure = capacityFigure(runs);
if (figure) {
  media.figure = 'Capacity.svg';
  writeFileSync(join(out, media.figure), figure);
}
for (const key of ['video', 'archive', 'report', 'notes', 'kit']) {
  if (!v[key]) continue;
  const name = basename(v[key]);
  assert.ok(
    name.endsWith({ video: '.mp4', archive: '.zip', report: '.pdf', notes: '.md', kit: '.zip' }[key]),
    'Unexpected ' + key + ' extension',
  );
  assert.ok(existsSync(v[key]), 'Missing ' + key);
  copy(v[key], join(out, name));
  media[key] = encodeURIComponent(name);
}
const src = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const data = JSON.stringify({ runs, ids, speeds, media, choices, machine: v.machine }).replaceAll('<', '\\u003c');
const file = src('viewer.html')
  .replace('/* stylesheet */', () => src('viewer.css'))
  .replace('/* run data */', () => 'const analysis=' + data + ';')
  .replace('/* viewer */', () => src('viewer.js'));
writeFileSync(join(out, 'index.html'), file);
console.log(ids.length + ' views × ' + Object.keys(runs).length + ' runs in ' + out);
