// A temporary replay adapter for the existing player. No changes to shipped
// files or browser storage. Supply an output directory from --capture.
import {chromium} from 'playwright-core';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const out=resolve(process.argv[2]||'runs/matched');
const read=async name=>JSON.parse(await readFile(join(out,name)));
const native=await read('native.json');
const snapshot=JSON.parse(await readFile('cache/snapshot.json'));
assert.equal(native.snapshot,snapshot.id,'Bake changed since native capture');
assert(native.plants,'Replay requires the normal vegetation pass');
const poses=(await read('poses.json')).filter(p=>native.views.some(v=>v.id===p.id));
const [width,height]=native.size;
const frames=native.frames;
const dir=join(out,'browser');
await mkdir(dir,{recursive:true});
const port=19000+process.pid%20000;
const url='http://127.0.0.1:'+port+'/experiments/flight/';
const report={snapshot:snapshot.id,frames,size:[width,height],views:[],errors:[],sources:{}};
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
for(const p of ['js/app.js','js/world.js','llaviucu/scene.js','llaviucu/forest.js','js/montane/trees.js','js/vegetation/blades.js']){
  report.sources[p]=digest(await readFile('cache/source/experiments/flight/'+p));
  assert.equal(report.sources[p],snapshot.hashes['/experiments/flight/'+p]);
}
const server=spawn(process.execPath,['cache/source/start.mjs'],{env:{...process.env,CAJAS_PORT:String(port)},stdio:['ignore','pipe','inherit']});
let browser;
function hookExpedition(){
  window.valley={
    renderer,camera,
    async prepare(p){
      if(!window.cajasExplorer.getState().ready)throw Error('Not ready');
      cleanView(true);
      setQuality('high');
      preferences.walkFirstPerson=true;preferences.chase=false;
      atmosphere('daylight',false);
      const [x,y,z]=p.eye;
      placePilot({x,y,z,mode:p.flying?'flight':'walk',heading:p.yaw,pitch:p.pitch});
      elapsed=10;previousTime=10000;
      world.setVegetation(true);
    },
    step(p){
      window.valleyApply=()=>{
        camera.position.set(...p.eye);camera.rotation.set(p.pitch,-p.yaw,0,'YXZ');
        camera.fov=p.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
      };
      pilot.heading=p.yaw;
      animate(previousTime+1000/30);
    }
  };
}
function hookField(){
  window.valley={
    renderer,camera,
    async prepare(p){
      // Set the shadow camera and path state with the closest original stop.
      render(stops[p.id==='forest'?0:stops.length-2]);
    },
    step(p){
      const [x,y,z]=p.eye;
      camera.position.set((x-p.origin[0])/p.scale[0],y-140,(z-p.origin[1])/p.scale[1]);
      camera.rotation.set(p.pitch,-p.yaw,0,'YXZ');camera.fov=p.fov;
      camera.clearViewOffset();sky.mesh.position.copy(camera.position);camera.aspect=innerWidth/innerHeight;
      if(renderer.domElement.width!==innerWidth||renderer.domElement.height!==innerHeight){renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight,false);}
      camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
      window.valley.beginDraw();
      renderer.render(scene,camera);
      window.valley.endDraw();
    }
  };
}
async function measure({pose,frames,width,height,origin,scale}){
  const p={id:pose.id,...pose.camera,origin,scale};
  const {step,prepare,renderer,camera}=window.valley;
  const frame=()=>new Promise(done=>requestAnimationFrame(done));
  const gl=renderer.getContext(),timer=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const gpu=gl.getExtension('WEBGL_debug_renderer_info');
  const adapter=gl.getParameter(gpu?.UNMASKED_RENDERER_WEBGL??gl.RENDERER);
  const data=new Uint8Array(4);
  const barrier=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
  // Place the WebGL timer around the draw itself. Full CPU submission
  // and completion still include Expedition updates and scene management.
  let query=null,drawStart=0,drawDuration=0,drawCount=0;
  window.valley.beginDraw=()=>{
    if(query)gl.beginQuery(timer.TIME_ELAPSED_EXT,query);
    drawStart=performance.now();
  };
  window.valley.endDraw=()=>{
    drawDuration=performance.now()-drawStart;
    drawCount++;
    if(query)gl.endQuery(timer.TIME_ELAPSED_EXT);
  };
  await prepare(p);
  for(let k=0;k<14;k++){await frame();step(p);}
  if(window.pendingPlants)await Promise.all(window.pendingPlants);
  for(let k=0;k<8;k++){await frame();step(p);}
  const canvas=renderer.domElement;
  if(canvas.width!==width||canvas.height!==height)throw Error('Unexpected buffer '+canvas.width+'x'+canvas.height);
  const [x,y,z]=p.eye;
  const expected=pose.source==='expedition'?p.eye:[(x-origin[0])/scale[0],y-140,(z-origin[1])/scale[1]];
  if(camera.position.toArray().some((x,i)=>Math.abs(x-expected[i])>.003))throw Error('Pose drift');
  if(Math.abs(camera.aspect-width/height)>.0001)throw Error('Aspect ratio drift');
  if(Math.abs(camera.rotation.x-p.pitch)>.0001||Math.abs(camera.rotation.y+p.yaw)>.0001)throw Error('Rotation drift');
  if(Math.abs(camera.fov-p.fov)>.001)throw Error('FOV drift');
  const image=canvas.toDataURL('image/png').split(',')[1];
  if(/SwiftShader|llvmpipe/.test(adapter))throw Error('Software adapter');
  if(gl.getParameter(gl.SAMPLES)!==4)throw Error('Expected 4× MSAA');
  const counts={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
  const submission=[],completion=[],gpuMs=[],interval=[],pending=[],drawCpu=[];
  let last=0;
  const collect=()=>{
    if(!timer)return;
    const invalid=gl.getParameter(timer.GPU_DISJOINT_EXT);
    while(pending.length&&(invalid||gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE))){
      const q=pending.shift();
      if(!invalid)gpuMs.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
      gl.deleteQuery(q);
    }
  };
  for(let k=-5;k<frames;k++){
    await frame();collect();
    query=k>=0&&timer?gl.createQuery():null;
    drawCount=0;
    const cameraPose={...p,yaw:p.yaw+(k>=0?.46*(k/frames-.5):0)};
    const a=performance.now();
    step(cameraPose);
    const b=performance.now();
    if(drawCount!==1)throw Error('Expected a single draw, saw '+drawCount);
    if(query){pending.push(query);query=null;}
    barrier();
    const c=performance.now();
    if(k>=0){submission.push(b-a);completion.push(c-a);drawCpu.push(drawDuration);interval.push(a-last);}
    last=a;
  }
  for(let k=0;k<12&&pending.length;k++){await frame();collect()}
  const error=gl.getError();
  if(error!==gl.NO_ERROR)throw Error('WebGL '+error);
  return {id:pose.id,source:pose.source,image,...counts,submission,completion,interval,drawCpu,gpu:gpuMs,adapter,
    samples:gl.getParameter(gl.SAMPLES),camera:p};
}
const summary=a=>{
  if(!a.length)return null;
  const v=[...a].sort((a,b)=>a-b);
  return {median:v[Math.ceil(v.length*.50)-1],p90:v[Math.ceil(v.length*.90)-1],n:a.length};
};
try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Local server stopped')})]);
  browser=await chromium.launch({channel:'chrome'});
  report.browser=browser.version();
  for(const source of ['expedition','field']){
    const set=poses.filter(p=>p.source===source);if(!set.length)continue;
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
    page.on('pageerror',e=>{report.errors.push(e.message); console.error(e.message)});
    page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url())});
    page.on('console',m=>{if(m.type()==='error'){report.errors.push(m.text());console.error(m.text().slice(0,500))}});
    page.setDefaultTimeout(180000);
    await page.addInitScript(()=>{
      window.pendingPlants=[];
      localStorage.setItem('cajas-explorer-preferences-v2',JSON.stringify({quality:'high',walkFirstPerson:true,
        chase:false,wildlife:false,encounters:false,sound:false,wildlifeCalls:false,streamSounds:false,labels:false,groundStyle:'aerial'}));
    });
    await page.route(url+'js/plant-geometry.js',r=>r.fulfill({contentType:'text/javascript',body:`
      import {loadPlantGeometry as load} from './plant-geometry.js?original';
      export function loadPlantGeometry(url){const result=load(url);window.pendingPlants.push(result);return result}
    `}));
    const main=source==='expedition';
    const file=main?'js/app.js':'llaviucu/scene.js';
    await page.route(url+file,async route=>{
      const response=await route.fetch(),src=await response.text();
      assert.equal(digest(src),report.sources[file],'Source changed while replaying');
      let body;
      if(main){
        const update='updateCamera(movementDt);';
        assert(src.includes(update)&&src.includes('requestAnimationFrame(animate);'));
        const draw='const drawn=lens.draw();';assert(src.includes(draw));
        body=src.replaceAll('requestAnimationFrame(animate);','').replace(update,update+'window.valleyApply?.();')
          .replace(draw,'window.valley?.beginDraw?.();'+draw+'window.valley?.endDraw?.();')+
          '\n;('+hookExpedition.toString()+')();';
      }else{
        const marker='return {stops,render};';assert(src.includes(marker));
        body=src.replace(marker,';('+hookField.toString()+')();'+marker);
      }
      await route.fulfill({response,body});
    });
    await page.goto(url+(main?'?watch=llaviucu&walkView=first':'llaviucu/index.html'),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.valley&&(window.cajasExplorer?.getState().ready||location.pathname.includes('/llaviucu/'))||document.getElementById('fatal-error')?.hidden===false);
    if(await page.locator('#fatal-error').isVisible())throw Error(await page.locator('#fatal-error').innerText());
    for(const pose of set){
      const {image,...result}=await page.evaluate(measure,{pose,width,height,frames,origin:native.origin,scale:native.scale});
      await writeFile(join(dir,pose.id+'.png'),Buffer.from(image,'base64'));
      result.stats=Object.fromEntries(['completion','submission','gpu','interval','drawCpu'].map(k=>[k,summary(result[k])]));
      report.views.push(result);
      console.log(pose.id,result.adapter,result.samples,result.triangles,JSON.stringify(result.stats));
      assert(!report.errors.length,report.errors[0]);
    }
    await page.close();
  }
}finally{
  await browser?.close();
  server.kill();
  await writeFile(join(out,'web.json'),JSON.stringify(report,null,2)+'\n');
}
