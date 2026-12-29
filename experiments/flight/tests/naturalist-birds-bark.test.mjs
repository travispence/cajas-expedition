import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3,Scene} from '../vendor/three.module.js';
import {world} from '../js/bird-valley.js';
import {createWildlife} from '../js/wildlife.js';
import {createBird,GUIDE_IDS,SPECIES,neutralPose} from '../js/birds.js';
import {createBough} from '../js/avifauna/bough.js';
import {barkSearch} from '../js/avifauna/climbing.js';

const climbers=[64,65,66].map(n=>GUIDE_IDS[n]);
const points=mesh=>mesh.geometry.attributes.position.count;
const point=(mesh,i)=>mesh.localToWorld(mesh.getVertexPosition(i,new Vector3()));
const feet=group=>group.children.filter(o=>o.name==='Leg').map(o=>o.children[0]);

function nearest(mesh){
  let p=new Vector3(0,0,Infinity);
  for(let i=0;i<points(mesh);i++){
    const v=point(mesh,i);
    if(v.z<p.z)p=v;
  }
  return p;
}
function barkGap(mesh,p){
  const start=p.clone();start.z+=.03;
  const [hit]=new Raycaster(start,new Vector3(0,0,-1)).intersectObject(mesh);
  assert.ok(hit,'must meet actual bark');
  return p.z-hit.point.z;
}

test('the chisel, pointed tail and all eight claws land on the same generated snag',()=>{
  for(const id of climbers)for(const v of [0,1]){
    const sp=SPECIES[id],bird=createBird(id,v,sp,49+v);
    const {mesh,perch}=createBough(24+v,sp);
    const {group}=bird;
    group.position.copy(perch);
    const head=group.getObjectByName('Head').children[0];
    const tail=group.getObjectByName('Tail').children[0];
    const flat=feet(group)[0].geometry;
    for(const t of [0,.333,1.25,1.583,2.92]){
      const pose={...neutralPose(),...barkSearch(sp,t)};
      bird.apply(pose);group.updateMatrixWorld(true);
      const drill=t===.333||t===1.583;
      const tip=barkGap(mesh,nearest(head));
      assert.ok(drill?Math.abs(tip)<.00001:tip>.005,id+' bill gap '+tip);
      assert.equal(pose.blink,drill?1:0);
      const gap=barkGap(mesh,nearest(tail));
      assert.ok(pose.release?gap>.001:Math.abs(gap)<.00001,id+' tail '+gap);
      for(const foot of feet(group)){
        const claws=foot.geometry.userData.claws;
        assert.equal(claws.length,4);
        for(const i of claws){
          const gap=barkGap(mesh,point(foot,i));
          assert.ok(pose.release?gap>.002:Math.abs(gap)<.0001,id+' claw '+gap);
        }
      }
    }
    bird.apply({...neutralPose(),fold:0,legTuck:1});
    for(const foot of feet(group))assert.equal(foot.geometry,flat,'return to ordinary feet in the air');
  }
});

test('time samples preserve distinct probing bouts and stationary reduced-motion grips',()=>{
  for(const hz of [24,30,60,120])for(const id of climbers)for(const reduced of [false,true]){
    let hits=0,was=false,raised=false;
    const sp=SPECIES[id];
    for(let n=0;n<hz*3;n++){
      const p=barkSearch(sp,n/hz,true,reduced);
      const strike=p.bodyPitch<=1.470001;
      if(strike&&!was)hits++;
      if(strike){
        assert.equal(p.headYaw+0,0);
        assert.ok(Math.abs(p.headPitch+p.bodyPitch*.45)<1e-6);
      }
      if(p.release>.5)raised=true;
      if(reduced)assert.equal(p.hitch+p.release+p.blink,0);
      was=strike;
    }
    assert.equal(raised,!reduced);
    assert.equal(hits,reduced?1:sp.guide===64?5:4,id+' @ '+hz);
  }
});

test('Probe bark keeps the new foothold when interrupted, without moving the journal target',t=>{
  const site={...world,sampleHeight:()=>0,sampleWater:()=>false,
    perchesNear:()=>[{x:0,z:0,kind:'tree',height:3,id:'tip',treeName:'montane tree',
      points:[{x:-1,y:3,z:0}]}]};
  for(const id of climbers){
    const life=createWildlife(new Scene(),site,{autoPopulate:false,condors:false});
    t.after(()=>life.dispose());
    const [b]=life.spawnGroup(id,0,0,{rng:()=>.67,r:.12,cell:{props:[],birds:[]}});
    assert.ok(b.slot?.bark);
    life.pin(b);life.setCalm(true);
    let n=0;
    function step(count){
      for(let i=0;i<count;i++)life.update(1/60,++n/60,{observer:{x:8,y:3,z:-1},atmosphere:'golden'});
    }
    step(18);
    const anchor=b.model.group.position.clone();
    assert.ok(life.trigger(b,'peck'));
    step(20);
    assert.equal(b.pose.blink,1);
    step(55);
    assert.ok(b.pose.release>.9);
    const held=b.pose.hitch;
    assert.ok(held>0);
    assert.ok(life.trigger(b,'look'));
    step(16);
    assert.equal(b.pose.release,0);
    assert.equal(b.pose.hitch,held);
    assert.ok(anchor.distanceTo(b.model.group.position)<1e-6);
    assert.ok(life.trigger(b,'flush'));
    step(30);
    assert.equal(b.pose.blink,0);
    assert.ok(b.pose.hitch<.001);
  }
});
