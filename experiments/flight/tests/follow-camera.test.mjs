import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../vendor/three.module.js';
import { createFollowCamera } from '../js/follow-camera.js';
import { createPilot } from '../js/motion.js';

const flat = { width: 10000, depth: 10000, sampleHeight: () => 0 };
const hiker = { ...createPilot(), mode: 'walk', y: 1.85, heading: 0, pitch: -.03 };
const condor = { ...createPilot(), y: 50, pitch: 0 };
const copy = ({ position, target, fov }) => ({ position: position.clone(), target: target.clone(), fov });

test('the hiker camera looks past the backpack and anticipates the slope', () => {
  const follow = createFollowCamera();
  const trail = copy(follow(hiker, flat, 0));
  assert.ok(trail.position.x > .5 && trail.position.z > 6);
  assert.ok(trail.target.z < -2);

  const uphill = { ...flat, sampleHeight: (_x, z) => -.35 * z };
  const climbing = follow(hiker, uphill, 0, { snap: true, walkSpeed: 12 });
  assert.ok(climbing.target.y > trail.target.y + .5);
  assert.ok(climbing.position.z > trail.position.z);
  assert.ok(climbing.fov > trail.fov);
});

test('both chase booms shorten at intervening terrain or water and recover gradually', () => {
  const walk = createFollowCamera();
  const bank = { ...flat, sampleHeight: (_x, z) => z > 2 && z < 4 ? 4 : 0 };
  const blockedWalk = copy(walk(hiker, bank, 0));
  assert.ok(blockedWalk.position.z <= 2);
  assert.ok(blockedWalk.position.y > .65);

  const soar = createFollowCamera();
  const ridge = { ...flat, sampleHeight: (_x, z) => z > 2 && z < 4 ? 55 : 0 };
  const blockedFlight = copy(soar(condor, ridge, 0));
  assert.ok(blockedFlight.position.z <= 2);
  const water = { ...flat, sampleWaterLevel: (_x, z) => z > 2 && z < 4 ? 55 : undefined };
  assert.equal(soar(condor, water, 0, { snap: true }).position.z, blockedFlight.position.z);

  const recovering = copy(soar(condor, flat, 1 / 60));
  const cleared = soar(condor, flat, 0, { snap: true });
  assert.ok(recovering.position.z > blockedFlight.position.z && recovering.position.z < cleared.position.z);
});

test('a low perch and a steep dive keep the condor framed in third person', () => {
  const follow = createFollowCamera();
  for (const pilot of [{ ...condor, pitch: -1.15, actualSpeed: 110 }, { ...condor, y: .25, pitch: 1.15 }]) {
    const pose = follow(pilot, flat, 0, { snap: true, aspect: .46 });
    const camera = new THREE.PerspectiveCamera(pose.fov, .46, .5, 1000);
    camera.position.copy(pose.position);
    camera.lookAt(pose.target);
    camera.updateMatrixWorld();
    const bird = new THREE.Vector3(pilot.x, pilot.y, pilot.z).project(camera);
    assert.ok(Math.abs(bird.x) < .45 && Math.abs(bird.y) < .65);
    assert.ok(camera.position.y > .95);
    const direction = camera.getWorldDirection(new THREE.Vector3());
    assert.ok(Math.abs(Math.asin(direction.y)) < Math.PI / 6);
  }
});

test('chase easing follows large travel steps and the short way around a heading wrap', () => {
  const initial = { ...condor, heading: Math.PI - .08 };
  const moving = { ...condor, x: 420, heading: -Math.PI + .08, actualSpeed: 420 };
  const advance = frames => {
    const follow = createFollowCamera();
    follow(initial, flat, 0);
    const first = copy(follow(moving, flat, 1 / frames));
    assert.ok(first.position.distanceTo(new THREE.Vector3(moving.x, moving.y, moving.z)) < 13);
    assert.ok(first.position.z < 0);
    for (let i = 1; i < frames; i++) follow(moving, flat, 1 / frames);
    return copy(follow(moving, flat, 0));
  };
  const low = advance(30), high = advance(120);
  assert.ok(low.position.distanceTo(high.position) < 1e-7);
  assert.ok(low.target.distanceTo(high.target) < 1e-7);
  assert.equal(low.fov, high.fov);
});
