import {at,curves,HILL,WEST,NORTH,LAKE,JOIN,barLimit} from './memory.mjs';

// A lake at the HEAD buffers a line. A reach terminating in one may be a
// steep feeder. Probe only the first few metres for a clipped shoreline.
export function responseFor(line,ground,water,cover,outlet){
  const [x,z]=line[0];
  for(const [dx,dz] of [[0,0],[8,0],[-8,0],[0,8],[0,-8]]){
    if(water(x+dx,z+dz))return LAKE;
  }
  if(outlet?.type==='wetland')return NORTH;
  let length=0,marsh=0;
  const count=Math.min(16,line.length);
  for(let i=0;i<count;i++){
    const [a,b]=line[Math.floor(i*(line.length-1)/Math.max(1,count-1))];
    if(cover?.(a,b)==='Herbaceous wetland')marsh++;
  }
  if(marsh>=count*.25)return NORTH;
  for(let i=1;i<line.length;i++)length+=Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]);
  const drop=ground(x,z)-ground(...line.at(-1));
  return drop>.09*length ? WEST : HILL;
}

export function riverClimate(field,ground,water,cover){
  const levels=new Float32Array(curves.length*4);
  const junction=field.profiles?.[0].at(-1);
  const types=[];
  let minute=-1, prior;
  const clocks=new Float32Array(curves.length);
  function advance(time) {
    // Integrate changes in stage. Multiplying elapsed time by the new speed
    // makes a river jump backwards when the rain lets up.
    const dt=time-prior;
    const seek=prior===undefined || dt<0;
    for(let i=0;i<curves.length;i++){
      const speed=1+.68*levels[4*i];
      clocks[i]=seek ? time*speed : clocks[i]+dt*speed;
    }
    prior=time;
  }
  function classify(line,index,stations,source=line){
    // Extra clipping stations must not change the sampled catchment cover.
    let type=responseFor(source,ground,water,cover,field.drainage?.outlets[index]);
    let split=Infinity;
    // Only the optional reconstructed site has these two branch assignments.
    // The northern branch continues as the receiving river on the same line.
    if(junction && (index===241 || index===242))type=WEST;
    if(junction && index===21){
      type=NORTH;
      split=stations[line.findIndex(([x,z])=>x===junction[0] && z===junction[1])]??Infinity;
    }
    types[index]=type;
    return s=>s>=split ? JOIN : type;
  }
  function setMinute(m){
    if(minute===m)return;
    minute=m;
    for(let i=0;i<curves.length;i++){
      const {level,wet,pools,wrack}=at(curves[i],m);
      levels[4*i]=level;levels[4*i+1]=wet;levels[4*i+2]=pools;levels[4*i+3]=wrack;
    }
  }
  // Rain wets the moss at once. The slow wetland branch stays high
  // through clearing. Sampling its stored water also makes seeks exact.
  function wetlandWater(rain=0) {
    return Math.min(1,.72*rain+1.37*levels[4*NORTH+1]);
  }
  setMinute(0);
  return {levels,clocks,advance,types,classify,setMinute,wetlandWater,get minute(){return minute;},site:!!junction};
}

// The shingle bar is an authored walking challenge in the reconstructed
// west branch. Its narrowest section is shared by rendering and walking.
export const bar={x:4447.5,z:2613.25,skew:.18};
export function barOffset(x,z){return x-bar.x-bar.skew*(z-bar.z);}
export function barBlocks(climate,fromX,fromZ,x,z){
  if(!climate?.site || Math.abs(x-bar.x)>3.35 || Math.abs(z-bar.z)>1.06)return false;
  // Restrict entry, never strand a hiker when the storm rises mid-stride.
  if(Math.abs(fromZ-bar.z)<=1.06 && Math.abs(fromX-bar.x)<=3.35)return false;
  return climate.levels[WEST*4]>=barLimit || Math.abs(barOffset(x,z))>.65;
}
