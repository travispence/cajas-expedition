// Reconnect the centre of every independent Stage 34 spray to a plausible
// leader. Reuse the same little branch network for different growth seasons.
import {DataTexture,Vector3} from '../vendor/three.module.js';


// The original 12 × 9 shoot sheet was grown in 200-unit squares in
// Taller del Páramo (lab/naturalist/paperwood/atlas.mjs, seed 7684).
// Recover the axes of those same leaflets for the field lens. Ink draws
// consume random numbers too. No second set of leaves or imported image.
export function paperLeaflets(add){
  let state=7684;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  for(let row=0;row<9;row++)for(let col=0;col<12;col++){
    const lean=(rand()-.5)*.43,n=4+Math.floor(rand()*3);
    for(let a=0;a<n;a++){
      const ratio=a/(n-1),axis=lean+(ratio-.5)*(1.77+.41*rand());
      const reach=61+61*Math.sin(Math.PI*ratio)+rand()*14;
      const x=100-lean*84+(rand()-.5)*8,y=189-8*rand();
      rand(); // illumination of this shoot
      const count=6+Math.floor(rand()*4),cs=Math.cos(axis),sn=Math.sin(axis);
      for(let i=0;i<=count;i++){
        const t=(i+1)/(count+1),wiggle=Math.sin(5*t)*3;
        const px=x+cs*wiggle+sn*t*reach,py=y+sn*wiggle-cs*t*reach;
        const angle=axis+(i===count ? .03 : (i%2?-1:1)*(.55+rand()*.92));
        const scale=(.76+.44*rand())*(1.2-.27*t);
        const pairs=rand()<.17?1:rand()<.68?2:3;
        const length=scale*(pairs===3?28:pairs===2?22:15);
        rand(); // base pigment
        const breadth=scale*(2.9+rand()*1.4);
        const dx=Math.sin(angle),dy=-Math.cos(angle);
        for(let k=0;k<pairs;k++){
          const stem=length*(.35+.51*k/pairs);
          for(const side of [-1,1]){
            const size=(pairs===3&&!k?.72:1)*(.85+rand()*.25);
            const a=angle+side*(.72+.53*rand());
            rand();rand(); // side light, gloss
            add(col,row,px+stem*dx,py+stem*dy,a,12.6*size*scale,breadth*size);
          }
        }
        add(col,row,px+length*dx,py+length*dy,angle+(rand()-.5)*.43,14*scale,breadth);
        rand();
      }
    }
  }
}

// At high magnification one texel in a shoot can span a dozen pixels.
// Each square keeps the last four blades to cover it, in paint order.
// A half-shoot fits in 255 entries, so four indices fit in one texel.
// The final 144 rows hold anchors, directions and sizes. 2.11 MiB.
const side=64,width=12*side,rows=9*side,pitch=200/side;
export function paperIndex(){
  const table=width*rows;
  const bytes=new Uint8Array(4*width*(rows+144));
  const counts=new Uint16Array(9*24);
  paperLeaflets((col,row,x,y,angle,length,breadth)=>{
    const dx=Math.sin(angle),dy=-Math.cos(angle);
    const endX=x+length*dx,endY=y+length*dy;
    const left=Math.max(1,Math.floor((Math.min(x,endX)-breadth)/pitch));
    const right=Math.min(side-2,Math.floor((Math.max(x,endX)+breadth)/pitch));
    const top=Math.max(1,Math.floor((Math.min(y,endY)-breadth)/pitch));
    const bottom=Math.min(side-2,Math.floor((Math.max(y,endY)+breadth)/pitch));
    for(let half=0;half<2;half++){
      const start=Math.max(half*side/2,left),end=Math.min((half+1)*side/2-1,right);
      if(end<start || bottom<top)continue;
      const page=row*24+col*2+half,id=++counts[page];
      if(id>255)throw Error('The shoot sheet exceeds its index');
      const k=table*4+(page*256+id)*8;
      const u=Math.round((x+64)*128),v=Math.round((y+64)*128);
      bytes[k]=u;bytes[k+1]=u>>8;bytes[k+2]=v;bytes[k+3]=v>>8;
      bytes[k+4]=Math.round(127*dx+128);bytes[k+5]=Math.round(127*dy+128);
      bytes[k+6]=Math.round(length*10);bytes[k+7]=Math.round(breadth*32);
      for(let j=top;j<=bottom;j++)for(let i=start;i<=end;i++){
        const a=(i+.5)*pitch-x,b=(j+.5)*pitch-y;
        const s=a*dx+b*dy,d=Math.abs(b*dx-a*dy);
        if(Math.max(-s,s-length,d-breadth)>pitch*.71)continue;
        const p=4*((row*side+j)*width+col*side+i);
        bytes[p+3]=bytes[p+2];bytes[p+2]=bytes[p+1];
        bytes[p+1]=bytes[p];bytes[p]=id;
      }
    }
  });
  const map=new DataTexture(bytes,width,rows+144);
  map.name='Polylepis · leaflet axes';
  map.needsUpdate=true;
  return map;
}

const up=new Vector3(0,1,0),east=new Vector3(1,0,0);
const stems=new WeakMap();
const point=()=>new Vector3();

// Several nearby cards make one bunch. Shrink the catchment on the outside,
// where an isolated floating leaf fan would be visible through a crown gap.
function clusters(crown){
  const list=[],grid=new Map(),pos=crown.attributes.position;
  const cell=x=>Math.floor(x/.044);
  const key=(x,y,z)=>x*65536+y*256+z;
  for(let i=0;i<pos.count;i+=4){
    const p=point().fromBufferAttribute(pos,i).lerp(point().fromBufferAttribute(pos,i+2),.5);
    const x=cell(p.x),y=cell(p.y),z=cell(p.z);
    let closest,d=.039**2;
    for(let a=x-1;a<=x+1;a++)for(let b=y-1;b<=y+1;b++)for(let c=z-1;c<=z+1;c++){
      const other=grid.get(key(a,b,c));
      if(!other)continue;
      const dd=p.distanceToSquared(other.p);
      if(dd<d){closest=other;d=dd;}
    }
    if(!closest){
      closest={p,total:point(),n:0};
      list.push(closest);grid.set(key(x,y,z),closest);
    }
    closest.total.add(p);closest.n++;
  }
  for(const c of list)c.p=c.total.multiplyScalar(1/c.n);
  return list;
}

export function twigScaffold(axes,crown){
  if(stems.has(crown))return stems.get(crown);
  const bunches=clusters(crown),wood=axes.flat(),network=[];
  const branch=new Map();
  for(const axis of axes)for(const r of axis)branch.set(r,axis);
  for(const node of bunches){
    let d=Infinity;
    for(const r of wood){
      const dd=node.p.distanceToSquared(r.center);
      if(dd<d){node.base=r.center;node.ring=r;d=dd;}
    }
    node.d=d;node.tips=0;
  }
  // Lean toward an established route outward as long as it doesn't double
  // back over the wood. The distance order rules out a cycle.
  bunches.sort((a,b)=>a.d-b.d);
  for(const node of bunches){
    let best=node.d;
    for(const prev of network){
      const distance=prev.p.distanceToSquared(node.p);
      const score=distance*1.18+prev.d*.14;
      if(score<best&&prev.tips<4){
        best=score;
        node.base=prev.p;
        node.parent=prev;
      }
    }
    if(node.parent)node.parent.tips++;
    network.push(node);
  }
  for(let i=network.length-1;i>=0;i--){
    const node=network[i];
    node.load=(node.load??0)+Math.sqrt(node.n);
    if(node.parent)node.parent.load=(node.parent.load??0)+node.load;
  }
  // The last ring on a baked axis is often only .0002 tree heights
  // across. Walk back a short way on that same limb until it can carry
  // this shoot. Never jump onto a nearby branch across a canopy opening.
  for(const node of network){
    const desired=Math.min(.00245,.00046*Math.sqrt(node.load));
    if(!node.parent){
      const axis=branch.get(node.ring);
      const origin=node.ring.center;
      let best=Infinity;
      for(const ring of axis){
        const travel=origin.distanceTo(ring.center);
        if(travel>.071)continue;
        const reach=ring.center.distanceTo(node.p);
        const shortage=Math.max(0,1-.74*ring.radius/desired);
        const score=reach+.39*travel+.13*shortage;
        if(score<best){node.ring=ring;best=score;}
      }
      node.base=node.ring.center;
    }
    const support=node.parent?node.parent.tipRadius:node.ring.radius;
    node.radius=Math.min(desired,support*(node.parent?.tips===1?.99:.8));
    node.tipRadius=node.radius*(node.tips===0?.61:node.tips===1?.92:.86);
  }
  stems.set(crown,network);
  return network;
}

// Very fine wood is a tapered triangular cross-section. Unlike a flat
// strip it still reads from a second viewing angle.
function sprig(mesh,a,b,r0,r1,tint){
  const {add,quad}=mesh;
  const dir=point().subVectors(b,a).normalize();
  const perp=point().crossVectors(dir,Math.abs(dir.y)<.94?up:east).normalize();
  const normal=point().crossVectors(dir,perp).normalize();
  const index=[];
  for(let i=0;i<3;i++){
    const angle=i*Math.PI*2/3;
    const axis=perp.clone().multiplyScalar(Math.cos(angle)).addScaledVector(normal,Math.sin(angle));
    index.push(add(a.clone().addScaledVector(axis,r0),.72+.22*axis.y,tint,3));
    add(b.clone().addScaledVector(axis,r1),.94+.24*axis.y,tint,3);
  }
  for(let i=0;i<3;i++){
    const c=index[i],d=index[(i+1)%3];quad(c,d,c+1,d+1);
  }
}

// Follow one transported cross-section around the elbow. Independently
// oriented cones used to leave an open wedge at every change of direction.
function sapwood(mesh,base,mid,tip,r0,r1,tint){
  const {add,quad}=mesh;
  const axis=point().subVectors(tip,base).normalize();
  const side=point().crossVectors(axis,Math.abs(axis.y)<.94?up:east).normalize();
  const steps=r0>.0009?4:2,sides=r0>.00094?5:3;
  let last;
  for(let j=0;j<=steps;j++){
    const t=j/steps;
    const a=base.clone().lerp(mid,t),b=mid.clone().lerp(tip,t);
    const along=b.clone().sub(a).normalize();
    const centre=a.lerp(b,t);
    const normal=point().crossVectors(along,side).normalize();
    const across=point().crossVectors(normal,along).normalize();
    const radius=(r0+(r1-r0)*t)*(1-.11*Math.sin(Math.PI*t));
    const row=[];
    for(let i=0;i<sides;i++){
      const angle=i*Math.PI*2/sides;
      const radial=across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(normal,Math.sin(angle));
      row.push(add(centre.clone().addScaledVector(radial,radius),.74+.19*t+.29*radial.y,tint,3));
    }
    if(last)for(let i=0;i<sides;i++){
      const k=(i+1)%sides;
      quad(last[i],last[k],row[i],row[k]);
    }
    last=row;
  }
}

export function terminalShoots(mesh,axes,crown,roll){
  const network=twigScaffold(axes,crown),buds=[];
  for(const node of network){
    const {base,p}=node;
    const dist=base.distanceTo(p);
    if(dist<.00001)continue;
    const branch=p.clone().sub(base).normalize();
    const cross=point().crossVectors(branch,east).normalize();
    const mid=base.clone().lerp(p,.41+roll()*.22).addScaledVector(cross,(roll()-.5)*dist*.33);
    mid.y-=dist*.064;
    const colour=roll()<.6?0x71533b:0x665039;
    sapwood(mesh,base,mid,p,node.radius,node.tipRadius,colour);
    if(node.tips===0&&p.y>.20){
      const aim=branch.lerp(up,.23).normalize();
      const end=p.clone().addScaledVector(aim,.009+roll()*.013);
      const budWidth=Math.min(.00045,node.tipRadius*.92);
      sprig(mesh,p,end,budWidth,budWidth*.64,0x83532f);
      buds.push({root:p,tip:end,axis:aim});
    }
  }
  return buds;
}


// A complete leaf has a terminal leaflet as well as its lateral pairs.
// This is a mixed genus study. It does not assign the trees to a species.
function blade(mesh,foot,forward,cross,length,width,tint,roll){
  const {add,indices}=mesh;
  const curl=.1*roll();
  const c=forward.clone().multiplyScalar(length),w=cross.clone().multiplyScalar(width);
  const n=point().crossVectors(cross,forward).normalize();
  const pt=(t,x,z)=>foot.clone().addScaledVector(c,t).addScaledVector(w,x)
    .addScaledVector(n,length*(z-curl*t*t));
  const a=add(foot,.59,tint,4,.5,0);
  add(pt(.44,-1,-.06),.9,tint,4,0,.44);
  add(pt(.51,0,.035),1.04,tint,4,.5,.51);
  add(pt(.46,.92,-.085),.84,tint,4,1,.46);
  add(pt(.88,-.69,-.025),.94,tint,4,.16,.88);
  add(pt(.93,0,-.035),1.09,tint,4,.5,.93);
  add(pt(.85,.77,-.007),.97,tint,4,.84,.85);
  add(pt(1,-.33,-.038),1.06,tint,4,.34,1);
  add(pt(.99,.37,-.021),1.06,tint,4,.68,1);
  indices.push(a,a+2,a+1, a,a+3,a+2, a+1,a+2,a+4, a+4,a+2,a+5,
    a+2,a+3,a+6, a+2,a+6,a+5, a+4,a+5,a+7, a+5,a+6,a+8);
}

function leaf(mesh,foot,forward,n,pairs,tint,length,roll){
  const side=point().crossVectors(forward,n).normalize();
  const tip=foot.clone().addScaledVector(forward,length);
  sprig(mesh,foot,tip,.00021,.000089,0x96a65f);
  const scale=pairs===1?.67:pairs===2?.52:.39;
  for(let i=0;i<pairs;i++){
    const at=foot.clone().lerp(tip,.33+.57*i/pairs);
    const dimension=length*scale*(.81+.25*roll())*(pairs===3&&i===0?.78:1);
    for(const k of [-1,1]){
      const dir=side.clone().multiplyScalar(k).addScaledVector(forward,.53+.36*roll())
        .addScaledVector(n,.09+roll()*.38).normalize();
      const arm=point().crossVectors(dir,n).normalize();
      blade(mesh,at,dir,arm,dimension,dimension*(.23+roll()*.082),tint,roll);
    }
  }
  const l=length*scale*(.89+.21*roll());
  blade(mesh,tip,forward,side,l,l*.282,tint,roll);
}

export function compoundLeaves(mesh,buds,roll){
  const study=[],counts={3:0,5:0,7:0};
  for(const bud of buds){
    const {root,tip,axis}=bud;
    const across=point().crossVectors(axis,Math.abs(axis.y)<.93?up:east).normalize();
    const phase=roll()*Math.PI*2;
    const count=2+Math.floor(roll()*2);
    const pairs=roll()<.22?1:roll()>.63?3:2;
    for(let j=0;j<count;j++){
      const at=root.clone().lerp(tip,.52+.48*j/(count-1));
      const fan=across.clone().applyAxisAngle(axis,phase+2.40*j);
      const dir=axis.clone().multiplyScalar(.43+j*.32).addScaledVector(fan,.97)
        .addScaledVector(up,.31).normalize();
      const side=point().crossVectors(dir,Math.abs(dir.y)<.9?up:fan).normalize();
      const normal=point().crossVectors(side,dir).applyAxisAngle(dir,(roll()-.5)*1.68).normalize();
      const tint=roll()>.90?0x8e9941:roll()<.26?0x435b25:0x476637;
      const length=(pairs===1?.0057:pairs===2?.0085:.0103)*(.79+roll()*.28);
      leaf(mesh,at,dir,normal,pairs,tint,length,roll);
      counts[1+pairs*2]++;
    }
    study.push(tip);
  }
  // Use the same four exposed endpoints for the independent plate views.
  const exposed=[[.25,.13],[.82,.37],[2.8,-.22],[1.65,.19]].map(([yaw,tilt])=>{
    const view=new Vector3(Math.sin(yaw)*Math.cos(tilt),Math.sin(tilt),Math.cos(yaw)*Math.cos(tilt));
    return study.reduce((a,b)=>a.dot(view)>b.dot(view)?a:b,study[0]??point()).toArray();
  });
  return {study:exposed,counts};
}

