import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../vendor/three.module.js';
import {createRockSurface} from '../js/scenery.js';
import {studyRidges,ridgeFlight,ridgePatches,ridgeContact,regionalGuides,fracturedRidges} from '../js/terrain/fractured-ridges.js';

const ground=(x,z)=>1080+Math.sin(x/110)*12+z*.2;
const meta={nx:581,ny:498,cell:40,originX:250};
const clear=()=>1;

test('the four study ridges retain their profiles with softer crowns and buried boundaries',()=>{
  assert.equal(Object.keys(studyRidges).length,4);
  for(const [name,site] of Object.entries(studyRidges)){
    const pose=ridgeFlight(name);
    assert.ok([pose.x,pose.y,pose.z,pose.heading,pose.pitch].every(Number.isFinite));
    const patches=ridgePatches(site,ground,clear);
    assert.equal(patches.length,site.guides.length);
    assert.equal(ridgePatches(site,ground,()=>0).length,0);
    const rise=Math.max(...patches.map(p=>p.maxRise));
    assert.ok(rise>40 && rise<75);
    for(const {positions:p,columns,rows} of patches){
      for(let col=0;col<=columns;col++)for(const row of [0,rows]){
        const k=3*(col*(rows+1)+row);
        assert.ok(p[k+1]<ground(p[k],p[k+2]));
      }
    }
  }
  assert.deepEqual(ridgeFlight('constructor'),ridgeFlight('togllacocha'));
});

test('contact follows both triangles on rotated and stepped cliff faces',()=>{
  const surface=createRockSurface(meta);
  for(const site of Object.values(studyRidges)){
    const patch=ridgePatches(site,ground,clear)[0];
    const {positions:p,indices}=patch;
    const box=new T.Box3().setFromArray(p);
    surface.addPatch(box,ridgeContact(patch));
    const sample=(i,offset)=>p[indices[i]*3+offset];
    // Test points in the interior of both triangles, including long
    // sloping back faces and the narrow steps directly below the crown.
    for(let i=0;i<indices.length;i+=3*139){
      const at=k=>sample(i,k)*.28+sample(i+1,k)*.41+sample(i+2,k)*.31;
      const h=surface.heightAt(at(0),at(2),-Infinity);
      assert.ok(Math.abs(h-at(1))<.045,'contact disagrees with drawn height');
      assert.equal(surface.heightAt(at(0),at(2),h+10),h+10);
    }
  }
  assert.equal(surface.heightAt(-9000,-9000,810),810);
});

test('regional shoulders follow the elevation field and respect protected ground',async()=>{
  const grid={nx:61,ny:61,cell:40},heights=new Float32Array(grid.nx*grid.ny).fill(4100);
  const config={meta:grid,heights,summits:[],blocked:()=>false,hash:()=>.1};
  assert.equal(regionalGuides(config).length,0);
  for(let j=0;j<61;j++)for(let i=0;i<61;i++)heights[i+j*61]-=Math.max(0,i-30)*38;
  const guides=regionalGuides(config);
  assert.ok(guides.length>0);
  assert.deepEqual(regionalGuides(config),guides);
  const masked=()=>true;
  assert.deepEqual(regionalGuides({...config,blocked:masked}),[]);
  const surface=createRockSurface(grid),group=new T.Group(),fixedTiles=[];
  const stats=await fracturedRidges({...config,ground,group,surface,fixedTiles,
    blocked:(x,z)=>Math.abs(z)<75,lightRocks:m=>m,yieldFrame:async()=>{}});
  assert.ok(stats.bands>0);
  assert.equal(fixedTiles.length,stats.bands);
  for(const {mesh,nearCount} of fixedTiles){
    const {index,attributes,drawRange}=mesh.geometry;
    assert.equal(drawRange.count,nearCount);
    assert.ok(index.count-nearCount<nearCount);
    assert.ok(index.array.every(n=>n<attributes.position.count));
  }
  for(let x=-1100;x<1100;x+=5)
    assert.equal(surface.heightAt(x,0,ground(x,0)),ground(x,0));
});
