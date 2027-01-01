import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import {createRockSurface} from '../js/scenery.js';
import {mountainRock} from '../js/terrain/mountain-rock.js';
import {ledgeField} from '../js/terrain/daylight.js';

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
test('near ledges keep their exposed height and atlas address while the window moves',()=>{
  const {sets,surface}=build('dense');
  const sources=sets.map(({bed,geometry,instances})=>{
    geometry.setAttribute('slabBed',new T.InstancedBufferAttribute(new Float32Array(bed),4));
    return {geometry,matrix:new T.Matrix4(),instanceMatrix:{array:new Float32Array(instances)}};
  });
  const nx=215,ny=184,width=2*nx;
  const field=new T.Vector4(0,0,0,0);
  const data=new Uint8Array(4*width*3*ny).fill(49),tex=new T.DataTexture(data,width,3*ny);
  const compact=new T.DataTexture(new Uint8Array(4*nx*ny*2),nx,ny*2);
  assert.equal(ledgeField({nx,ny},compact,sources,surface,field),null);
  assert.equal(ledgeField({nx,ny},tex,[],surface,field),null);
  const update=ledgeField({nx,ny},tex,sources,surface,field);
  assert.ok(update({x:0,z:0}));
  assert.equal(tex.version,1);
  assert.equal(field.w,140);
  const read=(x,z)=>{
    const i=nx+Math.floor(nx/2)+Math.round((x-field.x)*field.z);
    const j=Math.floor(ny/2)+Math.round((z-field.y)*field.z);
    return data[4*(i+j*width)];
  };
  const shared=[];
  let hits=0,close=0;
  for(let x=-108;x<=300;x+=3)for(let z=-249;z<=249;z+=3){
    const value=read(x,z);
    shared.push([x,z,value]);
    const rise=surface.heightAt(x,z,slope(x,z))-slope(x,z);
    if(rise>2){
      hits++;
      if(Math.abs(value*32/255-Math.min(32,rise))<.8)close++;
    }
  }
  assert.ok(hits>700 && close/hits>.95,[hits,close]);
  assert.equal(update({x:103,z:48}),false);
  assert.equal(tex.version,1);
  assert.ok(update({x:122,z:35}));
  assert.equal(field.x,192);
  assert.equal(tex.version,2);
  for(const [x,z,value] of shared)assert.equal(read(x,z),value);
  assert.equal(update({x:94,z:0}),false);
  assert.ok(update({x:19000,z:-16000}));
  for(let j=0;j<ny;j++){
    const start=4*j*width;
    assert.ok(data.subarray(start,start+4*nx).every(v=>v===49));
    assert.ok(data.subarray(start+4*nx,start+4*width).every(v=>v===0));
  }
  assert.ok(data.subarray(4*ny*width).every(v=>v===49));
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

test('each slab reads the hillside in its own axes, with no change to the contact mesh',()=>{
  const {sets}=build('dense');
  const p=new T.Vector3(),m=new T.Matrix4();
  for(const {instances,bed,geometry} of sets){
    assert.equal(bed.length,instances.length/4);
    const layer=new Float32Array(bed);
    for(let j=0;j<instances.length;j+=16){
      m.fromArray(instances,j);
      const i=j/4;
      // Sample every face through the same vertical offset used by the
      // shader. A fixed line around the mesh would cut through the hill.
      const position=geometry.attributes.position;
      for(let k=0;k<position.count;k++){
        p.fromBufferAttribute(position,k);
        const gap=p.y*m.elements[5]+layer[i+2]-p.x*layer[i]-p.z*layer[i+1];
        p.applyMatrix4(m);
        assert.ok(Math.abs(gap-(p.y-slope(p.x,p.z)))<.00002);
      }
      assert.ok(layer[i+3]>.09 && layer[i+3]<.72);
    }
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
