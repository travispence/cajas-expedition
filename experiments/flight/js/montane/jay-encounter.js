import {jayProfile,perchedJay} from './jay.js';

export const jayCard={
  id:'turquoise-jay',name:jayProfile.name,local:jayProfile.local,latin:jayProfile.latin,
  notes:'Look for the pale blue crown above the black mask. Follow the long tail as the jay balances on a branch. A second bird may be partly hidden by leaves.',
};

// A short two-foot hop. The centre of mass follows a ballistic arc between
// unequal footholds. Only the body and tail shift while the toes are planted.
const push=.24, airtime=.405, settle=.33, duration=push+airtime+settle;
function pose(b){
  const {group}=b.model;
  const [start,end]=b.limb.grips;
  const from=b.index?end:start, to=b.index?start:end, direction=b.index?-1:1;
  const t=b.hop, motion={};
  b.mode='perch';
  b.act='look';
  group.position.copy(from);
  if(t!==null){
    if(t<push){
      b.act='push';
      motion.crouch=.78*Math.sin(Math.PI*t/push);
      motion.look=-direction*.31*Math.sin(Math.PI*.5*t/push);
      motion.tip=-.11*motion.crouch;
      motion.roll=-direction*.12*motion.crouch;
      motion.tail=.22*motion.crouch;
    }else if(t<push+airtime){
      b.mode='air';b.act='hop';
      const u=(t-push)/airtime, arc=Math.sin(Math.PI*u);
      group.position.lerp(to,u);
      group.position.y+=.5*9.81*airtime*airtime*u*(1-u);
      motion.tuck=.59*arc;
      motion.roll=-direction*.091*Math.sin(2*Math.PI*u);
      motion.look=-direction*.31*(1-u);
      motion.tip=.09*Math.sin(2*Math.PI*u);
      motion.tail=-.29*arc;
    }else{
      b.act='settle';
      group.position.copy(to);
      const u=(t-push-airtime)/settle;
      motion.crouch=.68*Math.sin(Math.PI*Math.sqrt(u))*(1-u);
      motion.tip=-.09*motion.crouch;
      motion.tail=.29*Math.sin(2*Math.PI*u)*(1-u);
    }
  }
  const {x,y,z}=group.position;
  b.x=x;b.y=y;b.z=z;
  group.rotation.y=-b.heading;
  return motion;
}

// Turn one eye toward an approaching hiker, then go back to scanning the
// canopy. Hold the bearing briefly instead of tracking a moving camera.
function noticeWalker(b,walker,clock,dt,motion){
  if(dt && walker && !walker.flying && b.hop===null){
    const x=walker.x-b.x,z=walker.z-b.z,d=Math.hypot(x,z);
    const range=b===b.flock[0]?8.6:12.5;
    if(d>range+5)b.noticed=false;
    if(!b.noticed && d<range && x*walker.vx+z*walker.vz<-.3*d){
      const angle=b.heading-Math.atan2(x,-z);
      const yaw=Math.atan2(Math.sin(angle),Math.cos(angle));
      if(Math.abs(yaw)<1.75){
        b.noticed=true;
        b.glance={yaw:.79*Math.sin(yaw),pitch:.36*Math.sin(Math.atan2(walker.y-b.y-.13,d)),
          weight:0,until:clock+1.25};
        b.next=Math.max(b.next,clock+1.7);
      }
    }
  }
  const g=b.glance;
  if(!g)return;
  if(!walker || walker.flying || b.hop!==null)g.until=clock;
  const hold=clock<g.until;
  g.weight+=((hold?1:0)-g.weight)*(1-Math.exp(-(hold?13:8)*dt));
  if(!hold && g.weight<.005){b.glance=null;return;}
  if(b.act==='look' && g.weight>.45)b.act='notice';
  motion.glance=g;
}

// Each bird holds one limb including its two grips. A cut, departure or
// disabled habitat releases the pair together, even midway through a hop.
export function createJayEncounter(group,world,software=false){
  const residents=[],models=[];
  let clock=0,host=null;
  function clear(){
    for(const b of residents){
      b.limb.feet.set(0,0,0);
      b.model.group.removeFromParent();
      b.model.group.visible=b.visible=false;
    }
    residents.length=0;
    host=null;
  }
  function arrive(tree){
    clock=0;host=tree;
    tree.limbs.forEach((limb,i)=>{
      const model=models[i]??=perchedJay(limb.radius,software);
      group.add(model.group);
      residents.push({kind:jayCard.id,sp:jayProfile,model,limb,heading:limb.heading,flock:residents,
        index:i,phase:i*2.62,actT:0,fear:0,hop:null,next:i?8.9:4.2});
    });
  }
  function hop(b){
    if(!residents.includes(b) || residents.some(t=>t.hop!==null))return false;
    b.hop=0;
    for(const other of residents)if(other!==b)other.next=Math.max(clock+3,other.next);
    return true;
  }
  function update(dt,camera,height,reduced,pinned,walker){
    const tree=world.jayTree, eye=camera.position;
    if(tree!==host && host)clear();
    if(!tree)return;
    if(!tree.inRange(eye) && !residents.includes(pinned)){
      if(host)clear();
      return;
    }
    if(!host)arrive(tree);
    clock+=dt;
    for(const b of residents){
      if(b.hop!==null){
        b.hop+=dt;
        if(b.hop>=duration){
          b.index=1-b.index;
          b.hop=null;
          b.next=clock+7.6+1.9*Math.sin(clock+b.phase);
        }
      }else if(!reduced && !b.calling && !b.callRequested && clock>=b.next)hop(b);
      const motion=pose(b);
      motion.call=b.callLevel;
      noticeWalker(b,reduced?null:walker,clock,dt,motion);
      const distance=b.model.group.position.distanceTo(eye);
      b.visible=b.model.group.visible=distance<jayProfile.visible;
      if(b.visible)b.limb.feet.copy(b.model.group.position);
      else b.limb.feet.set(0,0,0);
      if(b.visible)b.detail=b.model.update(clock*(reduced ? .38 : 1)+b.phase,distance,camera.fov,height,motion);
    }
  }
  function dispose(){clear();for(const m of models)m.dispose();}
  return {update,residents,clear,dispose,hop};
}
