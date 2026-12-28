import {clamp,wrapAngle} from '../motion.js';
import {ahead,flatPatch,range} from './land.js';

// A circular clearance envelope lets the player turn in place without
// swinging a bow through a rock. Stay on the original lake level.
export function afloat(world,p,level){
  for(let i=-1;i<10;i++){
    const q=i<0?p:ahead(p,1.65,i*Math.PI/5);
    if(world.sampleWaterLevel(q.x,q.z)!==level || world.sampleHeight(q.x,q.z)>level+.045)return false;
  }
  return true;
}

export function launch(world,p){
  if(world.sampleWater(p.x,p.z))return null;
  const start=world.sampleHeight(p.x,p.z);
  for(let i=1;i<=24;i++){
    const q=ahead(p,i*.5);
    const y=world.sampleHeight(q.x,q.z);
    if(!Number.isFinite(y) || y>start+.42 || y<start-4.5 && !world.sampleWater(q.x,q.z))return null;
    const level=world.sampleWaterLevel(q.x,q.z);
    if(level===undefined || Math.abs(level-start)>2.6 || !afloat(world,q,level))continue;
    return {...q,level,y:level+1,heading:p.heading,pitch:-.15,velocity:0,yaw:0,
      distance:0,side:1,stroke:0,strokes:0,launch:{x:p.x,z:p.z,heading:p.heading}};
  }
  return null;
}

export function landing(world,boat){
  for(const off of [0,.3,-.3,.6,-.6]){
    const h=boat.heading+off;
    let drySteps=0;
    for(let i=3;i<=14;i++){
      const q=ahead(boat,.42*i,h);
      if(world.sampleWater(q.x,q.z)){
        if(drySteps)break;
        continue;
      }
      if(++drySteps>3)break;
      const height=world.sampleHeight(q.x,q.z);
      if(!Number.isFinite(height)||Math.abs(height-boat.level)>1)break;
      const spot=flatPatch(world,q,.37,.21);
      if(spot && Math.abs(height-world.sampleBase(q.x,q.z))<.12 &&
          !world.treesNear?.(q.x,q.z,.55)){
        return {mode:'walk',x:q.x,z:q.z,y:height+1.85,heading:h,pitch:-.2};
      }
    }
  }
  return null;
}

// Discrete impulses, coasting drag and a small crosswind between strokes.
// Collision stops translation only. Steering and reverse remain available.
export function paddle(world,b,input,seconds,wind={x:0,z:0},splash=()=>{}){
  let blocked=false;
  for(let left=Math.min(.25,seconds);left>1e-9;){
    const dt=Math.min(1/60,left);
    left-=dt;
    b.stroke=Math.max(0,b.stroke-dt*1.54);
    if(!b.stroke && input.forward){
      b.stroke=1;
      b.strokes++;
      b.side*=-1;
      b.velocity=clamp(b.velocity+1.36*input.forward,-1.9,4.1);
      splash(ahead(b,1.24,b.heading+Math.PI*.5*b.side));
    }
    b.yaw+=(input.turn*1.38-b.yaw)*(-Math.expm1(-dt*5.8));
    b.heading=wrapAngle(b.heading+b.yaw*dt);
    b.pitch=clamp(b.pitch+input.pitch*dt,-.65,.58);
    b.velocity*=Math.exp(-dt*.64);
    const q=ahead(b,dt*b.velocity);
    q.x+=clamp(wind.x||0,-1,1)*dt*.14;
    q.z+=clamp(wind.z||0,-1,1)*dt*.14;
    if(!afloat(world,q,b.level)){
      if(Math.abs(b.velocity)>.1)blocked=true;
      b.velocity=0;
      continue;
    }
    b.distance+=range(b,q);
    b.x=q.x;b.z=q.z;
  }
  return blocked;
}
