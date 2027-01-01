// Isolated, reproducible field visits. Run start.mjs first. The harness controls
// the player's animation callback, never its renderer or its plant generation.
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {paths} from '../vegetation/routes.mjs';
import {stops as lakeSites} from '../../experiments/flight/js/illincocha/site.js';
import {visits as valleySites} from '../../experiments/flight/js/llaviucu/site.js';
import {movie} from './movie.mjs';
import {readLand} from './read-land.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE??
  homedir()+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const [out,sites='grass,shallows,fruit',sequence='25,37,49,61,73,85,97']=process.argv.slice(2);
if(!out)throw Error('Specify an output directory outside the checkout');
const frames=sequence.split(',').map(Number);
if(frames.some((f,i)=>!Number.isInteger(f)||f<=15||f<=(frames[i-1]??0)))throw Error('Use increasing frame numbers after frame 15');
const port=Number(process.env.CAJAS_PORT||8953);
const base='http://127.0.0.1:'+port+'/experiments/flight/';
const options={
  scan:process.env.SCAN,observe:process.env.OBSERVE==='1',fps:Number(process.env.FPS||24),quality:process.env.QUALITY||'high',vegetation:process.env.PLANTS,
  seed:Number(process.env.SEED||82943), reduced:process.env.REDUCED==='1',
  canvas:process.env.CANVAS==='1',touch:process.env.TOUCH==='1', size:(process.env.SIZE||'1152x720').split('x').map(Number),
  weather:process.env.STORM?Number(process.env.STORM):null,hour:Number(process.env.HOUR??10),
  zoom:Number(process.env.ZOOM||0),lensAt:Number(process.env.LENS_AT||0),walk:process.env.WALK==='1',
  approach:Number(process.env.APPROACH||0),aim:process.env.AIM,shutter:process.env.SHUTTER==='1',
  muteAt:Number(process.env.MUTE_AT||0),unmuteAt:Number(process.env.UNMUTE_AT||0),
  audio:process.env.AUDIO==='1',levels:process.env.LEVELS==='1',film:process.env.FILM==='1',clearAt:Number(process.env.CLEAR_AT||0),
  release:Number(process.env.STOP||0),pulseAt:Number(process.env.PULSE_AT||0),
  turnAt:Number(process.env.TURN_AT||0),turn:Number(process.env.TURN||180),
  dabbleAt:Number(process.env.DABBLE_AT||0),
  launchAt:Number(process.env.FLUSH_AT||0),crossing:process.env.CROSSING,offerAt:Number(process.env.OFFER_AT||0),letGoAt:Number(process.env.LET_GO_AT||0),
  tilt:process.env.TILT?Number(process.env.TILT):null,pan:Number(process.env.PAN||0),
};
const capture=options.film?Array.from({length:frames.at(-1)-frames[0]+1},(_,i)=>i+frames[0]):frames;
if((options.muteAt||options.unmuteAt||options.levels)&&!options.audio)throw Error('Use AUDIO=1 to check levels or the sound toggle');
if(options.crossing==='follow'&&(!options.zoom||options.lensAt))throw Error('Use an open field lens for CROSSING=follow');
if(options.scan && (!options.zoom||options.lensAt||options.aim||options.crossing||options.observe||
    options.approach||options.walk||options.turnAt||
    !((options.scan==='pintail'&&sites==='shore')||(options.scan==='fruit'&&sites==='fruit'))))
  throw Error('Use SCAN=pintail at shore or SCAN=fruit at fruit, with ZOOM and no other camera controls');
if(options.aim&&!options.lensAt&&!options.zoom)throw Error('AIM needs a lens opening');
const events=[options.lensAt,options.muteAt,options.unmuteAt,options.release,options.clearAt,options.pulseAt,options.turnAt,options.dabbleAt,options.launchAt,options.offerAt,options.letGoAt].filter(Boolean);
if(events.some(n=>!Number.isInteger(n)||n<=15||n>frames.at(-1)))throw Error('Events must be between frame 16 and the last shot');
if(options.crossing&&(!['launch','landing','second','follow'].includes(options.crossing)||sites!=='shore'||options.approach||options.walk||events.length))
  throw Error('CROSSING needs a quiet shore visit and launch, landing, second or follow');
const steps=[...new Set([...capture,...events,...events.map(n=>n-1)])].sort((a,b)=>a-b);
// A misspelt site in a game link opens the first stop. Reject it before
// capture so a default view can never be filed under another site.
const visits=sites.split(',').map(site=>{
  // The Toreadora survey also has a walking route called shore.
  const route=site==='shore'?null:paths[site==='toreadora-shore'?'shore':site]?.walk;
  const field=['reed-bed','puya-field','butterfly-bank'].includes(site);
  const query=field?'watch='+site:route?'watch=toreadora-stream':
    Object.hasOwn(lakeSites,site)?'watch=illincocha&site='+site:
    Object.hasOwn(valleySites,site)?'watch=llaviucu-valley&site='+site:null;
  if(!query)throw Error('Unknown site or unsupported walking route: '+site);
  return {site,field,route,url:base+'?'+query};
});
const browser=await chromium.launch({channel:'chrome',timeout:120000,args:[
  '--mute-audio','--disable-gpu-shader-disk-cache',options.canvas?'--disable-webgl':'--use-angle=metal',
]});
await mkdir(out,{recursive:true});
try{
  for(const {site,field,route,url} of visits){
    const [width,height]=options.size;
    const page=await browser.newPage({viewport:{width,height},hasTouch:options.touch,isMobile:options.touch,reducedMotion:options.reduced?'reduce':'no-preference'});
    page.setDefaultTimeout(260000);
    const errors=[],started=Date.now();
    const lighting=process.env.LIGHT_MAP==='1'&&!options.canvas;
    page.on('console',m=>{
      const text=m.text();
      // With --disable-webgl Three reports the failed request before
      // the player chooses Canvas. The renderer is checked below.
      if(options.canvas&&/^THREE\.WebGLRenderer: (A WebGL context could not be created\. Reason: +disabled by enterprise policy or commandline switch|Error creating WebGL context\.)$/.test(text))return;
      if(m.type()==='error'||/GL_INVALID|INVALID_OPERATION|texture image units count|shader error/i.test(text))errors.push(text.slice(0,2000));
    });
    let failed;
    const startupFailed=new Promise(resolve=>{failed=resolve;});
    page.on('pageerror',e=>{errors.push(e.stack);failed();});
    page.on('requestfailed',r=>{
      if(r.url().startsWith(base) && r.resourceType()==='script' && !r.failure()?.errorText.includes('ABORTED')){
        errors.push([r.failure()?.errorText,r.url()]);
        failed();
      }
    });
    page.on('crash',()=>errors.push('The browser process crashed'));
    page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
    // Insert the tripod in the browser copy only. An optional JS snapshot
    // keeps the same weather, pose and clock available to earlier builds.
    await page.route('**/js/**/*.js*',async request=>{
      const name=new URL(request.request().url()).pathname.split('/flight/js/')[1];
      const before=process.env.SNAPSHOT;
      const meter=options.levels && name==='sound.js';
      const inspect=process.env.INSPECT==='1' && name==='field-camera.js';
      const atlas=lighting&&name==='alpine-light.js';
      const land=lighting&&name==='world.js';
      if(!before && name!=='app.js' && !meter && !inspect && !atlas && !land)return request.continue();
      let body=before?await readFile(join(before,name),'utf8'):(await (await request.fetch()).text());
      if(meter)for(const [wire,id,node] of [
        ['master.connect(limiter).connect(ctx.destination);','"mix"','limiter'],
        ['output.connect(ambientBus);','name','output'],
        ['source.connect(pan).connect(ambientBus);','"bead"','pan'],
      ]){
        if(!body.includes(wire))throw Error('Audio probe location changed: '+node);
        body=body.replace(wire,wire+'window.readLevel('+id+','+node+');');
      }
      if(land)body=body.replace('shader.uniforms.uLedgeField=ledgeWindow;',
        'shader.uniforms.uLedgeField=ledgeWindow;window.fieldLand=shader.uniforms;');
      if(atlas)body=body.replace('return {light,update,texture:map.texture',
        'window.fieldLight={map,alpine};return {light,update,texture:map.texture');
      if(inspect)body=body.replace('get portrait(){',`get readings(){
        if(!view)return;
        const info=s=>({species:s.species?.id,bg:s.backgroundPlant,distance:s.center.distanceTo(camera.position),radius:s.radius});
        return {ready:view.examined?.ready,subject:view.examined&&info(view.examined.subject),
          companions:view.companions?.map(info),marked:!!view.marked,tracked:!!view.track};
      },get portrait(){`);
      if(name==='app.js'){
        const marker="Object.defineProperty(window,'cajasExplorer'";
        if(!body.includes(marker))throw Error('Player probe location changed');
        body=body.replace(marker,`window.tripod={world,camera,renderer,scene,pilot,weather,placePilot,atmosphere,fieldCamera,
          now:()=>elapsed,birds:()=>wildlife??trailBirds,patrol:()=>smallWildlife?.skimmer};`+marker);
      }
      await request.fulfill({contentType:'text/javascript',body});
    });
    await page.addInitScript(({quality,vegetation,seed,fps,film,audio,levels,observe,zoom,scan})=>{
      if(levels){
        // Read outgoing game signals in the isolated browser. Nothing here
        // opens an input, changes the mix or exports a recording.
        const probes=new Map();
        window.readLevel=(name,node)=>{
          const ctx=node.context;
          let pair=probes.get(name);
          if(!pair){
            const split=ctx.createChannelSplitter(2);
            const sides=[0,1].map(channel=>{
              const analyser=ctx.createAnalyser();
              analyser.fftSize=8192;
              const samples=new Float32Array(analyser.fftSize);
              split.connect(analyser,channel);
              return ()=>{
                analyser.getFloatTimeDomainData(samples);
                let sum=0;
                for(const x of samples)sum+=x*x;
                return Math.sqrt(sum/samples.length);
              };
            });
            pair={split,sides};
            probes.set(name,pair);
          }
          node.connect(pair.split);
        };
        window.readLevels=()=>({
          time:probes.get('mix').split.context.currentTime,
          ...Object.fromEntries([...probes].map(([key,v])=>[key,v.sides.map(read=>read())])),
        });
      }
      const fixed=quality==='low'||quality==='auto'?quality:'high';
      localStorage.setItem('cajas-explorer-preferences-v2',JSON.stringify({quality:fixed,vegetationDetail:vegetation||quality,sound:audio,soundCaptions:false}));
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      const Native=Date,instant=Date.parse('2026-12-29T15:00:00Z');
      window.Date=class extends Native{constructor(...a){super(...(a.length?a:[instant]));}static now(){return instant+frame*1000/fps;}};
      let next,frame=0,spent=0,samples=0;
      const real=window.requestAnimationFrame.bind(window);
      const test=document.createElement('canvas');
      test.width=9;test.height=6;
      const small=test.getContext('2d',{willReadFrequently:true});
      window.requestAnimationFrame=cb=>{
        if(cb.name==='animate'&&window.cajasExplorer){next=cb;return -1;}
        return real(cb);
      };
      // For a long, hands-off visit record changes of behaviour between
      // saved stills. A point in the frame can still be hidden by a leaf.
      const events=[];
      let last;
      const within=(p,camera)=>{
        const v=p.clone().project(camera);
        return Math.abs(v.x)<1&&Math.abs(v.y)<1&&Math.abs(v.z)<1;
      };
      function logVisit(){
        const {camera,world,scene}=tripod;
        const wings=scene.getObjectByName('Butterfly visitors');
        const visitors=wings?.visible&&wings.parent.visible?wings.children.slice(1).filter(b=>
          b.visible&&b.scale.x>.01&&within(b.position,camera)).length:0;
        const birds=[];
        for(const b of tripod.birds()?.birds??[]){
          if(!b.visible||!b.home?.valley&&!b.home?.illincocha)continue;
          if(within(b.model.group.position,camera))birds.push([b.kind,b.act??b.mode]);
        }
        const valley=[];
        for(const {species,animal,activity,center} of world.valleyFauna?.photoTargets()??[]){
          if(!within(center,camera))continue;
          const cue=animal.drive?.cue;
          valley.push([species.id,activity,cue?.air>.48?'air':cue?.ear>.46?'ear':'']);
        }
        const change=JSON.stringify([visitors,birds,valley]);
        if(change!==last){
          events.push({frame,visitors,birds,valley,rain:world.livingSky?.rainHere});
          last=change;
        }
      }
      window.visitEvents=events;
      // Start at the first recorded frame, after the opening camera move.
      // Include every intervening simulation step, even between stills.
      let eye,orientation,projection;
      function measureView(){
        const {camera}=tripod;
        if(!eye){
          eye=camera.position.clone();
          orientation=camera.quaternion.clone();
          projection=camera.projectionMatrix.elements.slice();
          window.viewDelta={frames:0,metres:0,radians:0,projection:0};
        }
        const check=window.viewDelta,m=camera.projectionMatrix.elements;
        check.frames++;
        check.metres=Math.max(check.metres,eye.distanceTo(camera.position));
        check.radians=Math.max(check.radians,orientation.angleTo(camera.quaternion));
        for(let i=0;i<16;i++)check.projection=Math.max(check.projection,Math.abs(m[i]-projection[i]));
      }
      // Count from a real turn or approach. The simulation runs all
      // intervening frames. The visitor never steers an animal into shot.
      let panFlight;
      function followCrossing(b){
        const {camera,fieldCamera}=tripod;
        const {tx,tz,runX,runZ}=b.aux.crossing;
        const dx=tx-b.x,dz=tz-b.z,dist=Math.hypot(dx,dz),ux=dx/dist,uz=dz/dist;
        const base=b.y,end=camera.position.clone().set(tx+runX*.68,base+.35,tz+runZ*.68);
        const aim=end.clone(),target=end.clone(),v=end.clone();
        let started=false;
        // Only pan the ordinary field lens. A short lead gives the bill
        // space to move. Stop at the runout and let the duck coast through.
        panFlight=()=>{
          if(b.aux.crossing || b.path?.crossing){
            const remaining=Math.max(0,Math.min(1,Math.hypot(tx-b.x,tz-b.z)/dist));
            const ahead=.74+remaining*.27;
            target.set(b.x+ahead*ux,base+.33+.84*(b.y-base),b.z+ahead*uz);
          }else target.copy(end);
          aim.lerp(target,started?1-Math.exp(-24/fps):1);
          started=true;
          v.copy(aim).sub(camera.position).normalize();
          fieldCamera.turn(zoom*(Math.atan2(v.x,-v.z)+camera.rotation.y),
            zoom*(Math.asin(v.y)-camera.rotation.x));
        };
      }
      // A photographer can pan the same field lens in a separate visit.
      // Match the playhead, with room above the bill or waterline.
      let lastBird;
      function scanBird(){
        const {camera,fieldCamera}=tripod;
        const b=[...tripod.birds().birds].find(b=>b.home?.illincocha===scan||b.home?.valley===scan);
        if(!b?.visible)throw Error('Lost '+scan);
        const at=b.model.group.position,v=at.clone();
        // Lead by one simulation step. At 12 fps a crossing can cover a
        // third of the viewfinder before the next picture appears.
        if(lastBird && at.distanceToSquared(lastBird)<9)v.add(at).sub(lastBird);
        (lastBird??=at.clone()).copy(at);
        const ahead=scan==='fruit'?.065:.14;
        v.x+=ahead*Math.sin(b.heading);
        v.y+=scan==='fruit'?.052:.055;
        v.z-=ahead*Math.cos(b.heading);
        v.sub(camera.position).normalize();
        fieldCamera.turn(zoom*(Math.atan2(v.x,-v.z)+camera.rotation.y),
                         zoom*(Math.asin(v.y)-camera.rotation.x));
      }
      window.crossingStart=async phase=>{
        const key=phase==='second'?'companion':'pintail';
        while(frame<fps*95){
          await window.advance({end:frame+1});
          const b=[...tripod.birds().birds].find(b=>b.home?.illincocha===key);
          if(phase==='follow' && b?.aux.crossing){
            followCrossing(b);
            return frame;
          }
          if(phase==='follow')continue;
          if(phase==='launch' ? b?.aux.crossing : b?.path?.crossing&&b.path.u>=.68)return frame;
        }
        throw Error('No '+phase+' in 95 seconds at the shore');
      };
      window.advance=async({end,save=false})=>{
        let data;
        while(frame<end)await new Promise((done,fail)=>real(()=>{
          try{
            const step=next;next=undefined;
            const start=performance.now();
            if(scan&&frame>=15)scanBird();
            panFlight?.();
            step(1000+(frame++)*1000/fps);
            if(frame>15){spent+=performance.now()-start;samples++;}
            if(observe){
              if(eye||(frame===end&&save))measureView();
              if(frame>15&&frame%Math.max(1,Math.round(fps/4))===0)logVisit();
            }
            if(frame===end&&save){
              const {camera,world,now}=tripod;
              const {triangles,drawCalls,buffer}=cajasExplorer.getState();
              const c=document.querySelector('#world-canvas');
              small.drawImage(c,0,0,9,6);
              const swatch=small.getImageData(0,0,9,6).data;
              if(!swatch.some((v,i)=>i%4!==3 && v>0))throw Error('Blank frame '+frame);
              const {state,layers,balance,ambientState,footsteps,dropCount,frogs}=cajasExplorer.getSound()??{};
              const sound=audio?{state,layers,balance,ambientState,footsteps,dropCount,frogs}:undefined;
              if(levels)sound.rms=window.readLevels();
              const lace=world.waterGroup.children.find(m=>m.material?.uniforms?.uMilfoilRow)?.material.uniforms.uBedDetail?.value;
              const rig=tripod.patrol();
              let skimmer;
              if(rig?.state){
                const {action,elapsed,captured,dragon}=rig.state;
                const target=rig.group.getWorldPosition(camera.position.clone());
                const stalk=rig.root.getObjectByName('Reed perch');
                const head=rig.group.getObjectByName('Skimmer head');
                skimmer={action,elapsed,captured,flying:dragon.flying,
                  stem:stalk?.children[0].morphTargetInfluences?.slice(0,2),
                  head:head?.rotation.toArray().slice(0,3),
                  at:target.toArray(),anchor:rig.root.position.toArray(),view:target.project(camera).toArray()};
              }
              const wings=document.querySelector('#butterfly-action')?.textContent;
              const swarm=tripod.scene.getObjectByName('Butterfly visitors');
              const visitors=swarm?.visible&&swarm.parent.visible?swarm.children.slice(1).flatMap((b,i)=>
                b.visible && b.scale.x>.01?[[i,...b.position.toArray(),b.scale.x]]:[]):[];
              const hand=cajasExplorer.getEncounters()?.butterflies?.phase;
              const cueShown=!document.querySelector('#butterfly-call')?.hidden;
              const filmLayer=world.illincocha?.group.children.find(o=>o.visible&&o.geometry?.attributes.shore);
              const filmRoot=filmLayer?.matrix.elements.slice(12,15);
              const hikers=world.brush?.uniform.value.filter(v=>v.w>0).map(v=>v.toArray());
              const floor=[...world.valleyFauna?.photoTargets()??[]];
              const targetFrog=floor.find(a=>a.species.id==='zurucucho-frog');
              const mammals=floor.filter(o=>o.animal.stride).map(({animal:a,activity})=>{
                const muzzle=a.model.muzzle(camera.position.clone());
                return {id:a.id,activity,heading:a.model.group.rotation.y,time:a.time,cue:a.drive.cue,
                  nose:muzzle.toArray(),uv:muzzle.project(camera).toArray()};
              });
              const frog=targetFrog && {act:targetFrog.activity,at:targetFrog.center.toArray(),
                pose:targetFrog.animal.drive,body:targetFrog.animal.model.group.children[1].morphTargetInfluences};
              const herd=world.valleyFauna?.contacts?.map(({x,y,z,speed})=>[x,y,z,speed]);
              const birds=[...(tripod.birds()?.birds??[])].filter(b=>b.visible&&(b.home.valley||b.home.illincocha))
                .map(b=>({kind:b.kind,site:b.home.valley??b.home.illincocha,mode:b.mode,act:b.act,t:b.actT,
                  at:[b.x,b.y,b.z],heading:b.heading,
                  crossing:b.aux?.crossing?'turn':b.path?.crossing?'flight':b.path?.run?'escape':b.aux?.slide?'slide':undefined,
                  lane:b.home.lane,landing:b.pose.ski||undefined,
                  fruit:b.home.valley==='fruit'?{crown:b.slot?.crown,tip:b.aux?.tip,pulp:b.pose.morsel,
                    picked:b.home.route.map(s=>s.picked??0),seats:b.home.route.map(s=>[s.x,s.y,s.z])}:undefined,
                  bound:b.aux?.bound,leaf:b.aux?.leaf,search:b.aux?.search,
                  tap:b.aux?.leaf&&world.valleyForest?.litterTouch?.toArray(),
                  dip:b.aux?.dip,refuge:b.aux?.refuge,shedAt:b.aux?.shedAt,
                  shake:b.aux?.shedAt!=null && b.actT>=b.aux.shedAt && b.actT<b.aux.shedAt+.88?b.balanced?.shakeHead:undefined,
                  offset:b.model.group.position.toArray().map((v,i)=>v-[b.x,b.y,b.z][i])}));
              const loads=world.valleyForest?.boughs?.uniforms.uOccupied.value;
              const {throughfall:moss,fallenLeaves}=world.valleyForest?.diagnostics()??{};
              let treeRain;
              const canopy=world.vegetationGroup.getObjectByName('Dripping Polylepis leaves');
              if(canopy?.visible && canopy.geometry.attributes.bead){
                const {position,bead}=canopy.geometry.attributes;
                const p=camera.position.clone();
                const count=canopy.geometry.drawRange.count,centres=[];
                for(let i=0;i<count;i++){
                  p.fromBufferAttribute(position,i).applyMatrix4(canopy.matrixWorld);
                  const at=p.toArray();
                  p.applyMatrix4(camera.matrixWorldInverse);
                  if(p.z>-.2)continue;
                  const span=-bead.getX(i)*camera.projectionMatrix.elements[5]*c.height*.5/p.z;
                  p.applyMatrix4(camera.projectionMatrix);
                  if(Math.abs(p.x)>1||Math.abs(p.y)>1||span<.55)continue;
                  centres.push({i,span,at,seed:bead.getY(i),neck:bead.getZ(i),facing:bead.getW(i),uv:[(p.x+1)/2,(1-p.y)/2]});
                }
                treeRain={count,visible:centres.length,centres:centres.sort((a,b)=>b.span-a.span).slice(0,6)};
              }
              if(moss?.spray){
                const drops=world.vegetationGroup.getObjectByName('Llaviucu · shaken and hanging drops');
                const p=camera.position.clone();
                moss.centres=Array.from({length:moss.spray},(_,i)=>{
                  const a=drops.instanceMatrix.array,k=16*i;
                  p.fromArray(a,k+12).applyMatrix4(drops.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
                  const diameter=-a[k]*camera.projectionMatrix.elements[5]*c.height/p.z;
                  p.applyMatrix4(camera.projectionMatrix);
                  return [(1+p.x)*.5*c.width,(1-p.y)*.5*c.height,diameter].map(n=>Math.round(n*10)/10);
                });
              }
              const ripples=world.disturbances?.uniforms?.uRingCount?.value;
              const focus=document.querySelector('#focus-caption')?.innerText;
              const target=tripod.fieldCamera?.portrait;
              const lens={plane:target&&{amount:target.amount,focus:target.focus,band:target.band},
                focal:tripod.fieldCamera?.focusDistance(),seen:tripod.fieldCamera?.readings};
              data={frame,elapsed:now(),meanStepMs:spent/Math.max(1,samples),lens,lace,wings,hand,cueShown,visitors,sound,filmRoot,hikers,herd,mammals,frog,skimmer,birds,loads,focus,moss,fallenLeaves,treeRain,ripples,rain:world.livingSky?.rainHere,position:camera.position.toArray(),view:camera.quaternion.toArray(),fov:camera.fov,
                wind:world.windTime,sky:world.livingSky?.clock,cover:world.livingSky?.cover,gain:world.livingSky?.wind?.gain,buffer,triangles,drawCalls,
                image:c.toDataURL(film?'image/jpeg':'image/webp',.95).split(',')[1]};
            }
            done();
          }catch(e){fail(e);}
        }));
        return data;
      };
    },options);
    try{
      await page.goto(url,{waitUntil:'domcontentloaded'});
      await Promise.race([page.waitForFunction(()=>window.cajasExplorer?.getState().ready),startupFailed]);
      console.log(site,'Ready in',((Date.now()-started)/1000).toFixed(1),'s');
      if(errors.length)throw Error('Errors at startup');
      if(site==='shallows')await page.locator('#close-return').click();
      const renderer=await page.evaluate(()=>cajasExplorer.getState().renderer);
      if(renderer!==(options.canvas?'software':'webgl'))throw Error('Unexpected renderer '+renderer);
      await page.evaluate(({route,weather,hour,tilt,pan})=>{
        const t=tripod;
        if(route){
          const [x,z,heading,pitch]=route;
          t.placePilot({mode:'walk',x,z,y:t.world.sampleHeight(x,z)+1.85,heading,pitch});
        }
        if(tilt!==null)t.pilot.pitch=tilt;
        if(pan)t.pilot.heading+=pan;
        if(weather!==null){
          t.weather.returnToWeather();
          t.weather.seek(weather,{sunHour:hour,play:true,recenter:true});
          t.atmosphere('living',false);
        }
      },{route,weather:options.weather,hour:options.hour,tilt:options.tilt,pan:options.pan});
      const step=(end,save=false)=>page.evaluate(params=>window.advance(params),{end,save});
      await step(12);
      await page.locator('#world-canvas').focus();
      if(options.audio){
        await page.keyboard.press('Shift');
        await page.waitForFunction(()=>cajasExplorer.getSound()?.ambientState==='ready',null,{timeout:18000});
      }
      const settle=options.approach?8:0;
      if(options.approach){
        await page.keyboard.down('w');
        await step(12+options.approach);
        await page.keyboard.up('w');
        await step(12+options.approach+settle);
      }
      async function openLens(){
        if(!await page.evaluate(()=>tripod.fieldCamera.active))await page.keyboard.press('p');
        if(!options.lensAt)await step(15+options.approach+settle);
        if(options.aim){
          await page.evaluate(aim=>{
            const {camera,world,fieldCamera}=tripod;
            const level=world.illincocha?.level;
            const target=camera.position.clone();
            if(aim==='rainleaf'){
              const canopy=world.vegetationGroup.getObjectByName('Dripping Polylepis leaves');
              if(!canopy?.visible || !canopy.geometry.drawRange.count)throw Error('No dripping crowns within range');
              const {position,bead}=canopy.geometry.attributes;
              const p=target.clone(),dir=target.clone(),axis=camera.getWorldDirection(target.clone());
              let best=-Infinity;
              for(let i=0;i<canopy.geometry.drawRange.count;i++){
                p.fromBufferAttribute(position,i).applyMatrix4(canopy.matrixWorld);
                const d=p.distanceTo(camera.position);
                if(d<1.5 || d>9 || p.y<camera.position.y-.22)continue;
                const direction=dir.subVectors(p,camera.position).normalize();
                if(direction.y>.84 || (bead.itemSize>2 && (bead.getZ(i)<.19 || bead.getW(i)<.88)))continue;
                const weight=direction.dot(axis)-Math.abs(d-3.2)*.15+Math.min(.27,bead.getX(i)*62);
                if(weight>best){target.copy(p);best=weight;}
              }
              if(best===-Infinity)throw Error('No leaf in frame');
            }else if(aim==='moss'||aim==='fringe'){
              const p=world.valleyForest.prepare().epiphyte.find(p=>p.id==='moss');
              target.set(p.x,p.y-(aim==='moss'?.055:.087),p.z);
            }else if(aim==='hummer'){
              const b=[...tripod.birds().birds].find(b=>b.home.valley==='nectar');
              const p=b.perch??b;
              target.set(p.x,p.y+.038,p.z);
            }else if(aim==='visitor'){
              const swarm=tripod.scene.getObjectByName('Butterfly visitors');
              if(cajasExplorer.getEncounters().butterflies.phase!=='rest')throw Error('No settled visitor');
              swarm.children[1].getWorldPosition(target);
            }else if(aim==='mammal'){
              const subject=[...world.valleyFauna.photoTargets()].find(a=>a.animal.stride);
              if(!subject)throw Error('Choose a mammal clearing');
              subject.animal.model.portrait(target);
            }else if(aim==='frog'){
              const subject=[...world.valleyFauna.photoTargets()].find(a=>a.species.id==='zurucucho-frog');
              if(!subject)throw Error('Choose a visit at dusk or night');
              target.copy(subject.center);
            }else if(aim==='perch'){
              const perch=tripod.patrol()?.root;
              if(!perch)throw Error('Choose the reed-bed visit');
              target.set(0,.025,0).applyMatrix4(perch.matrixWorld);
            }else if(aim==='hunt'){
              const perch=tripod.patrol()?.root;
              if(!perch)throw Error('Choose the reed-bed visit');
              target.set(.342,.19,0).applyMatrix4(perch.matrixWorld);
            }else if(aim==='pintail'){
              const b=[...tripod.birds().birds].find(b=>b.home.illincocha==='pintail');
              target.set(b.x+.32,b.y+.046,b.z);
            }else target.set(...(aim==='milfoil'?[2128,level+.034,-2274]:
              aim==='buttercup'?[2129.2,level+.01,-2274.6]:aim.split(',').map(Number)));
            const v=target.sub(camera.position).normalize();
            fieldCamera.setZoom(1);
            fieldCamera.turn(Math.atan2(v.x,-v.z)+camera.rotation.y,Math.asin(v.y)-camera.rotation.x);
          },options.aim);
        }
        if(options.zoom)await page.locator('[data-photo-zoom="'+options.zoom+'"]').evaluate(el=>el.click());
      }
      if(options.zoom&&!options.lensAt)await openLens();
      if(options.walk)await page.keyboard.down('w');
      const record={site,url,route,options,renderer,frames:[]};
      if(options.crossing)record.origin=await page.evaluate(phase=>window.crossingStart(phase),options.crossing);
      const offset=options.crossing?record.origin-15:options.approach+settle;
      const longSurvey=options.observe&&width<=960&&capture.length>=60*options.fps;
      const reel=options.film?movie(join(out,site+'.mp4'),options.fps,longSurvey):null;
      let complete=false;
      try{
        for(const f of steps){
          if(f===options.lensAt)await openLens();
          if(f===options.muteAt||f===options.unmuteAt){
            const enabled=f===options.unmuteAt;
            await page.evaluate(enabled=>{
              const toggle=document.querySelector('#sound-toggle');
              if(enabled!==toggle.checked)toggle.click();
            },enabled);
            if(enabled)await page.keyboard.press('Shift');
            await page.waitForFunction(enabled=>cajasExplorer.getSound()?.state===(enabled?'running':'suspended'),enabled,{timeout:15000});
          }
          if(f===options.turnAt)await page.evaluate(deg=>{tripod.pilot.heading+=deg*Math.PI/180;},options.turn);
          if(f===options.offerAt||f===options.letGoAt)await page.keyboard.press('f');
          if(f===options.dabbleAt||f===options.launchAt)await page.evaluate(action=>{
            const wildlife=tripod.birds();
            const bird=[...wildlife.birds].find(b=>b.home.illincocha==='pintail');
            if(!bird||!wildlife.trigger(bird,action))throw Error(action+' was unavailable');
          },f===options.dabbleAt?'dabble':'flush');
          if(f===options.release&&options.walk)await page.keyboard.up('w');
          if(f===options.clearAt)await page.evaluate(()=>{
            tripod.weather.seek(65,{sunHour:10,recenter:true});
          });
          if(f===options.pulseAt)await page.evaluate(()=>{
            // Comparable input to the live pintail dabble. No animal
            // or extra ring is injected in ordinary field visits.
            const {world}=tripod;
            world.disturbances.add(2127.5,-2274,world.illincocha.level,.38);
          });
          const save=capture.includes(f);
          const data=await step(f+offset,save);
          if(!save)continue;
          const {image,...info}=data;
          if(errors.length)throw Error('Browser errors');
          if(!info.elapsed || image.length<1600)throw Error('Check draw at '+site+' frame '+f+' '+JSON.stringify(info));
          const bytes=Buffer.from(image,'base64');
          if(reel)await reel.put(bytes);
          if(frames.includes(f)){
            record.frames.push(info);
            await writeFile(join(out,site+'-'+f+(reel?'.jpg':'.webp')),bytes);
          }
        }
        complete=true;
      }finally{await reel?.finish(complete);}
      if(lighting){
        record.front=await page.evaluate(async()=>{
          const {DataUtils,HalfFloatType}=await import('./vendor/three.module.js');
          const {phaseAt,sampleWeather}=await import('./js/weather-field.js');
          const {map,alpine}=window.fieldLight,cell=alpine.uCell.value,scale=alpine.uMapScale.value;
          const half=map.texture.type===HalfFloatType;
          const row=half?new Uint16Array(4*map.width):new Uint8Array(4*map.width);
          const y=Math.max(0,Math.min(map.height-1,Math.floor((.5+cell.y*scale.y)*map.height)));
          tripod.renderer.readRenderTargetPixels(map,0,y,map.width,1,row);
          const z=((y+.5)/map.height-.5)/scale.y;
          let min=1,max=0,worst=0,mid=0;
          for(let i=0;i<map.width;i++){
            const x=((i+.5)/map.width-.5)/scale.x+scale.z;
            const t=phaseAt(cell.z,{x:cell.x,z:cell.y},{x,z});
            const expected=cell.w===-1?sampleWeather(10,t).wetness:alpine.uWetness.value;
            const value=half?DataUtils.fromHalfFloat(row[4*i+3]):row[4*i+3]/255;
            min=Math.min(min,value);max=Math.max(max,value);
            if(value>.1&&value<.9)mid++;
            worst=Math.max(worst,Math.abs(value-expected));
          }
          if(!(worst<.003))throw Error('Unexpected wetness in the light map '+worst);
          return {min,max,mid,worst,count:map.width,half,front:cell.w};
        });
        console.log('Light map',record.front);
        record.land=await page.evaluate(readLand);
        console.log('Terrain atlas',record.land);
      }
      if(process.env.INSPECT==='1')record.sight=await page.evaluate(async site=>{
        const skyline=site==='toreadora-shore'||site==='ridge';
        const {Raycaster,Vector2}=await import('./vendor/three.module.js');
        const {camera,scene}=tripod;
        const ray=new Raycaster(),meshes=[];
        scene.traverseVisible(o=>{if(o.isMesh&&o.geometry?.attributes.position)meshes.push(o);});
        if(skyline)ray.near=130;
        else ray.far=46;
        const samples=site==='ridge'&&camera.fov>30?
          [[.85,.206],[.813,.204],[.83,.22],[.888,.164],[.865,.229],[.73,.264],[.636,.219],[.65,.237],[.541,.146],[.779,.384]]:
          skyline&&camera.fov<30?
          [[.31,.18],[.42,.2],[.51,.24],[.44,.48],[.49,.47],[.58,.47],[.67,.46],[.72,.36],[.29,.59],[.37,.61],[.62,.11]]:
          skyline?[[.56,.089],[.59,.17],[.621,.115],[.645,.205],[.69,.19],[.55,.225],[.51,.19],[.632,.277]]:[[.8,.32],[.86,.43],[.75,.68],[.42,.47],[.36,.9],[.88,.16],[.91,.26],[.86,.34],[.39,.77],[.54,.82],[.424,.65],[.635,.576],[.72,.395]];
        return samples.map(([x,y])=>{
          ray.setFromCamera(new Vector2(2*x-1,1-2*y),camera);
          return [x,y,ray.intersectObjects(meshes,false).filter(h=>skyline?h.distance>130:h.distance<46).slice(0,4).map(h=>
            [h.object.name,h.object.parent?.name,h.distance,h.object.geometry.index?.count,h.instanceId,h.faceIndex,h.point.toArray()])];
        });
      },site);
      if(process.env.GRASS==='1')record.grass=await page.evaluate(()=>{
        const layers=[];
        tripod.scene.traverseVisible(o=>{
          const g=o.geometry;
          const reed=/Aquatic shoots|Rooted shoreline reed|Distant shoreline reed/.test(o.name);
          if(!reed&&(!g?.attributes?.spine||!g.attributes.plume))return;
          const vertices=g.attributes.position.count;
          const tris=Math.min(g.drawRange.count,g.index?.count??vertices)/3;
          const instances=o.count??g.instanceCount;
          const row={name:o.name,id:o.userData.vegetationLayer,instances,vertices,tris,total:instances*tris};
          if(reed&&o.instanceMatrix&&instances){
            const p=tripod.camera.position.clone(),matrix=o.matrix.clone();
            const near=[];
            for(let j=0;j<instances;j++){
              o.getMatrixAt(j,matrix);
              p.set(0,.46,0).applyMatrix4(matrix).applyMatrix4(o.matrixWorld);
              const distance=p.distanceTo(tripod.camera.position);
              if(distance>=25)continue;
              const aim=p.toArray();
              p.project(tripod.camera);
              if(p.z>1||p.z< -1||Math.abs(p.x)>.95||Math.abs(p.y)>.95)continue;
              near.push({aim,distance,x:(1+p.x)*.5,y:(1-p.y)*.5});
            }
            row.closest=near.sort((a,b)=>a.distance-b.distance).slice(0,6);
          }
          layers.push(row);
        });
        return layers;
      });
      if(options.shutter&&(options.zoom||options.lensAt||field)){
        await page.locator('#photo-shutter').evaluate(el=>el.click());
        await page.locator('#photo-shutter[aria-disabled="false"]').waitFor({timeout:15000});
        const print=await page.evaluate(async()=>{
          const {listPhotos}=await import('./js/photo-storage.js');
          const [photo]=await listPhotos();
          const reader=new FileReader();
          const png=await new Promise((resolve,reject)=>{
            reader.onerror=()=>reject(reader.error);
            reader.onload=()=>resolve(reader.result);
            reader.readAsDataURL(photo.blob);
          });
          return {png,zoom:photo.zoom,subjects:photo.subjects.map(s=>[s.speciesId,s.stars])};
        });
        if(!print.png.startsWith('data:image/png;base64,'))throw Error('Missing field print');
        await writeFile(join(out,site+'-print.png'),Buffer.from(print.png.split(',')[1],'base64'));
        record.photo=print.subjects;
        record.exposure=print.zoom;
        console.log('Saved in isolated field journal',record.photo);
        if(site==='reed-bed'&&!record.photo.some(([id])=>id==='red-dragonfly'))throw Error('The skimmer was outside the photograph');
        // The four visitor colours are a separate collection. A photo
        // of a butterfly may be saved without a field guide species.
        const perched=options.offerAt && record.frames.at(-1).hand==='rest';
        if(!record.photo.length&&!perched)throw Error('The photo had no subject');
      }
      if(errors.length)throw Error('Browser errors after visit');
      if(!options.canvas){
        record.contact=await page.evaluate(()=>{
          const {renderer}=tripod,gl=renderer.getContext();
          const bird=renderer.info.programs.find(p=>p.getAttributes().gorge && p.getAttributes().train);
          if(!bird)return null;
          const attributes=bird.getAttributes(),limit=gl.getParameter(gl.MAX_VERTEX_ATTRIBS);
          const highest=Math.max(...Object.values(attributes).map(a=>a.location+(a.locationSize??1)));
          if(!gl.getProgramParameter(bird.program,gl.LINK_STATUS) || highest>limit)
            throw Error('Unusable bird contact shader');
          return {slots:Object.keys(attributes),highest,limit};
        });
        if(record.contact)console.log('Bird attributes',record.contact.slots.length,'limit',record.contact.limit);
        record.grove=await page.evaluate(()=>{
          const {renderer}=tripod,gl=renderer.getContext();
          const woods=renderer.info.programs.filter(p=>p.getUniforms().map.uGroveMatrix);
          return woods.map(grove=>{
            const u=grove.getUniforms().map,read=name=>gl.getUniform(grove.program,u[name].addr);
            return {day:read('uLandSunlight'),cast:read('uTreeShade'),matrix:Array.from(read('uGroveMatrix')),
              capacity:gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),textures:Object.values(u).filter(v=>[gl.SAMPLER_2D,gl.SAMPLER_2D_SHADOW].includes(v.type)).map(v=>v.id)};
          });
        });
        if(record.grove.length)console.log('Canopy light',record.grove.length,'programs,',
          Math.max(...record.grove.map(o=>o.textures.length)),'textures across both stages, shade',
          Math.max(...record.grove.map(o=>o.cast)));
        record.lake=await page.evaluate(()=>{
          const {renderer}=tripod,gl=renderer.getContext();
          const shaders=renderer.info.programs.filter(p=>p.getUniforms().map.uMilfoilRow);
          if(!shaders.length)return null;
          const material=tripod.world.waterGroup.children.find(m=>m.material?.uniforms?.uMilfoilRow)?.material;
          // A lens change can leave two programs alive, with the
          // earlier one holding the time from before the shutter.
          // Prefer the one most recently used at this frame's time.
          const target=material?.uniforms.uTime.value??0;
          const gap=p=>Math.abs(target-gl.getUniform(p.program,p.getUniforms().map.uTime.addr));
          const lake=shaders.reduce((a,b)=>gap(a)<gap(b)?a:b);
          const uniforms=lake.getUniforms().map;
          const slots=Object.values(uniforms).filter(u=>[gl.SAMPLER_2D,gl.SAMPLER_3D,gl.SAMPLER_2D_ARRAY,
            gl.SAMPLER_2D_SHADOW,gl.SAMPLER_CUBE].includes(u.type)).map(u=>u.id);
          const read=name=>{
            if(!uniforms[name])return;
            const v=gl.getUniform(lake.program,uniforms[name].addr);
            return ArrayBuffer.isView(v)?Array.from(v):v;
          };
          return {limit:gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),slots,
            detail:read('uDetail'),time:read('uTime'),rain:read('uRain'),sky:read('uSky'),front:read('uCell'),
            sampled:gap(lake)<.0001,parameters:material&&Object.fromEntries(
              ['uRain','uDetail','uTime'].map(n=>[n,material.uniforms[n].value]))};
        });
        if(record.lake)console.log('Lake textures',record.lake.slots.length,'limit',record.lake.limit);
      }
      if(options.observe){
        record.events=await page.evaluate(()=>window.visitEvents);
        record.viewDelta=await page.evaluate(()=>window.viewDelta);
        console.log('Changes in the frame',record.events.length);
      }
      await writeFile(join(out,site+'.json'),JSON.stringify(record,null,2)+'\n');
      const first=record.frames[0],last=record.frames.at(-1);
      console.log(site,renderer,first.buffer,first.triangles,first.drawCalls,'time',first.wind,last.wind,'sky',last.sky);
    }finally{
      if(errors.length)console.error(errors.slice(0,6));
      await page.close();
    }
  }
}finally{await browser.close();}
