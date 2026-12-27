import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {billOpening,createTrailCalls,wingStrokes} from '../js/montane/calls.js';
import {createJay} from '../js/montane/jay.js';
import {createGuan} from '../js/montane/guan.js';

function grove(kind){
  const ears={x:8801,y:270,z:4250};
  const birds=Array.from({length:kind==='andean-guan'?1:2},(_,index)=>({
    kind,index,x:8805,y:272+index,z:4250,mode:'perch',act:'look',
  }));
  const heard=[],calls=createTrailCalls(()=>.25);
  function tick(steps=1,light='daylight'){
    for(let i=0;i<steps;i++)calls.update(.1,birds,ears,light,(b,role)=>{
      heard.push([birds.indexOf(b),role]);return true;
    });
  }
  return {birds,ears,tick,heard};
}

test('jay whistles are a conversation between the two treeside grips, with one alarm for a passing walker',()=>{
  const {birds:[a,b],tick,heard,ears}=grove('turquoise-jay');
  tick(11);
  assert.deepEqual(heard,[[0,'call']]);
  a.calling=true;tick(20);
  assert.equal(heard.length,1);
  a.calling=false;tick();
  assert.deepEqual(heard.at(-1),[1,'reply']);
  b.act='notice';tick(7);a.act='notice';tick(6);
  assert.deepEqual(heard.slice(2),[[1,'alarm']]);
  b.act=a.act='look';tick(50);
  assert.equal(heard.length,3);
  ears.x+=42;tick(120);assert.equal(heard.length,3);
  ears.x-=42;tick(300,'sky');
  assert.equal(heard.length,3);
  b.callRequested=true;tick(1,'sky');
  assert.deepEqual(heard.at(-1),[1,'rasp']);
  assert.equal(b.callRequested,false);
});

test('the guan finishes feeding before calling, with a quiet crossing and a separate return display',()=>{
  const {birds:[bird],tick,heard}=grove('andean-guan');
  bird.task='feed';tick(46);
  assert.deepEqual(heard,[]);
  bird.task=null;tick();
  assert.deepEqual(heard,[[0,'call']]);
  bird.task='fly';bird.mode='air';bird.act='launch';tick(6,'golden');
  bird.act='brake';tick(4,'golden');
  assert.deepEqual(heard.slice(1),[[0,'launch'],[0,'brake']]);
  bird.mode='perch';bird.act='turn';bird.index=1;tick(6,'golden');
  bird.mode='air';bird.act='glide';tick(12,'golden');
  bird.act='brake';tick(4,'golden');
  assert.deepEqual(heard.slice(3),[[0,'rattle']]);
});

test('the actual decoded phrase opens the lower bill on notes and closes it in gaps',()=>{
  const data=new Float32Array(48000);
  data.fill(.25,10000,16000);data.fill(.3,27000,33000);
  const buffer={sampleRate:48000,getChannelData:()=>data};
  assert.deepEqual([0,.25,.44,.6,.8,1.1].map(t=>billOpening(buffer,t)),[0,1,0,1,0,0]);
  for(const detail of ['distant','branch','close']){
    const jay=createJay(detail);
    const jaw=jay.bird.group.getObjectByName('Mandible');
    jay.scan(2,{call:1});assert.ok(jaw.rotation.x<-.25);
    jay.scan(2);assert.ok(Math.abs(jaw.rotation.x)<1e-6);
    const guan=createGuan(detail);
    const lower=guan.group.getObjectByName('Mandible');
    guan.pose(2,{call:1});assert.ok(lower.rotation.x<-.25);
    guan.pose(2,{});assert.ok(Math.abs(lower.rotation.x)<1e-6);
  }
});

test('the guan uses a short double stroke to launch and a single, softer landing',()=>{
  for(const rate of [44100,48000]){
    let seed=17;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const up=wingStrokes(rate,true,random),down=wingStrokes(rate,false,random);
    for(const samples of [up,down]){
      assert.ok(samples.every(v=>Number.isFinite(v)&&Math.abs(v)<1));
      assert.equal(Math.abs(samples[0]),0);
      assert.ok(Math.abs(samples.at(-1))<1e-6);
    }
    const power=(samples,t)=>samples.slice((t-.03)*rate,(t+.03)*rate).reduce((s,v)=>s+v*v,0);
    const first=power(up,.23),second=power(up,.53),landing=power(down,.22);
    assert.ok(first>second && second>power(up,.38)*5);
    assert.ok(landing>0 && landing<first && landing>power(down,.4)*10);
  }
});

test('a departure in daylight and a mid-flight arrival do not trigger the display recording',()=>{
  const {birds:[bird],ears,tick,heard}=grove('andean-guan');
  bird.index=1;tick();bird.mode='air';bird.act='launch';tick();
  assert.deepEqual(heard,[[0,'launch']]);
  ears.x+=90;tick();ears.x-=90;tick(1,'golden');
  assert.deepEqual(heard,[[0,'launch']]);
  bird.mode='perch';bird.act='look';tick(30,'sky');
  assert.equal(heard.length,1);
  bird.callRequested=true;tick(1,'sky');
  assert.deepEqual(heard.at(-1),[0,'call']);
});

test('the second jay waits for its hop and a new host does not inherit an old reply',()=>{
  const {birds,tick,heard}=grove('turquoise-jay');
  tick(11);
  birds[1].hop={};tick(25);
  assert.deepEqual(heard,[[0,'call']]);
  birds[1].hop=null;tick();
  assert.deepEqual(heard.at(-1),[1,'reply']);
  birds[0].callRequested=true;tick();
  birds.splice(0,2,...birds.map(b=>({...b})));
  tick(13);
  assert.deepEqual(heard.slice(2),[[0,'call'],[0,'call']]);
});

test('the local launcher serves each trail recording and the call scheduler',()=>{
  const json=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
  const shipped=new Set(json('../../../files.json'));
  const {birds}=json('../data/audio/manifest.json');
  for(const file of ['js/montane/calls.js','data/audio/manifest.json'])
    assert.ok(shipped.has('/experiments/flight/'+file),file);
  for(const kind of ['andean-guan','turquoise-jay']){
    for(const {file} of Object.values(birds[kind]).flat())
      assert.ok(shipped.has('/experiments/flight/data/audio/'+file),file);
  }
});
