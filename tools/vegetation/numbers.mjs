// All timings are measured in milliseconds. Nearest-rank quantiles. The
// "one percent low" averages the slowest 1% of intervals before inverting.
export const round = (x, n = 2) => (Number.isFinite(x) ? Number(x.toFixed(n)) : null);
// Look for an edge displaced farther ahead. Compare adjacent 15 m windows
// along the entire measured hillside. A gap in projected terrain (sky, water
// or a ridge) must never be interpreted as an empty band of vegetation.
export function strongestDrop(bins) {
  const points = bins.slice().sort((a, b) => a.meters - b.meters);
  let best = null;
  for (let i = 0; i + 5 < points.length; i++) {
    const six = points.slice(i, i + 6);
    const boundary = six[0].meters + 12.5;
    if (boundary < 75 || boundary > 435) continue;
    if (six.some((b, j) => !(b.n > 0) || !Number.isFinite(b.contrast) || b.meters !== six[0].meters + j * 5)) continue;
    const [left, right] = [six.slice(0, 3), six.slice(3)].map(side => {
      const count = side.reduce((s, b) => s + b.n, 0);
      return { count, mean: side.reduce((s, b) => s + b.n * b.contrast, 0) / count };
    });
    if (Math.min(left.count, right.count) < 200) continue;
    const drop = left.mean - right.mean;
    if (drop > (best?.drop ?? 0))
      best = { boundary, drop, near: left.mean, far: right.mean, nearSamples: left.count, farSamples: right.count };
  }
  return best;
}
export function stats(numbers) {
  const v = numbers.filter(Number.isFinite).sort((a, b) => a - b),
    n = v.length;
  if (!n) return {};
  const mean = s => s.reduce((a, b) => a + b, 0) / s.length;
  const pick = p => v[Math.ceil(n * p) - 1];
  return {
    n,
    mean: mean(v),
    p50: pick(0.5),
    p90: pick(0.9),
    p95: pick(0.95),
    p99: pick(0.99),
    max: v.at(-1),
    worst: mean(v.slice(-Math.ceil(n * 0.01))),
  };
}
export function summarize(runs) {
  const samples = runs.flatMap(r => r.samples);
  const dist = k => stats(samples.map(s => s[k]));
  const dt = dist('dt'),
    cpu = dist('cpu'),
    gpu = dist('gpu'),
    tri = dist('tri'),
    calls = dist('calls');
  if (!dt.n) throw new Error('No measured frames');
  return {
    dt,
    cpu,
    gpu,
    tri,
    calls,
    fps: 1000 / dt.mean,
    low: 1000 / dt.worst,
    over33: samples.filter(s => s.dt > 33.5).length,
    over50: samples.filter(s => s.dt > 50.5).length,
  };
}
export const sustainable = (runs, fps) =>
  runs.length > 0 &&
  runs.every(r => {
    const row = summarize([r]);
    const budget = 1000 / fps;
    return row.fps >= (fps === 60 ? 59 : fps) && row.cpu.p90 <= budget && (!row.gpu.n || row.gpu.p90 <= budget);
  });
export function capacities(samples) {
  const ordered = samples.slice().sort((a, b) => a.density - b.density);
  return Object.fromEntries(
    [60, 45, 30].map(fps => {
      let last = null;
      for (const s of ordered) {
        if (s.stress?.culled || !sustainable(s.runs, fps)) break;
        last = s.density;
      }
      return [fps, last];
    }),
  );
}

// A target is checked on raw samples from every repetition. Rounding the
// overall FPS first can hide a missed repeat. These settings refer to a
// whole moving route and must never be inferred from the fixed load test.
export const targets = [60, 45, 30];
export function passes(runs) {
  return Object.fromEntries(targets.map(fps => ['pass' + fps, sustainable(runs, fps)]));
}
export function bestSettings(reports) {
  const rank = ['low', 'balanced', 'high', 'ultra', 'photo'];
  const policies = Object.entries(reports).filter(([k, r]) => k !== 'before' && rank.includes(r.about.config.policy));
  policies.sort(([, a], [, b]) => rank.indexOf(b.about.config.policy) - rank.indexOf(a.about.config.policy));
  if (
    !policies.length ||
    !policies.every(([, r]) => r.routes.every(row => targets.every(fps => typeof row['pass' + fps] === 'boolean')))
  )
    return [];
  return reports.before.routes.map(({ id }) => {
    const row = { id };
    for (const fps of targets) {
      const best = policies.find(([, r]) => r.routes.find(x => x.id === id)?.['pass' + fps]);
      row['target' + fps] = best?.[0] ?? null;
    }
    return row;
  });
}
export function aggregate(s) {
  const row = summarize(s.runs);
  const o = { fps: round(row.fps), low: round(row.low), frames: row.dt.n, late33: row.over33, late50: row.over50 };
  for (const key of ['dt', 'cpu', 'gpu', 'tri', 'calls']) {
    for (const stat of ['mean', 'p50', 'p90', 'p95', 'p99', 'max']) o[key + '_' + stat] = round(row[key][stat], 3);
  }
  return { ...o, gpuSamples: row.gpu.n ?? 0, runCount: s.runs.length };
}
export function visibility(d) {
  const t = d.total;
  return {
    resident: d.resident,
    submitted: t.submitted,
    visible: t.visible,
    visible4: d.atLeastPixels[4] ?? 0,
    visible16: d.atLeastPixels[16] ?? 0,
    visible64: d.atLeastPixels[64] ?? 0,
    visible256: d.atLeastPixels[256] ?? 0,
    visible1024: d.atLeastPixels[1024] ?? 0,
    near12: ['2', '5', '12'].reduce((n, k) => n + (d.dist[k]?.solid || 0), 0),
    near30: ['2', '5', '12', '30'].reduce((n, k) => n + (d.dist[k]?.solid || 0), 0),
    mainTriangles: t.geometry,
    visibleTriangles: t.visibleTriangles,
    coverage: d.coverage,
    pixels: t.pixels,
    overdraw: d.overdraw.mean,
    overlap: d.overdraw.hiddenAndOverlapping,
    footprints: d.overdraw.raw?.all,
    survivingFragments: d.overdraw.survived,
    cutoutFootprints: d.overdraw.raw?.cutout,
    cutoutFragments: d.overdraw.cutout,
    blendedFootprints: d.overdraw.raw?.blended,
    blendedFragments: d.overdraw.blended,
    saturatedPixels: d.overdraw.raw?.saturated,
    plantCalls: t.batches,
    cutoutTriangles: t.cutout,
    blendedTriangles: t.blended,
    shadowTriangles: t.shadow,
    plantPrograms: d.plantPrograms,
    plantMaterials: d.materials,
  };
}
export function csv(rows) {
  const q = s => (typeof s === 'string' ? '"' + s.replace(/"/g, '""') + '"' : (s ?? ''));
  const keys = Array.from(new Set(rows.flatMap(r => Object.keys(r))));
  return [keys.join(','), ...rows.map(r => keys.map(k => q(r[k])).join(','))].join('\n') + '\n';
}

// An indicator, not a sum of CPU and GPU costs. Browser main-thread time
// includes possible driver waits. Unknown GPU cost remains explicitly unknown.
export function limiter(row) {
  const budget = 1000 / 60;
  const enough = row.gpuSamples >= row.frames * 0.85;
  if (row.fps >= 59 && row.cpu_p90 <= budget && (!enough || row.gpu_p90 <= budget)) return '60 Hz ceiling';
  if (!enough) return row.cpu_p90 > budget ? 'Main thread / GPU unknown' : 'GPU unknown';
  if (row.gpu_p90 >= budget * 0.9 && row.gpu_mean > row.cpu_mean * 1.16) return 'GPU';
  if (row.cpu_p90 >= budget && row.cpu_mean > row.gpu_mean * 1.16) return 'Main thread / submission';
  if (row.gpu_p90 >= budget * 0.9 && row.cpu_p90 >= budget * 0.9) return 'Mixed';
  return 'Frame pacing';
}

// Pool the actual intervals. Never average rounded FPS or percentiles.
export function combine(parts) {
  const last = parts.at(-1);
  if (parts.length === 1) return last;
  const runs = parts.flatMap(p => p.runs),
    s = summarize(runs);
  function digest(k) {
    const d = stats(runs.flatMap(r => r.samples.map(x => x[k])));
    return d.n ? ['mean', 'p50', 'p90', 'p95', 'p99', 'max', 'worst'].map(n => round(d[n], 3)) : null;
  }
  const summary = {
    dt: digest('dt'),
    gpu: digest('gpu'),
    cpu: digest('cpu'),
    fps: round(s.fps, 3),
    low: round(s.low, 3),
    discarded: parts.reduce((n, p) => n + p.summary.discarded, 0),
  };
  return {
    ...last,
    runs,
    summary,
    result: [round(s.tri.mean), round(s.calls.mean), summary.fps, summary.gpu?.[0], summary.cpu[0]].join(' '),
  };
}
