import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  url: { type: 'string' },
  out: { type: 'string' },
  distance: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
} });

if (values.help) {
  console.log(`Usage: node tools/replay-grove.mjs [--url URL] [--out DIRECTORY] [--distance METRES]

Replay three walking turns in the Polylepis grove with WebGL and a fixed 30 Hz clock.
Writes screenshots and trace.json with camera poses and hiker visibility at the three turns.
URL defaults to http://127.0.0.1:8794/experiments/flight/. Output defaults to a new system temporary directory.
Follow distance defaults to 7 m and accepts 3–18 m. Use --distance 3.5 for the short-boom comparison.
Use an installed Playwright package, or set PLAYWRIGHT_MODULE to its path.
To use a system browser, set CAJAS_BROWSER_CHANNEL (for example, chrome).`);
  process.exit(0);
}

const distance = Number(values.distance ?? 7);
assert.ok(Number.isFinite(distance) && distance >= 3 && distance <= 18, 'Follow distance must be 3–18 metres.');
const url = new URL(values.url ?? 'http://127.0.0.1:8794/experiments/flight/');
assert.ok(['http:', 'https:'].includes(url.protocol), 'The replay needs an HTTP preview URL.');
url.searchParams.set('practice', 'polylepis');
url.searchParams.set('walkPace', '2');
url.searchParams.set('walkDistance', String(distance));

const require = createRequire(import.meta.url);
let chromium;
try {
  const modulePath = process.env.PLAYWRIGHT_MODULE;
  ({ chromium } = require(modulePath ? resolve(modulePath) : 'playwright'));
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  throw new Error('Use an installed Playwright package or set PLAYWRIGHT_MODULE to its path.', { cause: error });
}

// Serialized into the preview's app module so the probe can share its camera, renderer and clock.
function installReplay() {
  const groveName = /Taller Polylepis|Forked Polylepis|Woodland silhouettes|polylepis-zigzag|polylepis-windswept/i;
  const hikerMeshes = [], groveMeshes = [];
  const center = new THREE.Vector3();
  let hike, target, pixels, silhouette;
  let frames = 0;

  function step(count = 1) {
    for (let i = 0; i < count; i++) animate((previousTime || performance.now()) + 1000 / 30);
    frames += count;
  }

  async function setup() {
    const response = await fetch(new URL('../data/routes.json', import.meta.url));
    if (!response.ok) throw new Error(`Could not load the replay trail: HTTP ${response.status}`);
    hike = makeHike(await response.json());
    hiker.group.traverse(mesh => { if (mesh.isMesh) hikerMeshes.push(mesh); });
    scene.traverse(mesh => { if (mesh.isMesh && groveName.test(mesh.name)) groveMeshes.push(mesh); });
    if (!hikerMeshes.length || !groveMeshes.length) throw new Error('Could not find the hiker and grove meshes.');
    silhouette = new THREE.MeshBasicMaterial({ color: 0xff00ff, fog: false, toneMapped: false });
    target = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { depthBuffer: true });
    target.texture.colorSpace = THREE.SRGBColorSpace;
    pixels = new Uint8Array(target.width * target.height * 4);
    step(2);
    return { hikerMeshes: hikerMeshes.length, groveMeshes: groveMeshes.length };
  }

  function state() {
    const near = hike.nearest(pilot);
    return {
      frames, station: near.s, offset: near.distance, mode: pilot.mode, firstPerson: preferences.walkFirstPerson,
      pilot: { position: [pilot.x, pilot.y, pilot.z], heading: pilot.heading, pitch: pilot.pitch },
      camera: { position: camera.position.toArray(), quaternion: camera.quaternion.toArray(), fov: camera.fov },
      hiker: {
        position: hiker.group.position.toArray(), quaternion: hiker.group.quaternion.toArray(),
        motion: hiker.group.userData.motionState, visible: hiker.group.visible,
      },
    };
  }

  function walkTo(station) {
    let count = 0;
    while (hike.nearest(pilot).s < station - .14 && count < 460) {
      step();
      count++;
    }
    if (count === 460) throw new Error(`Could not walk to metre ${station}.`);
    return count;
  }

  function measure() {
    const size = camera.position.distanceTo(hiker.group.position);
    const projected = center.copy(hiker.group.position);
    projected.y += .9;
    projected.project(camera);
    const centerX = Math.round((1 + projected.x) * target.width / 2);
    const centerY = Math.round((1 + projected.y) * target.height / 2);
    const radius = Math.min(Math.ceil(target.height / 2), Math.ceil(target.height * 2.5 / Math.max(2, size)));
    const x = Math.max(0, centerX - radius), y = Math.max(0, centerY - radius);
    const width = Math.min(target.width - x, radius * 2 + 1);
    const height = Math.min(target.height - y, radius * 2 + 1);
    if (width <= 0 || height <= 0) return { total: 0, visible: 0, hidden: null };

    const originalTarget = renderer.getRenderTarget(), cameraMask = camera.layers.mask;
    const hikerState = hikerMeshes.map(mesh => [mesh.material, mesh.layers.mask]);
    const groveMasks = groveMeshes.map(mesh => mesh.layers.mask);
    function draw(withGrove) {
      camera.layers.set(28);
      if (withGrove) camera.layers.enable(27);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, x, y, width, height, pixels);
      let count = 0;
      for (let i = 0; i < width * height * 4; i += 4) {
        if (pixels[i] > 247 && pixels[i + 1] < 12 && pixels[i + 2] > 247) count++;
      }
      return count;
    }

    try {
      // Count the same magenta hiker silhouette with and without the grove writing depth.
      for (const mesh of hikerMeshes) {
        mesh.material = silhouette;
        mesh.layers.enable(28);
      }
      for (const mesh of groveMeshes) mesh.layers.enable(27);
      target.scissor.set(x, y, width, height);
      target.scissorTest = true;
      const total = draw(false), visible = draw(true);
      return { total, visible, hidden: total ? 1 - visible / total : null };
    } finally {
      hikerMeshes.forEach((mesh, i) => { [mesh.material, mesh.layers.mask] = hikerState[i]; });
      groveMeshes.forEach((mesh, i) => { mesh.layers.mask = groveMasks[i]; });
      camera.layers.mask = cameraMask;
      renderer.setRenderTarget(originalTarget);
    }
  }

  function capture(compare) {
    const frame = { state: state(), pixels: compare ? measure() : null };
    renderer.render(scene, camera);
    frame.image = renderer.domElement.toDataURL('image/png').split(',')[1];
    return frame;
  }

  window.groveReplay = { setup, step, walkTo, capture };
}

const out = values.out ? resolve(values.out) : await mkdtemp(join(tmpdir(), 'cajas-grove-'));
await mkdir(out, { recursive: true });
console.log('Capturing to ' + out);

const viewport = { width: 1120, height: 720 };
const report = { url: url.href, viewport, distance, hz: 30, walkFrames: [], checkpoints: [], errors: [] };
let browser;

try {
  browser = await chromium.launch({ channel: process.env.CAJAS_BROWSER_CHANNEL || undefined });
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text()); });
  await page.route(target => target.origin === url.origin && target.pathname.endsWith('/js/app.js'), async route => {
    const response = await route.fetch();
    const source = await response.text();
    const scheduledFrame = 'requestAnimationFrame(animate);';
    if (!response.ok() || !source.includes(scheduledFrame)) {
      report.errors.push('Could not attach the fixed-step replay to the player module.');
      await route.abort();
      return;
    }
    const body = source.replaceAll(scheduledFrame, '') + `\n;(${installReplay})();\n`;
    await route.fulfill({ response, body });
  });
  await page.addInitScript(() => {
    localStorage.setItem('cajas-explorer-preferences-v2', JSON.stringify({
      walkFirstPerson: false, quality: 'auto', chase: true, sound: false, wildlife: false,
      streamSounds: false, workbenchPlants: false,
    }));
  });
  const response = await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  assert.ok(response?.ok(), 'The preview did not return a successful response.');
  await page.waitForFunction(() => window.cajasExplorer?.getState().ready ||
    document.getElementById('fatal-error')?.hidden === false, null, { timeout: 110000 });
  if (await page.locator('#fatal-error').isVisible()) throw new Error(await page.locator('#fatal-error').innerText());
  const start = await page.evaluate(() => window.cajasExplorer.getState());
  assert.equal(start.renderer, 'webgl', 'The grove silhouette comparison needs the WebGL renderer.');
  assert.equal(start.practice, 'polylepis');
  assert.equal(start.walkDistance, distance);
  report.setup = await page.evaluate(() => window.groveReplay.setup());

  async function checkpoint(name, compare = false) {
    const { state, pixels, image } = await page.evaluate(compare => window.groveReplay.capture(compare), compare);
    const file = `${name}.png`;
    await writeFile(join(out, file), Buffer.from(image, 'base64'));
    report.checkpoints.push({ name, file, state, pixels });
    assert.ok(state.hiker.visible && !state.firstPerson, `The hiker could not be compared at ${name}.`);
    if (pixels) assert.ok(pixels.total > 0 && pixels.visible <= pixels.total, `Invalid silhouette at ${name}.`);
    console.log(`${name} · ${state.station.toFixed(3)} m` + (pixels ? ` · ${(100 * pixels.hidden).toFixed(2)}% obscured` : ''));
    return state;
  }

  const step = count => page.evaluate(count => window.groveReplay.step(count), count);
  async function hold(key, run) {
    await page.keyboard.down(key);
    try { return await run(); }
    finally { await page.keyboard.up(key); }
  }
  async function walk(station) {
    const frames = await hold('w', () => page.evaluate(station => window.groveReplay.walkTo(station), station));
    report.walkFrames.push({ station, frames });
    await step(10);
  }
  async function turn(key, frames, settle) {
    await hold(key, () => step(frames));
    await step(settle);
  }

  const entry = await checkpoint('01-entry');
  assert.ok(Math.abs(entry.station - 600) < .05);
  await walk(612);
  await turn('ArrowRight', 15, 28);
  await checkpoint('02-612-look-right', true);
  await turn('ArrowLeft', 15, 12);
  await walk(632);
  await checkpoint('03-632-facing-trail');
  await step(6);
  await turn('ArrowRight', 30, 32);
  await checkpoint('04-632-look-right', true);
  await turn('ArrowLeft', 30, 16);
  await walk(648);
  await turn('ArrowLeft', 30, 35);
  await checkpoint('05-648-look-left', true);
  await turn('ArrowRight', 30, 8);
  await walk(652);
  const end = await checkpoint('06-652-along-trail');
  assert.ok(end.station > 651.8 && end.station < 652.25 && end.offset < .05, 'Replay ended off its expected station.');
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.failure = error.message;
  throw error;
} finally {
  await writeFile(join(out, 'trace.json'), JSON.stringify(report, null, 2) + '\n');
  await browser?.close();
}
