import * as T from '../vendor/three.module.js';
import {makeButterflies,patterns} from './butterflies.js';
import {butterflyHabitat} from './free-encounters.js';
import {sheltered,sip} from './habitat-cycle.js';
import {flowerSigns} from './close-up/field.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const smooth=t=>T.MathUtils.smoothstep(t,0,1);

// A single close visitor uses the same colours as the hand encounter.
// It belongs to a plant, not to the hiker or to the camera.
export function flowerVisitor(scene,world){
  const root=new T.Group();
  root.name='Flower visitors';
  root.visible=false;
  scene.add(root);
  const from=new T.Vector3(),tip=new T.Vector3(),rest=new T.Vector3(),centre=new T.Vector3();
  let rig,signs,site,pattern,action,age=0,t=0,refresh=0,target=0,visited=false;
  let yaw=0,radius=0;
  let carrier={},resting=0;
  function land(s){
    site=s;
    if(!s)return;
    if(!rig){
      [rig]=makeButterflies(1);
      root.add(rig.group);
      signs=flowerSigns(root,rig.group);
      signs.carrier.position.set(0,-.005,-.018);
    }
    pattern=butterflyHabitat(world,s.x,s.z);
    carrier={};
    age=0;
    visited=false;
    target=0;
    resting=0;
    from.copy(world.wildFlora.flowers(s)[0]);
    from.x+=.16;from.y+=.18;from.z+=.13;
  }
  function frame(eye,dt,{enabled,reduced,focus}){
    root.visible=false;
    if(!enabled || !world.wildFlora){site=null;refresh=0;return;}
    refresh-=dt;
    if(focus){
      if(!site || distance(site,focus)>.01)land(focus);
    }else if(refresh<=0) {
      refresh=.85;
      if(!site || distance(site,eye)>10 || world.plantCuts.cutAt(site))land(world.wildFlora.flowerNear(eye,8));
    }
    if(!site || world.plantCuts.cutAt(site) || Math.abs(eye.y-site.y)>7 || distance(eye,site)>14)return;
    root.visible=true;
    t+=dt*(reduced?.35:1);
    const memory=world.habitats.site('flowers',site);
    const tips=world.wildFlora.flowers(site);
    centre.copy(tips[0]).add(tips[1]).add(tips[2]).multiplyScalar(1/3);
    radius=0;
    for(const [i,{bloom,nectar}] of signs.marks.entries()){
      bloom.position.copy(tips[i]);
      nectar.position.copy(tips[i]);nectar.position.y+=.004;
      radius=Math.max(radius,centre.distanceTo(tips[i]));
    }
    const sleep=sheltered(world.livingSky);
    resting=T.MathUtils.clamp(resting+(sleep?dt:-dt),0,1);
    if(!sleep && !resting)age+=dt*(reduced?.64:1);
    if(age>5){
      from.copy(tip);
      age-=5;
      const a=(target+1)%3,b=(target+2)%3;
      target=memory.nectar[a]>=memory.nectar[b]?a:b;
      visited=false;
    }
    tip.copy(tips[target]);
    const flight=smooth(age/2.5), arch=Math.sin(flight*Math.PI);
    const pos=rig.group.position;
    pos.lerpVectors(from,tip,flight);
    pos.y+=.013+arch*(.12+.04*Math.cos(t*3));
    pos.x+=arch*(.10+.04*Math.sin(t*4));
    pos.z+=arch*.08+.014;
    const shelter=smooth(resting);
    rest.copy(tips[0]);
    rest.y-=Math.min(.16,(rest.y-site.y)*.32);
    rest.z+=.05;
    pos.lerp(rest,shelter);
    const settle=Math.max(smooth((age-2.2)/.45),shelter);
    yaw=T.MathUtils.damp(yaw,Math.sin((target+flight)*1.7)*.65,5,dt);
    rig.group.rotation.set(.12+.26*arch,yaw,.19*arch,'YXZ');
    const wing=T.MathUtils.lerp(.42+.9*Math.sin(t*22),.7+.32*Math.sin(t*3.4)+.41*shelter,settle);
    rig.fold(wing,pattern,!!focus || eye.distanceToSquared(pos)<4);
    if(!visited && age>=2.8 && !sleep && !resting && dt>0){
      visited=sip(memory,target,carrier);
    }
    signs.update(memory,carrier.from!=null);
    action=sleep?'shelter':visited?'sip':age<2.5?'flutter':'settle';
  }
  return {frame,get site(){return root.visible?site:null;},get target(){return target;},
    get centre(){return centre;},get radius(){return radius;},get position(){return rig?.group.position;},get action(){return action;},
    get name(){return patterns[pattern]?.name;},
  };
}
