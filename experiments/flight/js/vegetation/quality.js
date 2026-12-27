// Multipliers are relative to the original seed grids. Density and geometry
// are independent, so a change in detail does not move a surviving root.
export const layers={
  meadow:'Fine grass',tussock:'Tussocks',flower:'Wildflowers',shrub:'Shrubs',puya:'Puya',
  cushion:'Cushion plants',wood:'Woodland',understory:'Ferns, moss & fungi',shore:'Wet margins',taller:'Taller artwork',
};
export const presets={
  low:     {title:'Low power',  reach:.66,lod:.58,grass:1.25,stands:1.12,flowers:1,rim:1.25,floor:.32},
  balanced:{title:'Balanced',   reach:.9, lod:.89,grass:3.75,stands:2.28,flowers:2,rim:2,floor:.74},
  high:    {title:'High',       reach:1,  lod:1,  grass:4.85,stands:2.88,flowers:3,rim:3,floor:1},
  ultra:   {title:'Cinematic',  reach:1.22,lod:1.22,grass:5.8,stands:3.6,flowers:4,rim:4,floor:1.26},
  photo:   {title:'Photography',reach:1.35,lod:1.6,grass:7,stands:4,flowers:5,rim:5,floor:1.55},
};
export const baseSettings=()=>({profile:'auto',method:'layered',reach:1,lod:1,
  density:Object.fromEntries(Object.keys(layers).map(k=>[k,1]))});
const clamp=(v,a,b,fallback=1)=>Number.isFinite(v)?Math.max(a,Math.min(v,b)):fallback;
export function plantSettings(raw){
  const s=baseSettings();
  if(!raw || typeof raw!=='object')return s;
  if(Object.hasOwn(presets,raw.profile))s.profile=raw.profile;
  if(raw.method==='original'||raw.method==='simple')s.method=raw.method;
  for(const key of Object.keys(layers))s.density[key]=clamp(raw.density?.[key],0,adjustable.has(key)?2:1);
  s.reach=clamp(raw.reach,.5,1.5);
  s.lod=clamp(raw.lod,.5,1.5);
  return s;
}

// Auto only changes the outer band. A slow frame cannot replace an entire
// landscape. Quantise at the edge of the view, leaving nearby blades alone.
export function createPlantQuality(){
  let settings=baseSettings(),detail='medium',version=0,headroom=1,goal=1,seconds=0;
  let slow=0,fast=0;
  const current={density:{},name:'',lod:1,reach:1};
  function resolve(){
    const profile=settings.profile==='auto'?(detail==='medium'?'balanced':detail):settings.profile;
    const spec=presets[profile]??presets.balanced;
    const stock=settings.method==='original';
    const density=current.density;
    for(const key of Object.keys(layers))density[key]=stock?Math.min(1,settings.density[key]):settings.density[key];
    if(!stock){
      density.meadow*=spec.grass;
      density.tussock*=spec.stands;
      density.flower*=spec.flowers;
      density.shore*=spec.rim;
      density.understory*=spec.floor;
    }
    current.lod=clamp((stock?1:spec.lod)*settings.lod,.4,2);
    current.reach=clamp((stock?1:spec.reach)*settings.reach,.4,1.6);
    current.share=Object.fromEntries(Object.keys(layers).map(key=>[key,displayShare(current,key)]));
    current.ground=groundKinds.map(key=>current.share[key]);
    current.filterGround=current.ground.some(value=>value<1);
    current.name=profile;
    current.method=settings.method;
    current.extra=!stock;
    current.simple=settings.method==='simple'||profile==='low';
    current.budget=headroom;
    current.version=++version;
    return current;
  }
  function resetBudget(budget=1){
    headroom=goal=settings.profile==='auto'?clamp(budget,.61,1.19):1;
    current.budget=headroom;
    slow=fast=seconds=0;
  }
  function apply(next,budget=1){
    settings=plantSettings(next);
    resetBudget(budget);
    return resolve();
  }
  function follow(value){
    if(value===detail)return;
    detail=value;
    if(settings.profile==='auto')resolve();
  }
  function adapt(fps,dt){
    if(settings.profile!=='auto' || !(fps>0 && dt>0) || settings.method==='original')return;
    // Hold a 30 Hz capped device steady. Prefer distance to losing contact.
    slow=fps<27?slow+dt:0;
    fast=fps>49?fast+dt:0;
    if(slow>=2.4){goal=Math.max(.61,goal-.13);slow=0}
    if(fast>=9){goal=Math.min(detail==='medium'?1.19:1,goal+.065);fast=0}
    seconds+=dt;
    if(seconds>=.8){
      seconds=0;
      const d=goal-headroom;
      if(Math.abs(d)>.001){
        headroom+=clamp(d,-.0325,.0325,0);
        // A new far plane changes no site's identity, selection or colour.
        // Leave the close grids, wildflowers and LOD allocations untouched.
        current.budget=headroom;
      }
    }
  }
  resolve();
  return {current,apply,follow,adapt,resetBudget,settings:()=>plantSettings(settings)};
}

// One selection for all views of a root (trunk, crown, shadow and impostor).
// Use millimetres after GPU rounding, as in the field tools and save data.
export function rootRank(x,z){
  const a=Math.round(Math.fround(x)*1000),b=Math.round(Math.fround(z)*1000);
  let seed=Math.imul(a,73856093)^Math.imul(b,19349663);
  seed=Math.imul(seed^(seed>>>16),0x7feb352d);
  return ((seed^(seed>>>15))>>>0)/4294967296;
}
export const groundKinds=['tussock','tussock','cushion','puya','shrub'];

// The original stems are never displaced. Additional colonies and tussocks
// have their own seed grids, so thinning does not require re-scattering.
export const adjustable=new Set(['meadow','tussock','flower','shore','understory']);
export function displayShare(quality,category){
  if(!category || !quality?.density)return 1;
  const share=quality.density[category];
  return Number.isFinite(share)?Math.min(1,share):1;
}
