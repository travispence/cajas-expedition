import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:8794/experiments/flight/' },
  out: { type: 'string' }, help: { type: 'boolean' },
} });
if (values.help) {
  console.log('node tools/replay-shore-return.mjs --out DIRECTORY [--url PLAYER_URL]\nResume in flight over Unidas, land, walk, reload and compare the actual reed roots.');
  process.exit(0);
}
assert.ok(values.out, 'Choose an evidence directory with --out.');
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out = resolve(values.out);
await mkdir(out, { recursive: true });

const start = { mode:'flight', x:3599.602225211328, y:877, z:-3152.0154286469246, heading:Math.PI*5/12, pitch:-.29 };
const anchor = { x:3628.5810133928408, z:-3159.7800965655165 };
const browser = await chromium.launch({ channel: process.env.CAJAS_BROWSER_CHANNEL || undefined });
try {
  const page = await browser.newPage({ viewport:{ width:1120, height:720 } });
  // Seed one legal Free Explore checkpoint in an isolated browser. The game owns
  // the descent, dismount, walking, saving and restoring after this first visit.
  await page.addInitScript(pose => {
    if (!sessionStorage.getItem('replay-started')) {
      localStorage.setItem('cajas-free-roam', JSON.stringify({ version:1, pose }));
      localStorage.setItem('cajas-explorer-preferences-v2', JSON.stringify({ walkFirstPerson:true, chase:false, atmosphere:'daylight', groundStyle:'illustrated', wildlife:true }));
      sessionStorage.setItem('replay-started','yes');
    }
  }, start);
  await page.route('**/js/app.js', async route => {
    const response = await route.fetch();
    // Read-only probe. Both renderers consume these same clump positions.
    const inspect = (x,z) => {
      const patch = world.shoreHabitat.patchesNear(x,z,1).find(p=>Math.hypot(p.x-x,p.z-z)<.01);
      if (!patch) throw Error('Expected the Unidas shore patch at the fixed point.');
      const { mode,x:px,y:py,z:pz,heading,pitch } = pilot;
      return { pilot:{mode,x:px,y:py,z:pz,heading,pitch}, phase:travel.phase, distance:Math.hypot(px-x,pz-z),
        patch:{ seed:patch.seed, x:patch.x,z:patch.z,density:patch.density,roots:world.shoreReedSites(patch).map(p=>[p.x,p.y,p.z]) } };
    };
    await route.fulfill({ response, body:await response.text()+'\nwindow.inspectUnidasShore = '+inspect.toString()+';\n' });
  });
  const resume = async () => {
    await page.waitForFunction(() => window.cajasExplorer?.getState().ready);
    await page.getByRole('button',{ name:'Resume Free Explore' }).click();
    await page.waitForFunction(() => !document.getElementById('journey-book').open);
  };
  const visits = [];
  async function capture(label) {
    const frame = await page.evaluate(({x,z})=>window.inspectUnidasShore(x,z), anchor);
    await page.screenshot({ path:join(out,label+'.png') });
    visits.push({label,...frame});
    return frame;
  }
  await page.goto(values.url);
  await resume();
  const air = await capture('01-flight');
  assert.equal(air.pilot.mode,'flight');
  await page.keyboard.press('t');
  await page.waitForFunction(()=>window.cajasExplorer.getState().handoff.phase==='perched',null,{timeout:45000});
  await capture('02-perched');
  await page.keyboard.press('t');
  await page.waitForFunction(()=>window.cajasExplorer.getState().mode==='walk' && !window.cajasExplorer.getState().handoff.phase);
  await page.keyboard.down('a');
  await page.waitForFunction(({x,z})=>{
    const s=window.cajasExplorer.getState();return Math.hypot(s.x-x,s.z-z)>1;
  },visits.at(-1).pilot,{timeout:5000});
  await page.keyboard.up('a');
  const foot = await capture('03-foot');
  assert.ok(foot.distance<10,'Hiker should be within sight of the same stand.');
  // pagehide flushes the ordinary save; the resumed journal reuses the game’s saved pose.
  await page.reload();
  await resume();
  const revisit = await capture('04-return');
  assert.equal(revisit.pilot.mode,'walk');
  assert.ok(Math.hypot(revisit.pilot.x-foot.pilot.x,revisit.pilot.z-foot.pilot.z)<.35);
  for(const frame of visits) assert.deepEqual(frame.patch,air.patch);
  const report={lake:'Unidas',start,anchor,visits};
  await writeFile(join(out,'return.json'),JSON.stringify(report,null,2)+'\n');
  console.log('Verified the same '+air.patch.roots.length+' wet clump roots from flight, perch, foot and saved return.');
} finally {
  await browser.close();
}
