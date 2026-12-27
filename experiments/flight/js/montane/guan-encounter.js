import {MathUtils,Vector3} from '../../vendor/three.module.js';
import {guanModel,guanProfile} from './guan.js';

export const guanCard={
  id:'andean-guan',name:guanProfile.name,local:guanProfile.local,latin:guanProfile.latin,
  notes:'Look for pale streaks on the neck, a small red throat patch and a long, rounded tail. Watch the feet as the bird leans toward the fruit.',
};
const {smoothstep:smooth}=MathUtils;
const activities={
  look:'resting on a thick fork',alert:'looking down the trail',step:'stepping toward fruit',
  reach:'reaching for a berry',pluck:'picking a berry',swallow:'swallowing fruit',
  back:'stepping back',launch:'pushing off',glide:'gliding across the trail',
  brake:'opening its tail to land',land:'settling on the branch',hide:'resting under cover',turn:'turning on the fork',
};
const meal=5.1,reachTime=1.94,stride=.172;
const launch=.31,air=1.66,settle=.44,pivot=.74,load=.018;
const arch=t=>Math.sin(Math.PI*t);
const smoothArc=(t,start,end)=>arch(smooth(t,start,end));

// The planted foot stays at its position in branch space while the other
// lifts. Draw back over the same two pads once the berry has been swallowed.
function forage(b,p,fork){
  const t=b.timer,phase=Math.min(t,meal-t);
  const a=smooth(phase,.11,.65),c=smooth(phase,.76,1.30);
  const progress=(a+c)*.5*stride;
  p.steps=[.023+progress-a*stride,-.023+progress-c*stride];
  p.lifts=[.031*arch(a),.031*arch(c)];
  p.sway=.012*(arch(a)-arch(c));
  p.roll=-.85*p.sway;
  p.crouch=.18*(arch(a)+arch(c));
  p.reach=smooth(t,1.25,1.90)*(1-smooth(t,2.025,2.48));
  p.crouch+=.28*p.reach;
  p.tail=-.08*(arch(a)+arch(c))+.07*smoothArc(t,2.1,2.71);
  p.gape=smooth(t,1.62,1.87)*(1-.1*smooth(t,1.87,2.02))*(1-smooth(t,2.43,2.65));
  p.swallow=smoothArc(t,2.27,2.99);
  const berry=fork.fruit[b.berry];
  p.target=berry.position.clone();
  p.target.z+=progress;
  if(t>=reachTime){
    berry.visible=false;
    p.foodSize=1-smooth(t,2.46,2.66);
    p.fruitColor=berry.material.color.getHex();
  }
  b.act=t<1.25?'step':t<1.85?'reach':t<2.27?'pluck':t<3?'swallow':t<3.8?'look':'back';
  return progress;
}

function spring(t){
  return load*Math.cos(t*15)*Math.exp(-t*4.2);
}

// A short crossing, with powered strokes off the perch and a braking
// flare on the far side. A turn at each end allows a real return flight.
function crossing(b,p,forks,position){
  const from=forks[b.index],to=forks[1-b.index],home=b.index===1;
  const t=b.timer-(home?pivot:0);
  const f=(t-launch)/air,after=t-launch-air;
  let turn=home?Math.PI:0;
  if(t<0 || after>settle){
    const u=smooth(t<0?t+pivot:after-settle,0,pivot),wave=arch(u);
    turn=Math.PI*(t<0?u:1-u);
    p.tuck=.43*wave;p.spread=.39*wave;p.flap=.56*wave;
    const path=t<0?from:to;
    if(after>settle)b.support=to;
    path.bend(load*(1-wave));
    position.copy(path.at());position.y+=.103*wave;
    b.act='turn';
  }else if(f<0){
    const push=t/launch;
    p.crouch=.82*arch(push);
    p.pitch=-.14*p.crouch;
    p.tail=-.14*p.crouch;
    p.spread=.42*smooth(push,.36,1);
    p.flap=.84*smooth(push,.29,1);
    from.bend(load+.009*p.crouch);
    position.copy(from.at(b.launchAt));b.act='launch';
  }else if(f<1){
    from.bend(spring(t-launch));
    // Keep acceleration continuous at the two grips. Clear the fruit
    // spur before extending the feet again on final approach.
    const u=f-.097*Math.sin(f*2*Math.PI);
    const lift=.44*(1-Math.exp(-8*f))*(1-Math.exp(-10*(1-f)));
    // The branch is still flexed as the toes leave the wood.
    position.copy(b.takeoff).lerp(to.rest,u);
    const exit=home?1-f:f;
    position.addScaledVector(b.across,.19*smooth(exit,0,.16)*(1-smooth(exit,.23,.84)));
    position.y+=lift;
    p.tuck=smooth(f,0,.125)*(1-smooth(f,.77,.97));
    p.spread=(.42+.58*smooth(f,0,.12))*(1-.53*smooth(f,.9,1));
    p.flap=.84*Math.cos(Math.max(0,f-.096)*11*Math.PI)*(1-smooth(f,.21,.41))+
      .106*smoothArc(f,.27,.87)+.83*smooth(f,.76,.94)-1.13*smooth(f,.94,1);
    p.roll=-.095*Math.sin(2*Math.PI*u);
    p.pitch=.13*smoothArc(f,0,.33)-.094*smoothArc(f,.27,.78)+.19*smoothArc(f,.78,1);
    p.tail=-.12*smoothArc(f,.1,.52)+.27*smoothArc(f,.69,1);
    b.act=f<.18?'launch':f<.76?'glide':'brake';
    b.mode='air';
  }else{
    b.support=to;
    const u=Math.min(1,after/settle);
    p.crouch=.86*arch(Math.sqrt(u))*(1-u);
    p.spread=.47*(1-smooth(u,0,.82));
    p.flap=-.30*(1-u);
    p.tail=.22*Math.sin(2*Math.PI*u)*(1-u);
    to.bend(load-spring(after));
    position.copy(to.at());b.act='land';
  }
  b.turn=turn;
  b.frameScale=1+.46*smooth(t,.01,.39)*(1-smooth(after,.04,settle));
}

export function createGuanEncounter(group,world,software=false){
  const residents=[],position=new Vector3();
  let site=null,model=null,clock=0;
  function clear(){
    if(!site)return;
    site.reset();
    model.group.removeFromParent();
    model.group.visible=residents[0].visible=false;
    residents.length=0;site=null;
  }
  function arrive(host){
    clock=0;site=host;
    model??=guanModel(software);
    group.add(model.group);
    residents.push({kind:guanCard.id,sp:guanProfile,model,takeoff:new Vector3(),
      across:new Vector3(Math.cos(site.heading),0,Math.sin(site.heading)),heading:site.heading,mode:'perch',
      act:'look',actT:0,fear:0,index:0,turn:0,timer:0,task:null,launchAt:0,next:4.5,berry:0});
  }
  function remaining(){return site?.forks[0].fruit.filter(f=>f.visible).length??0;}
  function actions(b){
    if(b.task==='fly')return [];
    if(b.index)return [{id:'return',label:'Return to fruit'}];
    const choices=[];
    if(!b.task && remaining())choices.push({id:'feed',label:'Pick a berry'});
    if(b.task!=='feed' || !b.depart)choices.push({id:'glide',label:b.task?'Glide after feeding':'Glide to cover'});
    return choices;
  }
  function start(b,task){
    b.task=task;b.timer=0;b.depart=false;
    if(task==='feed')b.berry=site.forks[0].fruit.findIndex(f=>f.visible);
    if(task==='fly'){
      b.launchAt=b.progress??0;
      const start=site.forks[b.index];
      start.bend(load);b.takeoff.copy(start.at(b.launchAt));
    }
  }
  function trigger(b,id){
    if(!residents.includes(b) || !actions(b).some(a=>a.id===id))return false;
    if(id==='feed')start(b,'feed');
    else if(b.task==='feed')b.depart=true;
    else start(b,'fly');
    return true;
  }
  function update(dt,camera,height,reduced,pinned,observer){
    const host=world.guanSite;
    if(site && host!==site)clear();
    if(!host)return;
    if(!host.inRange(camera.position) && !residents.includes(pinned)){clear();return;}
    if(!site)arrive(host);
    const b=residents[0],{forks}=site,home=forks[0],p={};
    clock+=dt;b.timer+=dt;
    if(b.task==='fly' && b.timer>=launch+air+settle+(b.index?pivot*2:0)){
      b.index=1-b.index;
      b.task=null;b.next=clock+6;b.timer=0;
    }
    if(b.task==='feed' && b.timer>=meal){
      b.task=null;b.next=clock+11;b.timer=0;b.progress=0;
    }
    let distance=Infinity,approaching=false,speed=0;
    if(observer && !observer.flying && pinned!==b && !reduced){
      const x=observer.x-home.rest.x,z=observer.z-home.rest.z;
      distance=Math.hypot(x,z);
      approaching=x*observer.vx+z*observer.vz<-.38*distance;
      if(approaching)speed=Math.hypot(observer.vx,observer.vz);
    }
    if(dt && !b.index && b.task!=='fly'){
      // Give a moving hiker a view of the crossing before the tree passes
      // overhead. Don't start another meal if the walker would arrive first.
      const departure=Math.min(13.6,6.6+speed*1.08);
      const approachTime=(distance-departure)/Math.max(.01,speed);
      if(approaching && distance<departure)b.depart=true;
      if(b.depart && (!b.task || (b.timer>3 && b.timer<3.8)))start(b,'fly');
      else if(!b.task && !b.calling && !b.callRequested && !reduced && clock>=b.next && remaining()>1 &&
        (approaching ? approachTime>3 && approachTime<3.6 : pinned===b || distance<16))start(b,'feed');
    }
    b.mode='perch';b.turn=0;b.frameScale=1;b.support=forks[b.index];
    for(const fork of forks){
      for(const foot of fork.feet)foot.set(0,0,0);
      fork.bend(0);
    }
    if(b.task==='fly')crossing(b,p,forks,position);
    else{
      const fork=forks[b.index];
      b.act=b.index?'hide':distance<14 && approaching?'alert':'look';
      b.progress=b.task==='feed'?forage(b,p,home):0;
      if(!b.task)p.call=b.callLevel;
      p.alert=b.act==='alert'?smooth(14-distance,0,3):0;
      fork.bend(load+(p.reach??0)*.006+.0013*Math.sin(clock*2));
      position.copy(fork.at(b.progress));
    }
    b.pendingAction=b.task==='feed' && b.depart?'Gliding after this berry.':null;
    b.label=activities[b.act];
    model.group.position.copy(position);
    const tilt=b.mode==='perch'?b.support.tilt:0;
    model.group.rotation.set(0,-site.heading,tilt,'YZX');
    if(b.turn)model.group.rotateY(-b.turn);
    b.x=position.x;b.y=position.y;b.z=position.z;
    const d=position.distanceTo(camera.position);
    b.visible=model.group.visible=d<guanProfile.visible;
    if(b.visible){
      b.detail=model.update(clock*(reduced?.36:1),d,camera.fov,height,p);
      if(b.mode==='perch'){
        model.active.legs.forEach((leg,i)=>leg.toes.getWorldPosition(b.support.feet[i]));
      }
    }
  }
  function dispose(){clear();model?.dispose();}
  return {residents,update,trigger,actions,remaining,clear,dispose};
}
