import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group,PerspectiveCamera,Vector3} from '../vendor/three.module.js';
import {visits,stops,viewpoint} from '../js/llaviucu/site.js';
import {valleyAnimals,faunaNotes} from '../js/llaviucu/fauna-list.js';
import {activeAt,createValleyFauna} from '../js/llaviucu/fauna.js';
import {makeValleyAnimal} from '../js/llaviucu/fauna-models.js';
import {plantLookouts} from '../js/llaviucu/forest-plan.js';

function valley(){
  const base=(x,z)=>160+.04*(x-10500)+.01*(z-4600);
  const world={sampleBase:base,sampleHeight:base,sampleWater:()=>false,
    sampleWaterLevel:()=>undefined,sampleCoverClass:()=>1,onTrail:()=>false,vegetationEnabled:true};
  const plants=plantLookouts(world,stops);
  world.valleyForest={prepare:()=>plants};
  const fauna=createValleyFauna(world);
  function observe(key,dt=.01,hour=visits[key].hour){
    const {x,y,z,heading,pitch}=viewpoint(world,key);
    const mag=['stream','web','meadow'].includes(key)?12:4;
    const lens=new PerspectiveCamera(2*Math.atan(Math.tan(28*Math.PI/180)/mag)*180/Math.PI,16/9,.02,400);
    lens.position.set(x,y-.22,z);
    lens.rotation.set(pitch,-heading,0,'YXZ');
    lens.updateMatrixWorld();
    fauna.update(lens.position,dt,hour);
    return {lens,subjects:[...fauna.photoTargets(lens)]};
  }
  return {world,fauna,plants,observe};
}

test('four gaps change visitors in place, with local evidence separate from park inference',()=>{
  const ids=new Set(valleyAnimals.map(a=>a.id));
  assert.equal(ids.size,8);
  assert.deepEqual(valleyAnimals.filter(a=>a.evidence==='regional').map(a=>a.id),['red-bumblebee']);
  for(const [a,b] of [['log','paca'],['pasture','coati'],['stream','web'],['meadow','bat']]){
    const pair=valleyAnimals.filter(v=>[a,b].includes(v.llaviucu));
    assert.equal(pair.length,2);
    assert.equal(visits[a].x,visits[b].x);
    assert.equal(visits[a].z,visits[b].z);
    for(let t=0;t<24;t+=.25)assert.equal(pair.filter(v=>activeAt(v,t)).length,1);
    for(const species of pair){
      const [notes,source,url]=faunaNotes[species.id];
      assert.ok(species.latin && species.local && species.name && notes.length>45);
      assert.equal(species.source,source);
      assert.equal(new URL(url).protocol,'https:');
      assert.equal(activeAt(species,species.start),true);
      assert.equal(activeAt(species,species.end),false);
    }
  }
});

test('articulated bodies fit a field lens and keep a modest geometry budget',()=>{
  for(const {id,behaviors} of valleyAnimals){
    const m=makeValleyAnimal(id);
    let triangles=0,draws=0,disposed=0;
    const bounds=new Box3();
    for(const activity of behaviors){
      m.animate(.43,activity,.8);
      bounds.setFromObject(m.group,true);
      assert.ok(bounds.max.length()<1 && bounds.min.length()<1,id);
      assert.ok(bounds.getSize(new Vector3()).length()>.015,id);
    }
    m.group.traverse(node=>{
      if(!node.isMesh)return;
      const g=node.geometry;
      draws++;
      triangles+=g.index.count/3;
      assert.equal(g.attributes.position.count,g.attributes.color.count);
      assert.ok(g.attributes.normal.array.every(Number.isFinite));
      g.addEventListener('dispose',()=>disposed++);
    });
    assert.ok(triangles>400 && triangles<7000,id+' '+triangles);
    assert.ok(draws<=12,id);
    m.dispose();
    assert.equal(disposed,draws,id);
  }
});

test('all eight first approaches project a real model at the matching time, with timed behavior changes',()=>{
  const {fauna,observe}=valley();
  const scene=new Group();
  scene.add(fauna.group);
  assert.equal(fauna.group.children.length,0);
  for(const entry of valleyAnimals){
    const {subjects,lens}=observe(entry.llaviucu);
    assert.equal(subjects.length,1);
    const [subject]=subjects;
    assert.equal(subject.species.id,entry.id);
    assert.equal(subject.origin,'Field');
    assert.ok(subject.objects[0].visible);
    const v=subject.center.clone().project(lens);
    assert.ok(Math.abs(v.x)<.55&&Math.abs(v.y)<.55&&Math.abs(v.z)<1,entry.id);
    const labels=new Set();
    let moved=false;
    for(let i=0;i<110;i++){
      fauna.update(lens.position,.1,visits[entry.llaviucu].hour);
      const [p]=fauna.photoTargets();
      assert.equal(p.animal,subject.animal);
      assert.deepEqual(p.behaviors,[p.activity]);
      assert.ok(entry.behaviors.includes(p.activity));
      labels.add(p.activity);
      if(entry.llaviucu==='meadow'){
        const ndc=p.center.clone().project(lens);
        assert.ok(Math.abs(ndc.x)<.8 && Math.abs(ndc.y)<.8,'bee stays among the florets');
      }
      if(p.center.distanceTo(subject.center)>.13)moved=true;
    }
    assert.ok(labels.size>=2,entry.id);
    if(!['stream','web','meadow'].includes(entry.llaviucu))assert.ok(moved,entry.id);
  }
  fauna.update(new Vector3(0,0,0),1,9);
  assert.deepEqual(fauna.diagnostics(),[]);
  fauna.dispose();
  assert.equal(fauna.group.children.length,0);
  assert.equal(scene.children.length,0);
});

test('leaf and flower visitors track the physical hosts and leave when their layer is disabled',()=>{
  const {plants,world,fauna,observe}=valley();
  for(const [key,field] of [['stream','perches'],['meadow','flowers']]){
    const p=plants[key][0][field][0];
    const {subjects:[a]}=observe(key);
    assert.ok(a.center.distanceTo(p)<.04);
    p.x+=.07;
    assert.ok(observe(key).subjects[0].center.distanceTo(p)<.04);
    world.vegetationEnabled=false;
    assert.equal(observe(key).subjects.length,0);
    world.vegetationEnabled=true;
    assert.equal(observe(key).subjects.length,1);
  }
  fauna.dispose();
});

test('an approach sends a mammal to cover and waiting at a distance restores the sighting',()=>{
  const {fauna,observe}=valley();
  for(const key of ['pasture','coati','log','paca']){
    const {subjects:[s],lens}=observe(key);
    const hour=visits[key].hour;
    fauna.update(s.center,.2,hour);
    assert.equal(fauna.diagnostics()[0].activity,'Retreating');
    for(let i=0;i<20;i++)fauna.update(s.center,.1,hour);
    assert.deepEqual(fauna.diagnostics(),[]);
    fauna.update(lens.position,.5,hour);
    assert.deepEqual(fauna.diagnostics(),[]);
    for(let i=0;i<60;i++)fauna.update(lens.position,.1,hour);
    assert.equal(fauna.diagnostics()[0].id,s.species.id);
    fauna.update(lens.position,.1,hour,false);
    assert.deepEqual(fauna.diagnostics(),[]);
  }
  fauna.dispose();
});

test('a blocked retreat does not take the animal across the water',()=>{
  const {fauna,observe,world}=valley();
  const {subjects:[animal]}=observe('log');
  const {x,z}=animal.center;
  world.sampleWater=(u,v)=>Math.hypot(x-u,z-v)>.7;
  for(let i=0;i<20;i++)fauna.update(animal.center,.1,6.5);
  assert.equal(fauna.diagnostics()[0].activity,'Listening');
  world.sampleWater=()=>false;
  fauna.update(animal.center,.2,6.5);
  assert.equal(fauna.diagnostics()[0].activity,'Retreating');
  fauna.dispose();
});
