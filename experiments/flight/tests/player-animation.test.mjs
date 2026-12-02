import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHiker } from '../js/characters.js';
import { Vector3 } from '../vendor/three.module.js';

const dt = 1 / 60;
const bootPoint = new Vector3(0, -.024, 0);
const ankles = model => ['Left leg', 'Right leg'].map(name => model.group.getObjectByName(name).getObjectByName('Ankle'));
const soles = model => ankles(model).map(ankle => ankle.getObjectByName('Boot sole').localToWorld(bootPoint.clone()));

function takeSteps(model, speed, slope, running, count, distance = speed * dt) {
  const positions = [];
  for (let frame = 0; frame < count; frame++) {
    model.group.position.y += distance * slope;
    model.group.position.z -= distance;
    model.update(dt, frame * dt, { moving: true, speed, distance, slope, running });
    positions.push(soles(model));
  }
  return positions;
}

function assertContacts(positions, slope, minimum, maxSwing) {
  let contacts = 0;
  let peak = 0;
  const minClearance = -.002;
  for (let frame = 1; frame < positions.length; frame++) {
    positions[frame].forEach((foot, side) => {
      const prev = positions[frame - 1][side];
      const height = foot.y + slope * foot.z;
      assert.ok(height >= minClearance, `boot below trail by ${-height} m`);
      peak = Math.max(peak, height);
      if (Math.abs(height) < .001 && Math.abs(prev.y + slope * prev.z) < .001) {
        contacts++;
        assert.ok(foot.distanceTo(prev) < .003, `planted boot slid ${foot.distanceTo(prev)} m`);
      }
    });
  }
  assert.ok(contacts > minimum, `only ${contacts} grounded frames`);
  assert.ok(peak > .06 && peak < maxSwing, `swing clearance was ${peak} m`);
}

test('hiker plants the sole on level, uphill and downhill steps', () => {
  for (const slope of [0, .55, -.55, 1.45, -1.45]) {
    const hiker = createHiker();
    // Give the gait and grade a second to settle before measuring contact.
    const positions = takeSteps(hiker, 1.65, slope, false, 180).slice(60);
    assertContacts(positions, slope, 85, .25);
    hiker.dispose();
  }
});

test('hiker uses measured distance and articulates a faster gait', () => {
  const hiker = createHiker();
  // Simulated travel differs from wall time, so speed * dt would slide the foot.
  const positions = takeSteps(hiker, 7.20, 0, true, 180, 5.75 * dt).slice(60);
  assertContacts(positions, 0, 65, .25);
  assert.equal(hiker.group.userData.motionState, 'Running');
  const shoulder = hiker.group.getObjectByName('Left arm');
  assert.ok(shoulder.getObjectByName('Elbow').rotation.x > .6);
  hiker.dispose();
});

test('hiker settles into idle and keeps a readable cadence at the pace slider maximum', () => {
  const hiker = createHiker();
  takeSteps(hiker, 49.5, .55, true, 90);
  const phase = hiker.group.userData.stridePhase;
  const next = hiker.update(dt, 1.52, { moving: true, speed: 49.5, slope: .55, running: true });
  const advance = (next.stridePhase - phase + Math.PI * 2) % (Math.PI * 2);
  assert.ok(advance > .25 && advance < .36);
  for (let frame = 0; frame < 90; frame++) hiker.update(dt, frame * dt, { moving: false, slope: .55 });
  assert.equal(hiker.group.userData.motionState, 'Standing');
  assert.equal(hiker.group.userData.stridePhase, next.stridePhase);
  const ground = hiker.group.position.y + .55 * hiker.group.position.z;
  for (const foot of soles(hiker)) assert.ok(Math.abs(foot.y + .55 * foot.z - ground) < .001);
  hiker.dispose();
});
