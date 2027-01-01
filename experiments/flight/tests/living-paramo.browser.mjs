// Run against the game server with CAJAS_PORT and Playwright on NODE_PATH.
// Set CAJAS_CANVAS=1 for a full touch visit in the fallback renderer.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const url='http://127.0.0.1:'+(process.env.CAJAS_PORT||8794)+'/experiments/flight/';

test('a butterfly visit from the trail leaves room to offer a hand, turn the phone and keep a photo',async t=>{
  const software=process.env.CAJAS_CANVAS==='1';
  const browser=await chromium.launch({channel:'chrome',args:['--mute-audio',
    software?'--disable-webgl':'--enable-gpu'],timeout:150000});
  const failures=[];
  t.after(async()=>{await browser.close();assert.deepEqual(failures,[]);});
  const portrait={width:390,height:844},wide={width:694,height:390};
  const page=await browser.newPage({viewport:portrait,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(120000);
  page.on('pageerror',e=>failures.push(e.message));
  page.on('response',r=>{if(r.status()>=400)failures.push([r.status(),r.url()]);});
  page.on('console',m=>{
    if(/shader error|GL_INVALID|INVALID_OPERATION|texture image units count/i.test(m.text()))failures.push(m.text().slice(0,300));
  });
  const tap=id=>page.locator('#'+id).tap();
  const position=()=>page.evaluate(()=>{
    const {x,y,z,mode}=cajasExplorer.getState();
    return [x,y,z,mode];
  });
  const stage=phase=>page.waitForFunction(name=>cajasExplorer.getEncounters().butterflies.phase===name,phase);
  const zoom=n=>page.waitForFunction(n=>document.getElementById('photo-zoom-value').textContent===n+'×',n);
  const checkCaptions=async()=>{
    await page.locator('#camera-lesson').waitFor();
    const gap=await page.evaluate(()=>{
      const feed=document.getElementById('sound-captions'),hidden=feed.hidden;
      // Measure the next caption's origin even during a quiet moment.
      feed.hidden=false;
      const top=feed.getBoundingClientRect().top;
      feed.hidden=hidden;
      return top-document.querySelector('.camera-header').getBoundingClientRect().bottom;
    });
    assert.ok(gap>=4,'sound captions must clear the camera links');
  };
  const checkButtons=async()=>{
    const collisions=await page.evaluate(()=>{
      const box=el=>el.getBoundingClientRect();
      const visible=el=>box(el).width>0&&getComputedStyle(el).visibility==='visible';
      const row=[...document.querySelectorAll('#explore-actions > button')].filter(visible);
      const others=[...document.querySelectorAll('#explore-actions > p,#touch-controls button,#field-photo-clue,#field-photo-open,.play-dock button')].filter(visible);
      const problems=[];
      for(const a of row){
        const r=box(a);
        if(r.width<44||r.height<44||!a.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))problems.push(a.id);
        for(const b of others){
          const s=box(b);
          if(r.x<s.right&&r.right>s.x&&r.y<s.bottom&&r.bottom>s.y)problems.push([a.id,b.id||b.className]);
        }
      }
      return problems;
    });
    assert.deepEqual(collisions,[]);
  };
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.cajasExplorer?.getState().ready,null,{timeout:420000});
  assert.equal(await page.evaluate(()=>cajasExplorer.getState().renderer),software?'software':'webgl');
  await tap('book-free');
  const trail=await position();
  await tap('tools-toggle');
  await tap('field-walks-toggle');
  await page.fill('#walk-search','butterfly');
  await page.locator('#walk-search').blur();
  await page.locator('#field-walk-directory a[href="?watch=butterfly-bank"]').tap();
  await page.locator('#visit-back').waitFor();
  await page.locator('#butterfly-call').waitFor();
  assert.notDeepEqual(await position(),trail);
  assert.equal(await page.evaluate(()=>cajasExplorer.getEncounters().butterflies.pattern),'blue');
  await checkButtons();
  await tap('butterfly-call');
  await stage('rest');
  await checkButtons();
  await tap('photo-open');
  await zoom(1);
  await checkCaptions();
  await page.setViewportSize(wide);
  await zoom(3);
  await checkCaptions();
  await tap('photo-shutter');
  await page.locator('#photo-shutter[aria-disabled="false"]').waitFor();
  const saved=await page.evaluate(async()=>{
    const {listPhotos}=await import('./js/photo-storage.js');
    return (await listPhotos()).map(p=>[p.zoom,p.blob.size>0]);
  });
  assert.deepEqual(saved,[[3,true]]);
  await page.setViewportSize(portrait);
  await zoom(1);
  await page.setViewportSize(wide);
  await zoom(3);
  await page.locator('[data-photo-zoom="6"]').tap();
  await zoom(6);
  await page.setViewportSize(portrait);
  await page.waitForFunction(()=>document.getElementById('world-canvas').clientHeight>800);
  await zoom(6);
  await tap('photo-back');
  await tap('butterfly-call');
  await stage('flutter');
  await page.setViewportSize({width:568,height:320});
  await page.locator('#butterfly-call').waitFor();
  await checkButtons();
  await tap('visit-back');
  await page.locator('#visit-back').waitFor({state:'hidden'});
  assert.deepEqual(await position(),trail);
  assert.equal(page.url(),url);
});
