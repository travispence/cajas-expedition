import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleWeather, paintWeatherColours } from '../js/weather.js';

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
