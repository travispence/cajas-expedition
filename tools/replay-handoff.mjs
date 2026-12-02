import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  url: { type: 'string' },
  out: { type: 'string' },
  'trail-return': { type: 'boolean' },
  'trace-only': { type: 'boolean' },
  canvas: { type: 'boolean' },
  'reduced-motion': { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
} });

if (values.help) {
  console.log(`Usage: node tools/replay-handoff.mjs [--url URL] [--out DIRECTORY] [--canvas] [--reduced-motion] [--trail-return] [--trace-only]

Replay the eastern lookout landing, field camera, walking and relaunch on a running Cajas Expedition preview.
With --trail-return, take off on Ruta 1 and land again near the original dry meadow.
Use --trace-only to record checkpoints and the trajectory without taking screenshots.
URL defaults to http://127.0.0.1:8794/experiments/flight/. Output defaults to a new system temporary directory.
Use an installed Playwright package, or set PLAYWRIGHT_MODULE to its path.
To use a system browser, set CAJAS_BROWSER_CHANNEL (for example, chrome).`);
  process.exit(0);
}

const practice = values['trail-return'] ? 'flat-launch' : 'eastern-lookout-landing';
const url = new URL(values.url ?? 'http://127.0.0.1:8794/experiments/flight/');
assert.ok(['http:', 'https:'].includes(url.protocol), 'The replay needs an HTTP preview URL.');
url.searchParams.set('practice', practice);

const require = createRequire(import.meta.url);
const modulePath = process.env.PLAYWRIGHT_MODULE;
let chromium;
try {
  ({ chromium } = require(modulePath ? resolve(modulePath) : 'playwright'));
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  throw new Error('Use an installed Playwright package or set PLAYWRIGHT_MODULE to its path.', { cause: error });
}

const out = values.out ? resolve(values.out) : await mkdtemp(join(tmpdir(), 'cajas-handoff-'));
await mkdir(out, { recursive: true });
console.log('Capturing to ' + out);

const report = {
  url: url.href, canvas: Boolean(values.canvas), reducedMotion: Boolean(values['reduced-motion']),
  checkpoints: [], path: [], errors: [],
};
const xzDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const distance = (a, b) => Math.hypot(xzDistance(a, b), a.y - b.y);
let browser, page;

try {
  browser = await chromium.launch({
    channel: process.env.CAJAS_BROWSER_CHANNEL || undefined,
    args: values.canvas ? ['--disable-webgl'] : [],
  });
  page = await browser.newPage({
    viewport: { width: 1200, height: 780 },
    reducedMotion: values['reduced-motion'] ? 'reduce' : 'no-preference',
  });
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('crash', () => report.errors.push('The browser page crashed.'));

  await page.addInitScript(() => {
    const preferences = { walkFirstPerson: false, chase: true, quality: 'low', wildlife: false, sound: false };
    localStorage.setItem('cajas-explorer-preferences-v2', JSON.stringify(preferences));
    const path = [];
    function read() {
      const fatal = document.getElementById('fatal-error');
      if (fatal && !fatal.hidden) return { fatal: fatal.innerText };
      const app = window.cajasExplorer;
      if (!app) return null;
      const { ready, practice, renderer, mode, handoff, cruising, x, y, z, heading, clearance } = app.getState();
      const toast = document.getElementById('toast');
      return {
        t: Math.round(performance.now()), ready, practice, renderer, mode, handoff, cruising, x, y, z, heading, clearance,
        photoOpen: app.getExpedition().photoOpen,
        notice: toast?.hidden ? '' : toast?.textContent,
      };
    }
    function sample(t) {
      if (t - (path.at(-1)?.t ?? 0) >= 45) {
        const frame = read();
        if (frame?.ready) path.push(frame);
      }
      requestAnimationFrame(sample);
    }
    window.handoffReplay = { read, path };
    requestAnimationFrame(sample);
  });

  async function read() {
    assert.equal(report.errors.length, 0, report.errors.join('\n'));
    const state = await page.evaluate(() => window.handoffReplay?.read() ?? null);
    if (state?.fatal) throw new Error(state.fatal);
    return state;
  }

  async function until(label, matches, timeout = 30000) {
    const deadline = performance.now() + timeout;
    let state;
    do {
      state = await read();
      if (state && matches(state)) return state;
      await delay(50);
    } while (performance.now() < deadline);
    throw new Error(`${label} timed out. Last state: ${JSON.stringify(state)}`);
  }

  async function capture(name) {
    const file = String(report.checkpoints.length + 1).padStart(2, '0') + '-' + name + '.png';
    if (!values['trace-only']) await page.screenshot({ path: join(out, file) });
    const state = await read();
    report.checkpoints.push({ name, file: values['trace-only'] ? null : file, state });
    console.log(name);
    return state;
  }

  const response = await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  assert.ok(response?.ok(), 'The preview did not return a successful response.');
  const start = await until('Loading the practice site', state => state.ready, 90000);
  assert.equal(start.practice, practice);
  if (values.canvas) assert.equal(start.renderer, 'software');
  const walkButton = page.locator('#mode-walk');
  const flightButton = page.locator('#fly-button');
  let approachStart = start;
  if (values['trail-return']) {
    assert.equal(start.mode, 'walk');
    await capture('ruta-1-launch-site');
    await page.locator('#mode-flight').click();
    await page.waitForFunction(() => window.handoffReplay.read()?.x >= 3417);
    approachStart = await read();
    await page.keyboard.press('t');
  } else {
    assert.equal(start.mode, 'flight');
    await capture('lookout-approach-start');
    await walkButton.click();
  }
  await until('Starting the landing approach', state => ['guide', 'approach'].includes(state.handoff?.phase));
  await flightButton.click();
  const paused = await until('Pausing the approach', state => state.handoff?.paused);
  await delay(350);
  const frozen = await capture('approach-frozen');
  assert.equal(frozen.handoff.progress, paused.handoff.progress);
  assert.ok(distance(frozen, paused) < .001, 'The paused approach moved.');

  await flightButton.click();
  await until('Resuming the approach', state => !state.handoff?.paused && distance(state, paused) > .25);
  await capture('approach-resumed');
  await until('Perching and folding the wings', state => state.handoff?.pose === 'perched');
  const perched = await capture('perched');
  assert.ok(xzDistance(approachStart, perched) > 5, 'The landing skipped the physical approach.');

  await page.locator('#photo-open').click();
  await until('Opening the field camera', state => state.photoOpen);
  await capture('perched-field-camera');
  await page.locator('#photo-back').click();
  await until('Returning to the perch', state => !state.photoOpen && state.handoff?.phase === 'perched');
  const returned = await capture('returned-to-perch');
  assert.ok(distance(returned, perched) < .001, 'The field camera moved the perched condor.');

  await walkButton.click();
  await until('Settling onto walking footing', state => state.mode === 'walk' && !state.handoff?.phase);
  const onFoot = await capture('same-location-on-foot');
  assert.ok(xzDistance(onFoot, perched) < .05, 'Walking handoff jumped horizontally.');
  assert.ok(Math.abs(onFoot.clearance - 1.85) < .12, 'Walking handoff did not reach walking height.');

  await page.keyboard.down('w');
  try {
    await until('Walking forward', state => xzDistance(state, onFoot) > .75, 8000);
  } finally {
    await page.keyboard.up('w');
  }
  await capture('walking');

  await page.locator('#mode-flight').click();
  await until('Unfolding for takeoff', state => state.handoff?.phase === 'unfold');
  await capture('relaunch-unfold');
  await until('Returning to flight', state => state.mode === 'flight' && state.cruising && !state.handoff?.phase);
  const airborne = await capture('cruising-again');
  assert.ok(airborne.clearance >= 3, 'Relaunch did not reach flight clearance.');
  assert.equal(report.errors.length, 0, report.errors.join('\n'));
  report.metrics = {
    frozenDistance: distance(frozen, paused),
    landingRequest: { x: approachStart.x, y: approachStart.y, z: approachStart.z },
    approachDistance: xzDistance(perched, approachStart),
    walkHandoffDistance: xzDistance(onFoot, perched),
    relaunchClearance: airborne.clearance,
  };
} catch (error) {
  report.failure = error.message;
  if (page && !page.isClosed() && !values['trace-only']) {
    await page.screenshot({ path: join(out, 'failure.png'), timeout: 5000 }).catch(() => {});
  }
  throw error;
} finally {
  if (page && !page.isClosed()) {
    report.path = await page.evaluate(() => window.handoffReplay?.path ?? []).catch(() => []);
  }
  await writeFile(join(out, 'trace.json'), JSON.stringify(report, null, 2) + '\n');
  await browser?.close();
}
