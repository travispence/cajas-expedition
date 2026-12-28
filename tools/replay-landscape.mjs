// A local, isolated player with a fixed animation clock. The in-memory hook
// never ships with the game. See --help for the capture and measurement modes.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { forestEdge, montaneStart } from '../experiments/flight/js/montane/trees.js';
import { wetlandStart } from '../experiments/flight/js/montane/wetland.js';
import { waterStops } from '../experiments/flight/js/hydrology/study.js';
import { ridgeFlight } from '../experiments/flight/js/terrain/fractured-ridges.js';

const { values } = parseArgs({ options: {
  url: {type:'string'}, out:{type:'string'}, views:{type:'string'}, frames:{type:'string',default:'24'},
  quality:{type:'string',default:'high'}, phone:{type:'boolean'}, canvas:{type:'boolean'},
  reduced:{type:'boolean'}, pan:{type:'boolean'}, seconds:{type:'string',default:'10'}, help:{type:'boolean',short:'h'},
}});
const views = {
  luspa: {flight:[-1800,-60,1070,140*Math.PI/180,-.12]},
  plateau: {flight:[-2980,1860,1690,.86,-.25]},
  golden: {flight:[2846,-2507,1250,-1.44,-.23], light:'golden'},
  mist: {flight:[-1800,-60,1070,140*Math.PI/180,-.12], light:'mist'},
  shore: {walk:[-1579.13,161.57,-2.99,-.10]},
  reeds: {walk:[3202.73,-2103.64,-.53,-.16]},
  grove: {station:600}, follow: {station:600,follow:true},
  montane: {walk:[montaneStart.x,montaneStart.z,montaneStart.heading,montaneStart.pitch]},
  'montane-edge': {walk:[forestEdge.x,forestEdge.z,forestEdge.heading,forestEdge.pitch]},
  cushions: {walk:[wetlandStart.x,wetlandStart.z,wetlandStart.heading,wetlandStart.pitch]},
  'llaviucu-ridge': {walk:[7455.86,4008.03,1.252,-.15]},
  'llaviucu-forest': {walk:[8270.41,4063.98,2.65,-.17]},
  'llaviucu-river': {flight:[9000,4520,805,1.68,-.29]},
  'llaviucu-meadow': {flight:[10890,4140,625,2.25,-.54]},
  'llaviucu-shore': {walk:[11406.74,4931.77,.29,-.09]},
  cascade: {}, rocks: {rocks:true},
  rain: {rocks:true,light:'living',front:'rain',hour:14},
  clearing: {rocks:true,light:'living',front:'clearing',hour:14},
  evening: {walk:[2657.64,-2534.23,2.60,-.11],light:'living',front:'clearing',hour:17},
  night: {light:'living',front:'clear',hour:22},
  lightning: {flight:[3380,-2270,1010,-1.76,.064],light:'living',at:32,hour:16.25},
  cloudtop: {flight:[2980,-2520,3620,-1.2,-.46],light:'living',at:18,hour:16.7},
  dawn: {flight:[2640,-2230,978,1.72,.075],light:'living',at:0,hour:6.48},
  dripping: {station:600,light:'living',front:'rain',hour:15.5},
  puddles: {station:138,lookAhead:5,pitch:-.268,light:'living',at:38,hour:16},
};
// Share the actual field stops for opt-in water comparisons. The
// original suite keeps the same duration and list of camera poses.
const defaultViews=Object.keys(views);
// Fixed stops on the sprint, glide and boost routes. These also work on
// Canvas, which cannot use the WebGL vegetation profiling harness.
Object.assign(views,{
  'bank-run':{walk:[3018,-2642,2.49,-.165]},
  'low-pass':{flight:[3057,-2591,19,2.49,-.195],relative:true},
  'forest-pass':{flight:[3356,-2296,71,2.49,-.284],relative:true},
  'high-pass':{flight:[3356,-2296,340,2.49,-.485],relative:true},
});
for(const site of ['togllacocha','west','north','diablo']){
  const {x,z,y,heading,pitch}=ridgeFlight(site);
  views['ridge-'+site]={flight:[x,z,y,heading,pitch]};
}
for(const {id,pose} of waterStops){
  const [x,z,y,heading,pitch]=pose;
  views['water-'+id]=y ? {flight:pose} : {walk:[x,z,heading,pitch]};
}
if (values.help) {
  console.log('Run npm start, then node tools/replay-landscape.mjs [--url localURL] [--out directory]\n' +
    '  [--quality high|auto|low] [--phone] [--canvas] [--reduced] [--pan] [--seconds 10] [--frames 0–180] [--views id,id,...]\n' +
    'Views: '+Object.keys(views).join(', ')+'. Set PLAYWRIGHT_MODULE and CAJAS_BROWSER_CHANNEL as needed.\n'+
    '0 frames takes stills only. --pan turns through the landscape while measuring. Frame intervals include browser pacing. GPU times require EXT_disjoint_timer_query_webgl2.');
  process.exit(0);
}
const ids=values.views?.split(',') ?? defaultViews;
const frames=Number(values.frames),seconds=Number(values.seconds);
assert.ok(Number.isFinite(seconds)&&seconds>=0&&seconds<3600);
assert.ok(ids.every(id=>Object.hasOwn(views,id)) && ['high','auto','low'].includes(values.quality));
assert.ok(Number.isInteger(frames) && frames>=0 && frames<=180);
const url=new URL(values.url ?? 'http://127.0.0.1:8794/experiments/flight/');
assert.ok(['http:','https:'].includes(url.protocol) && ['localhost','127.0.0.1','[::1]'].includes(url.hostname));
url.search='?watch=toreadora-staircase&walkView=first';
const out=values.out ? resolve(values.out) : await mkdtemp(join(tmpdir(),'cajas-landscape-'));
await mkdir(out,{recursive:true});
const viewport=values.phone ? {width:390,height:844} : {width:1120,height:720};
const preferences={quality:values.quality,walkFirstPerson:true,chase:false,wildlife:false,encounters:false,
  sound:false,wildlifeCalls:false,streamSounds:false,labels:false,groundStyle:'aerial'};
const report={viewport,preferences,frames,seconds,pan:!!values.pan,reduced:!!values.reduced,views:[],errors:[]};

// Called from inside app.js. Only change poses via the regular travel path.
function installReplay() {
  const frame=()=>new Promise(done=>requestAnimationFrame(done));
  let home,hike,gl,timer;
  async function setup(){
    home={...pilot};
    hike=makeHike(await (await fetch(new URL('../data/routes.json',import.meta.url))).json());
    cleanView(true);
    if(renderer.isSoftwareRenderer)return {mode:'canvas'};
    gl=renderer.getContext();
    timer=gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    return {mode:'webgl',gpu:gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),timer:!!timer};
  }
  function move(view,seconds){
    setQuality(preferences.quality);
    preferences.walkFirstPerson=!view.follow;
    atmosphere(view.light??'daylight',false);
    if(view.front){
      $('weather-front').value=view.front;
      $('weather-clock').value=view.hour*60;
      $('weather-clock').dispatchEvent(new Event('input'));
    }
    if(view.station!==undefined){
      const p=hike.at(view.station);
      placePilot({mode:'walk',x:p.x,z:p.z,y:world.sampleHeight(p.x,p.z)+1.85,
        heading:bearing(p,hike.at(view.station+(view.lookAhead??26))),pitch:view.pitch??.04});
    }else if(view.rocks)visitBoulderBank(world.llaviucuBoulders.view);
    else if(view.walk){
      const [x,z,heading,pitch]=view.walk;
      placePilot({mode:'walk',x,z,y:world.sampleHeight(x,z)+1.85,heading,pitch});
    }else if(view.flight){
      const [x,z,height,heading,pitch]=view.flight;
      const y=view.relative?world.sampleHeight(x,z)+height:height;
      if(y<=world.sampleHeight(x,z))throw Error('Flight pose below terrain');
      placePilot({mode:'flight',x,y,z,heading,pitch});
    }else placePilot(home);
    if(view.at!==undefined)weather.seek(view.at,{sunHour:view.hour,recenter:true});
    // Travelling between samples also rewinds the clock. Invalidate the
    // previous position's throttled ground-detail buffer before resuming.
    world.setVegetation(preferences.vegetation);
    elapsed=seconds;
    previousTime=10000;
  }
  function step(){
    animate(previousTime+1000/30);
  }
  async function prepare(view,seconds){
    move(view,seconds);
    for(let j=0;j<6;j++){await frame();step();}
    // The native plant atlas and the models placed from it are loaded
    // on demand. Wait without advancing the weather or walking clocks.
    if(world.wildFlora && camera.position.y-world.sampleBase(camera.position.x,camera.position.z)<120){
      const until=performance.now()+15000;
      while(!world.wildFlora.cell && performance.now()<until)await frame();
      if(!world.wildFlora.cell)throw Error('The plant atlas did not load');
      world.wildFlora.update(camera,true,world.getRenderSettings().quality);
      if(gl){
        const {finishPlantLoads}=await import('./plant-geometry.js');
        await finishPlantLoads();
      }
    }
  }
  async function capture(count,pan){
    for(let j=0;j<6;j++){await frame();step();}
    // Sample draw submissions outside the timing loop. Count triangle deltas
    // per batch including the shadow pass before Three resets its frame stats.
    const groups={}, treeTints=new Set(), original=renderer.renderBufferDirect;
    if(gl) renderer.renderBufferDirect=function(cam,sc,g,m,obj,group){
      const before=this.info.render.triangles;
      original.call(this,cam,sc,g,m,obj,group);
      const key=(cam===camera?'':m.isMeshDepthMaterial?'Depth ':'Aux ')+(obj.name||obj.parent?.name||m.name||m.type).replace(/Terrain (detail )?\d+,?\d*$/, 'Terrain $1').trim();
      groups[key]=(groups[key]??0)+this.info.render.triangles-before;
      if(cam===camera && m.isMeshBasicMaterial && /Polylepis|[Ww]oodland silhouettes/.test(key)){
        treeTints.add(m.color.getHex());
      }
    };
    await frame();
    step();
    if(gl)renderer.renderBufferDirect=original;
    else renderer.render(scene,camera,true);
    if(treeTints.size>1)throw Error('Woodland lighting changed between tree detail levels');
    const image=renderer.domElement.toDataURL('image/png').split(',')[1];
    const pose={eye:camera.position.toArray(),rotation:camera.quaternion.toArray(),fov:camera.fov,
      buffer:[renderer.domElement.width,renderer.domElement.height],style:world.groundStyle};
    const settings=world.getRenderSettings();
    const flora=world.wildFlora?.stats();
    const {calls,triangles}=renderer.info.render;
    const interval=[],submission=[],gpu=[],pending=[];
    let last;
    function collect(){
      const invalid=gl.getParameter(timer.GPU_DISJOINT_EXT);
      while(pending.length && (invalid||gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE))){
        const q=pending.shift();
        if(!invalid)gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
        gl.deleteQuery(q);
      }
    }
    for(let k=-4;k<count && count>0;k++){
      await frame();
      if(timer)collect();
      const query=timer && k>=0 ? gl.createQuery() : null;
      if(query)gl.beginQuery(timer.TIME_ELAPSED_EXT,query);
      const start=performance.now();
      if(pan && k>=0)pilot.heading+=.014;
      step();
      const end=performance.now();
      if(query){gl.endQuery(timer.TIME_ELAPSED_EXT);pending.push(query);}
      if(k>=0){interval.push(start-last);submission.push(end-start);}
      last=start;
    }
    if(timer){
      for(let k=0;k<12 && pending.length;k++){await frame();collect();}
      for(const q of pending)gl.deleteQuery(q);
    }
    if(gl){
      const error=gl.getError();
      if(error!==gl.NO_ERROR)throw Error('WebGL error '+error);
    }
    return {image,pose,calls,triangles,settings,flora,groups,interval,submission,gpu,endRotation:camera.quaternion.toArray()};
  }
  window.landscapeReplay={setup,prepare,capture};
}

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ? resolve(process.env.PLAYWRIGHT_MODULE) : 'playwright');
const browser=await chromium.launch({channel:process.env.CAJAS_BROWSER_CHANNEL||undefined,args:values.canvas?['--disable-webgl']:[]});
const summarize=a=>{
  if(!a.length)return null;
  const sorted=[...a].sort((x,y)=>x-y);
  const at=p=>+sorted[Math.ceil(sorted.length*p)-1].toFixed(2);
  return {median:at(.5),p90:at(.9),n:a.length};
};
try{
  report.browser=browser.version();
  const page=await browser.newPage({viewport,deviceScaleFactor:1,isMobile:!!values.phone,hasTouch:!!values.phone,reducedMotion:values.reduced?'reduce':'no-preference'});
  page.on('requestfailed',request=>{if(request.url().endsWith('.glb'))report.errors.push(request.url());});
  page.on('response',response=>{if(response.status()>=400)report.errors.push(response.status()+' '+response.url());});
  page.on('pageerror',err=>report.errors.push(err.message));
  page.on('console',msg=>{
    if(values.canvas && msg.text().includes('WebGL context'))return;
    if(msg.type()==='error'||/INVALID_OPERATION|GL_INVALID|shader error/i.test(msg.text())){
      if(report.errors.length<8){console.error(msg.text().slice(0,1200)); report.errors.push(msg.text());}
    }
  });
  await page.addInitScript(p=>localStorage.setItem('cajas-explorer-preferences-v2',JSON.stringify(p)),preferences);
  // Network completion can precede decoding by several frames. Wait for
  // the actual player loader at each stop before timing any camera motion.
  await page.route(u=>u.origin===url.origin&&u.pathname.endsWith('/js/plant-geometry.js')&&!u.search,route=>
    route.fulfill({contentType:'text/javascript',body:`
      import {loadPlantGeometry as read} from './plant-geometry.js?original';
      const loads=[];
      export function loadPlantGeometry(url){
        const loaded=read(url);
        loads.push(loaded);
        return loaded;
      }
      export async function finishPlantLoads(){await Promise.all(loads.splice(0));}
    `}));
  await page.route(u=>u.origin===url.origin&&u.pathname.endsWith('/js/app.js'),async route=>{
    const response=await route.fetch();
    const src=await response.text();
    const schedule='requestAnimationFrame(animate);';
    assert.ok(src.includes(schedule));
    await route.fulfill({response,body:src.replaceAll(schedule,'')+'\n;('+installReplay.toString()+')();\n'});
  });
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>window.cajasExplorer?.getState().ready||document.getElementById('fatal-error')?.hidden===false,null,{timeout:180000});
  if(await page.locator('#fatal-error').isVisible())throw Error(await page.locator('#fatal-error').innerText());
  report.adapter=await page.evaluate(()=>window.landscapeReplay.setup());
  console.log(out,report.adapter);
  assert.equal(report.adapter.mode,values.canvas?'canvas':'webgl');
  for(const id of ids){
    await page.evaluate(([v,t])=>window.landscapeReplay.prepare(v,t),[views[id],seconds]);
    const {image,...result}=await page.evaluate(([n,pan])=>window.landscapeReplay.capture(n,pan),[frames,!!values.pan]);
    await writeFile(join(out,id+'.png'),Buffer.from(image,'base64'));
    result.timingMs={interval:summarize(result.interval),submission:summarize(result.submission),gpu:summarize(result.gpu)};
    report.views.push({id,...result});
    console.log(id,result.triangles,result.calls,JSON.stringify(result.timingMs));
    if(report.errors.length)throw Error(report.errors[0]);
    if(values.pan&&frames>4)assert.notDeepEqual(result.endRotation,result.pose.rotation,'The camera did not turn');
  }
}finally{
  await browser.close();
  await writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
}
