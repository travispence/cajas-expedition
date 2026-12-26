import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {createRockGeometry, createRockSurface} from '../js/scenery.js';
import {createRockSmash} from '../js/rock-smash.js';

const walker={x:0,y:100,z:0,heading:0};
function hillside(parent) {
  const surface=createRockSurface({nx:7,ny:7,cell:10});
  const geometry=createRockGeometry('block');
  function place(x,z,size,form='block'){
    const matrix=new THREE.Matrix4().makeRotationY(.4)
      .scale(new THREE.Vector3(size,size,size)).setPosition(x,100-size*.1,z);
    const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial(),1);
    mesh.setMatrixAt(0,matrix);
    const stone={form,matrix,geometry,mesh,slot:0};
    surface.add(geometry,matrix,stone);
    return stone;
  }
  const hammer=createRockSmash({surface,ground:()=>100,parent});
  return {hammer,place,surface};
}

test('the rock stays targeted until contact, then gives one reward opportunity and leaves only gravel',()=>{
  const scene=new THREE.Group();
  const {hammer,place}=hillside(scene);
  const stone=place(0,-2,.42);
  const impacts=[];
  const record=hit=>impacts.push({hit,broken:stone.broken});
  const hit=hammer.strike(walker,false,record);
  hammer.update(.15,walker);
  assert.ok(hammer.inReach(walker));
  assert.equal(hammer.strike(walker,false,record),null);
  assert.equal(impacts.length,0);
  hammer.update(.10,walker);
  assert.equal(hammer.inReach(walker),false);
  hammer.update(2,walker);
  assert.deepEqual(impacts,[{hit:{...hit,delay:0},broken:true}]);
  assert.equal(hammer.effects.children.length,1);
  assert.ok(hammer.effects.children[0].geometry.attributes.position.count>0);
  hammer.update(73,walker);
  assert.equal(hammer.effects.children.length,0);
  assert.equal(impacts.length,1);
  hammer.strike(walker,true,record);
  assert.equal(impacts.length,2);
  assert.equal(hammer.effects.children.length,1,'reduced motion skips airborne chips');
  hammer.dispose();
  assert.equal(scene.children.length,0);
});

test('a hammer opens the path on impact and a rock waits for the walker to leave before returning',()=>{
  const {place,surface,hammer}=hillside();
  const stone=place(0,-2,.42);
  const top=()=>surface.heightAt(0,-2,100);
  const before=top(), matrix=stone.mesh.instanceMatrix.array.slice();
  assert.ok(before>100);
  const hit=hammer.strike(walker);
  assert.equal(hit.kind,'rock');
  assert.equal(hit.smashed,true);
  assert.equal(top(),before);
  hammer.update(.4,walker);
  assert.equal(top(),100);
  assert.equal(surface.nearbyBoulders(0,-2,1).has(stone),false);
  assert.equal(stone.mesh.instanceMatrix.array[5],0);
  assert.equal(hammer.strike(walker),null);
  hammer.update(74,walker);
  assert.equal(top(),100);
  hammer.update(10,{...walker,z:-2});
  assert.equal(top(),100);
  hammer.update(.1,walker);
  assert.equal(top(),before);
  assert.deepEqual(stone.mesh.instanceMatrix.array,matrix);
  assert.ok(hammer.strike(walker).smashed);
});

test('a practice reset restores its own boulders and cancels a pending strike',()=>{
  const {place,surface,hammer}=hillside(new THREE.Group());
  place(0,-2,.42);
  place(15,-2,.42);
  const top=x=>surface.heightAt(x,-2,100);
  const before=top(0);
  hammer.strike({...walker,x:15},true);
  hammer.strike(walker,true);
  assert.equal(top(0),100);
  hammer.restoreNear(walker,12);
  assert.equal(top(0),before);
  assert.equal(top(15),100);
  assert.ok(hammer.strike(walker));
  hammer.restoreNear(walker,12);
  hammer.update(.5,walker);
  assert.equal(top(0),before);
  assert.equal(hammer.stats().broken,1);
  hammer.dispose();
});

test('the hammer focuses one boulder, leaves intact crossings and bedrock, and heals partial damage',()=>{
  const {place,surface,hammer}=hillside();
  const steps=place(0,-1,.35);
  steps.setting='stream-sill';
  place(0,1,.55);
  place(1.4,-1,.4);
  place(0,-4,.52,'crag');
  assert.equal(hammer.strike(walker),null);
  const large=place(0,-3.35,1.75);
  assert.equal(hammer.strike(walker,true).required,3);
  assert.equal(hammer.strike(walker,true).hits,2);
  assert.ok(surface.heightAt(0,-3.35,100)>100);
  hammer.update(16,walker);
  assert.equal(hammer.strike(walker,true).hits,1);
  assert.equal(hammer.strike(walker,true).smashed,false);
  assert.equal(hammer.strike(walker,true).smashed,true);
  assert.ok(large.broken);
  assert.ok(!steps.broken);
  assert.equal(hammer.strike(walker,true),null);
  assert.equal(hammer.stats().smashed,1);
});

test('loose scree stays broken across a change of camera detail without erasing a different stone',()=>{
  const surface=createRockSurface({nx:7,ny:7,cell:10});
  const loose=new THREE.InstancedMesh(createRockGeometry('block'),new THREE.MeshBasicMaterial(),2);
  const near=new THREE.Matrix4().makeScale(.55,.46,.5).setPosition(0,99.95,-1.75);
  const far=near.clone().setPosition(-7,99.95,-1.5);
  loose.setMatrixAt(0,near);
  loose.setMatrixAt(1,far);
  const hammer=createRockSmash({surface,loose,ground:()=>100});
  assert.equal(hammer.looseAt(0,-1.75),true);
  assert.equal(hammer.looseAt(1,-1.75),false);
  assert.equal(hammer.strike(walker,true)?.smashed,true);
  assert.equal(loose.instanceMatrix.array[5],0);
  assert.equal(hammer.looseAt(0,-1.75),true,'digging cannot occupy the seat of a returning stone');
  loose.setMatrixAt(0,far);
  loose.setMatrixAt(1,near);
  hammer.refill();
  assert.equal(loose.instanceMatrix.array[21],0);
  assert.equal(loose.instanceMatrix.array[5],Math.fround(.46));
  hammer.update(76,walker);
  assert.equal(loose.instanceMatrix.array[21],Math.fround(.46));
  assert.equal(loose.instanceMatrix.array[12],-7);
  assert.equal(hammer.strike(walker,true).smashed,true);
  loose.setMatrixAt(1,far);
  hammer.refill();
  assert.equal(hammer.looseAt(0,-1.75),true);
  hammer.update(76,walker);
  assert.equal(hammer.looseAt(0,-1.75),false);
  assert.equal(loose.instanceMatrix.array[28],-7);
});

test('a mossy bank boulder, its perch and attached growth return together',()=>{
  const surface=createRockSurface({nx:7,ny:7,cell:10});
  const mesh=new THREE.Mesh(createRockGeometry('erratic'),new THREE.MeshBasicMaterial());
  mesh.position.set(0,99.9,-2);
  mesh.updateMatrix();
  const moss=new THREE.Group();
  const stone={mesh,geometry:mesh.geometry,matrix:mesh.matrix,form:'moraine',fringe:[moss]};
  surface.add(stone.geometry,stone.matrix,stone);
  const hammer=createRockSmash({surface,ground:()=>100});
  const item=surface.itemsNear(0,0,3)[0];
  const point=item.box.getCenter(new THREE.Vector3());
  const gone=()=>hammer.missingAt(point.x,point.z);
  assert.equal(gone(),false);
  assert.equal(hammer.strike(walker,true).smashed,false);
  assert.equal(hammer.strike(walker,true).smashed,true);
  assert.ok(gone() && !mesh.visible && !moss.visible);
  assert.equal(surface.heightAt(0,-2,100),100);
  assert.ok(surface.heightAt(0,-2,100,true)>100,'the rock still reserves space against new grass');
  hammer.update(75,walker);
  assert.ok(!gone() && mesh.visible && moss.visible);
});
