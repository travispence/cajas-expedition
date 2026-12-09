#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const { mkdir, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { parseArgs } = require('node:util');

const { values } = parseArgs({
  options: {
    url: { type: 'string' },
    out: { type: 'string' },
    fixture: { type: 'string', default: 'none' },
    stop: { type: 'string', default: 'complete' },
    renderer: { type: 'string', default: 'auto' },
    headed: { type: 'boolean' },
    'trace-only': { type: 'boolean' },
    help: { type: 'boolean' },
  },
});
if (values.help) {
  console.log([
    'node tools/replay-expedition.cjs [--url URL] [--out FOLDER]',
    '  [--fixture none|photo|lookout] [--stop photo|lookout|complete]',
    '  [--renderer auto|canvas] [--headed] [--trace-only]',
    'Default: http://127.0.0.1:8794/experiments/flight/ in a fresh browser.',
    'Set CAJAS_URL or CAJAS_PORT, CAJAS_CAPTURE_DIR, and optionally PLAYWRIGHT_MODULE.',
    'Set CAJAS_BROWSER_CHANNEL=chrome to use a system Chrome.',
    'Fixtures seed named journal checkpoints for reruns and skip all prior objectives.',
  ].join('\n'));
  process.exit(0);
}
assert.ok(['none', 'photo', 'lookout'].includes(values.fixture), 'Invalid fixture');
assert.ok(['photo', 'lookout', 'complete'].includes(values.stop), 'Invalid stopping point');
assert.ok(['auto', 'canvas'].includes(values.renderer), 'Invalid renderer');
assert.ok(values.fixture !== 'lookout' || values.stop === 'complete', 'Use the lookout fixture for full ending checks');

const baseUrl = new URL(values.url ?? process.env.CAJAS_URL
  ?? `http://127.0.0.1:${process.env.CAJAS_PORT ?? '8794'}/experiments/flight/`);
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(baseUrl.hostname), 'Use a local preview URL');
const out = path.resolve(values.out ?? process.env.CAJAS_CAPTURE_DIR
  ?? path.join(os.tmpdir(), `cajas-guided-capture-${new Date().toISOString().replaceAll(/[:.]/g, '-')}`));
let chromium;
try {
  ({ chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'));
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  throw new Error('Install Playwright separately or set PLAYWRIGHT_MODULE to its path.', { cause: error });
}

const markers = {
  ridge: { x: 4610, z: -3430, radius: 160 },
  lookout: { x: 6200, z: -3060, y: 988.2177734375, radius: 170 },
};
const hikeEnd = { x: 3460.1718555901753, y: 885.8076309169556, z: -3042.298249742677, heading: .78, pitch: .0, mode: 'walk' };
const expectedEvening = '2026-06-16T01:30:00.000Z';
const stages = ['toreadora', 'unidas', 'photo', 'ridge', 'lookout', 'sky'];
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const distance3D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const signedDegrees = value => ((value % 360) + 540) % 360 - 180;
const directionTo = (from, target) => Math.atan2(target.x - from.x, from.z - target.z) * 180 / Math.PI;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function savedFixture() {
  if (values.fixture === 'none') return null;
  const count = values.fixture === 'photo' ? 2 : 5;
  const timestamp = '2026-06-15T21:00:00.000Z';
  const completed = stages.slice(0, count);
  const journal = completed.map(id => id !== 'photo' ? { id, timestamp } : {
    id, timestamp, fileName: 'fixture-unidas.png', subject: 'unidas',
    location: { x: hikeEnd.x, z: hikeEnd.z }, sceneTime: timestamp, atmosphere: 'daylight',
  });
  const pose = values.fixture === 'photo' ? hikeEnd : {
    x: 6032, y: markers.lookout.y + 130, z: -3060, heading: Math.PI / 2, pitch: 0, mode: 'flight',
  };
  return { schemaVersion: 1, expeditionId: 'toreadora-unidas', expeditionVersion: 1, completed, journal, pose };
}

async function run() {
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch({
    channel: process.env.CAJAS_BROWSER_CHANNEL || undefined,
    headless: !values.headed,
    args: values.renderer === 'canvas' ? ['--disable-webgl'] : [],
  });
  const context = await browser.newContext({
    viewport: { width: 1200, height: 780 },
    deviceScaleFactor: 1,
    timezoneId: 'America/Guayaquil',
    reducedMotion: 'no-preference',
  });
  const report = {
    url: baseUrl.href, fixture: values.fixture, stop: values.stop, started: new Date().toISOString(),
    settings: {
      walkPace: 12, speed: 76, quality: 'low', viewDistance: 10000, forestDistance: 750,
      vegetation: true, wildlife: false, sound: false, wildlifeCalls: false, streamSounds: false,
      walkFirstPerson: false, walkDistance: 6, groundStyle: 'illustrated', chase: true,
    },
    checkpoints: [], console: [], requestFailures: [], screenshots: [], traceDocuments: [],
  };
  let issue, last, step = 'launching browser';
  let savedTraceOnReload = false;
  const fixture = savedFixture();
  await context.addInitScript(({ preferences, seed }) => {
    if (location.origin === 'null') return;
    const setup = 'cajas-director-checkpoint-setup';
    if (!sessionStorage.getItem(setup)) {
      localStorage.setItem('cajas-explorer-preferences-v2', JSON.stringify(preferences));
      if (seed) localStorage.setItem('cajas-expedition', JSON.stringify(seed));
      sessionStorage.setItem(setup, 'true');
    }
    const probe = { label: 'initial page', frames: [] };
    window.__cajasDirectorProbe = probe;
    function readFrame(t) {
      const explorer = window.cajasExplorer;
      if (explorer) {
        const p = explorer.getState(), exp = explorer.getExpedition();
        probe.frames.push({
          t: Math.round(t * 10) / 10, label: probe.label,
          x: p.x, y: p.y, z: p.z, heading: p.heading, mode: p.mode, clearance: p.clearance,
          motion: p.motion, cruising: p.cruising, following: exp.following, stage: exp.next,
          evening: exp.evening, phase: typeof p.handoff === 'string' ? p.handoff : p.handoff?.phase ?? p.handoffPhase ?? p.condorHandoff?.phase ?? null,
        });
      }
      requestAnimationFrame(readFrame);
    }
    requestAnimationFrame(readFrame);
  }, { preferences: report.settings, seed: fixture });

  const page = await context.newPage();
  const fail = message => { issue ??= new Error(message); };
  page.on('pageerror', error => fail(`Page exception during ${step}: ${error.message}`));
  page.on('console', message => {
    const type = message.type(), text = message.text();
    if (['warning', 'error'].includes(type)) report.console.push({ step, type, text });
    if (/Cajas explorer failed to start|World could not start|SyntaxError|Uncaught/.test(text)) fail(`${step}: ${text}`);
  });
  const coreRequest = request => {
    const url = new URL(request.url());
    return url.origin === baseUrl.origin && (
      ['document', 'script', 'stylesheet'].includes(request.resourceType())
      || /\/(terrain\.(json|bin)|routes\.json|shorelines\.json|shore-bank-grades\.json|lake-surface\.bin|stars\.(json|bin)|night-sky\.webp|sites\.json|zones\.bin)$/.test(url.pathname)
    );
  };
  page.on('response', response => {
    if (response.status() < 400) return;
    const message = `HTTP ${response.status()} ${response.url()}`;
    report.requestFailures.push({ step, message, fatal: coreRequest(response.request()) });
    if (coreRequest(response.request())) fail(message);
  });
  page.on('requestfailed', request => {
    const message = `${request.failure()?.errorText} ${request.url()}`;
    const fatal = coreRequest(request) && !message.includes('ERR_ABORTED');
    report.requestFailures.push({ step, message, fatal });
    if (fatal) fail(message);
  });

  async function snapshot() {
    if (issue) throw issue;
    last = await page.evaluate(() => {
      const el = id => document.getElementById(id);
      const copy = id => el(id)?.hidden ? '' : el(id)?.textContent?.trim() || '';
      const explorer = window.cajasExplorer;
      return {
        fatal: copy('fatal-error'), toast: copy('toast'), action: copy('journey-action'),
        objective: copy('journey-title'), hint: copy('journey-hint'), distance: copy('journey-distance'),
        book: !!el('journey-book')?.open, bookTitle: copy('book-title'),
        photoStatus: copy('photo-status'), photoError: !!el('photo-status')?.hasAttribute('data-error'),
        state: explorer?.getState(),
        exp: explorer?.getExpedition(),
        sky: explorer?.getSky(),
      };
    });
    if (last.fatal) throw new Error(last.fatal);
    if (issue) throw issue;
    return last;
  }

  async function waitFor(description, done, timeout = 45000, stopEarly) {
    const until = Date.now() + timeout;
    while (Date.now() <= until) {
      const read = await snapshot();
      const rejection = stopEarly?.(read);
      if (rejection) throw new Error(`${description} failed: ${typeof rejection === 'string' ? rejection : read.toast || read.photoStatus || read.hint}`);
      if (done(read)) return read;
      await sleep(175);
    }
    throw new Error(`Timed out waiting for ${description}`);
  }
  async function label(next) {
    step = next;
    console.log(next);
    await page.evaluate(value => { if (window.__cajasDirectorProbe) window.__cajasDirectorProbe.label = value; }, next);
  }
  async function checkpoint(name, filename) {
    const read = await snapshot();
    report.checkpoints.push({ name, ...read });
    if (filename && !values['trace-only']) {
      await page.screenshot({ path: path.join(out, filename), timeout: 25000 });
      report.screenshots.push(filename);
    }
    console.log(name, JSON.stringify({
      stage: read.exp?.next, mode: read.state?.mode, renderer: read.state?.renderer,
      x: Math.round(read.state?.x ?? 0), y: Math.round(read.state?.y ?? 0), z: Math.round(read.state?.z ?? 0),
      action: read.action,
    }));
    return read;
  }
  async function objective(expected) {
    const read = await snapshot();
    assert.match(read.action, expected, `Unexpected objective action at ${step}`);
    await page.locator('#journey-action').click({ timeout: 15000 });
  }
  const isRejected = read => /^No (safe|dry|clear|room)|^Too high|^Approach the|^Move closer|^Clear(?:er| a) (ground|path)/i.test(read.toast);
  const trace = () => page.evaluate(() => window.__cajasDirectorProbe?.frames || []);

  try {
    step = 'opening expedition';
    const response = await page.goto(baseUrl.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
    assert.ok(response?.ok(), `Could not open ${baseUrl.href}`);
    await waitFor('ready world and expedition book', read => read.state?.ready && read.book, 135000);
    await checkpoint('Opening journal', '01-opening-journal.png');

    if (fixture) {
      await label(`Restoring the ${values.fixture} debug fixture`);
      await page.locator('#book-continue').click();
      await waitFor('saved checkpoint', read => read.exp?.active && read.exp.next === (values.fixture === 'photo' ? 'photo' : 'sky'));
    } else {
      await label('Starting a fresh expedition at Toreadora');
      await page.locator('#book-start').click();
      const start = await waitFor('Toreadora trailhead', read => read.exp?.active && read.exp.next === 'toreadora' && read.state.mode === 'walk');
      assert.equal(start.state.walkPace, 12);
      await checkpoint('Toreadora trailhead', '02-toreadora-trailhead.png');

      await label('Following the complete hike with Shift held');
      await page.keyboard.down('Shift');
      try {
        await objective(/Follow trail/i);
        await waitFor('whole Toreadora to Unidas hike', read => read.exp?.next === 'photo', 125000,
          read => /trail is obstructed|walk around the obstacle|return to the marked trail/i.test(read.toast));
      } finally {
        await page.keyboard.up('Shift');
      }
      const frames = (await trace()).filter(frame => frame.label.includes('complete hike'));
      assert.ok(frames.some(frame => frame.stage === 'unidas'), 'The intermediate Unidas objective never appeared');
      assert.ok(frames.some(frame => frame.following && frame.mode === 'walk'), 'The follow action never drove the hike');
      const travel = frames.slice(1).reduce((sum, frame, index) => sum + distance(frames[index], frame), 0);
      assert.ok(travel >= 945 && travel <= 1060, `The walk covered ${travel.toFixed(1)} m, expected the full 1 km route`);
      report.hike = { metres: travel, frames: frames.length, pace: 12, shiftHeld: true };
      await checkpoint('Unidas overlook', '03-unidas-overlook.png');
    }

    if (values.fixture !== 'lookout') {
      await label('Taking the required Unidas photograph');
      await objective(/Open field camera/i);
      await waitFor('Unidas camera view', read => read.exp?.photoOpen, 15000);
      assert.match(await page.locator('#camera-subject').innerText(), /Unidas/i);
      await checkpoint('Framed Unidas photograph', '04-unidas-viewfinder.png');
      await page.locator('#photo-shutter').click({ timeout: 15000 });
      await waitFor('saved Unidas photo and ridge objective', read => read.exp?.next === 'ridge', 35000,
        read => read.photoError && read.photoStatus);
      let read = await snapshot();
      const photo = read.exp.journal.find(entry => entry.id === 'photo');
      assert.equal(photo?.subject, 'unidas');
      assert.match(photo.fileName, /\.(png|webp)$/i);
      if (read.exp.photoOpen) await page.locator('#photo-back').click();
      await checkpoint('Photograph recorded');
      if (values.stop === 'photo') return;

      await label('Launching and crossing Condor ridge');
      const launchFrom = await snapshot();
      await objective(/Take flight|Fly toward ridge/i);
      read = await waitFor('condor airborne', candidate => candidate.state?.mode === 'flight' && candidate.state.cruising, 24000, isRejected);
      const launchFrames = (await trace()).filter(frame => frame.label.includes('crossing Condor ridge'));
      const launchJump = launchFrames.slice(1).reduce((max, frame, index) => Math.max(max, distance3D(launchFrames[index], frame)), 0);
      assert.ok(launchJump < 12, `Takeoff discontinuity of ${launchJump.toFixed(1)} m`);
      report.launch = { largestFrameStep: launchJump, start: launchFrom.state, airborne: read.state };

      // A slope may require a safe initial launch heading. Once airborne,
      // the ordinary objective button returns the pilot to the marker bearing.
      if (read.exp.next === 'ridge' && Math.abs(signedDegrees(read.state.heading - directionTo(read.state, markers.ridge))) > 8) {
        await objective(/Fly toward ridge|Aim.*ridge/i);
      }
      await checkpoint('Airborne after takeoff', '05-condor-in-flight.png');
      await waitFor('ridge marker crossed', candidate => candidate.exp?.next === 'lookout', 115000, isRejected);
      const ridge = (await trace()).find(frame => frame.label.includes('crossing Condor ridge') && frame.stage === 'lookout');
      assert.ok(ridge && distance(ridge, markers.ridge) <= markers.ridge.radius + 25, 'Ridge advanced outside its geographic gate');
      await checkpoint('Condor ridge crossed');

      await label('Crossing the eastern lookout marker');
      await objective(/Fly toward lookout|Aim.*lookout/i);
      const gate = await waitFor('eastern lookout crossed', candidate => candidate.exp?.next === 'sky', 125000, isRejected);
      assert.ok(distance(gate.state, markers.lookout) <= markers.lookout.radius + 25, 'Lookout advanced outside its geographic gate');
      assert.equal(gate.state.mode, 'flight');
      await checkpoint('Eastern lookout crossed', '06-lookout-gate.png');
      if (values.stop === 'lookout') return;
    }

    await label('Descending to the real eastern lookout terrace');
    const approach = await snapshot();
    assert.equal(approach.state.mode, 'flight', 'Expected to approach the lookout in the condor');
    assert.equal(approach.exp.evening, false);
    await objective(/^Land\b/i);
    await waitFor('continuous flight below the gate', read => read.state?.mode === 'flight'
      && distance3D(approach.state, read.state) >= 5 && !read.exp.evening, 26000,
    read => (read.exp?.evening || read.state?.mode === 'walk') ? 'Evening or walking began before a physical flight descent' : isRejected(read));
    await checkpoint('Geographic descent underway', '07-lookout-descent.png');

    const evening = await waitFor('walking at the evening lookout', read => read.state?.mode === 'walk' && read.exp?.evening
      && read.sky?.active && read.sky?.figure === 'yacana', 75000, isRejected);
    assert.equal(evening.sky.time, expectedEvening, 'Wrong mainland Ecuador observation time');
    assert.ok(distance(evening.state, markers.lookout) <= 77, 'Evening began away from the eastern lookout');
    assert.ok(Math.abs(evening.state.clearance - 1.85) < .12, 'Evening did not start at walking height');
    assert.ok(distance3D(approach.state, evening.state) >= 15, 'The full landing did not move to the lookout terrace');
    const landedFrames = (await trace()).filter(frame => frame.label.includes('real eastern lookout terrace'));
    const maxStep = landedFrames.slice(1).reduce((max, frame, index) => Math.max(max, distance3D(landedFrames[index], frame)), 0);
    assert.ok(landedFrames.length >= 20 && landedFrames.at(-1).t - landedFrames[0].t > 1600, 'The landing skipped its physical approach');
    assert.ok(maxStep < 12, `Landing discontinuity of ${maxStep.toFixed(1)} m`);
    if (values.fixture === 'lookout') assert.ok(approach.state.y - evening.state.y >= 100, 'The high fixture did not descend at least 100 m');
    report.landing = {
      start: approach.state, finish: evening.state, largestFrameStep: maxStep,
      frames: landedFrames.length, durationMs: landedFrames.at(-1).t - landedFrames[0].t,
      phases: [...new Set(landedFrames.map(frame => frame.phase).filter(Boolean))],
      heightLost: approach.state.y - evening.state.y, lookoutDistance: distance(evening.state, markers.lookout),
    };

    await label('Observing and recording Yacana');
    const yacana = await waitFor('Yacana framed and recordable', read => /^Record Yacana/i.test(read.action) && read.sky?.atlas, 35000);
    assert.equal(yacana.sky.looking, true);
    assert.ok(yacana.sky.sunAltitude < -12);
    await checkpoint('Yacana at the local evening time', '08-yacana-evening.png');
    await objective(/^Record Yacana/i);
    const completed = await waitFor('completed expedition journal', read => read.book && read.exp?.next === null, 20000);
    assert.deepEqual(completed.exp.completed, stages);
    const entry = completed.exp.journal.find(item => item.id === 'sky');
    assert.equal(entry?.figure, 'yacana');
    assert.equal(entry?.sceneTime, expectedEvening);
    const entriesBefore = await page.locator('#book-entries li').allTextContents();
    assert.equal(entriesBefore.length, 6);
    await checkpoint('Completed expedition before reload', '09-journal-complete.png');

    await label('Reloading the same browser journal');
    report.traceDocuments.push({ label: 'expedition', frames: await trace() });
    savedTraceOnReload = true;
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
    const reloaded = await waitFor('reloaded completed journal', read => read.book && read.state?.ready
      && read.exp?.next === null && /Expedition complete/i.test(read.bookTitle), 135000);
    assert.deepEqual(reloaded.exp.completed, stages);
    assert.deepEqual(reloaded.exp.journal, completed.exp.journal);
    assert.deepEqual(await page.locator('#book-entries li').allTextContents(), entriesBefore);
    await checkpoint('Completed journal reloaded', '10-journal-reloaded.png');
  } catch (error) {
    report.failure = { step, message: error.message, last };
    if (!page.isClosed() && !values['trace-only']) {
      await page.screenshot({ path: path.join(out, 'failure.png'), timeout: 5000 }).catch(() => {});
    }
    throw error;
  } finally {
    if (!page.isClosed()) {
      report.traceDocuments.push({
        label: savedTraceOnReload ? 'reload' : 'expedition',
        frames: await trace().catch(() => []),
      });
    }
    report.finished = new Date().toISOString();
    await writeFile(path.join(out, 'trace.json'), JSON.stringify(report, null, 2) + '\n');
    await browser.close().catch(() => {});
    console.log(`Evidence: ${out}`);
  }
}

run().catch(error => {
  console.error(error.stack);
  process.exitCode = 1;
});
