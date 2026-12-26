import { createTrailContact } from '../js/trail-contact.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from '../vendor/three.module.js';
import { makeStreams } from '../js/field-landscape.js';
import { makeStreamBanks, makeShallowsProbe } from '../js/meadow-bank.js';
import { createStreamSurface } from '../js/after-rain/water.js';

function build(){
  const field={rivers:[{name:'Río',line:[[-24,0],[0,0],[24,0]]}],
    channels:[[[0,20],[0,0]]],drainage:{outlets:[{},{type:'stream',target:0}]}};
  const rocks={itemsNear:()=>[],heightAt:(x,z,y)=>y};
  const ground=()=>100,water=()=>false,trail=(x,z)=>x<-14;
  const hash=(x,z)=>.5+.5*Math.sin(x*45.3+z*21.1);
  const surface=createStreamSurface({},null,rocks);
  const streams=makeStreams(field,ground,water,()=>.5,{},'',null,true,new Map(),surface);
  const terrainGroup=new Group(),vegetationGroup=new Group();
  const banks=makeStreamBanks(streams,surface,{terrainGroup,vegetationGroup,ground,water,trail,rocks,noise:hash,hash});
  const {uBankMap,uBankCenter}=banks.uniforms;
  function sample(x,z){
    const {width,data}=uBankMap.value.image;
    const pixel=(a,b)=>Math.floor(width*((a-b)/96+.5));
    const i=4*(pixel(x,uBankCenter.value.x)+width*pixel(z,uBankCenter.value.z));
    return [data[i],data[i+1]+data[i+2]/256+uBankCenter.value.y,data[i+3]];
  }
  const eye=new Vector3(0,102,0);
  banks.update(eye,true);
  return {banks,streams,ground,eye,sample,stones:terrainGroup.children[0],grass:vegetationGroup.children[0]};
}

test('the wet margin follows the joined water and leaves a tributary mouth open',()=>{
  const {sample,stones,grass}=build();
  const [wet,level]=sample(11,4);
  assert.ok(wet>230);
  assert.ok(Math.abs(level-100.035)<.004);
  assert.equal(sample(11,9)[0],0);
  assert.equal(sample(0,0)[0],0);
  assert.ok(sample(0,4)[0]<sample(11,4)[0]-50,'no buried bank across the inlet');
  for(const mesh of [stones,grass]){
    assert.ok(mesh.count>0);
    for(let i=0;i<mesh.count;i++){
      const [x,y,z]=mesh.instanceMatrix.array.subarray(i*16+12,i*16+15);
      assert.ok(x>=-14,'the dry trail stays clear');
      assert.ok(y<=100 && y>99.95,'each piece rests on or just into the bank');
      assert.ok(Math.abs(z)>3.87 || Math.abs(x)>24,'no unexpected stones inside the river');
    }
  }
});

test('the bank stays fixed across cache boundaries and releases detail in flight',()=>{
  const {banks,eye,sample,stones,grass}=build();
  const before=sample(10,4),count=stones.count;
  banks.update(eye.setX(12),true);
  assert.deepEqual(sample(10,4),before);
  banks.update(eye.setX(0),false);
  assert.equal(grass.visible,false);
  assert.equal(stones.count,count);
  banks.update(eye.setY(350),true);
  assert.equal(stones.visible,false);
  assert.equal(banks.uniforms.uBankCenter.value.w,0);
  banks.update(eye.setY(102),true);
  assert.equal(grass.visible,true);
  assert.deepEqual(sample(10,4),before);
  banks.update(eye.setX(240),true);
  assert.equal(banks.uniforms.uBankCenter.value.w,0);
  assert.equal(stones.count+grass.count,0);
  banks.dispose();
});

test('a diagonal walk and its return match a fresh shoreline in both directions',()=>{
  const {banks,eye,sample}=build();
  const points=[[-22,-4],[0,0],[1.3,12],[21,4],[12,9]];
  const read=()=>points.map(p=>sample(...p));
  const before=read();
  for(const sign of [-1,1]){
    banks.update(eye.set(sign*60,102,-sign*60),true);
    banks.update(eye.set(sign*24,102,0),true);
    banks.update(eye.set(0,102,0),true);
    assert.deepEqual(read(),before);
  }
  banks.dispose();
});

test('water contact follows the player and dries even with a stationary camera',()=>{
  const {banks,eye}=build();
  const p={mode:'walk',x:5,y:101.85,z:0};
  assert.ok(banks.channel(5,0));
  assert.ok(!banks.channel(5,10));
  const trail=createTrailContact({streamBanks:banks,sampleHeight:()=>100,sampleWater:()=>false},new Group());
  const step=(side,reduced=false)=>trail.update(p,.1,{reduced,
    landing:{x:p.x,y:100,z:p.z,side,heading:0,pitch:0,roll:0}});
  step(1);
  assert.equal(banks.diagnostics().rings,1);
  p.z=3;
  step(-1);
  p.z=5;
  step(1);
  assert.ok(banks.diagnostics().prints>0);
  const right=banks.sound({x:5,y:101.85,z:-7},Math.PI/2);
  assert.ok(right.pan>0 && right.gain>0);
  banks.drift(.1,eye,false);
  for(let i=0;i<40;i++)banks.drift(.05,eye,false);
  assert.ok(banks.diagnostics().leaves>0 && banks.diagnostics().leaves<=30);
  trail.update(p,12);
  banks.drift(.1,eye,true);
  assert.deepEqual(banks.diagnostics(),{rings:0,prints:0,leaves:0});
  p.z=0;
  step(-1,true);
  assert.equal(banks.diagnostics().rings,0);
  trail.dispose();
  banks.dispose();
});

test('the light stream probe reuses visible water triangles and refreshes after a relocation',()=>{
  const {banks,streams,ground}=build();
  const probe=makeShallowsProbe(streams,ground);
  for(const x of [5,17,-14,5]){
    nearBank(x);
  }
  function nearBank(x){
    assert.ok(Math.abs(probe(x,0).y-banks.channel(x,0).base)<.005);
    assert.equal(probe(x,10),undefined);
  }
  const buried=makeShallowsProbe(streams,()=>101);
  assert.equal(buried(5,0),undefined);
  banks.dispose();
});
