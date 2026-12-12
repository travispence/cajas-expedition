import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Scene } from '../vendor/three.module.js';
import { createFauna } from '../js/fauna/fauna.js';
import { FAUNA } from '../js/fauna/species.js';
import { think } from '../js/fauna/brain.js';

function simulation(distance) {
  const ctx = {
    food: { now: 1 }, calm: false, animals: [], observer: {x:0,z:distance,vz:0},
    walkable:()=>true, pathClear:()=>true, world:{sampleHeight:()=>0},
  };
  function animal(speciesId, x=0, z=0) {
    const a = { x,z,y:0,heading:0, speciesId, profile:FAUNA[speciesId], vary:{wary:1,timing:1,speed:1},
      visual:{}, state:'graze', stateMin:1, stateT:0, herd:ctx.animals };
    ctx.animals.push(a);
    return a;
  }
  return {ctx,animal};
}

test('approaching, but not retreating, expands the alert radius',()=>{
  const {ctx,animal}=simulation(38);
  const doe=animal('deer');
  ctx.observer.vz=4;
  think(doe,ctx);
  assert.equal(doe.state,'graze');
  ctx.observer.vz=-4;
  think(doe,ctx);
  assert.equal(doe.state,'alert');
});

test('a nearby deer reacts to the first flight after a delay, without a chain reaction',()=>{
  const {ctx,animal}=simulation(16);
  const doe=animal('deer'), other=animal('deer',0,-6), far=animal('deer',0,-27);
  think(doe,ctx);
  assert.equal(doe.state,'flee');
  think(other,ctx);
  assert.equal(other.state,'alert');
  ctx.food.now+=.4;
  think(other,ctx);
  assert.equal(other.state,'flee');
  assert.equal(far.alarmAt,undefined);
  assert.equal(doe.alarmAt,0);
  ctx.observer.z=100;
  other.stateT=3;
  think(other,ctx);
  assert.equal(other.state,'alert');
});

test('the fawn closes a gap and stops short of the doe, respecting impassable ground',()=>{
  const {ctx,animal}=simulation(80);
  const doe=animal('deer'), fawn=animal('deer',6);
  doe.member={role:'Doe'}; fawn.member={role:'Fawn'};
  ctx.pathClear=()=>false;
  think(fawn,ctx);
  assert.equal(fawn.state,'graze');
  ctx.pathClear=()=>true;
  think(fawn,ctx);
  assert.equal(fawn.state,'follow');
  assert.ok(fawn.target.x>1 && fawn.target.x<2);
  fawn.x=1.8;
  think(fawn,ctx);
  assert.equal(fawn.state,'idle');
});

test('rabbits can warn, listen, and escape in successive short bounds',()=>{
  const {ctx,animal}=simulation(9);
  const rabbit=animal('rabbit');
  think(rabbit,ctx);
  assert.equal(rabbit.state,'thump');
  rabbit.stateT=1.6;
  think(rabbit,ctx);
  assert.equal(rabbit.state,'alert');
  ctx.observer.z=5;
  think(rabbit,ctx);
  assert.equal(rabbit.state,'flee');
  const goal=rabbit.target;
  assert.ok(goal.z<0 && Math.hypot(goal.x,goal.z)<=10.01);
  rabbit.x=goal.x;
  rabbit.z=goal.z+.1;
  rabbit.arrived=false;
  think(rabbit,ctx);
  assert.notEqual(rabbit.target,goal);
});

test('the meadow shares the trail roster, keeps the watched group, and releases it on exit',async()=>{
  const roster=JSON.parse(readFileSync(new URL('../data/fauna/roster.json',import.meta.url)));
  const manifest={};
  for(const id of ['rabbit','deer']) manifest[id]={default:'rig',providers:{rig:{type:'articulated',shape:id}}};
  const world={width:20000,depth:20000,sampleWater:()=>false,sampleHeight:()=>0};
  const fauna=createFauna(new Scene(),world,{manifest,roster});
  await fauna.ready;
  const update=(x,z)=>fauna.update(.1,{observer:{x,z,y:0},frameDt:.1});
  update(3005,-2530);
  const first=await fauna.meadow();
  assert.equal(first.member.role,'Doe');
  await Promise.all(roster.entries.map(entry=>entry.spawning));
  assert.deepEqual(fauna.meadowAnimals().map(a=>a.member.role||a.speciesId),['Doe','Fawn','Buck','rabbit','rabbit']);
  assert.equal(await fauna.meadow(),first);
  fauna.watch.pin(first);
  for(let i=0;i<20;i++)update(0,0);
  assert.equal(fauna.animals.length,5);
  fauna.watch.pin(null);
  for(let i=0;i<20;i++)update(0,0);
  assert.equal(fauna.animals.length,0);
  fauna.dispose();
});
