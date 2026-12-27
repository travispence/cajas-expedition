import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../vendor/three.module.js';
import {createRockSurface,buildSummitCrags} from '../js/scenery.js';
import {reviewedOutcrops} from '../js/terrain/outcrops.js';
import {reviewedLedges} from '../js/terrain/reviewed-ledges.js';

const meta={nx:581,ny:498,cell:40,originX:250};
const ground=(x,z)=>800-.035*x+.01*z;
const clear=()=>false, far=()=>Infinity;

test('regional ledges respect terrain vetoes and all field walk links point to reviewed sites',()=>{
  const ids=new Set(reviewedLedges.map(([id])=>id));
  assert.equal(ids.size,113);
  assert.equal(ids.size,reviewedLedges.length);
  const profiled=reviewedLedges.filter(row=>row[4]);
  assert.equal(profiled.length,86);
  assert.ok(profiled.every(row=>row[4].length>2 && row[4].every(n=>Number.isInteger(n)&&n>=0&&n<=9)));
  assert.equal([...reviewedOutcrops(ground,()=>true,far)].length,0);
  assert.equal([...reviewedOutcrops(ground,clear,()=>8)].length,0);
  const walks=readFileSync(new URL('../js/field-walks.js',import.meta.url),'utf8');
  const links=[...walks.matchAll(/watch=outcrop&rock=(\w+)/g)];
  assert.equal(links.length,5);
  for(const [,id] of links)assert.ok(ids.has(id));
  for(const {pose:p,x,z} of reviewedOutcrops(ground,clear,far)){
    assert.ok(p.y>=ground(p.x,p.z)+24);
    assert.equal(p.heading,Math.atan2(x-p.x,p.z-z));
  }
});

test('all reviewed regional ledges have upward faces and contact matches the batched visual mesh',()=>{
  const n=meta.nx*meta.ny, surface=createRockSurface(meta);
  const {outcrops,geometries}=buildSummitCrags({meta,heights:new Float32Array(n).fill(3800),
    surface,sampleBase:ground,excluded:clear,trailClearance:far,regional:reviewedOutcrops});
  assert.deepEqual(outcrops.map(r=>r.id),reviewedLedges.map(r=>r[0]));
  assert.ok(geometries.length<=outcrops.length);
  const meshes=geometries.map(g=>new THREE.Mesh(g)),ray=new THREE.Raycaster();
  for(const {attributes:{normal}} of geometries)
    for(let i=0;i<normal.count;i++)assert.ok(normal.getY(i)>0);
  for(const {id,mesh:{positions}} of reviewedOutcrops(ground,clear,far)){
    let highest=0, nextSample=.5;
    for(let i=0;i<positions.length;i+=3){
      const x=positions[i]+.02,z=positions[i+2]+.02,base=ground(x,z);
      const height=positions[i+1]-ground(positions[i],positions[i+2]);
      highest=Math.max(highest,height);
      if(height<nextSample)continue;
      nextSample=height+.5;
      ray.set(new THREE.Vector3(x,base+30,z),new THREE.Vector3(0,-1,0));
      const hit=ray.intersectObjects(meshes)[0];
      assert.ok(hit && Math.abs(hit.point.y-surface.heightAt(x,z,base))<.002,id);
      assert.ok(hit.point.y>base,id);
    }
    assert.ok(highest>2,id);
  }
  for(const m of meshes){m.geometry.dispose();m.material.dispose()}
});

test('unsupported stretches taper below turf and reversing a profile preserves its location',async()=>{
  const {buildLedge}=await import('../js/togllacocha.js');
  const sample=()=>800;
  const line=[0,0,42,0];
  const profile=[0,0,0,0,0,9,9,9,9];
  const heights=(points,weights)=>{
    const {positions}=buildLedge(12,6,points,sample,clear,far,true,weights);
    const cap=new Map();
    for(let i=0;i<positions.length;i+=3){
      const x=Math.round(positions[i]);
      cap.set(x,Math.max(cap.get(x)??-Infinity,positions[i+1]-800));
    }
    return cap;
  };
  for(const cap of [heights(line,profile),heights([42,0,0,0],[...profile].reverse())]){
    assert.ok(cap.get(12)<0);
    assert.ok(cap.get(30)>0);
    assert.ok(cap.get(0)<0 && cap.get(42)<0);
  }
});
