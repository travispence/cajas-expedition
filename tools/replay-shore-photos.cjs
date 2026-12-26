const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { mkdir, mkdtemp, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { parseArgs } = require('node:util');

const { values } = parseArgs({ options: {
  url: { type: 'string' }, out: { type: 'string' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help) {
  console.log(`Usage: node tools/replay-shore-photos.cjs [--url URL] [--out DIRECTORY]

Replay actual field camera and gallery interactions in a fresh WebGL browser.
Photograph Andean teal at Toreadora, Unidas and Luspa, reframe the 32-bird crowd,
and verify the guided Unidas photograph remains a separate objective.
URL defaults to http://127.0.0.1:8794/experiments/flight/. Output defaults to a temporary directory.
Install Playwright or set PLAYWRIGHT_MODULE to its path. Use CAJAS_BROWSER_CHANNEL
for an installed browser (for example, chrome).`);
  process.exit(0);
}

const url = new URL(values.url ?? 'http://127.0.0.1:8794/experiments/flight/');
assert.ok(['http:', 'https:'].includes(url.protocol), 'Use an HTTP preview URL.');
let chromium;
try {
  const modulePath = process.env.PLAYWRIGHT_MODULE;
  ({ chromium } = require(modulePath ? resolve(modulePath) : 'playwright'));
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  throw new Error('Install Playwright separately or set PLAYWRIGHT_MODULE to its path.', { cause: error });
}

// Dry bank stations from the ordinary route overlook (Unidas) and Places (Luspa).
const stations = {
  Unidas: { x: 3488.7, z: -3094.24, heading: 1.1710425174657146, pitch: -.22645368473661232 },
  Luspa: { x: -848.64, z: 692.61, heading: -1.4654194797171143, pitch: -.2139775327602144 },
};
const hashedModules = new Set([
  'app.js', 'field-camera.js', 'photo-wildlife.js', 'lagoon-wildlife.js',
  'shore-habitat.js', 'shore-reeds.js', 'software-renderer.js', 'world.js',
]);

// The optional probe places the hiker and reads the loaded scene. The game handles aim and shutter.
const probe = `
window.shorePhotoQA = (() => {
  function place({x,z,heading,pitch}) {
    if (world.sampleWater(x,z) || world.streams?.contains(x,z)) throw Error('Photo station is wet');
    placePilot({mode:'walk',x,z,heading,pitch,y:world.sampleHeight(x,z)+1.85});
    return world.worldToGeo(x,z);
  }
  function flock() {
    const state = lagoonWildlife.diagnostics();
    const states = {};
    const observer = tealCameraObserver || pilot;
    let wet=0, outside=0, nearest=Infinity;
    for (const duck of state.flock) {
      states[duck.state]=(states[duck.state]||0)+1;
      if (duck.state==='swim') {
        if (world.sampleWater(duck.x,duck.z)) wet++; else outside++;
        nearest=Math.min(nearest,Math.hypot(duck.x-observer.x,duck.z-observer.z));
      }
    }
    return {
      lake: state.lake, density: state.density, drawn: state.drawn, states, wet, outside,
      closestSwimmerMetres: Number.isFinite(nearest) ? nearest : null,
      foragingRoutes: state.forageRoutes?.find(route => route.lake === state.lake)?.tracks.length ?? 0,
      simulationTime: state.simulationTime ?? null,
      position: {x:pilot.x,y:pilot.y,z:pilot.z,heading:pilot.heading,pitch:pilot.pitch},
    };
  }
  function targets() {
    camera.updateMatrixWorld();
    const shot = document.getElementById('photo-frame').getBoundingClientRect();
    const canvas = renderer.domElement.getBoundingClientRect();
    return [...lagoonWildlife.photoTargets()].map(t => {
      const p=t.center.clone().project(camera);
      const x=canvas.left+(p.x+1)*canvas.width/2,y=canvas.top+(1-p.y)*canvas.height/2;
      return {x,y,ndc:[p.x,p.y,p.z],distance:t.center.distanceTo(camera.position),state:t.state,place:t.place,
        centerDistance:Math.hypot((x-shot.left)/shot.width-.5,(y-shot.top)/shot.height-.5),
        safe:p.z<1 && p.z>=-1 && x>shot.left+9 && x<shot.right-9 && y>shot.top+9 && y<shot.bottom-9};
    });
  }
  function matchedToreadoraAim() {
    const path = new THREE.EllipseCurve(2923.39,-2473.82,8.6,2.6,0,2*Math.PI,false,-1.7743);
    const a=path.getPointAt(.205),b=path.getPointAt(.278),lake=world.lakes.find(l=>l.name==='Toreadora');
    const worldPoint=[(a.x+b.x)/2,lake.worldY+.12,(a.y+b.y)/2];
    camera.updateMatrixWorld();
    const p=new THREE.Vector3(...worldPoint).project(camera),rect=renderer.domElement.getBoundingClientRect();
    const x=rect.left+(p.x+1)*rect.width/2,y=rect.top+(1-p.y)*rect.height/2;
    const frame=document.getElementById('photo-frame').getBoundingClientRect();
    return {x,y,worldPoint,safe:x>frame.left+3&&x<frame.right-3&&y>frame.top+3&&y<frame.bottom-3};
  }
  function cameraPose() {
    return {position:camera.position.toArray(),look:camera.getWorldDirection(new THREE.Vector3()).toArray(),fov:camera.fov};
  }
  async function latest() {
    const store=await import(new URL('./photo-storage.js',import.meta.url));
    const {id,subjects,place,zoom,fileName,takenAt}= (await store.listPhotos())[0];
    const page=(await store.listNotebookPages()).find(entry=>entry.id==='teal');
    return {id,subjects,place,zoom,fileName,takenAt,notebook:page&&{id:page.id,first:page.first,featured:page.featured?.id}};
  }
  async function routeStation(s) {
    const data=await fetch(new URL('../data/routes.json',import.meta.url)).then(r=>r.json());
    const hike=makeHike(data), p=hike.at(s);
    return place({...p,heading:bearing(p,hike.at(Math.min(s+2,hike.end.s))),pitch:-.04});
  }
  return {place,flock,targets,latest,routeStation,matchedToreadoraAim,cameraPose};
})();
`;
(async()=>{
  const out = values.out ? resolve(values.out) : await mkdtemp(join(tmpdir(), 'cajas-shore-photos-'));
  await mkdir(out, { recursive: true });
  console.log('Capturing to ' + out);
  const viewport = { width: 1000, height: 680 };
  const report = {
    url: url.href, startedAt: new Date().toISOString(), viewport,
    usesPlacementHarness: ['Unidas', 'Luspa', 'guided route stations'], modules: {}, shots: [], errors: [],
  };
  const browser = await chromium.launch({ channel: process.env.CAJAS_BROWSER_CHANNEL || undefined });
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  page.on('pageerror',e=>report.errors.push(e.message));
  const click=id=>page.locator(id).click();
  const show=id=>page.locator(id).waitFor({state:'visible'});
  const hide=id=>page.locator(id).waitFor({state:'hidden'});
  const flock=()=>page.evaluate(()=>shorePhotoQA.flock());
  const journey=()=>page.evaluate(()=>cajasExplorer.getExpedition());
  const frame=()=>page.evaluate(()=>new Promise(requestAnimationFrame));
  async function waitFlock(lake,count,minWet) {
    await page.waitForFunction(({lake,count,minWet})=>{
      const state=shorePhotoQA.flock();
      return state.lake===lake&&state.density===count&&state.drawn>0&&state.wet>=minWet;
    },{lake,count,minWet},{timeout:35000});
    const info=await flock();assert.equal(info.outside,0,`${lake} swimming outside mapped water`);
    assert.equal(Object.values(info.states).reduce((a,b)=>a+b,0),count);
    return info;
  }
  async function position(name) {
    const site=stations[name];
    const geo=await page.evaluate(site=>shorePhotoQA.place(site),site);
    return {...site,geo};
  }
  async function aim(nearFirst = false, avoid = null) {
    const targets=await page.evaluate(()=>shorePhotoQA.targets());
    const choices=targets.filter(t=>t.safe&&t.state==='swim').sort((a,b)=>nearFirst?a.distance-b.distance:a.centerDistance-b.centerDistance||a.distance-b.distance);
    if (avoid && choices.length > 1 && Math.abs(choices[0].distance-avoid.distance)<1) choices.shift();
    const target=choices[0];
    if(target){await page.mouse.move(1,1);await page.mouse.click(target.x,target.y);await frame();}
    return target;
  }
  async function extract(label) {
    await click('#camera-gallery');
    await show('#photo-gallery');
    await page.locator('#gallery-grid button').first().click();
    const caption = await page.locator('#gallery-place').innerText();
    const record = await page.evaluate(()=>shorePhotoQA.latest());
    const image=await page.locator('#gallery-image').evaluate(async img=>{
      const blob=await fetch(img.src).then(r=>r.blob());
      return new Promise((resolve,reject)=>{const fr=new FileReader();fr.onload=()=>resolve(fr.result.split(',')[1]);fr.onerror=reject;fr.readAsDataURL(blob);});
    });
    const file=label+'.png';
    await writeFile(join(out,file),Buffer.from(image,'base64'));
    await click('#gallery-close');
    await hide('#photo-gallery');
    return {file,caption,record};
  }
  async function shoot(name,count,{position:site,preset=6,keepOpeningAim=false,minWet=3,label}={}) {
    await show('#field-camera');
    const opened=await waitFlock(name,count,minWet);
    let target=keepOpeningAim ? null : await aim();
    await click('[data-photo-zoom="'+preset+'"]');
    let matchedAim;
    if (name==='Toreadora' && count===8) {
      matchedAim=await page.evaluate(()=>shorePhotoQA.matchedToreadoraAim());
      if(matchedAim.safe) {await page.mouse.move(1,1);await page.mouse.click(matchedAim.x,matchedAim.y);await frame();}
    }
    if(!keepOpeningAim) target=await aim() ?? target;
    if (count===32) {
      await click('[data-photo-zoom="1"]');
      target=await aim(true)??target;
      await click('[data-photo-zoom="6"]');
    }
    let recognized=false, status, cameraPose, attemptUsed;
    for(let attempt=0;attempt<3&&!recognized;attempt++){
      if (attempt) {
        await click('[data-photo-zoom="1"]');
        target=await aim(true,attempt>1?target:null)??target;
        await click('[data-photo-zoom="6"]');
      }
      const prior=await page.locator('#camera-count').innerText();
      cameraPose=await page.evaluate(()=>shorePhotoQA.cameraPose());
      await click('#photo-shutter');
      await page.waitForFunction(prior=>document.getElementById('camera-count').textContent!==prior && /Saved to|Photo saved/.test(document.getElementById('photo-status').textContent),prior,{timeout:35000});
      status=await page.locator('#photo-status').innerText();
      const recent=await page.evaluate(()=>shorePhotoQA.latest());
      recognized=recent.subjects.some(s=>s.speciesId==='teal'&&s.place===name&&s.origin==='Field');
      attemptUsed=attempt+1;
      if(!recognized) console.log(name, 'reframing after shutter', attempt+1, status);
    }
    const stored=await extract(label??name.toLowerCase()+'-'+count);
    const after=await flock();
    const row={name,count,site,opened,after,aimedDistance:target?.distance??null,matchedAim,cameraPose,attemptUsed,recognized,status,...stored,journey:await journey()};
    report.shots.push(row);
    assert(recognized,`${name} species and location ownership`);
    assert.equal(after.outside,0);
    assert.equal(stored.caption,name);
    console.log(name, count, `swimming ${opened.wet}, drawn ${opened.drawn}, lens ${stored.record.zoom}×`, status);
    await click('#photo-back');
    await hide('#field-camera');
    return row;
  }
  try {
    const fileName = target => target.pathname.split('/').at(-1);
    await page.route(target => target.origin === url.origin && hashedModules.has(fileName(target)), async route => {
      const name = fileName(new URL(route.request().url()));
      const response = await route.fetch();
      const body = await response.body();
      report.modules[name] = {
        sha256: createHash('sha256').update(body).digest('hex'),
        httpStatus: response.status(), readAt: new Date().toISOString(),
      };
      await route.fulfill({ response, body: name === 'app.js' && response.ok() ? body.toString('utf8') + '\n' + probe : body });
    });
    await page.addInitScript(()=>localStorage.setItem('cajas-explorer-preferences-v2',JSON.stringify({walkFirstPerson:true,sound:false,quality:'low',tealCount:8})));
    const response = await page.goto(url.href, {waitUntil:'domcontentloaded'});
    assert.ok(response?.ok(), 'The preview did not return a successful response.');
    await page.waitForFunction(() => window.cajasExplorer?.getState().ready ||
      document.getElementById('fatal-error')?.hidden === false, null, { timeout: 110000 });
    if (await page.locator('#fatal-error').isVisible()) throw new Error(await page.locator('#fatal-error').innerText());
    assert.equal(await page.evaluate(()=>cajasExplorer.getState().renderer), 'webgl', 'Use hardware WebGL for this replay.');
    await show('#journey-book');
    await click('#book-free');
    await hide('#journey-book');
    assert.equal((await journey()).active,false);
    // Support both the separate shore tool in the comparison build and
    // the current guide. Exercise the actual UI in the same outing.
    const guide=await page.locator('#guide-shore').count();
    const shorePath=guide ? 'Tools → Wildlife → Teal camera' : 'Tools → Watch teals';
    async function teals(){
      await click('#tools-toggle');
      if(guide)await click('#lab-toggle');
      await click(guide?'#guide-shore':'#watch-teals');
      await show('#field-camera');
    }
    await teals();
    await shoot('Toreadora',8,{keepOpeningAim:true,preset:3,position:{via:'Free Explore → '+shorePath}});
    for(const name of ['Unidas','Luspa']){
      const site=await position(name);
      await waitFlock(name,8,3);
      await click('#photo-open');
      await shoot(name,8,{position:site});
    }
    await click('#tools-toggle');await click('#settings-toggle');
    const grouped=await page.locator('#settings-nav [data-group="wildlife"]').count();
    if(grouped)await click('#settings-nav [data-group="wildlife"]');
    else await page.locator('#settings-panel summary').filter({hasText:'Wildlife & sound'}).click();
    await page.locator('#teal-count').selectOption('32');
    await click(grouped?'#game-exit':'[data-close="settings-panel"]');
    await teals();
    await shoot('Toreadora',32,{keepOpeningAim:true,preset:3,minWet:17,position:{via:'Settings 32 → '+shorePath}});
    await click('#journal-open');
    await show('#journey-book');
    await click('#book-start');
    await hide('#journey-book');
    async function reach(station, next) {
      await page.evaluate(s=>shorePhotoQA.routeStation(s),station);
      await page.keyboard.down('w');
      try { await page.waitForFunction(next=>window.cajasExplorer.getExpedition().next===next,next,{timeout:5000}); }
      finally { await page.keyboard.up('w'); }
    }
    await reach(80,'unidas');
    await reach(998,'photo');
    const guidedBefore=await journey();
    assert.equal(guidedBefore.active,true);
    assert.equal(guidedBefore.next,'photo');
    await teals();
    const guidedPhoto=await shoot('Toreadora',32,{keepOpeningAim:true,preset:3,minWet:17,label:'guided-toreadora-32',position:{via:'Journal → Start expedition → '+shorePath}});
    const guidedAfter=await journey();
    assert.deepEqual(guidedAfter.completed,guidedBefore.completed);
    assert.equal(guidedAfter.next,guidedBefore.next);
    assert.deepEqual(guidedPhoto.journey.completed,guidedBefore.completed);
    await click('#journey-action');
    await show('#field-camera');
    assert.equal(await page.locator('#camera-subject').innerText(),'Unidas');
    await click('#photo-shutter');
    await page.waitForFunction(()=>window.cajasExplorer.getExpedition().next==='ridge',null,{timeout:30000});
    await hide('#field-camera');
    const awarded=await journey();
    const ownPhoto=await page.evaluate(()=>shorePhotoQA.latest());
    assert.equal(ownPhoto.place,'Unidas');
    assert.equal(awarded.journal.find(entry=>entry.id==='photo').subject,'unidas');
    report.guided={before:guidedBefore,afterTeal:guidedAfter,afterLandscape:awarded,ownPhoto};
    console.log('Guided ownership: the teal photo leaves the objective pending. The lake photograph awards Unidas.');
    assert.deepEqual(report.errors,[]);
  } catch(error){report.failure=String(error.stack||error);throw error;}
  finally{
    report.finishedAt = new Date().toISOString();
    await writeFile(join(out,'trace.json'), JSON.stringify(report,null,2)+'\n');
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
