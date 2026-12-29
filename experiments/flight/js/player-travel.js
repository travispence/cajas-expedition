import { createCondorHandoff, GLIDE_APPROACH_HEIGHT } from './condor-handoff.js';
import { CONDOR_PERCH_OFFSET } from './characters.js';
import { FLIGHT_CLEARANCE, resetFlightDynamics } from './flight-dynamics.js';

const advice = {
  'approach-site': 'Approach the lookout and try the landing again.',
  'descend': 'Fly closer to the ground before landing.',
  'edge': 'Turn back toward the park before changing travel mode.',
  'no-site': 'Try landing on a wider dry bank or meadow.',
  'path-blocked': 'The wings need a clear path. Turn toward open ground and try again.',
  'rough-ground': 'Move to a gentler patch of ground for takeoff.',
  'wet-ground': 'Choose a dry bank for takeoff.',
  'terrain-changed': 'The approach is obstructed. Flight is paused.',
};

const actions = {
  unfold: 'takeoff', launch: 'takeoff', guide: 'descent', approach: 'landing',
  flare: 'landing', settle: 'handoff', recover: 'recovery',
};

// The terrain planner owns position. This adapter owns the player's action,
// pause and interrupt rules and the two optional guided journey callbacks.
export function createPlayerTravel({ pilot, world, notice, releaseInputs, changed }) {
  const handoff = createCondorHandoff({
    flightClearance: FLIGHT_CLEARANCE, perchOffset: CONDOR_PERCH_OFFSET, resetFlightDynamics,
  });
  const foldTime = .58;
  let paused = false;
  let fold = 0;
  let walkAfterLanding = false;
  let onFoot = null;
  let onAir = null;

  function reset() {
    handoff.reset();
    paused = false;
    fold = 0;
    walkAfterLanding = false;
    onFoot = onAir = null;
  }
  function request(kind, { target, landed, launched, walkOnLanding = false, allowGlide=false } = {}) {
    let result;
    if (kind === 'launch') result = handoff.startLaunch(pilot, world);
    else if (kind === 'walk') result = handoff.startWalk(pilot, world);
    else if (target) result = handoff.startGuidedLanding(pilot, world, { site: target });
    else result = handoff.startLanding(pilot, world, {allowGlide});
    if (!result.ok) {
      if(result.reason==='descend' && allowGlide)notice('Descend below '+GLIDE_APPROACH_HEIGHT+' m of clearance and face a dry bank.');
      else if (result.reason !== 'busy') notice(advice[result.reason] ?? 'Choose open, dry ground and try again.');
      return false;
    }
    paused = false;
    fold = 0;
    walkAfterLanding = kind === 'land' && (walkOnLanding || !!landed);
    onFoot = landed ?? null;
    onAir = launched ?? null;
    releaseInputs();
    changed();
    return true;
  }
  function pause(value = true) {
    if (!handoff.phase || handoff.phase === 'perched') return false;
    paused = value;
    releaseInputs();
    changed();
    return true;
  }
  function cancel() {
    if (!handoff.cancel(pilot, world).ok) return false;
    paused = false;
    fold = 0;
    walkAfterLanding = false;
    onFoot = onAir = null;
    releaseInputs();
    changed();
    return true;
  }
  function step(dt) {
    const before = handoff.phase;
    if (!before) return false;
    if (paused) { pilot.actualSpeed = 0; return true; }
    const { event, reason } = handoff.update(pilot, world, dt);
    if (before === 'perched' && fold > 0) {
      fold = Math.max(0, fold - dt);
      if (fold === 0 && walkAfterLanding) {
        walkAfterLanding = false;
        const result = handoff.startWalk(pilot, world);
        if (!result.ok) notice(advice[result.reason] ?? 'Stay perched or try another landing site.');
      }
    }
    if (event === 'perched') {
      fold = foldTime;
    } else if (event === 'walking' || event === 'airborne') {
      const callback = event === 'walking' ? onFoot : onAir;
      walkAfterLanding = false;
      onFoot = onAir = null;
      callback?.();
    } else if (event === 'rejected' || event === 'cancelled') {
      walkAfterLanding = false;
      onFoot = onAir = null;
      if (reason) notice(advice[reason] ?? 'The approach ended. Choose a new direction.');
    }
    if (before !== handoff.phase || event) changed();
    return true;
  }

  return {
    request, pause, cancel, step, reset,
    get phase() { return handoff.phase; },
    get paused() { return paused; },
    get actionLabel() { return actions[handoff.phase]; },
    get pose() { return fold > 0 && handoff.phase === 'perched' ? 'touchdown' : handoff.phase; },
    get progress() { return fold > 0 && handoff.phase === 'perched' ? 1 - fold / foldTime : handoff.progress; },
    get site() { return handoff.site; },
  };
}
