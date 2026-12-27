import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {flowerVisits,reedVisits} from '../js/close-up/visits.js';
import {specimen} from '../js/close-up/watch.mjs';
import {createBird} from '../js/birds.js';
import {fitVisitor} from '../js/close-up/cajas-visitor.mjs';
import {makeSkimmer} from '../js/close-up/field.js';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {createHabitats, habitatKey, groundWeather, sheltered, sip, catchMidge} from '../js/habitat-cycle.js';
import {createPlantCuts} from '../js/plant-cuts.js';
import {createFoodField} from '../js/fauna/food.js';
import {request,step,think} from '../js/fauna/brain.js';
import {weatherAt, FLOW, FRONT_SPEED} from '../js/weather-field.js';

const at={x:3,y:852,z:2};
const memory=()=>{
  const values=new Map();
  return {getItem:key=>values.get(key), setItem:(key,value)=>values.set(key,value)};
};
const field=()=>createHabitats({storage:null});
const storm=weatherAt({time:38,origin:at,eye:at,hour:14});
const clearing=weatherAt({time:66,origin:at,eye:at,hour:15});

test('nectar and pollen change on a visit, recover in play time and survive reopening',()=>{
  const storage=memory(), life=createHabitats({storage});
  const spike=life.site('flowers',at), bird={};
  assert.ok(sip(spike,0,bird));
  assert.equal(sip(spike,0,bird),false);
  assert.equal(spike.visits,1);
  assert.equal(spike.transfers,0);
  assert.ok(sip(spike,1,bird));
  assert.ok(sip(spike,2,{}));
  assert.deepEqual(spike.pollen,[0,1,0]);
  assert.equal(spike.transfers,1);
  life.advance(4,null);
  life.save();
  const loaded=createHabitats({storage});
  const restored=loaded.site('flowers',at);
  assert.ok(Math.abs(restored.nectar[0]-4/24)<.0001);
  assert.equal(restored.transfers,1);
  loaded.advance(0,null);
  assert.ok(restored.pollen[1]>.8);
  loaded.fast=true;
  loaded.advance(5,null);
  assert.deepEqual(restored.nectar,[1,1,1]);
  assert.deepEqual(restored.pollen,[0,0,0]);
});

test('the same storm reaches different patches at different times, wet banks release more midges after rain',()=>{
  const beyond={x:at.x+FLOW.x*36*FRONT_SPEED,z:at.z+FLOW.z*36*FRONT_SPEED};
  assert.equal(sheltered(groundWeather(storm,at)),true);
  assert.equal(sheltered(groundWeather(storm,beyond)),false);
  const life=field();
  const reeds=life.site('reeds',at), distant=life.site('reeds',beyond);
  for(let i=0;i<4;i++)assert.ok(catchMidge(reeds)&&catchMidge(distant));
  assert.equal(catchMidge(reeds),false);
  life.advance(1,storm);
  assert.equal(reeds.midges,0);
  assert.ok(distant.midges>0);
  life.advance(5,null);
  assert.ok(reeds.midges>1 && distant.midges<1);
  assert.equal(sheltered(clearing),false);
  life.advance(999,null);
  assert.equal(reeds.midges,6);
});

test('offscreen grazed ground recovers faster after rain and does not spend the same bite twice',()=>{
  const life=field();
  for(let i=0;i<8;i++)life.graze(at,.34);
  const grazed=life.site('grass',at);
  assert.equal(grazed.visits,3);
  assert.equal(life.forage(3.1,2),0);
  assert.equal(life.forage(7,2),1);
  life.advance(4,storm);
  life.advance(4,null);
  assert.ok(grazed.cover>8/52);
  life.advance(48,null);
  assert.equal(life.forage(3,2),1);
});

test('directed grazing crosses bare tread before removing grass at the mouth',()=>{
  const world={sampleHeight:()=>0,canGraze:(x,z)=>z<-1.4,habitats:field()};
  const ctx={world,food:{now:0},animals:[],walkable:()=>true,pathClear:()=>true};
  const deer={x:0,y:0,z:0,heading:0,speed:0,actRetry:0,vary:{timing:1,speed:1},
    profile:{body:1.6,diet:{grass:1},speeds:{walk:.9},turnRate:2.4,accel:3,maxSlope:.8},
    visual:{maxSpeed:1,act(){},setTransform(){},setGait(){},
      attachment:()=>({x:0,z:deer.z-.85})}};
  assert.ok(request(deer,'graze',ctx));
  assert.ok(deer.manual.target);
  for(let t=0;t<180 && !deer.lastBite;t++){
    if(t%6===0)think(deer,ctx);
    step(deer,1/30,ctx);
  }
  assert.ok(deer.lastBite.z<-1.4);
  assert.equal(world.habitats.forage(0,0),1);
  assert.ok(world.habitats.forage(0,deer.lastBite.z)<.7);
  world.canGraze=()=>false;
  assert.equal(request(deer,'graze',ctx),false);
});

test('reloading a cut, grazed or dug root binds its new buffer and recovers it in place',()=>{
  const storage=memory();
  const positions=[{...at,z:1},{...at,z:6},{...at,z:9}];
  function load(reversed){
    const mesh=new THREE.InstancedMesh(new THREE.BufferGeometry(),null,positions.length);
    const sites=reversed?[...positions].reverse():positions;
    sites.forEach(({x,y,z},i)=>mesh.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,y,z)));
    const cuts=createPlantCuts({groundLayers:()=>[[mesh,'grass']]});
    const life=createHabitats({storage,cuts});
    const height=i=>+mesh.instanceMatrix.array[i*16+5].toFixed(2);
    return {cuts,life,heights:()=>sites.map((_,i)=>height(i))};
  }
  const first=load(false);
  first.cuts.swing({...at,heading:0},true);
  first.life.graze(positions[1],.4);
  first.cuts.clearGrass(positions[2]);
  first.life.graze(positions[2],.4);
  first.cuts.update(10);
  assert.deepEqual(first.heights(),[.17,.38,.01]);
  first.life.save();
  const second=load(true);
  assert.deepEqual(second.heights(),[.01,.38,.17]);
  second.cuts.update(5,8);
  assert.deepEqual(second.heights(),[1,1,1]);
  second.life.save();
  assert.equal(load(false).cuts.stats().shortened,0);
});

test('resident bear food grows back after release, leaving placed fixtures under lab control',()=>{
  const habitats=field(), plants=createFoodField(new THREE.Scene(),{sampleHeight:()=>0,habitats});
  const wild=plants.add(1,2,{origin:'Field'}), placed=plants.add(4,4);
  plants.reserve(wild,'bear');
  for(const p of [wild,placed])plants.eat(p,1);
  plants.update(.1);
  habitats.advance(115,null);
  plants.update(.1);
  assert.equal(plants.available(wild,'next'),false);
  plants.release(wild,'bear');
  habitats.advance(40,null);
  plants.update(.1);
  assert.equal(wild.condition,'regrowing');
  assert.equal(plants.available(wild,'next'),false);
  plants.remove(wild);
  const again=plants.add(1,2,{origin:'Field'});
  assert.ok(again.food>0 && again.food<1);
  habitats.advance(75,null);
  plants.update(.1);
  assert.equal(plants.available(again,'next'),true);
  assert.equal(again.condition,'intact');
  assert.equal(placed.condition,'depleted');
  plants.dispose();
});

test('malformed and unavailable local storage leave a playable bounded simulation',()=>{
  const storage=memory();
  storage.setItem(habitatKey,JSON.stringify({sites:[null,{kind:'grass',x:3,z:2,cover:-2},{...at,kind:'flowers',nectar:[2,null]}],cuts:[3]}));
  const life=createHabitats({storage,cuts:createPlantCuts()});
  assert.equal(life.forage(3,2),0);
  assert.equal(life.site('flowers',at).nectar.length,3);
  for(let i=0;i<600;i++)life.site('flowers',{x:i,z:0});
  assert.ok(life.size<=96);
  const blocked=createHabitats({storage:{getItem:()=>{throw Error()},setItem:()=>{throw Error()}}});
  blocked.graze(at,.7);
  blocked.save();
  assert.equal(blocked.available,false);
  assert.ok(blocked.forage(3,2)<.5);
});

const puya=specimen(2611,JSON.parse(await readFile(new URL('../js/close-up/puya-2611.json',import.meta.url))).flowers);
test('a hovering or sheltered bill does not debit a visit, and a pause holds the contact',()=>{
  const life=field(), spike=life.site('flowers',at), fly=flowerVisits(puya);
  for(let i=0;i<27;i++)fly(spike,null,.1);
  assert.equal(spike.visits,0);
  for(let i=0;i<30;i++)assert.equal(fly(spike,storm,.1).action,'shelter');
  assert.equal(spike.visits,0);
  let state;
  for(let i=0;i<40 && !spike.visits;i++)state=fly(spike,null,.1);
  assert.equal(spike.visits,1);
  assert.equal(state.contact,state.target);
  assert.equal(state.carrying,true);
  for(let i=0;i<40;i++)assert.deepEqual(fly(spike,null,0).bill,state.bill);
  assert.equal(spike.visits,1);
  for(let i=0;i<58;i++)fly(spike,null,.1);
  assert.equal(spike.visits,2);
  assert.equal(spike.transfers,1);
});

test('reed patrols debit a catch on interception, never on launch, in rain or without a perch',()=>{
  for(const gain of [.65,1,1.6]){
    const p=field().site('reeds',at), fly=reedVisits();
    const sky={day:1,wind:{gain}};
    for(let i=0;i<160;i++)fly(p,sky,.1,false,true);
    for(let i=0;i<90;i++)fly(p,storm,.1);
    assert.equal(p.visits,0);
    let state;
    for(let i=0;i<90 && !p.visits;i++)state=fly(p,sky,.1);
    assert.equal(state.action,'caught');
    assert.ok(state.result.caught);
    assert.equal(p.midges,3);
    for(let i=0;i<40;i++)fly(p,sky,0);
    assert.equal(p.midges,3);
    for(let i=0;i<490;i++)fly(p,sky,.1);
    assert.equal(p.midges,0);
    assert.equal(p.visits,4);
  }
});

test('the field lens clips only a real perch and does not award a player tool swing',()=>{
  const near={...at},far={...at,x:4};
  const field=()=>createPlantCuts({visitNearby(pos,visit){visit(near,'reed');visit(far,'reed');}});
  const cuts=field();
  assert.equal(cuts.trimReed({...at,z:20}),false);
  assert.equal(cuts.trimReed(near),true);
  assert.equal(cuts.trimReed(near),false);
  assert.equal(cuts.cutAt(far),undefined);
  assert.equal(cuts.stats().swings,0);
  assert.equal(cuts.cutAt(near).scale,.22);
  cuts.update(15);
  const again=field();
  again.restore(cuts.snapshot());
  again.update(21);
  assert.ok(again.cutAt(near).scale>.22 && again.cutAt(near).scale<1);
  again.update(4);
  assert.equal(again.cutAt(near),undefined);
});

test('the moving bill and pollen stay on the measured contact through hovering and shelter',()=>{
  const life=field(),patch=life.site('flowers',at),visit=flowerVisits(puya);
  const mount=new THREE.Group(), bird=fitVisitor(createBird('metaltail'));
  mount.add(bird.root);
  mount.position.set(3000,924,-2400);
  mount.rotation.y=1.2;
  let contacts=0;
  for(let i=0;i<140;i++){
    const state=visit(patch,i>48 && i<78?storm:null,.1);
    bird.pose(state);
    const end=mount.worldToLocal(bird.billWorld());
    assert.ok(end.distanceTo(new THREE.Vector3(...state.bill))<.00001);
    if(state.action==='sip'){
      assert.ok(end.distanceTo(new THREE.Vector3(...state.mouths[state.target]))<.00201);
      contacts++;
    }
  }
  assert.ok(contacts>1);
  assert.ok(patch.transfers>0);
});

test('a skimmer departs from the point of a live cut, stays away on a reload and flies back',()=>{
  const perch={...at,base:at.y-.9,turn:1};
  const skimmer=makeSkimmer(), fly=reedVisits(), reeds=field().site('reeds',at);
  skimmer.setSite(perch);
  const clip={scale:.22};
  const tick=(cut,dt=.05)=>skimmer.pose(fly(reeds,null,dt,false,!!cut),reeds,cut,dt);
  tick(null);
  const before=skimmer.group.position.clone();
  tick(clip);
  assert.ok(skimmer.group.visible && before.distanceTo(skimmer.group.position)<.15);
  for(let i=0;i<20;i++)tick(clip);
  assert.ok(!skimmer.group.visible);
  const restored=makeSkimmer();
  restored.setSite(perch);
  restored.pose(fly(reeds,null,0,false,true),reeds,clip,0);
  assert.ok(!restored.group.visible);
  for(let i=0;i<32;i++)tick(null);
  assert.ok(skimmer.group.visible && skimmer.group.position.length()<.1);
  assert.equal(reeds.visits,0);
});

test('growth follows the wet roots, and a visit to a dry spot never erases their moisture',()=>{
  const near={...at,x:3.000487,z:2.000486},far={...at,x:at.x+FLOW.x*36*FRONT_SPEED,z:at.z+FLOW.z*36*FRONT_SPEED};
  const create=()=>createPlantCuts({visitNearby(pos,visit){visit(near,'reed');visit(far,'reed');}});
  const cuts=create(),storage=memory();
  const life=createHabitats({cuts,storage});
  cuts.trimReed(near);cuts.trimReed(far);
  for(let i=0;i<100;i++){life.advance(.1,storm);cuts.update(.1,life.growthAt);}
  assert.ok(cuts.cutAt(near).scale>cuts.cutAt(far).scale);
  life.save();
  const again=create(),loaded=createHabitats({cuts:again,storage});
  assert.deepEqual(again.snapshot(),cuts.snapshot());
  loaded.advance(1,null);
  assert.ok(loaded.growthAt(again.cutAt(near),1)>loaded.growthAt(again.cutAt(far),1));
  assert.equal(again.cutAt(near).x,near.x);
});

test('the return point belongs to a deliberate change, not the last passing herbivore',()=>{
  const storage=memory(),life=createHabitats({storage});
  const cut={kind:'grass',...at};
  life.cut([cut],cut,{x:at.x+1,z:at.z});
  assert.equal(life.forage(at.x,at.z),.17);
  assert.deepEqual(life.plot,{...cut,turn:Math.PI/2});
  life.cut([]);life.graze({...at,x:32},.45);
  life.cut([],{kind:'tree',...at,felled:false},at);
  life.mark({kind:'grazed',x:NaN,y:1,z:2},0);
  life.save();
  assert.deepEqual(createHabitats({storage}).plot,{...cut,turn:Math.PI/2});
  assert.equal(createHabitats({storage:null}).available,false);
});
