// The three low boughs of the jigua and sarar. Axis knots are fixed in
// metres before choosing a tessellation. Each knot carries a shared
// tangent, with taper and asymmetric swelling either side of the turn.
import {vec} from '../illincocha/plant-mesh.js';
import {bark,brokenLimb,crook} from './arbor-bark.js';
import {onStem} from './arbor-growth.js';

function direction(a,b){
  return b.clone().sub(a).normalize();
}

export function bearingLimb(id,i,d,phase,main,nodes,radii,elbow,bend,seat,end,tip,cluster){
  const jigua=id==='ocotea';
  const side=i===1?-1:1;
  const wave=Math.sin(phase*1.77),wind=Math.cos(phase*3.83);
  const pitch=Math.sin(phase*.91+.67);
  const load=jigua?.61:.39;
  const base=onStem(main,elbow.y-(i===2?.81:load)+.115*wind);
  const outward=direction(base,elbow).setY(0).normalize();
  const cross=vec(-outward.z,0,outward.x);
  const turn=direction(elbow,seat);
  const across=vec(-turn.z,0,turn.x).normalize();
  const fraction=.46+.083*pitch;
  bend.copy(elbow).lerp(seat,fraction);
  bend.addScaledVector(across,(jigua?.168:.201)*wave*(i===2?.42:1));
  bend.y-=.045+(jigua?.071:.126)*wind;
  if(i===1){
    // The steep return runs beside the parent stem before fanning out.
    bend.x-=.09+.037*wind;
    bend.z-=.176+.091*pitch;
  }
  // Leave the seat itself horizontal. Beyond the foot a thinner lateral
  // rises into the light or dips below the loaded portion of the bough.
  tip.z+=.054*pitch;
  cluster.z+=.062*pitch;
  tip.lerp(end.clone().lerp(cluster,.61),.36);
  const start=outward.clone().addScaledVector(cross,.48*wave);
  start.y=i===2?.76:.39+.27*wind;
  start.normalize();
  const fork=direction(base,elbow).add(direction(elbow,bend)).normalize();
  const shoulder=direction(elbow,seat).addScaledVector(across,-.29*wind).normalize();
  const perch=vec(side,0,0);
  const shoot=direction(end,tip).add(direction(tip,cluster)).normalize();
  const last=direction(tip,cluster);
  const bendPhase=phase*2.034;
  let section=0;
  const spec=[null,[3,2,3,1,0],[4,3,4,1,1],[6,5,6,4,4]][d];
  const swell=jigua?.127:.099;
  const root=jigua?.058:.049;
  const crotch=.036+.002*wind;
  nodes.length=radii.length=0;
  nodes.push(base);radii.push(swell);
  // Do not duplicate a ring at a change of direction. Retain the actual
  // knot instances as addresses for the living shoots and surface cover.
  function grow(target,from,to,steps,radius,reach,exit,ridge=0){
    const angle=bendPhase+section++*2.4;
    const origin=nodes.at(-1),length=origin.distanceTo(target),width=radii.at(-1);
    const a=origin.clone().addScaledVector(from,length*reach);
    const b=target.clone().addScaledVector(to,-length*exit);
    for(let j=1;j<steps;j++){
      // The approach to the toe changes from a climbing axis to a
      // nearly horizontal run. Concentrate the last few samples there.
      const t=target===seat?1-(1-j/steps)**1.26:j/steps,k=1-t;
      const q=origin.clone().multiplyScalar(k*k*k).addScaledVector(a,3*k*k*t)
        .addScaledVector(b,3*k*t*t).addScaledVector(target,t*t*t);
      const bow=Math.sin(t*Math.PI);
      const age=.48+.47*Math.sin(angle);
      const sway=(.46+.73*age)*(jigua?.037:.072)*(target===seat?.29:.8);
      q.addScaledVector(across,length*sway*bow*bow*Math.sin(angle+4.8*t));
      q.y+=length*sway*.63*bow*bow*Math.sin(angle*1.89+4.2*t);
      nodes.push(q);
      radii.push((width*k+radius*t)*(1+bow*(ridge+.084*Math.sin(angle+7*t))));
    }
    nodes.push(target);radii.push(radius);
  }
  grow(elbow,start,fork,spec[0],root,.38,.46,-.13);
  grow(bend,fork,shoulder,spec[1],crotch,.44,.32,-.07);
  grow(seat,shoulder,perch,spec[2],.019,.30,i===2?.397:.36);
  nodes.push(end);radii.push(.014);
  grow(tip,perch,shoot,spec[3],.006,.37,.28);
  if(spec[4])grow(cluster,shoot,last,spec[4],.0039,.32,.45);
}

// The sprays root along the last straight span. Ease the arrival of the
// secondary cane at its base and reserve that span for those contacts.
export function rearCane(m,id,start,knee,tip,wood,phase,d){
  knee.lerp(start.clone().lerp(tip,.6),.58);
  if(d===1){m.branch([start,knee,tip],[.026,.014,.005],wood,3);return;}
  const a=start.clone().lerp(knee,.57);
  const b=knee.clone().addScaledVector(direction(tip,knee),.121);
  a.y+=.044*Math.sin(phase);
  const points=[start],widths=[.027];
  const n=d===3?5:3;
  for(let j=1;j<n;j++){
    const u=j/n,t=1-u;
    points.push(start.clone().multiplyScalar(t**3).addScaledVector(a,3*t*t*u)
      .addScaledVector(b,3*t*u*u).addScaledVector(knee,u**3));
    widths.push(.025-.011*u+.0017*Math.sin(6*u));
  }
  bark(m,[...points,knee,tip],[...widths,.014,.005],wood,d===3?6:3,phase,.066,0,id);
}

// The underside carries the limb's load down the bole. Widen that edge
// of the actual parent ring instead of placing a second cone over it.
// A shorter upper lip rolls around the collar of each living daughter.
export function collar(path,elbow,bend,phase,id){
  const joint=path.indexOf(elbow),whorl=path.indexOf(bend);
  const reach=id==='ocotea'?.64:.49;
  return (q,axis,u,index,along,r)=>{
    const up=(q.y-axis.y)/r;
    const lower=Math.max(0,-up);
    const fade=Math.max(0,1-along/reach);
    const breadth=.58+.39*Math.cos(u*2+phase);
    const protuberance=.16*Math.exp(-1.3*(index-joint)**2)+.21*Math.exp(-1.62*(index-whorl)**2);
    const gain=1+fade*fade*(.23+.46*lower)+breadth*protuberance;
    q.sub(axis).multiplyScalar(gain).add(axis);
    q.y-=r*1.61*fade*lower*lower;
  };
}

// Weathered side buds break up the older, exposed part of the arm. The
// roll of wood and the dark recessed heart also appear on the parent bole.
export function callus(m,path,radii,elbow,bend,id,wood,phase,i){
  if(i===2||i===1&&Math.sin(phase)<-.29)return;
  const k=i===1?path.indexOf(bend)-1:path.indexOf(elbow)+2;
  const along=direction(path[k-1],path[k+1]);
  const normal=along.clone().cross(vec(0,1,0)).normalize();
  if(Math.cos(phase*3.2)<0)normal.negate();
  const age=.5+.45*Math.sin(phase*2.75);
  normal.applyAxisAngle(along,.32+.44*Math.sin(phase));
  const p=path[k],r=radii[k];
  const heel=p.clone().addScaledVector(normal,1.19*r).addScaledVector(along,.32*r);
  const end=heel.clone().addScaledVector(normal,r*(age>.72?1.08:.48)).addScaledVector(along,.31*r);
  brokenLimb(m,p,heel,end,r*(.72+.24*age),phase,age,wood,id,id==='ocotea'?13:10);
}

// A Miconia arm at the edge of a light gap. The shared feeding-tree
// template retains the same fruiting positions. In the stand, spend
// the same vertex budget on the line through two strongly opposed turns.
export function woodlandLimb(nodes,radii,elbow,bend,shoulder,seat){
  const points=[],widths=[];
  const a=bend.clone().lerp(elbow,.17);
  const b=seat.clone();
  b.x-=Math.sign(seat.x)*.28;
  b.z+=(shoulder.z-seat.z)*.24;
  for(let j=1;j<7;j++){
    const t=j/7,s=1-t;
    points.push(elbow.clone().multiplyScalar(s**3).addScaledVector(a,3*s*s*t)
      .addScaledVector(b,3*s*t*t).addScaledVector(seat,t**3));
    widths.push(.047-.028*t+.0019*Math.sin(4*t));
  }
  bend.copy(points[3]);
  points[3]=bend;
  const first=nodes.indexOf(elbow)+1,span=nodes.indexOf(seat)-first;
  nodes.splice(first,span,...points);
  radii.splice(first,span,...widths);
  crook(nodes,radii,elbow,2,.16,true);
}

// Broaden the upper arm where it emerges from a slender leader. Lower
// detail uses the same run and both marked spur positions lie on it.
export function crownLimb(m,id,r,b,wood,d,nodes,growth,neck){
  const [base,turn,shoulder,end]=nodes;
  const path=[base,neck,turn.clone(),shoulder.clone(),end];
  const widths=[r*(.522+.073*Math.sin(4.56*b)),r*.342,r*.26,r*.18,.015];
  if(d===3){
    path.splice(3,0,growth[3].base,growth[2].base);
    widths.splice(3,0,r*.2328,r*.1976);
    const first=path[2],last=path[5];
    crook(path,widths,first,2,.13);
    crook(path,widths,last,4,.09,true);
  }
  // Preserve the exact centre of the terminal ring. The coarse
  // 3- and 5-sided sections can alias a flute into a lateral offset.
  bark(m,path,widths,wood,[0,3,5,8][d],b,.064,0,id,1,(q,p)=>{
    if(p===end)q.sub(p).setLength(.015).add(p);
  });
}
