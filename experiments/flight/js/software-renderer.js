import { matShelter, softwareBeds } from './illincocha/milfoil.js';
import { bedRange } from './lake-bed.js';
import { boltSegments } from './lightning.js';
import { drawWildFlora } from './wild-flora.js';
import { paintSoftwareSky } from './night-renderer.js';
import {rootRank} from './vegetation/quality.js';
import {windAt} from './landscape-weather.js';
import {FLOW} from './weather-field.js';
import { PLANT } from './plant-art.js';
import * as THREE from '../vendor/three.module.js';

// A deliberately simpler compatibility renderer. It samples the supplied DEM,
// projects the real clipped lake meshes, and uses the same Three.js camera.
// It also serves browsers that can only execute WebGL on the CPU.
const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
const depthRanges = [500, 1250, 3125, 7800, 19500, Infinity];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = color => {
  const c = color.clone().convertLinearToSRGB();
  return [c.r * 255, c.g * 255, c.b * 255];
};
const white = new THREE.Color(0xffffff);
const wildlifeFaceColours = new WeakMap();

function actorFaceColour(material, vertexColours, a, b, c) {
  const colour = material.color?.clone() ?? new THREE.Color('#d5d4c4');
  if (material.vertexColors && vertexColours) {
    colour.multiply(new THREE.Color().setRGB(
      (vertexColours.getX(a) + vertexColours.getX(b) + vertexColours.getX(c)) / 3,
      (vertexColours.getY(a) + vertexColours.getY(b) + vertexColours.getY(c)) / 3,
      (vertexColours.getZ(a) + vertexColours.getZ(b) + vertexColours.getZ(c)) / 3,
      THREE.LinearSRGBColorSpace,
    ));
  }
  return rgb(colour);
}

const waterColors = Array.from({length: 256}, (_, i) => {
  const bank = clamp((i - 32) / 216, 0, 1);
  const shelf = bank * bank * (3 - 2 * bank);
  const t = clamp((bank - .015) / .15, 0, 1);
  const wetEdge = 1 - t * t * (3 - 2 * t);
  return mix([91 - 65*shelf, 119 - 56*shelf, 106 - 31*shelf], [62, 66, 52], wetEdge * .8);
});

// The software rasterizer already computes an 8-bit shore-distance index.
// Decode the horizon texture's second channel once, outside the pixel loop.
function bedCurves(rows) {
  if(!rows)return null;
  const {data,width,height}=rows;
  return Array.from({length:height},(_,id)=>Float32Array.from({length:256},(_,i)=>{
    const u=clamp((i-32)/216,0,1)*(width-1), x=Math.floor(u), k=(id*width+x)*2+1;
    const depth=data[k]+(u-x)*(data[x<width-1?k+2:k]-data[k]);
    return depth*bedRange/255;
  }));
}

// Reuse one tile of submerged stones on every lake. Ripple displacement
// comes from the same wave samples as the highlights above them.
function lakeStones() {
  const tile=new Uint8Array(256*256);
  let state=30491;
  const random=()=>((state=Math.imul(1664525,state)+1013904223)>>>0)/4294967296;
  for(let i=0;i<1380;i++){
    const x=Math.floor(random()*256),z=Math.floor(random()*256);
    const light=10+random()*16,stretch=.58+random()*1.18,r=2.4+random()*3.5;
    for(let v=-8;v<=8;v++)for(let u=-8;u<=8;u++){
      const k=(((z+v)&255)<<8)+((x+u)&255);
      const tone=light*(1-(u*u/stretch+v*v*stretch)/(r*r));
      if(tone>tile[k])tile[k]=tone;
    }
  }
  return tile;
}
const packed = color => (255 << 24) | (clamp(Math.round(color[2]), 0, 255) << 16) | (clamp(Math.round(color[1]), 0, 255) << 8) | clamp(Math.round(color[0]), 0, 255);

// A small tile of periodic value noise for the Canvas sky. Sampling along
// the camera ray keeps the cloud field anchored when the player turns.
function cloudTile() {
  const tile=new Uint8Array(256*256);
  let seed=9137;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const smooth=t=>t*t*(3-2*t);
  for(let size=4;size<=64;size*=2){
    const grid=Float32Array.from({length:size*size},random);
    for(let y=0;y<256;y++){
      const v=y*size/256, row=Math.floor(v)*size, next=(row+size)%grid.length;
      const fy=smooth(v%1);
      for(let x=0;x<256;x++){
        const u=x*size/256, j=Math.floor(u), k=(j+1)%size, fx=smooth(u%1);
        const a=grid[row+j]*(1-fx)+grid[row+k]*fx;
        const b=grid[next+j]*(1-fx)+grid[next+k]*fx;
        tile[y*256+x]+=Math.floor((a*(1-fy)+b*fy)*512/size);
      }
    }
  }
  return tile;
}

function sampleTile(tile,x,y){
  const i=Math.floor(x), j=Math.floor(y), u=i&255, v=(j&255)<<8;
  const next=(i+1)&255, row=((j+1)&255)<<8;
  const a=tile[v+u]+(x-i)*(tile[v+next]-tile[v+u]);
  const b=tile[row+u]+(x-i)*(tile[row+next]-tile[row+u]);
  return a+(y-j)*(b-a);
}

// Cache a short length of the selected tracks in world metres. Repainting
// every eight metres keeps route geometry out of the scan conversion loop.
// Share the trail cache with two optional fields on the closest 64 m.
// Compute distance to the *fitted* shoreline, including coves smaller than
// a 5 m lake atlas cell. No water queries during scan conversion.
function nearWater(target,mask,x,z) {
  const {world,waterSurface}=target, edges=waterSurface?.edges;
  mask.coast=null;
  mask.join=null;
  mask.mire=null;
  if(edges){
    const {cell,nx,ny,originX=(nx-1)/2}=world.meta;
    const gx=originX+x/cell,gy=(ny-1)*.5-z/cell;
    const radius=43/cell;
    for(let i=0;i<edges.length;i+=5){
      const ax=edges[i]-gx,ay=gy-edges[i+1],bx=edges[i+2]-gx,by=gy-edges[i+3];
      if(Math.min(ax,bx)>radius || Math.max(ax,bx)<-radius ||
         Math.min(ay,by)>radius || Math.max(ay,by)<-radius)continue;
      const a=128+4*ax*cell,b=128+4*ay*cell,u=(bx-ax)*cell*4,v=(by-ay)*cell*4;
      const left=Math.max(0,Math.floor(a+Math.min(0,u))-32),right=Math.min(255,Math.ceil(a+Math.max(0,u))+32);
      const top=Math.max(0,Math.floor(b+Math.min(0,v))-32),bottom=Math.min(255,Math.ceil(b+Math.max(0,v))+32);
      if(right<left || bottom<top)continue;
      if(!mask.coast)mask.coast=(mask.distances??=new Uint8Array(65536)).fill(255);
      const inverse=1/(u*u+v*v||1);
      for(let j=top;j<=bottom;j++)for(let k=left;k<=right;k++) {
        const t=clamp(((k-a)*u+(j-b)*v)*inverse,0,1);
        const d2=(k-a-t*u)**2+(j-b-t*v)**2;
        if(d2<1024){
          const q=j*256+k;
          mask.coast[q]=Math.min(mask.coast[q],Math.round(7.97*Math.sqrt(d2)));
        }
      }
    }
  }
  if(mask.coast && target.streamSurface) {
    // One nearby inlet or outlet on software graphics. Cache the search
    // with the shore tile, leaving the current itself on the river clock.
    let best=38*38;
    for(const site of world.streams?.lakeJoins??[]) {
      const distance=(site.x-x)**2+(site.z-z)**2;
      if(site.width<=.04 || distance>=best)continue;
      best=distance;
      mask.join={site,x:site.x-x,z:site.z-z};
    }
  }
  if(world.wetlands){
    for(let j=0;j<256;j+=32)for(let i=0;i<256;i+=32){
      const x0=x+i*.25-32,z0=z+j*.25-32;
      if(world.wetlands.at(x0+4,z0+4)<.09)continue;
      if(!mask.mire)mask.mire=(mask.pools??=new Uint8Array(65536)).fill(0);
      for(let k=0;k<32;k++)for(let l=0;l<32;l++)
        mask.mire[(j+k)*256+i+l]=Math.round(255*world.wetlands.saturation(x0+l*.25,z0+k*.25));
    }
  }
}

const treadScale=8, treadSize=512;
// Reuse the actual, cuttable tree sites. Cache the crown mask beside the
// tread, so it only changes on an 8 m crossing or a change to the trees.
export function canopyMask(mask,world){
  const flora=world.wildFlora;
  if(!world.vegetationEnabled || !flora?.cell)return null;
  const revision=world.plantCuts?.footprintRevision, policy=world.vegetation?.current?.version;
  if(mask.treeX===mask.x && mask.treeZ===mask.z && mask.trees===flora &&
      mask.revision===revision && mask.policy===policy)return mask.cover;
  mask.treeX=mask.x;mask.treeZ=mask.z;mask.trees=flora;
  mask.revision=revision;mask.policy=policy;mask.cover=null;
  flora.visitPlants(mask.x,mask.z,50,(site,kind)=>{
    if(kind!=='tree')return;
    const width=world.plantCuts?.at(site.x,site.z)?.width??1;
    if(width<=.05)return;
    const x=128+4*(site.x-mask.x),z=128+4*(site.z-mask.z),radius=site.height*2.9*width;
    const r2=radius*radius;
    if(!mask.cover)mask.cover=(mask.leaves??=new Uint8Array(65536)).fill(0);
    for(let j=Math.max(0,Math.ceil(z-radius));j<=Math.min(255,z+radius);j++)
      for(let i=Math.max(0,Math.ceil(x-radius));i<=Math.min(255,x+radius);i++){
        const t=((x-i)**2+(z-j)**2)/r2;
        if(t<1)mask.cover[j*256+i]=Math.max(mask.cover[j*256+i],Math.round(255*(1-t*t)));
      }
  });
  return mask.cover;
}
function trailMask(target,eye){
  const x=Math.round(eye.x/8)*8,z=Math.round(eye.z/8)*8;
  const mask=target.tread;
  if(mask.x===x && mask.z===z)return mask;
  mask.x=x; mask.z=z;
  nearWater(target,mask,x,z);
  const ctx=mask.ctx;
  ctx.resetTransform();
  ctx.clearRect(0,0,treadSize,treadSize);
  ctx.setTransform(treadScale,0,0,treadScale,treadSize/2-x*treadScale,treadSize/2-z*treadScale);
  ctx.lineCap=ctx.lineJoin='round';
  for(const group of mask.groups){
    ctx.lineWidth=group.width;
    ctx.stroke(group.path);
  }
  mask.data=ctx.getImageData(0,0,treadSize,treadSize).data;
  return mask;
}

// The fine bank and tread tile is intentionally small. For low flight,
// keep a second 64 KiB rolling window at 1.5 m per sample. Each 24 m
// square is rebuilt only on entry and only where the cover grid can
// support pools. Reusing slots keeps fast glides free of per-pixel GIS.
export function wetlandWindow(target,eye) {
  const {meta,wetlands}=target.world;
  if(!wetlands?.grid)return;
  const x=Math.round(eye.x/24),z=Math.round(eye.z/24);
  const win=target.wetlandView??={
    pixels:new Uint8Array(65536),tags:new Float64Array(256).fill(Infinity),used:new Uint8Array(256),
  };
  if(win.x===x && win.z===z)return win.visible;
  win.x=x;win.z=z;
  const {nx,ny,cell,originX=(nx-1)/2}=meta;
  const {grid}=wetlands;
  let visible=false;
  for(let j=z-8;j<z+8;j++)for(let i=x-8;i<x+8;i++){
    const slot=(j&15)*16+(i&15),key=j*65536+i;
    if(win.tags[slot]!==key) {
      win.tags[slot]=key;
      const gx=originX+i*24/cell,gy=(ny-1)/2-j*24/cell;
      let wet=false;
      for(let r=Math.max(0,Math.floor(gy-24/cell));r<=Math.min(ny-1,Math.ceil(gy));r++)
        for(let c=Math.max(0,Math.floor(gx));c<=Math.min(nx-1,Math.ceil(gx+24/cell));c++)
          wet ||= grid[r*nx+c]>127;
      if(wet || win.used[slot]){
        for(let k=0;k<16;k++){
          const line=((j&15)*16+k)*256+(i&15)*16;
          if(!wet)win.pixels.fill(0,line,line+16);
          else for(let l=0;l<16;l++){
            win.pixels[line+l]=Math.round(255*wetlands.saturation(i*24+l*1.5,j*24+k*1.5));
          }
        }
      }
      win.used[slot]=+wet;
    }
    visible ||= !!win.used[slot];
  }
  return win.visible=visible ? win.pixels : null;
}

// Reconstruct the surface from the same reciprocal depth drawn by the DEM.
// Run once before water, cliffs, plants or characters can cover the ground.
function drawGroundDetail(target,camera,close,basin,brightness,light){
  const {width,height,pixels,depth,clouds,world}=target;
  const view=camera.matrixWorld.elements, lens=camera.projectionMatrix.elements;
  const mask=close ? trailMask(target,camera.position) : null;
  const canopy=mask && canopyMask(mask,world);
  const shift=15.2/Math.max(.36,light.y);
  const direct=clamp(light.y*5,0,1)*(1-(world.livingSky?.cover??0));
  const damp=world.livingSky?.wetness??0;
  const stored=world.wetlands?.charge??damp;
  const step=2/(width*lens[0]);
  for(let y=0;y<height;y++){
    const v=(1-(2*y+1)/height+lens[9])/lens[5];
    const xOffset=v*view[4]-view[8], zOffset=v*view[6]-view[10];
    let u=(1/width-1+lens[8])/lens[0];
    for(let i=y*width,end=i+width;i<end;i++,u+=step){
      if(depth[i]<=1/220)continue;
      const d=1/depth[i];
      const x=view[12]+(u*view[0]+xOffset)*d, z=view[14]+(u*view[2]+zOffset)*d;
      if(d>9 && world.vegetationEnabled){
        // The same warm stalks and cooler hollows survive between the
        // last stamp and the low flight view. One periodic texture tap.
        const strands=sampleTile(clouds,6*x+4.8*z,13*z-7*x);
        const tone=(strands-122)*.0025*clamp((d-9)/14,0,1)*clamp((220-d)/112,0,1);
        const c=pixels[i], r=Math.min(255,(c&255)*(1+tone)),g=Math.min(255,((c>>8)&255)*(1+.68*tone));
        const b=Math.min(255,((c>>16)&255)*(1+.39*tone));
        pixels[i]=(255<<24)|(b<<16)|(g<<8)|r;
      }
      if(basin && d>18 && d<171) {
        const wet=sampleTile(basin,x/1.5,z/1.5)*(.00392+.00065*stored);
        if(wet>.35){
          const lift=clamp((d-18)/10,0,1)*clamp((171-d)/47,0,1);
          const peat=clamp((wet-.35)*2.1,0,1)*lift;
          const rush=(sampleTile(clouds,x*5.3,z*5.3)-122)/255;
          const pool=clamp((wet-.86+.15*rush)*10,0,1)*peat;
          const c=pixels[i],r=c&255,g=(c>>8)&255,b=(c>>16)&255;
          // Reflected sky spans neighbouring faces, even when the
          // peat below crosses into a dark, steep bank.
          const glint=(.53+.39*rush)*(.22*(g+r)+158*brightness);
          const turf=1-peat*(.24-.22*rush);
          const a=clamp((1-pool)*r*turf+.65*glint*pool,0,255);
          const m=clamp((1-pool)*g*(turf+.12*peat)+.92*glint*pool,0,255);
          const h=clamp((1-pool)*b*turf+1.11*glint*pool,0,255);
          pixels[i]=(255<<24)|(h<<16)|(m<<8)|a;
        }
      }
      if(!mask || d>=28)continue;
      const dx=x-mask.x,dz=z-mask.z;
      const fade=clamp((30-Math.max(Math.abs(dx),Math.abs(dz)))*.125,0,1)*Math.min(1,(28-d)*.15);
      if(!fade)continue;
      const tx=Math.floor(dx*treadScale+treadSize/2),tz=Math.floor(dz*treadScale+treadSize/2);
      const track=mask.data[(tz*treadSize+tx)*4+3]/255;
      const tufts=(sampleTile(clouds,x*18,z*18)-125)/256;
      // Sample several scales in world coordinates. The high bits of a
      // mixed seed break up straight rows of pebbles in close photographs.
      const grains=sampleTile(clouds,97*x+tufts*8,81*z-65*x);
      const seed=Math.imul(Math.floor(x*36+tufts),73856093)^Math.imul(Math.floor(z*36-tufts),19349663);
      const grit=Math.imul(seed^(seed>>>16),0x7feb352d)>>>24;
      const chips=(grit>246 ? .28 : (grit-125)*.00053)+(grains-118)*.0016;
      const grain=tufts*(1.12-.68*track)+chips*(1+.5*track)*clamp((13-d)*.125,0,1);
      let shade=1+fade*(grain-.14*damp);
      if(canopy){
        const u=128+dx*4+light.x*shift,v=128+dz*4+light.z*shift;
        const edge=clamp(Math.min(u,v,255-u,255-v)/15,0,1);
        shade*=1-fade*edge*sampleTile(canopy,u,v)*(.00037+.00088*direct)*(.80+tufts);
      }
      const c=pixels[i], wear=fade*track;
      let r=Math.min(255,(c&255)*shade*(1+.21*wear));
      let g=Math.min(255,((c>>8)&255)*shade*(1-.04*wear));
      let b=Math.min(255,((c>>16)&255)*shade*(1+.12*wear));
      if(mask.mire || mask.coast) {
        const a=128+4*dx,basis=128+4*dz;
        const bank=mask.coast ? clamp(1-sampleTile(mask.coast,a,basis)/52,0,1)*fade*(1-track) : 0;
        const wet=mask.mire ? sampleTile(mask.mire,a,basis)*(.00392+.00065*stored) : 0;
        const peat=clamp(2.8*(wet-.28),0,1)*fade*(1-track);
        const water=clamp((wet-.81+.15*tufts)*10,0,1)*peat;
        const glint=(.39+clamp((grains-72)*.004,0,.43))*(g+r)*.67;
        const turf=1-peat*.32-bank*.4;
        r=r*turf*(1-water)+.72*glint*water;
        g=g*(turf+.115*peat)*(1-water)+.96*glint*water;
        b=b*turf*(1-water)+glint*water;
        r=Math.min(255,r);g=Math.min(255,g);b=Math.min(255,b);
      }
      pixels[i]=(255<<24)|(b<<16)|(g<<8)|r;
    }
  }
}

function daylightSky(target,camera,fogColor){
  const {width,height,pixels,depth,clouds}=target;
  const view=camera.matrixWorld.elements, lens=camera.projectionMatrix.elements;
  const dx=2/(width*lens[0]);
  const driftX=(view[12]-10*target.world.skyTime)*.016;
  const driftZ=(view[14]+6*target.world.skyTime)*.016;
  for(let y=0;y<height;y++){
    const v=(1-(2*y+1)/height+lens[9])/lens[5];
    let u=(1/width-1+lens[8])/lens[0];
    for(let i=y*width,end=i+width;i<end;i++,u+=dx){
      if(depth[i])continue;
      const up=Math.max(0,u*view[1]+v*view[5]-view[9]);
      const scale=28/(up+.095);
      const x=(u*view[0]+v*view[4]-view[8])*scale+driftX;
      const z=(u*view[2]+v*view[6]-view[10])*scale+driftZ;
      const density=sampleTile(clouds,x,z);
      const veil=clamp((density-110)/43,0,1)*Math.min(1,up*7);
      const blue=Math.min(1,up*1.5)*(1-veil);
      const air=1-veil-blue, cloud=veil*Math.min(247,77+density);
      const r=fogColor[0]*air+54*blue+cloud;
      const g=fogColor[1]*air+109*blue+cloud;
      const b=fogColor[2]*air+150*blue+cloud*.98;
      pixels[i]=(255<<24)|(b<<16)|(g<<8)|r;
    }
  }
}

// The Canvas path uses two moving noise layers and the existing depth
// buffer. It needs no 3D textures, post-processing buffers or WebGL context.
function weatherSky(target,camera,fog,weather){
  const {width,height,pixels,depth,clouds}=target;
  const view=camera.matrixWorld.elements,lens=camera.projectionMatrix.elements;
  const {cover,clock,day,gold,angle,mist,rainbow,flash}=weather;
  const dx=2/(width*lens[0]),sx=Math.cos(angle)*.99034,sy=Math.sin(angle)*.99034;
  const driftX=(view[12]-10*clock)*.021,driftZ=(view[14]+6*clock)*.021;
  const blueR=17+day*(31-6*gold),blueG=24+day*(76-43*gold),blueB=47+day*(106-36*gold);
  for(let y=0;y<height;y++){
    const v=(1-(2*y+1)/height+lens[9])/lens[5];
    let u=(1/width-1+lens[8])/lens[0];
    for(let i=y*width,end=i+width;i<end;i++,u+=dx){
      const iz=depth[i];
      if(iz>1/220)continue;
      const rx=u*view[0]+v*view[4]-view[8],ry=u*view[1]+v*view[5]-view[9],rz=u*view[2]+v*view[6]-view[10];
      if(iz){
        const d=1/iz;
        const h=view[13]+ry*d;
        const density=sampleTile(clouds,rx*d*.035+driftX,rz*d*.035+driftZ);
        const veil=clamp((d-220)/1720,0,1)*clamp((density-67)/112,0,1)*
          clamp(1-Math.abs(h-994)/370,0,1)*Math.min(.72,.65*mist);
        const c=pixels[i],inv=1-veil;
        pixels[i]=(255<<24)|(((c>>16&255)*inv+fog[2]*veil)<<16)|(((c>>8&255)*inv+fog[1]*veil)<<8)|((c&255)*inv+fog[0]*veil);
        continue;
      }
      const up=Math.max(.001,ry),scale=19/(up+.13);
      const x=rx*scale+driftX,z=rz*scale+driftZ;
      const density=sampleTile(clouds,x,z)+.33*(sampleTile(clouds,2.1*x,2.1*z)-127);
      const veil=clamp((density-113+cover*67)/47,0,1)*Math.min(1,up*8+cover);
      const blue=Math.min(1,up*1.65)*(1-veil);
      const facing=(rx*sx+ry*sy-rz*.13865)/Math.sqrt(1+u*u+v*v);
      const sun=clamp((facing-.71)*3.45,0,1);
      const glow=day*sun**4*(1-.88*cover)*(1-.76*veil)*(87+142*sun**64);
      const cloud=(35+day*(177+(density-136)*.55))*(1-.61*cover)+flash*71;
      const air=1-veil-blue;
      let r=fog[0]*air+blueR*blue+cloud*veil+glow;
      let g=fog[1]*air+blueG*blue+cloud*veil*(1-.18*gold)+glow*(.9-.39*gold);
      let b=fog[2]*air+blueB*blue+cloud*veil*(1.04+.21*cover-.26*gold)+glow*(.74-.5*gold);
      if(rainbow && facing<-.738 && facing>-.77){
        const a=(-facing-.738)/.032;
        const bow=rainbow*Math.sin(Math.PI*a)*Math.min(1,up*8);
        r+=bow*(14+39*Math.cos(6.28*(a*.78-.12)));
        g+=bow*(14+39*Math.cos(6.28*(a*.78-.40)));
        b+=bow*(14+39*Math.cos(6.28*(a*.78-.68)));
      }
      pixels[i]=(255<<24)|(clamp(b,0,255)<<16)|(clamp(g,0,255)<<8)|clamp(r,0,255);
    }
  }
}

function weatherOverlay(target,camera,weather){
  const {width,height,context:ctx,depth}=target;
  const {rainHere:rain,hailHere:hail,clock,strike,wind}=weather;
  ctx.save();
  if(strike && weather.aloft<1){
    const view=camera.matrixWorldInverse,lens=camera.projectionMatrix;
    const project=p=>{
      const v=p.clone().applyMatrix4(view),inv=-1/v.z;
      v.applyMatrix4(lens);
      return {x:(1+v.x)*width*.5,y:(1-v.y)*height*.5,inv};
    };
    ctx.globalAlpha=Math.min(1,strike.flash*2)*(1-weather.aloft);
    ctx.shadowColor='#c4deff';ctx.shadowBlur=6;
    ctx.lineCap='round';ctx.strokeStyle='#f5fbff';
    const segments=boltSegments(strike);
    for(const trunk of [true,false]){
      ctx.lineWidth=trunk?1.4:.55;
      ctx.beginPath();
      for(const {a,b,size} of segments){
        if(trunk!==(size===1))continue;
        const p=project(a),q=project(b);
        const x=Math.floor((p.x+q.x)/2),y=Math.floor((p.y+q.y)/2);
        if(x<0||x>=width||y<0||y>=height||p.inv<0||q.inv<0||depth[y*width+x]>(p.inv+q.inv)/2)continue;
        ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);
      }
      ctx.stroke();
    }
    ctx.shadowBlur=0;ctx.globalAlpha=1;
  }
  if((rain || hail) && !matchMedia('(prefers-reduced-motion: reduce)').matches){
    const e=camera.matrixWorld.elements;
    const cross=wind.speed*(wind.x*e[0]+wind.z*e[2]);
    ctx.strokeStyle='rgba(218,235,255,'+(.39*rain+.61*hail)+')';
    ctx.beginPath();
    for(let i=0;i<240;i++){
      const x=((i*137+clock*Math.sign(cross)*81)%width+width)%width,y=(i*i*13+clock*(241+i%53))%height;
      ctx.moveTo(x,y);
      ctx.lineTo(x+cross*.23*rain+.95*hail,y+1.3+rain*5);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function clipNear(points, near) {
  const result = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const inA = -a[2] >= near, inB = -b[2] >= near;
    if (inA) result.push(a);
    if (inA !== inB) {
      const t = (-near - a[2]) / (b[2] - a[2]);
      const hit = a.map((v, i) => v + (b[i] - v) * t);
      hit[2] = -near;
      result.push(hit);
    }
  }
  return result;
}

function triangleNormal(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
  const n = Math.hypot(x, y, z) || 1;
  return [x / n, y / n, z / n];
}

// Small, reusable silhouettes keep the same tussock and rosette sites legible in Canvas.
const grassColors = [
  [
    [46, 46, 34],
    [100, 90, 53],
    [133, 122, 77],
    [173, 151, 94],
    [190, 168, 106],
  ],
  [
    [44, 50, 32],
    [84, 91, 51],
    [108, 115, 59],
    [141, 137, 76],
    [162, 150, 87],
  ],
  [
    [57, 49, 37],
    [90, 93, 59],
    [119, 117, 69],
    [149, 113, 72],
    [175, 128, 76],
  ],
];
// Resolve the same bent leaves at arm's length and on the far bank.
// Each texel stores a palette step and subpixel coverage. Smaller levels
// average coverage, so a blade cannot turn into a square as we approach.
const inks=new Map();
export function grassStamp(variant,seed=0){
  const key=variant*4+seed;
  if(inks.has(key))return inks.get(key);
  const rosette=variant===2,n=192;
  let pixels=new Uint16Array(n*n);
  function stroke(x,y,u,v,r,ink){
    const l=Math.max(0,Math.floor(Math.min(x,u)-r-.5));
    const h=Math.min(n-1,Math.ceil(Math.max(x,u)+r+.5));
    const a=Math.max(0,Math.floor(Math.min(y,v)-r-.5));
    const b=Math.min(n-1,Math.ceil(Math.max(y,v)+r+.5));
    const dx=u-x,dy=v-y,inv=1/Math.max(.0001,dx*dx+dy*dy);
    for(let j=a;j<=b;j++)for(let i=l;i<=h;i++){
      const t=clamp(((i-x)*dx+(j-y)*dy)*inv,0,1);
      const d=Math.sqrt((x+dx*t-i)**2+(y+dy*t-j)**2);
      const alpha=clamp(Math.round(255*(r+.5-d)),0,255);
      const k=j*n+i;
      if(alpha>0 && (alpha>153 || alpha>pixels[k]>>8))pixels[k]=(Math.max(alpha,pixels[k]>>8)<<8)|ink;
    }
  }
  const count=rosette?35:94;
  for(let i=0;i<count;i++){
    const angle=i*2.39996+seed*1.673;
    const rank=Math.sqrt((i+.5)/count);
    const spread=Math.cos(angle)*rank;
    const height=(rosette?144:165)*(1-rank*.41)+Math.sin(i*7.63+seed)*19;
    const reach=(rosette?83:66)*spread;
    const bow=rosette?.15+.77*rank:.22+1.37*rank;
    const light=2+((i*31+seed)%3),phase=i*8.3+seed;
    const foot=95+spread*(rosette?8:23),base=178+8*Math.sin(angle)*rank;
    let x=foot,y=base;
    for(let j=1;j<=15;j++){
      const t=j/15;
      const u=foot+reach*(.54*t+.46*t*t)+(rosette?0:(5+10*Math.cos(phase))*t*t);
      const v=base-height*t*(1.54-t*bow);
      const w=rosette?(4.6-2.1*rank)*(1-t*.92):(.81+.56*rank)*(1-.78*t);
      const tone=t<.16?1:t<.39?Math.max(1,light-1):t>.76?Math.min(5,light+1):light;
      stroke(x,y,u,v,w,tone);
      x=u;y=v;
    }
  }
  const levels=[{size:n,pixels}];
  for(let size=n/2;size>=6;size>>=1){
    const smaller=new Uint16Array(size*size);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const k=y*4*size+x*2;
      let count=0,ink=0;
      for(let i=0;i<4;i++){
        const p=pixels[k+(i&1)+(i>>1)*2*size];
        count+=p>>8;
        ink+=(p>>8)*(p&255);
      }
      if(count>0)smaller[y*size+x]=(Math.round(count*.25)<<8)|Math.round(ink/count);
    }
    levels.push({size,pixels:smaller});
    pixels=smaller;
  }
  inks.set(key,levels);
  return levels;
}

function drawTrailGrass(target, camera, m, sx, sy, shade) {
  const { width, height, pixels, depth } = target,
    pos = camera.position;
  const colors = grassColors.map((ramp) => ramp.map((c) => shade(c, [0, 1, 0], false, 45)));
  for (const tile of target.world.trailPlantTiles) {
    if (Math.abs(pos.x - tile.x) > 139 || Math.abs(pos.z - tile.z) > 139) continue;
    for (const site of tile.sites) {
      const { x, y, z, kind, turn } = site;
      const distance = -(m[2] * x + m[6] * y + m[10] * z + m[14]);
      if (distance < Math.max(1,camera.near,target.fieldFocus-.65) || distance > 90) continue;
      const size=tile.meadow?site.size*(1-THREE.MathUtils.smoothstep(
        Math.hypot(pos.x-x,pos.z-z),28+15*site.seed,57+16*site.seed)):site.size;
      if(size*sy<distance)continue;
      const inv = 1 / distance;
      const cx = target.centerX + (m[0] * x + m[4] * y + m[8] * z + m[12]) * sx * inv;
      const base = target.centerY - (m[1] * x + m[5] * y + m[9] * z + m[13]) * sy * inv;
      const keep=target.world.vegetation.current.ground[kind];
      if(keep<1&&rootRank(x,z)>=keep)continue;
      const cut = target.world.plantCuts.cutAt(site);
      const pressed=distance<24 ? (target.world.brush?.compression(x,y,z) ?? 1) : 1;
      const w = size * 1.45 * sx * inv * (cut?.width ?? 1),
        h = size * sy * inv * (cut?.scale ?? 1) * pressed;
      const left = cx - w / 2,
        top = base - h * 0.93;
      if(cx+w<0||cx-w>width||base<0||top>height)continue;
      const world=target.world;
      const sway=world.windTime && distance<38 && kind<2 &&
        windAt(x,z,world.windTime,world.livingSky?.wind?.gain??1,world.vegetation.windCanopy(x,z),world.vegetation.windExposure(x,z));
      const drift=sway?(m[0]*sway.x+m[8]*sway.z)*h*.31:0;
      const x0 = Math.max(0, Math.ceil(left+Math.min(0,drift))),
        x1 = Math.min(width, Math.ceil(left+w+Math.max(0,drift)));
      const y0 = Math.max(0, Math.ceil(top)),
        y1 = Math.min(height, Math.ceil(top + h));
      if (x0 >= x1 || y0 >= y1) continue;
      const variant = kind === PLANT.puya ? 2 : kind,
        levels = grassStamp(variant,Math.floor(Math.abs(turn??0)*3.13)%3),
        level = w>98?0:w>49?1:w>24?2:w>12?3:w>6?4:5,
        {size:stampSize,pixels:stamp}=levels[level],
        palette = colors[variant];
      const flip = turn > Math.PI,
        step = stampSize / w,
        u0 = (x0 - left) * step;
      for (let row = y0; row < y1; row++) {
        const v = Math.floor(((row - top) * stampSize) / h) * stampSize;
        let at = row * width + x0,
          u = u0-step*drift*(1-(row-top)/h)**2;
        for (let col = x0; col < x1; col++, at++, u += step) {
          if(u<0||u>=stampSize)continue;
          const ink = stamp[v + (flip ? stampSize - 1 - Math.floor(u) : Math.floor(u))];
          const alpha=ink>>8;
          if (alpha && inv > depth[at]) {
            const color=palette[(ink&255)-1];
            pixels[at]=alpha===255?color:tintPixel(pixels[at],color,alpha/255);
            if(alpha>96)depth[at]=inv;
          }
        }
      }
    }
  }
}

// The software trees keep the same 3D branch tips and colour ramps as
// the field model. Pack one small crown's depth and light at each pixel.
// Overlapping sprays can then hide one another without a flat cut edge.
const sprayCache=[];
function canopySpray(seed) {
  if(sprayCache[seed])return sprayCache[seed];
  const size=96,ink=new Uint16Array(size*size);
  let state=2931+seed*431;
  const rnd=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  function patch(cx,cy,rx,ry,depth,light){
    const lo=Math.max(0,Math.ceil(cx-rx)),hi=Math.min(size-1,Math.floor(cx+rx));
    for(let y=Math.max(0,Math.ceil(cy-ry));y<=Math.min(size-1,cy+ry);y++){
      const dy=(y-cy)/ry;
      for(let x=lo;x<=hi;x++){
        const dx=(x-cx)/rx,q=1-dx*dx-dy*dy;
        if(q<=0)continue;
        const i=x+y*size;
        const d=clamp(Math.round(221*depth+27*q),1,255);
        if(d<(ink[i]>>8))continue;
        const value=clamp(Math.round(light+2.6*q-2.3*dy+2.17*rnd()),0,15);
        ink[i]=(d<<8)|value;
      }
    }
  }
  for(let i=0;i<46;i++){
    const a=i*2.39996+seed*2.83,r=Math.sqrt((i+.4)/46);
    const x=47+Math.cos(a)*r*36,y=48+Math.sin(a)*r*33;
    const w=8+rnd()*6,h=w*(.6+.48*rnd());
    const z=.19+.47*Math.sqrt(1-r*r)+rnd()*.25;
    const value=2+4*rnd()+.092*(49-y);
    patch(x,y,.75*w,.72*h,z,value-2.4);
    for(let j=0;j<43;j++){
      const u=2.39996*j+a,v=Math.sqrt(rnd());
      const b=1+1.9*rnd();
      patch(x+w*v*Math.cos(u),y+h*v*Math.sin(u),b,b*(.45+.41*rnd()),
        z+.05+.055*rnd(),value+4*rnd()-2.61*v*Math.sin(u));
    }
  }
  return sprayCache[seed]=ink;
}

function drawCanopy(target,mesh,camera,m,sx,sy,shade){
  const stand=mesh.geometry.userData.sprays;
  const {world,pixels,depth,width,height,centerX,centerY}=target;
  const mat=mesh.matrixWorld,e=mat.elements,scale=Math.hypot(e[0],e[1],e[2]);
  const air=world.windTime && windAt(e[12],e[14],world.windTime,world.livingSky?.wind?.gain??1,
    world.vegetation.windCanopy(e[12],e[14]),world.vegetation.windExposure(e[12],e[14]));
  const {colours}=stand;
  const dark=shade(colours[0],[0,0,-1],false,25),mid=shade(colours[1],[0,.75,0],false,25);
  const sun=shade(colours[2],[0,1,0],false,25);
  const shades=target.valleyPalette??=new Uint32Array(16);
  for(let i=0;i<16;i++)shades[i]=i<8?tintPixel(dark,mid,i/8):tintPixel(mid,sun,(i-8)/7);
  const p=target.canopyPoint??=new THREE.Vector3();
  for(const s of stand.tips){
    p.copy(s.p).applyMatrix4(mat);
    if(air && s.reach>0){
      // Site trees use metres, the other groves use a unit-height mesh.
      // A felled trunk carries the tips down with it and stops swaying.
      const lean=s.reach*Math.max(0,e[5])*(1+.18*Math.sin(s.a-4.6*world.windTime));
      p.x+=air.x*lean;p.z+=air.z*lean;
    }
    const d=-(m[2]*p.x+m[6]*p.y+m[10]*p.z+m[14]);
    if(d<=camera.near)continue;
    const x=centerX+sx*(m[0]*p.x+m[4]*p.y+m[8]*p.z+m[12])/d;
    const y=centerY-sy*(m[1]*p.x+m[5]*p.y+m[9]*p.z+m[13])/d;
    const w=s.w*scale*1.14*sx/d,h=(s.h+(s.w-s.h)*(1-Math.abs(m[5])))*scale*1.18*sy/d;
    if(w<.65||h<.65||x+w<0||x-w>=width||y+h<0||y-h>=height)continue;
    const left=Math.max(0,Math.ceil(x-w)),right=Math.min(width,x+w);
    const bottom=Math.min(height,y+h),du=48/w,dv=48/h;
    const texels=canopySpray(s.seed);
    const relief=Math.min(.87*d,.73*s.w*scale)/255;
    for(let j=Math.max(0,Math.ceil(y-h));j<bottom;j++){
      const row=Math.floor(48+(j-y)*dv)*96;
      let k=j*width+left;
      for(let i=left;i<right;i++,k++){
        const bit=texels[row+Math.floor(48+(i-x)*du)];
        if(!bit)continue;
        const iz=1/(d-relief*(bit>>8));
        if(iz>depth[k]){pixels[k]=shades[bit&15];depth[k]=iz;}
      }
    }
  }
}

// Water, reeds and actors share the depth buffer. These coarse silhouettes
// have the same roots and spacing as the WebGL clumps.
const reedLight = [.17, .96, .13];
const reedPalette = [
  [[104, 112, 65], [153, 144, 87]],
  [[118, 119, 69], [165, 151, 87]],
  [[129, 128, 74], [173, 159, 95]],
  [[129, 120, 69], [179, 155, 94]],
];

// A few short blades in the same grazing cells used by the WebGL meadow.
// Keep them anchored to the slope so moving the lens cannot shuffle them.
function drawBrowse(target,at,viewPoint,paintFace){
  const {world}=target;
  const x0=Math.round(at.x),z0=Math.round(at.z);
  if(target.browse?.x!==x0 || target.browse.z!==z0){
    const blades=[];
    for(let i=0;i<470;i++){
      const a=i*2.39996,r=2.6*Math.sqrt(i/470);
      const x=x0+r*Math.cos(a),z=z0+r*Math.sin(a);
      if(world.sampleWater(x,z))continue;
      const y=world.sampleHeight(x,z);
      blades.push({x,y,z,height:.09+.13*Math.sin(i*17)**2,dx:.04*Math.cos(a),dz:.04*Math.sin(a)});
    }
    target.browse={x:x0,z:z0,blades};
  }
  const inks=[[112,137,59],[193,171,78],[179,176,90],[116,127,45]];
  for(const [i,b] of target.browse.blades.entries()){
    const {x,y,z,dx,dz}=b;
    const h=b.height*(.15+.85*world.habitats.forage(x,z));
    const base=viewPoint([x,y,z]),side=viewPoint([x+dx,y,z+dz]);
    paintFace([base,side,viewPoint([x+dx*1.6,y+h,z+dz*2])],inks[i%4],reedLight);
    paintFace([side,base,viewPoint([x-dz,y+h*.84,z-dx])],inks[(i+1)%4],reedLight);
  }
}
function drawShoreReeds(target, camera, frustum, viewPoint, paintFace) {
  const { world } = target;
  if (!world.vegetationEnabled || !world.shoreHabitat) return;
  const policy=world.vegetation.current;
  if(!policy.share.shore)return;
  const narrow = target.displayWidth < 540;
  const range = narrow ? 860 : 1450;
  const patchLimit = narrow ? 100 : 190;
  const clumpLimit = narrow ? 540 : 1150;
  const eye = camera.position;
  const sphere = new THREE.Sphere();
  const chosen = [];
  for (const patch of world.shoreHabitat.patchesNear(eye.x, eye.z, range)) {
    sphere.center.set(patch.x, patch.y + .53, patch.z);
    sphere.radius = Math.hypot(patch.halfLength, patch.halfWidth) + 1;
    const distance = eye.distanceTo(sphere.center);
    if (distance < range + sphere.radius && frustum.intersectsSphere(sphere)) chosen.push({ patch, distance });
  }
  chosen.sort((a, b) => a.distance - b.distance);
  const count = Math.min(chosen.length, patchLimit);
  const perPatch = Math.floor(clumpLimit / Math.max(count, 1));
  for (let index = 0; index < count; index++) {
    const { patch, distance } = chosen[index];
    const roots=world.shoreReedSites(patch);
    const sites=distance<26 && policy.extra && policy.density.shore>1 ?
      roots.concat(world.wetlandFringe(patch).filter(s=>s.rank<policy.density.shore)):roots;
    const close = distance < (narrow ? 30 : 43);
    const drawn = distance < 12 ? sites.length : Math.min(sites.length, perPatch);
    for (let i = 0; i < drawn; i++) {
      const site = sites[Math.floor((i + .5) * sites.length / drawn)];
      if(policy.share.shore<1 && rootRank(site.x,site.z)>=policy.share.shore)continue;
      const turn = close ? site.turn + 6.2831853 * site.colour : site.turn;
      const c = Math.cos(turn), s = Math.sin(turn);
      const spread = (.75 + .44 * site.colour)*(site.young?.51:1);
      const cut=world.plantCuts.cutAt(site);
      const width = (close ? .61 * spread : site.width) * (cut?.width ?? 1);
      const depth = (close ? .47 * spread : site.depth) * (cut?.width ?? 1);
      const pressure=close?world.brush.compression(site.x,site.y,site.z):1;
      const extent = (site.height + (close ? 0 : .12)) * (cut?.scale ?? 1)*pressure;
      const bend=close&&world.windTime ? windAt(site.x,site.z,world.windTime,world.livingSky?.wind?.gain??1,world.vegetation.windCanopy(site.x,site.z),world.vegetation.windExposure(site.x,site.z)):null;
      const [leaf, tip] = reedPalette[Math.min(3, Math.floor(site.colour * 4))];
      const point = (along, height, across) => viewPoint([
        site.x + c * width * along + s * depth * across + (bend?.x??0)*height*height*extent*.28,
        site.y + height * extent,
        site.z - s * width * along + c * depth * across + (bend?.z??0)*height*height*extent*.28,
      ]);
      if (close) {
        paintFace([point(.10, 0, .04), point(.16, 0, .09), point(.25, 1.08, .15)], leaf, reedLight);
        paintFace([point(-.24, .01, -.13), point(-.17, .02, -.19), point(-.35, .81, -.28)], leaf, reedLight);
        paintFace([point(.04, .01, -.26), point(.11, .02, -.26), point(.22, .69, -.45)], leaf, reedLight);
        paintFace([point(.215, .86, .14), point(.29, .94, .17), point(.27, 1.15, .15)], tip, reedLight);
      } else {
        // A broken crown plus a sloping flank shows from overhead and shore level.
        const peak = point(.20, .91, -.10), land = point(-.84, .20, -.12), lake = point(.96, .32, .20);
        paintFace([land, peak, lake, point(.09, .64, .88)], tip, reedLight);
        paintFace([land, point(-.56, .06, -.44), point(.72, .12, -.28), lake, peak], leaf, reedLight);
      }
    }
  }
}

// Points are assembled one at a time when the landscape loads. Pack them
// once so projection can reuse the same three offsets as the view buffers.
function packPoints(points) {
  const packed=new Float64Array(points.length*3);
  for(let i=0;i<points.length;i++)packed.set(points[i],i*3);
  return packed;
}

// The scan converter already rejects projected areas below this threshold.
// Use twice the area throughout so no division is needed in the triangle loop.
const minArea=.08;
function surfaceAreas(points,faces) {
  const areas=new Float32Array(faces.length);
  const a=new THREE.Vector3(),u=new THREE.Vector3(),v=new THREE.Vector3();
  for(let i=0;i<faces.length;i++){
    const f=faces[i];
    a.fromArray(points,3*f.a);
    u.fromArray(points,3*f.b).sub(a);
    v.fromArray(points,3*f.c).sub(a);
    areas[i]=u.cross(v).length();
  }
  return areas;
}

// Each stone keeps its transformed corners and normals across frames. The same
// projection, near-plane clipping and depth test draw both rocks and terrain.
function boulderBatch(stone, geometry = stone.geometry) {
  const position = geometry.attributes.position,
    point = new THREE.Vector3();
  const points = [],
    faces = [],
    corners = new Map(),
    indices = [];
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    const key = point.x + ',' + point.y + ',' + point.z;
    if (!corners.has(key)) {
      corners.set(key, points.length);
      points.push(point.applyMatrix4(stone.matrix).toArray());
    }
    indices.push(corners.get(key));
  }
  const triangles = geometry.index?.array;
  const count = triangles?.length ?? indices.length;
  const colors = geometry.attributes.color;
  for (let i = 0; i < count; i += 3) {
    const ia = triangles?.[i] ?? i, ib = triangles?.[i+1] ?? i+1, ic = triangles?.[i+2] ?? i+2;
    const a = indices[ia], b = indices[ib], c = indices[ic];
    const normal = triangleNormal(points[a], points[b], points[c]);
    const color = triangles && colors ? actorFaceColour({vertexColors:true,color:white},colors,ia,ib,ic)
      : stone.form === 'pavement' ? (normal[1] > 0.66 ? [150, 147, 133] : [102, 100, 91]) : [113, 112, 105];
    if (stone.wetTint < 1) {
      const shade=stone.wetTint**(1/2.2);
      for (let k=0;k<3;k++) color[k]*=shade;
    }
    faces.push({ a, b, c, normal, color });
  }
  return {
    points:packPoints(points),
    faces,
    first: 0,
    end: faces.length,
    farEnd: faces.length,
    views: new Float64Array(points.length * 3),
    screen: new Float64Array(points.length * 3),
    projectedAt: new Uint32Array(points.length),
  };
}

// A wrapping ripple texture for the lightweight renderer. The lake atlas
// below uses clamped rectangles instead, so only the stream needs a moving offset.
// More samples per second keep a steep chute from stretching one
// texel over a third of a metre. The whole repeating map is 64 KiB.
const streamRate=56;
function streamTexture(attr, wetSide, margin, transit, hydraulic, offset) {
  const width=256, atlas=new Uint8Array(width*width);
  for (let y=0;y<width;y++) for (let x=0;x<width;x++) {
    const u=2*Math.PI*x/width, v=2*Math.PI*y/width;
    const wave=Math.sin(5*v+1.77*Math.sin(4*u+v)+Math.sin(u-5*v));
    const broken=.5+.5*Math.cos(5*u-2*v+1.7*Math.sin(3*u+4*v));
    const threads=.5+.5*Math.sin(24*u+3*v+2.7*wave);
    const ripple=.5+.5*Math.sin(13*u-21*v+5*broken+wave);
    const bubbles=.5+.5*Math.cos(47*u+13*v+3.1*ripple+4*threads);
    const fleck=((Math.imul(x,374761393)^Math.imul(y,668265263))>>>0)/4294967296;
    const turbulent=.20*ripple+.35*broken*threads+.26*Math.max(0,wave)**2+.22*bubbles*(.38+.91*fleck);
    atlas[y*width+x]=Math.min(255,Math.round(255*(.028+turbulent)));
  }
  const coords=attr.array.slice();
  for(let i=0;i<coords.length;i+=3) {
    coords[i]=(wetSide.getX(i/3)+1+margin.getX(i/3)*attr.getX(i/3)*.86)*60;
    // Phase is travel time along the bend, shared with the WebGL pass.
    coords[i+1]=(transit?.getX(i/3)??coords[i+1])*streamRate;
    // Use the spare component for a continuous shade from the dark pool
    // bed through clear shallows to aerated water over a sill. Adjacent
    // triangles share both the shade and the travelling texture at a seam.
    const depth=hydraulic ? clamp((hydraulic.getX(i/3)-.115)*2.86,0,1) : 0;
    const foam=hydraulic ? hydraulic.getZ(i/3)+.71*hydraulic.getW(i/3) : 0;
    const rough=clamp(coords[i+2]+(.84-.45*coords[i+2])*foam,0,1);
    coords[i+2]=8*(1-depth)*(1-rough)+31*rough;
  }
  return {atlas,width,coords,offset:offset*3,wrap:true,scroll:0,edge:61};
}

function tintPixel(a,b,f){
  const af=1-f;
  return (255<<24)|(((a>>>16&255)*af+(b>>>16&255)*f)<<16)|
    (((a>>>8&255)*af+(b>>>8&255)*f)<<8)|((a&255)*af+(b&255)*f);
}

// Carry the stream's exact phase and colour through the fitted bank.
// The same coordinates run in reverse for an outlet. Only the nearest
// few metres of lake have to sample the second texture.
function plumeColor(target,jet,x,z,color,fade) {
  const {dx,dz,left,right,inflow}=jet.site;
  const ax=x-jet.x,az=z-jet.z;
  const along=ax*dx+az*dz;
  if(along< -2 || along>jet.reach)return color;
  const cross=ax*dz-az*dx,spread=Math.max(0,along);
  const radius=Math.max(.25,cross<0?left:right)+spread*(inflow?.35:.18);
  const side=cross/radius;
  if(Math.abs(side)>1.35)return color;
  const flow=inflow?1:-1;
  const t=jet.phase+flow*along*jet.rate;
  const current=sampleTile(target.streamSurface.atlas,120+120*flow*side,t);
  const blend=clamp((along+2)*.76,0,1)*clamp(1.14*(1-spread/jet.reach),0,1)*
    clamp((1.12-Math.abs(side)+(current-80)*.0016)*2.7,0,1);
  return tintPixel(color,jet.palette[Math.round(current)],fade*blend);
}

// Perspective-correct lookup in the same shore-distance field used by the GPU.
function drawWaterSpan(target, water, start, end, iz, dz, u, du, v, dv, shade, ds) {
  const {pixels, depth} = target, {atlas, width, palette} = water;
  for (let i = start; i <= end; i++, iz += dz, u += du, v += dv, shade += ds) {
    if (iz <= depth[i]) continue;
    if (water.wrap) {
      const across=u/iz, along=v/iz, ix=Math.floor(across*2)&255;
      const bank=Math.abs(across-60);
      // The edge stays anchored to the bed while the foam travels.
      const noise=bank>water.edge-17 ? sampleTile(atlas,across*.7,along*.28)-74 : 0;
      const rim=bank+noise*.043;
      if (water.apron || rim>water.edge) {
        // Break up the apron with stationary shingle. Fade its outer
        // edge onto the land already projected behind it.
        const seed=Math.imul(Math.floor(across*3.6),73856093)^Math.imul(Math.floor(along*1.3),19349663);
        const fleck=Math.imul(seed^(seed>>>16),0x7feb352d)>>>27;
        const grain=clamp(Math.round(fleck*.58+noise*.11+4),0,31);
        const edge=depth[i]>.87*iz ? clamp((rim-64+.09*noise)/48,0,1) : 0;
        pixels[i]=tintPixel(water.gravel[grain],pixels[i],edge);
      } else {
        const t=along-water.scroll;
        const current=iz>.035 ? Math.round(sampleTile(atlas,across*2,t)) : atlas[(Math.floor(t)&255)*width+ix];
        const tone=clamp(Math.round(shade/iz+water.surge),0,31);
        const wash=clamp((rim-water.edge+13+noise*.024)/12,0,1);
        pixels[i]=wash>0 ? tintPixel(palette[tone][current],water.shallow[current],wash) : palette[tone][current];
      }
      depth[i]=iz;
      continue;
    }
    const x = u / iz, y = v / iz, ix = Math.floor(x), iy = Math.floor(y);
    const j = iy * width + ix, fx = x - ix, fy = y - iy;
    const low = atlas[j] + (atlas[j + 1] - atlas[j]) * fx;
    const high = atlas[j + width] + (atlas[j + width + 1] - atlas[j + width]) * fx;
    let shore=low+(high-low)*fy;
    const coast=target.tread?.coast;
    if(coast && shore<115 && iz>.04){
      const x0=water.cx+water.spacing*x,z0=water.cz-water.spacing*y;
      if(Math.max(Math.abs(x0),Math.abs(z0))<30) {
        const d=sampleTile(coast,128+4*x0,128+4*z0)/31.88;
        shore+=(32+7.2*d-shore)*clamp((7.8-d)/5,0,1)*clamp((iz-.04)*44,0,1);
      }
    }
    shore=Math.round(shore);
    const color=palette[shore];
    const mat=water.beds && iz>.0015?water.beds(water.bedX+water.spacing*x,water.bedZ-water.spacing*y):0;
    // The lake atlas runs east and north. Stretch a pair of ripple bands
    // across the wind and lose small highlights in the distant water.
    if(shore>8 && iz>.002 && !target.world.nightSky){
      const down=x*FLOW.x-y*FLOW.z, across=y*FLOW.x+x*FLOW.z;
      const swell=sampleTile(target.swell,down*30.72-target.waterPhase*13.15,across*30.72);
      const gust=clamp((swell-58)*.008,0,1);
      let wave=0;
      if(iz>.009){
        const small=sampleTile(target.capillary,down*75.52-target.waterPhase*17.52,across*75.52+swell*.021);
        wave=(small-115)*clamp((iz-.009)*36,0,1);
      }
      // A narrow, intermittent lap. Keep the darker band underneath
      // visible between crests and on sheltered water.
      const foam=shore<67 ? Math.max(0,1-Math.abs(shore-30-.07*(swell-110))*.064)
        * Math.max(0,swell+wave*.73-133) : 0;
      const lee=water.beds?matShelter(mat,water.beds(
        water.bedX+water.spacing*x-1.42*FLOW.x,water.bedZ-water.spacing*y-1.42*FLOW.z)):0;
      const light=target.chop*((swell-120)*.12*(1-.38*lee)+wave*(.11+.21*gust)*(1-.81*lee)+foam*.73);
      const k=clamp((shore-8)/22,0,1)*Math.min(1,(iz-.002)*100);
      const r=clamp((color&255)+k*light,0,255);
      const g=clamp(((color>>8)&255)+k*(light+4.),0,255);
      const b=clamp(((color>>16)&255)+k*(light+11.),0,255);
      pixels[i]=(255<<24)|(b<<16)|(g<<8)|r;
      if(water.curve && iz>.05 && shore>32){
        const metres=water.curve[shore];
        const clear=clamp((3.3-metres)*.44,0,1)*Math.min(1,(iz-.05)*22,metres*4);
        if(clear>0){
          const bend=Math.min(1.8,metres)*.022;
          const tx=(water.bedX+water.spacing*x)*42+(swell-120)*bend;
          const tz=(water.bedZ-water.spacing*y)*42+wave*bend;
          const lens=Math.max(0,5-Math.abs(wave*.18+(swell-120)*.07));
          const tone=Math.round(sampleTile(water.stones,tx,tz)+lens);
          const bed=tintPixel(water.gravel[tone],water.tint,Math.min(.86,.33*metres));
          pixels[i]=tintPixel(pixels[i],bed,.44*clear);
        }
      }
    }else pixels[i]=color;
    if(water.beds && iz>.0015) {
      const amount=mat;
      const fleck=sampleTile(target.capillary,x*41,y*53)/255;
      const green=tintPixel(0xff233924,0xff4a8591,fleck);
      pixels[i]=tintPixel(pixels[i],green,.74*amount*clamp((iz-.0015)*850,0,1));
    }
    if(water.jet && iz>.04 && shore<147) {
      const fade=clamp((iz-.04)*50,0,1)*clamp((147-shore)*.03,0,1);
      pixels[i]=plumeColor(target,water.jet,water.cx+water.spacing*x,water.cz-water.spacing*y,pixels[i],fade);
    }
    depth[i] = iz;
  }
}

// Air currents are unlit and translucent. Test against opaque scenery,
// including the bird, but leave depth intact for overlapping wisps.
function blendSpan(target,start,end,iz,dz,color,alpha,dAlpha) {
  const {pixels,depth}=target;
  const r=color&255,g=(color>>>8)&255,b=(color>>>16)&255;
  for(let i=start;i<=end;i++,iz+=dz,alpha+=dAlpha){
    if(iz<=depth[i])continue;
    const opacity=clamp(alpha/iz,0,1), inv=1-opacity, old=pixels[i];
    pixels[i]=(255<<24)|Math.round((old&255)*inv+r*opacity)|
      (Math.round(((old>>>8)&255)*inv+g*opacity)<<8)|
      (Math.round(((old>>>16)&255)*inv+b*opacity)<<16);
  }
}

// Scan-convert into a reciprocal-depth buffer. Projected vertices are shared
// by adjacent faces; the inner loops allocate nothing, even on a clipped row.
function rasterTriangle(target, vertices, a, b, c, color, water, coverage) {
  if (vertices[a + 1] > vertices[b + 1]) [a, b] = [b, a];
  if (vertices[b + 1] > vertices[c + 1]) [b, c] = [c, b];
  if (vertices[a + 1] > vertices[b + 1]) [a, b] = [b, a];
  const ax = vertices[a], ay = vertices[a + 1], az = vertices[a + 2];
  const bx = vertices[b], by = vertices[b + 1], bz = vertices[b + 2];
  const cx = vertices[c], cy = vertices[c + 1], cz = vertices[c + 2];
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (Math.abs(area) < minArea) return;
  const first = Math.max(0, Math.ceil(ay - .5));
  const last = Math.min(target.height - 1, Math.floor(cy - .5));
  if (last < first) return;
  const dzX = ((bz - az) * (cy - ay) - (cz - az) * (by - ay)) / area;
  const dzY = ((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) / area;
  const longSlope = (cx - ax) / (cy - ay);
  const upperSlope = by > ay ? (bx - ax) / (by - ay) : 0;
  const lowerSlope = cy > by ? (cx - bx) / (cy - by) : 0;
  let ua, va, duX, duY, dvX, dvY, sa=0, dsX=0, dsY=0;
  // Project the ribbon opacity with the same perspective correction as UVs.
  if (water || coverage) {
    const coords=coverage || water.coords, offset=coverage ? 0 : water.offset;
    const i=a-offset, j=b-offset, k=c-offset;
    ua = coords[i] * az;
    const ub = coords[j] * bz - ua, uc = coords[k] * cz - ua;
    duX = (ub * (cy - ay) - uc * (by - ay)) / area;
    duY = ((bx - ax) * uc - (cx - ax) * ub) / area;
    if (water) {
      va = coords[i + 1] * az;
      const vb = coords[j + 1] * bz - va, vc = coords[k + 1] * cz - va;
      dvX = (vb * (cy - ay) - vc * (by - ay)) / area;
      dvY = ((bx - ax) * vc - (cx - ax) * vb) / area;
      if(water.wrap){
        sa=coords[i+2]*az;
        const sb=coords[j+2]*bz-sa, sc=coords[k+2]*cz-sa;
        dsX=(sb*(cy-ay)-sc*(by-ay))/area;
        dsY=((bx-ax)*sc-(cx-ax)*sb)/area;
      }
    }
  }
  const { pixels, depth, width } = target;
  for (let y = first; y <= last; y++) {
    const sy = y + .5;
    if (sy >= cy) break;
    const outer = ax + (sy - ay) * longSlope;
    const inner = sy < by ? ax + (sy - ay) * upperSlope : bx + (sy - by) * lowerSlope;
    const start = Math.max(0, Math.ceil(Math.min(outer, inner) - .5));
    const end = Math.min(width - 1, Math.floor(Math.max(outer, inner) - .5));
    let iz = az + dzX * (start + .5 - ax) + dzY * (sy - ay);
    let offset = y * width + start;
    if (water || coverage) {
      const u = ua + duX * (start + .5 - ax) + duY * (sy - ay);
      if (coverage) {
        // Include only the left edge so a shared sample blends once.
        const right=Math.min(width,Math.ceil(Math.max(outer,inner)-.5));
        blendSpan(target,offset,y*width+right-1,iz,dzX,color,u,duX);
      } else {
        const v = va + dvX * (start + .5 - ax) + dvY * (sy - ay);
        const shade=sa+dsX*(start+.5-ax)+dsY*(sy-ay);
        drawWaterSpan(target, water, offset, y * width + end, iz, dzX, u, duX, v, dvX, shade, dsX);
      }
      continue;
    }
    for (let x = start; x <= end; x++, offset++, iz += dzX) {
      if (iz > depth[offset]) {
        depth[offset] = iz;
        pixels[offset] = color;
      }
    }
  }
  target.info.render.triangles++;
}

// A tile is an occluder only if every pixel in it has already been covered.
// Its farthest depth makes the rejection conservative, including at skylines.
class DepthTiles {
  constructor(width, height) {
    this.width = width; this.height = height;
    this.columns = Math.ceil(width / 8);
    this.minimum = new Float32Array(this.columns * Math.ceil(height / 8));
  }

  capture(depth) {
    const { width, height, minimum } = this;
    let tile = 0;
    for (let y = 0; y < height; y += 8) {
      for (let x = 0; x < width; x += 8) {
        let farthest = Infinity;
        const last = Math.min(width, x + 8);
        for (let row = y; farthest && row < height && row < y + 8; row++) {
          const offset = row * width;
          for (let col = x; col < last; col++) farthest = Math.min(farthest, depth[offset + col]);
        }
        minimum[tile++] = farthest;
      }
    }
  }

  hides(sphere, viewMatrix, scaleX, scaleY, centerX, centerY) {
    const { x, y, z } = sphere.center, m = viewMatrix, r = sphere.radius;
    const distance = -(m[2]*x + m[6]*y + m[10]*z + m[14]);
    if (distance <= r) return false;
    const invNear = 1 / (distance - r);
    const u = (m[0]*x + m[4]*y + m[8]*z + m[12]) / distance;
    const v = (m[1]*x + m[5]*y + m[9]*z + m[13]) / distance;
    const sx = centerX + u * scaleX, sy = centerY - v * scaleY;
    const rx = scaleX * r * (1 + Math.abs(u)) * invNear;
    const ry = scaleY * r * (1 + Math.abs(v)) * invNear;
    const left = Math.max(0, Math.floor((sx - rx) / 8)), right = Math.min(this.columns - 1, Math.floor((sx + rx) / 8));
    const top = Math.max(0, Math.floor((sy - ry) / 8)), bottom = Math.min(Math.ceil(this.height / 8) - 1, Math.floor((sy + ry) / 8));
    for (let row = top; row <= bottom; row++) {
      const offset = row * this.columns;
      for (let col = left; col <= right; col++) if (this.minimum[offset + col] <= invNear) return false;
    }
    return true;
  }
}

export class SoftwareRenderer {
  constructor(canvas = document.createElement('canvas')) {
    this.domElement = canvas;
    this.context = this.domElement.getContext('2d', { alpha: false });
    if (!this.context) throw new Error('This browser cannot create a drawing canvas.');
    this.isSoftwareRenderer = true;
    this.info = { render: { triangles: 0, calls: 0 } };
    this.outputColorSpace = THREE.SRGBColorSpace;
    this.toneMapping = THREE.NoToneMapping;
    this.toneMappingExposure = 1;
    this.lastRender = -Infinity;
    this.points = [];
    this.faces = [];
    this.frame = 0;
    this.ranges = depthRanges.map(() => []);
    this.renderScale = 1;
    this.slowSeconds = 0;
    this.fastSeconds = 0;
    this.width = 1;
    this.height = 1;
  }

  setPixelRatio() {
    // Supersampling makes a CPU renderer slower without improving its DEM detail.
  }

  setSize(width, height) {
    this.displayWidth = width;
    this.displayHeight = height;
    this.domElement.style.width = `${width}px`;
    this.domElement.style.height = `${height}px`;
    this.resizeBuffer(this.renderScale);
  }

  adaptResolution(fps, seconds) {
    this.slowSeconds = fps < 28 ? this.slowSeconds + seconds : 0;
    this.fastSeconds = fps > 50 ? this.fastSeconds + seconds : 0;
    if (this.slowSeconds >= 2.3 || fps < 12) {
      this.renderScale = Math.max(.65, this.renderScale * clamp(Math.sqrt(fps / 35), .70, .90));
      this.slowSeconds = 0;
    } else if (this.fastSeconds >= 15) {
      this.renderScale = Math.min(1, this.renderScale + .10);
      this.fastSeconds = 0;
    }
  }

  setFieldCameraMode(active) {
    this.fieldCameraMode=active;
  }

  resizeBuffer(detail, shutter=false) {
    // Use the same pixel budget on both orientations, including while
    // walking. The shutter can spend more than a moving preview.
    const portrait=this.displayHeight>this.displayWidth;
    const [w,h]=this.fieldCameraMode && shutter ? [1080,860] : [640,420];
    const scale = Math.min(1, (portrait?h:w) / this.displayWidth, (portrait?w:h) / this.displayHeight) * detail;
    const width = Math.max(1, Math.round(this.displayWidth * scale));
    const height = Math.max(1, Math.round(this.displayHeight * scale));
    if (width === this.width && height === this.height && this.image) return;
    this.width = this.domElement.width = width;
    this.height = this.domElement.height = height;
    this.image = this.context.createImageData(this.width, this.height);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.depth = new Float32Array(this.width * this.height);
    this.depthTiles = new DepthTiles(this.width, this.height);
    this.clouds ??= cloudTile();
    this.lastRender = -Infinity;
  }

  setTrails(groups){
    if(!this.tread){
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=treadSize;
      this.tread={ctx:canvas.getContext('2d',{willReadFrequently:true})};
    }
    this.tread.x=Infinity;
    this.tread.groups=groups.map(({lines,width})=>{
      const path=new Path2D();
      for(const line of lines){
        if(!line.length)continue;
        path.moveTo(...line[0]);
        for(let i=1;i<line.length;i++)path.lineTo(...line[i]);
      }
      return {path,width};
    });
  }

  setWorld(world, { compactTerrain = false } = {}) {
    this.world = world;
    this.wetlandView=null;
    if(this.tread)this.tread.x=Infinity;
    this.boulderCache = new WeakMap();
    this.distantBoulderCache = new WeakMap();
    this.rockCacheCentre = new THREE.Vector3(Infinity,Infinity,Infinity);
    this.points = [];
    this.faces = [];
    // Close terrain and every clipped lake shore use the walking triangles.
    // Distant dry blocks share the same perimeter with a simpler interior.
    this.batches=[];
    const point=new THREE.Vector3(), bounds=new THREE.Box3();
    let firstFace=0;
    const finishBatch=(nearEnd=this.faces.length,ground=false)=>{
      if(firstFace===this.faces.length)return;
      bounds.makeEmpty();
      for(let i=firstFace;i<this.faces.length;i++) {
        const f=this.faces[i];
        bounds.expandByPoint(point.fromArray(this.points[f.a]));
        bounds.expandByPoint(point.fromArray(this.points[f.b]));
        bounds.expandByPoint(point.fromArray(this.points[f.c]));
      }
      this.batches.push({ground,first:firstFace,end:nearEnd,farEnd:this.faces.length,sphere:bounds.getBoundingSphere(new THREE.Sphere())});
      firstFace=this.faces.length;
    };
    const stride = compactTerrain ? 10 : 5, columns = world.meta.nx, rows = world.meta.ny;
    const blocksX = Math.ceil((columns - 1) / stride), blocksY = Math.ceil((rows - 1) / stride);
    const trailLakes = compactTerrain ? world.lakes.filter(lake => ['Toreadora', 'Unidas'].includes(lake.name)) : [];
    const fitsTrail = (gx, gy) => trailLakes.some(lake =>
      Math.hypot(gx * world.meta.cell - (world.width/2-(world.centerX??0)) - lake.worldX,
        world.depth / 2 - gy * world.meta.cell - lake.worldZ) < 1300);
    const halfColumns = 2 * columns - 1,
      cache = new Int32Array(halfColumns * (2 * rows - 1));
    cache.fill(-1);
    const pointAt = (gx, gy, altitude, hill = false) => {
      const cacheable = (hill || altitude === undefined) && Number.isInteger(gx * 2) && Number.isInteger(gy * 2),
        key = gy * 2 * halfColumns + gx * 2;
      if (cacheable && cache[key] !== -1) return cache[key];
      const x = gx * world.meta.cell - (world.width/2-(world.centerX??0));
      const z = world.depth / 2 - gy * world.meta.cell;
      const h = altitude === undefined ? world.sampleBase(x, z) : altitude - world.baseElevation;
      const index = this.points.length;
      this.points.push([x, h, z]);
      if (cacheable) cache[key] = index;
      return index;
    };
    const addTerrain = (a, b, c) => {
      const p = this.points[a],
        q = this.points[b],
        r = this.points[c];
      const normal = triangleNormal(p, q, r);
      const x=(p[0]+q[0]+r[0])/3,z=(p[2]+q[2]+r[2])/3;
      const exposed=world.bankFringe && normal[1]<.78 && Math.abs(x-5860.3)<26 && Math.abs(z-2905.04)<24;
      const color=exposed ? [65,47,33] : world.sampleGroundColor(x,z);
      this.faces.push({ a, b, c, normal, color, water: false });
    };
    const addPatch = ({ land, hill }) => {
      for (let i = 0; i < land.length; i += 9) {
        addTerrain(
          pointAt(land[i], land[i + 1], land[i + 2], hill),
          pointAt(land[i + 3], land[i + 4], land[i + 5], hill),
          pointAt(land[i + 6], land[i + 7], land[i + 8], hill),
        );
      }
    };
    const edgePoints = (ring, x, y, dx, dy, count) => {
      for (let k = 0; k < count; k++) {
        const gx = x + k * dx,
          gy = y + k * dy,
          corner = pointAt(gx, gy);
        ring.push(corner);
        const mid = pointAt(gx + dx * 0.5, gy + dy * 0.5),
          next = pointAt(gx + dx, gy + dy);
        // A midpoint on a straight edge adds no silhouette or seam detail.
        if (Math.abs(this.points[mid][1] - (this.points[corner][1] + this.points[next][1]) * 0.5) > 0.01) ring.push(mid);
      }
    };
    for (let by = 0; by < blocksY; by++)
      for (let bx = 0; bx < blocksX; bx++) {
        const sx = bx * stride,
          sy = by * stride,
          ex = Math.min(sx + stride, columns - 1),
          ey = Math.min(sy + stride, rows - 1);
        // The TV preview reserves close terrain for the guided hike and uses
        // the distant landscape mesh elsewhere. Lakes use their map polygons.
        const detailed = !compactTerrain || fitsTrail((sx + ex) / 2, (sy + ey) / 2);
        let hasShore = false;
        for (let gy = sy; detailed && gy < ey; gy++)
          for (let gx = sx; gx < ex; gx++) {
            const first = world.terrainPatch(gx, gy, 0),
              second = world.terrainPatch(gx, gy, 1);
            if (first) addPatch(first);
            else addTerrain(pointAt(gx, gy), pointAt(gx + 1, gy), pointAt(gx, gy + 1));
            if (second) addPatch(second);
            else addTerrain(pointAt(gx + 1, gy), pointAt(gx + 1, gy + 1), pointAt(gx, gy + 1));
            hasShore ||= Boolean((first && !first.hill) || (second && !second.hill));
          }
        const nearEnd = this.faces.length;
        if (!hasShore) {
          const ring = [],
            center = pointAt((sx + ex) / 2, (sy + ey) / 2);
          edgePoints(ring, sx, sy, 1, 0, ex - sx);
          edgePoints(ring, ex, sy, 0, 1, ey - sy);
          edgePoints(ring, ex, ey, -1, 0, ex - sx);
          edgePoints(ring, sx, ey, 0, -1, ey - sy);
          for (let i = 0; i < ring.length; i++) addTerrain(center, ring[i], ring[(i + 1) % ring.length]);
        }
        finishBatch(detailed ? nearEnd : this.faces.length,true);
      }

    // WebGL batches whole mountain ranges and lake basins. The CPU renderer
    // needs smaller bounds so a nearby ridge can hide individual outcrops.
    const surfaceTiles = new Map();
    const addToTile = face => {
      const [x, , z] = this.points[face.a];
      const key = `${Math.floor(x / 320)},${Math.floor(z / 320)}`;
      if (!surfaceTiles.has(key)) surfaceTiles.set(key, []);
      surfaceTiles.get(key).push(face);
    };
    // Reuse the indexed ledges directly. Each corner is projected once.
    for (const mesh of [...world.summitGroup.children, ...(world.bankFringe ? [world.bankFringe] : []), ...(world.streamMesh ? [world.streamMesh] : [])]) {
      const {current,flowing,wetSide,margin,bedrock,transit,hydraulic} = mesh.geometry.attributes;
      const pool = [47,83,87], riffle = [105,144,143], whitewater = [176,194,187], rock = [100,99,95];
      const positions=mesh.geometry.attributes.position.array,indices=mesh.geometry.index.array,offset=this.points.length;
      if (current) this.streamSurface=streamTexture(current,wetSide,margin,transit,hydraulic,offset);
      for(let i=0;i<positions.length;i+=3)this.points.push([positions[i],positions[i+1],positions[i+2]]);
      for(let i=0;i<indices.length;i+=3) {
        const a=offset+indices[i],b=offset+indices[i+1],c=offset+indices[i+2];
        const tone=this.streamSurface?.coords;
        const rough=current ? (tone[3*indices[i]+2]+tone[3*indices[i+1]+2]+tone[3*indices[i+2]+2])/93 : 0;
        const fringe=mesh===world.bankFringe;
        const bank=margin && (margin.getX(indices[i])+margin.getX(indices[i+1])+margin.getX(indices[i+2]))>.001;
        const color = fringe ? mesh.userData.colors[indices[i]] : bank ? (bedrock?.getX(indices[i])>.5 ? [64,69,68] : [95,82,65]) : current ? (rough>.71 ? whitewater : rough>.41 ? riffle : pool) : rock;
        addToTile({a,b,c,fringe,normal:triangleNormal(this.points[a],this.points[b],this.points[c]),color,still:current && !flowing.getX(indices[i]) && !flowing.getX(indices[i+1]) && !flowing.getX(indices[i+2]),response:current && mesh.geometry.attributes.response?.getX(indices[i]),stream:current ? (bank ? 1 : 0) : undefined,water:false});
      }
    }
    // These are the same triangulated, boundary-clipped polygons as WebGL uses.
    world.waterGroup.updateMatrixWorld(true);
    world.waterGroup.traverse(mesh => {
      if (!mesh.isMesh || !mesh.geometry?.attributes.lakeUv) return;
      const attr = mesh.geometry.attributes.position, index = mesh.geometry.index;
      const offset = this.points.length;
      const atlas = mesh.material.uniforms.uBanks.value.image;
      const coords = mesh.geometry.attributes.lakeUv.array.slice();
      for (let j = 0; j < coords.length; j += 3) {
        coords[j] = coords[j] * atlas.width - .5;
        coords[j + 1] = coords[j + 1] * atlas.height - .5;
      }
      const {shoreEdges:edges,atlasSpacing:spacing}=mesh.userData;
      const curves=bedCurves(mesh.material.uniforms.uRidges?.value.image);
      this.waterSurface = { atlas: atlas.data, width: atlas.width, coords, offset: offset * 3,edges,spacing,
        curves,stones:curves && lakeStones() };
      // Repeat the two 128² slope layers into the Canvas sampling layout.
      const waves=mesh.material.uniforms.uWaves.value.image.data;
      const tile=channel=>Uint8Array.from({length:65536},(_,i)=>waves[4*((i&127)+((i>>1)&16256))+channel]);
      this.swell=tile(0);
      this.capillary=tile(2);
      for (let i = 0; i < attr.count; i++) {
        point.fromBufferAttribute(attr, i).applyMatrix4(mesh.matrixWorld);
        this.points.push([point.x, point.y, point.z]);
      }
      const count = index ? index.count : attr.count;
      for (let i = 0; i + 2 < count; i += 3) {
        const ids = index ? [index.getX(i), index.getX(i + 1), index.getX(i + 2)] : [i, i + 1, i + 2];
        const a = offset + ids[0], b = offset + ids[1], c = offset + ids[2];
        const milfoil=Math.abs(coords[3*ids[0]+2]-world.illincocha?.row)<.00001;
        addToTile({ a, b, c, normal: [0, 1, 0], color: null, water: true, milfoil });
      }
    });
    for (const faces of surfaceTiles.values()) {
      for (const face of faces) this.faces.push(face);
      finishBatch();
    }
    this.views = new Float64Array(this.points.length * 3);
    this.screen = new Float64Array(this.views.length);
    this.projectedAt = new Uint32Array(this.points.length);
    this.points=packPoints(this.points);
    this.areas=surfaceAreas(this.points,this.faces);
    this.frame = 0;
    this.lastRender = -Infinity;
  }

  // Reuse reciprocal depth from the rasterizer. A single small background
  // image is enough to separate a near flower from distant landscape tiles.
  focusBackground(focus,band){
    const {width,height,image,depth,context}=this;
    const background=this.background??=document.createElement('canvas');
    const subject=this.subject??=document.createElement('canvas');
    if(subject.width!==width || subject.height!==height || !this.focusReady){
      subject.width=width;subject.height=height;
      background.width=Math.max(1,Math.round(width/6));
      background.height=Math.max(1,Math.round(height/6));
      this.focusReady=true;
    }
    const small=background.getContext('2d');
    small.imageSmoothingQuality='medium';
    small.drawImage(this.domElement,0,0,background.width,background.height);
    context.drawImage(background,0,0,width,height);
    // Uint8ClampedArray saturates outside the transition band.
    const scale=510/band;
    for(let i=0;i<depth.length;i++)image.data[i*4+3]=510-Math.abs(depth[i]*focus-1)*scale;
    subject.getContext('2d').putImageData(image,0,0);
    context.drawImage(subject,0,0);
  }

  render(scene, camera, force = false, focus = 0, band = .36, browse = null) {
    const now = performance.now();
    if (!force && now - this.lastRender < 1000 / 60 - 1) return false;
    // A shutter press always receives the full image even on a slower device.
    // A viewfinder probe must use the same resolution as the visible frame.
    this.resizeBuffer(force===true ? 1 : this.renderScale,force===true);
    this.lastRender = now;
    this.fieldFocus=focus;
    const ctx = this.context, width = this.width, height = this.height;
    const fogColor = scene.fog?.color ? rgb(scene.fog.color) : [181, 205, 210];
    const night=this.world?.nightSky,weather=this.world?.livingSky;
    const key = fogColor.join(',');
    this.depth.fill(0);
    if (!this.world) return;
    camera.updateMatrixWorld(true);
    const m = camera.matrixWorldInverse.elements, p = camera.projectionMatrix.elements;
    const viewDistance = this.world.getRenderSettings?.().viewDistance ?? scene.fog?.far ?? 28000;
    const near = Math.max(camera.near, .1), far = Math.min(camera.far, viewDistance);
    // An off-axis lens composes above the field controls or beside them.
    // Apply the same principal point to terrain, occlusion, actors and cards.
    const halfW = this.centerX = width/2*(1-p[8]), halfH = this.centerY = height/2*(1+p[9]);
    const lightObject = scene.children.find(object => object.isDirectionalLight);
    const light = lightObject ? lightObject.position.clone().sub(lightObject.target.position).normalize() : new THREE.Vector3(-.5, .7, -.5).normalize();
    const viewPoint = point => [
      m[0] * point[0] + m[4] * point[1] + m[8] * point[2] + m[12],
      m[1] * point[0] + m[5] * point[1] + m[9] * point[2] + m[13],
      m[2] * point[0] + m[6] * point[1] + m[10] * point[2] + m[14],
    ];
    let points = this.points, view = this.views, screen = this.screen, projectedAt = this.projectedAt;
    this.frame = (this.frame + 1) >>> 0;
    if (!this.frame) { projectedAt.fill(0); this.frame = 1; }
    const frame = this.frame;
    const scaleX = width/2 * p[0], scaleY = height/2 * p[5];
    const project = index => {
      if (projectedAt[index] === frame) return;
      projectedAt[index] = frame;
      const j = index * 3, px=points[j], py=points[j+1], pz=points[j+2];
      const x = m[0] * px + m[4] * py + m[8] * pz + m[12];
      const y = m[1] * px + m[5] * py + m[9] * pz + m[13];
      const z = m[2] * px + m[6] * py + m[10] * pz + m[14];
      view[j] = x; view[j + 1] = y; view[j + 2] = z;
      if (-z >= near) {
        const inv = -1 / z;
        screen[j] = halfW + x * scaleX * inv;
        screen[j + 1] = halfH - y * scaleY * inv;
        screen[j + 2] = inv;
      }
    };
    const fogNear = scene.fog?.near ?? 6000, fogFar = scene.fog?.far ?? 24000;
    const daylight = night?.frame.day ?? weather?.day ?? 1;
    const brightness = night ? .20 + .10 * night.frame.moonlight + .80 * daylight :
      weather ? .21+.79*daylight*(1-.49*weather.cover)+.13*weather.flash : 1;
    const redLight = brightness * (1 - .22 * (1 - daylight) + .18*(weather?.gold??0));
    const blueLight = brightness * (1 + .22 * (1 - daylight) + .18*(weather?.cover??0) - .29*(weather?.gold??0));
    const shade = (color, normal, water, distance) => {
      const incidence=water?1:clamp(normal[0]*light.x+normal[1]*light.y+normal[2]*light.z,0,1);
      const shade=water?0:(1-incidence)*daylight;
      const sunlight = water ? 1 : (.53+.63*incidence)*(1-.11*(weather?.wetness??0));
      let fog = clamp((distance - fogNear) / (fogFar - fogNear), 0, 1);
      fog = fog * fog * (3 - 2 * fog);
      if (water) fog += (1 - fog) * clamp(.14+distance/2200, .14, .61);
      else if(!night)fog+=(1-fog)*clamp((distance-270)/11900,0,.54);
      const strength = sunlight * (1 - fog);
      const r = clamp(Math.round(color[0] * strength * redLight * (1-.088*shade) + fogColor[0] * fog), 0, 255);
      const g = clamp(Math.round(color[1] * strength * brightness + fogColor[1] * fog), 0, 255);
      const b = clamp(Math.round(color[2] * strength * blueLight * (1+.16*shade) + fogColor[2] * fog), 0, 255);
      return (255 << 24) | (b << 16) | (g << 8) | r;
    };
    this.waterPhase=this.world.windTime;
    this.chop=clamp(.49+.51*(this.world.livingSky?.wind?.gain??1),.43,1.45);
    const water = this.waterSurface;
    const lighting = [key, fogNear, fogFar, brightness, daylight].join('/');
    if (lighting !== this.waterLighting) {
      this.waterLighting = lighting;
      this.waterPalettes = [];
      if(water?.curves){
        water.gravel=Uint32Array.from({length:32},(_,i)=>shade(mix([36,51,44],[161,149,103],i/31),[0,1,0],false,5));
        water.tint=shade([17,78,76],[0,1,0],false,5);
      }
    }
    const palettes = this.waterPalettes;
    const paletteAt = distance => {
      // Fine steps across the first kilometre keep the reflected sky from
      // forming hard bands during low passes. Distant fog changes more slowly.
      const nearby = distance < 1024;
      const key = nearby ? Math.floor(distance / 16) : 60 + Math.min(64, Math.floor(distance / 256));
      if (!palettes[key]) {
        const palette = new Uint32Array(256), light = [0,1,0];
        for (let i = 0; i < palette.length; i++) {
          palette[i] = shade(waterColors[i], light, true, nearby ? key * 16 : (key - 60) * 256);
        }
        palettes[key] = palette;
      }
      return palettes[key];
    };
    const stream=this.streamSurface;
    const runoff=this.world.streams?.runoff??0;
    const stages=this.world.streams?.climate?.levels;
    const clocks=this.world.streams?.climate?.clocks;
    if (this.streamLighting!==lighting) {
      this.streamLighting=lighting;
      if (stream) stream.gravel=Uint32Array.from({length:32},(_,i)=>
        shade(mix([63,60,52],[119,119,103],i/31),[0,1,0],false,60));
      this.streamPalettes=Array.from({length:32},(_,id)=>{
        const bottom=mix([13,43,51],[57,82,76],Math.min(1,id/8));
        const strength=Math.max(0,(id-8)/23);
        return Uint32Array.from({length:256},(_,i)=>{
          const t=Math.min(1,(i/255)*(.32+1.25*strength)+.115*strength);
          return shade(mix(bottom,[216,235,232],t),[0,1,0],true,60);
        });
      });
      if(stream)stream.shallow=Uint32Array.from({length:256},(_,i)=>
        shade(mix([72,76,65],[152,170,154],i/255),[0,1,0],true,60));
    }
    let jet=null;
    if(water)water.jet=null;
    // A five-corner reed silhouette can gain one corner on the near plane.
    const clippedScreen = new Float64Array(18);
    const clippedCoverage = new Float32Array(12);
    const clippedWater = { ...water, coords: new Float32Array(12), offset: 0 };
    // Only moving objects and faces crossing the near plane need fresh vertices.
    const paintFace = (vertices, color, normal, surface = null, opacity) => {
      if (vertices.every(v => -v[2] < near) || vertices.every(v => -v[2] > far)) return;
      const clipped = vertices.some(v => -v[2] < near) ? clipNear(vertices, near) : vertices;
      const coverage = opacity===undefined ? null : clippedCoverage;
      if (clipped.length < 3) return;
      let distance = 0;
      for (let i = 0; i < clipped.length; i++) {
        const [x, y, z] = clipped[i], j = i * 3, inv = -1 / z;
        distance -= z;
        clippedScreen[j] = halfW + x * scaleX * inv;
        clippedScreen[j + 1] = halfH - y * scaleY * inv;
        clippedScreen[j + 2] = inv;
        if (coverage) coverage[j]=opacity*clipped[i][3];
        if (surface) {
          clippedWater.coords[j]=clipped[i][3];
          clippedWater.coords[j+1]=clipped[i][4];
          clippedWater.coords[j+2]=clipped[i][5]??0;
        }
      }
      const average = distance / clipped.length;
      const fill = surface ? 0 : coverage ? packed(color) : shade(color, normal, false, average);
      if (surface) {
        clippedWater.cx=surface.cx; clippedWater.cz=surface.cz;
        clippedWater.curve=surface.curve; clippedWater.beds=surface.beds;
        clippedWater.bedX=surface.bedX; clippedWater.bedZ=surface.bedZ;
        clippedWater.jet=surface.jet;
        clippedWater.atlas=surface.atlas; clippedWater.width=surface.width;
        clippedWater.gravel=surface.gravel; clippedWater.wrap=surface.wrap; clippedWater.scroll=surface.scroll;
        clippedWater.surge=surface.surge;
        clippedWater.apron=surface.apron; clippedWater.edge=surface.edge; clippedWater.shallow=surface.shallow;
        clippedWater.palette=surface.wrap ? surface.palette : paletteAt(average);
      }
      for (let i = 1; i < clipped.length - 1; i++) {
        rasterTriangle(this, clippedScreen, 0, i * 3, (i + 1) * 3, fill, surface && clippedWater, coverage);
      }
    };
    this.info.render.triangles = 0;
    const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for (const range of this.ranges) range.length = 0;
    for(const batch of this.batches) {
      if(!frustum.intersectsSphere(batch.sphere))continue;
      batch.distance=camera.position.distanceTo(batch.sphere.center)-batch.sphere.radius;
      if(batch.distance>far)continue;
      let tier=0;
      while(batch.distance>depthRanges[tier]) tier++;
      this.ranges[tier].push(batch);
    }
    const paintBatch = batch => {
      const distance = batch.distance, faces = batch.faces ?? this.faces;
      const distant=distance>620 && batch.end<batch.farEnd;
      const start=distant?batch.end:batch.first, end=distant?batch.farEnd:batch.end;
      // Perspective scales a face's projected area by at most
      // focalX * focalY * farthestDistance / nearestDepth^3. Only skip
      // faces that cannot reach the existing cutoff, even at the edge
      // of the lens. Leave near-plane clipping and moving stones alone.
      let cutoff=0;
      if(batch.sphere && distance>0){
        const {center:c,radius:r}=batch.sphere;
        const d=-(m[2]*c.x+m[6]*c.y+m[10]*c.z+m[14])-r;
        if(d>near)cutoff=.99*minArea*d*d*d/(scaleX*scaleY*(distance+2*r));
      }
      for(let i=start;i<end;i++) {
        if(cutoff && this.areas[i]<cutoff)continue;
        const face=faces[i];
        if(face.fringe && !this.world.vegetationEnabled)continue;
        project(face.a); project(face.b); project(face.c);
        const a = face.a * 3, b = face.b * 3, c = face.c * 3;
        const da = -view[a + 2], db = -view[b + 2], dc = -view[c + 2];
        if (Math.max(da, db, dc) < near || Math.min(da, db, dc) > far) continue;
        const texturedStream=face.stream!==undefined && Math.min(da,db,dc)<150;
        const surface=face.water ? water : texturedStream ? stream : null;
        if(face.water) {
          water.beds=face.milfoil && this.world.vegetationEnabled && !this.world.nightSky && (water.cover??=softwareBeds());
          // Canvas always requests low scenery. Its inexpensive tiled bed
          // replaces the hardware shader and only runs close to the camera.
          const nearWater=Math.min(da,db,dc)<20 && water.curves;
          water.curve=nearWater && water.curves[Math.floor(water.coords[a-water.offset+2]*water.curves.length)];
          if(water.beds || water.curve || this.tread?.coast){
            water.bedX=points[a]-water.coords[a-water.offset]*water.spacing;
            water.bedZ=points[a+2]+water.coords[a-water.offset+1]*water.spacing;
          }
        }
        if(face.water && this.tread?.coast) {
          // Points were packed into XYZ triples when the scene loaded.
          water.jet=jet && Math.abs(points[a+1]-jet.site.level)<.8 ? jet : null;
          water.cx=water.bedX-this.tread.x;
          water.cz=water.bedZ-this.tread.z;
        }
        if (texturedStream) {
          const level=stages?.[4*face.response]??runoff;
          stream.apron=face.stream===1;
          stream.edge=61+9*level;
          stream.surge=level*6.5;
          stream.palette=this.streamPalettes;
          stream.scroll=face.still ? 0 : streamRate*(clocks?.[face.response??0]??this.world.windTime);
        }
        if (Math.min(da, db, dc) < near) {
          const corners = [a,b,c].map(j => {
            const v = [view[j], view[j + 1], view[j + 2]];
            if (surface) {
              const k=j-surface.offset;
              v.push(surface.coords[k],surface.coords[k+1],surface.coords[k+2]);
            }
            return v;
          });
          paintFace(corners, face.color, face.normal, surface);
          continue;
        }
        // Shade only when the bounds span a row and a column of pixel
        // centres. The scan converter excludes the lower edge.
        const y0=Math.max(0,Math.ceil(Math.min(screen[a+1],screen[b+1],screen[c+1])-.5));
        if(y0>=height || y0+.5>=Math.max(screen[a+1],screen[b+1],screen[c+1]))continue;
        const x0=Math.max(0,Math.ceil(Math.min(screen[a],screen[b],screen[c])-.5));
        if(x0>=width || x0+.5>Math.max(screen[a],screen[b],screen[c]))continue;
        const average = (da + db + dc) / 3;
        if (surface) {
          if (face.water) water.palette = paletteAt(average);
          rasterTriangle(this, screen, a, b, c, 0, surface);
        } else {
          rasterTriangle(this, screen, a, b, c, shade(face.color, face.normal, false, average));
        }
      }
    };
    const heightAboveGround=camera.position.y-this.world.sampleHeight(camera.position.x,camera.position.z);
    let hasGeometry = false;
    for (const range of this.ranges) {
      if (!range.length) continue;
      if (hasGeometry) this.depthTiles.capture(this.depth);
      const first=range===this.ranges[0];
      const close=first && this.tread && heightAboveGround<36;
      const basin=first && heightAboveGround<168 && wetlandWindow(this,camera.position);
      const detailed=close || basin || first && heightAboveGround<220 && this.world.vegetationEnabled;
      if(detailed){
        for(const batch of range)if(batch.ground)paintBatch(batch);
        drawGroundDetail(this,camera,close,basin,brightness,light);
        if(close && this.tread.join){
          jet=this.tread.join;
          const {center,width}=jet.site;
          const {hydraulic,response,flowing}=this.world.streams.mesh.geometry.attributes;
          const type=response.getX(center),stage=stages?.[4*type]??runoff;
          const speed=hydraulic ? hydraulic.getY(center)*4.5 : 1;
          const active=flowing.getX(center);
          jet.reach=Math.min(17,4+width*2+stage*4);
          jet.rate=streamRate/Math.max(.35,speed);
          jet.phase=stream.coords[center*3+1]-active*streamRate*(clocks?.[type]??this.world.windTime);
          jet.palette=this.streamPalettes[clamp(Math.round(stream.coords[center*3+2]+stage*6.5),0,31)];
        }
      }
      for (const batch of range) {
        if(detailed && batch.ground)continue;
        if (!hasGeometry || !this.depthTiles.hides(batch.sphere, m, scaleX, scaleY,halfW,halfH)) paintBatch(batch);
      }
      hasGeometry = true;
    }
    for(const bend of this.world.togllacocha?.patches??[]){
      if(!bend.near(camera.position.x,camera.position.z,1500) || !frustum.intersectsObject(bend.mat))continue;
      this.bendBatches ??= new WeakMap();
      for(const mesh of [bend.mat,bend.detail]){
        if(mesh===bend.detail && (!mesh.visible || !this.world.vegetationEnabled))continue;
        let batch=this.bendBatches.get(mesh);
        if(!batch){batch=boulderBatch(mesh);this.bendBatches.set(mesh,batch)}
        points=batch.points;view=batch.views;screen=batch.screen;projectedAt=batch.projectedAt;
        paintBatch(batch);
      }
    }
    if (heightAboveGround<180) {
      // Static park instances live for the entire expedition. Retain transformed
      // software batches around the viewer rather than every rock ever visited.
      if (camera.position.distanceToSquared(this.rockCacheCentre)>140**2) {
        this.boulderCache = new WeakMap();
        this.distantBoulderCache = new WeakMap();
        this.rockCacheCentre.copy(camera.position);
      }
      const sphere=new THREE.Sphere();
      for (const stone of this.world.nearbyBoulders(camera.position.x,camera.position.z,140)) {
        stone.geometry.boundingBox.getBoundingSphere(sphere).applyMatrix4(stone.matrix);
        if (!frustum.intersectsSphere(sphere)) continue;
        const distance = camera.position.distanceTo(sphere.center);
        const models = this.world.vegetationEnabled && distance<18
          ? [stone,...this.world.fungiOnStone(stone)] : [stone];
        for (const model of models) {
          const distant = model.distantGeometry && distance>Math.max(12,sphere.radius*10);
          const cache=distant ? this.distantBoulderCache : this.boulderCache;
          let batch=cache.get(model);
          const geometry=distant ? model.distantGeometry : model.geometry;
          if (batch?.geometry !== geometry) {
            batch=boulderBatch(model,geometry);
            batch.geometry=geometry;
            cache.set(model,batch);
          }
          points=batch.points; view=batch.views; screen=batch.screen; projectedAt=batch.projectedAt;
          paintBatch(batch);
        }
      }
      if (heightAboveGround<90 && this.world.vegetationEnabled) drawTrailGrass(this,camera,m,scaleX,scaleY,shade);
    }
    drawShoreReeds(this,camera,frustum,viewPoint,paintFace);
    if(browse)drawBrowse(this,browse,viewPoint,paintFace);
    const actorPoint = new THREE.Vector3(),target=this;
    function paintActors(actors, cacheColours = false, translucent = false) {
      if (!actors) return;
      for (let ancestor = actors; ancestor; ancestor = ancestor.parent) {
        if (!ancestor.visible) return;
      }
      actors.updateMatrixWorld(true);
      // traverseVisible skips hidden rigs, wings and accessories.
      actors.traverseVisible(mesh => {
        if (!mesh.isMesh || mesh.isInstancedMesh || !mesh.geometry?.attributes.position) return;
        // A wild condor can circle kilometres behind the player. Skip
        // projecting offscreen bird parts, retaining flexible necks.
        if((translucent || (actors.name==='Cajas wildlife' && !mesh.isSkinnedMesh && mesh.frustumCulled)) &&
            !frustum.intersectsObject(mesh))return;
        const attr = mesh.geometry.attributes.position, index = mesh.geometry.index;
        const {color: vertexColours, underwing} = mesh.geometry.attributes;
        const substitute=mesh.geometry.userData.sprays?.mask;
        if(substitute)drawCanopy(target,mesh,camera,m,scaleX,scaleY,shade);
        const points = [], views = [];
        for (let i = 0; i < attr.count; i++) {
          if(substitute?.[i]){points.push(null);views.push(null);continue;}
          mesh.getVertexPosition(i, actorPoint).applyMatrix4(mesh.matrixWorld);
          const vertex = [actorPoint.x, actorPoint.y, actorPoint.z];
          points.push(vertex);
          const eye=viewPoint(vertex);
          if(translucent)eye.push(vertexColours?.itemSize===4 ? vertexColours.getW(i) : 1);
          views.push(eye);
        }
        const count = index ? index.count : attr.count;
        const start = Math.max(0, mesh.geometry.drawRange.start);
        const end = Math.min(count, Number.isFinite(mesh.geometry.drawRange.count) ? start + mesh.geometry.drawRange.count : count);
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const groups = mesh.geometry.groups;
        // Teals share immutable materials and geometry. Cache their bind-pose colours
        // while still shading every face from its current animated surface normal.
        let colours;
        if (cacheColours) {
          colours = wildlifeFaceColours.get(mesh.geometry);
          if (!colours) {
            colours = [];
            wildlifeFaceColours.set(mesh.geometry, colours);
          }
        }
        for (let i = start; i + 2 < end; i += 3) {
          const materialIndex = materials.length > 1 ? (groups.find(group => i >= group.start && i < group.start + group.count)?.materialIndex ?? 0) : 0;
          const material = materials[materialIndex];
          if (!material || !material.visible) continue;
          const a = index ? index.getX(i) : i;
          if(substitute?.[a])continue;
          const b = index ? index.getX(i + 1) : i + 1;
          const c = index ? index.getX(i + 2) : i + 2;
          // Leave the park floor visible through the thinner colony margins.
          if(!translucent && vertexColours?.itemSize===4 && material.transparent){
            const opacity=(vertexColours.getW(a)+vertexColours.getW(b)+vertexColours.getW(c))/3;
            if(opacity < ((Math.imul(i+1,2654435761)>>>0)+.5)/4294967296)continue;
          }
          const normal = translucent ? null : triangleNormal(points[a],points[b],points[c]);
          // A bank can show different sides of each wing. Keep the ventral
          // pigment in the unused cache slot between consecutive faces.
          let palette = vertexColours, key = i;
          if (underwing && normal) {
            const eye = camera.position, v = points[a];
            if ((eye.x-v[0])*normal[0]+(eye.y-v[1])*normal[1]+(eye.z-v[2])*normal[2] < 0) {
              palette = underwing;
              key++;
              normal[0]*=-1; normal[1]*=-1; normal[2]*=-1;
            }
          }
          let colour = colours?.[key];
          if (!colour) {
            colour = actorFaceColour(material, palette, a, b, c);
            if (colours) colours[key] = colour;
          }
          const face=[views[a],views[b],views[c]];
          if(translucent)paintFace(face,colour,null,null,material.opacity);
          else paintFace(face,colour,normal);
        }
      });
    }
    drawWildFlora(this,camera,m,scaleX,scaleY,shade,paintActors);
    paintActors(this.world.rockSmash.effects,true);
    paintActors(this.world.digging.effects,true);
    paintActors(scene.getObjectByName('Wilderness · temporary objects'),true);
    paintActors(this.world.plantCuts.stumps,true);
    paintActors(this.world.illincocha?.group,true);
    paintActors(this.world.valleyForest?.group,true);
    paintActors(this.world.heritage?.group,true);
    paintActors(this.world.valleyFauna?.group,true);
    paintActors(this.world.llaviucuBoulders?.fringe,true);
    paintActors(this.world.streamBoulders?.fringe,true);
    paintActors(scene.getObjectByName('Free Explore encounters'),true);
    paintActors(scene.getObjectByName('Puya and reed encounters'),true);
    paintActors(scene.getObjectByName('Flower visitors'),true);
    paintActors(scene.getObjectByName('Meadow grazer'));
    paintActors(scene.getObjectByName('Cajas atlas wind rose'),true);
    paintActors(scene.getObjectByName('Condor slalom'));
    paintActors(scene.getObjectByName('Trail contacts'));
    paintActors(scene.getObjectByName('Player characters'));
    paintActors(scene.getObjectByName('Lagoon wildlife'), true);
    paintActors(this.world.jayTree?.group, true);
    for(const fork of this.world.guanSite?.forks ?? [])paintActors(fork.group,true);
    paintActors(scene.getObjectByName('Cajas wildlife'), true);
    paintActors(scene.getObjectByName('Botanical specimens'), true);
    if(night)paintSoftwareSky(this,camera,night);
    else if(weather)weatherSky(this,camera,fogColor,weather);
    else daylightSky(this,camera,fogColor);
    paintActors(scene.getObjectByName('Thermal currents'),false,true);
    ctx.putImageData(this.image, 0, 0);
    this.world.lakeShadows?.paint?.(this,camera);
    if(focus>0)this.focusBackground(focus,band);
    if(weather)weatherOverlay(this,camera,weather);
    this.info.render.calls = 1;
    return true;
  }

  dispose() {
    this.subject=this.background=this.wetlandView=null;
    this.points = []; this.faces = []; this.views = this.screen = this.projectedAt = this.areas = null;
    this.batches = []; this.ranges = []; this.world = this.waterSurface = this.waterPalettes = null;
  }
}
