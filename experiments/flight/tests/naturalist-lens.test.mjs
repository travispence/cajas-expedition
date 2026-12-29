import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {readFileSync} from 'node:fs';
import * as T from '../vendor/three.module.js';
import {frameTissue,lensSettings,pickTissue,stepLens} from '../botanical/focus.js';
import {createWildFlora} from '../js/wild-flora.js';
import {inspectionCache,inspectionURL,loadInspection,opticalIds} from '../js/optical-plants.js';
import {plants} from '../botanical/plants.js';

test('an optical dolly stops outside the foliage and keeps magnifying with buttons or wheel',()=>{
  for(const originalPower of [1,4.1])for(const stepped of [true,false]){
    let zoom=1,prior=1;
    const visited=[];
    for(let i=0;i<26;i++){
      zoom=stepLens(zoom,.8,originalPower,stepped);
      const {distance,lens,magnification}=lensSettings(zoom,originalPower);
      assert.ok(distance>=.4);
      assert.ok(magnification>=prior-1e-7&&magnification<=24.000001);
      assert.equal(magnification,lens/distance);
      if(i<4)assert.equal(distance,zoom);
      prior=magnification;
      visited.push(Math.round(prior*1e3)/1e3);
    }
    if(stepped)for(const power of [6,12,24])assert.ok(visited.includes(power));
    assert.ok(Math.abs(prior-24)<1e-6);
    for(let i=0;i<26;i++){
      zoom=stepLens(zoom,1.25,originalPower,stepped);
      const {magnification}=lensSettings(zoom,originalPower);
      assert.ok(magnification<=prior+1e-7);
      prior=magnification;
    }
    assert.equal(zoom,3.2);
  }
});

test('a hidden blossom loses to a visible one, even after moving and tilting the plant',()=>{
  const camera=new T.PerspectiveCamera(49,1.71,.03,300);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([
     -.12,-.12,0, .12,-.12,0, 0,.12,0,
     .21,-.12,0, .45,-.12,0, .33,.12,0,
     -.21,-.2,.18, .21,-.2,.18, 0,.25,.18
  ],3));
  g.setIndex([0,1,2,3,4,5,6,7,8]);g.userData.studySpans=[[0,3,'flower'],[3,6,'flower']];
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));
  mesh.position.set(9.48,3.12,2.3);
  mesh.rotation.z=.14;
  camera.position.copy(mesh.position);camera.position.z+=1.6;
  camera.updateMatrixWorld();
  const q=mesh.worldToLocal(frameTissue(mesh,camera));
  assert.ok(Math.abs(q.x-.33)<.025&&Math.abs(q.z)<.001);
  const leaf=mesh.worldToLocal(pickTissue(mesh,camera,0,0));
  assert.ok(Math.abs(leaf.z-.18)<1e-5);
  assert.equal(pickTissue(mesh,camera,-.98,-.1),null);
  mesh.position.x+=7;
  assert.equal(frameTissue(mesh,camera),null);
  mesh.geometry.dispose();mesh.material.dispose();
});

test('a visible urn has priority over a berry while the berry remains a manual subject',()=>{
  const camera=new T.PerspectiveCamera(50,1.45,.03,20);
  camera.position.set(0,0,1);
  camera.updateMatrixWorld();
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([
    -.20,-.18,0, .20,-.18,0, 0,.24,0,
     .26,-.06,0, .38,-.06,0, .32,.06,0
  ],3));
  g.setIndex([0,1,2,3,4,5]);g.userData.studySpans=[[0,3,'fruit'],[3,6,'urn']];
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));
  assert.ok(Math.abs(frameTissue(mesh,camera).x-.32)<.015);
  assert.ok(Math.abs(pickTissue(mesh,camera,0,0).x)<1e-6);
  mesh.position.x+=.46;
  assert.ok(Math.abs(frameTissue(mesh,camera).x-.46)<.04);
  g.dispose();mesh.material.dispose();
});


function local(t){
  const image=globalThis.Image;
  globalThis.Image=class {async decode(){}};
  t.after(()=>{if(image)globalThis.Image=image;else delete globalThis.Image;});
  t.mock.method(globalThis,'fetch',async file=>new Response(readFileSync(new URL(file))));
}

test('the flower is present on the first stationary promotion, at the same root before and after a shutter probe',async t=>{
  local(t);
  const camera=new T.PerspectiveCamera(29,1.5,.04,200);
  camera.position.y=.17;
  const flora=createWildFlora({parent:new T.Scene(),ground:()=>0,habitatAt:()=>'open',
    scatter(x,z,r,spacing,put){put(0,-1.1,0,.1,0);},hash:()=>.54});
  t.after(()=>flora.dispose());
  for(let i=0;i<12&&!flora.inspectedPlant;i++){
    flora.update(camera,true,'high');
    await setImmediate();
  }
  const site=flora.inspectedPlant;
  assert.equal(site?.form.id,'orthrosanthus-fan');
  assert.equal(site.mesh.name,'Flower under observation');
  assert.equal(site.instance,0);
  assert.equal(site.mesh.count,1);
  assert.equal(flora.stats().sprites,0);
  const matrix=new T.Matrix4(),read=()=>{site.mesh.getMatrixAt(site.instance,matrix);return matrix.clone();};
  const original=read();
  assert.ok(Math.abs(original.elements[14]+1.1)<.001);
  const [target]=flora.photoTargets(camera),restore=target.hide();
  assert.equal(read().elements[0],0);
  restore();
  assert.ok(read().equals(original));
  flora.update(camera,true,'high');
  assert.ok(read().equals(original));
  for(let i=0;i<300;i++)flora.update(camera,true,'high');
  assert.equal(flora.inspectedPlant,site);
});

test('every optical walk pair declares bounded, ordered surface ranges for its visible flowers',async t=>{
  local(t);
  let checked=0;
  for(const {id} of plants)for(const variant of [0,1]){
    assert.ok(opticalIds.includes(id));
    const g=await loadInspection(inspectionURL(id,variant));
    if(id!=='polylepis-3d'){
      const spans=g.userData.studySpans;
      assert.ok(spans?.length,id+' '+variant);
      let last=0;
      for(const [start,end,label] of spans){
        assert.ok(last<=start&&start<end&&end<=g.index.count,id+' '+variant);
        assert.ok(label&&start%3===0&&end%3===0);
        last=end;
      }
    }
    g.dispose();checked++;
  }
  assert.equal(checked,36);
});

test('asynchronous changes never show the previous specimen or keep an unbounded cache',async()=>{
  const pending=[],freed=[],loaded=[];
  const ids=['chuquiraga-shrub','puya-clava-herculis','eryngium-humile','gynoxys-corymbs'];
  const cache=inspectionCache({limit:2,load:url=>new Promise(done=>{loaded.push(url);pending.push(done);}),
    release:g=>freed.push(g)});
  for(const id of ids)assert.equal(cache.request(id),undefined);
  assert.equal(pending.length,1);
  pending.shift()('cone');await setImmediate();
  assert.equal(cache.request(ids[3]),undefined);
  pending.shift()('tree');await setImmediate();
  assert.equal(cache.request(ids[3]),'tree');
  assert.equal(cache.request(ids[0]),'cone');
  assert.equal(cache.request(ids[2]),undefined);
  pending.shift()('star');await setImmediate();
  assert.deepEqual(freed,['tree']);
  assert.equal(cache.size,2);
  cache.request(ids[1]);cache.dispose();
  pending.shift()('spike');await setImmediate();
  assert.equal(cache.size,0);
  assert.deepEqual(freed,['tree','cone','star','spike']);
  assert.equal(loaded.length,4);
});

