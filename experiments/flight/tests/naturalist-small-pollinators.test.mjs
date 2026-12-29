import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../vendor/three.module.js';
import {flowerVisitor} from '../js/flower-visitors.js';
import {montaneNectar} from '../js/montane/plants.js';
import {loadPlantGeometry} from '../js/plant-geometry.js';

const root=new URL('../data/flora/optical/',import.meta.url);
const up=new T.Vector3(0,1,0);
function bellVisit(variant,start=0,reduced=false){
  const site={form:{id:'vallea',variant},x:2,y:1,z:-7,turn:.458+variant*3.41,scale:.86+.23*variant};
  const scene=new T.Group(),eye=new T.Vector3(2,2,-6);
  const host=montaneNectar('vallea',variant,true).slice(start,start+3);
  const worldPoint=p=>p.clone().applyAxisAngle(up,site.turn).multiplyScalar(site.scale).add(site);
  const localPoint=p=>p.clone().sub(site).divideScalar(site.scale).applyAxisAngle(up,-site.turn);
  const memory={nectar:[1,1,1],pollen:[0,0,0],visits:0,transfers:0};
  const world={
    plantCuts:{cutAt:()=>false},habitats:{site:()=>memory},
    nearbyBoulders:()=>[],sampleWater:()=>false,sampleBase:()=>0,baseElevation:3200,
    wildFlora:{flowers:()=>host.map(({mouth})=>worldPoint(mouth)),flowerNear:()=>site},
  };
  const visit=flowerVisitor(scene,world);
  return {memory,visit,step(dt){
    visit.frame(eye,dt,{enabled:true,reduced,focus:site});
    const model=scene.children[0].children[0],body=model.children[0].children[0],probe=body.children[0];
    const end=probe.geometry.attributes.position.count-1;
    const feet=[],legs=body.geometry.morphAttributes.position[2];
    function centre(mesh,index){
      const p=new T.Vector3(),q=new T.Vector3();
      for(let i=index-4;i<=index;i++)p.add(mesh.getVertexPosition(i,q));
      return localPoint(mesh.localToWorld(p.multiplyScalar(.2)));
    }
    for(let i=0;i<legs.count;i++){
      if(legs.getX(i)!==0&&(i===legs.count-1||legs.getX(i+1)===0))feet.push(centre(body,i));
    }
    return {feet,body,model,probe,tip:centre(probe,end),bell:host[visit.target]};
  }};
}

test('each hanging bell gives six claws support on five separate anther caps',async t=>{
  let worst=0,poses=0;
  for(const variant of [0,1]){
    const data=readFileSync(new URL('vallea-'+variant+'.glb',root));
    const geometry=await loadPlantGeometry('data:application/octet-stream;base64,'+data.toString('base64'));
    const vertex=geometry.attributes.position,index=geometry.index;
    const count=montaneNectar('vallea',variant).length;
    const windows=Array.from({length:Math.ceil(count/3)},(_,i)=>Math.min(i*3,count-3));
    const examined=new Set();
    for(const start of windows){
      const {step,visit,memory}=bellVisit(variant,start,!!variant);
      const reached=new Set();
      for(let f=0;f<(variant?460:300);f++){
        const {feet,tip,bell,probe}=step(.05);
        if(visit.action!=='sip'||probe.morphTargetInfluences[0]<1||reached.has(visit.target))continue;
        reached.add(visit.target);
        if(examined.has(start+visit.target))continue;
        examined.add(start+visit.target);
        assert.equal(feet.length,6);
        assert.ok(tip.distanceTo(bell.mouth)<2e-6);
        const used=new Set(),tri=new T.Triangle(),q=new T.Vector3();
        const caps=[];
        for(let j=0;j<index.count;j+=3){
          tri.a.fromBufferAttribute(vertex,index.getX(j));
          if(tri.a.distanceToSquared(bell.mouth)>.000144)continue;
          tri.b.fromBufferAttribute(vertex,index.getX(j+1));
          tri.c.fromBufferAttribute(vertex,index.getX(j+2));
          if(bell.anthers.some(p=>tri.getMidpoint(q).distanceTo(p)<1e-6))caps.push(tri.clone());
        }
        assert.equal(caps.length,5);
        for(const foot of feet){
          const distances=caps.map(face=>face.closestPointToPoint(foot,q).distanceTo(foot));
          const d=Math.min(...distances);
          used.add(distances.indexOf(d));
          worst=Math.max(worst,d);
          poses++;
        }
        assert.equal(used.size,5);
        assert.ok(feet[0].distanceTo(feet[3])>.0011);
      }
      assert.equal(reached.size,3);
      assert.equal(memory.transfers,2);
    }
    assert.equal(examined.size,count);
    geometry.dispose();
  }
  t.diagnostic(poses+' contacts, maximum '+(worst*1000).toFixed(5)+' mm to anther surface');
  assert.ok(worst<.00001);
});

test('the tube does not shorten or fold through itself while the feet settle and release',async t=>{
  const {makeButterflies}=await import('../js/butterflies.js');
  const [rig]=makeButterflies(1);
  const body=rig.group.children[0].children[0],probe=body.children[0];
  const q=new T.Vector3(),tip=new T.Vector3();
  for(const bell of [false,true]){
    let low=Infinity,high=0,small=1;
    for(let i=0;i<=(bell?50:40);i++){
      const depth=bell?Math.max(0,(i-40)*.419):undefined;
      rig.fold(.54,0,true,Math.min(1,i/40),0,1,0,0,0,{depth});
      let last,length=0;
      const path=[];
      for(let j=0;j<probe.geometry.attributes.position.count;j+=5){
        tip.set(0,0,0);
        for(let n=0;n<5;n++)tip.add(probe.getVertexPosition(j+n,q));
        tip.multiplyScalar(.2);
        if(last){
          const d=last.distanceTo(tip);
          length+=d;
          small=Math.min(small,d);
        }
        for(let k=0;k<path.length-3;k++)assert.ok(path[k].distanceTo(tip)>.62);
        last=tip.clone();path.push(last);
      }
      low=Math.min(low,length);high=Math.max(high,length);
    }
    t.diagnostic('tube length '+low.toFixed(2)+'–'+high.toFixed(2)+' mm, shortest section '+small.toFixed(3)+' mm');
    assert.ok(high-low<.0001&&small>.5);
  }
});

test('the toes brace first, take the load through the sip and release after recoiling',()=>{
  for(const hz of [20,60])for(const reduced of [false,true]){
    const {step}=bellVisit(0,3,reduced);
    const phases=[],depths=[];
    let prior;
    const n=Math.round(hz*5.05/(reduced?.64:1));
    for(let i=0;i<n;i++){
      const {body,model,probe,tip,bell}=step(1/hz);
      const brace=body.morphTargetInfluences[2],extend=probe.morphTargetInfluences[0];
      const phase=brace===0?'clear':brace<1?'gripping':extend===0?'braced':extend<1?'probing':'feeding';
      if(phase!==phases.at(-1))phases.push(phase);
      if(extend>0)assert.equal(brace,1);
      if(extend===1)depths.push(tip.y-bell.mouth.y);
      if(prior&&brace===1)assert.ok(model.position.distanceTo(prior)<1e-8);
      prior=brace===1?model.position.clone():null;
    }
    assert.ok(Math.abs(depths[0])<1e-6&&Math.abs(depths.at(-1))<1e-6);
    assert.ok(Math.max(...depths)>.002&&Math.max(...depths)<.0022);
    assert.deepEqual(phases,['clear','gripping','braced','probing','feeding','probing','braced','gripping','clear']);
  }
});

test('wind yields gradually on the free host and never steals the observed specimen',async()=>{
  const {createWildFlora}=await import('../js/wild-flora.js');
  const scene=new T.Group(),wind={value:0,gain:{value:1}};
  const flora=createWildFlora({parent:scene,wind,software:false});
  const a=new T.Vector3(5,2,1),b=new T.Vector3(2,4,-8);
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <alphatest_fragment>'};
  flora.materials[0].onBeforeCompile(shader);
  const contact=shader.uniforms.uBrace.value;
  assert.equal(contact.z,0);
  flora.focus(a);
  for(let i=0;i<10;i++){
    const start=contact.z;
    flora.gripVisitor(a,.05);
    assert.ok(contact.z-start<=.15);
  }
  assert.ok(contact.z>.999);
  flora.focus(null);
  assert.ok(contact.z>.999);
  assert.equal(shader.uniforms.uBloom.value.w,-1);
  flora.focus(a);
  for(let i=0;i<7;i++)flora.gripVisitor(b,.05);
  assert.ok(contact.z<.35&&contact.x===a.x);
  for(let i=0;i<20;i++)flora.gripVisitor(b,.05);
  assert.ok(contact.z>.999&&contact.x===b.x);
  assert.equal(flora.studiedFlower,a);
  assert.deepEqual(shader.uniforms.uBloom.value.toArray(),[a.x,a.y,a.z,0]);
  for(let i=0;i<12;i++)flora.gripVisitor(null,.05);
  assert.equal(contact.z,0);
  flora.dispose();
});
