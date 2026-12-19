import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../vendor/three.module.js';
import {sample,letters} from '../js/close-up/watch.mjs';
import {loadSpike,clearBill,routeFor} from '../js/close-up/puya.js';
import {createBird} from '../js/birds.js';
import {fitVisitor} from '../js/close-up/cajas-visitor.mjs';
import {listeningOrder,envelope} from '../js/close-up/chorus.js';
import {workshopSettings} from '../js/close-up/encounters.js';
import {challengeState,observe,snapshot} from '../js/naturalist.js';

test('both exported plants allow a clear contact on every visit and reject an obstruction',async t=>{
  t.mock.method(globalThis,'fetch',async path=>new Response(readFileSync(path)));
  for(const seed of [2611,7319]){
    const {spec,geometry,route}=await loadSpike(seed);
    const plant=new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide})), stalk=new T.Group();
    stalk.add(plant);
    plant.rotation.y=spec.rotation;
    const bird=fitVisitor(createBird('metaltail'));
    const camera=new T.OrthographicCamera(-1,1,2,0,.05,6);
    assert.equal(route.length,5);
    for(const round of route){
      const i=round.target;
      const [yaw,pitch]=spec.sites[i].close;
      const state=sample(spec,round,234);
      bird.pose(state);
      bird.root.updateMatrixWorld();
      stalk.rotation.z=state.bend;
      stalk.updateMatrixWorld();
      const rad=state.focus*Math.PI/180;
      camera.rotation.set(-pitch*rad,yaw*rad,0,'YXZ');
      const pivot=new T.Vector3(...state.mouths[i]);
      camera.position.set(0,0,3).sub(pivot).applyQuaternion(camera.quaternion).add(pivot);
      camera.updateMatrixWorld();
      assert.ok(clearBill(bird,plant,camera,state),seed+' visit '+round.index);
      const block=new T.Mesh(new T.BoxGeometry(.1,.1,.1));
      block.position.copy(pivot).addScaledVector(camera.getWorldDirection(new T.Vector3()),-.2);
      block.updateMatrixWorld();
      assert.equal(clearBill(bird,block,camera,state),false);
    }
    if(seed===2611){
      const sequence=r=>r.map(v=>letters[v.target]).join('');
      assert.equal(sequence(route),'CABCB');
      assert.equal(sequence(routeFor(spec,48)),'CACBC');
      assert.equal(sequence(routeFor(spec)),'CABCB');
    }
  }
});
test('a listening round presents each species twice and separates consecutive callers',()=>{
  for(let i=0;i<100;i++){
    const order=listeningOrder();
    assert.deepEqual(order.slice(0,3).sort(),[0,1,2]);
    assert.deepEqual(order.slice(3).sort(),[0,1,2]);
    assert.notEqual(order[2],order[3]);
  }
  assert.deepEqual(envelope([0,0,1,-1],2),[0,1]);
  assert.deepEqual(envelope([0,0,0,0],2),[0,0]);
});
test('workshop handoffs accept only bounded choices for the requested encounter',()=>{
  const parse=(id,query)=>workshopSettings(id,new URLSearchParams(query));
  assert.deepEqual(parse('puya','watch=puya&seed=2611&refill=48'),{seed:2611,refill:48});
  assert.equal(parse('puya','watch=puya&seed=15&refill=48'),null);
  assert.equal(parse('puya','watch=puya&seed=2611&refill=101'),null);
  assert.deepEqual(parse('dragonfly','watch=dragonfly&wind=-60&course=1&launch=2.25'),{wind:-60,course:1,launch:2.25});
  assert.equal(parse('dragonfly','watch=dragonfly&wind=125&launch=2.25'),null);
  assert.equal(parse('dragonfly','watch=dragonfly&wind=-60&launch=NaN'),null);
});
test('the four new badges require their own evidence and survive reloading',()=>{
  const s=challengeState();
  const photo={kind:'photo',ids:['metaltail','plant:puya-clava-herculis']};
  for(const event of [photo,{kind:'puya',paired:false},{kind:'dragonfly',courses:2},{kind:'frogs',score:5}])
    assert.deepEqual(observe(s,event),[]);
  for(const [event,id] of [[{...photo,field:true},'portrait'],[{kind:'puya',paired:true},'pair'],
    [{kind:'dragonfly',courses:3},'patrol'],[{kind:'frogs',score:6},'chorus']]){
    assert.deepEqual(observe(s,event),[id]);
    assert.deepEqual(observe(s,event),[]);
  }
  assert.deepEqual([...challengeState(snapshot(s)).earned],['portrait','pair','patrol','chorus']);
});
