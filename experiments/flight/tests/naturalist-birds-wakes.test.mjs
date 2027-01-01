import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import {createWildlife} from '../js/wildlife.js';
import {world,POND} from '../js/bird-valley.js';
import {birdWakes,reflectionLight} from '../js/avifauna/wakes.js';

function pond(t,id,reducedMotion=false){
  const scene=new T.Scene(),lake=new T.Group();
  const texture=new T.Texture();
  let disposed=false;
  texture.addEventListener('dispose',()=>{disposed=true});
  lake.material={uniforms:{uWaves:{value:texture},uTime:{value:0},uMilfoilRow:{value:-1}}};
  const habitat={...world,waterGroup:{children:[lake]}};
  const life=createWildlife(scene,habitat,{autoPopulate:false,condors:false});
  const [b]=life.spawnGroup(id,POND.x,POND.z,{rng:()=>.6,spots:[POND],r:5,cell:{props:[],birds:[]}});
  life.pin(b);life.setCalm(true);
  const sheet=life.group.getObjectByName('Bird water contact');
  assert.ok(sheet);
  assert.equal(sheet.material.uniforms.uWaves.value,texture);
  t.after(()=>{
    life.dispose();
    assert.ok(!sheet.parent);
    assert.ok(!disposed,'surface owns shared waves');
  });
  let time=0;
  const observer={x:POND.x-8,y:2,z:POND.z+1};
  function step(n=1,dt=1/60){
    for(let i=0;i<n;i++)life.update(dt,time+=dt,{observer,reducedMotion,atmosphere:'daylight'});
  }
  step(18);
  const geo=sheet.geometry,a=geo.attributes;
  function live(){
    assert.ok(Object.values(a).every(m=>m.array.every(Number.isFinite)));
    const records=[];
    for(let k=0;k<geo.instanceCount;k++){
      const v=new T.Vector3().fromBufferAttribute(a.site,k).add(sheet.position);
      records.push({p:v,pulse:a.stroke.getW(k)<0});
    }
    return records;
  }
  return {b,sheet,a,life,step,observer,live};
}

test('a wing rowing at the surface keeps its reflection, hull and spray on the same contact sheet',t=>{
  const {b}=pond(t,'yellow-billed-pintail');
  const group=new T.Group(),lake={material:{uniforms:{uWaves:{},uMilfoilRow:{}}}};
  const wakes=birdWakes({waterGroup:{children:[lake]}},group,false);
  t.after(()=>wakes.dispose());
  const sheet=group.children[0],geo=sheet.geometry,a=geo.attributes;
  const eye=new T.Vector3(b.x,2,b.z+42);
  b.home.illincocha='pintail';
  b.aux.crossing={};
  Object.assign(b.pose,{fold:.37,bodyPitch:.14,bodyRoll:-.08,sweep:.5,dihedral:.32});
  b.model.apply(b.pose);
  b.model.group.position.set(b.x,b.y,b.z);
  b.model.group.rotation.y=-b.heading;
  b.model.group.updateMatrixWorld(true);
  wakes.update([b],eye,0,false);
  assert.equal(Object.values(a).filter(q=>q.isInstancedBufferAttribute).length,12);
  assert.ok(a.hull.getX(0)>0 && a.stroke.getW(0)>0 && a.stroke.getW(0)<=.5);
  const left=new T.Vector3(a.axis.getZ(0),a.axis.getW(0),a.gorge.getW(0));
  const right=new T.Vector3().fromBufferAttribute(a.gorge,0);
  for(const [side,slot] of [['Left',left],['Right',right]]){
    const wing=b.model.group.getObjectByName(side+' wing').getObjectByName('Outer wing');
    const point=new T.Vector3(),sample=slot.clone()
      .multiplyScalar(b.sp.length).applyQuaternion(b.model.group.quaternion)
      .add(new T.Vector3(b.x,b.wy,b.z));
    let error=Infinity;
    for(let i=0;i<wing.geometry.attributes.position.count;i++){
      wing.getVertexPosition(i,point).applyMatrix4(wing.matrixWorld);
      error=Math.min(error,point.distanceTo(sample));
    }
    assert.ok(error<.00001,side+' reflection detached by '+error);
  }
  wakes.spray(b,true,.96);
  wakes.update([b],eye,1/60,false);
  assert.equal(geo.instanceCount,21);
  let outer=0;
  for(let i=1;i<21;i++){
    const v=new T.Vector3().fromBufferAttribute(a.site,i).add(sheet.position);
    if(Math.hypot(v.x-b.x,v.z-b.z)>.24)outer++;
  }
  assert.equal(outer,8);
  b.aux={};
  wakes.update([b],eye,1/60,false);
  assert.equal(a.stroke.getW(0),0);
});

test('a crossing reflects both articulated wings and sheds two finite fans without another draw',t=>{
  const {b}=pond(t,'yellow-billed-pintail');
  const group=new T.Group(),lake={material:{uniforms:{uWaves:{value:{}},uMilfoilRow:{value:0}}}};
  const wakes=birdWakes({waterGroup:{children:[lake]}},group,false);
  const mesh=group.children[0],geo=mesh.geometry,a=geo.attributes;
  t.after(()=>wakes.dispose());
  const eye=new T.Vector3(b.x,2,b.z+37);
  b.home.illincocha='pintail';b.path={crossing:true};
  b.mode='air';b.y=b.wy+1;
  function pose(angle){
    b.model.apply({...b.pose,fold:0,flapAmp:1,wingPhase:angle});
    wakes.update([b],eye,1/60,false);
    assert.equal(a.stroke.getW(0),1);
    assert.ok(a.hull.getX(0)<0&&a.gorge.getX(0)>0);
    return [a.hull.getY(0),a.gorge.getY(0)];
  }
  const up=pose(0),down=pose(Math.PI);
  assert.ok(Math.abs(up[0]-down[0])>.11&&Math.abs(up[1]-down[1])>.11);
  b.y=b.wy;b.mode='water';b.path=null;
  wakes.spray(b,true,.98);
  wakes.update([b],eye,.1,false);
  assert.equal(group.children.length,1);
  assert.equal(geo.instanceCount,21);
  for(let i=1;i<geo.instanceCount;i++){
    assert.equal(a.stroke.getW(i),-3);
    const y=a.site.getY(i)+mesh.position.y-b.wy;
    assert.ok(y>0&&y<.3);
  }
  wakes.spray(b,false,.82);
  wakes.spray(b,false,1);
  wakes.update([b],eye,.04,false);
  assert.equal(geo.instanceCount,49);
  for(let i=0;i<30;i++)wakes.update([b],eye,.02,false);
  assert.equal(geo.instanceCount,1);
  wakes.spray(b,true,1);
  wakes.update([b],eye,.01,true);
  assert.equal(geo.instanceCount,1);
  wakes.clear();
  assert.equal(geo.instanceCount,0);
});

test('the swimming surface uses a shared near layer and never claims the shutter ray',t=>{
  for(const id of ['grebe','andean-coot','andean-duck','teal','yellow-billed-pintail','gull']){
    const {b,sheet,step,observer,live}=pond(t,id);
    const [body]=live();
    assert.ok(body&&!body.pulse,id);
    assert.ok(Math.abs(body.p.y-b.wy)<.001);
    assert.equal(sheet.material.depthWrite,false);
    const ray=new T.Raycaster(body.p.clone().add(new T.Vector3(0,1,0)),new T.Vector3(0,-1,0));
    assert.equal(ray.intersectObject(sheet).length,0);
    observer.x+=130;step();
    assert.ok(!sheet.visible,'no distant overlay');
  }
  assert.equal(birdWakes(world,new T.Group(),true),undefined);
});

test('the bill and tail tilt into the water, and the reflected pigment dims with the front',t=>{
  const {b,life,a,sheet,step,live}=pond(t,'yellow-billed-pintail');
  assert.equal(sheet.geometry.instanceCount,1);
  assert.ok(a.bill.getY(0)>0);
  assert.ok(a.pigment.getX(0)>a.pigment.getZ(0)*4);
  assert.ok(life.trigger(b,'dabble'));
  step(46);
  live();
  assert.ok(a.bill.getY(0)<0 && a.train.getY(0)>.18);
  assert.ok(Math.abs(a.attitude.getX(0)**2+a.attitude.getY(0)**2-1)<1e-6);
  const day=reflectionLight(new T.Color(0xc4dce3),1);
  const rain=reflectionLight(new T.Color(0x4c6277),.09);
  const night=reflectionLight(new T.Color(0x273451),0);
  assert.ok(day>.91 && day<=1.06 && night<rain && rain<.19);
});

test('the wake at the first dip stays attached to its place on the lake after the bird moves',t=>{
  for(const id of ['grebe','andean-coot','andean-duck','teal','yellow-billed-pintail']){
    const {b,life,step,live}=pond(t,id);
    assert.ok(life.trigger(b,b.sp.dives?'dive':'dabble'));
    let wake;
    for(let n=0;n<24&&!wake;n++){
      step();
      wake=live().find(r=>r.pulse);
    }
    assert.ok(wake&&b.mode==='water',id+' signal while entering');
    assert.ok(Math.abs(wake.p.y-b.wy)<.001);
    step(8);
    assert.ok(live().some(r=>r.pulse&&r.p.distanceTo(wake.p)<1e-5));
  }
});

test('reduced motion preserves contact, hides the trail under water and emits no impulses',t=>{
  const {b,life,step,live}=pond(t,'grebe',true);
  assert.ok(life.trigger(b,'dive'));
  for(let n=0;n<105;n++){
    step();
    assert.ok(!live().some(r=>r.pulse));
    if(b.mode==='under')assert.equal(live().length,0);
  }
  assert.ok(life.trigger(b,'surface'));
  step(40);
  assert.ok(live().some(r=>!r.pulse));
});

test('each stroke leaves partial fronts from opposite feet, simultaneous in a grebe',t=>{
  for(const id of ['grebe','teal','andean-coot']){
    const {b,life,step,a,sheet}=pond(t,id);
    assert.ok(life.trigger(b,'swim'));
    b.target={x:b.x+Math.sin(b.heading)*4,z:b.z-Math.cos(b.heading)*4};
    const kicks=[];
    for(let n=0;n<140;n++){
      step();
      const feet=[];
      for(let i=0;i<sheet.geometry.instanceCount;i++){
        if(a.stroke.getW(i)<-1.5&&a.stroke.getX(i)<.03)feet.push(a.neck.getX(i));
      }
      if(feet.length)kicks.push(feet);
    }
    assert.ok(kicks.length>=2,id);
    for(let i=0;i<kicks.length;i++){
      if(id==='grebe')assert.deepEqual(kicks[i].sort(),[-1,1]);
      else {
        assert.equal(kicks[i].length,1);
        if(i)assert.equal(kicks[i][0],-kicks[i-1][0]);
      }
    }
    assert.ok(life.trigger(b,'rest'));
    step(120);
    assert.equal(sheet.geometry.instanceCount,1);
    assert.ok(a.stroke.getX(0)<.001);
  }
});

test('a burst at landing cannot grow the pool, linger after removal or advance on pause',()=>{
  const group=new T.Group();
  const waterGroup={children:[{material:{uniforms:{uMilfoilRow:{},uWaves:{}}}}]};
  const wakes=birdWakes({waterGroup},group,false);
  const sheet=group.children[0],geo=sheet.geometry;
  const eye={x:20,y:100,z:4};
  for(let i=0;i<50;i++)wakes.disturb(20,98,4+i*.1,.34);
  wakes.update([],eye,1/30,false);
  assert.equal(geo.instanceCount,22);
  const age=geo.attributes.stroke.getX(0);
  wakes.update([],eye,0,false);
  assert.equal(geo.attributes.stroke.getX(0),age);
  for(let i=0;i<90;i++)wakes.update([],eye,1/30,false);
  assert.equal(geo.instanceCount,0);
  wakes.disturb(20,98,4,.34);
  wakes.update([],eye,1/30,false);
  assert.ok(sheet.visible);
  wakes.clear();
  assert.equal(geo.instanceCount,0);
  assert.ok(!sheet.visible);
  wakes.dispose();
});

test('the bill crosses first, the diver rolls over and a third impulse accompanies the crown',t=>{
  for(const id of ['grebe','andean-duck','andean-coot','teal','yellow-billed-pintail']){
    for(const hz of [24,60,120]){
      const {b,life,step,a,sheet}=pond(t,id);
      function fronts(action,duration){
        assert.ok(life.trigger(b,action));
        const times=[];
        for(let i=1;i<=Math.ceil(duration*hz);i++){
          step(1,1/hz);
          for(let k=0;k<sheet.geometry.instanceCount;k++){
            // All the impact fronts live more than 1 and less than 2 s.
            // Their normalized age passes dt on the second update.
            if(a.stroke.getW(k)===-1&&a.stroke.getX(k)<1/hz)times.push(i/hz);
          }
        }
        return times;
      }
      const first=fronts(b.sp.dives?'dive':'dabble',.8);
      const back=b.sp.dives?fronts('surface',.45):[];
      const timing=[id,hz,...first,...back].join(' ');
      if(process.env.WAKE_TIMINGS)t.diagnostic(timing);
      if(!b.sp.dives){
        assert.ok(first.length===1&&first[0]>.20&&first[0]<.35,timing);
        continue;
      }
      assert.ok(first.length===2&&first[1]>first[0]+.09&&first[1]<.4,timing);
      assert.ok(back.length===1&&back[0]>.1&&back[0]<.3,timing);
    }
  }
});

test('a crowded inlet reserves contact for the watched bird and its entry before a foot pulse',t=>{
  const {b}=pond(t,'grebe');
  const group=new T.Group(),waterGroup={children:[{material:{uniforms:{uMilfoilRow:{},uWaves:{}}}}]};
  const wakes=birdWakes({waterGroup},group,false);
  const sheet=group.children[0],geo=sheet.geometry,a=geo.attributes;
  const flock=Array.from({length:19},(_,i)=>({...b,x:b.x+i*.5}));
  const target=flock.at(-1);
  const eye={x:b.x,y:2,z:b.z};
  for(let i=0;i<22;i++)wakes.disturb(b.x,b.wy,b.z,.34,0,.39,1);
  wakes.disturb(target.x,b.wy,b.z,.34);
  wakes.update(flock,eye,.016,false,target);
  assert.equal(geo.instanceCount,34);
  assert.equal(a.site.getX(0)+sheet.position.x,target.x);
  assert.equal(a.stroke.getW(12),-1);
  assert.equal(a.site.getX(12)+sheet.position.x,target.x);
  wakes.dispose();
});
