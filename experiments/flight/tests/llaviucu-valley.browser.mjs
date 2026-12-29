// Run against a fresh start.mjs. CAJAS_CANVAS=1 repeats on the software renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {visits,visitLink} from '../js/llaviucu/site.js';
import {valleyBirds} from '../js/llaviucu/birds-evidence.js';
import {birdGuide} from '../js/avifauna/guide.js';
import {lakeLife} from '../js/llaviucu/lake-transect.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const base='http://127.0.0.1:'+(process.env.CAJAS_PORT??8794)+'/experiments/flight/';
const software=process.env.CAJAS_CANVAS==='1';
const desktop={width:1280,height:800},mobile={width:390,height:844};

test('a Llaviucu outing connects birdwatching, field signs, the old estate and life below the lake',async t=>{
  const browser=await chromium.launch({channel:'chrome',timeout:180000,args:[
    '--disable-gpu-shader-disk-cache',software?'--disable-webgl':'--use-angle=metal',
  ]});
  const errors=[];
  const page=await browser.newPage({viewport:desktop,hasTouch:true,reducedMotion:'reduce'});
  const el=id=>page.locator('#'+id),click=id=>el(id).click();
  const press=key=>page.keyboard.press(key);
  const proof=async name=>{
    if(!process.env.CAJAS_PROOF)return;
    if(name!=='issue')await page.waitForFunction(()=>[...document.querySelectorAll('.journal-specimen')].every(el=>{
      const box=el.getBoundingClientRect();
      return !box.height || box.top>=innerHeight || box.bottom<=0 || el.dataset.ready;
    }));
    await page.screenshot({path:process.env.CAJAS_PROOF+'/'+name+'.jpg',quality:94});
  };
  t.after(async()=>{
    try{
      if(!t.passed){
        console.log(await page.evaluate(()=>[document.activeElement?.id,document.querySelector('dialog[open]')?.id,
          ...['focus-caption','close-feedback','discovery-title','notebook-place-note'].map(id=>document.getElementById(id)?.innerText),
          window.cajasExplorer?.getCloseUp(),window.cajasExplorer?.getSound()?.foxCalls]));
        await proof('issue');
      }
    }finally{await browser.close();}
    assert.deepEqual(errors,[]);
  });
  page.setDefaultTimeout(45000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
  page.on('console',m=>{if(/shader error|GL_INVALID|INVALID_OPERATION/i.test(m.text()))errors.push(m.text().slice(0,350));});
  await page.addInitScript(()=>{
    window.audioStarts=[];
    window.Audio=class extends Audio{
      constructor(...args){
        super(...args);this.muted=true;
        this.addEventListener('playing',()=>window.audioStarts.push(this.currentSrc));
      }
    };
  });
  const pose=()=>page.evaluate(()=>{
    const {x,y,z,mode,walkFirstPerson}=cajasExplorer.getState();
    return {x,y,z,mode,walkFirstPerson};
  });
  const visit=async key=>{
    await page.evaluate(href=>document.querySelector('#field-walk-directory a[href="'+href+'"]').click(),visitLink(key));
    await page.waitForFunction(({x,hour})=>cajasExplorer.getState().x===x &&
      Math.abs(cajasExplorer.getWeather().hour-hour)<.02,visits[key]);
    assert.equal(page.url(),base);
  };
  const camera=async()=>{
    await el('world-canvas').focus();await press('p');
    await el('photo-shutter').waitFor();
  };
  const closeCamera=async()=>{
    await press('Escape');
    await el('photo-shutter').waitFor({state:'hidden'});
  };
  async function fromJournal(id){
    await click('tools-toggle');await click('tools-notebook');await el('notebook-home').waitFor();
    await click('notebook-plants');
    await el('notebook-grid').locator('button').first().click();
    await el('notebook-species').selectOption(id);
    assert.equal(await el('notebook-visit').innerText(),'Visit Llaviucu');
    await click('notebook-visit');
    await el('wildlife-notebook').waitFor({state:'hidden'});
  }
  async function photograph(key,group,name,zoom){
    await camera();
    await press(zoom===12?'4':'3');
    await page.waitForFunction(({group,zoom})=>document.getElementById('photo-zoom-value').innerText===zoom+'×' &&
      document.getElementById('focus-caption').innerText.toLowerCase().includes('unidentified '+group),{group,zoom});
    if(key==='fruit')assert.match(await el('camera-subject').innerText(),/Forest edge/);
    await proof(key+'-lens');
    await press('Space');
    await el('discovery-title').waitFor();
    assert.match(await el('discovery-title').innerText(),name);
    await press('j');await el('notebook-note').waitFor();
    await el('notebook-image').evaluate(img=>img.decode());
    assert.match(await el('notebook-name').innerText(),name);
    assert.match(await el('notebook-place-note').innerText(),/Llaviucu/);
    assert.match(await el('notebook-place-note').locator('a').first().getAttribute('href'),/^https:\/\//);
    if(key==='stream'){
      assert.equal(await el('notebook-place-note').locator('a').last().getAttribute('href'),'https://xeno-canto.org/1076849');
    }
    await proof(key+'-journal');
    if(key==='pasture'){
      await el('notebook-hear').waitFor();
      assert.match(await el('notebook-credit').innerText(),/Chile/);
      await click('notebook-hear');
      await page.waitForFunction(()=>window.audioStarts.some(url=>url.includes('llaviucu/')));
    }
    await press('Escape');
    await el('wildlife-notebook').waitFor({state:'hidden'});
    await closeCamera();
  }

  await page.goto(base,{waitUntil:'domcontentloaded',timeout:180000});
  await page.waitForFunction(()=>window.cajasExplorer?.getState().ready,null,{timeout:360000});
  assert.equal(await page.evaluate(()=>cajasExplorer.getState().renderer),software?'software':'webgl');
  await click('book-free');await el('journey-book').waitFor({state:'hidden'});
  await el('world-canvas').focus();await press('y');
  await page.selectOption('#archive-scene','inversion');
  await page.waitForFunction(()=>cajasExplorer.getWeather()?.archive?.name==='inversion');
  await click('weather-fold');
  const origin=await pose();
  await click('tools-toggle');await click('field-walks-toggle');
  await el('walk-search').fill('Llaviucu');
  const links=page.locator('#field-walk-directory a[href^="?watch=llaviucu-valley"]:visible');
  assert.equal(await links.count(),Object.keys(visits).length+2);
  await proof('directory');
  await links.filter({hasText:'Walk the Uku circuit'}).click();
  await el('valley-action').waitFor();
  assert.match(await el('valley-stage').innerText(),/Uku/);
  await click('valley-action');
  await page.waitForFunction(()=>cajasExplorer.getDescent()?.active);
  await proof('uku');
  await press('Enter');
  await page.waitForFunction(()=>!cajasExplorer.getDescent()?.active);
  assert.equal(await page.evaluate(()=>cajasExplorer.getWeather().archive?.name),'inversion');
  await visit('fruit');
  await el('visit-back').waitFor();
  await page.waitForFunction(()=>cajasExplorer.getBirds().llaviucu?.some(b=>b.id==='mountain-toucan'));
  assert.equal((await pose()).x,visits.fruit.x);
  await photograph('fruit','bird',/Mountain-Toucan/i,12);
  await click('tools-toggle');await click('tools-notebook');await el('notebook-home').waitFor();
  assert.match(await el('notebook-valley').innerText(),/Llaviucu/);
  assert.match(await el('notebook-local-birds').innerText(),/Toucan/);
  await proof('outing');
  await click('notebook-birds');await el('notebook-search').fill('Llaviucu');
  // An inferred neighbour can call during the walk. Its saved place can
  // add a search result without changing the documented valley list.
  const matches=await page.locator('#notebook-grid button').evaluateAll(buttons=>
    buttons.map(b=>[b.dataset.entry,b.dataset.number,b.dataset.state]));
  const found=new Set(matches.map(([id,number])=>id??birdGuide[number-1]?.id));
  for(const id of valleyBirds.keys())assert.ok(found.has(id),id);
  for(const [id,n,state] of matches){
    if(!valleyBirds.has(id??birdGuide[n-1]?.id))assert.notEqual(state,'unknown');
  }
  await page.locator('#notebook-grid button[data-number="62"]').click();
  assert.doesNotMatch(await el('notebook-name').innerText(),/Trogon/);
  assert.equal(await el('notebook-visit').innerText(),'Visit Llaviucu');
  await click('notebook-visit');
  await page.waitForFunction(()=>cajasExplorer.getBirds().llaviucu?.some(b=>b.id==='masked-trogon'));
  assert.equal((await pose()).x,visits.shade.x);

  await fromJournal('plant:orchid');
  await page.waitForFunction(x=>cajasExplorer.getState().x===x,visits.epiphyte.x);
  await photograph('epiphyte','plant',/Odontoglossum/i,6);
  await visit('pasture');
  await page.waitForFunction(()=>cajasExplorer.getSound()?.foxCalls>0);
  await photograph('pasture','animal',/Culpeo/i,6);
  await visit('coati');
  await page.waitForFunction(()=>cajasExplorer.getLlaviucu().fauna.some(a=>a.id==='mountain-coati'));
  assert.ok(!(await page.evaluate(()=>cajasExplorer.getLlaviucu().fauna.some(a=>a.id==='culpeo'))));
  assert.ok(!(await page.evaluate(()=>cajasExplorer.getHeard().some(c=>c.key==='mammal:culpeo'))));
  await visit('stream');
  await photograph('stream','animal',/Zurucucho/i,12);

  await visit('brewery');
  await camera();await el('camera-encounter').waitFor();
  assert.match(await el('camera-encounter').innerText(),/Cervecería/);
  await proof('walls');await click('camera-encounter');
  await page.waitForFunction(()=>cajasExplorer.getCloseUp()?.page===1);
  assert.ok(await el('close-notebook').isHidden());
  await proof('dairy');
  await press('d');
  assert.match(await el('close-hint').innerText(),/Goerke/);
  await proof('brewery');
  await page.setViewportSize(mobile);
  await page.locator('#close-actions button').last().tap();
  assert.match(await el('close-hint').innerText(),/1996/);
  assert.ok(await el('close-up').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await proof('ferns-mobile');
  await el('close-return').tap();
  await page.setViewportSize(desktop);await closeCamera();

  await visit('lake');
  const state=()=>page.evaluate(()=>cajasExplorer.getCloseUp());
  await page.waitForFunction(()=>cajasExplorer.getCloseUp()?.clear);
  assert.equal((await state()).paused,true);
  assert.ok(await el('close-study').isHidden());
  for(const [i,p] of lakeLife(0).entries()){
    if(i)await press('d');
    await page.waitForFunction(id=>{
      const a=cajasExplorer.getCloseUp();
      return a?.id===id && a.clear && !a.pending;
    },p.id);
    assert.equal((await state()).known,false);
    if(p.id==='boeckella'){
      await page.setViewportSize(mobile);await page.locator('#close-actions .close-primary').tap();
    }else await press('c');
    await page.waitForFunction(()=>cajasExplorer.getCloseUp()?.known);
    assert.equal((await state()).count,i+1);
    if(['rainbow-trout','helicopsyche','daphnia','boeckella'].includes(p.id))await proof(p.id);
  }
  await el('close-notebook').tap();await el('notebook-note').waitFor();
  assert.match(await el('notebook-latin').innerText(),/Boeckella/);
  assert.match(await el('notebook-place-note').innerText(),/Llaviucu/);
  await proof('plankton-journal');
  await page.getByRole('button',{name:'Close field journal'}).tap();await el('close-return').tap();
  await page.setViewportSize(desktop);
  await camera();await el('camera-encounter').waitFor();
  assert.match(await el('camera-encounter').innerText(),/Below Llaviucu/);
  await click('camera-encounter');
  await page.waitForFunction(()=>cajasExplorer.getCloseUp()?.count===8);
  await click('close-return');await closeCamera();
  await fromJournal('daphnia');
  await page.waitForFunction(()=>cajasExplorer.getCloseUp()?.id==='daphnia' && cajasExplorer.getCloseUp()?.clear);
  assert.equal((await state()).known,true);
  await click('close-return');
  await click('visit-back');
  await page.waitForFunction(()=>cajasExplorer.getWeather()?.archive?.name==='inversion');
  assert.deepEqual(await pose(),origin);
  const saved=await page.evaluate(async()=>{
    const {listNotebookPages}=await import('./js/photo-storage.js');
    return (await listNotebookPages()).map(p=>[p.id,p.last.gamePoint?.x]);
  });
  for(const {id} of lakeLife(0))assert.equal(new Map(saved).get(id),visits.lake.x,id);
});
