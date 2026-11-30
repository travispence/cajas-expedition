const STORAGE_KEY = 'cajas-expedition';
const SCHEMA_VERSION = 1;
const EXPEDITION_ID = 'toreadora-unidas';
const EXPEDITION_VERSION = 1;
const OBJECTIVES = ['toreadora', 'unidas', 'photo', 'ridge', 'lookout', 'sky'];

// This expedition uses the 501 × 498 Cajas grid at 40 m with a 3,000 m vertical datum.
const within = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const inWorld = point => point && within(point.x, -10000, 10000) && within(point.z, -9940, 9940);

function readPose(pose) {
  if (!inWorld(pose) || !within(pose.y, -736, 8000) || !within(pose.heading, -2 * Math.PI, 2 * Math.PI)
      || !within(pose.pitch, -Math.PI / 2, Math.PI / 2) || !['walk', 'flight'].includes(pose.mode)) return null;
  const { x, y, z, heading, pitch, mode } = pose;
  const saved = { x, y, z, heading, pitch, mode };
  if (typeof pose.sceneTime === 'string' && /(?:Z|[+-]\d{2}:\d{2})$/.test(pose.sceneTime) && validTime(pose.sceneTime))
    saved.sceneTime = pose.sceneTime;
  return saved;
}

function validTime(time) {
  if (Number.isFinite(time)) {
    const year = new Date(time).getUTCFullYear();
    return year >= 1 && year <= 9999;
  }
  if (typeof time !== 'string') return false;
  const match = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?$/.exec(time);
  if (!match || match[1].startsWith('0000')) return false;
  const date = new Date(match[1] + 'T00:00:00Z');
  // Keep local Cajas wall time as written, independent of the browser's zone.
  const zoned = /(?:Z|[+-]\d{2}:\d{2})$/.test(time) ? time : time + 'Z';
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(match[1]) && Number.isFinite(Date.parse(zoned));
}

function journalEntry(id, timestamp, details) {
  if (!OBJECTIVES.includes(id) || !validTime(timestamp)) return null;
  if (id === 'photo') {
    if (details?.subject !== 'unidas' || typeof details.fileName !== 'string' || details.fileName.length > 180
        || !/^[^/\\\x00-\x1f]+\.(png|webp)$/i.test(details.fileName)
        || !inWorld(details.location) || !validTime(details.sceneTime)
        || !['daylight', 'golden', 'mist', 'sky'].includes(details.atmosphere)) return null;
    const { subject, fileName, location, sceneTime, atmosphere } = details;
    return { id, timestamp, subject, fileName, location: { x: location.x, z: location.z }, sceneTime, atmosphere };
  }
  if (id === 'sky') {
    if (details?.figure !== 'yacana' || !validTime(details.sceneTime)) return null;
    return { id, timestamp, figure: details.figure, sceneTime: details.sceneTime };
  }
  return { id, timestamp };
}

function envelope(completed, journal, pose) {
  return { schemaVersion: SCHEMA_VERSION, expeditionId: EXPEDITION_ID, expeditionVersion: EXPEDITION_VERSION, completed, journal, pose };
}

export function createProgress(pose, previousProgress) {
  const previous = previousProgress ? decode(previousProgress).progress : null;
  return envelope([], previous?.journal ?? [], readPose(pose));
}

export function checkpointProgress(progress, pose) {
  const safePose = readPose(pose);
  return safePose ? { ...progress, pose: safePose } : progress;
}

export function advanceProgress(progress, eventId, pose, details, timestamp = Date.now()) {
  if (OBJECTIVES[progress.completed.length] !== eventId) return progress;
  const safePose = readPose(pose);
  if (!safePose) return progress;
  if (eventId !== 'sky') {
    const requiredMode = ['ridge', 'lookout'].includes(eventId) ? 'flight' : 'walk';
    if (safePose.mode !== requiredMode) return progress;
  }
  const entry = journalEntry(eventId, timestamp, details);
  if (!entry) return progress;
  // Replay records each place and its first photograph or observation once.
  const journal = progress.journal.some(item => item.id === eventId) ? progress.journal : [...progress.journal, entry];
  return { ...progress, completed: [...progress.completed, eventId], journal, pose: safePose };
}

function decode(value) {
  if (!value || !Number.isInteger(value.schemaVersion)) return { status: 'invalid', progress: null };
  if (value.schemaVersion !== SCHEMA_VERSION || value.expeditionVersion > EXPEDITION_VERSION)
    return { status: 'unsupported', progress: null };
  const { completed, journal } = value;
  if (value.expeditionId !== EXPEDITION_ID || value.expeditionVersion !== EXPEDITION_VERSION
      || !Array.isArray(completed) || !Array.isArray(journal) || journal.length > OBJECTIVES.length
      || completed.length > journal.length || completed.some((id, index) => id !== OBJECTIVES[index]))
    return { status: 'invalid', progress: null };
  // The journal can extend past the active run after replay. Every discovery still follows the same route.
  const entries = journal.map((item, index) =>
    item && item.id === OBJECTIVES[index] ? journalEntry(item.id, item.timestamp, item) : null);
  if (entries.some(entry => !entry)) return { status: 'invalid', progress: null };
  return { status: 'ok', progress: envelope([...completed], entries, readPose(value.pose)) };
}

export function loadProgress(storage) {
  let raw;
  try {
    raw = (storage ?? globalThis.localStorage).getItem(STORAGE_KEY);
  } catch {
    return { status: 'unavailable', progress: null };
  }
  if (raw === null) return { status: 'empty', progress: null };
  try {
    return decode(JSON.parse(raw));
  } catch {
    return { status: 'invalid', progress: null };
  }
}

// The caller may explicitly replace an unreadable save when the player confirms a fresh start.
export function saveProgress(progress, storage, { replaceExisting = false, expected } = {}) {
  try {
    const result = decode(progress);
    if (result.status !== 'ok' || !result.progress.pose) return false;
    const store = storage ?? globalThis.localStorage;
    const { status, progress: stored } = loadProgress(store);
    if (status === 'unavailable' || (!replaceExisting && status !== 'empty' && status !== 'ok')) return false;
    if (!replaceExisting && expected !== undefined && JSON.stringify(stored) !== JSON.stringify(expected)) return false;
    store.setItem(STORAGE_KEY, JSON.stringify(result.progress));
    return true;
  } catch {
    return false;
  }
}
