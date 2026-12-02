import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../vendor/three.module.js';
import { createPerspectiveBlend } from '../js/follow-camera.js';

const flat = { sampleHeight: () => 0 };
const hiker = { x: 0, y: 1.85, z: 0, mode: 'walk', actualSpeed: 0 };
const flight = { ...hiker, y: 7, mode: 'flight' };
const chase = { position: [0, 3, 7], rotation: [-.2, 0, 0], fov: 60 };
const eyes = { position: [0, 1.63, 0], rotation: [0, 0, 0], fov: 65 };
const camera = () => new THREE.PerspectiveCamera(60, 1.6, .5, 70000);

function setPose(view, { position, rotation, fov }) {
  view.position.set(...position);
  view.rotation.set(...rotation, 'YXZ');
  view.fov = fov;
  view.updateProjectionMatrix();
}

test('a 440 ms switch starts at the current pose and eases to the normal target', () => {
  const view = camera(), blend = createPerspectiveBlend();
  setPose(view, chase);
  blend.start(view, hiker);
  setPose(view, eyes);
  blend.apply(view, 0, flat, hiker);
  assert.deepEqual(view.position.toArray(), chase.position);
  assert.equal(view.fov, chase.fov);

  setPose(view, eyes);
  blend.apply(view, .22, flat, hiker);
  assert.deepEqual(view.position.toArray(), [0, 2.315, 3.5]);
  assert.ok(Math.abs(view.rotation.x + .1) < 1e-10);
  assert.equal(view.fov, 62.5);
  assert.ok(blend.active);

  setPose(view, eyes);
  assert.equal(blend.apply(view, .22, flat, hiker), false);
  assert.deepEqual(view.position.toArray(), eyes.position);
  assert.equal(view.fov, eyes.fov);
  assert.equal(blend.active, false);
});

test('live travel and steering carry through the outgoing offset, including wrapped headings', () => {
  const view = camera(), blend = createPerspectiveBlend();
  setPose(view, { ...chase, rotation: [-.2, Math.PI - .15, 0] });
  blend.start(view, hiker);
  setPose(view, { ...eyes, rotation: [0, -Math.PI + .15, 0] });
  blend.apply(view, 0, flat, hiker);

  const walking = { ...hiker, x: .7, z: -.5, actualSpeed: 4 };
  setPose(view, { ...eyes, position: [.7, 1.63, -.5], rotation: [.2, -Math.PI + .35, 0] });
  blend.apply(view, .22, flat, walking);
  assert.ok(Math.abs(view.rotation.y - (-Math.PI + .20)) < 1e-10);
  assert.ok(Math.abs(view.rotation.x - .1) < 1e-10);
  assert.equal(view.position.x, .7);
  assert.equal(view.position.z, 3);
});

test('local takeoff and perch-to-walk keep the camera above the terrain', () => {
  const view = camera(), blend = createPerspectiveBlend();
  const bank = { sampleHeight: (_x, z) => z > 2.8 && z < 4.2 ? 2.8 : 0 };
  const perched = { ...flight, y: 1.2 };
  const lowChase = { ...chase, position: [0, 2.4, 6.8] };

  setPose(view, eyes);
  blend.start(view, hiker);
  setPose(view, lowChase);
  blend.apply(view, 0, bank, perched);
  assert.ok(blend.active);

  for (let i = 0; i < 23; i++) {
    setPose(view, lowChase);
    blend.apply(view, .018, bank, perched);
    assert.ok(view.position.y >= bank.sampleHeight(view.position.x, view.position.z) + .4);
    assert.ok(blend.active);
  }
  blend.start(view, perched);
  setPose(view, eyes);
  blend.apply(view, 0, bank, hiker);
  assert.ok(blend.active);

  setPose(view, eyes);
  blend.apply(view, .22, bank, hiker);
  assert.ok(view.position.y >= bank.sampleHeight(view.position.x, view.position.z) + .4);
});

test('the body guard releases once the camera is clear of the visible actor', () => {
  const view = camera(), blend = createPerspectiveBlend();
  setPose(view, eyes);
  blend.start(view, hiker);
  setPose(view, chase);
  assert.equal(blend.apply(view, .06, flat, hiker), true);
  setPose(view, chase);
  assert.equal(blend.apply(view, .18, flat, hiker), false);
  assert.ok(blend.active);
});

test('reduced motion, camera ownership resets, large jumps, and cliffs cut directly', () => {
  const view = camera(), blend = createPerspectiveBlend();
  setPose(view, chase);
  blend.start(view, hiker);
  setPose(view, eyes);
  assert.equal(blend.apply(view, .12, flat, hiker, true), false);
  assert.deepEqual(view.position.toArray(), eyes.position);
  assert.equal(blend.active, false);

  blend.start(view, hiker);
  blend.reset();
  setPose(view, chase);
  assert.equal(blend.apply(view, .1, flat, hiker), false);
  assert.deepEqual(view.position.toArray(), chase.position);

  blend.start(view, hiker);
  const far = { ...eyes, position: [1000, 100, 0] };
  setPose(view, far);
  assert.equal(blend.apply(view, 0, flat, { ...hiker, x: 1000 }), false);
  assert.deepEqual(view.position.toArray(), far.position);

  setPose(view, chase);
  blend.start(view, hiker);
  const cliff = { sampleHeight: (_x, z) => z > 2 && z < 4 ? 8 : 0 };
  setPose(view, eyes);
  assert.equal(blend.apply(view, 0, cliff, hiker), false);
  assert.deepEqual(view.position.toArray(), eyes.position);
  assert.equal(blend.active, false);
});
