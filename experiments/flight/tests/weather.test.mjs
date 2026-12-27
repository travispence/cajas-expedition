import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleWeather, paintWeatherColours } from '../js/weather.js';
import { clockMinutes, conditions, FLOW, FRONT_SPEED, PERIOD, phaseAt, strikesFor, thunderAt, thunderTrack, weatherAt } from '../js/weather-field.js';
import { boltSegments } from '../js/lightning.js';
import { volumeBudget } from '../js/weather-volume.js';

const origin={x:3380,z:-2270};
const eye={...origin,y:1010};
const strikes=strikesFor(origin,(x,z)=>900+x*.06+z*.02);
const at=(time,overrides={})=>weatherAt({time,hour:16.25,origin,eye,strikes,...overrides});

test('the automatic storm passes continuously and clears before sunset',()=>{
  let before=sampleWeather(15.25,0);
  assert.equal(before.rain,0);
  for(let second=1;second<=135;second++){
    const now=sampleWeather(15.25+second/32,second);
    for(const key of ['cover','rain','hail','rainbow','day','gold']){
      assert.ok(now[key]>=0 && now[key]<=1);
      assert.ok(Math.abs(now[key]-before[key])<.26);
    }
    before=now;
  }
  assert.equal(sampleWeather(16,38).rain,1);
  assert.equal(sampleWeather(16,46).hail,1);
  assert.equal(sampleWeather(17,65).rainbow,1);
  assert.equal(sampleWeather(17,135).rain,0);
});
test('clock wraps, rainbows need low sun and only evening light counts for photography',()=>{
  assert.equal(sampleWeather(24,30).day,0);
  assert.equal(sampleWeather(30,30).hour,6);
  assert.equal(clockMinutes(sampleWeather(17.3,68).hour),17*60+18);
  assert.equal(clockMinutes(23.9999),1439);
  assert.equal(clockMinutes(24),0);
  for(const hour of [12,23])assert.equal(sampleWeather(hour,60,'clearing').rainbow,0);
  assert.equal(sampleWeather(17,38,'clear').sunset,true);
  assert.equal(sampleWeather(7,38,'clear').sunset,false);
  assert.equal(sampleWeather(17,38).sunset,false);
  assert.equal(sampleWeather(17,38,'hail').hail,1);
});
test('living sky ground bounce dims and cools after dark instead of keeping daytime tan',()=>{
  const noon=paintWeatherColours(sampleWeather(12,0,'clear'));
  assert.equal(noon.ground.getHex(),0x665a43);
  const night=paintWeatherColours(sampleWeather(0,0,'clear'));
  assert.ok(night.ground.r<night.horizon.r && night.ground.b>night.ground.r);
  assert.ok(night.ground.r<.02,'night bounce must not glow warm against dark hills');
  assert.ok(night.plants.r<.03 && night.plants.b>night.plants.r,'unlit painted crowns dim to moonlit indigo at midnight');
});

test('rain wets the ground and the clearing leaves a film even outside rainbow hours',()=>{
  assert.equal(sampleWeather(12,0).wetness,0);
  assert.equal(sampleWeather(12,38).wetness,1);
  assert.ok(sampleWeather(12,80).wetness>sampleWeather(12,94).wetness);
  assert.equal(sampleWeather(12,104).wetness,0);
  assert.equal(sampleWeather(12,38,'clear').wetness,0);
  assert.equal(sampleWeather(1,0,'clearing').wetness,sampleWeather(17,0,'clearing').wetness);
  for(const front of ['rain','storm','hail'])assert.ok(sampleWeather(12,0,front).wetness>.8);
});

test('the front advances over a fixed map, with rain below and open air above',()=>{
  const downstream={x:eye.x+FLOW.x*FRONT_SPEED*12,y:eye.y,z:eye.z+FLOW.z*FRONT_SPEED*12};
  assert.equal(phaseAt(38,origin,downstream),26);
  assert.equal(at(38,{eye:downstream}).rain,at(26).rain);
  assert.equal(at(50,{eye:downstream}).rainHere,1);
  assert.equal(at(38,{eye:downstream,front:'clear'}).rain,0);
  assert.equal(at(0,{eye:downstream,front:'hail'}).hailHere,1);
  assert.ok(at(38).wind.speed>at(0).wind.speed);
  assert.ok(at(38).convection<at(0).convection);
  const above=at(46,{eye:{...eye,y:3620}});
  assert.equal(conditions(above),'Above the clouds');
  assert.equal(above.rainHere+above.hailHere,0);
  assert.equal(above.wetness,1);
  assert.equal(above.hail,1);
});

test('a strike stays on the same ground and replays the same branches',()=>{
  const {strike}=at(32);
  const fromShore=at(32,{eye:{x:3135,z:-2250,y:919}}).strike;
  assert.equal(strike.y,900+strike.x*.06+strike.z*.02);
  assert.deepEqual(strike,fromShore);
  assert.deepEqual(boltSegments(strike),boltSegments(at(32+PERIOD).strike));
  assert.ok(at(32.2).strike.flash<strike.flash);
  assert.equal(at(33).strike,null);
  for(const frame of [at(32,{lightning:false}),at(32,{front:'clear'}),at(32,{front:'rain'})]){
    assert.equal(frame.strike,null);
    assert.equal(frame.flash,0);
  }
});

test('one thunder roll follows each wave, including across pauses and moving listeners',()=>{
  const track=thunderTrack();
  const step=(t,pos=eye,opts={})=>track.advance({...at(t),playing:true,revision:1,...opts},pos);
  const strike=at(32).strike;
  const {distance,at:arrival}=thunderAt(strike,eye);
  assert.ok(Math.abs(arrival-32-distance/343)<1e-8);
  assert.equal(step(32),undefined);
  assert.equal(step(32.2),undefined);
  assert.equal(step(arrival-.01),undefined);
  assert.equal(step(arrival,eye,{playing:false}),undefined);
  assert.equal(step(arrival).id,strike.id);
  assert.equal(step(arrival+.1),undefined);
  step(32+PERIOD);
  const closer={...eye,x:strike.x,z:strike.z};
  const moving=step(arrival-1+PERIOD,closer);
  assert.equal(moving.id,strike.id);
  assert.ok(moving.distance<distance);
});

test('seeking, a stream lesson, or leaving the sky cancels a pending thunder roll',()=>{
  for(const interruption of [{revision:2},{replay:true},{storm:false},null]){
    const track=thunderTrack();
    track.advance({...at(32),revision:1,playing:true},eye);
    track.advance(interruption && {...at(33),revision:1,playing:true,...interruption},eye);
    assert.equal(track.advance({...at(39),revision:1,playing:true},eye),undefined);
  }
});

test('volume work is capped on large, portrait and compact displays',()=>{
  assert.deepEqual(volumeBudget(3840,2160,'high',false),[768,432,48]);
  assert.deepEqual(volumeBudget(1080,1920,'high',true),[216,384,24]);
  assert.deepEqual(volumeBudget(390,844,'high',false),[177,384,24]);
  assert.deepEqual(volumeBudget(1280,720,'low',false),[288,162,18]);
  assert.deepEqual(volumeBudget(240,135,'low',true),[240,135,18]);
});

test('animals seek reachable shelter, yield to a hiker and continue when the squall passes',async()=>{
  const {think}=await import('../js/fauna/brain.js');
  const {FAUNA}=await import('../js/fauna/species.js');
  const animal=()=>({speciesId:'deer',profile:FAUNA.deer,visual:{},home:{x:0,z:0,r:14},
    x:0,z:0,heading:0,vary:{timing:1,wary:1},state:'graze',stateT:2});
  const world={livingSky:at(38),sampleHeight:()=>0,canopyCover:x=>x>1?1:0};
  const ctx={world,food:{now:10},walkable:()=>true,pathClear:()=>true};
  const doe=animal();
  think(doe,ctx);
  assert.equal(doe.state,'shelter');
  assert.ok(doe.target.x>1 && Math.hypot(doe.target.x,doe.target.z)<=7.001);
  Object.assign(doe,doe.target);
  think(doe,ctx);
  assert.equal(doe.state,'hunker');
  think(doe,{...ctx,observer:{x:doe.x+2,z:doe.z}});
  assert.equal(doe.state,'flee');
  const blocked=animal();
  think(blocked,{...ctx,pathClear:()=>false});
  assert.equal(blocked.state,'hunker');
  const directed={...animal(),state:'manual',duration:8};
  think(directed,ctx);
  assert.equal(directed.state,'manual');
  world.livingSky=at(73);
  think(blocked,ctx);
  assert.equal(blocked.state,'idle');
});
