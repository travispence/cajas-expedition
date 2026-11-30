/** World coordinates are metres: +X east, -Z north, Y = metres ASL - 3000. */
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const wrapAngle = angle => ((angle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

export const HIKER_PACE = Object.freeze({ min: 1, max: 12, initial: 2, walk: 1.65, run: 4.125 });

export function createPilot() {
  return {x: 0, y: 1400, z: 0, heading: 0, pitch: -.12, bank: 0,
    speed: 24, walkPace: HIKER_PACE.initial, actualSpeed: 0, mode: 'flight', cruising: false, distance: 0,
    edge: false, protected: false, walkingBlocked: false};
}

export function advancePilot(p, input, dt, world) {
  dt = clamp(dt, 0, .05);
  p.edge = p.protected = p.walkingBlocked = false;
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
  } else if (p.mode === 'walk') {
    p.heading = wrapAngle(p.heading + (input.turn || 0) * 1.25 * dt);
    p.pitch = clamp(p.pitch + (input.pitch || 0) * .8 * dt, -1.25, 1.25);
    p.bank *= Math.exp(-8 * dt);
    const forward = input.forward || 0, strafe = input.strafe || 0;
    const norm = Math.max(1, Math.hypot(forward, strafe));
    const pace = p.walkPace ?? HIKER_PACE.initial;
    const travel = ((input.boost ? HIKER_PACE.run : HIKER_PACE.walk) * pace * dt) / norm;
    const dx = (Math.sin(p.heading) * forward + Math.cos(p.heading) * strafe) * travel;
    const dz = (-Math.cos(p.heading) * forward + Math.sin(p.heading) * strafe) * travel;
    // A fast run still meets the same shore or boulder face as a single step.
    const distance = Math.hypot(dx, dz),
      steps = Math.ceil(distance / 0.22);
    let ground = world.sampleHeight(oldX, oldZ);
    for (let i = 1; i <= steps; i++) {
      const x = oldX + (dx * i) / steps,
        z = oldZ + (dz * i) / steps;
      const outside = Math.abs(x) >= world.width / 2 - 60 || Math.abs(z) >= world.depth / 2 - 60;
      const next = world.sampleHeight(x, z);
      if (outside || world.sampleWater(x, z) || Math.abs(next - ground) > (1.5 * distance) / steps) {
        p.walkingBlocked = true;
        p.edge = outside;
        break;
      }
      p.x = x;
      p.z = z;
      ground = next;
    }
    p.y = ground + 1.85;
  }
  const moved = Math.hypot(p.x - oldX, p.z - oldZ);
  p.distance += moved;
  p.actualSpeed = dt > 0 ? Math.hypot(moved, p.y - oldY) / dt : 0;
  return p;
}
