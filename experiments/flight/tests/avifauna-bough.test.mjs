import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Raycaster,Texture,Vector3} from '../vendor/three.module.js';
import {createBird,GUIDE_IDS,SPECIES,neutralPose} from '../js/birds.js';
import {barkPose} from '../js/avifauna/forest.js';
import {createBough, disposeBoughAssets} from '../js/avifauna/bough.js';

test('each woodpecker braces on bark and touches it with its bill only on the forward stroke',()=>{
  for(const n of [64,65,66]) {
    const id=GUIDE_IDS[n],sp=SPECIES[id];
    const {mesh,perch}=createBough(n,sp);
    assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite));
    assert.match(mesh.name,/snag/);
    const plane=perch.z-sp.barkReach;
    for(const variant of [0,1]) {
      const bird=createBird(id,variant);
      bird.group.position.copy(perch);
      for(const hit of [false,true]) {
        bird.apply({...neutralPose(),...barkPose(0,hit)});
        bird.group.updateMatrixWorld(true);
        const head=new Box3().setFromObject(bird.group.getObjectByName('Head'),true);
        assert.ok(hit?Math.abs(head.min.z-plane)<.0001:head.min.z-plane>.005,id+' bill');
        const tail=bird.group.getObjectByName('Tail').children[0], a=tail.geometry.attributes.position;
        const tip=tail.localToWorld(new Vector3().fromBufferAttribute(a,a.count-4));
        assert.ok(Math.abs(tip.z-plane)<.0001,id+' tail');
        for(const leg of bird.group.children.filter(m=>m.name==='Leg')) {
          const paw=new Box3().setFromObject(leg,true);
          const at=paw.getCenter(new Vector3());
          at.z+=.01;
          const [touch]=new Raycaster(at,new Vector3(0,0,-1)).intersectObject(mesh);
          assert.ok(touch && Math.abs(touch.point.z-paw.min.z)<.001,id+' feet');
        }
      }
    }
  }
});

test('two woodland forms are bounded, colored and open over the seat', () => {
  const geometries=new Set();
  for (const woodland of ['montane tree','Polylepis']) {
    const high=woodland==='Polylepis';
    for (const length of [.14,.26,.45]) for (let seed=0;seed<4;seed++) {
      const {perch,mesh}=createBough(seed,{length,woodland});
      assert.ok(mesh.isMesh && !mesh.children.length && mesh.material.vertexColors);
      const geo=mesh.geometry;
      geometries.add(geo);
      assert.ok(geo.index.count/3<1300);
      const {position,color,normal,uv}=geo.attributes;
      for (const a of [position,color,normal,uv]) {
        assert.equal(a.count,position.count);
        assert.ok(a.array.every(Number.isFinite));
      }
      assert.ok(perch.y>(high?.64:.8) && perch.y<(high?.8:1));
      assert.ok(-perch.z>(high?.8:1) && -perch.z<(high?.94:1.2));
      // Camera rays enter along +Z, just above the feet and through the body.
      for (const y of [.01,.05,.1]) for (let x=-.22;x<=.22;x+=.01) {
        const ray=new Raycaster(new Vector3(x,perch.y+y,-2),new Vector3(0,0,1));
        assert.equal(ray.intersectObject(mesh).length,0);
      }
    }
  }
  assert.equal(geometries.size,24);
});

test('the branch and snag reuse forest bark and moss without owning the tree textures',()=>{
  const barkMaps={bark:new Texture(),moss:new Texture()};
  const branch=createBough(2,{barkMaps}).mesh;
  const snag=createBough(1,{...SPECIES[GUIDE_IDS[64]],barkMaps}).mesh;
  assert.equal(branch.material,snag.material);
  assert.equal(branch.material.map,barkMaps.bark);
  assert.equal(createBough(2).mesh.material.map,null);
  for(const {geometry} of [branch,snag]) {
    const {uv,position}=geometry.attributes;
    assert.equal(uv.count,position.count);
    assert.ok(uv.array.every(Number.isFinite));
    // A leaf and a woody surface must never share a triangle.
    const idx=geometry.index.array;
    let leaves=0,wood=0;
    for(let k=0;k<idx.length;k+=3) {
      const green=uv.getX(idx[k])<0;
      if (green) leaves++; else wood++;
      assert.equal(uv.getX(idx[k+1])<0,green);
      assert.equal(uv.getX(idx[k+2])<0,green);
    }
    assert.ok(wood && leaves);
  }
  for (const map of Object.values(barkMaps)) map.addEventListener('dispose',()=>assert.fail('tree texture disposed'));
  disposeBoughAssets();
});

test('a level section supports both feet as the bird turns across the limb', () => {
  for (const id of ['mountain-toucan','masked-trogon','golden-plumed-parakeet','giant-conebill','streaked-dacnis']) {
    const bird=createBird(id);
    const {length,zone}=bird.profile;
    const {mesh,perch}=createBough(1,{length,woodland:zone==='polylepis'?'Polylepis':'montane tree'});
    mesh.rotation.y=1.47;
    mesh.position.set(13,9,-50);
    mesh.updateMatrixWorld();
    bird.group.position.copy(mesh.localToWorld(perch));
    const legs=bird.group.children.filter(c=>c.name==='Leg');
    assert.equal(legs.length,2);
    for (const side of [-1,1]) {
      bird.group.rotation.y=mesh.rotation.y+side*Math.PI/2;
      for (const leg of legs) {
        const origin=leg.getWorldPosition(new Vector3());
        const hit=new Raycaster(origin,new Vector3(0,-1,0)).intersectObject(mesh)[0];
        assert.ok(hit && Math.abs(hit.distance-bird.profile.legHeight)<1e-5,id);
      }
    }
  }
});

test('bough instances share resources but keep independent transforms and attachment points', () => {
  const a=createBough(1), b=createBough(5);
  assert.equal(a.mesh.geometry,b.mesh.geometry);
  assert.equal(a.mesh.material,b.mesh.material);
  assert.notEqual(a.mesh,b.mesh);
  a.perch.set(0,0,0);
  assert.ok(b.perch.y>0);
  disposeBoughAssets();
  const c=createBough(1);
  assert.notEqual(b.mesh.geometry,c.mesh.geometry);
  assert.deepEqual(b.mesh.geometry.attributes.position.array,c.mesh.geometry.attributes.position.array);
  disposeBoughAssets();
});
