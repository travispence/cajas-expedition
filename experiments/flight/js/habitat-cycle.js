import {phaseAt, sampleWeather} from './weather-field.js';

// Accelerated game time. Keep a small set of places, never a second terrain
// grid or references to meshes that disappear when a cell streams out.
export const habitatKey = 'cajas-habitats-v1';
const limit = 96;
const unit = x => Math.min(1, Math.max(0, x));
const finite = x => Number.isFinite(x) && Math.abs(x) < 50000;
const kinds = ['flowers', 'reeds', 'grass', 'heart'];
const plotTypes = ['grass','grazed','tree','reed','bush'];
const idOf = (kind,x,z) => kind === 'grass'
  ? 'grass/'+Math.round(x/2.5)+'/'+Math.round(z/2.5)
  : kind+'/'+Math.round(x*10)+'/'+Math.round(z*10);

export function groundWeather(sky, site) {
  if (!sky) return null;
  // The squall reaches a distant marsh at a different time from the walker.
  if (sky.front !== 'auto' || !sky.origin) return sky;
  return sampleWeather(sky.hour, phaseAt(sky.time, sky.origin, site));
}
export function sheltered(sky) {
  return !!sky && (sky.day < .43 || sky.rain > .34 || sky.hail > .12);
}

function patch(kind,x,z) {
  const p={kind,x,z,moisture:0,visits:0};
  if (kind==='flowers') Object.assign(p,{nectar:[.96,.72,.84], pollen:[0,0,0], transfers:0});
  if (kind==='grass') p.cover=1;
  if (kind==='reeds') p.midges=4;
  if (kind==='heart') p.growth=1;
  return p;
}

function restore(raw) {
  if (!kinds.includes(raw?.kind) || !finite(raw.x) || !finite(raw.z)) return;
  const p=patch(raw.kind,raw.x,raw.z);
  for (const [key,value] of Object.entries(p)) {
    const v=raw[key];
    if (Array.isArray(value)) {
      if (Array.isArray(v) && v.length===3 && v.every(Number.isFinite)) p[key]=v.map(unit);
    } else if (key==='visits' || key==='transfers') {
      if (Number.isSafeInteger(v) && v>=0) p[key]=v;
    } else if (key==='midges') {
      if (Number.isFinite(v)) p[key]=Math.min(6,Math.max(0,v));
    } else if (key!=='x' && key!=='z' && key!=='kind' && Number.isFinite(v)) p[key]=unit(v);
  }
  return p;
}

// A visit is debited once, on contact. Only the same visitor carrying pollen
// from a different flower can transfer it. Empty flowers take time to refill.
export function sip(p,index,visitor) {
  if (p.nectar[index] < .16) return false;
  const transferred = visitor.from != null && (visitor.plant !== p || visitor.from !== index);
  if (transferred) {
    p.pollen[index] = 1;
    p.transfers++;
  }
  visitor.from=index;
  visitor.plant=p;
  p.nectar[index]=0;
  p.visits++;
  return true;
}

export function catchMidge(p) {
  if (p.midges < 1) return false;
  p.midges--;
  p.visits++;
  return true;
}
function recover(p,dt,sky) {
  const growth=dt*plantRate(p,dt,sky);
  if (p.kind==='grass') p.cover=unit(p.cover+growth/52);
  if (p.kind==='heart') p.growth=unit(p.growth+growth/110);
  if (p.kind==='flowers') {
    for(let i=0;i<3;i++){
      p.pollen[i]=unit(p.pollen[i]-dt/38);
      p.nectar[i]=unit(p.nectar[i]+growth/[24,19,22][i]);
    }
  }
  if (p.kind==='reeds' && !sheltered(sky)) {
    // A wet edge supports a brief pulse of adults after the rain stops.
    p.midges=Math.min(6,p.midges+dt*(.068+.23*p.moisture));
  }
}

function plantRate(p,dt,sky){
  const wet=Math.max(sky?.rain??0,sky?.wetness??0);
  p.moisture=unit(Math.max((p.moisture??0)-dt/65,wet));
  return (1+.74*p.moisture)*(.45+.55*(sky?.day??1));
}

export function createHabitats({cuts,storage}={}) {
  const sites=new Map();
  const weatherCells=new Map();
  let turfRevision=0,plot;
  // One bookmark, set by an intentional action. Other animals grazing
  // across the landscape must never replace the player's return point.
  function mark({kind,x,y,z},turn){
    if(!plotTypes.includes(kind) || ![x,y,z,turn].every(finite))return;
    plot={kind,x,y,z,turn};
  }
  function cut(hits,primary,from){
    for(const root of hits)if(root.kind==='grass'){
      site('grass',root).cover=.17;
      turfRevision++;
    }
    if(!primary || primary.kind==='tree' && !primary.felled)return;
    mark(primary,Math.atan2(from.x-primary.x,from.z-primary.z));
  }
  let sky,age=0, sinceSave=0, speed=1, available=true, previous='';
  const store=()=>storage === undefined ? globalThis.localStorage : storage;
  function remember(p){
    const id=idOf(p.kind,p.x,p.z);
    sites.set(id,p);
    if (sites.size>limit) sites.delete(sites.keys().next().value);
    return p;
  }
  try {
    const saved=JSON.parse(storeEnabled()?store().getItem(habitatKey)??'null':'null');
    if (Array.isArray(saved?.sites)) {
      for(const raw of saved.sites.slice(-limit)) {
        const site=restore(raw);
        if(site) remember(site);
      }
      cuts?.restore(saved.cuts);
      if(saved.plot)mark(saved.plot,saved.plot.turn);
      previous=JSON.stringify(saved);
    }
  } catch { /* The simulation also works without persistent storage. */ }
  function site(kind,{x,z}){
    const id=idOf(kind,x,z), p=sites.get(id);
    if (p) sites.delete(id);
    return remember(p??patch(kind,x,z));
  }
  function save(){
    if(!available || !storeEnabled()) return;
    const rows=[...sites.values()].filter(p=>p.visits || p.moisture || p.cover<1 || p.growth<1);
    const roots=cuts?.snapshot()??[];
    if(!rows.length && !roots.length && !plot && !previous) return;
    // Keep full root precision. Millimetre keys bind the saved cuts back
    // to their original instances when a ground tile streams in again.
    const json=JSON.stringify({sites:rows,cuts:roots,plot});
    if(previous===json)return;
    try { store().setItem(habitatKey,json);previous=json; }
    catch { available=false; }
  }
  function storeEnabled(){
    try { available=!!store(); } catch { available=false; }
    return available;
  }
  function advance(dt,frame){
    if(!frame || !sky)weatherCells.clear();
    sky=frame;
    age+=dt*speed;
    sinceSave+=dt;
    if(age<.2)return;
    weatherCells.clear();
    for(const p of sites.values()){
      const before=p.cover;
      recover(p,age,groundWeather(sky,p));
      if(p.kind==='grass' && Math.floor(20*before)!==Math.floor(20*p.cover))turfRevision++;
    }
    age=0;
    if(sinceSave>6){sinceSave=0;save();}
  }
  // A sweep leaves many roots in the same tuft. Share one local sample
  // per 16 m cell, but let each cut retain its moisture through clearing.
  function growthAt(root,dt){
    let local=sky;
    if(sky?.front==='auto' && sky.origin){
      const key=Math.floor(root.x/16)*65536+Math.floor(root.z/16);
      local=weatherCells.get(key);
      if(!local){
        local=groundWeather(sky,root);
        weatherCells.set(key,local);
      }
    }
    return speed*plantRate(root,dt*speed,local);
  }
  function forage(x,z){
    return sites.get(idOf('grass',x,z))?.cover ?? 1;
  }
  function graze(at,amount){
    const p=site('grass',at);
    if (p.cover<.16) return;
    p.cover=unit(p.cover-amount);
    p.visits++;
    turfRevision++;
    cuts?.graze(at);
    return p;
  }
  // Observers can inspect a visit without creating a patch or evicting a
  // saved one. Only a real interaction writes the habitat record.
  const reading=(kind,x,z)=>sites.get(idOf(kind,x,z));
  return {site,save,advance,forage,graze,growthAt,cut,mark,reading,
    get plot(){return plot;},
    get turfRevision(){return turfRevision;},
    get fast(){return speed>1;},set fast(value){speed=value?8:1;},
    get speed(){return speed;},get available(){return available;},
    get size(){return sites.size;},
  };
}
