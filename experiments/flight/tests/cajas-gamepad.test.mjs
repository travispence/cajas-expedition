import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeGamepadInput, gamepadLookDelta, remoteCode } from '../js/cajas-gamepad.js';

function frame({ move = { x: 0, y: 0 }, look = { x: 0, y: 0 }, actions = {}, status = 'ready' } = {}) {
  return { move, look, actions, status };
}

function near(actual, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} should equal ${expected}`);
}

test('missing or inactive controller preserves keyboard and touch input', () => {
  const keyboard = { forward: 0.4, strafe: -1, turn: 0, pitch: 0.2, boost: true };
  for (const state of [null, frame({ status: 'disconnected' }), frame({ status: 'suspended' }), frame({ status: 'unsupported' })]) {
    const result = mergeGamepadInput('walk', keyboard, state);
    assert.deepEqual(result, keyboard);
    assert.notEqual(result, keyboard);
  }
});

test('walking retains partial stick magnitude and maps forward and look-up signs', () => {
  const result = mergeGamepadInput('walk', {}, frame({
    move: { x: 0.3, y: -0.4 },
    look: { x: -0.2, y: -0.6 },
  }));
  near(result.forward, 0.4);
  near(result.strafe, 0.3);
  near(Math.hypot(result.forward, result.strafe), 0.5);
  near(result.turn, -0.2);
  near(result.pitch, 0.6);
});

test('keyboard and controller directions combine, cancel, and clamp to unit range', () => {
  const result = mergeGamepadInput('walk', {
    forward: 1, strafe: -1, turn: 0.5, pitch: -0.5,
  }, frame({ move: { x: -1, y: 1 }, look: { x: 0.8, y: 0.8 } }));
  assert.equal(result.forward, 0);
  assert.equal(result.strafe, -1);
  assert.equal(result.turn, 1);
  assert.equal(result.pitch, -1);
});

test('boost works from either keyboard or controller without requiring both', () => {
  assert.equal(mergeGamepadInput('walk', { boost: true }, frame()).boost, true);
  assert.equal(mergeGamepadInput('walk', { boost: false }, frame({ actions: { boost: true } })).boost, true);
  assert.equal(mergeGamepadInput('walk', {}, frame()).boost, false);
});

test('flight steering uses the left stick while right-stick look remains separate', () => {
  const result = mergeGamepadInput('flight', {}, frame({
    move: { x: 0.35, y: -0.5 }, look: { x: -1, y: 1 },
  }));
  near(result.turn, 0.35);
  near(result.pitch, 0.5);
  near(result.lift, 0);
  const lookOnly = mergeGamepadInput('flight', {}, frame({ look: { x: 1, y: -1 } }));
  near(lookOnly.turn, 0);
  near(lookOnly.pitch, 0);
});

test('flight lift buttons oppose one another and combine with keyboard lift', () => {
  assert.equal(mergeGamepadInput('flight', {}, frame({ actions: { ascend: true } })).lift, 1);
  assert.equal(mergeGamepadInput('flight', {}, frame({ actions: { descend: true } })).lift, -1);
  assert.equal(mergeGamepadInput('flight', {}, frame({ actions: { ascend: true, descend: true } })).lift, 0);
  assert.equal(mergeGamepadInput('flight', { lift: 1 }, frame({ actions: { descend: true } })).lift, 0);
  assert.equal(mergeGamepadInput('flight', { lift: 1 }, frame({ actions: { ascend: true } })).lift, 1);
});

test('flap and boost are held actions and preserve keyboard input', () => {
  const fromKeyboard = mergeGamepadInput('flight', { flap: true, boost: true }, frame());
  assert.equal(fromKeyboard.flap, true);
  assert.equal(fromKeyboard.boost, true);
  const fromController = mergeGamepadInput('flight', {}, frame({ actions: { flap: true, boost: true } }));
  assert.equal(fromController.flap, true);
  assert.equal(fromController.boost, true);
});

test('merge does not mutate either input object', () => {
  const keyboard = Object.freeze({ forward: 1, boost: false, custom: 'preserve' });
  const state = Object.freeze({
    status: 'ready',
    move: Object.freeze({ x: 0.5, y: -0.5 }),
    look: Object.freeze({ x: 0.1, y: -0.1 }),
    actions: Object.freeze({ boost: true }),
  });
  const result = mergeGamepadInput('walk', keyboard, state);
  assert.equal(result.custom, 'preserve');
  assert.equal(keyboard.boost, false);
  assert.equal(state.move.y, -0.5);
});

test('unrecognized modes preserve keyboard input instead of applying flight controls', () => {
  const keyboard = { turn: 0.3, custom: 2 };
  assert.deepEqual(mergeGamepadInput('orbit', keyboard, frame({ move: { x: 1, y: 1 } })), keyboard);
});

test('malformed ready-frame axes and numeric keyboard fields remain finite and bounded', () => {
  const state = frame({ move: { x: NaN, y: Infinity }, look: { x: 200, y: undefined } });
  const keyboard = { forward: NaN, strafe: Infinity, turn: -Infinity, pitch: NaN, lift: NaN };
  for (const mode of ['walk', 'flight']) {
    const result = mergeGamepadInput(mode, keyboard, state);
    const controls = mode === 'walk' ? ['forward', 'strafe', 'turn', 'pitch'] : ['turn', 'pitch', 'lift'];
    for (const control of controls) {
      assert.ok(Number.isFinite(result[control]), `${mode}.${control} must be finite`);
      assert.ok(Math.abs(result[control]) <= 1, `${mode}.${control} must be bounded`);
    }
  }
});

test('free-look direction and rate scale with elapsed seconds', () => {
  const state = frame({ look: { x: 0.5, y: -0.75 } });
  const first = gamepadLookDelta(state, 1 / 60);
  const second = gamepadLookDelta(state, 1 / 30);
  near(first.yaw, 0.5 * 1.5 / 60);
  near(first.pitch, 0.75 * 1.1 / 60);
  near(second.yaw, first.yaw * 2);
  near(second.pitch, first.pitch * 2);
});

test('free-look clamps slow frames and ignores invalid or negative elapsed time', () => {
  const state = frame({ look: { x: 1, y: -1 } });
  assert.deepEqual(gamepadLookDelta(state, 10), gamepadLookDelta(state, 0.1));
  for (const dt of [-1, NaN, Infinity, undefined]) {
    const delta = gamepadLookDelta(state, dt);
    near(delta.yaw, 0);
    near(delta.pitch, 0);
  }
});

test('free-look handles sensitivity limits, malformed axes and inactive frames', () => {
  const state = frame({ look: { x: 1, y: -1 } });
  near(gamepadLookDelta(state, 0.1, 2).yaw, 0.3);
  near(gamepadLookDelta(state, 0.1, 8).yaw, 0.6);
  near(gamepadLookDelta(state, 0.1, -1).yaw, 0);
  near(gamepadLookDelta(state, 0.1, NaN).yaw, 0.15);
  const malformed = gamepadLookDelta(frame({ look: { x: NaN, y: Infinity } }), 0.1);
  near(malformed.yaw, 0);
  near(malformed.pitch, 0);
  assert.deepEqual(gamepadLookDelta(null, 1), { yaw: 0, pitch: 0 });
  assert.deepEqual(gamepadLookDelta(frame({ status: 'unsupported' }), 1), { yaw: 0, pitch: 0 });
});

test('remote directions steer independently of menu actions and up boosts only in slalom',()=>{
  for(const racing of [false,true]){
    assert.equal(remoteCode('left',racing),'ArrowLeft');
    assert.equal(remoteCode('right',racing),'ArrowRight');
    assert.equal(remoteCode('flap',racing),null);
    assert.equal(remoteCode('back',racing),null);
  }
  assert.equal(remoteCode('up',false),'KeyW');
  assert.equal(remoteCode('down',false),'KeyS');
  assert.equal(remoteCode('up',true),'boost');
  assert.equal(remoteCode('down',true),null);
});
