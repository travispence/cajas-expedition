import {FishSim} from '../../../vendor/river-morning/school.js';
import {clamp,wrapAngle} from '../../motion.js';
import {LakePool} from './habitat.js';

// Walking, paddling and fishing all use the same lake coordinates. The
// simulation itself uses local metres, looking down -Z from a fixed stand.
function localPoint(bank,point) {
  const o=bank.point(0,0),c=Math.cos(bank.heading),s=Math.sin(bank.heading);
  const x=point.x-o.x,z=point.z-o.z;
  return {x:x*c+z*s,z:z*c-x*s};
}

// Re-express the swimmers in the new casting fan without rotating them
// with the camera. Only replace a trout that has left the connected water.
function carryFish(previous,next) {
  const from=previous.habitat.bank,to=next.habitat.bank;
  const offset=localPoint(to,from.point(0,0));
  const delta=to.heading-from.heading, c=Math.cos(delta),s=Math.sin(delta);
  function rotate(p,shift=true){
    const x=p.x*c+p.z*s,z=p.z*c-p.x*s;
    p.x=x+(shift?offset.x:0);
    p.z=z+(shift?offset.z:0);
  }
  next.time=previous.time;
  next.nextRise=previous.nextRise;
  next.nextJump=previous.nextJump;
  next.playerSpeed=previous.playerSpeed;
  for(const f of previous.fish){
    const site=next.fish[f.id],pool=next.habitat;
    site.nextFeed+=next.time;
    const p=localPoint(to,from.point(-f.pos.z,f.pos.x));
    if(!pool.depthAt(p.x,p.z))continue;
    // Keep its lie as well as its position when both are still reachable.
    rotate(f.pos);
    rotate(f.vel,false);
    // A leap stores a launch direction instead of a destination.
    rotate(f.tgt,f.state!=='jump');
    rotate(f.home);
    rotate(f.refugeP);
    f.yaw=wrapAngle(f.yaw+delta);
    if(!pool.clear(f.home.x,f.home.z,.22))f.home=site.home;
    if(f.state!=='jump' && !pool.depthAt(f.tgt.x,f.tgt.z)){
      f.tgt.x=f.home.x;
      f.tgt.z=f.home.z;
    }
    if(!pool.depthAt(f.refugeP.x,f.refugeP.z))f.refugeP.set(f.home.x,f.home.y,f.home.z);
    next.fish[f.id]=f;
  }
}

// Give a patrol along the near shelf a readable, side-on crossing.
// Use an open lane of the sampled grid and avoid the other feeding lies.
function patrol(school) {
  const pool=school.habitat,f=school.fish[1];
  const distance=Math.max(pool.near+1.4,pool.bank.mid-3.75+school.r()*.64);
  const direction=school.r()<.5?1:-1;
  for(const side of [direction,-direction]){
    const x=side*Math.min(distance*(.31+.08*school.r()),2.1),z=-distance;
    const end=-x*.42;
    if(![0,.25,.5,.75,1].every(t=>pool.clear(x+(end-x)*t,z,.25)))continue;
    if(school.fish.some(o=>o!==f && Math.hypot(x-o.pos.x,z-o.pos.z)<1.45))continue;
    const y=-Math.min(.26+school.r()*.23,pool.depthAt(x,z)*.54);
    f.pos.set(x,y,z);
    f.tgt.set(end,y,z-.24);
    f.tgtSpeed=.36+.2*school.r();
    f.yaw=Math.atan2(end-x,-.24);
    return;
  }
}

// One nearby school, regardless of the number of mapped lakes. While
// watching, the grid stays anchored through small steps and head turns.
// At cast time, the exact stand sets the bounds of the playable water.
export class NearbyTrout {
  constructor(world,reduced=false,inView=()=>true) {
    this.world=world;
    this.reduced=reduced;
    this.school=null;
    this.serial=0;
    this.ring=null;
    // While drifting, favour water that will still be in front of the
    // boat when the trout reaches the surface and the angler stops.
    this.visibleFeeder=f=>{
      const {bank,near}=this.school.habitat;
      const p=bank.point(-f.pos.z,f.pos.x);
      const o=this.observer,dx=p.x-o.x,dz=p.z-o.z;
      const c=Math.cos(o.heading),s=Math.sin(o.heading);
      const ahead=dx*s-dz*c;
      return ahead>near+.7+this.school.playerSpeed*1.25 &&
        Math.abs(dx*c+dz*s)<ahead*.41 && inView(p);
    };
  }

  needsBank(observer){
    if(!this.school)return true;
    const bank=this.school.habitat.bank;
    // Refresh the castable area once the kayak coasts to a stop.
    const drift=this.school.playerSpeed<.42;
    return Math.abs(wrapAngle(observer.heading-bank.heading))>.4 ||
      Math.hypot(observer.x-bank.originX,observer.z-bank.originZ)>(drift?.8:3.6);
  }

  settle(bank,angler,{seed=Math.floor(Math.random()*4294967296),watching=true}={}) {
    const old=this.school;
    if(old){
      const last=old.habitat.bank;
      const a=last.point(0,0),b=bank.point(0,0);
      if(last.level===bank.level && Math.hypot(a.x-b.x,a.z-b.z)<.02 &&
          Math.abs(wrapAngle(last.heading-bank.heading))<.001 &&
          Math.abs(bank.eye-last.eye)<.025 && last.mid===bank.mid){
        old.habitat.wind=angler.wind;
        return old;
      }
    }
    const pool=new LakePool(bank,this.world,angler,seed);
    const next=new FishSim(pool,{seed,fightDrain:3.15});
    next.scouting=true;
    next.inView=this.visibleFeeder;
    next.quiet=this.reduced;
    const last=old?.habitat.bank.point(0,0),here=bank.point(0,0);
    if(old && pool.lake && pool.lake===old.habitat.lake &&
       Math.hypot(here.x-last.x,here.z-last.z)<24){
      carryFish(old,next);
    }else this.ring=null;
    if(watching && !next.fish[1].tag)patrol(next);
    for(const f of next.fish)if(!f.tag){
      f.tag=++this.serial;
      f.appearedAt=next.time;
    }
    this.school=next;
    return next;
  }

  watch(dt,observer) {
    const school=this.school;
    if(!school || dt<=0)return;
    const {bank,height}=school.habitat;
    this.observer=observer;
    const p=localPoint(bank,observer);
    school.setPlayer({...p,y:height},dt);
    school.update(dt);
    for(const event of school.outbox){
      if(event.kind==='trail')continue;
      const {x,z}=bank.point(-event.z,event.x);
      if(this.world.sampleWaterLevel(x,z)!==bank.level)continue;
      const power=event.kind==='rise'?.37:Math.min(1,event.strength);
      this.world.disturbances?.add(x,z,bank.level,power);
      this.ring={x,z,at:school.time,power,kind:event.kind,tag:school.fish[event.fishId]?.tag};
    }
    school.outbox.length=0;
    if(this.ring && school.time-this.ring.at>2.45)this.ring=null;
  }

  splash(x,z,strength){
    const p=localPoint(this.school.habitat.bank,{x,z});
    this.school.splash(p.x,p.z,strength);
  }

  // Esc can also be pressed during a bite, a fight or while holding the
  // catch. Return every fish to free swimming and detach the old tackle.
  putAway(){
    const school=this.school;
    school.onBite=school.onLoose=null;
    school.setLure(null);
    for(const f of school.fish){
      if(f.state==='held')school.release(f.id);
      else if(f.state==='hooked')school.unhook(f.id);
    }
    school.scouting=true;
    school.setPlayer(null);
    school.playerSpeed=0;
    this.ring=null;
  }
}

// A moving trout will cover part of a body length while the line unrolls.
// Limit extrapolation at a turn and find a side cast near the shoreline.
export function leadTrout(school,f,flight=0,spinner=false) {
  if(!f || f.sp.bottom || f.spookedUntil>school.time || !(f.calm || f.state==='rise') || f.lureCooldown>0)return null;
  const dt=Math.min(flight,.55/Math.max(.01,Math.hypot(f.vel.x,f.vel.z)));
  const x=f.pos.x+dt*f.vel.x,z=f.pos.z+dt*f.vel.z;
  const lead=spinner?1.04:clamp(.46+f.length*.62,.64,.88);
  for(const turn of [0,.86,-.86,1.57,-1.57]){
    const p=school.habitat.target(x+lead*Math.sin(f.yaw+turn),z+lead*Math.cos(f.yaw+turn));
    // Test the actual landing point after clipping it to connected water.
    // Allow half a 20 cm cell of rounding on a sideways presentation.
    const dx=p.x-x,dz=p.z-z,d=Math.hypot(dx,dz);
    if(d<(spinner?.86:.57) || d>1.1 || dx*Math.sin(f.yaw)+dz*Math.cos(f.yaw)<-.1)continue;
    if(school.fish.some(o=>o!==f && Math.hypot(p.x-o.pos.x,p.z-o.pos.z)<(spinner?.85:.48)))continue;
    return {...p,at:f.roseAt,id:f.id};
  }
  return null;
}

// A rise spotted on the walk takes precedence over the open water mark.
export function leadRise(school) {
  let best=null;
  for(const f of school.fish){
    if(school.time-f.roseAt<=6 && (!best || f.roseAt>best.at))best=leadTrout(school,f)??best;
  }
  return best;
}
