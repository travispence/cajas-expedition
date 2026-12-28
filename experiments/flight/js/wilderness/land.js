import {clamp,wrapAngle} from '../motion.js';

export const range = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
export const headingTo = (a,b) => Math.atan2(b.x-a.x,a.z-b.z);
export const ahead = (p,d,h=p.heading) => ({x:p.x+Math.sin(h)*d,z:p.z-Math.cos(h)*d});
export function direction(p,point) {
  const delta=wrapAngle(headingTo(p,point)-p.heading);
  const distance=range(p,point);
  if(distance<1)return 'at your feet';
  const turn=Math.abs(delta)<.25?'ahead':Math.abs(delta)>2.77?'behind you':delta<0?'left':'right';
  return Math.round(distance)+' m '+turn;
}

export function dry(world,{x,z}){
  return Math.abs(x-(world.centerX??0))<world.width/2-60 && Math.abs(z)<world.depth/2-60 &&
    Number.isFinite(world.sampleHeight(x,z)) && !world.sampleWater(x,z) &&
    !world.streams?.contains(x,z) && !world.ford?.blocks(x,z,x,z);
}

export function flatPatch(world,p,radius=.35,tolerance=.16) {
  if(!dry(world,p))return null;
  const y=world.sampleHeight(p.x,p.z);
  let min=y,max=y;
  for(let i=0;i<8;i++){
    const q=ahead(p,radius,i*Math.PI/4);
    if(!dry(world,q))return null;
    const h=world.sampleHeight(q.x,q.z);
    if(Math.abs(h-y)>tolerance)return null;
    min=Math.min(min,h);max=Math.max(max,h);
  }
  return {x:p.x,y,z:p.z,min,max};
}

// Test the pad, corners, and approach. Never move the hiker to make room.
export function tentSite(world,p){
  for(const d of [3.7,4.6,5.8])for(const turn of [0,-.36,.36,-.72,.72]){
    const h=p.heading+turn;
    const at=ahead(p,d,h);
    const pad=flatPatch(world,at,1.68,.31);
    if(!pad || Math.abs(pad.y-world.sampleHeight(p.x,p.z))>1.15 ||
        world.treesNear?.(at.x,at.z,1.8))continue;
    let good=true;
    for(let x=-1;x<=1 && good;x+=.5)for(let z=-1.25;z<=1.25;z+=.5){
      const q=ahead(ahead(at,x,h+Math.PI/2),z,h);
      const y=world.sampleHeight(q.x,q.z);
      if(!dry(world,q) || Math.abs(y-pad.y)>.3 || y-world.sampleBase(q.x,q.z)>.12){good=false;break;}
      pad.max=Math.max(pad.max,y);pad.min=Math.min(pad.min,y);
    }
    if(good)return {...pad,heading:h};
  }
  return null;
}

// A mantle goes up one actual ledge. Probe the rise and the landing in
// body-width strips so it cannot be used as a shortcut over a ford or gap.
export function ledge(world,p) {
  const base=world.sampleHeight(p.x,p.z);
  let crest=0;
  for(let i=1;i<=22;i++){
    const at=ahead(p,.1*i);
    let rise=0;
    for(const side of [-.16,0,.16]){
      const q=ahead(at,side,p.heading+Math.PI/2);
      const dh=world.sampleHeight(q.x,q.z)-base;
      if(!dry(world,q) || dh<-.31 || dh>1.54 || world.ford?.blocks(p.x,p.z,q.x,q.z))return null;
      if(!side)rise=dh;
      crest=Math.max(crest,dh);
    }
    if(rise<.52 || rise<crest-.17 || i<6)continue;
    const top=flatPatch(world,at,.31,.215);
    if(!top || top.y-world.sampleBase(at.x,at.z)<.18 || top.max>base+1.58)continue;
    return {...top,rise,crest};
  }
  return null;
}

export function climbPose(from,to,t) {
  const smooth=x=>clamp(x,0,1)**2*(3-2*clamp(x,0,1));
  const reach=smooth((t-.43)/.57);
  const lift=Math.max(to.rise,to.crest)+.18;
  return {x:from.x+(to.x-from.x)*reach,z:from.z+(to.z-from.z)*reach,
    y:from.y+lift*smooth(t/.43)-(lift-to.rise)*smooth((t-.77)/.23)};
}

export function toss(origin,heading,pitch,kind){
  const speed=kind==='wood'?9:13;
  const a=clamp(pitch+.29,-1.08,1.2);
  const horizontal=Math.cos(a)*speed;
  return {x:origin.x,y:origin.y,z:origin.z,vx:Math.sin(heading)*horizontal,
    vz:-Math.cos(heading)*horizontal,vy:Math.sin(a)*speed,kind,age:0};
}

// Sweep to first ground or lake contact. Water depths are scene samples,
// never instructions for the physical landscape.
export function stepToss(world,item,dt){
  for(let remaining=dt;remaining>1e-8;){
    const step=Math.min(remaining,1/120);
    remaining-=step;
    item.age+=step;
    item.x+=item.vx*step;
    item.z+=item.vz*step;
    item.y+=(item.vy-4.905*step)*step;
    item.vy-=9.81*step;
    const water=world.sampleWaterLevel(item.x,item.z);
    const land=world.sampleHeight(item.x,item.z);
    if(water!==undefined && land<=water+.04 && item.y<=water+.115){
      item.y=water;
      return 'splash';
    }
    if(item.y<=land+.075){
      item.y=land+.075;
      return 'land';
    }
    if(item.age>6)return 'lost';
  }
  return null;
}

// Three cloven prints make one readable group. Old simulated spoor points
// to the meadow. Fresh groups are emitted by the moving resident animal.
export function trackLine(world,a,b){
  const h=headingTo(a,b), distance=range(a,b), groups=[];
  for(let i=0;i<distance-.8;i+=2.45){
    const q=ahead(a,i,h), wobble=.58*Math.sin(i*.45);
    const at=ahead(q,wobble,h+Math.PI/2);
    if(dry(world,at))groups.push({...at,heading:h+.25*Math.cos(i*.45),age:0});
  }
  return groups;
}
