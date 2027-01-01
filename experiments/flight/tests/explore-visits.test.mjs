import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createVisitSession, exploreTarget, separateLandscape } from '../js/explore-visits.js';
import { observationCell, nearestScan } from '../js/sky-observations.js';
import { decodeSequence } from '../js/satellite-weather.js';

const base='https://host.example/cajas-expedition/experiments/flight/?explore';
const player=href=>exploreTarget(href,base);
test('Free Explore keeps the player for supported activities and respects explicit comparisons',()=>{
  assert.equal(player('?watch=atmosphere').kind,'atmosphere');
  assert.equal(player('?watch=water&site=bog').params.get('site'),'bog');
  assert.equal(player('?watch=outcrop&rock=abc').params.get('rock'),'abc');
  for(const kind of ['fishing','five-casts','condor-fishing','cascade','wetland','streambed','riverbend','gravelbar','confluence',
    'montane','ridges','groves','cushions','toreadora-staircase','soldados-headwater',
    'coles-surcu-cascades','rio-cajas-meadow','llaviucu-flight','togllacocha-condor','puya-field','butterfly-bank']){
    assert.equal(player('?watch='+kind).kind,kind);
  }
  assert.equal(player('?watch=osohuaycu&walkView=bar').params.get('walkView'),'bar');
  assert.equal(player('?practice=ruta-flat&ground=wet').kind,'trail');
  assert.equal(player('?practice=flat-landing').params.get('practice'),'flat-landing');
  assert.equal(player('?atlas').kind,'atlas');
  assert.equal(player('?notebook=birds').kind,'notebook');
  assert.equal(player('?watch=wilderness').kind,'wilderness');
  assert.equal(player('?watch=wilderness&site=kayak').params.get('site'),'kayak');
  assert.equal(player('?watch=wetlands&site=east').params.get('site'),'east');
  assert.equal(player('./botanical/index.html').kind,'botanical');
  assert.equal(player('./llaviucu/index.html?stop=jay').params.get('stop'),'jay');
  assert.equal(player('?watch=llaviucu&scenery=after&sceneryView=condor').kind,'mamamag');
  for(const other of ['?watch=osohuaycu&bed=original','?watch=after-rain&stream=original',
    '?watch=atmosphere&renderer=canvas','?watch=llaviucu','?watch=groves&groves=off',
    '?watch=constructor','../index.html?watch=water','https://elsewhere.example/llaviucu/index.html',
    'https://elsewhere.example/cajas-expedition/experiments/flight/?watch=atmosphere']){
    assert.equal(player(other),null,other);
  }
});

test('only variants rebuilding a landscape need a second player',()=>{
  for(const href of ['?watch=mountains&rocks=light','?watch=groves&groves=off',
    '?watch=toreadora-stream&stream=original','?watch=osohuaycu&bed=original']){
    assert.ok(separateLandscape(new URL(href,base).searchParams));
    assert.equal(player(href),null);
  }
  for(const href of ['?watch=groves&site=unidas','?watch=llaviucu&scenery=after','?watch=wetlands&site=west']){
    assert.equal(separateLandscape(new URL(href,base).searchParams),false);
    assert.ok(player(href));
  }
});

test('multiple visits have a single origin, including sky time and walking preferences',()=>{
  let saves=0,restores=0;
  const outing={x:500,z:90,controls:{walkPace:2},sky:{name:'ridge',time:42}};
  let current=structuredClone(outing);
  const session=createVisitSession({
    capture:()=>{saves++;return structuredClone(current);},
    finish:(before,stay)=>{
      restores++;
      current={...structuredClone(before),x:stay?current.x:before.x};
    },
    show:active=>assert.equal(session.active,active),
  });
  session.begin();current.x=3000;current.controls.walkPace=12;current.sky.time=59;
  assert.equal(session.controls.walkPace,2);
  session.begin();assert.deepEqual(current,outing);
  current.x=1700;
  session.leave();session.leave();
  assert.deepEqual(current,outing);
  assert.equal(saves,1);assert.equal(restores,2);
  session.begin();current.x=7500;current.controls.walkPace=5;current.sky.name='storm';
  session.leave(true);
  assert.deepEqual(current,{...outing,x:7500});
  assert.equal(saves,2);assert.equal(session.controls,undefined);
});

test('the observations follow the map grid and choose a real scan, never a blended pixel',()=>{
  const centre=[2880,-2260];
  assert.deepEqual(observationCell({x:2880,z:-2260},centre),[100,100]);
  assert.deepEqual(observationCell({x:2379,z:-2010},centre),[98,100]);
  assert.deepEqual(observationCell({x:-60000,z:60000},centre),[0,199]);
  assert.equal(nearestScan({layer:0,f:.49}),0);
  assert.equal(nearestScan({layer:0,f:.51}),1);
  assert.equal(nearestScan({layer:1,f:1}),2);
});

test('invalid local weather metadata cannot introduce invalid lighting or readouts',async()=>{
  const data=await readFile(new URL('../data/atmosphere/sunset.bin',import.meta.url));
  const n=data.readUInt32LE(0);
  const meta=JSON.parse(data.subarray(4,n+4));
  meta.name='recent';
  for(const bad of [{cloudPercent:500},{medianTop:-10},{cloudPercent:null}]){
    const frame=meta.frames[0];
    meta.frames[0]={...frame,...bad};
    const header=Buffer.from(JSON.stringify(meta));
    const payload=Buffer.concat([Buffer.alloc(4),header,data.subarray(n+4)]);
    payload.writeUInt32LE(header.length,0);
    assert.throws(()=>decodeSequence(Uint8Array.from(payload).buffer,'recent'),/Incomplete/);
    meta.frames[0]=frame;
  }
});
