import {Vector3} from '../../../vendor/three.module.js';
import {clamp} from '../../motion.js';
import {fish,lures} from '../round.js';
import {conditions} from '../../wilderness/angler.js';
import {fishingBank} from '../bank.js';
import {NearbyTrout} from './shoal.js';
import {troutDisplay} from './trout.js';
import {Angling} from './game.js';
import {sceneAtBank} from './scene.js';
import {paintWater} from './view.js';

const moves={
  ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1],
  KeyA:[-1,0],KeyD:[1,0],KeyW:[0,-1],KeyS:[0,1],
};
const misses={
  late:['It spat the lure','Strike as soon as the float dives.'],
  slack:['It shook free','Reel when the rod straightens.'],
  snap:['Line snapped','Ease off when the reel sings.'],
  reeds:['Lost in the reeds','Pull left to lead it back to open water.'],
};

// Lean out to the last dry spot along the cast. Keep the hiker in place
// and the centre of the pool in the strip verified by fishingBank. The
// kayak is already over open water and needs no such adjustment.
export function castingStand(world,bank) {
  let lean=0;
  for(let d=0;d<bank.mid-3.5;d+=.2) {
    const p=bank.point(d,0);
    if(world.sampleWaterLevel(p.x,p.z)===bank.level)break;
    lean=d;
  }
  if(!lean)return bank;
  const ground=bank.point(lean,0);
  const eye=Math.max(world.sampleHeight(ground.x,ground.z),bank.level)+1.8;
  const mid=clamp(7.45,bank.mid-lean,bank.far-lean-.1);
  return {...bank,mid,eye,spread:mid*.36,point:(d,x)=>bank.point(d+lean,x)};
}

// The lake owns the swimmers. Bringing out the rod only adds the tackle,
// changes the camera and hands the same fish to the angling simulation.
export function createTroutWater({scene,software,world,camera,reduced,sound,sky}) {
  const life=new NearbyTrout(world,reduced,inView);
  const display=troutDisplay(scene,world.lakeShadows,software,reduced);
  const surface=new Vector3();
  // A vertical phone often sees only the middle of the pool. Prefer a
  // feeding fish the observer could actually see in the current frame.
  function inView(p){
    surface.copy(p).project(camera);
    return Math.abs(surface.x)<.84 && Math.abs(surface.z)<1 && surface.y>-.42 && surface.y<.78;
  }
  let visible=false, afloat=false, checkIn=0, light;
  function hide(){
    if(visible)display.hide();
    visible=false;
    checkIn=0;
  }
  function watch(dt,observer,boat){
    if((checkIn-=dt)<=0){
      const a=conditions('',observer.heading,sky());
      light=a.light;
      if(!visible || boat!==afloat || life.needsBank(observer)){
        const site=fishingBank(world,observer,boat);
        if(site){
          life.settle(castingStand(world,site),a);
          visible=true;
          afloat=boat;
        }else if(visible){
          // Looking across a rocky bank can briefly lose the cast prompt.
          // Leave these fish in place until the observer moves on.
          const bank=life.school.habitat.bank;
          if(boat!==afloat || Math.hypot(observer.x-bank.originX,observer.z-bank.originZ)>8 ||
            (boat?observer.level!==bank.level:observer.y-bank.level>7)) hide();
        }
      }
      checkIn=.28;
    }
    if(!visible)return;
    life.watch(dt,observer);
    display.show(life,light);
  }
  function start({bank,angler,canvas}){
    hide();
    const school=life.settle(castingStand(world,bank),angler,{watching:false});
    return createPoolSession({scene,software,world,camera,reduced,sound,canvas,angler,life,display,school});
  }
  function diagnostics(){
    if(!visible)return null;
    const {school,ring}=life, {lake,bank}=school.habitat;
    return {time:school.time,lakeId:lake?.sourceId,afloat,
      ring:ring && {...ring,age:school.time-ring.at},
      trout:school.fish.map(f=>{
        const p=bank.point(-f.pos.z,f.pos.x);
        return {id:f.id,tag:f.tag,kind:f.sp.id,length:Math.round(100*f.length),state:f.state,
          x:p.x,y:p.y+f.pos.y,z:p.z,heading:f.yaw-bank.heading,roseAt:Number.isFinite(f.roseAt)?f.roseAt:null};
      })};
  }
  if(world.disturbances)world.disturbances.onSplash=(x,z,level,strength)=>{
    if(visible && life.school.habitat.level===level)life.splash(x,z,strength*.4);
  };
  return {start,watch,hide,diagnostics};
}

function createPoolSession({scene,software,world,camera,angler,reduced,sound,canvas,life,display,school}) {
  const {bank}=school.habitat;
  const game=new Angling({world,bank,angler,reduced,school});
  const s=game.state, gear=game.gear, pool=game.pool;
  const stage=sceneAtBank({scene,game,software});
  const overlay=paintWater(canvas,game,camera,software);
  const keys=new Set(), ray=new Vector3(),up=new Vector3(0,1,0);
  const origin=bank.point(0,0);
  const near=camera.near;
  const feeder=school.fish[s.rise]?.pos;
  const riseYaw=feeder?Math.atan2(feeder.x,-feeder.z):0;
  let padX=0,padZ=0,pointer=0,pan=panFor(game.aim),tilt=0,touchStart=null;
  let lastSound=-1;

  function panFor(focus){
    const limit=Math.atan(Math.max(.26,.32*camera.aspect));
    const yaw=Math.atan2(focus.x,-focus.z);
    // Leaning out from a bank can put the rise beyond a phone's edge.
    // Frame both ends of the presentation. Keep that bearing fixed while
    // the trout swims away so a tap still lands where the player aimed.
    if(s.rise>=0 && (s.phase==='aim' || s.phase==='load')){
      const low=Math.max(yaw,riseYaw)-limit, high=Math.min(yaw,riseYaw)+limit;
      return low>high?(yaw+riseYaw)/2:clamp(0,low,high);
    }
    return yaw-clamp(yaw,-limit,limit);
  }

  function applyCamera(){
    camera.position.set(origin.x,bank.eye,origin.z);
    // A vertical phone still needs enough horizontal field to see more
    // than the first trout. Leave some water beyond the fly on each side.
    const wide=clamp(2*Math.atan(.36/camera.aspect)*180/Math.PI,52,86);
    // Frame even the shortest cast above the instructions. Use the same
    // pitch across the whole fan so the point under a finger stays put.
    const stacked=innerWidth<=660 && innerHeight>=innerWidth;
    const margin=stacked?196:innerHeight<=475?102:128;
    const safeEdge=clamp(1-2*margin/innerHeight,.08,.8);
    const nearPitch=Math.atan2(pool.height,pool.near+1)-Math.atan(safeEdge*Math.tan(wide*Math.PI/360));
    const pitch=Math.max(.065,nearPitch,Math.atan2(pool.height,bank.mid-1.9)-.158);
    const lift=s.lift*s.lift*(3-2*s.lift);
    camera.rotation.set(-.246*lift-(pitch+tilt)*(1-lift),-bank.heading-pan*(1-lift),0,'YXZ');
    camera.near=.075;
    camera.fov=wide+(43-wide)*lift;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  function point(x,y,touch=false,start=false){
    if (s.paused) return;
    const u=x/canvas.clientWidth*2-1, v=1-y/canvas.clientHeight*2;
    if (touch && start)touchStart=x;
    if (s.phase==='aim'||s.phase==='load'){
      ray.set(u,v,.5).unproject(camera).sub(camera.position).normalize();
      ray.applyAxisAngle(up,bank.heading);
      const t=pool.height/Math.max(.001,-ray.y);
      game.aimAt(ray.x*t,ray.z*t);
    } else if (['fight','wait','bite'].includes(s.phase)) {
      const dir=touch && touchStart!==null ? (x-touchStart)/55 : u;
      pointer=clamp((Math.abs(dir)<.12?0:dir)*1.85,-1,1);
    }
  }

  function key(code,down) {
    if (!Object.hasOwn(moves,code)) return false;
    if (down && !s.paused) {
      if (!keys.has(code) && ['aim','load'].includes(s.phase)) {
        const [x,z]=moves[code];
        game.aimAt(game.aim.x+x*.21,game.aim.z+z*.21);
      }
      keys.add(code);
    } else keys.delete(code);
    return true;
  }

  function clear() {
    keys.clear();
    padX=padZ=pointer=0;
    touchStart=null;
    game.steer(0);
  }

  function update(seconds) {
    const dt=Math.min(.15,seconds);
    let x=padX,z=padZ;
    for(const code of keys) {
      x+=moves[code][0];z+=moves[code][1];
    }
    if(x || z)game.aimAt(game.aim.x+clamp(x,-1,1)*dt*2.7,game.aim.z+clamp(z,-1,1)*dt*3.8);
    game.steer(x||pointer);
    game.advance(dt);
    // Keep the float in the playable area on narrow screens, and follow
    // runs close to the bank. A still camera while aiming keeps taps exact.
    if(!s.paused) {
      const follow=['fight','wait','bite','release'].includes(s.phase);
      const focus=s.phase==='release'?game.school.fish[s.fishId].pos:follow?gear.float:game.aim;
      const target=panFor(focus);
      const dip=follow?Math.max(0,Math.atan2(pool.height,-focus.z)-Math.atan2(pool.height,bank.mid-1.9)-.016):0;
      const amount=reduced?1:1-Math.exp(-7*dt);
      pan+=(target-pan)*amount;
      tilt+=(dip-tilt)*amount;
    }
    applyCamera();
    const hand=stage.update(camera.aspect);
    display.show(life,angler.light,s,hand);
    for(const e of game.events) {
      if(e.kind==='click'||e.kind==='drag')sound.fishing(e.kind);
      if(e.kind==='cast')sound.fishing('cast');
      if(e.kind==='hook')sound.plink(2);
      if(e.x===undefined)continue;
      const p=bank.point(-e.z,e.x);
      world.disturbances?.add(p.x,p.z,bank.level,e.strength);
      overlay.impact(e);
      if(e.strength>=.25 && game.school.time-lastSound>.17) {
        sound.fishing('splash');
        lastSound=game.school.time;
      }
    }
    game.events.length=0;
    overlay.draw();
  }

  function estimate() {
    const p=['wait','bite','fight'].includes(s.phase)?gear.float:game.aim;
    return pool.depthAt(p.x,p.z,pool.depths);
  }

  function describe(device,tap,touch) {
    const title=lures[angler.lure];
    const metres=estimate();
    const depth=metres<.1?'<0.1 m':metres.toFixed(1)+' m';
    const stage=title+' · '+angler.light+(angler.rain?' · rain':'')+(pool.profile?' · Est. depth '+depth:'');
    const aim=device==='pad'?'Move the stick':device==='remote'?'Use ← →':touch?'Drag on the water':'Point or use the arrows';
    const cast=touch?(tap?'Tap the water or drag and lift to cast.':'Drag on the water and lift to cast.'):
      aim+' to aim. '+(tap?'Tap':device==='remote'?'Release OK':device==='pad'?'Release the button':'Release')+' to cast.';
    const reel=tap?'Tap to reel':'Hold to reel';
    const details=pool.profile?pool.profile.code+' · Survey max '+pool.profile.max.toFixed(1)+' m · Modeled here '+depth:'Local depths simulated';
    switch(s.paused?'paused':s.phase){
      case 'aim':return [stage,s.rise>=0 && s.time<6?'Cast ahead of the rise':'Cast ahead of a trout',cast,'Cast','Change lure'];
      case 'load':return [stage,'Release to cast','Aim just ahead. A splash on top will spook it.','Release','Cancel'];
      case 'cast':return [title,'Line out','Watch where it lands.','Casting…'];
      case 'wait': {
        const following=game.school.fish[s.follower];
        const take=following?.state==='take';
        const lure=angler.lure===1?'spinner':'fly';
        const needsPull=following && (angler.lure===1 || angler.lure===0 && following.sp.sulks && school.time-following.roseAt>=10)
          && game.twitchAge>3.4;
        const hint=(!following && s.feedback) || (take?'Strike when the float dips.':
          s.held && following?'Stop winding and let it take.':
          following && !needsPull?'Let it approach. Watch for the dive.':
          s.time>5 && !following?'Pull toward a rise or retrieve and recast.':'Give the '+lure+' a short pull, then pause.');
        return [title+(s.held?' · retrieving':''),take?'Closing in':following?s.feedback?'Another trout is following':'Following the '+lure:
          s.held?'Reeling in':'Watch the float',hint,s.held?(tap?'Stop':'Reeling'):reel,'Recast'];
      }
      case 'bite':return [title,'Strike now!','The float went under.','Hook'];
      case 'fight':{
        const danger=s.warning==='reeds',easy=s.ease;
        const left=s.counter<0,side=left?'left':'right';
        const turn=touch?'Drag '+side:device==='pad'?'Lean '+side:'Press '+(left?'←':'→');
        const run={jump:'Jump!',shake:'Head shake',run:'Making a run',thrash:'On the surface',sulk:'Diving deep',rest:'Taking a rest',tired:'Ready to land'}[s.run];
        const guide=s.counter?turn+' to turn the fish.':'Watch the bend in the rod.';
        return [(run||'Hooked')+' · '+Math.round(s.distance)+' m out',
          danger?'Pull left!':easy?s.held?'Ease off!':s.counter?'Pull '+side:'Let it run':
          s.feedback?'You turned it!':s.held?'Keep reeling':'Reel in',
          danger && easy && s.held?(tap?'Tap to stop and steer clear of the reeds.':'Let go of the reel and steer clear of the reeds.'):
          danger?'Steer away from the reeds.':easy && s.held?(tap?'Tap to stop reeling.':'Release to protect the line.'):
          s.feedback?'Take in line while it rests.':s.run==='tired'?'Bring it close to shore.':guide,
          s.held?(tap?'Stop':easy?'Release':'Reeling'):easy?'Let it run':reel];
      }
      case 'landed':return [title+' · '+s.length+' cm · '+s.weight.toFixed(2)+' kg',fish[s.kind].name,'Release it or save an illustration.','Release','Save photo'];
      case 'release':return [fish[s.kind].name,'Swimming free','Watch it head for deeper water.','Released'];
      case 'retrieve':return [title,'Winding in','','Reeling'];
      case 'miss':return [title,...misses[s.reason],'Try again'];
      case 'paused':return ['Trout rises','Fishing paused',details+'. '+(tap?'Tap again to stop reeling.':'Let go to give line.'),'Resume',tap?'Switch to hold':'Switch to tap'];
    }
  }

  function diagnostics() {
    return {angler:{...angler},aim:{...game.aim},float:gear.float.toArray(),tip:gear.tip.toArray(),
      strain:gear.strain,profile:pool.profile && {...pool.profile},estimatedDepth:estimate(),cover:pool.cover && {...pool.cover},
      trout:game.school.fish.map(f=>({id:f.id,tag:f.tag,world:bank.point(-f.pos.z,f.pos.x),kind:f.sp.id,length:Math.round(100*f.length),
        state:f.state,x:f.pos.x,y:f.pos.y,z:f.pos.z,heading:f.yaw,screen:overlay.fishScreen(f)})),
      target:overlay.screen(game.aim)};
  }

  return {state:s,lake:pool.lake,applyCamera,update,point,key,describe,diagnostics,
    press:tap=>game.press(tap),release:cancel=>game.release(cancel),secondary:()=>game.secondary(),
    pause(on){clear();game.pause(on);},
    pad(x,z){padX=x;padZ=z;},
    resetPointer(){pointer=0;touchStart=null;},
    dispose(){
      clear();stage.dispose();
      life.putAway();display.hide();
      camera.near=near;
      camera.updateProjectionMatrix();
    },
  };
}
