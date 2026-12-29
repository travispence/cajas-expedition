import { GROUND_STYLES } from './scenery.js';
import { SKY_FIGURES, SKY_RATES } from './night-sky.js';
import { HIKER_PACE } from './motion.js';

const KEY = 'cajas-explorer-preferences-v2';
const TEAL_COUNTS = [2, 8, 16, 32];
const bound = (value, fallback, min, max) => Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : fallback;
export const DEFAULT_PREFERENCES = Object.freeze({
  mouseMode: 'lock', mouseSensitivity: 100,
  encounters: true, compactHud: false, compassStrip: true,
  quality: 'auto', shadowDetail: 'auto', waterDetail: 'auto', vegetationDetail: 'auto',
  atmosphere: 'daylight', lightning: true, groundStyle: 'aerial', viewDistance: 28000, forestDistance: 2000,
  sky: Object.freeze({source:'tonight',instant:null,rate:null,guides:true,figure:'mayu'}),
  walkFirstPerson: true, walkDistance: 7, walkPace: HIKER_PACE.initial, speed: 24, vegetation: true, wildlife: true, sound: true, soundVolume: .8, basicAudio: false, workbenchPlants: false, labels: true, chase: true,
  etapaRoutes: true, osmRoutes: true, trailGuides: false, streamSounds: false, wildlifeCalls: true, soundCaptions: true, rumble: true, tealCount: 8,
});
// Older visits stored a drag opt-out and, briefly, a separate lock switch.
function savedMouseMode(value) {
  if (['lock', 'follow', 'drag'].includes(value.mouseMode)) return value.mouseMode;
  if (value.mouseLook === false) return 'drag';
  return value.lockMouse === false ? 'follow' : 'lock';
}
export function sanitizePreferences(input = {}) {
  const value = input && typeof input === 'object' ? input : {};
  const sky=value.sky??{};
  const detail=v=>['high','low'].includes(v) ? v : 'auto';
  const validInstant=Number.isFinite(sky.instant) && Math.abs(sky.instant)<=8.64e15 && new Date(sky.instant).getUTCFullYear()>=1 && new Date(sky.instant).getUTCFullYear()<=9999;
  return {
    sky: {
      source:sky.source==='live'?'live':sky.source==='custom'&&validInstant?'custom':'tonight',
      instant:validInstant?sky.instant:null, rate:SKY_RATES.includes(sky.rate)?sky.rate:null,
      guides:sky.guides!==false, figure:SKY_FIGURES.some(f=>f.id===sky.figure)?sky.figure:'mayu',
    },
    quality: detail(value.quality),
    shadowDetail: detail(value.shadowDetail),
    waterDetail: detail(value.waterDetail),
    vegetationDetail: ['balanced','ultra','photo'].includes(value.vegetationDetail) ? value.vegetationDetail : detail(value.vegetationDetail),
    atmosphere: ['daylight','golden','mist','sky','living'].includes(value.atmosphere) ? value.atmosphere : 'daylight',
    lightning: value.lightning !== false,
    groundStyle: GROUND_STYLES.includes(value.groundStyle) ? value.groundStyle : 'aerial',
    viewDistance: bound(value.viewDistance, 28000, 8000, 40000),
    forestDistance: bound(value.forestDistance, 2000, 500, 5000),
    mouseMode: savedMouseMode(value),
    mouseSensitivity: Math.round(bound(value.mouseSensitivity ?? 100, 100, 25, 200)),
    walkFirstPerson: value.walkFirstPerson !== false,
    walkDistance: bound(value.walkDistance, 7, 3, 18),
    walkPace: Math.round(bound(value.walkPace ?? HIKER_PACE.initial, HIKER_PACE.initial, HIKER_PACE.min, HIKER_PACE.max)),
    speed: bound(value.speed, 24, 8, 120),
    vegetation: typeof value.vegetation === 'boolean' ? value.vegetation : true,
    wildlife: value.wildlife !== false,
    encounters: value.encounters !== false,
    compactHud: value.compactHud === true,
    compassStrip: value.compassStrip !== false,
    sound: value.sound !== false,
    soundVolume: bound(value.soundVolume, .8, 0, 1),
    basicAudio: value.basicAudio === true,
    workbenchPlants: value.workbenchPlants === true,
    labels: typeof value.labels === 'boolean' ? value.labels : true,
    chase: typeof value.chase === 'boolean' ? value.chase : true,
    etapaRoutes: value.etapaRoutes !== false,
    osmRoutes: value.osmRoutes !== false,
    trailGuides: value.trailGuides === true,
    streamSounds: value.streamSounds === true,
    wildlifeCalls: value.wildlifeCalls !== false,
    soundCaptions: value.soundCaptions !== false,
    rumble: value.rumble !== false,
    tealCount: TEAL_COUNTS.includes(value.tealCount) ? value.tealCount : DEFAULT_PREFERENCES.tealCount,
  };
}
export function loadPreferences(storage) {
  try {
    const store = storage ?? localStorage;
    return sanitizePreferences(JSON.parse(store.getItem(KEY) || '{}'));
  } catch { return {...DEFAULT_PREFERENCES}; }
}
export function savePreferences(value, storage) {
  try { (storage ?? localStorage).setItem(KEY, JSON.stringify(sanitizePreferences(value))); return true; }
  catch { return false; }
}
