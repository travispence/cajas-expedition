// Run separately against the local player with CAJAS_PORT and Playwright on NODE_PATH.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const {chromium}=createRequire(import.meta.url)('playwright');
const url='http://127.0.0.1:'+(process.env.CAJAS_PORT||8794)+'/experiments/flight/';
const canvas=process.env.CAJAS_CANVAS==='1';

test('Free Explore keeps one outing through dated skies, field visits and trail practice',async t=>{
  const browser=await chromium.launch({channel:'chrome',args:canvas?['--disable-webgl']:['--enable-gpu'],timeout:150000});
  const errors=[];
  t.after(async()=>{await browser.close();assert.deepEqual(errors,[]);});
  const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});
  page.setDefaultTimeout(60000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
  page.on('console',m=>{if(/shader error|GL_INVALID|INVALID_OPERATION/i.test(m.text()))errors.push(m.text().slice(0,350));});
  const click=id=>page.click('#'+id);
  const pose=()=>page.evaluate(()=>{
    const {x,y,z,mode}=window.cajasExplorer.getState();
    return {x,y,z,mode};
  });
  const save=()=>page.evaluate(()=>localStorage.getItem('cajas-free-roam'));
  const sky=name=>page.waitForFunction(name=>window.cajasExplorer.getWeather()?.archive?.name===name,name);
  const visit=async(group,slug)=>{
    await click('pause-toggle');
    await click('game-simulations');
    await page.click('#sim-choices button[data-option="'+group+'"]');
    await page.click('#sim-'+group+' a[href*="'+slug+'"]');
    assert.equal(page.url(),url);
  };
  const walk=async path=>{
    await click('tools-toggle');
    await click('field-walks-toggle');
    await page.click('#field-walk-directory a[href="'+path+'"]');
    await page.locator('#visit-back').waitFor();
    assert.equal(page.url(),url);
  };
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:150000});
  await page.waitForFunction(()=>window.cajasExplorer?.getState().ready,null,{timeout:420000});
  const missing=await page.evaluate(async()=>{
    const {exploreTarget,separateLandscape}=await import('./js/explore-visits.js');
    const anchors=document.querySelectorAll('#field-walk-directory a[href],#simulations-panel a[href],#help-panel a[href],#naturalist a[href]');
    return [...anchors].filter(link=>{
      const destination=new URL(link.href);
      if(link.hasAttribute('download') || destination.origin!==location.origin)return false;
      if(separateLandscape(destination.searchParams))
        return link.target!=='_blank' || !link.relList.contains('noopener');
      return !exploreTarget(link.href,location.href);
    }).map(link=>link.href);
  });
  assert.deepEqual(missing,[]);
  await click('book-free');
  await page.locator('#world-canvas').focus();
  await page.keyboard.press('y');
  const origin=await pose();
  const here=async()=>{
    await page.locator('#visit-back').waitFor({state:'hidden'});
    await sky('inversion');
    assert.deepEqual(await pose(),origin);
    assert.equal(await page.evaluate(()=>window.cajasExplorer.getWeather().time),30);
  };
  for(const name of ['morning','storm','ridge','sunset','inversion']){
    await page.selectOption('#archive-scene',name);
    await sky(name);
    assert.deepEqual(await pose(),origin);
  }
  await click('archive-map');
  await page.selectOption('#archive-layer','infrared');
  await page.waitForFunction(()=>/°C|No data/.test(document.getElementById('archive-value').textContent));
  await page.locator('#archive-grid').press('ArrowRight');
  await click('archive-locate');
  await click('archive-map');
  if(!canvas){
    await click('archive-original');
    await page.waitForFunction(()=>window.cajasExplorer.getWeather().archive.reference);
    await click('archive-original');
    await page.setViewportSize({width:844,height:390});
    await page.locator('#archive-map').waitFor();
    assert.ok(await page.locator('#archive-map').evaluate(el=>{
      const box=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(box.left+box.width/2,box.top+box.height/2));
    }));
    await page.setViewportSize({width:1280,height:800});
  }
  await click('weather-fold');
  await visit('river','water');
  await page.locator('#water-reading').waitFor();
  await sky('inversion');
  const saved=await save();
  assert.ok(saved);
  await page.setViewportSize({width:390,height:844});
  await page.selectOption('#weather-vantage','bog');
  await page.selectOption('#archive-scene','sunset');
  await sky('sunset');
  assert.notDeepEqual(await pose(),origin);
  assert.equal(await save(),saved);
  await click('visit-back');
  await here();
  await page.setViewportSize({width:1280,height:800});
  await walk('?watch=butterfly-bank');
  assert.equal((await pose()).mode,'walk');
  await page.waitForFunction(()=>cajasExplorer.getEncounters().butterflies?.pattern==='blue');
  const morning=await page.evaluate(()=>cajasExplorer.getWeather());
  assert.equal(morning.time,1);
  assert.equal(morning.playing,false); // Reduced motion holds the named hour.
  assert.equal(await save(),saved);
  await click('butterfly-call');
  await page.waitForFunction(()=>cajasExplorer.getEncounters().butterflies.phase==='rest');
  assert.equal(await page.locator('#butterfly-action').textContent(),'Let fly');
  await click('butterfly-call');
  await page.waitForFunction(()=>cajasExplorer.getEncounters().butterflies.phase==='flutter');
  await click('visit-back');
  await here();
  if(!canvas){
    await walk('?watch=after-rain&walkView=steps');
    await page.setViewportSize({width:320,height:660});
    await page.locator('#ford').waitFor();
    assert.equal(await page.isVisible('#weather-mini'),false);
    await click('visit-back');
    await here();
    await walk('?watch=llaviucu-descent');
    await page.locator('#valley-action').waitFor();
    assert.equal(await page.isVisible('#weather-mini'),false);
    await click('visit-back');
    await here();
    await page.setViewportSize({width:1280,height:800});
    await visit('river','osohuaycu');
    await page.click('#river-walk [data-river-view="bar"]');
    await page.locator('#river-walk [data-minute]').last().click();
    await click('visit-back');
    await here();
    await walk('?watch=llaviucu&scenery=after');
    await click('mamamag-before');
    assert.equal(await page.evaluate(()=>window.cajasExplorer.getMamamagStudy().visible),false);
    await click('mamamag-condor');
    assert.equal((await pose()).mode,'flight');
    assert.equal(page.url(),url);
    await click('visit-back');
    await here();
    await walk('?practice=ridge-windward');
    assert.equal((await pose()).mode,'flight');
    await click('visit-back');
    await here();
    await walk('?watch=montane');
    const forest=await pose();
    await visit('wild','site=kayak');
    await page.locator('#wild-strip').waitFor();
    assert.notDeepEqual(await pose(),forest);
    await click('visit-back');
    assert.equal(await page.isVisible('#visit-back'),true);
    await click('wild-open');
    await click('pack-stow');
    await page.locator('#backpack').waitFor({state:'hidden'});
    assert.deepEqual(await pose(),forest);
    await click('visit-back');
    await here();
  }
  await visit('trail','toreadora-rock');
  await page.selectOption('#trail-site','ruta-flat');
  await page.click('#trail-tuning > summary');
  await page.selectOption('#trail-weather','wet');
  assert.equal(page.url(),url);
  assert.equal(await save(),saved);
  await page.click('.trail-exit');
  await here();
  assert.equal(await page.locator('#trail-practice').count(),0);
  await visit('walks','botanical');
  await page.locator('#study-walk:enabled').waitFor({timeout:180000});
  await page.frameLocator('#field-study iframe').locator('#index').selectOption('4');
  await click('study-walk');
  await page.locator('#visit-back').waitFor();
  assert.notDeepEqual(await pose(),origin);
  await visit('explore','toreadora-stones');
  await click('visit-back');
  await here();
  await visit('explore','toreadora-stones');
  await click('pause-toggle');
  await click('visit-stay');
  await page.locator('#visit-back').waitFor({state:'hidden'});
  assert.notDeepEqual(await pose(),origin);
  assert.notEqual(await save(),saved);
  await sky('inversion');
  assert.equal(page.url(),url);
});
