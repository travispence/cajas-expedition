import { count, nx, nz, sample, clamp, makeBed, steps } from './bed.mjs';

export const levels = [.105, .22, .42, .72, 1.1, 1.6, 2.2, 2.85, 3.6];
export const channels = ['depth','ux','uz'];
const header = 8;
export function pack(fields) {
  const bytes = new ArrayBuffer(header + count*levels.length*6);
  const view = new DataView(bytes);
  view.setUint32(0,0x50555931);
  view.setUint16(4,nx);
  view.setUint16(6,nz);
  let cursor=header;
  for(const field of fields) for(const key of channels) for(const value of field[key]) {
    if(!Number.isFinite(value)||Math.abs(value)>6) throw Error('Invalid water field');
    view.setInt16(cursor,Math.round(value*5000),true);
    cursor+=2;
  }
  return bytes;
}
export function unpack(bytes) {
  const v=new DataView(bytes);
  if (bytes.byteLength!==header + count*levels.length*6 || v.getUint32(0)!==0x50555931 ||
      v.getUint16(4)!==nx || v.getUint16(6)!==nz) throw Error('Incompatible reach data');
  let cursor=header;
  return levels.map(q=>{
    const field={q};
    for(const key of channels) {
      const data=field[key]=new Float32Array(count);
      for(let i=0;i<count;i++,cursor+=2) data[i]=v.getInt16(cursor,true)/5000;
    }
    return field;
  });
}
export function reach(fields) {
  const bed=makeBed();
  const depth=new Float32Array(count), ux=depth.slice(), uz=depth.slice(), y=depth.slice();
  // Carry the surface a little way underneath banks and rock faces so
  // their true intersections draw the edge instead of vertical blue fins.
  function setFlow(q) {
    let j=1;
    while(j<levels.length-1 && levels[j]<q) j++;
    const a=fields[j-1], b=fields[j], f=clamp((q-a.q)/(b.q-a.q));
    for(let i=0; i<count; i++) {
      depth[i]=a.depth[i]*(1-f)+b.depth[i]*f;
      ux[i]=a.ux[i]*(1-f)+b.ux[i]*f;
      uz[i]=a.uz[i]*(1-f)+b.uz[i]*f;
      y[i]=bed[i]+depth[i];
    }
    for(let i=nx+1;i<count-nx-1;i++) {
      if(depth[i]>.003) continue;
      let total=0,n=0;
      for(let r=-nx;r<=nx;r+=nx) for(let k=-1;k<=1;k++){
        const m=i+r+k;
        if(depth[m]>.003) {total+=y[m];n++;}
      }
      y[i]=n ? Math.min(bed[i]-.004,total/n) : bed[i]-.06;
    }
    const stones=steps.map(([x,z])=>sample(depth,x,z));
    return {stones, exposed:stones.filter(d=>d<=.003).length,
      branch:sample(depth,-2.375,0), channel:sample(depth,-.5,1.375)};
  }
  return {bed,depth,ux,uz,y,setFlow};
}
