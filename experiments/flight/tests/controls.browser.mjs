// With the local player running, run this separately from the dependency-free
// simulation suite. Playwright drives an isolated Chrome profile.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const port = process.env.CAJAS_PORT || process.env.SVG_WORKBENCH_PORT || 8794;
const url = `http://127.0.0.1:${port}/experiments/flight/`;
let browser;
before(async () => { browser = await chromium.launch({channel:'chrome'}); });
after(async () => { await browser?.close(); });

async function player(t, path = '', {canvas=false, init, ...options} = {}) {
  const engine = canvas ? await chromium.launch({channel:'chrome',args:['--disable-webgl']}) : browser;
  const page = await engine.newPage({viewport:{width:1100,height:740}, reducedMotion:'reduce', ...options});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    if(canvas)await engine.close();
    assert.deepEqual(errors, []);
  });
  page.setDefaultTimeout(35000);
  await page.bringToFront();
  if(init)await page.addInitScript(init);
  await page.goto(url + path, {timeout:120000});
  await page.waitForFunction(() => window.cajasExplorer?.getState().ready, null, {timeout:180000});
  await settle(page);
  return page;
}
const lockState = (page, expected) => page.waitForFunction(
  locked => locked ? document.pointerLockElement === document.querySelector('#world-canvas') : !document.pointerLockElement,
  expected, {timeout:15000}
);
// Wait for the landscape itself to receive clicks after the book closes.
const clickLandscape = (page,x,y) => page.locator('#world-canvas').click({position:{x,y}});
const view = page => page.evaluate(() => window.cajasExplorer.getView());
const settle = page => page.evaluate(() => new Promise(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

test('one click lets a walker turn through 360 degrees, then Escape frees the pointer', async t => {
  const page = await player(t);
  await page.locator('#book-free').click();
  await page.locator('#journey-book').waitFor({state:'hidden'});
  await clickLandscape(page,540,340);
  await lockState(page,true);
  let previous = await view(page), turn = 0;
  for(let i=1;i<=6;i++){
    // Continues well beyond the right edge of the 1100 px viewport.
    await page.mouse.move(540+500*i,340);
    await settle(page);
    const current = await view(page);
    const change = current.yaw-previous.yaw;
    turn += Math.atan2(Math.sin(change),Math.cos(change));
    previous = current;
  }
  assert.ok(turn > 2*Math.PI, 'the player can keep turning past north');
  await page.keyboard.press('Escape');
  await lockState(page,false);
  assert.equal(await page.locator('#journey-book').isVisible(),false);
});

test('the free pointer stays still after release and clicks belong to the map and camera', async t => {
  const page = await player(t);
  await page.locator('#book-start').click();
  const key = code => page.keyboard.press(code);
  const lock = async () => {
    await clickLandscape(page,490,340);
    await lockState(page,true);
  };
  await lock();
  await key('Alt');
  await lockState(page,false);
  const still = await view(page);
  await page.mouse.move(570,225);
  await page.mouse.move(720,285,{steps:3});
  await settle(page);
  assert.deepEqual(await view(page),still,'reaching for a button must not move the world');
  await lock();
  await key('m');
  await lockState(page,false);
  await page.locator('#map-toggle').click();
  await lock();
  await key('p');
  await lockState(page,false);
  await page.mouse.click(510,370);
  await page.getByRole('button',{name:'Zoom in',exact:true}).click();
  assert.equal(await page.evaluate(()=>document.pointerLockElement===null),true);
  assert.notEqual(await page.locator('#photo-zoom-value').innerText(),'1×');
  await key('Escape');
  await lock();
  await key('j');
  await lockState(page,false);
  await page.locator('#book-continue').click();
  await page.locator('#journey-book').waitFor({state:'hidden'});
  await lockState(page,false);
});

test('guided play leads for a new trip and on return, with one clear resume action', async t => {
  const page = await player(t);
  const focused = () => page.evaluate(() => document.activeElement.id);
  const key = value => page.keyboard.press(value);
  const home = page.locator('#home-panel');
  await home.waitFor();
  assert.equal(await focused(),'book-start');
  await key('Enter');
  await page.locator('#journey-strip').waitFor();
  await key('Escape');
  await home.waitFor();
  assert.equal(await focused(),'game-resume');
  assert.equal(await home.getByText('Back to expedition').isVisible(),false);
  await page.locator('#game-journal').click();
  assert.equal(await focused(),'book-continue');
  await key('Escape');
  assert.equal(await focused(),'game-journal');
  await key('Escape');
  await page.locator('#journey-book').waitFor({state:'hidden'});
  await page.reload({timeout:90000});
  await home.waitFor({timeout:120000});
  assert.equal(await focused(),'book-continue');
  await key('Enter');
  await page.locator('#journey-strip').waitFor();
});

test('Enter follows the trail hands-free and looking around keeps the walker on route', async t => {
  const page = await player(t);
  await page.locator('#book-start').click();
  await page.locator('#journey-strip').waitFor();
  await clickLandscape(page,480,340);
  await lockState(page,true);
  const action = page.locator('#journey-action');
  await page.keyboard.press('Enter');
  await settle(page);
  assert.equal(await action.innerText(),'Stop walking');
  const start = await page.evaluate(() => window.cajasExplorer.getState());
  const before = await view(page);
  await page.mouse.move(1100,340);
  await settle(page);
  const after = await view(page);
  const end = await page.evaluate(() => window.cajasExplorer.getState());
  assert.ok(Math.abs(after.yaw - before.yaw)>1,'can look to the side while walking');
  assert.ok(Math.hypot(end.x-start.x,end.z-start.z)>0,'still walking');
  // Wait for a real bend in Ruta 1. The hiker should turn without taking the
  // player's view along, even if the next keypress comes several seconds later.
  await page.waitForFunction(heading => {
    const hiker = window.cajasExplorer.getState();
    return Math.cos((hiker.heading-heading)*Math.PI/180) < .94;
  }, end.heading, {timeout:90000});
  assert.ok(Math.cos((await view(page)).yaw-after.yaw)>.99999,'keep looking in the same direction at a bend');
  assert.equal(await action.innerText(),'Stop walking');
  await page.keyboard.press('Enter');
  await settle(page);
  assert.equal(await action.innerText(),'Follow trail');
  await lockState(page,true);
  const stopped = await view(page);
  assert.ok(Math.cos(stopped.yaw-after.yaw)>.99999,'no snap back on manual takeover');
  await page.keyboard.press('Enter');
  await page.mouse.move(1600,340);
  const faceTrail = page.locator('#journey-hint').filter({hasText:/Double-click/});
  await faceTrail.waitFor();
  await page.mouse.dblclick(1600,340);
  await faceTrail.waitFor({state:'hidden'});
  await lockState(page,true);
  await page.keyboard.press('w');
  await settle(page);
  assert.equal(await action.innerText(),'Follow trail');
});

test('Controls leads with movement, teaches each device and returns to the active camera', async t => {
  const page = await player(t);
  const key = value => page.keyboard.press(value);
  const guide = page.locator('#mode-bindings');
  const selected = () => page.locator('.view-bindings [aria-pressed=true]').innerText();
  await page.locator('#home-panel').waitFor();
  await key('Shift+Slash');
  await guide.waitFor();
  assert.match(await guide.locator('dt').first().innerText(),/Walk|Move/);
  assert.match(await guide.innerText(),/Click .*lock/i);
  assert.match(await guide.innerText(),/Cut grass, bushes or reeds\s+C or right-click/i);
  assert.match(await guide.innerText(),/Smash a rock\s+Hold C or right-click/i);
  assert.match(await guide.innerText(),/Dig for treasure\s+Q or click Dig/i);
  assert.match(await page.locator('#shared-bindings').innerText(),/Enter/);
  for(const mode of ['Fly','Orbit','Camera']){
    await key('ArrowRight');
    assert.equal(await selected(),mode);
  }
  assert.match(await guide.innerText(),/Take photo\s+C/);
  await page.locator('.input-method label').filter({hasText:'Touch'}).click();
  assert.match(await guide.innerText(),/Pinch/i);
  await page.locator('.input-method label').filter({hasText:'Controller'}).click();
  assert.match(await guide.innerText(),/Right stick/i);
  assert.ok(await page.locator('#controller-guide').isVisible());
  await page.locator('.input-method label').filter({hasText:'Keyboard'}).click();
  await key('Escape');
  await page.locator('#book-free').click();
  await key('p');
  await page.locator('#photo-zoom-in').click();
  const zoom = await page.locator('#photo-zoom-value').innerText();
  await key('Shift+Slash');
  await guide.waitFor();
  assert.equal(await selected(),'Camera');
  await page.locator('#game-back').click();
  assert.equal(await page.locator('#journey-book').isVisible(),false);
  assert.equal(await page.locator('#photo-zoom-value').innerText(),zoom);
  await key('p');
  await page.locator('#field-camera').waitFor({state:'hidden'});
});

test('open panels own their keys and a click to dismiss never captures the mouse', async t => {
  const page = await player(t);
  const key = value => page.keyboard.press(value);
  await page.locator('#book-free').click();
  assert.match(await page.locator('#toast').innerText(),/Click .*Esc/i,'explain capture and release on first entry');
  const map = page.locator('#map-container');
  await key('Control+KeyM');
  assert.equal(await map.isVisible(),false,'leave browser shortcuts alone');
  await key('m');
  await map.waitFor();
  assert.ok(await map.locator(':focus').count(),'keyboard focus enters the map');
  await key('p');
  await key('j');
  assert.equal(await page.locator('#field-camera').isVisible(),false);
  assert.equal(await page.locator('#journey-book').isVisible(),false);
  await key('m');
  await map.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>document.activeElement.id),'world-canvas');
  await page.locator('#map-show-button').click();
  await key('Escape');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'map-show-button');
  await key('j');
  await page.locator('#journal-panel').waitFor();
  await key('j');
  await page.locator('#journey-book').waitFor({state:'hidden'});
  const clickWorld = () => page.mouse.click(475,365);
  await key('m');
  await clickWorld();
  await map.waitFor({state:'hidden'});
  await settle(page);
  await lockState(page,false);
  await page.locator('#tools-toggle').click();
  await clickWorld();
  await page.locator('#tools-popover').waitFor({state:'hidden'});
  await settle(page);
  await lockState(page,false);
  await page.locator('#tools-toggle').click();
  await page.locator('#places-toggle').click();
  await clickWorld();
  await page.locator('#places-panel').waitFor({state:'hidden'});
  await settle(page);
  await lockState(page,false);
  await clickWorld();
  await lockState(page,true);
});

test('the Canvas player keeps keyboard focus in play after the map and offers available activities', async t => {
  const page = await player(t,'',{canvas:true});
  const key = value => page.keyboard.press(value);
  assert.equal(await page.locator('body').getAttribute('data-renderer'),'software');
  await page.locator('#book-start').click();
  await key('m');
  await page.locator('#map-container').waitFor();
  await key('m');
  await key('Enter');
  await settle(page);
  assert.equal(await page.locator('#journey-action').innerText(),'Stop walking');
  await key('Enter');
  await key('Shift+Slash');
  await page.locator('#controls-panel').waitFor();
  await key('ArrowUp');
  await key('ArrowRight');
  assert.ok(await page.locator('.input-method [value=touch]').isChecked());
  await key('ArrowDown');
  assert.ok(await page.locator('.view-bindings [data-view=walk]:focus').count());
  await key('w');
  await key('ArrowLeft');
  await key('s');
  assert.ok(await page.locator('.view-bindings [data-view=walk]:focus').count());
  assert.ok(await page.locator('.input-method [value=keyboard]').isChecked());
  assert.doesNotMatch(await page.locator('#shared-bindings').innerText(),/Watch birds/i);
  await key('Escape');
  await key('b');
  assert.equal(await page.locator('#lab-panel').isVisible(),false);
  assert.match(await page.locator('#toast').innerText(),/graphics/i);
});

test('landscape touch keeps the map and tools usable without locking or moving the hiker', async t => {
  const page = await player(t,'',{hasTouch:true,isMobile:true,viewport:{width:640,height:360}});
  const tap = selector => page.locator(selector).tap();
  const reachable = selector => page.locator(selector).evaluate(button => {
    const rect = button.getBoundingClientRect();
    const center = document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
    return rect.height>=44 && rect.bottom<=innerHeight && button.contains(center);
  });
  await tap('#book-start');
  const location = () => page.evaluate(() => {
    const {x,z} = window.cajasExplorer.getState();
    return [x,z];
  });
  const start = await location();
  await page.touchscreen.tap(320,190);
  await settle(page);
  await lockState(page,false);
  await tap('#map-show-button');
  assert.ok(await reachable('#map-toggle'),'close the map without scrolling');
  assert.ok(await reachable('.map-attribution'),'the hidden view bar must leave the attribution link usable');
  await tap('#map-toggle');
  await tap('#tools-toggle');
  await page.locator('#tools-popover').waitFor();
  assert.ok(await reachable('#settings-toggle'),'settings are visible right away');
  assert.ok(await reachable('#tools-gallery'),'gallery is visible right away');
  await tap('#settings-toggle');
  await page.locator('#settings-panel').waitFor();
  assert.equal(await page.locator('#mouse-look').isVisible(),false);
  await tap('#game-exit');
  const before = await view(page);
  const point = await page.context().newCDPSession(page);
  const touch = (type,x) => point.send('Input.dispatchTouchEvent',{
    type,touchPoints:x?[{x,y:183}]:[],
  });
  await touch('touchStart',300);
  await touch('touchMove',380);
  await touch('touchMove',450);
  await touch('touchEnd');
  await settle(page);
  await lockState(page,false);
  assert.ok(Math.abs((await view(page)).yaw-before.yaw)>.25,'swiping still turns the camera');
  assert.deepEqual(await location(),start);
  await page.setViewportSize({width:320,height:568});
  await tap('#journal-open');
  assert.ok(await reachable('#book-tools'),'all journal actions fit on the small screen');
});

test('touch pilots can steer with the atlas showing and reach every tool on a small phone', async t => {
  const page = await player(t,'?explore',{hasTouch:true,isMobile:true,viewport:{width:640,height:360}});
  await page.locator('#fly-button').tap();
  await page.locator('#flight-readout').waitFor();
  await page.locator('#atlas-cue').waitFor();
  const covered = selector => page.locator(selector).evaluateAll(controls=>controls.flatMap(el=>{
    if(!el.getClientRects().length)return [];
    const rect=el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)) &&
      rect.bottom<=innerHeight && rect.height>=44 ? [] : [el.dataset.touch||el.id||el.textContent];
  }));
  for(const viewport of [{width:640,height:360},{width:568,height:320}]){
    await page.setViewportSize(viewport);
    await settle(page);
    assert.deepEqual(await covered('#touch-controls button,#atlas-cue,.topbar button,.flight-command button,.view-strip button'),[]);
    const readout = await page.locator('#flight-readout').boundingBox();
    const flap = await page.locator('[data-touch=flap]').boundingBox();
    assert.ok(readout.y + readout.height<=flap.y,'keep flight readings above the touch controls');
    const clear = await page.evaluate(()=>document.elementFromPoint(innerWidth/2,innerHeight*.65)?.id);
    assert.equal(clear,'world-canvas','keep the condor visible between the thumb pads');
  }
  await page.locator('#fly-button').tap();
  await page.setViewportSize({width:320,height:568});
  await page.locator('#tools-toggle').tap();
  await page.locator('#tools-popover').waitFor();
  assert.deepEqual(await covered('#tools-popover button,#field-readings summary'),[]);
});

test('players can tune the mouse from Controls and keep their choice on the next visit', async t => {
  const page = await player(t);
  const key = code => page.keyboard.press(code);
  const movement = page.getByRole('button',{name:'Movement settings',exact:true});
  await page.locator('#game-bindings').click();
  await movement.click();
  const mode = page.locator('#mouse-look');
  const distance = page.locator('#camera-distance-slider');
  assert.equal(await mode.inputValue(),'lock');
  assert.equal(await distance.isVisible(),false);
  await page.locator('label[for=walk-first-person]').click();
  assert.ok(await distance.isVisible());
  await page.locator('label[for=walk-first-person]').click();
  await mode.selectOption('drag');
  assert.match(await page.locator('#world-canvas').getAttribute('aria-label'),/drag/i);
  await page.locator('#mouse-sensitivity').press('ArrowLeft');
  assert.equal(await page.locator('#mouse-speed').innerText(),'95%');
  await key('Escape');
  assert.match(await page.locator('#mode-bindings').innerText(),/Drag the landscape/);
  await key('Escape');
  await page.locator('#book-free').click();
  await page.mouse.click(470,340);
  await settle(page);
  await lockState(page,false);
  const start = await view(page);
  await page.mouse.move(600,320);
  await settle(page);
  assert.deepEqual(await view(page),start);
  await page.mouse.down();
  await page.mouse.move(710,320,{steps:3});
  await page.mouse.up();
  await settle(page);
  await lockState(page,false);
  assert.ok(Math.abs((await view(page)).yaw-start.yaw)>.2);
  await page.reload({timeout:90000});
  await page.locator('#game-settings').click({timeout:120000});
  assert.equal(await mode.inputValue(),'drag');
  assert.equal(await page.locator('#mouse-speed').innerText(),'95%');
  await mode.selectOption('follow');
  await page.locator('#game-back').click();
  await page.locator('#book-free').click();
  await page.mouse.move(420,320);
  await settle(page);
  const follow = await view(page);
  await page.mouse.move(560,320,{steps:3});
  await settle(page);
  assert.ok(Math.abs((await view(page)).yaw-follow.yaw)>.2);
});

test('flight and orbit keep full turns and a visible aim point across a keyboard view change', async t => {
  const page = await player(t,'?explore',{reducedMotion:'no-preference'});
  await page.locator('#mode-flight[aria-pressed=true]').waitFor();
  await clickLandscape(page,535,340);
  await lockState(page,true);
  let x = 535;
  async function spin(){
    let bearing = (await view(page)).yaw, total = 0;
    for(let n=0;n<7;n++){
      await page.mouse.move(x+=480,340);
      await settle(page);
      const current = (await view(page)).yaw;
      total += Math.atan2(Math.sin(current-bearing),Math.cos(current-bearing));
      bearing=current;
    }
    assert.ok(Math.abs(total)>2*Math.PI,'continuous rotation with normal motion settings');
  }
  await spin();
  await page.keyboard.press('3');
  await page.locator('#mode-orbit[aria-pressed=true]').waitFor();
  await settle(page);
  await lockState(page,true);
  await spin();
  await page.keyboard.press('1');
  await settle(page);
  await lockState(page,true);
  await page.locator('#crosshair').waitFor();
  await page.keyboard.press('Shift+Slash');
  await lockState(page,false);
  assert.equal(await page.locator('.view-bindings [aria-pressed=true]').innerText(),'Fly');
  await page.keyboard.press('Escape');
  await page.keyboard.press('m');
  await page.locator('#map-container').waitFor();
  await page.keyboard.press('m');
  await page.keyboard.press('Space');
  assert.equal(await page.locator('#map-container').isVisible(),false);
  assert.match(await page.locator('#fly-button').innerText(),/Pause flight/);
});

test('chapter focus follows the layout, and Escape clears a walk search before leaving', async t => {
  const page = await player(t);
  const key = code => page.keyboard.press(code);
  const resize = async (width,height) => {
    await page.setViewportSize({width,height});
    await settle(page);
  };
  await page.locator('#game-learn').click();
  await key('ArrowDown');
  assert.match(await page.locator('#learn-title').innerText(),/thermal/i);
  await resize(390,844);
  const picker = page.locator('#learn-panel .chapter-picker select');
  assert.ok(await picker.evaluate(e=>e===document.activeElement),'focus moves to the chapter picker');
  await page.locator('#lesson-next').click();
  assert.match(await picker.locator('option:checked').innerText(),/atlas/i);
  await resize(1100,740);
  assert.equal(await page.locator('#learn-choices :focus').innerText(),'Field atlas');
  await key('Escape');
  await page.locator('#game-simulations').click();
  await page.locator('#sim-choices [data-option=walks]').click();
  await page.locator('#book-walks').click();
  const search = page.getByRole('searchbox');
  assert.ok(await search.evaluate(e=>e===document.activeElement));
  await page.keyboard.type('rio cajas');
  assert.ok(await page.getByRole('heading',{name:'Río Cajas',exact:true}).isVisible());
  await key('Escape');
  assert.equal(await search.inputValue(),'');
  await key('Escape');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'book-walks');
});

const fishing = page => page.evaluate(() => window.cajasExplorer.getFishing());
const waitForFish = (page, phase) => page.waitForFunction(
  phase => window.cajasExplorer.getFishing().phase === phase, phase
);

// Follow the visible Hold and Let go cues. Only the game's real inputs
// change the line, including on a slow software renderer.
async function reel(page, hold) {
  await waitForFish(page,'bite');
  await hold(true);
  let held=true;
  for(let i=0;i<32;i++){
    const cue=await page.waitForFunction(held=>{
      const s=window.cajasExplorer.getFishing();
      if(s.phase!=='fight')return s.phase;
      return s.ease===held?'switch':false;
    },held);
    if(await cue.jsonValue()!=='switch')break;
    held=!held;
    await hold(held);
  }
  if(held)await hold(false);
  assert.equal((await fishing(page)).phase,'landed');
}

test('fishing frees mouse look, saves three notebook pictures, awards Two trout and returns to the walker', async t=>{
  const page=await player(t,'?watch=toreadora-stones');
  const key=value=>page.keyboard.press(value);
  const walker=()=>page.evaluate(()=>{
    const {mode,x,y,z,heading,walkFirstPerson}=window.cajasExplorer.getState();
    return {mode,x,y,z,heading,walkFirstPerson};
  });
  const start=await walker();
  await page.locator('#fish-call').waitFor();
  // A click on the water itself is already the quick stone throw.
  await clickLandscape(page,460,155);
  await lockState(page,true);
  await key('e');
  await lockState(page,false);
  await waitForFish(page,'aim');
  await key('Space');
  await waitForFish(page,'wait');
  await key('p');
  const before=await fishing(page);
  assert.ok(before.paused);
  await settle(page);
  assert.equal((await fishing(page)).time,before.time);
  await key('Space');
  await reel(page,down=>down?page.keyboard.down('Space'):page.keyboard.up('Space'));
  const save=async()=>{
    await page.locator('#fish-extra').click();
    await page.locator('#fish-notice').filter({hasText:'Saved to gallery'}).waitFor();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'fish-action');
    await key('Space');
  };
  assert.equal((await fishing(page)).kind,'rainbow');
  await save();
  await page.locator('#fish-task').filter({hasText:'Snap now!'}).waitFor();
  await key('Space');
  await waitForFish(page,'portrait');
  await save();
  await page.locator('#fish-lanes button').last().click();
  await reel(page,down=>down?page.mouse.down():page.mouse.up());
  assert.equal((await fishing(page)).kind,'brown');
  await save();
  await waitForFish(page,'aim');
  const score=(await fishing(page)).score;
  for(let cast=3;cast<=5;cast++){
    await key('Space');
    await waitForFish(page,'wait');
    await key('Space');
    assert.equal((await fishing(page)).reason,'early');
    await key('Space');
  }
  await waitForFish(page,'summary');
  assert.equal(await page.locator('#fish-log li').count(),5);
  assert.equal((await fishing(page)).records.best,score);
  await key('Space');
  assert.equal((await fishing(page)).casts,0);
  await key('Escape');
  await settle(page);
  assert.deepEqual(await walker(),start);
  await clickLandscape(page,460,155);
  await lockState(page,true);
  await key('j');
  await page.locator('#book-notebook').click();
  await page.locator('#notebook-entry').waitFor();
  for(const [id,name] of [['rainbow-trout','Rainbow trout'],['brown-trout','Brown trout'],['prenadilla','Preñadilla']]){
    await page.locator('#notebook-species').selectOption(id);
    assert.equal(await page.locator('#notebook-name').innerText(),name);
    assert.match(await page.locator('#notebook-caption').innerText(),/Fishing illustration/);
    await page.locator('#notebook-image').evaluate(img=>img.decode());
  }
  await key('Escape');
  await page.locator('#book-gallery').click();
  await page.locator('#gallery-grid button').nth(2).waitFor();
  assert.equal(await page.locator('#gallery-grid button').count(),3);
  await page.reload({timeout:120000});
  await page.locator('#fish-call').waitFor({timeout:120000});
  assert.equal((await fishing(page)).records.best,score);
  assert.ok(await page.evaluate(()=>window.cajasExplorer.getChallenge().earned.includes('trout')));
});

test('phone fishing works from Lake discoveries through release and back to Free Explore in software mode',async t=>{
  const page=await player(t,'?simulations',{canvas:true,viewport:{width:320,height:568},isMobile:true,hasTouch:true});
  const picker=page.locator('#simulations-panel .chapter-picker select');
  const option=await picker.locator('option').filter({hasText:'Lake discoveries'}).innerText();
  await picker.selectOption({label:option});
  await page.locator('#sim-explore a[href="?watch=fishing"]').tap();
  await page.locator('#fishing[open]').waitFor({timeout:120000});
  await page.locator('#fish-lanes button').last().tap();
  const touch=await page.context().newCDPSession(page);
  await reel(page,async down=>{
    const rect=await page.locator('#fish-action').boundingBox();
    await touch.send('Input.dispatchTouchEvent',{
      type:down?'touchStart':'touchEnd',
      touchPoints:down?[{x:rect.x+rect.width/2,y:rect.y+20}]:[],
    });
  });
  assert.equal((await fishing(page)).kind,'brown');
  await page.setViewportSize({width:568,height:320});
  await page.locator('#fish-action').tap();
  await waitForFish(page,'spot');
  await page.locator('#fish-extra').tap();
  assert.equal((await fishing(page)).phase,'aim');
  await page.locator('#fish-exit').tap();
  await page.locator('#fish-call').tap();
  assert.equal((await fishing(page)).phase,'aim');
  await lockState(page,false);
});

test('condor fishing scores a swoop, preserves both games through a switch and stores each lake separately',async t=>{
  const page=await player(t,'?watch=condor-fishing');
  const key=value=>page.keyboard.press(value);
  await waitForFish(page,'ready');
  assert.equal((await fishing(page)).course,'Toreadora');
  await key('Space');
  await page.mouse.move(550,290);
  await page.locator('#fish-task').filter({hasText:'Swoop now!'}).waitFor();
  // Moving from an aligned ripple to the on-screen button used to steer
  // just far enough to miss, even though the timing was right.
  const button=await page.locator('#fish-action').boundingBox();
  await page.mouse.move(button.x+button.width/2,button.y+button.height/2,{steps:6});
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForFunction(()=>window.cajasExplorer.getFishing().index===1);
  await key('p');
  const first=await fishing(page);
  assert.ok(first.paused);
  assert.equal(first.last.kind,'rainbow');
  assert.ok(first.score>0);
  await key('f');
  await waitForFish(page,'aim');
  await key('ArrowRight');
  await key('Space');
  await waitForFish(page,'wait');
  await key('p');
  const bank=await fishing(page);
  assert.equal(bank.kind,'brown');
  await page.locator('#fish-mode').click();
  assert.deepEqual(await fishing(page),first);
  await key('Space');
  await page.keyboard.down('d');
  await page.waitForFunction(()=>window.cajasExplorer.getFishing().lane>2);
  await page.keyboard.up('d');
  // Let the other four pass so the results include misses too.
  await page.waitForFunction(()=>window.cajasExplorer.getFishing().phase==='summary',null,{timeout:75000});
  assert.equal((await fishing(page)).high,first.score);
  assert.equal(await page.locator('#fish-log li').count(),5);
  await key('c');
  assert.equal((await fishing(page)).course,'Luspa');
  assert.equal((await fishing(page)).high,0);
  await key('c');
  assert.equal((await fishing(page)).high,first.score);
  await key('f');
  assert.deepEqual(await fishing(page),bank);
  await key('Escape');
  assert.equal((await fishing(page)).active,false);
});

test('low free flight can start condor fishing and return to a paused condor at the same spot',async t=>{
  const page=await player(t,'?watch=toreadora-stones');
  const pilot=()=>page.evaluate(()=>{
    const {mode,cruising,x,y,z,heading}=window.cajasExplorer.getState();
    return {mode,cruising,x,y,z,heading};
  });
  await page.keyboard.press('1');
  await page.locator('#fish-flight').waitFor();
  for(const id of ['fish-flight','fly-button','camera-toggle']){
    assert.ok(await page.locator('#'+id).evaluate(button=>{
      const r=button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),id+' can be reached');
  }
  await page.keyboard.press('k');
  await waitForFish(page,'ready');
  const start=await pilot();
  assert.equal(start.mode,'flight');
  assert.equal(start.cruising,false);
  assert.equal(await page.locator('#fish-mode').isVisible(),false);
  await page.locator('#fish-action').click();
  await waitForFish(page,'run');
  await page.locator('#fish-exit').click();
  await settle(page);
  assert.deepEqual(await pilot(),start);
  await page.locator('#fish-flight').click();
  await waitForFish(page,'ready');
});

test('cut grass on foot, keep camera and map inputs separate, and clear a strip while moving', async t => {
  const page = await player(t,'',{init:()=>{
    const pad={index:0,id:'Test controller',mapping:'standard',connected:true,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  }});
  await page.locator('#book-free').click();
  await settle(page);
  const cuts = () => page.evaluate(()=>window.cajasExplorer.getGrassCuts());
  await page.keyboard.press('c');
  const first = await cuts();
  assert.equal(first.swings,1);
  if (await page.evaluate(()=>window.cajasExplorer.getState().renderer==='webgl'))
    assert.ok(first.lastHit>0,'the edges of the trail are in reach');
  // A randomly awarded keepsake replaces the cut confirmation after 260 ms.
  // Check its exact name against the journal on slower frames.
  const notice=await page.locator('#toast').innerText();
  if(first.lastHit && notice!=='Grass cut.'){
    assert.equal(first.lastPlant,'grass');
    const name=await page.locator('#plant-keepsakes [data-plant=grass] .found strong').textContent({timeout:1500});
    assert.equal(notice,name+' · 1 of 18');
  }else assert.equal(notice,first.lastHit ? 'Grass cut.' : 'No plants or rocks in reach.');
  await page.keyboard.press('m');
  await page.locator('#map-container').waitFor();
  await page.keyboard.press('c');
  await page.keyboard.press('m');
  await page.keyboard.press('p');
  await page.locator('#field-camera').waitFor();
  await page.keyboard.press('c');
  await page.waitForFunction(()=>document.querySelector('#camera-count').textContent.startsWith('1/'));
  assert.deepEqual(await cuts(),first);
  await page.keyboard.press('Escape');
  await page.locator('#field-camera').waitFor({state:'hidden'});
  await page.keyboard.down('d');
  await page.keyboard.down('c');
  await page.waitForFunction(()=>window.cajasExplorer.getGrassCuts().swings>=3);
  await page.keyboard.up('c');
  await page.keyboard.up('d');
  const moving = await cuts();
  await page.waitForTimeout(700);
  assert.equal((await cuts()).swings,moving.swings);
  await page.mouse.click(480,310,{button:'right'});
  assert.equal((await cuts()).swings,moving.swings+1);
  await lockState(page,false);

  await page.waitForFunction(()=>window.cajasExplorer.getController().status==='ready');
  await page.waitForTimeout(550);
  await page.evaluate(()=>{
    const pad=navigator.getGamepads()[0];
    pad.axes[1]=-.8;
    pad.buttons[0]={value:1,pressed:true};
  });
  await page.waitForFunction(n=>window.cajasExplorer.getGrassCuts().swings===n,moving.swings+2);
});

test('touch Cut works beside Run and stays out of the flight controls', async t => {
  const page = await player(t,'',{hasTouch:true,isMobile:true,reducedMotion:'no-preference',viewport:{width:390,height:844}});
  await page.locator('#book-free').tap();
  const cut = page.getByRole('button',{name:'Cut plants or chop trees',exact:true});
  await cut.tap();
  assert.equal(await page.evaluate(()=>window.cajasExplorer.getGrassCuts().swings),1);
  await page.setViewportSize({width:640,height:360});
  await settle(page);
  assert.ok((await cut.boundingBox()).height>=44);
  const input = await page.context().newCDPSession(page);
  const point = async (control,id) => {
    const r = await control.boundingBox();
    return {id,x:r.x+r.width/2,y:r.y+r.height/2};
  };
  const forward = await point(page.locator('[data-touch="forward"]'),1);
  const sweep = await point(cut,2);
  await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[forward]});
  await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[forward,sweep]});
  await page.waitForFunction(()=>window.cajasExplorer.getGrassCuts().swings>=3,null,{timeout:8000});
  await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const swings = await page.evaluate(()=>window.cajasExplorer.getGrassCuts().swings);
  await page.locator('#mode-flight').tap();
  await page.locator('#flight-readout').waitFor();
  assert.equal(await cut.isVisible(),false);
  await page.keyboard.press('c');
  assert.equal(await page.evaluate(()=>window.cajasExplorer.getGrassCuts().swings),swings);
});

test('Canvas walkers can cut the trail-side tussocks and cannot cut the same spot twice', async t => {
  const page = await player(t,'',{canvas:true});
  await page.locator('#book-free').click();
  await settle(page);
  assert.equal(await page.evaluate(()=>window.cajasExplorer.getState().renderer),'software');
  await page.keyboard.down('d');
  await page.keyboard.down('c');
  await page.waitForFunction(()=>window.cajasExplorer.getGrassCuts().shortened>0,null,{timeout:12000});
  await page.keyboard.up('c');
  await page.keyboard.up('d');
  await page.waitForFunction(()=>window.cajasExplorer.getState().groundSpeed<.01);
  // Settle any remaining steps, cut the final edge, then repeat from rest.
  await page.waitForTimeout(700);
  await page.keyboard.press('c');
  const before = await page.evaluate(()=>window.cajasExplorer.getGrassCuts());
  await page.waitForTimeout(700);
  await page.keyboard.press('c');
  const after = await page.evaluate(()=>window.cajasExplorer.getGrassCuts());
  assert.equal(after.swings,before.swings+1);
  assert.equal(after.lastHit,0);
  assert.equal(after.shortened,before.shortened);
});

test('a locked right-click takes over from Follow trail and keeps the walking objective', async t => {
  const page = await player(t);
  await page.locator('#book-start').click();
  await page.locator('#journey-strip').waitFor();
  await clickLandscape(page,480,340);
  await lockState(page,true);
  const action = page.locator('#journey-action');
  await page.keyboard.press('Enter');
  await settle(page);
  assert.equal(await action.innerText(),'Stop walking');
  await page.mouse.click(480,340,{button:'right'});
  await settle(page);
  assert.equal(await page.evaluate(()=>window.cajasExplorer.getGrassCuts().swings),1);
  assert.equal(await action.innerText(),'Follow trail');
  await lockState(page,true);
  await page.keyboard.press('Enter');
  await settle(page);
  assert.equal(await action.innerText(),'Stop walking');
});

test('fresh grass reveals a keepsake, updates the guide and restores it after a reload',async t=>{
  const page=await player(t);
  const counts=()=>page.evaluate(()=>window.cajasExplorer.getGrassFinds());
  // This walk can also brush a flowering bush before the first grass drop.
  const grass=page.locator('#plant-keepsakes [data-plant=grass] .found');
  assert.deepEqual(await counts(),[0,0,0,0]);
  await page.locator('#book-free').click();
  await page.keyboard.down('d');
  await page.keyboard.down('c');
  await page.waitForFunction(()=>window.cajasExplorer.getGrassFinds().some(Boolean));
  await page.keyboard.up('c');
  await page.keyboard.up('d');
  const saved=await counts();
  assert.equal(saved.reduce((a,b)=>a+b),1);
  const name=await grass.locator('strong').textContent();
  await page.locator('#toast').filter({hasText:name}).locator('svg').waitFor();
  await page.locator('#tools-toggle').click();
  await page.locator('#help-toggle').click();
  await page.locator('#wing-guide summary').click();
  const distinct=await page.locator('#plant-keepsakes .found').count();
  assert.equal(await page.locator('#plant-record').innerText(),'Field finds · '+distinct+' of 18');
  assert.equal(await grass.locator('span').innerText(),'× 1');
  await page.reload({timeout:120000});
  await page.waitForFunction(()=>window.cajasExplorer?.getState().ready,null,{timeout:180000});
  assert.deepEqual(await counts(),saved);
  assert.equal(await grass.locator('strong').textContent(),name);
  assert.equal(await page.locator('#plant-keepsakes .found').count(),distinct);
});

test('on foot one swing cuts bushes and shore reeds, leaving each patch spent', async t=>{
  const page=await player(t,'?watch=cut-bushes',{hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  const swing=async kind=>{
    const cut=page.getByRole('button',{name:'Cut plants or chop trees',exact:true});
    await cut.tap();
    const result=await page.evaluate(()=>window.cajasExplorer.getGrassCuts());
    assert.equal(result.lastPlant,kind);
    assert.ok(result.active[kind]>0);
    await page.waitForTimeout(800);
    await cut.tap();
    const after=await page.evaluate(()=>window.cajasExplorer.getGrassCuts());
    assert.equal(after.swings,2);
    assert.equal(after.lastHit,0);
    const bag=await page.evaluate(()=>window.cajasExplorer.getPlantFinds());
    assert.ok(bag[kind].reduce((a,b)=>a+b)<=1);
    assert.deepEqual(bag.grass,[0,0,0,0]);
  };
  await swing('bush');
  await page.goto(url+'?watch=cut-reeds',{timeout:120000});
  await page.waitForFunction(()=>window.cajasExplorer?.getState().ready,null,{timeout:180000});
  await settle(page);
  await swing('reed');
});

test('a held chop fells one tree, stops at the stump and only rolls a tree reward',async t=>{
  const page=await player(t,'?watch=chop-tree',{reducedMotion:'no-preference'});
  const stats=()=>page.evaluate(()=>window.cajasExplorer.getGrassCuts());
  const bag=()=>page.evaluate(()=>window.cajasExplorer.getPlantFinds());
  await page.keyboard.down('c');
  const first=await stats();
  assert.equal(first.lastPlant,'tree');
  assert.equal(first.felled,0);
  assert.deepEqual((await bag()).tree,[0,0]);
  await page.waitForFunction(()=>window.cajasExplorer.getGrassCuts().felled===1);
  const fallen=await stats();
  assert.ok(fallen.swings>=2 && fallen.swings<=4);
  await page.waitForTimeout(1800);
  await page.keyboard.up('c');
  assert.equal((await stats()).swings,fallen.swings);
  const {tree,...other}=await bag();
  assert.ok(tree[0]+tree[1]<=1);
  assert.equal(Object.values(other).flat().some(Boolean),false);
});

test('the hammer button and C hit the same boulder without spending a plant reward',async t=>{
  const page=await player(t,'?watch=smash-rock',{reducedMotion:'no-preference'});
  const stats=()=>page.evaluate(()=>cajasExplorer.getRockSmash());
  const smash=page.locator('#smash-call');
  await smash.click();
  assert.deepEqual(await stats(),{blows:1,smashed:0,broken:0,finds:[0,0,0,0]});
  await page.waitForTimeout(800);
  await page.keyboard.down('c');
  await page.waitForFunction(()=>cajasExplorer.getRockSmash().broken===1);
  await page.waitForTimeout(900);
  await page.keyboard.up('c');
  const result=await stats();
  assert.equal(result.blows,2);
  assert.equal(result.smashed,1);
  assert.ok(result.finds.reduce((a,b)=>a+b)<=1);
  assert.ok(await smash.isHidden());
  assert.equal(await page.evaluate(()=>cajasExplorer.getGrassCuts().swings),0);
  assert.ok(await page.evaluate(()=>Object.values(cajasExplorer.getPlantFinds()).flat().every(n=>n===0)));
  await page.locator('#tools-toggle').click();
  await page.locator('#help-toggle').click();
  await page.locator('#wing-guide summary').click();
  const rocks=page.locator('#plant-keepsakes [data-plant=rock]');
  assert.equal(await rocks.locator('li').count(),4);
  assert.equal(await rocks.locator('.found').count(),result.finds.reduce((a,b)=>a+b));
});

test('a touch hold changes from Smash back to Cut as soon as the rock is gone',async t=>{
  const page=await player(t,'?watch=smash-rock',{hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  const smash=page.getByRole('button',{name:'Smash rock',exact:true});
  await smash.waitFor();
  assert.equal(await smash.innerText(),'Smash');
  const hint=await page.locator('#toast[data-kind=tool]').boundingBox();
  const offer=await page.locator('#butterfly-call').boundingBox();
  if(offer && hint)assert.ok(hint.y+hint.height<offer.y,'the tool hint leaves Offer hand visible');
  const {x,y,width,height}=await smash.boundingBox();
  assert.ok(height>=44 && width>=44);
  const input=await page.context().newCDPSession(page);
  await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+width/2,y:y+height/2}]});
  await page.waitForFunction(()=>cajasExplorer.getRockSmash().smashed===1);
  await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.getByRole('button',{name:'Cut plants or chop trees',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>cajasExplorer.getRockSmash().blows),2);
});

test('the Canvas hammer works with plants disabled and the controller held still',async t=>{
  const page=await player(t,'?watch=smash-rock',{canvas:true,init:()=>{
    localStorage.setItem('cajas-explorer-preferences-v2',JSON.stringify({vegetation:false}));
    const pad={index:0,id:'Test controller',mapping:'standard',connected:true,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  }});
  await page.waitForFunction(()=>cajasExplorer.getController().status==='ready');
  assert.equal(await page.evaluate(()=>cajasExplorer.getState().renderer),'software');
  await page.evaluate(()=>navigator.getGamepads()[0].buttons[0]={pressed:true,value:1});
  await page.waitForFunction(()=>cajasExplorer.getRockSmash().smashed===1);
  await page.evaluate(()=>navigator.getGamepads()[0].buttons[0]={pressed:false,value:0});
  assert.equal(await page.evaluate(()=>cajasExplorer.getRockSmash().blows),2);
  assert.equal(await page.evaluate(()=>cajasExplorer.getGrassCuts().swings),0);
});

test('Q and the Dig button open fresh soil once and the guide keeps buried finds across a reload',async t=>{
  const page=await player(t,'?watch=dig',{reducedMotion:'no-preference'});
  const stats=()=>page.evaluate(()=>cajasExplorer.getDigging());
  const dig=page.getByRole('button',{name:'Dig',exact:true});
  await dig.waitFor();
  await page.keyboard.down('q');
  await page.waitForFunction(()=>cajasExplorer.getDigging().digs===1);
  await page.keyboard.up('q');
  await page.locator('#toast').filter({hasText:'Treasure chest'}).waitFor();
  const first=await stats();
  assert.deepEqual(first,{digs:1,open:1,finds:[1,0,0,0]});
  await page.waitForTimeout(1000);
  await dig.click();
  await page.locator('#toast').filter({hasText:'Already dug'}).waitFor();
  assert.deepEqual(await stats(),first);
  const x=await page.evaluate(()=>cajasExplorer.getState().x);
  await page.keyboard.down('a');
  await page.waitForFunction(x=>cajasExplorer.getState().x<x-1.4,x);
  await page.keyboard.up('a');
  await dig.click();
  await page.waitForFunction(()=>cajasExplorer.getDigging().digs===2);
  const saved=await stats();
  assert.equal(saved.open,2);
  assert.equal(await page.evaluate(()=>cajasExplorer.getGrassCuts().swings),0);
  assert.equal(await page.evaluate(()=>cajasExplorer.getRockSmash().blows),0);
  await page.locator('#tools-toggle').click();
  await page.locator('#help-toggle').click();
  await page.locator('#wing-guide summary').click();
  const buried=page.locator('#plant-keepsakes [data-plant=soil]');
  assert.equal(await buried.locator('li').count(),4);
  assert.match(await buried.innerText(),/Treasure chest/);
  await page.keyboard.press('q');
  assert.deepEqual(await stats(),saved);
  await page.reload({timeout:120000});
  await page.waitForFunction(()=>window.cajasExplorer?.getState().ready,null,{timeout:180000});
  assert.deepEqual(await stats(),{digs:0,open:0,finds:saved.finds});
  assert.equal(await buried.locator('li.found').count(),saved.finds.filter(Boolean).length);
});

test('touch Dig fits above Cut in both orientations and Q still belongs to flight when airborne',async t=>{
  const page=await player(t,'?watch=dig',{hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  const dig=page.getByRole('button',{name:'Dig',exact:true});
  const cut=page.locator('#grass-cut');
  for(const size of [{width:390,height:844},{width:640,height:360}]){
    await page.setViewportSize(size);
    await settle(page);
    const box=await dig.boundingBox(), blade=await cut.boundingBox();
    assert.ok(box.y>0 && box.width>=44 && box.height>=44 && box.y+box.height<=blade.y);
  }
  await dig.tap();
  await page.waitForFunction(()=>cajasExplorer.getDigging().digs===1);
  assert.equal(await page.evaluate(()=>cajasExplorer.getGrassCuts().swings),0);
  await page.locator('#mode-flight').tap();
  await page.locator('#flight-readout').waitFor();
  assert.equal(await dig.isVisible(),false);
  await page.keyboard.press('q');
  assert.equal(await page.evaluate(()=>cajasExplorer.getDigging().digs),1);
});

test('the left shoulder digs on land in Canvas without plants or animated camera movement',async t=>{
  const page=await player(t,'?watch=dig',{canvas:true,init:()=>{
    localStorage.setItem('cajas-explorer-preferences-v2',JSON.stringify({vegetation:false}));
    const pad={index:0,id:'Test controller',mapping:'standard',connected:true,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  }});
  await page.waitForFunction(()=>cajasExplorer.getController().status==='ready');
  const pitch=(await view(page)).pitch;
  await page.evaluate(()=>navigator.getGamepads()[0].buttons[4]={pressed:true,value:1});
  await page.waitForFunction(()=>cajasExplorer.getDigging().digs===1);
  await page.evaluate(()=>navigator.getGamepads()[0].buttons[4]={pressed:false,value:0});
  assert.equal((await view(page)).pitch,pitch);
  assert.equal(await page.evaluate(()=>cajasExplorer.getState().renderer),'software');
  assert.deepEqual(await page.evaluate(()=>cajasExplorer.getDigging().finds),[1,0,0,0]);
});

test('scenery detail follows quality unless a player overrides that layer', async t => {
  const page=await player(t,'?watch=woodland&walkView=first');
  const state=()=>page.evaluate(()=>window.cajasExplorer.getState());
  if ((await state()).renderer!=='webgl')return t.skip('Requires hardware WebGL');
  const choose=(id,value)=>page.locator('#'+id).selectOption(value);
  const open=async()=>{
    await page.locator('#pause-toggle').click();
    await page.locator('#game-settings').click();
    await page.locator('#settings-nav [data-group="display"]').click();
    await page.locator('#scenery-options summary').press('Enter');
  };
  await open();
  await choose('quality-select','low');
  assert.deepEqual((await state()).renderSettings.scenery,{vegetation:'low',water:'low',shadows:false});
  await choose('waterDetail','high');
  await choose('shadowDetail','high');
  assert.deepEqual((await state()).renderSettings.scenery,{vegetation:'low',water:'high',shadows:true});
  await choose('vegetationDetail','low');
  await choose('quality-select','high');
  assert.deepEqual((await state()).renderSettings.scenery,{vegetation:'low',water:'high',shadows:true});
  await page.locator('label[for="vegetation-toggle"]').click();
  assert.ok(await page.locator('#vegetationDetail').isDisabled());
  await page.locator('label[for="vegetation-toggle"]').click();
  await page.setViewportSize({width:390,height:844});
  await settle(page);
  assert.ok(await page.locator('#options-display').evaluate(row=>row.scrollWidth<=row.clientWidth+1));
  await page.reload({timeout:120000});
  await page.waitForFunction(()=>window.cajasExplorer?.getState().ready,null,{timeout:180000});
  await settle(page);
  assert.deepEqual((await state()).renderSettings.scenery,{vegetation:'low',water:'high',shadows:true});
  assert.ok((await state()).renderSettings.treeShadowsActive);
});

test('Taller del Páramo artwork and native plants both render after a switch',async t=>{
  const page=await player(t,'?watch=woodland&walkView=first');
  const state=()=>page.evaluate(()=>window.cajasExplorer.getState());
  if((await state()).renderer!=='webgl')return t.skip('Requires hardware WebGL');
  const errors=[];
  page.on('console',message=>{
    if(message.type()==='error'||/INVALID_OPERATION|GL_INVALID|shader error/i.test(message.text()))
      errors.push(message.text());
  });
  for(const enabled of [true,false]){
    await page.locator('#pause-toggle').click();
    await page.locator('#game-settings').click();
    await page.locator('#settings-nav [data-group="display"]').click();
    await page.locator('label[for="workbench-plants-toggle"]').click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.locator('#journey-book').waitFor({state:'hidden'});
    await page.waitForFunction(value=>{
      const s=window.cajasExplorer.getState().renderSettings;
      return s.workbenchPlants===value && (value ? s.plantArtworkInstances['paramo-tussock']>0 : s.nearbyVegetation.fieldTrees>0);
    },enabled);
    await settle(page);
    assert.deepEqual(errors,[]);
  }
});

test('software rendering keeps the WebGL scenery settings out of the graphics menu',async t=>{
  const page=await player(t,'?watch=woodland&walkView=first',{canvas:true});
  await page.locator('#pause-toggle').click();
  await page.locator('#game-settings').click();
  await page.locator('#settings-nav [data-group="display"]').click();
  assert.ok(await page.isVisible('#options-display'));
  assert.ok(await page.isDisabled('#quality-select'));
  assert.equal(await page.isVisible('#scenery-options'),false);
});

test('Wildlife keeps the same outing, animal, controls and photo across the guide and camera',async t=>{
  const page=await player(t,'',{viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await page.locator('#book-start').click();
  const get=()=>page.evaluate(()=>{
    const e=window.cajasExplorer,{x,z,mode}=e.getState();
    return {pose:{x,z,mode},active:e.getExpedition().active,watch:e.getWildlife().watching};
  });
  const initial=await get();
  assert.ok(initial.active);
  await page.keyboard.press('b');
  await page.locator('#lab-panel [data-visit=meadow]').click();
  await page.locator('#watch-bar').waitFor();
  assert.equal((await get()).watch.kind,'deer');
  await page.locator('#watch-more').click();
  await page.locator('#watch-extra [data-speed="0.5"]').click();
  await page.locator('#watch-calm').click();
  const doe=(await get()).watch;
  assert.equal(doe.timeScale,.5);
  assert.ok(doe.calm);
  await page.keyboard.press('=');
  assert.ok((await get()).watch.distance<doe.distance);
  await page.keyboard.press('-');
  await page.keyboard.press('r');
  assert.equal((await get()).watch.id,doe.id);
  await page.waitForFunction(()=>!document.querySelector('#watch-cycle').disabled);
  await page.keyboard.press('n');
  assert.notEqual((await get()).watch.id,doe.id);
  await page.locator('#watch-guide').click();
  await page.locator('#lab-panel [data-visit=teals]').click();
  await page.locator('#lab-panel').waitFor({state:'hidden'});
  const duck=(await get()).watch;
  assert.equal(duck.kind,'teal');
  assert.equal(duck.timeScale,.5);
  assert.ok(duck.calm);
  await page.locator('#watch-actions [data-action=drift]').tap();
  assert.equal((await get()).watch.activity,'Drifting');
  await page.locator('#watch-actions [data-action=swim]').tap();
  assert.equal((await get()).watch.activity,'Paddling');
  await page.locator('#watch-extra [data-speed="0"]').click();
  await page.keyboard.press('p');
  await page.locator('#photo-shutter').click();
  await page.waitForFunction(()=>document.querySelector('#camera-notebook').dataset.species==='teal');
  await page.keyboard.press('Escape');
  assert.equal((await get()).watch.id,duck.id);
  await page.locator('#watch-record').waitFor();
  await page.locator('#watch-record img').evaluate(img=>img.decode());
  await page.locator('#watch-guide').click();
  await page.locator('[aria-controls=guide-species]').click();
  assert.match(await page.locator('#guide-species [aria-current=true]').innerText(),/Following/);
  await page.locator('[data-record=teal]').click();
  await page.locator('#notebook-entry').waitFor();
  assert.equal(await page.locator('#notebook-species').inputValue(),'teal');
  await page.keyboard.press('Escape');
  await page.locator('[data-close=lab-panel]').click();
  assert.equal((await get()).watch.id,duck.id);
  await page.locator('#watch-actions [data-action=flush]').click();
  assert.equal((await get()).watch.timeScale,1);
  await page.locator('#watch-close').click();
  assert.deepEqual(await get(),initial);
});

test('place and inspect a group, preserve a pending model selection, and clear staged animals only',async t=>{
  const page=await player(t,'?watch=wildlife',{init:()=>{
    localStorage.setItem('cajas-explorer-preferences-v2',JSON.stringify({wildlife:false}));
  }});
  assert.equal(await page.locator('#guide-unavailable button').innerText(),'Enable wildlife');
  await page.locator('#guide-unavailable button').click();
  await page.keyboard.press('l');
  await page.locator('#place-species').selectOption('deer');
  await page.locator('#place-count').selectOption('2');
  await page.locator('#place-appearance summary').click();
  await page.locator('#place-model').selectOption('articulated');
  await page.locator('#place-start').click();
  await page.locator('#watch-more').click();
  await page.locator('#watch-model summary').first().click();
  const choice=page.locator('#watch-provider');
  await choice.selectOption('procedural');
  await choice.focus();
  await page.waitForTimeout(900);
  assert.equal(await choice.inputValue(),'procedural');
  assert.ok(await choice.evaluate(el=>document.activeElement===el));
  await page.locator('#watch-swap').click();
  await page.waitForFunction(()=>document.getElementById('model-status').innerText==='Model changed.');
  const loaded=await page.evaluate(()=>window.cajasExplorer.getFauna().animals.filter(a=>a.source==='lab'));
  assert.deepEqual(loaded.map(a=>a.provider),['procedural','articulated']);
  await page.locator('#watch-model details summary').click();
  const file=page.locator('#model-file');
  const local=fileURLToPath(new URL('../data/andean-teal.glb',import.meta.url));
  await file.setInputFiles(local);
  await page.locator('#model-apply').click();
  const providers=()=>window.cajasExplorer.getFauna().animals.filter(a=>a.source==='lab').map(a=>a.provider);
  await page.waitForFunction(()=>cajasExplorer.getFauna().animals.some(a=>a.provider==='local'));
  assert.deepEqual(await page.evaluate(providers),['local','articulated']);
  await page.locator('#watch-guide').click();
  assert.equal(await page.locator('#placed-list button').count(),2);
  await page.locator('[aria-controls=guide-place]').click();
  await page.locator('#place-reset').click();
  await page.waitForFunction(()=>document.getElementById('guide-status').textContent.includes('returned'));
  assert.deepEqual(await page.evaluate(providers),['local','articulated']);
  await page.locator('#place-clear').click();
  await page.locator('[aria-controls=guide-nearby]').click();
  assert.equal(await page.locator('#placed-list button').count(),0);
  assert.ok(await page.locator('#nearby-list button').count());
});

test('the Canvas shore camera temporarily shows teals and respects the saved wildlife setting on exit',async t=>{
  const page=await player(t,'?watch=teals',{canvas:true,init:()=>{
    localStorage.setItem('cajas-explorer-preferences-v2',JSON.stringify({wildlife:false}));
  }});
  await page.locator('#field-camera').waitFor();
  await page.waitForFunction(()=>window.cajasExplorer.getWildlife().drawn>0);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!window.cajasExplorer.getWildlife().flock.length);
  await page.locator('#pause-toggle').click();
  await page.locator('#game-settings').click();
  await page.locator('#settings-nav [data-group="wildlife"]').click();
  const visible=page.locator('#wildlife-toggle');
  assert.equal(await visible.isChecked(),false);
  assert.ok(await visible.isEnabled());
  await page.locator('label[for="wildlife-toggle"]').click();
  assert.equal(await page.evaluate(()=>window.cajasExplorer.getWildlife().enabled),true);
});

test('Free Explore resumes on solid ground after a first-person jump and an immediate pause',async t=>{
  const page=await player(t,'',{init:()=>{
    const pose={mode:'walk',x:2937.8,z:-2416.18,y:919.52,heading:2*Math.PI/3,pitch:-.245};
    localStorage.setItem('cajas-free-roam',JSON.stringify({version:1,pose}));
  }});
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cajas-free-roam')).pose);
  await page.locator('#book-free').click();
  const start=await saved();
  assert.equal(await page.evaluate(()=>cajasExplorer.getState().walkFirstPerson),true);
  await page.keyboard.down('w');
  await page.waitForFunction(()=>cajasExplorer.getFooting().barrier==='rock');
  const hint=page.locator('#toast[data-kind="barrier"]');
  await hint.waitFor();
  await settle(page);
  assert.ok(await hint.isVisible());
  assert.match(await hint.innerText(),/Space to jump/);
  await page.keyboard.down('Space');
  await page.waitForFunction(()=>cajasExplorer.getFooting().jump);
  assert.equal((await saved()).y,start.y);
  await page.waitForFunction(()=>cajasExplorer.getState().x>2941);
  await page.keyboard.up('w');
  await page.keyboard.up('Space');
  assert.ok(await hint.isHidden());
  await page.keyboard.press('Escape');
  await page.locator('#journey-book[open]').waitFor();
  const pose=await saved();
  const current=await page.evaluate(()=>cajasExplorer.getState());
  assert.ok(pose.x>2941);
  assert.equal(pose.x,current.x);
  assert.equal(pose.z,current.z);
  assert.ok(Math.abs(current.clearance-1.85)<.01);
  assert.equal(pose.y,current.y);
});

test('trail practice clears the fitted boulder, resets, and leaves wet tracks without changing the outing',async t=>{
  const page=await player(t,'?practice=toreadora-rock',{reducedMotion:'no-preference',init:()=>{
    localStorage.setItem('cajas-explorer-preferences-v2',JSON.stringify({walkPace:6,walkFirstPerson:true,sound:false}));
  }});
  const get=()=>page.evaluate(()=>({state:cajasExplorer.getState(),feet:cajasExplorer.getFooting()}));
  const {state:start}=await get();
  assert.equal(start.walkPace,1);
  assert.equal(start.walkFirstPerson,false);
  await page.locator('#trail-fold').press('Space');
  assert.equal(await page.locator('#trail-fold').getAttribute('aria-expanded'),'false');
  await page.keyboard.down('w');
  await page.waitForFunction(()=>cajasExplorer.getFooting().barrier==='rock');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'world-canvas');
  const distance=({state:s})=>Math.hypot(s.x-start.x,s.z-start.z);
  assert.ok(distance(await get())<1.3);
  await page.keyboard.press('Space');
  await page.waitForFunction(from=>{
    const {x,z}=cajasExplorer.getState();
    return Math.hypot(x-from.x,z-from.z)>2.7;
  },start);
  await page.keyboard.up('w');
  await page.locator('#trail-fold').click();
  await page.waitForFunction(()=>document.getElementById('trail-cue').textContent.includes('m across'));
  assert.ok(await page.locator('#profile-arc').evaluate(arc=>arc.points.length>1));
  await page.locator('#trail-restart').click();
  await page.waitForFunction(()=>document.getElementById('trail-cue').textContent.includes('press Space'));
  await page.keyboard.down('c');
  await page.waitForFunction(()=>cajasExplorer.getRockSmash().broken>0);
  await page.keyboard.up('c');
  await page.locator('#trail-restart').click();
  assert.equal(await page.evaluate(()=>cajasExplorer.getRockSmash().broken),0);
  assert.ok(distance(await get())<.01);
  await page.locator('#trail-play').click();
  await page.waitForFunction(()=>!cajasExplorer.getFooting().playing && cajasExplorer.getFooting().steps>0);
  const replay=await get();
  assert.ok(distance(replay)>8.8,'the hiker jumped onto the rock, stepped off and kept walking');
  assert.equal(replay.state.mode,'walk');
  await page.locator('#trail-site').selectOption('ruta-flat');
  await page.locator('#trail-tuning summary').click();
  await page.locator('#trail-weather').selectOption('wet');
  await page.waitForFunction(()=>cajasExplorer.getFooting().surface==='mud');
  await page.keyboard.press('Space');
  await page.waitForFunction(()=>cajasExplorer.getFooting().last?.impact);
  const {feet,state}=await get();
  assert.equal(feet.steps,1);
  assert.equal(feet.prints,1);
  assert.match(await page.locator('#trail-cue').innerText(),/Landed in place on mud/);
  assert.ok(Math.abs(state.clearance-1.85)<.01);
  assert.equal(await page.evaluate(()=>cajasExplorer.getSound().footsteps),0);
  await page.locator('#trail-pace').press('ArrowRight');
  await page.locator('#trail-view').selectOption('eye');
  assert.equal((await get()).state.walkPace,2);
  assert.ok((await get()).state.walkFirstPerson);
  await page.keyboard.press('g');
  await page.keyboard.press('=');
  await page.waitForFunction(()=>{
    const saved=new URL(location.href).searchParams;
    return saved.get('walkPace')==='3' && saved.get('walkView')==='follow' && saved.get('ground')==='wet';
  });
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('cajas-explorer-preferences-v2')));
  assert.equal(saved.walkPace,6);
  assert.ok(saved.walkFirstPerson);
});

test('touch and controller jump once per press, including in the Canvas preview',async t=>{
  const page=await player(t,'?practice=ruta-flat',{canvas:true,hasTouch:true,isMobile:true,viewport:{width:390,height:844},init:()=>{
    const pad={index:0,id:'Test controller',mapping:'standard',connected:true,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  }});
  await page.waitForFunction(()=>cajasExplorer.getController().status==='ready');
  await page.waitForFunction(()=>document.getElementById('trail-key').textContent==='RB');
  assert.equal(await page.locator('#trail-fold').getAttribute('aria-expanded'),'false');
  const jump=page.locator('#jump-touch');
  await jump.tap();
  await page.waitForFunction(()=>cajasExplorer.getFooting().last?.impact);
  await page.waitForFunction(()=>cajasExplorer.getSound().bootsReady);
  const sounds=await page.evaluate(()=>cajasExplorer.getSound().footsteps);
  await page.evaluate(()=>navigator.getGamepads()[0].buttons[5]={value:1,pressed:true});
  await page.waitForFunction(()=>cajasExplorer.getFooting().steps===2);
  await page.waitForTimeout(900);
  const feet=await page.evaluate(()=>cajasExplorer.getFooting());
  assert.equal(feet.steps,2);
  assert.equal(await page.evaluate(()=>cajasExplorer.getSound().footsteps),sounds+1);
  assert.equal(feet.jump,null);
  assert.equal(feet.fragments,0);
  await page.evaluate(()=>navigator.getGamepads()[0].buttons[5]={value:0,pressed:false});
  for(const size of [{width:390,height:844},{width:640,height:360},{width:320,height:568}]){
    await page.setViewportSize(size);
    await settle(page);
    const box=await jump.boundingBox();
    assert.ok(box.width>=44 && box.height>=44);
    assert.ok(await jump.evaluate(el=>{
      const {x,y,width,height}=el.getBoundingClientRect();
      return document.elementFromPoint(x+width/2,y+height/2)===el;
    }));
  }
});

test('Toreadora storm holds the same strike for the shutter, lake and cloud views',async t=>{
  const page=await player(t,'?watch=storm&moment=flash',{reducedMotion:'no-preference',init:()=>{
    localStorage.setItem('cajas-explorer-preferences-v2',JSON.stringify({sound:true,atmosphere:'mist',labels:true}));
  }});
  const weather=()=>page.evaluate(()=>cajasExplorer.getWeather());
  const still=await weather();
  assert.equal(still.time,32);
  assert.equal(still.strike.at,32);
  assert.ok(!still.playing);
  await page.keyboard.press('p');
  const frame=await page.locator('#photo-frame').boundingBox();
  assert.ok(Math.abs(frame.width/frame.height-2)<.01,'landscape weather photos include the full panorama');
  await page.locator('#photo-shutter').click();
  await page.waitForFunction(()=>document.getElementById('camera-count').textContent.startsWith('1/'));
  await page.locator('#camera-gallery').click();
  await page.locator('#gallery-grid button').click();
  assert.match(await page.locator('#gallery-date').innerText(),/Lightning at 16:15 in game/);
  const viewport=page.viewportSize();
  await page.setViewportSize({width:568,height:320});
  await settle(page);
  assert.ok(await page.locator('#photo-gallery').evaluate(dialog=>
    dialog.scrollHeight<=dialog.clientHeight+1 && dialog.scrollWidth<=dialog.clientWidth+1
  ),'the weather caption and gallery controls fit on a short screen');
  await page.setViewportSize(viewport);
  await page.locator('#gallery-close').click();
  await page.keyboard.press('Escape');
  await page.locator('#weather-panel').waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'weather-photo');
  assert.deepEqual((await weather()).strike,still.strike);
  await page.locator('#weather-play').click();
  await page.waitForFunction(()=>cajasExplorer.getSound().thunderCount===1);
  const {lastThunder}=await page.evaluate(()=>cajasExplorer.getSound());
  assert.equal(lastThunder.strike,still.strike.id);
  assert.ok(Math.abs(lastThunder.delay-lastThunder.distance/343)<.001);
  // Pick the shore in the same frame as the bookmark. The pending strike
  // must remain over the original ridge even on a slow device.
  await page.evaluate(()=>{
    document.querySelector('[data-moment=flash]').click();
    const view=document.getElementById('weather-vantage');
    view.value='shore';
    view.dispatchEvent(new Event('change',{bubbles:true}));
  });
  await settle(page);
  const shore=await weather();
  assert.equal((await page.evaluate(()=>cajasExplorer.getState())).mode,'walk');
  assert.deepEqual(shore.strike,still.strike);
  assert.ok(shore.toStrike.distance<still.toStrike.distance);
  await page.locator('#weather-vantage').selectOption('east');
  await settle(page);
  const east=await view(page);
  await page.locator('#weather-photo').click();
  await settle(page);
  assert.equal(await page.locator('#camera-subject').textContent(),'Lightning');
  assert.ok((await view(page)).yaw<0,'the lens finds a strike behind the pilot');
  await page.keyboard.press('Escape');
  await settle(page);
  assert.ok(Math.abs((await view(page)).yaw-east.yaw)<.01,'the pilot keeps the original view');
  await page.locator('#weather-vantage').selectOption('clouds');
  await settle(page);
  const above=await weather();
  assert.equal(above.aloft,1);
  assert.equal(above.rainHere,0);
  assert.deepEqual(above.strike,still.strike);
  await page.locator('[data-moment=clearing]').click();
  await settle(page);
  assert.equal((await weather()).rainbow,1);
  assert.equal(await page.locator('#weather-local').textContent(),'17:18');
  assert.equal(await page.locator('#weather-vantage').inputValue(),'east');
  await page.locator('#weather-adjust').click();
  await page.locator('#weather-restore').click();
  assert.equal(await weather(),null);
  assert.equal(await page.locator('#time-select').inputValue(),'mist');
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('cajas-explorer-preferences-v2'))),
    {sound:true,atmosphere:'mist',labels:true});
});

test('touch storm replay snaps to a flash, while arrow keys step through the fading light',async t=>{
  const page=await player(t,'?watch=storm',{hasTouch:true,isMobile:true,viewport:{width:390,height:844},
    reducedMotion:'no-preference',init:()=>localStorage.setItem('cajas-explorer-preferences-v2',
      JSON.stringify({sound:false,walkFirstPerson:false,chase:true,atmosphere:'golden'}))});
  const weather=()=>page.evaluate(()=>cajasExplorer.getWeather());
  const box=await page.locator('#weather-profile').boundingBox();
  const seek=page.locator('#weather-seek');
  assert.ok(box.x>0 && box.x+box.width<390 && box.height>=44);
  await page.touchscreen.tap(box.x+box.width*39.5/135,box.y+box.height/2);
  await settle(page);
  const hit=await weather();
  assert.equal(hit.time,39.5);
  assert.equal(hit.strike.at,39.5);
  assert.equal(hit.playing,false);
  await seek.press('ArrowRight');
  await settle(page);
  const next=await weather();
  assert.equal(next.time,39.6);
  assert.ok(next.flash<hit.flash);
  await page.locator('#weather-adjust').tap();
  await page.locator('#weather-front').selectOption('hail');
  await settle(page);
  assert.equal((await weather()).hailHere,1);
  await page.locator('#weather-adjust').tap();
  await page.locator('#weather-replay').tap();
  await settle(page);
  const before=await weather();
  assert.equal(before.front,'auto');
  assert.ok(before.playing && before.time<3);
  await page.locator('#weather-fold').tap();
  await page.locator('#weather-mini').waitFor();
  assert.ok(!await page.locator('#weather-panel').isVisible());
  await page.keyboard.press('Space');
  await page.waitForFunction(()=>cajasExplorer.getState().cruising);
  await page.locator('#weather-mini').tap();
  await settle(page);
  assert.ok(!await page.evaluate(()=>cajasExplorer.getState().cruising));
  assert.ok((await weather()).time>before.time);
  assert.equal(await page.evaluate(()=>cajasExplorer.getSound().thunderCount),0);
  await page.locator('#weather-adjust').tap();
  await page.locator('#weather-panel label[for=weather-lightning]').tap();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('cajas-explorer-preferences-v2')));
  assert.equal(saved.lightning,false);
  assert.equal(saved.atmosphere,'golden');
  assert.equal(saved.walkFirstPerson,false);
  assert.equal(saved.chase,true);
  assert.equal(saved.sound,false);
});

test('weather in place respects reduced motion, hands back the river and leaves the pilot on the bank',async t=>{
  const page=await player(t,'?watch=after-rain&walkView=first');
  const read=()=>page.evaluate(()=>{
    const {x,z,mode}=cajasExplorer.getState();
    return {pose:{x,z,mode},weather:cajasExplorer.getWeather()};
  });
  const start=await read();
  await page.locator('#ford-storm').click();
  await page.waitForFunction(()=>cajasExplorer.getWeather()?.replay);
  await page.locator('#tools-toggle').click();
  await page.locator('#weather-toggle').click();
  await page.locator('#weather-panel').waitFor();
  assert.equal(await page.locator('#weather-vantage').isVisible(),false);
  assert.equal(await page.locator('#weather-lightning').isChecked(),false);
  await page.locator('[data-moment=flash]').click();
  await settle(page);
  const {weather,pose}=await read();
  assert.deepEqual(pose,start.pose);
  assert.ok(!weather.replay && !weather.playing && weather.rainHere>.7);
  assert.equal(weather.flash,0);
  assert.equal(weather.strike,null);
  await page.keyboard.press('Escape');
  await page.keyboard.press('y');
  await page.locator('#weather-adjust').click();
  await page.locator('#weather-restore').click();
  await settle(page);
  assert.equal((await read()).weather,null);
  assert.deepEqual((await read()).pose,start.pose);
  await page.locator('#ford').waitFor();
  assert.equal(await page.locator('#options-weather #living-settings').count(),1);
  await page.locator('#ford-storm').click();
  await page.waitForFunction(()=>cajasExplorer.getWeather()?.replay);
});

test('Canvas weather opens from Simulations and remembers the lightning opt-out in Free Explore',async t=>{
  const page=await player(t,'?simulations',{canvas:true,reducedMotion:'no-preference'});
  await page.locator('#sim-choices button').filter({hasText:'Sky & weather'}).click();
  await page.locator('#game-weather').click();
  await page.locator('[data-moment=flash]').click();
  await page.waitForFunction(()=>cajasExplorer.getWeather()?.strike?.at===32);
  await page.locator('#weather-adjust').click();
  await page.locator('#weather-panel label[for=weather-lightning]').click();
  await page.waitForFunction(()=>!cajasExplorer.getWeather().strike);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('cajas-explorer-preferences-v2')).lightning),false);
  await page.locator('#weather-restore').click();
  await page.keyboard.press('Escape');
  await page.locator('#game-settings').click();
  await page.locator('#settings-nav [data-group=weather]').click();
  await page.locator('#settings-weather').click();
  await page.locator('#weather-panel').waitFor();
  assert.equal(await page.locator('#weather-lightning').isChecked(),false);
  await page.locator('[data-moment=hail]').click();
  await page.waitForFunction(()=>cajasExplorer.getWeather().hailHere>.9);
});
