import { matCoverAt } from './milfoil.js';
import { stops } from './site.js';

// Use the same active population, flock alarm, landing slots, soundscape and
// shutter as the other birds. No guided sightings or additional save state.
export function createResidents(world,{birds,addBird,removeBird,makeRoom,settleOn,maxBirds}) {
  const habitat=world.illincocha;
  if(!habitat)return;
  const local=new Map(),lakePair=[],dacnisPair=[],lapwings=[];
  const grow=(key,id,slot,home,flock=[],variant=0)=>{
    if(local.has(key))return;
    if(birds.size>=maxBirds)makeRoom(slot);
    if(slot.taken)return;
    const b=addBird(id,slot.x,slot.z,{...home,kind:id,illincocha:key},flock,variant);
    if(!b)return;
    if(slot.kind==='tree')settleOn(b,slot);
    else if(b.mode==='water'){
      b.heading=variant?-1.34:1.34;
      b.target={x:slot.x+(variant?-2:2),z:slot.z-.5};
    }else b.heading=id==='lapwing'?(key==='ligle'?.26:2.45):Math.PI/2;
    local.set(key,b);
  };
  function update(focus,pinned,dusk,dark){
    const dx=focus.x-2146,dz=focus.z+2260,d2=dx*dx+dz*dz;
    if(d2>305**2 && !local.size)return;
    const cover=world.vegetation?.current?.share;
    const wood=world.vegetationEnabled && (cover?.wood??1)>0;
    const flowers=world.vegetationEnabled && (cover?.shrub??1)>0;
    for(const [key,b] of local){
      const supported=b.brain==='water'||b.kind==='lapwing' ||
        (key==='owl'?wood && dusk:!dark && (b.brain==='hummer'?flowers:wood));
      if(birds.has(b) && supported && (d2<305**2 || b===pinned))continue;
      if(birds.has(b))removeBird(b);
      local.delete(key);
    }
    if(d2>235**2)return;
    // A pair in a channel between the beds. The guide only says ducks.
    // XC237960 documents this species at Illincocha itself.
    if(!local.has('pintail') || !local.has('companion')){
      const pond={x:2117,z:-2307,r:15,water:habitat.level};
      for(const [key,x,z,v] of [['pintail',2117,-2307,0],['companion',2120.6,-2309,1]]){
        if(world.sampleWaterLevel(x,z)===pond.water)
          grow(key,'yellow-billed-pintail',{x,z},pond,lakePair,v);
      }
    }
    // The recording XC239200 places Andean Lapwing at this lake. A
    // simulated pair can use the open, gently sloping turf to the west.
    if(lapwings.length<2){
      const [x,z]=stops.turf.look;
      const bank={x,z,r:12};
      for(const [key,dx,dz] of [['ligle',0,0],['sentinel',-1.6,-2.1]]){
        if(!world.sampleWater(x+dx,z+dz))grow(key,'lapwing',{x:x+dx,z:z+dz},bank,lapwings);
      }
    }
    if(!wood&&!flowers)return;
    const {trees:t,shrubs}=habitat.prepare();
    // The earlier birding guide mentions occasional horned owls here.
    // Use the park's dawn and dusk window. This is a hunting perch.
    if(wood && dusk && !local.has('owl')){
      const p=t.snag.seats[0];
      grow('owl','paramo-horned-owl',p,{x:p.x,z:p.z,r:25,perches:t.snag.seats});
    }
    if(dark)return;
    if(wood){
      const pair=(key,patch,v)=>{
        if(local.has(key))return;
        const tips=patch.seats.filter(p=>p.leaf);
        const rest=t.rest.seats[v];
        const [a,b]=tips;
        const slot=tips.find(p=>!p.taken)??rest;
        grow(key,'streaked-dacnis',slot,{x:a.x,z:a.z,r:30,perches:[a,b,rest]},dacnisPair,v);
      };
      pair('blue',t.tucshi,0);
      pair('ochre',t.mate,1);
      const branch=(key,id,tree,slots)=>{
        const p=tree.seats[0];
        grow(key,id,p,{x:p.x,z:p.z,r:12,perches:slots});
      };
      if(!local.has('bark'))branch('bark','giant-conebill',t.trunk,t.trunk.seats);
      if(!local.has('low'))branch('low','mouse-colored-thistletail',t.scrub,[...t.scrub.seats,...t.rise.seats]);
    }
    if(flowers){
      const hummer=(key,id,from,to,leaves)=>{
        if(local.has(key))return;
        const blossoms=shrubs.slice(from,to),p=blossoms[0];
        grow(key,id,p,{x:p.x,z:p.z,r:11,shrubs:blossoms,leaves});
      };
      hummer('hillstar','ecuadorian-hillstar',0,3);
      hummer('metal','metaltail',3,6);
      hummer('thorn','blue-mantled-thornbill',6,8,t.tucshi.seats.filter(s=>s.leaf));
    }
  }
  function clear(){
    for(const b of local.values())if(birds.has(b))removeBird(b);
    local.clear();
  }
  function diagnostics(){
    return [...local.values()].map(b=>({id:b.kind,mode:b.mode,act:b.act,x:b.x,y:b.y,z:b.z,visible:b.visible,
      support:b.slot?.feature??(b.target?.shrub?'flower':undefined)}));
  }
  return {update,clear,diagnostics};
}

// A series of short upward reaches, with the toes held down against the
// twig. A bill touching the underside gives no evidence of what was taken.
export function reachUnderLeaf(tp,t,duration) {
  const rise=Math.min(1,Math.max(0,Math.min(t,duration-t)*5));
  const reach=rise*(.46+.54*Math.sin(t*5.4)**2);
  tp.crouch=.25*(1-reach);tp.legTuck=0;
  tp.bodyPitch=.35+.26*reach;
  tp.headPitch=.13+.68*reach;
  tp.headYaw=.17*Math.sin(t*8)*(1-reach);
  tp.tailPitch=-.27*reach;tp.tailSpread=.1+.22*reach;
}

// At the trunk, move one short step at a time. In the thicket, alternate
// between low cover and a higher twig. The dacnis can rest in quinua.
export function nextBranch(b,observer,flee=false) {
  const slots=b.home.perches;
  const here=b.slot,dist=p=>Math.hypot(p.x-observer.x,p.z-observer.z);
  const available=p=>!p.taken && p!==here && dist(p)>b.sp.flush*(flee?1:.8);
  const away=slots.filter(available);
  if(flee)return away.sort((a,c)=>dist(c)-dist(a))[0];
  if(b.kind==='giant-conebill'){
    const i=slots.indexOf(here);
    const candidate=slots[({0:1,1:3,2:0,3:2})[i]??0];
    return available(candidate)?candidate:away[0];
  }
  if(b.kind==='streaked-dacnis'){
    const i=slots.indexOf(here);
    const candidate=slots[i===0?1:i===1&&Math.random()<.35?2:0];
    return available(candidate)?candidate:away[0];
  }
  const next=slots[(slots.indexOf(here)+1)%slots.length];
  return available(next)?next:away[0];
}

// Dabbling is more likely at the bed margin. The probabilities are a
// gameplay model, not a dietary or activity survey.
export function dabbleChance(b) {
  const cover=matCoverAt(b.x,b.z);
  return .16+.39*(1-Math.abs(2*cover-1));
}
