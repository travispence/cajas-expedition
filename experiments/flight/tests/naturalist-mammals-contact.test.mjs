import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from '../vendor/three.module.js';
import {visits} from '../js/llaviucu/site.js';
import {createValleyFauna} from '../js/llaviucu/fauna.js';

// Exercise the encounter clock and real approach path over two planes.
// The steeper plane approximates the pitch recorded at the log in game.
function visit(key,hz,steep=false){
  const {look,x,z,hour}=visits[key],focus={x,y:161,z};
  const sampleHeight=steep?(x,z)=>160-.339*(x-look[0])-.04*(z-look[1]):
    (x,z)=>160+.127*(x-look[0])-.071*(z-look[1]);
  const fauna=createValleyFauna({sampleHeight,sampleWater:()=>false,vegetationEnabled:true});
  const tick=()=>fauna.update(focus,1/hz,hour);
  fauna.update(focus,0,hour);
  const [{animal}]=fauna.photoTargets();
  const patch=fauna.group.getObjectByName('Llaviucu · Leaf litter');
  function reenter(){
    fauna.update({x:x+1000,y:161,z:z+1000},.1,hour);
    tick();
  }
  return {tick,reenter,model:animal.model,patch,sampleHeight,dispose:fauna.dispose};
}

test('the paca lifts, turns, bites and drops the same fruit at different sampling rates',()=>{
  for(const hz of [10,30,60]){
    const {tick,model,patch,sampleHeight,dispose}=visit('paca',hz,hz!==30);
    const fruit=patch.children.slice(2);
    const rind=fruit.map(m=>m.geometry.attributes.position.array.slice());
    const lip=new Vector3(),centre=new Vector3();
    let held,turned,highest=0,caught,released;
    for(let frame=1;frame<=4*hz;frame++){
      tick();
      const item=patch.getObjectByName('Held fruit');
      if(item){
        if(!held){held=item;caught=frame/hz;turned=item.quaternion.clone();}
        assert.equal(item,held);
        item.getWorldPosition(centre);
        const above=centre.y-sampleHeight(centre.x,centre.z);
        highest=Math.max(highest,above);
        if(above>.045)assert.ok(model.forage.grip(lip).distanceTo(centre)<.0002);
      }else if(held&&!released)released=frame/hz;
    }
    assert.ok(caught>=1.4&&caught<=1.55,'grip at '+caught);
    assert.ok(released>=3&&released<=3.15,'drop at '+released);
    assert.ok(highest>.09&&highest<.16);
    assert.ok(turned.angleTo(held.quaternion)>.07);
    for(const [i,m] of fruit.entries()){
      const changed=m.geometry.attributes.position.array.some((x,j)=>x!==rind[i][j]);
      assert.equal(changed,m===held);
      m.getWorldPosition(centre);
      assert.ok(Math.abs(centre.y-sampleHeight(centre.x,centre.z)-.01204)<.0001);
    }
    dispose();
  }
});

test('a browsing lip pulls the same leaf as the brocket rises, then the rooted shoot rebounds',()=>{
  const {tick,model,patch,dispose}=visit('log',30,true);
  const p=patch.children[1].geometry.attributes.position;
  const rest=p.array.slice(),point=new Vector3(),lip=new Vector3();
  let touching=0,draw=0;
  for(let frame=1;frame<=100;frame++){
    tick();
    if(frame<54||frame>81)continue;
    model.forage.grip(lip).sub(patch.position);
    let best=.003**2;
    for(let j=0;j<p.count;j++){
      const d=point.fromBufferAttribute(p,j).distanceToSquared(lip);
      if(d>=best)continue;
      best=d;
      draw=Math.max(draw,point.distanceTo(new Vector3().fromArray(rest,3*j)));
    }
    if(best<.003**2)touching++;
  }
  assert.ok(touching>15,'lip and leaf within 3 mm for '+touching+' frames');
  assert.ok(draw>.01&&draw<.038,'leaf pull in metres '+draw);
  assert.deepEqual(p.array,rest);
  dispose();
});

test('one coati forepaw rakes across the litter and returns without shifting the supporting feet',()=>{
  const {tick,model,patch,sampleHeight,dispose}=visit('coati',30);
  const mesh=model.group.getObjectByName('Limbs'),pos=mesh.geometry.attributes.position;
  const leaves=patch.children[1].geometry.attributes.position;
  const pad=new Vector3(),claw=new Vector3(),leaf=new Vector3(),start=new Vector3();
  const support=[];
  let highest=0,reach=0,nearest=Infinity,drift=0;
  for(let frame=1;frame<=96;frame++){
    tick();
    if(frame<55)continue;
    model.paw(claw);
    if(frame===55){
      start.copy(claw);
      for(let i=0;i<pos.count;i++){
        pad.fromBufferAttribute(pos,i);
        if(pad.x>0&&pad.z>0)continue;
        mesh.localToWorld(pad);
        if(pad.y-sampleHeight(pad.x,pad.z)<.003)support.push([i,pad.clone()]);
      }
    }
    for(const [i,plant] of support){
      mesh.localToWorld(pad.fromBufferAttribute(pos,i));
      drift=Math.max(drift,pad.distanceTo(plant));
    }
    highest=Math.max(highest,claw.y-sampleHeight(claw.x,claw.z));
    reach=Math.max(reach,Math.hypot(claw.x-start.x,claw.z-start.z));
    if(frame<66||frame>78)continue;
    for(let i=0;i<leaves.count;i++){
      leaf.fromBufferAttribute(leaves,i).add(patch.position);
      nearest=Math.min(nearest,claw.distanceTo(leaf));
    }
  }
  assert.ok(support.length>6);
  assert.ok(drift<.0001,'support slipped '+drift);
  assert.ok(highest>.037&&highest<.055);
  assert.ok(reach>.058&&reach<.08);
  assert.ok(nearest<.012,'nearest curled leaf '+nearest);
  assert.ok(claw.distanceTo(start)<.0001);
  dispose();
});

test('the culpeo eases its nose down, checks the air and returns to the litter',()=>{
  const {tick,model,sampleHeight,dispose}=visit('pasture',30);
  const nose=new Vector3(),z=[];
  for(let i=0;i<120;i++){
    tick();
    model.muzzle(nose);
    z.push(nose.y-sampleHeight(nose.x,nose.z));
  }
  assert.ok(z[26]>.4);
  assert.ok(z[42]>.15&&z[42]<.28);
  assert.ok(z[55]<.08&&z[71]>.12);
  assert.ok(z[102]<.034&&z[115]>.13);
  for(let i=1;i<=102;i++)assert.ok(Math.abs(z[i]-z[i-1])<.04,'nose jump at '+i);
  dispose();
});

test('a fresh visit cannot leave a dropped berry floating at the height of a bite',()=>{
  const {tick,reenter,patch,sampleHeight,dispose}=visit('paca',30);
  for(let i=0;i<75;i++)tick();
  const item=patch.getObjectByName('Held fruit');
  assert.ok(item);
  const centre=new Vector3();
  item.getWorldPosition(centre);
  assert.ok(centre.y-sampleHeight(centre.x,centre.z)>.08);
  reenter();
  assert.equal(patch.getObjectByName('Held fruit'),undefined);
  item.getWorldPosition(centre);
  assert.ok(centre.y-sampleHeight(centre.x,centre.z)<.015);
  dispose();
});
