// Collect views from the separate timing, GL diagnostics, and depth audit runs.
import assert from 'node:assert/strict';
import { matches, plan, sameView, verifyCounts, addScan } from './plan.mjs';
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { aggregate, visibility, stats, round, csv, capacities, limiter, passes } from './numbers.mjs';
import { paths } from './routes.mjs';

const { values: v } = parseArgs({
  options: Object.fromEntries(
    ['out', 'label', 'route', 'probe', 'audit', 'pressure', 'count', 'paired', 'transition'].map(n => [
      n,
      { type: 'string' },
    ]),
  ),
});
const out = resolve(v.out ?? 'results');
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const files = dir =>
  readdirSync(dir)
    .filter(n => n.endsWith('.json') && n !== 'run.json')
    .map(n => n.slice(0, -5));
const get = (dir, id) => read(join(dir, id + '.json'));
function ok(dir, mode) {
  const r = get(dir, 'run');
  if (r.errors.length || !r.end) throw new Error('Incomplete run ' + dir);
  if (mode) assert.equal(r.config.mode, mode, dir);
  const actual = new Set(files(dir));
  const jobs = plan(r.config);
  for (const { key } of jobs) assert.ok(actual.delete(key), 'Missing ' + join(dir, key));
  assert.ok(!actual.size, 'Unexpected measurements in ' + dir);
  return r;
}
function frames(d, meta) {
  assert.equal(d.runs.length, meta.config.repeat, 'Unexpected number of runs for ' + d.id);
  for (const run of d.runs) assert.equal(run.samples.length, meta.config.frames, 'Incomplete frames in ' + d.id);
}
const data = {
  label: v.label || 'run',
  routes: [],
  repeats: [],
  batches: [],
  draws: [],
  programs: [],
  streaming: [],
  transfers: [],
  links: [],
  memory: [],
  classes: [],
  distances: [],
  textures: [],
  controls: [],
  transition: [],
  sweep: [],
  capacity: [],
};
if (v.route) data.about = ok(v.route, 'route');
if (v.paired) {
  const run = ok(v.paired, 'route');
  if (run.config.strategy !== 'paired') throw new Error('Expected counterbalanced measurements');
  if (data.about)
    matches(
      data.about,
      { ...run, config: { ...run.config, strategy: data.about.config.strategy } },
      'Incompatible shadow control',
    );
  for (const id of run.config.routes) {
    const { runs } = get(v.paired, id);
    assert.equal(new Set(runs.map(r => r.strategy)).size, 3, 'Missing control for ' + id);
    for (const strategy of new Set(runs.map(r => r.strategy))) {
      const selected = runs.filter(r => r.strategy === strategy);
      frames({ id, runs: selected }, run);
      if (
        selected.some(
          r =>
            r.settings.vegetationEnabled !== (strategy !== 'bare') ||
            r.settings.scenery.shadows !== (strategy !== 'unshadowed'),
        )
      )
        throw Error('Control rejected ' + id);
      data.controls.push({
        id,
        strategy,
        ...aggregate({ runs: selected }),
        casts: selected.some(r => r.settings.treeShadowsActive),
      });
    }
  }
}
if (v.route) {
  data.poses = {};
  const allRuns = [],
    classic = [];
  const colors = v.audit ? ok(v.audit, 'audit') : null,
    probe = v.probe ? ok(v.probe, 'probe') : null;
  if (colors && colors.imagesSaved !== false) data.images = relative(out, resolve(v.audit));
  for (const pass of [colors, probe]) if (pass) matches(data.about, pass, 'Incompatible diagnostic pass');
  for (const id of data.about.config.routes) {
    const d = get(v.route, id),
      r = d.snapshot.render;
    frames(d, data.about);
    allRuns.push(...d.runs);
    if (Object.hasOwn(paths, id)) classic.push(...d.runs);
    const row = {
      id,
      ...aggregate(d),
      ...passes(d.runs),
      programs: r.programs,
      calls: r.calls,
      triangles: r.triangles,
    };
    for (const [i, run] of d.runs.entries()) {
      const trial = aggregate({ runs: [run] });
      data.repeats.push({ id, repeat: i + 1, source: run.source, ...trial, ...passes([run]), limiter: limiter(trial) });
    }
    const p = probe ? get(v.probe, id) : null,
      c = colors ? get(v.audit, id) : null;
    for (const x of [p, c]) {
      if (x) sameView(x.snapshot.pose, d.snapshot.pose, id);
    }
    if (c) {
      const a = c.audit;
      verifyCounts(a, id);
      data.poses[id] = c.snapshot.pose;
      Object.assign(row, visibility(a));
      for (const [end, group] of Object.entries(a.dist)) {
        data.distances.push({ id, upperMetres: end, visible: group.roots, visible4: group.solid, pixels: group.px });
      }
      for (const [category, k] of Object.entries(a.totals)) {
        const { batches, ...rest } = k;
        data.batches.push({ id, category, sourceBatches: batches, ...rest, ...a.layers[category] });
      }
      for (const category of new Set([...Object.keys(a.perType ?? {}), ...Object.keys(a.byType)])) {
        data.classes.push({ id, category, resident: a.perType?.[category] ?? 0, visible: a.byType[category] ?? 0 });
      }
      for (const [index, draw] of a.draws.entries()) {
        data.draws.push({
          id,
          order: index + 1,
          category: draw.k,
          batch: draw.n,
          program: draw.program,
          material: draw.material,
          submitted: draw.instances,
          triangles: draw.tri,
          alphaTest: draw.cutout,
          transparent: draw.blend,
        });
      }
      for (const number of new Set(a.draws.map(d => d.program))) {
        const list = a.draws.filter(d => d.program === number),
          variant = a.variants?.find(x => x.program === number);
        const names = key => Array.from(new Set(list.map(d => d[key]))).join(' · ');
        data.programs.push({
          id,
          program: number,
          vertex: variant?.vertex,
          fragment: variant?.fragment,
          layers: names('k'),
          batches: names('n'),
          materials: new Set(list.map(d => d.material)).size,
          draws: list.length,
          triangles: list.reduce((s, d) => s + d.tri, 0),
        });
      }
      for (const texture of a.atlas) data.textures.push({ id, ...texture });
    }
    if (p) {
      const a = p.audit,
        b = p.runs[0].obs,
        sw = stats(a.shadowCost.gpu ?? []);
      Object.assign(row, {
        materialSwitches: a.materialSwitches,
        programSwitches: a.programSwitches,
        activePrograms: a.activePrograms,
        shadowCalls: a.passes.shadow?.calls ?? 0,
        shadowGpuQueue: round(sw.mean, 4),
        transferKiB: round((b.gl.updateBytes || 0) / 1024),
        instanceKiB: round((b.gl.instanceBytes || 0) / 1024),
        instanceWrites: b.gl.instanceWrites ?? 0,
        peakFirstFrames: Math.max(...p.p.cold),
        newPrograms: p.p.coldStats.gl.linkProgram ?? 0,
        compiledWhileMoving: b.gl.linkProgram ?? 0,
      });
      for (const [tag, i] of Object.entries(b.time)) {
        row[tag + '_ms'] = round(i.ms);
        row[tag + '_peak'] = round(i.max);
        data.streaming.push({
          id,
          operation: tag,
          calls: i.n,
          totalMs: round(i.ms, 3),
          peakMs: round(i.max, 3),
          meanMs: i.n ? round(i.ms / i.n, 5) : null,
          frames: p.runs[0].samples.length,
        });
      }
      for (const [stage, gl] of [
        ['arrival', p.p.coldStats.gl],
        ['moving', b.gl],
      ]) {
        for (const [key, bytes] of Object.entries(gl)) {
          if (key.startsWith('write.')) data.transfers.push({ id, stage, category: key.slice(6), bytes });
        }
        data.links.push({
          id,
          stage,
          frames: stage === 'arrival' ? p.p.cold.length : p.runs[0].samples.length,
          compiles: gl.compileShader ?? 0,
          links: gl.linkProgram ?? 0,
          compileMs: round(gl.compileShaderMs ?? 0, 3),
          maxCompileMs: round(gl.compileShaderMax ?? 0, 3),
          linkMs: round(gl.linkProgramMs ?? 0, 3),
          maxLinkMs: round(gl.linkProgramMax ?? 0, 3),
          maxProgramWaitMs: round(gl.getProgramParameterMax ?? 0, 3),
          maxShaderWaitMs: round(gl.getShaderParameterMax ?? 0, 3),
        });
      }
      data.memory.push({
        id,
        bufferMiB: round(b.bytes.buffers / 1048576),
        textureMiB: round(b.bytes.textures / 1048576),
        geometryMiB: round(Object.values(a.totals).reduce((n, k) => n + k.geometryBytes, 0) / 1048576),
        instanceMiB: round(Object.values(a.totals).reduce((n, k) => n + k.instanceBytes, 0) / 1048576),
        atlasMiB: round(a.atlas.reduce((n, k) => n + k.bytes, 0) / 1048576),
        textures: b.counts.textures,
        buffers: b.counts.buffers,
      });
    }
    row.limiter = limiter(row);
    data.routes.push(row);
  }
  data.overall = aggregate({ runs: allRuns });
  if (classic.length) data.core = aggregate({ runs: classic });
}
if (v.transition) {
  let first;
  for (const dir of v.transition.split(',')) {
    const run = ok(dir, 'transition');
    first ??= data.about ?? run;
    matches(first, run, 'Incompatible crossing');
    const { frames, hz = 60, warm, routes } = run.config;
    data.motion ??= { frames, hz, warm, poses: {}, scans: {} };
    for (const route of routes) {
      const d = get(dir, route);
      const id = addScan(data.motion, route, run.config, d.snapshot.pose);
      assert.equal(d.transition.length, 90, 'Incomplete crossing for ' + id);
      for (const bin of d.transition) data.transition.push({ id, route, frames, hz, ...bin });
    }
  }
}
if (v.pressure) {
  const series = new Map();
  const timing = v.pressure.split(','),
    audits = v.count?.split(',') ?? [];
  data.series = timing.map(dir => ok(dir, 'pressure'));
  const leader = data.series[0];
  if (data.about) matches(data.about, leader, 'Different route and load settings');
  for (const run of data.series) matches(leader, run);
  const counts = new Map();
  const seen = new Set();
  for (const dir of audits) {
    matches(leader, ok(dir, 'count'), 'Different load and count settings');
    for (const k of files(dir)) {
      assert.ok(!counts.has(k), 'Duplicate count ' + k);
      counts.set(k, get(dir, k));
    }
  }
  for (const dir of timing) {
    for (const k of files(dir)) {
      const item = get(dir, k),
        { id, layer, density, runs, stress } = item;
      assert.ok(!seen.has(k), 'Duplicate timing ' + k);
      seen.add(k);
      frames(item, data.series[timing.indexOf(dir)]);
      assert.ok(
        stress.marked > 0 || (stress.culled && id === 'rock' && layer === 'sedge' && stress.output === 0),
        'Empty group ' + k,
      );
      const row = {
        id,
        layer,
        density,
        culled: !!stress.culled,
        selected: stress.marked,
        instances: stress.output,
        triangles: item.snapshot.render.triangles,
        ...aggregate(item),
      };
      const metric = counts.get(k);
      if (audits.length && !metric) throw new Error('Missing visibility run for ' + k);
      if (metric) {
        sameView(item.snapshot.pose, metric.snapshot.pose, k);
        verifyCounts(metric.audit, k);
        assert.equal(stress.marked, metric.stress.marked, 'Different selected roots ' + k);
        assert.equal(stress.output, metric.stress.output, 'Unmatched root count ' + k);
        Object.assign(row, visibility(metric.audit), { countInstances: metric.stress.output });
        counts.delete(k);
      }
      if (metric && layer !== 'all') {
        const { byType, layers, draws } = metric.audit;
        row.layerSubmitted = stress.output;
        // Mixed atlas groups and their individual species are distinct
        // loads. Keep lit mesh entries separate from unique rooted plants.
        if (layer === 'tuft') row.layerVisible = (byType.straw ?? 0) + (byType.green ?? 0) + (byType.tussock ?? 0);
        else if (layer === 'tussock') row.layerVisible = layers.tussock?.visible ?? 0;
        else if (layer === 'sedge' || layer === 'rush')
          row.bankLitEntries = draws.filter(d => /Bank sedges/.test(d.n)).reduce((n, d) => n + (d.lit ?? 0), 0);
        else row.layerVisible = byType[layer] ?? 0;
      }
      Object.assign(row, passes(row.culled ? [] : runs));
      row.limiter = row.culled ? 'Culled' : limiter(row);
      data.sweep.push(row);
      if (!series.has(id + ' ' + layer)) series.set(id + ' ' + layer, []);
      series.get(id + ' ' + layer).push(item);
    }
  }
  assert.equal(counts.size, 0, 'Visibility runs without matching pressure measurements');
  for (const [key, entries] of series) {
    const [id, layer] = key.split(' ');
    const cap = capacities(entries);
    const culled = entries.every(e => e.stress.culled);
    assert.equal(
      culled,
      entries.some(e => e.stress.culled),
      'Culling changed during ' + key,
    );
    data.capacity.push({ id, layer, ...cap, culled, tested: Math.max(...entries.map(e => e.density)) });
  }
  data.sweep.sort((a, b) => a.id.localeCompare(b.id) || a.layer.localeCompare(b.layer) || a.density - b.density);
}
mkdirSync(out, { recursive: true });
for (const [key, r] of Object.entries(data))
  if (Array.isArray(r) && r.length) {
    const rows =
      key === 'series'
        ? r.map(({ url, browser, start, end, config: c }) => ({
            url,
            browser,
            start,
            end,
            frames: c.frames,
            warm: c.warm,
            repeat: c.repeat,
            policy: c.policy,
            routes: c.routes.join(' '),
            layers: c.layers.join(' '),
            density: c.density.join(' '),
          }))
        : r;
    writeFileSync(join(out, key + '.csv'), csv(rows));
  }
writeFileSync(join(out, 'measures.json'), JSON.stringify(data, null, 2) + '\n');
console.log({ routes: data.routes.length, measurements: data.sweep.length, groups: data.capacity.length });
