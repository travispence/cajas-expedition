import assert from 'node:assert/strict';
import { paths, categories, mixed, levels, survey } from './routes.mjs';

const policies = ['stock', 'low', 'balanced', 'high', 'ultra', 'photo'];
const unique = values => values.length === new Set(values).size;
export function localGame(address = 'http://127.0.0.1:8794/experiments/flight/') {
  const url = new URL(address);
  assert.ok(
    url.protocol === 'http:' &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) &&
      !url.username &&
      !url.password,
    'Serve the game on local HTTP',
  );
  url.search = '?watch=toreadora-staircase&walkView=first';
  return url;
}

// Hold the scene at its starting Auto tier for medium. The player reads
// an Auto preference at boot, then setup fixes the tier before measurement.
// A chosen planting policy still overrides just the vegetation layer.
export function scenePreferences({ quality, strategy }) {
  const follow = quality === 'medium' ? 'auto' : quality;
  return {
    quality: follow,
    vegetationDetail: follow,
    waterDetail: follow,
    shadowDetail: strategy === 'unshadowed' ? 'low' : follow,
    vegetation: strategy !== 'bare',
  };
}

// The unmodified player has no layer controls. Apply these real sliders
// through the game, independently of the extra geometry used by pressure.
export function planting({ policy, strategy, plantScale }) {
  const setup = {
    profile: policy,
    method: policy === 'stock' ? 'original' : strategy === 'simple' ? 'simple' : 'layered',
  };
  if (plantScale !== undefined) {
    setup.density = Object.fromEntries(
      ['meadow', 'tussock', 'flower', 'shore', 'understory'].map(key => [key, plantScale]),
    );
  }
  return setup;
}

// Never teleport to the start of a path during a sustained run. The
// camera holds its heading on the return. Simulation time keeps advancing.
export function roundTrip({ frames, legs }) {
  if (!legs) return;
  const n = frames / legs;
  return Array.from({ length: frames }, (_, i) => {
    const index = i % n;
    return (Math.floor(i / n) % 2 ? n - 1 - index : index) / (n - 1);
  });
}

export function settings(v) {
  const mode = v.mode ?? 'route',
    routes = (v.routes ?? Object.keys(paths).join(',')).split(',');
  const config = {
    mode,
    routes,
    frames: Number(v.frames ?? 180),
    warm: Number(v.warm ?? 60),
    repeat: Number(v.repeat ?? 3),
    width: Number(v.width ?? 1280),
    height: Number(v.height ?? 720),
    quality: v.quality ?? 'high',
    seed: Number(v.seed ?? 2611),
    layers: (v.layers ?? 'all').split(','),
    density: v.density?.split(',').map(Number) ?? levels,
    policy: v.policy ?? 'high',
    title: v.title ?? mode,
    shot: Number(v.shot ?? 0.5),
    strategy: v.strategy ?? 'normal',
  };
  assert.ok(
    unique(routes) && routes.every(id => Object.hasOwn(paths, id) || Object.hasOwn(survey, id)),
    'Unknown or duplicate route',
  );
  assert.ok(
    ['route', 'pilot', 'audit', 'pressure', 'capture', 'probe', 'count', 'transition'].includes(mode),
    'Unknown replay mode',
  );
  for (const n of ['frames', 'repeat', 'warm', 'width', 'height', 'seed'])
    assert.ok(Number.isSafeInteger(config[n]) && config[n] > 0, n);
  assert.ok(config.shot >= 0 && config.shot <= 1, 'Choose a fractional camera position from 0 to 1');
  assert.ok(['high', 'medium', 'low'].includes(config.quality), 'Graphics must be fixed');
  assert.ok(policies.includes(config.policy), 'Unknown vegetation preset');
  assert.ok(['normal', 'simple', 'bare', 'unshadowed', 'paired'].includes(config.strategy), 'Unknown strategy');
  if (config.strategy === 'paired')
    assert.ok(mode === 'route' && config.repeat % 2 === 0, 'Use an even repeat count for the shadow controls');
  assert.ok(
    unique(config.density) && config.density.every(x => Number.isFinite(x) && x > 0 && x <= 64),
    'Use distinct pressure factors in (0,64]',
  );
  assert.ok(
    unique(config.layers) && config.layers.every(k => k === 'all' || Object.hasOwn(categories, k)),
    'Unknown or duplicate layer',
  );
  if (v.legs !== undefined) {
    const legs = Number(v.legs);
    assert.ok(
      ['route', 'capture', 'probe'].includes(mode) &&
        config.strategy !== 'paired' &&
        Number.isSafeInteger(legs) &&
        legs >= 2 &&
        config.frames % legs === 0 &&
        config.frames / legs >= 2,
      'Use at least two equal legs with at least two frames per leg on a moving path',
    );
    config.legs = legs;
  }
  if (v.plantScale !== undefined) {
    const n = Number(v.plantScale);
    assert.ok(
      !['pressure', 'count'].includes(mode) &&
        !v.reference &&
        config.policy !== 'stock' &&
        !['bare', 'paired'].includes(config.strategy) &&
        n > 0 &&
        n <= 2 &&
        Math.abs(n * 20 - Math.round(n * 20)) < 1e-8 &&
        n >= 0.05,
      'Use --plantScale from 0.05 to 2 in 0.05 steps with a live vegetation preset',
    );
    config.plantScale = Math.round(n * 20) / 20;
  }
  if (v.hz !== undefined) {
    config.hz = Number(v.hz);
    assert.ok(mode === 'transition' && [30, 45, 60].includes(config.hz), 'Use --hz 30, 45 or 60 for transition');
  }
  if (mode === 'transition')
    assert.ok(
      routes.every(id => survey[id]?.steady),
      'Use sprint, glide or boost for a steady heading',
    );
  if (v.resume) assert.ok(mode === 'pressure' || mode === 'count', 'Only pressure and count runs can be resumed');
  if (v.reference)
    assert.ok(
      ['route', 'pressure'].includes(mode) && config.strategy !== 'paired' && config.repeat >= 2,
      'Use at least two route or pressure repetitions to compare builds',
    );
  if (v.referencePolicy) assert.ok(v.reference && policies.includes(v.referencePolicy), 'Invalid reference policy');
  return config;
}

export function plan(config) {
  const stress = ['pressure', 'count'].includes(config.mode);
  const jobs = [];
  for (const id of config.routes) {
    if (!stress) {
      jobs.push({ id, key: id });
      continue;
    }
    for (const layer of config.layers) {
      if (layer === 'all' ? !mixed.includes(id) : categories[layer] !== id) continue;
      for (const density of config.density) jobs.push({ id, layer, density, key: [id, layer, density].join('-') });
    }
  }
  assert.ok(jobs.length, 'No selected layer belongs to these routes');
  return jobs;
}

// Alternate which build runs first. Only the tab being timed advances.
export function order(index, repetition) {
  return (index + repetition) % 2 ? [1, 0] : [0, 1];
}
export function sameView(a, b, where = 'view') {
  for (const key of ['position', 'rotation', 'near', 'fov'])
    assert.deepEqual(a[key], b[key], where + ' · different ' + key);
  assert.equal(!!a.weather, !!b.weather, where + ' · different skies');
  // Counter and screenshot passes settle for nine more simulation ticks.
  // For matching passes compare weather tightly, allow that known offset
  // in cross-pass checks (all reported weather values are rounded).
  const dt = Math.abs(a.at - b.at);
  assert.ok(dt <= 0.151, where + ' · different clock');
  if (a.weather)
    assert.ok(
      a.weather.every((v, i) => Math.abs(v - b.weather[i]) <= (dt > 0.001 ? 0.01 : 0.0021)),
      where + ' · different weather',
    );
}
export function matches(a, b, where = 'comparison') {
  for (const k of ['browser']) assert.deepEqual(a[k], b[k], where + ' · different ' + k);
  for (const k of ['resolution', 'dpr', 'samples', 'gpu'])
    assert.deepEqual(a.device[k], b.device[k], where + ' · different ' + k);
  for (const k of ['quality', 'seed', 'shot', 'policy', 'strategy', 'plantScale'])
    assert.deepEqual(a.config[k], b.config[k], where + ' · different ' + k);
}

// A matched comparison may change the renderer and vegetation policy.
// Cameras, replay clocks, capture settings and sample lengths must agree.
export function matchStudies(original, compared) {
  const a = original.about,
    b = compared.about;
  matches(a, { ...b, config: { ...b.config, policy: a.config.policy } }, 'Different comparison settings');
  for (const key of ['frames', 'warm', 'repeat', 'routes', 'legs']) {
    assert.deepEqual(a.config[key], b.config[key], 'Different replay ' + key);
  }
  for (const id of a.config.routes) {
    assert.ok(original.poses[id] && compared.poses[id], 'Missing audit for ' + id);
    assert.equal(original.poses[id].at, compared.poses[id].at, 'Capture time differs at ' + id);
    sameView(original.poses[id], compared.poses[id], id);
  }
  if (original.motion && compared.motion) {
    assert.equal(original.motion.frames, compared.motion.frames, 'Different transition speeds');
    assert.equal(original.motion.hz ?? 60, compared.motion.hz ?? 60, 'Different simulation rates');
    assert.equal(original.motion.warm, compared.motion.warm, 'Different transition warmups');
    assert.deepEqual(motionScans(original.motion), motionScans(compared.motion), 'Different crossing plans');
    for (const [id, pose] of Object.entries(original.motion.poses)) {
      assert.ok(compared.motion.poses[id], 'Missing crossing view ' + id);
      sameView(pose, compared.motion.poses[id], id);
    }
  }
}

// The first scan keeps the route name. Extra passes may cross the same
// ridge in less time or cover a longer distance per simulation step.
export function motionScans(motion) {
  if (!motion) return {};
  const { frames, hz = 60, warm, poses, scans } = motion;
  return scans ?? Object.fromEntries(Object.keys(poses).map(route => [route, { route, hz, frames, warm }]));
}

export function addScan(motion, route, config, pose) {
  const { frames, hz = 60, warm } = config;
  const second = motion.poses[route];
  if (second) sameView(second, pose, route);
  const id = second ? route + '-' + hz + '-' + frames : route;
  assert.ok(
    !Object.values(motion.scans).some(p => p.route === route && p.frames === frames && p.hz === hz),
    'Duplicate crossing for ' + route,
  );
  motion.scans[id] = { route, hz, frames, warm };
  motion.poses[id] = pose;
  return id;
}

// One resident browser at a time, rotating each build through the test
// positions. The second pass reverses the order within every route block.
export function blocks(routes, builds, size, passes) {
  assert.ok(routes.length && unique(routes), 'Choose distinct routes');
  assert.ok(
    builds.length > 1 && unique(builds) && builds.every(x => x === 'original' || policies.includes(x)),
    'Choose two or more distinct renderer policies',
  );
  assert.ok(
    Number.isSafeInteger(size) && size > 0 && Number.isSafeInteger(passes) && passes > 0,
    'Invalid block size or pass count',
  );
  const jobs = [];
  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < routes.length; i += size) {
      const block = i / size;
      const offset = (block + Math.floor(pass / 2)) % builds.length;
      const order = builds.slice(offset).concat(builds.slice(0, offset));
      if (pass % 2) order.reverse();
      for (const [place, build] of order.entries()) {
        jobs.push({ pass, block, place, build, routes: routes.slice(i, i + size) });
      }
    }
  }
  return jobs;
}

// Keep each pair of opposing build orders on the same load order.
// The next pair starts on the opposite end of the list. Return a copy
// so a retry cannot change the planned sequence for the following job.
export function pressureOrder(list, pass) {
  return Math.floor(pass / 2) % 2 ? list.slice().reverse() : list.slice();
}

// A display mesh, an individual plant and a visible triangle are different
// quantities. Reconcile each against an independent breakdown of that unit.
export function verifyCounts(a, where) {
  const sum = items => items.reduce((n, v) => n + v, 0);
  const total = a.total;
  const check = (expected, actual, key) => {
    assert.ok(Number.isSafeInteger(actual) && actual >= 0, where + ' · invalid ' + key);
    assert.equal(actual, expected, where + ' · mismatched ' + key);
  };
  for (const k of [
    'batches',
    'submitted',
    'geometry',
    'visible',
    'visibleTriangles',
    'pixels',
    'cutout',
    'blended',
    'shadow',
  ]) {
    check(total[k], sum(Object.values(a.layers).map(layer => layer[k])), k);
  }
  check(total.batches, a.draws.length, 'draws');
  check(total.submitted, sum(a.draws.map(d => d.instances)), 'submitted entries');
  check(total.geometry, sum(a.draws.map(d => d.tri)), 'submitted triangles');
  check(total.visible, sum(Object.values(a.byType)), 'visible by type');
  // Synthetic pressure tests have no new persistent roots.
  if (a.resident != null) check(a.resident, sum(Object.values(a.perType)), 'resident by type');
  if (a.dist) {
    const groups = Object.values(a.dist);
    check(total.visible, sum(groups.map(b => b.roots)), 'roots by distance');
    check(a.atLeastPixels[4] ?? 0, sum(groups.map(b => b.solid)), 'four-pixel roots by distance');
    // Static foliage contributes pixels without contributing any roots.
    assert.ok(sum(groups.map(b => b.px)) <= total.pixels, where + ' · excess rooted area');
  }
  let previous = total.visible;
  for (const threshold of [1, 4, 16, 64, 256, 1024]) {
    const n = a.atLeastPixels[threshold] ?? 0;
    if (threshold === 1) check(previous, n, 'single-pixel roots');
    assert.ok(Number.isSafeInteger(n) && n >= 0 && n <= previous, where + ' · non-monotonic pixel counts');
    previous = n;
  }
}
