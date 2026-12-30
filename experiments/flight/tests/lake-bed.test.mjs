import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {bedRange,lakeProfile,lakeShadows,modeledDepth} from '../js/lake-bed.js';
import {createLakeSurface} from '../js/lake-surface.js';
import {RGFormat,RepeatWrapping} from '../vendor/three.module.js';

test('all lake rows retain the horizon and encode the fishing depth model alongside it',async()=>{
  const sources=await Promise.all(['terrain.json','east/valley.json'].map(async name=>
    JSON.parse(await readFile(new URL('../data/'+name,import.meta.url)))));
  const lakes=[...new Map(sources.flatMap(s=>s.lakes.map(lake=>[lake.sourceId,lake]))).values()];
  assert.equal(lakes.length,325);
  assert.equal(lakes.filter(lakeProfile).length,112);
  const directions=128;
  const layout={size:[2,2],spacing:5,directions,origins:lakes.map(()=>[0,0,0,0])};
  const atlas=Uint8Array.from({length:4+lakes.length*directions},(_,i)=>(i*31+47)&255);
  const shore={waterTriangles:[0,0,20,0,1,20,1,0,20],waterLake:[lakes.length-1]};
  const mesh=createLakeSurface(shore,layout,atlas.buffer,{lakes,nx:3,ny:3,cell:5},10,'');
  const {uRidges,uShoalCount}=mesh.material.uniforms;
  assert.equal(uRidges.value.format,RGFormat);
  assert.equal(uRidges.value.wrapS,RepeatWrapping);
  assert.equal(uShoalCount.value,0);
  const {data,width,height}=uRidges.value.image;
  assert.equal(width,directions);
  assert.equal(height,lakes.length);
  assert.equal(Math.floor(mesh.geometry.attributes.lakeUv.getZ(0)*height),height-1);
  for(const [row,lake] of lakes.entries()){
    const profile=lakeProfile(lake);
    let prev=0;
    for(let i=0;i<width;i++){
      const k=row*width+i;
      assert.equal(data[2*k],atlas[4+k]);
      const depth=data[2*k+1]*bedRange/255;
      assert.ok(depth>=prev);
      const expected=Math.min(bedRange,modeledDepth(profile,30*i/(width-1)));
      assert.ok(Math.abs(expected-depth)<=bedRange/510+1e-9);
      prev=depth;
    }
  }
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test('only fish in the water shade the lake, and no shadow survives the visit',()=>{
  const shadows=lakeShadows();
  const {uShoal,uShoalCount,uShoalLevel,uTroutRing}=shadows.uniforms;
  const bank={point:(d,s)=>({x:10+d,z:4+s}),heading:Math.PI/2,level:917};
  const fish={pos:{x:1,z:-3},yaw:Math.PI/2,length:.4};
  shadows.update(bank,[{...fish,state:'held'},fish]);
  assert.equal(uShoalCount.value,1);
  assert.equal(uShoalLevel.value,917);
  assert.deepEqual(uShoal.value[0].toArray(),[13,5,0,.4]);
  shadows.update(bank,Array(8).fill(fish));
  assert.equal(uShoalCount.value,uShoal.value.length);
  const ring={x:11,z:3,at:7,power:.37};
  shadows.update(bank,[fish],ring,7.5);
  assert.deepEqual(uTroutRing.value.toArray(),[11,3,.5,.37]);
  shadows.update(bank,[fish],ring,10);
  assert.equal(uTroutRing.value.w,0);
  shadows.update(bank,[fish],ring,7.6);
  shadows.clear();
  assert.equal(uTroutRing.value.w,0);
  assert.equal(uShoalCount.value,0);
});
