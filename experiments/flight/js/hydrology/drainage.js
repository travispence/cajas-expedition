// The prepared dataset includes coincident surveys, and a few walled
// loops that trace the same feature as a lake. Retain the source catalogue
// and every reach index for field notes, routes and saves. A second ribbon
// makes a blue ring along the waterline and can have no downhill direction.
function shoreLoop(meta,line,end) {
  if(end<3 || line[0][0]!==line[end][0] || line[0][1]!==line[end][1])return -1;
  let twice=0;
  for(let i=1;i<=end;i++)twice+=line[i-1][0]*line[i][1]-line[i][0]*line[i-1][1];
  const area=Math.abs(twice)*.5;
  if(area<160)return -1;
  const {nx,ny,cell,originX=(nx-1)/2}=meta;
  for(const [id,lake] of meta.lakes.entries()){
    if(area<lake.area*.38 || area>lake.area*1.42)continue;
    const bank=lake.outline;
    let close=0;
    const checks=Math.min(28,end);
    for(let k=0;k<checks;k++){
      // Point-to-segment distance, independent of shoreline tessellation.
      const [x,z]=line[Math.floor(k*end/checks)];
      const u=originX+x/cell,v=(ny-1)*.5-z/cell;
      for(let i=0,j=bank.length-1;i<bank.length;j=i++) {
        const [a,b]=bank[i],dx=bank[j][0]-a,dy=bank[j][1]-b;
        const f=Math.min(1,Math.max(0,((u-a)*dx+(v-b)*dy)/(dx*dx+dy*dy||1)));
        if(((u-a-dx*f)**2+(v-b-dy*f)**2)*cell**2<24**2){close++;break;}
      }
    }
    if(close>=checks*.7)return id;
  }
  return -1;
}

// A few added connectors run straight through the primary hydrography
// to another small channel. End the inferred part at the first crossed
// river. Keep surveyed points, lake / wetland termini and trail crossings.
// A catchment cannot drain back into itself.
function firstRivers(lines,rivers,drainage) {
  const outlets=drainage.outlets.slice();
  const diversions=new Map();
  const basins=lines.slice(0,rivers.length).map((path,id)=>{
    let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity;
    for(const [x,z] of path){
      west=Math.min(west,x);east=Math.max(east,x);
      north=Math.min(north,z);south=Math.max(south,z);
    }
    return {id,path,west,east,north,south};
  });
  for(let i=rivers.length;i<lines.length;i++){
    const line=lines[i],outlet=outlets[i];
    if(outlet?.type!=='stream' || !Number.isInteger(outlet.from) || outlet.target<rivers.length ||
       !line[outlet.from+1])continue;
    const [endX,endZ]=line.at(-1);
    let distance=0;
    for(let k=outlet.from+1;k<line.length;k++){
      const [x,z]=line[k-1],[u,v]=line[k],dx=u-x,dz=v-z;
      const length=Math.hypot(dx,dz);
      let target=-1,along=Infinity;
      for(const {id,path,west,east,north,south} of basins) {
        if(Math.max(x,u)<west || Math.min(x,u)>east || Math.max(z,v)<north || Math.min(z,v)>south)continue;
        const last=outlets[id]?.from??path.length-1;
        for(let j=1;j<=last;j++){
          const [a,b]=path[j-1],p=path[j][0]-a,q=path[j][1]-b;
          const det=dx*q-dz*p;
          if(Math.abs(det)<1e-7)continue;
          const t=((a-x)*q-(b-z)*p)/det,s=((a-x)*dz-(b-z)*dx)/det;
          if(t<0 || t>1 || s<0 || s>1 || t>=along)continue;
          target=id;along=t;
        }
      }
      if(target<0){distance+=length;continue;}
      const xx=x+dx*along,zz=z+dz*along;
      if(Math.hypot(xx-endX,zz-endZ)<3)break;
      const seen=new Set([i]);
      let next=target;
      while(outlets[next]?.type==='stream' && !seen.has(next)){
        seen.add(next);
        next=outlets[next].target;
      }
      if(seen.has(next))break;
      const tail=line.slice(k);
      if(drainage.crossings?.some(([a,b])=>tail.some(([m,n])=>Math.hypot(a-m,b-n)<5)))break;
      const clipped=line.slice(0,k);
      if(length*along>.002)clipped.push([xx,zz]);
      lines[i]=clipped;
      outlets[i]={...outlet,target,metres:distance+along*length};
      diversions.set(i,target);
      break;
    }
  }
  const springs=new Set();
  for(const i of diversions.keys()){
    const {target}=drainage.outlets[i];
    if(!lines[target]?.length)continue;
    const [x,z]=lines[target][0],[a,b]=drainage.lines[i].at(-1);
    if(Math.hypot(a-x,b-z)<1 && !outlets.some(o=>o?.target===target))springs.add(target);
  }
  return {outlets,diversions,springs};
}

export function watercourses(meta,field) {
  if(!field?.drainage)return field;
  const {drainage,rivers}=field;
  const seen=new Map(),loops=new Map(),copies=new Map(),contacts=[];
  const lines=drainage.lines.map((line,i)=>{
    if(!line.length || i<rivers.length)return line;
    const outlet=drainage.outlets[i];
    const id=line.length+'|'+line[0]+'|'+line.at(-1);
    const original=seen.get(id);
    if(original!==undefined && line.every(([x,z],n)=>{
      const p=drainage.lines[original][n];
      return x===p[0] && z===p[1];
    })){
      copies.set(i,original);
      return [];
    }
    seen.set(id,i);
    const end=outlet?.from??line.length-1;
    const lake=shoreLoop(meta,line,end);
    if(lake<0)return line;
    loops.set(i,lake);
    // A prepared continuation to a wetland or outlet can still be real.
    // Keep its connection, even if the source way forms a closed ring.
    if(outlet?.type==='lake')contacts.push([line.at(-1)]);
    return end===line.length-1 ? [] : line.slice(end);
  });
  const receiving=firstRivers(lines,rivers,drainage);
  return {...field,channels:lines.slice(rivers.length),
    drainage:{...drainage,...receiving,lines,loops,copies,shoreContacts:lines.concat(contacts)}};
}
