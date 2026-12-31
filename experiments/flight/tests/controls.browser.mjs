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
  // A lake shader can fail to link without a page error. The fish
  // and controller would still work over an invisible water surface.
  if(path==='?watch=fishing')page.on('console',message=>{
    if(/WebGLProgram: Shader Error|GL_INVALID_OPERATION/i.test(message.text()))
      errors.push(message.text().slice(0,500));
  });
  t.after(async () => {
    await page.close();
    if(canvas)await engine.close();
    assert.deepEqual(errors, []);
  });
  page.setDefaultTimeout(35000);
  await page.bringToFront();
  if(init)await page.addInitScript(init);
  else if(/watch=(fishing|toreadora-stones|wilderness|llaviucu-lake)/.test(path))
    await page.addInitScript(()=>Object.defineProperty(navigator,'getGamepads',{value:()=>[]}));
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
  const diagram = page.locator('#control-map');
  assert.equal(await diagram.getAttribute('data-device'),'keyboard');
  assert.equal(await diagram.locator('[data-tone=gold][data-cap]').count(),2);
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
  assert.match(await diagram.innerText(),/Mark subject/);
  assert.match(await diagram.innerText(),/Field journal/);
  assert.ok(await diagram.locator('[data-cap=F][data-tone=mint]').isVisible());
  await page.locator('.input-method label').filter({hasText:'Touch'}).click();
  assert.match(await guide.innerText(),/Pinch/i);
  assert.equal(await diagram.isVisible(),false);
  await page.locator('.input-method label').filter({hasText:'Controller'}).click();
  assert.match(await guide.innerText(),/Right stick/i);
  assert.equal(await diagram.getAttribute('data-device'),'controller');
  assert.match(await diagram.innerText(),/Put away/);
  assert.ok(await diagram.locator('[data-cap=ZL][data-tone=mint]').isVisible());
  assert.ok(await diagram.locator('[data-cap=A][data-tone=gold]').isVisible());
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
  await page.locator('body[data-mode=flight] #swap-form[data-action=Walk]').waitFor();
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
  await page.locator('body[data-mode=orbit] #swap-form[data-action=Return]').waitFor();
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
  phase => window.cajasExplorer.getFishing().phase === phase, phase, {timeout:phase==='bite'?95000:35000}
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

const fishingPose=page=>page.evaluate(()=>{
    const {mode,x,y,z,heading,walkFirstPerson}=window.cajasExplorer.getState();
    return {mode,x,y,z,heading,walkFirstPerson};
});

function rodControls(page){
  const ready=()=>page.waitForFunction(()=>cajasExplorer.getController().status==='ready');
  const button=async(index,down)=>{
    await page.evaluate(([i,on])=>navigator.getGamepads()[0].buttons[i]={pressed:on,value:Number(on)},[index,down]);
    await settle(page);
  };
  const press=async i=>{await ready();await button(i,true);await button(i,false);};
  const legend=async (id,key)=>{
    const kbd=page.locator('#'+id+' kbd');
    await page.waitForFunction(([id,text])=>document.querySelector('#'+id+' kbd')?.textContent===text,[id,key],{timeout:3500});
    assert.ok(await kbd.isVisible(),id+' needs a visible '+key);
    assert.ok(await kbd.evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=11));
  };
  return {ready,button,press,legend};
}

test('fishing shows the active controls and lets keyboard and gamepad trade the same rod',async t=>{
  const page=await player(t,'?watch=toreadora-stones',{init:()=>{
    const pad={id:'Xbox Wireless Controller',mapping:'standard',connected:true,index:0,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  }});
  const {ready,button,press,legend}=rodControls(page);
  assert.equal(await page.locator('#fish-buttons button').count(),2);
  await ready();
  await page.locator('#fish-call').waitFor();
  await legend('fish-call','LB');
  await press(4);
  await waitForFish(page,'aim');
  await ready();
  await legend('fish-action','RT');
  await legend('fish-extra','X');
  await press(9);
  const guide=page.locator('#fish-help');
  assert.ok(await guide.isVisible());
  assert.deepEqual(await guide.locator('kbd').allTextContents(),['RT','A','Left stick','X']);
  assert.match(await guide.innerText(),/Trophy.*50/);
  await press(0);
  await page.setViewportSize({width:320,height:660});
  await settle(page);
  await legend('fish-action','RT');
  await page.setViewportSize({width:1100,height:740});
  const start=await fishing(page);
  await press(5);
  assert.equal((await fishing(page)).targetId,start.targetId);
  await page.keyboard.press('f');
  await legend('fish-action','Space');
  assert.equal((await fishing(page)).targetId,start.targetId);
  await page.keyboard.press('ArrowRight');
  assert.equal((await fishing(page)).targetId,-1);
  await press(5);
  await legend('fish-action','RT');
  await button(7,true);
  await waitForFish(page,'load');
  await button(7,false);
  await waitForFish(page,'wait');
  await reel(page,down=>button(7,down));
  await legend('fish-action','A');
  await press(0);
  await waitForFish(page,'aim');
  await page.keyboard.press('p');
  await legend('fish-exit','Esc');
  assert.ok((await fishing(page)).paused);
  assert.deepEqual(await guide.locator('kbd').allTextContents(),['Space','Arrows','C']);
  await page.keyboard.press('Space');
  assert.equal(await page.locator('#fish-buttons button:visible').count(),2);
  await page.keyboard.down('Space');
  await waitForFish(page,'load');
  await page.keyboard.press('c');
  await page.keyboard.up('Space');
  await waitForFish(page,'aim');
  await button(0,true);
  await waitForFish(page,'load');
  await legend('fish-action','A');
  assert.match(await page.locator('#fish-task').innerText(),/Release A/);
  await button(0,false);
  await press(1);
  assert.equal((await fishing(page)).active,false);
});

test('fishing reads a remapped half squeeze, drives both motors and stops the reel on disconnect',async t=>{
  const page=await player(t,'?watch=fishing',{init:()=>{
    window.pulses=[];
    const pad={id:'Xbox Wireless Controller',mapping:'standard',connected:true,index:0,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false})),
      vibrationActuator:{
        playEffect:(type,params)=>window.pulses.push({type,...params}),
        reset:()=>window.pulses.push({type:'reset'}),
      }};
    Object.defineProperty(navigator,'getGamepads',{value:()=>pad.connected?[pad]:[]});
    localStorage.setItem('cajas-controller-v1:'+JSON.stringify([pad.id,pad.mapping]),
      JSON.stringify({profile:{buttons:{boost:6,objective:7}}}));
  }});
  const {ready,press,legend}=rodControls(page);
  await ready();await waitForFish(page,'aim');
  await press(6);await waitForFish(page,'wait');
  await legend('fish-action','LT');
  await waitForFish(page,'bite');
  await page.evaluate(()=>{
    navigator.getGamepads()[0].buttons[6]={pressed:true,value:.6};
  });
  await page.waitForFunction(()=>cajasExplorer.getFishing().drive>.32);
  const playing=await fishing(page);
  assert.ok(playing.drive<=.41 && playing.held);
  await legend('fish-action','LT');
  await page.waitForFunction(()=>cajasExplorer.getFishing().wound>.32);
  const meter=page.getByRole('meter',{name:'Line tension'});
  assert.ok(await meter.getAttribute('aria-valuetext'));
  await page.evaluate(()=>navigator.getGamepads()[0].connected=false);
  await page.waitForFunction(()=>cajasExplorer.getFishing().paused);
  const paused=await fishing(page);
  assert.equal(paused.drive,0);
  assert.equal(paused.held,false);
  const pulses=await page.evaluate(()=>window.pulses);
  assert.ok(pulses.some(p=>p.type==='dual-rumble' && p.duration===85));
  assert.ok(pulses.some(p=>p.type==='dual-rumble' && p.duration!==85 && p.strongMagnitude>0 && p.weakMagnitude>0));
  assert.equal(pulses.at(-1).type,'reset');
  await legend('fish-action','Space');
  await page.keyboard.press('Space');
  await page.keyboard.down('Space');
  await page.waitForFunction(()=>cajasExplorer.getFishing().drive>.7);
  await page.keyboard.up('Space');
  assert.equal(await page.evaluate(()=>window.pulses.length),pulses.length);
  await page.keyboard.press('Escape');
});

test('a held cast previews a long flight and changing lures keeps the same lake',async t=>{
  const page=await player(t,'?watch=fishing',{reducedMotion:'no-preference'});
  await waitForFish(page,'aim');
  const start=await fishing(page);
  assert.ok(-start.aim.z>15);
  assert.match(await page.locator('#fish-hint').textContent(),/hold for distance/i);
  await page.keyboard.down('Space');
  await page.waitForFunction(()=>cajasExplorer.getFishing().cast?.progress===1);
  const cast=await fishing(page);
  assert.ok(cast.cast.range>30 && !cast.cast.blocked);
  assert.ok(cast.landing.x>0 && cast.landing.x<1100 && cast.landing.y>65 && cast.landing.y<610);
  const displayed=await page.locator('#fish-stage').textContent();
  assert.ok(displayed.includes(cast.cast.range.toFixed(1)+' m'),displayed);
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(a=>cajasExplorer.getFishing().cast.loft>a+4,cast.cast.loft);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('Space');
  await waitForFish(page,'wait');
  const wet=await fishing(page);
  assert.ok(wet.cast.range>30);
  assert.equal(wet.checks,0);
  assert.equal(wet.follower,-1);
  assert.ok(Math.hypot(wet.float[0]-wet.cast.x,wet.float[2]-wet.cast.z)<.1);
  assert.match(await page.locator('#fish-stage').innerText(),/bites|feeding|quiet/i);
  await page.keyboard.press('c');
  await waitForFish(page,'aim');
  for(const name of ['Spinner','Nymph','Dry fly']){
    await page.keyboard.press('c');
    const a=await fishing(page);
    assert.match(await page.locator('#fish-stage').textContent(),new RegExp(name));
    assert.equal(a.angler.count,0);
    assert.equal(a.casts,1);
    assert.deepEqual(a.trout.map(f=>f.tag),start.trout.map(f=>f.tag));
  }
  await page.keyboard.press('Escape');
});

test('Free Explore fishing opens the live lake from E or Fish, without a backpack trip',async t=>{
  const page=await player(t,'?watch=toreadora-stones');
  const key=value=>page.keyboard.press(value);
  const start=await fishingPose(page);
  await page.locator('#fish-call').waitFor();
  // A click on the water itself is already the quick stone throw.
  await clickLandscape(page,460,155);
  await lockState(page,true);
  await key('e');
  await lockState(page,false);
  await waitForFish(page,'aim');
  const first=await fishing(page);
  assert.equal(first.mode,'pool');
  assert.equal(first.profile.code,'CJ-003');
  assert.equal(first.angler.place,'Toreadora');
  assert.equal(first.trout.length,5);
  assert.equal(await page.locator('#fish-lanes').isVisible(),false);
  await key('Space');
  await reel(page,down=>down?page.keyboard.down('Space'):page.keyboard.up('Space'));
  assert.equal((await fishing(page)).angler.count,1);
  await key('Space');
  await waitForFish(page,'aim');
  await key('Escape');
  await settle(page);
  assert.deepEqual(await fishingPose(page),start);
  assert.equal(await page.evaluate(()=>localStorage.getItem('cajas-fishing-v1')),null);
  const log=await page.evaluate(()=>JSON.parse(localStorage.getItem('cajas-angler-log-v1')));
  assert.equal(log.length,1);
  assert.equal(log[0].place,first.angler.place);
  assert.ok(log[0].range>0);
  await page.locator('#fish-call').click();
  await waitForFish(page,'aim');
  assert.equal((await fishing(page)).mode,'pool');
  await key('Escape');
  assert.deepEqual(await fishingPose(page),start);
});

test('watching a fishing rise on foot leads the same fish and returns it to the lake',async t=>{
  const page=await player(t,'?watch=toreadora-stones');
  const key=value=>page.keyboard.press(value);
  await page.waitForFunction(()=>window.cajasExplorer.getFishing().watching?.ring?.kind==='rise');
  const before=await fishing(page), {trout,ring}=before.watching;
  assert.equal(before.active,false);
  assert.equal(before.watching.afloat,false);
  const feeding=trout.find(f=>f.tag===ring.tag);
  assert.ok(Math.hypot(feeding.x-ring.x,feeding.z-ring.z)<.4);
  await key('e');
  await waitForFish(page,'aim');
  const aim=await fishing(page);
  assert.equal(aim.watching,null);
  assert.deepEqual(aim.trout.map(f=>f.tag),trout.map(f=>f.tag));
  const target=aim.trout[aim.rise];
  assert.equal(target.tag,feeding.tag);
  assert.ok(Math.hypot(target.world.x-feeding.x,target.world.z-feeding.z)<.35);
  assert.ok(Math.hypot(target.x-aim.aim.x,target.z-aim.aim.z)>.4);
  await key('ArrowLeft');
  assert.equal((await fishing(page)).rise,-1);
  await key('Escape');
  await page.waitForFunction(()=>window.cajasExplorer.getFishing().watching);
  assert.deepEqual((await fishing(page)).watching.trout.map(f=>f.tag),trout.map(f=>f.tag));
  assert.equal(await page.evaluate(()=>localStorage.getItem('cajas-angler-log-v1')),null);
  await page.locator('#pause-toggle').click();
  await page.locator('#game-settings').click();
  await page.locator('#settings-nav [data-group="wildlife"]').click();
  await page.locator('label[for="wildlife-toggle"]').click();
  // Settings freezes the last rendered frame. Resume to see the change.
  await key('Escape');
  await key('Escape');
  await page.waitForFunction(()=>!window.cajasExplorer.getFishing().watching);
  await page.locator('#fish-call').waitFor();
});

test('kayak fishing shows the Switch labels, follows a trigger remap and pauses on unplug',async t=>{
  const page=await player(t,'?watch=wilderness&site=kayak',{init:()=>{
    const pad={id:'Nintendo Switch Pro Controller',index:0,mapping:'standard',connected:true,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>pad.connected?[pad]:[]});
    localStorage.setItem('cajas-controller-v1:'+JSON.stringify([pad.id,pad.mapping]),
      JSON.stringify({profile:{buttons:{boost:6,objective:7}}}));
  }});
  const {ready,button,press,legend}=rodControls(page);
  await ready();
  await page.locator('#wild-strip').waitFor();
  await legend('wild-alt','L');
  await page.keyboard.press('?');
  await page.locator('#controls-panel').waitFor();
  await page.locator('#controls-panel [value="controller"] + span').click();
  const rodRow=page.locator('#mode-bindings div').filter({hasText:'Cast, hook and reel'});
  assert.match(await rodRow.innerText(),/ZL/);
  await page.keyboard.press('Escape');
  // The first poll after a menu change disarms buttons carried over
  // from the menu. Press L only after the lake has the controls back.
  await page.locator('#wild-strip').waitFor();
  await settle(page);
  await legend('wild-alt','E');
  await press(4);
  await waitForFish(page,'aim');
  await legend('fish-action','ZL');
  await press(1);
  await press(11);
  await page.waitForFunction(()=>cajasExplorer.getFishing().watching?.afloat);
  await legend('boat-fish','L');
  await page.keyboard.down('w');
  try{
    await page.waitForFunction(()=>cajasExplorer.getWilderness().boat.distance>2);
    await legend('boat-fish','E');
  }finally{await page.keyboard.up('w');}
  await page.waitForFunction(()=>cajasExplorer.getWilderness().boat.velocity<.12);
  await press(4);
  await waitForFish(page,'aim');
  await legend('fish-action','ZL');
  await legend('fish-extra','Y');
  await ready();
  await button(6,true);
  await waitForFish(page,'load');
  await page.evaluate(()=>navigator.getGamepads()[0].connected=false);
  await page.waitForFunction(()=>cajasExplorer.getFishing().paused);
  assert.equal((await fishing(page)).casts,0);
  await legend('fish-action','Space');
  await page.keyboard.press('Space');
  await page.keyboard.press('Escape');
  await legend('boat-fish','E');
});

test('a short phone keeps the lake shortcuts clear and can fish from shore or the kayak',async t=>{
  const page=await player(t,'?watch=wilderness&site=kayak',{
    viewport:{width:568,height:320},isMobile:true,hasTouch:true,
  });
  const strip=page.locator('#wild-strip');
  await strip.waitFor();
  async function shortcuts(){
    const overlap=await strip.evaluate(el=>{
      const rect=el.getBoundingClientRect();
      return [...document.querySelectorAll('#toast,#atlas-cue,#sound-captions li')].some(n=>{
        const r=n.getBoundingClientRect();
        return r.width && r.height && r.bottom>rect.top && r.top<rect.bottom && r.right>rect.left && r.left<rect.right;
      });
    });
    assert.equal(overlap,false,'A hint or sound caption covers the lake controls');
  }
  await shortcuts();
  assert.equal(await strip.locator('kbd:visible').count(),0);
  await page.locator('#wild-alt').tap();
  await waitForFish(page,'aim');
  await page.locator('#fish-exit').tap();
  await page.setViewportSize({width:320,height:568});
  await page.keyboard.press('Shift');
  await page.locator('#wild-alt kbd').waitFor();
  assert.equal(await page.locator('#wild-alt kbd').textContent(),'E');
  await shortcuts();
  await page.locator('#wild-use').tap();
  await page.waitForFunction(()=>cajasExplorer.getFishing().watching?.afloat);
  await page.locator('#boat-fish').tap();
  await waitForFish(page,'aim');
  assert.equal(await page.locator('#fishing kbd:visible').count(),0);
  await page.locator('#fish-exit').tap();
  await page.waitForFunction(()=>cajasExplorer.getFishing().watching?.afloat);
});

test('kayak fishing keeps the trout spotted after paddling out and drifting to a stop',async t=>{
  const page=await player(t,'?watch=wilderness&site=kayak',{reducedMotion:'no-preference'});
  const key=value=>page.keyboard.press(value);
  await page.locator('#wild-strip').waitFor();
  await key('Enter');
  await page.waitForFunction(()=>window.cajasExplorer.getFishing().watching?.afloat);
  await page.keyboard.down('w');
  try{await page.waitForFunction(()=>window.cajasExplorer.getWilderness().boat.distance>4);}
  finally{await page.keyboard.up('w');}
  await page.waitForFunction(()=>window.cajasExplorer.getWilderness().boat.velocity<.12 &&
    window.cajasExplorer.getFishing().watching?.ring?.kind==='rise' &&
    window.cajasExplorer.getFishing().watching.ring.age<.6);
  const {watching}=await fishing(page);
  assert.equal(watching.lakeId,4554);
  const observed=watching.trout.find(f=>f.tag===watching.ring.tag);
  await key('e');
  await waitForFish(page,'aim');
  const aboard=await fishing(page);
  assert.equal(aboard.mode,'pool');
  const fish=aboard.trout.find(f=>f.tag===observed.tag);
  assert.ok(fish,'the rising trout is still in casting range');
  assert.ok(Math.hypot(fish.world.x-observed.x,fish.world.z-observed.z)<.4);
  await key('Escape');
  await page.waitForFunction(()=>window.cajasExplorer.getFishing().watching?.afloat);
  const back=await fishing(page);
  assert.deepEqual(back.watching.trout.map(f=>f.tag),aboard.trout.map(f=>f.tag));
  await key('Escape');
  await page.waitForFunction(()=>window.cajasExplorer.getFishing().watching?.afloat===false);
});

test('Go fishing from Lake discoveries returns to the original Free Explore outing',async t=>{
  const page=await player(t);
  await page.locator('#book-free').click();
  await page.locator('#journey-book').waitFor({state:'hidden'});
  await settle(page);
  const origin=await fishingPose(page);
  await page.locator('#pause-toggle').click();
  await page.locator('#game-simulations').click();
  await page.locator('#sim-choices button[data-option=explore]').click();
  await page.locator('#sim-explore a[href="?watch=fishing"]').click();
  await waitForFish(page,'aim');
  const trip=await fishing(page);
  assert.equal(trip.mode,'pool');
  assert.equal(trip.angler.place,'Toreadora');
  assert.equal(page.url(),url);
  await page.locator('#fish-exit').click();
  await page.locator('#visit-back').click();
  await page.locator('#visit-back').waitFor({state:'hidden'});
  assert.deepEqual(await fishingPose(page),origin);
  assert.equal((await fishing(page)).active,false);
});

test('Five casts fishing saves three notebook pictures, awards Two trout and returns to the walker', async t=>{
  const page=await player(t,'?watch=five-casts');
  const key=value=>page.keyboard.press(value);
  const start=await fishingPose(page);
  await waitForFish(page,'aim');
  assert.equal((await fishing(page)).mode,'bank');
  await key('Space');
  await waitForFish(page,'wait');
  await key('p');
  const before=await fishing(page);
  assert.ok(before.paused);
  await settle(page);
  assert.equal((await fishing(page)).time,before.time);
  await key('Space');
  await reel(page,down=>down?page.keyboard.down('Space'):page.keyboard.up('Space'));
  let records=0;
  const save=async()=>{
    await page.locator('#fish-extra').click();
    await page.locator('#fish-notice').filter({hasText:'Saved to gallery'}).waitFor();
    await page.locator('#fishing .find-stamp[data-painted=true]').waitFor();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'fish-action');
    assert.ok((await page.locator('#fish-notice').innerText()).includes('New field record · '+(++records)+' / 225 found'));
    if (records===1) {
      if(process.env.CAJAS_BIRD_SCREENSHOTS)await page.screenshot({path:process.env.CAJAS_BIRD_SCREENSHOTS+'/fishing-discovery.jpg',quality:91});
      await page.locator('#fish-extra').click();
      await page.locator('#notebook-entry').waitFor();
      assert.equal(await page.locator('#notebook-name').innerText(),'Rainbow trout');
      assert.ok(await page.locator('#notebook-suggestion').isVisible());
      await key('Escape');
      await page.locator('#wildlife-notebook').waitFor({state:'hidden'});
      assert.ok(await page.locator('#fishing').isVisible());
      await page.locator('#fish-action').focus();
    }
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
  assert.deepEqual(await fishingPose(page),start);
  await clickLandscape(page,460,155);
  await lockState(page,true);
  await key('j');
  await page.locator('#book-life-total').filter({hasText:'3 / 225'}).waitFor();
  await page.locator('#book-notebook').click();
  await page.locator('#notebook-latest').click();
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
  await page.locator('#fishing[open]').waitFor({timeout:120000});
  assert.equal((await fishing(page)).records.best,score);
  assert.ok(await page.evaluate(()=>window.cajasExplorer.getChallenge().earned.includes('trout')));
});

test('holding Cast and sliding a thumb changes the trajectory before release',async t=>{
  const page=await player(t,'?watch=fishing',{viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await waitForFish(page,'aim');
  const cd=await page.context().newCDPSession(page);
  const send=(type,...touchPoints)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints});
  const b=await page.locator('#fish-action').boundingBox();
  const x=b.x+b.width/2,y=b.y+b.height/2;
  await send('touchStart',{x,y});
  await page.waitForFunction(()=>cajasExplorer.getFishing().cast?.progress===1);
  const initial=await fishing(page);
  await send('touchMove',{x:x-60,y:y-48});
  await settle(page);
  const moved=await fishing(page);
  assert.ok(moved.cast.loft>initial.cast.loft+5);
  assert.ok(moved.cast.x<initial.cast.x-4);
  await send('touchEnd');
  await waitForFish(page,'wait');
  const wet=await fishing(page);
  assert.equal(wet.casts,1);
  assert.ok(wet.distance>24);
  assert.ok(Math.hypot(wet.float[0]-moved.cast.x,wet.float[2]-moved.cast.z)<.05);
});

test('a tap on a visible trout casts ahead of it and touch keeps the water clear of key labels',async t=>{
  const page=await player(t,'?watch=fishing',{viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await waitForFish(page,'aim');
  const start=await fishing(page);
  assert.equal(start.targetId,-1);
  assert.ok(-start.aim.z>14);
  const trout=start.trout.find(f=>f.kind==='rainbow' && f.screen.x>8 && f.screen.x<382);
  assert.ok(trout.screen.x>0 && trout.screen.x<390);
  assert.equal(await page.locator('#fishing kbd:visible').count(),0);
  await page.touchscreen.tap(trout.screen.x,trout.screen.y);
  await waitForFish(page,'wait');
  const cast=await fishing(page);
  assert.equal(cast.targetId,trout.id);
  assert.ok(Math.hypot(cast.float[0]-trout.x,cast.float[2]-trout.z)>.4);
  await waitForFish(page,'bite');
  assert.equal((await fishing(page)).fishId,trout.id);
  await page.locator('#fish-exit').tap();
});

test('phone fishing in Trout rises uses a drag on the lake and preserves the school after release',async t=>{
  const page=await player(t,'?watch=fishing',{viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    init:()=>Object.defineProperty(navigator,'getGamepads',{value:()=>[]})});
  await waitForFish(page,'aim');
  const first=await fishing(page);
  assert.equal(first.mode,'pool');
  assert.equal(first.trout.length,5);
  await page.locator('#fish-pause').tap();
  assert.match(await page.locator('#fish-hint').innerText(),/CJ-003.*29\.2 m.*Modeled here/);
  assert.match(await page.locator('#fish-help').innerText(),/Tap a trout/);
  assert.equal(await page.locator('#fish-help kbd').count(),0);
  await page.locator('#fish-extra').tap();
  assert.doesNotMatch(await page.locator('#fish-gestures').innerText(),/second finger/);
  await page.locator('#fish-extra').tap();
  assert.match(await page.locator('#fish-gestures').innerText(),/second finger/);
  await page.locator('#fish-action').tap();
  const touch=await page.context().newCDPSession(page);
  const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
  // Drag back to the patch of open water visible after resuming.
  const {target:{x,y},aim}=await fishing(page);
  const direction=x<195?1:-1;
  // A fish can swim under the initial tap. Move far enough to leave
  // tap-to-lead before checking that the drag has taken over.
  await send('touchStart',{x:x+110*direction,y});
  await waitForFish(page,'load');
  await send('touchMove',{x:x+75*direction,y});
  await settle(page);
  assert.ok(((await fishing(page)).aim.x-aim.x)*direction>.25);
  await send('touchMove',{x,y});
  await settle(page);
  // A careful drag must still land under the fingertip, even after
  // holding past the normal release window of the Cast button.
  await page.waitForFunction(()=>cajasExplorer.getFishing().time>1.65);
  const drag=await fishing(page);
  assert.equal(drag.targetId,-1);
  assert.match(await page.locator('#fish-task').textContent(),/Lift to cast/);
  assert.ok(Math.hypot(drag.target.x-x,drag.target.y-y)<3);
  await send('touchEnd');
  await waitForFish(page,'wait');
  const cast=await fishing(page);
  assert.ok(Math.abs(cast.float[0]-aim.x)<.15);
  assert.ok(Math.abs(cast.float[2]-aim.z)<.15);
  assert.ok(cast.cast.placed && cast.cast.range>14);
  await reel(page,async down=>{
    if(!down)return send('touchEnd');
    const rect=await page.locator('#fish-action').boundingBox();
    await send('touchStart',{x:rect.x+rect.width/2,y:rect.y+20});
  });
  const landed=await fishing(page);
  assert.equal(landed.length,first.trout[landed.fishId].length);
  assert.equal(landed.angler.count,1);
  await page.setViewportSize({width:844,height:390});
  await page.locator('#fish-action').tap();
  await waitForFish(page,'aim');
  const next=await fishing(page);
  assert.deepEqual(next.trout.map(f=>f.length),first.trout.map(f=>f.length));
  await page.locator('#fish-extra').tap();
  assert.equal((await fishing(page)).angler.lure,1);
  // Even the closest cast needs to clear the text when held sideways.
  await send('touchStart',{x:335,y:195});
  await send('touchMove',{x:335,y:380});
  await settle(page);
  const loaded=await fishing(page);
  assert.equal(loaded.phase,'load');
  assert.ok(loaded.target.y+12<(await page.locator('#fish-stage').boundingBox()).y);
  await send('touchCancel');
  await waitForFish(page,'aim');
  assert.equal((await fishing(page)).casts,1);
  await page.locator('#fish-exit').tap();
  assert.equal((await fishing(page)).active,false);
});

test('phone fishing works from Lake discoveries through release and back to Free Explore in software mode',async t=>{
  const page=await player(t,'?simulations',{canvas:true,viewport:{width:320,height:568},isMobile:true,hasTouch:true});
  const picker=page.locator('#simulations-panel .chapter-picker select');
  const option=await picker.locator('option').filter({hasText:'Lake discoveries'}).innerText();
  await picker.selectOption({label:option});
  await page.locator('#sim-explore a[href="?watch=five-casts"]').tap();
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
  await waitForFish(page,'aim');
  assert.equal((await fishing(page)).mode,'pool');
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
  await page.locator('#swap-form').tap();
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
    // The field lens must return to that exact plant without another
    // tool strike, movement or collection roll.
    const before=await pilotLocation(page);
    await page.keyboard.press('o');
    await page.locator('#habitat-panel').waitFor();
    const plot=await lensState(page);
    assert.equal(plot.kind,'plot');
    assert.equal(plot.patch.kind,kind);
    assert.ok(plot.patch.cover<.3);
    await page.keyboard.press('Escape');
    assert.deepEqual(await pilotLocation(page),before);
    assert.deepEqual(await page.evaluate(()=>cajasExplorer.getPlantFinds()),bag);
    assert.equal(await page.evaluate(()=>cajasExplorer.getGrassCuts().swings),2);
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
  await page.locator('#swap-form').tap();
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

test('Z blends world styles in place and the Graphics selector follows the keyboard', async t=>{
  const page=await player(t,'?explore',{reducedMotion:'no-preference'});
  const state=()=>page.evaluate(()=>cajasExplorer.getState());
  if((await state()).renderer!=='webgl')return t.skip('Requires hardware WebGL');
  const style=()=>page.evaluate(()=>cajasExplorer.getWorldStyle());
  const picker=page.locator('#world-style');
  const key=value=>page.keyboard.press(value);
  const waitForStyle=id=>page.waitForFunction(id=>{
    const s=cajasExplorer.getWorldStyle();
    return s.selected===id && (id==='normal' ? s.neon+s.psychedelic===0 : s[id]===1);
  },id);
  // Check the rendered scene independently of the selection and uniform.
  const sample=()=>page.locator('#world-canvas').evaluate(canvas=>new Promise(resolve=>{
    requestAnimationFrame(()=>{
      const tile=document.createElement('canvas');
      tile.width=32;tile.height=20;
      const ctx=tile.getContext('2d');
      ctx.drawImage(canvas,0,0,32,20);
      const pixels=ctx.getImageData(0,0,32,20).data;
      let brightness=0,colour=0;
      for(let i=0;i<pixels.length;i+=4){
        const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
        brightness+=(r+g+b)/3;
        colour+=Math.max(r,g,b)-Math.min(r,g,b);
      }
      resolve({brightness:brightness/640,colour:colour/640});
    });
  }));
  const pose=async()=>{const {x,y,z,mode}=await state();return {x,y,z,mode};};
  const start=await pose();
  const normal=await sample();
  assert.equal((await style()).selected,'normal');
  // Sample inside the browser. Three keyboard round trips can take longer
  // than the entire fade when the graphics driver is busy.
  await page.evaluate(()=>{
    window.firstStyleFrame=new Promise(resolve=>window.addEventListener('keydown',()=>{
      requestAnimationFrame(()=>resolve(cajasExplorer.getWorldStyle()));
    },{once:true}));
  });
  await page.keyboard.down('z');
  await page.keyboard.down('z');
  await page.keyboard.up('z');
  const intermediate=await page.evaluate(()=>window.firstStyleFrame);
  assert.ok(intermediate.neon>0 && intermediate.neon<1, JSON.stringify(intermediate));
  assert.equal(await picker.inputValue(),'neon');
  await waitForStyle('neon');
  const neon=await sample();
  assert.ok(neon.brightness>10 && neon.brightness<normal.brightness*.75);
  await key('z');
  await waitForStyle('psychedelic');
  assert.ok((await sample()).colour>normal.colour+40);
  assert.deepEqual(await pose(),start);
  await key('Escape');
  await page.locator('#game-settings').click();
  await page.locator('#settings-nav [data-group="display"]').click();
  assert.equal(await picker.inputValue(),'psychedelic');
  await key('z');
  assert.equal((await style()).selected,'psychedelic');
  await picker.selectOption('neon');
  await key('Escape');
  await key('Escape');
  await waitForStyle('neon');
  await key('3');
  await key('z');
  await key('z');
  await waitForStyle('normal');
  assert.equal((await state()).mode,'orbit');
  assert.equal(await picker.inputValue(),'normal');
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
  assert.equal(await page.isVisible('#world-style'),false);
  assert.equal(await page.evaluate(()=>cajasExplorer.getWorldStyle()),null);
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
  assert.equal(await page.locator('#watch-name').innerText(),'A pause in the meadow');
  assert.ok(!(await page.locator('#watch-local').textContent()));
  assert.match(await page.locator('#watch-notes').textContent(),/Photograph/);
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
  assert.match(await page.locator('#watch-local').textContent(),/Anas/);
  assert.match(await page.locator('#watch-name').innerText(),/teal/i);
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

const lensState=page=>page.evaluate(()=>cajasExplorer.getHabitat());
const pilotLocation=page=>page.evaluate(()=>{
  const {x,y,z,mode}=cajasExplorer.getState();
  return {x,y,z,mode};
});
const lensFits=page=>page.evaluate(()=>['panel','dock','actions'].every(id=>{
  const el=document.getElementById('habitat-'+id);
  return el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1;
}));

test('living habitats hold a real contact for the shutter, then return to the same trail',async t=>{
  const page=await player(t,'?watch=habitats',{reducedMotion:'no-preference'});
  const before=await pilotLocation(page);
  await page.waitForFunction(()=>cajasExplorer.getHabitat()?.action==='sip');
  await page.keyboard.press('p');
  await page.locator('#photo-shutter').waitFor();
  const held=await lensState(page);
  assert.ok(held.patch.visits>=1);
  assert.ok(held.patch.nectar.some(n=>n<.2));
  await page.locator('#photo-shutter').click();
  await page.waitForFunction(()=>document.getElementById('camera-count').textContent.startsWith('1/'));
  const shot=await page.evaluate(async()=>{
    const {listPhotos,listNotebookPages}=await import('./js/photo-storage.js');
    const [p]=await listPhotos();
    return {bytes:p.blob.size,subjects:p.subjects.map(s=>s.speciesId),caption:p.habitat,
      pages:(await listNotebookPages()).map(s=>[s.id,s.featured.habitat])};
  });
  assert.ok(shot.bytes>5000);
  assert.ok(shot.subjects.includes('metaltail'),JSON.stringify(shot));
  assert.ok(shot.subjects.includes('plant:puya-clava-herculis'),JSON.stringify(shot));
  assert.match(shot.caption,/Puya flowers · \d+% nectar/);
  assert.ok(shot.pages.every(([,note])=>note===shot.caption));
  await page.locator('#camera-gallery').click();
  await page.locator('#gallery-grid button').click();
  assert.equal(await page.locator('.gallery-habitat').innerText(),shot.caption);
  await page.locator('#gallery-close').click();
  assert.deepEqual((await lensState(page)).patch,held.patch);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>cajasExplorer.getHabitat()?.patch.transfers>0);
  await page.locator('#habitat-rain').click();
  await page.waitForFunction(()=>cajasExplorer.getHabitat()?.action==='shelter');
  const sheltered=await lensState(page);
  await page.waitForFunction(()=>cajasExplorer.getHabitat()?.patch.moisture>.65);
  assert.equal((await lensState(page)).patch.visits,sheltered.patch.visits);
  await page.keyboard.press('Escape');
  await settle(page);
  assert.equal(await lensState(page),null);
  assert.deepEqual(await pilotLocation(page),before);
  assert.ok(!await page.evaluate(()=>document.body.classList.contains('studying')));
});

test('living habitats on touch follow local butterflies, a marked meadow and a regrowing reed across reload',async t=>{
  const page=await player(t,'?watch=habitats&site=nearby',{isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
  const go=async site=>{await page.selectOption('#habitat-site',site);await settle(page);};
  const tap=id=>page.locator('#habitat-'+id).tap();
  await page.waitForFunction(()=>cajasExplorer.getHabitat()?.kind==='flower' && cajasExplorer.getHabitat().patch.visits);
  assert.ok(await lensFits(page));
  const session=await page.context().newCDPSession(page);
  const touch=(type,points)=>session.send('Input.dispatchTouchEvent',{type,
    touchPoints:points.map((x,id)=>({x,y:284,id}))});
  await touch('touchStart',[130,260]);
  await touch('touchMove',[90,300]);
  await touch('touchEnd',[]);
  await settle(page);
  assert.ok((await lensState(page)).zoom>1.25);
  await session.detach();
  await go('meadow');
  await page.waitForFunction(()=>!cajasExplorer.getHabitat()?.waiting);
  assert.ok(!(await lensState(page)).problem);
  await tap('act');
  await page.waitForFunction(()=>!document.querySelector('#habitat-site option[value=plot]').disabled);
  await go('plot');
  const spot=(await lensState(page)).patch;
  assert.equal(spot.kind,'grazed');
  assert.ok(spot.cover<1);
  await go('reeds');
  await page.waitForFunction(()=>cajasExplorer.getHabitat()?.patch.visits>0);
  const reed=(await lensState(page)).patch;
  await tap('act');
  assert.equal((await lensState(page)).cut,.22);
  assert.ok(await lensFits(page));
  await page.reload({timeout:120000});
  await page.waitForFunction(()=>window.cajasExplorer?.getState().ready,null,{timeout:180000});
  await go('plot');
  const revisit=(await lensState(page)).patch;
  assert.deepEqual([revisit.x,revisit.z],[spot.x,spot.z]);
  await go('reeds');
  const again=await lensState(page);
  assert.equal(again.cut,.22);
  assert.deepEqual([again.patch.x,again.patch.z],[reed.x,reed.z]);
  await tap('grow');
  await page.waitForFunction(()=>cajasExplorer.getHabitat()?.cut>.25);
  assert.ok((await lensState(page)).fast);
  await page.waitForFunction(()=>!cajasExplorer.getHabitat()?.cut);
  await page.waitForFunction(()=>cajasExplorer.getHabitat()?.action==='hunt');
  await page.setViewportSize({width:568,height:320});
  await settle(page);
  assert.ok(await lensFits(page));
  const dock=await page.locator('#habitat-dock').boundingBox();
  assert.ok(dock.x+dock.width<310,'the landscape view leaves room beside the controls');
  await tap('walk');
  assert.equal(await lensState(page),null);
  const at=await pilotLocation(page);
  assert.equal(at.mode,'walk');
  assert.ok(Math.hypot(at.x-reed.x,at.z-reed.z)<6);
  await page.keyboard.press('o');
  assert.equal((await lensState(page)).kind,'reeds');
  assert.ok(!(await lensState(page)).fast);
});

test('living habitats in the Canvas guide respect the route, controller, preferences and storage limits',async t=>{
  const page=await player(t,'',{canvas:true,viewport:{width:320,height:568},init:()=>{
    localStorage.setItem('cajas-explorer-preferences-v2',JSON.stringify({wildlife:false,vegetation:false,atmosphere:'mist'}));
    const pad={index:0,id:'Test controller',mapping:'standard',connected:true,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k==='cajas-habitats-v1')throw new Error('Storage unavailable');
      save.call(this,k,v);
    };
  }});
  await page.locator('#book-start').click();
  await page.locator('#journey-book').waitFor({state:'hidden'});
  const before=await pilotLocation(page);
  await page.locator('#tools-toggle').click();
  await page.locator('#habitat-toggle').click();
  await page.locator('#habitat-panel').waitFor();
  assert.ok(await page.locator('#habitat-walk').isHidden());
  await page.selectOption('#habitat-site','reeds');
  await settle(page);
  assert.ok(await lensFits(page));
  assert.equal((await lensState(page)).focused,false);
  const button=async n=>{
    await page.evaluate(i=>navigator.getGamepads()[0].buttons[i]={pressed:true,value:1},n);
    await settle(page);
    await page.evaluate(i=>navigator.getGamepads()[0].buttons[i]={pressed:false,value:0},n);
    await settle(page);
  };
  const initial=(await lensState(page)).zoom;
  await button(5);
  assert.notEqual((await lensState(page)).zoom,initial);
  await page.locator('#habitat-act').click();
  assert.equal((await lensState(page)).cut,.22);
  await button(1);
  assert.equal(await lensState(page),null);
  assert.deepEqual(await pilotLocation(page),before);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'habitat-toggle');
  await button(0);
  await page.locator('#habitat-storage').filter({hasText:'Session only'}).waitFor();
  await page.selectOption('#habitat-site','meadow');
  await page.locator('#habitat-act').click();
  await page.waitForFunction(()=>cajasExplorer.getHabitat()?.patch.visits>0);
  await page.keyboard.press('o');
  const prefs=await page.evaluate(()=>JSON.parse(localStorage.getItem('cajas-explorer-preferences-v2')));
  assert.equal(prefs.vegetation,false);
  assert.equal(prefs.wildlife,false);
  assert.equal(prefs.atmosphere,'mist');
});

const plantSurvey=page=>page.evaluate(()=>cajasExplorer.getPlantSurvey());
const plantsFit=page=>page.evaluate(()=>['panel','dock','scroll','rails','pages'].every(id=>{
  const el=document.getElementById('plant-'+id);
  return el.scrollWidth<=el.clientWidth+1;
}));

test('plant survey measures a fixed flight, restores a saved view and releases the original outing',async t=>{
  const page=await player(t,'?watch=vegetation');
  if((await page.evaluate(()=>cajasExplorer.getState().renderer))!=='webgl')return t.skip('Needs the WebGL meter');
  const initial=await pilotLocation(page);
  const settings=()=>page.evaluate(()=>localStorage.getItem('cajas-explorer-preferences-v2'));
  const before=await settings();
  await page.waitForFunction(()=>cajasExplorer.getPlantSurvey().selected);
  const first=await plantSurvey(page);
  assert.equal(first.held,true);
  const facts=await page.locator('#plant-facts').innerText();
  assert.match(facts,/Site moisture/);
  assert.match(facts,/Wind shelter/);
  assert.doesNotMatch(facts,/% canopy|Rain wetness/);
  await page.locator('#plant-next').click();
  const next=(await plantSurvey(page)).selected;
  assert.notEqual(first.selected,next);
  await page.selectOption('#plant-map','cost');
  await settle(page);
  assert.equal((await plantSurvey(page)).selected,next);
  await page.waitForFunction(()=>cajasExplorer.getPlantSurvey().plot?.triangles);
  const squares=page.locator('#plant-square');
  const heaviest=(await plantSurvey(page)).plot;
  const available=await squares.locator('option').count();
  assert.ok(available>1);
  await squares.selectOption({index:1});
  assert.ok((await plantSurvey(page)).plot.triangles<=heaviest.triangles);
  assert.notEqual((await plantSurvey(page)).plot.key,heaviest.key);
  const chart=page.locator('#plant-chart');
  const hit=await chart.evaluate((el,{px,py})=>({
    x:px*el.clientWidth/el.width,y:py*el.clientHeight/el.height
  }),heaviest);
  await chart.click({position:hit});
  assert.equal((await plantSurvey(page)).plot.key,heaviest.key);
  for(let i=1;i<Math.min(available,32)&&await page.locator('#plant-locate').isDisabled();i++){
    await squares.selectOption({index:i});
  }
  const plot=(await plantSurvey(page)).plot;
  assert.ok(plot.root);
  await page.locator('#plant-locate').click();
  await page.waitForFunction(id=>cajasExplorer.getPlantSurvey().selected===id,plot.root);
  assert.equal(await page.locator('#plant-batch').inputValue(),plot.batch);
  assert.equal(await page.locator('#plant-pin').isVisible(),true);
  await page.selectOption('#plant-batch','');
  await page.selectOption('#plant-map','cells');
  await page.locator('#plant-square-row').waitFor({state:'hidden'});
  const named=page.locator('#plant-batch optgroup[label="Species and genera"] option').first();
  await named.waitFor({state:'attached'});
  const key=await named.getAttribute('value');
  const title=(await named.textContent()).split(' · ')[0];
  assert.ok(key.startsWith('plant:'));
  await page.selectOption('#plant-batch',key);
  await page.waitForFunction(name=>document.querySelector('#plant-name').textContent===name,title);
  assert.ok(await page.locator('#plant-help').innerText());
  assert.ok(await page.locator('#plant-batch optgroup[label="Rendering batches"] option').count()>1);
  await page.selectOption('#plant-batch','');
  // Validate the trim against the actual Canvas artwork. Every nonempty
  // texel on a cropped edge needs room for filtering at smaller mip levels.
  const clipped=await page.evaluate(async()=>{
    const {createLandscapePlants}=await import('./js/plant-art.js');
    const atlas=createLandscapePlants(true).texture,ctx=atlas.image.getContext('2d');
    const {data,width}=ctx.getImageData(0,0,1280,768);
    let misses=0;
    for(let kind=0;kind<5;kind++)for(let row=0;row<3;row++){
      for(let y=0;y<256;y++)for(let x=0;x<256;x++){
        if(!data[((row*256+y)*width+kind*256+x)*4+3])continue;
        if(row===2){
          if(kind===4 || (kind<2 && Math.hypot(x-127.5,y-127.5)>64))misses++;
          continue;
        }
        if(kind===2){misses++;continue}
        const upper=Math.min(1,(253.952-y-.5)/251.904);
        const left=kind===4?12:(kind===3?114:row===0?118:98)*upper;
        const right=kind===4?18:kind===3||row!==0?50*upper:0;
        if(left>0&&x<left+6||right>0&&255-x<right+6)misses++;
      }
    }
    atlas.dispose();
    return misses;
  });
  assert.equal(clipped,0,'the cutout envelope must leave a margin around every painted texel');
  await page.locator('[data-plant-view=layers]').click();
  await page.selectOption('#plant-profile','high');
  await page.locator('#plant-enable-tussock').click();
  assert.equal((await plantSurvey(page)).settings.density.tussock,0);
  await page.locator('#plant-enable-tussock').click();
  await page.locator('#plant-art').check();
  await page.waitForFunction(()=>cajasExplorer.getPlantSurvey().art);
  assert.ok(await page.locator('#plant-scale-taller').isVisible());
  await page.locator('#plant-art').uncheck();
  await page.waitForFunction(()=>!cajasExplorer.getPlantSurvey().art);
  await page.locator('[data-plant-view=compare]').click();
  await page.selectOption('#plant-route','glide');
  await page.locator('#plant-distance').press('End');
  await settle(page);
  const stopped=await plantSurvey(page);
  assert.equal(stopped.position,1);
  await page.locator('#plant-title').fill('Glide over the ridge');
  await page.locator('#plant-save').click();
  await page.selectOption('#plant-route','walk');
  await page.locator('#plant-restore').click();
  await settle(page);
  assert.deepEqual((await plantSurvey(page)).camera,stopped.camera);
  await page.locator('#plant-measure').click();
  await page.waitForFunction(()=>cajasExplorer.getPlantSurvey().passes===1,null,{timeout:180000});
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#plant-export').click()]);
  const {readFile}=await import('node:fs/promises');
  const file=JSON.parse(await readFile(await download.path(),'utf8'));
  const pass=file.runs[0];
  assert.equal(pass.frames.length,180);
  assert.ok(pass.frames.every(frame=>frame.interval>0&&frame.cpu>=0&&frame.calls>0));
  assert.equal(pass.frames.filter(f=>Number.isFinite(f.gpu)).length,pass.summary.gpuSamples);
  assert.ok(pass.batches.some(b=>b.instances&&b.faces));
  assert.equal(pass.setup.route,'glide');
  assert.equal((await plantSurvey(page)).position,1);
  await page.selectOption('#plant-route','top');
  assert.equal(await page.locator('#plant-speed').innerText(),'450 m/s');
  await page.locator('#plant-pair').check();
  await page.locator('#plant-measure').click();
  await page.waitForFunction(()=>cajasExplorer.getPlantSurvey().passes===3,null,{timeout:180000});
  assert.match(await page.locator('#plant-difference').innerText(),/Compared with base/);
  const [pairFile]=await Promise.all([page.waitForEvent('download'),page.locator('#plant-export').click()]);
  const {runs}=JSON.parse(await readFile(await pairFile.path(),'utf8'));
  const [base,layers]=runs.slice(-2);
  assert.ok(layers.pair&&base.pair===layers.pair);
  for(const crossing of [base,layers]){
    assert.equal(crossing.frames.length,120);
    assert.equal(crossing.target,120);
    assert.equal(crossing.speedMps,450);
    assert.equal(crossing.setup.route,'top');
  }
  assert.equal(base.renderer.plantTechnique,'original');
  assert.equal(layers.renderer.plantTechnique,'layered');
  assert.deepEqual(base.setup.camera,layers.setup.camera);
  assert.deepEqual(base.setup.sky,layers.setup.sky);
  assert.equal(base.setup.clock,layers.setup.clock);
  assert.equal((await plantSurvey(page)).settings.method,'layered');
  assert.ok(await plantsFit(page));
  await page.keyboard.press('Escape');
  assert.deepEqual(await pilotLocation(page),initial);
  assert.equal(await settings(),before);
  await page.keyboard.press('Shift+v');
  assert.deepEqual((await plantSurvey(page)).settings,first.settings);
  await page.locator('#plant-panel [data-close]').click();
  assert.equal((await plantSurvey(page)).active,false);
});

test('plant survey fits touch, switches from a rail to manual aim and cancels a resized measurement',async t=>{
  const page=await player(t,'?watch=vegetation',{viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await page.waitForFunction(()=>cajasExplorer.getPlantSurvey().selected);
  assert.ok(await plantsFit(page));
  await page.locator('#plant-fold').tap();
  assert.equal((await plantSurvey(page)).folded,true);
  assert.equal(await page.locator('#plant-pin').isVisible(),false);
  await page.locator('#plant-fold').tap();
  await page.locator('#plant-pin').waitFor();
  await page.selectOption('#plant-route','sprint');
  const start=await plantSurvey(page);
  await page.mouse.move(180,200);
  await page.mouse.down();
  await page.mouse.move(112,166,{steps:4});
  await page.mouse.up();
  assert.equal((await plantSurvey(page)).route,'here');
  assert.notEqual((await plantSurvey(page)).camera.yaw,start.camera.yaw);
  await page.locator('[data-plant-view=layers]').tap();
  await page.locator('#plant-enable-meadow').tap();
  await page.locator('#plant-apply').tap();
  assert.ok(await plantsFit(page));
  await page.locator('[data-plant-view=compare]').tap();
  if(await page.locator('#plant-pair').isVisible())await page.locator('#plant-pair').check();
  await page.locator('#plant-measure').tap();
  assert.ok((await plantSurvey(page)).measuring);
  await page.setViewportSize({width:844,height:390});
  await page.waitForFunction(()=>!cajasExplorer.getPlantSurvey().measuring);
  assert.equal((await plantSurvey(page)).passes,0);
  assert.equal((await plantSurvey(page)).settings.method,'layered');
  assert.ok(await plantsFit(page));
  await page.keyboard.press('Escape');
  assert.equal((await plantSurvey(page)).settings.density.meadow,0);
});

test('plant survey on Canvas selects a stamp without changing the saved vegetation switch',async t=>{
  const page=await player(t,'?watch=vegetation',{canvas:true,viewport:{width:360,height:690},init:()=>{
    localStorage.setItem('cajas-explorer-preferences-v2',JSON.stringify({vegetation:false,atmosphere:'mist'}));
  }});
  await page.waitForFunction(()=>cajasExplorer.getPlantSurvey().selected);
  assert.ok(await page.locator('#plant-plots').isHidden());
  assert.ok(await plantsFit(page));
  await page.locator('[data-plant-view=layers]').click();
  assert.ok(await page.locator('#plant-art').isHidden());
  await page.locator('#plant-enable-tussock').click();
  await page.locator('#plant-apply').click();
  await page.keyboard.press('Escape');
  assert.equal((await plantSurvey(page)).active,false);
  const now=await page.evaluate(()=>({enabled:cajasExplorer.getState().renderSettings.vegetationEnabled,
    saved:JSON.parse(localStorage.getItem('cajas-explorer-preferences-v2')).vegetation}));
  assert.deepEqual(now,{enabled:false,saved:false});
});

test('Switch quick swap, camera and orbit share the keyboard actions', async t => {
  const page = await player(t,'',{init:()=>{
    const pad = {index:0,id:'Nintendo Switch Pro Controller',mapping:'standard',connected:true,
      axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  }});
  const press = async index => {
    await page.evaluate(i=>navigator.getGamepads()[0].buttons[i]={pressed:true,value:1},index);
    await settle(page);
    await page.evaluate(i=>navigator.getGamepads()[0].buttons[i]={pressed:false,value:0},index);
    await settle(page);
  };
  await page.waitForFunction(()=>cajasExplorer.getController().status==='ready');
  await page.locator('#book-free').click();
  await settle(page);
  const swap = page.locator('#swap-form');
  const camera = page.locator('#field-camera');
  assert.ok(await swap.locator('kbd').isVisible());
  assert.ok(await page.locator('#photo-open kbd').isVisible());
  assert.equal(await swap.locator('kbd').innerText(),'X');
  assert.equal(await page.locator('#photo-open kbd').innerText(),'A');
  await press(1);
  await camera.waitFor();
  assert.equal(await camera.locator('#camera-notebook kbd').textContent(),'X');
  assert.equal(await camera.locator('#photo-shutter kbd').textContent(),'B');
  await press(3);
  await page.locator('#notebook-home').waitFor();
  await press(1);
  await page.locator('#wildlife-notebook').waitFor({state:'hidden'});
  assert.ok(await camera.isVisible());
  await page.keyboard.press('t');
  assert.equal(await page.evaluate(()=>cajasExplorer.getState().handoff.phase),null);
  // Hold the right shoulder beyond one tap, then let go.
  await page.evaluate(()=>navigator.getGamepads()[0].buttons[5]={pressed:true,value:1});
  await page.waitForFunction(()=>parseFloat(document.getElementById('photo-zoom-value').textContent)>1.5);
  await page.evaluate(()=>navigator.getGamepads()[0].buttons[5]={pressed:false,value:0});
  await settle(page);
  const stopped=await page.locator('#photo-zoom-value').innerText();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#photo-zoom-value').innerText(),stopped);
  await press(1);
  await camera.waitFor({state:'hidden'});
  await press(3);
  await page.locator('body[data-mode=flight]:not([data-handoff])').waitFor();
  assert.equal(await swap.getAttribute('data-action'),'Walk');
  await page.keyboard.press('3');
  await page.locator('#swap-form[data-action=Return]').waitFor();
  await settle(page);
  await press(3);
  await page.locator('body[data-mode=flight]:not([data-handoff])').waitFor();
  const middle = () => page.mouse.click(520,365,{button:'middle'});
  await middle();
  await camera.waitFor();
  await middle();
  await camera.waitFor({state:'hidden'});
  await page.keyboard.press('t');
  await page.locator('body[data-mode=walk]:not([data-handoff])').waitFor();
  assert.equal(await swap.getAttribute('data-action'),'Fly');
});
