import * as THREE from '../../../vendor/three.module.js';
import { applyStand, tiltBody } from '../../../vendor/procedural-animals/src/species/spectacled-bear/behaviour.js';
import { createFeedingDebris } from './debris.js';

/** Authored demonstration timings, in seconds; these are not biological measurements. */
export const FEEDING_PHASES = Object.freeze([
  { time: 0, id: 'approach', label: 'Approach' },
  { time: 3.2, id: 'inspect', label: 'Investigate' },
  { time: 4.8, id: 'grasp', label: 'Rise and grip' },
  { time: 7.2, id: 'bend', label: 'Bend and pull' },
  { time: 8.85, id: 'break', label: 'Break the stem' },
  { time: 9.2, id: 'lift', label: 'Turn the flower tip toward the mouth' },
  { time: 10.4, id: 'sit', label: 'Settle on the haunches' },
  { time: 12.2, id: 'eat', label: 'Eat from the flower tip downward' },
  { time: 20.4, id: 'finish', label: 'Finish beside the remaining plant' },
]);
export const FEEDING_DURATION = 22;

const UP = new THREE.Vector3(0, 1, 0);
const clamp01 = (n) => Math.max(0, Math.min(1, n));
const ease = (a, b, t) => {
  const u = clamp01((t - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const mix = (a, b, w) => a + (b - a) * w;
const apply = (p, key, value, w) => { p[key] = mix(p[key], value, w); };
const STEP = 1 / 60;
const SNAP = 8.85;

/**
 * Drive one existing procedural Animal and one createPuya() result.
 * The animal's object must retain its identity transform (the upstream API's
 * contract). The plant may be translated/rotated, but use its height option for
 * scale. All targets are world-space metres.
 *
 * Call controller.update(dt), NOT animal.update(dt), while this owns the animal.
 * Playback stops at a depleted plant; regeneration requires reset()/seek().
 * seek() recreates the cheap motion engine and replays fixed steps; it never
 * rebuilds the animal mesh. Thus backward scrubbing also restores the plant.
 */
export function createFeedingController(bear, puya, options = {}) {
  if (!bear?.motion?.cfg || !puya?.top || typeof puya.getGripPoints !== 'function') {
    throw new TypeError('Expected a procedural Animal and a createPuya() plant.');
  }
  const originalSpecies = bear.species;
  const originalHooks = bear.motion.hooks;
  const originalIdleVariants = bear.motion.idleVariants;
  const originalFootTarget = bear.motion.footTarget;
  const Motion = bear.motion.constructor;
  const heading = options.heading ?? 0;
  const forward = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
  const side = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
  const headingQ = new THREE.Quaternion().setFromAxisAngle(UP, heading);
  const scale = bear.motion.cfg.s;
  const approachDistance = options.approachDistance ?? 1.65;
  const rootDistance = options.rootDistance ?? 0.58 * scale;
  // The quadruped's muzzle projects well ahead of its root. Stop outside the
  // leaf crown first, then take two short, visible hind steps while rising.
  const approachClearance = .52 * scale;
  const stanceAdvance = .34 * scale;
  const worldCut = new THREE.Vector3();
  const plantBase = new THREE.Vector3();
  const finalPosition = new THREE.Vector3();
  const startPosition = new THREE.Vector3();
  const rootPosition = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const leftGrip = new THREE.Vector3(), rightGrip = new THREE.Vector3();
  const gripMiddle = new THREE.Vector3(), stemAxis = new THREE.Vector3(), gripSide = new THREE.Vector3();
  const hindTarget = new THREE.Vector3(), flatDirection = new THREE.Vector3(), flatNormal = new THREE.Vector3();
  const mouth = new THREE.Vector3(), bite = new THREE.Vector3();
  const breakGrip = new THREE.Vector3(), carryGrip = new THREE.Vector3();
  const localGrip = new THREE.Vector3(), topPosition = new THREE.Vector3();
  const breakQuaternion = new THREE.Quaternion();
  const heldQuaternion = new THREE.Quaternion(), localQuaternion = new THREE.Quaternion();
  const topQuaternion = new THREE.Quaternion();
  const rootQuaternion = new THREE.Quaternion(), bendQuaternion = new THREE.Quaternion();
  const bendAxis = new THREE.Vector3(), twistAxis = new THREE.Vector3();
  const localInverse = new THREE.Matrix4(), desiredMatrix = new THREE.Matrix4();
  const unitScale = new THREE.Vector3(1, 1, 1);
  const euler = new THREE.Euler();
  // Original stem +Y points into the mouth: its flower tip is eaten first,
  // while the remaining basal stem extends outward and slightly downward.
  const foodDirection = new THREE.Vector3(.80, .30, -.57).normalize();
  const foodQuaternion = new THREE.Quaternion().setFromUnitVectors(UP, foodDirection);
  const debris = createFeedingDebris({
    parent: puya.root.parent ?? bear.object.parent ?? puya.root,
    ground: bear.ground, scale,
  });
  const hindPlants = [new THREE.Vector3(), new THREE.Vector3()];
  let stanceCaptured = false;
  let time = 0, tick = 0, sampleTime = 0, disposed = false, broken = false;
  let playing = options.playing ?? true;
  let currentPhase = FEEDING_PHASES[0];
  let gripWeight = 0, consumed = 0;
  const state = {
    phase: 'approach', label: 'Approach', progress: 0, consumed: 0,
    broken: false, finished: false, pawIKError: 0, mouthError: 0,
  };

  const species = {
    ...originalSpecies,
    motion: {
      ...originalSpecies.motion,
      hooks: { ...originalHooks, update: poseFeeding },
    },
  };

  function getMouth(engine, out) {
    return out.copy(engine.cfg.mouthLocal).applyQuaternion(engine.headPose.quaternion).add(engine.headPose.position);
  }

  function setTopWorld(position, quaternion) {
    desiredMatrix.compose(position, quaternion, unitScale);
    if (puya.top.parent) {
      puya.top.parent.updateWorldMatrix(true, false);
      localInverse.copy(puya.top.parent.matrixWorld).invert();
      desiredMatrix.premultiply(localInverse);
    }
    desiredMatrix.decompose(puya.top.position, puya.top.quaternion, puya.top.scale);
    puya.top.updateWorldMatrix(false, true);
  }

  function biteProgress(t) {
    // Six visible bites separated by chewing pauses. Geometry is clipped from
    // the original flower tip downward, advancing the next section to the mouth.
    let amount = 0;
    for (let i = 0; i < 6; i++) amount += ease(12.7 + i * 1.35, 13.05 + i * 1.35, t) / 6;
    return amount > 1 - 1e-8 ? 1 : clamp01(amount);
  }

  function bendPlant(angle, twist) {
    puya.setBend(angle, twist);
    // Bend toward this bear even when a host rotated the plant or changed the
    // approach heading. The hinge itself remains at the source cut point.
    puya.root.getWorldQuaternion(rootQuaternion).invert();
    bendAxis.copy(side).applyQuaternion(rootQuaternion);
    twistAxis.copy(UP).applyQuaternion(rootQuaternion);
    puya.top.quaternion.setFromAxisAngle(bendAxis, angle)
      .multiply(bendQuaternion.setFromAxisAngle(twistAxis, twist));
  }

  function preparePlant(t) {
    // The shoulders begin loading the stem before it yields. Higher contact
    // on the stalk gives the hands a visible pulling arc about the fracture.
    const bend = ease(7.35, SNAP, t);
    puya.setGripOffset?.(mix(.25 * scale, .10, ease(9.0, 10.5, t)));
    puya.setFeedingGrip?.(ease(9.0, 10.5, t));
    if (!broken && t < SNAP) {
      const effort = Math.sin(t * 8.8) * 0.012 * bend * (1 - ease(8.55, SNAP, t));
      bendPlant(-0.64 * bend + effort, 0.035 * Math.sin(t * 3.4) * bend);
      consumed = 0;
      return;
    }
    if (!broken) {
      // Fix the fracture pose at its exact time, independent of frame length.
      bendPlant(-0.64, 0.035 * Math.sin(SNAP * 3.4));
      puya.top.updateWorldMatrix(true, true);
      puya.getGripPoints(leftGrip, rightGrip);
      breakGrip.copy(leftGrip).add(rightGrip).multiplyScalar(.5);
      puya.top.getWorldQuaternion(breakQuaternion);
      puya.detach();
      broken = true;
    }
    consumed = biteProgress(t);
    puya.setConsumed(consumed);
    placeHeldTop(t);
  }

  function placeHeldTop(t) {
    if (!broken) return;
    const e = bear.motion;
    getMouth(e, mouth);
    const lift = ease(SNAP, 10.5, t);
    const feeding = ease(11.8, 12.4, t) * (1 - ease(19.8, 20.4, t));
    const chew = Math.sin(t * Math.PI * 3.1);
    // Rotate the flower tip into the mouth around the supported hand section.
    // Carrying by the grasp midpoint keeps the piece with the arms throughout
    // the turn; interpolating only its tip would swing the base through them.
    localQuaternion.copy(foodQuaternion).multiply(bendQuaternion.setFromEuler(euler.set(0.018 * chew * feeding, 0.022 * Math.sin(t * 1.1), 0)));
    heldQuaternion.copy(headingQ).multiply(localQuaternion);
    topQuaternion.copy(breakQuaternion).slerp(heldQuaternion, lift);
    localGrip.copy(puya.gripLocalLeft).add(puya.gripLocalRight).multiplyScalar(.5);
    carryGrip.copy(localGrip).sub(puya.biteLocal).applyQuaternion(topQuaternion).add(mouth);
    carryGrip.lerp(breakGrip, 1 - lift);
    // Lift the supported section clear of the rooted stump while turning it.
    carryGrip.y += 0.075 * Math.sin(Math.PI * lift);
    // When the fibres give way, the held piece comes back with the recoiling
    // arms immediately; it must not leave their grip anchored at the stump.
    const withdraw = ease(SNAP, 9.1, t) * (1 - ease(9.1, 10.5, t));
    carryGrip.addScaledVector(forward, -.08 * scale * withdraw);
    carryGrip.y += .06 * scale * withdraw;
    topPosition.copy(localGrip).applyQuaternion(topQuaternion).multiplyScalar(-1).add(carryGrip);
    setTopWorld(topPosition, topQuaternion);
  }

  function setGripTargets(P, weight) {
    puya.getGripPoints(leftGrip, rightGrip);
    // Grip opposite sides of the same stem cross-section in the bear's left /
    // right frame. The plant can have any root yaw; fixed asset-local ±X
    // sockets would cross the bear's arms for a ninety-degree approach.
    const radius = leftGrip.distanceTo(rightGrip) * .5;
    gripMiddle.copy(leftGrip).add(rightGrip).multiplyScalar(.5);
    puya.top.getWorldQuaternion(rootQuaternion);
    stemAxis.copy(UP).applyQuaternion(rootQuaternion);
    gripSide.copy(side).addScaledVector(stemAxis, -side.dot(stemAxis));
    if (gripSide.lengthSq() < 1e-8) gripSide.set(1, 0, 0).applyQuaternion(rootQuaternion);
    gripSide.normalize();
    leftGrip.copy(gripMiddle).addScaledVector(gripSide, radius);
    rightGrip.copy(gripMiddle).addScaledVector(gripSide, -radius);
    for (let i = 0; i < 2; i++) {
      const leg = P.legs[i], target = i === 0 ? leftGrip : rightGrip;
      leg.target.lerp(target, weight);
      leg.reach = mix(leg.reach, 1, weight);
    }
  }

  function groundedHindTarget(leg) {
    const ft = originalFootTarget.call(this, leg);
    if (leg.def.front) return ft;
    const weight = ease(4.8, 6.4, sampleTime);
    if (weight <= 0) return ft;
    const sitting = ease(10.4, 12.2, sampleTime);
    const L = leg.def;
    // The generic bear sit action aims its heels from the unpitched root.
    // With the torso folded upright this exceeds the actual hip's leg reach.
    // Seat the feet from the solved hip instead, widening them only slightly.
    hindTarget.copy(this.fr.hipC).addScaledVector(side, L.cx * L.s * 1.4)
      .addScaledVector(forward, .50 * this.cfg.s);
    hindTarget.lerp(leg.plant, 1 - sitting);
    const stepIndex = this.legs.indexOf(leg) - 2;
    const step = stanceStep(stepIndex, sampleTime);
    hindTarget.y = this.terrainH(hindTarget.x, hindTarget.z) + .065 * scale * Math.sin(Math.PI * step);
    ft.c.lerp(hindTarget, weight);
    this.terrainN(ft.c.x, ft.c.z, flatNormal);
    flatDirection.copy(forward).applyAxisAngle(flatNormal, L.s * .07);
    ft.n.lerp(flatNormal, weight).normalize();
    ft.fwd.lerp(flatDirection, weight).normalize();
    // A bipedal bear rests its complete plantigrade sole on the ground. The
    // locomotion frame otherwise retains the last walking stance's heel roll.
    ft.beta *= 1 - weight;
    flatDirection.copy(ft.fwd).multiplyScalar(Math.cos(L.mtTilt))
      .addScaledVector(ft.n, -Math.sin(L.mtTilt));
    ft.dir.lerp(flatDirection, weight).normalize();
    ft.dirW = mix(ft.dirW, 1, weight);
    ft.free *= 1 - weight;
    if (weight >= 1) {
      leg.toeS.reset(0);
      leg.betaAdd = 0;
      leg.sinkS.reset(0);
      leg.sinkLift = 0;
    }
    leg.contact.copy(ft.c);
    return ft;
  }

  function stanceStep(index, t) {
    return ease(index === 0 ? 6.1 : 6.6, index === 0 ? 6.5 : 7.05, t);
  }

  function placeHindStance(e, t) {
    if (t < 4.8) return;
    if (!stanceCaptured) {
      e.legs.slice(2).forEach((leg, i) => hindPlants[i].copy(leg.plant));
      stanceCaptured = true;
    }
    e.legs.slice(2).forEach((leg, i) => {
      leg.plant.copy(hindPlants[i]).addScaledVector(forward, stanceAdvance * stanceStep(i, t));
      leg.plant.y = e.terrainH(leg.plant.x, leg.plant.z);
    });
  }

  function poseFeeding(P, dt, layer) {
    const e = layer.engine, t = sampleTime;
    // Keep the source walk's heavy sway while approaching. Automatic random
    // sniff/stand/dig actions cannot interrupt this authored interaction.
    e.idleVariants = false;
    if (t < 3.2) {
      originalHooks.update?.(P, dt, layer);
      return;
    }
    const stop = ease(3.05, 3.7, t);
    apply(P, 'gaitW', 0, stop);
    apply(P, 'legGait', 0, stop);
    apply(P, 'holdFeet', 1, stop);
    apply(P, 'lookW', 0, stop);
    apply(P, 'earTwitch', 0.3, stop);
    apply(P, 'bodyOmega', 1.7, stop);
    apply(P, 'headOmega', 1.8, stop);
    const sniff = ease(3.25, 3.6, t) * (1 - ease(4.3, 4.8, t));
    apply(P, 'headPitch', 0.47 + 0.035 * Math.sin(t * 9), sniff);
    apply(P, 'headYaw', 0.12 * Math.sin(t * 2.6), sniff);
    apply(P, 'headRaise', -0.045 / e.cfg.unit, sniff);
    apply(P, 'breathRate', 2.4, sniff);
    const rise = ease(4.8, 6.9, t);
    const sitting = ease(10.4, 12.2, t);
    placeHindStance(e, t);
    applyStand(P, rise, e);
    const upright = ease(4.8, 5.25, t);
    const torsoRise = ease(4.95, 6.35, t);
    const pull = ease(7.15, 8.78, t);
    const recoil = ease(SNAP, 9.02, t) * (1 - ease(9.02, 9.6, t));
    if (upright > 0) {
      const zPl = .5 * (e.worldToBody(e.legs[2].plant, leftGrip).z + e.worldToBody(e.legs[3].plant, rightGrip).z);
      // Reach into the plant with flexed arms, then rock the chest back over
      // the planted heels. This carries the shoulders ~20 cm through the pull.
      const pitch = mix(.78, 1.12, pull) * torsoRise + .045 * recoil;
      const hipZ = zPl - (.10 + .055 * pull + .015 * recoil) * scale;
      tiltBody(P, upright, e, pitch, -(.025 * torsoRise + .055 * pull + .015 * recoil) * scale, hipZ);
      apply(P, 'bodyOmega', 2.0, upright);
    }
    if (sitting > 0) {
      // The source sit action starts from all fours. Blend directly from the
      // upright pose to its final seat so the torso never folds down mid-sit.
      const restH = e.cfg.pelvis.hh - (e.cfg.pelvis.y - e.cfg.yH);
      const seatDrop = -(e.cfg.yH - restH) + .08 * scale * Math.sin(.95);
      tiltBody(P, sitting, e, .95, seatDrop, e.cfg.zH - .06 * scale);
      apply(P, 'groundW', 1, sitting);
      for (let i = 2; i < 4; i++) P.legs[i].reach = mix(P.legs[i].reach, 1, sitting);
    }
    // Let the stepping stance close the distance before committing the hands,
    // avoiding a fully extended arm while the second hind foot is still up.
    const hold = ease(5.8, 7.1, t);
    const release = ease(19.95, 21.1, t);
    gripWeight = hold * (1 - release);
    if (gripWeight > 0) setGripTargets(P, gripWeight);
    // Before the bite the head follows the grip; once seated it has a small
    // nod and jaw cycle. Keep the gaze stable so the mouth/plant constraint is
    // not fighting a random look target.
    const chewW = ease(11.8, 12.5, t) * (1 - ease(19.9, 20.7, t));
    const chew = 0.5 + 0.5 * Math.sin(t * Math.PI * 3.1);
    apply(P, 'headPitch', 0.35 + 0.035 * Math.sin(t * Math.PI * 3.1) * chewW, rise);
    apply(P, 'headYaw', 0.025 * Math.sin(t * 1.3) * chewW, rise);
    apply(P, 'jaw', 0.04 + 0.14 * chew, chewW);
    apply(P, 'jawOmega', 20, chewW);
    apply(P, 'breathRate', 0.8, rise);
    apply(P, 'tailIdle', 0.2, rise);
    apply(P, 'earFlat', -0.08, rise);
    const effort = pull * (1 - ease(SNAP, 9.6, t));
    P.headPitch += .07 * effort;
    P.roll += .018 * Math.sin(t * 8) * effort;
    if (sitting >= 1 && release > 0) {
      // Restore the source sitting action's paws in the lap at the end.
      for (let i = 0; i < 2; i++) {
        const Ld = e.legs[i].def;
        const p = e.bodyToWorld(Ld.cx * Ld.s * .7, 0, e.cfg.zH + Ld.len * .55, e.heading, e.pos, leftGrip);
        p.y = e.terrainH(p.x, p.z) + .28 * e.cfg.s;
        P.legs[i].target.lerp(p, release);
        P.legs[i].reach = 1;
      }
    }
  }

  function simulateStep() {
    const previousT = sampleTime;
    sampleTime = (++tick) * STEP;
    const t = sampleTime;
    const path = ease(0, 3.2, t);
    rootPosition.copy(startPosition).lerp(finalPosition, path);
    rootPosition.addScaledVector(forward, stanceAdvance * .5 * (stanceStep(0, t) + stanceStep(1, t)));
    rootPosition.y = bear.ground(rootPosition.x, rootPosition.z);
    // Derivative of the smoothstep trajectory, in metres per second.
    const u = clamp01(t / 3.2);
    velocity.copy(forward).multiplyScalar(approachDistance * 6 * u * (1 - u) / 3.2);
    if (t >= 3.2) velocity.set(0, 0, 0);
    bear.follow(rootPosition, velocity, { heading });
    preparePlant(t);
    bear.motion.update(STEP);
    if (broken && gripWeight > .999) {
      // The mouth position becomes authoritative after the head solve. Re-seat
      // the food there and solve the two arms against those final grip points.
      // This avoids both a one-frame floating gap and attaching a plant to a
      // guessed position in front of the face.
      placeHeldTop(t);
      setGripTargets(bear.motion.P, 1);
      for (let i = 0; i < 2; i++) bear.motion.solveLeg(bear.motion.legs[i], 1e-4);
      bear.motion.publish();
    }
    // Emit after solving the head so scraps leave the visible bite location.
    // Fixed bite IDs and fixed-step replay make backward seeking reproducible.
    for (let i = 0; i < 6; i++) {
      const biteTime = 12.86 + i * 1.35;
      if (previousT < biteTime && t >= biteTime) {
        getMouth(bear.motion, mouth);
        debris.emitBite({ index: i, time: biteTime, position: mouth, forward });
      }
    }
    debris.update(t);
    if (!disposed && options.onEvent && previousT < SNAP && t >= SNAP && !suppressEvents) options.onEvent({ type: 'break', time: SNAP });
  }

  function renderFrame(dt) {
    bear.time = sampleTime;
    bear.render.update({ dt, time: sampleTime, motion: bear.motion });
    // These are part of Animal.update's public attachments; update them even
    // when a seek skipped intermediate render work.
    for (const a of bear._attachDefs || []) {
      const b = bear.render.skeleton.byName[a.bone];
      if (!b) continue;
      a.o.matrix.multiplyMatrices(b.matrixWorld, a.local);
      a.o.matrixWorld.multiplyMatrices(bear.object.matrixWorld, a.o.matrix);
      a.o.matrixWorldNeedsUpdate = false;
    }
    currentPhase = FEEDING_PHASES[0];
    for (const phase of FEEDING_PHASES) if (time >= phase.time) currentPhase = phase;
    Object.assign(state, {
      phase: currentPhase.id, label: currentPhase.label,
      progress: time / FEEDING_DURATION, consumed, broken,
      finished: time >= FEEDING_DURATION,
    });
    const e = bear.motion;
    state.pawIKError = gripWeight > .999 ? Math.max(...[0, 1].map((i) => e.legs[i].jp[2].distanceTo(e.debug.targets[i * 2 + 1]))) : 0;
    state.mouthError = broken && time >= 10.5 && consumed < 1
      ? puya.getBitePoint(bite).distanceTo(getMouth(e, mouth)) : 0;
  }

  let suppressEvents = false;
  function restart() {
    puya.reset();
    debris.reset();
    puya.root.updateWorldMatrix(true, true);
    puya.getBreakPoint(worldCut);
    puya.root.getWorldPosition(plantBase);
    finalPosition.copy(worldCut).addScaledVector(forward, -rootDistance - approachClearance);
    finalPosition.y = bear.ground(finalPosition.x, finalPosition.z);
    startPosition.copy(finalPosition).addScaledVector(forward, -approachDistance);
    startPosition.y = bear.ground(startPosition.x, startPosition.z);
    bear.motion.dispose?.();
    bear.motion = new Motion({
      species, data: bear.data, skeleton: bear.render.skeleton,
      ground: bear.ground, water: bear.water, position: startPosition, heading,
      emit: (type, payload) => bear._emit(type, payload),
    });
    bear.motion.idleVariants = false;
    bear.motion.footTarget = groundedHindTarget;
    bear.motion.setLod?.(0);
    time = tick = sampleTime = 0;
    broken = false; consumed = 0; gripWeight = 0; stanceCaptured = false;
    bear.follow(startPosition, velocity.set(0, 0, 0), { heading });
    bear.motion.update(1e-4);
    renderFrame(0);
  }

  const controller = {
    duration: FEEDING_DURATION,
    phases: FEEDING_PHASES,
    state, debris,
    get time() { return time; },
    get playing() { return playing; },
    setPlaying(value) { playing = !disposed && time < FEEDING_DURATION && Boolean(value); return controller; },
    update(dt) {
      if (disposed || !playing || !Number.isFinite(dt) || dt <= 0) return controller;
      time = Math.min(FEEDING_DURATION, time + Math.min(dt, .5));
      const targetTick = Math.floor((time + 1e-8) / STEP);
      while (tick < targetTick) simulateStep();
      renderFrame(dt);
      if (time >= FEEDING_DURATION) {
        playing = false;
        options.onEvent?.({ type: 'complete', time });
      }
      return controller;
    },
    seek(seconds) {
      if (disposed) return controller;
      const target = Math.max(0, Math.min(FEEDING_DURATION, Number(seconds) || 0));
      suppressEvents = true;
      restart();
      const targetTick = Math.floor((target + 1e-8) / STEP);
      while (tick < targetTick) simulateStep();
      time = target;
      renderFrame(0);
      suppressEvents = false;
      return controller;
    },
    reset() { if (!disposed) restart(); return controller; },
    dispose({ keepDebris = false } = {}) {
      if (disposed) return;
      disposed = true;
      playing = false;
      if (!keepDebris) debris.dispose();
      if (!broken) puya.reset();
      // Cancelling mid-meal releases the remaining section onto the ground;
      // it must not remain suspended after ordinary movement resumes.
      if (broken && consumed < 1 && puya.top.visible) {
        puya.top.getWorldPosition(topPosition);
        topQuaternion.copy(headingQ).multiply(localQuaternion.setFromEuler(euler.set(Math.PI / 2, 0, 0)));
        setTopWorld(topPosition, topQuaternion);
        const bounds = new THREE.Box3().setFromObject(puya.top);
        const centre = bounds.getCenter(new THREE.Vector3());
        puya.root.getWorldPosition(plantBase);
        plantBase.addScaledVector(side, -.4 * scale).addScaledVector(forward, .15 * scale);
        topPosition.x += plantBase.x - centre.x;
        topPosition.z += plantBase.z - centre.z;
        topPosition.y += bear.ground(plantBase.x, plantBase.z) - bounds.min.y + .006;
        setTopWorld(topPosition, topQuaternion);
      }
      // Return ordinary control to the animal; the depleted plant is retained.
      bear.motion.hooks = originalHooks;
      bear.motion.actionsLayer.hooks = originalHooks;
      bear.motion.footTarget = originalFootTarget;
      bear.motion.idleVariants = originalIdleVariants;
      bear.stop();
    },
    diagnostics() {
      return {
        time, phase: state.phase, broken, consumed,
        pawIKError: state.pawIKError, mouthError: state.mouthError,
        plantHeight: puya.height, rootDistance, approachClearance, stanceAdvance,
        position: bear.position.toArray(),
        debris: debris.diagnostics(),
      };
    },
  };
  restart();
  return controller;
}
