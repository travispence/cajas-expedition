import test from 'node:test';
import assert from 'node:assert/strict';
import { padFamily, padLabels, usePad, currentPad } from '../js/pad-labels.js';
import { makeHaptics } from '../js/haptics.js';
import { createMenuPad } from '../js/panel-navigation.js';

test('printed names follow the controller in hand', () => {
  const pro = padLabels('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)');
  assert.deepEqual([pro.family, pro.flap, pro.back, pro.cycleCamera, pro.toggleMode], ['nintendo', 'B', 'A', 'Y', 'X']);
  assert.deepEqual([pro.descend, pro.ascend, pro.objective, pro.boost], ['L', 'R', 'ZL', 'ZR']);
  const xbox = padLabels('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)');
  assert.deepEqual([xbox.flap, xbox.back, xbox.cycleCamera, xbox.toggleMode], ['A', 'B', 'X', 'Y']);
  assert.equal(padFamily('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'playstation');
  assert.equal(padLabels('Test controller').flap, 'Bottom');
  assert.equal(padLabels('Test controller').button('flap'), 'Bottom button');
  assert.equal(usePad('Nintendo Switch Pro Controller'), currentPad());
  assert.equal(currentPad().family, 'nintendo');
  usePad('');
});
test('rumble reaches the active pad only and stops with the setting', () => {
  const played = [], timers = [];
  const pad = index => ({ index, vibrationActuator: { playEffect: (type, effect) => { played.push([index, type, effect.duration]); return Promise.resolve(); } } });
  let index = 1, enabled = true;
  const haptics = makeHaptics({ index: () => index, enabled: () => enabled, getGamepads: () => [pad(0), pad(1), null], later: run => timers.push(run) });
  assert.equal(haptics.play('shutter'), true);
  assert.deepEqual(played.map(p => p[0]), [1]);
  enabled = false;
  timers.forEach(run => run());
  assert.equal(played.length, 1, 'the second pulse respects a setting changed in between');
  assert.equal(haptics.play('find'), false);
  enabled = true; index = null;
  assert.equal(haptics.play('find'), false);
  index = 0;
  assert.equal(haptics.play('unknown'), false);
  const bare = makeHaptics({ index: () => 0, enabled: () => true, getGamepads: () => [{ index: 0 }] });
  assert.doesNotThrow(() => bare.play('find'));
});

const frame = (move = {}, actions = {}, pressed = actions) => ({ move: { x: 0, y: 0, ...move }, actions, pressed: { ...pressed } });
const steps = result => ['up', 'down', 'left', 'right'].filter(key => result[key]);
test('the stick and D-pad move once, wait, then repeat while held', () => {
  const menu = createMenuPad({ delay: .3, interval: .1 });
  assert.deepEqual(steps(menu.read(frame({ x: .3 }), .016)), [], 'a resting stick does nothing');
  assert.deepEqual(steps(menu.read(frame({ y: 1 }), .016)), ['down']);
  assert.deepEqual(steps(menu.read(frame({ y: 1 }), .1)), []);
  assert.deepEqual(steps(menu.read(frame({ y: 1 }), .25)), ['down']);
  assert.deepEqual(steps(menu.read(frame({ y: 1 }), .11)), ['down']);
  assert.deepEqual(steps(menu.read(frame({ y: 1, x: .9 }), .01)), [], 'leaning toward a corner keeps the same direction');
  assert.deepEqual(steps(menu.read(frame(), .016)), []);
  assert.deepEqual(steps(menu.read(frame({}, { left: true }), .016)), ['left']);
  assert.deepEqual(steps(menu.read(frame({}, { left: true }, {}), .4)), ['left']);
});
test('confirm and back pass through once and never repeat', () => {
  const menu = createMenuPad();
  assert.equal(menu.read(frame({}, { flap: true }), .016).flap, true);
  for (let i = 0; i < 80; i++) assert.ok(!menu.read(frame({}, { flap: true }, {}), .016).flap);
});
