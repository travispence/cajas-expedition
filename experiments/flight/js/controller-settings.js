// Calibration belongs to the controller model and browser mapping, even if its slot changes.
const defaults = { deadZone: .16, lookCurve: 1.35, invertLookY: false, profile: null };
const keyFor = device => 'cajas-controller-v1:' + JSON.stringify([device.id, device.mapping]);
const valueIn = (value, min, max, fallback) =>
  Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;

export function loadControllerSettings(device) {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(keyFor(device))); } catch { /* Browser storage is optional. */ }
  return {
    deadZone: valueIn(saved?.deadZone, 0, .45, defaults.deadZone),
    lookCurve: valueIn(saved?.lookCurve, 1, 3, defaults.lookCurve),
    invertLookY: saved?.invertLookY === true,
    profile: saved?.profile ?? null,
  };
}

export function applyControllerSettings(input, settings) {
  input.deadZone = input.lookDeadZone = settings.deadZone;
  input.lookCurve = settings.lookCurve;
  input.invertLookY = settings.invertLookY;
  try { input.setProfile(settings.profile); return settings.profile; }
  catch { input.setProfile(null); return null; }
}

export function saveControllerSettings(device, settings) {
  // Let the tester report a blocked write and keep its current session usable.
  localStorage.setItem(keyFor(device), JSON.stringify(settings));
}
