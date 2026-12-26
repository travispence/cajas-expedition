import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, PerspectiveCamera, Vector3 } from '../vendor/three.module.js';
import { createWildlife } from '../js/wildlife.js';
import { createLagoonWildlife } from '../js/lagoon-wildlife.js';
import { createFauna } from '../js/fauna/fauna.js';
import { createWildlifeGuide } from '../js/fauna/encounters.js';
import { COVER } from '../js/scenery.js';
import { bearing, placementProfile, planBearPatch, planGroup, residentSpots } from '../js/fauna/placement.js';
import { animalAt, fieldSubjects } from '../js/photo-wildlife.js';

const from={x:0,y:1.8,z:0,heading:0};
const world = {width:1000,depth:1000,lakes:[],sampleHeight:()=>0,sampleWater:()=>false};
const ground = placementProfile('deer');
const water = placementProfile('teal');

test('placement plans a complete group beyond alert range with room to move',()=>{
  const profiles = Array(4).fill(ground);
  const {spots} = planGroup(world,from,profiles);
  assert.equal(spots.length,4);
  for (const p of spots) {
    assert.ok(p.z<0 && Math.hypot(p.x,p.z)>32);
    for (const q of spots) if (p!==q) assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>=ground.spacing-.001);
  }
  const second = planGroup(world,from,profiles,spots);
  assert.deepEqual(second,planGroup(world,from,profiles,spots));
  for (const p of second.spots) for (const q of spots) assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>=ground.spacing-.001);
  assert.equal(bearing(from,spots[0]).compass,'N');
  assert.equal(bearing(from,{x:-10,z:10}).label,'14 m SW');
  assert.equal(planGroup({...world,sampleHeight:x=>4*x},from,profiles),null);
  assert.equal(planGroup({...world,sampleBase:()=>-1},from,profiles),null);
  assert.equal(planGroup({...world,sampleCoverClass:()=>COVER.built},from,profiles),null);
  const bank = {...world,sampleWater:(x,z)=>z<0};
  const behind = planGroup(bank,from,profiles,[],80);
  assert.ok(behind.spots.every(p=>p.z>0 && Math.hypot(p.x,p.z)>=79.999));
});

test('flower and grazing rules follow terrain classes even when display names change',()=>{
  const cover=code=>({...world,sampleCoverClass:()=>code,sampleLandCover:()=>'New label'});
  const flower=placementProfile('metaltail');
  for (const code of [COVER.paramo,COVER.shrubAndHerb,COVER.nativeForest])
    assert.ok(planGroup(cover(code),from,[flower]));
  for (const code of [COVER.bare,COVER.built,COVER.agriculture,COVER.water])
    assert.equal(planGroup(cover(code),from,[flower]),null);
  assert.equal(planGroup(cover(COVER.nativeForest),from,[ground]),null);
  assert.ok(planGroup(cover(COVER.paramo),from,[ground]));
});

test('water placement can turn to find a lake and keeps dry-shore birds above the waterline',()=>{
  const lake = {...world,sampleWater:(x,z)=>Math.hypot(x+100,z)<25};
  assert.equal(planGroup(world,from,[water]),null);
  const {spots}=planGroup(lake,from,[water,water]);
  for(const p of spots) {
    assert.ok(lake.sampleWater(p.x,p.z));
    assert.ok(p.x < -75);
  }
  const bank=planGroup(lake,from,[placementProfile('cinclodes')]).spots[0];
  assert.equal(lake.sampleWater(bank.x,bank.z),false);
  assert.ok(Math.hypot(bank.x+100,bank.z)<34);
  assert.equal(planGroup({...lake,shoreHabitat:{densityAt:()=>.99}},from,[water]),null);
  const distant = {...world,width:6000,lakes:[{worldX:800,worldZ:0}],sampleWater:(x,z)=>Math.hypot(x-800,z)<60};
  assert.ok(planGroup(distant,from,[water,water]).spots.every(p=>distant.sampleWater(p.x,p.z)));
  assert.ok(!planGroup(distant,from,[placementProfile('cinclodes')]).spots.some(p=>distant.sampleWater(p.x,p.z)));
  assert.equal(planGroup({...distant,sampleWater:()=>false},from,[water]),null);
});

test('resident footprints are repeatable and avoid wet ground, each other and staged animals',()=>{
  const edge = {...world,sampleWater:x=>x<0}, occupied=[{x:2,z:0,spacing:4}];
  const entry={at:[0,0],species:'llama',radius:15,count:4};
  const spots=residentSpots(edge,entry,occupied);
  assert.deepEqual(residentSpots(edge,entry,occupied),spots);
  assert.equal(spots.length,4);
  for (const p of spots) {
    assert.ok(p.x>0 && Math.hypot(p.x,p.z)<=15.001);
    for (const q of [...occupied,...spots]) if (p!==q)
      assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>=Math.max(q.spacing,p.spacing)-.001);
  }
});

test('resident puyas leave room around the bear and other flowering plants',()=>{
  const entry = {at:[0,0],species:'puya',radius:18,count:4};
  const bear = {x:0,z:0,profile:placementProfile('bear')};
  const plants = residentSpots(world,entry,[bear]);
  assert.equal(plants.length,entry.count);
  for (const p of plants) {
    assert.ok(Math.hypot(p.x,p.z)>=bear.profile.spacing-.001);
    for (const q of plants) if (p!==q) assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>=p.spacing-.001);
  }
});

test('bear patches turn away from water and keep searching for distinct reachable plants',()=>{
  const bank = {...world,sampleWater:(x,z)=>z<0};
  const occupied = [{x:0,z:35,spacing:15}];
  const reachable = (a,p)=>p.z>45;
  const patch = planBearPatch(bank,from,2,occupied,reachable);
  assert.deepEqual(planBearPatch(bank,from,2,occupied,reachable),patch);
  assert.equal(new Set(patch.starts.map(s=>s.target)).size,2);
  for (const a of patch.starts) {
    assert.ok(a.z>0 && Math.hypot(a.x,a.z)>30);
    assert.ok(patch.spots.includes(a.target) && reachable(a,a.target));
  }
  for (const p of patch.spots.concat(patch.starts))
    assert.ok(Math.hypot(p.x,p.z-35)>=14.999);
  assert.equal(planBearPatch(bank,from,2,occupied,()=>false),null);
  assert.equal(planBearPatch({...bank,sampleCoverClass:()=>COVER.built},from,1,[],()=>true),null);
});

test('a high flyover skips resident loads, descending restores them and ascending does not spook them',async t=>{
  const entry={id:'local',at:[0,0],species:'deer',radius:15,count:2,spawnWithin:25,despawnBeyond:50};
  const manifest={deer:{default:'rig',providers:{rig:{type:'articulated',shape:'deer'}}}};
  const fauna=createFauna(new Scene(),world,{manifest,roster:{enabled:true,entries:[entry]}});
  t.after(()=>fauna.dispose());
  await fauna.ready;
  const update=(high,x=0)=>{for (let i=0;i<12;i++)fauna.update(.1,{observer:{...from,x},high,frameDt:.1});};
  update(true);
  assert.equal(entry.spawning,undefined);
  update(false);
  await entry.spawning;
  assert.equal(fauna.animals.length,2);
  update(true);
  assert.ok(fauna.animals.every(a=>a.observerDistance===Infinity && a.state!=='flee'));
  update(true,70);
  assert.equal(fauna.animals.length,0);
});

function simulation(t,cap=8) {
  const scene = new Scene(), camera = new PerspectiveCamera();
  const birds = createWildlife(scene,world,{autoPopulate:false,condors:false});
  const lagoon = createLagoonWildlife(scene,camera,world);
  const manifest = {deer:{default:'model',providers:{model:{type:'articulated',shape:'deer',label:'Test deer'}}}};
  manifest.bear = {default:'model',providers:{model:{type:'articulated',shape:'bear',label:'Test bear'}}};
  const fauna = createFauna(scene,world,{manifest,roster:false,cap});
  const guide = createWildlifeGuide({world,birds,fauna,lagoon,observer:()=>from});
  t.after(()=>{birds.dispose();fauna.dispose();});
  const tick = (n=1,animals=fauna.animals)=>{
    for(let i=0;i<n;i++){
      birds.update(.05,i*.05,{observer:from,camera,animals});
      fauna.update(.05,{observer:from,camera});
    }
  };
  return {guide,fauna,birds,lagoon,camera,tick};
}

test('two successive feeding visits start on their own plants and removing bears releases claims',async t=>{
  const {guide,fauna}=simulation(t);
  const field=fauna.food.add(0,0,{origin:'Field'});
  const first=await guide.encounter('pair');
  const second=await guide.encounter('pair');
  for (const {animals,plants} of [first,second]) {
    assert.equal(animals.length,2);
    assert.notEqual(animals[0].plant,animals[1].plant);
    for (const a of animals) {
      assert.ok(plants.includes(a.plant));
      assert.equal(a.plant.reservedBy,a.id);
      const plant=a.plant;
      guide.remove(a);
      assert.equal(plant.reservedBy,null);
    }
  }
  assert.deepEqual(fauna.food.plants,[field]);
});

test('a swimming rig stays visible and selectable at the waterline and keeps its own photo origin',async t=>{
  const {lagoon,camera}=simulation(t);
  const lake={...world,sampleWater:()=>true,sampleWaterLevel:()=>0};
  const fauna=createFauna(new Scene(),lake,{manifest:{},roster:false});
  t.after(()=>fauna.dispose());
  const {animals:[fish]}=await fauna.stage([{speciesId:'fish',seed:2,x:0,z:-20}]);
  assert.deepEqual(fauna.watch.behaviours(fish).map(b=>b.id),['auto','swim','burst','jump']);
  assert.ok(fauna.watch.trigger(fish,'swim'));
  for(let i=0;i<20;i++) fauna.update(.05,{});
  assert.equal(fauna.watch.describe(fish).activity,'swimming');
  assert.ok(!fish.visual.animal.state.beached && fish.visual.animal.state.depth>0);
  const [subject]=[...fieldSubjects({fauna,lagoon,camera})];
  assert.equal(subject.origin,'Library preview');
  assert.ok(Math.abs(subject.center.y)<1e-6);
  assert.equal(subject.radius,fish.visual.length);
  camera.position.set(fish.x,.5,fish.z+.5);
  camera.lookAt(subject.center);
  camera.updateMatrixWorld();
  assert.equal(animalAt([subject],camera,world,{left:0,top:0,width:400,height:400},200,200),fish);
});

test('landing clears flight steering so a library bird stays on the ground when it runs',async t=>{
  const fauna=createFauna(new Scene(),world,{manifest:{},roster:false});
  t.after(()=>fauna.dispose());
  const {animals:[bird]}=await fauna.stage([{speciesId:'eagle',seed:2,x:0,z:0}]);
  const tick=n=>{for(let i=0;i<n;i++) fauna.update(.05,{});};
  assert.ok(fauna.watch.trigger(bird,'takeoff'));
  tick(100);
  assert.equal(bird.visual.animal.state.mode,'air');
  assert.deepEqual(fauna.watch.behaviours(bird).map(b=>b.id),['land']);
  assert.ok(fauna.watch.trigger(bird,'land'));
  for(let i=0;i<650 && bird.state==='fly';i++) tick(1);
  assert.equal(bird.state,'scan');
  tick(20);
  assert.equal(bird.visual.animal.state.mode,'ground');
  assert.ok(fauna.watch.trigger(bird,'run'));
  tick(40);
  assert.equal(bird.visual.animal.state.mode,'ground');
});

test('one cap covers staged birds and mammals, never counts residents, and rejects partial placements',async t=>{
  const {guide,fauna,birds,tick,camera,lagoon}=simulation(t,4);
  const resident=birds.spawnGroup('cinclodes',30,20)[0];
  const {animals:herd}=await guide.place('deer',2,0);
  assert.equal(herd[0].herd,herd[1].herd);
  assert.deepEqual(guide.cycle(herd[0]),herd);
  assert.ok((await guide.encounter('mixed')).error);
  assert.equal(guide.placed().length,2);
  const {animals:flock}=await guide.place('lapwing',2,45);
  assert.ok((await guide.place('deer',1,0)).error);
  assert.equal(guide.placed().length,4);
  tick();
  const ids=guide.list().map(guide.id);
  assert.equal(new Set(ids).size,5);
  assert.deepEqual(guide.cycle(flock[0]),flock);
  camera.position.copy(new Vector3(0,1,0));
  const subjects=[...fieldSubjects({fauna,wildlife:birds,lagoon,camera})];
  assert.equal(subjects.filter(s=>s.origin==='Wildlife Lab').length,4);
  assert.ok(subjects.some(s=>s.origin==='Field'));
  guide.remove(herd[1]);
  guide.remove(flock[1]);
  guide.remove(resident);
  assert.equal(guide.placed().length,2);
  const field=fauna.food.add(-50,10,{origin:'Field'});
  fauna.food.eat(field,.35);
  const plant=fauna.food.add(10,20);
  fauna.food.eat(plant,.4);
  await guide.reset();
  assert.equal(field.food,.65);
  assert.equal(plant.food,1);
  assert.equal(guide.placed().length,2);
  assert.equal(guide.alive(herd[0]),false);
  assert.equal(guide.alive(flock[0]),false);
  guide.clear();
  assert.deepEqual(guide.list(),[resident]);
  assert.deepEqual(fauna.food.plants,[field]);
});

test('shared pause and calm reach every source, actions resume playback and only disturb one herd',async t=>{
  const {guide,birds,fauna,lagoon,tick}=simulation(t);
  const {animals:[a,b]}=await guide.place('deer',2,0);
  const {animals:[c]}=await guide.place('deer',1,80);
  const {animals:[bird]}=await guide.place('caracara',1,0);
  guide.setCalm(true);
  guide.setSpeed(.25);
  for (const s of [fauna.watch,birds,lagoon.watch]) {
    assert.equal(s.calm,true);
    assert.equal(s.timeScale,.25);
  }
  tick(4);
  assert.equal(a.stateT,.05);
  guide.setSpeed(0);
  tick(30);
  assert.equal(a.stateT,.05);
  assert.equal(bird.actT,.05);
  assert.ok(guide.command(a,'dive'));
  assert.equal(guide.speed,0);
  assert.equal(guide.command(a,'disturb'),'');
  assert.equal(guide.speed,1);
  assert.equal(a.state,'alert');
  assert.equal(b.state,'graze');
  tick(20);
  assert.equal(b.state,'alert');
  assert.equal(c.state,'graze');
  assert.equal(guide.command(a,'walk'),'');
  assert.equal(a.state,'manual');
  assert.ok(a.manual.target);
  assert.equal(guide.command(a,'auto'),'');
  assert.equal(a.state,'idle');
  guide.remove(bird);
  assert.ok(guide.command(bird,'preen'));
});

test('an animal tap respects shifted camera framing, intervening ridges and screen size',()=>{
  const camera = new PerspectiveCamera(50,2,.075,500);
  camera.position.set(0,1,0);
  camera.updateMatrixWorld();
  camera.projectionMatrix.elements[8]=.5;
  const rect = {width:1000,height:500,left:20,top:10};
  const target = {animal:{id:1},radius:1,center:new Vector3(0,1,-12)};
  const behind = {...target,center:new Vector3(0,1,10)};
  const off = {...target,center:new Vector3(7,1,-12)};
  const distant = {...target,center:new Vector3(0,1,-300)};
  const pick = (list,terrain=world)=>animalAt(list,camera,terrain,rect,270,260);
  assert.equal(pick([behind,off,distant]),null);
  assert.equal(pick([target]),target.animal);
  assert.equal(pick([target],{sampleHeight:(x,z)=>z===-6 ? 5 : 0}),null);
  assert.equal(pick([{...target,animal:null}]),null);
});

test('a passing animal can flush a foraging bird while the hiker stays still',t=>{
  const {birds,tick}=simulation(t);
  const [bird]=birds.spawnGroup('caracara',50,50);
  bird.think=0;
  tick(1,[{x:bird.x+1,y:0,z:bird.z,profile:{body:1.6},speed:2}]);
  assert.equal(bird.mode,'air');
  assert.equal(bird.fleeing,true);
});

test('a placed metaltail gets a real flowering perch at the planned site and reset restores it',async t=>{
  const {guide,birds}=simulation(t);
  const plan=guide.plan('metaltail',1,45);
  const {animals:[bird]}=await guide.place('metaltail',1,45);
  const shrub=bird.home.shrubs[0];
  assert.equal(shrub.x,plan.spots[0].x);
  assert.equal(shrub.z,plan.spots[0].z);
  assert.equal(bird.perch,shrub.perch);
  assert.equal(guide.command(bird,'hover'),'');
  await guide.reset();
  assert.equal(shrub.mesh.parent,null);
  assert.equal(birds.placed.length,1);
  assert.deepEqual(birds.placed[0].perch,shrub.perch);
  guide.clear();
  assert.equal(birds.placed.length,0);
});

test('a diving grebe stays selected, cannot be photographed under water and can be called to the surface',async t=>{
  const pond={...world,sampleWater:()=>true,sampleWaterLevel:()=>0};
  const scene = new Scene(), camera = new PerspectiveCamera();
  const birds=createWildlife(scene,pond,{autoPopulate:false,condors:false});
  const lagoon=createLagoonWildlife(scene,camera,pond);
  const fauna=createFauna(scene,pond,{manifest:{},roster:false});
  const guide=createWildlifeGuide({world:pond,birds,fauna,lagoon,observer:()=>from});
  t.after(()=>{birds.dispose();fauna.dispose();});
  const {animals:[bird]}=await guide.place('grebe',1,0);
  guide.setCalm(true);
  const step=()=>birds.update(.1,0,{observer:from,camera});
  const subjects=()=>[...fieldSubjects({fauna,wildlife:birds,lagoon,camera})];
  step();
  assert.equal(subjects()[0].animal,bird);
  assert.equal(guide.command(bird,'dive'),'');
  for(let i=0;i<8;i++)step();
  assert.ok(guide.alive(bird));
  assert.equal(bird.mode,'under');
  assert.deepEqual(guide.list(),[bird]);
  assert.equal(subjects().length,0);
  guide.setSpeed(0);
  assert.equal(guide.command(bird,'surface'),'');
  for(let i=0;i<8;i++)step();
  assert.equal(bird.mode,'water');
  assert.equal(subjects()[0].animal,bird);
});

test('a failed group rolls back and the next placement can reuse the space',async t=>{
  const {fauna,guide}=simulation(t,2);
  const result = await fauna.stage([{speciesId:'deer',x:10,z:0},{speciesId:'deer',x:15,z:0,provider:'missing'}]);
  assert.match(result.error,/provider/);
  assert.equal(fauna.animals.length,0);
  const first=guide.place('deer',2,0);
  assert.ok((await guide.place('deer',2,0)).error);
  assert.equal((await first).animals.length,2);
});
