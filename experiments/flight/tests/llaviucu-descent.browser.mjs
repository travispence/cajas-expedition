// As in montane.browser.mjs, run against a local game with Chrome and Playwright.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const {chromium}=createRequire(import.meta.url)('playwright');
const port=process.env.CAJAS_PORT||process.env.SVG_WORKBENCH_PORT||8794;
const player=`http://127.0.0.1:${port}/experiments/flight/`;
let browser;
before(async()=>{browser=await chromium.launch({channel:'chrome'});});
after(async()=>browser?.close());

async function start(t,slug,options={}){
  const page=await browser.newPage({viewport:{width:1200,height:760},reducedMotion:'reduce',...options});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{if(response.status()>=400)errors.push(response.url());});
  page.setDefaultTimeout(60000);
  t.after(async()=>{await page.close();assert.deepEqual(errors,[]);});
  await page.goto(player+'?watch='+slug);
  await page.waitForFunction(()=>window.cajasExplorer?.getState().ready,null,{timeout:180000});
  return page;
}
const state=page=>page.evaluate(()=>window.cajasExplorer.getState());
const guide=page=>page.evaluate(()=>window.cajasExplorer.getDescent());
async function steer(page){
  await page.keyboard.down('d');
  try {
    await page.waitForFunction(()=>!window.cajasExplorer.getDescent()?.active);
  } finally { await page.keyboard.up('d'); }
}

test('walk, pause, take over and find the new shore in the main map and Places',async t=>{
  const page=await start(t,'llaviucu-descent');
  const initial=await state(page);
  assert.deepEqual(initial.coverage,[23200,19880]);
  assert.equal(initial.lakes,325);
  assert.equal(initial.mode,'walk');
  assert.equal((await guide(page)).stage,'Páramo');
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>window.cajasExplorer.getState().x>7460);
  await page.keyboard.press('Enter');
  assert.equal((await guide(page)).active,false);
  await page.locator('#valley-action').click();
  assert.equal((await guide(page)).active,true);
  await steer(page);
  assert.equal((await guide(page)).active,false);
  await page.locator('#tools-toggle').click();
  await page.locator('#places-toggle').click();
  const lake=page.locator('#places-list button').filter({has:page.locator('.place-name',{hasText:/^Llaviucu$/})});
  for(const name of ['Llaviucu','Llaviuco']){
    await page.locator('#places-search').fill(name);
    assert.ok(await lake.isVisible());
  }
  await lake.click();
  const shore=await state(page);
  assert.equal(await guide(page),null);
  assert.ok(Math.hypot(shore.x-11406.74,shore.z-4931.77)<.2);
  assert.ok(Math.abs(shore.clearance-1.85)<.1);
  await page.keyboard.press('b');
  await page.locator('[aria-controls=guide-nearby]').click();
  await page.locator('#guide-shore').click();
  await page.waitForFunction(()=>{
    const birds=window.cajasExplorer.getWildlife();
    return birds.lake==='Llaviucu' && birds.drawn>0;
  });
  assert.ok((await state(page)).x>11300,'The local teal camera left the valley');
  await page.locator('#photo-back').click();
  await page.locator('#map-show-button').click();
  await page.locator('#map-toggle').waitFor({state:'visible'});
  await page.locator('#map-toggle').click();
  await page.locator('#tools-toggle').click();
  await page.locator('#places-toggle').click();
  await page.locator('#valley-fly').click();
  assert.equal((await guide(page)).mode,'flight');
  assert.equal((await state(page)).cruising,false);
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>window.cajasExplorer.getDescent()?.active);
  await page.keyboard.press('Enter');
  assert.equal((await guide(page)).active,false);
  await page.locator('#valley-dismiss').click();
  assert.equal((await page.locator('#fly-button').innerText()).trim(),'Start flying');
});

test('touch flight leaves the readout clear, allows steering and returns to walking',async t=>{
  const page=await start(t,'llaviuco-flight',{viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const action=page.locator('#fly-button');
  assert.equal((await action.innerText()).trim(),'Glide down');
  assert.ok(await page.locator('#valley-action').isHidden());
  await action.tap();
  await page.waitForFunction(()=>window.cajasExplorer.getState().x>5500);
  assert.equal((await guide(page)).active,true);
  assert.equal((await action.innerText()).trim(),'Pause flight');
  assert.ok(await page.locator('#flock-guide').isHidden());
  for (const [width,height] of [[390,844],[844,390],[320,640]]){
    await page.setViewportSize({width,height});
    const box=await page.locator('#valley-guide').boundingBox();
    const info=await page.locator('#flight-readout').boundingBox();
    assert.ok(box.x>=0 && box.x+box.width<=width && box.y+box.height<=height);
    assert.ok(box.y>=info.y+info.height+2,'guide obscures the flight instruments');
  }
  await action.tap();
  assert.equal((await state(page)).cruising,false);
  await action.tap();
  await steer(page);
  assert.equal(await guide(page),null);
  assert.equal((await state(page)).cruising,true);
  await page.locator('#tools-toggle').tap();
  await page.locator('#places-toggle').tap();
  await page.locator('#valley-walk').tap();
  assert.equal((await state(page)).mode,'walk');
  await page.locator('#valley-dismiss').tap();
  assert.equal(await guide(page),null);
});
