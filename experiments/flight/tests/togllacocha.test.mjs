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

test('photo-guided rises taper out at water, the inlet and distant ground',async()=>{
  const {togllacochaRise:rise}=await import('../js/terrain/ground.js');
  assert.ok(rise(-137.7,-188.6,159)>12);
  assert.ok(rise(18,-299.2,147)>10);
  for(const x of [-155,24])for(const d of [0,20,34,215,300])
    assert.equal(rise(x,-210,d),0);
  for(const z of [-280,-225,-195,-130])assert.equal(rise(-60,z,100),0);
  for(let x=-320;x<=200;x+=5)for(let z=-400;z<=0;z+=5){
    const delta=rise(x,z,115);
    assert.ok(delta>=0 && delta<=17);
  }
});

test('Togllacocha low turf and ridge rock stay in their own habitats',async()=>{
  const {meadowCover,eastFace}=await import('../js/togllacocha.js');
  assert.equal(meadowCover(-114,-155),1);
  assert.equal(meadowCover(10,-182),1);
  assert.equal(meadowCover(18,-299),0);
  assert.equal(meadowCover(-300,-160),0);
  assert.equal(eastFace(665,55,4150,35,.5),1);
  assert.equal(eastFace(665,55,4150,3,.5),0);
  assert.equal(eastFace(665,55,3860,35,.5),0);
  assert.equal(eastFace(-225,55,4150,35,.5),0);
});

const region={nx:501,ny:498,cell:40,lakes:[{sourceId:5048}]};
test('east ridge registration preserves the lake and agrees at shared terrain nodes',async()=>{
  const {eastRidge}=await import('../js/togllacocha.js');
  const {nx,ny}=region, size=nx*ny;
  const base=new Float32Array(size).fill(3900),distance=new Uint8Array(size).fill(4);
  const half=new Float32Array((nx*2-1)*(ny*2-1)).fill(3900);
  assert.equal(eastRidge({...region,lakes:[]},base),undefined);
  const model=eastRidge(region,base);
  const index=(x,z)=>(ny-1-z/20)*(nx*2-1)+nx-1+x/20;
  const protectedNode=248*nx+264;
  distance[protectedNode]=0;
  model.fit(half,distance);
  assert.equal(base[protectedNode],3900);
  assert.equal(half[index(560,20)],3900);
  for(const [x,z] of [[0,0],[280,60],[1120,60],[640,-360],[640,440]])
    assert.equal(half[index(x,z)],3900);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)
    assert.equal(base[j*nx+i],half[2*j*(2*nx-1)+2*i]);
  assert.equal(half[index(900,20)],4210);
  assert.equal(half[index(680,200)],4143);
  assert.ok(half[index(680,180)]>half[index(580,180)]);
});

test('aerial ledges face upward, share one draw and carry the walker on the visible facets',async()=>{
  const {eastRidge}=await import('../js/togllacocha.js');
  const {createRockSurface,buildSummitCrags}=await import('../js/scenery.js');
  const n=region.nx*region.ny, heights=new Float32Array(n).fill(3800);
  const localRidge=eastRidge(region,heights),surface=createRockSurface(region);
  const sampleBase=()=>800,excluded=()=>false,trailClearance=()=>Infinity;
  assert.equal([...localRidge.ledges(sampleBase,()=>true,trailClearance)].length,0);
  assert.equal([...localRidge.ledges(sampleBase,excluded,()=>5)].length,0);
  const {geometries}=buildSummitCrags({meta:region,heights,localRidge,surface,
    habitat:new Uint8Array(n*4),sampleBase,excluded,trailClearance});
  assert.equal(geometries.length,1);
  const mesh=new THREE.Mesh(geometries[0]), ray=new THREE.Raycaster();
  const {position,normal}=mesh.geometry.attributes;
  for(let i=0;i<normal.count;i++)assert.ok(normal.getY(i)>0);
  const ledges=surface.itemsNear(700,0,500);
  assert.equal(ledges.length,20);
  let checked=0;
  for(let i=0;i<position.count;i+=19){
    if(position.getY(i)<802)continue;
    const x=position.getX(i)+.02,z=position.getZ(i)+.02;
    ray.set(new THREE.Vector3(x,830,z),new THREE.Vector3(0,-1,0));
    const hit=ray.intersectObject(mesh)[0];
    assert.ok(hit && Math.abs(hit.point.y-surface.heightAt(x,z,800))<.001);
    checked++;
  }
  assert.ok(checked>25);
  mesh.geometry.dispose();
  mesh.material.dispose();
});
