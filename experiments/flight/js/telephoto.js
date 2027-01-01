// Free framing on a long lens or close to a subject. A photographic plane is never evidence
// for identification. Acquire only after the ordinary visibility test has
// found a subject. Outside this narrow case the camera behaves as usual.
import {fieldFocusBand, subjectIdentity} from './photo-wildlife.js';

function depth(p,view){
  return -(p.x*view[2]+p.y*view[6]+p.z*view[10]+view[14]);
}

function composition(view,camera){
  const seen=view.examined;
  if(!seen?.ready||view.zoom<=2||seen.subject.backgroundPlant)return;
  const s=seen.subject,id=subjectIdentity(s);
  const m=camera.matrixWorldInverse.elements;
  const z=depth(s.center,m);
  if(!id||!(z>camera.near&&z<100)||!(s.radius>0))return;
  // Defocus on a distant background grows roughly with focal length
  // squared over subject distance. A close chase therefore separates
  // from the lake even with room in the frame for the whole flight.
  // Limit the effect at arm's length. Keep the ordinary long lens
  // response beyond nine metres and leave the walking view alone.
  const power=view.zoom*Math.sqrt(Math.max(1,9/Math.max(z,2.25)));
  if(power<=4)return;
  // A pan can move much further than the annulus between two readings.
  // Do not let the last known distance pull focus through a new scene.
  const p=s.center;
  const x=p.x*m[0]+p.y*m[4]+p.z*m[8]+m[12];
  const y=p.x*m[1]+p.y*m[5]+p.z*m[9]+m[13];
  const lens=camera.projectionMatrix.elements;
  if(Math.abs(x*lens[0])>z*view.frame.width||Math.abs(y*lens[5])>z*view.frame.height)return;
  // Let a long bill or a reaching head stay legible at an oblique angle.
  // In a group shot stop down for the other animals and foreground flowers.
  let span=Math.max(.16,1.46*s.radius/z,s.head?2.1*Math.abs(z/depth(s.head,m)-1):0);
  for(const q of view.companions??[]){
    if(q.backgroundPlant||subjectIdentity(q)===id)continue;
    const d=depth(q.center,m);
    if(d<=camera.near)continue;
    // A second shrub can project through the same patch of sky as an
    // insect or bird. Outside the usable focus band it is scenery. Leave
    // flowers at the bill in focus and keep group portraits unchanged.
    const gap=Math.abs(z/d-1);
    if(s.animal && d>z && q.species?.id?.startsWith('plant:') && gap>fieldFocusBand)continue;
    span=Math.max(span,2.08*gap);
  }
  if(!(span<.54))return;
  return {id,focus:z,band:span,amount:Math.min(1,(power-4)/4,(.54-span)/.13)};
}

// Calculate exactly once per displayed frame. Any hidden probe, shutter
// redraw and encoded still that follow keep the same distance and aperture.
export function portraitPlane(view,camera,time){
  if(!view||view.marked||view.track||view.openingTarget||view.focusPoint)return null;
  const next=composition(view,camera);
  const prior=view.plane;
  if(!prior&&!next)return null;
  const dt=prior?Math.max(0,Math.min(72,time-prior.time)):16;
  // Fade back to ordinary depth if we lose the subject. A different
  // distance gets a fresh acquisition instead of a sweep across the frame.
  if(!next||prior&&Math.abs(prior.focus/next.focus-1)>.24){
    const amount=prior.amount*Math.exp(-dt/75);
    return amount>.025?{...prior,amount,time}:null;
  }
  const same=prior?.id===next.id;
  const amount=next.amount+((prior?.amount??0)-next.amount)*Math.exp(-dt/78);
  const band=same?Math.max(next.band,next.band+(prior.band-next.band)*Math.exp(-dt/140)):next.band;
  const focus=same?next.focus+(prior.focus-next.focus)*Math.exp(-dt/42):next.focus;
  return {...next,focus,band,amount,time};
}

// A close crop of an outlying flower can exclude the centre of the
// whole bush. Keep the plane on the nearest flower to the viewing ray.
// Use the same geometric stations as the visitor, even when the mesh is
// temporarily hidden by the visibility meter. Never marks an identification.
export function flowerDistance(view,camera,scratch){
  if(!view?.track || view.zoom<4 || !view.studyId?.startsWith('plant:'))return 0;
  const plant=view.trackedAnimal;
  // A guided watch marks its own plant once the crown is identified.
  // Leave a deliberate lock on the visiting bird or another plant alone.
  if((view.marked || view.focusPoint) && view.marked!==plant)return 0;
  const heads=plant?.geometry?.userData.organs?.Flowers;
  if(!heads?.length)return 0;
  const lens=camera.projectionMatrix.elements;
  let best=Infinity,focus=0;
  for(const p of heads){
    scratch.copy(p).applyMatrix4(plant.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const z=-scratch.z;
    if(!(z>camera.near && z<100))continue;
    // Air around the bill counts too. A pan clear of the spray must
    // release focus even on a very narrow 24× crop.
    const w=z*view.frame.width/lens[0],h=z*view.frame.height/lens[5];
    const gap=scratch.x**2+scratch.y**2;
    // A whole trainbearer can put its food at the top of the frame.
    // Include a small lip around the actual rectangular exposure. Retain
    // the closer 84 mm corridor at high zoom for a tight crop of the bill.
    if(gap>.084**2&&(Math.abs(scratch.x)>w+.012 || Math.abs(scratch.y)>h+.012))continue;
    const merit=gap+.000014*z*z;
    if(merit<best){best=merit;focus=z}
  }
  return focus;
}
