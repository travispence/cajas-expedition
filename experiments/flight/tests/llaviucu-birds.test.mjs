import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PerspectiveCamera,Scene,Vector3,Vector4} from '../vendor/three.module.js';
import {birdGuide,birdById,selectResident} from '../js/avifauna/guide.js';
import {mergeRecordings,notebookRecordings} from '../js/avifauna/recordings.js';
import {matchingEntries} from '../js/avifauna/index-entries.js';
import {createBird,neutralPose} from '../js/birds.js';
import {observedBehaviors} from '../js/photo-wildlife.js';
import {randomSequence} from '../js/illincocha/site.js';
import {createWildlife} from '../js/wildlife.js';
import {createHabitats} from '../js/habitat-cycle.js';
import {stops,birdStops} from '../js/llaviucu/site.js';
import {plantLookouts} from '../js/llaviucu/forest-plan.js';
import {createHeritage} from '../js/llaviucu/heritage.js';
import {valleyBirdNote,valleyBirds,valleyWeight} from '../js/llaviucu/birds-evidence.js';
import {ripeTips} from '../js/llaviucu/arbor-fruit.js';
import {createBoughs} from '../js/llaviucu/bough-wind.js';
import {pendantTarget,valleyPose,waterAim,takeBerry} from '../js/llaviucu/birds.js';

test('valley records use existing park IDs and preserve ETAPA’s three occasional visitors',()=>{
  assert.equal(valleyBirds.size,52);
  const park=birdGuide.filter(b=>b.sites.some(site=>site.includes('Llaviucu')));
  assert.deepEqual(new Set([...valleyBirds].filter(([,v])=>v.report==='park').map(([id])=>id)),new Set(park.map(b=>b.id)));
  const visitors=[];
  for(const [id,entry] of valleyBirds){
    assert.ok(birdById.has(id),id);
    const [text,source,url]=valleyBirdNote(id);
    assert.ok(text && source && new URL(url).protocol==='https:');
    if(entry.habitat==='occasional'){
      visitors.push(id);
      assert.ok(valleyWeight(id)<1);
    }
  }
  assert.deepEqual(visitors.sort(),['condor','golden-plumed-parakeet','red-faced-parrot']);
  assert.equal(valleyWeight('grebe'),1);
  assert.equal(valleyBirdNote('constructor'),undefined);
  for(const id in birdStops)assert.ok(valleyBirds.has(id),id);
  const bank=JSON.parse(readFileSync(new URL('../data/audio/avifauna/catalog.json',import.meta.url)));
  for(const n of [4,47,63,64]){
    const clips=Object.values(bank.birds[n]).flat();
    const credit=bank.credits.find(c=>clips.some(clip=>clip.source===c.id) && /Llaviuc[uo]/.test(c.where));
    assert.match(credit.license,/^CC BY/);
    if(n===64)assert.equal(credit.page,valleyBirdNote('crimson-woodpecker')[2]);
  }
});

test('the four place names match the documented 52 plus any personal observations',()=>{
  const hearings=new Map(),pages=new Map();
  const results=query=>new Set(matchingEntries({query,hearings,pages,personal:true}).map(b=>b.id));
  for(const name of ['Llaviucu','Llaviuco','Zurucucho','Zorrocucho']){
    assert.deepEqual(results(name),new Set(valleyBirds.keys()));
  }
  const extra=birdById.get('grebe');
  assert.ok(!valleyBirds.has(extra.id));
  hearings.set(extra.id,{id:extra.id,place:'Laguna Llaviucu'});
  assert.deepEqual(results('Llaviucu'),new Set([...valleyBirds.keys(),extra.id]));
  assert.equal(results(extra.latin).size,0);
});

test('the complete valley list has credited playable voices with separate recording localities',()=>{
  const base=new URL('../data/audio/',import.meta.url);
  const read=file=>JSON.parse(readFileSync(new URL(file,base)));
  const bank=mergeRecordings(read('manifest.json'),read('avifauna/catalog.json'));
  const clips=[...valleyBirds.keys()].flatMap(id=>{
    const calls=notebookRecordings(bank,id,base);
    assert.ok(calls.length,id);
    return calls;
  });
  assert.equal(new Set(clips.map(c=>c.file)).size,130);
  assert.equal(new Set(clips.map(c=>c.credit.id)).size,66);
  const local=clips.filter(c=>/Llaviuc[uo]/i.test(c.credit.where));
  assert.equal(local.length,17);
  assert.equal(new Set(local.map(c=>c.credit.id)).size,6);
  const fox=notebookRecordings(bank,'culpeo',base);
  assert.equal(fox.length,1);
  assert.match(fox[0].credit.where,/Chile/);
  for(const {url,credit} of [...clips,...fox]){
    assert.ok(readFileSync(new URL(url)).length>0,url);
    assert.match(credit.licenseUrl,/^https:\/\/creativecommons\.org\/licenses\/by/);
    assert.ok(credit.where && credit.page,credit.id);
  }
});

test('observed eastern loop treerunners are eligible outside Polylepis in this valley only',()=>{
  function pool(region){
    const p={x:region==='Llaviucu'?11500:13000,z:4730,elevation:3150,region};
    const ids=new Set();
    for(let i=0;i<1000;i++)ids.add(selectResident('forest',p,{month:6,dusk:false},()=>i/1000));
    return ids;
  }
  const here=pool('Llaviucu'),away=pool('');
  for(const id of ['pearled-treerunner','white-throated-tyrannulet']){
    assert.ok(here.has(id));
    assert.ok(!away.has(id));
  }
});

// Flat stand and two straight banks. Perch transforms are the actual world
// transforms from the vegetation layer, with no test-only bird positions.
function makeWorld(){
  const [rx,rz]=stops.reed.look,[x,z]=stops.ducks.look;
  const sampleWater=(a,b)=>Math.hypot(a-x,b-z)<20 || (Math.abs(a-rx)<30 && b>rz-.6 && b<rz+18);
  const w={
    width:30000,depth:18000,baseElevation:3000,centerX:0,
    sampleHeight:()=>160,sampleBase:()=>160,sampleWater,sampleWaterLevel:(a,b)=>sampleWater(a,b)?160:undefined,
    perchesNear:()=>[],sampleCoverClass:()=>0,onTrail:()=>false,
    vegetationEnabled:true,vegetation:{current:{share:{wood:1,shrub:1}}},
    livingSky:{hour:9,cover:0},
  };
  const plan=plantLookouts(w,stops);
  w.valleyForest={prepare:()=>plan};
  w.heritage=createHeritage(w,true);
  return w;
}

// The slope at the forest-floor watch climbs away from the path. Use
// world coordinates and the live posed geometry, including the toe morphs.
function antpitta(t,hz,grade=.135,reduced=false){
  const w=makeWorld(),{x,z,look:[tx,tz]}=stops.litter;
  w.valleyForest.litterTouch=new Vector4(0,0,0,0);
  w.forager={uForager:{value:new Vector4()},uForagerPose:{value:new Vector4()}};
  const y=(x,z)=>149.4+(x-tx)*.019+(z-tz)*grade;
  w.sampleBase=y;w.sampleHeight=y;
  const wildlife=createWildlife(new Scene(),w,{condors:false});
  t.after(()=>wildlife.dispose());
  const camera=new PerspectiveCamera(2.54,1.6,.08,500);
  const observer={x,y:y(x,z)+1.62,z};
  camera.position.copy(observer);
  camera.lookAt(tx,y(tx,tz)+.11,tz);
  let time=0,b;
  function step(n=1,dt=1/hz){
    for(let i=0;i<n;i++){
      wildlife.update(dt,time+=dt,{observer,camera,atmosphere:'living',height:720,reducedMotion:reduced});
      b??=[...wildlife.birds].find(a=>a.home.valley==='litter');
      b?.model.group.updateMatrixWorld(true);
    }
  }
  step(2);
  assert.ok(b?.visible);
  const group=b.model.group,feet=group.children.filter(o=>o.name==='Leg').map(o=>o.children[0]);
  assert.equal(feet.length,2);
  const head=group.getObjectByName('Head').children[0],pos=head.geometry.attributes.position;
  const tip=new Vector3();
  let k=0,zmin=Infinity;
  for(let i=0;i<pos.count;i++){
    if(pos.getZ(i)<zmin-1e-5){zmin=pos.getZ(i);k=0;tip.setScalar(0);}
    if(pos.getZ(i)<zmin+1e-5){tip.add(new Vector3().fromBufferAttribute(pos,i));k++;}
  }
  tip.multiplyScalar(1/k);
  const bill=()=>tip.clone().applyMatrix4(head.matrixWorld);
  const v=new Vector3(),height=p=>p.y-y(p.x,p.z);
  function contacts(){
    return feet.map(m=>{
      let h=Infinity;
      for(let i=0;i<m.geometry.attributes.position.count;i++)
        h=Math.min(h,height(m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld)));
      return h;
    });
  }
  return {wildlife,b,w,y,observer,step,height,bill,contacts};
}

test('an antpitta braces both feet and touches the slope with its bill',t=>{
  t.mock.method(Math,'random',randomSequence(253));
  for(const [hz,grade] of [[24,.135],[60,-.135],[90,0]]){
    const {b,step,contacts,height,bill,wildlife}=antpitta(t,hz,grade);
    step(Math.floor(.5*hz));
    function grounded(){
      for(const h of contacts())assert.ok(Math.abs(h)<.0023,'toe gap '+h+' on '+grade);
    }
    grounded();
    assert.ok(wildlife.trigger(b,'peck'));
    let best=1,high=0;
    for(let i=0;i<hz*1.3;i++){
      step();grounded();
      const gap=height(bill());
      best=Math.min(best,gap);
      high=Math.max(high,gap);
    }
    assert.ok(best<.004&&best>-.003,'bill gap '+best);
    assert.ok(high>.085);
    const at=bill();step(3,0);
    assert.ok(at.distanceTo(bill())<1e-8);
  }
});

test('the same loose leaf draws the first search, hop and recoil at different frame rates',t=>{
  t.mock.method(Math,'random',randomSequence(9494));
  let target,timing,steps;
  for(const [hz,reduced] of [[60,false],[15,false],[24,false],[90,false],[30,true]]){
    const {b,w,step,contacts,height,bill}=antpitta(t,hz,.135,reduced);
    const search=b.aux.search,contact=w.valleyForest.litterTouch;
    assert.ok(search);
    target??=search;
    assert.deepEqual(search,target);
    let left=0,landed=0,air=false,frame=0,pressed=false,rebound=false,low=Infinity;
    while(frame++<8.35*hz){
      const x=b.x,z=b.z;
      step();
      const above=contacts(),raised=above.every(n=>n>.002);
      const {uForager:{value:place},uForagerPose:{value:pose}}=w.forager;
      assert.deepEqual(place.toArray(),[b.x,b.z,b.sp.length,1]);
      assert.deepEqual(pose.toArray().slice(0,2),[Math.sin(b.heading),-Math.cos(b.heading)]);
      if(above.every(h=>h>.019))assert.ok(pose.z>.38,'the shadow should soften with height');
      if(!raised)assert.ok(pose.z<.16,'grounded toes should occlude light');
      if(raised&&!air)left++;
      if(!raised&&air)landed++;
      if(!raised&&!air)assert.ok(Math.hypot(b.x-x,b.z-z)<.0015,'sliding foot');
      air=raised;
      if(b.act==='peck'){
        assert.equal(b.x,target.x);
        assert.equal(b.z,target.z);
        const point=bill(),gap=height(point);
        low=Math.min(low,gap);
        if(contact.z>.96){
          pressed=true;
          assert.ok(gap<.003,'contact above leaf');
          assert.ok(Math.hypot(point.x-contact.x,point.z-contact.y)<.028);
          timing??=frame/hz;
          assert.ok(Math.abs(timing-frame/hz)<.18);
        }
        if(contact.w>.61){assert.ok(pressed&&gap>.008);rebound=true;}
      }
    }
    assert.ok(left>0&&left<=2);
    assert.equal(landed,left);
    steps??=left;assert.equal(steps,left);
    assert.ok(low>-.002&&low<.004);
    assert.equal(pressed,!reduced);assert.equal(rebound,!reduced);
    assert.deepEqual(contact.toArray(),[0,0,0,0]);
  }
});

test('giving way to a walker or leaving the site releases the litter immediately',t=>{
  t.mock.method(Math,'random',randomSequence(2025));
  const {b,observer,step,w}=antpitta(t,30);
  step(4*30);
  observer.z=b.z-3;
  step(14);
  assert.equal(b.mode,'air');
  assert.ok(!b.aux.search);
  assert.deepEqual(w.valleyForest.litterTouch.toArray(),[0,0,0,0]);
  assert.equal(w.forager.uForager.value.z,0);
  const again=antpitta(t,60);
  for(let i=0;i<=60*8&&again.w.valleyForest.litterTouch.z<.9;i++)again.step();
  assert.ok(again.w.valleyForest.litterTouch.z>.9);
  again.wildlife.setEnabled(false);
  assert.deepEqual(again.w.valleyForest.litterTouch.toArray(),[0,0,0,0]);
  assert.equal(again.w.forager.uForager.value.z,0);
});

function tip(bird,pose,seat,heading){
  bird.apply(pose);
  bird.group.position.copy(seat);
  bird.group.rotation.y=-heading;
  bird.group.updateMatrixWorld();
  const head=bird.group.getObjectByName('Head').children[0],p=head.geometry.attributes.position;
  let i=0;
  for(let j=1;j<p.count;j++)if(p.getZ(j)<p.getZ(i))i=j;
  return new Vector3().fromBufferAttribute(p,i).applyMatrix4(head.matrixWorld);
}

test('the toucan can touch a berry and the sword-bill enters a pendant tube from below',()=>{
  const plan=makeWorld().valleyForest.prepare();
  const m=plan.fruit[0],pose=neutralPose(),seat=m.perches[0],fruit=m.fruit[0];
  valleyPose({act:'pluck',actT:.85},pose);
  const heading=Math.atan2(fruit.x-seat.x,seat.z-fruit.z);
  assert.ok(tip(createBird('mountain-toucan'),pose,seat,heading).distanceTo(fruit)<.01);
  const b=createBird('sword-billed-hummingbird');
  for(const vine of plan.nectar.filter(v=>v.id==='passiflora'))for(const flower of vine.flowers){
    const t=pendantTarget(vine,flower,0,b.profile);
    const p={...neutralPose(),bodyPitch:.85,headPitch:t.lift};
    const reach=new Vector3(t.x,t.y,t.z);
    const before=tip(b,p,reach,t.facing);
    reach.add(new Vector3(.0052*Math.sin(t.facing),.02,-.0052*Math.cos(t.facing)));
    const after=tip(b,p,reach,t.facing);
    assert.ok(before.y<flower.y && after.y>flower.y && after.distanceTo(flower)<.008);
  }
});

test('each of three Miconia arms carries three distinct berries within the upper mandible',()=>{
  const trees=makeWorld().valleyForest.prepare().fruit.filter(p=>p.id==='miconia');
  assert.equal(trees.length,3);
  const bird=createBird('mountain-toucan');
  for(const {perches:[seat],fruit:[f],matrix} of trees){
    const heading=Math.atan2(f.x-seat.x,seat.z-f.z);
    const treeSeat=seat.clone().applyMatrix4(matrix.clone().invert());
    for(const [k,a] of ripeTips.entries()){
      const pose=neutralPose();
      valleyPose({act:'pluck',actT:.91,aux:{tip:k}},pose);
      const point=treeSeat.clone().add(new Vector3(.25+a.x,.1+a.y,a.z)).applyMatrix4(matrix);
      const gap=tip(bird,pose,seat,heading).distanceTo(point);
      assert.ok(gap<.004,'bill to fruit centre '+gap+' m');
    }
  }
  const b={slot:{fruit:true},actT:.98,aux:{tip:0}};
  takeBerry(b,1);
  assert.equal(b.slot.picked,undefined,'a bird may be flushed before contact');
  b.actT=1.1;
  takeBerry(b,1.1);
  takeBerry(b,1.2);
  assert.equal(b.slot.picked,1);
});

test('two quiet minutes at the forest edge use the whole opening and leave the crop depleted',t=>{
  t.mock.method(Math,'random',randomSequence(556));
  const w=makeWorld(),camera=new PerspectiveCamera(64,1.6,.08,500);
  w.boughs=createBoughs(w);
  w.habitats=createHabitats({storage:null});
  const wildlife=createWildlife(new Scene(),w,{condors:false,software:false});
  t.after(()=>wildlife.dispose());
  const {x,z,hour}=stops.fruit,observer={x,y:161.75,z};
  w.livingSky.hour=hour;
  camera.position.copy(observer);
  let prev,flight=false,transfers=0,crop=0;
  const crowns=new Set();
  for(let i=1;i<=2400;i++){
    wildlife.update(.05,i*.05,{observer,camera,atmosphere:'living'});
    const b=[...wildlife.birds].find(b=>b.home.valley==='fruit');
    assert.ok(b);
    for(const [j,s] of b.home.route.entries()){
      assert.ok(Math.hypot(s.rootX-b.x,s.rootZ-b.z)>.8);
      assert.equal(w.boughs.uniforms.uHarvest.value[j].z,s.picked??0);
    }
    if(b.mode==='perch'){
      crowns.add(b.slot.crown);
      if(flight){
        const turn=Math.atan2(Math.sin(b.heading-prev),Math.cos(b.heading-prev));
        assert.ok(Math.abs(turn)<.15,'facing into the grip at touchdown');
        transfers++;
      }
    }
    const count=b.home.route.reduce((a,s)=>a+(s.picked??0),0);
    if(count!==crop){
      assert.equal(count,crop+1);
      assert.equal(b.act,'pluck');
      assert.ok(b.actT>=1&&b.actT<1.1);
      crop=count;
    }
    prev=b.heading;
    flight=b.mode==='air';
  }
  assert.deepEqual([...crowns],[0,1,2]);
  assert.ok(transfers>=4);
  assert.ok(crop>=6&&crop<=9);
  wildlife.setEnabled(false);
  assert.ok(w.boughs.uniforms.uHarvest.value.every(v=>v.z===0));
});

for(const software of [true,false])test((software?'Canvas':'WebGL')+' live valley flock, fruit, flowers, shaded branches and dusk shoreline',t=>{
  t.mock.method(Math,'random',randomSequence(556));
  const w=makeWorld(),camera=new PerspectiveCamera(64,1.6,.08,500);
  w.habitats=createHabitats({storage:null});
  const marks=new Set();
  w.disturbances={
    add(x,z,y){assert.ok(w.sampleWater(x,z));assert.equal(y,160);marks.add('strike');},
    trail(b,x,z,y){assert.ok(w.sampleWater(x,z));assert.equal(y,160);marks.add('wake');},
  };
  const wildlife=createWildlife(new Scene(),w,{condors:false,software});
  t.after(()=>wildlife.dispose());
  let now=0;
  function step(p){
    const observer={x:p.x,y:161.75,z:p.z};
    camera.position.copy(observer);
    wildlife.update(.1,now+=.1,{observer,camera,atmosphere:'living'});
    assert.ok(wildlife.birds.size<=(software?18:60));
    return [...wildlife.birds].filter(b=>b.home.valley);
  }
  const all=new Set(),occupied=new Set(),crowns=new Map(),dove=new Set();
  for(const key of ['flock','nectar','fruit','shade','ducks','reed','twigs','lookout','litter']){
    const s=stops[key],acts=new Set();
    w.livingSky.hour=key==='reed'?13:s.hour;
    if(key==='reed'){
      for(let i=0;i<6;i++)assert.ok(!step(s).some(b=>b.kind==='night-heron'));
      w.livingSky.hour=s.hour;
    }
    for(let i=0;i<500;i++){
      const list=step(s).filter(b=>b.home.valley===key);
      if(i>5)assert.equal(list.length,key==='flock'?3:key==='ducks'?2:1,key);
      if(key==='ducks')assert.ok(list.filter(b=>b.mode==='under').length<=1);
      for(const b of list){
        assert.ok(Number.isFinite(b.x+b.y+b.z+b.heading));
        all.add(b.kind);
        acts.add(b.act);
        if(b.act==='under')dove.add(b.home.side);
        if(b.slot){
          assert.equal(b.slot.taken,b);
          occupied.add(b.slot);
          if(b.mode==='perch' && key==='flock'){
            if(!crowns.has(b.kind))crowns.set(b.kind,new Set());
            crowns.get(b.kind).add(b.slot.crown);
          }
        }
        if(['strike','inspect','pluck','hover'].includes(b.act)){
          const activity=wildlife.activityLabel(b);
          assert.ok(observedBehaviors({animal:b,activity}).includes('Feeding'),activity);
        }
      }
    }
    const expect={flock:'inspect',nectar:'hover',fruit:'pluck',shade:'still',reed:'strike',ducks:'surface',
      twigs:'inspect',lookout:'look',litter:'walk'}[key];
    assert.ok(acts.has(expect),key+' lacks '+expect);
    if(key==='nectar'){
      const first=w.habitats.site('flowers',w.valleyForest.prepare().nectar[0]);
      assert.ok(first.visits>0 && first.nectar[0]===0);
    }
    if(key==='reed')assert.ok(!w.sampleWater(waterAim(w,key).x,waterAim(w,key).z));
  }
  assert.deepEqual(all,new Set(Object.keys(birdStops)));
  assert.equal(crowns.size,3);
  for(const set of crowns.values())assert.ok(set.size>=3);
  assert.equal(dove.size,2);
  assert.deepEqual(marks,new Set(['wake','strike']));
  assert.equal(wildlife.placed.length,0);
  for(let i=0;i<6;i++)step({x:0,z:0});
  assert.deepEqual(wildlife.diagnostics().llaviucu,[]);
  for(const seat of occupied)assert.ok(!seat.taken);
});

test('the sword-bill can shed water once in a held shower without waiting for an advancing sky',t=>{
  t.mock.method(Math,'random',randomSequence(556));
  const camera=new PerspectiveCamera(64,1.6,.08,500);
  camera.position.set(stops.nectar.x,161.75,stops.nectar.z);
  for(const [duration,quiet] of [[5,false],[1.52,false],[.53,false],[5,true]]){
    const w=makeWorld(),events=[];
    Object.assign(w.livingSky,{rain:.97,cover:1,clock:35});
    w.valleyForest.shedDrops=(b,dt,age)=>events.push([b.actT,age,b.act]);
    const wildlife=createWildlife(new Scene(),w,{condors:false,software:true});
    try{
      let elapsed=0,held;
      for(let i=0;i<176;i++){
        const dt=1/24;
        wildlife.update(dt,elapsed+=dt,{observer:camera.position,camera,atmosphere:'living',reducedMotion:quiet});
        const b=[...wildlife.birds].find(b=>b.home.valley==='nectar');
        if(!held&&b?.act==='shelter')held=elapsed;
        if(held && elapsed-held>duration)Object.assign(w.livingSky,{rain:0,cover:0});
      }
      assert.ok(held);
      assert.equal(w.livingSky.clock,35);
      if(duration<1||quiet)assert.equal(events.length,0);
      else{
        assert.ok(events.length>=17&&events.length<=23,JSON.stringify(events));
        assert.ok(events.every(([,age,act],i)=>age>=0 && age<.88 && (i===0||age>events[i-1][1]) &&
          act===(duration>3?'shelter':'look')));
        if(duration>3)assert.ok(events[0][0]<3);
      }
    }finally{wildlife.dispose();}
  }
});

test('mixed birds shelter in rain, react to an approach and cannot perch in a hidden forest',t=>{
  t.mock.method(Math,'random',randomSequence(902));
  const w=makeWorld(),camera=new PerspectiveCamera(64,1.6,.08,500);
  const wildlife=createWildlife(new Scene(),w,{condors:false,software:true});
  t.after(()=>{
    wildlife.dispose();
    assert.equal(wildlife.diagnostics().llaviucu.length,0);
  });
  let t0=0;
  function run(n,p=stops.flock){
    camera.position.set(p.x,161.65,p.z);
    for(let i=0;i<n;i++)wildlife.update(.1,t0+=.1,{observer:camera.position,camera,atmosphere:'living'});
    return [...wildlife.birds].filter(b=>b.home.valley==='flock');
  }
  const flock=run(1);
  assert.equal(flock.length,3);
  w.livingSky.cover=.95;
  assert.ok(run(10).every(b=>b.act==='shelter'));
  w.livingSky.cover=.1;
  run(15);
  assert.ok(flock.every(b=>b.act!=='shelter'));
  run(12,flock[0].slot);
  assert.ok(flock.every(b=>b.fear>0));
  w.vegetation.current.share.wood=0;
  assert.equal(run(6).length,0);
  w.vegetation.current.share.wood=1;
  assert.equal(run(6).length,3);
  w.livingSky.hour=22;
  assert.equal(run(6).length,0);
  w.livingSky.hour=8;
  assert.equal(run(6).length,3);
});
