import { FLIGHT_CLEARANCE, flightSurfaceAt } from './flight-dynamics.js';
import { wrapAngle } from './motion.js';

export const FREE_ROAM_KEY = 'cajas-free-roam';
const version = 1;
const checkInterval = 3000;
const walkingEyeHeight = 1.85;

function safePose(pose, world, perched = false) {
  if (!pose || !['walk', 'flight'].includes(pose.mode)) return null;
  const { x, y, z, heading, pitch } = pose;
  if (![x, y, z, heading, pitch].every(Number.isFinite) || Math.abs(heading) > 2 * Math.PI || Math.abs(pitch) > Math.PI / 2) return null;
  if (Math.abs(x - (world.centerX ?? 0)) > world.width / 2 - 65 || Math.abs(z) > world.depth / 2 - 65) return null;

  const ceiling = 11000 - world.baseElevation;
  if (y > ceiling || y < -world.baseElevation) return null;
  if (pose.mode === 'flight' && !perched) {
    const floor = flightSurfaceAt(world, x, z) + FLIGHT_CLEARANCE;
    return y >= floor && y <= ceiling ? { mode: 'flight', x, y, z, heading: wrapAngle(heading), pitch } : null;
  }
  if (world.sampleWater(x, z) || world.streams?.contains(x, z)) return null;
  const ground = world.sampleHeight(x, z);
  const slope = Math.hypot(
    world.sampleHeight(x + 1, z) - world.sampleHeight(x - 1, z),
    world.sampleHeight(x, z + 1) - world.sampleHeight(x, z - 1),
  ) / 2;
  if (!Number.isFinite(ground) || !Number.isFinite(slope) || slope > 1.48) return null;
  return { mode: 'walk', x, y: ground + walkingEyeHeight, z, heading: wrapAngle(heading), pitch };
}

function readEnvelope(raw) {
  if (typeof raw !== 'string' || raw.length > 1024) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function changedEnough(before, after) {
  return !before || before.mode !== after.mode ||
    Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z) >= 2 ||
    Math.abs(wrapAngle(after.heading - before.heading)) >= .12 ||
    Math.abs(after.pitch - before.pitch) >= .12;
}

/** The caller chooses when the pilot is in an ordinary exploration view. */
export function createFreeRoamSave(world, { storage, now = () => performance.now() } = {}) {
  let store, expected;
  try {
    store = storage ?? globalThis.localStorage;
    expected = store.getItem(FREE_ROAM_KEY);
  } catch {
    return { initialPose: null, record: () => false };
  }

  const envelope = readEnvelope(expected);
  const initialPose = envelope?.version === version ? safePose(envelope.pose, world) : null;
  let lastPose = initialPose;
  let nextCheck = -Infinity;
  let writable = !(Number.isInteger(envelope?.version) && envelope.version > version);

  function record(pilot, { force = false, perched = false } = {}) {
    if (!writable) return false;
    const time = now();
    if (!force && time < nextCheck) return false;
    nextCheck = time + checkInterval;
    const pose = safePose(pilot, world, perched);
    if (!pose || (!force && !changedEnough(lastPose, pose))) return false;
    const encoded = JSON.stringify({ version, pose });
    if (encoded === expected) return false;
    try {
      if (store.getItem(FREE_ROAM_KEY) !== expected) {
        // A different tab took ownership of the saved position after this visit started.
        writable = false;
        return false;
      }
      store.setItem(FREE_ROAM_KEY, encoded);
      expected = encoded;
      lastPose = pose;
      return true;
    } catch {
      return false;
    }
  }

  return { initialPose, get lastPose(){ return lastPose; }, record };
}
