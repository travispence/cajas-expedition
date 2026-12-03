import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {makeBend,makeShoreline} from '../js/togllacocha.js';

test('wet turns and cushion footing agree with the rendered shore in both detail levels',()=>{
  const level=859;
  const groundAt=(x,z)=>level-Math.max(0,-z-140)*.14;
  for(const lowDetail of [false,true]){
    // A three-metre-wide mapped tributary crosses the northwestern meadow.
    const clearanceAt=(x,z)=>Math.abs(x+38)-1.5;
    const bend=makeBend(THREE,level,{groundAt,lowDetail,clearanceAt});
    const [ex,ez]=bend.views.walk.eye;
    const ray=new THREE.Raycaster();
    for(const [x,z] of [[ex,ez],[ex+1,ez+.5],[28,-149],[-48,-168],[86,-180],[-29,-227]]){
      ray.set(new THREE.Vector3(x,level+2,z),new THREE.Vector3(0,-1,0));
      const hit=ray.intersectObject(bend.mat)[0];
      assert.ok(hit);
      assert.ok(Math.abs(hit.point.y-bend.heightAt(x,z))<.001);
      assert.ok(hit.point.y>=groundAt(x,z));
    }
    assert.equal(bend.heightAt(-38,-176),undefined);
    assert.equal(bend.heightAt(240,-320),undefined);
    for(const water of [[26.5,-134.25],[33,-117],[30,-109]]){
      assert.ok((bend.heightAt(...water)??-Infinity)<=level);
    }
    // Side inlets beside the walking view and around the eastern nose.
    for(const [x,z] of [[31.634,-129.501],[43.22,-127.283],[48.851,-128.095]])
      assert.equal(bend.heightAt(x,z),undefined);
    for(const [x,z] of [[18.112,-109.27],[62.468,-121.336],[113.788,-137.184]]){
      assert.ok(bend.heightAt(x,z)>level);
      assert.ok(bend.onWaterline(x,z));
    }
    assert.equal(bend.onWaterline(-48,-168),false);
    bend.mat.material.map.dispose();
    for(const mesh of [bend.mat,bend.detail]){mesh.geometry.dispose();mesh.material.dispose()}
  }
});

test('shore cushions follow both banks, thin on steep ground and respect open corridors',()=>{
  const level=859;
  const world=(u,v)=>[29+Math.cos(-.32)*u-Math.sin(-.32)*v,-133+Math.sin(-.32)*u+Math.cos(-.32)*v];
  for(const rise of [0,10]){
    const shoreline=makeShoreline(THREE,level,{lowDetail:true,groundAt:()=>level+rise,
      clearanceAt:(x,z)=>Math.abs(x-100)-2});
    const [bend,east,west]=shoreline.patches;
    const [ex,ez]=shoreline.shorelineViews.walk.eye;
    assert.equal(shoreline.heightAt(...bend.views.walk.eye),bend.heightAt(...bend.views.walk.eye));
    assert.equal(shoreline.heightAt(...world(0,97)),undefined);
    for(const patch of [east,west]){
      assert.ok(patch.mat.geometry.index.count>0);
      assert.equal(patch.mat.material.map,bend.mat.material.map);
    }
    // Sixteen metres inland on the southern margin, a shallow shelf carries
    // cushions while a bank rising ten metres over that distance falls away.
    assert.equal(east.heightAt(...world(4,239))!==undefined,rise===0);
    if(!rise){
      const [cx,cz]=world(0,225);
      assert.ok(Math.abs(cx-100)<2);
      assert.equal(east.heightAt(cx,cz),undefined);
      assert.ok(east.heightAt(cx+9,cz)>level);
      const y=west.heightAt(ex,ez);
      assert.ok(y>level);
      const ray=new THREE.Raycaster(new THREE.Vector3(ex,level+2,ez),new THREE.Vector3(0,-1,0));
      assert.ok(Math.abs(ray.intersectObject(west.mat)[0].point.y-y)<.001);
    }
    bend.mat.material.map.dispose();
    for(const patch of shoreline.patches)for(const mesh of [patch.mat,patch.detail]){
      mesh.geometry.dispose();mesh.material.dispose();
    }
  }
});
