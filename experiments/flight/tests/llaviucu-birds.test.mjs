import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PerspectiveCamera,Scene,Vector3} from '../vendor/three.module.js';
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
import {pendantTarget,valleyPose,waterAim} from '../js/llaviucu/birds.js';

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
