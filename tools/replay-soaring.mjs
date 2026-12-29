// Exercise the production simulation, camera, input handlers and renderer.
// Drive only the game's animation clock. Do not use this replay to measure FPS.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({options:{
  url:{type:'string'},out:{type:'string'},canvas:{type:'boolean'},
  'reduced-motion':{type:'boolean'},device:{type:'string',default:'keyboard'},
  frames:{type:'boolean'},boost:{type:'boolean'},help:{type:'boolean',short:'h'},
}});
if(args.help){
  console.log(`node tools/replay-soaring.mjs [--url URL] [--out DIRECTORY] [--device keyboard|touch|pad]
  [--canvas] [--reduced-motion] [--boost] [--frames]

The keyboard route starts in How to play, circles at Luspa, rolls, follows a
lake bearing, dives, pulls up, checks first person and lands. Shorter touch
and simulated standard gamepad routes check the same actions in open air.
--boost flies a maximum-speed descent across Luspa, clears the ridge and turns.
--frames adds a numbered 30 Hz JPEG sequence for either keyboard route.
Use PLAYWRIGHT_MODULE for a local Playwright installation and CAJAS_BROWSER_CHANNEL
to select a browser, for example chrome. The replay uses an empty browser profile.`);
  process.exit(0);
}
const url=new URL(args.url??'http://127.0.0.1:8794/experiments/flight/');
assert.ok(['http:','https:'].includes(url.protocol));
assert.ok(['keyboard','touch','pad'].includes(args.device));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out=args.out ? resolve(args.out) : await mkdtemp(join(tmpdir(),'cajas-soaring-'));
const touch=args.device==='touch',pad=args.device==='pad',short=touch || pad;
assert.ok(!short || !(args.frames || args.boost),'Use keyboard for the boost and film routes');
if(short)url.searchParams.set('soar','');
const film=args.frames && !short;
const hz=film ? 30 : args.canvas ? 12 : 25;
const viewport=touch ? {width:320,height:568} : {width:1280,height:720};
const reduced=!!args['reduced-motion'];
const report={url:url.href,device:args.device,viewport,hz,reduced,boost:!!args.boost,checkpoints:[],errors:[]};
await mkdir(film ? join(out,'frames') : out,{recursive:true});

const browser=await chromium.launch({
  channel:process.env.CAJAS_BROWSER_CHANNEL||undefined,
  args:args.canvas?['--disable-webgl']:[],
});
try{
  const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,reducedMotion:reduced?'reduce':'no-preference'});
  page.setDefaultTimeout(90000);
  function recordError(message){
    report.errors.push(message);
    console.error(message);
  }
  page.on('pageerror',error=>recordError(error.message));
  page.on('response',res=>{if(res.status()>=400)recordError(res.status()+' '+res.url());});
  await page.addInitScript(({pad,hz})=>{
    localStorage.setItem('cajas-explorer-preferences-v2',JSON.stringify({
      quality:'high',chase:true,speed:110,wildlife:true,encounters:true,sound:false,atmosphere:'daylight',
    }));
    if(pad){
      const device={index:0,id:'Standard gamepad',mapping:'standard',connected:true,
        axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
      Object.defineProperty(navigator,'getGamepads',{value:()=>[device]});
    }
    const request=window.requestAnimationFrame.bind(window);
    let time=1000,frame;
    window.requestAnimationFrame=callback=>{
      if(callback.name!=='animate')return request(callback);
      frame=callback;
      return -1;
    };
    window.stepFlight=count=>{
      for(let i=0;i<count;i++)frame(time+=1000/hz);
    };
    window.hasFlightClock=()=>!!frame;
  },{pad,hz});
  const open=async address=>{
    await page.goto(address.href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.cajasExplorer?.getState().ready && window.hasFlightClock() ||
      document.querySelector('h2')?.textContent==='The world could not start',null,{timeout:240000});
    assert.deepEqual(report.errors,[]);
    await page.evaluate(()=>window.stepFlight(2));
  };
  const key=name=>page.keyboard.press(name);
  let record=film,index=0;
  async function saveFrame(){
    const path=join(out,'frames',String(index++).padStart(5,'0')+'.jpg');
    await page.screenshot({path,type:'jpeg',quality:93});
  }
  async function advance(seconds){
    const count=Math.max(1,Math.round(seconds*hz));
    if(!record)return page.evaluate(n=>window.stepFlight(n),count);
    for(let i=0;i<count;i++){
      await page.evaluate(()=>window.stepFlight(1));
      await saveFrame();
    }
  }
  async function read(){
    return page.evaluate(()=>{
      const s=cajasExplorer.getState(),v=cajasExplorer.getView(),f=s.flight;
      const {x,y,z,mode,altitude,heading,clearance,motion,handoff,cruising,renderer}=s;
      return {x,y,z,mode,altitude,heading,clearance,motion,cruising,renderer,
        phase:f?.phase,speed:f?.airspeed,gain:f?.thermalGain,side:f?.roll?.side,angle:f?.roll?.angle,
        handoff:handoff.phase,paused:handoff.paused,site:handoff.site,bank:v.roll,chase:v.chase,
        marker:!document.getElementById('landing-mark').hidden,
        route:document.getElementById('flight-course').getAttribute('aria-pressed')==='true',
        advice:document.getElementById('lift-guide').hidden ? '' : document.getElementById('flight-advice').textContent,
        goal:cajasExplorer.getThermal()?.goal,compass:document.getElementById('heading-value').textContent,
        scout:cajasExplorer.getBirds().condors?.find(s=>s.scouting)?.mode};
    });
  }
  async function capture(id){
    const s=await read();
    assert.ok(Number.isFinite(s.y) && s.clearance>=-.01,id+' has an invalid pose');
    report.checkpoints.push({id,...s});
    await page.screenshot({path:join(out,id+'.jpg'),type:'jpeg',quality:94});
    console.log(id,s.phase,s.handoff??'',Math.round(s.altitude)+' m',s.advice);
    return s;
  }
  const button=async index=>{
    for(const pressed of [true,false]){
      await page.evaluate(({index,pressed})=>{
        navigator.getGamepads()[0].buttons[index]={pressed,value:Number(pressed)};
        window.stepFlight(1);
      },{index,pressed});
    }
  };
  async function boostPass(){
    const initial=await page.evaluate(()=>{
      window.stepFlight(1);
      const slider=document.getElementById('speed-slider');
      const trim=Number(slider.value);
      slider.value='120';
      slider.dispatchEvent(new Event('input'));
      window.stepFlight(1);
      return {trim,misses:cajasExplorer.getState().renderSettings?.terrainStreaming?.misses};
    });
    assert.equal(initial.trim,24);
    await key('n');
    await page.keyboard.down('Shift');
    await page.keyboard.down('s');
    const steps=new Map([[1.2,'01-dive'],[3.6,'02-luspa'],[5.6,'03-bank'],
      [8.8,'04-climb'],[9.2,'05-crest'],[12,'06-turn'],[14.4,'07-exit']].map(([t,k])=>[Math.round(t*hz),k]));
    const trace=report.trace=[];
    for(let i=1;i<=Math.round(14.4*hz);i++){
      const frame=await page.evaluate(()=>{
        window.stepFlight(1);
        const {x,y,z,flight:f,clearance,renderSettings,renderer}=cajasExplorer.getState();
        return {x,y,z,phase:f.phase,speed:f.airspeed,groundSpeed:f.groundSpeed,brake:f.approachBrake,
          clearance,renderer,stream:renderSettings?.terrainStreaming,goal:cajasExplorer.getThermal()?.goal};
      });
      trace.push(frame);
      if(record)await saveFrame();
      if(steps.has(i))await capture(steps.get(i));
      if(i===Math.round(1.2*hz))await page.keyboard.up('s');
      if(i===4*hz)await page.keyboard.down('q');
      if(i===Math.round(9.2*hz))await page.keyboard.up('q');
      if(i===Math.round(10.4*hz))await page.keyboard.down('d');
      if(i===Math.round(13.2*hz))await page.keyboard.up('d');
    }
    await page.keyboard.up('Shift');
    report.renderer=trace[0].renderer;
    report.frames=index;
    const {stream}=trace.at(-1);
    const run=report.pass={
      topSpeed:Math.max(...trace.map(f=>f.speed)),
      minClearance:Math.min(...trace.map(f=>f.clearance)),
      minForwardRatio:Math.min(...trace.slice(4*hz).map(f=>f.groundSpeed/f.speed)),
      maxBrake:Math.max(...trace.map(f=>f.brake)),
      destinations:new Set(trace.map(f=>f.goal).filter(Boolean)).size,
      prepared:stream?.prepared,used:stream?.used,onDemand:stream && stream.misses-initial.misses,
    };
    console.log(run);
    assert.equal(report.renderer,args.canvas?'software':'webgl');
    assert.ok(run.topSpeed>375 && run.maxBrake>.1 && run.minClearance>=3-.001);
    assert.ok(run.minForwardRatio>.9,'lost forward travel approaching the crest');
    assert.ok(trace[0].goal && run.destinations>=2,'the lake course did not advance');
    if(!args.canvas){
      assert.ok(run.used>0 && run.used>run.onDemand);
      assert.ok(trace.every(f=>f.stream.active<=49));
    }
  }
  async function inputCheck(){
    if(pad){
      assert.equal(await page.evaluate(()=>cajasExplorer.getController().status),'ready');
      await page.evaluate(()=>{navigator.getGamepads()[0].axes[0]=-1;});
      await button(12);
      await page.evaluate(()=>{navigator.getGamepads()[0].axes[0]=0;});
    }else await page.locator('#barrel-roll').tap();
    await advance(.46);
    const roll=await capture('02-roll');
    assert.equal(roll.side,pad?-1:1);
    assert.ok(Math.abs(roll.bank)<.015);
    await advance(2.05);
    assert.equal((await read()).side,undefined);
    if(pad)await button(13);
    else await page.locator('#flight-course').tap();
    await advance(.2);
    const route=await capture('03-course');
    assert.ok(route.route && route.goal);
    if(touch){
      await page.locator('#map-show-button').tap();
      await advance(.2);
      await capture('04-map');
      assert.ok((await page.locator('#map-label').innerText()).includes(route.goal));
    }
  }
  async function keyboardRoute(entry){
    await advance(4.2);
    const core=await capture('02-lift');
    assert.ok(core.gain>5 && core.phase==='thermal');
    await page.keyboard.down('d');
    await advance(3.4);
    await capture('03-bank');
    await advance(4);
    await page.keyboard.up('d');
    await advance(.55);
    const climb=await capture('04-climb');
    assert.ok(climb.gain>45 && climb.altitude>entry.altitude+45);
    await key('c');
    await advance(.67);
    const side=await capture('05-roll');
    assert.equal(side.side,1);
    await advance(.42);
    const inverted=await capture('06-inverted');
    assert.ok(Math.abs(inverted.angle+Math.PI)<.45 && inverted.y>climb.y+4);
    assert.ok(Math.abs(inverted.bank)<.015,'chase horizon rolled');
    assert.ok(Math.abs(parseInt(inverted.compass)-climb.heading)<2,'compass swung off the roll axis');
    await advance(1.48);
    const exit=await capture('07-recovery');
    assert.equal(exit.side,undefined);
    assert.ok(Math.abs(exit.heading-climb.heading)<2);
    await key('n');
    await advance(1.4);
    const course=await capture('08-course');
    assert.ok(course.route && course.goal);
    if(!film){
      await key('m');
      await advance(.18);
      await capture('08-map');
      assert.ok((await page.locator('#map-label').innerText()).includes(course.goal));
      await key('m');
    }
    await key('n');
    await page.keyboard.down('s');
    await advance(1.15);
    await page.keyboard.up('s');
    await advance(1.6);
    const dive=await capture('09-dive');
    assert.ok(!dive.route && dive.phase==='dive' && dive.speed>exit.speed+5);
    await page.keyboard.down('w');
    await advance(1.86);
    await page.keyboard.up('w');
    await advance(.6);
    const pull=await capture('10-pull-out');
    assert.ok(pull.phase==='pull-out' && pull.speed<dive.speed+2);
    record=false;
    report.frames=index;
    await key('g');
    await page.keyboard.down('a');
    await key('c');
    await page.keyboard.up('a');
    await advance(.91);
    const left=await capture('11-first-person');
    assert.equal(left.side,-1);
    assert.ok(!left.chase);
    assert.ok(reduced ? Math.abs(left.bank)<.02 : Math.abs(left.bank)>1.7);
    await key('Space');
    await advance(.25);
    const stopped=await read();
    assert.ok(!stopped.cruising && stopped.y===left.y && left.angle===stopped.angle);
    await key('Space');
    await advance(1.65);
    assert.equal((await read()).side,undefined);

    const practice=new URL(url);
    practice.searchParams.set('soar','');
    await open(practice);
    await advance(.25);
    await key('t');
    await advance(.6);
    const high=await capture('12-landing');
    assert.ok(high.handoff==='guide' && high.clearance>65);
    await key('Space');
    await advance(.2);
    const pause=await read();
    assert.ok(pause.paused && pause.y===high.y);
    await key('Space');
    let marked=false;
    for(let i=0;i<40;i++){
      await advance(.5);
      const s=await read();
      if(!marked && s.marker){marked=true;await capture('13-touchdown-site');}
      if(s.mode==='walk' && !s.handoff)break;
    }
    const landed=await capture('14-on-foot');
    assert.ok(marked,'never saw the landing site');
    assert.ok(landed.mode==='walk' && !landed.handoff);
    assert.ok(Math.hypot(landed.x-high.site.x,landed.z-high.site.z)<.2);
  }
  await open(url);
  if(!short){
    await page.locator('#game-learn').click();
    await page.locator('#learn-choices [data-option=flight]').click();
    await page.locator('#lesson-try').click();
  }
  assert.equal(await page.locator('#speed-slider').inputValue(),'24');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('cajas-explorer-preferences-v2')).speed),110);
  if(args.boost)await boostPass();
  else {
    await advance(.45);
    const entry=await capture('01-luspa');
    assert.ok(entry.cruising && entry.mode==='flight' && Math.abs(entry.speed-24)<1);
    assert.equal(entry.renderer,args.canvas?'software':'webgl');
    report.renderer=entry.renderer;
    if(short)await inputCheck();
    else await keyboardRoute(entry);
  }
  assert.deepEqual(report.errors,[]);
  report.passed=true;
}finally{
  await browser.close();
  await writeFile(join(out,'flight.json'),JSON.stringify(report,null,2)+'\n');
  console.log('Output',out);
}
