import assert from 'node:assert/strict';
import test from 'node:test';
import {riverClimate,bar,barBlocks,responseFor} from '../js/after-rain/reach-weather.js';
import {WEST,NORTH,HILL,LAKE,JOIN} from '../js/after-rain/memory.mjs';
import {advancePilot,createPilot} from '../js/motion.js';

const flat=()=>0,dry=()=>false;
test('distinguish lake sources from feeders and sample marshes and grade',()=>{
  const path=[[0,0],[110,0],[200,0]];
  assert.equal(responseFor(path,flat,x=>x===0),LAKE);
  assert.equal(responseFor(path,flat,x=>x===200),HILL);
  assert.equal(responseFor(path,x=>400-x*.2,dry),WEST);
  assert.equal(responseFor(path,flat,dry,x=>x===110?'Herbaceous wetland':''),NORTH);
  assert.equal(responseFor(path,flat,dry,null,{type:'wetland'}),NORTH);
});

test('use the mapped split only in the reconstructed version of Osohuaycu',()=>{
  const line=[[0,0],[10,0],[20,0]];
  const c=riverClimate({profiles:[[[10,0,3650]]]},flat,dry);
  const kind=c.classify(line,21,[0,10,20]);
  assert.equal(kind(9),NORTH);
  assert.equal(kind(11),JOIN);
  assert.equal(c.classify(line,241,[0,10,20])(0),WEST);
  assert.equal(c.classify(line,242,[0,10,20])(10),WEST);
  const standard=riverClimate({},flat,dry);
  assert.equal(standard.classify(line,21,[0,10,20])(11),HILL);
  c.setMinute(13);
  const crest=c.levels.slice();
  c.setMinute(21);
  assert.ok(c.levels[4*NORTH]>crest[4*NORTH] && c.levels[4*WEST]<crest[4*WEST]);
  c.setMinute(13);
  assert.deepEqual(c.levels,crest);
});

test('the game bar stops entry at high water, permits retreat and opens after the peak',()=>{
  const climate=riverClimate({profiles:[[[0,0]]]},flat,dry);
  climate.challenge=true;
  const world={width:18000,depth:13000,sampleHeight:flat,sampleWater:dry,streams:{climate}};
  function approach(){
    return {...createPilot(),mode:'walk',x:bar.x+3.8*bar.skew,y:1.85,z:bar.z+3.8,heading:-Math.atan(bar.skew),walkPace:12};
  }
  const p=approach();
  climate.setMinute(13);
  for(let i=0;i<10;i++)advancePilot(p,{forward:1,boost:true},.02,world);
  assert.ok(p.walkingBlocked && p.z>bar.z+1);
  assert.equal(barBlocks(climate,bar.x,bar.z+.98,bar.x,bar.z+1.15),false);
  climate.setMinute(21);
  for(let i=0;i<16;i++)advancePilot(p,{forward:1},.02,world);
  assert.ok(!p.walkingBlocked && p.z<bar.z-1.55);
  const free=approach();
  climate.challenge=false;
  climate.setMinute(13);
  for(let i=0;i<10;i++)advancePilot(free,{forward:1,boost:true},.02,world);
  assert.ok(!free.walkingBlocked && free.z<bar.z-1.55);
});
