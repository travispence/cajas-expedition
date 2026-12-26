import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from '../vendor/three.module.js';
import { fitShorelines } from '../js/shoreline.js';
import { advanceTealSwimming, createLagoonWildlife } from '../js/lagoon-wildlife.js';
import { sanitizePreferences } from '../js/preferences.js';

const dataPath = name => new URL('../data/' + name, import.meta.url);
const json = async name => JSON.parse(await readFile(dataPath(name)));
const meta = await json('terrain.json');
const shoreline = await json('shorelines.json');
const { nx, ny, cell } = meta;
const halfWidth = (nx - 1) * cell / 2;
const halfDepth = (ny - 1) * cell / 2;
const heights = new Float32Array(nx * ny);
const terrainBytes = await readFile(dataPath('terrain.bin'));
const terrain = new DataView(terrainBytes.buffer, terrainBytes.byteOffset, terrainBytes.byteLength);
for (let i = 0; i < heights.length; i++) heights[i] = (terrain.getUint16(i * 2, true) & 0x7fff) * .25;
const fitted = fitShorelines(shoreline, meta, heights, new Uint8Array(nx * ny));
const grid = (x, z) => [(x + halfWidth) / cell, (halfDepth - z) / cell];
const world = {
  lakes: meta.lakes.map((lake, i) => ({ ...lake, worldY: fitted.levels[i] - 3000 })),
  sampleWater: (x, z) => fitted.waterAt(...grid(x, z)) !== undefined,
  sampleHeight(x, z) {
    const [gx, gy] = grid(x, z);
    const ix = Math.floor(gx), iy = Math.floor(gy);
    const terrainHeight = fitted.heightAt(gx, gy, ix, iy, gx - ix + gy - iy <= 1 ? 0 : 1)
      ?? heights[Math.round(gy) * nx + Math.round(gx)];
    return terrainHeight - 3000;
  },
};

async function example(t, density, software = false) {
  t.mock.method(globalThis, 'fetch', async url => new Response(await readFile(url)));
  const camera = new THREE.PerspectiveCamera(65, 1.6);
  const wildlife = createLagoonWildlife(new THREE.Scene(), camera, world, { density, software });
  const { position, subject } = wildlife.prepareObservation(0);
  camera.position.copy(position).add(new THREE.Vector3(0, 1, 0));
  camera.lookAt(subject.x, subject.y, subject.z);
  const step = (time, pilot = position, exploring = true) => {
    wildlife.update(.05, time, pilot, exploring);
    return wildlife.diagnostics();
  };
  for (let i = 0; i < 50; i++) {
    if (step(0).flock.length) return { wildlife, position, step };
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  assert.fail('Teal model did not load');
}

test('teal count defaults conservatively and rejects a malformed stored count', () => {
  assert.equal(sanitizePreferences().tealCount, 8);
  assert.equal(sanitizePreferences({ tealCount: 32 }).tealCount, 32);
  assert.equal(sanitizePreferences({ tealCount: 500 }).tealCount, 8);
});

test('increasing flock density schedules arrivals and landings on fitted water', async t => {
  const { wildlife, step } = await example(t, 2);
  assert.equal(step(0).flock.filter(duck => duck.state === 'swim').length, 2);
  wildlife.setDensity(32);
  const visited = new Set();
  let flock;
  for (let time = .05; time < 62; time += .05) {
    ({ flock } = step(time));
    for (const duck of flock) {
      visited.add(duck.state);
      if (duck.state !== 'swim') continue;
      assert(world.sampleWater(duck.x, duck.z));
      for (const other of flock) {
        if (other.id === duck.id || (other.state !== 'swim' && other.state !== 'landing')) continue;
        assert.ok(Math.hypot(duck.x-other.x,duck.y-other.y,duck.z-other.z)>=.49);
      }
    }
  }
  assert(visited.has('approach'));
  assert(visited.has('landing'));
  assert.equal(flock.length, 32);
  assert.equal(flock.filter(duck => duck.state === 'swim').length, 32);
  wildlife.setDensity(2);
  assert.equal(step(62).flock.length, 2);
});

test('a spooked duck takes off, leaves, then flies back before rejoining the flock', async t => {
  const { position, step } = await example(t, 2);
  const visitor = new THREE.Vector3(position.x - 5, position.y, position.z);
  const states = [];
  for (let time = .05; time < 70; time += .05) {
    const state = step(time, time < .6 ? visitor : position).flock[0].state;
    if (states.at(-1) !== state) states.push(state);
  }
  assert.deepEqual(states, ['takeoff', 'flight', 'away', 'approach', 'landing', 'swim']);
});

test('Canvas presents the same visible teal photo subjects without a wake mesh', async t => {
  const { wildlife, step } = await example(t, 2, true);
  step(.1);
  const subjects = [...wildlife.photoTargets()];
  assert.ok(subjects.length > 0);
  for (const target of subjects) {
    assert.equal(target.place,'Toreadora');
    assert.equal(target.state,'swim');
    assert.ok(world.sampleWater(target.center.x,target.center.z));
    assert.ok(target.objects.length > 0);
  }
});

const morningSwimmer = (x,z,heading) => ({ x, z, heading, speed:.68, stroke:0, targetHeading:heading, targetSpeed:.68 });

test('predictive swimming lets opposing teals pass with continuous headings and no contact', () => {
  const swimmers = [morningSwimmer(-.94,0,0), morningSwimmer(.94,0,Math.PI)];
  let nearest = Infinity, response = 0;
  for (let frame=1;frame<=420;frame++) {
    const [a,b]=swimmers;
    a.targetHeading=Math.atan2(-a.z,4-a.x);
    b.targetHeading=Math.atan2(-b.z,-4-b.x);
    const headings=swimmers.map(bird=>bird.heading);
    advanceTealSwimming(swimmers,{sampleWater:()=>true},frame/60);
    nearest=Math.min(nearest,Math.hypot(a.x-b.x,a.z-b.z));
    response=Math.max(response,a.pairResponse,b.pairResponse);
    swimmers.forEach((bird,i)=>assert.ok(Math.abs(bird.heading-headings[i])<.046));
  }
  assert.ok(nearest>.75, `opposing ducks came within ${nearest} m`);
  assert.ok(response>.4);
  assert.ok(swimmers[0].x>3&&swimmers[1].x<-3, 'both birds continued on through the opening');
});

test('a swimmer follows the wet opening instead of crossing dense reeds or stalling at the edge', () => {
  const shore={sampleWater:(_x,z)=>z>=0&&z<2.5,shoreHabitat:{densityAt:(x,z)=>x>1.6&&x<3&&z<1.05?.94:0}};
  const bird=morningSwimmer(0,.56,0);
  let avoided=false;
  for (let frame=1;frame<=720;frame++) {
    bird.targetHeading=Math.atan2(.56-bird.z,8.5-bird.x);
    advanceTealSwimming([bird],shore,frame/60);
    assert.ok(shore.sampleWater(bird.x,bird.z));
    assert.ok(shore.shoreHabitat.densityAt(bird.x,bird.z)<.55);
    avoided ||= bird.shoreResponse>.6;
  }
  assert.ok(avoided);
  assert.ok(bird.x>5.4 && bird.z<1.3);
});

test('lagoon tracks and arrivals match across frame rates and pause while out of range', async t => {
  const a=await example(t,8), b=await example(t,8);
  let f30,f120,previous,approachSteps=0;
  for(let frame=1;frame<=3600;frame++) {
    f120=b.step(frame/120);
    if(frame%4===0) f30=a.step(frame/120);
    if(previous&&frame%2===0){
      for(const bird of f120.flock){
        const prior=previous[bird.id];
        if(prior.state==='approach'&&bird.state==='landing'){
          approachSteps++;
          assert.ok(Math.hypot(bird.x-prior.x,bird.y-prior.y,bird.z-prior.z)<.16);
        }
        if(prior.state==='landing'&&bird.state==='swim') {
          assert.ok(Math.hypot(bird.x-prior.x,bird.y-prior.y,bird.z-prior.z)<.04);
        }
      }
    }
    if(frame%2===0) previous=f120.flock;
  }
  assert.ok(approachSteps>0);
  assert.equal(f120.simulationTime,30);
  assert.equal(f120.simulationTime,f30.simulationTime);
  f120.flock.forEach((bird,i)=>{
    assert.equal(bird.id,i);
    assert.equal(bird.state,f30.flock[i].state);
    assert.ok(Math.hypot(bird.x-f30.flock[i].x,bird.z-f30.flock[i].z)<1e-6);
  });
  assert.deepEqual(a.step(31,a.position,false).flock,[]);
  const resumed=a.step(80);
  assert.equal(resumed.simulationTime,f30.simulationTime);
  assert.deepEqual(resumed.flock,f30.flock);
  assert.deepEqual(a.step(80+1/30).flock,b.step(30+1/30).flock);
});

test('the guide can follow a real teal from outside the lake without creating a second flock', async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)));
  const camera=new THREE.PerspectiveCamera(55,1.6);
  const lagoon=createLagoonWildlife(new THREE.Scene(),camera,world,{density:2});
  const pilot=new THREE.Vector3(0,1200,0);
  const teal=await lagoon.watchFlock();
  assert.ok(Number.isFinite(teal.y));
  assert.equal(lagoon.watch.describe(teal).species.id,'teal');
  lagoon.watch.pin(teal);
  camera.position.set(teal.x,teal.y+.5,teal.z+2);
  camera.lookAt(teal.x,teal.y,teal.z);
  const frame=(time)=>lagoon.update(.05,time,pilot,false);
  frame(0);
  assert.equal(lagoon.watch.targets().length,2);
  assert.equal(lagoon.watch.targets()[0],teal);
  assert.equal([...lagoon.photoTargets()][0].place,'Toreadora');
  assert.ok(lagoon.watch.trigger(teal,'drift'));
  assert.equal(lagoon.watch.describe(teal).activity,'Drifting');
  lagoon.watch.setTimeScale(.5);
  frame(.1);
  const speed=teal.swim.speed;
  assert.equal([...lagoon.photoTargets()][0].activity,'Drifting');
  assert.equal(lagoon.diagnostics().simulationTime,.05);
  lagoon.watch.setTimeScale(0);
  frame(.2);
  assert.equal(lagoon.diagnostics().simulationTime,.05);
  lagoon.watch.setTimeScale(1);
  lagoon.watch.setCalm(true);
  assert.ok(lagoon.watch.trigger(teal,'swim'));
  frame(.25);
  assert.ok(teal.swim.speed>speed);
  assert.equal(lagoon.watch.describe(teal).activity,'Paddling');
  assert.ok(lagoon.watch.trigger(teal,'flush'));
  frame(.3);
  assert.equal(teal.state,'takeoff');
  assert.equal(lagoon.watch.trigger(teal,'flush'),false);
  lagoon.watch.pin(null);
  frame(.4);
  assert.equal(lagoon.diagnostics().lake,null);
  assert.equal([...lagoon.photoTargets()].length,0);
});
