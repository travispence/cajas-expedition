import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Vector3} from '../vendor/three.module.js';
import {createVisual,sharedAssetCount} from '../js/fauna/visuals.js';

const base=new URL('../data/fauna/',import.meta.url);
const {llama}=JSON.parse(await readFile(new URL('models.json',base)));
const config=llama.providers[llama.default];

function installLocalAssets(t){
  // Use the real paired glTF + bin bytes, without a server or a fetch
  // outside the two fixture files.
  if(!globalThis.ProgressEvent){
    globalThis.ProgressEvent=class {};
    t.after(()=>{delete globalThis.ProgressEvent;});
  }
  t.mock.method(globalThis,'fetch',async request=>{
    const url=new URL(request.url??request);
    assert.ok(['models/Llama.gltf','models/Llama.bin'].some(file=>url.href===new URL(file,base).href));
    return new Response(await readFile(url));
  });
}

test('the local Quaternius llama keeps its mouth attachment, supports a slope and releases the shared rig',async t=>{
  installLocalAssets(t);
  let grade=0;
  const ground=(x,z)=>grade*(.6*x-z);
  const create=seed=>createVisual(config,{base,seed,ground});
  const a=create(2),b=create(21);
  await Promise.all([a.ready,b.ready]);
  assert.equal(sharedAssetCount(),1);
  assert.equal(a.capabilities.graze,'fallback');
  assert.equal(a.capabilities.walk,'native');
  assert.equal(a.model.visible,false);
  const torso=m=>m.object.getObjectByName('Llama neck and torso');
  const legs=a.object.getObjectByName('Llama legs');
  const face=a.object.getObjectByName('Llama face');
  const attrs=m=>torso(m).geometry.attributes;
  assert.notDeepEqual(attrs(a).color.array,attrs(b).color.array);
  const held=attrs(a).aBind.array.slice(),begin=attrs(a).position.array.slice();
  const mouth=new Vector3(),tip=new Vector3();
  function step(){
    a.update(1/60);a.object.updateMatrixWorld(true);
    a.attachment('mouth',mouth);
    tip.set(33,0,0).applyMatrix4(face.matrixWorld);
    assert.ok(tip.distanceTo(mouth)<.008);
    return mouth.y;
  }
  step();
  assert.ok(mouth.y>1.35);
  a.act('graze');
  for(let i=0;i<100;i++)step();
  assert.ok(mouth.y>.035&&mouth.y<.14,'grazing '+mouth.y);
  assert.notDeepEqual(attrs(a).position.array,begin);
  assert.deepEqual(attrs(a).aBind.array,held);
  a.act('alert');
  assert.ok(step()<.18,'no head snap');
  for(let i=0;i<70;i++)step();
  assert.ok(mouth.y>1.45);
  grade=.12;
  a.setTransform(0,0,0,0,.09);
  for(let i=0;i<30;i++)step();
  const feet=[Infinity,Infinity,Infinity,Infinity],pt=new Vector3();
  const positions=legs.geometry.attributes.position;
  for(let j=0;j<positions.count;j++){
    pt.fromBufferAttribute(positions,j).applyMatrix4(legs.matrixWorld);
    const index=2*(pt.x>0)+(pt.z>0);
    feet[index]=Math.min(feet[index],pt.y-ground(pt.x,pt.z));
  }
  assert.ok(feet.every(y=>Math.abs(y)<.008),'clearances '+feet.join(' '));
  const standing=positions.array.slice();
  a.stopAction();a.setGait(.57);
  for(let i=0;i<45;i++)step();
  assert.notDeepEqual(positions.array,standing);
  let freed=0;
  for(const o of [legs,torso(a),face]){
    o.geometry.addEventListener('dispose',()=>freed++);
    o.material.addEventListener('dispose',()=>freed++);
  }
  a.dispose();
  assert.equal(freed,6);
  assert.equal(sharedAssetCount(),1);
  b.update(1/60);b.dispose();
  assert.equal(sharedAssetCount(),0);
});

test('a llama travels over uneven ground, brakes on its feet and braces to graze',async t=>{
  installLocalAssets(t);
  const ground=(x,z)=>.087*x-.135*z+.021*Math.sin(z*5+x*3);
  const a=createVisual(config,{base,seed:21,ground});
  await a.ready;
  t.after(()=>a.dispose());
  const legs=a.object.getObjectByName('Llama legs');
  const p=legs.geometry.attributes.position,span=p.count/4;
  const skin=a.object.getObjectByName('Llama face').geometry.attributes;
  const site=new Vector3(),lip=new Vector3(),lastLip=new Vector3();
  const seen=[0,0,0,0],high=[false,false,false,false];
  const dt=1/60;
  let z=0,last,drifts=[],maxSpeed=0,lipSpeed=0,chew,closing=0;
  for(let i=0;i<422;i++){
    const t=i*dt,speed=Math.max(0,Math.min(1,t*1.8,(3.8-t)*1.65));
    z-=speed*dt;
    const pitch=Math.atan2(ground(0,z-.65)-ground(0,z+.65),1.3);
    const roll=.6*Math.atan2(ground(-.4,z)-ground(.4,z),.8);
    a.act(t<3.6?'idle':t<5.85?'graze':'alert');
    a.setTransform(0,ground(0,z),z,0,pitch,roll);
    a.setGait(speed);a.update(dt);a.object.updateMatrixWorld(true);
    const [lf,rf,lh,rh]=a.feet([]),feet=[lf,lh,rf,rh];
    let grounded=0;
    for(let j=0;j<4;j++){
      let lowest=Infinity;
      for(let v=j*span;v<(j+1)*span;v++){
        site.fromBufferAttribute(p,v).applyMatrix4(legs.matrixWorld);
        lowest=Math.min(lowest,site.y-ground(site.x,site.z));
      }
      const point=feet[j],mark=point.y-ground(point.x,point.z);
      assert.ok(lowest>-.008&&Math.abs(mark-lowest)<.041,'digit height '+lowest+' vs '+mark);
      if(lowest<.006)grounded++;
      if(last){
        const diff=last[j].distanceTo(point);
        maxSpeed=Math.max(maxSpeed,diff/dt);
        const prior=last[j].y-ground(last[j].x,last[j].z);
        if(t>.7&&t<3.1&&lowest<.005&&prior<.005)drifts.push(diff);
      }
      if(t<3.22){
        const swing=lowest>.023;
        if(swing&&!high[j])seen[j]++;
        high[j]=swing;
      }
    }
    assert.ok(grounded>=2,'supports '+grounded+' at '+t);
    a.attachment('mouth',lip);
    if(i)lipSpeed=Math.max(lipSpeed,lastLip.distanceTo(lip)/dt);
    if(t>4.92&&t<5.83){
      assert.ok(lip.y-ground(lip.x,lip.z)>.02&&lip.y-ground(lip.x,lip.z)<.115);
      assert.ok(lip.z<z-.86,'forward reach '+lip.z+' from '+z);
      assert.ok(Math.abs(lf.z-rf.z)>.14,'staggered front pads');
      chew??=skin.position.array.slice();
      for(let v=0;v<chew.length;v++)closing=Math.max(closing,Math.abs(chew[v]-skin.position.array[v]));
    }
    lastLip.copy(lip);last=feet;
  }
  assert.ok(seen.every(n=>n>=2),'swings '+seen);
  assert.ok(drifts.length>200);
  assert.ok(drifts.sort((a,b)=>a-b)[Math.floor(.95*drifts.length)]<.002);
  assert.ok(maxSpeed<6.4&&lipSpeed<6.4,'peak speeds '+maxSpeed+' / '+lipSpeed);
  assert.ok(closing>.45,'chewing movement in cm '+closing);
  assert.ok(lip.y-ground(lip.x,lip.z)>1.4);
});

test('each side of the travelling llama steps hind first and the slow walk carries weight',async t=>{
  installLocalAssets(t);
  const m=createVisual(config,{base,seed:28,ground:()=>0});
  await m.ready;t.after(()=>m.dispose());
  const contact=[[],[],[],[]];
  let z=0,last=null;
  const speed=1.13,dt=1/60;
  for(let i=0;i<300;i++){
    z-=speed*dt;
    m.setTransform(0,0,z,0);m.setGait(speed);m.update(dt);
    const foot=m.feet([]);
    if(i>60)for(let j=0;j<4;j++){
      if(last[j].y>.003&&foot[j].y<=.003)contact[j].push(i*dt);
    }
    last=foot;
  }
  for(let j=0;j<2;j++){
    const front=contact[j],hind=contact[j+2];
    assert.ok(front.length>=3&&hind.length>=3,'no held step');
    for(let k=1;k<hind.length;k++){
      const a=hind[k-1],period=hind[k]-a;
      assert.ok(period*speed>1.1&&period*speed<1.26,'metres per stride '+period*speed);
      const lag=(front.find(time=>time>a)-a)/period;
      assert.ok(lag>.05&&lag<.15,'ipsilateral lag '+lag);
    }
  }
  const pelvis=[],centre=new Vector3();
  for(let i=0;i<180;i++){
    z-=.37*dt;m.setTransform(0,0,z,0);m.setGait(.37);m.update(dt);
    if(i>36)pelvis.push(m.bones.Hips.getWorldPosition(centre).x);
  }
  const shift=Math.max(...pelvis)-Math.min(...pelvis);
  assert.ok(shift>.04&&shift<.095,'lateral transfer '+shift);
});

test('the outside pad shortens its step through a tight bend',async t=>{
  installLocalAssets(t);
  const m=createVisual(config,{base,seed:1,ground:()=>0});
  await m.ready;t.after(()=>m.dispose());
  const dt=1/60,speed=.67,marks=[];
  let x=0,z=0,last=[];
  for(let frame=0;frame<166;frame++){
    const yaw=frame*dt*2; // Cajas' maximum turn rate for a llama.
    x+=Math.sin(yaw)*dt*speed;
    z-=Math.cos(yaw)*dt*speed;
    m.setTransform(x,0,z,yaw);m.setGait(speed);m.update(dt);
    const feet=m.feet([]);
    if(frame>30){
      let supports=0;
      for(let j=0;j<feet.length;j++){
        if(feet[j].y>.003)continue;
        supports++;
        if(last[j].y<.003)marks.push(feet[j].distanceTo(last[j]));
      }
      assert.ok(supports>=2);
    }
    last=feet;
  }
  assert.ok(marks.length>215);
  const p95=marks.sort((a,b)=>a-b)[Math.floor(.95*marks.length)];
  assert.ok(p95<.002,'pad drift through bend '+p95);
});
