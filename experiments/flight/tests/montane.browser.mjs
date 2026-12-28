// Run against the local player with Chrome and Playwright, as in controls.browser.mjs.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {forestEdge,montaneStart} from '../js/montane/trees.js';
import {wetlandStart} from '../js/montane/wetland.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const port=process.env.CAJAS_PORT||process.env.SVG_WORKBENCH_PORT||8794;
const game=`http://127.0.0.1:${port}/experiments/flight/`,walk=game+'llaviucu/index.html';
let browser;
before(async()=>{browser=await chromium.launch({channel:'chrome'});});
after(async()=>browser?.close());

async function profile(t,options={}){
  const page=await browser.newPage({viewport:{width:1140,height:750},reducedMotion:'reduce',...options});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
  page.setDefaultTimeout(60000);
  t.after(async()=>{await page.close();assert.deepEqual(errors,[]);});
  return page;
}
const ready=page=>page.waitForFunction(()=>window.cajasExplorer?.getState().ready,null,{timeout:180000});
const status=page=>page.evaluate(()=>window.cajasExplorer.getState());
const loaded=page=>page.waitForFunction(()=>!document.getElementById('play').disabled);

test('both valley spellings find the walk and the main Ruta 7 entry starts on foot',async t=>{
  const page=await profile(t);
  await page.goto(game+'?walks');
  await ready(page);
  const search=page.getByRole('searchbox');
  for(const word of ['llaviucu','llaviuco']){
    await search.fill(word);
    assert.ok(await page.locator('.walk-start[href="./llaviucu/index.html"]').isVisible());
    assert.ok(await page.locator('.walk-alternates a[href="?watch=turquoise-jay"]').isVisible());
  }
  for(const word of ['Andean Guan','Pava andina','Llaviucu guan','Llaviuco guan']){
    await search.fill(word);
    assert.ok(await page.locator('.walk-alternates a[href="?watch=andean-guan"]').isVisible());
  }
  await search.fill('montane');
  await page.locator('.walk-start[href="?watch=montane"]').click();
  await ready(page);
  const start=await status(page);
  assert.equal(start.mode,'walk');
  assert.equal(start.walkFirstPerson,true);
  assert.ok(Math.hypot(start.x-montaneStart.x,start.z-montaneStart.z)<.2);
  await page.keyboard.down('w');
  try{
    await page.waitForFunction(({x,z})=>{
      const s=window.cajasExplorer.getState();
      return Math.hypot(s.x-x,s.z-z)>1;
    },{x:start.x,z:start.z});
  }finally{await page.keyboard.up('w');}
  assert.ok(Math.abs((await status(page)).clearance-1.85)<.1);
});

for(const [slug,pose,ids,zoom=3,options] of [
  ['cushions',wetlandStart,['plantago-rigida','firmoss']],
  ['montane-edge',forestEdge,['barnadesia']],
  ['montane-edge',forestEdge,['barnadesia'],6,{viewport:{width:390,height:844},isMobile:true,hasTouch:true}],
]){
  test(`the ${slug} start lets a walker photograph and identify plants at ${zoom}×`,async t=>{
    const page=await profile(t,options);
    const loaded=new Set();
    page.on('requestfinished',request=>{
      const file=new URL(request.url()).pathname.split('/').pop();
      for(const id of ids)if(file===id+'-0.glb' || file===id+'-1.glb')loaded.add(id);
    });
    await page.goto(game+'?watch='+slug);
    await ready(page);
    const start=await status(page);
    assert.equal(start.mode,'walk');
    assert.ok(Math.hypot(start.x-pose.x,start.z-pose.z)<.2);
    assert.ok(Math.abs(start.clearance-1.85)<.1);
    if(options?.hasTouch)await page.locator('#photo-open').tap();
    else await page.keyboard.press('p');
    if (options?.hasTouch) {
      // At phone width the 6× mark is halfway along the logarithmic slider.
      await page.locator('#photo-zoom').tap();
      assert.equal(parseFloat(await page.locator('#photo-zoom-value').innerText()),zoom);
    } else await page.locator(`[data-photo-zoom="${zoom}"]`).click();
    for(let i=0;i<200 && loaded.size<ids.length;i++)await page.waitForTimeout(100);
    assert.deepEqual(loaded,new Set(ids));
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.locator('#photo-shutter').click();
    await page.locator('#photo-status').filter({hasText:'Saved to your field notebook'}).waitFor();
    await page.locator('#photo-discovery[data-painted=true]').waitFor();
    if(slug==='cushions'){
      assert.match(await page.locator('#discovery-stage').innerText(),/new field records/i);
      assert.ok(parseInt(await page.locator('#discovery-total').innerText())>=2);
    }
    await page.locator('#photo-discovery').click();
    // The dialog opens before IndexedDB has populated its species list.
    await page.locator('#notebook-entry').waitFor({state:'visible'});
    const picker=page.locator('#notebook-species');
    if(slug==='cushions'){
      const first=await picker.inputValue();
      await page.locator('#notebook-companions button').first().click();
      assert.notEqual(await picker.inputValue(),first);
    }
    if(options?.hasTouch)assert.equal(await picker.inputValue(),'plant:barnadesia');
    for(const id of ids){
      await picker.selectOption('plant:'+id);
      assert.ok((await page.locator('#notebook-mark').innerText()).length>15);
      if(slug==='montane-edge')assert.match(await page.locator('#notebook-caption').innerText(),/Ruta 7/);
    }
  });
}

test('Llaviucu stops, guided advance, look controls, photos and the original three lessons',async t=>{
  const page=await profile(t);
  await page.goto(walk);
  await loaded(page);
  const play=page.locator('#play'),canvas=page.locator('canvas'),centre=page.locator('#reset-look');
  await play.click();
  await page.waitForFunction(()=>document.querySelector('[data-stop="1"]').ariaPressed==='true'
    && document.getElementById('play').textContent==='Walk');
  assert.equal(await page.locator('#title').innerText(),'Turquoise Jay');
  await canvas.focus();
  await page.keyboard.press('ArrowLeft');
  assert.ok(await centre.isVisible());
  await page.keyboard.press('Home');
  assert.ok(await centre.isHidden());
  await page.mouse.move(600,130);await page.mouse.down();
  await page.mouse.move(678,165);await page.mouse.up();
  await centre.click();
  assert.ok(await centre.isHidden());
  let last=-1;
  for(const [i,count] of [2,2,2,2,3,1].entries()){
    await page.locator(`[data-stop="${i}"]`).click();
    const metres=Number(await page.locator('#distance').inputValue());
    assert.ok(metres>last);last=metres;
    assert.equal(await page.locator('[aria-pressed=true]').count(),1);
    assert.equal(await page.locator('#walk-lesson').isVisible(),i>=3);
    await page.locator('#compare').click();
    await page.waitForFunction(n=>{
      const images=[...document.querySelectorAll('dialog[open] img')];
      return images.length===n && images.every(img=>img.naturalWidth>0 && img.alt.length>0);
    },count);
    await page.keyboard.press('Escape');
  }
  assert.equal(await play.innerText(),'Walk again');
  await play.click();
  await page.locator('#play').click();
  assert.ok(Number(await page.locator('#distance').inputValue())<6);
});

test('touch layouts keep the stopped subjects clear of controls, including after rotation',async t=>{
  const page=await profile(t,{isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
  await page.goto(walk+'?stop=bromeliad');await loaded(page);
  assert.equal(await page.locator('#title').innerText(),'A garden on bark');
  for(const [width,height] of [[390,844],[844,390],[360,640],[667,375]]){
    await page.setViewportSize({width,height});
    for(const i of [1,2,4]){
      await page.locator(`[data-stop="${i}"]`).tap();
      assert.equal(await page.locator('[aria-pressed=true]').getAttribute('data-stop'),String(i));
      assert.ok(await page.evaluate(()=>{
        const controls=document.querySelector('.walk');
        const b=controls.getBoundingClientRect();
        return controls.scrollWidth<=controls.clientWidth && b.bottom<=innerHeight &&
          b.right<=innerWidth && (b.top>innerHeight*.53 || b.right<innerWidth*.45);
      }));
    }
  }
});

test('the photographs remain available if the valley terrain cannot load',async t=>{
  const page=await profile(t);
  await page.route('**/llaviucu/terrain.json',route=>route.abort());
  await page.goto(walk+'?stop=gravel');
  await page.locator('#status').filter({hasText:'3D unavailable'}).waitFor();
  assert.ok(await page.locator('#play').isDisabled());
  await page.locator('#compare').click();
  await page.waitForFunction(()=>document.querySelector('dialog img')?.naturalWidth>0);
  assert.equal(await page.locator('dialog img').count(),3);
});
