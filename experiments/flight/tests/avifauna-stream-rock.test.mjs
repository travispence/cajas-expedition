import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Raycaster, Vector3 } from '../vendor/three.module.js';
import { createBird, neutralPose } from '../js/birds.js';
import { createStreamRock, disposeStreamRockAssets } from '../js/avifauna/stream-rock.js';

test('stream rocks have a planted skirt, a low rise and one coloured mesh per site', () => {
  for (let seed=0; seed<8; seed++) {
    const {mesh,perch}=createStreamRock(seed);
    assert.ok(mesh.isMesh && !mesh.children.length);
    assert.ok(mesh.material.vertexColors);
    const {attributes,index,boundingBox:box}=mesh.geometry;
    assert.equal(attributes.position.count,attributes.color.count);
    assert.ok(index.count/3 <= 1100);
    assert.ok(box.min.y<-.12 && box.max.y<.5);
    assert.ok(perch.y>=.28 && perch.y<=.5 && perch.z<0);
    for (let i=0;i<attributes.position.count;i++) {
      assert.ok(Math.hypot(attributes.position.getX(i),attributes.position.getZ(i))<.6);
    }
    assert.ok(attributes.color.array.every(value=>value>=0 && value<=1));
  }
});

test('dipper and phoebe feet touch a level stone crown in world space', () => {
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
  const birds=['white-capped-dipper','black-phoebe'].map(id=>createBird(id));
  for (let seed=0; seed<8; seed++) {
    const {mesh,perch}=createStreamRock(seed);
    mesh.position.set(-234.5,3201.78,110.1);
    mesh.rotation.y=seed*.81;
    const anchor=mesh.localToWorld(perch);
    const height=(x,z)=>{
      ray.ray.origin.set(x,anchor.y+1,z);
      return ray.intersectObject(mesh)[0].point.y;
    };
    for (let i=0;i<32;i++) {
      const a=Math.PI*i/16;
      const y=height(anchor.x+.045*Math.cos(a),anchor.z+.045*Math.sin(a));
      assert.ok(Math.abs(y-anchor.y)<1e-5);
    }
    for (const bird of birds) {
      bird.group.position.copy(anchor);
      bird.group.rotation.y=seed*1.4;
      bird.apply({...neutralPose(),bodyPitch:bird.profile.stance});
      bird.group.updateMatrixWorld(true);
      const legs=bird.group.children.filter(part=>part.name==='Leg');
      assert.equal(legs.length,2);
      for (const leg of legs) {
        const bounds=new Box3().setFromObject(leg,true);
        const {x,z}=bounds.getCenter(new Vector3());
        assert.ok(Math.abs(height(x,z)-bounds.min.y)<.001);
      }
    }
  }
});

test('seeds share a bounded pool, perches stay independent and teardown is repeatable', () => {
  const originals=Array.from({length:8},(_,seed)=>createStreamRock(seed));
  const geometries=new Set(originals.map(({mesh})=>mesh.geometry));
  assert.equal(geometries.size,8);
  for (let seed=8;seed<128;seed++) {
    const {mesh,perch}=createStreamRock(seed);
    assert.ok(geometries.has(mesh.geometry));
    assert.equal(mesh.material,originals[0].mesh.material);
    const original=originals[seed%8];
    assert.notEqual(mesh,original.mesh);
    assert.notEqual(perch,original.perch);
    assert.ok(original.perch.equals(perch));
  }
  let released=0;
  for (const asset of [...geometries, originals[0].mesh.material]) {
    asset.addEventListener('dispose',()=>released++);
  }
  disposeStreamRockAssets();
  disposeStreamRockAssets();
  assert.equal(released,9);
  for (let seed=7;seed>=0;seed--) {
    const {mesh,perch}=createStreamRock(seed);
    const original=originals[seed];
    assert.notEqual(mesh.geometry,original.mesh.geometry);
    assert.notEqual(mesh.material,original.mesh.material);
    assert.ok(perch.equals(original.perch));
    for (const name of ['position','color']) {
      assert.deepEqual(mesh.geometry.attributes[name].array,original.mesh.geometry.attributes[name].array);
    }
  }
  disposeStreamRockAssets();
});
