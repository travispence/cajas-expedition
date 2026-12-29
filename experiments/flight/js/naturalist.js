import { Vector3 } from '../vendor/three.module.js';
import { GUIDE_IDS } from './birds.js';
import { FAUNA } from './fauna/species.js';
import { courses, raceKey } from './race-courses.js';
import { SKY_FIGURES } from './night-sky.js';
import { listNotebookPages } from './photo-storage.js';
import { AIR } from './expedition-route.js';
import { fish } from './fishing/round.js';

const key='cajas-naturalist-v1';
const animals=new Set([...Object.values(GUIDE_IDS),'red-dragonfly',...Object.keys(FAUNA),...Object.values(fish).map(f=>f.id)]);
const skyNames=new Map(SKY_FIGURES.map(f=>[f.id,f.name]));
const tracks=courses.map(c=>c.id);
const stamp=(id,name,goal,hint,note,path)=>({id,name,goal,hint,note,path});
export const missions=[
  stamp('bear','The elusive bear','Photograph a spectacled bear.','Look around Mamamag or choose Bear and puya in Tools → Wildlife → Place. Use Camera to frame the bear. WebGL required.',
    'Look for the pale markings around the eyes. At the puya patch the bear can break the stalk and eat its tender centre.',
    'M9 15Q3 9 8 7Q12 5 15 10Q20 8 25 10Q28 5 32 7Q37 9 31 15Q36 29 23 33H17Q4 29 9 15ZM12 17Q17 14 20 20Q23 14 28 17M14 20h2m8 0h2M17 25h6l-3 3Z'),
  stamp('lift','Above the clouds','Cross 5,000 m in rising air.','Choose Ride a thermal. Fly straight for five seconds, then hold a turn near the core. Gain at least 100 m in the thermal.',
    'Warm rising air lets the condor trade a spiralling flight path for altitude. The visible wisps show where the simulation places lift.',
    'M6 26Q1 19 10 18Q11 9 20 14Q28 7 32 19Q40 23 32 26M13 32Q32 28 17 24Q8 21 21 19M20 14V4m-5 5 5-5 5 5'),
  stamp('lakes','Seven lakes','Visit seven named lakes in one flight.','Fly over the centre of each lake. Pause to check the map. Landing or jumping to a new location resets the current flight.',
    'Look for the smaller lakes between the ridges. Their basins form stepping stones across the high páramo.',
    'M4 19 13 9l5 6 6-9 12 13M8 23q4-3 8 0t8 0 8 0M6 28q4-3 8 0t8 0 8 0M12 33h16'),
  stamp('gold','Golden hour','Photograph a lake at sunset.','Select Golden hour under Tools → Settings → Landscape & display. Put open water in the middle of the photo.',
    'Low light picks out the shape of each ridge. Compare the water with the strip of wet ground beside it.',
    'M4 23h32M11 22a9 9 0 0 1 18 0M20 5v4M7 10l3 3m23-3-3 3M9 28h22m-17 5h12'),
  stamp('grove','The hidden forest','Find the Polylepis grove on foot.','Follow Ruta 1 about 600 m from the expedition start. Walk through the woodland on the way to Unidas.',
    'The grove is modelled with crooked, branching Polylepis trunks. The trees are simulated placements on the mapped route.',
    'M15 34q8-9 1-16l-6-4m12 20-2-9 9-8m-10 4 3-12M10 19Q1 16 8 10Q8 5 16 7Q22 1 27 9Q37 8 33 17Q32 22 25 20M7 34h25'),
  stamp('wings','Wings of Cajas','Finish all three condor courses.','Earn 900 points to unlock the next course. Fly Luspa, Toreadora and Mamamag to the end.',
    'The tightest gates are at Mamamag. Watch the outside wing rise in a bank and release the turn before the diamond.',
    'M20 19 10 13 3 12l4 5-3 1 7 4 5 1 1 4-2 3h10l-2-3 1-4 5-1 7-4-3-1 4-5-7 1ZM18 15q2-6 4 0'),
  stamp('night','Night explorer','Find two sky figures from high ground.','Stand at the eastern lookout or above 4,100 m. In the night sky guide, select a figure and look at it for two seconds after dark. Repeat with another.',
    'The guide includes dark shapes in the Milky Way as well as star patterns. Yacana draws on Quechua accounts from Peru.',
    'M7 12 18 18 27 9 31 24 18 18 13 30M5 12h4M7 10v4m8 4h6m-3-3v6m6-12h6m-3-3v6m1 12h6m-3-3v6M10 30h6m-3-3v6'),
  stamp('pair','Hover and touch','Keep a hover and a contact on one visit.','In Hummingbird watch, photograph the first hover. Wait for the camera to move closer and catch the bill at a different flower.',
    'A hover can leave a clear gap. In the second photograph, look for where the tip of the bill meets the blue-green flower.',
    'M7 17h15v17H7ZM12 17V8h20v17H22M10 20h9v9h-9ZM17 13l4-2 5 2 4 4-7-2-3-1Z'),
  stamp('patrol','Reed patrol','Catch a midge in all three winds.','Choose Reed patrol. Launch as the midge comes between the gold marks. Practice with Pause and Step before the faster tailwind.',
    'In this model the dragonfly commits to a course at launch. With a headwind, it falls short unless you let the midge come closer.',
    'M19 17Q4 1 3 10Q4 16 18 19Q3 16 5 24Q8 28 19 20M21 17Q36 1 37 10Q36 16 22 19Q37 16 35 24Q32 28 21 20M20 14v21M17 11a3 3 0 1 0 6 0 3 3 0 1 0-6 0'),
  stamp('chorus','Six calls','Match six frog calls without a miss.','In Frog chorus, compare the mystery call with the three samples. The gold shapes show the rhythm of the same recordings. Each frog appears twice.',
    'The second round uses a different recording of each frog. The shapes compare relative changes within a call, so a taller wave does not mean a louder animal.',
    'M3 20h4m3-7v14m5-20v26m5-18v10m5-17v24m5-19v14m3-7h4'),
  stamp('trout','Two trout','Land a rainbow trout and a brown trout in one round.','Walk to a low bank and face the lake. Choose Fish, then try both ripples. Hold to reel and let go when the line gets tight.',
    'Both trout were introduced to Cajas. The little preñadilla is a native climbing catfish. Look among the rocks when you release your first trout.',
    'M4 20Q15 6 30 18L37 12L35 20L37 28L30 22Q15 34 4 20ZM14 13L21 8L24 14M13 14Q20 21 13 26M10 19h1M17 21h7'),
  stamp('portrait','Two in the frame','Photograph a metaltail and a woolly Puya together on the trail.','Open Field walks → Hummingbird watch → Field camera. Keep the bird and flower in the same picture with the ordinary field camera. Requires WebGL and wildlife.',
    'The pale spike is a staged planting beside Ruta 1. Its flower shapes come from a Taller study of a plant photographed near Estrellascocha.',
    'M5 14V6h8m14 0h8v8M5 26v8h8m14 0h8v-8M11 30V11m-4 5 4 4 4-4m-4 9 4-4m2-5 6 2q5-4 8-6l-3 8 4 5-8-4-2-3'),
  stamp('wild','Wildlife photographer','Photograph ten different animal species.','Choose an animal in Tools → Wildlife and open Camera. Each animal species counts once, including earlier notebook photographs.',
    'Look at the activities recorded with your pictures. The same bird can look very different feeding, swimming and taking off.',
    'M5 14h8l3-5h8l3 5h8v17H5ZM14 22a6 6 0 1 0 12 0 6 6 0 1 0-12 0M29 18h2')
];

const valid=(items,accept)=>new Set(Array.isArray(items)?items.filter(accept):[]);
export function challengeState(raw={}) {
  return {
    earned:valid(raw?.earned,id=>missions.some(m=>m.id===id)),
    species:valid(raw?.species,id=>animals.has(id)),
    races:valid(raw?.races,id=>tracks.includes(id)),
    figures:valid(raw?.figures,id=>skyNames.has(id)),
    best: Number.isInteger(raw?.best) && raw.best>=0 && raw.best<=7 ? raw.best : 0,
    flight:new Set()
  };
}

// Only permanent achievements cross sessions. A fresh launch always begins a new lake run.
export function snapshot(state) {
  const {earned,species,races,figures,best}=state;
  return {earned:[...earned],species:[...species],races:[...races],figures:[...figures],best};
}
export function observe(s,event) {
  const before=s.earned.size;
  switch(event.kind){
    case 'photo':
      for(const id of event.ids) if(animals.has(id))s.species.add(id);
      if(s.species.has('bear'))s.earned.add('bear');
      if(s.species.size>=10)s.earned.add('wild');
      if(event.sunsetLake)s.earned.add('gold');
      if(event.field && event.ids.includes('metaltail') && event.ids.includes('plant:puya-clava-herculis'))s.earned.add('portrait');
      break;
    case 'puya':
      if(event.paired)s.earned.add('pair');
      break;
    case 'dragonfly':
      if(event.courses===3)s.earned.add('patrol');
      break;
    case 'fishing':
      if(event.trout?.includes('rainbow') && event.trout.includes('brown'))s.earned.add('trout');
      break;
    case 'frogs':
      if(event.score===6)s.earned.add('chorus');
      break;
    case 'soar':
      if(event.altitude>=5000 && event.gain>=100 && event.lift>1 && event.climbing)s.earned.add('lift');
      break;
    case 'race':
      if(tracks.includes(event.id))s.races.add(event.id);
      if(s.races.size===tracks.length)s.earned.add('wings');
      break;
    case 'sky':
      if(skyNames.has(event.id))s.figures.add(event.id);
      if(s.figures.size>=2)s.earned.add('night');
      break;
    case 'grove': s.earned.add('grove'); break;
    case 'lake':
      s.flight.add(event.name);
      s.best=Math.min(7,Math.max(s.best,s.flight.size));
      if(s.best===7)s.earned.add('lakes');
      break;
    case 'land': s.flight.clear(); break;
  }
  return [...s.earned].slice(before);
}

// Test the portion of the field camera crop occupied by water. Stop each
// ray at the first terrain intersection, even when a lake lies beyond it.
export function lakeInFrame(camera,frame,world){
  const p=camera.position,ray=new Vector3();
  let water=0;
  for(const u of [.3,.5,.7])for(const v of [.3,.5,.7]){
    ray.set(2*(frame.x+frame.width*u)-1,1-2*(frame.y+frame.height*v),.5).unproject(camera).sub(p).normalize();
    if(ray.y>=0)continue;
    for(let d=1;d<6000;d+=Math.min(9,1+d*.025)){
      const x=p.x+d*ray.x,z=p.z+d*ray.z,y=p.y+d*ray.y;
      if(Math.abs(x - (world.centerX ?? 0))>world.width/2 || Math.abs(z)>world.depth/2)break;
      const level=world.sampleWaterLevel(x,z);
      if(level!==undefined && y<=level){water++;break;}
      if(y<=world.sampleHeight(x,z))break;
    }
    if(water>=2)return true;
  }
  return false;
}

export function naturalist({world,grove,toast}){
  const $=id=>document.getElementById(id);
  const dialog=$('naturalist'), button=$('book-challenge');
  let writable=true;
  function read(){
    try {return challengeState(JSON.parse(localStorage.getItem(key)||'{}'));}
    catch {writable=false;return challengeState();}
  }
  const s=read();
  function merge(){
    const other=read();
    for(const field of ['earned','races','species','figures'])for(const value of other[field])s[field].add(value);
    s.best=Math.max(s.best,other.best);
  }
  function score(){button.textContent='Naturalist Challenge · '+s.earned.size+' / '+missions.length;}
  function record(event,announce=true){
    const unlocked=observe(s,event);
    if(!unlocked.length && event.kind==='soar')return;
    if(writable)try {
      merge();
      localStorage.setItem(key,JSON.stringify(snapshot(s)));
    } catch {writable=false;}
    score();
    if(dialog.open)render();
    if(announce && unlocked.length)toast('Badge earned · '+missions.filter(m=>unlocked.includes(m.id)).map(m=>m.name).join(' & '),4500);
    else if(announce && event.kind==='lake')toast(event.name+' · '+s.flight.size+' of 7 lakes',2400);
    return missions.filter(m=>unlocked.includes(m.id)).map(m=>m.name);
  }
  function progress(id){
    if(s.earned.has(id))return 'Earned ✓';
    if(id==='lakes')return s.flight.size+' / 7 · Best '+s.best;
    if(id==='night')return s.figures.size+' / 2';
    if(id==='wings')return s.races.size+' / 3';
    if(id==='wild')return s.species.size+' / 10';
    return 'Open';
  }
  let chosen;
  const cards=missions.map(m=>{
    const b=document.createElement('button');
    b.type='button';
    b.innerHTML='<svg aria-hidden="true" viewBox="0 0 40 40"><path d="'+m.path+'"/></svg><span>'+m.name+'<small></small></span>';
    b.onclick=()=>{
      chosen=m;
      render();
      $('challenge-goal').parentElement.scrollIntoView({block:'nearest'});
    };
    $('challenge-list').append(b);
    return b;
  });
  function render(){
    chosen??=missions.find(m=>!s.earned.has(m.id))??missions[0];
    $('challenge-total').textContent=s.earned.size===missions.length?'Collection complete':s.earned.size+' of '+missions.length+' badges';
    $('challenge-save').hidden=writable;
    cards.forEach((b,i)=>{
      const id=missions[i].id;
      b.setAttribute('aria-pressed',String(chosen.id===id));
      b.classList.toggle('earned',s.earned.has(id));
      b.querySelector('small').textContent=progress(id);
    });
    const done=s.earned.has(chosen.id);
    $('challenge-goal').textContent=done?'Field note · '+chosen.name:chosen.goal;
    $('challenge-tip').textContent=done?chosen.note:chosen.hint;
    const names={lakes:[...s.flight],night:[...s.figures].map(id=>skyNames.get(id)),wings:courses.filter(c=>s.races.has(c.id)).map(c=>c.name)};
    $('challenge-finds').textContent=(names[chosen.id]||[]).join(' · ');
    const activity={pair:'puya',patrol:'dragonfly',chorus:'frogs'}[chosen.id];
    const tryIt=$('challenge-try');
    tryIt.hidden=!activity;
    if(activity){
      const trigger=document.querySelector('[data-encounter="'+activity+'"]');
      tryIt.textContent='Play '+trigger.textContent;
      tryIt.onclick=()=>{dialog.close();trigger.click();};
    }
    $('challenge-fish').hidden=chosen.id!=='trout';
    $('challenge-portrait').hidden=chosen.id!=='portrait';
  }
  score();
  button.onclick=()=>{merge();score();render();dialog.showModal();};
  for(const course of courses)try{
    const high=Number(localStorage.getItem(raceKey(course)));
    if(Number.isInteger(high) && high>0 && high<=3400)record({kind:'race',id:course.id},false);
  }catch{}
  listNotebookPages().then(pages=>{
    if(pages.length)record({kind:'photo',ids:pages.map(p=>p.id)},false);
  }).catch(()=>{});
  const lakes=world.lakes.filter(l=>l.name).map(l=>({...l,range:Math.max(85,Math.min(350,Math.sqrt(l.area)*.63))}));
  let figure=null,held=0;
  function tick(p,dt,viewed,perched){
    const ground=p.mode==='walk'||perched;
    if(ground)s.flight.clear();
    const altitude=world.baseElevation+p.y;
    if(!s.earned.has('grove') && p.mode==='walk' && Math.hypot(p.x-grove.x,p.z-grove.z)<17)record({kind:'grove'});
    const lookout=AIR.at(-1);
    const sky=ground && (altitude>=4100 || Math.hypot(p.x-lookout.x,p.z-lookout.z)<lookout.radius) ? viewed : null;
    if(sky!==figure)held=0;
    figure=sky;
    if(figure && !s.figures.has(figure) && (held+=dt)>=2)record({kind:'sky',id:figure});
    if(p.mode!=='flight'||!p.cruising || perched)return;
    if(!s.earned.has('lift'))record({kind:'soar',altitude,gain:p.flight.thermalGain,lift:p.flight.thermalLift,climbing:p.flight.verticalSpeed>0});
    for(const lake of lakes){
      if(s.flight.has(lake.name) || (p.x-lake.worldX)**2+(p.z-lake.worldZ)**2>=lake.range**2)continue;
      // A later outing can still use the lake course after earning the
      // stamp. Keep that temporary set out of storage and the toast queue.
      if(s.earned.has('lakes'))s.flight.add(lake.name);
      else record({kind:'lake',name:lake.name});
    }
  }
  return {tick,record,flightLakes:s.flight,resetFlight:()=>observe(s,{kind:'land'}),snapshot:()=>({...snapshot(s),flight:[...s.flight]})};
}
