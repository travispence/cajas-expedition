import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { arch, cpus, platform, release, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  url: { type: 'string' }, out: { type: 'string' }, profile: { type: 'string', default: 'desktop' },
  views: { type: 'string' }, poses: { type: 'string' }, frames: { type: 'string', default: '18' },
  baseline: { type: 'string' }, 'min-teals': { type: 'string', default: '0' }, help: { type: 'boolean', short: 'h' },
} });

if (values.help) {
  console.log(`Usage: node tools/replay-shore-views.mjs [--url URL] [--out DIRECTORY]
  [--profile desktop|phone|canvas] [--views VIEW,VIEW] [--poses FILE]
  [--frames 6–120] [--baseline REPORT_JSON] [--min-teals COUNT]

Replay matching lake air and shore poses through the normal Cajas player in headless Chromium.
Desktop defaults to six lake views and a 50 m inlet pass. Phone and Canvas use the Luspa close pair.
Use --views to select other IDs or --poses to supply the views array from a report.
Use --baseline to compare matching views from an earlier run on the same profile and host.
Use --min-teals with a flock view to wait for that many teals to draw naturally before timing.
The test-only pose hook exists in browser memory. It leaves app files and saves untouched.
Use an installed Playwright package or set PLAYWRIGHT_MODULE to its path.
Set CAJAS_BROWSER_CHANNEL=chrome to use system Chrome. URL defaults to the local launcher.`);
  process.exit(0);
}

const profiles = {
  desktop: { viewport: { width: 1120, height: 720 }, phone: false, canvas: false },
  phone: { viewport: { width: 390, height: 844 }, phone: true, canvas: false },
  canvas: { viewport: { width: 390, height: 844 }, phone: true, canvas: true },
};
const profile = profiles[values.profile];
assert.ok(profile, 'Choose desktop, phone, or canvas.');
const frameCount = Number(values.frames);
assert.ok(Number.isInteger(frameCount) && frameCount >= 6 && frameCount <= 120, 'Choose 6–120 frames.');
const minimumTeals = Number(values['min-teals']);
assert.ok(Number.isInteger(minimumTeals) && minimumTeals >= 0 && minimumTeals <= 8, 'Choose 0–8 visible teals.');
const url = new URL(values.url ?? 'http://127.0.0.1:8794/experiments/flight/');
assert.ok(['http:', 'https:'].includes(url.protocol) && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'Use a local player URL.');
url.searchParams.set('explore', '');

// Coordinates are north-negative world metres, headings and pitch are radians.
// An air and a shore view on each lake target the same fitted edge. Air heights
// are measured from that lake's water datum. Shore views use the normal eye height.
const fixtures = [
  { lake: 186, name: 'Luspa', anchor: [-834.86, 765.20], note: 'Sheltered, herbaceous-wetland bank',
    shore: [-830.36, 761.23, -1.74, -.11], air: [-924.32, 926.81, .51, -.56, 130],
    low: [-872.99, 834.22, .505, -.53, 50] },
  { lake: 197, name: 'Toreadora', anchor: [2662.98, -2531.50], note: 'Steeper northwest bank facing open water',
    shore: [2657.64, -2534.23, 2.60, -.11], air: [2846.13, -2507.52, -1.44, -.56, 130] },
  { lake: 257, name: 'Unidas', anchor: [3610.43, -3147.58], note: 'Low-gradient shallows beside the inner bend',
    shore: [3614.01, -3152.39, -1.95, -.11], air: [3556.39, -2970.94, .30, -.56, 130] },
  { lake: 186, name: 'Luspa', slug: 'luspa-inlet', anchor: [-1579.55, 169.56], note: 'Sheltered northwest inlet and adjoining open water',
    shore: [-1579.13, 161.57, -2.99, -.10], air: [-1647.74, 340.23, .44, -.53, 130],
    low: [-1609.33, 244.10, .44, -.47, 50] },
  { lake: 197, name: 'Toreadora', slug: 'toreadora-fringe', anchor: [3198.03, -2110.11], note: 'Dense shallows across from the exposed bank',
    shore: [3202.73, -2103.64, -.53, -.16], air: [3143.62, -2285.65, 2.90, -.53, 130],
    low: [3174.26, -2186.78, 2.90, -.47, 50] },
  { lake: 257, name: 'Unidas', slug: 'unidas-inlet', anchor: [3628.58, -3159.78], note: 'Narrow wet fringe next to an open shallow basin',
    shore: [3628.16, -3151.79, .15, -.12], air: [3696.77, -3330.45, -2.70, -.53, 130],
    low: [3658.36, -3234.32, -2.70, -.47, 50] },
];

const viewDefinitions = fixtures.flatMap(({ lake, name, slug = name.toLowerCase(), anchor, note, ...poses }) =>
  Object.entries(poses).map(([angle, [x, z, heading, pitch, waterClearance]]) => ({
    id: `${slug}-${angle}`, lake, name, anchor, note, mode: angle === 'shore' ? 'walk' : 'flight',
    x, z, heading, pitch, ...(waterClearance === undefined ? {} : { waterClearance }),
  })));
const supplied = values.poses && JSON.parse(await readFile(values.poses, 'utf8'));
const definitions = supplied ? supplied.views ?? supplied : viewDefinitions;
const desktopViews = ['luspa-inlet-shore', 'luspa-inlet-air', 'luspa-inlet-low', 'toreadora-shore', 'toreadora-air', 'unidas-inlet-shore', 'unidas-inlet-air'];
const phoneViews = ['luspa-inlet-shore', 'luspa-inlet-low'];
const ids = values.views?.split(',') ?? (supplied ? definitions.map(view => view.id) : profile.phone ? phoneViews : desktopViews);
const views = ids.map(id => {
  const view = definitions.find(entry => entry.id === id);
  const pose = view?.pose ?? view;
  assert.ok(pose && /^[a-z0-9-]+$/.test(id) && ['flight', 'walk'].includes(pose.mode), `Invalid or unknown view ${id}.`);
  assert.ok([pose.x, pose.z, pose.heading, pose.pitch].every(Number.isFinite), `Incomplete pose ${id}.`);
  return pose;
});

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require(process.env.PLAYWRIGHT_MODULE ? resolve(process.env.PLAYWRIGHT_MODULE) : 'playwright'));
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  throw Error('Install Playwright separately or set PLAYWRIGHT_MODULE to its path.', { cause: error });
}

// Serialized into the served app module in the isolated browser. The hook calls
// the same pose entry point as map travel and saved checkpoints. It never moves
// the camera directly, changes scenery, or forces individual frames to draw.
function installShoreReplay() {
  function place(view) {
    const lake = world.lakes[view.lake];
    if (lake?.name !== view.name) throw Error(`Expected ${view.name} at lake index ${view.lake}.`);
    const referenceWaterY = lake.worldY;
    const ground = world.sampleHeight(view.x, view.z);
    const { x, z, heading, pitch, mode } = view;
    const y = mode === 'walk' ? ground + 1.85 : referenceWaterY + view.waterClearance;
    if (mode === 'walk' && world.sampleWater(x, z)) throw Error(`Walk pose ${view.id} is wet.`);
    if (mode === 'flight' && !(y > ground + 3)) throw Error(`Flight pose ${view.id} is below terrain.`);
    if (!document.body.classList.contains('cinematic')) cleanView(true);
    placePilot({ x, y, z, heading, pitch, mode });
    // Older builds ran lagoon flocks independently of other wildlife.
    // Retain that isolation for matching replays across the two builds.
    if (typeof lagoonWildlife !== 'undefined') lagoonWildlife?.setEnabled?.(true);
    return referenceWaterY;
  }

  function state(view, referenceWaterY) {
    const [x, y, z] = camera.position.toArray();
    const ground = world.sampleHeight(x, z);
    const water = world.sampleWaterLevel(x, z);
    const [anchorX, anchorZ] = view.anchor;
    const direction = camera.getWorldDirection(new THREE.Vector3());
    const anchor = new THREE.Vector3(anchorX, referenceWaterY, anchorZ).project(camera);
    const flock = window.cajasExplorer.getWildlife?.();
    return {
      pilot: { x: pilot.x, y: pilot.y, z: pilot.z, heading: pilot.heading, pitch: pilot.pitch, mode: pilot.mode, cruising: pilot.cruising },
      camera: {
        x, y, z, heading: Math.atan2(direction.x, -direction.z),
        quaternion: camera.quaternion.toArray(), fov: camera.fov, aspect: camera.aspect,
        altitudeASL: y + world.baseElevation, aboveGround: y - ground, aboveWaterDatum: y - referenceWaterY,
        aboveSurface: y - Math.max(ground, water ?? -Infinity),
      },
      buffer: [renderer.domElement.width, renderer.domElement.height],
      anchorScreen: [(anchor.x + 1) / 2, (1 - anchor.y) / 2],
      anchorGeo: world.worldToGeo(anchorX, anchorZ),
      referenceWaterASL: referenceWaterY + world.baseElevation,
      flock: flock && { lake: flock.lake, density: flock.density, drawn: flock.drawn },
      quality: world.getRenderSettings?.(),
    };
  }

  function adapter() {
    const mode = renderer.isSoftwareRenderer ? 'canvas-2d' : 'webgl2';
    if (mode === 'canvas-2d') return { mode, kind: 'game CPU renderer' };
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const vendor = gl.getParameter(ext ? ext.UNMASKED_VENDOR_WEBGL : gl.VENDOR);
    const name = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    const kind = /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render/i.test(name)
      ? 'software WebGL' : ext ? 'hardware adapter' : 'adapter not disclosed';
    return { mode, vendor, name, kind };
  }

  function measure(frames) {
    return new Promise((complete, reject) => {
      const original = renderer.render;
      const samples = [];
      let previousFrame;
      let warmup = 5;
      const timeout = setTimeout(() => {
        renderer.render = original;
        reject(Error(`Timed out waiting for ${frames} rendered frames.`));
      }, Math.max(30000, frames * 350));
      renderer.render = function (...args) {
        const start = performance.now();
        const result = original.apply(this, args);
        const end = performance.now();
        if (result === false || args[0] !== scene || args[1] !== camera) return result;
        const intervalMs = previousFrame === undefined ? null : start - previousFrame;
        previousFrame = start;
        if (warmup) {
          warmup--;
          return result;
        }
        const { calls, triangles } = renderer.info.render;
        samples.push({ intervalMs, renderCpuMs: end - start, calls, triangles });
        if (samples.length === frames) {
          clearTimeout(timeout);
          renderer.render = original;
          complete(samples);
        }
        return result;
      };
    });
  }

  window.shoreReplay = { place, state, adapter, measure };
}

const preferences = {
  atmosphere: 'daylight', groundStyle: 'illustrated', quality: 'high', viewDistance: 14000, forestDistance: 1000,
  walkFirstPerson: true, chase: false, vegetation: true, wildlife: false, labels: false,
  sound: false, wildlifeCalls: false, streamSounds: false, workbenchPlants: false,
};
const out = values.out ? resolve(values.out) : await mkdtemp(join(tmpdir(), 'cajas-shore-views-'));
await mkdir(out, { recursive: true });
const report = {
  url: url.href, timestamp: new Date().toISOString(), profile: values.profile, viewport: profile.viewport, deviceScaleFactor: 1,
  machine: { platform: platform(), release: release(), arch: arch(), cpu: cpus()[0]?.model, logicalCpus: cpus().length, node: process.version },
  preferences, minimumTeals, method: {
    wildlife: 'Lagoon flocks enabled in isolation. The hiker and camera still determine whether teals are visible.',
    views: 'Normal first-person walking and paused first-person flight, clean view, daylight, actual world.',
    render: '5 untimed rendered frames warm up each camera pose, followed by the recorded sample. App renderer frame skips are excluded.',
    intervalMs: 'Time between accepted visible render starts, including game logic, browser scheduling and GPU backpressure. Display refresh can cap faster runs.',
    renderCpuMs: 'Wall time inside the actual renderer call. WebGL is CPU submission time, not a GPU timer.',
    calls: 'Three.js draw calls on WebGL. The CPU fallback reports one Canvas composite, which is not a GPU draw call.',
    phone: 'Desktop Chromium with a phone-size touch viewport. Hardware is this host.',
  },
  views: [], errors: [],
};

function summary(samples) {
  return Object.fromEntries(['intervalMs', 'renderCpuMs', 'calls', 'triangles'].map(key => {
    const values = samples.map(sample => sample[key]).sort((a, b) => a - b);
    const at = p => values[Math.max(0, Math.ceil(p * values.length) - 1)];
    return [key, { min: values[0], median: at(.5), p90: at(.9), max: values.at(-1) }];
  }));
}

let browser;
try {
  browser = await chromium.launch({ channel: process.env.CAJAS_BROWSER_CHANNEL || undefined, args: profile.canvas ? ['--disable-webgl'] : [] });
  report.browser = browser.version();
  const page = await browser.newPage({ viewport: profile.viewport, deviceScaleFactor: 1, hasTouch: profile.phone, isMobile: profile.phone });
  page.on('pageerror', error => report.errors.push(error.message));
  const modules = new Set(['shore-reeds.js', 'shore-habitat.js', 'software-renderer.js', 'world.js', 'lagoon-wildlife.js']);
  const hashes = [];
  page.on('response', response => {
    const source = new URL(response.url());
    const name = source.pathname.split('/').at(-1);
    if (source.origin === url.origin && response.ok() && modules.has(name)) {
      hashes.push(response.body().then(bytes => [name, createHash('sha256').update(bytes).digest('hex')]));
    }
  });
  await page.addInitScript(prefs => localStorage.setItem('cajas-explorer-preferences-v2', JSON.stringify(prefs)), preferences);
  await page.route(target => target.origin === url.origin && target.pathname.endsWith('/js/app.js'), async route => {
    const response = await route.fetch();
    if (!response.ok()) throw Error('Could not load the player module.');
    await route.fulfill({ response, body: await response.text() + `\n;(${installShoreReplay})();\n` });
  });
  const response = await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  assert.ok(response?.ok(), 'The player URL returned a failed HTTP response.');
  await page.waitForFunction(() => window.cajasExplorer?.getState().ready || document.getElementById('fatal-error')?.hidden === false, null, { timeout: 110000 });
  if (await page.locator('#fatal-error').isVisible()) throw Error(await page.locator('#fatal-error').innerText());
  report.adapter = await page.evaluate(() => window.shoreReplay.adapter());
  report.sourceSha256 = Object.fromEntries(await Promise.all(hashes));
  assert.equal(report.adapter.mode, profile.canvas ? 'canvas-2d' : 'webgl2', 'Unexpected player renderer.');
  console.log(`Comparing ${views.length} ${values.profile} views on ${report.adapter.name ?? report.adapter.kind}`);
  for (const pose of views) {
    const referenceWaterY = await page.evaluate(view => window.shoreReplay.place(view), pose);
    if (minimumTeals) {
      await page.waitForFunction(count => window.cajasExplorer.getWildlife()?.drawn >= count, minimumTeals, { timeout: 15000 });
    }
    const flockAtStart = await page.evaluate(() => {
      const flock = window.cajasExplorer.getWildlife?.();
      return flock && { lake: flock.lake, density: flock.density, drawn: flock.drawn };
    });
    const samples = await page.evaluate(frames => window.shoreReplay.measure(frames), frameCount);
    const state = await page.evaluate(({ pose, referenceWaterY }) => window.shoreReplay.state(pose, referenceWaterY), { pose, referenceWaterY });
    assert.equal(state.pilot.mode, pose.mode, 'The game did not enter the requested mode.');
    if (minimumTeals) assert.ok(state.flock?.drawn >= minimumTeals, `Visible teal count fell below ${minimumTeals} during ${pose.id}.`);
    const screenshot = `${pose.id}.png`;
    await page.screenshot({ path: join(out, screenshot), timeout: 110000 });
    const timing = summary(samples);
    report.views.push({ id: pose.id, pose, screenshot, ...state, flockAtStart, timing, samples });
    console.log(`${pose.id}   ${timing.calls.median} calls   ${timing.triangles.median} triangles   ${timing.intervalMs.median.toFixed(1)} ms interval   ${timing.renderCpuMs.median.toFixed(1)} ms render`);
    await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  }
  if (values.baseline) {
    const baseline = JSON.parse(await readFile(values.baseline, 'utf8'));
    assert.deepEqual(baseline.viewport, report.viewport);
    assert.deepEqual(baseline.adapter, report.adapter);
    assert.deepEqual(baseline.preferences, report.preferences);
    report.comparison = report.views.map(view => {
      const before = baseline.views.find(entry => entry.id === view.id);
      assert.ok(before, `Baseline is missing ${view.id}.`);
      assert.deepEqual(before.pose, view.pose, `View poses differ for ${view.id}.`);
      assert.deepEqual(before.buffer, view.buffer, `Render size differs for ${view.id}.`);
      const travel = Math.hypot(...['x', 'y', 'z'].map(axis => view.camera[axis] - before.camera[axis]));
      const rotation = Math.abs(view.camera.quaternion.reduce((dot, value, i) => dot + value * before.camera.quaternion[i], 0));
      assert.ok(travel < .01 && Math.abs(rotation - 1) < 1e-7 && view.camera.fov === before.camera.fov,
        `Camera differs between captures for ${view.id}.`);
      return { id: view.id, medianDelta: Object.fromEntries(Object.entries(view.timing).map(([key, timing]) => [key, timing.median - before.timing[key].median])) };
    });
  }
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.errors.push(error.message);
  throw error;
} finally {
  await browser?.close();
  await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(out);
}
