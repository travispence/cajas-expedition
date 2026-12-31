import test from 'node:test';
import assert from 'node:assert/strict';
import { GamepadInput } from '../js/gamepad-input.js';
import { decodeSwitchReport } from '../js/switch-pro.js';

// Synthetic Gamepad API samples exercise input behavior. These checks cannot
// establish Bluetooth compatibility or the mapping of a physical controller.
function pad({ index = 0, id = 'Test controller', mapping = 'standard', axes = [0, 0, 0, 0], buttons = [] } = {}) {
  return {
    index, id, mapping, connected: true,
    axes: [...axes],
    buttons: Array.from({ length: 17 }, (_, i) => {
      const value = buttons[i] ?? 0;
      return { value, pressed: value >= 0.5, touched: value > 0 };
    }),
  };
}

class TrackedTarget extends EventTarget {
  listeners = new Map();
  addEventListener(type, listener, options) {
    super.addEventListener(type, listener, options);
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(listener);
  }
  removeEventListener(type, listener, options) {
    super.removeEventListener(type, listener, options);
    this.listeners.get(type)?.delete(listener);
  }
  get listenerCount() {
    return [...this.listeners.values()].reduce((sum, listeners) => sum + listeners.size, 0);
  }
}

function rig(initial = [pad()], options = {}) {
  const window = new TrackedTarget();
  const document = new TrackedTarget();
  let samples = initial;
  let focused = true;
  let failure = null;
  document.hidden = false;
  document.visibilityState = 'visible';
  document.hasFocus = () => focused;
  window.isSecureContext = true;
  const input = new GamepadInput({
    getGamepads: () => { if (failure) throw failure; return samples; },
    window, document, ...options,
  });
  return {
    input, window, document,
    sample(value) { samples = value; },
    fail(error) { failure = error; },
    focus(value) {
      focused = value;
      window.dispatchEvent(new Event(value ? 'focus' : 'blur'));
    },
    hide(value) {
      document.hidden = value;
      document.visibilityState = value ? 'hidden' : 'visible';
      document.dispatchEvent(new Event('visibilitychange'));
    },
  };
}

function press(controller, index, value = 1) {
  controller.buttons[index] = { value, pressed: value >= 0.5, touched: value > 0 };
}

function near(actual, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} should equal ${expected}`);
}

function neutral(state) {
  assert.equal(state.move.x, 0);
  assert.equal(state.move.y, 0);
  assert.equal(state.look.x, 0);
  assert.equal(state.look.y, 0);
  assert.ok(Object.values(state.actions).every(value => value === false));
  assert.ok(Object.values(state.pressed).every(value => value === false));
}

test('trigger strength follows the active mapping and never leaks through a blocked action',()=>{
  const controller=pad(), {input}=rig([controller]);
  input.update();
  press(controller,7,.72);
  assert.equal(input.update().strength.boost,.72);
  input.setProfile({buttons:{boost:5,ascend:7}});
  assert.equal(input.update().strength.boost,0);
  press(controller,7,0);
  input.update();
  press(controller,5);
  assert.equal(input.update().strength.boost,1);
  input.rearm();
  assert.equal(input.update().strength.boost,0);
  input.dispose();
});

test('the impossible Switch Pro report from the controller check never drives the expedition', () => {
  const controller = pad({ id: 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)' });
  const { input } = rig([controller]);
  input.update();
  controller.axes[0] = 0.63;
  for (const index of [1, 2, 3, 4, 6, 8, 9, 13, 14, 15, 16, 17]) press(controller, index);
  const frame = input.update();
  assert.equal(frame.raw.axes[0], 0.63);
  assert.equal(frame.raw.buttons.filter(Boolean).length, 12);
  neutral(frame);
  assert.equal(frame.status, 'unstable');
  input.dispose();
});

test('Switch Pro waits for continuous neutral input, then passes real movement, chords and one shutter edge', () => {
  const controller = pad({ id: 'Pro Controller Extended Gamepad' });
  let time = 0;
  const { input } = rig([controller], { now: () => time });
  function at(ms) { time = ms; return input.update(); }
  assert.equal(at(0).status, 'centering');
  assert.equal(at(500).status, 'ready');
  controller.axes[1] = -.7;
  press(controller, 7);
  press(controller, 0);
  const walking = at(516);
  assert.ok(walking.move.y < -.5);
  assert.ok(walking.actions.boost && walking.pressed.flap);
  assert.equal(at(530).pressed.flap, false);
  press(controller, 14);
  press(controller, 15);
  neutral(at(540));
  // Plausible fragments between bad packets must not open menus or re-arm motion.
  controller.axes[1] = 0;
  controller.buttons.forEach((_, i) => press(controller, i, 0));
  assert.equal(at(600).status, 'unstable');
  press(controller, 9);
  neutral(at(1050));
  press(controller, 9, 0);
  assert.equal(at(1100).status, 'unstable');
  assert.equal(at(1599).status, 'unstable');
  assert.equal(at(1600).status, 'ready');
  press(controller, 12); press(controller, 15); press(controller, 0);
  const diagonal = at(1616);
  assert.ok(diagonal.pressed.up && diagonal.pressed.right && diagonal.pressed.flap);
  assert.equal(at(1632).pressed.flap, false);
  input.dispose();
});

test('Switch Pro reads only full input reports and ignores timing, charging and sensor bytes at rest', () => {
  const bytes = new Uint8Array(63);
  // Start of an actual USB payload with the report ID removed.
  bytes.set([0xc5, 0x71, 0, 0x80, 0, 0xca, 0xc7, 0x7c, 0x9f, 0x97, 0x82, 0x09]);
  const view = new DataView(bytes.buffer);
  for (let tick = 0; tick < 256; tick++) {
    bytes[0] = tick;
    bytes.fill(tick, 12);
    const sample = decodeSwitchReport(0x30, view);
    assert.deepEqual(sample.axes, [0, 0, 0, 0]);
    assert.ok(sample.buttons.every(b => b === 0));
  }
  for (const id of [0x21, 0x3f, 0x81]) assert.equal(decodeSwitchReport(id, view), null);
  assert.equal(decodeSwitchReport(0x30, new DataView(bytes.buffer, 0, 9)), null);
  // Wire byte and bit for each physical button in browser-standard order.
  for (const [index, [offset, mask]] of [
    [2,4], [2,8], [2,1], [2,2], [4,64], [2,64], [4,128], [2,128],
    [3,1], [3,2], [3,8], [3,4], [4,2], [4,1], [4,8], [4,4], [3,16], [3,32],
  ].entries()) {
    bytes[offset] |= mask;
    const sample = decodeSwitchReport(0x30, view);
    assert.deepEqual(sample.buttons.flatMap((down, i) => down ? [i] : []), [index]);
    bytes[offset] &= ~mask;
  }
  bytes.set([255,255,255,0,0,0], 5);
  assert.deepEqual(decodeSwitchReport(0x30, view).axes, [1,-1,-1,1]);
});

test('standard pad exposes neutral input and its actual device index', () => {
  const { input } = rig([null, null, null, pad({ index: 3 })]);
  const state = input.update();
  assert.equal(state.status, 'ready');
  assert.equal(state.connected, true);
  assert.equal(state.supported, true);
  assert.equal(state.device.index, 3);
  neutral(state);
  input.dispose();
});

test('radial dead zone removes drift, retains analog magnitude, and caps diagonals', () => {
  const controller = pad();
  const { input } = rig([controller], { deadZone: 0.16, responseCurve: 1 });
  input.update();
  controller.axes = [0.1, -0.1, 0, 0];
  neutral(input.update());
  controller.axes = [0.5, 0, 0, 0];
  near(input.update().move.x, (0.5 - 0.16) / (1 - 0.16));
  controller.axes = [1, 1, 0, 0];
  const state = input.update();
  near(Math.hypot(state.move.x, state.move.y), 1);
  near(state.move.x, Math.SQRT1_2);
  near(state.move.y, Math.SQRT1_2);
  input.dispose();
});

test('look has its own curve and optional inverted vertical direction', () => {
  const controller = pad();
  const { input } = rig([controller], { lookDeadZone: 0, lookCurve: 2, invertLookY: true });
  input.update();
  controller.axes = [0, 0, 0, -0.5];
  const state = input.update();
  near(state.look.x, 0);
  near(state.look.y, 0.25);
  input.dispose();
});

test('held button generates one pressed edge and one released edge', () => {
  const controller = pad();
  const { input } = rig([controller]);
  input.update();
  press(controller, 3);
  let state = input.update();
  assert.equal(state.actions.toggleMode, true);
  assert.equal(state.pressed.toggleMode, true);
  assert.equal(state.released.toggleMode, false);
  state = input.update();
  assert.equal(state.actions.toggleMode, true);
  assert.equal(state.pressed.toggleMode, false);
  press(controller, 3, 0);
  state = input.update();
  assert.equal(state.actions.toggleMode, false);
  assert.equal(state.released.toggleMode, true);
  assert.equal(input.update().released.toggleMode, false);
  press(controller, 3);
  assert.equal(input.update().pressed.toggleMode, true);
  input.dispose();
});

test('buttons held during connection must be released before they activate', () => {
  const controller = pad();
  press(controller, 0);
  press(controller, 7);
  const { input } = rig([controller]);
  neutral(input.update());
  neutral(input.update());
  press(controller, 0, 0);
  press(controller, 7, 0);
  neutral(input.update());
  press(controller, 0);
  press(controller, 7);
  const state = input.update();
  assert.equal(state.pressed.flap, true);
  assert.equal(state.actions.boost, true);
  input.dispose();
});

test('a stick held during connection must return to neutral before movement', () => {
  const controller = pad({ axes: [1, 0, 0, 0] });
  const { input } = rig([controller]);
  neutral(input.update());
  neutral(input.update());
  controller.axes[0] = 0;
  neutral(input.update());
  controller.axes[0] = 1;
  assert.equal(input.update().move.x, 1);
  input.dispose();
});

test('polling reads replacement Gamepad objects instead of a cached connection object', () => {
  const h = rig([pad()]);
  h.input.update();
  const replacement = pad({ axes: [-1, 0, 0, 0] });
  press(replacement, 7);
  h.sample([replacement]);
  const state = h.input.update();
  assert.equal(state.move.x, -1);
  assert.equal(state.actions.boost, true);
  h.input.dispose();
});

test('disconnect and empty or null API results always clear previous movement', () => {
  const controller = pad();
  const h = rig([controller]);
  h.input.update();
  controller.axes[0] = 1;
  press(controller, 7);
  assert.equal(h.input.update().move.x, 1);
  for (const samples of [[null], [], null]) {
    h.sample(samples);
    const state = h.input.update();
    neutral(state);
    assert.equal(state.connected, false);
    assert.equal(state.device, null);
  }
  h.input.dispose();
});

test('selection uses Gamepad.index and keeps the chosen device despite other pads', () => {
  const first = pad({ index: 4, id: 'First' });
  const second = pad({ index: 7, id: 'Second' });
  const h = rig([first, second]);
  h.input.selectDevice(7);
  assert.equal(h.input.update().device.index, 7);
  first.axes[0] = 1;
  press(first, 3);
  const state = h.input.update();
  assert.equal(state.device.index, 7);
  neutral(state);
  second.axes[0] = -1;
  assert.equal(h.input.update().move.x, -1);
  h.input.dispose();
});

test('automatic selection stays stable when another controller appears', () => {
  const first = pad({ id: 'First' });
  const h = rig([first]);
  h.input.update();
  const second = pad({ index: 1, id: 'Second' });
  h.sample([first, second]);
  assert.equal(h.input.update().device.id, 'First');
  press(second, 3);
  const state = h.input.update();
  assert.equal(state.device.id, 'First');
  assert.equal(state.pressed.toggleMode, false);
  h.input.dispose();
});

function macPad(index = 1) {
  const controller = pad({ index, id: `045e-028e-GamePad-${index}`, mapping: '', axes: [0, 0, 0, 0, 0, 0] });
  controller.buttons.length = 15;
  return controller;
}

test('Firefox follows the Mac compatibility controller when the wired Switch also reports phantom buttons', () => {
  const noisy = pad({ id: '057e-2009-Pro Controller', axes: [.68, 0, 0, 0] });
  for (const button of [1, 2, 3, 4, 5, 6, 7]) press(noisy, button);
  const compatible = macPad();
  const h = rig([noisy]);
  h.input.update();
  h.sample([noisy, compatible]);
  const resting = h.input.update();
  assert.equal(resting.device.id, compatible.id);
  assert.equal(resting.status, 'ready');
  assert.deepEqual([resting.raw.axes.length, resting.raw.buttons.length], [6, 15]);
  neutral(resting);
  compatible.axes[1] = -1;
  press(compatible, 11);
  const step = h.input.update();
  assert.equal(step.move.y, -1);
  assert.deepEqual(Object.keys(step.pressed).filter(k => step.pressed[k]), ['flap']);
  h.input.selectDevice(noisy.index);
  assert.equal(h.input.update().device.id, noisy.id);
  h.input.dispose();
});

test('the Firefox Mac layout maps individual actions and both trigger axes without phantom presses', () => {
  const controller = macPad();
  const { input } = rig([controller]);
  neutral(input.update());
  const byButton = ['up', 'down', 'left', 'right', 'pause', 'toggleMap', 'journal', 'resetCamera',
    'descend', 'ascend', null, 'flap', 'back', 'cycleCamera', 'toggleMode'];
  for (const [index, action] of byButton.entries()) {
    press(controller, index);
    const frame = input.update();
    assert.deepEqual(Object.keys(frame.pressed).filter(key => frame.pressed[key]), action ? [action] : []);
    press(controller, index, 0);
    neutral(input.update());
  }
  for (const [axis, action] of [[4, 'objective'], [5, 'boost']]) {
    controller.axes[axis] = -1;
    neutral(input.update());
    controller.axes[axis] = 1;
    const frame = input.update();
    assert.deepEqual(Object.keys(frame.pressed).filter(key => frame.pressed[key]), [action]);
    assert.equal(input.update().pressed[action], false);
    controller.axes[axis] = -1;
    assert.equal(input.update().released[action], true);
  }
  input.setProfile({ buttons: { boost: 10, objective: null } });
  input.update();
  controller.axes[4] = controller.axes[5] = 1;
  neutral(input.update());
  press(controller, 10);
  assert.equal(input.update().pressed.boost, true);
  input.dispose();
});

test('automatic preference for a Mac compatibility pad preserves other controllers and rejects unknown layouts', () => {
  const other = pad({ id: 'Another standard controller' });
  const compat = macPad();
  const h = rig([other]);
  h.input.update();
  h.sample([compat, other]);
  assert.equal(h.input.update().device.id, other.id);
  for (const impostor of [{ ...compat, id: '045e-028e-Xbox 360' }, { ...compat, buttons: [] }]) {
    h.sample([impostor]);
    assert.equal(h.input.update().status, 'unsupported');
  }
  h.input.dispose();
});

test('a replacement device in the same index cannot inherit held input', () => {
  const h = rig([pad({ id: 'First' })]);
  h.input.update();
  const next = pad({ id: 'Replacement', axes: [1, 0, 0, 0] });
  press(next, 3);
  h.sample([next]);
  neutral(h.input.update());
  next.axes[0] = 0;
  press(next, 3, 0);
  h.input.update();
  next.axes[0] = 1;
  press(next, 3);
  const state = h.input.update();
  assert.equal(state.move.x, 1);
  assert.equal(state.pressed.toggleMode, true);
  h.input.dispose();
});

test('disconnect/reconnect events between polls rearm a pad with the same identity', () => {
  const controller = pad();
  const h = rig([controller]);
  h.input.update();
  controller.axes[0] = 1;
  press(controller, 7);
  assert.equal(h.input.update().actions.boost, true);
  const disconnect = new Event('gamepaddisconnected');
  Object.defineProperty(disconnect, 'gamepad', { value: { ...controller, connected: false } });
  h.window.dispatchEvent(disconnect);
  const reconnect = new Event('gamepadconnected');
  Object.defineProperty(reconnect, 'gamepad', { value: controller });
  h.window.dispatchEvent(reconnect);
  neutral(h.input.update());
  controller.axes[0] = 0;
  press(controller, 7, 0);
  h.input.update();
  controller.axes[0] = 1;
  press(controller, 7);
  const state = h.input.update();
  assert.equal(state.move.x, 1);
  assert.equal(state.actions.boost, true);
  h.input.dispose();
});

test('connecting an unrelated second controller does not interrupt the active pad', () => {
  const controller = pad();
  const h = rig([controller]);
  h.input.update();
  controller.axes[0] = 1;
  assert.equal(h.input.update().move.x, 1);
  const second = pad({ index: 1, id: 'Second' });
  h.sample([controller, second]);
  const event = new Event('gamepadconnected');
  Object.defineProperty(event, 'gamepad', { value: second });
  h.window.dispatchEvent(event);
  const state = h.input.update();
  assert.equal(state.device.index, 0);
  assert.equal(state.move.x, 1);
  h.input.dispose();
});

for (const mode of ['blur', 'hidden']) {
  test(`${mode} suspends movement and requires neutral controls on resume`, () => {
    const controller = pad();
    const h = rig([controller]);
    h.input.update();
    controller.axes[0] = 1;
    press(controller, 9);
    assert.equal(h.input.update().pressed.pause, true);
    if (mode === 'blur') h.focus(false); else h.hide(true);
    let state = h.input.update();
    assert.equal(state.status, 'suspended');
    neutral(state);
    if (mode === 'blur') h.focus(true); else h.hide(false);
    neutral(h.input.update());
    controller.axes[0] = 0;
    press(controller, 9, 0);
    h.input.update();
    controller.axes[0] = -1;
    press(controller, 9);
    state = h.input.update();
    assert.equal(state.move.x, -1);
    assert.equal(state.pressed.pause, true);
    h.input.dispose();
  });
}

test('explicit disabling clears motion and re-enabling cannot replay a held button', () => {
  const controller = pad();
  const { input } = rig([controller]);
  input.update();
  press(controller, 0);
  input.update();
  input.setEnabled(false);
  const disabled = input.update();
  assert.equal(disabled.status, 'disabled');
  neutral(disabled);
  input.setEnabled(true);
  neutral(input.update());
  press(controller, 0, 0);
  input.update();
  press(controller, 0);
  assert.equal(input.update().pressed.flap, true);
  input.dispose();
});

test('unknown mapping is diagnostic-only until an explicit profile is supplied', () => {
  const controller = pad({ mapping: '' });
  const { input } = rig([controller]);
  const unknown = input.update();
  assert.equal(unknown.connected, true);
  assert.equal(unknown.supported, false);
  assert.equal(unknown.status, 'unsupported');
  controller.axes[0] = 1;
  press(controller, 3);
  const state = input.update();
  neutral(state);
  assert.equal(state.raw.axes[0], 1);
  input.dispose();
});

test('raw profile uses only configured controls and can be removed safely', () => {
  const controller = pad({ mapping: '' });
  const { input } = rig([controller]);
  input.setProfile({ axes: { moveX: 0, moveY: 1 }, buttons: { flap: 2 } });
  assert.equal(input.update().supported, true);
  controller.axes = [1, 0, 1, 1];
  press(controller, 2);
  press(controller, 7);
  let state = input.update();
  assert.equal(state.move.x, 1);
  assert.equal(state.look.x, 0);
  assert.equal(state.look.y, 0);
  assert.equal(state.actions.flap, true);
  assert.equal(state.actions.boost, false);
  input.setProfile(null);
  state = input.update();
  assert.equal(state.status, 'unsupported');
  neutral(state);
  input.dispose();
});

test('standard profile overrides specific bindings without dropping unchanged controls', () => {
  const controller = pad({ axes: [0, 0, 0, 0, 0, 0] });
  const { input } = rig([controller]);
  input.setProfile({
    axes: { moveX: 4, moveY: 5 },
    invertAxes: { moveX: true },
    buttons: { flap: 2, cycleCamera: null },
  });
  input.update();
  controller.axes[4] = 1;
  press(controller, 2);
  press(controller, 7);
  const state = input.update();
  assert.equal(state.move.x, -1);
  assert.equal(state.actions.flap, true);
  assert.equal(state.actions.cycleCamera, false);
  assert.equal(state.actions.boost, true);
  input.dispose();
});

test('profile changes suppress currently held inputs until they return to neutral', () => {
  const controller = pad();
  const { input } = rig([controller]);
  input.update();
  press(controller, 2);
  input.update();
  input.setProfile({ buttons: { flap: 2 } });
  const state = input.update();
  assert.equal(state.actions.flap, false);
  assert.equal(state.pressed.flap, false);
  press(controller, 2, 0);
  input.update();
  press(controller, 2);
  assert.equal(input.update().pressed.flap, true);
  input.dispose();
});

test('malformed and out-of-range samples never produce non-finite movement', () => {
  const controller = pad();
  const { input } = rig([controller]);
  input.update();
  controller.axes = [NaN, Infinity, 9, -9];
  controller.buttons[0] = { value: NaN, pressed: false };
  controller.buttons[7] = null;
  let state = input.update();
  for (const vector of [state.move, state.look]) {
    assert.ok(Number.isFinite(vector.x) && Number.isFinite(vector.y));
    assert.ok(Math.hypot(vector.x, vector.y) <= 1 + 1e-10);
  }
  controller.axes = null;
  controller.buttons = null;
  state = input.update();
  neutral(state);
  assert.throws(() => input.setProfile({ axes: { moveX: -1 } }));
  assert.throws(() => input.setProfile({ buttons: { pause: 1.5 } }));
  input.dispose();
});

test('Gamepad API errors clear motion and expose an actionable status', () => {
  const controller = pad();
  const h = rig([controller]);
  h.input.update();
  controller.axes[0] = 1;
  assert.equal(h.input.update().move.x, 1);
  h.fail(new DOMException('Blocked by gamepad permissions policy', 'SecurityError'));
  const state = h.input.update();
  neutral(state);
  assert.equal(state.status, 'error');
  assert.ok(state.error);
  h.input.dispose();
});

test('dispose removes DOM listeners, remains neutral, and is safe to call twice', () => {
  const h = rig();
  h.input.update();
  assert.ok(h.window.listenerCount + h.document.listenerCount > 0);
  h.input.dispose();
  assert.equal(h.window.listenerCount + h.document.listenerCount, 0);
  h.input.dispose();
  const state = h.input.update();
  assert.equal(state.status, 'disposed');
  neutral(state);
});

test('expedition controls use distinct physical positions and a held shutter cannot confirm the next screen', () => {
  const controller = pad(), { input } = rig([controller]);
  input.update();
  for (const [button, action] of [[6, 'objective'], [1, 'back'], [10, 'journal'], [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']]) {
    press(controller, button);
    const { pressed } = input.update();
    assert.deepEqual(Object.keys(pressed).filter(key => pressed[key]), [action]);
    press(controller, button, 0);
    input.update();
  }
  press(controller, 0);
  assert.equal(input.update().pressed.flap, true);
  input.rearm();
  assert.equal(input.update().actions.flap, false);
  press(controller, 0, 0);
  input.update();
  press(controller, 0);
  assert.equal(input.update().pressed.flap, true);
  input.dispose();
});
