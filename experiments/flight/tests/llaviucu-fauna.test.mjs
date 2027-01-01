import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group,PerspectiveCamera,Vector3} from '../vendor/three.module.js';
import {visits,stops,viewpoint} from '../js/llaviucu/site.js';
import {valleyAnimals,faunaNotes} from '../js/llaviucu/fauna-list.js';
import {activeAt,createValleyFauna} from '../js/llaviucu/fauna.js';
import {makeValleyAnimal} from '../js/llaviucu/fauna-models.js';
import {createBrushContact} from '../js/brush-contact.js';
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

test('a real footfall briefly stills the Piper frog before it looks to that side',()=>{
  for(const side of [-1,1]){
    const {world,fauna,plants,observe}=valley();
    const brush=world.brush=createBrushContact();
    const {lens,subjects:[{animal:frog}]}=observe('stream');
    const perch=plants.stream[0].perches[0],pose=frog.drive;
    const group=frog.model.group,start=group.position.clone(),yaw=group.rotation.y;
    const boot={x:perch.x+side*Math.sin(yaw),y:perch.y-.8,z:perch.z+side*Math.cos(yaw)};
    const hiker={...boot,y:boot.y+1.85};
    const dt=1/30;
    function step(land){
      brush.update(hiker,land,dt);
      fauna.update(lens.position,dt,17.7);
      assert.equal(start.distanceTo(group.position),0);
    }
    for(let i=0;i<45;i++)step(null);
    assert.equal(pose.still,0,'a stationary observer does not trigger the reflex');
    step({...boot,z:boot.z+4});
    step({...boot,y:boot.y-3});
    assert.equal(pose.still,0);
    step(boot);
    for(let i=0;i<10;i++)step(null);
    assert.equal(frog.activity,'Watching');
    assert.ok(pose.still>.98);
    const [arms,head]=group.children;
    assert.ok(head.morphTargetInfluences[1]<0);
    for(let i=0;i<40;i++)step(null);
    assert.ok(pose.still<.035 && pose.look>.95);
    assert.ok(head.morphTargetInfluences[2]*side<-.79);
    assert.deepEqual(arms.morphTargetInfluences,head.morphTargetInfluences);
    for(let i=0;i<110;i++)step(null);
    assert.ok(pose.look<.01);
    fauna.update(new Vector3(),.1,17.7);
    const again=observe('stream');
    assert.equal(again.subjects[0].animal.drive.still,0);
    fauna.dispose();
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

test('the nearer brocket ear turns toward a fresh step while the browsing jaw stays on its stem',()=>{
  const {world,fauna,observe}=valley();
  world.windTime=1;
  const {subjects:[{animal}],lens}=observe('log',.2);
  const {model}=animal,skull=model.group.getObjectByName('Skull');
  const ears=skull.children.filter(m=>m.position.y===4.2).sort((a,b)=>a.position.z-b.position.z);
  assert.equal(ears.length,2);
  const {position:p,rotation}=model.group;
  const boot={x:p.x+Math.sin(rotation.y)*7,y:p.y,z:p.z+Math.cos(rotation.y)*7,w:1};
  world.brush={uniform:{value:[boot]}};
  const tick=t=>fauna.update(lens.position,t,visits.log.hour);
  tick(.1);
  assert.equal(animal.drive.cue.ear,0);
  world.brush.uniform.value.push(boot);
  tick(.12);
  const cue=animal.drive.cue;
  assert.ok(cue.ear>.6 && cue.bearing<0);
  const angles=ears.map(e=>e.rotation.y);
  const mouth=model.muzzle(new Vector3());
  const active=animal.activity;
  // Same pose and same foraging problem, with only the ear cue removed.
  world.windTime=0;
  tick(0);
  assert.equal(animal.activity,active);
  assert.ok(model.muzzle(new Vector3()).distanceTo(mouth)<.00001);
  assert.equal(animal.drive.cue,null);
  assert.ok(Math.abs(angles[0]-ears[0].rotation.y)<.001);
  assert.ok(Math.abs(angles[1]-ears[1].rotation.y)>.16);
  world.windTime=1;
  boot.z=p.z-Math.cos(rotation.y)*7;
  boot.x=p.x-Math.sin(rotation.y)*7;
  tick(.12);
  assert.ok(animal.drive.cue.bearing>0);
  boot.w=.15;
  for(let i=0;i<24;i++)tick(.1);
  assert.ok(animal.drive.cue.ear<.002);
  fauna.dispose();
});

test('the culpeo can lift its nose into the wind on a later search without leaving its track',()=>{
  const {world,fauna,observe}=valley();
  const {subjects:[{animal}],lens}=observe('pasture',.02);
  const tick=t=>fauna.update(lens.position,t,visits.pasture.hour);
  // Second half of the patrol faces the incoming air.
  for(let i=0;i<120;i++)tick(.1);
  const {model}=animal,at=model.group.position.clone();
  world.windTime=62;
  world.vegetation={windCanopy:()=>1,windExposure:()=>.25};
  tick(.1);
  assert.equal(animal.drive.cue.air,0);
  world.vegetation={windCanopy:()=>0,windExposure:()=>1};
  for(let j=0;j<6;j++){world.windTime=60+j/12;tick(1/12);}
  assert.ok(animal.drive.cue.air>.75);
  assert.ok(animal.drive.cue.across>0);
  assert.equal(animal.activity,'Sniffing');
  const p=model.muzzle(new Vector3());
  world.windTime=0;
  tick(0);
  const q=model.muzzle(new Vector3());
  assert.ok(p.y-q.y>.13);
  assert.ok(q.distanceTo(p)>.15);
  assert.ok(at.distanceTo(model.group.position)<.0001);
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
