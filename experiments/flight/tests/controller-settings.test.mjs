import test from 'node:test';
import assert from 'node:assert/strict';
import { GamepadInput } from '../js/gamepad-input.js';
import { loadControllerSettings, saveControllerSettings, applyControllerSettings } from '../js/controller-settings.js';

test('calibration follows a model and mapping across slots, and malformed bindings fall back safely', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), entries = new Map();
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, value: {
    getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value),
  }});
  const input = new GamepadInput({getGamepads: () => [], window: null, document: null});
  try {
    const device = {index: 0, id: 'Test pad', mapping: ''};
    const settings = {deadZone: .25, lookCurve: 2, invertLookY: true, profile: {buttons: {flap: 1}}};
    saveControllerSettings(device, settings);
    assert.deepEqual(loadControllerSettings({...device, index: 2}), settings);
    assert.equal(loadControllerSettings({...device, mapping: 'standard'}).profile, null);
    assert.equal(loadControllerSettings({...device, id: 'Other pad'}).deadZone, .16);
    assert.deepEqual(applyControllerSettings(input, settings), settings.profile);
    assert.equal(input.lookDeadZone, .25);
    assert.equal(applyControllerSettings(input, {...settings, profile: {buttons: {flap: -1}}}), null);
  } finally {
    input.dispose();
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});
