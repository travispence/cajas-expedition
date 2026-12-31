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
test('fishing shortcuts show the physical buttons after a saved controller remap',()=>{
  const p=padLabels('DualSense Wireless Controller',{buttons:{boost:5,ascend:7,flap:3}});
  assert.equal(p.boost,'R1');
  assert.equal(p.ascend,'R2');
  assert.equal(p.say('flap'),'Triangle');
  assert.equal(p.back,'○');
  assert.equal(padLabels('DualSense Wireless Controller').boost,'R2');
});

test('winding, turning a run and slipping drag have distinct controller cues',()=>{
  const effects=[];
  const pad={index:0,vibrationActuator:{playEffect:(_,o)=>effects.push(o)}};
  const h=makeHaptics({index:()=>0,enabled:()=>true,getGamepads:()=>[pad]});
  const state={phase:'fight',time:.5,reelRate:1.8,held:true,wound:0,paid:0,turns:0,pull:.76,tension:.55};
  h.line(state);
  h.line({...state,time:.8,wound:.55});
  h.line({...state,time:1.3,wound:1.2,turns:1});
  h.line({...state,time:3.1,wound:2.2,turns:1,ease:true,tension:1});
  const [reel,turn,drag]=effects;
  assert.ok(reel.duration<turn.duration && turn.duration<drag.duration);
  assert.ok(reel.weakMagnitude<turn.weakMagnitude);
  assert.ok(drag.strongMagnitude>turn.strongMagnitude);
});

test('a bite feels different from a taut line and both respect the vibration setting',()=>{
  const played=[];
  let enabled=true;
  const pad={index:0,vibrationActuator:{playEffect:(_,effect)=>played.push(effect)}};
  const haptics=makeHaptics({index:()=>0,enabled:()=>enabled,getGamepads:()=>[pad]});
  haptics.play('bite');
  haptics.line({phase:'fight',time:2,ease:true,pull:.8,tension:1,turns:0,wound:2,paid:.4});
  assert.equal(played.length,2);
  assert.ok(played[0].weakMagnitude>played[1].weakMagnitude);
  assert.ok(played[0].duration<played[1].duration);
  enabled=false;
  haptics.play('bite');
  assert.equal(played.length,2);
});

test('a line under load pulses by distance, prioritizes a hard run and stops cleanly',()=>{
  const effects=[],stops=[];
  const pad=index=>({index,vibrationActuator:{
    playEffect:(type,e)=>{assert.equal(type,'dual-rumble');effects.push({...e,index})},
    reset:()=>stops.push(index),
  }});
  const pads=[pad(0),pad(1)];
  let on=true,active=1;
  const h=makeHaptics({index:()=>active,enabled:()=>on,getGamepads:()=>pads});
  const s={phase:'fight',time:0,held:true,reelRate:1.55,tension:.55,pull:.34,wound:0,paid:0,turns:0};
  const frame=(time,change={})=>h.line(Object.assign(s,{time},change));
  frame(0);
  frame(.30,{wound:.34});
  const click=effects.at(-1);
  assert.ok(click.weakMagnitude>click.strongMagnitude);
  frame(.65,{wound:.35});
  assert.equal(effects.length,2,'still handle should not tick by elapsed time');
  frame(.70,{wound:.78,tension:.85,pull:.78});
  assert.ok(effects.at(-1).strongMagnitude>click.strongMagnitude);
  frame(.72,{wound:1.09,tension:1.08,ease:true});
  const warning=effects.at(-1);
  assert.ok(warning.duration>100 && warning.strongMagnitude>warning.weakMagnitude);
  frame(.74,{held:false,paid:.24,reelRate:-.87});
  assert.equal(effects.at(-1),warning,'a spool tick must not overwrite a warning');
  frame(1.00,{paid:.60,tension:.79});
  assert.ok(effects.at(-1).duration<warning.duration);
  frame(1.13,{turns:1,ease:false});
  assert.ok(effects.at(-1).weakMagnitude>click.weakMagnitude);
  frame(1.14,{held:true,wound:1.67,reelRate:3.5});
  assert.equal(effects.length,6);
  active=0;
  frame(1.5);
  assert.deepEqual(stops,[1]);
  assert.equal(effects.length,6,'do not replay the hook when another pad takes over');
  assert.ok(effects.slice(0,6).every(e=>e.index===1));
  frame(1.66,{wound:2.05});
  assert.equal(effects.at(-1).index,0);
  on=false;
  const count=effects.length;
  frame(1.7,{wound:2.1});
  assert.equal(effects.length,count);
  assert.deepEqual(stops,[1,0]);
  h.line(null);
  assert.equal(stops.length,2);
});

test('a single motor and a disappearing controller are both safe during a fight',()=>{
  const pulses=[];
  const h=makeHaptics({index:()=>0,enabled:()=>true,getGamepads:()=>[
    {index:0,hapticActuators:[{pulse:(force,ms)=>{pulses.push([force,ms]);return Promise.reject(new Error('removed'))}}]}
  ]});
  h.line({phase:'fight',time:0,turns:0,wound:0,paid:0,pull:.1});
  assert.equal(pulses.length,1);
  assert.ok(pulses[0][0]>0 && pulses[0][0]<=1);
  h.line(null);
  assert.deepEqual(pulses[1],[0,0]);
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
