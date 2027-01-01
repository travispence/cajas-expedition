import test from 'node:test';
import assert from 'node:assert/strict';
import {loadPreferences, savePreferences, sanitizePreferences} from '../js/preferences.js';
import { createAutoQuality, autoLevels, sceneryQuality } from '../js/auto-quality.js';

test('devices capped at 30 fps hold medium quality and full overlays instead of stepping down', () => {
  const auto = createAutoQuality();
  assert.equal(auto.state().level, 2);
  assert.equal(auto.state().detail, 'medium');
  for (let i = 0; i < 30; i++) {
    const res = auto.sample(29.6, 1.25);
    assert.equal(res.levelChanged, false);
    assert.equal(res.level, 2);
    assert.equal(res.detail, 'medium');
    assert.equal(res.simpleOverlays, false);
  }
});

test('a single slow window recovers, while sustained sub-26 fps steps down one tier with cooldown', () => {
  const auto = createAutoQuality();
  // One 1.2s hitch at 23 fps followed by 30 fps should not downgrade.
  assert.equal(auto.sample(23, 1.2).level, 2);
  assert.equal(auto.sample(30, 1.2).level, 2);
  assert.equal(auto.state().simpleOverlays, false);

  // Two consecutive slow windows (>= 2.3 s) step down from level 2 to 1.
  assert.equal(auto.sample(22, 1.2).level, 2);
  const dropped = auto.sample(22, 1.2);
  assert.equal(dropped.level, 1);
  assert.equal(dropped.detail, 'low');
  assert.equal(dropped.detailChanged, true);
  assert.equal(dropped.simpleOverlays, true);

  // Fast frames during the 35 s recovery window clear simple overlays after 12 s
  // without bouncing back up to medium prematurely.
  for (let t = 0; t < 10; t++) auto.sample(60, 1.3);
  assert.equal(auto.state().simpleOverlays, false);
  assert.equal(auto.state().level, 1);

  // Once cooldown expires (22 s left), sustained 60 fps steps up to medium, then high after 12 s more.
  for (let t = 0; t < 17; t++) auto.sample(60, 1.3);
  assert.equal(auto.state().level, 2);
  assert.equal(auto.state().detail, 'medium');
  for (let t = 0; t < 10; t++) auto.sample(60, 1.3);
  assert.equal(auto.state().level, autoLevels.length - 1);
  assert.equal(auto.state().detail, 'high');
});

test('acute stalls drop straight to the lowest tier and pause clears partial timers', () => {
  const auto = createAutoQuality();
  auto.sample(22, 1.5);
  auto.pause();
  assert.equal(auto.sample(22, 1.5).level, 2, 'pause resets partial slow accumulation');

  const emergency = auto.sample(14, 1.2);
  assert.equal(emergency.level, 0);
  assert.equal(emergency.detail, 'low');
  assert.equal(emergency.simpleOverlays, true);

  const tv = createAutoQuality({ androidTv: true });
  assert.equal(tv.state().level, 1);
  assert.equal(tv.state().simpleOverlays, true);
  for (let i = 0; i < 15; i++) tv.sample(60, 1.2);
  assert.equal(tv.state().level, 2, 'Android TV caps at medium');
  assert.equal(tv.state().simpleOverlays, true);
});

test('the lens can prepare during a sustained automatic rise without changing detail early', () => {
  const auto=createAutoQuality();
  for(let i=1;i<=12;i++){
    const reading=auto.sample(60,1);
    assert.equal(reading.prepareHigh,i>=6&&i<12);
    assert.equal(reading.detail,i<12?'medium':'high');
  }
  auto.select('auto');
  assert.ok(auto.sample(60,7).prepareHigh);
  auto.pause();
  assert.ok(!auto.sample(60,1).prepareHigh);
  auto.sample(60,4);
  assert.ok(!auto.sample(30,2).prepareHigh);
  assert.ok(!auto.sample(60,2).prepareHigh);
  for(const preset of ['low','medium','high']){
    auto.select(preset);
    assert.ok(!auto.sample(60,9).prepareHigh);
  }
  const tv=createAutoQuality({androidTv:true});
  for(let i=0;i<30;i++)assert.ok(!tv.sample(60,1).prepareHigh);
});

test('layer choices survive reloads and leave automatic resolution independent',()=>{
  const old=sanitizePreferences({quality:'high',vegetation:true,shadowDetail:'invalid',waterDetail:true});
  assert.deepEqual(sceneryQuality('medium',old),{vegetation:'medium',water:'medium',shadows:true});
  const storage={setItem(k,v){this[k]=v;},getItem(k){return this[k];}};
  const settings={...old,shadowDetail:'high',waterDetail:'low',vegetationDetail:'auto'};
  assert.ok(savePreferences(settings,storage));
  const saved=loadPreferences(storage);
  const auto=createAutoQuality();
  const slow=auto.sample(13,1);
  assert.equal(slow.detail,'low');
  assert.deepEqual(sceneryQuality(slow.detail,saved),{vegetation:'low',water:'low',shadows:true});
  assert.deepEqual(sceneryQuality('high',saved),{vegetation:'high',water:'low',shadows:true});
  assert.deepEqual(sceneryQuality('high',{vegetationDetail:'low',shadowDetail:'low'}),
    {vegetation:'low',water:'high',shadows:false});
});
