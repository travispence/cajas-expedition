import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Scene,Vector3} from '../vendor/three.module.js';
import {randomSequence} from '../js/illincocha/site.js';
import {createWildlife} from '../js/wildlife.js';
import {createHabitats} from '../js/habitat-cycle.js';
import {stops} from '../js/llaviucu/site.js';
import {plantLookouts} from '../js/llaviucu/forest-plan.js';
import {observedBehaviors} from '../js/photo-wildlife.js';

// Real valley plants and bird state machine in a flat, dry clearing. Read
// the foremost bill vertex after pose damping and the world transform.
function watch(t,site,dt,reducedMotion,seconds=5.8){
  const world={width:30000,depth:18000,baseElevation:3000,centerX:0,
    sampleHeight:()=>160,sampleBase:()=>160,sampleWater:()=>false,sampleWaterLevel:()=>undefined,
    perchesNear:()=>[],sampleCoverClass:()=>0,onTrail:()=>false,
    vegetationEnabled:true,vegetation:{current:{share:{wood:1,shrub:1}}},
    livingSky:{hour:stops[site].hour,cover:0},habitats:createHabitats({storage:null})};
  const plan=plantLookouts(world,stops),plant=plan[site][0];
  world.valleyForest={prepare:()=>plan};
  const ambient=createWildlife(new Scene(),world,{condors:false});
  t.after(()=>ambient.dispose());
  const camera=new PerspectiveCamera(64,1.6,.08,500);
  const observer={x:stops[site].x,y:161.75,z:stops[site].z};
  camera.position.copy(observer);
  const flower=plant.flowers[0],seat=plant.perches[0];
  const axis=new Vector3(0,.105,-.034).applyAxisAngle(new Vector3(0,1,0),plant.turn).normalize();
  const samples=[];
  let index;
  for(let sec=dt;sec<=seconds;sec+=dt){
    ambient.update(dt,sec,{observer,camera,atmosphere:'living',reducedMotion});
    const b=[...ambient.birds].find(b=>b.home.valley===site);
    assert.ok(b?.visible);
    const group=b.model.group;
    group.updateMatrixWorld(true);
    if(site==='fruit'&&b.mode==='perch')assert.equal(group.getObjectByName('Leg').children[0].geometry.userData.claws.length,4);
    const head=group.getObjectByName('Head').children[0];
    if(index===undefined){
      const v=head.geometry.attributes.position;
      index=0;
      for(let i=1;i<v.count;i++)if(v.getZ(i)<v.getZ(index))index=i;
    }
    const tip=head.getVertexPosition(index,new Vector3()).applyMatrix4(head.matrixWorld);
    const offset=tip.clone().sub(b.target?.flower??flower??plant.fruit[0]);
    const depth=offset.dot(axis);
    const width=offset.clone().addScaledVector(axis,-depth).length();
    const activity=ambient.activityLabel(b);
    if(b.mode==='perch')assert.ok(group.position.distanceTo(seat)<1e-7);
    samples.push({depth,width,sec,gap:offset.length(),act:b.act,mode:b.mode,
      feeding:observedBehaviors({animal:b,activity}).includes('Feeding'),
      gape:head.morphTargetInfluences?.[0],pulp:group.getObjectByName('Berry pulp')?.visible,
      visits:flower&&world.habitats.site('flowers',plant).visits,
      transfers:flower&&world.habitats.site('flowers',plant).transfers,
      sector:b.target?.sector,wing:b.pose.wingPhase});
  }
  return samples;
}

for(const [dt,reduce] of [[1/60,false],[1/24,true],[.1,false]]){
  const tag=Math.round(1/dt)+' Hz'+(reduce?' reduced motion':'');
  test('a pendant visit enters the tube, drinks once and clears it before landing at '+tag,t=>{
    t.mock.method(Math,'random',randomSequence(21));
    const frames=watch(t,'nectar',dt,reduce);
    const hovering=frames.filter(f=>f.mode==='hover');
    const inside=hovering.filter(f=>f.depth>.001);
    assert.ok(inside.length*dt>1);
    assert.ok(inside.every(f=>f.feeding && f.width>.002 && f.width<.004));
    assert.ok(inside.some(f=>f.depth>.063));
    assert.ok(hovering.at(-1).depth<-.035);
    assert.ok(frames.find(f=>f.visits)?.depth>.032,'nectar debited before insertion');
    assert.equal(frames.at(-1).visits,1);
    assert.equal(frames.at(-1).mode,'perch');
    if(reduce)assert.equal(new Set(hovering.map(f=>f.wing)).size,1);
  });
  test('the hook contacts the first berry and withdraws with pulp at '+tag,t=>{
    t.mock.method(Math,'random',randomSequence(17));
    const frames=watch(t,'fruit',dt,reduce);
    const bites=frames.filter(f=>f.gap<.0059);
    assert.ok(bites.length*dt>.42 && bites.every(f=>f.feeding));
    assert.ok(bites.some(f=>f.gape>.97) && bites.some(f=>f.gape<.7));
    assert.ok(frames.find(f=>f.pulp)?.gap<.0059);
    assert.ok(frames.some(f=>f.pulp && f.gap>.12));
    assert.ok(!frames.at(-1).pulp && !frames.at(-1).gape);
    assert.ok(frames.every(f=>f.mode==='perch'));
  });
}

test('a first drink is followed by a rest and pollen transfer to a different opening',t=>{
  t.mock.method(Math,'random',randomSequence(54));
  const frames=watch(t,'nectar',.1,false,18);
  const landing=frames.find(f=>f.mode==='perch' && f.visits===1);
  const transfer=frames.find(f=>f.transfers);
  assert.ok(landing && transfer && transfer.sec>landing.sec+2);
  assert.notEqual(transfer.sector,0);
  assert.ok(transfer.depth>.032 && transfer.width<.004);
  assert.equal(transfer.visits,2);
});
