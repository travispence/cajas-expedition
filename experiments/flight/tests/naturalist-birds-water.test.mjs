import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3, Box3 } from '../vendor/three.module.js';
import { createWildlife } from '../js/wildlife.js';
import { world, POND } from '../js/bird-valley.js';
import { neutralPose, createBird } from '../js/birds.js';

const swimmers=['grebe','andean-duck','andean-coot','teal','yellow-billed-pintail','gull'];
const waders=['spotted-sandpiper','bairds-sandpiper','andean-snipe','lapwing','night-heron'];

function setup(t,id,hz=60,reducedMotion=false,habitat=world){
  const life=createWildlife(new Scene(),habitat,{autoPopulate:false,condors:false});
  t.after(()=>life.dispose());
  const x=POND.x,z=waders.includes(id)?14:POND.z;
  const [bird]=life.spawnGroup(id,x,z,{rng:()=>.8,spots:[{x,z}],r:14,cell:{birds:[],props:[]}});
  assert.ok(bird,id);
  life.pin(bird);
  life.setCalm(true);
  const group=bird.model.group;
  const observer={x:x-11,y:2,z:z+2};
  let time=0;
  function step(n=1,dt=1/hz){
    for(let i=0;i<n;i++){
      time+=dt;
      life.update(dt,time,{observer,reducedMotion,atmosphere:'golden'});
      group.updateMatrixWorld(true);
    }
  }
  function start(id){
    assert.ok(life.trigger(bird,id),bird.kind+' has no '+id);
  }
  const legs=group.children.filter(c=>c.name==='Leg').map(c=>c.children[0]);
  const head=group.getObjectByName('Head').children[0];
  const body=group.getObjectByName('Body').children.find(m=>m.isSkinnedMesh);
  const pos=head.geometry.attributes.position;
  const tip=new Vector3();
  let zmin=Infinity,n=0;
  for(let i=0;i<pos.count;i++){
    if(pos.getZ(i)<zmin-.00001){
      zmin=pos.getZ(i);n=0;tip.setScalar(0);
    }
    if(pos.getZ(i)<zmin+.00001){
      tip.add(new Vector3().fromBufferAttribute(pos,i));n++;
    }
  }
  tip.multiplyScalar(1/n);
  const bill=()=>tip.clone().applyMatrix4(head.matrixWorld);
  bird.heading=0;
  step(Math.floor(.37*hz));
  return {bird,group,head,body,legs,bill,step,start,observer};
}

for(const [hz,reduced] of [[30,true],[60,false],[120,false]]){
  test('bill, eye, back and tail descend in order, then rise head first at '+hz+' Hz', t=>{
    for(const id of swimmers.slice(0,3)){
      const {bird,group,bill,head,body,start,step}=setup(t,id,hz,reduced);
      const level=bird.wy;
      const {r,up,forward}=bird.sp.head;
      const position=new Vector3();
      const when={};
      const old=bird.heading;
      start('dive');
      assert.equal(bird.heading,old,'no instant turn to the distant surfacing point');
      bird.target={x:bird.x+2.5,z:bird.z+2.5};
      for(let i=0;i<hz*.6;i++){
        step();
        if(bird.mode==='under')break;
        const eye=head.localToWorld(position.set(0,up+r*.22,-forward-.48*r)).y;
        if(bill().y<level)when.tip??=bird.actT;
        if(eye<level)when.eye??=bird.actT;
        let back=-Infinity;
        for(let j=0;j<225;j++){
          back=Math.max(back,body.getVertexPosition(j,position).applyMatrix4(body.matrixWorld).y);
        }
        if(back<level)when.back??=bird.actT;
        if(bird.actT>.31 && new Box3().setFromObject(group.getObjectByName('Tail'),true).max.y<level)
          when.tail??=bird.actT;
      }
      assert.equal(bird.mode,'under');
      assert.equal(group.visible,false);
      assert.ok(when.tip<=when.eye&&when.eye+.096<when.back&&when.tail<.45,id+' '+JSON.stringify(when));
      step(Math.round(hz*4.4));
      assert.ok(Math.hypot(bird.target.x-bird.x,bird.target.z-bird.z)<.11,'underwater goal reached');
      start('surface');
      step(Math.round(hz*.27));
      assert.ok(group.visible);
      assert.ok(new Box3().setFromObject(head,true).max.y>level,id+' returns crown first');
      assert.ok(new Box3().setFromObject(group.getObjectByName('Tail'),true).max.y<level);
    }
  });
}

test('near paddles open and close, reuse both limbs, and give them back to the ground rig',t=>{
  for(const id of swimmers){
    const {bird,legs,start,step}=setup(t,id);
    const fresh=createBird(id,id==='andean-coot'?2:0);
    const source=fresh.group.getObjectByName('Leg').children[0];
    const [a,b]=legs;
    assert.equal(a.geometry,b.geometry);
    assert.ok(a.parent.visible&&b.parent.visible);
    start('swim');
    bird.target={x:bird.x,z:bird.z-4};
    const widths=[];
    for(let i=0;i<65;i++){
      step();
      widths.push(a.morphTargetInfluences[0]);
      if(id==='grebe')assert.equal(a.morphTargetInfluences[0],b.morphTargetInfluences[0]);
    }
    assert.ok(Math.max(...widths)-Math.min(...widths)>.9,id);
    bird.model.apply(neutralPose());
    for(const foot of legs){
      assert.equal(foot.geometry,source.geometry);
      assert.equal(foot.parent.scale.x,1);
      assert.equal(foot.parent.rotation.order,'XYZ');
    }
  }
});

test('the coot advances its head with the stroke, keeps a quiet pose with reduced motion, and sheds both distant paddle draws',t=>{
  for(const reduced of [false,true]){
    const {bird,group,legs,step,start,observer}=setup(t,'andean-coot',60,reduced);
    start('swim');
    bird.target={x:bird.x,z:bird.z-3};
    const feet=legs.map(o=>o.geometry);
    const stroke=[],neck=[];
    for(let frame=0;frame<60;frame++){
      step();
      stroke.push(legs[0].morphTargetInfluences[0]);
      neck.push(bird.pose.bob);
    }
    const range=a=>Math.max(...a)-Math.min(...a);
    if(reduced){
      assert.equal(range(stroke),0);
      assert.equal(range(neck),0);
    }else{
      assert.ok(range(stroke)>.9);
      assert.ok(range(neck)>.12);
    }
    observer.x=bird.x+24;
    step();
    assert.ok(group.visible);
    assert.ok(legs.every((o,i)=>!o.parent.visible&&o.geometry!==feet[i]));
    observer.x=bird.x+16;
    step();
    assert.ok(legs.every((o,i)=>o.parent.visible&&o.geometry===feet[i]));
  }
});

test('the dabblers keep the tail dry and reach different depths',t=>{
  const tips=[];
  for(const id of ['teal','yellow-billed-pintail']){
    const {start,bird,group,step,bill}=setup(t,id);
    start('dabble');step(85);
    tips.push(bill().y-bird.wy);
    const tail=group.getObjectByName('Tail');
    assert.ok(new Box3().setFromObject(tail,true).max.y>bird.wy+.12);
    assert.ok(tips.at(-1)<-.23);
    // Check the last complete frame of this action. The next random
    // choice can immediately be another, shorter upend.
    step(Math.round((bird.dur-bird.actT)*60)-1);
    assert.equal(bird.act,'dabble');
    assert.ok(bill().y>bird.wy);
  }
  assert.ok(tips[1]<tips[0]-.035);
});

test('feeding tips meet the sampled slope, a snipe probes below it, and the supporting foot stays planted',t=>{
  for(const id of waders){
    const {bird,bill,step,start,legs}=setup(t,id,60);
    start('peck');
    step(Math.round(.477*60*bird.sp.groundProbe.period));
    const tip=bill();
    const depth=world.sampleHeight(tip.x,tip.z)-tip.y;
    assert.ok(id==='andean-snipe'?depth>.018&&depth<.031:Math.abs(depth)<.003,id+' '+depth);
    step(3,0);
    assert.ok(tip.distanceTo(bill())<1e-8,'pausing preserves the tip');
    start('forage');bird.target={x:bird.x,z:bird.z-.9};
    const vertex=new Vector3();
    for(let i=0;i<26;i++){
      step();
      let gap=Infinity;
      for(const foot of legs)for(let j=0;j<foot.geometry.attributes.position.count;j++){
        foot.getVertexPosition(j,vertex).applyMatrix4(foot.matrixWorld);
        gap=Math.min(gap,vertex.y-world.sampleHeight(vertex.x,vertex.z));
      }
      assert.ok(Math.abs(gap)<.002,id+' support error '+gap);
    }
  }
});

test('one wet strike makes one disturbance, then the heron returns to the same spot',t=>{
  const calls=[];
  const habitat={...world,disturbances:{add(...a){calls.push(a)}}};
  const {bird,bill,step}=setup(t,'night-heron',60,true,habitat);
  const {x,y,z}=bird;
  bird.home.bank={x,z,level:y,heading:0,wx:x,wz:z-.2325};
  bird.act='strike';bird.actT=0;bird.dur=3;bird.aux={};
  step(112);
  assert.ok(bill().distanceTo(new Vector3(x,y-.013,z-.2325))<.0001);
  step(55);
  assert.ok(bill().y>y+.264);
  step(15);
  assert.equal(bird.act,'look');
  assert.deepEqual([bird.x,bird.y,bird.z],[x,y,z]);
  assert.deepEqual(calls,[[x,z-.2325,y,.24]]);
});
