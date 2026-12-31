import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../vendor/three.module.js';
import {ahead,dry,range,ledge,climbPose,stepToss,tentSite,toss,trackLine} from '../js/wilderness/land.js';
import {afloat,landing,launch,paddle} from '../js/wilderness/lake.js';
import {conditions,recordCatch,readAnglerLog,anglerLogSaved,catchHighlight} from '../js/wilderness/angler.js';
import {createCamp} from '../js/wilderness/camp.js';
import {createHands} from '../js/wilderness/hands.js';
import {createTraces} from '../js/wilderness/traces.js';
import {allowedTool,discoveries,gear,sites,tripFor} from '../js/wilderness/guide.js';
import {createDigging} from '../js/digging.js';
import {fishingBank} from '../js/fishing/bank.js';
import {Angling} from '../js/fishing/pool/game.js';
import {shelter,campSeat,specimen,kayak,hoofprints,dispose} from '../js/wilderness/models.js';

const level=120;
const walker={x:0,z:0,y:level+1.85,mode:'walk',heading:0,pitch:0};
function landscape(height=()=>level,water=()=>false){
  return {width:1000,depth:1000,sampleBase:()=>level,sampleHeight:height,
    sampleWater:water,sampleWaterLevel:(x,z)=>water(x,z)?level:undefined};
}
const lake=landscape(undefined,(x,z)=>z<-3 && z> -36 && Math.abs(x)<20);
const straight={forward:1,turn:0,pitch:0};

test('the trip list and arrivals respect Naturalist and Canvas capabilities',()=>{
  assert.equal(Object.keys(sites).length,12);
  for(const id of Object.keys(sites)){
    assert.ok(gear[tripFor(id,'sandbox',false).tool]);
    for(const mode of ['naturalist','sandbox'])for(const software of [true,false]){
      const start=tripFor(id,mode,software);
      if(start)assert.ok(allowedTool(start.tool,mode,software));
    }
  }
  for(const id of ['cut','dig','rod'])assert.ok(!allowedTool(id,'naturalist',false));
  assert.equal(tripFor('grove','naturalist',false).tool,'search');
  assert.equal(tripFor('meadow','sandbox',true).tool,'search');
  assert.equal(tripFor('night','sandbox',true),null);
  assert.equal(tripFor('constructor','sandbox',false),null);
  assert.equal(tripFor('camp','naturalist',false,true).title,'Return to your tent');
});

test('a late-arriving deer leaves visible, finite prints that can be followed and read',()=>{
  const animal={speciesId:'deer',x:0,y:level,z:-30};
  const pilot={...walker},herd=[],root=new T.Group();
  const fauna={enabled:true,watch:{targets:()=>herd}};
  const finds=[];
  const marks=createTraces({world:landscape(),root,fauna,pilot,has:()=>false,
    record:id=>finds.push(id),notice:()=>{},sound:{chime(){}}});
  marks.track();
  herd.push(animal);
  marks.update(.4,0,true,false);
  assert.equal(marks.stats().examined,1);
  assert.ok(marks.stats().highlights>0);
  for(const mesh of root.children.filter(m=>m.isInstancedMesh)){
    assert.ok(mesh.count>0 && mesh.count<=mesh.instanceMatrix.count);
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
  }
  pilot.z=-4.5;
  marks.update(.4,0,true,false);
  assert.equal(marks.clue(),'Look up at the deer');
  marks.track();
  assert.ok(finds.includes('deer'));
  assert.equal(marks.cameraOptions().zoom,12);
  pilot.heading+=.65;
  assert.equal(marks.cameraOptions(),undefined);
  marks.update(.4,0,false,false);
  assert.ok(root.children.every(m=>!m.visible));
  Object.assign(pilot,{x:28,z:-30});
  marks.arrive();
  marks.update(.1,0,true,false);
  assert.ok(range(marks.focus,pilot)<2 && marks.stats().highlights>0);
  assert.equal(marks.stats().examined,0);
});

test('tossed wood reaches the same point under fast and slow frames, stones hit a rising bank',()=>{
  const travel=step=>{
    const obj=toss(walker,0,0,'wood');
    let impact;
    for(let i=0;!impact && i<250;i++)impact=stepToss(lake,obj,step);
    assert.equal(impact,'splash');assert.equal(obj.y,level);
    return obj;
  };
  assert.ok(range(travel(.01),travel(.25))<.085);
  const boulder=landscape((x,z)=>z<-2?level+3:level);
  const stone=toss(walker,0,0,'stone');
  assert.equal(stepToss(boulder,stone,.3),'land');
  assert.ok(stone.z>=-2.12);
});

test('camps need a clear dry footprint and trails skip water',()=>{
  const flat=landscape();
  assert.ok(tentSite(flat,walker));
  assert.equal(tentSite({...flat,treesNear:()=>true},walker),null);
  assert.equal(tentSite(lake,walker),null);
  assert.equal(tentSite(landscape((x,z)=>level+.6*x),walker),null);
  const groups=trackLine(lake,walker,{x:0,z:-40});
  assert.ok(groups.length>1 && groups.every(g=>dry(lake,g)));
  assert.ok(groups.every(g=>Math.abs(g.heading)<.3));
});

test('putting down a carried item leaves a newly harvested specimen in reach',()=>{
  const hands=createHands({world:landscape(),root:new T.Group(),pilot:{...walker},camera:new T.PerspectiveCamera(),
    sound:{chime(){}},record(){},notice(){}});
  const settle=()=>{for(let i=0;i<30;i++)hands.frame(.04,{first:true,show:true,rotating:0});};
  hands.search();
  hands.action();
  assert.equal(hands.held,'stone');
  assert.ok(hands.harvest({kind:'rock'}));
  settle();
  assert.equal(hands.held,'stone');
  hands.action(true);
  settle();
  assert.equal(hands.reachable().kind,'crystal');
  hands.action();
  assert.equal(hands.held,'crystal');
  assert.ok(hands.stats().some(i=>i.kind==='stone' && !i.moving));
});

test('a harvested cutting makes one bench, camp remembers the approach and wood can float',()=>{
  const root=new T.Group(),pilot={...walker},camera=new T.PerspectiveCamera();
  const finds=new Set(),hours=[];
  const options={world:lake,root,pilot,camera,sound:{chime(){},plink(){}},
    record:id=>finds.add(id),notice:()=>{},time:h=>{hours.push(h);return true;}};
  const hands=createHands(options);
  const advance=n=>{for(let i=0;i<n;i++)hands.frame(.04,{first:true,show:true,rotating:0});};
  const wood=()=>{
    assert.ok(hands.harvest({kind:'tree'}));advance(30);
    assert.equal(hands.reachable().kind,'wood');
    hands.action();hands.inspect();advance(1);
    assert.ok(hands.inspecting && hands.held==='wood');
  };
  wood();
  hands.inspect();hands.action();advance(25);
  assert.ok(finds.has('drift') && hands.stats()[0].floating);
  pilot.z=15;
  wood();
  const camp=createCamp({...options,hands});
  camp.pitch();
  assert.equal(camp.approach.z,15);
  camp.build();camp.build();
  assert.ok(!hands.held && !hands.inspecting && camp.seated);
  assert.equal(root.getObjectsByProperty('name','Split wood bench and enamel cup').length,1);
  camp.rest(22);assert.ok(camp.lamp);
  camp.rest(6.25);assert.ok(!camp.lamp);
  pilot.z=0;camp.rest(22);
  assert.deepEqual(hours,[22,6.25]);
  pilot.z=15;
  camp.pitch();
  assert.equal(camp.pad,null);
  assert.equal(camp.approach,null);
  assert.equal(root.getObjectsByProperty('name','Split wood bench and enamel cup').length,0);
});

test('a mantle finishes on a broad ledge and rejects a wall, narrow lip, stream or dry gap',()=>{
  const step=landscape((x,z)=>level+(z<-.9?1.14:0));
  const top=ledge(step,walker);
  assert.ok(top);
  assert.deepEqual(climbPose(walker,top,0),{x:0,y:walker.y,z:0});
  const end=climbPose(walker,top,1);
  assert.equal(end.z,top.z);assert.ok(Math.abs(end.y-top.y-1.85)<1e-8);
  for(let t=0;t<1;t+=.02){
    const p=climbPose(walker,top,t);
    assert.ok(p.y-1.85>=step.sampleHeight(p.x,p.z)-1e-8);
  }
  assert.equal(ledge(landscape((x,z)=>level+(z<-.8?2:0)),walker),null);
  assert.equal(ledge(landscape((x,z)=>level+(z<-.8 && z>-1.1?1:0)),walker),null);
  assert.equal(ledge({...step,streams:{contains:(x,z)=>z<-.45 && z>-.6}},walker),null);
  assert.equal(ledge({...step,sampleHeight:(x,z)=>z<-.45 && z>-.6?level-2:step.sampleHeight(x,z)},walker),null);
});

test('launch, drift, paddle, fish, reverse and find a dry landing without moving the hiker',()=>{
  const origin={...walker};
  const b=launch(lake,origin);
  assert.ok(b && afloat(lake,b,level));
  assert.equal(launch(lake,{...origin,heading:Math.PI}),null);
  assert.equal(launch(landscape(),origin),null);
  assert.equal(fishingBank(lake,b),null);
  assert.ok(fishingBank(lake,b,true));
  let splashes=0;
  for(let i=0;i<10;i++)paddle(lake,b,straight,.1,{x:1,z:0},()=>splashes++);
  assert.ok(b.x>.1 && splashes===2 && b.distance>1);
  const before=b.velocity;
  paddle(lake,b,{...straight,forward:0},.2);
  assert.ok(b.velocity<before && b.velocity>0);
  let blocked=false;
  for(let i=0;i<160;i++)if(paddle(lake,b,straight,.12))blocked=true;
  assert.ok(blocked && afloat(lake,b,level) && b.z> -35);
  const spot=landing(lake,b);
  assert.ok(spot && !lake.sampleWater(spot.x,spot.z));
  for(let i=0;i<35;i++)paddle(lake,b,{...straight,forward:-1},.1);
  assert.ok(b.z> -32);
  assert.deepEqual(origin,walker);
});

test('three scoops share one site and one reward layer. Water drains then returns, filling respects cooldown',()=>{
  const parent=new T.Group();
  const ground=(x,z)=>level+.09*z;
  const dig=createDigging({ground,parent});
  const stages=[],spade={...walker,y:level};
  for(let i=1;i<=3;i++){
    const hit=dig.start(spade,true,h=>stages.push(h.layer),true);
    assert.equal(hit.kind,'soil');assert.equal(dig.stats().open,1);
    assert.equal(dig.nearby(walker).layer,i);
    assert.equal(dig.effects.children.length,1);
  }
  assert.deepEqual(stages,[1,2,3]);
  assert.equal(dig.start(spade,true,null,true).blocked,'bottom');
  dig.update(8,walker);
  const hole=dig.nearby(walker);
  assert.equal(hole.water,1);
  assert.ok(dig.drain(walker));
  dig.update(3,walker);assert.ok(hole.water<.3);
  assert.ok(hole.channel.every((q,i)=>!i || q.y<hole.channel[i-1].y));
  dig.drain(walker);dig.update(3,walker);assert.ok(hole.water>.5);
  assert.ok(dig.backfill(walker));
  assert.equal(dig.stats().open,0);
  assert.equal(dig.effects.children.length,0);
  assert.equal(dig.start(spade,true,null,true).blocked,'dug');
  dig.update(51,walker);
  assert.equal(dig.start(spade,true,null,true).kind,'soil');
  dig.dispose();
});

test('free angling keeps the same school, catch log and kit past five releases',()=>{
  const angler=conditions('Near Luspa',0,{hour:6,rainHere:.1,wind:{x:1,z:0,speed:13}},true);
  assert.equal(angler.light,'dawn');assert.ok(angler.rising && angler.wind>0);
  assert.equal(angler.lure,2);
  const game=new Angling({world:lake,bank:fishingBank(lake,walker),angler,seed:6});
  const s=game.state;
  const school=game.school.fish.slice();
  for(let i=0;i<7;i++){
    const f=school.find(f=>f.calm && f.spookedUntil<game.school.time && !f.lureCooldown);
    game.aimAt(f.pos.x+(f.pos.x>0?-.96:.96),f.pos.z-.34);
    game.press();assert.equal(s.phase,'load');
    game.release();assert.equal(s.phase,'cast');
    for(let step=0;step<700 && s.phase!=='landed' && s.phase!=='miss';step++) {
      if(s.phase==='bite')game.press();
      if(s.phase==='fight'){
        if(s.ease)game.release();else game.press();
        game.steer(s.warning==='reeds'?-1:s.counter);
      }
      game.advance(.04);
    }
    assert.equal(s.phase,'landed',s.reason);
    const caught=school[s.fishId];
    assert.equal(caught.state,'held');
    assert.equal(s.kind,caught.sp.id);
    assert.equal(s.length,Math.round(100*caught.length));
    game.press();assert.equal(s.phase,'release');
    assert.equal(caught.state,'flee');
    for(let j=0;j<100 && s.phase!=='aim';j++)game.advance(.04);
    assert.equal(s.phase,'aim');
    assert.equal(game.school.fish[caught.id],caught);
  }
  assert.equal(s.angler.count,7);
  assert.equal(s.casts,7);
  assert.equal(s.catches.length,7);
  assert.equal(new Set(s.catches.map(c=>c.kind)).size,2);
  assert.equal(s.score,undefined);
});

test('discovery saves are local, bounded to known IDs and resilient to broken storage',()=>{
  const storage={getItem(){return this.v},setItem(k,v){this.v=v},v:'["invented","tent"]'};
  const log=discoveries(['tent','stone'],()=>storage);
  assert.deepEqual(log.list(),['tent']);
  log.record('invented');log.record('stone');log.record('stone');
  assert.deepEqual(JSON.parse(storage.v),['tent','stone']);
  const locked=discoveries(['stone'],()=>{throw Error('denied')});
  locked.record('stone');assert.ok(locked.has('stone')&&!locked.saved);
});

test('a catch highlights turns and a new length record against the previous log',()=>{
  const previous=[{length:46},{length:51}];
  assert.equal(catchHighlight({length:35,turns:0},[]),'In your backpack log');
  assert.equal(catchHighlight({length:51,turns:1},previous),'1 turn · In your backpack log');
  assert.equal(catchHighlight({length:56,turns:3},previous),'3 turns · Longest in your log');
});

test('a catch survives a blocked write for this session and the log keeps the latest 30',()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const storage={getItem(){return this.data;},setItem(key,value){this.data=value;}};
  Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true});
  try{
    const s={angler:conditions('Near Toreadora',0,{hour:6},true),kind:'rainbow',precise:true};
    for(let i=0;i<35;i++)assert.ok(recordCatch({...s,length:24+i%24}));
    assert.equal(readAnglerLog().length,30);
    assert.equal(readAnglerLog()[0].length,34);
    const write=storage.setItem;
    storage.setItem=()=>{throw Error('Storage full');};
    assert.ok(!recordCatch({...s,length:45}) && !anglerLogSaved());
    assert.equal(readAnglerLog()[0].length,45);
    storage.setItem=write;
    assert.ok(recordCatch({...s,length:37,turns:2}) && anglerLogSaved());
    assert.equal(readAnglerLog()[0].turns,2);
    assert.equal(readAnglerLog()[1].lure,'Grass fly');
    assert.equal(readAnglerLog()[1].length,45);
    assert.equal(readAnglerLog()[1].range,undefined);
    const angler=conditions('Llaviucu',0,{hour:17});
    angler.lure=3;
    assert.ok(recordCatch({angler,kind:'catfish',length:16,cast:{range:5.625}}));
    assert.equal(readAnglerLog()[0].kind,'catfish');
    assert.equal(readAnglerLog()[0].lure,'Nymph');
    assert.equal(readAnglerLog()[0].range,5.6);
  }finally{
    if(previous)Object.defineProperty(globalThis,'localStorage',previous);
    else delete globalThis.localStorage;
  }
});

test('field prop geometry is finite, oriented and disposable',()=>{
  const {hull,grip,blade}=kayak();
  blade.position.set(0,.48,-.84);
  blade.rotation.set(-.12,.34,-.54,'YXZ');
  grip();
  hull.updateMatrixWorld();
  hull.traverse(m=>assert.ok(m.matrixWorld.elements.every(Number.isFinite)));
  for(const obj of [hull,shelter(),campSeat(),hoofprints(),...['stone','wood','grass','crystal','cache'].map(specimen)]){
    obj.traverse(m=>assert.ok(m.geometry.attributes.position.array.every(Number.isFinite)));
    dispose(obj);
  }
});

test('the launcher includes all backpack code and styles',async()=>{
  const {readdir}=await import('node:fs/promises');
  const manifest=JSON.parse(await readFile(new URL('../../../files.json',import.meta.url)));
  for(const file of await readdir(new URL('../js/wilderness/',import.meta.url))){
    assert.ok(manifest.includes('/experiments/flight/js/wilderness/'+file),file);
  }
});
