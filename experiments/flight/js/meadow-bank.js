import * as THREE from '../vendor/three.module.js';
import { streambedSurface } from './scenery.js';

// A shallow pilot channel at the rocky cascade. Cut the higher side back to
// the stream floor and feather both ends into the existing drainage profile.
export function cutCascadeBed(lines,meta,bedGrid,hillCell) {
  const cx=3981.79,cz=-5810.36,radius=23,n=128;
  const line=lines?.find(path=>path.some(([x,z])=>Math.abs(x-cx)<.05 && Math.abs(z-cz)<.05));
  if(!line)return null;
  const step=meta.cell/n,columns=(meta.nx-1)*n+1;
  const halfX=(meta.nx-1)*meta.cell/2,halfZ=(meta.ny-1)*meta.cell/2;
  const gridX=x=>(x+halfX)/meta.cell,gridZ=z=>(halfZ-z)/meta.cell;
  const cuts=new Map(),nearest=new Map();
  for(let i=1;i<line.length;i++) {
    const [ax,az]=line[i-1],[bx,bz]=line[i];
    const dx=bx-ax,dz=bz-az,length2=dx*dx+dz*dz;
    if(!length2 || Math.min(ax,bx)>cx+radius || Math.max(ax,bx)<cx-radius ||
       Math.min(az,bz)>cz+radius || Math.max(az,bz)<cz-radius)continue;
    const u0=Math.ceil(gridX(Math.min(ax,bx)-1.7)*n),u1=Math.floor(gridX(Math.max(ax,bx)+1.7)*n);
    const v0=Math.ceil(gridZ(Math.max(az,bz)+1.7)*n),v1=Math.floor(gridZ(Math.min(az,bz)-1.7)*n);
    for(let u=u0;u<=u1;u++)for(let v=v0;v<=v1;v++) {
      const x=u*step-halfX,z=halfZ-v*step;
      const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/length2));
      const px=ax+t*dx,pz=az+t*dz,d=Math.hypot(x-px,z-pz);
      const along=Math.min(1,Math.max(0,(radius-Math.hypot(px-cx,pz-cz))/6));
      const across=Math.min(1,Math.max(0,(1.7-d)/.95));
      const key=v*columns+u;
      if(!along || !across || d>=(nearest.get(key)??Infinity))continue;
      nearest.set(key,d);
      const floor=bedGrid(gridX(px),gridZ(pz))-.14;
      const cut=Math.min(.55,Math.max(0,bedGrid(u/n,v/n)-floor))*along*across;
      const cm=Math.round(100*cut);
      if(cm)cuts.set(key,cm);else cuts.delete(key);
    }
  }
  return streambedSurface(meta,[...cuts],bedGrid,hillCell,null,n);
}

// Excavate from the old water edge to the new toe. The original outer meadow
// supplies the top of the bank, and the unmodified riverbed supplies its foot.
export function cutMeadowBank(rows,meta,bedGrid,base,hillCell,mappedReaches=new Map()) {
  if (!rows?.length && !mappedReaches.size) return null;
  rows=rows ?? [];
  const n=128, step=meta.cell/n, columns=(meta.nx-1)*n+1;
  const halfX=(meta.nx-1)*meta.cell/2, halfZ=(meta.ny-1)*meta.cell/2;
  const xmin=Math.min(...rows.map(p=>p.x))-8, xmax=Math.max(...rows.map(p=>p.x))+8;
  const zmin=Math.min(...rows.map(p=>p.z))-8, zmax=Math.max(...rows.map(p=>p.z))+8;
  const nodes=new Map();
  for(let u=Math.floor((xmin+halfX)/step);u<=Math.ceil((xmax+halfX)/step);u++)
    for(let v=Math.floor((halfZ-zmax)/step);v<=Math.ceil((halfZ-zmin)/step);v++) {
      const x=u*step-halfX,z=halfZ-v*step;
      let nearest=Infinity, depth=0;
      for(let j=1;j<rows.length;j++) {
        const a=rows[j-1],b=rows[j],dx=b.x-a.x,dz=b.z-a.z;
        const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
        const ex=x-a.x-t*dx,ez=z-a.z-t*dz, distance=Math.hypot(ex,ez);
        if(distance>=nearest)continue;
        nearest=distance;
        const signed=ex*(a.nx+t*(b.nx-a.nx))+ez*(a.nz+t*(b.nz-a.nz));
        const retreat=a.retreat+t*(b.retreat-a.retreat);
        const across=Math.max(0,Math.min(1,(.38-signed)/.57));
        const innerFade=Math.max(0,Math.min(1,(retreat+.1-distance)/.7));
        const floor=a.bed+t*(b.bed-a.bed);
        depth=Math.max(0,bedGrid(u/n,v/n)-base-floor)*across*innerFade;
      }
      const cm=Math.round(100*depth);
      if(cm>0)nodes.set(v*columns+u,cm);
    }
  for(const reach of mappedReaches.values()) {
    const [west,east,south,north]=reach.bounds;
    for(let u=Math.floor((west+halfX)/step);u<=Math.ceil((east+halfX)/step);u++)
      for(let v=Math.floor((halfZ-north)/step);v<=Math.ceil((halfZ-south)/step);v++) {
        const {station,cross}=reach.project(u*step-halfX,halfZ-v*step);
        if(Math.abs(cross)>7 || !reach.fade(station))continue;
        const key=v*columns+u,source=bedGrid(u/n,v/n)-base;
        const prior=source-(nodes.get(key)??0)/100;
        const cm=Math.round(100*(source-reach.terrain(station,cross,prior)));
        if(cm)nodes.set(key,cm);else nodes.delete(key);
      }
  }
  return streambedSurface(meta,[...nodes],bedGrid,hillCell,null,n);
}

// Flat ribbons form the hanging blades and scalloped moss mats. Their roots
// sit on the dry cap. Only their tips reach out across the exposed soil.
export function makeBankFringe(rows,ground,hash) {
  const positions=[],rgb=[],colors=[],indices=[];
  const c=new THREE.Color();
  function vertex(x,y,z,hex) {
    const id=positions.length/3;
    positions.push(x,y,z);
    c.setHex(hex);rgb.push(c.r,c.g,c.b);
    colors.push([hex>>16,(hex>>8)&255,hex&255]);
    return id;
  }
  for(let j=1;j<rows.length;j++) {
    const a=rows[j-1],b=rows[j];
    if(a.retreat<2.8 || b.retreat<2.8)continue;
    const span=Math.hypot(b.x-a.x,b.z-a.z), count=Math.ceil(span/.39);
    for(let k=0;k<count;k++) {
      const t=(k+.4)/count,x=a.x+t*(b.x-a.x),z=a.z+t*(b.z-a.z);
      const nx=a.nx+t*(b.nx-a.nx),nz=a.nz+t*(b.nz-a.nz);
      const seed=hash(x,z), patch=Math.sin((a.station+t*(b.station-a.station))*1.17);
      const rootX=x+nx*.56,rootZ=z+nz*.56,rootY=ground(rootX,rootZ)+.025;
      const drop=Math.min(.68,rootY-ground(x-nx*.55,z-nz*.55)-.1);
      if(drop<.14)continue;
      const point=(along,out,up,col)=>vertex(rootX+nz*along+nx*out,rootY+up,rootZ-nx*along+nz*out,col);
      if(patch>-.38) {
        const width=.18+.17*seed, moss=seed>.45?0x798043:0x5c6836;
        const l=point(-width,.04,.03,moss),r=point(width,.05,.03,moss);
        const m=point(-width*.72,-.51,-.06,moss),n=point(width*.83,-.52,-.07,moss);
        const tip=point(.06,-.66,-drop*(.40+.53*seed),0x485532);
        indices.push(l,m,r,r,m,n,m,tip,n);
      }
      if(seed<.26 || patch<-.78)continue;
      for(let blade=0;blade<10;blade++) {
        const f=hash(j+blade*19,k+3), fan=(f-.5)*.76;
        const reach=.32+.55*hash(blade+x,z),h=.14+.24*f;
        const straw=blade%3===0?0xb2a16a:0x7c8047;
        const root=point(fan*.21,.05,0,straw),l=point(fan*.6-.028,-reach*.47,h,straw);
        const r=point(fan*.6+.028,-reach*.47,h,straw),tip=point(fan,-reach,-drop*(.24+.55*f),straw);
        indices.push(root,l,r,l,tip,r);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(indices);g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
  mesh.name='Meadow bank grass and moss';mesh.userData.colors=colors;
  return mesh;
}
