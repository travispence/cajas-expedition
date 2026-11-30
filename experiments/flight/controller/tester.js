import { GamepadInput, DEFAULT_PROFILE, ACTIONS, defaultProfileFor, unstableInputHelp } from '../js/gamepad-input.js';
import { bindControllerSource, DIRECT_SLOT } from '../js/switch-pro.js';
import { loadControllerSettings, saveControllerSettings, applyControllerSettings } from '../js/controller-settings.js';

const $ = id => document.getElementById(id);
const getGamepads = bindControllerSource($('switch-usb'), $('switch-usb-detail'));
const names = {
  objective: 'Expedition action', back: 'Camera / back', journal: 'Journal',
  up: 'D-pad up', down: 'D-pad down', left: 'D-pad left', right: 'D-pad right',
  boost: 'Run / boost', flap: 'Select / shutter / flap', ascend: 'Ascend', descend: 'Descend',
  toggleMode: 'Change mode', toggleMap: 'Show map', cycleCamera: 'Change camera',
  pause: 'Pause / start', resetCamera: 'Centre camera',
};
const statusNames = {
  ready: 'Connected', disconnected: 'Waiting for controller', unsupported: 'Mapping needed',
  centering: 'Centring controls', unstable: 'Input paused',
  suspended: 'Page inactive', disabled: 'Input disabled', unavailable: 'API unavailable',
  error: 'Input unavailable', disposed: 'Stopped',
};
const statusHelp = {
  ready: 'Release buttons and centre both sticks to enable input. Then move the sticks or press a button.',
  centering: 'Release all buttons and centre both sticks for half a second.',
  unstable: unstableInputHelp,
  disconnected: 'Click this page, then press a controller button. If nothing appears, check your Bluetooth connection and try a current desktop browser.',
  unsupported: 'The browser has no standard mapping for this controller. Raw readings are available below; configure the explicit indices in Custom mapping.',
  suspended: 'Click this page to resume, then release the buttons and centre both sticks. Background input is intentionally ignored.',
  disabled: 'Input is disabled.',
  unavailable: 'This browser does not expose the Gamepad API here. Try localhost or HTTPS and check browser support.',
  error: 'The browser blocked or failed to read controller input. Check HTTPS, permissions, and whether this page is embedded in another site.',
  disposed: 'The input module has been stopped.',
};

let input;
let profile = null;
let selectedDevice = null;
let previousInventory = '';
let previousStatus = '';
let lastInventoryAt = -Infinity;
let frameId = null;
let axisNodes = [];
let buttonNodes = [];
let rememberedPress = 'None yet';
let lastDeviceKey = null;
let currentDevice = null;
let builtInProfile = null;
let rejectedSample = null;

const actionNodes = new Map();
$('actions').replaceChildren();
for (const action of ACTIONS) {
  const node = document.createElement('div');
  node.className = 'action';
  node.textContent = names[action] || action;
  node.dataset.active = 'false';
  $('actions').append(node);
  actionNodes.set(action, node);
}
$('profile-json').value = JSON.stringify(DEFAULT_PROFILE, null, 2);

function profileMessage(message, isError = false) {
  $('profile-message').textContent = message;
  $('profile-message').dataset.error = String(isError);
}

function showTuning() {
  $('deadzone-value').textContent = input.deadZone.toFixed(2);
  $('look-curve-value').textContent = input.lookCurve.toFixed(2);
  for (const id of ['move-deadzone', 'look-deadzone']) {
    $(id).style.width = $(id).style.height = (input.deadZone * 100) + '%';
  }
}

function rebuildInput() {
  const options = {
    getGamepads,
    deadZone: Number($('deadzone').value),
    lookDeadZone: Number($('deadzone').value),
    responseCurve: 1,
    lookCurve: Number($('look-curve').value),
    invertLookY: $('invert-look').checked,
  };
  const replacement = new GamepadInput(options);
  try {
    replacement.selectDevice(selectedDevice);
    if (profile !== null) replacement.setProfile(profile);
  } catch (error) {
    replacement.dispose();
    throw error;
  }
  input?.dispose();
  input = replacement;
  previousStatus = '';
  showTuning();
}

function updateInventory() {
  const devices = input.getDevices();
  const inventory = JSON.stringify(devices.map(d => [d.index, d.id, d.mapping]));
  if (inventory === previousInventory) return;
  previousInventory = inventory;
  const auto = new Option('Automatic selection', 'auto');
  $('device').replaceChildren(auto);
  for (const device of devices) {
    const description = device.index === DIRECT_SLOT ? device.id : `[${device.index}] ${device.id || 'Controller'}`;
    $('device').append(new Option(description, String(device.index)));
  }
  if (selectedDevice !== null && !devices.some(d => d.index === selectedDevice)) {
    $('device').append(new Option(`[${selectedDevice}] Disconnected controller`, String(selectedDevice)));
  }
  $('device').value = selectedDevice === null ? 'auto' : String(selectedDevice);
}

function drawStick(kind, vector) {
  const x = Number.isFinite(vector?.x) ? vector.x : 0;
  const y = Number.isFinite(vector?.y) ? vector.y : 0;
  $(kind + '-dot').style.left = `${50 + x * 46}%`;
  $(kind + '-dot').style.top = `${50 + y * 46}%`;
  $(kind + '-values').textContent = `X ${x.toFixed(2)} · Y ${y.toFixed(2)}`;
}

function makeRawNodes(axisCount, buttonCount) {
  if (axisNodes.length !== axisCount) {
    axisNodes = [];
    $('axes').replaceChildren();
    for (let index = 0; index < axisCount; index++) {
      const row = document.createElement('div');
      row.className = 'axis';
      const label = document.createElement('span');
      label.textContent = `A${index}`;
      label.title = `Axis index ${index}`;
      const track = document.createElement('div');
      track.className = 'axis-track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('div');
      fill.className = 'axis-fill';
      track.append(fill);
      const value = document.createElement('output');
      value.setAttribute('aria-label', `Axis ${index}`);
      row.append(label, track, value);
      $('axes').append(row);
      axisNodes.push({ fill, value });
    }
    if (!axisCount) $('axes').textContent = 'No axes reported.';
  }
  if (buttonNodes.length !== buttonCount) {
    buttonNodes = [];
    $('buttons').replaceChildren();
    for (let index = 0; index < buttonCount; index++) {
      const node = document.createElement('div');
      node.className = 'raw-button';
      const label = document.createElement('strong');
      label.textContent = `B${index}`;
      const value = document.createElement('output');
      value.setAttribute('aria-label', `Button ${index}`);
      node.append(label, value);
      $('buttons').append(node);
      buttonNodes.push({ node, value });
    }
    if (!buttonCount) $('buttons').textContent = 'No buttons reported.';
  }
}

function drawRaw(raw) {
  const axes = raw?.axes || [];
  const buttons = raw?.buttons || [];
  makeRawNodes(axes.length, buttons.length);
  $('raw-count').textContent = `${axes.length} axes · ${buttons.length} buttons`;
  axes.forEach((rawValue, index) => {
    const value = Number.isFinite(rawValue) ? Math.max(-1, Math.min(1, rawValue)) : 0;
    axisNodes[index].value.textContent = value.toFixed(2);
    axisNodes[index].fill.style.left = `${value < 0 ? 50 + value * 50 : 50}%`;
    axisNodes[index].fill.style.width = `${Math.abs(value) * 50}%`;
  });
  buttons.forEach((button, index) => {
    const rawValue = typeof button === 'number' ? button : button?.value;
    const value = Number.isFinite(rawValue) ? rawValue : 0;
    buttonNodes[index].value.textContent = value.toFixed(2);
    buttonNodes[index].node.dataset.active = String(value > 0.1 || button?.pressed === true);
  });
}

function tick(time) {
  const frame = input.update();
  currentDevice = frame.device;
  const deviceKey = currentDevice ? JSON.stringify([currentDevice.index, currentDevice.id, currentDevice.mapping, frame.raw.axes.length, frame.raw.buttons.length]) : null;
  if (deviceKey !== lastDeviceKey) {
    lastDeviceKey = deviceKey;
    builtInProfile = currentDevice ? defaultProfileFor({ ...currentDevice, ...frame.raw }) : null;
    rejectedSample = null;
    $('connect-steps').hidden = !!currentDevice;
    rememberedPress = 'None yet';
    $('save-settings').disabled = !currentDevice;
    $('save-message').textContent = currentDevice ? 'Save these settings for this controller in the expedition.' : 'Connect a controller to save its settings.';
    if (currentDevice) {
      const saved = loadControllerSettings(currentDevice);
      profile = applyControllerSettings(input, saved);
      $('deadzone').value = input.deadZone;
      $('look-curve').value = input.lookCurve;
      $('invert-look').checked = input.invertLookY;
      $('profile-json').value = JSON.stringify(profile ?? builtInProfile ?? DEFAULT_PROFILE, null, 2);
      profileMessage(profile ? 'Using the saved profile.' : builtInProfile ? 'Using automatic mapping.' : 'Choose bindings for this controller.');
      showTuning();
    }
  }
  const status = `${frame.status}:${profile !== null ? 'manual' : 'auto'}`;
  if (status !== previousStatus) {
    $('status').textContent = statusNames[frame.status] || frame.status;
    $('status').dataset.state = frame.status;
    $('status-detail').textContent = statusHelp[frame.status] || 'Check the readings below.';
    if (frame.status === 'unsupported') $('profile-details').open = true;
    if (frame.status === 'unstable') rememberedPress = 'None since pause';
    previousStatus = status;
  }
  const mapping = frame.device?.mapping || (builtInProfile ? 'macOS compatibility layout' : 'unmapped');
  $('mapping').textContent = frame.device ? mapping + (profile ? ' · manual profile' : '') : 'Not detected';
  $('device-name').textContent = frame.device?.id || 'No controller has been exposed to this page yet.';
  drawStick('move', frame.move);
  drawStick('look', frame.look);
  for (const [action, node] of actionNodes) node.dataset.active = String(!!frame.actions?.[action]);
  const presses = ACTIONS.filter(action => frame.pressed?.[action]);
  if (presses.length) rememberedPress = presses.map(action => names[action] || action).join(' + ');
  $('last-press').textContent = rememberedPress;
  const paused = frame.status === 'unstable';
  if (paused) rejectedSample ??= frame.raw;
  else rejectedSample = null;
  $('raw-hold').hidden = !paused;
  const hold = paused && !$('raw-live').checked;
  $('raw-heading').textContent = hold ? 'Rejected reading · frozen'
    : frame.device?.index === DIRECT_SLOT ? 'Direct USB readings' : 'What the browser sees';
  drawRaw(hold ? rejectedSample : frame.raw);
  if (time - lastInventoryAt > 250) {
    updateInventory();
    lastInventoryAt = time;
  }
  frameId = requestAnimationFrame(tick);
}

$('device').addEventListener('change', () => {
  selectedDevice = $('device').value === 'auto' ? null : Number($('device').value);
  input.selectDevice(selectedDevice);
  rememberedPress = 'None yet';
});
for (const id of ['deadzone', 'look-curve', 'invert-look']) {
  $(id).addEventListener('input', () => {
    try { rebuildInput(); } catch (error) { profileMessage(error.message, true); }
  });
}
$('apply-profile').addEventListener('click', () => {
  try {
    const candidate = JSON.parse($('profile-json').value);
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) throw new Error('The profile must be a JSON object.');
    input.setProfile(candidate);
    profile = candidate;
    profileMessage('Manual profile active. Release the controls, then check each stick and action.');
  } catch (error) {
    profileMessage(`Profile not applied: ${error.message}`, true);
  }
});
$('reset-profile').addEventListener('click', () => {
  input.setProfile(null);
  profile = null;
  $('profile-json').value = JSON.stringify(builtInProfile ?? DEFAULT_PROFILE, null, 2);
  profileMessage(builtInProfile ? 'Automatic mapping restored. Release the controls to resume.' : 'Choose bindings for this controller.');
});
$('download-profile').addEventListener('click', () => {
  const activeProfile = profile ?? builtInProfile ?? DEFAULT_PROFILE;
  const blob = new Blob([JSON.stringify(activeProfile, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'controller-profile.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  profileMessage(profile || builtInProfile ? 'Downloaded the active controller profile.' : 'Downloaded the standard template. Check the indices for this controller.');
});

$('save-settings').addEventListener('click', () => {
  if (!currentDevice) return;
  try {
    saveControllerSettings(currentDevice, {
      profile, deadZone: input.deadZone, lookCurve: input.lookCurve, invertLookY: input.invertLookY,
    });
    $('save-message').textContent = 'Saved. Return to the expedition to use these settings.';
  } catch {
    $('save-message').textContent = 'Browser storage is unavailable. These settings work for this check only.';
  }
});

const warnings = [];
if (!window.isSecureContext) warnings.push('This page is not a secure context. Use HTTPS, or open the local server on this same computer at http://localhost. A plain HTTP address on your LAN may block controller access.');
if (typeof navigator.getGamepads !== 'function') warnings.push('The Gamepad API is unavailable in this browser or context.');
if (location.protocol === 'file:') warnings.push('Start the package’s local server and open this page through localhost so its JavaScript modules can load.');
if (warnings.length) {
  $('environment-warning').textContent = warnings.join(' ');
  $('environment-warning').hidden = false;
}

rebuildInput();
frameId = requestAnimationFrame(tick);
window.addEventListener('pagehide', () => { cancelAnimationFrame(frameId); input.dispose(); });
window.addEventListener('pageshow', event => {
  if (event.persisted) { rebuildInput(); frameId = requestAnimationFrame(tick); }
});
