import { BufferAttribute } from '../../vendor/three.module.js';
import { curves } from '../after-rain/memory.mjs';

const unit=x=>Math.min(1,Math.max(0,x));
const ramp=(a,b,x)=>{
  const t=unit((x-a)/(b-a));
  return t*t*(3-2*t);
};
const byte=x=>Math.round(255*unit(x));

export const stageHeight=.093;
const peaks=curves.map(line=>Math.max(...line.map(sample=>sample.level)));

// Lake and ford heads are fixed. If a flat reach below one could rise at
// full runoff, its first few metres would flow up a step. Limit the rise
// to the available drop on both the close bed and the distant mesh. Encode
// once per vertex so the wet footprint and the shader have the same lift.
export function fitStormStage(streams,cut,ford) {
  const geometry=streams.mesh.geometry;
  const {position:p,response,current,junction,transit}=geometry.attributes;
  if(!transit)return;
  const lift=new Uint8Array(p.count);
  for(let i=0;i<p.count;i++){
    let amount=(1-Math.abs(current.getX(i)))*(1-junction.getX(i));
    if(amount<=0)continue;
    if(ford) {
      const dx=p.getX(i)-ford.cx,dz=p.getZ(i)-ford.cz;
      if(dx*dx+dz*dz<256)amount*=ramp(10.6,16,Math.hypot(dx,dz));
    }
    lift[i]=byte(amount);
  }
  for(let b=6;b<streams.sections*5;b+=5){
    const a=b-5;
    if(!lift[b] || transit.getX(b)<=transit.getX(a))continue;
    const from=response.getX(a),to=response.getX(b);
    if(from===to && lift[a]>=lift[b])continue;
    const drop=p.getY(a)-p.getY(b)+Math.min(0,cut ? cut[b]-cut[a] : 0);
    const head=Math.max(0,drop)*255/stageHeight;
    let cap=lift[b];
    if(from===to)cap=Math.min(cap,lift[a]+head/peaks[to]);
    else {
      // At the one changing catchment the two hydrographs peak at
      // different times. Both are linear between these minute samples.
      for(let j=0;j<curves[to].length;j++){
        const level=curves[to][j].level;
        if(level>0)cap=Math.min(cap,(head+lift[a]*curves[from][j].level)/level);
      }
    }
    lift[b]=Math.floor(cap);
  }
  const attr=new BufferAttribute(lift,1,true);
  geometry.setAttribute('stageLift',attr);
  for(const mesh of streams.chunks?.children??[])mesh.geometry.setAttribute('stageLift',attr);
  return attr;
}

// Inferred links across a bog are straight survey gaps. Carry the incoming
// tangent a few metres into a sinuous, tapered swale. Keep the last mapped
// point, receiving hollow and every crossing fixed. Never move the swale
// through a lake or over the adjacent hummock to get a prettier bend.
export function wetlandApproach(line,outlet,ground,water,crossings=[]) {
  if(outlet?.type!=='wetland' || !(outlet.metres>=10) || !Number.isInteger(outlet.from))return line;
  // A boundary loop may have been removed, leaving only the continuation.
  const start=outlet.from<line.length ? outlet.from : 0;
  if(start<0 || line.length-start<5)return line;
  const [x,z]=line[start],[u,v]=line.at(-1);
  const length=Math.hypot(u-x,v-z);
  if(length<10 || Math.abs(length-outlet.metres)>1)return line;
  const nx=(z-v)/length,nz=(u-x)/length;
  const [a,b]=line[start-1]??line[start];
  const turn=((x-a)*nx+(z-b)*nz)/(Math.hypot(x-a,z-b)||1);
  const bends=[];
  for(let j=start+1;j<line.length-1;j++){
    const [p,q]=line[j],d=Math.hypot(p-x,q-z);
    if(water(p,q) || crossings.some(([cx,cz])=>Math.hypot(cx-p,cz-q)<7))return line;
    const bow=turn*d*Math.exp(-d/5.6);
    const wave=Math.sin(d*.287+turn)*1.32+.49*Math.sin(d*.61-.5);
    bends.push({j,p,q,h:ground(p,q),shift:bow*(1-d/length)+wave*Math.sin(Math.PI*d/length)});
  }
  // Taper just the constrained bends, so a steep first bank doesn't
  // force the entire low-lying approach into a ruler-straight ditch.
  const result=line.slice();
  let extent=0;
  for(const {j,p,q,h,shift} of bends) {
    let offset=shift;
    for(let pass=0;pass<4;pass++) {
      const xx=p+nx*offset,zz=q+nz*offset;
      const change=Math.abs(ground(xx,zz)-h);
      if(!water(xx,zz) && change<=.031) {
        result[j]=[xx,zz];
        extent=Math.max(extent,Math.abs(offset));
        break;
      }
      offset*=Math.min(.56,.026/change);
    }
  }
  return extent>.17 ? result : line;
}

// The centreline meets the lake exactly. Its outer two vertices can
// still terminate on dry triangles at an oblique shore. Fit each of those
// independently to the last dry sample, without bridging any open water.
export function fitMouth(site,positions,water,ground) {
  const {center,dx,dz,level}=site;
  const spans=[];
  for(const side of [-1,1]) {
    const k=3*(center+side),x=positions[k],z=positions[k+2];
    const across=(x-site.x)*dz-(z-site.z)*dx;
    spans[across<0?0:1]=Math.abs(across);
    if(water(x,z))continue;
    const reach=Math.min(.72,Math.abs(across)*.55);
    let lo=0,hi=0;
    for(let i=1;i<=6;i++){
      const d=reach*i/6;
      if(water(x+dx*d,z+dz*d)){hi=d;break;}
      if(ground(x+dx*d,z+dz*d)>level+.12)break;
      lo=d;
    }
    if(!hi)continue;
    while(hi-lo>.0003){
      const d=(hi+lo)*.5;
      if(water(x+dx*d,z+dz*d))hi=d;
      else lo=d;
    }
    positions[k]=x+dx*lo;
    positions[k+2]=z+dz*lo;
  }
  site.left=spans[0]??0;
  site.right=spans[1]??0;
}

// The 5 m terrain grid can step up between surveyed stations. Pool
// adjacent violators on each wet strip, leaving both ends, the authored
// reaches and crossing fixed. Bias a pool towards the highest obstacle
// to keep a few millimetres of clearance over the distant terrain. The
// walking bed is cut from these same elevations after the mouths weld.
export function settlePools(positions,indices,bedrock,hold) {
  let rows=[];
  const at=i=>positions[3*i+1];
  const correct=(i,delta)=>{
    for(let j=i-1;j<=i+1;j++)positions[3*j+1]+=delta;
  };
  function apply() {
    for(const {first,last,level} of rows){
      if(first===last)continue;
      for(let i=first;i<=last;i+=5) {
        const delta=Math.max(-.024,Math.min(.206,level-at(i)));
        if(Math.abs(delta)>.00001)correct(i,delta);
      }
    }
    rows.length=0;
  }
  function insert(i) {
    const h=at(i);
    let first=i,sum=h,peak=h,level=h;
    while(rows.length && rows.at(-1).level<level) {
      const prior=rows.pop();
      first=prior.first;
      sum+=prior.sum;
      peak=Math.max(peak,prior.peak);
      level=Math.max(peak-.024,sum/(1+(i-first)/5));
    }
    rows.push({first,last:i,peak,sum,level});
  }
  for(let k=0;k<indices.length;k+=12) {
    const i=indices[k]+1;
    if(!k || indices[k-11]+1!==i || indices[k+12]!==indices[k+1] ||
      bedrock[i] || hold(positions[3*i],positions[3*i+2]))apply();
    else insert(i);
  }
  apply();
}

// Each uninterrupted strip is in receiving order. Integrate travel TIME
// instead of multiplying station by the instantaneous speed (which makes
// the current run backwards on the approach to a pool). Store one float
// plus two packed words. No water vertices are rewritten each frame.
export function channelField(positions,indices,wetSides,flowing) {
  const count=positions.length/3;
  let river=new Int8Array(count*4);
  let water=new Uint8Array(count*4);
  let transit=new Float32Array(count);
  let head=0,arrival=0,lastSpeed=0;
  function row(first,tx,tz,grade,exit,length,drop) {
    const p=3*first;
    const half=i=>Math.hypot(positions[p+i]-positions[p+3],positions[p+i+2]-positions[p+5]);
    const width=half(0)/Math.abs(wetSides[first])+half(6)/Math.abs(wetSides[first+2]);
    const k=127/(Math.hypot(tx,tz)||1);
    // Remember a steep run for a few metres below its foot. The tongue
    // thins on the lip, then aerates and excavates a bowl as the grade eases.
    const breadth=ramp(.48,6.2,width);
    const steep=ramp(.11,.52,grade);
    const fall=ramp(.22,.74,grade);
    head=Math.min(1.6,head*Math.exp(-length/(2.85+1.6*breadth))+Math.max(0,drop-length*.18));
    const roller=ramp(.075,1.02,head)*(1-ramp(.07,.5,exit));
    const pocket=.5+.25*Math.sin(positions[p+3]*.13-positions[p+5]*.061)
                    +.25*Math.sin(positions[p+3]*.067+positions[p+5]*.113);
    const pool=breadth*(.34+.66*pocket)*(1-ramp(.018,.19,grade));
    const depth=Math.min(1.17,.143+.07*breadth+.53*pool+.58*roller-.054*fall);
    const speed=(.32+.19*breadth+2.68*Math.sqrt(grade)+.46*steep)*(1-.41*pool)*(1-.29*roller);
    if(length>0)arrival+=2*length/(speed+lastSpeed);
    lastSpeed=speed;
    const a=Math.round(tx*k),b=Math.round(tz*k),g=Math.round(Math.min(1,grade)*127),w=Math.round(Math.min(1,width/16)*127);
    const bottom=byte(depth/1.2),pace=byte(speed/4.5),foam=byte(roller),lip=byte(fall);
    for(let i=first;i<first+5;i++){
      const j=4*i;
      river[j]=a; river[j+1]=b; river[j+2]=g; river[j+3]=w;
      water[j]=bottom; water[j+1]=pace; water[j+2]=foam; water[j+3]=lip;
      transit[i]=arrival;
    }
  }
  // Two wet quads and five vertices per cross-section. Restart at each
  // lake or missing span (including the independently simulated ford).
  let last=-1,dx=0,dz=0,prior=0,distance=0,descent=0;
  for(let i=0;i<indices.length;i+=12) {
    const a=indices[i],b=indices[i+1],p=3*(a+1),q=3*(b+1);
    const x=positions[q]-positions[p],z=positions[q+2]-positions[p+2];
    const length=Math.max(.001,Math.hypot(x,z));
    const drop=positions[p+1]-positions[q+1];
    const tx=x/length,tz=z/length,grade=unit(drop/length);
    if(drop<-.002 && flowing)for(let j=0;j<3;j++)flowing[a+j]=flowing[b+j]=0;
    if(a===last)row(a,tx+dx,tz+dz,(prior+grade)*.5,grade,distance,descent);
    else {
      head=arrival=lastSpeed=0;
      row(a,tx,tz,grade,grade,0,0);
    }
    if(indices[i+12]!==b)row(b,tx,tz,grade,grade,length,drop);
    last=b;dx=tx;dz=tz;prior=grade;distance=length;descent=drop;
  }
  function expand(data,n) {
    const bigger=new data.constructor(n);
    bigger.set(data);
    return bigger;
  }
  return {
    // Junction clipping and the gravel apron interpolate the very same
    // phase coordinates and shade as the original water triangle.
    interpolate(id,a,b,t) {
      if(id>=transit.length) {
        const n=Math.max(id+1,Math.ceil(transit.length*1.24));
        river=expand(river,n*4);water=expand(water,n*4);transit=expand(transit,n);
      }
      transit[id]=transit[a]+(transit[b]-transit[a])*t;
      for(let j=0;j<4;j++){
        river[4*id+j]=Math.round(river[4*a+j]*(1-t)+river[4*b+j]*t);
        water[4*id+j]=Math.round(water[4*a+j]*(1-t)+water[4*b+j]*t);
      }
    },
    attach(geometry) {
      const n=geometry.attributes.position.count;
      geometry.setAttribute('river',new BufferAttribute(river.subarray(0,4*n),4,true));
      geometry.setAttribute('hydraulic',new BufferAttribute(water.subarray(0,4*n),4,true));
      geometry.setAttribute('transit',new BufferAttribute(transit.subarray(0,n),1));
    },
  };
}
