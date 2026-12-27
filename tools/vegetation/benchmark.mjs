// Run against the actual player in an isolated browser. The module hook
// lives only in this Playwright page. It never changes an expedition save.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { paths, survey } from './routes.mjs';
import { settings, localGame, plan, order, sameView, scenePreferences, planting, roundTrip } from './plan.mjs';
import { combine } from './numbers.mjs';
import { transition } from './transition.mjs';
import { install } from './player.mjs';
import { watchGL, observeSource } from './counters.mjs';
import { audit } from './audit.mjs';
import { classify } from './group.mjs';
import { pressure } from './pressure.mjs';

const { values: v } = parseArgs({
  options: Object.fromEntries(
    [
      'url',
      'out',
      'routes',
      'mode',
      'quality',
      'seed',
      'frames',
      'hz',
      'legs',
      'plantScale',
      'repeat',
      'warm',
      'width',
      'height',
      'layers',
      'density',
      'policy',
      'title',
      'shot',
      'reference',
      'referencePolicy',
      'strategy',
    ]
      .map(name => [name, { type: 'string' }])
      .concat([
        ['help', { type: 'boolean', short: 'h' }],
        ['resume', { type: 'boolean' }],
        ['metrics-only', { type: 'boolean' }],
      ]),
  ),
});
if (v.help) {
  console.log(
    'Run the game locally with npm start. Then run node tools/vegetation/benchmark.mjs --out <folder>. See the vegetation benchmark guide for modes and measurement definitions.',
  );
  process.exit(0);
}
const config = settings(v),
  { mode } = config,
  jobs = plan(config),
  root = resolve(v.out ?? 'vegetation-run');
const builds = v.reference
  ? [
      {
        url: localGame(v.reference),
        out: join(root, 'reference'),
        config: { ...config, policy: v.referencePolicy ?? 'stock' },
      },
      { url: localGame(v.url), out: join(root, 'current'), config },
    ]
  : [{ url: localGame(v.url), out: root, config }];
const tracked = ['audit', 'probe', 'count'].includes(mode);
if (v['metrics-only']) assert.notEqual(mode, 'capture', 'Capture requires the recorded frames');
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE ? resolve(process.env.PLAYWRIGHT_MODULE) : 'playwright',
);
const browser = await chromium.launch({ channel: process.env.CAJAS_BROWSER_CHANNEL || undefined });
const started = new Date().toISOString();
const save = (out, id, data) => writeFile(join(out, id + '.json'), JSON.stringify(data, null, 1) + '\n');
async function open({ url, out, config }) {
  const policy = planting(config);
  const output = {
    version: 2,
    ...(mode === 'audit' && v['metrics-only'] ? { imagesSaved: false } : {}),
    start: started,
    browser: browser.version(),
    url: url.href,
    config,
    interleaved: !!v.reference,
    errors: [],
  };
  await mkdir(out, { recursive: true });
  const file = join(out, 'run.json');
  let prior;
  try {
    prior = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (prior) {
    assert.ok(v.resume, 'Use a fresh output folder or --resume with an identical pressure / count setup');
    for (const key of ['version', 'config', 'browser', 'url', 'interleaved'])
      assert.deepEqual(prior[key], output[key], 'Cannot resume with different ' + key);
    output.resumed = [...(prior.resumed ?? []), prior.start];
  }
  const page = await browser.newPage({
    viewport: { width: config.width, height: config.height },
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  });
  page.on('pageerror', e => {
    output.errors.push(e.stack);
    console.error(e.stack?.slice(0, 900));
  });
  page.on('console', m => {
    if (m.type() === 'error' || /INVALID_OPERATION|GL_INVALID|shader error|GL_OUT_OF_MEMORY/i.test(m.text())) {
      if (output.errors.length < 10) {
        output.errors.push(m.text());
        console.error(m.text().slice(0, 1050));
      }
    }
  });
  page.on('response', r => {
    if (r.status() >= 400) output.errors.push(r.status() + ' ' + r.url());
  });
  const prefs = {
    ...scenePreferences(config),
    walkFirstPerson: true,
    chase: false,
    wildlife: false,
    encounters: false,
    sound: false,
    wildlifeCalls: false,
    streamSounds: false,
    labels: false,
    groundStyle: 'aerial',
    atmosphere: 'daylight',
    workbenchPlants: false,
    viewDistance: 28000,
    forestDistance: 2000,
  };
  output.prefs = prefs;
  await page.addInitScript(
    ({ prefs, seed }) => {
      localStorage.setItem('cajas-explorer-preferences-v2', JSON.stringify(prefs));
      let s = seed;
      window.restartSequence = n => {
        s = n;
      };
      Math.random = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
    },
    { prefs, seed: config.seed },
  );
  if (tracked) await page.addInitScript(watchGL, mode === 'audit');
  await page.route(
    u => u.origin === url.origin && u.pathname.endsWith('/js/plant-geometry.js') && !u.search,
    r =>
      r.fulfill({
        contentType: 'text/javascript',
        body: `
   import {loadPlantGeometry as original} from './plant-geometry.js?original';
   const tasks=[];
   export function loadPlantGeometry(url){const p=original(url);tasks.push(p);return p}
   export async function finishPlantLoads(){await Promise.all(tasks.splice(0))}
 `,
      }),
  );
  if (tracked || mode === 'pressure')
    await page.route(
      u =>
        u.origin === url.origin &&
        /\/js\/(world|landscape-visibility|wild-flora|shore-reeds|vegetation\/ground|vegetation\/cells)\.js$/.test(
          u.pathname,
        ),
      async r => {
        const response = await r.fetch();
        await r.fulfill({ response, body: observeSource(r.request().url(), await response.text(), tracked) });
      },
    );
  await page.route('**/js/app.js', async r => {
    const response = await r.fetch();
    let text = await response.text();
    const replace = (needle, value) => {
      assert.ok(text.includes(needle), needle);
      text = text.replaceAll(needle, value);
    };
    replace('requestAnimationFrame(animate);', '');
    replace(
      'if(watch || overlay || fieldCamera.active || expedition.inBook){resetWalkMotion(pilot);',
      'if(window.__markPose){Object.assign(pilot,window.__markPose);}else if(watch || overlay || fieldCamera.active || expedition.inBook){resetWalkMotion(pilot);',
    );
    replace('adaptGraphics(averageFps,fpsAccum);', '');
    // Select the measured preset before the first frame can populate caches.
    const start = 'atmosphere(preferences.atmosphere);setQuality(preferences.quality);';
    replace(start, 'world.vegetation?.apply(' + JSON.stringify(policy) + ');' + start);
    // Keep the player camera, projection, culling and shutter in agreement.
    replace('updateCamera(movementDt);', 'updateCamera(movementDt);window.__setPose?.();');
    text +=
      '\n;(' +
      install.toString() +
      ')(' +
      audit.toString() +
      ',' +
      pressure.toString() +
      ',' +
      classify.toString() +
      ',' +
      transition.toString() +
      ');\n';
    await r.fulfill({ response, body: text });
  });
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(
    () => window.cajasExplorer?.getState().ready || document.getElementById('fatal-error')?.hidden === false,
    null,
    { timeout: 180000 },
  );
  if (await page.locator('#fatal-error').isVisible()) throw Error(await page.locator('#fatal-error').innerText());
  output.device = await page.evaluate(c => plots.setup(c), {
    ...config,
    repeat: v.reference ? 1 : config.repeat,
    planting: policy,
    positions: roundTrip(config),
  });
  if (prior)
    for (const k of ['resolution', 'samples', 'gpu', 'gl', 'timer', 'dpr'])
      assert.deepEqual(prior.device[k], output.device[k], 'Cannot resume across devices');
  await save(out, 'run', output);
  console.log(
    output.browser,
    output.device.gpu,
    'GPU timer',
    output.device.timer,
    'resolution',
    output.device.resolution.join('x'),
    config.policy,
  );
  if (mode === 'capture')
    await page.exposeFunction('takeFrame', async (id, n, base64) =>
      writeFile(join(out, id + '-' + String(n).padStart(5, '0') + '.jpg'), Buffer.from(base64, 'base64')),
    );
  return { out, page, output };
}

async function saved({ out }, { key, id, density, layer }) {
  try {
    const item = JSON.parse(await readFile(join(out, key + '.json'), 'utf8'));
    if (item.id !== id || item.layer !== layer || item.density !== density) return false;
    return mode === 'count'
      ? !!item.audit?.total
      : item.runs.length === config.repeat && item.runs.every(r => r.samples.length === config.frames);
  } catch {
    return false;
  }
}
async function write({ out, base, output }, { key, id, density, layer }, sample) {
  if (output.errors.length) throw Error(output.errors[0]);
  if (sample.image) {
    const ext = mode === 'pressure' ? 'jpg' : 'png';
    if (!v['metrics-only']) await writeFile(join(out, key + '.' + ext), Buffer.from(sample.image, 'base64'));
    delete sample.image;
  }
  if (sample.ids) {
    if (!v['metrics-only']) await writeFile(join(out, id + '-ids.png'), Buffer.from(sample.ids, 'base64'));
    delete sample.ids;
  }
  await save(out, key, { id, p: base, layer, density, ...sample });
  console.log(key, output.config.policy, sample.result);
}
const players = [];
try {
  for (const build of builds) players.push(await open(build));
  let priorRoute = '';
  for (const [index, job] of jobs.entries()) {
    const { key, id, layer, density } = job;
    if (v.resume && (await Promise.all(players.map(player => saved(player, job)))).every(Boolean)) {
      console.log('saved', key);
      continue;
    }
    if (priorRoute !== id) {
      for (const player of players) {
        if (v.reference) await player.page.bringToFront();
        player.base = await player.page.evaluate(
          ([id, path]) => plots.prepare(id, path),
          [id, paths[id] ?? survey[id]],
        );
      }
      priorRoute = id;
    }
    const parts = players.map(() => []);
    for (let i = 0; i < (v.reference ? config.repeat : 1); i++) {
      for (const [place, slot] of (v.reference ? order(index, i) : [0]).entries()) {
        const { page } = players[slot];
        if (v.reference) await page.bringToFront();
        const start = new Date().toISOString();
        const sample = await page.evaluate(([layer, density]) => plots.run(layer, density), [layer, density]);
        if (v.reference) Object.assign(sample.runs[0], { start, place });
        parts[slot].push(sample);
      }
      if (v.reference) sameView(parts[0][i].snapshot.pose, parts[1][i].snapshot.pose, id);
    }
    for (const [slot, player] of players.entries()) await write(player, job, combine(parts[slot]));
  }
  for (const p of players) p.output.end = new Date().toISOString();
} finally {
  try {
    for (const p of players) await save(p.out, 'run', p.output);
  } finally {
    await browser.close();
  }
}
