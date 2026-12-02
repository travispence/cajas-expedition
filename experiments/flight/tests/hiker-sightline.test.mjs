import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../vendor/three.module.js';
import { createHiker } from '../js/characters.js';
import { projectHikerSightline } from '../js/world.js';

const rig = () => ({
  hiker: createHiker(),
  camera: new THREE.PerspectiveCamera(59, 1.6, .5, 70000),
  points: Array.from({ length: 4 }, () => new THREE.Vector3()),
  bounds: new THREE.Vector4(),
});

test('the grove sightline tracks the off-center head and animated boots at their actual eye depths', () => {
  const { hiker, camera, points, bounds } = rig();
  hiker.group.position.set(3320, 915, -2640);
  camera.position.copy(hiker.group.position).add(new THREE.Vector3(2.1, 2.8, 6.5));
  camera.lookAt(hiker.group.position.clone().add(new THREE.Vector3(0, 1.35, -2.5)));
  projectHikerSightline(camera, hiker.sightline, points, bounds);
  const standingBoot = points[2].clone();
  for (let step = 0; step < 14; step++) {
    hiker.update(1 / 60, step / 60, { moving: true, speed: 3.3, distance: .055 });
  }
  hiker.group.rotation.y = .68;
  const depth = projectHikerSightline(camera, hiker.sightline, points, bounds);
  assert.ok(points[2].distanceTo(standingBoot) > .02, 'Expected the boot to change with gait and heading.');
  assert.ok(points[0].x < -.025, 'Expected the head ray to remain off-center.');
  assert.equal(depth, Math.max(...points.map(point => point.z)));

  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    const worldPosition = hiker.sightline[i].getWorldPosition(new THREE.Vector3());
    const clip = worldPosition.project(camera);
    assert.ok(Math.abs(clip.x - point.x * camera.projectionMatrix.elements[0]) < 1e-9);
    assert.ok(Math.abs(clip.y - point.y * camera.projectionMatrix.elements[5]) < 1e-9);
    assert.ok(bounds.x < point.x && bounds.z > point.x && bounds.y < point.y && bounds.w > point.y);
  }
  hiker.dispose();
});

test('the sightline is disabled if the camera crosses the near plane of the rig', () => {
  const { hiker, camera, points, bounds } = rig();
  camera.position.set(0, 1, .2);
  assert.equal(projectHikerSightline(camera, hiker.sightline, points, bounds), 0);
  hiker.dispose();
});
