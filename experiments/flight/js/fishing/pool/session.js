import {Vector3} from '../../../vendor/three.module.js';
import {clamp} from '../../motion.js';
import {fish,lures} from '../round.js';
import {conditions,feedingAt} from '../../wilderness/angler.js';
import {fishingBank} from '../bank.js';
import {NearbyTrout} from './shoal.js';
import {troutDisplay} from './trout.js';
import {Angling} from './game.js';
import {sceneAtBank} from './scene.js';
import {paintWater} from './view.js';
import {lineCue} from './feedback.js';
import {holdPitch,holdFov} from './cradle.js';

const moves={
  ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1],
  KeyA:[-1,0],KeyD:[1,0],KeyW:[0,-1],KeyS:[0,1],
};
const misses={
  bank:['Hit the bank','Shorten the cast or aim for open water.'],
  slack:['It shook free','Reel when the rod straightens.'],
  snap:['Line snapped','Stop reeling when the line turns red.'],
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
export function createTroutWater({scene,renderer,software,world,camera,reduced,sound,sky}) {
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
      if(visible)life.school.feedingQuiet=feedingAt(a,life.school.habitat.lake,life.school.time)==='quiet';
      checkIn=.28;
    }
    if(!visible)return;
    life.watch(dt,observer);
    display.show(life,light);
  }
  function start({bank,angler,canvas}){
    hide();
    const school=life.settle(castingStand(world,bank),angler,{watching:false});
    return createPoolSession({scene,renderer,software,world,camera,reduced,sound,canvas,angler,life,display,school,sky});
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

// Keep the view stable from one side of the lake to the other, so
// dragging a finger places the fly where the water was touched.
export function rodFraming(pool,width,height,aspect,reduced,cast) {
  const stacked=width<=560 || (width<=720 && height>=width);
  const margin=stacked?204:height<=475?110:135;
  const safeEdge=clamp(1-2*margin/height,.08,.8);
  const near=Math.atan2(pool.height,pool.near+1);
  const level=Math.max(.065,Math.atan2(pool.height,pool.bank.mid-1.9)-.158);
  // A normal full cast peaks around 21 degrees above the horizon.
  // Without the automatic tilt, reserve that headroom plus a little
  // clearance and still keep the closest mark above the buttons.
  const overhead=24*Math.PI/180;
  // Short screens need enough sky and water in the same frame even
  // with the follow camera. A high spinner spans about 40 degrees.
  const fixed=reduced ? Math.max(level+overhead,(near+overhead)/(1+safeEdge)) : .7/(.92+safeEdge);
  // A fish beside the bank can cross the rod in less than a second.
  // Leave 45° horizontally for both ends of a close turn, without
  // zooming out mid-fight or shifting the point under a fingertip.
  const half=clamp(Math.max(fixed,Math.atan(.41/aspect)),26*Math.PI/180,45*Math.PI/180);
  const below=Math.atan(safeEdge*Math.tan(half));
  let pitch=Math.max(level,near-below);
  // The normal stroke tops out at 31.5°. Only an explicit lift by the
  // player can shift the reduced-motion view above its resting position.
  if(reduced && cast?.loft>32){
    const lift=(cast.loft-32)*Math.PI/180;
    pitch=Math.max(pitch-lift,Math.atan2(pool.height,-cast.z)-below);
  }
  return {wide:half*360/Math.PI,pitch,below};
}

// Keep the fish in the central 87% of the view. Pan only when the
// cane is about to leave the frame, and yield to the fish if both
// cannot fit. The rig and the physical line stay in lake coordinates.
export function followRod(pan,rest,fish,tip,view,dt) {
  const bearing=Math.atan2(fish.x,-fish.z),end=Math.atan2(tip.x,-tip.z);
  const fishRoom=Math.atan(.87*view),rodRoom=Math.atan(.69*view);
  const target=clamp(clamp(rest,end-rodRoom,end+rodRoom),bearing-fishRoom,bearing+fishRoom);
  return pan+clamp((target-pan)*(1-Math.exp(-14*dt)),-1.95*dt,1.95*dt);
}

function createPoolSession({scene,renderer,software,world,camera,angler,reduced,sound,canvas,life,display,school,sky}) {
  const {bank}=school.habitat;
  const game=new Angling({world,bank,angler,reduced,school});
  const s=game.state, gear=game.gear, pool=game.pool;
  const stage=sceneAtBank({scene,game,renderer,camera,software});
  const overlay=paintWater(canvas,game,camera,software,stage.paintRod);
  const keys=new Set(), ray=new Vector3(),up=new Vector3(0,1,0);
  const origin=bank.point(0,0);
  const near=camera.near;
  let padX=0,padZ=0,pointer=0,pan=panFor(game.aim),tilt=0,touchStart=null;
  let lastSound=-1,castStart=null,levelPitch=0,belowAim=0;

  function panFor(focus){
    const limit=Math.atan(Math.max(.26,.32*camera.aspect));
    const yaw=Math.atan2(focus.x,-focus.z);
    // Leaning out from a bank can put the rise beyond a phone's edge.
    // Frame both ends of the presentation. Keep that bearing fixed while
    // the trout swims away so a tap still lands where the player aimed.
    if(s.targetId>=0 && (s.phase==='aim' || s.phase==='load')){
      const feeder=school.fish[s.targetId].pos;
      const riseYaw=Math.atan2(feeder.x,-feeder.z);
      const low=Math.max(yaw,riseYaw)-limit, high=Math.min(yaw,riseYaw)+limit;
      return low>high?(yaw+riseYaw)/2:clamp(0,low,high);
    }
    return yaw-clamp(yaw,-limit,limit);
  }

  function applyCamera(){
    camera.position.set(origin.x,bank.eye,origin.z);
    const cast=s.phase==='load'||s.phase==='cast'?s.cast:null;
    const {wide,pitch,below}=rodFraming(pool,innerWidth,innerHeight,camera.aspect,reduced,cast);
    levelPitch=pitch;
    belowAim=below;
    const lift=s.lift*s.lift*(3-2*s.lift);
    camera.rotation.set(-holdPitch*lift-(pitch+tilt)*(1-lift),-bank.heading-pan*(1-lift),0,'YXZ');
    camera.near=.075;
    camera.fov=wide+(holdFov(camera.aspect)-wide)*lift;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  function point(x,y,touch=false,start=false){
    if (s.paused) return;
    const u=x/canvas.clientWidth*2-1, v=1-y/canvas.clientHeight*2;
    if (touch && start)touchStart=x;
    if (s.phase==='aim'||s.phase==='load'){
      if(start){
        castStart={x,y};
        // The image seen through the surface is displaced relative to
        // the trout. Pick what the angler can see, then lead its path.
        const mark=overlay.screen(game.aim);
        if(s.targetId>=0 && Math.hypot(x-mark.x,y-mark.y)<8)return;
        let next=null,best=touch?24:16;
        for(const f of school.fish){
          const q=overlay.fishScreen(f);
          const dist=Math.hypot(x-q.x,y-q.y);
          if(dist<best){best=dist;next=f;}
        }
        if(next && game.targetTrout(next))return;
      }else if(castStart){
        if(!castStart.dragging && Math.hypot(x-castStart.x,y-castStart.y)<(touch?7:3))return;
        castStart.dragging=true;
      }else if(s.targetId>=0)return;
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
      if (!keys.has(code) && s.phase==='aim') {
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
    touchStart=castStart=null;
    game.steer(0);
  }

  function update(seconds,rodKey,tap) {
    const dt=Math.min(.15,seconds);
    game.weather(sky());
    let x=padX,z=padZ;
    for(const code of keys) {
      x+=moves[code][0];z+=moves[code][1];
    }
    x=clamp(x,-1,1);z=clamp(z,-1,1);
    if(x || z){
      if(s.phase==='load')game.adjustCast(x,z,dt);
      else if(s.phase==='aim'){
        // Cover distant water at a steady angular rate, with fine
        // adjustments near shore even when using digital keys.
        const aim=s.limit??game.aim;
        const scale=clamp(-aim.z*.14,1,4.2);
        game.aimAt(aim.x+x*dt*2.7*scale,aim.z+z*dt*3.8*scale);
      }
    }
    game.steer(['fight','wait','bite'].includes(s.phase)?x||pointer:0);
    const releasing=s.phase==='release';
    game.advance(dt);
    // Keep the float in the playable area on narrow screens, and follow
    // runs close to the bank. A still camera while aiming keeps taps exact.
    // Aiming by hand uses rays through the same view for the entire
    // drag. Recentring after leaving a tracked fish moves the lake under
    // a stationary fingertip, especially at the edges of a phone.
    if(!s.paused && !castStart) {
      const follow=['fight','wait','bite','release'].includes(s.phase);
      const aiming=s.phase==='load' || s.phase==='cast';
      const focus=s.phase==='release'?game.school.fish[s.fishId].pos:follow?gear.float:aiming?s.cast:game.aim;
      // Ease back to the casting view as the released trout swims
      // away. The next mark can be on the other side of a phone.
      const returning=s.phase==='release' && s.time>.72;
      const target=returning?0:panFor(focus);
      let dip=follow && !returning?Math.max(0,Math.atan2(pool.height,-focus.z)-Math.atan2(pool.height,bank.mid-1.9)-.016):0;
      if(aiming && !reduced && !s.cast.placed){
        // Frame the angular high point of this particular trajectory.
        // Ease back down during descent so the fly lands on screen.
        let high=0;
        for(const v of game.shot.path){
          const ahead=v.x*Math.sin(pan)-v.z*Math.cos(pan);
          high=Math.max(high,Math.atan2(v.y-pool.height,Math.max(.1,ahead)));
        }
        const half=camera.fov*Math.PI/360;
        const room=belowAim+levelPitch-Math.atan2(pool.height,Math.max(1,-focus.z));
        const rise=clamp(levelPitch+high-half*.76,0,Math.max(0,Math.min(.55,room)));
        const settle=s.phase==='cast'?clamp((s.cast.flight-s.time)/.86,0,1):s.cast.draw;
        dip=-rise*settle;
      }
      const amount=reduced || releasing && s.phase==='aim'?1:1-Math.exp(-(aiming?10:7)*dt);
      // The still camera follows only the fish in reduced motion.
      if(s.phase==='fight' && !reduced)
        pan=followRod(pan,target,focus,gear.tip,camera.aspect*Math.tan(camera.fov*Math.PI/360),dt);
      else pan+=(target-pan)*amount;
      tilt+=(dip-tilt)*amount;
    }
    applyCamera();
    const hand=stage.update(camera.aspect,pan);
    display.show(life,angler.light,s,hand);
    for(const e of game.events) {
      if(['click','drag','turn','cast','draw','nibble'].includes(e.kind))sound.fishing(e.kind,e.force);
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
    overlay.draw(rodKey,tap);
  }

  function estimate() {
    const p=['wait','bite','fight'].includes(s.phase)?gear.float:s.cast??s.limit??game.aim;
    return pool.depthAt(p.x,p.z,pool.depths);
  }

  function describe(device,tap,touch,key) {
    const title=lures[angler.lure];
    const metres=estimate();
    const depth=metres<.1?'<0.1 m':metres.toFixed(1)+' m';
    const pad=device==='pad', remote=device==='remote';
    const reel=tap?'Tap to reel':'Hold to reel';
    const selected=school.fish[s.targetId];
    const size=selected?fish[selected.sp.id].name+' · ≈'+Math.round(selected.length*100)+' cm':'';
    const activity={quiet:'Quiet water',slow:'Slow bites',steady:'Steady bites',feeding:'Feeding now'}[s.activity];
    const stage=[title,angler.light,pool.profile && 'Est. depth '+depth].filter(Boolean).join(' · ');
    const range=s.cast && s.cast.range.toFixed(1)+' m';
    const wind=Math.hypot(angler.crosswind,angler.tailwind);
    const direction=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(Math.atan2(angler.crosswind,angler.tailwind)*4/Math.PI)+8)%8];
    const breeze=wind<.5?'Calm':direction+' '+Math.round(wind)+' m/s';
    const details=pool.profile?pool.profile.code+' · Survey max '+pool.profile.max.toFixed(1)+' m · Modeled here '+depth:'Local depths simulated';
    switch(s.paused?'paused':s.phase){
      case 'aim':{
        const aim=pad?'Left stick':remote?'← →':'Arrows';
        const cast=touch?'Tap the water to cast or hold Cast for distance.':
          aim+' to aim. Tap '+key+' to cast or hold for distance.';
        const hint=s.feedback && angler.lure===3 && school.fish.some(f=>f.sp.bottom)?
          'Try the rocky shallows for preñadilla.':s.feedback || cast;
        return [stage,size||activity,s.limit?'At the limit for this lure. Aim closer or change lures.':hint,'Cast','Lure'];
      }
      case 'load':{
        const a=s.cast;
        const info=[title,range,!a.placed && Math.round(a.loft)+'°',breeze].filter(Boolean).join(' · ');
        const adjust=touch?'Slide to change the direction and arc.':remote?'← → to aim.':(pad?'Left stick':'Arrows')+' to aim. Up and down change the arc.';
        const tip=a.blocked?'Aim clear of land or cancel and cast shorter.':
          a.quality==='limited'?'At the limit for this lure. The ring shows where it will land.':
          a.placed?'Drag to move the mark.':a.quality==='soft'?'In the gold. Release for a soft landing.':
          a.quality==='power'?adjust:'Release in gold for a soft cast. Hold longer for range.';
        return [info,a.blocked?'Bank in the way':touch?'Lift to cast':'Release '+key+' to cast',tip,'Release','Cancel'];
      }
      case 'cast':return [[title,breeze,range].join(' · '),s.cast.quality==='soft'?'Soft cast':'Line out',
        s.cast.blocked?'Heading for the bank.':'Watch for the splash.','Casting…'];
      case 'wait': {
        const f=school.fish[s.follower],take=f?.state==='take';
        const hook=touch?'Hold Hook when the float dives.':'Press '+key+' when the float dives.';
        const pull=touch?'Tap for a short pull.':'Tap '+key+' for a short pull.';
        const info=[title,activity,s.distance.toFixed(1)+' m out'].join(' · ');
        const quiet=s.activity==='quiet';
        const nymph={sinking:'Nymph sinking',bottom:'Nymph near bottom',suspended:'Nymph suspended'}[s.nymph];
        const rest=quiet?(angler.squall?'They’ll feed again when the storm clears.':'Leave the line out or try again later.'):
          game.suggestPull() && !f?pull+' It can also drift.':
          touch && tap?'Tap Hook when the float dives.':hook;
        const hint=s.feedback || (s.held && f?tap?'Tap again to stop winding.':'Stop winding and let it take.':rest);
        return [info,take?'Get ready':s.held?'Reeling in':quiet?'No bites right now':
          f?'A fish is following':nymph || 'Watch the float',hint,
          s.held?(tap?'Stop':'Reeling'):'Short pull','Retrieve'];
      }
      case 'bite':return [s.level+' · '+fish[school.fish[s.fishId].sp.id].name,'Strike now!',
        touch?(tap?'Tap the water or Hook.':'Hold Hook to start reeling.'):(tap?'Tap ':'Hold ')+key+' to set the hook.','Hook'];
      case 'fight':{
        const {side,urgent}=lineCue(s,key,tap);
        const way=side<0?'left':'right',danger=s.warning==='reeds';
        const steer=touch?'Drag '+way:pad?'Left stick '+way:remote?'Press '+way:'Hold '+(side<0?'Left':'Right')+' arrow';
        const run={jump:'Jumping',shake:'Head shake',run:'Running',thrash:'Rolling',sulk:'Diving deep',rest:'Resting',tired:'Tired'}[s.run];
        const stop=touch?(tap?'Tap Stop.':'Lift your thumb.'):tap?'Tap '+key+' to stop.':'Release '+key+'.';
        const wind=(tap?'Tap ':'Hold ')+(touch?'Reel':key+' to reel')+(s.recovery>0?' while it rests.':'.');
        const prompt=urgent?stop:!s.ease && !s.held?wind:'';
        const direction=side?steer+(danger?' to clear the reeds.':prompt?'.':' to turn the fish.'):'';
        const hint=[prompt,direction].filter(Boolean).join(' ') ||
          (s.ease?'Let the fish run until the line eases.':s.recovery>0?'Keep reeling while the fish rests.':
            'Ease off when the line turns red.');
        const name=fish[school.fish[s.fishId].sp.id].name;
        const status=danger?'Near reeds':s.feedback?name:run||'Hooked';
        return [[s.level,status,s.distance.toFixed(1)+' m out'].join(' · '),
          s.feedback||name,hint,
          s.held?(tap?'Stop':urgent?'Let go':game.power<.68 && pad?'Light reel':'Reeling'):s.ease?'Wait':touch?'Reel':reel];
      }
      case 'landed':return [s.level+' · '+title+' · '+s.length+' cm · '+(s.kind==='catfish'?Math.round(s.weight*1000)+' g':s.weight.toFixed(2)+' kg'),fish[s.kind].name,
        s.kind==='catfish'?'Native climbing catfish. Release it gently.':'','Release','Save photo'];
      case 'release':return [fish[s.kind].name,'Swimming free','Watch it head for deeper water.','Released'];
      case 'retrieve':return [title,'Winding in','','Reeling'];
      case 'miss':return [title,...misses[s.reason],'Try again'];
      case 'paused':return ['Trout rises','Fishing paused',details+'. '+activity+' · '+breeze,'Resume',tap?'Switch to hold':'Switch to tap'];
    }
  }

  function diagnostics() {
    return {angler:{...angler},aim:{...game.aim},float:gear.float.toArray(),tip:gear.tip.toArray(),
      strain:gear.strain,profile:pool.profile && {...pool.profile},estimatedDepth:estimate(),cover:pool.cover && {...pool.cover},
      trout:game.school.fish.map(f=>({id:f.id,tag:f.tag,world:bank.point(-f.pos.z,f.pos.x),kind:f.sp.id,length:Math.round(100*f.length),
        state:f.state,x:f.pos.x,y:f.pos.y,z:f.pos.z,heading:f.yaw,screen:overlay.fishScreen(f)})),
      target:overlay.screen(s.phase==='aim' && s.limit || game.aim),landing:s.cast && overlay.screen(s.cast)};
  }

  return {state:s,lake:pool.lake,applyCamera,update,point,key,describe,diagnostics,
    press:(tap,placed)=>game.press(tap,placed),release:cancel=>game.release(cancel),secondary:()=>game.secondary(),
    pause(on){clear();game.pause(on);},
    draw(dx,dy){game.adjustCast(dx/165,dy/165,1);},
    pad(x,z){padX=x;padZ=z;},
    reelPower:value=>game.reelPower(value),
    resetPointer(){pointer=0;touchStart=castStart=null;},
    dispose(){
      clear();stage.dispose();
      life.putAway();display.hide();
      camera.near=near;
      camera.updateProjectionMatrix();
    },
  };
}
