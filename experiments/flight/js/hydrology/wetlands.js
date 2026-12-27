import { COVER } from '../scenery.js';
import { wetlandWays } from './wetland-shapes.js';

const unit=x=>Math.max(0,Math.min(1,x));
const ramp=(a,b,t)=>{const f=unit((t-a)/(b-a));return f*f*(3-2*f);};
const byte=x=>Math.round(255*unit(x));
const obstructed=code=>code===COVER.built || code===COVER.bare || code===COVER.agriculture;

// D8 contributing cells on the game's elevation grid. No uphill links,
// no filling sinks, no routing through lake surfaces. The graph is acyclic
// because every link descends. A linear queue avoids sorting the terrain.
export function accumulation({nx,ny},height,water) {
  const n=nx*ny, area=new Uint32Array(n), target=new Int32Array(n).fill(-1);
  const head=new Uint8Array(n), order=new Uint32Array(n);
  const step=[-nx-1,-nx,-nx+1,-1,1,nx-1,nx,nx+1];
  for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++) {
    const i=y*nx+x;
    if(water[i])continue;
    let best=0;
    for(const d of step){
      const slope=(height[i]-height[i+d])*(Math.abs(d)===1 || Math.abs(d)===nx ? 1 : Math.SQRT1_2);
      if(slope>best){best=slope;target[i]=i+d;}
    }
    if(target[i]>=0)head[target[i]]++;
  }
  let count=0;
  for(let i=0;i<n;i++) {
    area[i]=water[i]?0:1;
    if(!head[i])order[count++]=i;
  }
  for(let k=0;k<count;k++) {
    const i=order[k],j=target[i];
    if(j<0)continue;
    area[j]+=area[i];
    if(--head[j]===0)order[count++]=j;
  }
  return area;
}

function polygon([id,kind,points]){
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(let j=0;j<points.length;j+=2){
    left=Math.min(left,points[j]);right=Math.max(right,points[j]);
    top=Math.min(top,points[j+1]);bottom=Math.max(bottom,points[j+1]);
  }
  function distance(x,z) {
    let inside=false, d=Infinity;
    for(let i=0,j=points.length-2;i<points.length;j=i,i+=2){
      const a=points[i],b=points[i+1],dx=points[j]-a,dz=points[j+1]-b;
      if((b>z)!==(points[j+1]>z) && x<a+dx*(z-b)/dz)inside=!inside;
      const t=unit(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1));
      d=Math.min(d,(x-a-dx*t)**2+(z-b-dz*t)**2);
    }
    return Math.sqrt(d)*(inside?-1:1);
  }
  return {id,kind,left,right,top,bottom,distance};
}

const outlines=wetlandWays.map(polygon);
export function mappedWetland(x,z) {
  for(const r of outlines){
    if(x<r.left || x>r.right || z<r.top || z>r.bottom)continue;
    if(r.distance(x,z)<=0)return r;
  }
}

// Same metre-space field as the terrain shader. The quiet hollows
// lengthen into swales, with low, mossy rafts around the ragged edges.
export function hollowAt(x,z,noise) {
  const fold=noise(x*.049,z*.049);
  const a=.78*x+.63*z,b=.78*z-.63*x;
  const band=noise(a*.104+.81*fold,b*.228+1.32*fold);
  return .26*fold+.48*band+.26*noise(x*.425+.63*band,z*.425-.44*band);
}

export function createWetlands({meta,heights,water,cover,drainage,banks,noise,lowland,levels,waterAt}) {
  const {nx,ny,cell,originX=(nx-1)/2}=meta, mid=(ny-1)/2,n=nx*ny;
  const area=accumulation(meta,heights,water);
  const field=new Uint8Array(n),mapped=new Uint8Array(n),grid=waterAt ? new Uint8Array(n) : field;
  const channels=new Uint8Array(n),outlets=new Uint8Array(n),marsh=new Uint8Array(n);
  function region(left,top,right,bottom,visit) {
    const a=Math.max(0,Math.ceil(originX+left/cell)),b=Math.min(nx-1,Math.floor(originX+right/cell));
    const c=Math.max(0,Math.ceil(mid-bottom/cell)),d=Math.min(ny-1,Math.floor(mid-top/cell));
    for(let y=c;y<=d;y++)for(let x=a;x<=b;x++)visit(y*nx+x,(x-originX)*cell,(mid-y)*cell);
  }
  for(const r of outlines){
    region(r.left-44,r.top-44,r.right+44,r.bottom+44,(i,x,z)=>{
      mapped[i]=Math.max(mapped[i],byte(1-ramp(-9,44,r.distance(x,z))));
    });
  }
  function spread(pixels,x,z,radius,core) {
    region(x-radius,z-radius,x+radius,z+radius,(i,u,v)=>{
      pixels[i]=Math.max(pixels[i],byte(1-ramp(core,radius,Math.hypot(u-x,v-z))));
    });
  }
  // Several prepared lines reuse their receiving course. Maxima keep
  // duplicates from turning one mapped terminus into a giant floodplain.
  for(const [id,line] of (drainage?.lines??[]).entries()){
    if(!line.length)continue;
    for(let k=0;k<line.length;k++){
      const [x,z]=line[k],[u,v]=line[k+1]??line[k];
      const count=Math.max(1,Math.ceil(Math.hypot(u-x,v-z)/18));
      for(let j=0;j<count;j++)spread(channels,x+(u-x)*j/count,z+(v-z)*j/count,69,13);
    }
    if(drainage.outlets?.[id]?.type==='wetland')spread(outlets,...line.at(-1),113,39);
  }
  for(let i=0;i<n;i++){
    if(cover?.[i]===COVER.pasture)spread(marsh,(i%nx-originX)*cell,(mid-Math.floor(i/nx))*cell,76,22);
  }
  for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++) {
    const i=y*nx+x,code=cover?.[i];
    // A 40 m lake sample can share its cell with a dry peat tongue. Let
    // the landing signal interpolate across that corner. The actual
    // lake mask below and the clipped land mesh still bound the peat.
    if(obstructed(code) || (water[i] && (!waterAt || !(outlets[i] || marsh[i] || mapped[i] || lowland?.[i]))))continue;
    const h=heights[i];
    const gradient=Math.hypot(heights[i+1]-heights[i-1],heights[i+nx]-heights[i-nx])/(2*cell);
    const flat=1-ramp(.034,.172,gradient);
    const hollow=(heights[i+1]+heights[i-1]+heights[i+nx]+heights[i-nx])*.25-h;
    const bowl=ramp(-1.3,2.9,hollow);
    const gathering=ramp(2,42,area[i]);
    const seep=noise(x*.413+35.5,y*.39+6.1);
    const lake=banks.owner[i],distance=Math.sqrt(banks.nearest[i])*cell;
    const shelf=lake<0?0:(1-ramp(16,111,distance))*(1-ramp(.85,5.5,Math.abs(h-levels[lake])));
    const valley=channels[i]/255;
    const shelter=.25+.25*bowl+.28*seep+.28*gathering;
    const runoff=Math.max(.89*shelf,valley*.91)*shelter;
    const sink=gathering*bowl*(.46+.39*seep);
    const open=code===COVER.nativeForest || code===COVER.plantation ? .28 : 1;
    const probable=Math.max(runoff,sink)*open*flat*(1-.62*banks.rock[i]);
    const known=Math.max(mapped[i],marsh[i]*.94,lowland?.[i]??0)/255;
    // Where a mapped course ends in a wetland, recharge a small receiving
    // swale. Its hollows can stay wet between storms. Avoid painting water
    // across a rising valley wall or onto scree beside the outlet.
    const fan=outlets[i]/255*(1-.072*seep)*(1-ramp(.079,.21,gradient))*(1-.74*ramp(.5,.88,banks.rock[i]));
    const damp=Math.max(probable,fan,known*(1-ramp(.065,.265,gradient))*(.84+.16*seep));
    grid[i]=byte(damp*(1-ramp(4400,4560,h)));
    if(!water[i])field[i]=grid[i];
  }
  function at(x,z) {
    const u=originX+x/cell,v=mid-z/cell;
    if(u<0 || v<0 || u>=nx-1 || v>=ny-1)return 0;
    const a=Math.floor(u),b=Math.floor(v),i=b*nx+a,s=u-a,t=v-b;
    const amount=((grid[i]*(1-s)+grid[i+1]*s)*(1-t)+(grid[i+nx]*(1-s)+grid[i+nx+1]*s)*t)/255;
    if(amount && waterAt && (water[i] || water[i+1] || water[i+nx] || water[i+nx+1]) && waterAt(x,z))return 0;
    return amount;
  }
  function saturation(x,z,wetness=0) {
    const amount=at(x,z);
    return amount<.1 ? 0 : unit(amount*(.63+.73*hollowAt(x,z,noise)+.16*wetness));
  }
  // Provenance is queried separately from the fuzzy planting / rendering
  // mask. A feathered neighbour is never described as inside a mapped way.
  function describe(x,z,wetness=0) {
    const u=Math.round(originX+x/cell),v=Math.round(mid-z/cell);
    if(u<0 || v<0 || u>=nx || v>=ny)return null;
    const i=v*nx+u,way=mappedWetland(x,z),esa=cover?.[i]===COVER.pasture;
    const source=way?'OpenStreetMap':esa?'ESA WorldCover':outlets[i]>85?'Drainage outlet':
      channels[i]>79?'Stream valley':banks.owner[i]>=0?'Lake margin':'Terrain hollow';
    return {source,mapped:!!way || esa,way:way?.id,kind:way?.kind,worldCover:esa,
      saturation:saturation(x,z,wetness),potential:at(x,z),cells:area[i],lake:banks.owner[i]};
  }
  // Plant generation always samples the dry reference. Only live
  // footprints, surface water and the field study add storm storage.
  return {field,grid,at,saturation,describe,charge:0};
}
