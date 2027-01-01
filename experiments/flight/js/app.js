import { primaryCut } from './plant-cuts.js';
import { forestEdge, montaneStart } from './montane/trees.js';
import { wetlandStart } from './montane/wetland.js';
import { createHabitats } from './habitat-cycle.js';
import { createPlantStudio } from './vegetation/studio.js';
import { butterflyBank } from './vegetation/replay.js';
import { createHabitatLens } from './habitat-lens.js';
import { flowerVisitor } from './flower-visitors.js';
import { createFieldFinds } from './grass-finds.js';
import { createToolSwing } from './grass-cut.js';
import { playerShadows } from './alpine-light.js';
import { createAutoQuality } from './auto-quality.js';
import { createSoaring, thermalLift } from './soaring.js';
import { beginRoll } from './condor-roll.js';
import { scenes as archivedSkies, station } from './satellite-weather.js';
import { livingWeather } from './weather.js';
import { createWeatherPanel } from './weather-panel.js';
import { createWaterStudy } from './hydrology/study.js';
import { naturalist, lakeInFrame } from './naturalist.js';
import { createSlalom } from './condor-slalom.js';
import { makePhotoGallery } from './photo-gallery.js';
import { makeWildlifeNotebook } from './wildlife-notebook.js';
import { makeSoundCaptions } from './sound-captions.js';
import { makeHaptics } from './haptics.js';
import { usePad, currentPad } from './pad-labels.js';
import { birdById, regionAt } from './avifauna/guide.js';
import { animalAt, fieldSubjects, identifySubjects, portraitMeadow } from './photo-wildlife.js';
import { GamepadInput, defaultProfileFor, unstableInputHelp } from './gamepad-input.js';
import { bindControllerSource } from './switch-pro.js';
import { mergeGamepadInput, gamepadLookDelta, remoteCode } from './cajas-gamepad.js';
import { applyControllerSettings, loadControllerSettings } from './controller-settings.js';
import { focusPanelControl, navigatePanel, createMenuPad, scrollPanel } from './panel-navigation.js';
import { createSkyControls } from './sky-controls.js';
import { createExpedition } from './expedition.js';
import { createFreeRoamSave } from './free-roam-save.js';
import { createEncounters } from './free-encounters.js';
import { createFishing } from './fishing/fishing.js';
import { createFieldAtlas } from './field-atlas.js';
import { fieldEncounters, reedFraming } from './close-up/field.js';
import { createCloseUps, closeUpNames } from './close-up/encounters.js';
import { createGameMenu } from './game-menu.js';
import { createMouseLook, createMouseLock } from './mouse-look.js';
import { makeFieldCamera } from './field-camera.js';
import { lakeId as illincochaId, lakeTitle as illincochaName, viewpoint as illincochaView } from './illincocha/site.js';
import { areaOf, viewpoint as llaviucuView } from './llaviucu/site.js';
import { waterAim } from './llaviucu/birds.js';
import { valleyWalk } from './llaviucu/trails.js';
import { fieldLessons, setLessonLink } from './field-lessons.js';
import { createCompass } from './hud-compass.js';
import { renderFieldWalks } from './field-walks.js';
import { bearing, makeHike } from './expedition-route.js';
import * as THREE from '../vendor/three.module.js';
import { makeFieldPhotos, drawFieldMap } from './field-photos.js';
import { nearbyRiver, streamAmbience } from './field-landscape.js';
import { createDescent, valleyPose } from './llaviucu-descent.js';
import { createWorld } from './world.js';
import { wetlandFlight } from './hydrology/mire-trial.js';
import { groveFlight } from './vegetation/groves.js';
import { ridgeFlight } from './terrain/fractured-ridges.js';
import { createLagoonWildlife } from './lagoon-wildlife.js';
import { createPilot, advancePilot, startJump, resetWalkMotion, clamp, wrapAngle, HIKER_PACE } from './motion.js';
import { createPlayerTravel } from './player-travel.js';
import { resetFlightDynamics } from './flight-dynamics.js';
import { SoftwareRenderer } from './software-renderer.js';
import { createCondor, createHiker, CONDOR_PERCH_OFFSET } from './characters.js';
import { createCondorVision } from './condor-vision.js';
import { createWorldStyle } from './world-style.js';
import { createWildlife } from './wildlife.js';
import { createTrailContact } from './trail-contact.js';
import { createWalkingEye, footingAt, walkingHintFor } from './footing.js';
import { createSoundscape } from './sound.js';
import { createFauna } from './fauna/fauna.js';
import { createWildlifeLab } from './fauna/lab.js';
import { createWildlifeGuide } from './fauna/encounters.js';
import { createFollowCamera, createPerspectiveBlend } from './follow-camera.js';
import { createTrailPractice } from './trail-practice.js';
import { createVisitSession, connectExploreMenu } from './explore-visits.js';
import { openFieldStudy } from './field-study.js';
import { plants } from '../botanical/plants.js';
import { practicePose, PRACTICE_SITES } from './practice-sites.js';
import { loadPreferences, savePreferences as persistPreferences } from './preferences.js';
import { loadingScreen } from './loading/screen.js';
import { createRoutes, drawRouteLines } from './routes.js';
import { makeTrailFootprint } from './trail-surface.js';

import { courseForWalk } from './mapped-stream-reaches.js';

const $ = id => document.getElementById(id);
const androidTv = location.origin === 'https://appassets.androidplatform.net';
if (androidTv) {
  document.body.classList.add('android-tv');
  $('book-pad-hint').textContent = 'Remote · Up and down to move, left and right to turn. OK jumps while walking. Stop and press OK for field tools.';
  $('book-pad-hint').hidden = false;
}
const params = new URLSearchParams(location.search);
const webglPreview = androidTv && params.get('renderer') === 'webgl-preview';
const streamCourse=courseForWalk(params.get('watch'));
const freeStart=!params.has('watch') && !params.has('practice') && !params.has('soar') && !params.has('notebook');
let visits,launchVisit;
const waterStart=params.get('watch')==='water';
const archiveStart=params.get('watch')==='atmosphere';
const stormStart=archiveStart || waterStart || params.get('watch')==='storm';
const surveyStart=params.get('watch')==='vegetation';
const habitatStart=params.get('watch')==='habitats';
const practiceSite=PRACTICE_SITES.find(site=>site.id===params.get('practice'));
const practiceId=practiceSite?.id;
const hikingPractice=practiceSite?.group==='hiking';
let trailPractice, descent, wilderness;
const wildStart=params.get('watch')==='wilderness' && !practiceId;
const preferences = loadPreferences();
const drawCompass = createCompass($('course-strip'));
const savePreferences = practiceId || wildStart || stormStart || habitatStart || surveyStart ? () => true :
  values=>persistPreferences(visits?.active?{...values,...visits.controls}:values);
if (params.get('walkView')==='first' && (streamCourse || ['toreadora-staircase','taitachugo-meadow'].includes(params.get('watch')))) {
  preferences.walkFirstPerson=true;
}
if (practiceId) {
  if(hikingPractice){
    preferences.walkFirstPerson=params.get('walkView')==='first';
    preferences.atmosphere='daylight';
  }else if (params.get('walkView') === 'follow') preferences.walkFirstPerson = false;
  for (const [key, fallback, min, max] of [['walkPace', hikingPractice?1:2, 1, 12], ['speed', 24, 8, 120], ['walkDistance', hikingPractice?4:7, 3, 18]]) {
    const raw = params.get(key);
    const value = raw?.trim() ? Number(raw) : fallback;
    preferences[key] = Number.isFinite(value) ? clamp(value, min, max) : fallback;
  }
  preferences.walkPace = Math.round(preferences.walkPace);
}
const pilot = createPilot();
pilot.speed = preferences.speed;
pilot.walkPace = preferences.walkPace;
const keys = new Set();
const touchKeys = new Set();
const remoteKeys = new Set();
const gamepad = new GamepadInput({ getGamepads: bindControllerSource($('switch-usb'), $('switch-usb-detail')) });
let soaring, slalom, travel, encounters, fishing, fieldAtlas, flightTarget = null;
const perspectiveBlend = createPerspectiveBlend();
const mouse = createMouseLook();
let mouseLock;
const padLook = {yaw:0, pitch:0};
let lastPad = null, padProfile=null, previousPadOverlay = null, nextPadCheck = 0;
let fieldNotebook, photoGallery;
const menuPad = createMenuPad();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, .5, 70000);
const hemi = new THREE.HemisphereLight(0xc8dcdf, 0x655638, 2.0);
const sun = new THREE.DirectionalLight(0xffe2b0, 2.3);
sun.position.set(-6000, 9000, -4000);
const sunDirection=sun.position.clone();
let baseExposure=1, canopyAdaptation=0;
let updateShadows, challenge, weather, weatherPanel, fordControls, riverWalk;
scene.add(hemi, sun);
const ambient = new THREE.AmbientLight(0xffffff, .15);
scene.add(ambient);
let renderer, world, routes, condor, hiker, trailContact, playerGroup, lagoonWildlife, wildlife, trailBirds, ready = false, elapsed = 0, previousTime = 0;
let fauna = null, guide = null, lab = null, soundscape = null, watch = null, chase = preferences.chase, labelsOn = preferences.labels, mapOn = false, suspended = false, quality = preferences.quality;
let activeInput = {}, walkingFacing = 0, walkingSpeed = 0, lastPilotHeading = 0;
const autoQuality = createAutoQuality({ androidTv });
autoQuality.select(quality);
let lastEdgeToast = -10, barrierDistance = null;
let lastHud = -1, fpsFrameCount = 0, fpsAccum = 0, averageFps = 60;
let selectedLake = null, selectedRoute = null, toastTimeout, drag = null, firstFrame = true;
let mapBase, selectedRouteMap, mapScale = 1, mapReady = false;
const routeMaps = {};
const routePreference = { etapa: 'etapaRoutes', osm: 'osmRoutes' };
const orbit = {target: new THREE.Vector3(0, 800, 0), angle: .38, tilt: .83, radius: 7000};
let orbitOrigin = null;
const tmp = new THREE.Vector3(), direction = new THREE.Vector3(), desiredCamera = new THREE.Vector3();
const lookTarget = new THREE.Vector3(), labelForward = new THREE.Vector3(), labelTo = new THREE.Vector3(), labelScreen = new THREE.Vector3();
const lakeLabels = [];
const allListeners = [];
const brook = streamAmbience();
let closeUps, smallWildlife, fieldPhotos, skyControls, skyLook=null, expedition, fieldCamera, tealCameraObserver;
let survey, lens, flowers, beforeLens, beforeShower;
let mamamagStudy = null;
let freeRoamSave, thermalPractice = false, openingJournal = false, freeRoamEntryFromOpeningBook = false, visitedFreeRoamMode;
const visitedFreeRoamPosition = new THREE.Vector3();
let sceneAtmosphere=preferences.atmosphere, updateFrameCount=0, updateRate=0;
const motionPref = matchMedia('(prefers-reduced-motion: reduce)').matches;
let worldStyle;
const touchPointer = matchMedia('(pointer: coarse)');
let flapTap = false, toolSwing, fieldFinds, repeatStrike=false;

function on(el, type, callback, options) {
  if (!el) return;
  el.addEventListener(type, callback, options);
  allListeners.push([el, type, callback, options]);
}
function text(id, value) {
  const element=$(id);
  if(element && element.textContent!==String(value))element.textContent=value;
}
function loading(percent, message) {
  loadingScreen.update(percent, message);
}
function toast(message, duration = 3200, kind = '') {
  const el = $('toast');
  if (!el) return;
  clearTimeout(toastTimeout);
  barrierDistance=kind==='barrier' ? pilot.distance : null;
  el.dataset.kind = kind;
  el.textContent = message;
  el.hidden = false;
  el.classList.add('visible', 'is-visible');
  toastTimeout = setTimeout(() => { el.classList.remove('visible', 'is-visible'); el.hidden = true; }, duration);
}
function isFormTarget(target, code) {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]') ||
    (['Space','Enter','NumpadEnter'].includes(code) && target.closest('button,a,summary')));
}
function angleHeading(radians=pilot.heading) { return (radians * 180 / Math.PI + 360) % 360; }
function courseHeading() { return angleHeading(pilot.flight?.roll?.heading ?? pilot.heading); }
function syncMouseSettings() {
  const mode=preferences.mouseMode;
  $('mouse-look').value=mode;
  const hint={
    lock:'Click the landscape to turn freely. Esc or Alt releases the mouse.',
    follow:'Move over the landscape to look around. Hold Alt to keep the view still.',
    drag:'Hold the mouse button and drag to look around.',
  }[mode];
  text('mouse-look-help',hint);
  renderer.domElement.setAttribute('aria-label','Cajas landscape. '+(touchPointer.matches?'Drag to look around.':hint));
  $('mouse-sensitivity').value=preferences.mouseSensitivity;
  text('mouse-speed',preferences.mouseSensitivity+'%');
}
function clearInputs() {
  wilderness?.cancelClimb();
  trailPractice?.cancel();
  resetWalkMotion(pilot);
  keys.clear(); touchKeys.clear(); remoteKeys.clear();
  mouse.reset();
  drag=null;flapTap=false;
  if(renderer)renderer.domElement.style.cursor=preferences.mouseMode==='drag'?'grab':'crosshair';
  gamepad.rearm();
  hiker?.cancelCameraLowering();
  encounters?.skipping.cancel();
  toolSwing?.cancel();
  repeatStrike=false;
}
function active(id, value) {
  const element = $(id);
  if (!element) return;
  element.classList.toggle('active', value);
  element.classList.toggle('is-active', value);
  element.setAttribute('aria-pressed', String(value));
}
function setButtonLabel(id, label) {
  const button = $(id);
  if (!button) return;
  const span = button.querySelector('[data-button-label], .button-label, .control-label, span');
  if (span) span.textContent = label;
  else button.textContent = label;
}
function syncWildlife() {
  const available = lens?.active || preferences.wildlife && sceneAtmosphere !== 'sky';
  (wildlife ?? trailBirds)?.setEnabled(available);
  fauna?.setEnabled(available);
  lagoonWildlife?.setEnabled(available || !!tealCameraObserver);
  if (!available) stopWatch();
  text('wildlife-note', sceneAtmosphere === 'sky' ? 'Return to daylight to watch wildlife' :
    wildlife ? 'Show land animals, birds, lagoon flocks and trout' : trailBirds ? 'Show wild birds, lagoon flocks and trout' : 'Show lagoon flocks and trout in the Canvas preview');
}
function wildlifeUnavailable() {
  if (sceneAtmosphere === 'sky') return {message:'Wildlife is resting for the night.',label:'Return to daylight'};
  if (!preferences.wildlife) return {message:'Wildlife is turned off in Settings.',label:'Enable wildlife'};
  return null;
}
function enableWildlife() {
  if (sceneAtmosphere === 'sky') atmosphere('daylight');
  else preferences.wildlife = true;
  syncWildlife();
  syncPreferencesUI();
  savePreferences(preferences);
}
// Basic audio deliberately bypasses Web Audio and its spatial mixer.
let basicAttempt = 0, basicStarting = false, basicFailed = false;
function unlockSound() {
  if (!preferences.sound || document.hidden) return;
  if (!preferences.basicAudio) return soundscape?.unlock();
  const player = $('basic-audio-player');
  if (basicStarting || !player.paused) return;
  if (!player.hasAttribute('src')) player.src = new URL('../data/audio/ambient/wind-open.mp3', import.meta.url);
  else if (player.error) player.load();
  basicStarting = true;
  basicFailed = false;
  const attempt = ++basicAttempt;
  const played = player.play(); // Keep the call inside the original click/tap.
  syncSoundStatus();
  return played.then(() => finishBasic(), () => finishBasic(true));
  function finishBasic(failed = false) {
    if (attempt !== basicAttempt) return;
    basicStarting = false;
    basicFailed = failed;
    syncSoundStatus();
  }
}
function syncSoundStatus() {
  const sound = soundscape?.diagnostics();
  if (!sound) return;
  const basic = preferences.basicAudio;
  const player = $('basic-audio-player');
  const needsTap = preferences.sound && (basic
    ? player.paused && !basicStarting
    : !sound.unsupported && sound.ambientState !== 'failed' && sound.state !== 'running');
  const message = !preferences.sound ? 'Sound is off.'
    : basic ? (basicFailed ? 'Basic audio did not start. Tap Enable sound to retry.'
      : basicStarting ? 'Starting basic audio…'
      : player.paused ? 'Tap Enable sound to play the wind loop.'
      : 'Basic audio playing: wind only. Use your device’s volume buttons.')
    : sound.unsupported ? 'This browser could not open game audio.'
    : sound.ambientState === 'failed' ? 'Could not load the soundscape. Reload to try again.'
    : sound.state === 'interrupted' ? 'Audio was interrupted. Tap Enable sound to resume.'
    : sound.resumeError && needsTap ? 'Audio did not start. Tap Enable sound to retry.'
    : needsTap ? 'Waiting for a tap to start audio.'
    : sound.ambientState !== 'ready' ? 'Audio started. Loading the soundscape…'
    : preferences.soundVolume === 0 ? 'Soundscape ready. Volume is at 0%.'
    : 'Soundscape ready.';
  if ($('sound-status').textContent !== message) text('sound-status', message);
  $('enable-sound').hidden = !needsTap;
}
function syncSound() {
  const basic = preferences.basicAudio;
  soundscape?.setEnabled(preferences.sound && !document.hidden && !basic);
  soundscape?.setVolume(preferences.soundVolume);
  if (!basic || !preferences.sound || document.hidden) {
    basicAttempt++;
    basicStarting = basicFailed = false;
    $('basic-audio-player').pause();
  }
  soundscape?.setCalls(preferences.wildlifeCalls);
  lagoonWildlife?.setCalls(preferences.wildlifeCalls && preferences.sound && !document.hidden && !basic);
  if (basic) brook.level(0);
  $('sound-toggle').checked = preferences.sound;
  $('sound-volume').value = preferences.soundVolume;
  $('sound-volume').disabled = !preferences.sound || basic;
  $('sound-volume').closest('.sound-volume-row').hidden = basic;
  $('wildlife-calls-toggle').disabled = $('stream-sounds').disabled = basic;
  $('audio-mode-toggle').hidden = !preferences.sound;
  text('audio-mode-toggle', basic ? 'Use full soundscape' : 'Use basic audio');
  text('sound-volume-setting', `${Math.round(preferences.soundVolume * 100)}%`);
  syncSoundStatus();
}
async function renderSoundCredits() {
  const list = $('sound-credit-list');
  if (!list || !soundscape) return;
  const credits = await soundscape.credits();
  if (!credits.length) { list.replaceChildren(Object.assign(document.createElement('li'), { textContent: 'Sound credits are unavailable.' })); return; }
  list.replaceChildren(...credits.map(c => {
    const li = document.createElement('li');
    const link = Object.assign(document.createElement('a'), { href: c.page, target: '_blank', rel: 'noopener', textContent: c.title || c.id });
    const license=c.licenseUrl ? Object.assign(document.createElement('a'), {
      href:c.licenseUrl,target:'_blank',rel:'noopener',textContent:c.license
    }) : c.license;
    li.append(link,` by ${c.author}, `,license,`. ${c.where ? `${c.where}. ` : ''}Used for ${c.use}.`);
    if(c.edits)li.append(' '+c.edits);
    return li;
  }));
}
function freeFlight(){
  return pilot.mode==='flight' && !travel?.phase && !expedition?.active && !descent?.guidingFlight && !watch &&
    !skyLook && sceneAtmosphere!=='sky' && !fieldCamera?.active && !slalom?.active && !fishing?.active;
}
function barrelRoll(turn=inputState().turn){
  if(!freeFlight() || mapOn || expedition.inBook)return;
  const reason=beginRoll(pilot,world,turn);
  const message={
    paused:'Start flying to roll.', slow:'Dive or boost to build speed for a roll.',
    clearance:'Climb above the terrain to roll.',edge:'Turn back toward the park to roll.',
    ceiling:'Descend a little to roll.',
  }[reason];
  if(message)toast(message,2300);
}
function changeFlightCourse(){
  if(!freeFlight() || mapOn || expedition.inBook)return;
  soaring.navigation.toggle();
}
function updateWildlife(dt, frameDt = dt) {
  const birds=wildlife ?? trailBirds;
  if (!birds?.enabled) return;
  const observer = pilot.mode === 'walk' ? {x:pilot.x, y:pilot.y - .3, z:pilot.z} : pilot.mode === 'orbit' ? camera.position : pilot;
  birds.update(dt, elapsed, {observer, frameDt, atmosphere:sceneAtmosphere, animals:fauna?.animals, thermals:soaring.columns, formation:freeFlight() && pilot.cruising, flying: pilot.mode !== 'walk', camera, height:innerHeight, reducedMotion: motionPref});
}
const BIRD_WATCH_DISTANCE = 40, BIRD_WATCH_DWELL = 2.4, BIRD_CUE_DURATION = 5.5;
const BIRD_WATCH_REARM_DISTANCE = BIRD_WATCH_DISTANCE + 2;
const birdLookPoint = new THREE.Vector3(), birdScreenPoint = new THREE.Vector3();
const offeredBirdCues = new Set();
let birdCueReady = false, birdCueTarget = null, birdCueSince = 0;
function birdCueBlocked() {
  return !ready || !wildlife?.enabled || pilot.mode !== 'walk' || watch || mapOn || fieldToolsOpen || skyLook ||
    fieldCamera?.active || expedition?.inBook || expedition?.following || document.hidden || !document.hasFocus() ||
    document.body.dataset.handoff || document.body.classList.contains('cinematic') || !$('toast').hidden ||
    document.querySelector('dialog[open], .panel:not([hidden]), #field-photo-open:not([hidden]), #field-photo-clue:not([hidden])');
}
function birdInAttentionCone(bird, margin = 0) {
  birdLookPoint.set(bird.x,bird.y+guide.source(bird).viewing(bird).height,bird.z);
  birdScreenPoint.copy(birdLookPoint).project(camera);
  return Math.abs(birdScreenPoint.x) <= .52 + margin && Math.abs(birdScreenPoint.y) <= .60 + margin && Math.abs(birdScreenPoint.z) <= 1;
}
function birdWatchDistance(bird) {
  return Math.hypot(bird.x-pilot.x,bird.y-pilot.y,bird.z-pilot.z);
}
function birdInView(bird) {
  if (!guide.alive(bird) || birdWatchDistance(bird) > BIRD_WATCH_DISTANCE) return false;
  const onTrail = wildlife.trailCard(bird.kind);
  if (bird.profile ? !bird.visual.object.visible : bird.site ? bird.state!=='swim' : !bird.visible || (bird.mode==='air' && !onTrail) || bird.fleeing) return false;
  if (!birdInAttentionCone(bird,onTrail ? .14 : 0)) return false;
  for (let i=1;i<6;i++){
    birdScreenPoint.copy(camera.position).lerp(birdLookPoint,i/6);
    if (world.sampleHeight(birdScreenPoint.x,birdScreenPoint.z) > birdScreenPoint.y+.08) return false;
  }
  return true;
}
function nearbyCue() {
  const matches = t=>!offeredBirdCues.has(t) && birdInView(t);
  let cue = wildlife.nearest(BIRD_WATCH_DISTANCE,pilot,matches);
  for (const t of [...fauna.animals,...lagoonWildlife.watch.targets()]) {
    const distance = birdWatchDistance(t);
    if (distance<(cue?.distance ?? BIRD_WATCH_DISTANCE) && matches(t))
      cue={bird:t,distance,species:guide.source(t).describe(t).species};
  }
  return cue;
}
function showBirdCue(species) {
  // Named trail lessons deliberately point out their subject. An unsolicited
  // cue during exploration leaves the identification to the photographer.
  const mystery=params.get('watch')!==species.id && !fieldCamera?.hasRecord(species.id);
  const lead=birdById.has(species.id)?'Watch unidentified bird':'Watch unidentified animal';
  text('wildlife-label-text', mystery ? lead : `Watch ${species.name}`);
  text('wildlife-label-shortcut', lastPad?.status === 'ready' ? currentPad().button('flap') : 'N');
  $('wildlife-label').hidden = false;
}
function updateBirdCue(blocked = birdCueBlocked()) {
  const button = $('wildlife-label');
  const moving = activeInput.forward || activeInput.strafe || activeInput.turn || activeInput.pitch || drag || walkingSpeed > .1;
  if (blocked) birdCueReady = false;
  else if (moving) {
    birdCueReady = true;
    // Rearm an individual after a clear change in framing or distance.
    // The margins keep small movements from repeating the offer.
    for (const bird of offeredBirdCues) {
      if (!guide.alive(bird) || birdWatchDistance(bird) > BIRD_WATCH_REARM_DISTANCE || !birdInAttentionCone(bird, .12)) {
        offeredBirdCues.delete(bird);
      }
    }
  }
  // The Ruta 7 perches briefly come into view above the moving trail.
  // Give walkers the same optional Watch action without stopping the hike.
  if (!blocked && wildlife.trailResidents.length) {
    const bird = wildlife.trailResidents.find(t=>birdWatchDistance(t)<18 && birdInView(t));
    if (bird) {
      birdCueTarget = {bird,species:wildlife.trailCard(bird.kind)};
      birdCueSince = elapsed;
      showBirdCue(birdCueTarget.species);
      return;
    }
  }
  if (blocked || moving || !birdCueReady) {
    birdCueTarget = null;
    button.hidden = true;
    return;
  }
  if (!birdCueTarget || !guide.alive(birdCueTarget.bird) || !birdInView(birdCueTarget.bird)) {
    if (!button.hidden) birdCueReady = false;
    birdCueTarget = birdCueReady
      ? nearbyCue()
      : null;
    birdCueSince = elapsed;
    button.hidden = true;
  }
  const attention = elapsed - birdCueSince;
  if (!birdCueTarget || attention < BIRD_WATCH_DWELL) return;
  if (attention > BIRD_WATCH_DWELL + BIRD_CUE_DURATION && document.activeElement !== button) {
    birdCueReady = false;
    birdCueTarget = null;
    button.hidden = true;
    return;
  }
  if (button.hidden) offeredBirdCues.add(birdCueTarget.bird);
  showBirdCue(birdCueTarget.species);
}
function watchAttendedBird() {
  const button = $('wildlife-label');
  const target = birdCueTarget?.bird;
  if (button.hidden || birdCueBlocked() || !guide?.alive(target) || !birdInView(target)) return false;
  startWatch(target);
  $('watch-close').focus({preventScroll:true});
  return true;
}
// The camera is the only thing that travels. Keep the pilot and expedition
// checkpoint where they were, including when following a distant flock.
const watchFocus = new THREE.Vector3(), watchCamera = new THREE.Vector3();
function startWatch(target,cycling=false) {
  if (travel?.phase && travel.phase !== 'perched') { toast('Finish or cancel the handoff before following wildlife.'); return; }
  if (!guide?.alive(target)) { toast('That animal is no longer available. Choose another in the guide.'); return; }
  const source = guide.source(target), view = source.viewing(target);
  const expanded = !!watch && !$('watch-extra').hidden;
  const focus = document.activeElement;
  perspectiveBlend.reset();
  if (skyLook) setSkyLook(null);
  closeTools(); closePanels(); stopFlight();
  if (watch && watch.source !== source) watch.source.pin(null);
  watch = {target,view,source,chase:watch?.chase ?? true,yaw:view.yaw ?? .55,
    pitch:view.pitch ?? (target.isSoarer ? .12 : .2),distance:view.camera,shift:0,shiftX:0,fit:1};
  source.pin(target);
  camera.near = .075;
  document.body.classList.add('watching');
  $('watch-extra').hidden = !expanded;
  $('watch-more').setAttribute('aria-expanded',String(expanded));
  $('toast').hidden = true;
  $('watch-bar').hidden = false;
  $('watch-extra').scrollTop = 0;
  lab.select(target,cycling);
  firstFrame = true;
  renderWatchBar();
  measureWatchFrame();
  updateCharacters(0); updateCamera(1); updateHud();
  if (!$('watch-bar').contains(focus) || focus.hidden || focus.disabled)
    $('watch-more').focus({preventScroll:true});
}
function stopWatch() {
  if (!watch) return;
  const source = watch.source;
  watch = null;
  camera.near = .5;
  source.pin(null); guide.setSpeed(1); lab.deselect();
  document.body.classList.remove('watching');
  if ($('watch-bar').contains(document.activeElement)) $('tools-toggle').focus({preventScroll:true});
  $('watch-bar').hidden = true;
  firstFrame = true; updateCamera(1); updateHud();
}
function renderWatchBar() {
  if (!watch) return;
  if (!guide.alive(watch.target)) {
    const other = watch.target.site && lagoonWildlife.watch.targets()[0];
    if (other && !fieldCamera.active && $('lab-panel').hidden) { startWatch(other); return; }
    stopWatch(); toast('That animal has moved out of range.'); return;
  }
  $('watch-view').setAttribute('aria-pressed', String(watch.chase));
  text('watch-view',watch.chase ? 'Chase view' : 'Orbit view');
}
function measureWatchFrame() {
  if (!watch) return;
  const panel = $('lab-panel');
  const frame = panel.hidden ? $('watch-bar') : panel;
  const bar = frame.getBoundingClientRect();
  const side = bar.left > innerWidth*.37;
  const top = document.querySelector('.topbar').getBoundingClientRect().bottom;
  const room = side ? innerHeight : Math.max(80,bar.top-top);
  const width = side ? bar.left : innerWidth;
  watch.targetShiftX = side ? 1-width/innerWidth : 0;
  watch.targetShift = side ? 0 : clamp((top+bar.top)/innerHeight-1,-.73,0);
  const broad = watch.target.profile || watch.target.isSoarer;
  // Some small animals interact with things beyond the body's outline.
  // Keep those in the initial shot on portrait screens, preserving manual zoom.
  const {frameWidth, camera:distance} = watch.view;
  const span = frameWidth ? frameWidth/(2*distance*Math.tan(25*Math.PI/180)) : broad ? 1.03 : .7;
  watch.targetFit = clamp(Math.max((broad ? .75 : .56)*innerHeight/room,
    span*innerHeight/width),1,2.65);
}
function zoomWatch(factor) {
  watch.distance = clamp(watch.distance*factor,.5,160);
}
function watchedAnimal() {
  if (!watch) return null;
  const {target,source} = watch;
  return {id:guide.id(target),kind:guide.kind(target),origin:guide.origin(target),
    activity:source.describe(target).activity,behaviours:source.behaviours(target).map(b=>b.id),
    chase:watch.chase,distance:watch.distance,timeScale:guide.speed,calm:guide.calm};
}
function watchHeight(t,view) {
  const y = t.y+view.height;
  return t.mode==='under' || t.act==='dive' || t.act==='surface' ? Math.max(y,t.wy+.08) : y;
}
function updateWatchCamera(dt) {
  const t = watch.target;
  const snap = firstFrame || motionPref;
  const goal = tmp.set(t.x, watchHeight(t,watch.view), t.z);
  // Keep short, fast crossings framed at close range. Smooth the orbit
  // relative to the animal so camera lag cannot outrun the field of view.
  if (!snap && t.frameScale) watchCamera.sub(watchFocus).add(goal);
  if (snap || t.frameScale) watchFocus.copy(goal); else watchFocus.lerp(goal, 1 - Math.exp(-14 * dt));
  const angle = (watch.chase ? t.heading : 0) + watch.yaw;
  const blend = snap ? 1 : 1-Math.exp(-13*dt);
  watch.fit += (watch.targetFit-watch.fit)*blend;
  watch.shiftX += (watch.targetShiftX-watch.shiftX)*blend;
  const d = watch.distance * watch.fit * (t.frameScale ?? 1);
  desiredCamera.set(watchFocus.x - Math.sin(angle) * Math.cos(watch.pitch) * d, watchFocus.y + Math.sin(watch.pitch) * d, watchFocus.z + Math.cos(angle) * Math.cos(watch.pitch) * d);
  const floor = Math.max(world.sampleHeight(desiredCamera.x, desiredCamera.z), world.sampleWaterLevel?.(desiredCamera.x, desiredCamera.z) ?? -Infinity);
  desiredCamera.y = Math.max(desiredCamera.y, floor + .25);
  if (snap) watchCamera.copy(desiredCamera); else watchCamera.lerp(desiredCamera, 1 - Math.exp(-7 * dt));
  camera.position.copy(watchCamera);
  camera.up.set(0, 1, 0); camera.lookAt(watchFocus); camera.fov = t.isSoarer ? 55 : 50;
  watch.shift += (watch.targetShift-watch.shift)*blend;
  return watch.shift;
}
function birdView() {
  return pilot.mode !== 'orbit' && (pilot.mode === 'flight' || Boolean(travel?.phase));
}
function forcedChase() {
  return pilot.mode !== 'orbit' && Boolean(travel?.phase && travel.phase !== 'perched');
}
function syncPlayerVisibility(hideNearby = false) {
  if (condor) condor.group.visible = !hideNearby && birdView() && (chase || forcedChase());
  if (hiker) hiker.group.visible = !hideNearby && !birdView() && pilot.mode === 'walk' && !preferences.walkFirstPerson;
}
function resetTravel() {
  descent?.close();
  trailContact?.reset();
  hiker?.resetPose();
  orbitOrigin = null;
  travel?.reset();
  perspectiveBlend.reset();
  flightTarget = null;
  padLook.yaw = padLook.pitch = 0;
  delete document.body.dataset.handoff;
}
function beginPerspectiveBlend() {
  if (ready && !motionPref && !watch && !skyLook && !fieldCamera?.active)
    perspectiveBlend.start(camera, pilot);
}
function requestTravel(kind, options) {
  if(pilot.jump)return false;
  if(kind==='land' && pilot.flight?.roll){
    toast(pilot.cruising?'Finish the roll to land.':'Resume the roll before landing.',1800);
    return false;
  }
  const ok = travel?.request(kind, {...options,allowGlide:kind==='land' && freeFlight() && !options?.target});
  if (ok) {
    descent?.close();
    clearTimeout(toastTimeout);
    $('toast').hidden = true;
    flightTarget = null;
    padLook.yaw = padLook.pitch = 0;
    beginPerspectiveBlend();
    firstFrame = true;
  }
  return ok;
}
function contextualTravel({walkOnLanding = true} = {}) {
  if (pilot.mode === 'orbit') { setMode(orbitOrigin ?? 'walk'); return; }
  if (travel.phase && travel.phase !== 'perched') {
    travel.cancel();
    return;
  }
  setMode(birdView() ? 'walk' : 'flight', {walkOnLanding});
}
function guideFlight(dt) {
  if (!flightTarget || !pilot.cruising || !expedition.active) return;
  if (activeInput.turn || activeInput.pitch || activeInput.lift) {
    flightTarget = null;
    return;
  }
  const bearingToGate = bearing(pilot, flightTarget);
  const yaw = wrapAngle(bearingToGate - pilot.heading);
  pilot.heading = wrapAngle(pilot.heading + clamp(yaw, -1.0 * dt, 1.0 * dt));
  const distance = Math.hypot(flightTarget.x-pilot.x, flightTarget.z-pilot.z);
  const desired = clamp(Math.atan2(world.sampleHeight(flightTarget.x,flightTarget.z)+110-pilot.y, Math.max(90,distance)), -.32, .40);
  pilot.pitch += clamp(desired - pilot.pitch, -.50 * dt, .50 * dt);
  if (distance <= flightTarget.radius) flightTarget = null;
}
function updateModeUI() {
  const phase = pilot.mode === 'orbit' ? null : travel?.phase;
  if(pilot.mode==='walk' || phase==='perched')soaring?.navigation.reset();
  syncCruiseSpeed();
  const movingPhase = phase && phase !== 'perched';
  if (phase) document.body.dataset.handoff = phase;
  else delete document.body.dataset.handoff;
  const orbiting = pilot.mode === 'orbit';
  const swap = orbiting ? 'Return' : movingPhase ? 'Cancel' : birdView() ? 'Walk' : 'Fly';
  const button = $('swap-form');
  button.dataset.action = swap;
  setButtonLabel('swap-form', swap);
  button.title = (swap === 'Walk' && !phase ? 'Land and walk' : swap) + ' · T';
  $('mode-orbit').disabled = orbiting || !!movingPhase;
  $('perch').hidden = pilot.mode !== 'flight' || !!phase;
  $('hud').classList.remove('travelling');
  active('camera-toggle', !chase);
  text('mode-label', pilot.mode === 'flight' ? (pilot.cruising ? 'IN FLIGHT' : 'FLIGHT · PAUSED') : pilot.mode === 'walk' ? 'ON FOOT' : 'TERRAIN OVERVIEW');
  const guidedFlight = descent?.guidingFlight && !phase;
  setButtonLabel('fly-button', pilot.cruising ? 'Pause flight' : pilot.mode === 'walk' ? 'Take flight' :
    pilot.mode === 'orbit' ? 'Enter flight' : guidedFlight ? 'Glide down' : 'Start flying');
  if (guidedFlight) $('fly-button').setAttribute('aria-keyshortcuts','Enter');
  else $('fly-button').removeAttribute('aria-keyshortcuts');
  if (movingPhase) setButtonLabel('fly-button', (travel.paused ? 'Resume ' : 'Pause ') + travel.actionLabel);
  if (phase === 'perched') setButtonLabel('fly-button', 'Take off');
  $('fly-button').querySelector('path').setAttribute('d', pilot.cruising || movingPhase && !travel.paused
    ? 'M5 4h4v12H5zM12 4h4v12h-4z' : 'm7 4 9 6-9 6Z');
  $('camera-toggle').hidden = Boolean(movingPhase);
  syncPlayerVisibility();
  document.body.dataset.mode = pilot.mode;
  const walking = pilot.mode === 'walk';
  for (const [key,label] of [['boost',walking?'Run':'Boost'],['up',walking?'Look up':'Climb'],['down',walking?'Look down':'Descend']]) {
    const button=document.querySelector('[data-touch="'+key+'"]');
    button.textContent=label;button.setAttribute('aria-label',label);
  }
}
function stopMovement() {
  descent?.pause();
  expedition?.stopFollowing();
  pilot.cruising = false;
  pilot.actualSpeed = 0;
  clearInputs();
}
function stopFlight(message) {
  stopMovement();
  mouseLock?.release();
  updateModeUI();
  if (message) toast(message);
}
function toggleCruise() {
  if(skyLook)setSkyLook(null);
  closePanels();
  if (pilot.mode === 'orbit') {
    setMode('flight');
    if (pilot.mode !== 'flight' || travel?.phase) return;
  }
  if (travel?.phase === 'perched' || pilot.mode === 'walk' && !travel?.phase) { setMode('flight'); return; }
  if (travel?.phase) { travel.pause(!travel.paused); return; }
  pilot.cruising = !pilot.cruising;
  if (pilot.cruising && !pilot.flight?.roll && Math.abs(pilot.pitch) > .35) pilot.pitch = -.05;
  updateModeUI();
  if (descent?.guidingFlight) {
    toast(pilot.cruising ? 'Gliding to Llaviucu · Steer to take over' : 'Flight paused.');
    return;
  }
  if (!pilot.cruising) toast('Flight paused.');
  else if (freeFlight()) {
    clearTimeout(toastTimeout);
    $('toast').hidden=true;
  }
}
function setMode(mode, {placing=false, walkOnLanding=false} = {}) {
  if (!placing && pilot.mode!==mode && mode==='orbit') descent?.close();
  const leavingExpedition = !placing && expedition?.active && !expedition.allows(mode);
  if (!placing && watch) stopWatch();
  if(skyLook)setSkyLook(null);
  if (!ready) return;
  if (!placing && mode === 'orbit') {
    if (pilot.mode === 'orbit') return;
    if (forcedChase()) { toast('Finish or cancel the handoff to open the terrain overview.'); return; }
    if (leavingExpedition) expedition.leave();
    orbitOrigin = pilot.mode;
    stopMovement();
    orbit.target.set(pilot.x, world.sampleHeight(pilot.x,pilot.z), pilot.z);
    orbit.angle = pilot.heading + Math.PI;
    orbit.radius = 6800; orbit.tilt = .82;
    pilot.mode = 'orbit';
    firstFrame = true;
    closePanels(); updateModeUI(); updateCamera(1); updateHud();
    return;
  }
  if (!placing && pilot.mode === 'orbit' && orbitOrigin) {
    pilot.mode = orbitOrigin;
    orbitOrigin = null;
    firstFrame = true;
    closePanels(); updateModeUI(); updateCamera(1); updateHud();
    if (mode === pilot.mode) return;
    // A different travel mode still launches or lands from the physical pose.
    setMode(mode);
    return;
  }
  if (!placing && mode !== 'orbit' && pilot.mode !== 'orbit') {
    if (travel?.phase && travel.phase !== 'perched') {
      if (mode === 'walk') travel.cancel();
      return;
    }
    if (pilot.mode === mode && travel?.phase !== 'perched') return;
    const kind = mode === 'flight' ? 'launch' : travel?.phase === 'perched' ? 'walk' : 'land';
    if (requestTravel(kind, {walkOnLanding}) && leavingExpedition) expedition.leave('Free Explore · Resume your expedition from Journal.');
    return;
  }
  if (leavingExpedition) expedition.leave();
  resetTravel();
  if (mode === pilot.mode) return;
  const oldMode = pilot.mode;
  padLook.yaw = padLook.pitch = 0;
  stopFlight();
  if (oldMode === 'orbit') {
    pilot.x = orbit.target.x; pilot.z = orbit.target.z;
    pilot.y = world.sampleHeight(pilot.x, pilot.z) + 350;
    pilot.pitch = -.2;
  }
  if (mode === 'walk') {
    const safe = dryPoint(pilot.x, pilot.z);
    pilot.x = safe.x; pilot.z = safe.z;
    pilot.y = world.sampleHeight(pilot.x, pilot.z) + 1.85;
    pilot.pitch = -.03; pilot.bank = 0;
  } else if (mode === 'flight') {
    pilot.y = Math.max(pilot.y, world.sampleHeight(pilot.x, pilot.z) + 90);
    pilot.pitch = -.08;
  } else {
    orbit.target.set(pilot.x, world.sampleHeight(pilot.x, pilot.z), pilot.z);
    orbit.angle = pilot.heading + Math.PI;
    orbit.radius = 6800; orbit.tilt = .82;
  }
  pilot.mode = mode;
  if (mode === 'flight') resetFlightDynamics(pilot);
  walkingFacing = pilot.heading; walkingSpeed = 0; lastPilotHeading = pilot.heading;
  firstFrame = true;
  updateModeUI();
  updateCamera(1); updateHud();
  closePanels();
  if (placing) return;
  if (leavingExpedition) {
    toast('Free Explore · Resume your saved expedition from Journal.');
    return;
  }
  if (mode === 'walk') {
    toast(lastPad?.status === 'ready' ? `Left stick to walk · ${currentPad().boost} to run · ${currentPad().button('flap')} to cut, chop or smash` : matchMedia('(pointer: coarse)').matches
      ? 'Hold an arrow to walk. Hold Run with it to go faster. Adjust pace in Settings.'
      : 'WASD to walk · Shift to run · C to cut, chop or smash · − / + to change pace');
  } else {
    toast(mode === 'orbit' ? 'Drag to orbit · Scroll to zoom · Click the map to move' : lastPad?.status === 'ready' ? 'Ready to fly. Press Start.' : 'Ready to fly. Press Space to start.');
  }
}
function dryPoint(x, z) {
  const bound = (v, extent, center=0) => clamp(v, center - extent / 2 + 100, center + extent / 2 - 100);
  x = bound(x, world.width, world.centerX); z = bound(z, world.depth);
  const walkable = (xx, zz) => {
    if (world.sampleWater(xx, zz)) return false;
    const dx = (world.sampleHeight(xx + 12, zz) - world.sampleHeight(xx - 12, zz)) / 24;
    const dz = (world.sampleHeight(xx, zz + 12) - world.sampleHeight(xx, zz - 12)) / 24;
    return Math.hypot(dx, dz) < 1.1;
  };
  if (walkable(x, z)) return {x, z};
  for (let radius = 25; radius <= 2400; radius += 25) {
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12;
      const xx = bound(x + Math.cos(a) * radius, world.width, world.centerX), zz = bound(z + Math.sin(a) * radius, world.depth);
      if (walkable(xx, zz)) return {x: xx, z: zz};
    }
  }
  // The supplied source includes vetted dry shore locations.
  const p = world.meta.shores[0];
  const w = world.gridToWorld(p.x, p.y, p.ground);
  return {x: w.x, z: w.z};
}
function chooseView(lake, walking) {
  if(lake.sourceId===illincochaId && walking){
    const p=illincochaView(world,'shore');
    return {x:(p.x+world.width/2-world.centerX)/world.meta.cell,y:(world.depth/2-p.z)/world.meta.cell,
      heading:p.heading*180/Math.PI};
  }
  if (lake.sourceId===4690) {
    const {x,z}=walking ? descent.trail.end : {x:10890,z:4140};
    return {x:(x+world.width/2-world.centerX)/world.meta.cell,y:(world.depth/2-z)/world.meta.cell,
      heading:walking?16.6:129};
  }
  // An unlabelled pond can share a blank name with hundreds of others.
  // Use its own coordinates whenever the name cannot identify the place.
  if(!lake.name || world.lakes.some(other=>other!==lake && other.name===lake.name))return null;
  const rows = walking ? world.meta.shores : world.meta.views;
  const matches = rows.filter(p => p.lake === lake.name);
  if (matches.length) return matches.sort((a,b) => (b.score || 0) - (a.score || 0))[0];
  if (!walking) {
    const shores = world.meta.shores.filter(p => p.lake === lake.name);
    if (shores.length) return shores[0];
  }
  return null;
}
function jumpToLake(lake, announce = true) {
  encounters?.reset();
  soaring?.navigation.reset();
  challenge?.resetFlight();
  expedition?.leave('Free Explore · Continue your expedition from the journal.');
  if(skyLook)setSkyLook(null);
  if (!world || !lake) return;
  showWalkLesson();
  resetFlightDynamics(pilot);
  resetTravel();
  selectedLake = lake;
  selectRoute(null);
  stopFlight();
  const view = chooseView(lake, pilot.mode === 'walk');
  const margin = 140;
  const bx = v => clamp(v, world.centerX - world.width / 2 + margin, world.centerX + world.width / 2 - margin);
  const bz = v => clamp(v, -world.depth / 2 + margin, world.depth / 2 - margin);
  if (view) {
    const p = world.gridToWorld(view.x, view.y, view.ground);
    pilot.x = bx(p.x); pilot.z = bz(p.z);
    pilot.heading = view.heading * Math.PI / 180;
  } else {
    pilot.x = bx(lake.worldX - 580); pilot.z = bz(lake.worldZ + 680);
    pilot.heading = Math.atan2(lake.worldX - pilot.x, -(lake.worldZ - pilot.z));
  }
  if (pilot.mode === 'walk') {
    const dry = dryPoint(pilot.x, pilot.z);
    pilot.x = dry.x; pilot.z = dry.z;
    pilot.y = world.sampleHeight(pilot.x, pilot.z) + 1.85;
    pilot.pitch = -.02;
  } else {
    const lakeDistance = Math.hypot(lake.worldX - pilot.x, lake.worldZ - pilot.z);
    pilot.y = Math.max(world.sampleHeight(pilot.x, pilot.z) + 260, lake.worldY + 350);
    pilot.pitch = -Math.atan2(pilot.y - lake.worldY, Math.max(350, lakeDistance));
    pilot.pitch = clamp(pilot.pitch, -.62, -.09);
  }
  pilot.bank = 0; pilot.actualSpeed = 0; walkingSpeed = 0; walkingFacing = pilot.heading; lastPilotHeading = pilot.heading;
  orbit.target.set(bx(lake.worldX), lake.worldY, bz(lake.worldZ));
  orbit.radius = Math.max(2200, Math.sqrt(lake.area) * 4.4);
  orbit.angle = pilot.heading + Math.PI; orbit.tilt = .85;
  firstFrame = true;
  text('location-label', lake.name || 'Unnamed lake');
  closePanels();
  updateModeUI();
  updatePlaceSelection();
  updateCamera(1); updateHud();
  if (announce) toast(`${lake.name || 'Unnamed lake'} · ${lakeElevationLabel(lake)}`);
}
function reset() {
  if (!world) return;
  expedition?.leave('Free Explore · Your route is available in the journal.');
  pilot.mode = 'flight'; pilot.distance = 0; chase = true; preferences.chase=true; savePreferences(preferences);
  const start = world.lakes.find(l => l.name === 'Luspa') || world.lakes.find(l => l.name);
  jumpToLake(start, false);
  toast('Back over Luspa. Press Space to begin.');
}
function jumpToMap(x, z, route = null) {
  soaring?.navigation.reset();
  challenge?.resetFlight();
  showWalkLesson();
  resetTravel();
  resetFlightDynamics(pilot);
  expedition?.leave('Free Explore · Continue your expedition from the journal.');
  if(skyLook)setSkyLook(null);
  stopFlight();
  selectedLake = null;
  selectRoute(route);
  if (route) {
    const margin = 140;
    x = clamp(x, world.centerX - world.width / 2 + margin, world.centerX + world.width / 2 - margin);
    z = clamp(z, -world.depth / 2 + margin, world.depth / 2 - margin);
    pilot.heading = route.heading;
    walkingFacing = lastPilotHeading = route.heading;
    walkingSpeed = 0;
    orbit.angle = route.heading + Math.PI;
    orbit.radius = clamp(route.length * .6, 1500, 4800);
    orbit.tilt = .96;
    closePanels();
  }
  if (pilot.mode === 'orbit') {
    orbit.target.set(x, world.sampleHeight(x, z), z);
  } else {
    const point = pilot.mode === 'walk' ? dryPoint(x, z) : {x,z};
    pilot.x = point.x; pilot.z = point.z;
    pilot.y = world.sampleHeight(pilot.x, pilot.z) + (pilot.mode === 'walk' ? 1.85 : 400);
    pilot.pitch = pilot.mode === 'walk' ? -.04 : route ? -.52 : -.16;
    firstFrame = true;
  }
  text('location-label', route?.name || 'Cajas massif');
  updatePlaceSelection();
  updateCamera(1); updateHud();
  toast(route ? `${route.source === 'etapa' ? 'ETAPA' : 'OSM'} · ${route.name}` : 'Moved to your map location.');
}
let guideDevice,gameMenu;
function openMenu(page='home') {
  if(!ready || !gameMenu || slalom?.active)return;
  if(mapOn)toggleMap();
  closePanels();closeTools();
  if(document.body.classList.contains('cinematic'))cleanView(false);
  mouseLock?.release();
  expedition.openBook(page);
}
function preferredGuideDevice() {
  if (lastPad?.status === 'ready') return 'controller';
  return touchPointer.matches ? 'touch' : 'keyboard';
}
const jumpControls={
  keyboard:{key:'Space',action:'press Space',short:'Jump · Space'},
  controller:{key:'RB',action:'press the right shoulder',short:'Jump · RB'},
  remote:{key:'OK',action:'press OK',short:'Jump · OK'},
  touch:{key:'',action:'tap Jump',short:'Tap Jump'},
};
function jumpControl(){
  const device=preferredGuideDevice();
  return jumpControls[androidTv && device!=='controller' ? 'remote' : device];
}
function walkingHint(following, freeLook) {
  if(freeLook && lastPad?.status==='ready')return 'Press the right stick to face the trail. Left stick to take over.';
  if(lastPad?.status==='ready')return following ? 'Look with the right stick. Move the left stick to take over.' :
    'Left stick to walk · Left trigger to follow the trail';
  if(touchPointer.matches)return following ? 'Drag to look around. Use the arrows to take over.' :
    'Hold an arrow to walk or tap Follow trail. Drag to look.';
  if(freeLook)return 'Double-click to face the trail · WASD to take over';
  if(following)return 'Look around freely · WASD to take over';
  if(mouseLock?.active)return 'WASD to walk · Move the mouse to look around';
  const look = {lock:'Click the landscape to look around',follow:'Move the mouse to look around',drag:'Drag to look around'};
  return 'WASD to walk · '+look[preferences.mouseMode];
}
function togglePanel(id,section) {
  const panel = $(id);
  if (!panel) return;
  if((id==='habitat-panel'||id==='plant-panel') && panel.hidden){
    if((travel.phase && travel.phase!=='perched') || pilot.jump){toast('Finish the movement to inspect the landscape.');return;}
    if(document.body.classList.contains('cinematic'))cleanView(false);
    if(skyLook)setSkyLook(null);
    stopWatch();
  }
  if(id==='lab-panel' && !lab){
    toast('The wildlife guide needs hardware graphics. Use Tools → Watch teals for the shore camera.');
    return;
  }
  if(panel.classList.contains('menu-page')){
    openMenu(id.replace(/-panel$/,''));
    return;
  }
  const show = panel.hidden;
  closeTools();
  closePanels();
  panel.hidden = !show;
  if (show) {
    if(mapOn)toggleMap();
    if(id==='weather-panel')weatherPanel.open(sceneAtmosphere,section);
    if(id==='habitat-panel'){
      perspectiveBlend.reset();
      beforeLens=sceneAtmosphere;
      if(sceneAtmosphere==='sky')atmosphere('daylight',false);
      world.setVegetation(true);
      syncWildlife();
      lens.open(section);
    }
    if(id==='plant-panel'){
      clearInputs();
      perspectiveBlend.reset();
      syncPlayerVisibility(true);
      survey.open(elapsed);
    }
    if(id==='sky-panel')skyControls.open();
    if(id==='lab-panel'){
      text('guide-shore-note',expedition.active ? 'View from the bank without leaving the trail' :
        localTealBank() ? 'Watch from the south bank at Llaviucu' : 'Move to the bank at Toreadora');
      lab.open(section);
    }
    stopFlight();
    const first = id==='weather-panel' ? $('weather-play') : id==='habitat-panel'||id==='plant-panel' ? panel : panel.querySelector('input,button,select');
    first?.focus({preventScroll:true});
  }
  document.querySelector(`button[aria-controls="${id}"]`)?.setAttribute('aria-expanded', String(show));
}
function closePanels() {
  for (const panel of document.querySelectorAll('.panel:not([hidden])')) {
    const trigger = document.querySelector(`button[aria-controls="${panel.id}"]`);
    if (panel.contains(document.activeElement)) {
      // Space should resume the flight or jump after leaving weather, even
      // when the panel was opened with a keyboard shortcut.
      const visibleTrigger = ['weather-panel','habitat-panel','plant-panel'].includes(panel.id) ? renderer.domElement :
        trigger?.closest('#tools-popover') ? $('tools-toggle') : trigger;
      visibleTrigger?.focus({ preventScroll: true });
    }
    panel.hidden = true;
    if(panel.id==='weather-panel')weatherPanel.close();
    if(panel.id==='plant-panel'){
      survey.close();
      syncPreferencesUI();
      clearInputs();
      firstFrame=true;
      updateCamera(1);
    }
    if(panel.id==='habitat-panel'){
      lens.end();
      world.setVegetation(preferences.vegetation);
      if(sceneAtmosphere!==beforeLens)atmosphere(beforeLens,false);
      syncWildlife();
      firstFrame=true;
      updateCamera(1);
    }
    if (panel.id==='lab-panel') {
      lab?.close();
      if (watch) $('watch-guide').focus({preventScroll:true});
    }
    trigger?.setAttribute('aria-expanded', 'false');
  }
}
function cleanView(value = !document.body.classList.contains('cinematic')) {
  if (value) document.activeElement?.blur();
  document.body.classList.toggle('cinematic', value);
  if ($('hud')) { $('hud').inert=value; $('hud').setAttribute('aria-hidden',String(value)); }
  active('cinematic-button', value);
  if ($('exit-clean-view')) $('exit-clean-view').hidden = !value;
  if (value) { closePanels(); toast('Clean view · Press H to restore controls', 2200); }
}
function setSkyLook(dir) {
  closePanels();
  stopFlight();
  if (dir) {
    const position =
      pilot.mode === 'orbit' ? camera.position.clone() : new THREE.Vector3(pilot.x, pilot.y, pilot.z);
    skyLook = {
      position,
      heading: Math.atan2(dir.x, -dir.z),
      pitch: Math.max(0.04, Math.asin(clamp(dir.y, -1, 1)) - 0.17),
    };
  } else skyLook = null;
  if (playerGroup) playerGroup.visible = !skyLook;
  document.body.dataset.stargazing = String(!!skyLook);
  text('sky-watch', skyLook ? 'Back to landscape' : 'Look up');
  firstFrame = true;
  updateCamera(1);
  if (ready) updateHud();
}
function updateNightLight() {
  if (!skyControls || !world || sceneAtmosphere !== 'sky') return;
  const { frame, atlas, guides, light } = skyControls.state();
  const applied = world.nightSky;
  if (applied?.frame === frame && applied.atlas === atlas && applied.guides === guides) return;
  world.setNightSky(frame, atlas, guides, light);
  scene.fog.color.copy(light.horizon);
  scene.background.copy(light.horizon);
  const day = frame.day,
    moon = frame.moonlight;
  hemi.color.copy(light.ambient);
  hemi.groundColor.setHex(0x4f4d59);
  hemi.intensity = 0.42 + 1.65 * day + 0.25 * moon;
  ambient.intensity = 0.075 + 0.075 * day + 0.055 * moon;
  sun.position.copy(frame.sun.y > 0 ? frame.sun : frame.moon).multiplyScalar(10000);
  sunDirection.copy(sun.position);
  sun.color.setHex(frame.sun.y > 0 ? 0xffe2b4 : 0xb8cdef);
  sun.intensity = frame.sun.y > 0 ? day * 2.2 : moon * 0.46;
}

function atmosphere(preset, remember=true) {
  sceneAtmosphere = ['daylight','golden','mist','sky','living'].includes(preset) ? preset : 'daylight';
  $('living-settings').hidden=sceneAtmosphere!=='living';
  if(sceneAtmosphere!=='living')weather?.reset();
  if (remember) preferences.atmosphere=sceneAtmosphere;
  if(preset!=='sky' && skyLook)setSkyLook(null);
  skyControls?.setActive(preset==='sky');
  syncWildlife();
  ambient.intensity=.15;
  const themes = {
    daylight: {fog:0xb4ccd1,sky:0x96b8cd,sun:0xffedcf,ground:0x6e6444,intensity:2.85,hemi:1.87,position:[-6000,6000,-4000],exposure:1.07},
    golden: {fog:0xc4b8a4,sky:0xa6b4bb,sun:0xffca84,ground:0x715838,intensity:2.7,hemi:1.6,near:6000,far:22500,position:[-9000,3000,2000],exposure:1.02},
    mist: {fog:0xb7c6c8,sky:0xb2c4cc,sun:0xe4edf0,ground:0x62705b,intensity:.85,hemi:2.0,near:1300,far:11000,position:[-6000,9000,-4000],exposure:1.06}
  };
  const t = themes[preset] || themes.daylight;
  const distance = preferences.viewDistance;
  const fogFar = preset === 'mist' ? distance * .62 : preset === 'golden' ? distance * .93 : distance;
  const fogNear = preset === 'mist' ? fogFar * .12 : fogFar * .34;
  scene.fog = new THREE.Fog(t.fog, fogNear, fogFar);
  scene.background = new THREE.Color(t.fog);
  hemi.color.setHex(t.sky); hemi.groundColor.setHex(t.ground); hemi.intensity = t.hemi;
  sun.color.setHex(t.sun); sun.intensity = t.intensity; sun.position.set(...t.position);
  sunDirection.copy(sun.position);
  renderer.toneMappingExposure = baseExposure = t.exposure;
  canopyAdaptation = 0;
  world?.setAtmosphere?.(preset === 'daylight' || preset === 'sky' ? 'day' : preset);
  if(sceneAtmosphere==='living' && world)weather.update(world,0,distance);
  updateNightLight();
}
let redrawPause = false;
function resizeRenderer() {
  // Resizing or changing quality clears the WebGL drawing buffer. Repaint
  // the paused landscape once, without stepping any simulation clock.
  redrawPause = true;
  if (renderer.isSoftwareRenderer) { renderer.setSize(innerWidth, innerHeight); return; }
  if (webglPreview) {
    renderer.setDrawingBufferSize(innerWidth, innerHeight, Math.min(1, 640 / innerWidth, 360 / innerHeight));
    return;
  }
  const current = autoQuality.state();
  const ratio = quality === 'high' ? Math.min(devicePixelRatio, 2)
    : Math.min(devicePixelRatio, current.ratio, Math.sqrt(current.pixels / (innerWidth * innerHeight)));
  renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio);
}
const sceneryOptions = ['shadowDetail','waterDetail','vegetationDetail'];
function applySceneryQuality(detail) {
  const supported=!renderer.isSoftwareRenderer && !webglPreview;
  const profile=world?.vegetation?.settings().profile;
  // Auto changes the framebuffer and water independently. Keep a stable
  // meadow and tree population, easing the outer reach in small steps.
  const matched=quality==='auto'&&preferences.vegetationDetail==='auto'
    ? (androidTv?'low':'balanced') : preferences.vegetationDetail;
  const options={...preferences,vegetationDetail:profile&&profile!=='auto'?profile:matched};
  world?.setQuality?.(supported ? detail : 'low', supported ? options : {});
  redrawPause=true;
}
function setQuality(value) {
  quality = preferences.quality = value;
  world?.vegetation?.resetBudget();
  const current = autoQuality.select(value);
  document.body.classList.toggle('simple-overlays', renderer.isSoftwareRenderer || current.simpleOverlays);
  resizeRenderer();
  applySceneryQuality(current.detail);
}
function adaptGraphics(fps, seconds) {
  if (document.hidden) return;
  if (renderer.isSoftwareRenderer) { renderer.adaptResolution(fps, seconds); return; }
  if (webglPreview) return;
  if(quality==='auto' && preferences.vegetationDetail==='auto')world.vegetation?.adapt(fps,seconds);
  const next = autoQuality.sample(fps, seconds);
  if (next.prepareHigh && fieldCamera?.portrait) lens?.preparePortrait();
  if (next.overlaysChanged) document.body.classList.toggle('simple-overlays', next.simpleOverlays);
  if (next.levelChanged) resizeRenderer();
  if (next.detailChanged) applySceneryQuality(next.detail);
}
function syncCruiseSpeed() {
  // Practising at Luspa starts at a predictable trim. Show the actual
  // setting without changing the saved speed for the next outing.
  const speed=pilot.flight?.lessonTrim??preferences.speed;
  $('speed-slider').value=speed;
  text('speed-setting',`${Math.round(speed)} m/s`);
}
function syncPreferencesUI() {
  const software=!!renderer?.isSoftwareRenderer;
  const fields={'time-select':sceneAtmosphere,'quality-select':software?'low':preferences.quality,'view-distance-slider':preferences.viewDistance,'forest-distance-slider':preferences.forestDistance,'camera-distance-slider':preferences.walkDistance};
  for(const [id,value] of Object.entries(fields))if($(id))$(id).value=value;
  syncCruiseSpeed();
  syncWalkPace();
  text('view-distance-setting',`${(preferences.viewDistance/1000).toFixed(0)} km`);
  text('forest-distance-setting',`${Number((preferences.forestDistance/1000).toFixed(2))} km`);
  document.body.classList.toggle('compact-hud',preferences.compactHud);
  $('hud-layout').value=preferences.compactHud?'compact':'standard';
  $('course-toggle').checked=preferences.compassStrip;
  syncMouseSettings();
  $('walk-first-person').checked=preferences.walkFirstPerson;
  $('camera-distance-row').hidden=preferences.walkFirstPerson;
  text('camera-distance-setting',`${preferences.walkDistance.toFixed(1)} m`);
  if($('vegetation-toggle'))$('vegetation-toggle').checked=preferences.vegetation;
  $('scenery-options').hidden=software || webglPreview;
  $('world-style-row').hidden=!worldStyle;
  if(worldStyle)$('world-style').value=worldStyle.selected;
  for (const key of sceneryOptions) $(key).value=preferences[key];
  const plantOverride=world?.vegetation?.settings().profile;
  if(plantOverride&&plantOverride!=='auto')$('vegetationDetail').value=plantOverride;
  $('vegetationDetail').disabled=!preferences.vegetation;
  $('scenery-custom').hidden=!sceneryOptions.some(key=>$(key).value!=='auto');
  const groundStyle = $('ground-style');
  if (!groundStyle.hasAttribute('aria-busy')) groundStyle.value = world.groundStyle;
  groundStyle.disabled = !world.groundImageryAvailable;
  const groundStyleNote = $('ground-style-note');
  groundStyleNote.hidden = world.groundImageryAvailable && world.groundStyle !== 'satellite';
  if (groundStyleNote.hidden) groundStyleNote.textContent = '';
  else {
    groundStyleNote.textContent = software ? 'Ground imagery requires WebGL.'
      : world.groundImageryAvailable ? '2010 aerial imagery fills gaps in the satellite mosaic.'
        : 'Local imagery assets are unavailable.';
  }
  text('vegetation-source', world.landCoverAvailable ? 'Guided by ESA WorldCover 2021' : 'Guided by the shape of the terrain');
  const workbenchPlants = $('workbench-plants-toggle');
  workbenchPlants.checked = !software && (world?.getRenderSettings?.().workbenchPlants??preferences.workbenchPlants);
  workbenchPlants.disabled = software || !preferences.vegetation;
  text('workbench-plants-note', software ? 'Requires WebGL' : 'Generated plants and Polylepis up close');
  if($('labels-toggle'))$('labels-toggle').checked=preferences.labels;
  $('stream-sounds').checked = preferences.streamSounds;
  $('wildlife-calls-toggle').checked = preferences.wildlifeCalls;
  $('sound-captions-toggle').checked = preferences.soundCaptions;
  $('rumble-toggle').checked = preferences.rumble;
  $('encounters-toggle').checked = preferences.encounters;
  $('teal-count').value = preferences.tealCount;
  syncSound();
  $('wildlife-toggle').checked=preferences.wildlife;
}
async function applyGroundStyle(style) {
  const select = $('ground-style');
  select.setAttribute('aria-busy', 'true');
  try {
    const applied = await world.setGroundStyle(style);
    if (!applied) return;
    preferences.groundStyle = applied;
    savePreferences(preferences);
  } catch (error) {
    console.warn('Could not load the ground texture.', error);
    toast('That ground texture could not load. Try again from World settings.');
  }
  select.removeAttribute('aria-busy');
  syncPreferencesUI();
}
async function applyWorkbenchPlants() {
  try {
    await world.setPlantArtwork(preferences.workbenchPlants);
  } catch (error) {
    if (!preferences.workbenchPlants) return;
    preferences.workbenchPlants = false;
    savePreferences(preferences);
    syncPreferencesUI();
    console.warn('Could not load Taller del Páramo plant artwork.', error);
    toast('Taller del Páramo plant artwork could not load. Try the switch again.');
  }
}
function applyDistances() {
  world?.setRenderDistances?.({viewDistance:preferences.viewDistance,forestDistance:preferences.forestDistance});
  atmosphere(sceneAtmosphere,false);
  syncPreferencesUI();
}
function buildCharacters() {
  playerGroup=new THREE.Group();playerGroup.name='Player characters';
  condor=createCondor();hiker=createHiker();
  trailContact=createTrailContact(world,scene,{
    software:renderer.isSoftwareRenderer,
    onStep:step=>soundscape?.footstep(step),
  });
  playerGroup.add(condor.group,hiker.group);scene.add(playerGroup);
  if(worldStyle){
    const materials=new Set();
    playerGroup.traverse(node=>{if(node.material?.isMeshStandardMaterial)materials.add(node.material);});
    for(const material of materials)worldStyle.bind(material,'player');
  }
  toolSwing=createToolSwing(playerGroup);
  fieldFinds=createFieldFinds(playerGroup,{
    reduced:motionPref,
    chime:(note,fresh)=>soundscape?.chime(note,fresh),
    notify(message,icon){
      toast(message,1500,'tool');
      $('toast').prepend(icon);
    },
  });
}
function updateCharacters(dt, stepDistance = 0, slope = 0, look = false) {
  if(!condor||!hiker)return;
  const ground=world.sampleHeight(pilot.x,pilot.z);
  const phase=travel?.pose;
  const resting = phase === 'unfold' || phase === 'settle' || phase === 'perched' || phase === 'touchdown';
  condor.group.position.set(pilot.x,resting ? ground+CONDOR_PERCH_OFFSET : pilot.y,pilot.z);
  const air=freeFlight()?pilot.flight:null;
  condor.group.rotation.set(pilot.pitch,-pilot.heading,pilot.bank+(air?.roll?.angle??0),'YXZ');
  const airPose = !pilot.cruising ? undefined : pilot.flight?.phase === 'flap' ? 'flap' :
    pilot.pitch < -.25 ? 'dive' : ['thermal','ridge-lift'].includes(pilot.flight?.phase) ? 'soar' : 'glide';
  const opening=freeRoamEntryFromOpeningBook && $('journey-book').open;
  condor.update(dt,elapsed,opening ? {phase:'soar',reducedMotion:motionPref} : {
    phase:phase || airPose,phaseProgress:travel?.progress,air,cruising:pilot.cruising&&pilot.mode==='flight',
    speed:pilot.actualSpeed,boost:!!activeInput.boost,climb:activeInput.lift||0,
    pitch:pilot.pitch,bank:pilot.bank,flap:!!activeInput.flap,reducedMotion:motionPref,
  });
  hiker.group.position.set(pilot.x,pilot.jump || wilderness?.climbing ? pilot.y-1.85 : ground,pilot.z);hiker.group.rotation.y=-walkingFacing;
  const walking=pilot.mode==='walk';
  const {facingDelta,landing}=hiker.update(dt,elapsed,{jump:pilot.jump,landed:pilot.landed,moving:pilot.mode==='walk'&&walkingSpeed>.03,speed:walkingSpeed,distance:stepDistance,slope,
    running:!!activeInput.boost && (!descent?.following || walkingSpeed>2.5), atLookout:descent?.atShore,
    reducedMotion:motionPref,groundHeight:walking ? world.sampleHeight : undefined,
    footing:walking ? footingAt(world,pilot.x,pilot.z,ground) : undefined,canLowerCamera:look,
    lookYaw:look?wrapAngle(pilot.heading-walkingFacing):undefined,lookPitch:look?pilot.pitch+.12:undefined,
    aiming:!!(activeInput.turn||activeInput.forward||activeInput.strafe||drag)});
  if(facingDelta)walkingFacing=wrapAngle(walkingFacing+facingDelta);
  if(landing && pilot.landed)landing.jump=pilot.landed;
  pilot.landed=null;
  return landing;
}
const searchKey = value => value.replace(/llaviuco/gi,'llaviucu').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
function lakeElevationLabel(lake) {
  return `${Math.round(lake.waterLevel).toLocaleString()} m${lake.waterLevel === lake.level ? '' : ' estimated'}`;
}
const streamBankStops = [
  ['low-bank', 'Low bank', fieldLessons.boulders],
  ['inside-bend', 'Inside bend', fieldLessons.boulders],
  ['steep-bank', 'Steep bank', fieldLessons.boulders],
  ['red-litter', 'Scarlet caps in moss', fieldLessons.fungi],
  ['brown-ground', 'Brown cap in litter', fieldLessons.fungi],
  ['pale-wood', 'Shelves on fallen wood', fieldLessons.fungi],
];

function visitValley(mode, direct=false) {
  expedition?.leave('Free Explore');
  resetTravel();closePanels();
  if (sceneAtmosphere==='sky') atmosphere('daylight',false);
  const pose=valleyPose(mode,world,descent.trail);
  if (direct) {
    if (mode==='flight') chase=params.get('walkView')!=='first';
    else preferences.walkFirstPerson=params.get('walkView')!=='follow';
  }
  placePilot(pose);
  if (mode!=='lake') descent.start(pose.mode);
  updateModeUI();updateHud();
}

function updateValleyGuide(visible) {
  const el=$('valley-guide');
  const state=visible && descent?.status();
  el.hidden=!state;
  if (!state) return;
  const {mode,stage,remaining,active,complete,offset,manual}=state;
  const flying=mode==='flight';
  if ((!flying && offset>90) || (complete && (remaining>65 || offset>100 || active))) {
    descent.close();el.hidden=true;return;
  }
  const left=remaining<1000?Math.round(remaining)+' m':(remaining/1000).toFixed(1)+' km';
  const height=Math.round(world.baseElevation+pilot.y-(flying?0:1.85)).toLocaleString()+' m';
  text('valley-stage',state.walk?stage:complete?'Laguna Llaviucu':flying && active?stage:stage+' · '+height);
  text('valley-distance',complete?(state.walk?'Walk complete':flying?'Above the lake':'South shore')+' · '+height:
    manual?'Check the trail ahead':!flying && offset>9?'Return to the path':
    state.walk?(active?Math.round(state.nextStop)+' m to stop':left+' left · '+height):left+' to Llaviucu');
  const action=$('valley-action');
  // In flight the existing thumb control starts and pauses the glide.
  action.hidden=flying || complete;
  action.setAttribute('aria-pressed',String(active));
  text('valley-action',active?'Pause':state.halt?'Continue':'Follow trail');
}

// The guide uses the same objective button as the main expedition.
function valleyAction() {
  if (!descent?.mode || $('valley-guide').hidden) return false;
  if (descent.guidingFlight) toggleCruise();
  else if ($('valley-action').hidden) return false;
  else if (!descent.follow()) toast('Move closer to the trail to follow it.');
  updateHud();
  renderer.domElement.focus({preventScroll:true});
  return true;
}

function populatePlaces() {
  on($('valley-walk'),'click',()=>visitValley('walk'));
  on($('valley-fly'),'click',()=>visitValley('flight'));
  on($('valley-dismiss'),'click',()=>{
    descent.close();updateModeUI();updateHud();renderer.domElement.focus({preventScroll:true});
  });
  on($('valley-action'),'click',valleyAction);
  const wetlandButton=$('visit-togllacocha');
  wetlandButton.hidden=!world.togllacocha;
  on(wetlandButton,'click',()=>{
    expedition?.leave('Free Explore');resetTravel();closePanels();visitTogllacocha('walk');
  });
  const boulders = $('visit-llaviucu-boulders');
  boulders.hidden = !world.llaviucuBoulders?.view;
  function walkToBank(view, lesson) {
    expedition?.leave('Free Explore · Continue your expedition from the journal.');
    resetTravel();
    closePanels();
    visitBoulderBank(view, lesson);
  }
  on(boulders,'click',()=>walkToBank(world.llaviucuBoulders.view));
  const bankList = $('stream-bank-list');
  for (const [kind, label, lesson] of streamBankStops) {
    const view = world.streamBoulders?.views[kind];
    if (!view) continue;
    const button=document.createElement('button'), name=document.createElement('span'), type=document.createElement('small');
    button.type='button';button.className='place-item';
    name.className='place-name';name.textContent=view.name;type.textContent=label;
    button.append(name,type);on(button,'click',()=>walkToBank(view, lesson));bankList.append(button);
  }
  bankList.parentElement.hidden = !bankList.childElementCount;
  const named = world.lakes.filter(l => l.name).sort((a,b) => a.name.localeCompare(b.name));
  const featuredNames = ['Luspa','Toreadora','Mamamag / Taita Chugo','Lagarto Cocha','Oso Huayco','Sunin Cocha Grande'];
  const featured = $('featured-places');
  if (featured) {
    featured.replaceChildren();
    for (const name of featuredNames) {
      const lake = named.find(l => l.name === name);
      if (!lake) continue;
      const btn = document.createElement('button');
      btn.type='button';btn.className='featured-place';btn.dataset.lake=String(lake.index);
      const title=document.createElement('span');title.textContent=lake.name;
      const meta=document.createElement('small');meta.textContent=`${lakeElevationLabel(lake)} · ${(lake.area/10000).toFixed(1)} ha`;
      btn.append(title,meta);on(btn,'click',()=>jumpToLake(lake));featured.append(btn);
    }
  }
  function renderList() {
    const list=$('places-list'); if(!list)return;
    const query=searchKey($('places-search')?.value||'');
    if (featured) featured.hidden=!!query;
    const matches=named.filter(l=>searchKey(l.name).includes(query) ||
      (l.sourceId===illincochaId && searchKey(illincochaName).includes(query)));
    list.replaceChildren();
    for(const lake of matches){
      const btn=document.createElement('button');btn.type='button';btn.className='place-item';btn.dataset.lake=String(lake.index);
      const label=document.createElement('span');label.className='place-name';label.textContent=lake.sourceId===illincochaId ? illincochaName+' · '+lake.name : lake.name;
      const detail=document.createElement('small');detail.textContent=`${lakeElevationLabel(lake)} · ${(lake.area/10000).toFixed(1)} ha`;
      btn.append(label,detail);on(btn,'click',()=>jumpToLake(lake));list.append(btn);
    }
    if(!matches.length){const empty=document.createElement('p');empty.className='empty-state';empty.textContent='No lake matches that name. Try a shorter search.';list.append(empty);}
    text('places-count',`${matches.length} named lake${matches.length===1?"":"s"}`);updatePlaceSelection();
  }
  on($('places-search'),'input',renderList);renderList();
  const labelLayer=document.createElement('div');labelLayer.id='lake-label-layer';labelLayer.setAttribute('aria-hidden','true');
  labelLayer.style.cssText='position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:2';
  $('scene').after(labelLayer);
  for(const lake of named){
    if((lake.area<25000 && lake.sourceId!==illincochaId) || Math.abs(lake.worldX-world.centerX)>world.width/2-80 || Math.abs(lake.worldZ)>world.depth/2-80)continue;
    const el=document.createElement('span');el.className='lake-label';el.textContent=lake.sourceId===illincochaId?illincochaName:lake.name;el.style.display='none';labelLayer.append(el);lakeLabels.push({lake,el});
  }
}
function populateRoutes() {
  const list = $('routes-list'), search = $('routes-search');
  const byId = new Map([...routes.etapa, ...routes.osm].map(route => [route.id, route]));
  function render() {
    const query = searchKey(search.value);
    list.replaceChildren();
    for (const [source, title] of [['etapa', 'ETAPA numbered routes'], ['osm', 'Named OSM routes and trails']]) {
      const matches = routes[source].filter(route => searchKey([route.name, ...(route.aliases ?? [])].join(' ')).includes(query));
      if (!matches.length) continue;
      const heading = document.createElement('h3'); heading.className = 'list-heading';
      const swatch = document.createElement('i'); swatch.className = `route-swatch ${source}`; swatch.setAttribute('aria-hidden', 'true');
      heading.append(swatch, title); list.append(heading);
      for (const route of matches) {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'place-item'; button.dataset.route = route.id;
        if (route.note) button.title = route.note;
        const name = document.createElement('span'); name.className = 'place-name'; name.textContent = route.name;
        const detail = document.createElement('small');
        const label = route.match === 'mapped-section' ? 'Mapped section' : route.match ? 'OSM alignment' : route.kind === 'relation' ? 'OSM route' : 'OSM trail';
        detail.textContent = `${label} · ${(route.length / 1000).toFixed(1)} km${route.clipped ? ' in this map' : ''}`;
        button.append(name, detail); list.append(button);
      }
    }
    if (!list.children.length) {
      const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'No routes match that search.'; list.append(empty);
    }
    updatePlaceSelection();
  }
  for (const type of ['lakes', 'routes']) {
    on($(`places-${type}-button`), 'click', () => {
      for (const section of ['lakes', 'routes']) {
        const visible = section === type;
        $(`places-${section}`).hidden = !visible;
        $(`places-${section}-button`).setAttribute('aria-pressed', String(visible));
      }
    });
  }
  on(list, 'click', event => {
    const route = byId.get(event.target.closest('[data-route]')?.dataset.route);
    if (route) {
      if (!preferences[routePreference[route.source]]) setRouteVisibility(route.source, true);
      jumpToMap(route.x, route.z, route);
    }
  });
  on(search, 'input', render); render();
}
function updatePlaceSelection(){
  document.querySelectorAll('[data-lake]').forEach(el=>{const selected=selectedLake&&Number(el.dataset.lake)===selectedLake.index;el.classList.toggle('selected',!!selected);el.setAttribute('aria-pressed',String(!!selected));});
  document.querySelectorAll('[data-route]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.route===selectedRoute?.id)));
}
function routeMap(lines, source, selected = false) {
  const layer = document.createElement('canvas');
  layer.width = mapBase.width; layer.height = mapBase.height;
  drawRouteLines(layer.getContext('2d'), lines, world, source, selected);
  return layer;
}
function selectRoute(route) {
  selectedRoute = route;
  const visible = route && preferences[routePreference[route.source]];
  routes.select(visible ? route : null);
  selectedRouteMap = visible && mapBase ? routeMap(route.lines, route.source, true) : null;
}
function syncRouteLayers() {
  const paths=routes.configure({ etapa: preferences.etapaRoutes, osm: preferences.osmRoutes, guides: preferences.trailGuides });
  renderer.setTrails?.(paths);
}
function setRouteVisibility(source, visible) {
  preferences[routePreference[source]] = visible;
  $(`${source}-routes`).checked = visible;
  syncRouteLayers();
  if (selectedRoute?.source === source) selectRoute(selectedRoute);
  savePreferences(preferences);
  drawMap();
}
function ensureMap() {
  if (mapReady || !world) return;
  mapReady = true;
  buildMap();
  if (selectedRoute) selectRoute(selectedRoute);
}
function buildMap() {
  const canvas=$('map-canvas'); if(!canvas)return;
  // Keep actual DEM aspect, north at the top. The map is shaded relief, not an invented park boundary.
  const size=560;canvas.width=size;canvas.height=Math.round(size*world.depth/world.width);
  mapBase=document.createElement('canvas');mapBase.width=canvas.width;mapBase.height=canvas.height;
  const ctx=mapBase.getContext('2d',{alpha:false});const image=ctx.createImageData(mapBase.width,mapBase.height);
  const data=image.data, w=image.width, hPx=image.height;
  const lightLen=Math.hypot(-.5,.7,-.5), lx=-.5/lightLen, ly=.7/lightLen, lz=-.5/lightLen;
  const invW=1/(w-1), invH=1/(hPx-1), halfW=world.width*.5, halfD=world.depth*.5;
  for(let py=0;py<hPx;py++){
    const z=py*invH*world.depth-halfD;
    for(let px=0;px<w;px++){
      const x=world.centerX+px*invW*world.width-halfW;
      const off=(py*w+px)*4;
      if(world.sampleWater(x,z)){
        data[off]=37;data[off+1]=107;data[off+2]=114;data[off+3]=255;
        continue;
      }
      const h=world.sampleBase(x,z)+3000;
      const dx=(world.sampleBase(x+40,z)-world.sampleBase(x-40,z))/80;
      const dz=(world.sampleBase(x,z+40)-world.sampleBase(x,z-40))/80;
      const invLen=1/Math.hypot(dx,1,dz);
      const shade=clamp((-dx*lx+ly-dz*lz)*invLen*.40+.58,.3,1);
      const t=clamp((h-3100)/1400,0,1);
      data[off]=(65+t*73)*shade;
      data[off+1]=(92+t*45)*shade;
      data[off+2]=(70+t*30)*shade;
      data[off+3]=255;
    }
  }
  ctx.putImageData(image,0,0);
  const sx=image.width/world.width;
  // Vector outlines keep small lakes visible beyond the binary mask's resolution.
  ctx.fillStyle='#377d84';ctx.strokeStyle='#85b7ae';ctx.lineWidth=.65;
  for(const lake of world.lakes){
    ctx.beginPath();
    for (const ring of [lake.outline, ...(lake.islands || [])]) {
      ring.forEach(([gx,gy],i)=>{
        const xx=gx/(world.meta.nx-1)*image.width,yy=(1-gy/(world.meta.ny-1))*image.height;
        if(i===0)ctx.moveTo(xx,yy);else ctx.lineTo(xx,yy);
      });
      ctx.closePath();
    }
    ctx.fill('evenodd');ctx.stroke();
  }
  drawFieldMap(ctx, world.field, world);
  ctx.strokeStyle='rgba(230,235,206,.10)';ctx.lineWidth=1;
  for(let i=1;i<5;i++){const xx=i*image.width/5,yy=i*image.height/5;ctx.beginPath();ctx.moveTo(xx,0);ctx.lineTo(xx,image.height);ctx.moveTo(0,yy);ctx.lineTo(image.width,yy);ctx.stroke();}
  for (const source of ['osm', 'etapa']) routeMaps[source] = routeMap(routes.lines[source], source);
  mapScale=sx;
  on(canvas,'click',event=>{
    if(!ready)return;
    const rect=canvas.getBoundingClientRect();
    const x=world.centerX+((event.clientX-rect.left)/rect.width-.5)*world.width;
    const z=((event.clientY-rect.top)/rect.height-.5)*world.depth;
    const snap = 3.5 * world.width / rect.width;
    let closest = null, best = snap;
    for (const photo of world.field.photos) {
      const d = Math.hypot(x-photo.x,z-photo.z);
      if (d < best) { closest = photo; best = d; }
    }
    if (closest) { jumpToMap(closest.x, closest.z); return; }
    jumpToMap(clamp(x,world.centerX-world.width/2+140,world.centerX+world.width/2-140),clamp(z,-world.depth/2+140,world.depth/2-140));
  });
}
function drawMap(){
  const canvas=$('map-canvas');if(!canvas||!mapBase||!mapOn)return;
  const ctx=canvas.getContext('2d');ctx.drawImage(mapBase,0,0);
  for (const source of ['osm', 'etapa']) {
    if (preferences[routePreference[source]]) ctx.drawImage(routeMaps[source], 0, 0);
  }
  if (selectedRouteMap) ctx.drawImage(selectedRouteMap, 0, 0);
  expedition?.drawMap(ctx,world.width,world.depth);
  const position=pilot.mode==='orbit'?orbit.target:pilot;
  const px=((position.x-world.centerX)/world.width+.5)*canvas.width,py=(position.z/world.depth+.5)*canvas.height;
  if(selectedLake){
    const lx=((selectedLake.worldX-world.centerX)/world.width+.5)*canvas.width,ly=(selectedLake.worldZ/world.depth+.5)*canvas.height;
    ctx.strokeStyle='#f1c375';ctx.lineWidth=2;ctx.beginPath();ctx.arc(lx,ly,9,0,Math.PI*2);ctx.stroke();
  }
  const route=freeFlight() && soaring?.navigation;
  if(route)route.draw(ctx,pilot);
  const goal=route?.goal;
  const range=goal && Math.hypot(goal.x-pilot.x,goal.z-pilot.z);
  text('map-label',goal ? route.name+' · '+(range>=1000?(range/1000).toFixed(1)+' km':Math.round(range)+' m') :
    route?.samples>1 ? 'Flight path' : 'The massif');
  const h=pilot.mode==='orbit'?orbit.angle+Math.PI:pilot.flight?.roll?.heading??pilot.heading;
  ctx.save();ctx.translate(px,py);ctx.rotate(h);
  ctx.fillStyle='rgba(246,222,169,.18)';ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,55,-Math.PI/2-.55,-Math.PI/2+.55);ctx.closePath();ctx.fill();
  if(route)ctx.scale(1.65,1.65);
  ctx.shadowBlur=10;ctx.shadowColor='rgba(0,0,0,.8)';ctx.fillStyle='#ffe3a6';ctx.strokeStyle='#21352d';ctx.lineWidth=route?2.7:2;
  ctx.beginPath();ctx.moveTo(0,-11);ctx.lineTo(7,8);ctx.lineTo(0,4);ctx.lineTo(-7,8);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  ctx.fillStyle='#eef3de';ctx.font='500 19px system-ui';ctx.fillText('N',canvas.width-29,30);
  ctx.fillStyle='rgba(9,26,25,.75)';ctx.fillRect(15,canvas.height-36,105,24);
  ctx.strokeStyle='#dde7d7';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(22,canvas.height-20);ctx.lineTo(22+2000*mapScale,canvas.height-20);ctx.stroke();ctx.font='14px system-ui';ctx.fillStyle='#e5eddc';ctx.fillText('2 km',84,canvas.height-16);
}
function updateLabels(){
  const candidates=[];camera.getWorldDirection(labelForward);
  const hiddenLake=fieldAtlas?.mysteryLake;
  for(const item of lakeLabels){
    item.el.style.display='none';
    if(!labelsOn||item.lake===hiddenLake||document.body.classList.contains('cinematic'))continue;
    const l=item.lake;tmp.set(l.worldX,l.worldY+14,l.worldZ);
    const distance=tmp.distanceTo(camera.position);
    if(distance<110||distance>8500)continue;
    labelTo.copy(tmp).sub(camera.position);if(labelTo.dot(labelForward)<0)continue;
    // Terrain occlusion by height samples, so labels do not float through nearby ridges.
    let hidden=false;
    for(let i=1;i<=12;i++){
      const t=i/13;const x=camera.position.x+labelTo.x*t,z=camera.position.z+labelTo.z*t,y=camera.position.y+labelTo.y*t;
      if(world.sampleHeight(x,z)>y+8){hidden=true;break;}
    }
    if(hidden)continue;
    labelScreen.copy(tmp).project(camera);
    if(Math.abs(labelScreen.x)>.89||labelScreen.y<-.63||labelScreen.y>.7||labelScreen.z>1)continue;
    const x=(labelScreen.x*.5+.5)*innerWidth,y=(-labelScreen.y*.5+.5)*innerHeight;
    // The label sits above its map point. Leave both rows of the
    // walking controls clear on a short screen, and the lesson corner
    // in a taller view. Never move a name away from its lake.
    if(pilot.mode==='walk' && y<128 && (innerHeight<=540 || x<220) && !$('walk-lesson').hidden)continue;
    candidates.push({...item,x,y,distance});
  }
  candidates.sort((a,b)=>(a.lake===selectedLake?-1:0)-(b.lake===selectedLake?-1:0)||a.distance-b.distance);
  const used=[];
  for(const item of candidates){
    if(used.length>=6)break;
    if(used.some(p=>Math.abs(p.x-item.x)<160&&Math.abs(p.y-item.y)<36))continue;
    item.el.style.display='block';item.el.style.left=`${item.x}px`;item.el.style.top=`${item.y}px`;
    item.el.classList.toggle('selected',item.lake===selectedLake);used.push(item);
  }
}
function nearbyLakeLabel(point,descriptive=false) {
  let closest, distance = 1700;
  for (const lake of world.lakes) {
    if (!lake.name || lake===fieldAtlas?.mysteryLake || (descriptive && !/\p{L}{2}/u.test(lake.name))) continue;
    const metres = Math.hypot(point.x - lake.worldX, point.z - lake.worldZ);
    if (metres < distance) { distance = metres; closest = lake; }
  }
  return closest ? 'Near ' + (closest.sourceId===illincochaId?illincochaName:closest.name) : 'Cajas massif';
}

function syncAimPoint(){
  const aiming=mouseLock?.active && !watch && !skyLook;
  $('crosshair').hidden=!aiming && (pilot.mode!=='flight' || chase);
}
function updateHud(){
  const position=pilot.mode==='orbit'?camera.position:pilot;
  const altitude=position.y+world.baseElevation;
  const ground=world.sampleHeight(position.x,position.z)+world.baseElevation;
  text('altitude-value',Math.round(altitude).toLocaleString());
  text('clearance-value',Math.max(0,Math.round(altitude-ground)).toLocaleString());
  text('speed-value',Math.round(pilot.actualSpeed*3.6).toLocaleString());
  const viewDirection = pilot.mode==='orbit' || skyLook || expedition?.following ? camera.getWorldDirection(new THREE.Vector3()) : null;
  const heading=Math.round(viewDirection ? angleHeading(Math.atan2(viewDirection.x,-viewDirection.z)) : courseHeading())%360;
  text('heading-value',`${String(heading).padStart(3,'0')}°${skyLook?' '+['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'][Math.round(heading/22.5)%16]:''}`);
  if($('compass-needle'))$('compass-needle').style.transform=`rotate(${-heading}deg)`;
  const coord=world.worldToGeo(position.x,position.z);
  const lon=coord.lon??coord.lng??coord.longitude??coord[0];
  const lat=coord.lat??coord.latitude??coord[1];
  if(Number.isFinite(lat)&&Number.isFinite(lon))text('coordinates-value',`${Math.abs(lat).toFixed(4)}° S  ${Math.abs(lon).toFixed(4)}° W`);
  text('fps-value',`${Math.round(averageFps)} fps${renderer.isSoftwareRenderer?' · Canvas':''}`);
  const walking = pilot.mode === 'walk';
  const hidden = skyLook || expedition?.inBook || fieldCamera?.active || fieldToolsOpen ||
    document.querySelector('dialog[open], .panel:not([hidden])') || document.body.classList.contains('cinematic');
  updateValleyGuide(!hidden && !mapOn && !watch && !travel?.phase && !expedition.active && !trailPractice);
  riverWalk?.show(!hidden && !mapOn && !watch && !travel?.phase && !expedition.active);
  fordControls?.show(!hidden && !mapOn,!watch && !travel?.phase && !expedition.active);
  $('hud').classList.toggle('travelling', !hidden && !mapOn && !watch && !travel.phase &&
    (pilot.cruising || walking && (walkingSpeed > .1 || expedition.following)));
  const flightReadout = $('flight-readout');
  $('barrel-roll').hidden=!freeFlight() || !pilot.cruising;
  flightReadout.hidden = !!(hidden || mapOn || watch || sceneAtmosphere === 'sky' ||
    document.body.hasAttribute('data-handoff') || pilot.mode !== 'flight' || !pilot.cruising);
  if (!flightReadout.hidden) {
    const phase = pilot.flight?.phase;
    const state = {
      roll:'Barrel roll','pull-out':'Pulling up',
      thermal:'Thermal', dive:'Diving', skim:'Skimming', 'ridge-lift': 'Ridge lift', 'lee-sink': 'Sinking air', flap: 'Flapping', 'clearance-assist': 'Ground assist',
    }[phase] ?? 'Gliding';
    const rate = pilot.flight?.verticalSpeed ?? 0;
    const sign = rate >= .05 ? '+' : rate <= -.05 ? '−' : '';
    const water = world.sampleWaterLevel?.(pilot.x, pilot.z);
    const surface = Math.max(ground, (water ?? -Infinity) + world.baseElevation);
    flightReadout.dataset.phase = phase ?? 'glide';
    text('flight-air-state', state);
    text('flight-vertical-rate', sign + Math.abs(rate).toFixed(1));
    text('flight-readout-clearance', Math.max(0, Math.round(altitude - surface)).toLocaleString());
    text('flight-readout-altitude', Math.round(altitude).toLocaleString());
  }
  fieldPhotos?.update(!(trailPractice && walking && !expedition.active) && !hidden && $('river-walk').hidden && !watch && !mapOn && !travel?.phase);
  if (!preferences.basicAudio && preferences.streamSounds && walking && !hidden && !document.hidden) {
    let nearest = 30;
    for (const [x,z] of world.field.crossings) nearest = Math.min(nearest, Math.hypot(pilot.x-x,pilot.z-z));
    const ford=world.ford;
    const current=ford ? (.28+.55*Math.sqrt(ford.q/3.5))*Math.max(0,1-ford.distance(pilot.x,pilot.z)/30)**2 : 0;
    const voice=world.streamBanks?.sound(pilot,pilot.heading);
    brook.level(Math.max(current,voice?.gain??0,.44*(1-nearest/30)**2),voice?.pan,voice?.energy);
  } else brook.level(0);
  const zone = walking && world.localZone(position.x, position.z);
  const river = walking && fieldToolsOpen && $('field-readings').open
    ? nearbyRiver(world.field.rivers, position.x, position.z) : '';
  text('field-zone', [zone, river].filter(Boolean).join(' · '));
  const spot = walking && world.field.spotHeights.find(([x,z]) => Math.hypot(position.x-x,position.z-z) < 40);
  text('field-survey', spot ? 'Nearby IGM spot height · ' + spot[2] + ' m' : '');
  const landCover = pilot.mode === 'walk' && world.sampleLandCover(position.x, position.z);
  $('land-cover-value').hidden = !landCover;
  if (landCover) text('land-cover-value', `${landCover} · WorldCover 2021`);
  const motion = pilot.mode==='flight' ? condor?.group.userData.motionState : pilot.mode==='walk' ? hiker?.group.userData.motionState : 'Overview';
  updateBirdCue();
  if(watch)renderWatchBar();
  text('flight-motion-label',pilot.mode==='walk' ? `${motion || 'Standing'} · ${pilot.walkPace}×` : motion||'Paused');
  text('map-heading',`${String(heading).padStart(3,'0')}°`);
  if(!selectedLake&&!selectedRoute){
    text('location-label', nearbyLakeLabel(pilot));
  }
  syncAimPoint();
  document.body.dataset.ready='true';
  document.body.dataset.cruising=String(pilot.cruising);
  if(!skyLook){drawMap();updateLabels();}
  if(sceneAtmosphere==='sky')skyControls?.update(camera,world);
  expedition?.refresh();
}
function inputState(){
  const pressed=(...codes)=>codes.some(k=>keys.has(k)||touchKeys.has(k)||
    remoteKeys.has(k));
  if(!slalom?.active && pilot.mode==='walk')return{
    forward:(pressed('KeyW','forward')?1:0)-(pressed('KeyS','back')?1:0),
    strafe:(pressed('KeyD','right')?1:0)-(pressed('KeyA','left')?1:0),
    turn:(pressed('ArrowRight')?1:0)-(pressed('ArrowLeft')?1:0),
    pitch:(pressed('ArrowUp','up')?1:0)-(pressed('ArrowDown','down')?1:0),boost:pressed('ShiftLeft','ShiftRight','boost')};
  return{
    turn:(pressed('KeyD','ArrowRight','right')?1:0)-(pressed('KeyA','ArrowLeft','left')?1:0),
    pitch:(pressed('KeyW','ArrowUp','forward')?1:0)-(pressed('KeyS','ArrowDown','back')?1:0),
    lift:(pressed('KeyE','up')?1:0)-(pressed('KeyQ','down')?1:0),flap:pressed('KeyF','flap'),boost:pressed('ShiftLeft','ShiftRight','boost')};
}
// Dialogs use their existing buttons, so confirming a new run goes through the same save protection.
function controlJournal(dialog, pad, dt) {
  if(dialog.id==='close-up'){closeUps.control(pad.pressed);return;}
  const pressed=menuPad.read(pad,dt);
  if(dialog.id==='journey-book'){gameMenu.control(pressed);return;}
  scrollPanel(dialog,pad.look.y*dt*1250);
  if (dialog.id==='wildlife-notebook' && fieldNotebook.control(pressed,pad,dt)) return;
  if (dialog.id==='photo-gallery' && photoGallery.control(pressed)) return;
  if (pressed.back || pressed.journal) {
    dialog.close();
    if (pressed.back && toolOpened(dialog)) openFieldTools(fieldToolInvoker);
    else {
      const restored = document.activeElement;
      const parent = restored?.closest('dialog[open], #field-camera:not([hidden])');
      if (parent) focusPanelControl(parent, restored);
    }
    return;
  }
  if (dialog.id === 'field-print' && (pressed.right || pressed.left)) {
    const page = $(pressed.right ? 'print-next' : 'print-prev');
    if (!page.hidden) page.click();
    return;
  }
  if (dialog.id === 'wildlife-notebook' && document.activeElement === $('notebook-species') && (pressed.right || pressed.left)) {
    const select = $('notebook-species');
    select.selectedIndex = (select.selectedIndex + (pressed.right ? 1 : -1) + select.length) % select.length;
    select.dispatchEvent(new Event('change'));
    focusPanelControl(dialog, select);
    return;
  }
  navigatePanel(dialog, pressed, pressed.flap || pressed.pause);
}

function controlOverlay(overlay, pad, dt) {
  let { pressed } = pad;
  if(overlay===$('fishing')) { fishing.control(pad); return; }
  if(overlay===$('kayak')) { wilderness.boat.control(pad); return; }
  if(overlay===$('ford') || overlay===$('river-walk') || overlay.id==='trail-practice'){
    if(pressed.back || pressed.pause)renderer.domElement.focus({preventScroll:true});
    else navigatePanel(overlay,pressed);
    return;
  }
  if (overlay.tagName === 'DIALOG') { controlJournal(overlay, pad, dt); return; }
  if (overlay === $('field-camera')) {
    if (pressed.back || pressed.pause) {
      const invoker = toolOpened(overlay) ? fieldToolInvoker : null;
      fieldCamera.close();
      if (!fieldCamera.active && invoker) openFieldTools(invoker);
      return;
    }
    if (pressed.toggleMode) { $('camera-notebook').click(); return; }
    if (pressed.journal) {
      const gallery = $('camera-gallery');
      focusPanelControl(overlay, gallery);
      gallery.click();
      return;
    }
    if (pressed.resetCamera) fieldCamera.resetFraming();
    // The right stick sweeps and slows down over a subject. The left stick
    // makes the last small correction. Either hands Select back to the shutter.
    const delta = gamepadLookDelta(pad, dt, fieldCamera.steady ? .55 : 1);
    const yaw = delta.yaw + pad.move.x*dt*.42, pitch = delta.pitch - pad.move.y*dt*.32;
    if (yaw || pitch) {
      fieldCamera.turn(yaw, pitch);
      if (document.activeElement !== $('photo-shutter')) $('photo-shutter').focus({preventScroll:true});
    }
    if (pressed.boost) { void fieldCamera.shutter(); return; }
    if (pressed.objective) fieldCamera.toggleMark();
    fieldCamera.holdZoom(Number(pad.actions.ascend)-Number(pad.actions.descend),'pad');
    if (pressed.flap && !overlay.contains(document.activeElement)) focusPanelControl(overlay, $('photo-shutter'));
    navigatePanel(overlay, pressed);
    return;
  }
  if (overlay === $('map-container')) {
    if (pressed.toggleMap || pressed.pause || pressed.back) toggleMap();
    else navigatePanel(overlay, pressed);
    return;
  }
  if (overlay === $('watch-bar')) {
    if (pressed.back || pressed.pause) {
      stopWatch();
      if (fieldToolInvoker?.getAttribute('aria-controls')==='lab-panel') fieldToolInvoker.click();
      return;
    }
    if (pressed.journal) { expedition.openBook(); return; }
    const { yaw, pitch } = gamepadLookDelta(pad, dt);
    watch.yaw -= yaw;
    watch.pitch = clamp(watch.pitch - pitch, -.3, 1.35);
    if (pressed.ascend || pressed.descend) zoomWatch(pressed.ascend ? .8 : 1.25);
    navigatePanel(overlay, pressed);
    return;
  }
  if(overlay===$('plant-panel')){
    const {yaw,pitch}=gamepadLookDelta(pad,dt);
    survey.turn(-yaw,pitch);
  }
  if (overlay === $('habitat-panel')){
    const {yaw,pitch}=gamepadLookDelta(pad,dt);
    lens.turn(-yaw,pitch);
    if(pressed.ascend || pressed.descend)lens.zoomBy(pressed.ascend?1.2:1/1.2);
  }
  pressed = menuPad.read(pad, dt);
  if (overlay !== $('plant-panel') && overlay !== $('habitat-panel')) scrollPanel(overlay, pad.look.y*dt*1250);
  if (pressed.pause || pressed.back) {
    const fromTool = toolOpened(overlay);
    closeTools(); closePanels(); clearInputs();
    if (fromTool) openFieldTools(fieldToolInvoker);
    else if (overlay === $('tools-popover') && fieldToolsFromBook) {
      expedition.openBook();
      focusPanelControl($('journey-book'), $('book-tools'));
    }
  } else if (pressed.journal) {
    closeTools(); closePanels();
    expedition.openBook();
  } else navigatePanel(overlay, pressed);
}

function openFieldCamera() {
  perspectiveBlend.reset();
  if (watch) {
    const {target,view} = watch;
    const track = () => guide.alive(target) ? {x:target.x,y:watchHeight(target,view),z:target.z} : null;
    const id=guide.kind(target);
    const label=fieldCamera.hasRecord(id) ? guide.title(target) : undefined;
    fieldCamera.open(camera.position.clone(),null,{track,label,trackedAnimal:target});
  } else if (!expedition.openObjectiveCamera()) {
    fieldCamera.open(camera.position.clone(),null,wilderness?.cameraOptions()??encounters?.cameraOptions());
  }
}

function openWeatherCamera(){
  if(watch || expedition.active)return openFieldCamera();
  perspectiveBlend.reset();
  if(sceneAtmosphere==='living')weather.update(world,0,preferences.viewDistance);
  const sky=weather.frame;
  const options={panorama:true};
  // A lightning bookmark may be behind a walker. Turn just the lens when
  // needed, preserving an existing composition, a wildlife watch or a task.
  if(sky?.strike && sky.aloft<.88){
    const {x,y,z,top}=sky.strike;
    const aimAt=new THREE.Vector3(x,y+.43*(top-y),z);
    const ndc=aimAt.clone().project(camera);
    if(ndc.z>1 || ndc.z< -1 || Math.abs(ndc.x)>.51 || Math.abs(ndc.y)>.52){
      options.aimAt=aimAt;
      options.label='Lightning';
    }
  }
  fieldCamera.open(camera.position.clone(),null,options);
}

function controllerLost(message = 'Controller disconnected. Movement paused.') {
  fishing?.pause();
  travel?.pause();
  fieldCamera?.cancelCruiseResume();
  stopFlight(message);
}

function unlockFromPad() {
  if (preferences.basicAudio) {
    if (navigator.userActivation?.isActive !== false) unlockSound();
    return;
  }
  if (soundscape?.diagnostics().state !== 'running') unlockSound();
  lagoonWildlife?.unlockCalls();
  if (preferences.streamSounds) brook.unlock();
}

function pollController(dt, overlay) {
  if (overlay !== previousPadOverlay) {
    menuPad.reset();
    if(overlay)remoteKeys.clear();
    gamepad.rearm();
    previousPadOverlay = overlay;
  }
  // An idle or blocked API only needs occasional discovery. A connection event wakes it immediately.
  const now=performance.now()/1000;
  if (!lastPad?.connected && now < nextPadCheck) return null;
  const pad = gamepad.update(), device = pad.device;
  nextPadCheck = pad.connected ? 0 : now + .3;
  const prior = lastPad?.device;
  const changed = device?.index !== prior?.index || device?.id !== prior?.id || device?.mapping !== prior?.mapping;
  const statusChanged = changed || pad.status !== lastPad?.status;
  const lost = changed && lastPad?.supported;
  const interrupted = pad.status === 'unstable' && lastPad?.status === 'ready';
  lastPad = pad;
  if (changed && device) padProfile=applyControllerSettings(gamepad, loadControllerSettings(device));
  if (statusChanged) {
    const hint = {
      disconnected: 'Connect by USB or Bluetooth, then press and release a button with the game in focus.',
      unsupported: 'This controller needs a mapping. Open the controller check below to configure it.',
      centering: 'Release the buttons and centre both sticks for half a second.',
      unstable: unstableInputHelp,
      suspended: 'Return to the game and centre the sticks to resume.',
      unavailable: 'Gamepad input is unavailable in this browser.',
      error: 'The browser could not read the controller. Open the game directly over HTTPS or localhost.',
      ready: 'Connected · ' + (device?.id || 'Game controller'),
    };
    text('controller-status', hint[pad.status] || 'Controller input paused.');
    $('book-pad-hint').hidden = !androidTv && pad.status !== 'ready';
    const padReady = pad.status === 'ready';
    const layout=padReady && padProfile?gamepad.getDevices().find(p=>p.index===device.index):null;
    const keysOnPad=padReady?usePad(device.id,padProfile,layout?defaultProfileFor(layout):undefined):null;
    fishing?.input(padReady?'pad':null);
    $('hud').classList.toggle('pad-prompts', padReady);
    $('swap-form').querySelector('kbd').textContent = keysOnPad?.toggleMode ?? 'T';
    $('photo-open').querySelector('kbd').textContent = keysOnPad?.back ?? 'P';
    const journalKey=keysOnPad?.toggleMode ?? 'J';
    $('camera-notebook').querySelector('kbd').textContent=journalKey;
    $('photo-discovery').querySelector('kbd').textContent=journalKey;
    $('photo-shutter').querySelector('kbd').textContent=keysOnPad?.flap ?? 'Space';
    $('field-photo-open').querySelector('kbd').textContent = padReady ? 'D-pad left' : 'V';
    $('barrel-roll').querySelector('kbd').textContent=padReady?'D-pad up':'C';
    if(!guideDevice || guideDevice==='controller')gameMenu?.inputChanged();
    fieldCamera?.syncPad();
    fieldNotebook?.syncPad();
    photoGallery?.syncPad();
  }
  if (slalom?.active && (interrupted || lost)) { slalom.pause(); return null; }
  if (interrupted) controllerLost('Controller signal unstable. Movement paused. See Controls → Controller.');
  else if (lost) controllerLost();
  else if (statusChanged && pad.status === 'unstable') toast('Controller signal unstable. See Controls → Controller.');
  if (changed || pad.status !== 'ready') {
    fieldCamera?.release('pad');
    return null;
  }
  const { pressed } = pad;
  // A controller button counts as the gesture browsers wait for. Without
  // this, a player who never touches the keyboard would walk in silence.
  const buttonDown=Object.values(pressed).some(Boolean);
  if (buttonDown) unlockFromPad();
  if(buttonDown || pad.move.x || pad.move.y || pad.look.x || pad.look.y)fishing?.input('pad');
  if (slalom?.active) { slalom.control(pressed); return pad; }
  if (overlay) { controlOverlay(overlay, pad, dt); return null; }
  if(wilderness?.interactive && (pressed.resetCamera || pressed.up || pressed.down)){
    if(pressed.up)void openBackpack();
    else wilderness.action(!!pressed.down);
    return null;
  }
  if (pressed.journal) { expedition.openBook(); return null; }
  if (pressed.objective) {
    if (expedition.active) expedition.action();
    else if (!valleyAction()) contextualTravel({walkOnLanding:false});
    return null;
  }
  if (pressed.pause) {
    if (skyLook) setSkyLook(null);
    else if (birdView()) { toggleCruise(); gamepad.rearm(); }
    else openMenu();
    return null;
  }
  if (pressed.left && fieldPhotos.view()) return null;
  if (!expedition.active && !skyLook && (pressed.left || pressed.right)) {
    const modes = ['walk','flight','orbit'];
    setMode(modes[(modes.indexOf(pilot.mode) + (pressed.right ? 1 : modes.length-1)) % modes.length]);
    return null;
  }
  if (pressed.toggleMode) { contextualTravel(); return null; }
  if (pressed.back) { openFieldCamera(); return null; }
  if (pressed.flap && !pad.move.x && !pad.move.y && !pad.look.x && !pad.look.y && watchAttendedBird()) return null;
  if (pressed.flap && !pad.move.x && !pad.move.y &&
      !(pilot.mode==='walk' && (world.rockSmash.inReach(cutPose()) || world.vegetationEnabled && world.plantCuts.treeAhead(cutPose()))) && offerHand()) return null;
  if (pressed.flap && pilot.mode==='walk') {
    keys.add('PadCut');
    useTool();
  }
  if (pressed.toggleMap) toggleMap();
  if (pressed.cycleCamera && !skyLook) {
    if (pilot.mode === 'walk') setWalkFirstPerson(!preferences.walkFirstPerson);
    else toggleFlightCamera();
  }
  if (pressed.resetCamera) {
    padLook.yaw = padLook.pitch = 0;
    expedition.faceTrail();
    if (pilot.mode === 'walk' && !skyLook) pilot.pitch = -.03;
    firstFrame = true;
  }
  const delta = gamepadLookDelta(pad, dt);
  if (skyLook) {
    skyLook.heading = wrapAngle(skyLook.heading + delta.yaw);
    skyLook.pitch = clamp(skyLook.pitch + delta.pitch,-.26,1.53);
  } else if (pilot.mode === 'orbit') {
    orbit.angle = wrapAngle(orbit.angle - delta.yaw);
    orbit.tilt = clamp(orbit.tilt - delta.pitch,.14,1.48);
    const zoom = Number(pad.actions.descend) - Number(pad.actions.ascend);
    zoomOrbit(Math.exp(zoom * dt));
  } else if (pilot.mode === 'flight') {
    if (pressed.down && fishing.available && fishing.open()) return null;
    if (pressed.up && freeFlight())barrelRoll(pad.move.x);
    if (pressed.down && freeFlight() && !fishing.available)changeFlightCourse();
    padLook.yaw = wrapAngle(padLook.yaw + delta.yaw);
    padLook.pitch = clamp(padLook.pitch + delta.pitch,-.9,.9);
  } else {
    if (pad.move.x || pad.move.y) expedition.stopFollowing();
    if (pressed.up || pressed.down) changeWalkPace(pilot.walkPace + (pressed.up ? 1 : -1));
    if (pressed.descend && !expedition.active && wilderness?.fishShortcut())return null;
    if (pressed.descend && fishing.available && fishing.open()) return null;
    if (pressed.descend && !fishing.available)dig();
    // The shoulder still casts a stone from a standstill at a lake.
    if(pressed.ascend && !pilot.jump &&
        (pad.move.x || pad.move.y || !encounters.skipping.begin(pilot,'pad')))jump();
    if (!pad.actions.ascend) encounters.skipping.release('pad');
  }
  return pad;
}

// Names stay hidden here for as long as they do in the field journal.
const haptics = makeHaptics({index:()=>lastPad?.status==='ready' ? lastPad.device.index : null, enabled:()=>preferences.rumble});
const soundCaptions = makeSoundCaptions({root:$('sound-captions'),live:$('sound-captions-live'),
  recorded:id=>!!fieldCamera?.hasRecord(id),heard:id=>!!fieldNotebook?.hasHeard(id),
  // Finishing a round of Frog chorus teaches the three calls by ear.
  frogNamed:()=>{
    try {return JSON.parse(localStorage.getItem('cajas-close-up-v1-frogs'))?.best!==undefined;} catch {return false;}
  }});
function hearSound(event) {
  if (!ready || document.hidden || !preferences.soundCaptions || document.querySelector('dialog[open]')) return;
  soundCaptions.hear(event);
}

const followCamera = createFollowCamera();
const walkingEye = createWalkingEye();
function visibleHikerSightline() {
  return hiker?.group.visible && !watch && !skyLook && !fieldCamera?.active ? hiker.sightline : null;
}
// An establishing shot above the trailhead for the opening menu only.
// The walker and saved checkpoint stay on Ruta 1 below the camera.
function frameToreadora(){
  const narrow=camera.aspect<1.1;
  const heading=Math.PI+(narrow ? .36 : .16);
  camera.position.set(3005,1032,-2580);
  camera.rotation.set(-.24,-heading,0,'YXZ');
  camera.fov=56;
  camera.updateProjectionMatrix();
  hiker.group.visible=false;
  const bird=condor.group;
  bird.visible=true;
  const depth=narrow ? Math.max(5,4.65/camera.aspect) : 4.85;
  bird.position.set(narrow?0:depth*camera.aspect*.184,depth*(narrow ? .29 : -.076),-depth)
    .applyQuaternion(camera.quaternion).add(camera.position);
  bird.rotation.set(-.015,-heading+.34,.20+(motionPref?0:.066*Math.sin(elapsed*.65)),'YXZ');
}
function focusedAnimal(){
  if(lens?.turf)return lens.turf;
  if(birdStudy?.plant&&fieldCamera?.active){
    const mesh=birdStudy.plant;
    const {center,radius}=mesh.geometry.boundingSphere;
    const target=mesh.localToWorld(center.clone());
    return {kind:'botanical',target,plant:mesh.position,radius:clamp(radius*mesh.scale.y*.62,.14,.34)};
  }
  const subject=lens?.animal??birdStudy?.target??watch?.target;
  // Nearby tussocks bend down in the same short corridor used by the
  // meadow camera. Taller foliage and terrain still occlude the bird.
  if (subject?.sp && !subject.isSoarer && ['ground','perch'].includes(subject.mode) &&
      subject.y-world.sampleHeight(subject.x,subject.z)<.8) {
    return {x:subject.x,y:subject.y,z:subject.z,heading:subject.heading,profile:{body:subject.sp.length}};
  }
  if(subject?.profile)return subject;
  if(fieldCamera?.active&&!subject&&!lens?.active)return portraitMeadow(camera,world,fauna);
  if(subject || watch || fieldCamera?.active || lens?.active)return null;
  return wilderness?.sightline()??null;
}
function updateCamera(dt){
  if(fishing?.active){
    if(!fishing.airborne){fishing.applyCamera();syncPlayerVisibility(true);}
    return;
  }
  if(wilderness?.boat.boat){
    wilderness.boat.frame(dt);
    syncPlayerVisibility(true);
    return;
  }
  if(freeRoamEntryFromOpeningBook && $('journey-book').open){frameToreadora();return;}
  if(fieldCamera?.active){fieldCamera.apply();return;}
  if(lens?.active){syncPlayerVisibility(true);lens.apply(dt);return;}
  const walkGround=pilot.mode==='walk' && !birdView() ? walkingEye(pilot,dt,firstFrame||motionPref) : undefined;
  let watchShift = 0;
  if(watch&&!skyLook){
    if(watch.source?.alive(watch.target))watchShift=updateWatchCamera(dt);
  }else if(skyLook){
    camera.position.copy(skyLook.position);
    camera.rotation.order='YXZ';camera.rotation.set(skyLook.pitch,-skyLook.heading,0,'YXZ');
    camera.fov=72;
  }else if(pilot.mode==='orbit'){
    const r=orbit.radius*Math.cos(orbit.tilt);
    desiredCamera.set(orbit.target.x+Math.sin(orbit.angle)*r,orbit.target.y+Math.sin(orbit.tilt)*orbit.radius,orbit.target.z-Math.cos(orbit.angle)*r);
    desiredCamera.y=Math.max(desiredCamera.y,world.sampleHeight(desiredCamera.x,desiredCamera.z)+120);
    camera.position.copy(desiredCamera);camera.up.set(0,1,0);camera.lookAt(orbit.target);camera.fov=60;
  }else if(!birdView() && pilot.mode==='walk' && preferences.walkFirstPerson){
    camera.position.set(pilot.x,walkGround+1.63,pilot.z);
    const lean=toolSwing?.digLean || 0;
    camera.rotation.set(pilot.pitch-lean*clamp(pilot.pitch+.6,0,.66),-expedition.viewHeading,0,'YXZ');
    camera.fov=65;
  }else if(pilot.mode==='walk'||chase||forcedChase()){
    // During unfold, the simulation still owns a hiker pose while the shot follows the grounded condor.
    const subject = forcedChase() ? { ...pilot, mode:'flight', flight:null, y:condor.group.position.y } :
      expedition.following ? {...pilot,heading:expedition.viewHeading} : pilot;
    const pose=followCamera(subject,world,dt,{
      snap:firstFrame||motionPref,walkGround,walkDistance:preferences.walkDistance,walkSpeed:walkingSpeed,aspect:camera.aspect,
      digLean:toolSwing?.digLean,steady:motionPref,
      padSpace:touchPointer.matches && camera.aspect<1 ? clamp((800-innerHeight)/230,0,1) : 0,
    });
    camera.position.copy(pose.position);
    camera.rotation.order='YXZ';
    camera.up.set(0,1,0);camera.lookAt(pose.target);camera.fov=pose.fov;
  }else{
    camera.position.set(pilot.x,pilot.y,pilot.z);
    const roll=pilot.flight?.roll;
    const viewPitch=roll ? roll.trim+(pilot.pitch-roll.trim)*(motionPref?0:.26) : pilot.pitch;
    const viewHeading=roll ? roll.heading+wrapAngle(pilot.heading-roll.heading)*(motionPref?0:.26) : pilot.heading;
    camera.rotation.set(viewPitch,-viewHeading,motionPref?0:pilot.bank*.12+(roll?.angle??0),'YXZ');
    camera.fov=68;
  }
  if (pilot.mode === 'flight' && !watch && !skyLook && (padLook.yaw || padLook.pitch)) {
    if (chase) {
      camera.rotation.set(clamp(camera.rotation.x+padLook.pitch,-1.48,1.48),camera.rotation.y-padLook.yaw,0,'YXZ');
    } else {
      camera.rotateY(-padLook.yaw);
      camera.rotateX(padLook.pitch);
    }
  }
  camera.updateProjectionMatrix();
  if (watch && !skyLook && (watchShift || watch.shiftX)) {
    // Keep the animal in the remaining view without rotating the horizon.
    camera.projectionMatrix.elements[8] += watch.shiftX;
    camera.projectionMatrix.elements[9] += watchShift;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  if (watch || skyLook || pilot.mode === 'orbit') perspectiveBlend.reset();
  const nearBody = perspectiveBlend.apply(camera,dt,world,pilot,motionPref);
  syncPlayerVisibility(nearBody);
  firstFrame=false;
}
function zoomOrbit(factor) {
  orbit.radius = clamp(orbit.radius * factor, 500, 24500);
}
function toggleFlightCamera() {
  if(pilot.mode!=='flight' || forcedChase())return;
  beginPerspectiveBlend();
  chase=!chase;preferences.chase=chase;savePreferences(preferences);firstFrame=true;updateModeUI();
}
function syncWalkPace() {
  const pace = pilot.walkPace,
    slider = $('walk-pace-slider');
  const speeds = `${(pace * HIKER_PACE.walk).toFixed(1)} m/s walking · ${(pace * HIKER_PACE.run).toFixed(1)} m/s running`;
  slider.value = pace;
  slider.setAttribute('aria-valuetext', `${pace}×, ${speeds}`);
  text('walk-pace-setting', `${pace}×`);
  text('walk-pace-speeds', speeds);
}
function changeWalkPace(value) {
  const pace = Math.round(clamp(value, HIKER_PACE.min, HIKER_PACE.max));
  if (pace === pilot.walkPace) return;
  pilot.walkPace = preferences.walkPace = pace;
  syncWalkPace();
  savePreferences(preferences);
}

function setWalkFirstPerson(enabled) {
  if (travel?.phase) return;
  beginPerspectiveBlend();
  preferences.walkFirstPerson=enabled;
  firstFrame=true;
  syncPreferencesUI();
  updateModeUI();
  savePreferences(preferences);
}
function changeWalkDistance(value) {
  preferences.walkDistance=Math.round(clamp(value,3,18)*2)/2;
  syncPreferencesUI();savePreferences(preferences);
}
let visionOn = false, drawVision;
function toggleVision() {
  visionOn = !visionOn;
  active('vision-toggle', visionOn);
  document.body.classList.toggle('condor-vision', visionOn);
  if (visionOn) {
    drawVision ??= createCondorVision(renderer, world, { wildlife, fauna, lagoon: lagoonWildlife });
    if (document.body.classList.contains('cinematic')) cleanView(false);
  }
  toast(visionOn ? 'Condor Vision on' : 'Condor Vision off', 1500);
}

function cutPose(){
  return {x:pilot.x,y:world.sampleHeight(pilot.x,pilot.z),z:pilot.z,heading:pilot.heading};
}
function jump(demo=false){
  if(!ready || pilot.mode!=='walk' || pilot.jump || wilderness?.climbing || watch || skyLook || travel.phase ||
      controllerOverlay() || encounters.busy || fishing.active || slalom.active || !toolSwing.ready)return;
  expedition.stopFollowing();
  descent?.pause();
  if(!demo)trailPractice?.cancel();
  hiker.cancelCameraLowering();
  startJump(pilot,world);
}
function canUseTool(){
  return ready && toolSwing.ready && !pilot.jump && !wilderness?.climbing && (expedition.active || !wilderness?.naturalist) &&
    pilot.mode==='walk' && !watch && !skyLook &&
    !travel.phase && !encounters.busy && !controllerOverlay();
}
function dig(){
  if(!canUseTool())return;
  const pose=cutPose();
  if(expedition.following)pose.heading=expedition.viewHeading;
  const hit=world.digging.start(pose,motionPref,site=>{
    const found=site.layer===1 && fieldFinds.reveal([site],pose);
    if(!expedition.active && wilderness?.active)wilderness.scoop(site);
    else if(!found)toast('Just soil this time',1400,'tool');
  },!expedition.active && !!wilderness?.active);
  if(hit.blocked){
    const hint={
      water:'Step back onto dry ground', rock:'Try soil away from the rocks',
      slope:'Find a flatter patch of ground', hard:'Look for soft ground',
      bottom:'At the seep · Choose Shovel and press Enter to open an outlet.',
      tree:'Move clear of the tree roots', dug:'Already dug here · Take a few steps',
    }[hit.blocked];
    if(hint)toast(hint,1700,'tool');
    return;
  }
  expedition.stopFollowing();
  hiker.cancelCameraLowering();
  repeatStrike=false;
  toolSwing.start(pose,[hit],motionPref);
  soundscape?.useTool(hit);
}
function useTool(repeating=false){
  if(!canUseTool())return;
  const pose=cutPose();
  const rock=world.rockSmash.strike(pose,motionPref,hit=>{
    if(hit.smashed)fieldFinds.reveal([hit],pose);
    toast(hit.smashed ? 'Rock smashed' : 'Hit '+hit.hits+' of '+hit.required+' · Hold to smash',1200,'tool');
    if(!expedition.active)wilderness?.harvest(hit);
  });
  if(!rock && !world.vegetationEnabled){
    if(!repeating)toast('Face a nearby rock or turn on Plants & woodland in Graphics.');
    return;
  }
  expedition.stopFollowing();
  hiker.cancelCameraLowering();
  const hits=rock ? [rock] : world.plantCuts.swing(pose,motionPref,wildlife?.visitShrubs);
  const hit=primaryCut(hits);
  if(!rock)world.habitats.cut(hits,hit,pose);
  repeatStrike=rock ? !rock.smashed : hit?.kind==='tree' && !hit.felled;
  toolSwing.start(pose,hits,motionPref);
  soundscape?.useTool(hit);
  if(rock)return;
  fieldFinds.reveal(hits,pose);
  if(hit?.kind==='tree'){
    toast(hit.felled ? 'Tree felled' : 'Chop '+hit.chops+' of '+hit.required+' · Hold to finish',1300,'tool');
  }else if(motionPref && !repeating){
    toast(({grass:'Grass cut.',bush:'Bush cut.',reed:'Reeds cut.'})[hit?.kind] ?? 'No plants or rocks in reach.',1200,'tool');
  }
  if(!expedition.active)wilderness?.harvest(hit);
}
function offerHand(){
  if(pilot.mode!=='walk' || watch || skyLook || travel.phase || expedition.active || toolSwing.disturbing || controllerOverlay())return false;
  return encounters.offer(pilot);
}
function canOpenBackpack(){
  return ready && pilot.mode==='walk' && !pilot.jump && !travel.phase && !watch && !skyLook &&
    !practiceId && !thermalPractice && !expedition.active && !encounters.busy && !controllerOverlay() &&
    !wilderness?.climbing && !slalom.active && !descent?.guidingFlight && sceneAtmosphere!=='sky';
}
async function openBackpack(start=false,site=start?params.get('site'):null){
  closeTools();
  if(!canOpenBackpack()){
    toast('Open the backpack on foot in Free Explore. Try Simulations → Wilderness.');
    return;
  }
  if(document.body.classList.contains('cinematic'))cleanView(false);
  stopFlight();
  if(!wilderness){
    try{
      const {createWilderness}=await import('./wilderness/outing.js');
      if(!canOpenBackpack())return;
      let previousSky=null;
      wilderness??=createWilderness({world,scene,camera,pilot,hiker,fauna,sound:soundscape,fishing,
        reduced:motionPref,software:!!renderer.isSoftwareRenderer,practice:wildStart,
        canUse:canOpenBackpack,clear:stopFlight,focus:()=>renderer.domElement.focus({preventScroll:true}),
        place:pose=>placePilot(pose),location:nearbyLakeLabel,toast,dig,cut:useTool,swingReady:()=>toolSwing.ready,
        arrive:()=>captureFreeRoam({visited:true}),sky:()=>weather.frame,encountersOn:()=>preferences.encounters,
        time(hour){
          if(weather.archive || weather.frame?.replay){
            toast('Stop the weather replay before changing camp time.');
            return false;
          }
          previousSky??={preset:sceneAtmosphere,weather:weather.snapshot()};
          weather.seek(2,{sunHour:hour,play:!motionPref,recenter:true});
          atmosphere('living',false);
          return true;
        },
        restore(){
          if(!previousSky)return;
          if(!weather.archive && sceneAtmosphere==='living'){
            weather.restore(previousSky.weather);
            atmosphere(previousSky.preset,false);
          }
          previousSky=null;
        },
      });
    }catch(error){
      console.warn('Backpack unavailable',error);
      toast('The backpack could not load. Reopen the latest game and try again.');
      return;
    }
  }
  if(start || site)wilderness.visit(site||'shore');
  if(site==='fishing' && wilderness.rod)wilderness.action();
  if(!site)wilderness.open();
}
function setupControls(){
  on($('tools-backpack'),'click',()=>void openBackpack());
  on($('dig-call'),'click',dig);
  on($('jump-touch'),'click',event=>{if(event.detail===0)jump();});
  on($('dig-touch'),'click',dig);
  for(const id of ['grass-cut','smash-call'])on($(id),'click',event=>{if(event.detail===0)useTool();});
  on($('butterfly-call'),'click',offerHand);
  const skip=$('stone-call');
  on(skip,'pointerdown',e=>{
    if(e.button!==0 || !encounters.skipping.begin(pilot,'pointer'))return;
    skip.setPointerCapture(e.pointerId);
  });
  on(skip,'pointerup',e=>{
    if(skip.hasPointerCapture(e.pointerId))encounters.skipping.release('pointer');
  });
  on(skip,'lostpointercapture',()=>encounters.skipping.cancel());
  on(skip,'click',e=>{
    if(e.detail===0 && encounters.skipping.begin(pilot,'click'))encounters.skipping.release('click');
  });
  on($('encounters-toggle'),'change',event=>{
    preferences.encounters=event.target.checked;
    savePreferences(preferences);
  });
  on($('ford-tool'),'click',()=>{
    closeTools();
    fordControls.show(true);
    fordControls.expand();
    focusPanelControl($('ford'),$('ford-storm'));
  });
  on($('vision-toggle'), 'click', toggleVision);
  on($('fly-button'),'click',()=>{toggleCruise();$('fly-button').blur();});
  for (const [id, action] of [
    ['swap-form', () => contextualTravel()],
    ['perch', () => setMode('walk')],
    ['mode-orbit', () => setMode('orbit')],
  ]) {
    on($(id), 'click', event => {
      closePanels();
      if (mapOn) toggleMap();
      action();
      if (event.detail) event.currentTarget.blur();
    });
  }
  on($('photo-open'), 'click', () => {
    closePanels();
    closeTools();
    openFieldCamera();
  });
  on($('orbit-in'), 'click', () => zoomOrbit(.8));
  on($('orbit-out'), 'click', () => zoomOrbit(1.25));
  on($('pause-toggle'), 'click', () => mouseLock.active ? mouseLock.release() : openMenu());
  on($('controls-panel'), 'change', event => {
    if (event.target.name !== 'guide-input') return;
    guideDevice = event.target.value;
    gameMenu.bindings(undefined,guideDevice);
  });
  on($('reset-button'),'click',()=>{reset();$('reset-button').blur();});
  on($('camera-toggle'),'click',event=>{toggleFlightCamera();if(event.detail)event.currentTarget.blur();});
  on($('barrel-roll'),'click',event=>{barrelRoll();if(event.detail)event.currentTarget.blur();});
  on($('flight-course'),'click',event=>{changeFlightCourse();if(event.detail)event.currentTarget.blur();});
  on($('places-toggle'),'click',()=>togglePanel('places-panel'));
  renderFieldWalks($('field-walk-categories'), $('field-walk-directory'));
  on($('field-walks-toggle'), 'click', () => togglePanel('field-walks-panel'));
  on($('guide-walks'), 'click', () => togglePanel('field-walks-panel'));
  for(const button of $('tools-popover').querySelectorAll('[data-game-page]'))
    on(button,'click',()=>openMenu(button.dataset.gamePage));
  on($('watch-teals'), 'click', watchTeals);
  on($('guide-shore'), 'click', watchTeals);
  on($('game-teals'), 'click', ()=>{ $('journey-book').close(); watchTeals(); });
  on($('settings-toggle'),'click',()=>togglePanel('settings-panel'));
  on($('weather-toggle'),'click',()=>togglePanel('weather-panel'));
  on($('plant-toggle'),'click',()=>togglePanel('plant-panel'));
  on($('habitat-toggle'),'click',()=>togglePanel('habitat-panel'));
  on($('guide-habitats'),'click',()=>togglePanel('habitat-panel'));
  on($('sky-toggle'),'click',()=>{
    if(sceneAtmosphere!=='sky'){atmosphere('sky');syncPreferencesUI();savePreferences(preferences);}
    else void skyControls.load();
    togglePanel('sky-panel');
  });
  on($('help-toggle'),'click',()=>togglePanel('help-panel'));
  document.querySelectorAll('[data-close]').forEach(el=>on(el,'click',()=>closePanels()));
  on($('cinematic-button'),'click',()=>cleanView());
  on($('exit-clean-view'),'click',()=>cleanView(false));
  setupFieldTools();
  on($('map-toggle'),'click',()=>toggleMap());
  on($('map-show-button'),'click',event=>toggleMap(event.currentTarget));
  for (const source of ['etapa', 'osm']) {
    const input = $(`${source}-routes`), visible = preferences[routePreference[source]];
    input.checked = visible;
    on(input, 'change', () => setRouteVisibility(source, input.checked));
  }
  const guides = $('trail-guides-toggle');
  guides.disabled = renderer.isSoftwareRenderer;
  guides.checked = !guides.disabled && preferences.trailGuides;
  if (guides.disabled) text('trail-guides-note', 'Requires WebGL');
  on(guides, 'change', () => {
    preferences.trailGuides = guides.checked;
    syncRouteLayers();
    savePreferences(preferences);
  });
  syncRouteLayers();
  on($('fullscreen-toggle'),'click',async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('Fullscreen is unavailable here. Open the explorer in its own tab.');}
  });
  on(document,'fullscreenchange',()=>{ $('fullscreen-toggle')?.setAttribute('aria-label',document.fullscreenElement?'Exit fullscreen':'Enter fullscreen'); });
  on($('walk-pace-slider'),'input',event=>changeWalkPace(event.target.valueAsNumber));
  on($('speed-slider'),'input',event=>{
    if(pilot.flight)delete pilot.flight.lessonTrim;
    pilot.speed=clamp(Number(event.target.value),8,120);
    preferences.speed=pilot.speed;syncPreferencesUI();savePreferences(preferences);
  });
  on($('time-select'),'change',event=>{atmosphere(event.target.value);savePreferences(preferences);});
  on($('ground-style'), 'change', event => void applyGroundStyle(event.target.value));
  on($('quality-select'),'change',event=>{setQuality(event.target.value);savePreferences(preferences);});
  on($('world-style'),'change',event=>worldStyle?.select(event.target.value));
  for (const key of sceneryOptions) on($(key),'change',event=>{
    preferences[key]=event.target.value;
    if(key==='vegetationDetail')world.vegetation.apply({});
    applySceneryQuality(autoQuality.state().detail);
    syncPreferencesUI();
    savePreferences(preferences);
  });
  on($('view-distance-slider'),'input',event=>{preferences.viewDistance=clamp(Number(event.target.value),8000,40000);applyDistances();savePreferences(preferences);});
  on($('forest-distance-slider'),'input',event=>{preferences.forestDistance=clamp(Number(event.target.value),500,5000);applyDistances();savePreferences(preferences);});
  on($('mouse-look'),'change',event=>{
    preferences.mouseMode=event.target.value;
    syncMouseSettings();
    clearInputs();
    savePreferences(preferences);
  });
  on($('mouse-sensitivity'),'input',event=>{
    preferences.mouseSensitivity=event.target.valueAsNumber;
    text('mouse-speed',preferences.mouseSensitivity+'%');
    savePreferences(preferences);
  });
  on($('walk-first-person'),'change',event=>setWalkFirstPerson(event.target.checked));
  on($('camera-distance-slider'),'input',event=>changeWalkDistance(Number(event.target.value)));
  on($('vegetation-toggle'),'change',event=>{
    preferences.vegetation=event.target.checked;
    world.setVegetation(preferences.vegetation);
    syncPreferencesUI();
    savePreferences(preferences);
  });
  on($('workbench-plants-toggle'), 'change', event => {
    preferences.workbenchPlants = event.target.checked;
    savePreferences(preferences);
    void applyWorkbenchPlants();
  });
  // Small birds are easy to miss: the named bird opens the follow camera on it.
  on($('wildlife-label'),'click',watchAttendedBird);
  on(window,'blur',()=>updateBirdCue(true));
  on($('lab-toggle'),'click',()=>togglePanel('lab-panel'));
  on($('watch-guide'),'click',()=>togglePanel('lab-panel'));
  on($('watch-photo'),'click',openFieldCamera);
  on($('watch-more'),'click',()=>{
    const expanded = $('watch-extra').hidden;
    $('watch-extra').hidden = !expanded;
    $('watch-more').setAttribute('aria-expanded',String(expanded));
    lab.refreshWatch();
    measureWatchFrame();
  });
  on($('watch-close'),'click',stopWatch);
  on($('watch-cycle'),'click',()=>lab.next());
  on($('watch-view'),'click',()=>{if(!watch)return;watch.yaw+=watch.chase?watch.target.heading:-watch.target.heading;watch.chase=!watch.chase;renderWatchBar();});
  on($('watch-calm'),'click',()=>{guide.setCalm(!guide.calm);lab.refreshWatch();});
  document.querySelectorAll('#watch-bar [data-speed]').forEach(button=>on(button,'click',()=>{
    const value=Number(button.dataset.speed);
    guide.setSpeed(!value && !guide.speed ? 1 : value);
    lab.refreshWatch();
  }));
  on($('sound-toggle'),'change',event=>{preferences.sound=event.target.checked;syncSound();if(preferences.sound)unlockSound();savePreferences(preferences);});
  on($('sound-volume'),'input',event=>{preferences.soundVolume=Number(event.target.value);syncSound();savePreferences(preferences);});
  on($('sound-credits'),'toggle',renderSoundCredits);
  on($('enable-sound'),'click',unlockSound);
  on($('audio-mode-toggle'),'click',()=>{
    preferences.basicAudio = !preferences.basicAudio;
    syncSound();
    unlockSound();
    savePreferences(preferences);
  });
  const player = $('basic-audio-player');
  on(player,'pause',syncSoundStatus);
  on(player,'error',()=>{
    if (preferences.basicAudio && preferences.sound) {
      basicFailed = true;
      syncSoundStatus();
    }
  });
  // Touch and pen activate on release, not pointerdown. Keep mouse and keyboard controls.
  const unlockOnGesture = event => {
    if (!event.isTrusted || (preferences.basicAudio && basicFailed)
        || event.target?.closest?.('#enable-sound, #audio-mode-toggle, label[for="sound-toggle"]')) return;
    if (event.type === 'pointerdown' && event.pointerType !== 'mouse') return;
    if (event.type === 'pointerup' && event.pointerType === 'mouse') return;
    unlockSound();
  };
  for (const type of ['pointerdown', 'pointerup', 'keydown', 'click']) on(window,type,unlockOnGesture,{passive:true});
  on(document,'visibilitychange',syncSound);
  on($('wildlife-toggle'),'change',event=>{preferences.wildlife=event.target.checked;syncWildlife();savePreferences(preferences);updateHud();});
  on($('hud-layout'),'change',event=>{
    preferences.compactHud=event.target.value==='compact';
    document.body.classList.toggle('compact-hud',preferences.compactHud);
    savePreferences(preferences);
  });
  on($('course-toggle'),'change',event=>{
    preferences.compassStrip=event.target.checked;
    savePreferences(preferences);
  });
  on($('labels-toggle'),'change',event=>{labelsOn=event.target.checked;preferences.labels=labelsOn;updateLabels();savePreferences(preferences);});
  on($('teal-count'), 'change', event => {
    preferences.tealCount = Number(event.target.value);
    lagoonWildlife.setDensity(preferences.tealCount);
    savePreferences(preferences);
  });
  on($('wildlife-calls-toggle'), 'change', event => {
    preferences.wildlifeCalls = event.target.checked;
    syncSound();
    if (preferences.wildlifeCalls) lagoonWildlife.unlockCalls();
    savePreferences(preferences);
  });
  on($('sound-captions-toggle'), 'change', event => {
    preferences.soundCaptions = event.target.checked;
    if (!preferences.soundCaptions) soundCaptions.clear();
    savePreferences(preferences);
  });
  on($('rumble-toggle'), 'change', event => {
    preferences.rumble = event.target.checked;
    if(!preferences.rumble)haptics.line(null);
    haptics.play('find');
    savePreferences(preferences);
  });
  on($('stream-sounds'), 'change', event => {
    preferences.streamSounds = event.target.checked;
    if (preferences.streamSounds) brook.unlock(); else brook.level(0);
    savePreferences(preferences);
  });
  const unlockWildlifeCalls = event => {
    if (!event.isTrusted || preferences.basicAudio) return;
    lagoonWildlife.unlockCalls();
    if (preferences.streamSounds) brook.unlock();
  };
  on(window, 'pointerdown', unlockWildlifeCalls, { passive: true });
  on(window, 'keydown', unlockWildlifeCalls);
  on(window,'keydown',event=>{
    if(mouseLock.active || mouseLock.pending){
      if(event.key==='Escape'){
        event.preventDefault();
        mouseLock.release();
        return;
      }
      if(event.key==='Alt' || event.key==='Tab')mouseLock.release();
    }
    if(event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey)return;
    if(slalom?.active){slalom.key(event,keys);return;}
    if(!ready || closeUps?.active || document.querySelector('dialog[open]'))return;
    if (fieldToolsOpen) {
      if (event.code === 'Escape') { event.preventDefault(); closeTools(); $('tools-toggle').focus({preventScroll:true}); }
      return;
    }
    if(fieldCamera?.active){
      if(event.key==='?' && !fieldCamera.capturing){
        event.preventDefault();
        if(!event.repeat)openMenu('controls');
        return;
      }
      if(event.code==='Escape'||event.code==='KeyP'){
        event.preventDefault();
        if(!event.repeat)fieldCamera.close();
        return;
      }
      if (event.code === 'KeyJ') {
        event.preventDefault();
        if (!event.repeat) $('camera-notebook').click();
        return;
      }
      if (event.code==='KeyQ' || event.code==='KeyE') {
        event.preventDefault();
        if (!event.repeat) fieldCamera.orbitBy(event.code==='KeyQ' ? -1 : 1);
        return;
      }
      if (['KeyR', 'KeyC', 'Space'].includes(event.code) && !(event.code==='Space' && event.target.closest('button:focus-visible:not(#photo-shutter)'))) {
        event.preventDefault();
        if (!event.repeat) {
          if (event.code === 'KeyR') fieldCamera.resetFraming();
          else void fieldCamera.shutter();
        }
        return;
      }
      if(['+', '=', '-'].includes(event.key)){
        event.preventDefault();
        if (!event.repeat) fieldCamera.holdZoom(event.key==='-' ? -1 : 1,event.code);
        return;
      }
      if (event.code==='KeyF') {
        event.preventDefault();
        if (!event.repeat) fieldCamera.toggleMark();
        return;
      }
      if (/^Digit[1-5]$/.test(event.code)) {
        event.preventDefault();
        fieldCamera.setZoom([1,3,6,12,24][Number(event.key)-1]);
        return;
      }
      const turns={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1],
        KeyA:[-1,0],KeyD:[1,0],KeyW:[0,1],KeyS:[0,-1]};
      if(turns[event.code] && event.target!==$('photo-zoom')){
        event.preventDefault();
        if (!event.repeat) fieldCamera.holdPan(event.code,...turns[event.code]);
      }
      return;
    }
    if(mapOn){
      if(event.code==='KeyM' || event.code==='Escape'){
        event.preventDefault();
        if(!event.repeat)toggleMap();
      }else if(event.code==='KeyI' && !event.repeat)fieldAtlas.open(false);
      return;
    }
    const panel=document.querySelector('.panel:not([hidden])');
    if(panel){
      if (event.code==='Escape') {
        event.preventDefault();
        if(!event.repeat)closePanels();
      } else if(panel.id==='plant-panel' && event.code==='KeyV' && event.shiftKey && !event.repeat && !isFormTarget(event.target,event.code)){
        event.preventDefault();closePanels();
      } else if(panel.id==='habitat-panel'){
        lens.key(event);
      } else if(panel.id==='weather-panel' && !isFormTarget(event.target,event.code) && !event.repeat){
        if(event.code==='KeyY')closePanels();
        if(event.code==='KeyP')weatherPanel.takePhoto();
      } else if (panel.id==='lab-panel' && ['KeyB','KeyL'].includes(event.code) && !isFormTarget(event.target,event.code) && !event.repeat) {
        const page=event.code==='KeyL'?'place':'nearby';
        if (lab.page===page) closePanels(); else lab.open(page);
      }
      return;
    }
    if(event.code==='KeyV' && event.shiftKey && !event.repeat && !isFormTarget(event.target,event.code)){
      event.preventDefault();togglePanel('plant-panel');return;
    }
    if(event.code==='KeyO' && !event.repeat && !isFormTarget(event.target,event.code)){
      event.preventDefault();togglePanel('habitat-panel');return;
    }
    if (event.key === '?' && !watch && !skyLook && !event.repeat && !isFormTarget(event.target, event.code)) {
      event.preventDefault();
      if (document.body.classList.contains('cinematic')) cleanView(false);
      togglePanel('controls-panel');
      return;
    }
    if(event.code==='KeyZ' && !skyLook && !isFormTarget(event.target,event.code)){
      event.preventDefault();
      if(event.repeat)return;
      if(!worldStyle){toast('World styles need full WebGL graphics.');return;}
      worldStyle.cycle();
      const selector=$('world-style');
      selector.value=worldStyle.selected;
      toast(selector.selectedOptions[0].textContent,1500);
      return;
    }
    if (event.code === 'KeyX' && !event.repeat && !skyLook && !isFormTarget(event.target, event.code)) {
      event.preventDefault();
      toggleVision();
      return;
    }
    if(event.code==='KeyJ' && !event.repeat && !isFormTarget(event.target,event.code)){expedition.openBook();return;}
    if(event.code==='KeyY' && !event.repeat && !isFormTarget(event.target,event.code)){
      if(document.body.classList.contains('cinematic'))cleanView(false);
      togglePanel('weather-panel');
      return;
    }
    if(event.code==='KeyP' && !event.repeat && !isFormTarget(event.target,event.code)){
      openFieldCamera();
      return;
    }
    if(watch && event.code==='Escape'){event.preventDefault();stopWatch();return;}
    if(watch){
      if(isFormTarget(event.target,event.code))return;
      if(['+', '=', '-'].includes(event.key)){
        event.preventDefault(); zoomWatch(event.key==='-' ? 1.2 : 1/1.2); return;
      }
      const turn={ArrowLeft:[.08,0],ArrowRight:[-.08,0],ArrowUp:[0,.045],ArrowDown:[0,-.045]}[event.code];
      if(turn){
        event.preventDefault();
        watch.yaw=wrapAngle(watch.yaw+turn[0]);
        watch.pitch=clamp(watch.pitch+turn[1],-.3,1.35);
        return;
      }
      if(event.repeat)return;
      if(event.code==='KeyB'||event.code==='KeyL'){togglePanel('lab-panel',event.code==='KeyL'?'place':'nearby');return;}
      if(event.code==='KeyN'){lab.next();return;}
      if(event.code==='KeyH'){cleanView();return;}
      if(event.code==='KeyM'){toggleMap();return;}
      const digit=/^Digit([1-9])$/.exec(event.code);
      if(digit){const action=watch.source.behaviours(watch.target)[Number(digit[1])-1];if(action)lab.request(action.id);return;}
      // Keep travel, walking pace, view changes and reset on the outing.
      return;
    }
    if(event.code==='KeyB' && !event.repeat && !isFormTarget(event.target,event.code)){togglePanel('lab-panel');return;}
    if(event.code==='KeyL' && !event.repeat && !isFormTarget(event.target,event.code)){togglePanel('lab-panel','place');return;}
    if(event.code==='Escape'){
      // A dialog opened by this keydown must not consume the same Escape
      // again as the browser's default close request.
      event.preventDefault();
      if(skyLook){setSkyLook(null);cleanView(false);return;}
      if (travel?.cancel()) { cleanView(false); return; }
      if(document.body.classList.contains('cinematic')){cleanView(false);return;}
      if(!event.repeat)openMenu();
      return;
    }
    if(event.code==='KeyU' && !event.repeat && !isFormTarget(event.target,event.code)){
      event.preventDefault();void openBackpack();return;
    }
    if(wilderness?.interactive && event.key==='Enter' && !isFormTarget(event.target,event.code)){
      event.preventDefault();
      if(!event.repeat)wilderness.action(event.shiftKey);
      return;
    }
    if(event.code==='KeyI' && !event.repeat && !isFormTarget(event.target,event.code)) {
      fieldAtlas.open(true);
      return;
    }
    if(event.key==='Enter' && !event.repeat && !isFormTarget(event.target,event.code) && valleyAction()) {
      event.preventDefault();
      return;
    }
    if(event.key==='Enter' && expedition.active && !$('journey-strip').hidden && !watch &&
        (event.target===$('journey-action') || !isFormTarget(event.target,event.code))) {
      event.preventDefault();
      if(!event.repeat)expedition.action();
      return;
    }
    // Once walking resumes, Space belongs to the hiker again. A focused
    // button still keeps its native activation until a movement key is used.
    if(['KeyW','KeyA','KeyS','KeyD'].includes(event.code) &&
        (event.target===$('river-minute') || pilot.mode==='walk' &&
          event.target.closest?.('button,a,summary,#trail-tuning input[type=range]')))
      renderer.domElement.focus({preventScroll:true});
    else if(isFormTarget(event.target,event.code))return;
    if(event.code==='KeyQ' && pilot.mode==='walk' && !skyLook){
      event.preventDefault();
      if(!event.repeat)dig();
      return;
    }
    if(event.code==='KeyC' && pilot.mode==='walk'){
      event.preventDefault();
      if(!event.repeat && !watch && !skyLook && !travel.phase){
        keys.add('KeyC');
        useTool();
      }
      return;
    }
    if(event.code==='KeyE' && pilot.mode==='walk' && !watch && !skyLook && !travel.phase){
      event.preventDefault();
      if(!event.repeat && !expedition.active && wilderness?.fishShortcut())return;
      if(!event.repeat && !(fishing.available && fishing.open()))
        toast(preferences.encounters?'Stand still on a low bank facing open water to fish.':
          'Turn on Free Explore encounters in Settings → Wildlife to fish from shore.');
      return;
    }
    if (event.code === 'KeyT' && !event.repeat) { event.preventDefault(); contextualTravel(); return; }
    if (!event.repeat) {
      if (event.code==='KeyF' && offerHand()) { event.preventDefault(); return; }
      if (event.code==='KeyC' && freeFlight()) {event.preventDefault();barrelRoll();return;}
      if (event.code==='KeyN' && freeFlight()) {event.preventDefault();changeFlightCourse();return;}
      // A quick tap can begin and end between animation frames.
      if (event.code==='KeyF' && freeFlight()) flapTap=true;
      if (event.code==='KeyK' && freeFlight() && fishing.available && fishing.open()) { event.preventDefault(); return; }
      if (event.code==='KeyK' && encounters.skipping.begin(pilot,'key')) { event.preventDefault(); return; }
    }
    if (event.code === 'KeyN' && !event.repeat && watchAttendedBird()) { event.preventDefault(); return; }
    if (event.code === 'KeyV' && !event.repeat && fieldPhotos.view()) { event.preventDefault(); return; }
    if (['KeyW','KeyA','KeyS','KeyD'].includes(event.code)) expedition.stopFollowing();
    if(skyLook && ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(event.code)){
      event.preventDefault();keys.add(event.code);return;
    }
    if (pilot.mode === 'orbit' && ['+', '=', '-'].includes(event.key)) {
      event.preventDefault();
      zoomOrbit(event.key === '-' ? 1.25 : .8);
      return;
    }
    if(pilot.mode==='walk') {
      const step=({'-':-1,'_':-1,'=':1,'+':1})[event.key];
      if(step){event.preventDefault();changeWalkPace(pilot.walkPace+step);return;}
    }
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','KeyF'].includes(event.code))event.preventDefault();
    if(!event.repeat){
      if(event.code==='Space'){
        if(pilot.mode==='walk' && !travel.phase)jump();
        else toggleCruise();
        return;
      }
      if(event.code==='KeyR'){reset();return;}
      if(event.code==='KeyM'){toggleMap();return;}
      if(event.code==='KeyH'){cleanView();return;}
      if(event.code==='KeyG'&&pilot.mode==='walk'&&!skyLook){setWalkFirstPerson(!preferences.walkFirstPerson);return;}
      if(event.code==='KeyG'&&pilot.mode==='flight'){toggleFlightCamera();return;}
      if(event.code==='Digit1'){setMode('flight');return;}
      if(event.code==='Digit2'){setMode('walk');return;}
      if(event.code==='Digit3'){setMode('orbit');return;}
    }
    if (!event.repeat) keys.add(event.code);
  });
  on(window,'keyup',event=>{
    fieldCamera?.release(event.code);
    keys.delete(event.code);
    if(event.code==='KeyK')encounters?.skipping.release('key');
  });
  on(window,'blur',()=>{ remoteKeys.clear(); if(slalom?.active){slalom.pause();return;} travel?.pause(); fieldCamera?.cancelCruiseResume(); stopFlight(); });
  on(window,'gamepadconnected',()=>{nextPadCheck=0;});
  on(window,'pageshow',event=>{if (event.persisted) {lastPad=null;nextPadCheck=0;gamepad.rearm();}});
  on(window,'gamepaddisconnected',event=>{
    if (lastPad?.supported && lastPad.device.index === event.gamepad?.index) {
      controllerLost();
      fishing?.input(null);
      lastPad = null;
    }
  });
  on(window,'pagehide',event=>{ flushFreeRoam(); world.habitats.save(); if (event.persisted) clearInputs(); else gamepad.dispose(); });
  on(document,'visibilitychange',()=>{ if (document.hidden) {flushFreeRoam();world.habitats.save();} });
  on(document,'visibilitychange',()=>{suspended=document.hidden;if(suspended){slalom?.pause();travel?.pause();fieldCamera?.cancelCruiseResume();stopFlight();lagoonWildlife.quiet();brook.level(0);}previousTime=performance.now();});
  const watchLayout = new ResizeObserver(measureWatchFrame);
  watchLayout.observe($('lab-panel'), { box: 'border-box' });
  watchLayout.observe($('watch-bar'), { box: 'border-box' });
  watchLayout.observe(document.querySelector('.topbar'), { box: 'border-box' });
  on(window,'resize',()=>{
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();resizeRenderer();
    measureWatchFrame();
  });
  on(document,'visibilitychange',()=>{previousTime=0;fpsFrameCount=0;fpsAccum=0;updateFrameCount=0;autoQuality.pause();});
  const canvas=renderer.domElement;
  const cameraTouches = new Map();
  let aimTap = null;
  function canLock() {
    if(!ready || preferences.mouseMode!=='lock' || suspended || slalom.active)return false;
    const overlay=controllerOverlay();
    return !overlay || overlay===$('watch-bar');
  }
  mouseLock=createMouseLock(canvas,{
    allowed:canLock,
    changed(locked){
      aimTap=drag=null;
      mouse.reset();
      document.body.classList.toggle('mouse-locked',locked);
      syncAimPoint();
      setButtonLabel('pause-toggle',locked?'Unlock mouse':'Menu');
      $('pause-toggle').title=locked?'Release mouse · Esc':'Game menu · Esc';
      if(locked)canvas.focus({preventScroll:true});
      else clearInputs();
    },
    unavailable:()=>toast('Mouse lock unavailable. Drag to look around or try clicking again.'),
  });
  function pinchDistance() {
    const [first, second] = cameraTouches.values();
    return second ? Math.hypot(second.x - first.x, second.y - first.y) : 0;
  }
  on(canvas,'pointerleave',()=>{if(!drag && !mouseLock.active)mouse.reset();});
  on(window,'keydown',event=>{if(event.key==='Alt')mouse.reset();});
  on(canvas,'contextmenu',event=>event.preventDefault());
  on(window,'mouseup',event=>{if(event.button===2)keys.delete('MouseCut');});
  on(window,'pointercancel',event=>{if(event.pointerType==='mouse')keys.delete('MouseCut');});
  on(canvas,'pointerdown',event=>{
    if(!ready || fieldToolsOpen || expedition?.inBook || closeUps?.active || slalom?.active)return;
    if(mapOn){toggleMap();return;}
    if (event.button === 1 && event.pointerType === 'mouse') {
      event.preventDefault();
      if (!fieldCamera.active && document.querySelector('.panel:not([hidden])')) return;
      if (fieldCamera.active) fieldCamera.close();
      else openFieldCamera();
      return;
    }
    if (fieldCamera.active && event.button === 2 && event.pointerType === 'mouse') {
      event.preventDefault();
      void fieldCamera.shutter();
      return;
    }
    if(event.button===2 && event.pointerType==='mouse' && pilot.mode==='walk' && !fieldCamera.active){
      keys.add('MouseCut');
      useTool();
      return;
    }
    if(mouseLock.active){
      // Client coordinates stay at the old click while locked.
      if(event.button===0 && event.pointerType==='mouse')interactAt(innerWidth/2,innerHeight/2);
      return;
    }
    mouse.reset();
    if(pilot.mode==='walk' && !fieldCamera?.active && !watch && (event.button!==0 || drag))return;
    const lock=event.pointerType==='mouse' && !event.altKey && !event.metaKey && !event.ctrlKey && canLock();
    closePanels();document.activeElement?.blur();
    const point = {x:event.clientX,y:event.clientY,id:event.pointerId};
    if ((fieldCamera?.active || watch) && event.pointerType === 'touch') cameraTouches.set(event.pointerId, point);
    aimTap = event.button === 0 && event.isPrimary && cameraTouches.size < 2 ?
      { ...point, lock, photo:fieldCamera?.active } : null;
    if(event.pointerType==='mouse')mouse.move(mouseView(),event);
    drag=point;canvas.setPointerCapture?.(event.pointerId);canvas.style.cursor='grabbing';
  });
  // Only consume one event stream. Under pointer lock clientX and clientY
  // stop changing, but mousemove still supplies relative movement.
  on(document,'mousemove',event=>{
    if(mouseLock.active && !event.altKey && !event.metaKey && !event.ctrlKey)
      mouse.move(mouseView(),event,true);
  });
  on(canvas,'pointermove',event=>{
    if(!ready || mouseLock.active)return;
    if (aimTap && Math.hypot(event.clientX - aimTap.x, event.clientY - aimTap.y) > 6) aimTap = null;
    if (cameraTouches.size > 1 && cameraTouches.has(event.pointerId)) {
      const previous = pinchDistance();
      const point = cameraTouches.get(event.pointerId);
      point.x = event.clientX;
      point.y = event.clientY;
      const distance = pinchDistance();
      if (previous > 0 && distance > 0) {
        if (fieldCamera?.active) {
          const [a,b]=cameraTouches.values();
          fieldCamera.zoomBy(distance/previous,(a.x+b.x)/2,(a.y+b.y)/2);
        }
        else if (watch) zoomWatch(previous/distance);
      }
      return;
    }
    if(event.pointerType==='mouse'){
      const held=drag?.id===event.pointerId;
      if(event.altKey || event.metaKey || event.ctrlKey || (!held && (preferences.mouseMode!=='follow' || event.buttons))) {
        mouse.reset();
        return;
      }
      mouse.move(mouseView(),event);
      if(held){drag.x=event.clientX;drag.y=event.clientY;}
      return;
    }
    if(drag?.id!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    drag.x=event.clientX;drag.y=event.clientY;
    turnView(dx,dy,false);
  });
  function interactAt(x,y){
    const overlay = controllerOverlay();
    if (overlay && overlay!==$('watch-bar')) return false;
    if (!watch) {
      if (pilot.mode==='orbit') return false;
      if (fieldAtlas.tap(x,y) || (pilot.mode==='walk' && encounters.skipping.tap(pilot,x,y))) return true;
      if (pilot.mode!=='walk' || travel.phase || expedition.following || skyLook || encounters.busy) return false;
    }
    if (!wildlife?.enabled || document.body.classList.contains('cinematic')) return false;
    const animals=fieldSubjects({lagoon:lagoonWildlife,wildlife,fauna,camera});
    const t=animalAt(animals,camera,world,canvas.getBoundingClientRect(),x,y);
    if (!guide.alive(t)) return false;
    if (watch?.target!==t) startWatch(t);
    return true;
  }
  function endDrag(event) {
    if (event.pointerId === aimTap?.id) {
      if (event.type === 'pointerup' && Math.hypot(event.clientX-aimTap.x,event.clientY-aimTap.y)<=6){
        if(aimTap.photo && fieldCamera?.active)fieldCamera.aimAt(event.clientX, event.clientY);
        else if(!aimTap.photo && !interactAt(event.clientX,event.clientY) && aimTap.lock &&
            !event.altKey && !event.metaKey && !event.ctrlKey)mouseLock.request();
      }
      aimTap = null;
    }
    if (cameraTouches.delete(event.pointerId)) drag = cameraTouches.values().next().value ?? null;
    else if (drag?.id === event.pointerId) drag = null;
    if (!drag) canvas.style.cursor = preferences.mouseMode==='drag'?'grab':'crosshair';
    if(event.type==='pointercancel')mouse.reset();
  }
  on(canvas,'lostpointercapture',endDrag);
  on(canvas,'pointerup',endDrag);
  on(canvas,'pointercancel',endDrag);
  on(canvas,'dblclick',()=>{
    if((birdView() || expedition.following) && !fieldCamera.active && !watch && !skyLook && !slalom.active){
      mouse.reset();padLook.yaw=padLook.pitch=0;
      if(expedition.following){expedition.faceTrail();pilot.pitch=-.03;}
    }
  });
  on(canvas,'wheel',event=>{
    const overlay=controllerOverlay();
    if((event.ctrlKey && !fieldCamera.active) || event.metaKey || (overlay && overlay!==$('field-camera') && overlay!==$('watch-bar')))return;
    event.preventDefault();
    if(fieldCamera?.active){
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
      fieldCamera.zoomBy(Math.exp(clamp(-event.deltaY * unit * (event.ctrlKey ? .01 : .0022),-.35,.35)),event.clientX,event.clientY);
    }else if(watch){
      zoomWatch(Math.exp(event.deltaY*.0012));
    }else if(pilot.mode==='orbit'){
      zoomOrbit(Math.exp(event.deltaY * .001));
    }else if(pilot.mode==='walk'){
      if(preferences.walkFirstPerson) {
        if(event.deltaY>0)setWalkFirstPerson(false);
      }else if(preferences.walkDistance===3 && event.deltaY<0){
        setWalkFirstPerson(true);
      }else changeWalkDistance(preferences.walkDistance+event.deltaY*.012);
    }else{
      pilot.speed=clamp((pilot.flight?.lessonTrim??pilot.speed)-event.deltaY*.025,8,120);
      if(pilot.flight)delete pilot.flight.lessonTrim;
      preferences.speed=pilot.speed;syncPreferencesUI();savePreferences(preferences);
    }
  },{passive:false});
  document.querySelectorAll('[data-touch]').forEach(btn=>{
    const key=btn.dataset.touch;
    on(btn,'pointerdown',event=>{
      event.preventDefault();
      if(key!=='boost')expedition?.stopFollowing();
      if(key==='flap' && freeFlight())flapTap=true;
      if(key==='cut')useTool();
      if(key==='jump')jump();
      touchKeys.add(key);
      btn.classList.add('pressed');
      btn.setPointerCapture?.(event.pointerId);
    });
    const release=()=>{touchKeys.delete(key);btn.classList.remove('pressed');};
    on(btn,'pointerup',release);on(btn,'pointercancel',release);on(btn,'lostpointercapture',release);
  });
}
function captureFreeRoam({ force = false, visited = false } = {}) {
  if(visits?.active)return;
  if (!freeRoamSave || wilderness?.travel || wilderness?.climbing || pilot.jump || thermalPractice || expedition?.active || watch || skyLook || pilot.mode === 'orbit') return;
  const perched = travel.phase === 'perched';
  if (travel.phase && !perched) return;
  // Movement and deliberately entering Free Explore can establish a position.
  // A map jump or encounter placement must wait until the player moves there.
  if (visited) {
    visitedFreeRoamPosition.copy(pilot);
    visitedFreeRoamMode = pilot.mode;
  }
  if (visitedFreeRoamMode === pilot.mode && visitedFreeRoamPosition.equals(pilot))
    freeRoamSave.record(pilot, { force, perched });
}
function flushFreeRoam(visited = false) {
  if (!freeRoamSave || mapOn || fieldCamera?.active || toolsOpen() ||
      document.querySelector('dialog[open], .panel:not([hidden])')) return;
  captureFreeRoam({ force: true, visited });
}
function showWalkLesson(lesson) {
  setLessonLink($('walk-lesson'), lesson);
  setLessonLink($('camera-lesson'), lesson);
}
function placePilot(pose, lesson) {
  // A visit can jump to another valley or hour. Only the saved journal
  // follows the observer. Bearings for calls at the previous site expire.
  soundCaptions.clear();
  encounters?.reset();
  soaring?.navigation.reset();
  challenge?.resetFlight();
  thermalPractice=false;
  showWalkLesson(lesson);
  resetFlightDynamics(pilot);
  stopFlight();
  if (skyLook) setSkyLook(null);
  setMode(pose.mode,{placing:true});
  Object.assign(pilot,{x:pose.x,y:pose.y,z:pose.z,heading:pose.heading,pitch:pose.pitch,bank:0,cruising:false,actualSpeed:0});
  selectedLake=null; selectRoute(null); walkingFacing=lastPilotHeading=pilot.heading; walkingSpeed=0;
  clearTimeout(toastTimeout); $('toast').hidden=true;
  firstFrame=true; updateModeUI();updateCharacters(0);updateCamera(1);updateHud();
  renderer.domElement.focus({preventScroll:true});
}
function visitFord(view) {
  const ford=world.ford;
  const pose=ford.view(view);
  if(pose.mode==='walk')preferences.walkFirstPerson=true;
  else chase=false;
  pose.y=pose.mode==='walk'?world.sampleHeight(pose.x,pose.z)+1.85:ford.y0+10.35;
  placePilot(pose);
}
function visitBoulderBank(view, lesson = fieldLessons.boulders) {
  if (!view) return false;
  const {x,z} = dryPoint(view.bank.x,view.bank.z);
  const dx=view.target.x-x, dz=view.target.z-z, ground=world.sampleHeight(x,z);
  placePilot({mode:'walk',x,z,y:ground+1.85,heading:Math.atan2(dx,-dz),
    pitch:Math.atan2(view.target.y-ground-1.63,Math.hypot(dx,dz))}, lesson);
  return true;
}
function visitLlaviucu(site,routeData,subject) {
  if(site==='uku'||site==='san-antonio'){
    const walk=valleyWalk(world,routeData,site,hint=>toast(hint,7500));
    preferences.walkFirstPerson=true;
    if(sceneAtmosphere==='sky')atmosphere('daylight',false);
    placePilot(walk.start,site==='uku'?fieldLessons.shore:fieldLessons.woodland);
    descent.start('walk',walk);
    updateHud();
    toast(walk.start.hint,7800);
    return true;
  }
  const pose=llaviucuView(world,site,waterAim,{subject});
  preferences.walkFirstPerson=true;
  placePilot(pose,['ducks','lake','marsh','reed'].includes(site)?fieldLessons.shore:fieldLessons.woodland);
  // Only a named visit sets the hour. Walking into a habitat leaves the
  // observer's weather alone. Return to hike restores the complete snapshot.
  weather.returnToWeather();
  weather.seek(0,{sunHour:pose.hour,recenter:true});
  atmosphere('living',false);
  toast(pose.hint,7800);
  return true;
}
function visitIllincocha(site) {
  const pose=illincochaView(world,site);
  if(pose.mode==='walk')preferences.walkFirstPerson=true;
  else chase=false;
  placePilot(pose,['shore','mist','shallows'].includes(site)?fieldLessons.shore:fieldLessons.woodland);
  if(site==='mist' || site==='dusk'){
    // Only the two named twilight visits change the time. The visit
    // session restores the original weather when the observer returns.
    weather.returnToWeather();
    weather.seek(0,{sunHour:site==='mist'?6.48:17.95,recenter:true});
    atmosphere('living',false);
  }
  toast(pose.hint,7000);
  return true;
}
function visitTogllacocha(view,shoreline=false) {
  const bend=world.togllacocha;
  if(!bend)return false;
  if(view==='channel'||view==='margins'){
    // Estimated bearings from Taller's skyline comparison. Keep the regular walking lens.
    const [id,bearing,tilt]=view==='channel' ? ['f5b254e93aed',221,-16] : ['7369b408174b',113,0];
    const photo=world.field?.photos?.find(p=>p.file==='cuenca-photo-'+id+'.webp');
    if(!photo || world.sampleWater(photo.x,photo.z))return false;
    const {x,z}=photo;
    preferences.walkFirstPerson=true;
    placePilot({mode:'walk',x,z,y:world.sampleHeight(x,z)+1.85,
      heading:bearing*Math.PI/180,pitch:tilt*Math.PI/180},fieldLessons.wetland);
    return true;
  }
  const {eye:[x,z],look:[tx,tz],lookHeight,above}= (shoreline?bend.shorelineViews:bend.views)[view];
  const walking=view==='walk',ground=world.sampleHeight(x,z),y=ground+above;
  if(walking)preferences.walkFirstPerson=true;
  else chase=false;
  placePilot({mode:walking?'walk':'flight',x,z,y:walking?ground+1.85:y,
    heading:Math.atan2(tx-x,z-tz),pitch:Math.atan2(bend.level+lookHeight-y,Math.hypot(tx-x,tz-z))}, fieldLessons.wetland);
  return true;
}
function visitWetlandOutlet() {
  // Choose the nearest inferred wetland outlet to the expedition trailhead.
  const drainage=world.field.drainage, lake=world.lakes[197];
  if (!drainage) return false;
  const candidates=drainage.lines.filter((_,i)=>{
    const outlet=drainage.outlets[i];
    return outlet.type==='wetland' && outlet.from!==undefined;
  });
  const distance=line=>Math.hypot(line.at(-1)[0]-lake.worldX,line.at(-1)[1]-lake.worldZ);
  const line=candidates.sort((a,b)=>distance(a)-distance(b))[0];
  if(!line)return false;
  const [x,z]=line.at(-1), upstream=line.findLast(p=>Math.hypot(p[0]-x,p[1]-z)>12);
  if(!upstream)return false;
  const dx=upstream[0]-x,dz=upstream[1]-z,len=Math.hypot(dx,dz);
  const bank=dryPoint(x+(dx*8+dz*4)/len,z+(dz*8-dx*4)/len);
  placePilot({mode:'walk',...bank,y:world.sampleHeight(bank.x,bank.z)+1.85,
    heading:Math.atan2(x-bank.x,bank.z-z),pitch:-.12}, fieldLessons.streams);
  return true;
}
function localTealBank() {
  const bank=descent?.trail.end;
  return !expedition.active && bank && Math.hypot(pilot.x-bank.x,pilot.z-bank.z)<470 ? bank : null;
}
function watchTeals() {
  const observation = lagoonWildlife.prepareObservation(elapsed,localTealBank());
  closeTools();
  if (!observation) {
    toast('The shore viewing spot is unavailable.');
    return false;
  }
  const { position, subject } = observation;
  // The tutorial can visit the viewing bank without moving its checkpoint.
  const onTutorial = expedition.active;
  stopWatch();
  if (mapOn) toggleMap();
  closePanels();
  if (!onTutorial && sceneAtmosphere === 'sky') atmosphere('daylight', false);
  const heading = Math.atan2(subject.x - position.x, position.z - subject.z);
  const pitch = Math.atan2(subject.y - position.y, Math.hypot(subject.x - position.x, subject.z - position.z));
  if (onTutorial) {
    expedition.stopFollowing();
    setLessonLink($('camera-lesson'), fieldLessons.shore);
  } else {
    descent.close();
    placePilot({ x: position.x, y: position.y, z: position.z, heading, pitch, mode: 'walk' }, fieldLessons.shore);
  }
  $('tools-toggle').focus({ preventScroll: true });
  // Lift the camera over the shoreline tussocks while the hiker stays on the bank.
  // An explicit shore visit is also available in Canvas, even if an earlier
  // WebGL session disabled wildlife. Restore that choice on leaving the camera.
  tealCameraObserver = position;
  lagoonWildlife.setEnabled(true);
  const cameraPosition = position.clone().add(new THREE.Vector3(0, 2.6, 0));
  fieldCamera.open(cameraPosition, subject, { zoom: innerWidth < innerHeight ? 2 : 3 });
  return true;
}
// The notebook opens a temporary field camera. Returning leaves the
// walker's location, travel mode and expedition checkpoint undisturbed.
let birdStudy;
function canStudyBirds() {
  return !!(wildlife??trailBirds)?.enabled && !expedition.active && !travel.phase &&
    !practiceId && !thermalPractice && !fishing.active && !closeUps.active && !lens.active &&
    !skyLook && !fieldCamera.capturing && !$('field-print').open;
}
function prepareBirdCamera(entry,locate) {
  if (birdStudy?.entry.id===entry.id) return ()=>fieldCamera.resetFraming();
  const birds=wildlife??trailBirds;
  const study=entry.shrubWatch ? birds.prepareStudy(entry.shrubWatch,entry.id.slice('plant:'.length)) : birds.prepareStudy(entry.id);
  if (!study) return 'No suitable perch or open patch is available. Try another habitat.';
  const {target,plant}=study, view=birds.viewing(target);
  return ()=>{
    if (fieldCamera.active) fieldCamera.close();
    if ($('journey-book').open) $('journey-book').close();
    if (mapOn) toggleMap();
    closeTools(); closePanels(); stopWatch(); clearInputs();
    const light=sceneAtmosphere, near=camera.near;
    if (entry.nocturnal && light!=='golden') atmosphere('golden',false);
    birds.pin(target);
    birdStudy={...study,entry,light,near};
    // A journal shrub is the actual perch or nectar source. Keep the
    // plant still in the finder even when its visitor takes off.
    if (plant && !plant.geometry.boundingSphere) plant.geometry.computeBoundingSphere();
    const bounds=plant?.geometry.boundingSphere;
    const track=plant ? ()=>plant.localToWorld(bounds.center.clone()) :
      ()=>birds.alive(target) ? new THREE.Vector3(target.x,watchHeight(target,view),target.z) : null;
    const owl=entry.number>=31 && entry.number<=34;
    const focus=track(), d=plant ? Math.max(1,3.8*bounds.radius*plant.scale.x) : view.camera;
    const sideView=target.mode==='ground' || target.mode==='water' || (target.slot?.support && !target.slot.bark);
    const angle=target.heading+(owl ? 2.32 : sideView ? 1.83 : view.yaw??1.15);
    const rise=plant ? .21 : target.slot?.support ? .36 : target.mode==='ground' ? .5 : target.sp?.zone==='stream' ? .35 : view.pitch??.2;
    const eye=new THREE.Vector3(focus.x-d*Math.sin(angle),focus.y+d*rise,focus.z+d*Math.cos(angle));
    const floor=Math.max(world.sampleHeight(eye.x,eye.z),world.sampleWaterLevel(eye.x,eye.z)??-Infinity);
    eye.y=Math.max(eye.y,floor+.16);
    camera.near=.055;
    camera.updateProjectionMatrix();
    const month=entry.months && new Date(2026,study.month-1,1).toLocaleString('en',{month:'long'});
    const season=[entry.nocturnal && 'dusk',month].filter(Boolean).join(' in ');
    birdStudy.observation={place:locate(plant?focus:target),caption:season && 'Simulated '+season};
    const location={place:birdStudy.observation.place,season};
    // The two Ruta 7 portraits have much closer camera positions than the
    // size-based field views. Leave room for their tails on either crop.
    const flying=target.mode==='air' && !target.isSoarer;
    const scale=plant ? 1.65 : entry.id==='andean-guan' ? 1.5 : entry.id==='turquoise-jay' ? 1.8 :
      target.brain==='hummer' ? clamp(.54*d/entry.length,3.1,5.4) : flying ? 2.15 : 3;
    const zoom=innerWidth<innerHeight ? Math.max(1,Math.round(scale*5.7)/10) : scale;
    fieldCamera.open(eye,null,{track,study:location,zoom,studyId:entry.id,studyTarget:plant??target});
    $('camera-notebook').dataset.species=entry.id;
    updateWildlife(0,0);
  };
}
function closeBirdCamera() {
  if (!birdStudy) return;
  (wildlife??trailBirds).pin(null);
  birdStudy.remove?.();
  if (sceneAtmosphere!==birdStudy.light) atmosphere(birdStudy.light,false);
  camera.near=birdStudy.near; camera.updateProjectionMatrix();
  birdStudy=null;
}

function setupExpedition(rawRoutes) {
  travel = createPlayerTravel({pilot, world, notice:toast, releaseInputs:clearInputs, changed:updateModeUI});
  renderer.domElement.tabIndex=-1;
  let returnLight, returnOpening;
  challenge=naturalist({world,grove:makeHike(rawRoutes).at(600),toast});
  encounters=createEncounters({scene,world,camera,hiker,reduced:motionPref,
    flowerBeds:[
      {x:descent.trail.end.x+3.6,z:descent.trail.end.z-2.4},
      {x:8799.6,z:4253.3}, // Right verge beside the guan viewpoint
    ],
    chime:(n,accent)=>soundscape.chime(n,accent),splash:n=>soundscape.plink(n)});
  fishing=createFishing({world,scene,camera,renderer,pilot,condor,hiker,reduced:motionPref,challenge,sound:soundscape,androidTv,
    rumble:name=>haptics.play(name),lineFeedback:state=>haptics.line(state),
    software:!!renderer.isSoftwareRenderer,grass:()=>!!wilderness?.grass,toast,
    sky:()=>{
      const sky=sceneAtmosphere==='living'?weather.frame:null;
      return {lakeTime:elapsed,hour:sky?.hour??(sceneAtmosphere==='golden'?17.5:sceneAtmosphere==='sky'?22:12),
        wind:sky?.wind,rainHere:sky?.rainHere,hailHere:sky?.hailHere};
    },
    guided:()=>expedition.active,
    canStart:()=>canOpenBackpack() && !wilderness?.naturalist,
    openRecord:(id,photoId)=>notebook.open(id,photoId),
    place:(point=pilot,lake)=>lake?.name && lake!==fieldAtlas?.mysteryLake
      ? (lake.sourceId===illincochaId?illincochaName:lake.name)
      : nearbyLakeLabel(point),
    clear:()=>{
      stopFlight();
      encounters.reset();
      perspectiveBlend.reset();
      firstFrame=true;
      renderer.domElement.focus({preventScroll:true});
    },
  });
  fieldAtlas=createFieldAtlas({world,scene,camera,pilot,routes:rawRoutes,reduced:motionPref,
    chime:(n,accent)=>soundscape.chime(n,accent),
    prepare:()=>{
      if(mapOn)toggleMap();
      mouseLock?.release();
      clearInputs();
    },
    travel:(pose,site)=>{
      placePilot(pose);
      toast(pose.mode==='flight' ? 'Start flight to glide toward '+(site.name||'the mystery lake')+'.' : site.name+' · Wind rose');
    },
    visitLake:lake=>jumpToLake(lake),
  });
  slalom=createSlalom({finished:id=>challenge.record({kind:'race',id}),scene,camera,condor,hiker,clearInputs,reduced:motionPref,
    chime:(streak,perfect)=>soundscape.chime(streak,perfect),
    exit:()=>{
      if(sceneAtmosphere!==returnLight)atmosphere(returnLight,false);
      playerGroup.visible=!skyLook;
      firstFrame=true;
      updateModeUI();
      updateCharacters(0);
      updateCamera(0);
      openingJournal=returnOpening;
      expedition.openBook('simulations');
      openingJournal=false;
    }});
  on($('book-slalom'),'click',()=>{
    encounters.reset();
    fieldAtlas.frame(elapsed,{enabled:false});
    returnOpening=freeRoamEntryFromOpeningBook;
    returnLight=sceneAtmosphere;
    $('journey-book').close();
    if(sceneAtmosphere==='sky'){
      // Keep the sky viewer's position and dated observation intact.
      const look=skyLook;
      skyLook=null;
      atmosphere('daylight',false);
      skyLook=look;
    }
    playerGroup.visible=true;
    slalom.start();
  });
  soaring=createSoaring(scene,world,condor,motionPref,{software:renderer.isSoftwareRenderer,visited:challenge.flightLakes});
  on($('book-soar'),'click',()=>{
    visits?.leave();
    $('journey-book').close();
    expedition.leave();
    stopWatch();
    freeRoamEntryFromOpeningBook=false;
    if(sceneAtmosphere==='sky')atmosphere('daylight',false);
    placePilot({mode:'flight',x:-1800,z:-60,y:1070,heading:140*Math.PI/180,pitch:0});
    // Practising a turn at Luspa must not replace a saved outing.
    thermalPractice=true;
    // Everyone gets the same length of run-in, even after a boosted tour.
    resetFlightDynamics(pilot,{airspeed:24}).lessonTrim=24;
    pilot.cruising=true;
    updateModeUI();
  });
  const herdButton = $('book-herd');
  herdButton.hidden = !fauna;
  on(herdButton, 'click', async () => {
    const book = $('journey-book');
    if (!fauna || herdButton.disabled) return;
    if (wildlifeUnavailable()) { book.close(); togglePanel('lab-panel'); return; }
    if (travel.phase && travel.phase !== 'perched') {
      herdButton.textContent = 'Finish travel first';
      book.addEventListener('close', () => { herdButton.textContent = 'Toreadora meadow'; }, {once:true});
      return;
    }
    herdButton.disabled = true;
    herdButton.textContent = 'Finding wildlife…';
    let cancelled = false;
    const cancel = () => { cancelled = true; };
    book.addEventListener('close', cancel);
    try {
      const target = await fauna.meadow();
      if (cancelled || !book.open) return;
      if (!target) throw new Error('No meadow animals available');
      book.close();
      startWatch(target);
    } catch (error) {
      if (!cancelled) {
        $('book-status').textContent = 'Could not load the meadow encounter. Try again in a moment.';
        $('book-status').hidden = false;
      }
      console.warn(error);
    } finally {
      book.removeEventListener('close', cancel);
      herdButton.disabled = false;
      herdButton.textContent = 'Toreadora meadow';
    }
  });
  const padInUse=()=>lastPad?.status==='ready' ? currentPad() : null;
  const gallery = photoGallery = makePhotoGallery((id,photoId)=>notebook.open(id,photoId),{pad:padInUse});
  const notebook = fieldNotebook = makeWildlifeNotebook({
    cue:action=>soundscape?.cameraCue(action),pad:padInUse,rumble:name=>haptics.play(name),
    recordings:id=>soundscape?.fieldRecordings(id), volume:()=>preferences.soundVolume,
    watchBird:entry=>prepareBirdCamera(entry,photoPlace), canWatch:canStudyBirds,
    canVisit:()=>!!launchVisit && !fieldCamera.capturing && !expedition.active && !travel.phase && !pilot.jump &&
      !thermalPractice && !practiceId && !skyLook && pilot.mode!=='orbit' &&
      !fishing.active && !closeUps.active && !lens.active && !wildStart && !wilderness?.travel && !wilderness?.climbing && !wilderness?.boat?.boat,
    mammals:!!lab,canFollow:()=>!!lab && !wildlifeUnavailable() && canStudyBirds(),
    follow:id=>{
      if (fieldCamera.active) fieldCamera.close();
      $('journey-book').close();
      closePanels();
      const animal=guide.list().find(t=>guide.kind(t)===id);
      if (animal) {startWatch(animal);return;}
      togglePanel('lab-panel');
      if (id==='deer'||id==='rabbit') lab.watchMeadow(id);
      else lab.choose(id);
    },
    visit:href=>{
      if (fieldCamera.active) fieldCamera.close();
      stopWatch();
      launchVisit(href);
    },
    locate:p=>photoPlace(p), currentPoint:()=>birdStudy?.target??(pilot.mode==='orbit'?orbit.target:pilot),
    markMap(point) {
      const button=$('journal-map-marker');
      button.hidden=!point;
      button.onclick=null;
      if (!point) return;
      const {x,z,label}=point;
      button.style.left=((x-world.centerX)/world.width+.5)*100+'%';
      button.style.top=(z/world.depth+.5)*100+'%';
      button.title='Move near journal pin · '+label;
      button.setAttribute('aria-label',button.title);
      button.onclick=()=>jumpToMap(clamp(x,world.centerX-world.width/2+140,world.centerX+world.width/2-140),
        clamp(z,-world.depth/2+140,world.depth/2-140));
    },
    world, mapView:()=>{
      ensureMap();
      return {world,base:mapBase,observer:pilot.mode==='orbit'?orbit.target:pilot};
    },
  });
  on($('tools-notebook'), 'click', () => { closeTools(); clearInputs(); notebook.open('journal'); });
  on($('watch-record'), 'click', () => { if (watch) notebook.open(guide.kind(watch.target)); });
  on($('guide-species'), 'click', e => {
    const entry = e.target.closest('[data-record]');
    if (entry) notebook.open(entry.dataset.record);
  });
  on($('wildlife-notebook'), 'close', () => lab?.refreshPhotos());
  closeUps = createCloseUps({ gallery, notebook, clearInputs, reduced:motionPref, challenge });
  smallWildlife=fieldEncounters(scene,world,rawRoutes,{software:!!renderer.isSoftwareRenderer});
  flowers=flowerVisitor(scene,world);
  const surveyHike=makeHike(rawRoutes),woodland=surveyHike.at(600);
  survey=createPlantStudio({world,camera,scene,renderer,reduced:motionPref,
    grove:{...woodland,heading:bearing(woodland,surveyHike.at(617))},
    quality(settings,budget){
      world.vegetation.apply(settings,budget);
      applySceneryQuality(autoQuality.state().detail);
    },
    shadows:()=>updateShadows(sunDirection,world.localShadows,camera.position),
    climate:{
      snapshot:()=>({light:sceneAtmosphere,sky:weather.snapshot()}),
      restore:({light,sky})=>{
        if(light!==sceneAtmosphere)atmosphere(light,false);
        weather.restore(sky);
        if(light==='living')weather.update(world,0,preferences.viewDistance);
      },
      update:dt=>{if(sceneAtmosphere==='living')weather.update(world,dt,preferences.viewDistance);},
    },
  });
  lens=createHabitatLens({scene,world,camera,renderer,wildlife:smallWildlife,flowers,fauna,reduced:motionPref,
    photoCamera:()=>fieldCamera,
    quality:()=>autoQuality.state().detail,
    location:()=>pilot.mode==='orbit'?orbit.target:pilot,
    canWalk:()=>!expedition.active && !travel.phase && !practiceId && !thermalPractice && !trailPractice &&
      !['osohuaycu','after-rain'].includes(params.get('watch')),
    close:closePanels,
    walk:(pose,meadow)=>{
      if(!pose){
        const {x,z}=dryPoint(meadow.x-18,meadow.z+23);
        pose={mode:'walk',x,z,y:world.sampleHeight(x,z)+1.85,heading:bearing({x,z},meadow),pitch:-.09};
      }
      placePilot(pose);
    },
    photo:options=>fieldCamera.open(camera.position.clone(),null,options),
    weather:{
      start:()=>{beforeShower=sceneAtmosphere;if(sceneAtmosphere!=='living')atmosphere('living',false);},
      end:()=>{if(beforeShower!=='living')atmosphere(beforeShower,false);else weather.update(world,0,preferences.viewDistance);},
    },
  });
  on($('camera-encounter'),'click',()=>{
    const id=smallWildlife?.inView(camera);
    if(id)void closeUps.open(id,id==='shallows'||id==='below-llaviucu'?{x:pilot.x,z:pilot.z}:undefined);
  });
  on($('book-notebook'), 'click', () => notebook.open('journal'));
  on($('camera-notebook'), 'click', () => {
    const {species,photo}=$('camera-notebook').dataset;
    notebook.open(species??'journal',Number(photo)||undefined);
  });
  on($('field-base'), 'click', () => {
    closeTools(); clearInputs(); stopWatch(); expedition.leave(); expedition.preview();
    notebook.open();
  });
  on($('camera-gallery'), 'click', gallery.open);
  on($('book-gallery'), 'click', gallery.open);
  on($('tools-gallery'), 'click', () => {
    closeTools();
    clearInputs();
    gallery.open();
  });
  // Locate the subject, even when the photographer is on a different
  // slope. Use the bundled Ruta 7 line only where forest cover agrees.
  const byRuta7=makeTrailFootprint(rawRoutes.etapa.filter(r=>r.number===7),22);
  const photoPlace=p=>byRuta7(p.x,p.z) && world.vegetation.habitat(p.x,p.z).forestBelt
    ? 'Ruta 7 · '+(areaOf(p.x,p.z) ?? 'Upper montane forest') : areaOf(p.x,p.z) || regionAt(p.x,p.z) || nearbyLakeLabel(p,true);
  const subjectsInView=()=>fieldSubjects({lagoon:lagoonWildlife,wildlife:wildlife??trailBirds,studyTarget:birdStudy?.target,
    fauna,flora:world.wildFlora,illincocha:world.illincocha,valleyForest:world.valleyForest,valleyFauna:world.valleyFauna,
    camera,nearby:smallWildlife?.targets,focus:lens.active?0:fieldCamera.focusDistance()});
  fieldCamera=makeFieldCamera({camera,renderer,world,subjectsInView,cue:action=>soundscape?.cameraCue(action),locate:photoPlace,redraw:()=>lens.draw('probe'),mouseLook:()=>preferences.mouseMode==='follow',
    offscreenPoint:animal=>animal.kind==='teal' && lagoonWildlife.watch.alive(animal)
      ? {x:animal.x,y:animal.y+.12,z:animal.z} : null,
    controllerReady:()=>lastPad?.status==='ready',padLabels:currentPad,
    rumble:name=>haptics.play(name),heard:id=>!fieldCamera.hasRecord(id) && !!fieldNotebook?.hasHeard(id),
    pause:()=>{const cruising=pilot.cruising;stopFlight();return cruising;},
    resume:cruising=>{
      closeBirdCamera();
      // The Tools return belongs to this camera session.
      if (toolOpened($('field-camera'))) fieldToolInvoker = null;
      if (tealCameraObserver) {
        setLessonLink($('camera-lesson'));
        tealCameraObserver=null;
        syncWildlife();
      }
      clearInputs();pilot.cruising=!!cruising && !document.hidden && pilot.mode==='flight';updateModeUI();
      if(!motionPref&&pilot.mode==='walk'&&!preferences.walkFirstPerson)hiker?.lowerFieldCamera();
      weatherPanel?.resume();
    },
    hidePlayer:hidden=>{playerGroup.visible=!hidden && !skyLook;firstFrame=true;},
    habitat:frame=>lens.active ? {place:nearbyLakeLabel(camera.position),caption:lens.caption(frame)} : birdStudy?.observation,
    draw:()=>{world.update(0,elapsed,camera,motionPref,0,null,focusedAnimal());lens.draw(true);},
    identify:(copy,frame,preferred)=>identifySubjects({
      subjects:subjectsInView(), locate:photoPlace, baseElevation:world.baseElevation, portrait:lens.exposedPortrait,
      camera,frame,preferred:preferred??birdStudy?.plant??birdStudy?.target??watch?.target??lens.animal,source:renderer.domElement,copy,redraw:()=>lens.draw(true),
    }),
    sunsetLake:frame=>(sceneAtmosphere==='golden' || weather.frame?.sunset) && lakeInFrame(camera,frame,world),
    captured:(name,subject,proof)=>{
      expedition.photographed(name,subject);
      challenge.record({...proof,field:true});
      // A name learned from a photograph belongs on the next call too.
      soundCaptions.rename();
      lab?.refreshPhotos();
    }});
  expedition=createExpedition({world,rawRoutes,pilot,camera,pause:stopFlight,notice:toast,walkingHint,
    place:pose=>{visits?.leave();placePilot(pose);},
    presentMenu:page=>{
      // The menu can cover a page reload before the next timed save.
      // Only a pose already visited on foot or in free flight is eligible.
      if(!openingJournal)flushFreeRoam();
      gameMenu.present(page,openingJournal);
    },
    canResumeFreeExplore:()=>{
      freeRoamEntryFromOpeningBook = openingJournal;
      return thermalPractice ? Boolean(freeRoamSave?.lastPose) : openingJournal && Boolean(freeRoamSave?.initialPose);
    },
    enterFreeExplore:({leavingGuided})=>{
      const firstEntry = freeRoamEntryFromOpeningBook && !leavingGuided;
      freeRoamEntryFromOpeningBook = false;
      const returning=thermalPractice;
      thermalPractice=false;
      if(returning && pilot.flight){
        delete pilot.flight.lessonTrim;
        syncCruiseSpeed();
      }
      if (returning && freeRoamSave?.lastPose) placePilot(freeRoamSave.lastPose);
      else if (firstEntry && freeRoamSave?.initialPose) placePilot(freeRoamSave.initialPose);
      else if (firstEntry && preferredGuideDevice()==='keyboard' && preferences.mouseMode==='lock')
        toast('Click to look around · Esc to release',4500);
      flushFreeRoam(firstEntry || leavingGuided || returning);
    },
    showCamera:subject=>fieldCamera.open(new THREE.Vector3(pilot.x,pilot.y,pilot.z),subject,{requireSubject:true}),
    launch:target=>{
      if (travel.phase && travel.phase !== 'perched') return;
      const steer = () => { flightTarget=target; pilot.cruising=true; updateModeUI(); };
      if (pilot.mode === 'walk' || travel.phase === 'perched') requestTravel('launch', {launched:steer});
      else steer();
    },
    landAtLookout:(target,landed)=>{
      if (travel.phase === 'perched') requestTravel('walk', {landed});
      else requestTravel('land', {target,landed});
    },
    night:ms=>{atmosphere('sky',false);skyControls.visitEvening(ms);syncPreferencesUI();updateNightLight();},
    leaveNight:()=>{if(skyLook)setSkyLook(null);skyControls.restoreViewer();atmosphere(preferences.atmosphere,false);syncPreferencesUI();},
    skyState:()=>skyControls.diagnostics(),
    canObserve:()=>skyControls.observingYacana(camera,world),
    sceneTime:()=>({atmosphere:sceneAtmosphere,time:sceneAtmosphere==='sky'?skyControls.diagnostics().time:new Date().toISOString()})});
  gameMenu=createGameMenu({
    visit:href=>launchVisit?.(href),pad:padInUse,
    mode:()=>fieldCamera.active?'camera':pilot.mode,device:()=>guideDevice??preferredGuideDevice(),mouseMode:()=>preferences.mouseMode,
    software:renderer.isSoftwareRenderer,hasWildlife:!!wildlife,
    active:()=>expedition.active,practice:()=>thermalPractice,
    clear:clearInputs,
    openPanel:id=>{
      if(id==='weather-panel' && gameMenu.opening && freeRoamSave)$('book-free').click();
      if(id==='sky-panel')$('sky-toggle').click();
      else togglePanel(id);
    },
  });
  return notebook;
}
let fieldToolsOpen = false, fieldToolsFromBook = false, fieldToolInvoker = null;
function toolOpened(overlay) {
  return fieldToolInvoker?.getAttribute('aria-controls') === overlay.id;
}
function openFieldTools(preferred, fromBook = fieldToolsFromBook) {
  const trigger = $('tools-toggle');
  if (!toolsOpen()) {
    trigger.focus({ preventScroll: true });
    trigger.click();
  }
  fieldToolsFromBook = fromBook;
  const practice=$('tools-trail');
  focusPanelControl($('tools-popover'),preferred ?? (practice && !practice.hidden ? practice : $('places-toggle')));
}
function toolsOpen() {
  const menu = $('tools-popover');
  return typeof menu.hidePopover === 'function' ? menu.matches(':popover-open') : !menu.hidden;
}
function closeTools() {
  const menu = $('tools-popover');
  if (!toolsOpen()) return;
  const restoreFocus = menu.contains(document.activeElement);
  if (typeof menu.hidePopover === 'function') menu.hidePopover();
  else menu.hidden = true;
  fieldToolsOpen = false;
  $('tools-toggle').setAttribute('aria-expanded','false');
  if (restoreFocus) $('tools-toggle').focus({ preventScroll: true });
}
function setupFieldTools() {
  const menu = $('tools-popover'), trigger = $('tools-toggle');
  if(hikingPractice || freeStart){
    // A controller or TV remote cannot point at the floating readout.
    const controls=document.createElement('button');
    controls.type='button';
    controls.id='tools-trail';
    controls.className='field-tool';
    controls.textContent='Trail practice';
    controls.setAttribute('aria-controls','trail-practice');
    controls.hidden=true;
    menu.querySelector('.field-tools-grid').prepend(controls);
    on(trigger,'click',()=>{
      controls.hidden=!practicingTrail() || (!androidTv && lastPad?.status!=='ready');
    });
    on(controls,'click',()=>{
      closeTools();
      trailPractice.expand();
      focusPanelControl($('trail-practice'),$('trail-play'));
    });
  }
  if (typeof menu.hidePopover === 'function') {
    on(menu,'toggle',()=>{ fieldToolsOpen = toolsOpen(); trigger.setAttribute('aria-expanded',String(fieldToolsOpen)); });
  } else {
    menu.removeAttribute('popover'); menu.hidden = true;
    on(trigger,'click',()=>{
      menu.hidden = !menu.hidden;
      fieldToolsOpen = !menu.hidden;
      trigger.setAttribute('aria-expanded',String(fieldToolsOpen));
    });
    on(document,'pointerdown',event=>{
      if (!menu.contains(event.target) && !trigger.contains(event.target)) closeTools();
    });
  }
  on($('book-tools'),'click',()=>{
    $('journey-book').close();
    if (document.body.classList.contains('cinematic')) cleanView(false);
    openFieldTools(null, true);
  });
  on(trigger,'click',()=>{
    fieldToolsFromBook = false;
    fieldToolInvoker = null;
    clearInputs(); closePanels(); if (mapOn) toggleMap();
  });
  on(menu,'click',event=>{ fieldToolInvoker = event.target.closest('button[aria-controls]'); }, true);
  on(menu,'click',event=>{ if (event.target.closest('button')) closeTools(); });
}
// M should give Enter and Space back to gameplay. Opening the map with
// its button instead should return keyboard focus to that button.
let mapReturnTarget;
function toggleMap(invoker=renderer.domElement) {
  const panel=$('map-container'),trigger=$('map-show-button');
  const restore=panel.contains(document.activeElement);
  mapOn = !mapOn;
  panel.hidden = !mapOn;
  trigger.setAttribute('aria-expanded',String(mapOn));
  clearInputs();
  if (mapOn) {
    mapReturnTarget=invoker;
    mouseLock.release();
    if(document.body.classList.contains('cinematic'))cleanView(false);
    closePanels();closeTools();ensureMap();drawMap();
    panel.scrollTop=0;
    $('etapa-routes').focus({preventScroll:true});
  } else if(restore)mapReturnTarget.focus({preventScroll:true});
}
function practicingTrail() {
  return !!trailPractice && pilot.mode==='walk' && !expedition.active && !travel.phase;
}
function controllerOverlay() {
  if ($('wildlife-notebook').open) return $('wildlife-notebook');
  if($('field-study').open)return $('field-study');
  if (fishing?.active) return $('fishing');
  if ($('backpack').open) return $('backpack');
  if ($('kayak').open) return $('kayak');
  if ($('field-atlas').open) return $('field-atlas');
  if ($('naturalist').open) return $('naturalist');
  return $('gallery-confirm').open ? $('gallery-confirm') : $('photo-gallery').open ? $('photo-gallery') :
    closeUps?.active ? $('close-up') : $('field-print').open ? $('field-print') : $('journey-restart').open ? $('journey-restart') : expedition.inBook ? $('journey-book') :
    fieldCamera.active ? $('field-camera') : fieldToolsOpen ? $('tools-popover') :
    document.querySelector('.panel:not([hidden])') ?? (mapOn ? $('map-container') : watch ? $('watch-bar') :
      trailPractice && document.activeElement?.hasAttribute('data-pad-focus') && $('trail-practice').contains(document.activeElement) ? $('trail-practice') :
      $('river-walk').matches(':focus-within') && document.activeElement.hasAttribute('data-pad-focus') ? $('river-walk') :
      $('ford').matches(':focus-within') && document.activeElement.hasAttribute('data-pad-focus') ? $('ford') : null);
}

if (androidTv) {
  // Put frequent actions first so a remote-only player never needs a pointer.
  const quick=document.createElement('div');
  quick.className='field-tools-grid';
  function shortcut(name,run){
    const button=document.createElement('button');
    button.type='button';
    button.className='field-tool';
    button.textContent=name;
    button.onclick=()=>{closeTools();run();};
    quick.append(button);
    return button;
  }
  const objective=shortcut('Next objective',()=>expedition.active ? expedition.action() : valleyAction() || contextualTravel());
  const cruise=shortcut('Resume flight',toggleCruise);
  const invite=shortcut('Offer hand',offerHand);
  const spade=shortcut('Dig',dig);
  const fish=shortcut('Fish',()=>fishing.open());
  const stone=shortcut('Skip a stone',()=>{
    if(encounters.skipping.begin(pilot,'tv'))encounters.skipping.release('tv');
  });
  shortcut('Camera',openFieldCamera);
  shortcut('Journal',()=>expedition.openBook());
  shortcut('Map',toggleMap);
  $('tools-popover').prepend(quick);
  $('tools-toggle').addEventListener('click',()=>{
    objective.textContent=expedition.active?'Next objective':pilot.mode==='walk'?'Take flight':'Land on foot';
    cruise.hidden=pilot.mode!=='flight' || !!travel.phase;
    invite.hidden=pilot.mode!=='walk' || !!travel.phase || expedition.active || !preferences.encounters || !preferences.wildlife;
    spade.hidden=pilot.mode!=='walk' || !!travel.phase;
    fish.hidden=!fishing.available;
    stone.hidden=$('stone-call').hidden;
    cruise.textContent=pilot.cruising?'Pause flight':'Resume flight';
  });
  window.cajasTvRemote = (action,down=true) => {
    if(action==='reset'){remoteKeys.clear();slalom?.pause();fishing?.pause();return true;}
    if(fishing?.active) {
      fishing.remote(action,down);
      return true;
    }
    if(!down){
      remoteKeys.delete(remoteCode(action,false));
      remoteKeys.delete(remoteCode(action,true));
      return true;
    }
    if (!ready) return false;
    if(slalom?.active && (!slalom.flying || action==='back' || action==='flap')){
      remoteKeys.clear();
      slalom.control({[action==='flap' && slalom.flying?'pause':action]:true});
      return true;
    }
    const overlay = controllerOverlay();
    if (action === 'back' && !overlay) {
      flushFreeRoam();
      return false;
    }
    if (overlay) controlOverlay(overlay, { pressed: { [action]: true }, look: { x: 0, y: 0 } }, 0);
    else if (action === 'flap') {
      if(pilot.mode==='walk' && (remoteKeys.has('KeyW') || remoteKeys.has('KeyS'))){
        jump();
        return true;
      }
      if(document.body.classList.contains('cinematic'))cleanView(false);
      openFieldTools(practicingTrail() ? null : objective,false);
    } else {
      const code=remoteCode(action,slalom.active);
      if(code){
        expedition.stopFollowing();
        remoteKeys.add(code);
      }
    }
    return true;
  };
}

function mouseView() {
  return fieldCamera?.active ? 'photo' : watch || skyLook || (birdView() ? 'flight' : pilot.mode);
}
function turnMouse(dx,dy) {
  const gain=preferences.mouseSensitivity/100;
  turnView(dx*gain,dy*gain,true);
}
function turnView(dx,dy,isMouse) {
  if(fieldCamera?.active){
    fieldCamera.panPixels(isMouse?dx:-dx,isMouse?dy:-dy);
    return;
  }
  // Keep the original touch travel for each view. For a mouse, keep the
  // same gain on both axes when switching from walking to flying.
  const yaw=dx*(isMouse ? .0025 : watch ? .005 : pilot.mode==='orbit' ? .004 : .003);
  const pitch=-dy*(isMouse ? .0025 : watch ? .004 : .003);
  if(watch){
    watch.yaw=wrapAngle(watch.yaw-yaw);
    watch.pitch=clamp(watch.pitch-pitch,-.3,1.35);
  }else if(skyLook){
    skyLook.heading=wrapAngle(skyLook.heading+yaw);
    skyLook.pitch=clamp(skyLook.pitch+pitch,-.26,1.53);
  }else if(pilot.mode==='orbit'){
    orbit.angle=wrapAngle(orbit.angle-yaw);
    orbit.tilt=clamp(orbit.tilt-pitch,.14,1.48);
  }else if(birdView()){
    padLook.yaw=wrapAngle(padLook.yaw+yaw);
    padLook.pitch=clamp(padLook.pitch+pitch,-.9,.9);
  }else{
    const first=preferences.walkFirstPerson;
    const turn=first&&!isMouse ? dx*.006 : yaw;
    if (descent?.following && (dx || dy)) descent.pause();
    if(expedition.following)expedition.lookAlongTrail(turn);
    else pilot.heading=wrapAngle(pilot.heading+turn);
    pilot.pitch=clamp(pilot.pitch+(first&&!isMouse ? -dy*.005 : pitch), first ? -1.12 : -.95, first ? 1.12 : .32);
  }
}
function updateMouse(overlay,dt) {
  if ((mouseLock.active || mouseLock.pending) && (slalom.active || (overlay && overlay!==$('watch-bar'))))
    mouseLock.release();
  if(slalom.active || (overlay && overlay!==$('watch-bar') && overlay!==$('field-camera')) ||
    (fieldCamera.active && fieldCamera.capturing)){
    mouse.reset();
    return;
  }
  mouse.flush(mouseView(),dt,turnMouse,motionPref || fieldCamera.active || !!watch);
}

function animate(time){
  if(!ready)return;
  requestAnimationFrame(animate);
  const rawDt=previousTime?(time-previousTime)/1000:1/60;previousTime=time;
  if(suspended)return;
  const dt=Math.min(rawDt,.1);
  const overlay = controllerOverlay();
  updateMouse(overlay,dt);
  if (fieldCamera.active) {
    if (overlay===$('field-camera')) fieldCamera.advance(dt);
    else fieldCamera.stopInput();
  }
  // Keep the bird in place while the observer reads or makes a field note.
  if(overlay===$('wildlife-notebook')){
    soundCaptions.frame(camera,false);
    pollController(dt,overlay);
    return;
  }
  if(overlay===$('field-study')){
    pollController(dt,overlay);
    return;
  }
  // Keep the observation lenses and the vegetation benchmark calibrated.
  worldStyle?.update(expedition.inBook || fieldCamera.active ? 0 : Math.min(rawDt,.2),
    !skyLook && !survey.active && !lens.active);
  if(survey.active){
    pollController(dt,overlay);
    if(survey.active)survey.frame(dt,rawDt*1000);
    return;
  }
  // The illustrated cutaway covers the entire world while a fish is
  // being released. Leave the GPU free for the picture and finder.
  if(fishing.underwater){
    pollController(dt,overlay);
    fishing.frame(rawDt);
    return;
  }
  if(closeUps.active){
    pollController(dt,overlay);
    if(overlay===$('close-up'))closeUps.frame(dt);
    return;
  }
  // Hold a visitor and its weather during framing. The field camera and
  // the visibility check still redraw the scene from the current aim.
  if(lens.active && fieldCamera.active){
    pollController(dt,overlay);
    if(fieldCamera.active){
      fieldCamera.apply();
      world.update(0,elapsed,camera,motionPref,0,null,focusedAnimal());
      fieldCamera.beforeDraw(performance.now());
      if (lens.draw()!==false) fieldCamera.observe(performance.now());
    }
    return;
  }
  // Keep the last frame behind the paper. The atlas handles its own drawing
  // and gestures, so the world and any passing flocks can pause completely.
  if(overlay===$('field-atlas') || overlay===$('backpack') || (expedition.inBook && !gameMenu.opening)){
    if(redrawPause){
      renderer.render(scene,camera,true);
      redrawPause=false;
    }
    pollController(dt,overlay);
    return;
  }
  elapsed+=dt;
  world.rockSmash.update(dt,pilot);
  world.digging.update(dt,pilot,weather.frame?.rainHere??0);
  const skyDt=expedition.inBook || fieldCamera.active || mapOn ? 0 : dt;
  const replay=lens.replay(skyDt) ?? riverWalk?.advance(skyDt) ?? fordControls?.advance(skyDt);
  if(replay || sceneAtmosphere==='living')weather.update(world,skyDt,preferences.viewDistance,replay);
  fordControls?.follow(weather.frame);
  const pad = pollController(dt, overlay);
  if(slalom.active || fishing.airborne){
    fishing.observe(false,0);
    trailContact.update(pilot,dt,{walking:false});
    if(fishing.airborne)fishing.frame(rawDt);
    else slalom.frame(Math.min(.25,rawDt),mergeGamepadInput('flight',inputState(),pad));
    const speed=fishing.airborne?fishing.speed:slalom.speed;
    soaring.frame(null,dt,false,speed>34 ? 1 : 0);
    fieldPhotos?.frame(elapsed,false,motionPref);
    soundCaptions.frame(camera,false);
    world.update(dt,elapsed,camera,motionPref);
    soundscape?.update(dt,{camera,speed,atmosphere:sceneAtmosphere,observer:camera.position});
    drawFrame(rawDt);
    return;
  }
  activeInput = mergeGamepadInput(pilot.mode, inputState(), pad);
  if(expedition.following && !overlay){
    expedition.lookAlongTrail(activeInput.turn*dt*1.55);
    pilot.pitch=clamp(pilot.pitch+activeInput.pitch*dt,-1.12,1.12);
  }
  // Keep the selected hiking pace through slow frames. Substeps protect the
  // hiker at obstacles, and the cap avoids a leap after a long interruption.
  const movementDt=Math.min(rawDt, pilot.mode==='walk' ? .5 : .25);
  const oldX=pilot.x,oldY=pilot.y,oldZ=pilot.z, oldView=birdView();
  if(watch || overlay || fieldCamera.active || expedition.inBook){resetWalkMotion(pilot);pilot.actualSpeed=0;}
  else if(wilderness?.climbing)wilderness.stepClimb(dt);
  else if(skyLook) {
    resetWalkMotion(pilot);
    const held=(a,b)=>Number(keys.has(a)||keys.has(b)||remoteKeys.has(a)||remoteKeys.has(b));
    skyLook.heading=wrapAngle(skyLook.heading+(held('ArrowRight','KeyD')-held('ArrowLeft','KeyA'))*dt*.85);
    skyLook.pitch=clamp(skyLook.pitch+(held('ArrowUp','KeyW')-held('ArrowDown','KeyS'))*dt*.68,-.26,1.53);
    pilot.actualSpeed=0;
  }else if(pilot.mode!=='orbit'){
    const wasCruising=pilot.cruising, wasGuided=descent.guidingFlight;
    const oldTravelPhase=travel.phase;
    const steps=Math.max(1,Math.ceil(movementDt/.04));
    const thermal=freeFlight() ? soaring.nearest(pilot) : null;
    let edge=false,protectedGround=false,walkingBlocked=false,walkBarrier=null,stepHeight=0,landed=null;
    for(let i=0;i<steps;i++){
      const step = movementDt / steps;
      if (!travel.step(step) && !expedition.guided(step,activeInput.boost) && !descent?.step(step,activeInput)) {
        guideFlight(step);
        if(thermal){
          activeInput.column=thermal;
          activeInput.thermalLift=thermalLift(thermal,pilot);
        }else if(freeFlight())activeInput.thermalLift=0;
        const demo=trailPractice?.drive(activeInput,pilot.mode==='walk'&&!travel.phase);
        advancePilot(pilot,demo??activeInput,step,world);
      }
      edge||=pilot.edge;protectedGround||=pilot.protected;walkingBlocked||=pilot.walkingBlocked;
      walkBarrier||=pilot.walkBarrier;landed||=pilot.landed;
      if(Math.abs(pilot.stepHeight)>Math.abs(stepHeight))stepHeight=pilot.stepHeight;
    }
    pilot.edge=edge;pilot.protected=protectedGround;pilot.walkingBlocked=walkingBlocked;
    pilot.walkBarrier=walkBarrier;pilot.stepHeight=stepHeight;pilot.landed=landed;
    if(oldX!==pilot.x || oldZ!==pilot.z)expedition?.moved();
    if (freeRoamSave && (oldX !== pilot.x || oldZ !== pilot.z || landed?.range>0 || (pilot.mode === 'flight' && oldY !== pilot.y) ||
        oldTravelPhase !== travel.phase)) captureFreeRoam({ visited: true });
    if(wasCruising!==pilot.cruising || wasGuided!==descent.guidingFlight)updateModeUI();
    if(pilot.edge&&elapsed-lastEdgeToast>5){toast('Edge of the supplied terrain. Turn around or choose a lake.');lastEdgeToast=elapsed;}
    // Small probes can still move a few millimetres against a bevel.
    // Keep the hint until the player jumps or actually walks away.
    if(barrierDistance!==null && (pilot.jump || Math.abs(pilot.distance-barrierDistance)>.35)){
      barrierDistance=null;
      clearTimeout(toastTimeout);
      $('toast').hidden=true;
    }
    if(pilot.walkingBlocked&&!pilot.jump&&!trailPractice&&elapsed-lastEdgeToast>5){
      const atFord=world.ford && world.ford.distance(pilot.x,pilot.z)<9;
      const atBar=riverWalk && Math.hypot(pilot.x-4447.5,pilot.z-2613.25)<4;
      toast(atBar ? 'Follow the pale gravel when the west branch falls.' : atFord ? 'The way is blocked here. Try the steps when all five stones are dry.' :
        walkingHintFor(pilot.walkBarrier,jumpControl().action),3200,'barrier');
      lastEdgeToast=elapsed;
    }
  } else {
    pilot.actualSpeed = 0;
    const horizontal = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    const vertical = Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'));
    orbit.angle = wrapAngle(orbit.angle - horizontal * dt * 1.5);
    orbit.tilt = clamp(orbit.tilt + vertical * dt, .14, 1.48);
  }
  riverWalk?.moved(oldX,oldZ);
  const walkTravel = pilot.mode === 'walk' ? Math.hypot(pilot.x-oldX, pilot.z-oldZ) : 0;
  walkingSpeed = movementDt > 0 ? walkTravel / movementDt : 0;
  if(walkingSpeed>.02){const facing=Math.atan2(pilot.x-oldX,-(pilot.z-oldZ));walkingFacing=wrapAngle(walkingFacing+wrapAngle(facing-walkingFacing)*(1-Math.exp(-12*dt)));}
  if(pilot.mode==='flight'&&!travel.phase&&!pilot.flight?.roll&&!activeInput.turn&&dt>0){const turnRate=wrapAngle(pilot.heading-lastPilotHeading)/dt;if(Math.abs(turnRate)>.04)pilot.bank+=(clamp(-turnRate*.35,-.45,.45)-pilot.bank)*(1-Math.exp(-7*dt));}
  lastPilotHeading=pilot.heading;
  if (oldView !== birdView()) { beginPerspectiveBlend(); firstFrame=true; walkingFacing=pilot.heading; }
  // Controller Back can close the viewfinder after this frame's overlay snapshot.
  const controlsCovered=fieldCamera.active||fieldToolsOpen||(overlay&&overlay.id!=='field-camera');
  const canLook=!pilot.jump&&pilot.mode==='walk'&&!preferences.walkFirstPerson&&!controlsCovered&&!watch&&!skyLook&&!travel.phase&&
    !expedition.following&&!perspectiveBlend.active&&document.hasFocus();
  const landing=updateCharacters(dt, walkTravel, walkTravel > .001 ? (pilot.y-oldY)/walkTravel : 0, canLook);
  trailContact.update(pilot,movementDt,{landing,running:!!activeInput.boost,reduced:motionPref,
    walking:pilot.mode==='walk'&&!travel.phase&&!fishing.active});
  // A guided notebook portrait can start less than a metre from a bird.
  // Give the photographer time to pan with a hop or a wingbeat.
  updateWildlife(birdStudy ? dt*.15 : dt,movementDt);
  if(fauna){
    // Large animals react to the hiker, or to a low-flying condor; not from high above.
    const high=pilot.mode!=='walk'&&pilot.y-world.sampleHeight(pilot.x,pilot.z)>40;
    fauna.update(dt,{deferRoster:expedition.inBook,high,studying:lens.active,
      detail:autoQuality.state().detail,reducedMotion:motionPref,
      observer:pilot.mode==='walk'?{x:pilot.x,y:pilot.y-1.85,z:pilot.z}:pilot,frameDt:movementDt,camera});
  }
  soundscape?.update(dt,{camera,speed:pilot.mode==='walk'?walkingSpeed:pilot.actualSpeed,atmosphere:sceneAtmosphere,timeScale:wildlife?.timeScale??1,
    observer:pilot.mode==='walk'?{x:pilot.x,y:pilot.y-1.85,z:pilot.z}:camera.position,frogs:preferences.wildlife});
  updateCamera(movementDt);
  if(fishing.live)fishing.frame(rawDt);
  const canSweep=!pilot.jump && !wilderness?.climbing && (expedition.active || !wilderness?.naturalist) && pilot.mode==='walk' && !controlsCovered && !watch && !skyLook && !travel.phase && !encounters.busy;
  if(!pad?.actions.flap)keys.delete('PadCut');
  if(!canSweep){toolSwing.cancel();repeatStrike=false;}
  else {
    const held=keys.has('KeyC') || keys.has('MouseCut') || keys.has('PadCut') || touchKeys.has('cut');
    if(held && (walkingSpeed>.18 || repeatStrike))useTool(true);
    toolSwing.frame(dt,camera,hiker,preferences.walkFirstPerson);
  }
  fieldFinds.frame(dt,pilot,camera,preferences.walkFirstPerson,canSweep);
  const flyingFree=freeFlight() && !expedition.inBook;
  const showAir=flyingFree && !overlay && !mapOn;
  soaring.frame(flyingFree ? pilot : null,dt,showAir && !document.body.classList.contains('cinematic'),
    0,thermalPractice?null:fieldAtlas.flightPin);
  const practicing=practicingTrail();
  const exploring=!practicing && !expedition.active && !travel.phase && sceneAtmosphere!=='sky' && !thermalPractice;
  const covered=overlay || mapOn || expedition.inBook || watch || skyLook || fieldCamera.active;
  const kayak=wilderness?.boat;
  const observing=exploring && pilot.mode==='walk' && !watch && !skyLook && !expedition.inBook &&
    !lens.active && !wilderness?.climbing && preferences.wildlife && preferences.encounters;
  const still=mapOn || (kayak?.boat?kayak.paused:overlay && !fieldCamera.active);
  fishing.observe(observing,still?0:dt,kayak?.boat);
  if(smallWildlife){
    const active=lens.active || exploring && !watch && !skyLook && !tealCameraObserver && !expedition.inBook &&
      preferences.wildlife && preferences.encounters && world.vegetationEnabled && pilot.mode==='walk';
    smallWildlife.frame(camera.position,dt,active,motionPref);
    flowers.frame(camera.position,dt,{enabled:active && (!lens.active || !!lens.flower),focus:lens.flower,reduced:motionPref});
    lens.frame(dt);
    const kind=fieldCamera.active && active && smallWildlife.inView(camera);
    const button=$('camera-encounter');
    if(button.hidden===!!kind)button.hidden=!kind;
    if(kind && button.textContent!==closeUpNames[kind])button.textContent=closeUpNames[kind];
  }
  const hudVisible=!document.body.classList.contains('cinematic');
  weatherPanel?.update(weather.frame,hudVisible && !covered && !practicing && !fishing.active);
  trailPractice?.frame(movementDt,{
    visible:practicing && hudVisible && (!covered || overlay?.id==='trail-practice') && !fishing.active,
    speed:walkingSpeed,landing,
  });
  fieldAtlas.frame(elapsed,{
    enabled:exploring && pilot.mode!=='orbit' && !watch && !skyLook,
    covered,clean:!hudVisible,show:hudVisible && preferences.encounters,pad:lastPad?.status==='ready',
  });
  encounters.frame(pilot,movementDt,{
    enabled:preferences.encounters && exploring,
    cutting:toolSwing.disturbing,covered:covered||!!pilot.jump,
    photo:fieldCamera.active && !tealCameraObserver && !watch && !skyLook,
    visible:hudVisible && !descent.guidingFlight,wildlife:preferences.wildlife,
    first:preferences.walkFirstPerson,walk:walkTravel,still:walkingSpeed<.18,flap:flapTap || activeInput.flap,boost:activeInput.boost,
    pad:lastPad?.status==='ready',touch:touchPointer.matches,thermal:showAir ? soaring.nearest(pilot) : null,
  });
  wilderness?.frame(dt,{exploring,covered,hudVisible,first:preferences.walkFirstPerson,
    pad:lastPad?.status==='ready',showHands:!covered && !toolSwing.disturbing && !encounters.busy,
    turning:Number(keys.has('BracketRight'))-Number(keys.has('BracketLeft'))});
  const canFish=(expedition.active || !wilderness?.naturalist) && !pilot.jump && preferences.encounters && hudVisible && !covered && !travel.phase && !expedition.following &&
    sceneAtmosphere!=='sky' && !thermalPractice && !encounters.busy &&
    (freeFlight() || pilot.mode==='walk' && walkingSpeed<.18);
  fishing.probe(canFish,dt);
  if(fishing.available && pilot.mode==='walk')$('explore-actions').hidden=false;
  const cutButton=$('grass-cut'), smashButton=$('smash-call');
  const rock=canSweep && hudVisible && !covered && world.rockSmash.inReach(cutPose());
  const hideCut=!!travel.phase || (!world.vegetationEnabled && !rock);
  if(cutButton.hidden!==hideCut)cutButton.hidden=hideCut;
  if(cutButton.disabled!==encounters.busy)cutButton.disabled=encounters.busy;
  const label=rock ? 'Smash' : 'Cut';
  if(cutButton.textContent!==label){
    cutButton.textContent=label;
    cutButton.setAttribute('aria-label',rock ? 'Smash rock' : 'Cut plants or chop trees');
  }
  const showHammer=!practicing && !!rock && !touchPointer.matches;
  if(smashButton.hidden===showHammer)smashButton.hidden=!showHammer;
  if(showHammer){
    $('explore-actions').hidden=false;
    text('smash-key',lastPad?.status==='ready' ? currentPad().flap : 'C');
  }
  const digButton=$('dig-call'), touchDig=$('dig-touch');
  const showDig=!practicing && canSweep && hudVisible && !covered && !touchPointer.matches && !androidTv &&
    !rock && !fishing.available && $('stone-call').hidden && !expedition.following && walkingSpeed<.18;
  if(digButton.hidden===showDig)digButton.hidden=!showDig;
  if(showDig){
    $('explore-actions').hidden=false;
    text('dig-key',lastPad?.status==='ready' ? currentPad().descend : 'Q');
  }
  if(touchDig.hidden!==!!travel.phase)touchDig.hidden=!!travel.phase;
  if(touchDig.disabled!==encounters.busy)touchDig.disabled=encounters.busy;
  flapTap=false;
  updateNightLight();
  if(!practicing && !watch && !overlay && !expedition.inBook && !mapOn && !fieldCamera.active)
    challenge.tick(pilot,dt,skyLook ? skyControls.observedFigure(camera,world) : null,travel.phase==='perched');
  const walkingCameraClearance = pilot.mode === 'walk' ? Math.min(8, camera.position.distanceTo(hiker.group.position)) : 0;
  world.update(dt,elapsed,camera,motionPref,walkingCameraClearance,visibleHikerSightline(),focusedAnimal(),
    undefined,pilot.mode==='flight'?movementDt:dt);
  world.valleyFauna?.update(camera.position,dt,world.livingSky?.hour ?? (sceneAtmosphere==='golden'?17.8:11),
    exploring && !expedition.inBook && preferences.wildlife && preferences.encounters && world.vegetationEnabled);
  world.brush?.animals(fauna?.animals,camera.position,dt,motionPref,world.valleyFauna?.contacts);
  lagoonWildlife.update(dt, elapsed, tealCameraObserver || pilot, (!!tealCameraObserver || (pilot.mode !== 'orbit' && !skyLook)) && !expedition?.inBook);
  lab?.frame(camera);
  fieldPhotos?.frame(elapsed, !practicing && !document.body.classList.contains('cinematic') && !watch && !mapOn && !travel?.phase && !skyLook && !expedition?.inBook, motionPref);
  drawFrame(rawDt);
  if(fishing.active && !fishing.live)fishing.frame(rawDt);
  redrawPause=false;
  const liningUp=travel.phase==='guide' || travel.phase==='approach';
  soaring.landing(camera,pilot,liningUp && hudVisible && !covered && !expedition.active ? travel.site : null);
  drawCompass(courseHeading(),fieldAtlas.targetBearing??soaring.course,
    preferences.compassStrip && hudVisible && !covered && !expedition.active &&
    !skyLook && !watch && pilot.mode!=='orbit' && !travel.phase);
  soundCaptions.frame(camera,preferences.soundCaptions && preferences.sound && !preferences.basicAudio && hudVisible &&
    (!overlay || fieldCamera.active || overlay===$('watch-bar')) && !mapOn && !expedition.inBook && !fishing.active && !skyLook);
  if(elapsed-lastHud>.15){lastHud=elapsed;updateHud();}
}
function drawFrame(rawDt){
  const walking=pilot.mode==='walk' && playerGroup.visible && !watch && !travel.phase && !skyLook && !expedition.inBook;
  const cover=walking && sceneAtmosphere!=='sky' && !renderer.isSoftwareRenderer
    ? (world.canopyCover?.(pilot.x,pilot.z)??0)*(sceneAtmosphere==='living' ? weather.frame?.day??0 : 1) : 0;
  // Adapt from the preset exposure each time. No cumulative brighten/darken
  // drift, and views through the astronomical lens keep their calibration.
  canopyAdaptation+= (cover-canopyAdaptation)*(!walking || motionPref ? 1 : 1-Math.exp(-2.8*rawDt));
  renderer.toneMappingExposure=baseExposure*(1+.115*canopyAdaptation);
  updateShadows(sunDirection,!slalom.active && !fishing.airborne && !expedition.inBook && world.localShadows,
    watch?.target?.profile ? watch.target : null,walking && preferences.walkFirstPerson);
  if(fieldCamera.active)fieldCamera.beforeDraw(performance.now());
  const drawn=lens.draw();
  if (fieldCamera.active && drawn!==false) fieldCamera.observe(performance.now());
  // Apply the effect only to live play. The shutter and subject identification
  // render the original scene separately, without the glow.
  if (visionOn && drawn !== false && !slalom.active && !skyLook && !mapOn && !fieldCamera.active && !lens.active &&
      !document.body.classList.contains('cinematic') && !document.querySelector('dialog[open]')) drawVision(camera);
  if(drawn!==false)fpsFrameCount++;
  updateFrameCount++;fpsAccum+=Math.min(rawDt,.5);
  if(fpsAccum>=1.2){
    averageFps=fpsFrameCount/fpsAccum;updateRate=updateFrameCount/fpsAccum;
    adaptGraphics(averageFps,fpsAccum);
    fpsFrameCount=0;updateFrameCount=0;fpsAccum=0;
  }
}
async function init(){
  try{
    loading(6,'Preparing your Cajas expedition…');
    await loadingScreen.settled();
    if (androidTv && params.get('renderer') === 'canvas') renderer = new SoftwareRenderer();
    else try {
      renderer=new THREE.WebGLRenderer({antialias:!webglPreview,powerPreference:'high-performance',alpha:false,failIfMajorPerformanceCaveat:true});
      // Some drivers accept the performance-caveat flag even when WebGL runs
      // entirely on the CPU. The local adapter check precedes scene loading.
      const gl=renderer.getContext(), info=gl.getExtension('WEBGL_debug_renderer_info');
      const adapter=info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      if (/swiftshader|llvmpipe|softpipe|lavapipe|software rasterizer|basic render driver/i.test(adapter)) {
        renderer.dispose(); renderer.forceContextLoss();
        renderer=new SoftwareRenderer();
      }
    } catch (graphicsError) {
      console.warn('WebGL unavailable. Using the low-detail Canvas preview.', graphicsError.message);
      renderer=new SoftwareRenderer();
    }
    if(renderer.isSoftwareRenderer){
      document.body.dataset.renderer='software';
      document.body.classList.add('simple-overlays');
    }
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
    resizeRenderer();
    renderer.domElement.id='world-canvas';
    renderer.domElement.style.touchAction='none';renderer.domElement.style.cursor=preferences.mouseMode==='drag'?'grab':'crosshair';
    $('scene').append(renderer.domElement);
    on(renderer.domElement,'webglcontextlost',event=>{event.preventDefault();suspended=true;stopFlight();toast('Graphics paused. Waiting for the browser to restore the scene…',20000);});
    on(renderer.domElement,'webglcontextrestored',()=>{suspended=false;previousTime=performance.now();toast('Graphics restored. Ready to explore.');});
    weather=livingWeather({scene,sun,hemi,ambient,sunDirection,reduced:motionPref,software:renderer.isSoftwareRenderer,
      observer:()=>pilot.mode==='orbit'||watch||skyLook||lens?.active||survey?.active ? camera.position : pilot});
    if(!preferences.lightning)weather.lightning=false;
    on($('weather-lightning'),'change',event=>{
      preferences.lightning=event.target.checked;
      // Remember an explicit flash preference from the tour without saving
      // its temporary first-person camera, sky or navigation settings.
      if((stormStart || habitatStart) && !practiceId)persistPreferences({...loadPreferences(),lightning:preferences.lightning});
      else savePreferences(preferences);
    });
    atmosphere(preferences.atmosphere);
    loading(15,'Reading the real Cajas elevation model…');
    const trailData = fetch(new URL('../data/routes.json', import.meta.url)).then(r => { if (!r.ok) throw new Error(`Hiking routes: ${r.status}`); return r.json(); });
    const terrainDetail = androidTv ? (renderer.isSoftwareRenderer || webglPreview ? 'preview' : 'compact') : 'full';
    const fullScenery = !renderer.isSoftwareRenderer && !webglPreview;
    if(fullScenery)worldStyle=createWorldStyle(motionPref);
    const requestedRocks=params.get('rocks');
    const defaultRocks=androidTv || preferences.quality==='low' ? 'light' :
      touchPointer.matches ? 'dense' : 'extreme';
    const rockDensity=['off','light','dense','extreme'].includes(requestedRocks) ? requestedRocks : defaultRocks;
    const [loadedWorld, routeData] = await Promise.all([
      createWorld(scene,{trailData,withEastValley:true,
        osohuaycuPilot:(params.get('watch')==='osohuaycu' || (freeStart && fullScenery)) && params.get('bed')!=='original',
        terrainDetail,worldStyle,rockDensity:fullScenery ? rockDensity : 'off',
        wetlandMode:!fullScenery || params.get('mats')==='off' ? 'off' :
          params.get('mats')==='pilot' ? 'pilot' : 'regional',
        withGroves:fullScenery && params.get('groves')!=='off',
        withRidges:fullScenery && params.get('ridges')!=='off',
        withTerrainMesh:webglPreview && !renderer.isSoftwareRenderer ? true : undefined,
        terrainTextureSize:fullScenery ? renderer.capabilities.maxTextureSize : 0,
        toreadoraPilot:params.get('stream')!=='original',withMappedReaches:params.get('stream')!=='original',
        withConnectedStream:freeStart && fullScenery && params.get('stream')!=='original'?'all':streamCourse,
        withWildFlora:terrainDetail!=='preview',withFieldSites:true,withGroundImagery:fullScenery,withPlantTextures:fullScenery,onProgress:(a,b)=>{
        if(typeof a==='number')loading(clamp(a<=1?a*75+15:a,15,90),b||'Shaping the Cajas landscape…');
        else if(typeof a==='string')loading(60,a);
      }}),
      trailData,
    ]);
    world = loadedWorld;
    world.habitats=createHabitats({cuts:world.plantCuts,storage:practiceId ? null : undefined});
    lagoonWildlife = createLagoonWildlife(scene, camera, world, { software: Boolean(renderer.isSoftwareRenderer), density: preferences.tealCount,
      onSound:event=>hearSound(event) });
    lagoonWildlife.setCalls(preferences.wildlifeCalls && !preferences.basicAudio);
    skyControls=createSkyControls({preferences,reduced:motionPref,software:!!renderer.isSoftwareRenderer,
      observer:()=>{const pos=skyLook?.position||(pilot.mode==='orbit'?camera.position:pilot);return world.worldToGeo(pos.x,pos.z);},
      save:()=>savePreferences(preferences),look:setSkyLook,isLooking:()=>!!skyLook,
      leave:()=>{atmosphere('daylight');syncPreferencesUI();savePreferences(preferences);closePanels();}});
    if(skyControls.direct)preferences.atmosphere='sky';
    routes = createRoutes(world, routeData, fullScenery);
    scene.add(routes.group);
    renderer.setWorld?.(world, { compactTerrain: terrainDetail === 'preview' });
    loading(88,'Placing lake names and preparing your map…');
    if(fullScenery) wildlife=createWildlife(scene,world,{lagoonAt:lagoonWildlife.lagoonAt,canCall:kind=>soundscape?.canCall(kind)});
    else if(renderer.isSoftwareRenderer && world.wildFlora)
      trailBirds=createWildlife(scene,world,{software:true,lagoonAt:lagoonWildlife.lagoonAt});
    $('lab-toggle').hidden=!wildlife;
    $('watch-teals').hidden=!!wildlife;
    let introducedBirdCalls=false;
    soundscape=createSoundscape({world,wildlife:wildlife??trailBirds,onStatus:syncSoundStatus,onSound:hearSound,
      onBirdHeard(event) {
        // Only a call heard on an outing belongs in the personal journal.
        if (!ready || document.hidden || birdStudy || watch || skyLook || mapOn || toolsOpen() ||
            expedition.inBook || fishing.active || slalom.active || travel.phase ||
            closeUps.active || document.querySelector('dialog[open]')) return;
        if (!notebook.heard(event)) return;
        if (preferences.soundCaptions) {
          if (!fieldCamera?.hasRecord(event.id)) soundCaptions.discover(event.id,camera);
        } else if (!introducedBirdCalls && !fieldCamera?.hasRecord(event.id) &&
            $('toast')?.hidden && !fieldCamera?.active) {
          introducedBirdCalls=true;
          toast('New bird sketch in Tools → Field journal. Take a photo to identify it.',4800);
        }
      },
    });
    if(fullScenery){
      fauna=createFauna(scene,world);
      const observer=()=> pilot.mode==='orbit'
        ? {x:orbit.target.x,z:orbit.target.z,heading:Math.atan2(orbit.target.x-camera.position.x,camera.position.z-orbit.target.z)}
        : pilot;
      guide=createWildlifeGuide({world,birds:wildlife,fauna,lagoon:lagoonWildlife,observer});
      lab=createWildlifeLab({guide,fauna,observer,follow:startWatch,current:()=>watch?.target,stop:stopWatch,toast,
        unavailable:wildlifeUnavailable,enable:enableWildlife,study:id=>closeUps.open(id)});
    }
    buildCharacters();
    updateShadows=fullScenery ? playerShadows(renderer,scene,sun,world,condor,hiker,camera) : ()=>{};
    descent=createDescent(world,pilot,routeData);
    populatePlaces();populateRoutes();setupControls();syncPreferencesUI();
    atmosphere(preferences.atmosphere);setQuality(preferences.quality);applyDistances();world.setVegetation(preferences.vegetation);
    $('scenery-sources').hidden = !world.groundImageryAvailable && !world.landCoverAvailable;
    if (world.groundImageryAvailable) await applyGroundStyle(preferences.groundStyle);
    if (fullScenery && preferences.workbenchPlants) await applyWorkbenchPlants();
    if (freeStart && !skyControls.direct)
      freeRoamSave = createFreeRoamSave(world);
    ready=true;
    const notebook = setupExpedition(routeData);
    fieldPhotos = makeFieldPhotos(world.field, world, pilot, camera, stopFlight, scene, !renderer.isSoftwareRenderer);
    const practice = practicePose(practiceId, world, routeData);
    const atFord=!skyControls.direct && params.get('watch')==='after-rain';
    if(world.ford) {
      const {crossingControls}=await import('./after-rain/controls.js');
      fordControls=crossingControls(world.ford,pilot,visitFord,()=>atmosphere(sceneAtmosphere,false));
      if(atFord) {
        fordControls.start(params.get('walkView'));
        visitFord(params.get('walkView'));
      }
    }
    const watchingTeals = !skyControls.direct && params.get('watch') === 'teals' && watchTeals();
    const atCascade = !skyControls.direct && params.get('watch') === 'cascade';
    if(atCascade)visitCascade();
    function visitCascade(){
      // A walkable bank below a modeled rock step in this terrain revision.
      const x=3978.66, z=-5815.38;
      placePilot({mode:'walk',x,z,y:world.sampleHeight(x,z)+1.85,heading:-2.9213,pitch:.03}, fieldLessons.streams);
    }
    const atWetland = !skyControls.direct && params.get('watch') === 'wetland' && visitWetlandOutlet();
    const cut = world.field?.drainage?.report.carving?.ranked.find(r=>r.after<r.before);
    const atBed = !skyControls.direct && params.get('watch') === 'streambed' && cut;
    if(atBed)visitStreambed();
    function visitStreambed(){
      const course=world.field.drainage.lines[cut.reach];
      const distance=p=>Math.hypot(p[0]-cut.peak[0],p[1]-cut.peak[1]);
      const [x,z]=course.reduce((a,b)=>distance(a)<distance(b)?a:b);
      const bank=dryPoint(x-14,z+15);
      placePilot({mode:'walk',...bank,y:world.sampleHeight(bank.x,bank.z)+1.85,
        heading:Math.atan2(x-bank.x,bank.z-z),pitch:-.16}, fieldLessons.streams);
    }
    let bend=null;
    if(atFord && !world.ford) {
      // Same bank in Canvas, the original-stream comparison and older packages.
      preferences.walkFirstPerson=true;
      bend={example:[2506.6,-2629.93],direction:[-.89,-.46],bank:[2511.35,-2627.46]};
    }
    let outletApproach;
    if(params.get('watch')==='llaviucu' || freeRoamSave){
      const reach=world.field?.drainage?.report?.contourAudit?.llaviucu?.reach;
      const course=world.field?.drainage?.lines[reach];
      if(course){
        const [sx,sz]=course[0], i=course.findIndex(([x,z])=>Math.hypot(x-sx,z-sz)>170 && !world.sampleWater(x,z));
        if(i>0 && i+1<course.length){
          const [x,z]=course[i], [tx,tz]=course[i+1], length=Math.hypot(tx-x,tz-z)||1;
          outletApproach={example:[x,z],direction:[(tx-x)/length,(tz-z)/length]};
          if(params.get('watch')==='llaviucu')bend=outletApproach;
        }
      }
    }
    const streamViews={
      riverbend:world.field?.drainage?.report.erosion,
      confluence:{example:[5762.3,2834],direction:[.26,-.96]},
      gravelbar:{example:[5866.9,2897.4],direction:[-.707,-.707]},
      'osohuaycu':{example:[4453.59,2612.37],direction:[.9,.32]},
      'toreadora-stream':{example:[2449.4,-2669.4],direction:[.98,.18],bank:[2456.3,-2671.6]},
      'toreadora-mouth':{example:[2655.9,-2535.1],direction:[.96,.24],bank:[2646.6,-2540.9]},
    };
    bend=world.mappedWalkViews[params.get('watch')] ?? streamViews[params.get('watch')] ?? bend;
    const atBend=!skyControls.direct && bend?.example;
    const mamamag = atBend && params.get('watch') === 'llaviucu';
    const atRiver=atBend && params.get('watch')==='osohuaycu' && world.field.profiles &&
      ['first','bar'].includes(params.get('walkView')) && world.streamBanks;
    if(atRiver || (freeRoamSave && world.field?.profiles && world.streamBanks)){
      const {riverWalk:makeRiverWalk}=await import('./after-rain/river-walk.js');
      riverWalk=makeRiverWalk(world,pilot,placePilot,()=>atmosphere(sceneAtmosphere,false));
    }
    if(atRiver){
      preferences.walkFirstPerson=true;
      world.streams.climate.challenge=true;
      riverWalk.start(params.get('walkView'),params.get('riverMinute'));
    }else if(atBend)visitBend(bend,params.get('watch'));
    function visitBend(bend,key){
      const [x,z]=bend.example, [dx,dz]=bend.direction;
      // The steep wall at Llaviucu is best viewed from the opposite, lower bank.
      const banks=[-1,1].map(side=>dryPoint(x-8*dx+side*11*dz,z-8*dz-side*11*dx));
      banks.sort((a,b)=>world.sampleHeight(a.x,a.z)-world.sampleHeight(b.x,b.z));
      const bank=bend.bank ? dryPoint(...bend.bank) : key==='gravelbar' ? dryPoint(5855.4,2912.1) : key==='llaviucu' ? banks[0] : banks[1];
      placePilot({mode:'walk',...bank,y:world.sampleHeight(bank.x,bank.z)+1.85,
        heading:Math.atan2(x-bank.x,bank.z-z),pitch:bend.bank ? Math.atan2(world.sampleBase(x,z)+.16-world.sampleHeight(bank.x,bank.z)-1.63,Math.hypot(x-bank.x,z-bank.z)) : -.17},
        key==='llaviucu' ? fieldLessons.boulders : fieldLessons.streams);
    }
    // The outlet only adds props. Reuse them on later visits and ignore
    // late model loads if the hiker has already returned or chosen a new stop.
    let outletRequest,outletProps;
    function closeOutlet(){
      if(!outletRequest)return;
      outletRequest.abort();
      outletRequest=mamamagStudy=null;
      $('mamamag-study').hidden=true;
    }
    async function visitOutlet(options,share=false){
      closeOutlet();
      const {signal}=outletRequest=new AbortController();
      const panel=$('mamamag-study');
      panel.hidden=false;
      for(const b of panel.querySelectorAll('button'))b.disabled=true;
      text('mamamag-state','Opening the outlet comparison…');
      if(renderer.isSoftwareRenderer){
        text('mamamag-state','The scenery comparison requires WebGL. The original landscape is shown.');
        return;
      }
      try{
        const {mamamagLayout,buildMamamagStudy}=await import('./mamamag-study.js');
        if(signal.aborted)return;
        const layout=mamamagLayout(world);
        if(!layout)throw Error('Missing outlet ledge');
        let variant=options.get('scenery')==='before'?'before':'after';
        let view=options.get('sceneryView')==='condor'?'condor':'walk';
        placePilot(layout.poses[view],fieldLessons.boulders);
        outletProps??=buildMamamagStudy(layout).catch(error=>{outletProps=null;throw error;});
        const props=await outletProps;
        if(signal.aborted)return;
        scene.add(props);
        signal.addEventListener('abort',()=>scene.remove(props),{once:true});
        function save(){
          if(!share)return;
          const url=new URL(location.href);
          url.searchParams.set('scenery',variant);
          url.searchParams.set('sceneryView',view);
          history.replaceState(null,'',url);
        }
        function showVariant(){
          props.visible=variant==='after';
          $('mamamag-before').setAttribute('aria-pressed',String(!props.visible));
          $('mamamag-after').setAttribute('aria-pressed',String(props.visible));
          text('mamamag-state',props.visible?'Illustrative rocks and fungi. The terrain and water are unchanged.':'Original scenery. Switch to After at the same camera position.');
        }
        for(const b of panel.querySelectorAll('button'))b.disabled=false;
        for(const name of ['before','after'])$('mamamag-'+name).addEventListener('click',()=>{
          variant=name;showVariant();save();
        },{signal});
        for(const name of ['walk','condor'])$('mamamag-'+name).addEventListener('click',()=>{
          view=name;placePilot(layout.poses[name],fieldLessons.boulders);save();
        },{signal});
        showVariant();
        mamamagStudy=()=>({variant,view,visible:props.visible,drawGroups:props.children.length,
          pieces:Object.fromEntries(Object.entries(layout.rows).map(([key,row])=>[key,row.length])),
          logs:layout.logs.length});
      }catch(error){
        if(signal.aborted)return;
        console.warn('Mamamag outlet study unavailable',error);
        text('mamamag-state','Scenery comparison unavailable. The original landscape is shown.');
      }
    }
    if(mamamag)await visitOutlet(params,true);
    const bankKey=params.get('watch');
    const bankView=bankKey==='llaviucu-boulders' ? world.llaviucuBoulders?.view
      : Object.hasOwn(world.streamBoulders?.views ?? {},bankKey) && world.streamBoulders.views[bankKey];
    const bankLesson = streamBankStops.find(([kind]) => kind === bankKey)?.[2];
    const atBoulders = !skyControls.direct && visitBoulderBank(bankView, bankLesson);
    const closeStart=!skyControls.direct && !practice && Object.hasOwn(closeUpNames,bankKey) ? bankKey : null;
    const fieldStart=!skyControls.direct && !practice && ['reed-bed','puya-field'].includes(bankKey);
    const plantVisit=closeStart==='puya' || (fieldStart && bankKey==='puya-field');
    const reeds=closeStart==='dragonfly' || (fieldStart && bankKey==='reed-bed');
    const site=plantVisit ? smallWildlife?.site : reeds ? smallWildlife?.prepareReeds() : null;
    const fishStart=['fishing','five-casts','condor-fishing'].includes(bankKey);
    const atStones=!skyControls.direct && (wildStart || fishStart || bankKey==='toreadora-stones' || (reeds && !site) || closeStart==='frogs');
    if(site){
      placePilot(site.pose,plantVisit?fieldLessons.puya:fieldLessons.shore);
      if(plantVisit && preferences.wildlife && preferences.encounters && world.vegetationEnabled)
        await smallWildlife.preparePlant();
    }else if(plantVisit){
      const hike=makeHike(routeData), spot=hike.at(12);
      placePilot({mode:'walk',x:spot.x,z:spot.z,y:world.sampleHeight(spot.x,spot.z)+1.85,
        heading:bearing(spot,hike.at(24)),pitch:-.12},fieldLessons.puya);
    }
    function visitFishingBank(){
      if((fishStart || wildStart || visits?.active) && sceneAtmosphere==='sky')atmosphere('daylight',false);
      if(wildStart)preferences.walkFirstPerson=params.get('walkView')!=='follow';
      const x=2872.43,z=-2440.79;
      placePilot({mode:'walk',x,z,y:world.sampleHeight(x,z)+1.85,heading:3.11,pitch:-.14},fieldLessons.shore);
    }
    function startFishing(kind){
      if(kind==='five-casts')fishing.fiveCasts();
      else if(kind!=='toreadora-stones')fishing.open(kind==='condor-fishing');
    }
    if(atStones)visitFishingBank();
    // Ordinary walk starts beside the existing scenery. Keep the separate close-up
    // and camera visits intact, and leave the saved Free Explore position alone.
    const toolWalks={
      'cut-reeds':[2870.277,-2437.066,Math.PI,-.39],
      'cut-bushes':[3359.904,-2711.372,2.24,-.53],
      'chop-tree':[3362.38,-2714.765,2.45,-.48],
      'smash-rock':[2872.53,-2442.63,.20,-.475],
      'dig':[2870.8,-2446.35,.18,-.63],
    };
    const toolWalk=!skyControls.direct && !practice && Object.hasOwn(toolWalks,bankKey);
    function visitTools(key){
      const [x,z,heading,pitch]=toolWalks[key];
      placePilot({mode:'walk',x,z,y:world.sampleHeight(x,z)+1.85,heading,pitch});
    }
    if(toolWalk)visitTools(bankKey);
    // The original ?watch=llaviucu is the Mamamag outlet, upstream.
    const valleyStart=!skyControls.direct && !practice && ({
      'andean-guan':'guan','turquoise-jay':'jay','llaviucu-descent':'walk','llaviuco-descent':'walk','llaviucu-flight':'flight',
      'llaviuco-flight':'flight','llaviucu-lake':'lake','llaviuco-lake':'lake',llaviuco:'lake',
    })[bankKey];
    const atValley=typeof valleyStart==='string';
    if (atValley) visitValley(valleyStart, true);
    // Named walks use the same placement for a link or a visit from the trail.
    const plantStops={montane:montaneStart,'montane-edge':forestEdge,cushions:wetlandStart,woodland:null,
      'butterfly-bank':butterflyBank};
    const atPlants = !skyControls.direct && !practice && Object.hasOwn(plantStops,bankKey);
    if(atPlants)visitPlants(bankKey,params.get('walkView'));
    function visitPlants(key,view){
      const plantsView=plantStops[key];
      if(plantsView){
        const {x,z}=plantsView;
        preferences.walkFirstPerson=view!=='follow';
        const bank=key==='butterfly-bank';
        placePilot({mode:'walk',...plantsView,y:world.sampleHeight(x,z)+1.85},
          bank?fieldLessons.shore:key==='cushions'?fieldLessons.wetland:fieldLessons.woodland);
        if(bank){
          // Start in morning light before a shower. A visit restores the
          // hiker's own sky on return. Walking here never resets the weather.
          weather.returnToWeather();
          weather.seek(1,{sunHour:10,play:!motionPref,recenter:true});
          atmosphere('living',false);
        }
        return;
      }
      const hike = makeHike(routeData);
      const spot = hike.at(600);
      placePilot({mode:'walk', x:spot.x, z:spot.z, y:world.sampleHeight(spot.x, spot.z)+1.85,
        heading:bearing(spot, hike.at(626)), pitch:.04}, fieldLessons.woodland);
    }
    const bearVisit = !skyControls.direct && params.get('watch') === 'bear-puya';
    if (bearVisit) expedition.preview();
    const shoreWatch=params.get('watch');
    const outcrop=!skyControls.direct && !practice && shoreWatch==='outcrop' &&
      world.outcrops.find(r=>r.id===params.get('rock'));
    const mountains=!skyControls.direct && !practice && shoreWatch==='mountains';
    const ridgeStart=!skyControls.direct && !practice && shoreWatch==='ridges';
    const groveStart=!skyControls.direct && !practice && shoreWatch==='groves';
    const mireStart=!skyControls.direct && !practice && shoreWatch==='wetlands';
    function visitFlight(kind,site){
      const pose=kind==='wetlands'?wetlandFlight(site):kind==='groves'?groveFlight(site):ridgeFlight(site);
      pose.y=Math.max(pose.y,world.sampleHeight(pose.x,pose.z)+55);
      chase=false;
      placePilot(pose);
      pilot.cruising=!motionPref && !document.hidden;
      updateModeUI();
    }
    if(ridgeStart || groveStart || mireStart)visitFlight(shoreWatch,params.get('site'));
    else if(outcrop || mountains){
      chase=false;
      if(outcrop)placePilot(outcrop.pose);
      else {
        // Fixed cameras keep the skyline aligned across rock densities.
        const sites=new Map([
          ['west',[-4380,-1900,4430,236,-15]],
          ['high',[-4050,-5400,4480,66,-10]],
          ['diablo',[-5164,4909,4190,320,-4]],
          ['luspa',[-1108,786,3940,305,-4]],
          ['north',[-3500,-3400,4460,330,-12]],
        ]);
        const [x,z,altitude,heading,pitch]=sites.get(params.get('site')) ?? sites.get('west');
        placePilot({mode:'flight',x,z,y:Math.max(altitude-3000,world.sampleHeight(x,z)+65),
          heading:heading*Math.PI/180,pitch:pitch*Math.PI/180});
      }
    }
    const shoreViews={'togllacocha':'walk','togllacocha-condor':'condor',
      'togllacocha-channel':'channel','togllacocha-margins':'margins',
      'togllacocha-shore':'walk','togllacocha-shore-condor':'condor'};
    const shoreView=shoreViews[shoreWatch];
    const atTogllacocha=!skyControls.direct && ['walk','condor','channel','margins'].includes(shoreView) && visitTogllacocha(shoreView,shoreWatch.startsWith('togllacocha-shore'));
    const stormTour=stormStart && !skyControls.direct && !practice;
    const habitatTour=habitatStart && !skyControls.direct && !practice;
    const plantTour=surveyStart && !skyControls.direct && !practice;
    const atIllincocha=!skyControls.direct && !practice && shoreWatch==='illincocha' &&
      visitIllincocha(params.get('site'));
    const valleySite=closeStart==='below-llaviucu'?'lake':closeStart==='hacienda'?'brewery':null;
    const atLlaviucu=!skyControls.direct && !practice && (shoreWatch==='llaviucu-valley' || valleySite) &&
      visitLlaviucu(valleySite??params.get('site'),routeData,params.get('view'));
    const watching = atLlaviucu || atIllincocha || mireStart || groveStart || ridgeStart || mountains || !!outcrop || atValley || plantTour || habitatTour || stormTour || !!closeStart || fieldStart || toolWalk || atFord || atTogllacocha || atBoulders || atStones || atPlants || bearVisit || watchingTeals || atCascade || atWetland || atBed || atBend;
    const openWalks = params.has('walks') && !practice && !watching && !skyControls.direct && !params.has('notebook');
    const openAtlas = params.has('atlas') && !practice && !watching && !skyControls.direct && !openWalks;
    if (openAtlas && sceneAtmosphere==='sky') atmosphere('daylight',false);
    const guideStart = !skyControls.direct && !practice && params.get('watch')==='wildlife';
    const entryBook = !guideStart && !practice && !watching && !skyControls.direct && !params.has('explore') && !openWalks && !openAtlas;
    const freeSky=freeRoamSave && params.has('explore') && !openAtlas && !openWalks &&
      Object.hasOwn(archivedSkies,params.get('scene')) && params.get('scene')!=='recent';
    let waterStudy=stormTour && waterStart ? createWaterStudy(world,pilot,params.get('site')) : null;
    function stormView(view,moment){
      if(expedition.active)return;
      // A narrow portrait frame can hold one end of the bow and its
      // shoreline. Aim the dawn shot at the reflected sun instead.
      const portrait=camera.aspect<.95;
      const poses={
        ridge:[3380,-2270,1010,portrait?-1.87:-1.76,.064],
        shore:[3135,-2250,0,portrait?-2.00:-1.84,.09],
        clouds:[2980,-2520,3620,-1.2,-.46],
        east:[2640,-2230,978,1.72,moment==='clearing' ? .126 : .075],
      };
      if(portrait && moment==='clearing')poses.east=[2640,-2230,978,2.22,-.1];
      if(portrait && moment==='dawn')poses.east=[2640,-2230,978,1.56,-.1];
      if(portrait && moment==='sunset')poses.ridge=[3380,-2270,1010,-1.52,-.11];
      if(!waterStudy && weather.archive && view!=='east'){
        const pose=station(view,world,weather.archive.name);
        chase=false;
        preferences.walkFirstPerson=true;
        placePilot({...pose,mode:view==='shore'?'walk':'flight'});
        return;
      }
      const [x,z,height,heading,pitch]=waterStudy?.pose(view,portrait)??poses[view];
      chase=false;
      preferences.walkFirstPerson=true;
      placePilot({mode:height?'flight':'walk',x,z,y:height||world.sampleHeight(x,z)+1.85,heading,pitch});
    }
    weatherPanel=createWeatherPanel({
      canExplore:()=>!!freeRoamSave && !expedition.active && !thermalPractice,
      observer:()=>pilot.mode==='orbit'||watch ? camera.position : pilot,software:!!renderer.isSoftwareRenderer,
      weather,waterStudy,archiveTour:archiveStart && stormTour,reduced:motionPref,open:()=>togglePanel('weather-panel'),close:closePanels,photo:openWeatherCamera,
      vantage:stormTour?stormView:null,canTravel:()=>!expedition.active && !watch && !travel?.phase,
      activate:()=>{
        riverWalk?.resumeSky();
        fordControls?.resumeSky();
        if(sceneAtmosphere!=='living')atmosphere('living',false);
        else weather.update(world,0,preferences.viewDistance);
        syncPreferencesUI();
      },
      restore:preset=>{atmosphere(preset,false);syncPreferencesUI();},
    });
    function startTrail(id,wet,exit){
      const setWet=value=>{
        if(value){
          weather.returnToWeather();
          $('weather-pause').checked=true;
          $('weather-front').value='clearing';
        }
        atmosphere(value?'living':'daylight',!exit);
        syncPreferencesUI();
      };
      if(wet || exit)setWet(wet);
      trailPractice=createTrailPractice({world,pilot,routes:routeData,initial:id,
        place:pose=>placePilot(pose),jump,pace:changeWalkPace,view:setWalkFirstPerson,distance:changeWalkDistance,
        weather:setWet,wet:()=>world.livingSky?.wetness>.48,settings:preferences,
        focus:()=>renderer.domElement.focus({preventScroll:true}),
        jumpControl,software:renderer.isSoftwareRenderer,exit,
      });
    }

    // A journal link can start a field visit too. Its temporary return
    // point is separate from the player's saved Free Explore pose.
    if(freeRoamSave || (entryBook && params.has('notebook'))){
      // The optional backpack manages its own return point and borrowed light.
      const occupied=()=>!!(wildStart || wilderness?.travel || wilderness?.climbing || wilderness?.boat?.boat);
      const leave=(stay=false)=>{
        if(occupied())return toast('Stow your gear to finish the backpack trip first.');
        visits.leave(stay);
      };
      const back=()=>leave();
      const focus=()=>renderer.domElement.focus({preventScroll:true});
      visits=createVisitSession({
        capture(){
          captureFreeRoam({force:true});
          const {x,y,z,mode,heading,pitch}=pilot;
          const {walkFirstPerson,walkDistance,walkPace,speed,atmosphere,chase:follow}=preferences;
          return {pose:{x,y,z,mode,heading,pitch},chase,light:sceneAtmosphere,sky:weather.snapshot(),panel:weatherPanel.snapshot(),
            controls:{walkFirstPerson,walkDistance,walkPace,speed,atmosphere,chase:follow}};
        },
        finish(before,stay){
          closePanels();closeTools();clearInputs();
          if(mapOn)toggleMap();
          stopWatch();
          trailPractice?.dispose();
          trailPractice=null;
          closeOutlet();
          descent.close();
          riverWalk?.resumeSky();
          if(riverWalk)world.streams.climate.challenge=false;
          fordControls?.resumeSky();
          waterStudy=null;
          weatherPanel.setTour(null,null);
          weatherPanel.restorePanel(before.panel);
          Object.assign(preferences,before.controls);
          pilot.walkPace=preferences.walkPace;
          pilot.speed=preferences.speed;
          chase=before.chase;
          if(!stay)placePilot(before.pose);
          weather.restore(before.sky);
          atmosphere(before.light,false);
          syncPreferencesUI();
          syncWalkPace();
          updateModeUI();
          firstFrame=true;
          focus();
          if(stay){
            captureFreeRoam({force:true,visited:true});
            toast('Free Explore · Continuing here');
          }
        },
        show(visible){
          for(const id of ['visit-back','visit-resume','visit-stay'])$(id).hidden=!visible;
        },
      });

      function visitStorm(kind,options){
        // Water stations also work under the player's own satellite replay.
        // Only the authored storm needs to take over its clock.
        const keepSky=kind==='water' && sceneAtmosphere==='living' && weather.archive && !options.has('moment');
        if(!keepSky)weather.returnToWeather();
        waterStudy=kind==='water'?createWaterStudy(world,pilot,options.get('site')):null;
        weatherPanel.setTour(stormView,waterStudy);
        stormView(waterStudy?.start??'ridge');
        togglePanel('weather-panel',keepSky?null:options.get('moment')||'approach');
      }
      function joinTrail(index){
        visits.begin();
        preferences.walkFirstPerson=true;
        if(index===null){visitValley('walk');return;}
        const route=makeHike(routeData),metres=plants[index]?.metres??12;
        const point=route.at(metres),{x,z}=point;
        placePilot({mode:'walk',x,z,y:world.sampleHeight(x,z)+1.85,
          heading:bearing(point,route.at(metres+4)),pitch:-.12});
        toast('Ruta 1 · '+metres+' m from the start');
      }
      const valleyStops={'llaviucu-descent':'walk','llaviucu-flight':'flight','llaviucu-lake':'lake',
        'turquoise-jay':'jay','andean-guan':'guan'};
      function start({kind,params:options}){
        if(expedition.active || thermalPractice || fieldCamera.active)return false;
        const id=options.get('practice');
        const site=kind==='trail' && PRACTICE_SITES.find(p=>p.id===id);
        const pose=site && practicePose(id,world,routeData);
        if(kind==='trail' && !site)return false;
        const bank=kind==='llaviucu-boulders'?world.llaviucuBoulders?.view:world.streamBoulders?.views?.[kind];
        const bend=world.mappedWalkViews[kind]??streamViews[kind];
        const rock=kind==='outcrop' && world.outcrops.find(r=>r.id===options.get('rock'));
        // Butterfly bank is a walk on the ordinary terrain. Only the
        // boulder stops require a generated bank to open their visit.
        const bankLesson=streamBankStops.find(([name])=>name===kind)?.[2];
        const missingBank=!bank && (kind==='llaviucu-boulders'||bankLesson===fieldLessons.boulders);
        if($('journey-book').open && gameMenu.opening)$('book-free').click();
        else $('journey-book').close();
        if($('naturalist').open)$('naturalist').close();
        closeTools();closePanels();clearInputs();
        if(missingBank || (site && !pose) || (kind==='outcrop' && !rock) ||
          (kind==='streambed' && !cut) || ((kind==='riverbend' || courseForWalk(kind)) && !bend?.example)){
          toast('This stop needs the detailed terrain. Try Water and wetlands.',5500);
          return true;
        }
        if(pilot.jump || travel.phase || watch || pilot.mode==='orbit' || skyLook){
          toast('Return to walking or free flight before choosing a visit.');
          return true;
        }
        if(kind==='atmosphere'){
          togglePanel('weather-panel');
          if(!weather.archive || options.has('scene'))void weatherPanel.loadStudy(options.get('scene')??'sunset');
          return true;
        }
        if(kind==='atlas'){fieldAtlas.open(true);return true;}
        if(kind==='notebook'){notebook.open(options.get('notebook'));return true;}
        // Backpack trips have their own return pose and light. Stow gear
        // finishes them, including trips taken during a field visit.
        if(kind==='wilderness'){
          if(pilot.mode!=='walk' || sceneAtmosphere==='sky'){
            toast('Use the backpack on foot outside the night sky viewer.');
          }else void openBackpack(false,options.get('site'));
          return true;
        }
        if(Object.hasOwn(closeUpNames,kind)){void closeUps.open(kind);return true;}
        if(kind==='habitats'){togglePanel('habitat-panel',options.get('site')??'puya');return true;}
        if(kind==='vegetation'){togglePanel('plant-panel');return true;}
        if(occupied()){
          toast('Stow your gear before travelling on another visit.');
          return true;
        }
        if(kind==='botanical' || kind==='llaviucu'){
          openFieldStudy({kind,params:options},{walk:joinTrail,notebook,focus});
          return true;
        }
        if((kind==='after-rain' && !fordControls) || (kind==='osohuaycu' && !riverWalk)){
          toast('This crossing needs WebGL and the detailed stream model. Try Water and wetlands.',6200);
          return true;
        }
        const view=options.get('walkView')??'first';
        visits.begin();
        switch(kind){
          case 'storm':case 'water':
            visitStorm(kind,options);
            break;
          case 'mamamag':
            if(outletApproach)visitBend(outletApproach,'llaviucu');
            void visitOutlet(options);
            break;
          case 'cascade':visitCascade();break;
          case 'streambed':visitStreambed();break;
          case 'wetland':
            if(!visitWetlandOutlet()){back();toast('The mapped wetland outlet is unavailable.');}
            break;
          case 'trail':
            if(site.group!=='hiking'){
              pilot.speed=preferences.speed=24;
              placePilot(pose);
              syncPreferencesUI();
              toast(site.description,6200);
              break;
            }
            preferences.walkDistance=4;
            preferences.walkFirstPerson=view==='first' && options.has('walkView');
            pilot.walkPace=preferences.walkPace=1;
            placePilot(pose);
            startTrail(id,options.get('ground')==='wet',back);
            break;
          case 'after-rain':
            fordControls.start(view);visitFord(view);fordControls.expand();
            break;
          case 'osohuaycu':
            preferences.walkFirstPerson=true;
            world.streams.climate.challenge=true;
            riverWalk.start(view,options.get('riverMinute'));
            break;
          case 'llaviucu-valley':
            visitLlaviucu(options.get('site'),routeData,options.get('view'));
            if(options.get('site')==='lake')void closeUps.open('below-llaviucu',{x:pilot.x,z:pilot.z,subject:options.get('view')});
            break;
          case 'illincocha':
            visitIllincocha(options.get('site'));
            if(options.get('site')==='shallows')void closeUps.open('shallows');
            break;
          case 'ridges':case 'groves':case 'wetlands':
            visitFlight(kind,options.get('site'));
            break;
          case 'outcrop':
            chase=false;placePilot(rock.pose);
            break;
          case 'puya-field':case 'reed-bed': {
            const puya=kind==='puya-field';
            const stop=puya?smallWildlife?.site:smallWildlife?.prepareReeds();
            if(!stop){back();void closeUps.open(puya?'puya':'dragonfly');break;}
            placePilot(stop.pose,puya?fieldLessons.puya:fieldLessons.shore);
            if(puya)void smallWildlife.preparePlant();
            inspectStop(stop,puya);
            break;
          }
          case 'teals':
            if(!watchTeals())back();
            break;
          case 'toreadora-stones':case 'fishing':case 'five-casts':case 'condor-fishing':
            visitFishingBank();
            startFishing(kind);
            break;
          default:
            if(bank)visitBoulderBank(bank,bankLesson);
            else if(bend){
              preferences.walkFirstPerson=view!=='follow';
              visitBend(bend,kind);
            }else if(Object.hasOwn(plantStops,kind))visitPlants(kind,view);
            else if(Object.hasOwn(shoreViews,kind)){
              if(!visitTogllacocha(shoreViews[kind],kind.startsWith('togllacocha-shore'))){
                back();toast('This view needs the detailed shoreline.');
              }
            }
            else if(Object.hasOwn(valleyStops,kind)){
              preferences.walkFirstPerson=view!=='follow';
              visitValley(valleyStops[kind]);
            }else if(Object.hasOwn(toolWalks,kind))visitTools(kind);
            else back();
        }
        return true;
      }
      launchVisit=connectExploreMenu({start,back,stay:()=>leave(true)});
    }

    if(plantTour){
      atmosphere('daylight',false);
      preferences.walkFirstPerson=true;
      placePilot({mode:'walk',x:3360,y:world.sampleHeight(3360,-2709)+1.85,z:-2709,heading:2.14,pitch:innerWidth<innerHeight?-.67:-.25});
    }else if(habitatTour){
      atmosphere('daylight',false);
      preferences.walkFirstPerson=true;
      if(smallWildlife.site)placePilot(smallWildlife.site.pose);
      if(!params.has('site') || params.get('site')==='puya')await smallWildlife.preparePlant();
    }else if(stormTour){
      labelsOn=false;
      if(archiveStart){
        const view=['shore','ridge','clouds'].includes(params.get('view'))?params.get('view'):'shore';
        await weatherPanel.loadStudy(params.get('scene')||'sunset',view);
        stormView(view);
        togglePanel('weather-panel');
      }else{
        stormView(waterStudy?.start??'ridge');
        togglePanel('weather-panel',params.get('moment')||'approach');
      }
    }else if (practice) {
      placePilot(practice);
      if(hikingPractice)startTrail(practiceId,params.get('ground')==='wet');
    }
    else if(freeSky){
      if(freeRoamSave.initialPose)placePilot(freeRoamSave.initialPose);
      else expedition.preview();
      togglePanel('weather-panel');
      await weatherPanel.loadStudy(params.get('scene'));
    }
    else if (entryBook || openAtlas) expedition.preview();
    else if (!watching) jumpToLake(world.lakes.find(l=>l.name==='Luspa')||world.lakes.find(l=>l.name),false);
    clearTimeout(toastTimeout);if($('toast'))$('toast').hidden=true;
    if(skyControls.direct)skyControls.aimSky();
    updateCharacters(0);updateCamera(1);updateNightLight();
    // Settings load before the player is placed at the selected lake.
    if(sceneAtmosphere==='living'){
      weather.reset();
      weather.update(world,0,preferences.viewDistance);
    }
    world.update(0,0,camera,motionPref,0,visibleHikerSightline());
    if(!renderer.isSoftwareRenderer&&renderer.compileAsync){
      loading(94,'Preparing woodland and character details…');
      condor.group.visible=true;hiker.group.visible=true;wildlife?.prewarm();
      await renderer.compileAsync(scene,camera);updateModeUI();
    }
    renderer.render(scene,camera);updateHud();
    loading(100,'Ready for takeoff');
    loadingScreen.finish({reveal:entryBook});
    document.body.classList.add('world-ready');
    if (renderer.isSoftwareRenderer) {
      if($('quality-select')) { $('quality-select').value='low'; $('quality-select').disabled=true; }
      if($('forest-distance-slider')) { $('forest-distance-slider').disabled=true; $('forest-distance-slider').title='Forest rendering needs WebGL. View distance is available in this preview.'; }
      const notice=document.createElement('div');notice.className='compatibility-notice';notice.textContent='Canvas preview · software graphics';notice.setAttribute('role','status');$('hud').append(notice);
      if(!skyLook && !trailPractice && !stormTour && !habitatTour && !plantTour)toast('Canvas preview. Hardware graphics enable detailed plants and water.',6500);
    }
    // Read-only diagnostics are useful when verifying supplied terrain and capture output.
    Object.defineProperty(window,'cajasExplorer',{value:Object.freeze({
      getFooting:()=>({...trailContact.diagnostics(),surface:pilot.mode==='walk' ? footingAt(world,pilot.x,pilot.z).id : null,
        barrier:pilot.walkBarrier,stepHeight:pilot.stepHeight,playing:!!trailPractice?.playing,
        jump:pilot.jump && {time:pilot.jump.time,velocity:pilot.jump.velocity,height:pilot.y-1.85-pilot.jump.floor}}),
      getIllincocha:()=>world.illincocha?.diagnostics()??null,
      getLlaviucu:()=>world.valleyForest && ({...world.valleyForest.diagnostics(),fauna:world.valleyFauna?.diagnostics()}),
      getGrassCuts:()=>world.plantCuts.stats(),
      getRockSmash:()=>({...world.rockSmash.stats(),finds:fieldFinds.counts('rock')}),
      getDigging:()=>({...world.digging.stats(),finds:fieldFinds.counts('soil')}),
      getGrassFinds:()=>fieldFinds.counts('grass'),
      getPlantFinds:()=>Object.fromEntries(['grass','bush','reed','tree'].map(kind=>[kind,fieldFinds.counts(kind)])),
      getState:()=>({ready,practice:trailPractice?.id ?? practiceId ?? null,handoff:{phase:travel.phase,pose:travel.pose,progress:travel.progress,paused:travel.paused,site:travel.site},renderer:renderer.isSoftwareRenderer?'software':'webgl',mode:pilot.mode,cruising:pilot.cruising,x:pilot.x,y:pilot.y,z:pilot.z,heading:angleHeading(),altitude:pilot.y+3000,clearance:pilot.y-world.sampleHeight(pilot.x,pilot.z),fps:averageFps,updateRate,buffer:[renderer.domElement.width,renderer.domElement.height],lakes:world.lakes.length,triangles:renderer.info.render.triangles,drawCalls:renderer.info.render.calls,coverage:[world.width,world.depth],threeRevision:THREE.REVISION,viewDistance:preferences.viewDistance,forestDistance:preferences.forestDistance,walkDistance:preferences.walkDistance,walkFirstPerson:preferences.walkFirstPerson,walkPace:pilot.walkPace,flight:pilot.flight ? {...pilot.flight} : null,groundSpeed:walkingSpeed,actualSpeed:pilot.actualSpeed,character:pilot.mode==='walk'?'hiker':pilot.mode==='flight'?'condor':null,motion:pilot.mode==='walk'?hiker?.group.userData.motionState:pilot.mode==='flight'?condor?.group.userData.motionState:'Overview',renderSettings:world.getRenderSettings?.()}),
      getRidges:()=>world.stats.ridgeStats && {...world.stats.ridgeStats},
      getMountainRock:()=>({density:world.stats.mountainGroups?rockDensity:'off',
        groups:world.stats.mountainGroups,blocks:world.stats.mountainBlocks}),
      getView:()=>({yaw:-camera.rotation.y,pitch:camera.rotation.x,roll:camera.rotation.z,chase,mouseLook:preferences.mouseMode!=='drag',mouseMode:preferences.mouseMode,sensitivity:preferences.mouseSensitivity}),
      getDescent:()=>descent.status(),
      getWorldStyle:()=>worldStyle?.status()??null,
      getThermal:()=>soaring.diagnostics(),
      getCloseUp:()=>closeUps.diagnostics(),
      getSmallWildlife:()=>smallWildlife?.diagnostics()??null,
      getHabitat:()=>lens.diagnostics(),
      getPlantSurvey:()=>survey.diagnostics(),
      getEncounters:()=>encounters.diagnostics(),
      getFishing:()=>fishing.diagnostics(),
      getWilderness:()=>wilderness?.diagnostics()??null,
      getAtlas:()=>fieldAtlas.diagnostics(),
      getWeather:()=>weather.frame && structuredClone(weather.frame),
      getRiver:()=>riverWalk?.diagnostics()??null,
      getFord:()=>world.ford?.diagnostics()??null,
      getChallenge:()=>challenge.snapshot(),
      getSlalom:()=>slalom.diagnostics(),
      getMamamagStudy:()=>mamamagStudy?.()??null,
      getHeard:()=>soundCaptions.state(),
      getController:()=>({rumbles:haptics.count,status:lastPad?.status ?? 'idle', device:lastPad?.device ? {...lastPad.device} : null, freeLook:{...padLook}}),
      getExpedition:()=>({...expedition.diagnostics(),photoOpen:fieldCamera.active}),
      getWildlife:()=>({...lagoonWildlife.diagnostics(),watching:watchedAnimal(),
        placed:guide?.placed().length ?? 0,limit:fauna?.cap ?? 0,enabled:!wildlifeUnavailable()}),
      getSky:()=>({active:sceneAtmosphere==='sky',looking:!!skyLook,...skyControls.diagnostics()}),
      getSources:()=>world.meta.sources,
      getPerches:(range=60)=>{const list=world.perchesNear(pilot.x,pilot.z,range);const count={};for(const p of list)count[p.kind]=(count[p.kind]??0)+1;return {count,sample:list.slice(0,3).map(p=>({kind:p.kind,height:Math.round(p.height*10)/10,points:p.points?.length??(p.flowers?.length??0)}))};},
      getFauna:()=>fauna?.diagnostics()??null,
      getSound:()=>soundscape ? {...soundscape.diagnostics(),
        mode:preferences.basicAudio ? 'basic' : 'full',
        basicPlaying:!$('basic-audio-player').paused && !basicStarting && !basicFailed} : null,
      getBirds:()=>({...((wildlife??trailBirds)?.diagnostics()??{enabled:false}),study:birdStudy?.entry.id,watching:watchedAnimal()})
    }),configurable:false});
    if(plantTour)togglePanel('plant-panel');
    else if (habitatTour) togglePanel('habitat-panel',params.get('site')||'puya');
    else if (guideStart) togglePanel('lab-panel');
    else if (openWalks) {
      togglePanel('field-walks-panel');
      const section = $(location.hash.slice(1));
      if (section && $('field-walk-directory').contains(section)) section.scrollIntoView({ block: 'start' });
    } else if (entryBook && params.has('notebook')) notebook.open(params.get('notebook'));
    else if (entryBook) {
      openingJournal = true;
      expedition.openBook(params.has('learn')?'learn':params.has('simulations')?'simulations':'home');
      openingJournal = false;
      if(params.has('challenge'))$('book-challenge').click();
      else if(params.has('slalom'))$('book-slalom').click();
      else if(params.has('soar'))$('book-soar').click();
      else if(params.get('watch')==='meadow' && fauna)$('book-herd').click();
    }
    if(atFord && !world.ford)toast('Original stream shown. The simulated crossing needs WebGL and the detailed stream assets.',8000);
    if (bearVisit) {
      if (lab && wildlifeUnavailable()) togglePanel('lab-panel','place');
      else if (lab) void lab.watchBear().catch(error => toast('Could not open the bear encounter: ' + error.message));
      else toast('The spectacled bear encounter requires WebGL graphics.', 8000);
    }
    requestAnimationFrame(animate);
    if(toolWalk){
      const hold=bankKey==='chop-tree';
      const smash=bankKey==='smash-rock';
      const shovel=bankKey==='dig';
      const gamepad=lastPad?.status==='ready';
      const action=gamepad ? 'the bottom button' : touchPointer.matches ? (smash ? 'Smash' : 'Cut') : 'C';
      const plants=bankKey==='cut-reeds' ? 'reeds' : 'bushes';
      toast(shovel ? (gamepad ? 'Press the left shoulder to dig' : touchPointer.matches ? 'Tap Dig to search for treasure' : 'Press Q to dig for treasure') :
        smash ? 'Hold '+action+' to swing the hammer' :
        !world.vegetationEnabled ? 'Turn on Plants & woodland in Graphics to cut or chop.' :
        hold ? 'Hold '+action+' to chop the tree' :
        gamepad ? 'Walk toward the '+plants+' and press '+action : 'Press '+action+' to cut the '+plants,5500,'tool');
    }
    if (valleyStart==='jay' || valleyStart==='guan') {
      const jays=valleyStart==='jay';
      if (!wildlife && !trailBirds) toast('These birds need the full forest. You can still follow the trail to Llaviucu.',7000);
      else if (!preferences.wildlife || !world.vegetationEnabled)
        toast('Turn on Wildlife and Plants & woodland in Settings to see the birds.',7000);
      else if (!(jays?world.jayTree:world.guanSite)) toast('Check the native woodland or return after the trees regrow.',7000);
      else if (trailBirds) toast('Open Camera and choose 6× to see the '+(jays?'Turquoise Jays.':'Andean Guan.'),6000);
    }
    if(atStones && fishStart)startFishing(bankKey);
    if(atStones && wildStart)void openBackpack(true);
    if(atLlaviucu && (valleySite??params.get('site'))==='lake')void closeUps.open('below-llaviucu',{x:pilot.x,z:pilot.z,subject:params.get('view')});
    else if(atIllincocha && params.get('site')==='shallows')void closeUps.open('shallows');
    else if(closeStart)void closeUps.open(closeStart);
    if(fieldStart)inspectStop(site,plantVisit);
    function inspectStop(site,plantVisit){
      if(!site)void closeUps.open(plantVisit?'puya':'dragonfly');
      else if(!preferences.wildlife || !preferences.encounters || !world.vegetationEnabled)
        toast('Turn on wildlife, vegetation and encounters to see these visitors.',7000);
      else{
        const {x,y,z}=site.pose;
        fieldCamera.open(new THREE.Vector3(x,y,z),
          {...site.target,name:plantVisit?'Woolly Puya':'Reed bed'},plantVisit?{zoom:3}:reedFraming(site,camera.aspect));
      }
    }
    if(openAtlas)requestAnimationFrame(()=>fieldAtlas.open());
  }catch(error){
    console.error('Cajas explorer failed to start:',error);
    loadingScreen.close();
    const el=$('fatal-error');if(el){el.hidden=false;el.replaceChildren();
      const title=document.createElement('h2');title.textContent='The world could not start';
      const message=document.createElement('p');message.textContent=`Check that hardware acceleration and WebGL 2 are enabled, then reload. ${error.message}`;
      const reload=document.createElement('button');reload.textContent='Try again';reload.addEventListener('click',()=>location.reload());el.append(title,message,reload);
    }
  }
}
init();
