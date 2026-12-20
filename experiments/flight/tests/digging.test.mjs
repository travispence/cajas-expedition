import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {createDigging} from '../js/digging.js';
import {plantCollection} from '../js/grass-finds.js';
import {createToolSwing} from '../js/grass-cut.js';
import {createHiker} from '../js/characters.js';
import {createFollowCamera} from '../js/follow-camera.js';

const walker={x:0,y:100,z:0,heading:0};
const ground=(x,z)=>100+.2*x-.12*z;

test('the follow camera keeps the dig site beside the pack and returns to the same framing',()=>{
  const hiker={...walker,y:101.85,pitch:-.03,mode:'walk'};
  const world={width:400,depth:400,sampleHeight:()=>100};
  const site=createDigging({ground:world.sampleHeight}).start(walker);
  for(const aspect of [.46,1.78]){
    const follow=createFollowCamera();
    const before=follow(hiker,world,0,{aspect}).position.clone();
    const pose=follow(hiker,world,.02,{aspect,digLean:1});
    const camera=new THREE.PerspectiveCamera(pose.fov,aspect,.1,100);
    camera.position.copy(pose.position);
    camera.lookAt(pose.target);
    camera.updateMatrixWorld();
    const pack=new THREE.Vector3(0,101.28,.18).project(camera);
    const tip=new THREE.Vector3().copy(site).project(camera);
    assert.ok(tip.x>pack.x && Math.abs(tip.x)<.8 && Math.abs(tip.y)<.8);
    assert.ok(Math.abs(pack.x)<.85);
    assert.deepEqual(follow(hiker,world,.02,{aspect,digLean:0}).position,before);
  }
});

test('the hiker plants the spade at the target and reduced motion skips the camera lean',()=>{
  const scene=new THREE.Group(), hiker=createHiker(), tool=createToolSwing(scene);
  const camera=new THREE.PerspectiveCamera(65,1.6,.1,100);
  camera.position.set(0,101.63,0);
  camera.rotation.x=-.63;
  hiker.group.position.y=100;
  scene.add(hiker.group);
  const hit=createDigging({ground}).start(walker);
  const spade=scene.getObjectByName('Field shovel');
  tool.start(walker,[hit],false);
  tool.frame(hit.delay,camera,hiker,false);
  const tip=spade.localToWorld(new THREE.Vector3(0,1.12,0));
  assert.ok(tip.distanceTo(hit)<.11,'the tip reaches the soil at contact');
  assert.ok(tool.disturbing && !tool.ready);
  tool.frame(.76,camera,hiker,false);
  assert.ok(!spade.visible && tool.ready);
  tool.start(walker,[hit],false);
  tool.frame(hit.delay,camera,hiker,true);
  assert.ok(spade.visible && tool.digLean>.95);
  tool.cancel();
  tool.start(walker,[hit],true);
  tool.frame(.39,camera,hiker,true);
  assert.ok(!spade.visible && !tool.ready);
  assert.equal(tool.digLean,0);
  hiker.dispose();
});

test('soil opens at contact and only a fresh spot can yield a find for the next 50 seconds',()=>{
  const scene=new THREE.Group(), impacts=[], turf=[];
  const dig=createDigging({ground,parent:scene,clearGrass:site=>turf.push(site)});
  const hit=dig.start(walker,false,site=>impacts.push(site));
  assert.equal(hit.kind,'soil');
  assert.equal(hit.x,0);
  assert.ok(hit.z<-1 && hit.z>-2);
  assert.equal(hit.y,ground(hit.x,hit.z));
  dig.update(hit.delay-.01,walker);
  assert.equal(impacts.length,0);
  assert.equal(turf.length,0);
  assert.equal(dig.stats().open,0);
  assert.ok(dig.start(walker).blocked);
  dig.update(.02,walker);
  assert.equal(impacts.length,1);
  assert.equal(impacts[0].delay,0);
  assert.equal(turf.length,1);
  assert.equal(dig.stats().open,1);
  assert.ok(dig.start({...walker,x:.35}).blocked);
  dig.update(1.5,walker);
  assert.equal(dig.effects.children.length,1);
  assert.ok(dig.start({...walker,heading:Math.PI/2},true).x>1);
  assert.equal(dig.effects.children.length,2,'reduced motion leaves just the two patches');
  dig.update(48.4,walker);
  assert.ok(dig.start(walker).blocked);
  dig.update(.2,walker);
  assert.equal(dig.effects.children.length,1);
  assert.equal(dig.start(walker,true,site=>impacts.push(site)).kind,'soil');
  assert.equal(impacts.length,2);
  dig.update(51,walker);
  assert.equal(dig.effects.children.length,0);
  assert.equal(dig.stats().open,0);
  dig.dispose();
  assert.equal(scene.children.length,0);
});

test('a shovel cannot tunnel through stone or cut into water and steep banks',()=>{
  const blocked=()=>assert.fail('blocked ground cannot roll or remove turf');
  for(const options of [
    {obstacle:()=> 'water'},
    {obstacle:(x,z)=>x>.3 ? 'rock' : null},
    {ground:(_,z)=>100+z*2},
    {ground:(x,z)=>Math.abs(x)>.4 ? 99 : 100},
    {ground:()=>NaN},
  ]){
    const dig=createDigging({ground,clearGrass:blocked,...options});
    assert.ok(dig.start(walker,true,blocked).blocked);
    assert.deepEqual(dig.stats(),{digs:0,open:0});
  }
});

test('the first hole introduces the chest once, then soil has its own misses, variety and saved counts',()=>{
  const items=new Map([['cajas-grass-finds-v1-star','3'],['cajas-grass-finds-v1-fossil','1']]);
  const storage={getItem:k=>items.get(k),setItem:(k,v)=>items.set(k,v)};
  const soil=[{kind:'soil',x:0,y:100,z:-1.6,delay:0}];
  const first=plantCollection(storage,()=>.99);
  assert.equal(first.roll(soil,walker).item.id,'chest');
  const bag=plantCollection(storage,()=>.99);
  for(let i=0;i<3;i++)assert.equal(bag.roll(soil,walker),null);
  assert.ok(bag.roll(soil,walker));
  for(let i=0;i<70;i++)bag.roll(soil,walker);
  const saved=plantCollection(storage);
  assert.ok(saved.counts('soil').every(n=>n>0));
  assert.deepEqual(saved.counts('grass'),[0,0,0,3]);
  assert.deepEqual(saved.counts('rock'),[0,0,0,1]);
});
