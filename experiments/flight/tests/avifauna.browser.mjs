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

test('a photo unlocks a bird, calls and a model, keeping later observations and notes across reloads',async t=>{
  const page=await profile(t);
  const el=id=>page.locator('#'+id);
  await page.goto(game+'tawny-antpitta',{waitUntil:'domcontentloaded'});
  await ready(page);
  const initial=await mode(page);
  assert.equal(initial.renderer,gpu?'webgl':'software');
  await el('notebook-entry').waitFor();
  assert.equal(await el('notebook-tally').innerText(),'0 / 145 birds');
  assert.equal(await el('notebook-name').innerText(),'A sentry in the tussocks');
  assert.ok(await el('notebook-compare').isHidden());
  assert.ok(await el('notebook-hear').isHidden());
  assert.ok(await el('notebook-mark').isHidden());
  assert.ok(await el('notebook-note').isHidden());
  assert.equal(await el('notebook-latin').textContent(),'');
  await shot(page,'field-clue');
  await el('notebook-back').click();
  await el('notebook-search').fill('tucan');
  assert.equal(await el('notebook-grid').locator('button').count(),0);
  await el('notebook-search').fill('063');
  assert.equal(await el('notebook-grid').locator('button').count(),1);
  await el('notebook-search').fill('');
  await el('notebook-habitat').selectOption('grass');
  await page.locator('#notebook-grid [data-number="81"]').click();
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
  await page.locator('#photo-discovery[data-painted=true]').waitFor();
  assert.equal(await el('discovery-total').innerText(),'1 / 225 found');
  assert.equal(await el('photo-discovery').evaluate(b=>b.getAnimations({subtree:true}).length),0);
  await shot(page,'identified');
  await el('photo-discovery').click();
  await el('notebook-note').fill('Long legs. Heard the song before I saw the bird.');
  await el('notebook-status').filter({hasText:'Note saved'}).waitFor();
  await el('notebook-image').evaluate(img=>img.decode());
  assert.match(await el('notebook-caption').innerText(),/Guided watch/);
  assert.ok(await page.locator('#notebook-print .first-find').isVisible());
  assert.ok(await el('notebook-suggestion').isVisible());
  assert.ok((await el('notebook-mark').innerText()).length>10);
  await el('wildlife-notebook').evaluate(d=>d.scrollTop=0);
  await shot(page,'field-note');
  await el('notebook-clip').waitFor();
  assert.equal(await el('notebook-tally').innerText(),'1 / 145 birds');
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
  assert.equal(await el('notebook-tally').innerText(),'1 / 145 birds');
  await page.keyboard.press('Escape');
  await page.keyboard.press('r');
  await waitForFocus(page,'known');
  await page.keyboard.press('c');
  await waitForShot(page,2);
  assert.equal(await el('discovery-stage').innerText(),'Observation saved');
  assert.equal(await el('discovery-total').innerText(),'1 / 225 found');
  assert.ok(await el('discovery-color').isHidden());
  await page.keyboard.press('j');
  await el('notebook-choices').locator('button[data-photo="2"][aria-pressed="true"]').waitFor();
  assert.equal(await el('notebook-choice-state').textContent(),'Preview');
  assert.ok(await page.locator('#notebook-print .first-find').isHidden());
  await el('notebook-keep').click();
  await el('notebook-status').filter({hasText:'updated'}).waitFor();
  const selected=()=>el('notebook-choices').locator('button').first().getAttribute('data-photo');
  assert.equal(await selected(),'2');
  await page.keyboard.press('Escape');
  await el('camera-gallery').click();
  await page.locator('#gallery-grid button[data-id="1"]').click();
  await page.locator('#gallery-subjects button').first().click();
  await el('notebook-note').waitFor();
  assert.equal(await el('notebook-choice-state').textContent(),'Preview');
  assert.ok(await page.locator('#notebook-print .first-find').isVisible());
  await page.keyboard.press('Escape');
  assert.ok(await el('gallery-detail').isVisible());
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
  await el('notebook-search').fill('063');
  await page.locator('#notebook-grid [data-number="63"]').tap();
  assert.equal(await el('notebook-name').innerText(),'Call in the canopy');
  assert.ok(await el('notebook-hear').isHidden());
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
  await page.locator('#photo-discovery[data-painted=true]').waitFor();
  await shot(page,'touch-discovery');
  await el('camera-notebook').tap();
  await el('notebook-note').waitFor();
  assert.equal(await el('notebook-species').inputValue(),'mountain-toucan');
  await el('notebook-hear').waitFor();
  await el('notebook-image').evaluate(img=>img.decode());
  await page.locator('#notebook-entry.portrait').waitFor();
  assert.equal(await el('notebook-page-count').innerText(),'1 / 145 found');
  assert.equal(await el('notebook-species').locator('optgroup').count(),3);
  const photo=await el('notebook-image').boundingBox(),art=await el('notebook-study').boundingBox();
  assert.ok(photo.x+photo.width<=art.x && art.y<photo.y+photo.height);
  await shot(page,'touch-entry');
  await el('notebook-compare').tap();
  await el('notebook-portrait').waitFor();
  await el('notebook-wings').tap();
  assert.equal(await el('notebook-wings').getAttribute('aria-pressed'),'true');
  await el('notebook-compare').tap();
  for (const viewport of [{width:320,height:630},{width:844,height:390}]) {
    await page.setViewportSize(viewport);
    assert.ok(await el('wildlife-notebook').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    await shot(page,'touch-'+viewport.width);
  }
});

test('a meadow clue follows the rabbit and washes in the first field record once',{skip:!gpu},async t=>{
  const page=await profile(t);
  const el=id=>page.locator('#'+id);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(game+'animals',{waitUntil:'domcontentloaded'});
  await ready(page);
  await el('notebook-grid').getByRole('button',{name:/Ears above the grass/}).click();
  assert.ok(await el('notebook-mark').isHidden());
  await el('notebook-visit').click();
  await el('watch-bar').waitFor();
  assert.equal(await page.evaluate(()=>cajasExplorer.getWildlife().watching.kind),'rabbit');
  // Keep the same subject in the manual lens while reading the first page.
  await el('watch-more').click();
  await page.locator('#watch-extra [data-speed="0"]').click();
  await page.keyboard.press('p');
  await waitForFocus(page,'new');
  await page.evaluate(()=>{
    window.printed=[];
    document.querySelector('#photo-discovery').addEventListener('animationend',e=>printed.push(e.animationName));
  });
  await page.keyboard.press('Space');
  await waitForShot(page,1);
  await page.locator('#photo-discovery[data-painted=true]').waitFor();
  await page.waitForFunction(()=>['wash-in','wash-out','seal-print','fill-record'].every(a=>printed.includes(a)));
  assert.match(await el('discovery-title').innerText(),/rabbit/i);
  const total=await el('discovery-total').innerText();
  await shot(page,'meadow-discovery');
  await page.keyboard.press('j');
  await el('notebook-note').waitFor();
  await el('notebook-image').evaluate(img=>img.decode());
  assert.equal(await el('notebook-species').inputValue(),'rabbit');
  assert.ok(await page.locator('#notebook-print .first-find').isVisible());
  assert.ok((await el('notebook-mark').innerText()).length>10);
  await page.locator('#notebook-study canvas[data-ready=true]').waitFor();
  await page.evaluate(()=>Promise.all(document.querySelector('#notebook-entry').getAnimations({subtree:true}).map(a=>a.finished)));
  await shot(page,'meadow-entry');
  await el('notebook-home-tab').click();
  assert.equal(await el('notebook-total').innerText(),total);
  await shot(page,'meadow-outing');
  await page.keyboard.press('Escape');
  await waitForFocus(page,'known');
  await page.keyboard.press('Space');
  await waitForShot(page,2);
  await page.locator('#photo-discovery[data-reward=saved]').waitFor();
  assert.equal(await el('discovery-total').innerText(),total);
  assert.equal(await page.evaluate(()=>printed.filter(a=>a==='seal-print').length),1);
  await el('photo-discovery').click();
  await el('notebook-suggestion').click();
  assert.equal(await el('notebook-name').innerText(),'A pause in the meadow');
  await el('notebook-visit').click();
  await page.waitForFunction(()=>cajasExplorer.getWildlife().watching?.kind==='deer');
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

// Exercise the real storage transaction without loading the terrain or using
// the player's gallery. Both writers start before the first page exists.
test('a shared frame, simultaneous saves, gallery deletion and a failed write keep honest progress',async t=>{
  const page=await profile(t);
  await page.route('**/js/app.js',route=>route.fulfill({contentType:'text/javascript',body:''}));
  await page.goto(game+'journal');
  const result=await page.evaluate(async()=>{
    const {encodePhoto,savePhoto,saveNotebookNote,listNotebookPages,deletePhoto,PHOTO_LIMIT,photoCount,notebookIds}=await import('./js/photo-storage.js');
    const {species,progress}=await import('./js/nature-guide.js');
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=24;
    const images=await encodePhoto(canvas);
    const exposure=(...ids)=>({...images,takenAt:Date.now(),place:'Test encounter',subjects:ids.map(id=>({
      speciesId:id,name:species.get(id)?.name??'Library model',place:'Test encounter',
    }))});
    const records=await Promise.all([
      savePhoto(exposure('deer','plant:vallea','deer')),savePhoto(exposure('deer')),
    ]);
    const awards=records.flatMap(r=>r.added).sort();
    const seen=await listNotebookPages();
    await saveNotebookNote('deer','Kept from the meadow');
    await deletePhoto(1);await deletePhoto(2);
    const kept=(await listNotebookPages()).find(item=>item.id==='deer');
    const extra=await savePhoto(exposure('shark'));
    const repeat=await savePhoto(exposure('deer'));
    // Fill the remaining slots in one inexpensive fixture transaction.
    const remaining=PHOTO_LIMIT-await photoCount();
    await new Promise((resolve,reject)=>{
      const request=indexedDB.open('cajas-expedition-photos');
      request.onsuccess=()=>{
        const db=request.result,tx=db.transaction('photos','readwrite');
        for (let i=0;i<remaining;i++) tx.objectStore('photos').add({takenAt:i,subjects:[]});
        tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>reject(tx.error);
      };
      request.onerror=()=>reject(request.error);
    });
    let failed;
    try {await savePhoto(exposure('teal'));} catch (error) {failed=error.name;}
    return {awards,totals:progress(extra.known),repeat:repeat.added,observations:seen.find(item=>item.id==='deer').observations,
      note:kept.note,first:kept.first.photoId===kept.featured.id,preserved:kept.featured.blob.size===images.blob.size,
      failed,count:await photoCount(),unearned:(await notebookIds()).has('teal')};
  });
  assert.deepEqual(result,{awards:['deer','plant:vallea'],totals:{birds:0,animals:1,plants:1,total:2},repeat:[],
    observations:2,note:'Kept from the meadow',first:true,preserved:true,failed:'GalleryFullError',count:500,unearned:false});
});

test('a botanical walk opened from a silhouette returns to the same player with a newly identified plant',async t=>{
  const page=await profile(t);
  const el=id=>page.locator('#'+id);
  await page.goto(game+'plants',{waitUntil:'domcontentloaded'});
  await ready(page);
  await page.locator('#notebook-grid button').first().click();
  assert.equal(await el('notebook-name').innerText(),'A woolly tower');
  assert.ok(await el('notebook-field-mark').isHidden());
  await el('notebook-visit').click();
  const walk=page.frameLocator('#field-study iframe');
  const record=walk.locator('#record');
  await record.waitFor();
  assert.equal(await walk.locator('#name').innerText(),'A woolly tower');
  await record.click();
  await walk.locator('#open-notebook').waitFor();
  assert.match(await walk.locator('#record-status').innerText(),/New field record.*1 \/ 225/);
  assert.equal(await walk.locator('#name').innerText(),'Puya clava-herculis');
  await walk.locator('#plant-reveal').waitFor();
  await shot(page,'plant-discovery');
  await walk.locator('#open-notebook').click();
  await el('notebook-note').waitFor();
  assert.equal(await el('notebook-name').innerText(),'Puya clava-herculis');
  assert.match(await el('notebook-mark').innerText(),/woolly bracts/);
  assert.match(await el('notebook-suggestion').innerText(),/Orange cones/);
  assert.equal(await el('notebook-tally').textContent(),'0 / 145 birds');
  assert.equal(await page.locator('#field-study iframe').count(),0);
  await el('notebook-image').evaluate(img=>img.decode());
  await shot(page,'plant-record');
  await el('notebook-suggestion').click();
  assert.equal(await el('notebook-name').innerText(),'Orange cones');
  assert.ok(await el('notebook-mark').isHidden());
  await el('notebook-home-tab').click();
  assert.equal(await el('notebook-total').innerText(),'1 / 225 found');
  assert.match(await el('notebook-plants').innerText(),/1 \/ 57/);
});

test('one hummingbird encounter can earn the flower and the bird together',{skip:!gpu},async t=>{
  const page=await profile(t);
  const el=id=>page.locator('#'+id);
  await page.goto(game.replace('?notebook=','?watch=puya'),{waitUntil:'domcontentloaded'});
  await ready(page);
  await page.getByRole('slider',{name:'Visit timeline'}).waitFor();
  // At the seventh moment the bill touches the flower on this visit.
  for (let i=0;i<6;i++) await page.getByRole('button',{name:'Next moment'}).click();
  await page.getByRole('button',{name:'Take photo'}).click();
  await el('close-notebook').filter({hasText:'View entry'}).waitFor();
  await page.locator('#close-frame .find-stamp[data-painted=true]').waitFor();
  assert.match(await el('close-badge').innerText(),/2 new field records · 2 \/ 225 found/);
  await shot(page,'hummingbird-discovery');
  await el('close-notebook').click();
  await page.locator('#notebook-companions button').click();
  assert.equal(await el('notebook-species').inputValue(),'plant:puya-clava-herculis');
  // The stamp is sized against a fresh blob URL after swapping subjects.
  await el('notebook-image').evaluate(image=>image.decode());
  await page.locator('#notebook-print .first-find').waitFor({state:'visible'});
  await page.locator('#notebook-companions button').click();
  assert.equal(await el('notebook-species').inputValue(),'metaltail');
  await page.keyboard.press('Escape');
  assert.ok(await el('close-up').isVisible());
});

// Seed the old page shape directly, without a photoId on first and last.
// No originals remain in the gallery. Every page still owns its kept print.
test('a full life list from older notebook pages keeps the first stamp, notes and a way back to records',async t=>{
  const page=await profile(t);
  const el=id=>page.locator('#'+id);
  await page.route('**/js/app.js',route=>route.fulfill({contentType:'text/javascript',body:''}));
  await page.goto(game+'journal');
  await page.evaluate(async()=>{
    const {encodePhoto,notebookIds}=await import('./js/photo-storage.js');
    const {species}=await import('./js/nature-guide.js');
    const {makeWildlifeNotebook}=await import('./js/wildlife-notebook.js');
    await notebookIds();
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=32;
    const images=await encodePhoto(canvas);
    await new Promise((resolve,reject)=>{
      const request=indexedDB.open('cajas-expedition-photos');
      request.onsuccess=()=>{
        const db=request.result,tx=db.transaction('wildlife-pages','readwrite');
        let number=0;
        for(const {id,name} of species.values()){
          const first={takenAt:id==='rabbit'?1000:number,place:'Toreadora',origin:'Field'};
          const featured={...first,...images,id:++number,speciesId:id,name};
          tx.objectStore('wildlife-pages').put({id,name,first,last:first,featured,observations:1,note:'Old field note'});
        }
        tx.oncomplete=()=>{db.close();resolve();};
        tx.onabort=()=>reject(tx.error);
      };
      request.onerror=()=>reject(request.error);
    });
    const world={centerX:0,depth:42000,width:50000,baseElevation:3000,
      sampleWaterLevel:()=>undefined,sampleHeight:()=>914};
    makeWildlifeNotebook({world,locate:()=>'Toreadora',currentPoint:()=>({x:2890,z:-2260,mode:'walk'})}).open('journal');
  });
  await el('notebook-home').waitFor();
  assert.equal(await el('notebook-total').innerText(),'225 / 225 found');
  assert.match(await el('notebook-lead').innerText(),/life list is complete/i);
  await el('notebook-latest').click();
  assert.equal(await el('notebook-species').inputValue(),'rabbit');
  await el('notebook-image').evaluate(img=>img.decode());
  assert.ok(await page.locator('#notebook-print .first-find').isVisible());
  assert.equal(await el('notebook-note').inputValue(),'Old field note');
  await el('notebook-suggestion').click();
  assert.equal(await el('notebook-grid').locator('button').count(),225);
  await el('notebook-search').fill('Toreadora');
  assert.equal(await el('notebook-grid').locator('button').count(),225);
});

test('the five shrub clues lead to the real perch or nectar plant in a bird habitat',async t=>{
  const page=await profile(t);
  const el=id=>page.locator('#'+id);
  const shrubs=['fuchsia-vulcanica','ribes-lehmannii','viburnum-triphyllum','miconia-salicifolia','hesperomeles-obtusifolia'];
  await page.goto(game+'plant:'+shrubs[0],{waitUntil:'domcontentloaded'});
  await ready(page);
  for(const [i,key] of shrubs.entries()) {
    const id='plant:'+key;
    await el('notebook-entry').waitFor();
    if(i)await el('notebook-species').selectOption(id);
    assert.equal(await el('notebook-species').inputValue(),id);
    await el('notebook-watch').click();
    await page.waitForFunction(()=>document.getElementById('wildlife-notebook').open===false ||
      document.getElementById('notebook-status').textContent.includes('No suitable'));
    assert.equal(await page.evaluate(()=>cajasExplorer.getBirds().study),id,'Watch for '+id);
    await page.locator('#photo-frame[data-focus=new], #photo-frame[data-focus=known]').waitFor({timeout:20000});
    await page.keyboard.press('Space');
    await waitForShot(page,i+1);
    const saved=await page.evaluate(async()=>[...await (await import('./js/photo-storage.js')).notebookIds()]);
    if (i===3 || !saved.includes(id))await shot(page,'shrub-'+key);
    assert.ok(saved.includes(id),id+' missing from '+saved.join(', '));
    assert.equal(await el('camera-notebook').getAttribute('data-species'),id);
    await page.keyboard.press('j');
    await el('notebook-note').waitFor();
    assert.ok(await el('notebook-field-mark').isVisible());
    assert.equal(await el('notebook-species').inputValue(),id);
  }
});
