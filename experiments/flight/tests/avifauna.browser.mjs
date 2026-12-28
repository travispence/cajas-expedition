// Start the player first. Use a fresh Chrome context so even the optional
// checklist pass never touches the user's gallery or local preferences.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {birdGuide} from '../js/avifauna/guide.js';
import {studySites} from '../js/avifauna/study-sites.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const port=process.env.CAJAS_PORT || process.env.SVG_WORKBENCH_PORT || 8794;
const game='http://127.0.0.1:'+port+'/experiments/flight/?notebook=';
const gpu=process.env.CAJAS_WEBGL==='1';
const evidence=process.env.CAJAS_BIRD_SCREENSHOTS;
let browser;
before(async()=>{
  browser=await chromium.launch({channel:'chrome',args:gpu?['--use-angle=metal']:['--disable-webgl'],timeout:180000});
});
after(async()=>browser?.close());
const ready=page=>page.waitForFunction(()=>window.cajasExplorer?.getState().ready,null,{timeout:300000});
const mode=page=>page.evaluate(()=>window.cajasExplorer.getState());
async function shot(page,name){
  if (!evidence) return;
  await page.waitForFunction(()=>[...document.querySelectorAll('.journal-specimen')].every(el=>{
    const box=el.getBoundingClientRect();
    return !box.height || box.top>=innerHeight || box.bottom<=0 || el.dataset.ready;
  }));
  await page.screenshot({path:evidence+'/'+name+'.jpg',quality:91});
}
const waitForFocus=(page,state)=>page.locator('#photo-frame[data-focus="'+state+'"]').waitFor();
const waitForShot=(page,n)=>page.waitForFunction(n=>{
  const button=document.getElementById('photo-shutter');
  return button.ariaDisabled==='false' && document.getElementById('camera-count').innerText===n+'/500';
},n);
async function profile(t,phone=false) {
  const page=await browser.newPage({
    viewport:phone?{width:390,height:844}:{width:1360,height:824},
    hasTouch:phone,isMobile:phone,reducedMotion:'reduce',
  });
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await page.addInitScript(()=>{
    window.heard=[];
    window.Audio=class extends Audio {
      constructor(...args) {
        super(...args);
        this.muted=true;
        this.addEventListener('playing',()=>window.heard.push(this.currentSrc));
      }
    };
  });
  page.setDefaultTimeout(100000);
  page.setDefaultNavigationTimeout(300000);
  t.after(async()=>{await page.close();assert.deepEqual(errors,[]);});
  return page;
}
async function selectBird(page,id) {
  await page.locator('#notebook-entry').waitFor();
  await page.locator('#notebook-species').selectOption(id);
  await page.locator('#notebook-watch').click();
  await page.waitForFunction(id=>window.cajasExplorer.getBirds().study===id,id);
}

test('a journal pin leads to a resident in ordinary Free Explore without starting a guided watch',async t=>{
  const page=await profile(t);
  const el=id=>page.locator('#'+id);
  const atlas=async()=>{
    await el('tools-toggle').click();
    await el('tools-notebook').click();
    await el('notebook-home').waitFor();
    await el('notebook-atlas-tab').click();
  };
  await page.goto(new URL('./',game).href,{waitUntil:'domcontentloaded'});
  await ready(page);
  await el('book-free').click();
  await el('journey-book').waitFor({state:'hidden'});
  const before=await mode(page);
  await atlas();
  await el('notebook-atlas-choose').selectOption('tawny-antpitta');
  await el('notebook-map-pin').click();
  assert.equal(await el('notebook-map-pin').innerText(),'Remove pin');
  assert.doesNotMatch(await el('notebook-atlas-title').innerText(),/Tawny Antpitta/i);
  assert.equal((await mode(page)).x,before.x);
  await shot(page,'pin-atlas');
  await page.keyboard.press('Escape');
  await el('world-canvas').focus();
  await page.keyboard.press('m');
  const marker=el('journal-map-marker');
  await marker.waitFor();
  assert.match(await marker.getAttribute('aria-label'),/081/);
  assert.doesNotMatch(await marker.getAttribute('aria-label'),/antpitta/i);
  await shot(page,'pin-map');
  await marker.click();
  const [ix,iz]=studySites[81][0],here=await mode(page);
  assert.ok(Math.hypot(here.x-(ix+.5)*150,here.z-(iz+.5)*150)<150);
  await page.keyboard.press('m');
  await page.waitForFunction(()=>window.cajasExplorer.getBirds().bySpecies['tawny-antpitta']>0);
  assert.ok(!await page.evaluate(()=>window.cajasExplorer.getBirds().study));
  await atlas();
  assert.equal(await el('notebook-atlas-choose').inputValue(),'tawny-antpitta');
  await el('notebook-map-pin').click();
  assert.equal(await el('notebook-map-pin').innerText(),'Pin on map');
  assert.equal(await el('notebook-tally').textContent(),'0 / 145 birds');
});

test('a natural Ruta 7 call becomes a pencil study, a map point and a color plate after a field photo',async t=>{
  const page=await profile(t);
  const el=id=>page.locator('#'+id);
  // A named trail start places the walker within earshot of a real pair.
  // Leave the wildlife scheduler in control of the phrase and its timing.
  await page.goto(new URL('?watch=turquoise-jay',game).href,{waitUntil:'domcontentloaded'});
  await ready(page);
  await page.keyboard.press('Shift');
  const call=await page.waitForFunction(()=>JSON.parse(localStorage.getItem('cajas.bird-hearings.1')??'[]')
    .find(item=>item.id==='turquoise-jay'));
  const first=await call.jsonValue();
  assert.match(first.place,/Ruta 7/);
  assert.ok(first.gamePoint.elevation>=1700 && first.gamePoint.elevation<=3500);
  await el('tools-toggle').click();
  await el('tools-notebook').click();
  await el('notebook-home').waitFor();
  await shot(page,'forest-before');
  await el('notebook-birds').click();
  await el('notebook-only-heard').click();
  const tile=page.locator('#notebook-grid button[data-number="104"]');
  await tile.locator('canvas[data-ink="heard"]').waitFor();
  assert.doesNotMatch(await tile.innerText(),/Turquoise Jay|Cyanolyca|Urraca/i);
  await tile.click();
  assert.equal(await el('notebook-name').innerText(),'A second pair of eyes');
  await el('notebook-hear').click();
  await page.waitForFunction(file=>window.heard.some(url=>url.endsWith(file)),first.file);
  assert.equal(await el('notebook-tally').innerText(),'0 / 145 birds');
  await shot(page,'heard-on-ruta-7');
  await el('notebook-locator').click();
  assert.match(await el('notebook-map-title').innerText(),/Call location/i);
  assert.doesNotMatch(await el('notebook-atlas-title').innerText(),/Turquoise Jay/i);
  await shot(page,'heard-map');
  await page.keyboard.press('Escape');
  await page.keyboard.press('p');
  await page.locator('[data-photo-zoom="6"]').click();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'photo-shutter');
  await waitForFocus(page,'new');
  assert.match(await el('focus-caption').innerText(),/Unidentified/);
  await shot(page,'forest-focus');
  await page.keyboard.press('Space');
  await waitForShot(page,1);
  await waitForFocus(page,'known');
  await shot(page,'forest-slip');
  await el('camera-notebook').click();
  await el('notebook-note').waitFor();
  assert.equal(await el('notebook-name').innerText(),'Turquoise Jay');
  await page.locator('#notebook-study canvas[data-ink="recorded"]').waitFor();
  await el('notebook-clip').waitFor();
  assert.match(await el('notebook-first').innerText(),/First heard · Ruta 7/);
  assert.match(await el('notebook-clip').locator('option:checked').textContent(),/^Heard · /);
  assert.ok(await el('notebook-clip').locator('option').count()>1);
  await page.evaluate(()=>{window.heard=[];});
  await el('notebook-hear').click();
  await page.waitForFunction(file=>window.heard.some(url=>url.endsWith(file)),first.file);
  await el('notebook-image').evaluate(img=>img.decode());
  await shot(page,'forest-record');
  await el('notebook-locator').click();
  assert.match(await el('notebook-map-title').innerText(),/Photo location/i);
  await el('notebook-home-tab').click();
  await page.locator('#notebook-local-birds button[data-entry="turquoise-jay"][data-state="recorded"]').waitFor();
  await shot(page,'forest-after');
  await el('notebook-birds').click();
  await el('notebook-only-heard').click();
  assert.equal(await tile.count(),0);
});

test('study and hear a bird, record it, keep a second image and reopen the notebook',async t=>{
  const page=await profile(t);
  const el=id=>page.locator('#'+id);
  await page.goto(game+'tawny-antpitta',{waitUntil:'domcontentloaded'});
  await ready(page);
  const initial=await mode(page);
  assert.equal(initial.renderer,gpu?'webgl':'software');
  await el('notebook-clip').waitFor();
  assert.equal(await el('notebook-tally').innerText(),'0 / 145 birds');
  assert.equal(await el('notebook-clip').locator('option').count(),4);
  await el('notebook-hear').click();
  await page.waitForFunction(()=>window.heard.length===1);
  await el('notebook-clip').selectOption('3');
  await el('notebook-hear').click();
  await page.waitForFunction(()=>new Set(window.heard).size===2);
  assert.match(await el('notebook-credit').innerText(),/CC BY/);
  await el('notebook-compare').click();
  const portrait=()=>el('notebook-portrait').evaluate(c=>c.toDataURL('image/jpeg',.35));
  const start=await portrait();
  await el('notebook-portrait').press('ArrowRight');
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
  assert.notEqual(await portrait(),start);
  await el('notebook-wings').click();
  assert.equal(await el('notebook-wings').getAttribute('aria-pressed'),'true');
  assert.equal(await el('notebook-tally').innerText(),'0 / 145 birds');
  await el('notebook-back').click();
  await el('notebook-search').fill('tucan');
  assert.equal(await el('notebook-grid').locator('button').count(),1);
  await el('notebook-search').fill('');
  await el('notebook-habitat').selectOption('grass');
  await page.locator('[data-entry="tawny-antpitta"]').click();
  await el('notebook-watch').click();
  await waitForFocus(page,'new');
  assert.match(await el('focus-caption').innerText(),/Unidentified/);
  // A mark follows the bird without steering the lens, even at high zoom.
  const aim=()=>page.evaluate(()=>cajasExplorer.getView());
  const initialAim=await aim();
  await page.keyboard.down('=');
  await page.waitForFunction(()=>parseFloat(document.getElementById('photo-zoom-value').textContent)>4);
  await page.keyboard.up('=');
  const stopped=await el('photo-zoom-value').innerText();
  await page.waitForTimeout(300);
  assert.equal(await el('photo-zoom-value').innerText(),stopped);
  assert.deepEqual(await aim(),initialAim);
  await page.keyboard.press('5');
  assert.equal(await el('photo-zoom-value').innerText(),'24×');
  await page.keyboard.down('ArrowLeft');
  await el('focus-edge').waitFor();
  await page.keyboard.up('ArrowLeft');
  assert.equal(await el('focus-brackets').isVisible(),false);
  await page.keyboard.press('f');
  await el('focus-edge').waitFor({state:'hidden'});
  await page.keyboard.press('q');
  await page.keyboard.press('r');
  assert.equal(await el('photo-zoom-value').innerText(),'3×');
  await waitForFocus(page,'new');
  await shot(page,'unidentified');
  await page.keyboard.press('Space');
  await waitForShot(page,1);
  await waitForFocus(page,'known');
  assert.match(await el('focus-caption').innerText(),/Tawny Antpitta/i);
  assert.match(await el('discovery-stage').innerText(),/New field record/i);
  assert.match(await el('discovery-title').innerText(),/Tawny Antpitta/i);
  await shot(page,'identified');
  await el('photo-discovery').click();
  await el('notebook-note').fill('Long legs. Heard the song before I saw the bird.');
  await el('notebook-status').filter({hasText:'Note saved'}).waitFor();
  await el('notebook-image').evaluate(img=>img.decode());
  assert.match(await el('notebook-caption').innerText(),/Guided watch/);
  await shot(page,'field-note');
  await page.keyboard.press('Escape');
  await page.keyboard.press('r');
  await waitForFocus(page,'known');
  await page.keyboard.press('c');
  await waitForShot(page,2);
  await page.keyboard.press('j');
  await el('notebook-choices').locator('button').nth(1).click();
  await el('notebook-keep').click();
  await el('notebook-status').filter({hasText:'updated'}).waitFor();
  const selected=()=>el('notebook-choices').locator('button').first().getAttribute('data-photo');
  assert.equal(await selected(),'2');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await el('field-camera').waitFor({state:'hidden'});
  const end=await mode(page);
  assert.equal(end.mode,initial.mode);
  assert.ok(Math.hypot(end.x-initial.x,end.z-initial.z)<.5);
  assert.equal(await page.evaluate(()=>window.cajasExplorer.getBirds().study),undefined);
  await page.reload({waitUntil:'domcontentloaded'});
  await ready(page);
  await el('notebook-note').waitFor();
  assert.match(await el('notebook-note').inputValue(),/Long legs/);
  assert.equal(await selected(),'2');
  assert.match(await el('notebook-number').innerText(),/2 observations/i);
  assert.equal(await el('notebook-tally').innerText(),'1 / 145 birds');
  await el('notebook-compare').click();
  assert.ok(await el('notebook-model').isVisible());
  await el('notebook-back').click();
  await el('notebook-missing').check();
  assert.equal(await el('notebook-grid').locator('button').count(),144);
  await el('notebook-mine').click();
  await el('notebook-search').fill('long legs');
  assert.equal(await el('notebook-grid').locator('button').count(),1);
});

test('a touch observer can find a bird, aim, zoom, take a photo and browse it on a narrow display',async t=>{
  const page=await profile(t,true);
  const el=id=>page.locator('#'+id);
  await page.goto(game+'birds',{waitUntil:'domcontentloaded'});
  await ready(page);
  await el('notebook-search').fill('Tucán');
  await page.locator('[data-entry="mountain-toucan"]').tap();
  await el('notebook-hear').waitFor();
  await shot(page,'touch-guide');
  await el('notebook-watch').tap();
  await waitForFocus(page,'new');
  await el('photo-left').tap();
  await el('photo-right').tap();
  await el('photo-zoom-in').tap();
  await el('photo-reset').tap();
  await waitForFocus(page,'new');
  const {x,y,width,height}=await el('focus-brackets').boundingBox();
  const zoom=await el('photo-zoom-value').innerText();
  await page.touchscreen.tap(x+width/2,y+height/2);
  assert.equal(await el('photo-zoom-value').innerText(),zoom);
  assert.equal(await el('photo-frame').getAttribute('data-marked'),'');
  await waitForFocus(page,'new');
  await shot(page,'touch-camera');
  await el('photo-shutter').tap();
  await waitForShot(page,1);
  await waitForFocus(page,'known');
  assert.match(await el('focus-caption').innerText(),/Mountain-Toucan/i);
  await shot(page,'touch-discovery');
  await el('camera-notebook').tap();
  await el('notebook-note').waitFor();
  assert.equal(await el('notebook-species').inputValue(),'mountain-toucan');
  await el('notebook-image').evaluate(img=>img.decode());
  for (const viewport of [{width:320,height:630},{width:844,height:390}]) {
    await page.setViewportSize(viewport);
    assert.ok(await el('wildlife-notebook').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    await shot(page,'touch-'+viewport.width);
  }
});

test('photograph the complete checklist through the live player',{skip:process.env.CAJAS_ALL_BIRDS!=='1'},async t=>{
  const page=await profile(t);
  await page.goto(game+'teal',{waitUntil:'domcontentloaded'});
  await ready(page);
  const missing=[];
  for (const {id} of birdGuide) {
    await selectBird(page,id);
    for(const angle of [0,1,-2,3,-4]) {
      for (let i=0;i<Math.abs(angle);i++) await page.keyboard.press(angle>0?'e':'q');
      await page.waitForFunction(()=>['new','known'].includes(document.getElementById('photo-frame').dataset.focus),
        null,{timeout:3000}).catch(()=>{});
      await page.locator('#photo-shutter').click();
      await page.locator('#photo-shutter[aria-disabled="false"]').waitFor();
      if (await page.evaluate(async id=>(await (await import('./js/photo-storage.js')).notebookIds()).has(id),id)) break;
    }
    await page.locator('#camera-notebook').click();
    await page.locator('#notebook-entry').waitFor();
    if (!await page.evaluate(async id=>(await (await import('./js/photo-storage.js')).notebookIds()).has(id),id)) missing.push(id);
  }
  assert.deepEqual(missing,[]);
  assert.equal(await page.locator('#notebook-tally').innerText(),'145 / 145 birds');
});
