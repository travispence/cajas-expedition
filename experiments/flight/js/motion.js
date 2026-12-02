/** World coordinates are metres: +X east, -Z north, Y = metres ASL - 3000. */
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const wrapAngle = angle => ((angle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

export const HIKER_PACE = Object.freeze({ min: 1, max: 12, initial: 2, walk: 1.65, run: 4.125 });

const WALK_STEP = 1 / 120;
const WALK_PROBE = .85;
const WALK_EYE_HEIGHT = 1.85;

export function createPilot() {
  return {x: 0, y: 1400, z: 0, heading: 0, pitch: -.12, bank: 0,
    speed: 24, walkPace: HIKER_PACE.initial, actualSpeed: 0, mode: 'flight', cruising: false, distance: 0,
    edge: false, protected: false, walkingBlocked: false, walkVelocityX: 0, walkVelocityZ: 0};
}

export function resetWalkMotion(p) {
  p.walkVelocityX = p.walkVelocityZ = 0;
  p.walkingBlocked = false;
}

function walkSlopeFactor(p, world, dirX, dirZ) {
  const ahead = world.sampleHeight(p.x + dirX * WALK_PROBE, p.z + dirZ * WALK_PROBE);
  const grade = (ahead - (p.y - WALK_EYE_HEIGHT)) / WALK_PROBE;
  if (grade >= 0) return Math.max(.43, 1 - .85 * grade);
  // A gentle descent quickens the stride. Steeper ground calls for braking.
  const downhill = -grade;
  return clamp(1 + .6 * downhill - 1.2 * Math.max(0, downhill - .25), .52, 1.15);
}

function sweepWalk(p, world, dx, dz) {
  const startX = p.x, startZ = p.z;
  const distance = Math.hypot(dx, dz);
  // A fast run still meets the same shore or boulder face as a single step.
  const steps = Math.ceil(distance / .22);
  for (let i = 1; i <= steps; i++) {
    const x = startX + dx * i / steps;
    const z = startZ + dz * i / steps;
    const outside = Math.abs(x) >= world.width / 2 - 60 || Math.abs(z) >= world.depth / 2 - 60;
    const next = world.sampleHeight(x, z);
    if (outside || world.sampleWater(x, z) || Math.abs(next - (p.y - WALK_EYE_HEIGHT)) > (1.5 * distance) / steps) {
      resetWalkMotion(p);
      p.walkingBlocked = true;
      p.edge = outside;
      break;
    }
    p.x = x;
    p.z = z;
    p.y = next + WALK_EYE_HEIGHT;
  }
  return Math.hypot(p.x - startX, p.z - startZ);
}

function advanceHiker(p, input, dt, world) {
  const heading = p.heading;
  const turn = (input.turn || 0) * 1.55;
  p.heading = wrapAngle(heading + turn * dt);
  p.pitch = clamp(p.pitch + (input.pitch || 0) * dt, -1.12, 1.12);
  p.bank *= Math.exp(-8 * dt);
  p.y = world.sampleHeight(p.x, p.z) + WALK_EYE_HEIGHT;

  const forward = input.forward || 0, strafe = input.strafe || 0;
  const magnitude = Math.hypot(forward, strafe);
  const pace = (input.boost ? HIKER_PACE.run : HIKER_PACE.walk) * (p.walkPace ?? HIKER_PACE.initial);
  if (input.guided) resetWalkMotion(p);
  if (!magnitude && !p.walkVelocityX && !p.walkVelocityZ) return 0;

  const steps = input.guided ? 1 : Math.max(1, Math.ceil(dt / WALK_STEP));
  const step = dt / steps;
  let moved = 0;

  for (let i = 0; i < steps; i++) {
    const angle = heading + turn * (i + .5) * step;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const dirX = magnitude ? (sin * forward + cos * strafe) / magnitude : 0;
    const dirZ = magnitude ? (-cos * forward + sin * strafe) / magnitude : 0;
    const slope = magnitude && !input.guided ? walkSlopeFactor(p, world, dirX, dirZ) : 1;
    const speed = pace * Math.min(1, magnitude) * slope;
    const targetX = dirX * speed, targetZ = dirZ * speed;

    if (input.guided) {
      // The route follower budgets each step to land on its next waypoint.
      moved += sweepWalk(p, world, targetX * step, targetZ * step);
    } else {
      const velocityX = p.walkVelocityX ?? 0, velocityZ = p.walkVelocityZ ?? 0;
      const braking = speed < Math.hypot(velocityX, velocityZ) || velocityX * targetX + velocityZ * targetZ < 0;
      const rate = braking ? 24 : 10;
      const blend = -Math.expm1(-rate * step);
      // Integrate the velocity over the step so input feel is stable across frame rates.
      const dx = targetX * step + (velocityX - targetX) * blend / rate;
      const dz = targetZ * step + (velocityZ - targetZ) * blend / rate;
      p.walkVelocityX = velocityX + (targetX - velocityX) * blend;
      p.walkVelocityZ = velocityZ + (targetZ - velocityZ) * blend;
      if (!magnitude && Math.hypot(p.walkVelocityX, p.walkVelocityZ) < .025) resetWalkMotion(p);
      moved += sweepWalk(p, world, dx, dz);
    }
    if (p.walkingBlocked) break;
  }
  return moved;
}

export function advancePilot(p, input, dt, world) {
  dt = clamp(dt, 0, .05);
  p.edge = p.protected = p.walkingBlocked = false;
  if (p.mode === 'walk') {
    const moved = advanceHiker(p, input, dt, world);
    p.distance += moved;
    p.actualSpeed = dt > 0 ? moved / dt : 0;
    return p;
  }
  if (p.walkVelocityX || p.walkVelocityZ) resetWalkMotion(p);
  const oldX = p.x, oldY = p.y, oldZ = p.z;
  if (p.mode === 'flight') {
    const turn = input.turn || 0, tilt = input.pitch || 0;
    p.heading = wrapAngle(p.heading + turn * .70 * dt);
    p.pitch = clamp(p.pitch + tilt * .49 * dt, -1.15, 1.15);
    const desiredBank = -turn * .35;
    p.bank += (desiredBank - p.bank) * (1 - Math.exp(-5 * dt));
    const boost = input.boost ? 3.5 : 1;
    const speed = p.cruising ? p.speed * boost : 0;
    const horizontal = Math.cos(p.pitch) * speed * dt;
    p.x += Math.sin(p.heading) * horizontal;
    p.z -= Math.cos(p.heading) * horizontal;
    p.y += Math.sin(p.pitch) * speed * dt + (input.lift || 0) * 24 * boost * dt + (input.flap && p.cruising ? 7 * dt : 0);
    const margin = 75;
    const x = clamp(p.x, -world.width / 2 + margin, world.width / 2 - margin);
    const z = clamp(p.z, -world.depth / 2 + margin, world.depth / 2 - margin);
    if (x !== p.x || z !== p.z) { p.edge = true; p.cruising = false; }
    p.x = x; p.z = z;
    // Sweep the movement segment; a quick frame must not tunnel through a ridge.
    const steps = Math.max(1, Math.ceil(Math.hypot(p.x - oldX, p.z - oldZ) / 10));
    let highest = -Infinity;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      highest = Math.max(highest, world.sampleHeight(oldX + (p.x - oldX) * t, oldZ + (p.z - oldZ) * t));
    }
    const floor = highest + 24;
    if (p.y < floor) { p.y = floor; p.protected = true; if (p.pitch < 0) p.pitch *= Math.exp(-4 * dt); }
    p.y = Math.min(p.y, 11000 - world.baseElevation);
  }
  const moved = Math.hypot(p.x - oldX, p.z - oldZ);
  p.distance += moved;
  p.actualSpeed = dt > 0 ? Math.hypot(moved, p.y - oldY) / dt : 0;
  return p;
}
