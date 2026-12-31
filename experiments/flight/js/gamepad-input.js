/**
 * Dependency-free Gamepad API input for Three.js or any animation loop.
 *
 * Browser-standard mappings use PHYSICAL button positions, not printed letters.
 * Nintendo labels can differ from another controller's labels at those positions.
 * Known layouts have built-in profiles. Unknown layouts require an explicit profile.
 * Two separate Joy-Cons are not automatically combined by this module.
 *
 * Poll update() once per frame. Its vectors are dimensionless; multiply camera
 * angular speed and movement speed by your frame delta in the consuming game.
 * Negative move.y is forward. Negative look.y means the stick is pushed up.
 */

export const ACTIONS = Object.freeze([
  'boost', 'flap', 'ascend', 'descend', 'toggleMode', 'toggleMap',
  'cycleCamera', 'pause', 'resetCamera', 'objective', 'back', 'journal',
  'up', 'down', 'left', 'right',
]);

const AXES = Object.freeze(['moveX', 'moveY', 'lookX', 'lookY']);

export const DEFAULT_PROFILE = Object.freeze({
  axes: Object.freeze({ moveX: 0, moveY: 1, lookX: 2, lookY: 3 }),
  buttons: Object.freeze({
    boost: 7, flap: 0, ascend: 5, descend: 4, toggleMode: 3,
    toggleMap: 8, cycleCamera: 2, pause: 9, resetCamera: 11,
    objective: 6, back: 1, journal: 10, up: 12, down: 13, left: 14, right: 15,
  }),
  invertAxes: Object.freeze({
    moveX: false, moveY: false, lookX: false, lookY: false,
  }),
});

// Firefox exposes Apple's per-app Xbox 360 emulation as six axes and fifteen
// buttons. The D-pad comes first, the face buttons last, and both triggers are axes.
const macCompatibilityProfile = Object.freeze({
  axes: DEFAULT_PROFILE.axes,
  buttons: Object.freeze({
    flap: 11, ascend: 9, descend: 8, toggleMode: 14, toggleMap: 5,
    cycleCamera: 13, pause: 4, resetCamera: 7, back: 12, journal: 6,
    up: 0, down: 1, left: 2, right: 3,
  }),
  buttonAxes: Object.freeze({ boost: 5, objective: 4 }),
  invertAxes: DEFAULT_PROFILE.invertAxes,
});

function isMacCompatibilityPad(pad) {
  return pad.mapping === '' && pad.axes.length === 6 && pad.buttons.length === 15
    && /^045e-028e-GamePad-\d+$/i.test(pad.id);
}

export function defaultProfileFor(pad) {
  if (pad.mapping === 'standard') return DEFAULT_PROFILE;
  return isMacCompatibilityPad(pad) ? macCompatibilityProfile : null;
}

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const emptyActions = () => Object.fromEntries(ACTIONS.map(action => [action, false]));
const vector = () => ({ x: 0, y: 0 });
const identity = pad => `${pad.index}\u0000${pad.id}\u0000${pad.mapping}`;
const switchPro = id => /057e.*2009|Nintendo Switch Pro Controller|^Pro Controller(?:$| \(| Extended Gamepad)/i.test(id);
const neutralTimeMs = 500;
export const unstableInputHelp = 'Conflicting controller readings. Release the controls. In Firefox on Mac, enable “Increase controller compatibility” for Firefox in Game Controllers settings. In desktop Chrome, try direct USB input.';

function numericOption(value, fallback, low, high) {
  return clamp(finite(value, fallback), low, high);
}

/** Radial, scaled dead zone; full diagonal input never exceeds length 1. */
function stick(x, y, deadZone, curve) {
  const length = Math.hypot(x, y);
  if (length <= deadZone || length === 0) return vector();
  const magnitude = ((Math.min(length, 1) - deadZone) / (1 - deadZone)) ** curve;
  return { x: x / length * magnitude, y: y / length * magnitude };
}

function copyProfile(profile) {
  if (profile === null) return null;
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    throw new TypeError('A controller profile must be an object or null.');
  }
  const result = { axes: {}, buttons: {}, buttonAxes: {}, invertAxes: {} };
  for (const [group, names] of [['axes', AXES], ['buttons', ACTIONS], ['buttonAxes', ACTIONS]]) {
    const source = profile[group] ?? {};
    if (typeof source !== 'object' || Array.isArray(source)) {
      throw new TypeError(`Profile ${group} must be an object.`);
    }
    for (const key of Object.keys(source)) {
      if (!names.includes(key)) throw new TypeError(`Unknown ${group} binding: ${key}`);
      const value = source[key];
      if (value !== null && (!Number.isInteger(value) || value < 0)) {
        throw new RangeError(`Profile ${group}.${key} must be a nonnegative integer or null.`);
      }
      result[group][key] = value;
    }
  }
  const inversions = profile.invertAxes ?? {};
  if (typeof inversions !== 'object' || Array.isArray(inversions)) {
    throw new TypeError('Profile invertAxes must be an object.');
  }
  for (const key of Object.keys(inversions)) {
    if (!AXES.includes(key)) throw new TypeError(`Unknown axis inversion: ${key}`);
    if (typeof inversions[key] !== 'boolean') {
      throw new TypeError(`Profile invertAxes.${key} must be a boolean.`);
    }
    result.invertAxes[key] = inversions[key];
  }
  return result;
}

function resolveProfile(base, custom) {
  if (!custom) return base;
  if (!base) return custom;
  const buttonAxes = { ...base.buttonAxes, ...custom.buttonAxes };
  for (const action of Object.keys(custom.buttons)) {
    if (!own(custom.buttonAxes, action)) delete buttonAxes[action];
  }
  return {
    axes: { ...base.axes, ...custom.axes },
    buttons: { ...base.buttons, ...custom.buttons },
    buttonAxes,
    invertAxes: { ...base.invertAxes, ...custom.invertAxes },
  };
}

function sanitizePad(pad, fallbackIndex) {
  if (!pad || pad.connected === false) return null;
  const axes = Array.from(pad.axes ?? [], value => clamp(finite(value), -1, 1));
  const pressed = [];
  const buttons = Array.from(pad.buttons ?? [], (button, index) => {
    const value = typeof button === 'number'
      ? clamp(finite(button), 0, 1)
      : clamp(finite(button?.value, button?.pressed ? 1 : 0), 0, 1);
    pressed[index] = Boolean(button?.pressed) || value >= 0.5;
    return value;
  });
  return {
    index: Number.isInteger(pad.index) && pad.index >= 0 ? pad.index : fallbackIndex,
    id: String(pad.id ?? 'Unnamed controller'),
    mapping: String(pad.mapping ?? ''),
    axes,
    buttons,
    pressed,
  };
}

/**
 * @example
 * const input = new GamepadInput({ deadZone: 0.16 });
 * function animate() {
 *   const pad = input.update();
 *   if (pad.pressed.toggleMode) switchMode();
 *   // Combine pad.move with your existing keyboard movement here.
 * }
 *
 * Options:
 *   deadZone / lookDeadZone: [0, .95], default .16
 *   responseCurve / lookCurve: [.1, 5], default 1 / 1.35
 *   invertLookY: default false
 *   profile: optional explicit profile (same format as DEFAULT_PROFILE)
 *   getGamepads: optional polling function for tests or a host adapter
 *   window / document: optional injected event targets; null disables that target
 */
export class GamepadInput {
  constructor(options = {}) {
    this.deadZone = numericOption(options.deadZone, 0.16, 0, 0.95);
    this.lookDeadZone = numericOption(options.lookDeadZone, 0.16, 0, 0.95);
    this.responseCurve = numericOption(options.responseCurve, 1, 0.1, 5);
    this.lookCurve = numericOption(options.lookCurve, 1.35, 0.1, 5);
    this.invertLookY = Boolean(options.invertLookY);
    this._window = own(options, 'window') ? options.window : globalThis.window;
    this._document = own(options, 'document') ? options.document : globalThis.document;
    this._poll = options.getGamepads ?? (
      typeof globalThis.navigator?.getGamepads === 'function'
        ? () => globalThis.navigator.getGamepads()
        : null
    );
    if (this._poll !== null && typeof this._poll !== 'function') {
      throw new TypeError('getGamepads must be a function.');
    }
    this._profile = copyProfile(options.profile ?? null);
    this._enabled = true;
    this._disposed = false;
    this._selectedIndex = null;
    this._activeIdentity = null;
    this._signalGate = null;
    this._now = options.now ?? (() => performance.now());
    this._devices = [];
    this._previousActions = emptyActions();
    this._focused = typeof this._document?.hasFocus === 'function'
      ? this._document.hasFocus()
      : true;
    this._listeners = [];
    this._wasSuspended = false;
    this.rearm();

    this._listen(this._window, 'blur', () => {
      this._focused = false;
      this.rearm();
    });
    this._listen(this._window, 'focus', () => {
      this._focused = true;
      this.rearm();
    });
    this._listen(this._document, 'visibilitychange', () => this.rearm());
    const rearmChangedDevice = event => {
      const active = this._devices.find(pad => identity(pad) === this._activeIdentity);
      if (active && event.gamepad?.index === active.index) {
        if (active.mapping === 'standard' && switchPro(active.id)) this._signalGate = 'centering';
        this.rearm();
      }
    };
    // Events cover a disconnect/reconnect occurring entirely between two frames.
    // Values still come exclusively from a fresh getGamepads() call in update().
    this._listen(this._window, 'gamepadconnected', rearmChangedDevice);
    this._listen(this._window, 'gamepaddisconnected', rearmChangedDevice);
  }

  _listen(target, type, listener) {
    if (typeof target?.addEventListener !== 'function') return;
    target.addEventListener(type, listener);
    this._listeners.push([target, type, listener]);
  }

  /** Wait for each stick to centre and each held button to be released. */
  rearm() {
    this._neutralSince = null;
    this._moveArmed = false;
    this._lookArmed = false;
    this._blockedActions = new Set(ACTIONS);
  }

  /** Pin a browser Gamepad.index, or null to automatically select a controller. */
  selectDevice(index = null) {
    if (index !== null && (!Number.isInteger(index) || index < 0)) {
      throw new RangeError('Controller index must be a nonnegative integer or null.');
    }
    if (this._selectedIndex === index) return;
    this._selectedIndex = index;
    this._activeIdentity = null;
    this.rearm();
  }

  /**
   * Known layouts merge partial overrides with their built-in profile.
   * Unknown layouts use only the supplied bindings. null restores auto mapping.
   * Explicit null bindings disable an axis/action. Profiles are copied, not held
   * by reference. Call this again after editing a mapping in your settings UI.
   */
  setProfile(profile = null) {
    this._profile = copyProfile(profile);
    this.rearm();
  }

  /** Temporarily neutralize controls while a menu or another input owns focus. */
  setEnabled(enabled) {
    const next = Boolean(enabled);
    if (this._enabled === next) return;
    this._enabled = next;
    this.rearm();
  }

  /** Fresh copies of the inventory from the most recent update(), including raw values. */
  getDevices() {
    return this._devices.map(pad => ({
      index: pad.index, id: pad.id, mapping: pad.mapping,
      axes: [...pad.axes], buttons: [...pad.buttons],
    }));
  }

  _chooseDevice() {
    if (this._selectedIndex !== null) {
      return this._devices.find(pad => pad.index === this._selectedIndex) ?? null;
    }
    const active = this._devices.find(pad => identity(pad) === this._activeIdentity)
      ?? this._devices.find(pad => defaultProfileFor(pad))
      ?? this._devices[0]
      ?? null;
    if (active && /^057e-2009-/i.test(active.id)) {
      // The original Switch entry can emit phantom input even at rest. Prefer
      // its usable counterpart if there's a single unambiguous virtual pad.
      const compatible = this._devices.filter(isMacCompatibilityPad);
      if (compatible.length === 1) return compatible[0];
    }
    return active;
  }

  _snapshot({ pad = null, supported = false, status, move = vector(), look = vector(),
    actions = emptyActions(), profile, error = null }) {
    const pressed = emptyActions();
    const released = emptyActions();
    const strength = {};
    for (const action of ACTIONS) {
      pressed[action] = actions[action] && !this._previousActions[action];
      released[action] = !actions[action] && this._previousActions[action];
      // Read pressure only after the ordinary input gate. Mapping and
      // rearming must apply equally to a trigger and a digital button.
      strength[action]=0;
      if(actions[action]){
        const axis=profile.buttonAxes?.[action];
        strength[action]=axis!=null?(pad.axes[axis]+1)/2:pad.buttons[profile.buttons[action]]||1;
      }
    }
    this._previousActions = { ...actions };
    return {
      connected: Boolean(pad), supported, status,
      device: pad ? { index: pad.index, id: pad.id, mapping: pad.mapping } : null,
      move, look, actions, pressed, released, strength,
      raw: { axes: pad ? [...pad.axes] : [], buttons: pad ? [...pad.buttons] : [] },
      error,
    };
  }

  /** Poll a new browser snapshot. Do not retain a Gamepad from a connection event. */
  update() {
    if (this._disposed) return this._snapshot({ status: 'disposed' });
    if (!this._poll) return this._snapshot({
      status: 'unavailable',
      error: 'Gamepad API unavailable. Use a supported browser over HTTPS or localhost.',
    });

    try {
      this._devices = Array.from(this._poll() ?? [], sanitizePad).filter(Boolean);
    } catch (error) {
      this._devices = [];
      this._activeIdentity = null;
      this.rearm();
      return this._snapshot({ status: 'error', error: String(error?.message ?? error) });
    }

    const pad = this._chooseDevice();
    const nextIdentity = pad ? identity(pad) : null;
    if (nextIdentity !== this._activeIdentity) {
      this._activeIdentity = nextIdentity;
      this._signalGate = pad?.mapping === 'standard' && switchPro(pad.id) ? 'centering' : null;
      this.rearm();
    }
    if (!pad) return this._snapshot({ status: 'disconnected' });

    const isStandard = pad.mapping === 'standard';
    const builtIn = defaultProfileFor(pad);
    const profile = resolveProfile(builtIn, this._profile);
    const supported = !!builtIn || (profile !== null && (
      Object.values(profile.axes).some(value => value !== null)
      || Object.values(profile.buttons).some(value => value !== null)
      || Object.values(profile.buttonAxes).some(value => value !== null)
    ));
    if (!supported) return this._snapshot({ pad, status: 'unsupported' });

    const suspended = !this._focused || this._document?.hidden === true
      || this._document?.visibilityState === 'hidden';
    if (suspended !== this._wasSuspended) {
      this._wasSuspended = suspended;
      this.rearm();
    }
    if (!this._enabled || suspended) {
      return this._snapshot({ pad, supported, status: this._enabled ? 'suspended' : 'disabled' });
    }

    // Check physical button positions before applying a user's remapping.
    const buttons = pad.pressed;
    const opposed = (buttons[12] && buttons[13]) || (buttons[14] && buttons[15]);
    if (isStandard && opposed && (switchPro(pad.id) || buttons.filter(Boolean).length >= 8)) {
      if (this._signalGate !== 'unstable') this.rearm();
      this._signalGate = 'unstable';
    }
    if (this._signalGate) {
      const centred = pad.axes.length >= 4 && pad.buttons.length >= 16 && !buttons.some(Boolean)
        && Math.hypot(pad.axes[0], pad.axes[1]) <= Math.max(.16, this.deadZone)
        && Math.hypot(pad.axes[2], pad.axes[3]) <= Math.max(.16, this.lookDeadZone);
      const now = this._now();
      this._neutralSince = centred ? (this._neutralSince ?? now) : null;
      if (this._neutralSince === null || now - this._neutralSince < neutralTimeMs) {
        return this._snapshot({ pad, supported, status: this._signalGate });
      }
      this._signalGate = null;
    }

    const readAxis = name => {
      const index = profile.axes[name];
      const value = index == null ? 0 : pad.axes[index] ?? 0;
      return profile.invertAxes[name] ? -value : value;
    };
    let move = stick(readAxis('moveX'), readAxis('moveY'), this.deadZone, this.responseCurve);
    let look = stick(readAxis('lookX'), readAxis('lookY'), this.lookDeadZone, this.lookCurve);
    if (this.invertLookY) look.y = -look.y;

    if (!this._moveArmed) {
      this._moveArmed = move.x === 0 && move.y === 0;
      move = vector();
    }
    if (!this._lookArmed) {
      this._lookArmed = look.x === 0 && look.y === 0;
      look = vector();
    }

    const actions = emptyActions();
    for (const action of ACTIONS) {
      const index = profile.buttons[action];
      const axis = profile.buttonAxes?.[action];
      // Firefox starts an untouched trigger at zero. Subsequent reports span
      // -1 (released) to +1 (fully down), with zero at half travel.
      const down = axis != null ? pad.axes[axis] > 0.05 : !!pad.pressed[index];
      if (this._blockedActions.has(action)) {
        if (!down) this._blockedActions.delete(action);
      } else {
        actions[action] = down;
      }
    }
    return this._snapshot({ pad, supported, status: 'ready', move, look, actions, profile });
  }

  /** Remove listeners. Further updates remain neutral and return status disposed. */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    for (const [target, type, listener] of this._listeners) {
      target.removeEventListener?.(type, listener);
    }
    this._listeners = [];
    this._devices = [];
    this._activeIdentity = null;
    this.rearm();
  }
}

export default GamepadInput;
