// Historical GOES-19 sky studies. All coordinates use the same east/south
// metre grid as world.js. The raw comparison planes are never filtered here.
import * as T from '../vendor/three.module.js';
import { skyAt } from './night-sky.js';
import { weatherAt } from './weather-field.js';

export const scenes = {
  morning: {name:'Clear morning', base:1570, mist:.10, shade:.13, top:5200},
  inversion: {name:'Valley inversion', base:684, mist:.61, shade:.19, top:4120},
  ridge: {name:'Western ridges', base:1250, mist:.46, shade:.39, top:5100},
  storm: {name:'Afternoon storm', base:1630, mist:.48, shade:.72, top:11000},
  sunset: {name:'Broken sunset', base:1220, mist:.31, shade:.22, top:6000},
  recent: {name:'Local snapshot', base:1300, mist:.38, shade:.4, top:5600},
};
export const DURATION = 60; // 20 minutes of observations per minute of playback.
export const SIDE = 200, STEP = 500;
const PIXELS = SIDE*SIDE, CHANNELS = 5;
const centre = {x:2880,z:-2260};
const lon = -79.34+(10000+centre.x)/111187.1, lat = -2.89+(9940-centre.z)/110574;
const clamp = x=>Math.max(0,Math.min(1,x));
const mix = (a,b,t)=>a+(b-a)*t;
const dateOptions = {timeZone:'America/Guayaquil',hour:'2-digit',minute:'2-digit',hourCycle:'h23'};
const time = new Intl.DateTimeFormat('en-GB',dateOptions);
const date = new Intl.DateTimeFormat('en-GB',{...dateOptions,day:'numeric',month:'short',year:'numeric'});
export const localTime = (ms,full=false)=>(full?date:time).format(ms);

export function readObservation(bytes, layer, x, z) {
  const offset = ((layer*SIDE+z)*SIDE+x)*CHANNELS;
  const mask=bytes[offset], h=bytes[offset+1], light=bytes[offset+2], ir=bytes[offset+3], depth=bytes[offset+4];
  return {mask:mask>3?null:mask, height:h===255?null:h*80,
    visible:light===255?null:1.6*(light/254)**2, infrared:ir===255?null:150+.8*ir,
    depth:depth===255?null:Math.expm1(depth/49)};
}

// Avoid a square 2 km cloud silhouette. Keep the 500 m light variation, and
// blur only the renderer's fields, with weighted support for missing heights.
function smooth(input, radius) {
  const tmp=new Float32Array(PIXELS), out=new Float32Array(PIXELS);
  for(const [src,dst,stride] of [[input,tmp,1],[tmp,out,SIDE]]){
    for(let i=0;i<PIXELS;i++){
      const k=stride===1?i%SIDE:Math.floor(i/SIDE);
      let sum=0;
      for(let d=-radius;d<=radius;d++)
        sum+=src[i+Math.max(-k,Math.min(SIDE-1-k,d))*stride]*(radius+1-Math.abs(d));
      dst[i]=sum/((radius+1)**2);
    }
  }
  return out;
}

function prepareLayer(sequence, layer, texture) {
  const {bytes,meta,profile}=sequence;
  const weight=new Float32Array(PIXELS), height=new Float32Array(PIXELS);
  const cover=new Float32Array(PIXELS), opacity=new Float32Array(PIXELS);
  const sun=skyAt(Date.parse(meta.frames[layer].midpoint),lat,lon).sun;
  for(let i=0;i<PIXELS;i++){
    const obs=readObservation(bytes,layer,i%SIDE,Math.floor(i/SIDE));
    const cold=clamp((287-(obs.infrared??280))/47);
    const cloud=obs.mask===null?cold:[0,.18,.72,1][obs.mask];
    const bright=obs.visible===null ? cold : clamp((obs.visible/Math.max(.11,sun.y)-.045)*1.36);
    if(obs.height!==null && cloud>.5){
      height[i]=obs.height*cloud;
      weight[i]=cloud;
    }
    cover[i]=cloud;
    // Reflected sunlight is unreliable at grazing angles. At night use
    // thermal contrast. Never mark an unavailable retrieval as observed.
    const estimate=mix(.25+.66*cold,bright,clamp((sun.y-.04)*5));
    opacity[i]=obs.depth>0 ? 1-Math.exp(-obs.depth*.09) : estimate;
    texture[(layer*PIXELS+i)*4+3]=Math.round(255*cold);
  }
  const tops=smooth(height,5),weights=smooth(weight,5),mask=smooth(cover,3),soft=smooth(opacity,2);
  for(let i=0;i<PIXELS;i++){
    const k=(layer*PIXELS+i)*4;
    const top=weights[i]>.005 ? tops[i]/weights[i] : profile.top;
    texture[k]=Math.round(255*mask[i]);
    texture[k+1]=Math.round(255*clamp(top/20000));
    texture[k+2]=Math.round(255*mix(soft[i],opacity[i],.39));
  }
}

export function decodeSequence(buffer, name) {
  const fail=()=>{throw Error('Incomplete Cajas satellite replay')};
  if(buffer.byteLength<4 || !Object.hasOwn(scenes,name))fail();
  const length=new DataView(buffer).getUint32(0,true);
  if(length>32000 || length+4+3*CHANNELS*PIXELS!==buffer.byteLength)fail();
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length)));
  if(meta.format!=='Cajas ABI 1' || meta.name!==name || meta.side!==SIDE || meta.step!==STEP ||
    meta.center?.[0]!==centre.x || meta.center?.[1]!==centre.z ||
    !Array.isArray(meta.frames) || meta.frames.length!==3 ||
    !Array.isArray(meta.shifts) || meta.shifts.length!==2 ||
    meta.frames.some(frame=>!Number.isFinite(frame?.cloudPercent) || frame.cloudPercent<0 ||
      frame.cloudPercent>100 || (frame.medianTop!==null && (!Number.isFinite(frame.medianTop) ||
        frame.medianTop<0 || frame.medianTop>30000))))fail();
  const instants=meta.frames.map(f=>Date.parse(f.midpoint));
  if(instants.some((t,i)=>!Number.isFinite(t)||Math.abs(t-instants[0]-i*600000)>4000) ||
    meta.shifts.some(s=>![s.dx,s.dz].every(n=>Number.isFinite(n)&&Math.abs(n)<=12000)))fail();
  const bytes=new Uint8Array(buffer,4+length);
  const fields=new Uint8Array(3*PIXELS*4);
  const map=new T.DataTexture(fields,SIDE,SIDE*3);
  map.magFilter=map.minFilter=T.LinearFilter;
  const sequence={name,meta,instants,bytes,profile:scenes[name],map,dispose:()=>map.dispose()};
  for(let i=0;i<3;i++)prepareLayer(sequence,i,fields);
  map.needsUpdate=true;
  return sequence;
}

export async function loadSequence(name,source,signal) {
  if(!Object.hasOwn(scenes,name))throw Error('Unknown satellite replay');
  const url=source??new URL('../data/atmosphere/'+name+'.bin',import.meta.url);
  const response=await fetch(url,{signal});
  if(!response.ok)throw Error('Satellite replay unavailable ('+response.status+')');
  return decodeSequence(await response.arrayBuffer(),name);
}

// Match the source time exactly at each stop. The shift is cloud-pattern
// displacement, never a wind measurement near the player's feet.
export function positionAt(sequence,seconds) {
  const position=clamp(seconds/DURATION)*2;
  const layer=Math.min(1,Math.floor(position)), f=position-layer;
  const {instants,meta}=sequence;
  const instant=mix(instants[layer],instants[layer+1],f);
  const {dx,dz}=meta.shifts[layer];
  return {layer,f,instant,dx,dz};
}

export function sampleSequence(sequence,seconds,eye,reference=false) {
  const {name,profile,meta}=sequence;
  const {layer,f,instant,dx,dz}=positionAt(sequence,seconds);
  const {sun,day}=skyAt(instant,lat,lon);
  const hour=((instant/3600000-5)%24+24)%24;
  const fraction=mix(meta.frames[layer].cloudPercent,meta.frames[layer+1].cloudPercent,f)/100;
  const storm=name==='storm', inversion=name==='inversion', ridge=name==='ridge';
  const frame=weatherAt({hour,time:seconds,clock:seconds,origin:centre,eye,front:storm?'rain':'clear',lightning:false});
  const top=i=>meta.frames[i].medianTop??profile.top;
  const ceiling=inversion ? 4110 : mix(top(layer),top(layer+1),f);
  const aloft=T.MathUtils.smoothstep(eye.y+3000,ceiling-110,ceiling+180);
  const shade=name==='recent'?fraction*.57:profile.shade;
  const cover=clamp(.78*shade+.22*fraction);
  const gold=(1-T.MathUtils.smoothstep(Math.abs(sun.y),.045,.40))*day;
  frame.wind.gain*=1+.2*cover;
  frame.wind.speed*=1+.2*cover;
  Object.assign(frame,{day,cover,aloft,gold,front:'satellite',sunset:hour>12 && gold>.5,
    mist:profile.mist, rainHere:frame.rain*(1-aloft),convection:day*(1-cover*.8),
    archive:{name,instant,layer,f,dx,dz,reference,base:profile.base,
      inversion,ridge,storm,ceiling},sunVector:sun.toArray()});
  return frame;
}

// Three fixed camera stations in the Toreadora basin. The ridge is a
// local high point on the model's 40 m grid. No trail access is implied.
export function station(view,world,scene) {
  const ground=(x,z)=>world.sampleHeight(x,z);
  switch(view){
    case 'shore': return {x:3135,z:-2250,y:ground(3135,-2250)+1.85,heading:-1.68,pitch:.14};
    case 'clouds':
      // Fly under the storm's base. A condor at 6 km here would see only fog.
      if(scene==='storm')return {x:3500,z:-2660,y:1370,heading:-1.51,pitch:-.18};
      return {x:4220,z:-2810,y:3020,heading:-1.38,pitch:-.29};
    default: return {x:4060,z:-3860,y:ground(4060,-3860)+12,heading:-1.94,pitch:.083};
  }
}
