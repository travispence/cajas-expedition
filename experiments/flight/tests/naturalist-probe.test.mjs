import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3} from '../vendor/three.module.js';
import {createWildlife} from '../js/wildlife.js';
import {world} from '../js/bird-valley.js';
import {SPECIES} from '../js/birds.js';

function visit(kind,elevation,seed,dt,reducedMotion,callback,duration){
  const original=Math.random;
  Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const scene=new Scene();
  const patch={nectar:[1,1,1],pollen:[0,0,0],transfers:0,visits:0};
  const habitats={site:()=>patch};
  const wildlife=createWildlife(scene,{...world,habitats,baseElevation:elevation,perchesNear:()=>[]},
    {autoPopulate:false,condors:false});
  try{
    wildlife.setCalm(true);
    const [bird]=wildlife.spawnGroup(kind,-60,10,{r:7,spots:[{x:-60,z:10}]});
    if(!wildlife.trigger(bird,'hover'))throw Error(kind+' could not feed');
    const {flower,shrub}=bird.target;
    const key=shrub.mesh.userData.nectarPlant;
    const axis=shrub.axes[shrub.flowers.indexOf(flower)];
    const eye=new Vector3(-50,3,12),ctx={reducedMotion,observer:eye,camera:{position:eye}};
    for(let i=0;i<400&&bird.mode!=='hover';i++)wildlife.update(dt,i*dt,ctx);
    assert.equal(bird.mode,'hover');
    const stop=bird.target;
    const turn=stop.facing-bird.heading;
    assert.ok(Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))<.001,kind+' faces the tube on arrival');
    if(duration)bird.dur=duration;
    const head=bird.model.group.getObjectByName('Head').children[0];
    const {position}=head.geometry.attributes;
    let min=Infinity;
    for(let i=0;i<position.count;i++)min=Math.min(min,position.getZ(i));
    // Measure the centre of the last open bill ring in the actual mesh.
    const tip=new Vector3();
    let n=0;
    for(let i=0;i<position.count;i++)if(position.getZ(i)<min+.0000001){
      tip.add(new Vector3().fromBufferAttribute(position,i));n++;
    }
    tip.divideScalar(n);
    const entrance=key==='fuchsia'?.011*shrub.size:0;
    const sector=shrub.flowers.indexOf(flower)%3;
    assert.equal(bird.target.sector,sector);
    while(bird.mode==='hover'){
      const delta=head.localToWorld(tip.clone()).sub(flower);
      const advance=-delta.dot(axis);
      const radial=delta.addScaledVector(axis,advance).length();
      const tongue=bird.model.group.getObjectByName('Tongue');
      const lick=tongue?.visible ?
        -tongue.localToWorld(new Vector3(0,0,-1)).sub(flower).dot(axis)-entrance : null;
      assert.ok(Number.isFinite(advance) && Number.isFinite(radial));
      if(bird.actT<.43)assert.equal(patch.visits,0);
      callback({bird,key,lick,depth:(advance-entrance)*1000,radial:radial*1000,t:bird.actT});
      wildlife.update(dt,bird.actT+20,ctx);
    }
    assert.equal(patch.visits,1);
    // A visit can redirect the bird to a neighbouring opening at once.
    // Check the bird against the old flower while it withdraws.
    const gap=()=>head.localToWorld(tip.clone()).sub(flower).dot(axis);
    assert.ok(gap()>.014,kind+' released the flower before turning');
    const stand=bird.model.group.position.clone();
    for(let i=0;i<Math.ceil(.075/dt);i++)wildlife.update(dt,25+i*dt,ctx);
    assert.ok(bird.model.group.position.clone().sub(stand).dot(axis)>.009,
      kind+' leaves in reverse');
    assert.ok(gap()>.023,kind+' clears the petals');
    assert.equal(patch.nectar[sector],0);
    assert.equal(bird.pollen.from,sector);
    assert.equal(bird.model.group.getObjectByName('Tongue').visible,false);
  }finally{
    wildlife.dispose();Math.random=original;
  }
}

test('all profiled hummingbirds aim at the open tube and release it before flying off',()=>{
  const forms=new Set();
  let count=0;
  for(const [kind,sp] of Object.entries(SPECIES)){
    if(!sp.probe||kind==='ecuadorian-hillstar')continue;
    count++;
    for(const [elevation,seed,dt,reduced] of [[3170,8,1/60,false],[3790,13,.04,false],
      [3790,124,.1,true],[3170,13,1/30,false]]){
      let samples=0,tipDepth=-Infinity;
      visit(kind,elevation,seed,dt,reduced,({bird,key,depth,radial,t,lick})=>{
        forms.add(key);
        if(t<.52||t>.74)return;
        const {corolla}=bird.target;
        const label=kind+' into '+key;
        assert.ok(Math.abs(depth-corolla.depth*1000)<.06,label+' depth '+depth);
        assert.ok(Math.abs(radial-corolla.lift*1000)<.06,label+' off centre '+radial);
        assert.ok(Number.isFinite(lick),label+' tongue');
        tipDepth=Math.max(tipDepth,lick);
        samples++;
      });
      assert.ok(samples>=2,kind);
      assert.ok(tipDepth>.0005,kind+' tongue failed to reach the opening at '+dt+' s');
    }
  }
  assert.ok(count>=22);
  assert.deepEqual([...forms].sort(),['brachyotum','fuchsia','oreocallis','ribes']);
});

test('a short second sip never carries the bill away inside a flower',()=>{
  for(const dt of [1/200,1/60,1/30,.1]){
    let peaks=0,previous=false;
    visit('sword-billed-hummingbird',3170,124,dt,false,({depth})=>{
      const inside=depth>6;
      if(inside&&!previous)peaks++;
      previous=inside;
    },1.85);
    assert.equal(peaks,2);
  }
});

test('a quick glance can close a hummingbird eyelid without changing the perch sequence',()=>{
  function watch(reducedMotion){
    const original=Math.random;
    let seed=8891;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const wildlife=createWildlife(new Scene(),{...world,baseElevation:3270,perchesNear:()=>[]},
      {autoPopulate:false,condors:false});
    try{
      wildlife.setCalm(true);
      const [bird]=wildlife.spawnGroup('black-tailed-trainbearer',-60,10,{r:7,spots:[{x:-60,z:10}]});
      const eye=new Vector3(-50,3,12),ctx={observer:eye,camera:{position:eye},reducedMotion};
      const face=bird.model.group.getObjectByName('Head').children[0];
      const turns=[];
      let peak=0;
      while(bird.mode==='perch'&&turns.length<800){
        wildlife.update(.01,turns.length*.01,ctx);
        turns.push(bird.pose.headYaw);
        peak=Math.max(peak,face.morphTargetInfluences[0]);
      }
      assert.equal(face.morphTargetInfluences[0],0);
      return {turns,peak};
    }finally{wildlife.dispose();Math.random=original}
  }
  const normal=watch(false),quiet=watch(true);
  assert.ok(normal.peak>.93);
  assert.equal(quiet.peak,0);
  assert.deepEqual(quiet.turns,normal.turns);
});
