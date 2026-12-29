import { stageHeight } from './hydrology/channel.js';
import { shadeShingle } from './hydrology/surface.js';
import { addBrushContact } from './brush-contact.js';
import { plantWind } from './landscape-weather.js';
import {bar,barOffset} from './after-rain/reach-weather.js';
import {barLimit} from './after-rain/memory.mjs';
import * as THREE from '../vendor/three.module.js';
import { streambedSurface } from './scenery.js';

// A moving window over fixed world coordinates. One texel is 18.75 cm and
// a 12 m move is exactly 64 texels, so stones and wet marks stay registered.
const size=512,span=96,step=span/size,band=3.75;

// The ribbon and the surrounding ground use the same distance, water level
// and contact shade. Both materials call this in display space before fog.
export const bankSampleGLSL=`
  uniform vec4 uBankCenter;
  uniform sampler2D uBankMap;
  vec4 bankSample(vec3 p){
    vec2 d=p.xz-uBankCenter.xz;
    float fade=uBankCenter.w*(1.-smoothstep(26.,40.,distance(cameraPosition.xz,p.xz)))
      *(1.-smoothstep(48.,73.,abs(cameraPosition.y-p.y)));
    if(fade<=0. || max(abs(d.x),abs(d.y))>47.)return vec4(4.,0.,0.,0.);
    vec4 data=texture2D(uBankMap,d/${span.toFixed(1)}+.5);
    float level=uBankCenter.y+dot(data.gb,vec2(255.,255./256.));
    float rise=p.y-level;
    return vec4((1.-data.r)*${band},rise,data.a,
      fade*smoothstep(.03,.21,data.r)*(1.-smoothstep(1.35,2.7,abs(rise))));
  }
`;
export const bankGLSL=bankSampleGLSL+`
  uniform sampler2D uReachMap;
  uniform vec4 uStages[5];
  uniform vec4 uSteps[12];
  uniform int uStepCount;
  vec4 bankState(vec3 p){
    vec2 uv=(p.xz-uBankCenter.xz)/96.+.5;
    return uStages[int(texture2D(uReachMap,uv).r*255.+.5)];
  }
  // A heel, sole and offset cleats. The footprint is projected onto the
  // actual terrain and trail, so it cannot float above a sloping bank.
  // Keep this loop free of break and continue, like the rings on the water.
  float prints(vec2 p){
    float ink=0.;
    for(int i=0;i<uStepCount;i++){
      vec4 mark=uSteps[i];
      vec2 d=p-mark.xy;
      if(mark.w<0. && dot(d,d)<=.046){
        float c=cos(mark.z),s=sin(mark.z);
        vec2 q=vec2(dot(d,vec2(c,-s)),dot(d,vec2(s,c)));
        float toe=length((q-vec2(0.,.055))/vec2(.061,.096));
        float heel=length((q+vec2(0.,.094))/vec2(.047,.057));
        float tread=.55+.45*smoothstep(-.64,-.12,sin(217.*(q.y+.36*abs(q.x))));
        ink=max(ink,tread*(1.-smoothstep(.82,1.1,min(toe,heel)))*min(1.,-mark.w));
      }
    }
    return ink;
  }
  // Bare gravel near the toe grades into damp peat, then moss. The width
  // depends on the local rise, so a cut wall and a gravel shelf differ.
  vec4 bankFinish(vec3 p,vec4 bed,vec4 state,sampler2D stone,sampler2D grains,vec3 sky){
    vec2 uv=p.xz+p.y*vec2(.39,.25);
    float hummock=texture2D(grains,p.xz*1.06/256.).g;
    float grain=texture2D(grains,uv*5./256.).r;
    float fleck=texture2D(grains,uv*32./256.).b;
    float rough=.5*hummock+.34*grain+.16*fleck;
    float distanceOut=bed.x+.84*max(0.,bed.y)-state.x*.24;
    float edge=distanceOut+1.21*(rough-.5);
    float wet=1.-smoothstep(.0,.57,edge);
    float exposure=smoothstep(.36,1.35,edge);
    vec3 rock=sqrt(texture2D(stone,uv*.83).rgb);
    vec3 gravel=mix(rock,vec3(.48,.431,.35),.31)*(.69+.48*grain+.19*fleck);
    // Scattered clasts below the size of the individual bank stones. Break
    // their outlines into the same grain as the surrounding mineral bed.
    vec2 cell=uv*vec2(7.6,9.1)+vec2(grain,hummock);
    vec4 chip=texture2D(grains,(floor(cell)+.5)/256.);
    vec2 q=fract(cell)-.5-.43*(chip.xy-.5);
    float r=length(q*vec2(.91,1.28))+.099*(fleck-.5);
    float face=(1.-smoothstep(.20,.32,r))*smoothstep(.17,.74,chip.a);
    float bright=.65+.52*chip.z+.54*smoothstep(-.26,.15,q.y-q.x);
    gravel*=mix(1.,bright,face);
    vec3 peat=vec3(.29,.243,.156)*(.53+.67*grain+.20*fleck);
    vec3 moss=mix(vec3(.20,.243,.118),vec3(.476,.47,.228),grain);
    vec3 turf=mix(peat,moss,smoothstep(.34,.68,rough+.09*exposure))*(.66+.56*fleck+.22*grain);
    vec3 c=mix(gravel,turf,exposure);
    c*=mix(vec3(1.),vec3(.56,.64,.67),wet);
    c+=vec3(.098,.107,.113)*wet*smoothstep(.69,.85,fleck);
    // Slow drying and small reflective hollows in newly exposed gravel.
    // The line of washed-up straw follows the event maximum, not the
    // moving water. Cell choices are stable when the clock is scrubbed.
    float shelf=bed.x+max(0.,bed.y)*2.3;
    float remembered=state.y*(1.-smoothstep(.63,1.92,shelf+rough-.5));
    c*=mix(vec3(1.),vec3(.48,.59,.62),remembered);
    float hollows=texture2D(grains,p.xz*3.1/256.).g;
    float puddle=smoothstep(.70,.77,hollows*.52+grain*.28+rough*.2+.16*state.z)
      *smoothstep(.05,.36,state.z)*smoothstep(.06,.23,state.y-state.x)
      *(1.-smoothstep(.65,1.23,shelf))*(1.-smoothstep(.07,.24,abs(bed.y)));
    vec3 sheen=mix(vec3(.17,.25,.24),vec3(.62,.76,.81),
      .34+.26*fleck+.4*pow(1.-abs(normalize(cameraPosition-p).y),3.));
    c=mix(c,sheen,puddle*.93);
    if(state.w>.01 && shelf<1.34){
      vec2 d=fract(p.xz*5.7)-.5;
      vec3 seed=texture2D(grains,(floor(p.xz*5.7)+.5)/256.).rgb;
      vec2 v=normalize(seed.xy-.5+vec2(.0001));
      vec2 l=vec2(dot(d,v),dot(d,vec2(-v.y,v.x)));
      float line=1.-smoothstep(.05,.32,abs(shelf-.72+(hummock-.5)*.51));
      float twig=1.-smoothstep(.024,.072,abs(l.y+.21*l.x*l.x));
      float leaf=1.-smoothstep(.76,1.,length(l*vec2(3.,8.)));
      float debris=max(twig*(1.-smoothstep(.3,.47,abs(l.x))),leaf*step(.6,seed.x));
      c=mix(c,mix(vec3(.22,.123,.054),vec3(.76,.54,.23),seed.y),
        smoothstep(.02,.35,state.w)*line*debris*smoothstep(.1,.42,seed.z));
    }
    float strength=1.-smoothstep(.38,1.18+1.55*hummock,edge);
    return vec4(c*sqrt(sky),strength*bed.w);
  }`;

export function shadeStreamBanks(shader,uniforms){
  Object.assign(shader.uniforms,uniforms);
  shader.fragmentShader=bankGLSL+`
    uniform sampler2D uBankGrain;
    uniform vec3 uBankSky;
  `+shader.fragmentShader.replace('#include <colorspace_fragment>',`
    #include <colorspace_fragment>
    vec4 bank=bankSample(vGroundWorld);
    if(bank.w>0.){
      vec4 finish=bankFinish(vGroundWorld,bank,bankState(vGroundWorld),uStone,uBankGrain,uBankSky);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,finish.rgb,finish.a);
      gl_FragColor.rgb*=1.-.64*bank.z*bank.w;
    }
    if(uStepCount>0 && distance(cameraPosition,vGroundWorld)<13.)
      gl_FragColor.rgb*=1.-.57*prints(vGroundWorld.xz);
  `);
}

// Reuse the overlap when the window moves by a whole number of texels.
// A single memmove also wraps the end of each row. Clear those columns.
function shiftWindow(grid,dx,dz,empty,size){
  const offset=dz*size+dx;
  if(offset>0)grid.copyWithin(0,offset);
  if(offset<0)grid.copyWithin(-offset,0);
  if(dz>0)grid.fill(empty,(size-dz)*size);
  if(dz<0)grid.fill(empty,0,-dz*size);
  if(dx)for(let j=0;j<grid.length;j+=size){
    if(dx>0)grid.fill(empty,j+size-dx,j+size);
    else grid.fill(empty,j,j-dx);
  }
}

// Rasterize the final welded water triangles. The perimeter of their union
// excludes old banks buried under the receiving river at a confluence.
function wetFootprint(streams,ground,level,rough,source,lift,x0,z0,old,bed){
  const size=Math.sqrt(level.length),span=step*size;
  const {position,wetSide,margin,river,current,junction,studyCut,hydraulic,stageLift}=streams.mesh.geometry.attributes;
  const xyz=position.array,wet=wetSide.array,shore=margin.array;
  const high=i=>stageLift ? stageLift.getX(i) : (1-Math.abs(current.getX(i)))*(1-junction.getX(i));
  const xmax=x0+span,zmax=z0+span;
  const left=old.x-span/2,right=old.x+span/2,bottomEdge=old.z-span/2,topEdge=old.z+span/2;
  const moveX=Math.round((x0-left)/step-.5),moveZ=Math.round((z0-bottomEdge)/step-.5);
  const reuse=Math.abs(moveX)<size && Math.abs(moveZ)<size;
  if(reuse){
    if(!moveX && !moveZ)return old.w>0;
    shiftWindow(level,moveX,moveZ,-Infinity,size);
    shiftWindow(rough,moveX,moveZ,0,size);
    shiftWindow(source,moveX,moveZ,0,size);
    shiftWindow(lift,moveX,moveZ,0,size);
  }else level.fill(-Infinity);
  for(const tile of streams.chunks.children){
    const {min,max}=tile.geometry.boundingBox;
    if(max.x<x0 || max.z<z0 || min.x>xmax || min.z>zmax)continue;
    const ids=tile.geometry.index.array;
    for(let k=0;k<ids.length;k+=3){
      const a=ids[k],b=ids[k+1],c=ids[k+2];
      if(shore[a] || shore[b] || shore[c])continue;
      const ax=xyz[3*a],bx=xyz[3*b],cx=xyz[3*c];
      if(Math.max(ax,bx,cx)<x0 || Math.min(ax,bx,cx)>xmax)continue;
      const az=xyz[3*a+2],bz=xyz[3*b+2],cz=xyz[3*c+2];
      if(Math.max(az,bz,cz)<z0 || Math.min(az,bz,cz)>zmax)continue;
      if(reuse && Math.min(ax,bx,cx)>=left && Math.max(ax,bx,cx)<=right &&
        Math.min(az,bz,cz)>=bottomEdge && Math.max(az,bz,cz)<=topEdge)continue;
      const dx=bx-ax,dz=bz-az,ex=cx-ax,ez=cz-az,det=dx*ez-ex*dz;
      if(Math.abs(det)<1e-8)continue;
      const lo=Math.max(0,Math.ceil((Math.min(ax,bx,cx)-x0)/step));
      const hi=Math.min(size-1,(Math.max(ax,bx,cx)-x0)/step);
      const bottom=Math.max(0,Math.ceil((Math.min(az,bz,cz)-z0)/step));
      const top=Math.min(size-1,(Math.max(az,bz,cz)-z0)/step);
      const strength=rough ? Math.min(1,Math.max(current.getZ(a),river.getZ(a)*2)) : 0;
      for(let j=bottom;j<=top;j++)for(let i=lo;i<=hi;i++){
        const x=x0+i*step,z=z0+j*step;
        const u=((x-ax)*ez-(z-az)*ex)/det,v=((z-az)*dx-(x-ax)*dz)/det,w=1-u-v;
        if(u<0 || v<0 || w<0 || Math.abs(wet[a]*w+wet[b]*u+wet[c]*v)>1)continue;
        const cut=studyCut ? studyCut.getX(a)*w+studyCut.getX(b)*u+studyCut.getX(c)*v : 0;
        const h=xyz[3*a+1]*w+xyz[3*b+1]*u+xyz[3*c+1]*v-cut;
        if(ground(x,z)>h+.003)continue;
        const n=j*size+i;
        level[n]=h;
        if(!source)continue;
        if(rough)rough[n]=strength;
        if(bed && hydraulic){
          // Hold the stage at a confluence without making its central
          // pool artificially shallow. Interpolate depth independently.
          const rim=Math.abs(wet[a]*w+wet[b]*u+wet[c]*v);
          const centre=hydraulic.getX(a)*w+hydraulic.getX(b)*u+hydraulic.getX(c)*v;
          bed[n]=Math.round(255*centre*(1-rim)**1.24);
        }
        lift[n]=Math.round(255*(w*high(a)+u*high(b)+v*high(c)));
        source[n]=w>u && w>v?a:u>v?b:c;
      }
    }
  }
  for(let i=0;i<level.length;i++)if(Number.isFinite(level[i]))return true;
  return false;
}

// Both renderers sample the same wet triangles and storm stage. WebGL
// can measure the fitted bed. Canvas retains the light terrain mesh,
// so use its modelled cross-section when the ground has no incision.
function readChannel(streams,x,z,base,id,lift,depthAtBase){
  const {response,river,flowing,hydraulic}=streams.mesh.geometry.attributes;
  if(!hydraulic)return {y:base};
  const stages=streams.climate.levels;
  const type=response.getX(id),stage=stages[4*type];
  const dx=river.getX(id),dz=river.getY(id);
  const y=base+stageHeight*stage*lift;
  const speed=hydraulic.getY(id)*4.5*(1+.68*stage)*flowing.getX(id);
  const depth=Math.max(0,depthAtBase+y-base);
  const shingle=streams.climate.site && Math.abs(z-bar.z)<2.8 &&
    Math.abs(barOffset(x,z))<.54+Math.max(0,Math.abs(z-bar.z)-.35)*.22 && stages[0]<barLimit;
  return {x,z,y,base,dx,dz,type,speed,depth,impact:hydraulic.getZ(id),drop:hydraulic.getW(id),stage,shingle};
}

// Canvas has the water mesh but no shader window. Reuse the same
// occlusion test on a 12 m square, allocated only when near a stream.
export function makeShallowsProbe(streams,ground) {
  const width=64, radius=step*width/2, blank={x:Infinity,z:Infinity};
  let level,lift,source,bed,centerX,centerZ;
  return (x,z)=>{
    if(!streams.contains(x,z))return;
    if(!level || Math.abs(x-centerX)>radius-step || Math.abs(z-centerZ)>radius-step){
      level??=new Float32Array(width*width);
      lift??=new Uint8Array(width*width);
      source??=new Uint32Array(width*width);
      bed??=new Uint8Array(width*width);
      centerX=Math.round(x/step)*step;
      centerZ=Math.round(z/step)*step;
      wetFootprint(streams,ground,level,null,source,lift,
        centerX-radius+.5*step,centerZ-radius+.5*step,blank,bed);
    }
    const i=Math.floor((x-centerX+radius)/step),j=Math.floor((z-centerZ+radius)/step);
    const k=i+width*j;
    if(Number.isFinite(level[k]))return readChannel(streams,x,z,level[k],source[k],lift[k]/255,Math.max(.043,bed[k]*(1.2/255)));
  };
}

export function makeStreamBanks(streams,surface,{ground,water,trail,rocks,noise,hash,ford,terrainGroup,vegetationGroup,brush,wind}){
  const level=new Float32Array(size*size),rough=new Float32Array(size*size);
  const lift=new Uint8Array(size*size),edges=[];
  const source=new Uint32Array(size*size),classes=new Uint8Array(size*size);
  const reachMap=new THREE.DataTexture(classes,size,size,THREE.RedFormat);
  const {response,river,hydraulic}=streams.mesh.geometry.attributes;
  const stages=streams.climate.levels;
  const data=new Uint8Array(size*size*4);
  const map=new THREE.DataTexture(data,size,size);
  map.minFilter=map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  const center=new THREE.Vector4(Infinity,0,Infinity,0);
  const shared={uBankMap:{value:map},uBankCenter:{value:center},uReachMap:{value:reachMap},
    uFlowTime:{value:streams.climate.clocks},uStages:{value:stages},uSteps:{value:new Float32Array(12*4)},uStepCount:{value:0}};
  const u=surface.material.uniforms;
  Object.assign(u,shared);
  if(streams.climate.site)u.uBar.value.set(bar.x,bar.z);
  const uniforms={...shared,uBankSky:u.uSky,uBankGrain:u.grainMap,uStone:u.stoneTile};
  const pixelX=x=>(x-center.x)/step+size*.5-.5;
  const pixelZ=z=>(z-center.z)/step+size*.5-.5;
  const flooded=(x,z)=>Number.isFinite(level[Math.round(pixelZ(z))*size+Math.round(pixelX(x))]);
  const details=bankDetails({ground,water,trail,rocks,noise,hash,terrainGroup,vegetationGroup,shade,u,flooded,brush,wind});
  // Stamp a compact distance kernel at each shoreline pixel. Two filtered
  // bytes carry the nearest local water elevation with millimetre precision.
  const radius=band/step,weights=new Uint8Array((2*radius+1)**2);
  let sample=0;
  for(let j=-radius;j<=radius;j++)for(let i=-radius;i<=radius;i++)
    weights[sample++]=Math.round(255*Math.max(0,1-Math.hypot(i,j)/radius));
  function paint(i,j,y,type,id){
    const h=Math.round((y-center.y)*256);
    for(let v=Math.max(-j,-radius);v<=Math.min(size-1-j,radius);v++){
      const k=4*((j+v)*size+i),q=(v+radius)*(2*radius+1)+radius;
      for(let s=Math.max(-i,-radius);s<=Math.min(size-1-i,radius);s++){
        const p=k+4*s,strength=weights[q+s];
        if(strength<=data[p])continue;
        // Wet texels own their exact flow samples. Dry texels in this
        // same cache may borrow the nearest shore sample for the sedges.
        // Channel tests always consult the water level first.
        if(!Number.isFinite(level[p>>2]))source[p>>2]=id;
        classes[p>>2]=type;
        data[p]=strength;data[p+1]=h>>8;data[p+2]=h&255;
      }
    }
  }
  function shade(x,z,r,weight){
    const a=pixelX(x),b=pixelZ(z),s=Math.max(1.15,r/step);
    for(let j=Math.max(0,Math.ceil(b-s));j<=Math.min(size-1,b+s);j++)
      for(let i=Math.max(0,Math.ceil(a-s));i<=Math.min(size-1,a+s);i++){
        const f=1-((i-a)**2+(j-b)**2)/(s*s),k=(j*size+i)*4+3;
        if(f>0)data[k]=Math.max(data[k],Math.round(255*weight*f*f));
      }
  }
  let plants,lastRim=0;
  function update(eye,vegetation,shore=1,supports=()=>true){
    const rim=vegetation?Math.min(1,Math.max(0,shore-1)*.42):0;
    if(eye.y-ground(eye.x,eye.z)>75){
      if(center.x!==Infinity){
        center.set(Infinity,0,Infinity,0);
        details.reset();details.finish();
      }
      return;
    }
    if(Math.abs(eye.x-center.x)<=7 && Math.abs(eye.z-center.z)<=7 && plants===vegetation && lastRim===rim)return;
    lastRim=rim;
    const x=Math.round(eye.x/12)*12,z=Math.round(eye.z/12)*12;
    plants=vegetation;
    const x0=x-span/2+step/2,z0=z-span/2+step/2;
    const visible=wetFootprint(streams,ground,level,rough,source,lift,x0,z0,center);
    center.set(x,Math.floor(ground(x,z))-128,z,0);
    details.reset();edges.length=0;
    if(visible){
      center.w=1;
      data.fill(0);classes.fill(0);
      for(let j=1;j<size-1;j++)for(let i=1;i<size-1;i++){
        const k=j*size+i,y=level[k];
        if(!Number.isFinite(y))continue;
        const dx=Number.isFinite(level[k-1])-Number.isFinite(level[k+1]);
        const dz=Number.isFinite(level[k-size])-Number.isFinite(level[k+size]);
        if(!dx && !dz)continue;
        const px=x0+i*step,pz=z0+j*step;
        if(ford && ford.distance(px,pz)<11)continue;
        edges.push(k);
        const id=source[k],type=response.getX(id);
        paint(i,j,y,type,id);
        if((px-x)**2+(pz-z)**2>35*35)continue;
        const length=Math.hypot(dx,dz);
        details.scatter(px,pz,y,dx/length,dz/length,rough[k],vegetation,type,river.getX(id),river.getY(id));
      }
      if(rim && streams.contains)details.bankTufts(x,z,streams.contains,rim,supports,source,river,ford);
      for(const {box,boulder} of rocks.itemsNear(x,z,44)){
        if(!boulder?.bankStone)continue;
        const {min,max}=box;
        shade((min.x+max.x)*.5,(min.z+max.z)*.5,(max.x-min.x+max.z-min.z)*.38,.89);
      }
      if(streams.climate.site && Math.hypot(x-bar.x,z-bar.z)<37)details.shingle(channel);
      map.needsUpdate=reachMap.needsUpdate=true;
    }
    details.finish();
  }
  // The same local, occlusion-tested water cells drive the player, drifting
  // leaves and the stereo field. Never use the conservative vegetation mask.
  function channel(x,z){
    const i=Math.round(pixelX(x)),j=Math.round(pixelZ(z));
    if(!center.w || i<0 || j<0 || i>=size || j>=size)return;
    const k=i+j*size;
    if(!Number.isFinite(level[k]))return;
    return readChannel(streams,x,z,level[k],source[k],lift[k]/255,level[k]-ground(x,z));
  }
  function sound(p,heading){
    if(!center.w || !edges.length)return;
    let weight=0,pan=0,near=28,energy=0;
    const c=Math.cos(heading),s=Math.sin(heading);
    for(let i=0;i<edges.length;i+=5){
      const k=edges[i],id=source[k];
      const dx=center.x+(k%size-size/2+.5)*step-p.x;
      const dz=center.z+(Math.floor(k/size)-size/2+.5)*step-p.z;
      const dist=Math.hypot(dx,dz,level[k]+1.85-p.y);
      if(dist>28)continue;
      const e=Math.min(1,.13+rough[k]+river.getZ(id)*1.4+.54*hydraulic.getZ(id)+.68*stages[4*response.getX(id)]);
      const w=(1+e*2)/(3+dist*dist);
      near=Math.min(near,dist);
      pan+=w*(dx*c+dz*s)/Math.max(dist,1);
      weight+=w;energy+=e*w;
    }
    if(weight)return {pan:pan/weight,energy:energy/weight,gain:(1-near/28)**2*(.2+.61*energy/weight)};
  }
  function dampAt(x,z,y) {
    if(!center.w)return false;
    const i=Math.round(pixelX(x)),j=Math.round(pixelZ(z)),k=i+j*size;
    return i>=0 && i<size && j>=0 && j<size && data[4*k]>194 && stages[4*classes[k]+1]>.54 &&
      Math.abs(y-center.y-data[4*k+1]-data[4*k+2]/256)<.34;
  }
  // Terrain and stream shaders consume the same contacts as sound and spray.
  // Keep the ring budget fixed even at the fastest practice pace.
  let marks=[];
  function showTracks(contacts) {
    marks=contacts;
    shared.uStepCount.value=Math.min(12,marks.length);
    for(let i=0;i<shared.uStepCount.value;i++){
      const {x,z,heading,age,life,ring,strength}=marks[i];
      const v=shared.uSteps.value;
      v[i*4]=x;v[i*4+1]=z;v[i*4+2]=Math.PI-heading;
      v[i*4+3]=(ring?1:-strength)*(1-age/life);
    }
  }

  // Folded ochre leaves. Seed on wet cells and integrate the direction of
  // each new triangle rather than moving a texture across both branches.
  const leafGeometry=new THREE.BufferGeometry();
  const blade=[],faces=[],pigment=[];
  for(let i=0;i<=6;i++){
    const t=i/6,width=.031*Math.sin(t*Math.PI)**.76*(1.14-.46*t);
    const curl=.018*(t-.4)**2;
    for(const side of [-1,0,1]){
      blade.push(side*width+.006*Math.sin(t*4),curl+Math.abs(side)*.005,(t-.5)*.153);
      const light=side===0?1:side>0?.62:.45;
      pigment.push(light,.78*light,.4*light);
      if(i && side<1){
        const j=i*3+side+1;
        faces.push(j-3,j,j+1,j-3,j+1,j-2);
      }
    }
  }
  leafGeometry.setAttribute('position',new THREE.Float32BufferAttribute(blade,3));
  leafGeometry.setAttribute('color',new THREE.Float32BufferAttribute(pigment,3));
  leafGeometry.setIndex(faces);
  leafGeometry.computeVertexNormals();
  const leaves=new THREE.InstancedMesh(leafGeometry,
    new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true,emissive:0x180b00}),30);
  leaves.name='Drifting leaves';
  leaves.count=0;leaves.frustumCulled=false;
  terrainGroup.add(leaves);
  const debris=[],pose=new THREE.Object3D();
  const amber=[0xbd732f,0xe4ad54,0xa57539,0xa39347,0xc19b51].map(c=>new THREE.Color(c));
  let serial=0;
  function drift(dt,eye,reduced){
    leaves.count=0;
    if(reduced || !plants || !center.w || !edges.length){
      debris.length=0;
      return;
    }
    for(let n=0;n<6 && debris.length<leaves.instanceMatrix.count;n++){
      const seed=serial++,k=edges[Math.floor(hash(seed,87)*edges.length)];
      const x=center.x+(k%size-size/2+.5)*step+(hash(seed,11)-.5)*2.9;
      const z=center.z+(Math.floor(k/size)-size/2+.5)*step+(hash(seed,17)-.5)*2.9;
      const h=channel(x,z);
      if(h && h.speed>.04 && Math.hypot(x-eye.x,z-eye.z)<18)
        debris.push({x,z,tint:amber[seed%amber.length],size:.64+.46*hash(seed,111),age:0,life:7+hash(seed,21)*12,angle:seed*1.52});
    }
    for(let i=debris.length-1;i>=0;i--){
      const leaf=debris[i],cell=channel(leaf.x,leaf.z);
      leaf.age+=dt;
      if(!cell || cell.shingle || leaf.age>leaf.life || Math.hypot(leaf.x-eye.x,leaf.z-eye.z)>22){
        debris.splice(i,1);continue;
      }
      const scale=Math.min(1,leaf.age*2,leaf.life-leaf.age);
      pose.position.set(leaf.x,cell.y+.012,leaf.z);
      pose.rotation.set(0,leaf.angle+Math.sin(leaf.age*1.46)*.71,.12*Math.sin(leaf.angle+leaf.age*4));
      pose.scale.setScalar(scale*leaf.size);
      pose.updateMatrix();
      leaves.setColorAt(leaves.count,leaf.tint);
      leaves.setMatrixAt(leaves.count++,pose.matrix);
      leaf.x+=cell.dx*dt*cell.speed*.68;
      leaf.z+=cell.dz*dt*cell.speed*.68;
    }
    if(leaves.count)leaves.instanceMatrix.needsUpdate=leaves.instanceColor.needsUpdate=true;
  }
  return {uniforms,update,channel,dampAt,sound,showTracks,drift,sedges:details.grass,shingle:details.stones,
    diagnostics:()=>({leaves:leaves.count,rings:marks.filter(f=>f.ring).length,prints:marks.filter(f=>!f.ring).length}),
    dispose(){map.dispose();reachMap.dispose();leaves.dispose();}};

}

// Short arching blades, with darker roots and isolated bleached tips.
function sedge(hash){
  const points=[],colors=[],triangles=[];
  for(let i=0;i<21;i++){
    const a=i*2.39996+(hash(i,47)-.5)*.46,c=Math.cos(a),s=Math.sin(a);
    const bleached=hash(i,99),age=hash(i,26);
    const reach=.21+.83*age,h=(1.29-.56*reach)*(.68+.56*hash(i,78));
    const width=.009+.018*hash(i,36),twist=hash(i,188)-.5;
    // Long outer leaves have an extra joint. One tip per blade
    // saves a triangle, so a more curved fan needs no larger batch.
    const n=i%3===1?4:3;
    for(let j=0;j<=n;j++){
      const u=j/n,t=u*(1.17-.17*u),k=points.length/3;
      const w=width*(1-.82*t*t);
      const r=reach*(.06+.83*t*t),lift=h*Math.sin(t*(1.46+reach*1.13));
      const light=(.13+1.07*t)*(.66+.44*hash(i,38));
      for(const dir of j===n?[0]:[-1,1]){
        const side=dir*w+twist*(t*t*.26);
        const out=r+dir*w*twist*t;
        points.push(out*c-side*s,lift-.065,out*s+side*c);
        const v=light*(1+dir*.29);
        colors.push(v*(.23+.64*bleached),v*(.33+.39*bleached),v*(.084+.24*bleached));
      }
      if(j)triangles.push(k-2,k-1,k);
      if(j && j<n)triangles.push(k,k-1,k+1);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(triangles);
  return g;
}

// Cosmetic detail only. Keep the surveyed paths and the solid boulders as
// the walking surface. Two reusable batches serve every nearby tributary.
function bankDetails({ground,water,trail,rocks,noise,hash,terrainGroup,vegetationGroup,shade,u,flooded,brush,wind}){
  function batch(group,name,geometry,material,limit,grass){
    const mesh=new THREE.InstancedMesh(geometry,material,limit);
    mesh.name=name;mesh.frustumCulled=false;mesh.count=0;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    material.onBeforeCompile=shader=>{
      if(grass){
        addBrushContact(shader,brush);
        shader.uniforms.uWindGain=wind?.gain??{value:1};
        shader.vertexShader=plantWind(shader,wind)+shader.vertexShader;
      }
      shader.uniforms.uBankTime=u.time;
      shader.uniforms.uStages=u.uStages;
      shader.vertexShader=(grass?'attribute vec4 bend;':'attribute float shoal;')+'uniform vec4 uStages[5];\n'+shader.vertexShader;
      shader.uniforms.uBankSky=u.uSky;
      shader.vertexShader='uniform float uBankTime;uniform vec3 uBankSky;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 root=instanceMatrix[3].xyz;
        ${grass ? `transformed.xz+=position.y*position.y*.78*bendInWind(root.xz,uBankTime,windGust(root.xz,uBankTime));
        float push=bend.w*uStages[int(bend.z)].x;
        transformed.xz+=position.y*position.y*push*bend.xy*(.64+.21*sin(uBankTime*4.3+root.x));
        transformed=bendForHiker(transformed,root,mat3(modelMatrix*instanceMatrix),1.04);
        vColor.rgb*=uBankSky*(.93-.19*push);` : `
        // Flatten one face, tip the crown and give each stone a different
        // fracture pattern, while leaving its foot buried in the ground.
        vec3 seed=fract(root.zxy*vec3(2.63,1.73,4.32));
        transformed*=.90+.18*sin(dot(position,seed*6.7)+seed.y*10.);
        transformed.y=min(transformed.y,.52+seed.x*.38);
        transformed.y+=position.x*(seed.z-.5)*.47;
        vShingle=(instanceMatrix*vec4(transformed,1.)).xyz;
        vCap=transformed.y;
        if(shoal<1.)transformed*=1.-smoothstep(shoal-.065,shoal+.05,uStages[0].x);`}
        transformed*=1.-smoothstep(16.,24.,distance(cameraPosition,root));
      `);
      if(!grass)shadeShingle(shader,u.stoneTile,u.grainMap);
    };
    return mesh;
  }
  const stones=batch(terrainGroup,'Stream shingle',new THREE.IcosahedronGeometry(1,1),
    new THREE.MeshLambertMaterial({emissive:0x1a1916}),3200,false);
  const grass=batch(vegetationGroup,'Bank sedges',sedge(hash),
    new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}),6144,true);
  const shoal=new THREE.InstancedBufferAttribute(new Float32Array(stones.instanceMatrix.count),1);
  stones.geometry.setAttribute('shoal',shoal);
  const bends=new THREE.InstancedBufferAttribute(new Float32Array(4*grass.instanceMatrix.count),4);
  grass.geometry.setAttribute('bend',bends);
  const pose=new THREE.Object3D(),color=new THREE.Color();
  function put(mesh,x,y,z,angle,r,h,d){
    if(mesh.count===mesh.instanceMatrix.count)return;
    pose.position.set(x,y,z);
    pose.rotation.y=angle;
    pose.scale.set(r,h,d);
    pose.updateMatrix();
    mesh.setColorAt(mesh.count,color);
    mesh.setMatrixAt(mesh.count++,pose.matrix);
  }
  // Round stones embedded in the bar. Keep the scatter independent of
  // time, and use the same stage threshold as the submerged gravel below.
  function shingle(channel){
    for(let k=0;k<330;k++){
      const dz=5.1*(hash(k,229)-.5),side=(hash(k,97)-.5)*2.65;
      const x=bar.x+bar.skew*dz+side,z=bar.z+dz;
      const cell=channel(x,z);
      if(!cell || stones.count===stones.instanceMatrix.count)continue;
      const pebble=.024+hash(k,640)**3*.147;
      const hue=.14+.31*hash(k,218);
      color.setRGB(hue*1.12,hue,hue*.81);
      put(stones,x,cell.base-.008,z,k*1.22,pebble,pebble*.65,pebble*.79);
      shoal.setX(stones.count-1,barLimit+.23*Math.min(1,Math.abs(dz)*.57)-
        Math.max(0,Math.abs(side)-.49)*.61+.1*(hash(k,903)-.5));
      shade(x,z,pebble*1.58,.78);
    }
  }
  function scatter(x,z,y,nx,nz,rough,plants,type,tx,tz){
    // Seed in world space so a return visit or a camera shift cannot move a clump.
    const seedX=Math.round(x/step),seedZ=Math.round(z/step);
    let id=0;
    const roll=()=>hash(seedX+id++*73,seedZ+827);
    const patch=noise(x*.92,z*.92),turn=Math.atan2(nz,-nx);
    if(patch+.12*rough>.49){
      const n=1+Math.floor(roll()*4);
      for(let j=0;j<n;j++){
        const offset=.015+roll()**2*(.78+.64*rough),along=(roll()-.5)*.85;
        const px=x+nx*offset+nz*along,pz=z+nz*offset-nx*along;
        const r=.033+roll()**3*(.155+.13*rough);
        const angle=turn+roll()*3.1,aspect=.48+.5*roll(),shadeRoll=roll();
        const base=ground(px,pz);
        if(flooded(px,pz) || water(px,pz) || trail(px,pz) || base<y-.46 || base>y+1.1 || rocks.heightAt(px,pz,base)>base+.055)continue;
        const damp=Math.max(0,Math.min(1,1-offset*1.8));
        const v=(.095+.22*shadeRoll)*(1-.26*damp);
        color.setRGB(v*1.06,v,v*(.82+.17*damp));
        const h=Math.min(.23,r*aspect);
        put(stones,px,base-h*.13,pz,angle,r,h,r*(.64+shadeRoll*.42));
        shade(px,pz,r*1.85,.68);
      }
    }
    if(!plants || patch>.71 || roll()<.27)return;
    const offset=.13+1.61*roll()**1.7;
    const n=1+Math.floor(roll()*3);
    for(let j=0;j<n;j++){
      const d=offset+.52*roll(),along=(roll()-.5)*.77;
      const px=x+nx*d+nz*along,pz=z+nz*d-nx*along;
      const base=ground(px,pz),height=.13+.41*roll()**1.35,straw=roll();
      const angle=turn+roll()*5.2;
      if(flooded(px,pz) || base<y-.32 || base>y+1.72 || water(px,pz) || trail(px,pz) || rocks.heightAt(px,pz,base)>base+.04)continue;
      const moisture=Math.max(0,1-d*.47-Math.max(0,base-y)*1.5);
      if(moisture<.16 && straw<.65)continue;
      color.setRGB(.66+.41*straw-.23*moisture,.63+.29*straw+.06*moisture,.51+.4*straw-.16*moisture);
      // Convert the downstream vector into the rotated blade coordinates.
      const c=Math.cos(angle),s=Math.sin(angle);
      if(grass.count===grass.instanceMatrix.count)break;
      bends.setXYZW(grass.count,c*tx-s*tz,s*tx+c*tz,type,moisture);
      put(grass,px,base,pz,angle,height*1.15,height,height);
      shade(px,pz,height*1.17,.63);
    }
  }
  // Fields leave room for a wet channel plus any overhanging blades.
  // The local water mask knows where the bank is actually above water.
  // Cluster the second tier inside this dry strip. A fixed lattice keeps
  // the same roots when the bank map scrolls across the river.
  function bankTufts(x,z,common,amplitude,valid,source,river,ford) {
    const stepSize=step*2;
    const reach=35;
    const x0=Math.floor((x-reach)/stepSize),z0=Math.floor((z-reach)/stepSize);
    const endX=Math.floor((x+reach)/stepSize),endZ=Math.floor((z+reach)/stepSize);
    const {data}=u.uBankMap.value.image;
    const cells=u.uReachMap.value.image.data;
    const center=u.uBankCenter.value;
    for(let j=z0;j<=endZ;j++){
      for(let i=x0;i<=endX;i++){
        const col=i*2+size/2-x/step;
        const row=j*2+size/2-z/step;
        const k0=row*size+col;
        // The top of a cut can sit beyond the 3.75 m shading kernel.
        // A few exposed crowns bridge that shelf. Thin it before sampling
        // the channel mask or the ground, keeping the denser waterline.
        const rank=hash(i+523,j-211);
        if(rank>=amplitude*(data[4*k0]?1:.72))continue;
        const px=(i+.1+.8*hash(i+511,j))*stepSize,pz=(j+.1+.8*hash(i,j+338))*stepSize;
        const k=k0+Math.floor((pz-j*stepSize)/step)*size+Math.floor((px-i*stepSize)/step);
        if((px-x)**2+(pz-z)**2>reach*reach || flooded(px,pz) || !common(px,pz))continue;
        if(ford && ford.distance(px,pz)<11)continue;
        const peat=noise(px*.4,pz*.4),pocket=.45*noise(px*1.9,pz*1.9)+.55*peat;
        const covered=Math.max(0,Math.min(1,(pocket-.24)*2.55));
        const edge=data[4*k]/255;
        if(rank>=amplitude*(.71+.29*edge)*covered || water(px,pz) || trail(px,pz))continue;
        const groundY=ground(px,pz),h=edge ? groundY-(center.y+data[4*k+1]+data[4*k+2]/256):1;
        if(h<-.16 || rocks.heightAt(px,pz,groundY)>groundY+.06 || !valid(px,pz,groundY))continue;
        const hue=hash(i-761,j+313),tilt=hash(i-671,j-15)*6.28;
        const moist=Math.max(0,Math.min(1,edge-.84*h));
        const blade=(.14+.34*covered+.17*peat)*(.58+.86*hue)*(1-.41*moist);
        const r=(.5*blade+.22*covered)*(.84+.76*hash(i+44,j-118));
        const straw=1-Math.min(1,moist*.91+.27*peat);
        color.setRGB(.45+straw*(.47+.8*hue),.73+.43*straw+.16*hue,.54+straw*hue*.55);
        if(grass.count===grass.instanceMatrix.count)return;
        const id=edge?source[k]:0,tx=edge?river.getX(id):0,tz=edge?river.getY(id):0;
        const c=Math.cos(tilt),s=Math.sin(tilt);
        bends.setXYZW(grass.count,c*tx-s*tz,s*tx+c*tz,cells[k],moist);
        put(grass,px,groundY,pz,tilt,r,blade,r*(.65+.54*hue));
        if(edge)shade(px,pz,blade*1.26,.53);
      }
    }
  }
  return {
    bankTufts,
    reset(){stones.count=grass.count=0;shoal.array.fill(1);},
    scatter,shingle,grass,stones,
    finish(){
      if(stones.count)shoal.needsUpdate=true;
      if(grass.count)bends.needsUpdate=true;
      for(const m of [grass,stones]){
        m.visible=!!m.count;
        if(m.count)m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;
      }
    },
  };
}

// A shallow pilot channel at the rocky cascade. Cut the higher side back to
// the stream floor and feather both ends into the existing drainage profile.
export function cutCascadeBed(lines,meta,bedGrid,hillCell) {
  const cx=3981.79,cz=-5810.36,radius=23,n=128;
  const line=lines?.find(path=>path.some(([x,z])=>Math.abs(x-cx)<.05 && Math.abs(z-cz)<.05));
  if(!line)return null;
  const step=meta.cell/n,columns=(meta.nx-1)*n+1;
  const halfX=(meta.originX ?? (meta.nx-1)/2)*meta.cell,halfZ=(meta.ny-1)*meta.cell/2;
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
  const halfX=(meta.originX ?? (meta.nx-1)/2)*meta.cell, halfZ=(meta.ny-1)*meta.cell/2;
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
