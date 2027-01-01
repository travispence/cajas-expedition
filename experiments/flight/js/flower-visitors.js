import * as T from '../vendor/three.module.js';
import {makeButterflies,patterns} from './butterflies.js';
import {butterflyHabitat} from './free-encounters.js';
import {sheltered,sip} from './habitat-cycle.js';
import {flowerSigns} from './close-up/field.js';
import {montaneNectar} from './montane/plants.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const smooth=t=>T.MathUtils.smoothstep(t,0,1);

const up=new T.Vector3(0,1,0);
const bellScale=.52,bellPitch=.018;

// Five pollen-bearing filaments inside the hanging bell. Choose the rear
// one pointing out of the plant. Both hind feet rest on its end, either
// side of the centre. Fore and middle feet each have their own support.
function bellGrip(entry,site){
  const {anthers,cap,mouth,axis}=entry;
  const outward=mouth.clone().sub(site).setY(0).normalize();
  const ends=anthers.map(p=>p.clone().sub(cap).applyAxisAngle(up,site.turn));
  let best=-Infinity,back;
  for(const d of ends){
    const score=d.dot(outward);
    if(score>best){best=score;back=d;}
  }
  const view=new T.Quaternion().setFromUnitVectors(up,axis);
  const local=back.clone().applyQuaternion(view.clone().invert());
  entry.yaw=Math.atan2(local.x,local.z);
  const tilt=new T.Quaternion().setFromEuler(new T.Euler(bellPitch,entry.yaw,0,'YXZ'));
  const insect=view.multiply(tilt).multiply(new T.Quaternion().setFromAxisAngle(up,Math.PI*.5));
  const sideways=new T.Vector3(0,0,1).applyQuaternion(insect).projectOnPlane(back).normalize();
  const origin=cap.clone().applyAxisAngle(up,site.turn).addScaledVector(
    mouth.clone().sub(site),-1/site.scale);
  // Keep the two gameplay cues on a real support while the opening
  // remains free for the probe. Their positions have no taxonomic role.
  entry.mark=anthers[0].clone().applyAxisAngle(up,site.turn).multiplyScalar(site.scale).add(site);
  const inverse=insect.invert();
  function anchor(d,side=0){
    return d.clone().add(origin).addScaledVector(sideways,side*.00058)
      .applyQuaternion(inverse).multiplyScalar(1000/bellScale)
      .add(new T.Vector3(20.4,-15.7,0)).toArray();
  }
  const separate=ends.filter(d=>d!==back).map(d=>anchor(d));
  entry.pads=[-1,1].flatMap(s=>[anchor(back,s),
    ...separate.filter(p=>p[2]*s>0).sort((a,b)=>a[0]-b[0])]);
}

// The same six open flowers are in the walking and optical iris bakes.
// Upper, separated attachment frames on seeds 5150 and 8943. Regenerate
// with Taller lab/naturalist/small/iris.mjs after changing either plant.
// Each row gives the tepal base (0.1 mm), axis and outward petal (1e-4).
const iris=[
  [[151,4689,-422,1592,8231,5451,1593,-5664,8086],[-580,4055,47,3059,9521,67,9521,-3058,-86],[108,3555,-304,783,8421,5335,628,-5383,8404]],
  [[-765,4863,179,-247,8398,5424,2021,-5271,8254],[-8,4210,-240,1980,8726,-4465,3942,-4880,-7788],[-135,3190,-141,-5269,8424,-1124,-8345,-5379,-1192]],
];
// Height residuals in hundredths of a body mm, rear to fore. These
// are for the exposed face of the petal, not the gap to its underside.
// Recompute with Taller lab/naturalist/small/pollinators/feet.mjs.
const irisFit=[
  [[-2,-11,22,-5,-40,9],[-26,-30,-19,-25,-22,-19],[85,-31,14,77,-11,34]],
  [[-17,28,34,-18,9,33],[31,19,6,27,24,-41],[-51,45,-28,-51,38,-20]],
];
function irisOpenings(site,world){
  const {form,x,z,turn,scale}=site;
  if(!iris[form.variant]||form.seed!==[5150,8943][form.variant])return;
  const tilt=new T.Quaternion();
  if(form.side<.65){
    // Match the ground-normal rotation used by the low growing forms.
    const ground=(x,z)=>Math.max(world.sampleBase(x,z),world.togllacocha?.heightAt(x,z)??-Infinity);
    const n=new T.Vector3(ground(x-.1,z)-ground(x+.1,z),.2,ground(x,z-.1)-ground(x,z+.1));
    tilt.setFromUnitVectors(up,n.normalize());
  }
  const list=iris[form.variant].map((row,i)=>{
    const axis=new T.Vector3().fromArray(row,3).normalize().applyAxisAngle(up,turn).applyQuaternion(tilt);
    const mouth=new T.Vector3().fromArray(row).multiplyScalar(scale*.0001)
      .applyAxisAngle(up,turn).applyQuaternion(tilt).add(site).addScaledVector(axis,.00165*scale);
    const outward=new T.Vector3().fromArray(row,6).applyAxisAngle(up,turn).applyQuaternion(tilt)
      .applyQuaternion(new T.Quaternion().setFromUnitVectors(axis,up));
    return {mouth,axis,yaw:Math.atan2(outward.x,outward.z),pads:irisFit[form.variant][i]};
  });
  return ()=>list;
}

// Map the three remembered bloom slots to the exact bell or tube this
// seed generated. A default coloured vertex can be on the closed hood.
// Compute model-to-world transforms once, on arrival at the plant.
function mouths(site,world){
  if(site.form.id==='orthrosanthus-fan')return irisOpenings(site,world);
  const list=montaneNectar(site.form.id,site.form.variant,true);
  if(!list.length)return;
  for(const {mouth,axis} of list){
    mouth.multiplyScalar(site.scale).applyAxisAngle(up,site.turn).add(site);
    axis.applyAxisAngle(up,site.turn);
  }
  const last=new T.Vector3(NaN,0,0),chosen=[];
  return hints=>{
    if(last.equals(hints[0]))return chosen;
    last.copy(hints[0]);chosen.length=0;
    for(const h of hints){
      let best,d=Infinity;
      for(const entry of list){
        const distance=entry.mouth.distanceToSquared(h);
        if(distance<d&&!chosen.includes(entry)){best=entry;d=distance;}
      }
      if(best.anthers&&!best.pads)bellGrip(best,site);
      chosen.push(best);
    }
    return chosen;
  };
}

// A single close visitor uses the same colours as the hand encounter.
// It belongs to a plant, not to the hiker or to the camera.
export function flowerVisitor(scene,world){
  const root=new T.Group();
  root.name='Flower visitors';
  root.visible=false;
  scene.add(root);
  const from=new T.Vector3(),tip=new T.Vector3(),rest=new T.Vector3(),centre=new T.Vector3();
  let rig,signs,site,pattern,action,age=0,t=0,refresh=0,target=0,visited=false;
  let yaw=0,oldYaw=0,radius=0,match;
  const axis=new T.Vector3(),priorAxis=new T.Vector3(),frameRotation=new T.Quaternion(),reach=new T.Vector3();
  const flowerPose={};
  let carrier={},resting=0;
  function land(s,reduced){
    site=s;
    if(!s)return;
    if(!rig){
      [rig]=makeButterflies(1,world.wingLight);
      root.add(rig.group);
      signs=flowerSigns(root,rig.group,true);
      signs.carrier.position.set(0,-.0043,-.0213);
    }
    pattern=butterflyHabitat(world,s.x,s.z);
    match=s.form&&mouths(s,world);
    // A bell is only a few centimetres across. Reserve the larger
    // challenge display size for open wildflower patches.
    rig.group.scale.setScalar(match?(s.form.id==='vallea'?bellScale:s.form.id==='salvia'?.32:.74)*s.scale:1);
    carrier={};
    age=0;
    visited=false;
    target=0;
    resting=0;
    const hints=world.wildFlora.flowers(s),start=match?.(hints)[0];
    priorAxis.copy(start?.axis??up);
    oldYaw=yaw=start?.yaw??0;
    from.copy(start?.mouth??hints[0]);
    const range=reduced?.29:.70;
    from.addScaledVector(start?.axis??up,.18*range);
    from.x+=.16*range;from.z+=.13*range;
  }
  function frame(eye,dt,{enabled,reduced,focus}){
    root.visible=false;
    if(!enabled || !world.wildFlora){
      world.wildFlora?.gripVisitor?.(null,dt);
      site=null;refresh=0;return;
    }
    refresh-=dt;
    if(focus){
      if(!site || distance(site,focus)>.01)land(focus,reduced);
    }else if(refresh<=0) {
      refresh=.85;
      if(!site || distance(site,eye)>10 || world.plantCuts.cutAt(site))land(world.wildFlora.flowerNear(eye,8),reduced);
    }
    if(!site || world.plantCuts.cutAt(site) || Math.abs(eye.y-site.y)>7 || distance(eye,site)>14){
      world.wildFlora.gripVisitor?.(null,dt);return;
    }
    root.visible=true;
    t+=dt*(reduced?.35:1);
    const memory=world.habitats.site('flowers',site);
    const tips=world.wildFlora.flowers(site),contacts=match?.(tips);
    if(contacts)for(let i=0;i<3;i++)tips[i]=contacts[i].mouth;
    centre.copy(tips[0]).add(tips[1]).add(tips[2]).multiplyScalar(1/3);
    radius=0;
    for(const [i,{bloom,nectar}] of signs.marks.entries()){
      const mark=contacts?.[i].mark;
      bloom.position.copy(mark??tips[i]);
      nectar.position.copy(mark??tips[i]).addScaledVector(contacts?.[i].axis??up,mark?.00009:.00078);
      radius=Math.max(radius,centre.distanceTo(tips[i]));
    }
    const sleep=sheltered(world.livingSky);
    world.wildFlora.gripVisitor?.(sleep?null:site,dt);
    resting=T.MathUtils.clamp(resting+(sleep?dt:-dt),0,1);
    if(!sleep && !resting)age+=dt*(reduced?.64:1);
    if(age>5){
      from.copy(tip);
      priorAxis.copy(axis);
      oldYaw=yaw;
      age-=5;
      const a=(target+1)%3,b=(target+2)%3;
      target=memory.nectar[a]>=memory.nectar[b]?a:b;
      visited=false;
    }
    tip.copy(tips[target]);
    // Reduced motion uses a shorter settling arc over the same three
    // blossoms. Keep travel duration and the fixed lens unchanged.
    const flight=smooth(age/(contacts?.[target].pads?2.35:2.5)),arch=flight===1?0:Math.sin(flight*Math.PI)*(reduced?.29:.67);
    const pos=rig.group.position;
    pos.lerpVectors(from,tip,flight);
    axis.lerpVectors(priorAxis,contacts?.[target].axis??up,flight).normalize();
    pos.addScaledVector(axis,.013+arch*(.12+.04*Math.cos(t*3)));
    pos.x+=arch*(.10+.04*Math.sin(t*4));
    pos.z+=arch*.08+.014;
    const shelter=smooth(resting);
    rest.copy(tips[0]);
    rest.y-=Math.min(.16,(rest.y-site.y)*.32);
    rest.z+=.05;
    pos.lerp(rest,shelter);
    // Alight on the anthers or tepals before unrolling the proboscis.
    // Pack it away, still braced, before lifting normal to the flower.
    const pads=contacts?.[target].pads;
    const load=smooth((age-2.09)/.28)*smooth((5-age)/.23);
    const settle=Math.max(load,shelter);
    const aim=contacts?.[target].yaw;
    if(aim!=null){
      const turn=Math.atan2(Math.sin(aim-oldYaw),Math.cos(aim-oldYaw));
      yaw=oldYaw+turn*smooth((flight-.05)/.74);
    }else{
      const turn=Math.sin((target+flight)*1.7)*.65-yaw;
      yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-5*dt));
    }
    const bell=contacts?.[target].anthers;
    rig.group.rotation.set((bell?bellPitch:.12)+.26*arch,yaw,.19*arch,'YXZ');
    if(contacts){
      frameRotation.setFromUnitVectors(up,axis);
      rig.group.quaternion.premultiply(frameRotation);
    }
    // Brake the downstroke before the tips sweep through the petal plane.
    // The tarsi reach ahead of the proboscis. Keep the shelter pose quiet.
    const free=smooth(arch/.28)*(1-shelter);
    const stroke=Math.sin(t*22),cup=free*Math.max(0,stroke)**4;
    const beat=.51-.09*free+(.22+.68*free)*stroke+.076*cup;
    const wing=T.MathUtils.lerp(beat,.7+.32*Math.sin(t*3.4)+.41*shelter,settle);
    // The extended probe tip in local metres. Resolve contact from
    // the posed body instead of assuming every opening faces upwards.
    const feeding=smooth((age-2.48)/.29)*smooth((4.67-age)/.29)*(1-shelter);
    const grip=pads?load*(1-shelter):0;
    reach.set(0,-.0157,-.0204).applyQuaternion(rig.group.quaternion)
      .multiplyScalar(-rig.group.scale.x);
    if(pads){
      // Stay above this attachment point until lateral motion can
      // safely resume. At the cycle boundary "from" is the old tip.
      const margin=.012*rig.group.scale.x*(1-load);
      reach.addScaledVector(axis,margin).addScaledVector(from,1-flight).addScaledVector(tip,flight);
      pos.lerp(reach,(1-smooth(arch/.24))*(1-shelter));
    }else pos.lerp(reach.add(tip),load*(1-shelter));
    // A single visitor is shown at a time. A zoomed field camera
    // several metres away needs the same markings and body as the lens.
    const flex=-T.MathUtils.lerp((.17+.83*free)*Math.cos(t*22),
      .086*Math.cos(t*3.4),settle)*(1-shelter);
    const dip=.41*feeding*feeding*(.5+.5*Math.sin(7*t+.84*Math.sin(t*4.2)))**3;
    // Reach the original opening first. While securely braced, the
    // tube explores another 1.5–2.2 mm inside the open central space.
    const depth=bell?feeding*smooth((age-2.88)/.42)*smooth((4.33-age)/.4)*
      (3.56+.63*Math.sin(t*11.16)):undefined;
    flowerPose.pads=pads;flowerPose.time=t;flowerPose.depth=depth;
    rig.fold(wing,pattern,!!focus || eye.distanceToSquared(pos)<100,feeding,free,grip,flex,dip,cup,flowerPose);
    signs.carrier.position.y=-.00311-.0009*(feeding+dip);
    if(!visited && age>=2.8 && !sleep && !resting && dt>0){
      visited=sip(memory,target,carrier);
    }
    signs.update(memory,carrier.from!=null);
    if(bell)for(const {nectar} of signs.marks)nectar.scale.multiplyScalar(.48*site.scale);
    action=sleep?'shelter':visited?'sip':age<2.5?'flutter':'settle';
  }
  return {frame,get site(){return root.visible?site:null;},get target(){return target;},
    get centre(){return centre;},get radius(){return radius;},get position(){return rig?.group.position;},get action(){return action;},
    get name(){return patterns[pattern]?.name;},
  };
}
