import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advancePilot, createPilot, HIKER_PACE, resetWalkMotion } from '../js/motion.js';

function terrain(sampleHeight = () => 0, sampleWater = () => false) {
  return { width: 2000, depth: 2000, baseElevation: 3000, sampleHeight, sampleWater };
}

function hiker(pose = {}) {
  return { ...createPilot(), mode: 'walk', y: 1.85, ...pose };
}

function move(pilot, world, input, seconds, fps = 60) {
  const frame = 1 / fps;
  const substeps = Math.ceil(frame / .04);
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    for (let j = 0; j < substeps; j++) advancePilot(pilot, input, frame / substeps, world);
  }
  return pilot;
}

function near(actual, expected, tolerance = .0001) {
  assert.ok(Math.abs(actual - expected) < tolerance, `Expected ${actual} within ${tolerance} of ${expected}`);
}

test('the hiker accelerates, honors analog and pace, and settles on release', () => {
  const world = terrain();
  const pilot = hiker();
  const speed = HIKER_PACE.walk * HIKER_PACE.initial;
  advancePilot(pilot, { forward: 1 }, 1 / 60, world);
  assert.ok(pilot.actualSpeed > 0 && pilot.actualSpeed < speed * .2);
  move(pilot, world, { forward: 1 }, .2);
  assert.ok(pilot.actualSpeed > speed * .85);
  move(pilot, world, { forward: 1 }, 2);
  near(pilot.actualSpeed, speed);
  const beforeRelease = pilot.z;
  move(pilot, world, {}, .3);
  assert.ok(pilot.z < beforeRelease && pilot.z > beforeRelease - .15);
  assert.equal(pilot.actualSpeed, 0);
  const stopped = pilot.z;
  move(pilot, world, {}, 1);
  assert.equal(pilot.z, stopped);

  const analog = move(hiker(), world, { forward: .5 }, 2);
  near(analog.actualSpeed, speed * .5);
  const diagonal = move(hiker(), world, { forward: 1, strafe: 1 }, 2);
  near(diagonal.actualSpeed, speed);
  near(diagonal.x, -diagonal.z);
  const runner = move(hiker({ walkPace: 4 }), world, { forward: 1, boost: true }, 2);
  near(runner.actualSpeed, HIKER_PACE.run * 4);
});

test('grade changes horizontal stride while the hiker stays in contact with the ground', () => {
  const uphill = terrain((x, z) => -z * .25);
  const downhill = terrain((x, z) => z * .25);
  const steepDescent = terrain((x, z) => z);
  const climb = move(hiker(), uphill, { forward: 1 }, 2);
  const descent = move(hiker(), downhill, { forward: 1 }, 2);
  const carefulDescent = move(hiker(), steepDescent, { forward: 1 }, 2);
  const traverse = move(hiker(), uphill, { strafe: 1 }, 2);
  const flatSpeed = HIKER_PACE.walk * HIKER_PACE.initial;

  assert.ok(climb.actualSpeed < flatSpeed * .85 && climb.actualSpeed > 0);
  assert.ok(descent.actualSpeed > flatSpeed * 1.1);
  assert.ok(carefulDescent.actualSpeed < flatSpeed && carefulDescent.actualSpeed > 0);
  near(traverse.actualSpeed, flatSpeed);
  for (const [pilot, world] of [[climb, uphill], [descent, downhill], [carefulDescent, steepDescent]]) {
    near(pilot.y, world.sampleHeight(pilot.x, pilot.z) + 1.85);
    near(pilot.distance, -pilot.z);
    assert.equal(pilot.walkingBlocked, false);
  }
});

test('turning, running and stopping replay consistently across frame rates', () => {
  const world = terrain((x, z) => .18 * x - .12 * z + .2 * Math.sin(z));
  function replay(fps) {
    const pilot = hiker();
    for (const [seconds, input] of [[.6, { forward: .65, turn: .7 }], [.4, { strafe: .8, boost: true }],
      [.8, { forward: 1, turn: -.4 }], [.4, {}]]) move(pilot, world, input, seconds, fps);
    return pilot;
  }

  const reference = replay(60);
  for (const fps of [5, 30, 120]) {
    const other = replay(fps);
    near(other.x, reference.x, .01);
    near(other.z, reference.z, .01);
    near(other.distance, reference.distance, .01);
    near(other.heading, reference.heading);
    assert.equal(other.actualSpeed, 0);
  }
});

test('a fast hiker stops at a swept shore, boulder, drop, or world edge', () => {
  const shore = terrain(undefined, (x, z) => z <= -8 && z > -8.27);
  const boulder = terrain((x, z) => z <= -8 && z > -8.27 ? .7 : 0);
  const drop = terrain((x, z) => z <= -8 ? -.7 : 0);
  const edge = { ...terrain(), depth: 136 };
  for (const world of [shore, boulder, drop, edge]) {
    const pilot = hiker({ walkPace: HIKER_PACE.max });
    for (let i = 0; i < 10; i++) advancePilot(pilot, { forward: 1, boost: true }, .05, world);
    assert.ok(pilot.z > -8 && pilot.z < -7.7);
    assert.equal(pilot.edge, world === edge);
    assert.equal(pilot.walkingBlocked, true);
    assert.equal(pilot.actualSpeed, 0);
    assert.equal(pilot.walkVelocityZ, 0);
    near(pilot.y, 1.85);
    advancePilot(pilot, { forward: -1 }, .05, world);
    assert.equal(pilot.walkingBlocked, false);
    assert.ok(pilot.walkVelocityZ > 0);
  }
});

test('reset and guided waypoints clear manual momentum', () => {
  const world = terrain((x, z) => z * .25);
  const pilot = move(hiker(), world, { strafe: 1 }, .5);
  assert.ok(pilot.walkVelocityX > 0);
  resetWalkMotion(pilot);
  pilot.x = 5;
  advancePilot(pilot, {}, .05, world);
  assert.equal(pilot.x, 5);
  assert.equal(pilot.actualSpeed, 0);

  move(pilot, world, { strafe: 1 }, .5);
  const { x, z } = pilot;
  advancePilot(pilot, { guided: true, forward: 1 }, .05, world);
  assert.equal(pilot.x, x);
  near(pilot.z, z - HIKER_PACE.walk * HIKER_PACE.initial * .05);
  advancePilot(pilot, {}, .05, world);
  assert.equal(pilot.actualSpeed, 0);
});
