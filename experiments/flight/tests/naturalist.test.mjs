import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from '../vendor/three.module.js';
import { challengeState, observe, snapshot, lakeInFrame } from '../js/naturalist.js';
import { makeThermals, thermalLift } from '../js/soaring.js';
import { courses } from '../js/race-courses.js';
import { SKY_FIGURES } from '../js/night-sky.js';
import { ORIGINAL_BIRDS } from '../js/birds.js';

test('lake streak counts unique names, resets on landing and never resumes from storage',()=>{
  const s=challengeState();
  const fly=n=>{for(let i=0;i<n;i++)observe(s,{kind:'lake',name:String(i)});};
  fly(6);fly(6);
  assert.equal(s.best,6);
  assert.equal(challengeState(snapshot(s)).flight.size,0);
  observe(s,{kind:'land'});
  observe(s,{kind:'lake',name:'6'});
  assert.equal(s.earned.size,0);
  fly(6);
  assert.deepEqual(snapshot(s).earned,['lakes']);
});

test('distinct animal, course and sky records unlock permanent notes once',()=>{
  const s=challengeState({earned:['bogus'],species:['plant'],figures:[null],races:'bad',best:-4});
  assert.deepEqual(observe(s,{kind:'photo',ids:['bear','bear','plant']}),['bear']);
  assert.deepEqual(observe(s,{kind:'photo',ids:['bear',...ORIGINAL_BIRDS]}),[]);
  assert.deepEqual(observe(s,{kind:'photo',ids:['deer'],sunsetLake:true}),['wild','gold']);
  for(const {id} of courses)observe(s,{kind:'race',id});
  for(const {id} of SKY_FIGURES.slice(0,2))observe(s,{kind:'sky',id});
  observe(s,{kind:'grove'});
  assert.deepEqual(snapshot(challengeState(snapshot(s))).earned,['bear','wild','gold','wings','night','grove']);
});

test('training core supports sustained lift above 5000 m and powered climbs do not qualify',()=>{
  const s=challengeState();
  const [core]=makeThermals({width:10,depth:10,baseElevation:3000,sampleBase:()=>850});
  const event={kind:'soar',altitude:5000,gain:100,climbing:true,lift:0};
  assert.deepEqual(observe(s,event),[]);
  event.lift=thermalLift(core,{...core,y:2000});
  assert.deepEqual(observe(s,event),['lift']);
});

test('a sunset photo needs visible water inside the actual crop',()=>{
  const camera=new PerspectiveCamera(58,1,.1,8000);
  camera.position.y=20;
  camera.updateMatrixWorld();
  const land={width:1000,depth:1000,sampleWaterLevel:(x,z)=>z< -30?0:undefined,sampleHeight:()=>-1};
  const frame={x:0,y:.5,width:1,height:.5};
  assert.equal(lakeInFrame(camera,frame,land),true);
  assert.equal(lakeInFrame(camera,{...frame,y:0},land),false);
  assert.equal(lakeInFrame(camera,frame,{...land,sampleHeight:()=>23}),false);
});
