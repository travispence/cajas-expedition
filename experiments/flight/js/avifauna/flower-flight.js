import {CatmullRomCurve3, Vector3} from '../../vendor/three.module.js';

const up=new Vector3(0,1,0);
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const ease=v=>{
  const t=Math.max(0,Math.min(1,v));
  return t*t*(3-2*t);
};

// The target is already a bill length outside the flower. The bird needs
// space to brake and to withdraw in reverse before crossing the plant.
// Only an actual visit to an open shrub uses this route. The vine has
// its own steep transfer and the original free flight handles any alarm.
export function flowerFlight(b,p,from,to){
  const start=new Vector3(p.sx,p.sy,p.sz),end=new Vector3(p.tx,p.ty,p.tz);
  const span=b.sp.halfSpan;
  function outside(at,tgt){
    const out=new Vector3(-Math.sin(tgt.facing),0,Math.cos(tgt.facing));
    const room=.113+span*.84;
    return [at,at.clone().addScaledVector(out,room*.52).addScaledVector(up,-.012),
      at.clone().addScaledVector(out,room).addScaledVector(up,.012)];
  }
  const leave=from?outside(start,from):[start];
  const enter=to?outside(end,to):[end];
  const a=leave.at(-1),z=enter.at(-1);
  const points=leave;
  if(from&&to&&from.shrub===to.shrub){
    // Work around the edge of this crown, even if the next chosen spray
    // is on the far side. A short direct chord would cross the branches.
    const {x,z:cz}=from.shrub;
    const first=Math.atan2(a.z-cz,a.x-x);
    const turn=angle(Math.atan2(z.z-cz,z.x-x)-first);
    const r0=Math.hypot(a.x-x,a.z-cz),r1=Math.hypot(z.x-x,z.z-cz);
    const n=Math.max(2,Math.ceil(Math.abs(turn)/1.04));
    for(let i=1;i<n;i++){
      const t=i/n,h=first+t*turn;
      const radius=r0+(r1-r0)*t+.036*Math.sin(t*Math.PI);
      points.push(new Vector3(x+Math.cos(h)*radius,
        a.y+(z.y-a.y)*t+.063*Math.sin(t*Math.PI),cz+Math.sin(h)*radius));
    }
  }else{
    // Rise outside the two flower ends. Keep the old height and lateral
    // bias through the middle of a longer flight between shrubs.
    const height=Math.max(start.y,end.y)+Math.max(.115,p.cruise*.77);
    const lift=(at,tgt)=>new Vector3(at.x-.027*Math.sin(tgt.facing),
      Math.min(height,at.y+.22),at.z+.027*Math.cos(tgt.facing));
    if(from)points.push(lift(a,from));
    const middle=a.clone().lerp(z,.5);
    middle.set(middle.x+p.nx*p.curve,height,middle.z+p.nz*p.curve);
    points.push(middle);
    if(to)points.push(lift(z,to));
  }
  points.push(...enter.reverse());
  const path=new CatmullRomCurve3(points);
  path.arcLengthDivisions=points.length*12;
  const length=path.getLength();
  const speed=Math.min(b.sp.speed,1.65+length*1.72);
  const accelerate=(from?.176:.111)+speed*.019,brake=(to?.214:.142)+speed*.019;
  const duration=Math.max(accelerate+brake,length/speed+(accelerate+brake)*.5);
  return {path,length,from,to,accelerate,brake,duration,elapsed:0};
}

// Integrate a trapezoidal speed profile on arc length. A slow render must
// not carry the bird past the turn or leave it waiting one step short.
export function alongFlowerRoute(r,dt,out){
  const {path,accelerate:a,brake:b,duration:d}=r;
  const t=r.elapsed=Math.min(d,r.elapsed+dt),left=d-t;
  const full=d-(a+b)*.5;
  const u=t<a?t*t/(2*a*full):left<b?1-left*left/(2*b*full):(t-a*.5)/full;
  path.getPointAt(u,out);
  return u;
}

export function faceFlower(r,b,tp,previous){
  const left=r.duration-r.elapsed,t=r.elapsed;
  const reverse=r.from?1-ease((t-.091)/.12):0;
  const join=r.to?1-ease((left-.043)/.23):0;
  if(reverse){
    b.heading=previous+angle(b.heading-previous)*(1-reverse);
    tp.bodyPitch+=(1.16-tp.bodyPitch)*reverse;
    tp.headPitch+=(-.23-tp.headPitch)*reverse;
    tp.tailSpread=.52*reverse;
  }
  if(join){
    // Decide once which way to turn. Recomputing the shortest arc as
    // the velocity reverses can flip the sign halfway through a turn.
    r.turnFrom??=previous;
    b.heading=r.turnFrom+angle(r.to.facing-r.turnFrom)*join;
    tp.bodyPitch+=(.85-tp.bodyPitch)*join;
    tp.headPitch+=(r.to.corolla.tilt+.025-.45*.85-tp.headPitch)*join;
    tp.tailSpread=.5*join;
  }
  tp.bodyRoll*=.37*(1-join)*(1-reverse);
}
