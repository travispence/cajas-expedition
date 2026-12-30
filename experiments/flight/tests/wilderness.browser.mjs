// Optional desktop integration test. Run with the local player and Playwright.
// Like controls.browser.mjs, use an isolated Chrome profile and real player input.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';

const {chromium}=createRequire(import.meta.url)('playwright');
const port=process.env.CAJAS_PORT||8794;
const url=`http://127.0.0.1:${port}/experiments/flight/`;

test('a desktop outing from Free Explore returns the walker and keeps discoveries',async t=>{
  const browser=await chromium.launch({channel:'chrome'});
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];
  page.on('pageerror',e=>{if(!errors.includes(e.message))errors.push(e.message);});
  page.on('response',r=>{if(r.status()>=400 && r.url().includes('/wilderness/'))errors.push(r.url());});
  t.after(async()=>{await browser.close();});
  page.setDefaultTimeout(60000);
  const click=selector=>page.locator(selector).click();
  const key=code=>page.keyboard.press(code);
  const wait=fn=>page.waitForFunction(fn);
  const state=()=>page.evaluate(()=>window.cajasExplorer.getWilderness());
  const pose=()=>page.evaluate(()=>{
    const {x,z,mode,heading}=window.cajasExplorer.getState();
    return {x,z,mode,heading};
  });
  const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const shot=async name=>{
    if(!process.env.CAJAS_WILDERNESS_CAPTURE)return;
    await frame();
    await page.screenshot({path:join(process.env.CAJAS_WILDERNESS_CAPTURE,name+'.jpg'),quality:90});
  };
  const trip=async id=>{
    if(!await page.locator('#backpack').isVisible())await key('u');
    await click('#backpack [data-page=trips]');
    await click('#backpack [data-site='+id+']');
    await page.locator('#wild-strip').waitFor();
    await frame();
  };
  const hold=async(code,until)=>{
    await page.keyboard.down(code);
    try{await wait(until);}finally{await page.keyboard.up(code);}
  };
  await page.goto(url,{timeout:180000});
  await page.waitForFunction(()=>window.cajasExplorer?.getState().ready,null,{timeout:240000});
  assert.equal(await page.evaluate(()=>cajasExplorer.getState().renderer),'webgl');
  await click('#book-free');
  await page.locator('#journey-book').waitFor({state:'hidden'});
  await frame();
  const home=await pose();
  await click('#tools-toggle');
  await click('#tools-backpack');
  await page.locator('#backpack[open]').waitFor();
  assert.equal(await page.locator('#backpack [data-tool]').count(),10);
  await page.getByRole('button',{name:'Naturalist',exact:true}).click();
  assert.equal(await page.locator('#backpack [data-tool=dig]').count(),0);
  await key('u');
  await key('q');await key('c');
  assert.equal((await state()).hole,null);
  assert.equal(await page.evaluate(()=>cajasExplorer.getGrassCuts().swings),0);

  // Switching sites with tracking already equipped must move the approach
  // to the new side of the herd, even when the target itself is unchanged.
  await trip('meadow');
  await wait(()=>cajasExplorer.getWilderness().trace.highlights>0);
  await shot('trail');
  await key('Enter');
  await wait(()=>cajasExplorer.getWilderness().trace.examined>0);
  if(!await page.locator('#wild-use').innerText().then(text=>text.includes('Look up'))){
    await hold('w',()=>document.getElementById('wild-use').textContent.includes('Look up'));
  }
  await frame();
  await key('Enter');
  await wait(()=>cajasExplorer.getWilderness().finds.includes('deer'));
  await shot('deer');
  await key('p');
  await page.locator('#field-camera:not([hidden])').waitFor();
  await wait(()=>document.getElementById('photo-zoom-value').textContent==='12×');
  await shot('deer-camera');
  await key('c');
  await wait(()=>document.getElementById('camera-count').textContent.startsWith('1/'));
  await key('Escape');
  await page.locator('#field-camera').waitFor({state:'hidden'});
  await key('u');
  await click('#pack-stow');
  await frame();
  assert.deepEqual(await pose(),home);

  await key('u');
  await page.getByRole('button',{name:'Sandbox',exact:true}).click();
  await trip('earth');
  await key('u');
  await click('#backpack [data-tool=search]');
  await key('q');
  await wait(()=>cajasExplorer.getWilderness().hole?.layer===1);
  assert.equal((await state()).tool,'dig');
  for(const layer of [2,3]){
    await wait(()=>!document.getElementById('wild-use').disabled);
    await key('Enter');
    await page.waitForFunction(layer=>cajasExplorer.getWilderness().hole?.layer===layer,layer);
  }
  await wait(()=>cajasExplorer.getWilderness().hole.water>.24);
  await key('Enter');
  await wait(()=>cajasExplorer.getWilderness().hole.drain);
  await shot('outlet');
  await key('Shift+Enter');
  assert.equal((await state()).hole,null);
  await trip('camp');
  await key('Enter');
  await wait(()=>!!cajasExplorer.getWilderness().camp);
  const camp=(await state()).camp;
  await trip('grove');
  await hold('c',()=>cajasExplorer.getWilderness().items.some(i=>i.kind==='wood'&&!i.moving));
  await key('Enter');
  assert.equal((await state()).held,'wood');
  await trip('camp');
  assert.deepEqual((await state()).camp,camp);
  await key('u');
  await page.getByRole('button',{name:'Build bench'}).click();
  await wait(()=>cajasExplorer.getWilderness().bench);
  assert.ok(!(await state()).held);
  await shot('bench');
  await key('u');
  await page.getByRole('button',{name:'Night',exact:true}).click();
  await wait(()=>cajasExplorer.getWilderness().lamp);
  await shot('night');
  await key('u');
  await page.getByRole('button',{name:'Dawn',exact:true}).click();
  await trip('shore');
  await key('Enter');
  assert.equal((await state()).held,'stone');
  await trip('rock');
  // A random keepsake can replace the prompt while the crystal is still
  // moving. Check the prompt when it appears, then continue to the kayak.
  await Promise.all([
    wait(()=>!document.getElementById('toast').hidden && /Put down/.test(document.getElementById('toast').textContent)),
    hold('c',()=>cajasExplorer.getWilderness().items.some(i=>i.kind==='crystal'&&!i.moving)),
  ]);
  assert.equal((await state()).held,'stone');
  await key('u');
  await page.getByRole('button',{name:'Put down',exact:true}).click();
  await wait(()=>!cajasExplorer.getWilderness().items.some(i=>i.moving));
  await key('u');
  await click('#backpack [data-tool=hand]');
  await key('Enter');
  assert.equal((await state()).held,'crystal');
  await key('Shift+Enter');
  assert.equal((await state()).inspect,true);
  await shot('crystal');
  await trip('reeds');
  await key('c');
  await wait(()=>cajasExplorer.getWilderness().grass);
  await trip('kayak');
  await key('Enter');
  await hold('w',()=>cajasExplorer.getWilderness().boat?.distance>4);
  await shot('paddle');
  await key('e');
  await page.locator('#fishing[open]').waitFor();
  const afloat=await page.evaluate(()=>cajasExplorer.getFishing());
  assert.equal(afloat.mode,'pool');
  assert.equal(afloat.profile.code,'CJ-003');
  assert.equal(afloat.angler.lure,2);
  await shot('grass-fly');
  await key('Escape');
  assert.ok((await state()).boat);
  await key('Escape');
  assert.equal((await state()).boat,null);

  await trip('fishing');
  await key('Enter');
  await page.locator('#fishing[open]').waitFor();
  const shore=await page.evaluate(()=>cajasExplorer.getFishing());
  assert.equal(shore.mode,'pool');
  assert.equal(shore.profile.code,afloat.profile.code);
  assert.ok(shore.estimatedDepth>0 && shore.estimatedDepth<afloat.estimatedDepth);
  assert.equal(await page.locator('#fish-lanes').isVisible(),false);
  assert.ok(shore.target.x>0 && shore.target.x<1280 && shore.target.y>0 && shore.target.y<800);
  await key('ArrowLeft');
  assert.ok(await page.evaluate(()=>cajasExplorer.getFishing().aim.x)<shore.aim.x);
  await key('Space');
  // Respond to the hold/release cue on the browser clock. Slow external
  // test runners should not change the timing of the hook and reel.
  const result=await page.evaluate(()=>new Promise(resolve=>{
    let held=false,frames=0;
    const press=down=>document.activeElement.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',
      {key:' ',code:'Space',bubbles:true,cancelable:true}));
    function reel(){
      const s=cajasExplorer.getFishing();
      if(++frames>5000 || !s.active || s.phase==='miss'||s.phase==='landed'){
        if(held)press(false);
        resolve({phase:s.phase,reason:s.reason,length:s.length,kind:s.kind});
        return;
      }
      if((s.phase==='bite'||s.phase==='fight') && held===s.ease){
        held=!held;press(held);
      }
      requestAnimationFrame(reel);
    }
    reel();
  }));
  assert.equal(result.phase,'landed',result.reason);
  await wait(()=>cajasExplorer.getFishing().lift===1);
  assert.equal(await page.locator('#fish-gauges').isVisible(),false);
  await shot('landed');
  await key('Space');
  await wait(()=>cajasExplorer.getFishing().phase==='aim');
  await key('Escape');
  await key('u');
  await click('#backpack [data-page=finds]');
  // Either species may take a fly now that the kayak and bank share fish.
  const species={rainbow:'Rainbow trout',brown:'Brown trout'}[result.kind];
  assert.ok(species);
  assert.ok((await page.locator('#pack-content').innerText()).includes(species+' · '+result.length+' cm'));
  await click('#pack-stow');
  await frame();
  assert.deepEqual(await pose(),home);
  assert.equal(await page.evaluate(()=>localStorage.getItem('cajas-fishing-v1')),null);
  const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('cajas-angler-log-v1')));
  assert.equal(stored[0].kind,result.kind);
  assert.equal(stored[0].length,result.length);
  assert.equal(stored[0].lure,'Grass fly');
  assert.deepEqual(errors,[]);
});
