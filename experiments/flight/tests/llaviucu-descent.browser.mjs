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

async function start(t,slug,options={},playerBrowser=browser){
  const page=await playerBrowser.newPage({viewport:{width:1200,height:760},reducedMotion:'reduce',...options});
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
async function hearCall(page,kind,expected){
  const control=page.locator('#watch-actions [data-action="call"]');
  await control.waitFor();
  const count=await page.evaluate(()=>window.cajasExplorer.getSound().trailCount);
  await control.click();
  await page.waitForFunction(([before,species])=>{
    const s=window.cajasExplorer.getSound();
    return s.state==='running' && s.trailCount>before && s.lastTrailSound?.kind===species;
  },[count,kind]);
  const heard=await page.evaluate(()=>window.cajasExplorer.getSound().lastTrailSound);
  assert.match(heard.file,expected);
}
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

test('stop for both Turquoise Jays, photograph one, and resume the same descent',async t=>{
  const page=await start(t,'turquoise-jay');
  const cast=()=>page.evaluate(()=>window.cajasExplorer.getBirds());
  const startAt=await guide(page);
  assert.equal(startAt.stage,'Montane forest');
  assert.ok(startAt.offset<.1 && startAt.remaining>3744 && startAt.remaining<3747);
  await page.locator('#wildlife-label').filter({hasText:'Turquoise Jay'}).waitFor();
  assert.equal((await cast()).bySpecies['turquoise-jay'],2);
  await page.keyboard.press('n');
  await page.locator('#watch-bar').waitFor();
  const first=(await cast()).watching;
  assert.equal(first.kind,'turquoise-jay');
  await page.locator('#watch-more').click();
  await hearCall(page,first.kind,/turquoise-jay-xc24248[357]-/);
  await page.waitForFunction(()=>window.cajasExplorer.getSound().lastTrailSound?.role==='reply');
  await page.locator('#watch-actions button').filter({hasText:'Hop'}).click();
  await page.waitForFunction(()=>window.cajasExplorer.getBirds().jays[0].index===1);
  await page.locator('#watch-more').click();
  await page.locator('#watch-cycle').click();
  const second=(await cast()).watching;
  assert.equal(second.kind,first.kind);
  assert.notEqual(second.id,first.id);
  assert.equal((await guide(page)).remaining,startAt.remaining);
  await page.locator('#watch-photo').click();
  await page.locator('#photo-shutter').click();
  await page.locator('#photo-status').filter({hasText:'Saved to your field notebook'}).waitFor();
  await page.locator('#camera-notebook').click();
  await page.locator('#notebook-entry').waitFor({state:'visible'});
  assert.equal(await page.locator('#notebook-species').inputValue(),'turquoise-jay');
  assert.match(await page.locator('#notebook-caption').innerText(),/Ruta 7/);
  await page.keyboard.press('Escape');
  await page.locator('#photo-back').click();
  await page.locator('#watch-close').click();
  assert.equal((await guide(page)).active,false);
  await page.locator('#valley-action').click();
  await page.waitForFunction(left=>window.cajasExplorer.getDescent()?.remaining<left-4,startAt.remaining);
  assert.equal((await guide(page)).active,true);
});

test('Canvas keeps the jay pair in the forest and identifies the near bird from the path',async t=>{
  const software=await chromium.launch({channel:'chrome',args:['--disable-webgl']});
  t.after(()=>software.close());
  const page=await start(t,'turquoise-jay',{},software);
  assert.equal((await state(page)).renderer,'software');
  await page.waitForFunction(()=>window.cajasExplorer.getBirds().jays?.length===2);
  assert.ok(await page.locator('#wildlife-label').isHidden());
  await page.keyboard.press('p');
  await page.locator('[data-photo-zoom="6"]').click();
  await page.locator('#photo-shutter').click();
  await page.locator('#photo-status').filter({hasText:'Turquoise Jay · Saved to your field notebook'}).waitFor();
  await page.locator('#photo-back').click();
  assert.ok(Math.abs((await guide(page)).remaining-3746)<1);
});

test('watch a guan feed, cross the trail and come back without losing the Ruta 7 walk',async t=>{
  const page=await start(t,'andean-guan');
  const cast=()=>page.evaluate(()=>window.cajasExplorer.getBirds());
  const here=await guide(page);
  assert.equal(here.stage,'Montane forest');
  assert.ok(here.offset<.1 && Math.abs(here.remaining-2981)<1);
  await page.locator('#wildlife-label').filter({hasText:'Andean Guan'}).waitFor();
  await page.keyboard.press('n');
  await page.locator('#watch-bar').waitFor();
  const first=(await cast()).watching;
  assert.equal(first.kind,'andean-guan');
  assert.equal((await cast()).guan[0].berries,3);
  await page.locator('#watch-more').click();
  const action=id=>page.locator('#watch-actions button[data-action="'+id+'"]');
  await hearCall(page,first.kind,/andean-guan-xc949140-/);
  await action('feed').click();
  await action('call').waitFor({state:'hidden'});
  await page.waitForFunction(()=>window.cajasExplorer.getBirds().guan[0].berries===2);
  await action('glide').click();
  await page.waitForFunction(()=>window.cajasExplorer.getBirds().guan[0].index===1);
  assert.equal((await cast()).watching.id,first.id);
  assert.equal(await page.evaluate(()=>window.cajasExplorer.getSound().lastTrailSound.role),'brake');
  await action('return').click();
  await page.waitForFunction(()=>window.cajasExplorer.getBirds().guan[0].index===0);
  assert.equal((await cast()).guan[0].berries,2);
  await page.locator('#watch-more').click();
  await page.locator('#watch-photo').click();
  await page.locator('#photo-shutter').click();
  await page.locator('#photo-status').filter({hasText:'Saved to your field notebook'}).waitFor();
  await page.locator('#camera-notebook').click();
  await page.locator('#notebook-entry').waitFor();
  assert.equal(await page.locator('#notebook-species').inputValue(),'andean-guan');
  assert.match(await page.locator('#notebook-caption').innerText(),/Ruta 7/);
  await page.keyboard.press('Escape');
  await page.locator('#photo-back').click();
  await page.locator('#watch-close').click();
  assert.equal((await guide(page)).remaining,here.remaining);
  await page.locator('#valley-action').click();
  await page.waitForFunction(left=>window.cajasExplorer.getDescent()?.remaining<left-4,here.remaining);
  assert.equal((await guide(page)).active,true);
});

test('Canvas identifies the guan through the field camera from the same trail',async t=>{
  const software=await chromium.launch({channel:'chrome',args:['--disable-webgl']});
  t.after(()=>software.close());
  const page=await start(t,'andean-guan',{},software);
  assert.equal((await state(page)).renderer,'software');
  await page.waitForFunction(()=>window.cajasExplorer.getBirds().guan?.length===1);
  assert.ok(await page.locator('#wildlife-label').isHidden());
  await page.keyboard.press('p');
  await page.locator('[data-photo-zoom="6"]').click();
  await page.locator('#photo-shutter').click();
  await page.locator('#photo-status').filter({hasText:'Andean Guan · Saved to your field notebook'}).waitFor();
  await page.locator('#photo-back').click();
  assert.ok(Math.abs((await guide(page)).remaining-2981)<1);
});
