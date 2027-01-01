import {stops} from './site.js';
import {searchLitter} from './leaf-bed.js';
import {ripeTips} from './arbor-fruit.js';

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
  return {kind:'tree',x:p.x,y:p.y,z:p.z,rootX:tree.x,rootZ:tree.z,bearingArm:true,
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
      // Leave room for a short bound across the fern gap.
      const [cx,cz]=stops.litter.look;
      const x=cx-.052,z=cz-.082;
      if(world.sampleWater(x,z) || world.onTrail(x,z))return;
      const b=add('undulated-antpitta',{x,z},{r:2.8});
      if(b){
        b.heading=.98;b.dur=5.7;
        b.aux.search=searchLitter(world,b);
      }
    }else{
      const plants=world.valleyForest.prepare()[key];
      if(key==='nectar'){
        const shrubs=plants.filter(t=>t.id==='passiflora' && t.perches.length && t.flowers.length>1)
          .map(t=>({x:t.x,z:t.z,turn:t.turn,flowers:t.flowers,perch:t.perches[0],pendant:true}));
        if(shrubs.length){
          const b=add('sword-billed-hummingbird',shrubs[0],{shrubs});
          if(b){
            b.heading=vineHeading(shrubs[0]);
            b.dur=2.3;
          }
        }
      }else{
        const group=key==='flock'?mixed:[key==='fruit'?'mountain-toucan':key==='twigs'?'mountain-wren':'masked-trogon'];
        const trees=plants.filter(t=>t.perches.length>=group.length && (key!=='fruit'||t.fruit.length));
        for(const [i,id] of group.entries()){
          const route=trees.map((tree,k)=>branch(tree,i,k,key));
          if(route.length){
            const b=add(id,route[0],{route,rank:i});
            if(b && key==='fruit')b.dur=2.18;
          }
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
  return {update,clear,diagnostics,get fruitRoute(){return residents.get('fruit')?.[0]?.home.route;}};
}

// A follower can leave a tree once the leading bird has started toward
// the next one. An approach breaks the pattern and scatters the flock.
export function valleyBranch(b,observer,flee=false){
  const route=b.home.route;
  const safe=p=>p && !p.taken && distance(p,observer)>b.sp.flush*(flee?1:.85);
  if(flee)return route.filter(safe).sort((a,c)=>distance(c,observer)-distance(a,observer))[0];
  if(b.home.valley==='fruit'){
    const choices=route.filter(safe);
    if(choices.length<2)return choices[0];
    const fresh=choices.filter(p=>(p.picked??0)<ripeTips.length);
    const other=fresh.length?fresh:choices;
    const next=route[(route.indexOf(b.slot)+1)%route.length];
    // The first circuit exposes the full opening. Later transfers favour
    // trees with fruit and can double back to an unfinished cluster.
    if(!b.home.circuit&&other.includes(next))return next;
    return other[Math.floor(Math.random()*other.length)];
  }
  const following=b.home.rank && b.flock[0]!==b;
  const next=following?b.flock[0].slot?.crown:(route.indexOf(b.slot)+1)%route.length;
  return safe(route[next])?route[next]:undefined;
}

export function chooseValleyPerch(b,observer,now,setAct,flyToPerch){
  const {valley,rank}=b.home;
  const age=now-b.perchSince;
  const fruit=valley==='fruit'&&b.slot?.fruit;
  const stay=fruit?(b.home.transfers?8+.5*b.perchStay:14):
    valley==='shade'?24:valley==='lookout'?14:rank?2:9;
  if(age>stay){
    const next=valleyBranch(b,observer);
    if(next && (!rank || now-b.flock[0].perchSince>rank*.64 && b.flock[0].mode==='perch')){
      if(fruit){
        const gap=distance(b,next);
        const {x,z}=stops.fruit;
        // Arc on the open side of the feeding trees, clear of the bole.
        const side=Math.sign((z-b.z)*(next.x-b.x)-(x-b.x)*(next.z-b.z));
        b.home.transfers=(b.home.transfers??0)+1;
        if(b.home.transfers>=b.home.route.length)b.home.circuit=true;
        flyToPerch(b,next,{cruise:Math.min(1.38,.31+.091*gap),curve:side*.164,
          endSpeed:.16,startSpeed:.26});
      }else flyToPerch(b,next,{cruise:.58,curve:.12-rank*.11});
      return;
    }
  }
  if(fruit){
    const slot=b.slot,n=slot.picked??0;
    if(n<ripeTips.length&&age>1.9&&now>=(slot.restUntil??0)&&age+2.4<stay){
      setAct(b,'pluck',2.7);
      b.aux.tip=n;
    }else if(age>4&&b.act==='look'&&Math.random()<.18)setAct(b,'sing',1.6);
    else setAct(b,'look',1.3+Math.random()*2.4);
  }
  else if(valley==='shade')setAct(b,'still',4+Math.random()*3);
  else if(valley==='twigs' && b.act!=='inspect')setAct(b,'inspect',1.5+Math.random());
  else if(valley==='flock' && b.act!=='inspect')setAct(b,'inspect',1.1+Math.random());
  else if(Math.random()<.2)setAct(b,'sing',1.6);
  else setAct(b,'look',1+Math.random());
}

const clamp=u=>Math.min(1,Math.max(0,u));
const pulse=(t,a,b,c,d)=>clamp((t-a)/(b-a))*clamp((d-t)/(d-c));
// Move a fruit only as the mandibles close on it. An interruption during
// the approach leaves it on the plant. A long frame cannot take it twice.
export function takeBerry(b,now){
  const {slot,aux}=b;
  if(slot?.fruit&&b.actT>=1.015&&aux.tip===(slot.picked??0)){
    slot.picked=aux.tip+1;
    slot.restUntil=now+5+Math.random()*6;
  }
}

export function valleyPose(b,tp){
  const t=b.actT;
  switch(b.act){
    case 'pluck':{
      // Approach, brace on both feet, and take a mouthful before lifting
      // the tip. The first Miconia fruit is 25 cm ahead and 10 cm up.
      if(b.slot?.fruit)b.heading=b.slot.heading;
      const lean=ramp(t,0,.68)*(1-ramp(t,1.22,1.77));
      const toss=ramp(t,1.43,1.88)*(1-ramp(t,2.01,2.59));
      const bite=ramp(t,.91,1.13);
      tp.bodyPitch=.46-.794*lean+.146*toss;
      const tip=ripeTips[b.aux?.tip??0];
      tp.headPitch=-.092+.098*lean+.78*toss+tip.pitch*lean;
      tp.headYaw=tip.yaw*lean;
      tp.crouch=.25+.25*lean;
      tp.tailSpread=.12+.23*lean;
      tp.tailPitch=-.13*lean;
      tp.morsel=bite*(1-ramp(t,1.91,2.08));
      tp.gape=ramp(t,.39,.65)*(1-.34*bite+.32*ramp(t,1.75,1.96))*(1-ramp(t,2.01,2.19));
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

function ramp(t,start,end){
  const v=clamp((t-start)/(end-start));
  return v*v*(3-2*v);
}

// The vine's last few centimetres run across the feet. Face the gap
// between the first flower and the nearest shoot, in plant coordinates.
export function vineHeading(shrub){return -shrub.turn-2.82;}

export function feedingLook(b,tp,reduced){
  const t=b.actT;
  const m=reduced?.38:1;
  if(b.home.valley==='nectar'){
    // Raise an unwieldy bill to rest it. A sideways glance is short
    // compared to the pauses, particularly just before takeoff.
    const glance=pulse(t%3.4,.17,.32,.52,.72)-pulse(t%3.4,1.62,1.8,1.92,2.1);
    tp.headYaw=.38*m*glance;
    tp.headPitch=.177+.101*ramp(t,b.dur-.54,b.dur)-.044*m*glance;
    tp.bodyPitch=.73-.12*ramp(t,b.dur-.21,b.dur);
    tp.tailPitch=.132+.114*m*pulse(t%3.4,1.48,1.56,1.63,1.84);
    tp.tailSpread=.17*m*Math.abs(glance);
  }else{
    // Inspect the infructescence with one eye, then line up the hook.
    const glance=pulse(t%2.8,.12,.43,.72,1.02);
    tp.headYaw=.38*m*glance-.16*m*pulse(t%2.8,1.41,1.6,1.82,2.04);
    tp.headPitch=.08*glance-.092*ramp(t,.72,1.46);
    tp.tailPitch=.048*m*glance;
  }
}

// The 105 mm rise and 34 mm setback match the vine's pedicel. Aim a
// little beside the central column, with the slight upcurve of the
// actual bill contributing to its angle. The standby point keeps the
// tip just outside the tube.
const axis=Math.atan2(.105,.034);
const dx=Math.cos(axis),dy=Math.sin(axis);
export function pendantTarget(shrub,flower,sector,sp){
  const [,bh,bl]=sp.body,{head,beak}=sp,pitch=.85,tilt=axis-Math.atan2(-beak.drop,beak.length);
  const tip=head.forward+head.r*.95+beak.length,rise=head.up-head.r*.12-beak.drop;
  const reach=bl*.78*Math.cos(pitch)-bh*.62*Math.sin(pitch)+tip*Math.cos(tilt)-rise*Math.sin(tilt);
  const height=sp.legHeight+bh*.82+bh*.62*Math.cos(pitch)+bl*.78*Math.sin(pitch)
    +rise*Math.cos(tilt)+tip*Math.sin(tilt);
  const facing=-shrub.turn,ux=Math.sin(facing),uz=-Math.cos(facing);
  return {flower,sector,facing,x:flower.x-(reach+.016*dx)*ux-.003*uz,
    y:flower.y-height-.016*dy,z:flower.z-(reach+.016*dx)*uz+.003*ux,lift:tilt-.45*pitch};
}

// A short transfer beneath the same flower has no room for a normal
// cruise arc. Brake below the anthers and turn while suspended, keeping
// the long bill clear of the vine. Distant flowers use normal steering.
export function vineTransfer(b,dt,tp){
  const p=b.path,arriving=p.end==='hover';
  const duration=(arriving?.48:.49)+.36*Math.max(0,p.d-.32);
  p.u=Math.min(1,p.u+dt/duration);
  const u=p.u,t=ramp(u,0,1),arch=4*t*(1-t);
  const end=arriving?b.target.facing:vineHeading(b.target.shrub);
  const start=p.fromHeading;
  let delta=Math.atan2(Math.sin(end-start),Math.cos(end-start));
  if(arriving && delta>2.7)delta-=Math.PI*2;
  b.heading=start+delta*ramp(u,.22,.94);
  const below=arriving?t:0;
  b.x=p.sx+(p.tx-p.sx)*t+p.nx*.022*arch-.026*dx*below*Math.sin(end);
  b.z=p.sz+(p.tz-p.sz)*t+p.nz*.022*arch+.026*dx*below*Math.cos(end);
  b.y=p.sy+(p.ty-p.sy)*t+.021*arch-.026*dy*below;
  tp.hover=1;tp.fold=0;tp.legTuck=.72;
  const release=1-ramp(u,0,.45);
  const lift=arriving?ramp(u,.52,1)+(b.wasMode==='hover'?release:0):release;
  tp.bodyPitch=.72-.18*arch+.13*lift;
  tp.headPitch=.22+(b.target.lift-.22)*lift;
  b.wingPhase+=dt*2*Math.PI*b.sp.wingbeat;
}

// Lift along the corolla axis so that the shaft stays inside its narrow
// channel. The brief second push follows the same path, then withdraw
// completely before turning toward another flower or the lookout.
export function probeVine(b,tp){
  const target=b.target,t=b.actT;
  const advance=.108*ramp(t,.1,.78)*(1-ramp(t,1.31,1.92))-.026
    -.008*pulse(t,.94,1.03,1.06,1.19);
  b.heading=target.facing;
  b.x=target.x+Math.sin(target.facing)*advance*dx;
  b.z=target.z-Math.cos(target.facing)*advance*dx;
  b.y=target.y+advance*dy;
  tp.headPitch=target.lift;
  tp.tailPitch=.079-.14*advance/.082;
  return advance>.053;
}

export function huntBank(b,tp,world){
  const {bank}=b.home;
  b.heading=bank.heading;
  // Hold still over one patch, crouch to sight and snap forward.
  // shoreProbe solves the actual horizontal and vertical contact.
  const sight=pulse(b.actT,.09,1.37,2.07,2.84);
  b.aux.jab=pulse(b.actT,1.626,1.817,1.982,2.374);
  tp.bodyPitch=b.sp.stance-.26*sight;
  tp.crouch=.46*sight;
  tp.headPitch=-.398*sight;
  tp.headYaw=.152*Math.sin(b.actT*1.6)*(1-sight);
  if(b.aux.jab>.984 && !b.aux.struck){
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
  if(b.home?.valley==='litter'&&b.mode==='ground'){
    if(b.act==='walk')return 'hopping between the ferns';
    if(b.act==='peck')return 'probing the leaf litter';
  }
  if(b.act==='still')return 'watching from a shaded branch';
  if(b.act==='inspect')return 'foraging in a mixed flock';
  if(b.act==='strike')return 'foraging at the waterline';
  if(b.mode==='hover' && b.target?.lift)return 'probing a hanging flower';
}
