import * as THREE from '../vendor/three.module.js';
import { clamp, wrapAngle } from './motion.js';

const damp = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));

function surfaceAt(world, x, z) {
  return Math.max(world.sampleHeight(x, z), world.sampleWaterLevel?.(x, z) ?? -Infinity);
}

// Sweep from the body through to the camera. A small amount of lift clears
// shallow obstacles before shortening becomes necessary. The first hit wins.
function sweepTerrainBoom(anchor, end, world, clearance, maxLift) {
  const dx = end.x - anchor.x, dz = end.z - anchor.z;
  const length = Math.hypot(dx, dz);
  const steps = Math.max(8, Math.ceil(length / .35));
  const startClearance = clamp(anchor.y - surfaceAt(world, anchor.x, anchor.z) - .04, 0, clearance);
  const maxEndY = end.y + maxLift;
  let safe = 1;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    // A low perch need only clear the ground at the subject itself. Reach
    // the full clearance over the first few metres of the boom.
    const padding = startClearance + (clearance - startClearance) * Math.min(1, t * length / 2.5);
    const floor = surfaceAt(world, anchor.x + dx * t, anchor.z + dz * t) + padding;
    const requiredEndY = anchor.y + (floor - anchor.y) / t;
    if (requiredEndY > maxEndY) {
      safe = (i - 1) / steps;
      break;
    }
    end.y = Math.max(end.y, requiredEndY);
  }
  return safe;
}

export function createFollowCamera() {
  const anchor = new THREE.Vector3(), end = new THREE.Vector3();
  const pose = { position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 60 };
  let mode, heading = 0, pitch = 0, speed = 0, bank = 0, grade = 0;
  let boomFraction = 1, boomLift = 0;

  return (pilot, world, dt, { snap = false, walkDistance = 7, walkSpeed = 0, walkGround, aspect = 1.6, digLean = 0, steady = false, padSpace = 0 } = {}) => {
    const walking = pilot.mode === 'walk';
    const air=!walking && pilot.flight;
    const roll=air?.roll;
    snap ||= mode !== pilot.mode;
    mode = pilot.mode;
    const viewHeading=roll?.heading??pilot.heading;
    const viewPitch=roll ? roll.pitch+(roll.trim-roll.pitch)*Math.min(1,roll.seconds*3) : pilot.pitch;
    const yawError = wrapAngle(viewHeading - heading);
    const moving = walking ? walkSpeed : pilot.actualSpeed;
    heading = snap ? viewHeading : wrapAngle(heading + damp(0, yawError, walking ? 15 : 13, dt));
    pitch = snap ? viewPitch : damp(pitch, viewPitch, 12, dt);
    speed = snap ? moving : damp(speed, moving, 8, dt);
    bank = snap ? pilot.bank : damp(bank, pilot.bank, 10, dt);

    const forwardX = Math.sin(heading), forwardZ = -Math.cos(heading);
    const rightX = -forwardZ, rightZ = forwardX;
    const ground = walking && Number.isFinite(walkGround) ? walkGround : world.sampleHeight(pilot.x, pilot.z);
    const narrow = clamp((1.15 - aspect) * 8, 0, 5);
    let behind, rise, shoulder, ahead, focusHeight, focusSide, clearance, maxLift, minBoom;

    if (walking) {
      anchor.set(pilot.x, ground + 1.14, pilot.z);
      const pace = clamp(speed / 12, 0, 1);
      const tilt = clamp(.16 - pitch * .57, .035, .76);
      const distance = walkDistance * (1 + pace * .13);
      const nextGround = world.sampleHeight(pilot.x + forwardX * 3.2, pilot.z + forwardZ * 3.2);
      const slope = clamp((nextGround - ground) / 3.2, -.78, .78);
      grade = snap ? slope : damp(grade, slope, 9, dt);
      const turn = snap ? 0 : clamp(yawError * 2.2, -.6, .6);
      behind = Math.cos(tilt) * distance;
      rise = Math.sin(tilt) * distance + .64 + grade * .35;
      shoulder = Math.min(1.22, walkDistance * .15) - turn * .35;
      // At boot-inspection distance leave room below the hiker for
      // the preceding step and the bottom row of controls.
      const close=1-THREE.MathUtils.smoothstep(walkDistance,3.5,6.5);
      ahead = 1 + walkDistance * .22 + pace * 1.25 - .71*close;
      focusHeight = .02 - .29*close + grade * ahead * .55 + pitch * Math.min(1.42, walkDistance * .24);
      // Look past the hiker's shoulder during a scoop. Apply this before
      // the terrain sweep so a nearby bank can still shorten the boom.
      shoulder+=Math.min(1.28,distance*.19)*digLean;
      rise+=.35*digLean;
      focusHeight-=.27*digLean;
      focusSide = Math.min(.55, walkDistance * .09) + turn * .45;
      pose.fov = 59 + pace * 3 + narrow;
      clearance = .65;
      maxLift = 1.65;
      minBoom = 1.65;
    } else {
      anchor.set(pilot.x, pilot.y, pilot.z);
      const pace = clamp((speed - 12) / 100, 0, 1);
      const aboveSurface = pilot.y - Math.max(ground, world.sampleWaterLevel?.(pilot.x, pilot.z) ?? -Infinity);
      const nearGround = clamp((29 - aboveSurface) / 26, 0, 1);
      // Follow the axis of a roll with a short moving boom. The bird
      // traces the corkscrew within the frame, the horizon stays level.
      const drawBack=steady ? 0 : (roll?.tuck??0)*1.52+(air?.tuck??0)*.8;
      const distance = 4.5 + pace * 2.15 + Math.abs(bank) * .64 + nearGround * .45 +
        3.1 * clamp(1.08 - aspect, 0, 1)+drawBack+.52*padSpace;
      behind = Math.cos(pitch * .27) * distance;
      rise = Math.max(.85 + nearGround * .25, 1.94 + pace * .46 + nearGround * .24 - Math.sin(pitch * .30) * distance);
      shoulder = .13 - bank * .6 + nearGround * .22;
      ahead = 3.65 + pace * 2.3;
      focusHeight = .60 + Math.tan(pitch * .33) * ahead - nearGround * .58;
      // Short portrait phones put the two thumb pads directly under the
      // wings. Reserve space below the bird without changing its path.
      focusHeight-=padSpace*(ahead+behind)*.232;
      focusSide = steady ? 0 : clamp((air?.turnRate??0)*.72-bank*.35,-1.1,1.1);
      if(roll && !steady){
        shoulder-=roll.across*.24;
        rise-=Math.min(.98,roll.up*.17);
        focusHeight-=Math.min(.63,roll.up*.105);
      }
      pose.fov = 62 + (steady ? 0 : pace * 4 + drawBack*1.25) + narrow;
      clearance = .95;
      maxLift = 2.1;
      minBoom = 2.05;
    }

    end.set(
      clamp(anchor.x - forwardX * behind + rightX * shoulder, (world.centerX??0) - world.width / 2 + 20, (world.centerX??0) + world.width / 2 - 20),
      anchor.y + rise,
      clamp(anchor.z - forwardZ * behind + rightZ * shoulder, -world.depth / 2 + 20, world.depth / 2 - 20),
    );
    const safe = sweepTerrainBoom(anchor, end, world, clearance, maxLift);
    const lift = end.y - anchor.y - rise;
    // Respond immediately when obstructed, then ease back out as the way clears.
    boomFraction = snap ? safe : Math.min(safe, damp(boomFraction, safe, 6, dt));
    boomLift = snap ? lift : Math.max(lift, damp(boomLift, lift, 7, dt));
    pose.position.lerpVectors(anchor, end, boomFraction);
    const horizontal = Math.hypot(pose.position.x - anchor.x, pose.position.z - anchor.z);
    pose.position.y = anchor.y + rise * boomFraction + boomLift;
    if (pose.position.distanceToSquared(anchor) < minBoom ** 2) {
      pose.position.y = anchor.y + Math.sqrt(minBoom ** 2 - horizontal ** 2);
    }

    // Pull the aim back toward the character if the boom has been forced in.
    const room = clamp((horizontal - minBoom) / (minBoom * 1.15), 0, 1);
    const framing = .15 + .85 * room;
    pose.target.set(
      anchor.x + (forwardX * ahead + rightX * focusSide) * framing,
      anchor.y + focusHeight * framing,
      anchor.z + (forwardZ * ahead + rightZ * focusSide) * framing,
    );
    return pose;
  };
}

// Find the smallest vertical arc that clears the heightfield along the
// transition. If a cliff needs a large detour, let the new view cut in.
function perspectiveLift(position, offset, world, clearance) {
  const length = Math.hypot(offset.x, offset.z);
  const steps = Math.max(6, Math.ceil(length / .4));
  let lift = 0;
  for (let step = 1; step < steps; step++) {
    const t = step / steps;
    const floor = surfaceAt(world, position.x + offset.x * t, position.z + offset.z * t) + clearance;
    const y = position.y + offset.y * t;
    lift = Math.max(lift, (floor - y) / (4 * t * (1 - t)));
  }
  return lift;
}

/**
 * Blend between perspectives at the same location. Call start before a local
 * perspective change and apply after each ordinary camera update, first with
 * dt=0 and then once per animation frame. Reset for travel and camera ownership
 * changes (orbit, sky, wildlife watch, field camera). Apply returns true only
 * while the active blend needs the current player avatar hidden.
 */
export function createPerspectiveBlend({ duration = .44 } = {}) {
  const fromPosition = new THREE.Vector3(), offset = new THREE.Vector3();
  const lastPilot = new THREE.Vector3(), currentPilot = new THREE.Vector3();
  const fromRotation = new THREE.Euler(0, 0, 0, 'YXZ');
  const goalRotation = new THREE.Euler(0, 0, 0, 'YXZ');
  const turn = new THREE.Vector3();
  let oldFov, fovDifference, elapsed, lastSpeed, active = false, starting = false;

  function start(camera, pilot) {
    fromPosition.copy(camera.position);
    fromRotation.setFromQuaternion(camera.quaternion, 'YXZ');
    oldFov = camera.fov;
    lastPilot.set(pilot.x, pilot.y, pilot.z);
    lastSpeed = pilot.actualSpeed ?? 0;
    elapsed = 0;
    active = starting = true;
  }

  function reset() {
    active = starting = false;
  }

  function apply(camera, dt, world, pilot, reducedMotion = false) {
    if (!active) return false;
    elapsed += Math.max(0, dt);
    currentPilot.set(pilot.x, pilot.y, pilot.z);
    const speed = pilot.actualSpeed ?? 0;
    const travelBudget = 9 + Math.max(lastSpeed, speed) * Math.min(Math.max(dt, 0), .12);
    const moved = Math.hypot(currentPilot.x - lastPilot.x, currentPilot.z - lastPilot.z);
    if (reducedMotion || elapsed >= duration || moved > travelBudget || Math.abs(currentPilot.y - lastPilot.y) > travelBudget + 18) {
      reset();
      return false;
    }

    goalRotation.setFromQuaternion(camera.quaternion, 'YXZ');
    if (starting) {
      offset.subVectors(fromPosition, camera.position);
      turn.set(
        fromRotation.x - goalRotation.x,
        wrapAngle(fromRotation.y - goalRotation.y),
        wrapAngle(fromRotation.z - goalRotation.z),
      );
      if (offset.lengthSq() > 36 ** 2 || Math.abs(turn.y) > 1.75 || Math.abs(turn.x) > 1.35) {
        reset();
        return false;
      }
      fovDifference = oldFov - camera.fov;
      starting = false;
    }

    const t = elapsed / duration;
    const eased = t * t * (3 - 2 * t);
    const remaining = 1 - eased;
    const clearance = .40;
    const lift = perspectiveLift(camera.position, offset, world, clearance);
    if (lift > 1.55) {
      reset();
      return false;
    }
    lastPilot.copy(currentPilot);
    lastSpeed = speed;

    // Blend only the outgoing offset. The destination still receives this
    // frame's movement, steer, look and any other normal camera adjustments.
    camera.position.addScaledVector(offset, remaining);
    const floor = surfaceAt(world, camera.position.x, camera.position.z) + clearance;
    camera.position.y = Math.max(camera.position.y + lift * 4 * eased * remaining, floor);
    camera.rotation.set(
      clamp(goalRotation.x + turn.x * remaining, -Math.PI / 2, Math.PI / 2),
      goalRotation.y + turn.y * remaining,
      goalRotation.z + turn.z * remaining,
      'YXZ',
    );
    camera.fov += fovDifference * remaining;
    camera.updateProjectionMatrix();

    const walking = pilot.mode === 'walk';
    const bodyHeight = walking
      ? camera.position.y - world.sampleHeight(pilot.x, pilot.z)
      : Math.abs(camera.position.y - pilot.y);
    const bodyDistance = Math.hypot(camera.position.x - pilot.x, camera.position.z - pilot.z);
    return bodyDistance < (walking ? 1.25 : 1.85) && bodyHeight < (walking ? 2.34 : 1.35);
  }

  return { start, reset, apply, get active() { return active; } };
}
