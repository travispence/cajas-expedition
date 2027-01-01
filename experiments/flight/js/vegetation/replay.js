import { plantSettings } from './quality.js';

export const presetKey = 'cajas-vegetation-views-v1';
export const routeIDs = ['here', 'walk', 'grove', 'shore', 'sprint', 'glide', 'boost', 'top'];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const coord = x => Number.isFinite(x) && Math.abs(x) < 60000;
const validCamera = c =>
  c &&
  [c.x, c.y, c.z, c.yaw, c.pitch, c.fov, c.near].every(coord) &&
  Math.abs(c.pitch) <= Math.PI / 2 &&
  c.fov >= 1 &&
  c.fov <= 140 &&
  c.near > 0 &&
  c.near < 500;
export function validView(p) {
  const sky = p?.sky;
  return (
    typeof p?.name === 'string' &&
    p.name.trim().length > 0 &&
    p.name.length <= 36 &&
    routeIDs.includes(p.route) &&
    Number.isFinite(p.position) &&
    p.position >= 0 &&
    p.position <= 1 &&
    validCamera(p.camera) &&
    Number.isFinite(p.clock) &&
    Math.abs(p.clock) < 1e8 &&
    ['living', 'daylight', 'mist', 'golden', 'sky'].includes(p.light) &&
    sky &&
    Number.isFinite(sky.time) &&
    Math.abs(sky.time) < 1e8 &&
    Number.isFinite(sky.hour) &&
    sky.hour >= 0 &&
    sky.hour < 24 &&
    (!sky.origin || (coord(sky.origin.x) && coord(sky.origin.z))) &&
    ['auto', 'clear', 'rain', 'storm', 'hail', 'clearing'].includes(sky.front)
  );
}
export function loadViews() {
  try {
    const saved = JSON.parse(localStorage.getItem(presetKey));
    if (Array.isArray(saved))
      return saved
        .slice(0, 12)
        .filter(validView)
        .map(v => ({ ...v, settings: plantSettings(v.settings) }));
  } catch {
    /* Private browsing may block saved views. Live comparisons still work. */
  }
  return [];
}

// The field walk opens at the planted end of the shore survey. Both
// views use the same land, while the walking camera is free to turn.
export const butterflyBank = {x:3202.73, z:-2103.64, heading:-.53, pitch:-.25};

// Match the measurement paths, including the smoothed 33-sample flight rail.
// Sample the trail surface live. A planted foot must follow terrain edits.
export function surveyPath(route, world, grove, here) {
  const paths = {
    walk: [3360, -2709, 2.14, -0.25, 4.6, 0.45],
    grove: [grove.x, grove.z, grove.heading, -0.135, 4.7, 0.69],
    shore: [butterflyBank.x, butterflyBank.z, butterflyBank.heading, butterflyBank.pitch, 1.45, 0.74],
    sprint: [3018, -2642, 2.49, -0.165, 148.5, 0],
    glide: [3018, -2642, 2.49, -0.195, 360, 0, 19],
    boost: [2880, -2920, 2.49, -0.284, 900, 0, 71],
  };
  if (route === 'here') return { duration: 3, speed: 0, pose: () => here };
  // Same ridge, airspace and camera at both speeds. Only the clock changes.
  const duration = route === 'top' ? 2 : 3;
  const [x, z, heading, pitch, distance, sweep, height] = paths[route === 'top' ? 'boost' : route];
  const at = t => ({ x: x + Math.sin(heading) * t * distance, z: z - Math.cos(heading) * t * distance });
  const samples =
    height &&
    Array.from({ length: 33 }, (_, i) => {
      const p = at(i / 32);
      return world.sampleBase(p.x, p.z) + height;
    });
  const rail = height && samples.map((h, i) => (h * 2 + (samples[i - 1] ?? h) + (samples[i + 1] ?? h)) * 0.25);
  function pose(k, reduced = false) {
    const t = clamp(k, 0, 1),
      p = at(t);
    const u = t * 32,
      i = Math.floor(u),
      f = u - i;
    const y = rail
      ? rail[i] * (1 - f) + rail[Math.ceil(u)] * f
      : world.sampleHeight(p.x, p.z) + 1.64 + (reduced ? 0 : 0.017 * Math.sin(30 * t));
    return {
      ...p,
      y,
      yaw: -heading - (t - 0.5) * sweep,
      pitch: pitch + (sweep && !reduced ? 0.024 * Math.sin(2 * Math.PI * t) : 0),
      fov: height ? 66 : 67,
      near: 0.18,
    };
  }
  return { speed: distance / duration, duration, pose };
}

export function frameStats(samples) {
  const sorted = key =>
    samples
      .map(s => s[key])
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
  const mean = a => (a.length ? a.reduce((n, v) => n + v, 0) / a.length : null);
  const duration = sorted('interval'),
    cpu = sorted('cpu'),
    gpu = sorted('gpu');
  const percentile = p => duration[Math.ceil(duration.length * p) - 1] ?? null;
  return {
    frames: duration.length,
    fps: duration.length ? 1000 / mean(duration) : null,
    low: duration.length ? 1000 / mean(duration.slice(-Math.ceil(duration.length * 0.01))) : null,
    median: percentile(0.5),
    p90: percentile(0.9),
    p95: percentile(0.95),
    p99: percentile(0.99),
    cpu: mean(cpu),
    gpu: mean(gpu),
    gpuSamples: gpu.length,
    calls: mean(sorted('calls')),
    triangles: mean(sorted('triangles')),
  };
}

// No gl.finish or synchronous readback. Missing GPU samples are absent,
// never substituted with rAF intervals or CPU timings.
export function surveyMeter(renderer) {
  const gl = renderer.isSoftwareRenderer ? null : renderer.getContext();
  const ext = gl?.getExtension('EXT_disjoint_timer_query_webgl2');
  const pending = [];
  let start,
    query,
    frame = 0;
  function collect(dispose = false) {
    if (!ext || !pending.length) return;
    const drop = dispose || gl.getParameter(ext.GPU_DISJOINT_EXT);
    while (pending.length) {
      const { q, sample } = pending[0];
      if (!drop && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      if (!drop) sample.gpu = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(q);
      pending.shift();
    }
  }
  function begin(measure) {
    collect();
    query = null;
    if (ext && (measure || ++frame % 12 === 0) && pending.length < 24 && !gl.isContextLost()) {
      query = gl.createQuery();
      if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
    }
    start = performance.now();
  }
  function end(interval) {
    const sample = { interval, cpu: performance.now() - start };
    if (gl) {
      sample.calls = renderer.info.render.calls;
      sample.triangles = renderer.info.render.triangles;
    }
    if (query) {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      pending.push({ q: query, sample });
    }
    return sample;
  }
  return { begin, end, collect, dispose: () => collect(true), waiting: () => pending.length };
}
