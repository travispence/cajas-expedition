// With the local player running, run this separately from the dependency-free
// simulation suite. Playwright drives an isolated Chrome profile.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const port = process.env.CAJAS_PORT || process.env.SVG_WORKBENCH_PORT || 8794;
const url = `http://127.0.0.1:${port}/experiments/flight/`;
let browser;
before(async () => { browser = await chromium.launch({channel:'chrome'}); });
after(async () => { await browser?.close(); });

async function player(t, path = '', {canvas=false, ...options} = {}) {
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
  assert.equal(await page.locator('#birds-panel').isVisible(),false);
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
