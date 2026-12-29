import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../vendor/three.module.js';
import {inspectionURL,loadInspection} from '../js/optical-plants.js';
import {clearBill,loadSpike} from '../js/close-up/puya.js';
import {sample} from '../js/close-up/watch.mjs';
import {createBird} from '../js/birds.js';
import {fitVisitor} from '../js/close-up/cajas-visitor.mjs';

function transport(t,offline=false){
  t.mock.method(globalThis,'fetch',async file=>{
    const url=new URL(file);
    if(offline&&file.href.includes('estrellascocha-'))return new Response(null,{status:404});
    return new Response(await readFile(url));
  });
}
test('both rosettes and both field spikes have complete indexed tissues',async t=>{
  transport(t);
  for(const [variant,seed] of [2611,7319].entries()){
    const rosette=await loadInspection(inspectionURL('puya-clava-herculis',variant));
    const spike=await loadSpike(seed);
    assert.equal(spike.optical,true);
    for(const g of [rosette,spike.geometry]){
      const {position,puyaSurface,normal,color}=g.attributes;
      assert.equal(puyaSurface.count,position.count);
      assert.equal(normal.count,position.count);
      assert.equal(color.count,position.count);
      assert.ok(normal.array.every(Number.isFinite));
      assert.ok(position.array.every(Number.isFinite));
      assert.ok(g.index.array.every(i=>i<position.count));
      const parts=new Set();
      for(let i=0;i<g.index.count;i+=3){
        const a=puyaSurface.getZ(g.index.getX(i));
        parts.add(a);
        assert.equal(a,puyaSurface.getZ(g.index.getX(i+1)));
        assert.equal(a,puyaSurface.getZ(g.index.getX(i+2)));
      }
      assert.ok(parts.has(1)&&parts.has(2)&&parts.has(3)&&parts.has(4));
      assert.ok(g.boundingBox.min.y<.01&&g.boundingBox.max.y>1.34);
    }
  }
  assert.equal(inspectionURL('puya-clava-herculis',2),null);
});

test('optical spikes keep all six moving targets and the line of sight over the feeding hold',async t=>{
  transport(t);
  const lens=new T.OrthographicCamera(-1,1,2,0,.05,6);
  const bird=fitVisitor(createBird('metaltail'));
  for(const seed of [2611,7319]){
    const coarse=await loadSpike(seed,undefined,false);
    const {geometry,route,spec}=await loadSpike(seed);
    assert.deepEqual(route,coarse.route);
    const flower=new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));
    const stalk=new T.Group();
    stalk.add(flower);
    flower.rotation.y=spec.rotation;
    for(const [i,site] of spec.sites.entries()){
      assert.deepEqual(site.mouth,coarse.spec.sites[i].mouth);
      assert.deepEqual(site.outward,coarse.spec.sites[i].outward);
      const event=route.find(r=>r.target===i);
      const [yaw,pitch]=site.close;
      const rad=Math.PI/180;
      lens.rotation.set(-pitch*rad,yaw*rad,0,'YXZ');
      for(const frame of [221,234,249,260]){
        const shot=sample(spec,event,frame);
        const pivot=new T.Vector3(...shot.mouths[i]);
        lens.position.set(0,0,3).sub(pivot).applyQuaternion(lens.quaternion).add(pivot);
        lens.updateMatrixWorld();
        stalk.rotation.z=shot.bend;
        stalk.updateMatrixWorld();
        bird.pose(shot);
        bird.root.updateMatrixWorld();
        assert.equal(shot.contact,i);
        assert.ok(clearBill(bird,flower,lens,shot),seed+' bract '+site.bract+' frame '+frame);
      }
    }
  }
});
test('an unavailable inspection file leaves a playable compact Puya',async t=>{
  transport(t,true);
  for(const seed of [2611,7319]){
    const result=await loadSpike(seed);
    assert.equal(result.optical,false);
    assert.deepEqual(result.spec,(await loadSpike(seed,null,false)).spec);
  }
});
