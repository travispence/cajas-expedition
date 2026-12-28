import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import {createRockSurface} from '../js/scenery.js';
import {mountainRock} from '../js/terrain/mountain-rock.js';

const meta={nx:31,ny:29,cell:40,originX:12};
const {nx,ny,originX,cell}=meta;
const slope=(x,z)=>1120-.31*x+.47*z;
const hash=(x,z)=>{
  const n=Math.sin(x*37+z*179)*7813.9;
  return n-Math.floor(n);
};
const point=i=>[(i%nx-originX)*cell,((ny-1)/2-Math.floor(i/nx))*cell];
function build(density,blocked=()=>false,ground=slope){
  const heights=Float32Array.from({length:nx*ny},(_,i)=>3000+ground(...point(i)));
  const original=heights.slice(),habitat=new Uint8Array(nx*ny*4);
  const surface=createRockSurface(meta);
  const result=mountainRock({meta,heights,habitat,ground,blocked,hash,noise:()=>.72,surface,density});
  assert.deepEqual(heights,original);
  return {...result,habitat,surface};
}
function* transforms(sets){
  for(const [shape,{instances,geometry}] of sets.entries()){
    for(let i=0;i<instances.length;i+=16)
      yield {shape,geometry,matrix:new T.Matrix4().fromArray(instances,i)};
  }
}
function placements(result){
  const keys=new Set();
  for(const {shape,matrix} of transforms(result.sets))keys.add([shape,...matrix.elements].join(','));
  assert.equal(keys.size,result.blocks);
  return keys;
}
test('density adds repeatable clusters without moving earlier rocks or changing elevations',()=>{
  const light=placements(build('light')),dense=placements(build('dense')),max=placements(build('extreme'));
  assert.ok(light.size && light.size<dense.size && dense.size<max.size);
  assert.deepEqual(dense,placements(build('dense')));
  for(const key of light)assert.ok(dense.has(key));
  for(const key of dense)assert.ok(max.has(key));
  assert.equal(build('off').blocks,0);
  assert.equal(build('extreme',()=>true).blocks,0);
  assert.equal(build('extreme',undefined,()=>1300).blocks,0);
  assert.equal(build('extreme',undefined,(x,z)=>slope(x,z)-1100).blocks,0);
});
test('protected corridor stays clear of faces, contact and exposed ground',()=>{
  const blocked=x=>Math.abs(x)<55;
  const {sets,habitat,surface,blocks}=build('extreme',blocked);
  assert.ok(blocks>0 && habitat.some(v=>v>0));
  const p=new T.Vector3();
  for(const {geometry,matrix} of transforms(sets)){
    const v=geometry.attributes.position;
    for(let i=0;i<v.count;i++){
      p.fromBufferAttribute(v,i).applyMatrix4(matrix);
      assert.ok(!blocked(p.x));
    }
  }
  for(let i=0;i<nx*ny;i++){
    const [x,z]=point(i);
    if(!blocked(x))continue;
    assert.equal(habitat[4*i+3],0);
    assert.equal(surface.heightAt(x,z,-Infinity),-Infinity);
  }
});
test('walking contact matches ray hits on each drawn profile',()=>{
  const {sets}=build('dense');
  const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);
  for(const {geometry,instances} of sets){
    const mesh=new T.Mesh(geometry);
    mesh.matrixAutoUpdate=false;
    mesh.matrix.fromArray(instances);
    mesh.updateMatrixWorld(true);
    const surface=createRockSurface(meta);
    surface.add(geometry,mesh.matrix);
    let hits=0;
    for(let u=-.75;u<=.75;u+=.25)for(let v=-.5;v<=.5;v+=.25){
      const p=new T.Vector3(u,4,v).applyMatrix4(mesh.matrix);
      ray.set(p,down);
      const hit=ray.intersectObject(mesh)[0];
      if(!hit)continue;
      assert.ok(Math.abs(hit.point.y-surface.heightAt(p.x,p.z,-Infinity))<1e-5);
      hits++;
    }
    assert.ok(hits>25);
  }
});

test('each ledge has a broad crown and caps the exposed rise of narrow blocks',()=>{
  const {sets}=build('extreme');
  for(const {geometry} of sets){
    const v=geometry.attributes.position,top=geometry.boundingBox.max.y;
    // A single high row reads as a pointed fin from the side.
    const high=[];
    for(let i=0;i<v.count;i++)if(v.getY(i)>.75*top)high.push(i);
    const span=f=>Math.max(...high.map(f))-Math.min(...high.map(f));
    assert.ok(span(i=>v.getX(i))>.2 && span(i=>v.getZ(i))>.15);
    assert.equal(geometry.index.count,180);
  }
  for(const {matrix} of transforms(sets)){
    const e=matrix.elements;
    const rise=e[13]+e[5]-slope(e[12],e[14]);
    assert.ok(rise<=1.24*Math.min(Math.hypot(e[0],e[2]),Math.hypot(e[8],e[10]))+.001);
  }
});
