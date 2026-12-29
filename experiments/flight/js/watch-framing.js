// A close-up from the notebook. Sample a point of interest once at
// the first zoom. Subsequent motion belongs to the animal. The tripod
// stays put, including during a second tap, a hop or the bird's flight.
import {Vector3} from '../vendor/three.module.js';
import {clamp,wrapAngle} from './motion.js';

function detail(target,camera){
  const {model,slot}=target;
  const sp=model?.profile;
  if(!sp?.head||!sp.beak||!model.group.visible)return;
  if(!['perch','water','ground'].includes(target.mode))return;
  if(sp.barkReach&&!slot?.bark)return;
  if(target.act==='dive'||target.act==='surface'||target.fleeing)return;
  const joint=model.group.getObjectByName('Head');
  if(!joint)return;
  const {up,r,forward}=sp.head;
  // Leave space for the chisel stroke and for the light-catching
  // edge of a long bill. A long beak can exceed the entire frame.
  // Keep the eye in view even on a swordbill.
  const bias=sp.barkReach?.87:.55;
  const fore=r*bias+Math.min(r*.46,.14*sp.beak.length);
  const p=joint.localToWorld(new Vector3(0,up+.09*r,-forward-fore));
  const ndc=p.clone().project(camera);
  if(Math.abs(ndc.x)>.9||Math.abs(ndc.y)>.9||Math.abs(ndc.z)>1)return;
  return p;
}

export function chooseCrop(view,camera,zoom){
  if(view.manualAim||!view.studyId||!view.trackedAnimal||!view.track)return;
  const base=view.opening;
  const start=Math.max(3,base.zoom);
  if(!view.closeCrop&&zoom>start){
    const point=detail(view.trackedAnimal,camera);
    if(!point)return;
    const d=point.clone().sub(camera.position).normalize();
    view.closeCrop={point,heading:wrapAngle(Math.atan2(d.x,-d.z)-base.heading),
      pitch:Math.asin(clamp(d.y,-1,1))-base.pitch};
  }
  if(!view.closeCrop)return;
  const a=clamp((zoom-start)/Math.max(1,12-start),0,1),weight=a*a*(3-2*a);
  view.heading=wrapAngle(base.heading+weight*view.closeCrop.heading);
  view.pitch=clamp(base.pitch+weight*view.closeCrop.pitch,-1.42,1.42);
}

export function holdAim(view){
  view.manualAim=true;
  view.closeCrop=null;
}

