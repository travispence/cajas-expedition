import assert from 'node:assert/strict';
import test from 'node:test';
import { FLIGHT_CLEARANCE, flightSurfaceAt, resetFlightDynamics } from '../js/flight-dynamics.js';
import { advancePilot, createPilot } from '../js/motion.js';
import { weatherAt } from '../js/weather-field.js';
import { planCrossing } from '../js/wind-flock.js';

const plain = { width: 20_000, depth: 20_000, baseElevation: 3000, sampleHeight: () => 0 };
const windward = { ...plain, sampleHeight: x => .32 * x };
const leeward = { ...plain, sampleHeight: x => -.32 * x };

function bird(overrides = {}, momentum) {
  const pilot = Object.assign(createPilot(), { y: 70, pitch: 0, cruising: true }, overrides);
  resetFlightDynamics(pilot, momentum);
  return pilot;
}

function fly(pilot, input, seconds, world = plain, hz = 50) {
  for (let step = 0; step < hz * seconds; step++) advancePilot(pilot, input, 1 / hz, world);
  return pilot;
}

test('a squall drifts free flight and weakens lift while guided glides keep their line',()=>{
  const eye={x:0,y:70,z:0};
  const storm={...plain,livingSky:weatherAt({time:38,hour:15,origin:eye,eye})};
  const level={heading:0};
  const guided=fly(bird(level),{},4,storm);
  const standard=fly(bird(level),{},4);
  assert.deepEqual([guided.x,guided.y,guided.z],[standard.x,standard.y,standard.z]);
  const column={thermalLift:6};
  const calm=fly(bird(level),column,4);
  const wet=fly(bird(level),column,4,storm);
  assert.ok(wet.x>calm.x+8 && wet.z<calm.z);
  assert.ok(wet.flight.thermalLift<calm.flight.thermalLift*.3);
  assert.ok(wet.y<calm.y-8);
  assert.ok(wet.y>FLIGHT_CLEARANCE);
  assert.equal(planCrossing(storm,wet,1,0),null);
  assert.ok(planCrossing({...plain,livingSky:weatherAt({time:72,hour:17,origin:eye,eye})},wet,1,0));
});

test('level gliding sinks gently and pitching trades height against speed', () => {
  const glide = fly(bird(), {}, 8);
  const climb = fly(bird({ pitch: .3 }), {}, 8);
  const dive = fly(bird({ pitch: -.3 }), {}, 8);
  assert.equal(glide.flight.phase, 'glide');
  assert.ok(glide.y < 70 && glide.y > 59);
  assert.ok(climb.y > 95);
  assert.ok(dive.y < 28);
  assert.ok(climb.flight.airspeed < glide.flight.airspeed - 3);
  assert.ok(dive.flight.airspeed > glide.flight.airspeed + 3);
});

test('windward terrain supplies lift, lee terrain increases sink, and high flight sees neither', () => {
  const glide = fly(bird(), {}, 8);
  const rising = fly(bird(), {}, 8, windward);
  const sinking = fly(bird(), {}, 8, leeward);
  const high = fly(bird({ y: 500 }), {}, 8, windward);
  assert.equal(rising.flight.phase, 'ridge-lift');
  assert.equal(sinking.flight.phase, 'lee-sink');
  assert.ok(rising.y > 80 && rising.y > glide.y + 15);
  assert.ok(sinking.y < 45 && sinking.y < glide.y - 15);
  assert.ok(rising.flight.ridgeLift > 2 && rising.flight.ridgeLift < 5);
  assert.ok(sinking.flight.ridgeLift < -2 && sinking.flight.ridgeLift > -3.4);
  assert.equal(high.flight.ridgeLift, 0);
  assert.ok(Math.abs(high.y - 500 - (glide.y - 70)) < .001);
});

test('wingbeats supply energy, boost carries momentum, and both speed settings work', () => {
  const flap = fly(bird(), { flap: true }, 8);
  assert.equal(flap.flight.phase, 'flap');
  assert.ok(flap.flight.flapAmount > .9);
  assert.ok(flap.y > 80 && flap.flight.airspeed > 27);
  fly(flap, {}, 1);
  assert.ok(flap.flight.flapAmount < .2);

  const boost = fly(bird(), { boost: true }, 1);
  assert.ok(boost.flight.airspeed > 40 && boost.flight.airspeed < 55);
  fly(boost, { boost: true }, 7);
  assert.ok(boost.flight.airspeed > 80 && boost.flight.airspeed < 84);
  fly(boost, {}, 1);
  assert.ok(boost.flight.airspeed > 56 && boost.flight.airspeed < 68);
  assert.equal(fly(bird({ speed: 8 }), {}, 8).flight.airspeed, 8);
  assert.ok(fly(bird({ y: 500, speed: 120 }), {}, 12).flight.airspeed > 117);
});

test('banking eases through turns while a visual bank cannot pull a guided heading off course', () => {
  const turning = bird();
  advancePilot(turning, { turn: 1 }, .02, plain);
  assert.ok(turning.bank < 0 && turning.bank > -.08);
  fly(turning, { turn: 1 }, 1);
  assert.ok(turning.bank < -.4 && turning.heading > .5 && turning.x > 3);
  fly(turning, {}, 1);
  assert.ok(Math.abs(turning.bank) < .01);

  const aligned = bird({ heading: .75, bank: .43, pitch: .1 });
  fly(aligned, {}, 5);
  assert.ok(Math.abs(aligned.heading - .75) < .001);
  assert.ok(Math.abs(aligned.x / -aligned.z - Math.tan(.75)) < .001);
  assert.ok(aligned.y > 70);
});

test('a deliberate low dive is assisted over land and the water surface', () => {
  const lake = { ...plain, sampleWaterLevel: () => 30 };
  for (const world of [plain, lake]) {
    const surface = flightSurfaceAt(world, 0, 0);
    const pilot = fly(bird({ y: surface + 27, pitch: -.6 }), { pitch: -1, lift: -1 }, 12, world);
    assert.equal(pilot.flight.phase, 'clearance-assist');
    assert.ok(pilot.flight.clearanceAssist && pilot.protected);
    assert.ok(pilot.y >= surface + FLIGHT_CLEARANCE && pilot.y < surface + 10);
    assert.ok(pilot.z < -250);
  }
});

test('boosted flight clears a steep obstacle without tunneling or jumping upward', () => {
  const ledge = { ...plain, sampleHeight: (_, z) => z < -35 && z > -85 ? 45 : 0 };
  const pilot = bird({ y: 15, speed: 120, pitch: -.08 }, { airspeed: 120 });
  const step = .04;
  for (let frame = 0; frame < 100; frame++) {
    const old = { y: pilot.y, z: pilot.z };
    advancePilot(pilot, { boost: true }, step, ledge);
    assert.ok(pilot.y <= old.y + 55 * step + .001);
    const intervals = Math.max(1, Math.ceil(Math.abs(pilot.z - old.z)));
    for (let i = 1; i <= intervals; i++) {
      const fraction = i / intervals;
      const altitude = old.y + (pilot.y - old.y) * fraction;
      const ground = ledge.sampleHeight(0, old.z + (pilot.z - old.z) * fraction);
      assert.ok(altitude >= ground + FLIGHT_CLEARANCE - .02);
    }
  }
  assert.ok(pilot.z < -120);
});

test('pausing or hitting the map edge prevents drift and preserves a controlled resume', () => {
  const pilot = fly(bird(), { boost: true }, 3);
  const { x, y, z, distance, flight: { airspeed } } = pilot;
  pilot.cruising = false;
  fly(pilot, { lift: 1, flap: true, pitch: 1, turn: 1 }, 2);
  assert.deepEqual([pilot.x, pilot.y, pilot.z, pilot.distance], [x, y, z, distance]);
  assert.deepEqual([pilot.actualSpeed, pilot.flight.airspeed, pilot.flight.phase], [0, airspeed, 'paused']);

  resetFlightDynamics(pilot, { airspeed: 21, verticalSpeed: 3 });
  Object.assign(pilot, { pitch: 0, heading: 0, cruising: true, z: -9_924 });
  advancePilot(pilot, {}, .05, plain);
  assert.equal(pilot.z, -9_925);
  assert.ok(pilot.edge && !pilot.cruising);
  assert.equal(pilot.flight.phase, 'paused');
  fly(pilot, { turn: -1 }, 4);
  pilot.cruising = true;
  fly(pilot, {}, 1);
  assert.ok(pilot.cruising && pilot.z > -9_925);
});

test('flight stays close across supported frame steps and skips zero-delta input', () => {
  const coarse = fly(bird(), { boost: true, turn: .6 }, 5, plain, 20);
  const fine = fly(bird(), { boost: true, turn: .6 }, 5, plain, 100);
  assert.ok(Math.hypot(coarse.x - fine.x, coarse.z - fine.z) < 3);
  assert.ok(Math.abs(coarse.y - fine.y) < .3);
  assert.ok(Math.abs(coarse.heading - fine.heading) < .02);
  const before = { ...fine, flight: { ...fine.flight } };
  advancePilot(fine, { flap: true, turn: 1, pitch: 1 }, 0, plain);
  assert.deepEqual(fine, { ...before, actualSpeed: 0 });
});
