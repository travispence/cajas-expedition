import {stops} from './site.js';

// Angles are headings clockwise from north. Shoreline data are coarser
// than the bird, so find two points on opposite sides of the real water
// mask instead of assuming the tip of a polygon is a suitable place.
function waterline(world){
  const [cx,cz]=stops.reed.look;
  const wet=world.sampleWater(cx,cz);
  let best,score=Infinity;
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12,dx=Math.sin(a),dz=-Math.cos(a);
    for(let r=.4;r<=9;r+=.4){
      if(world.sampleWater(cx+r*dx,cz+r*dz)===wet)continue;
      let land=wet?r:r-.4,water=wet?r-.4:r;
      for(let k=0;k<5;k++){
        const m=(land+water)/2;
        if(world.sampleWater(cx+m*dx,cz+m*dz))water=m;
        else land=m;
      }
      land+=wet?.12:-.12;
      water+=wet?-.1:.1;
      const x=cx+dx*land,z=cz+dz*land;
      const wx=cx+dx*water,wz=cz+dz*water;
      const level=world.sampleWaterLevel(wx,wz);
      const drop=world.sampleHeight(x,z)-level;
      const cost=land+6*Math.abs(drop)+4*(world.shoreHabitat?.densityAt(x,z)??0);
      if(cost<score && !world.sampleWater(x,z) && Number.isFinite(level) &&
        Math.hypot(x-stops.reed.x,z-stops.reed.z)>21){
        best={x,z,wx,wz,level,heading:a+(wet?Math.PI:0)};
        score=cost;
      }
      break;
    }
  }
  return best;
}

export function waterAim(world,key){
  if(key==='ducks'){
    const [x,z]=stops.ducks.look,y=world.sampleWaterLevel(x,z);
    if(Number.isFinite(y))return {x,z,y:y+.07};
  }else if(key==='reed'){
    const p=waterline(world);
    if(p)return {x:p.x,z:p.z,y:world.sampleHeight(p.x,p.z)+.24};
  }
}

const mixed=['spectacled-whitestart','masked-flowerpiercer','superciliaried-hemispingus'];
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const keys=['shade','fruit','flock','nectar','ducks','reed','twigs','lookout','litter'];

// Each member follows a different height through the same sequence of
// crowns. Contacts come from the plant meshes, including their rotation.
function branch(tree,i,crown,key){
  const p=tree.perches[i];
  const fruit=key==='fruit'?tree.fruit?.[i]:null;
  const heading=fruit?Math.atan2(fruit.x-p.x,p.z-fruit.z)
    :Math.atan2(p.x-tree.x,tree.z-p.z)+(i===2?-1:1)*.95;
  return {kind:'tree',x:p.x,y:p.y,z:p.z,rootX:tree.x,rootZ:tree.z,
    treeName:tree.id==='miconia'?'Miconia':'forest tree',heading,crown,fruit};
}

export function createValleyBirds(world,{birds,addBird,removeBird,makeRoom,settleOn,maxBirds}){
  const residents=new Map();
  function spawn(key){
    const flock=[];
    function add(id,p,home,variant=0){
      if(birds.size>=maxBirds)makeRoom(p);
      const b=addBird(id,p.x,p.z,{kind:id,x:p.x,z:p.z,r:14,valley:key,...home},flock,variant);
      if(b && (p.kind==='tree'||p.kind==='masonry'))settleOn(b,p);
      return b;
    }
    if(key==='ducks'){
      const p=waterAim(world,key);
      if(!p)return;
      const water=world.sampleWaterLevel(p.x,p.z);
      const pair={turn:0,feeding:false};
      for(const side of [0,1]){
        const x=p.x+(side?1.5:-.36),z=p.z+(side?-1.5:.25);
        if(world.sampleWaterLevel(x,z)!==water)continue;
        const b=add('andean-duck',{x,z},{water,pair,side},side);
        if(b){
          b.heading=side?-1.15:.94;
          b.target={x:p.x+(side?.9:.21),z:p.z+(side?-1.8:-.18)};
        }
      }
    }else if(key==='reed'){
      const bank=waterline(world);
      if(!bank)return;
      const b=add('night-heron',bank,{bank,r:5});
      if(b)b.heading=bank.heading;
    }else if(key==='lookout'){
      const route=world.heritage?.lookouts;
      if(route?.length)add('streak-throated-bush-tyrant',route[0],{route,rank:0});
    }else if(key==='litter'){
      const [x,z]=stops.litter.look;
      if(world.sampleWater(x,z) || world.onTrail(x,z))return;
      const b=add('undulated-antpitta',{x,z},{r:2.8});
      if(b){b.heading=1.12;b.dur=7;}
    }else{
      const plants=world.valleyForest.prepare()[key];
      if(key==='nectar'){
        const shrubs=plants.filter(t=>t.id==='passiflora' && t.perches.length && t.flowers.length>1)
          .map(t=>({x:t.x,z:t.z,turn:t.turn,flowers:t.flowers,perch:t.perches[0],pendant:true}));
        if(shrubs.length){
          const b=add('sword-billed-hummingbird',shrubs[0],{shrubs});
          if(b){
            const {flowers,perch}=shrubs[0];
            b.heading=Math.atan2(flowers[0].x-perch.x,perch.z-flowers[0].z);
            b.dur=2.3;
          }
        }
      }else{
        const group=key==='flock'?mixed:[key==='fruit'?'mountain-toucan':key==='twigs'?'mountain-wren':'masked-trogon'];
        const trees=plants.filter(t=>t.perches.length>=group.length && (key!=='fruit'||t.fruit.length));
        for(const [i,id] of group.entries()){
          const route=trees.map((tree,k)=>branch(tree,i,k,key));
          if(route.length)add(id,route[0],{route,rank:i});
        }
      }
    }
    if(flock.length)residents.set(key,flock);
  }
  function remove(key,flock){
    for(const b of [...flock])if(birds.has(b))removeBird(b);
    residents.delete(key);
  }
  function update(focus,pinned,period){
    if(!residents.size && (focus.x<8800||focus.x>12300||focus.z<4100||focus.z>5300))return;
    const share=world.vegetation?.current?.share;
    for(const key of keys){
      const allowed=key==='ducks'?!period.dark:key==='reed'?period.dusk:
        !period.dark && world.vegetationEnabled && (key==='nectar'?share?.shrub:share?.wood)!==0;
      const flock=residents.get(key),d=distance(focus,stops[key]);
      // Stream tiny forest birds at their own visual range. A visit to
      // the bridge should not exhaust a flower patch out of sight.
      const compact=['nectar','flock','twigs','lookout','litter'].includes(key);
      if(flock){
        if(!allowed || (d>(compact?110:260) && !flock.includes(pinned)))remove(key,flock);
      }else if(allowed && d<(compact?86:190))spawn(key);
    }
  }
  function clear(){
    for(const [key,flock] of residents)remove(key,flock);
  }
  function diagnostics(){
    const list=[];
    for(const [site,flock] of residents)for(const b of flock)list.push({
      site,id:b.kind,x:b.x,y:b.y,z:b.z,mode:b.mode,act:b.act,visible:b.visible,crown:b.slot?.crown,
    });
    return list;
  }
  return {update,clear,diagnostics};
}

// A follower can leave a tree once the leading bird has started toward
// the next one. An approach breaks the pattern and scatters the flock.
export function valleyBranch(b,observer,flee=false){
  const route=b.home.route;
  const safe=p=>p && !p.taken && distance(p,observer)>b.sp.flush*(flee?1:.85);
  if(flee)return route.filter(safe).sort((a,c)=>distance(c,observer)-distance(a,observer))[0];
  const following=b.home.rank && b.flock[0]!==b;
  const next=following?b.flock[0].slot?.crown:(route.indexOf(b.slot)+1)%route.length;
  return safe(route[next])?route[next]:undefined;
}

export function chooseValleyPerch(b,observer,now,setAct,flyToPerch){
  const {valley,rank}=b.home;
  const age=now-b.perchSince;
  const stay=valley==='shade'?24:valley==='fruit'||valley==='lookout'?14:rank?2:9;
  if(age>stay){
    const next=valleyBranch(b,observer);
    if(next && (!rank || now-b.flock[0].perchSince>rank*.64 && b.flock[0].mode==='perch')){
      flyToPerch(b,next,{cruise:.58,curve:.12-rank*.11});
      return;
    }
  }
  if(valley==='fruit' && b.slot?.fruit && b.act!=='pluck')setAct(b,'pluck',2.7);
  else if(valley==='shade')setAct(b,'still',4+Math.random()*3);
  else if(valley==='twigs' && b.act!=='inspect')setAct(b,'inspect',1.5+Math.random());
  else if(valley==='flock' && b.act!=='inspect')setAct(b,'inspect',1.1+Math.random());
  else if(Math.random()<.2)setAct(b,'sing',1.6);
  else setAct(b,'look',1+Math.random());
}

const clamp=u=>Math.min(1,Math.max(0,u));
const pulse=(t,a,b,c,d)=>clamp((t-a)/(b-a))*clamp((d-t)/(d-c));
export function valleyPose(b,tp){
  const t=b.actT;
  switch(b.act){
    case 'pluck':{
      // Lean out to the berry, then tip the bill up. Feet stay planted.
      if(b.slot?.fruit)b.heading=b.slot.heading;
      const lean=pulse(t,0,.64,1.09,1.53),toss=pulse(t,1.33,1.66,1.86,2.35);
      tp.bodyPitch=.46-.67*lean+.18*toss;
      tp.headPitch=-.08*lean+.79*toss;
      tp.crouch=.21+.29*lean;
      tp.tailSpread=.12+.23*lean;
      break;
    }
    case 'still':
      tp.headYaw=t<1.3?.43:t<2.9?-.32:.04;
      tp.headPitch=t<2.9?-.24:-.06;
      tp.tailPitch=-.18;
      break;
    case 'inspect':{
      const peek=Math.sin(t*4.6)**4;
      tp.headYaw=.42*Math.cos(t*4.6);
      tp.headPitch=-.23-.44*peek;
      tp.bodyPitch-=.31*peek;
      tp.tailSpread=b.kind==='spectacled-whitestart'?.92*peek:.19;
      if(b.kind==='mountain-wren')tp.tailPitch=.54+peek*.4;
      break;
    }
  }
}

// The pendant tube opens downward and slightly out from the stem. Compute
// the tip offset for a lifted bill (the default probe is almost horizontal).
export function pendantTarget(shrub,flower,sector,sp){
  const [,bh,bl]=sp.body,{head,beak}=sp,pitch=.85,tilt=1.31;
  const tip=head.forward+head.r*.95+beak.length,rise=head.up-head.r*.12-beak.drop;
  const reach=bl*.78*Math.cos(pitch)-bh*.62*Math.sin(pitch)+tip*Math.cos(tilt)-rise*Math.sin(tilt);
  const height=sp.legHeight+bh*.82+bh*.62*Math.cos(pitch)+bl*.78*Math.sin(pitch)
    +rise*Math.cos(tilt)+tip*Math.sin(tilt);
  const facing=-shrub.turn;
  return {flower,sector,facing,x:flower.x-reach*Math.sin(facing),y:flower.y-height-.016,
    z:flower.z+reach*Math.cos(facing),lift:tilt-.45*pitch};
}

export function huntBank(b,tp,world){
  const {bank}=b.home;
  b.heading=bank.heading;
  const jab=pulse(b.actT,1.6,1.81,2,2.48);
  tp.bodyPitch=.12-.92*jab;
  tp.crouch=.35+.49*jab;
  tp.headPitch=-.36-.41*jab;
  tp.headYaw=.22*Math.sin(b.actT*1.6)*(1-jab);
  if(jab>.9 && !b.aux.struck){
    world.disturbances?.add(bank.wx,bank.wz,bank.level,.24);
    b.aux.struck=true;
  }
}

// Preserve the park's underwater motion and path checks. Keep one duck
// above water while the other forages unless both are escaping a threat.
export function foragePair(b,pointNear,isOpenWater,startDive,setAct){
  const {side,pair}=b.home;
  const partner=b.flock.find(other=>other!==b);
  // A quiet pause before the first dive gives time to compare the two
  // plumages. Keep both birds free to react to a moving observer.
  if(!pair.feeding && b.act==='swim'){
    setAct(b,side?'preen':'rest',side?7:4);
    return;
  }
  pair.feeding=true;
  if(!partner || (pair.turn===side && partner.mode==='water' && partner.act!=='dive')){
    const target=pointNear(b.home.x,b.home.z,5,(x,z)=>isOpenWater(x,z,2),12,1.6);
    if(target){
      pair.turn=1-side;
      startDive(b,target,5+Math.random()*4);
      return;
    }
  }
  b.target=pointNear(b.home.x,b.home.z,3,(x,z)=>isOpenWater(x,z,2) &&
    (!partner || Math.hypot(partner.x-x,partner.z-z)>1.5));
  setAct(b,'swim',3+Math.random()*3);
}

export function valleyActivity(b){
  if(b.slot?.kind==='masonry' && b.mode==='perch' && b.act==='look')return 'watching from the old wall';
  if(b.act==='inspect' && b.kind==='mountain-wren')return 'foraging along a branch';
  if(b.act==='pluck')return 'feeding at a fruit cluster';
  if(b.act==='still')return 'watching from a shaded branch';
  if(b.act==='inspect')return 'foraging in a mixed flock';
  if(b.act==='strike')return 'foraging at the waterline';
  if(b.mode==='hover' && b.target?.lift)return 'probing a hanging flower';
}
