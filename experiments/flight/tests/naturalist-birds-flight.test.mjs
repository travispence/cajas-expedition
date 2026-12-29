import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Scene, Vector3 } from '../vendor/three.module.js';
import { createBird, neutralPose, SPECIES } from '../js/birds.js';
import { createWildlife } from '../js/wildlife.js';
import { world } from '../js/bird-valley.js';

const gliders=['black-vulture','turkey-vulture','swallow-tailed-kite','black-chested-buzzard-eagle','caracara'];
test('mirrored forearms, hands and tail retain dorsal winding and the reverse face in one draw',()=>{
  let pigment;
  for(const id of gliders){
    const bird=createBird(id);
    const named=[];
    bird.group.traverse(m=>{
      if(!m.geometry?.attributes.underwing)return;
      named.push(m.name);
      const {index,attributes:{position,color,underwing}}=m.geometry;
      assert.equal(underwing.count,position.count);
      assert.ok(underwing.array.every(Number.isFinite));
      if (m.name==='Outer wing')assert.ok(underwing.array.some((value,i)=>Math.abs(value-color.array[i])>.08));
      const a=new Vector3(),b=new Vector3(),c=new Vector3();
      for(let i=0;i<index.count;i+=3){
        a.fromBufferAttribute(position,index.getX(i));
        b.fromBufferAttribute(position,index.getX(i+1)).sub(a);
        c.fromBufferAttribute(position,index.getX(i+2)).sub(a);
        assert.ok(b.cross(c).y>=-1e-8,id+' '+m.name+' reverse triangle');
      }
      pigment??=m.material;
      assert.equal(m.material,pigment);
    });
    assert.equal(named.filter(n=>n==='Inner wing').length,2);
    assert.equal(named.filter(n=>n==='Outer wing').length,2);
    assert.equal(named.includes('Tail'),id==='turkey-vulture');
  }
  const hawk=createBird('variable-hawk');
  assert.notEqual(hawk.group.getObjectByName('Inner wing').material,pigment);
  assert.equal(hawk.profile.underwingColor,undefined);
  const [black,turkey]=gliders.map(id=>createBird(id));
  for(const bird of [black,turkey])bird.apply({...neutralPose(),fold:0});
  assert.ok(turkey.group.getObjectByName('Right wing').rotation.z >
    black.group.getObjectByName('Right wing').rotation.z+.12);
});

test('trailing feet settle back onto the same ground without residual roll or an extra flight mesh',()=>{
  for(const id of ['night-heron','andean-coot']){
    const bird=createBird(id);
    const leg=bird.group.getObjectByName('Leg');
    const tail=bird.group.getObjectByName('Tail');
    const pose=values=>{
      bird.apply({...neutralPose(),...values});
      bird.group.updateMatrixWorld(true);
      return new Box3().setFromObject(leg,true);
    };
    const rest=pose({});
    const foot=pose({legTuck:1,fold:0});
    assert.equal(leg.visible,true);
    const reach=foot.max.z-new Box3().setFromObject(tail,true).max.z;
    assert.ok(reach>.02 && reach<.06,id+' toe projection '+reach);
    pose({legTuck:1,fold:0,bodyRoll:.56});
    assert.ok(Math.abs(leg.quaternion.z)>.1);
    for(const k of [.9,.6,.3,.1]){
      const box=pose({legTuck:k,fold:0,legReach:1-k});
      assert.ok(Number.isFinite(box.min.y));
      assert.ok(leg.visible);
    }
    assert.deepEqual(pose({}),rest);
    assert.ok(Math.abs(rest.min.y)<1e-6);
    if(id==='andean-coot'){
      pose({hideLegs:1});
      assert.equal(leg.visible,false);
    }
  }
});

function watch(id,reducedMotion) {
  const life=createWildlife(new Scene(),world,{autoPopulate:false,condors:false});
  try {
    const [x,z]=id==='spotted-sandpiper'?[30,14]:[-60,10];
    const [bird]=life.spawnGroup(id,x,z,{rng:()=>.09,cell:{props:[],birds:[]},spots:[{x,z}]});
    const ctx={observer:{x:x+13,y:bird.y,z:z+6},reducedMotion};
    Object.assign(bird,{act:'look',actT:0,dur:20,think:20,wingPhase:.07});
    const frames=[];
    for(let i=0;i<65;i++){
      life.update(.02,i*.02,ctx);
      frames.push({...bird.pose});
    }
    return frames;
  } finally {
    life.dispose();
  }
}
test('looking sandpipers bob and white-sided flowerpiercers lift only the folded wing',()=>{
  const bob=frames=>Math.max(...frames.map(p=>p.tailPitch))-Math.min(...frames.map(p=>p.tailPitch));
  const flick=frames=>1-Math.min(...frames.map(p=>p.fold));
  const sandpiper='spotted-sandpiper', flower='white-sided-flowerpiercer';
  const sand=watch(sandpiper,false), perched=watch(flower,false);
  assert.ok(bob(sand)>.07);
  assert.ok(bob(watch(sandpiper,true))<.03);
  assert.ok(flick(perched)>.1 && flick(perched)<.2);
  assert.ok(flick(watch(flower,true))<.04);
  assert.equal(SPECIES['black-flowerpiercer'].reveal,undefined);
  assert.equal(SPECIES['bairds-sandpiper'].teeter,undefined);
});

test('paired birds keep the separate tail panels and mark the intended side of the body',()=>{
  const [male,female]=[0,1].map(i=>createBird('ecuadorian-hillstar',i).profile);
  assert.ok(male.tail.curve<female.tail.curve);
  for(const side of [-1,1]){
    const flank=.5+.3*side;
    assert.ok(male.tailColor(.55,flank).r>.7);
    assert.ok(female.tailColor(.55,flank).r<.1);
    assert.ok(female.tailColor(.92,flank).r>.7);
  }
  const grass=SPECIES['grass-wren'],mountain=SPECIES['mountain-wren'];
  assert.ok(grass.tail.length>1.3*mountain.tail.length);
  for(const [id,upper] of [['grass-wren',true],['bar-bellied-woodpecker',false],['crimson-woodpecker',false]]){
    const body=createBird(id).group.getObjectByName('Body').children[0];
    const {position,tract}=body.geometry.attributes;
    let weightedY=0,strength=0;
    for(let i=0;i<position.count;i++){
      const weight=tract.getW(i);
      weightedY+=position.getY(i)*weight;
      strength+=weight;
    }
    assert.ok(strength>10,id);
    assert.equal(weightedY>0,upper,id);
  }
});
