// The two openings are staging marks in the Illincocha habitat, in world
// metres. Test the actual lake, plants, wind and other bird before leaving.
import {matCoverAt} from './milfoil.js';
import {squallAt} from '../avifauna/weather.js';

const clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
const openings=[[2115,-2309],[2142,-2305]];
const glide=1.24;
export const slideTime=.94;
const footHeight=.101;

// Unlike a lift over land, a duck pushes hard from both feet right at
// departure. The long descent ends with the breast still clear of water.
export function crossingHeight(u,lift){
  const jump=1-(1-u)**5;
  const descent=ease((u-.36)/.64);
  return lift*jump*(1-descent)+footHeight*descent;
}

function passage(b,lane,x,z,world,observer){
  const dx=x-b.x,dz=z-b.z,length=Math.hypot(dx,dz);
  if(length<13||length>48)return;
  const ux=dx/length,uz=dz/length;
  const wind=world.livingSky?.wind;
  const across=wind?((wind.z??0)*ux-(wind.x??0)*uz):0;
  // Bow downwind and turn into the breeze to land. In still air
  // follow the open side of the beds. End the skid on that tangent.
  const curve=(Math.abs(across)>.15?Math.sign(across):Math.sign(ux))*.115;
  const a=Math.atan2(uz,ux)-Math.atan(Math.PI*curve);
  const runX=glide*Math.cos(a),runZ=glide*Math.sin(a);
  const tx=x-runX,tz=z-runZ;
  if(matCoverAt(tx,tz)>.24||matCoverAt(x,z)>.36)return;
  if(b.flock?.some(p=>p!==b&&Math.hypot(p.x-x,p.z-z)<2.6))return;
  // Reject a strip at a shore, on a different water body or close enough
  // to startle the bird the instant it alights. Sample the arc and runout.
  const clear=(x,z)=>{
    if(Math.hypot(x-observer.x,z-observer.z)<b.sp.flush*1.14)return false;
    if(world.sampleWaterLevel(x,z)!==b.wy)return false;
    return world.sampleWater(x+.95,z)&&world.sampleWater(x-.95,z)&&
      world.sampleWater(x,z+.95)&&world.sampleWater(x,z-.95);
  };
  const steps=Math.ceil(length);
  for(let i=0;i<=steps;i++){
    const u=i/steps,s=curve*Math.sin(u*Math.PI);
    if(!clear(b.x+u*(tx-b.x)-s*(tz-b.z),b.z+u*(tz-b.z)+s*(tx-b.x)))return;
  }
  if(!clear(x,z)||!clear(x-runX*.5,z-runZ*.5))return;
  return {lane,tx,tz,runX,runZ,curve,cruise:Math.min(3.6,.8+length*.089)};
}

// One duck leaves after an undisturbed feeding bout. The other can
// finish its own upend or preen, then rejoin it in the new channel.
export function chooseCrossing(b,world,observer,now){
  const h=b.home;
  if(h.illincocha!=='pintail'&&h.illincocha!=='companion')return;
  if(b.mode!=='water'||b.aux.crossing||b.aux.refuge||b.aux.slide||b.pending)return;
  const lead=h.illincocha==='pintail';
  const lane=h.lane?0:1;
  const mate=b.flock?.find(p=>p!==b);
  if(mate&&Math.hypot(b.x-mate.x,b.z-mate.z)<1)return;
  if(lead){
    h.moveAt??=now+32+4*Math.sin(b.airSeed);
    if(now<h.moveAt||mate&&mate.home.lane!==h.lane)return;
  }else if(mate?.home.lane!==lane||now-mate.home.landedAt<1.32)return;
  if((b.act!=='swim'&&b.act!=='rest')||b.calm<12||b.fear>.08)return;
  if(b.directedUntil!=null&&now<b.directedUntil+6)return;
  if(now<h.tryAfter)return;
  h.tryAfter=now+2.75;
  const hour=world.livingSky?.hour;
  if(hour<6||hour>18.3||squallAt(world,b)>.32)return;
  const [x,z]=openings[lane];
  const dir=lane?1:-1;
  for(const [dx,dz] of [[0,0],[1,-2],[-2.7,-1],[2.9,.8],[-.5,2.8]]){
    const flight=passage(b,lane,x+dx-(lead?0:4.2)*dir,z+dz-(lead?0:1.6),world,observer);
    if(flight)return flight;
  }
}

// Alarm flights keep their original destination, arc and terrain clearance.
// Where the approach and run-out are both clear, a pintail can brake with
// its feet here too. The direction comes from the arc's final derivative.
export function landingRun(b,world,x,z,curve){
  if(b.kind!=='yellow-billed-pintail'||!world.sampleWaterLevel||!Number.isFinite(b.wy))return;
  const dx=x-b.x,dz=z-b.z;
  if(Math.hypot(dx,dz)<6)return;
  const angle=Math.atan2(dz,dx)-Math.atan(Math.PI*curve);
  const ux=Math.cos(angle),uz=Math.sin(angle);
  const runX=glide*ux,runZ=glide*uz;
  if(b.flock?.some(p=>p!==b && Math.hypot(p.x-x-runX,p.z-z-runZ)<1.5))return;
  // Include both wing tips. A narrow spit can separate adjacent arms
  // of one lagoon even when the open-water test passed at the centre.
  for(const step of [-1.3,-.6,0,.64,glide,glide+.33]){
    const a=x+step*ux,c=z+step*uz;
    if(world.sampleWaterLevel(a,c)!==b.wy ||
       world.sampleWaterLevel(a-.55*uz,c+.55*ux)!==b.wy ||
       world.sampleWaterLevel(a+.55*uz,c-.55*ux)!==b.wy)return;
    if(b.home.illincocha && matCoverAt(a,c)>.55)return;
  }
  return {tx:x,tz:z,runX,runZ,footHeight};
}

// A duck can swim up to its companion during the turn. Check a body
// length ahead too, while the first downstroke is still near the water.
export function roomToOpen(b){
  if(!b.flock)return true;
  const ux=Math.sin(b.heading),uz=-Math.cos(b.heading);
  for(const m of b.flock){
    if(m===b||m.mode!=='water'||m.wy!==b.wy)continue;
    const x=m.x-b.x,z=m.z-b.z;
    const run=.84*clamp((ux*x+uz*z)/.84);
    if(Math.hypot(x-ux*run,z-uz*run)<.92)return false;
  }
  return true;
}

export function lineUp(b,crossing,setAct){
  const {tx,tz,curve}=crossing,dx=tx-b.x,dz=tz-b.z;
  b.target={x:tx-dz*curve*Math.PI,z:tz+dx*curve*Math.PI};
  const a=Math.atan2(b.target.x-b.x,b.z-b.target.z)-b.heading;
  setAct(b,'swim',1.04+Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))*.34);
  b.aux.crossing=crossing;
}

export function touchDown(b,flight,now,setAct){
  if(flight.lane!=null){
    const h=b.home;
    h.lane=flight.lane;
    h.landedAt=now;
    h.moveAt=now+39+11*Math.cos(.41*now+b.airSeed);
    h.x=flight.tx+flight.runX;
    h.z=flight.tz+flight.runZ;
    h.r=9;
  }
  b.heading=Math.atan2(flight.runX,-flight.runZ);
  setAct(b,'settle',slideTime);
  b.aux.slide=flight;
}

export function slideOnWater(b,p){
  const {tx,tz,runX,runZ}=b.aux.slide;
  const t=clamp(b.actT/slideTime),travel=1-(1-t)**3;
  b.x=tx+runX*travel;
  b.z=tz+runZ*travel;
  p.fold=ease((t-.14)/.69);
  p.dihedral=.55*(1-p.fold);
  p.sweep=.43*(1-p.fold);
  p.tailSpread=.94*(1-t);
  p.tailPitch=.57*(1-t);
  p.bodyPitch=.49-.45*ease((t-.03)/.56);
  p.headPitch=-.26*(1-t);
  // Forefeet first, then the belly leaves a second, wider disturbance.
  return footHeight*(1-ease(t/.4))-.021*Math.sin(Math.PI*ease((t-.26)/.51));
}

// A dabbling duck can row with the wings as both webs push. Fold is
// zero at full extension. Work in seconds around the last water frame,
// so the ~0.13 s power stroke is not lost in the idle pose smoothing.
export function launchStroke(b,p,reduced){
  p.rowPitch=null;
  const t=b.aux.crossing?b.actT-b.dur:b.path?.crossing?b.actT:null;
  if(t===null || t<-.36 || t>.21)return;
  const open=ease((t+.36)/.23),power=ease((t+.13)/.13);
  const rise=ease(t/.12),brace=open*(1-power);
  p.paddle=true;
  p.pairedStroke=true;
  // Measure the web against the water, independent of the pitching body.
  // Fold the toes on recovery, once the foot is clear.
  p.rowPitch=.69+.79*open-2.38*power+.58*rise-.27*ease((t-.12)/.09);
  p.paddlePhase=-.74+1.38*power+1.6*ease((t-.055)/.10);
  p.paddleForce=.94;
  p.heldUnder=0;
  p.thrust=0;
  p.hideLegs=0;
  p.bodyPitch=.07+.12*open+.57*power-.31*rise;
  p.bodyLift=.074*power*(1-rise)-.011*brace;
  p.headPitch=-.47*p.bodyPitch;
  p.tailPitch=.17*power*(1-rise);
  p.tailSpread=.78*open;
  if(t<=0){
    p.fold=1-.81*open-.07*power;
    p.dihedral=.21*open-.54*power;
    p.sweep=.83*open-1.01*power;
    p.flapAmp=0;
  }else{
    p.fold=.12*(1-rise);
    p.sweep=-.18*(1-rise);
    p.dihedral=-.33+.65*ease(t/.043)-.22*ease((t-.08)/.1);
    // A longer run climbs more gradually. Keep the first downstroke
    // shallow until there is room below the near primaries.
    const room=clamp(.19+1.71*(b.y-b.path.sy));
    const limit=1-(1-room)*ease((.3-Math.sin(p.wingPhase))/.82);
    p.flapAmp=(1+.15*rise)*ease((t-.053)/.026)*limit*(reduced?.6:1);
  }
}

export function landingFeet(b,pose){
  const flight=b.path?.crossing??b.path?.run;
  const ski=flight?ease((b.path.u-.77)/.19):b.aux.slide?1-ease(b.actT/.42):0;
  pose.ski=ski;
  if(!ski)return;
  pose.paddle=true;
  pose.hideLegs=0;
  pose.pairedStroke=true;
  pose.paddlePhase=0;
  pose.paddleForce=ski;
  pose.thrust=0;
  pose.heldUnder=0;
}
