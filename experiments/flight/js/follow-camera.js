import * as THREE from '../vendor/three.module.js';
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Keep the boom above the actual terrain, shortening it if a ridge occludes the avatar. */
export function resolveTerrainBoom(target, desired, world, clearance = .55) {
  const end = desired.clone();
  end.x = clamp(end.x, -world.width / 2 + 20, world.width / 2 - 20);
  end.z = clamp(end.z, -world.depth / 2 + 20, world.depth / 2 - 20);
  end.y = Math.max(end.y, world.sampleHeight(end.x, end.z) + clearance);
  const distance = target.distanceTo(end), count = Math.max(8, Math.ceil(distance / .45));
  let safe = 1;
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    const x = target.x + (end.x - target.x) * t;
    const y = target.y + (end.y - target.y) * t;
    const z = target.z + (end.z - target.z) * t;
    if (y < world.sampleHeight(x, z) + clearance) { safe = Math.max(.12, (i - 1) / count); break; }
  }
  end.lerpVectors(target, end, safe);
  end.y = Math.max(end.y, world.sampleHeight(end.x, end.z) + clearance);
  return end;
}

export function walkingCamera(pilot, world, distance = 7) {
  const ground = world.sampleHeight(pilot.x, pilot.z);
  const target = new THREE.Vector3(pilot.x, ground + 1.2, pilot.z);
  const tilt = clamp(.23 - pilot.pitch, .08, 1.14);
  const horizontal = Math.cos(tilt) * distance;
  const desired = new THREE.Vector3(
    pilot.x - Math.sin(pilot.heading) * horizontal,
    target.y + Math.sin(tilt) * distance + .55,
    pilot.z + Math.cos(pilot.heading) * horizontal,
  );
  return {target, position: resolveTerrainBoom(target, desired, world)};
}

export function condorCamera(pilot, world, distance = 7.8) {
  const forward = new THREE.Vector3(Math.sin(pilot.heading) * Math.cos(pilot.pitch), Math.sin(pilot.pitch), -Math.cos(pilot.heading) * Math.cos(pilot.pitch));
  const desired = new THREE.Vector3(pilot.x, pilot.y, pilot.z).addScaledVector(forward, -distance);
  desired.y += 2.1;
  const target = new THREE.Vector3(pilot.x, pilot.y + .15, pilot.z).addScaledVector(forward, 5.2);
  desired.y = Math.max(desired.y, world.sampleHeight(desired.x, desired.z) + 2);
  return {target, position: desired};
}
