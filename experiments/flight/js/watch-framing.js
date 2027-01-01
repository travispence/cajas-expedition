// A close-up from the notebook. Sample a point of interest once at
// the first zoom. Subsequent motion belongs to the animal. The tripod
// stays put, including during a second tap, a hop or the bird's flight.
import {Vector3} from '../vendor/three.module.js';
import {clamp,wrapAngle} from './motion.js';

function detail(target,camera){
  const {model,slot}=target;
  // The jay and guan have their own rigs and carry a profile on the target.
  // The jays have no mode. They are always on a limb unless they hop.
  const sp=model?.profile??target.sp;
  if(!sp?.head||!sp.beak||!model.group.visible)return;
  if(!['perch','water','ground'].includes(target.mode??'perch')||target.hop!=null)return;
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
  // A large bird watched from close by outgrows the frame sooner.
  const [from,full]=view.trackedAnimal.sp?.closeUp??[3,12];
  const start=Math.max(from,base.zoom);
  if(!view.closeCrop&&zoom>start){
    const point=detail(view.trackedAnimal,camera);
    if(!point)return;
    const d=point.clone().sub(camera.position).normalize();
    view.closeCrop={point,heading:wrapAngle(Math.atan2(d.x,-d.z)-base.heading),
      pitch:Math.asin(clamp(d.y,-1,1))-base.pitch};
  }
  if(!view.closeCrop)return;
  const a=clamp((zoom-start)/Math.max(1,full-start),0,1),weight=a*a*(3-2*a);
  view.heading=wrapAngle(base.heading+weight*view.closeCrop.heading);
  view.pitch=clamp(base.pitch+weight*view.closeCrop.pitch,-1.42,1.42);
}

// Keep a staged encounter inside an untouched viewfinder after a turn
// of the phone. Once the player composes, update only the reset preset.
// There is no pan or tracking, even while a dragonfly is in mid-air.
export function resizeOpening(view,aspect){
  if(!view.fitZoom||!(aspect>0))return false;
  const zoom=view.fitZoom(aspect);
  view.opening.zoom=zoom;
  if(view.manualAim||view.marked||view.zoom===zoom)return false;
  view.zoom=zoom;
  view.detent=zoom;
  return true;
}

export function holdAim(view){
  view.manualAim=true;
  view.closeCrop=null;
}

