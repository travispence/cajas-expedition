import assert from 'node:assert/strict';
import test from 'node:test';

import { createPlayerTravel } from '../js/player-travel.js';
import { createCondorHandoff } from '../js/condor-handoff.js';
import { createPilot } from '../js/motion.js';

function makeWorld({ height = () => 0, water = () => false, stream, perches = [], size = 800 } = {}) {
  return {
    width: size, depth: size, baseElevation: 3000,
    sampleHeight: height, sampleWater: water, sampleWaterLevel: (x, z) => water(x, z) ? 0 : undefined,
    streams: stream ? { contains: stream } : undefined,
    perchesNear: (x, z, range) => perches.filter(p => Math.hypot(p.x - x, p.z - z) <= range),
  };
}

function startingPilot(state) {
  return Object.assign(createPilot(), { x: 0, y: 1.85, z: 0, heading: 0, pitch: 0, mode: 'walk' }, state);
}

function advance(handoff, p, world, event, { maxStep = 4 } = {}) {
  const phases = new Set([handoff.phase]);
  for (let i = 0; i < 400; i++) {
    const before = { ...p };
    const frame = handoff.update(p, world, .05);
    assert.equal(frame.handled, true);
    assert.ok(Math.hypot(p.x - before.x, p.y - before.y, p.z - before.z) <= maxStep);
    assert.ok(p.y >= world.sampleHeight(p.x, p.z));
    phases.add(handoff.phase);
    if (frame.event) {
      assert.equal(frame.event, event);
      return { phases, frame };
    }
  }
  assert.fail(`Handoff stalled in ${handoff.phase} while waiting for ${event}`);
}

test('walk launches, lands on the same heading, and dismounts only on request', () => {
  const dynamics = [];
  const handoff = createCondorHandoff({ resetFlightDynamics: (p, launch) => dynamics.push({ mode: p.mode, ...launch }) });
  const p = startingPilot({ heading: Math.PI / 2 });
  const world = makeWorld();
  assert.deepEqual(handoff.startLaunch(p, world), { ok: true });
  assert.equal(handoff.phase, 'unfold');
  assert.equal(p.mode, 'walk');
  assert.equal(p.y, 1.85);
  assert.deepEqual([...advance(handoff, p, world, 'airborne').phases], ['unfold', 'launch', null]);
  assert.equal(p.mode, 'flight');
  assert.equal(p.cruising, true);
  assert.ok(p.x > 25 && Math.abs(p.z) < 1e-8 && p.y > 3);
  assert.equal(p.heading, Math.PI / 2);
  assert.deepEqual(dynamics, [{ mode: 'flight', airspeed: 22, verticalSpeed: 0 }]);

  const launchX = p.x;
  assert.equal(handoff.startLanding(p, world).ok, true);
  const site = handoff.site;
  assert.ok(site.x > launchX + 8);
  assert.deepEqual([...advance(handoff, p, world, 'perched').phases], ['approach', 'flare', 'perched']);
  assert.equal(p.cruising, false);
  assert.equal(p.mode, 'flight');
  assert.equal(p.heading, Math.PI / 2);
  assert.ok(Math.hypot(p.x - site.x, p.z - site.z) < 1e-8);
  assert.equal(p.y, .46);
  const perched = { ...p };
  handoff.update(p, world, 1);
  assert.deepEqual(p, perched);
  assert.equal(handoff.startWalk(p, world).ok, true);
  assert.equal(p.mode, 'flight');
  advance(handoff, p, world, 'walking');
  assert.equal(p.mode, 'walk');
  assert.equal(p.y, 1.85);
  assert.equal(p.x, perched.x);
  assert.equal(p.z, perched.z);
  assert.equal(p.heading, perched.heading);
  assert.deepEqual(handoff.update(p, world, .05), { handled: false });
});

test('perching supports a direct relaunch and a cancelled unfold returns to the perch', () => {
  const world = makeWorld(), handoff = createCondorHandoff();
  const p = startingPilot({ mode: 'flight', y: 3.2 });
  assert.equal(handoff.startLanding(p, world).ok, true);
  advance(handoff, p, world, 'perched');
  assert.equal(handoff.startLaunch(p, world).ok, true);
  handoff.update(p, world, .1);
  assert.equal(handoff.cancel(p, world).ok, true);
  advance(handoff, p, world, 'cancelled');
  assert.equal(handoff.phase, 'perched');
  assert.equal(p.y, .46);
  assert.equal(handoff.startLaunch(p, world).ok, true);
  advance(handoff, p, world, 'airborne');
  assert.equal(p.cruising, true);
});

test('chooses a physically broad rock from existing perch data', () => {
  const rock = { x: 0, y: .65, z: -26, kind: 'rock', height: .65 };
  const world = makeWorld({
    height: (x, z) => Math.hypot(x - rock.x, z - rock.z) < 2.5 ? rock.y : 0,
    perches: [rock, { x: 0, y: 2, z: -18, kind: 'rock', height: 2 }],
  });
  const p = startingPilot({ mode: 'flight', y: 7 });
  const handoff = createCondorHandoff();
  assert.equal(handoff.startLanding(p, world).ok, true);
  assert.deepEqual(handoff.site, { x: rock.x, y: rock.y, z: rock.z, kind: 'rock' });
  advance(handoff, p, world, 'perched');
  assert.equal(p.y, rock.y + .46);
});

test('finds an offset dry site and returns to the original heading at contact', () => {
  const world = makeWorld({ water: (x, z) => Math.abs(x) < 3 && z < -6 });
  const p = startingPilot({ mode: 'flight', y: 16 });
  const handoff = createCondorHandoff();
  assert.equal(handoff.startLanding(p, world).ok, true);
  assert.ok(Math.abs(handoff.site.x) >= 4.6);
  advance(handoff, p, world, 'perched');
  assert.equal(world.sampleWater(p.x, p.z), false);
  assert.equal(p.heading, 0);
});

test('a looked-for landing can use an exact designated point only when reachable', () => {
  const world = makeWorld(), handoff = createCondorHandoff(), p = startingPilot({ mode: 'flight', y: 14, cruising: true });
  const before = { ...p };
  assert.deepEqual(handoff.startLanding(p, world, { site: { x: 0, z: -140 } }), { ok: false, reason: 'approach-site' });
  assert.deepEqual(p, before);
  assert.equal(handoff.startLanding(p, world, { site: { x: 2, z: -35 } }).ok, true);
  assert.deepEqual(handoff.site, { x: 2, y: 0, z: -35, kind: 'lookout' });
  advance(handoff, p, world, 'perched');
  assert.equal(p.x, 2);
  assert.equal(p.z, -35);
});

test('altitude, steep ground, water, and bounds reject without modifying the pose', () => {
  const cases = [
    [makeWorld(), { y: 100 }, null, 'descend'],
    [makeWorld({ water: () => true }), { y: 14 }, null, 'no-site'],
    [makeWorld({ height: x => x * .66 }), { y: 18 }, { x: 0, z: -30 }, 'rough-ground'],
    [makeWorld({ stream: (x, z) => z < -29 && z > -31 }), { y: 18 }, { x: 0, z: -30 }, 'wet-ground'],
    [makeWorld({ size: 200 }), { z: -15, y: 18 }, { x: 0, z: -40 }, 'edge'],
  ];
  for (const [world, patch, site, reason] of cases) {
    const handoff = createCondorHandoff(), p = startingPilot({ mode: 'flight', cruising: true, ...patch });
    const before = { ...p };
    assert.deepEqual(handoff.startLanding(p, world, { site }), { ok: false, reason });
    assert.deepEqual(p, before);
    assert.equal(handoff.phase, null);
  }
});

test('approach and takeoff check the whole corridor, including vegetation and ridges', () => {
  const tree = { x: 0, y: 12, z: -8, kind: 'tree', height: 12, points: [{ x: 2, z: -8 }] };
  const cases = [
    makeWorld({ height: (x, z) => z < -4 && z > -6 ? 22 : 0 }),
    makeWorld({ perches: [tree] }),
  ];
  for (const world of cases) {
    const handoff = createCondorHandoff(), p = startingPilot({ mode: 'flight', y: 10 });
    const before = { ...p };
    assert.deepEqual(handoff.startLanding(p, world, { site: { x: 0, z: -30 } }), { ok: false, reason: 'path-blocked' });
    assert.deepEqual(p, before);
  }
  const enclosed = makeWorld({ height: (x, z) => Math.hypot(x, z) > 4 && Math.hypot(x, z) < 7 ? 22 : 0 });
  const handoff = createCondorHandoff(), p = startingPilot();
  assert.deepEqual(handoff.startLaunch(p, enclosed), { ok: false, reason: 'path-blocked' });
  assert.equal(p.y, 1.85);
  assert.equal(p.z, 0);
});

test('launch accepts dry walking-grade slopes and turns smoothly to leave a blocked lane', () => {
  const slope = makeWorld({ height: (_x, z) => -.53 * z });
  const uphill = startingPilot(), direct = createCondorHandoff();
  assert.equal(direct.startLaunch(uphill, slope).ok, true);
  advance(direct, uphill, slope, 'airborne');
  assert.equal(uphill.heading, 0);

  const tree = { x: 0, y: 12, z: -8, kind: 'tree', height: 12, points: [{ x: 2, z: -8 }] };
  const obstructed = makeWorld({ perches: [tree] });
  const p = startingPilot(), handoff = createCondorHandoff();
  assert.equal(handoff.startLaunch(p, obstructed).ok, true);
  assert.equal(p.heading, 0);
  handoff.update(p, obstructed, .025);
  assert.ok(Math.abs(p.heading) < .05);
  advance(handoff, p, obstructed, 'airborne');
  assert.ok(Math.abs(p.heading) >= .6);
  assert.ok(Math.abs(p.x) > 5);

  const shore = makeWorld({ water: x => x > .55 });
  const walker = startingPilot();
  assert.deepEqual(createCondorHandoff().startLaunch(walker, shore), { ok: false, reason: 'wet-ground' });
});

test('cancelling low flight recovers continuously and restores normal flight', () => {
  const world = makeWorld(), handoff = createCondorHandoff();
  const p = startingPilot({ mode: 'flight', y: 3.2 });
  assert.equal(handoff.startLanding(p, world).ok, true);
  for (let i = 0; handoff.phase !== 'flare' && i < 100; i++) handoff.update(p, world, .05);
  assert.equal(handoff.phase, 'flare');
  assert.ok(p.y < 3);
  const { x, y, z } = p;
  assert.equal(handoff.cancel(p, world).ok, true);
  assert.equal(p.y, y);
  assert.equal(handoff.phase, 'recover');
  advance(handoff, p, world, 'cancelled');
  assert.equal(p.x, x);
  assert.equal(p.z, z);
  assert.equal(p.mode, 'flight');
  assert.equal(p.cruising, false);
  assert.ok(p.y > 3);
  assert.equal(handoff.phase, null);
});

test('if terrain changes ahead during an approach, recover without landing or crossing the obstruction', () => {
  let blocked = false;
  const world = makeWorld({ height: (x, z) => blocked && z < -4 && z > -6 ? 22 : 0 });
  const handoff = createCondorHandoff(), p = startingPilot({ mode: 'flight', y: 10 });
  assert.equal(handoff.startLanding(p, world, { site: { x: 0, z: -30 } }).ok, true);
  blocked = true;
  const { frame } = advance(handoff, p, world, 'rejected');
  assert.equal(frame.reason, 'terrain-changed');
  assert.ok(p.z >= -4);
  assert.equal(p.mode, 'flight');
  assert.equal(handoff.phase, null);
});

test('a guided descent reaches the same flare and perch from high and overhead', () => {
  const world = makeWorld({ size: 1500 });
  const target = { x: 0, z: 0 };
  for (const start of [{ x: -166, y: 135, heading: Math.PI / 2 }, { y: 150, heading: -.4 }]) {
    const p = startingPilot({ mode: 'flight', ...start });
    const handoff = createCondorHandoff(), before = { ...p };
    assert.equal(handoff.startGuidedLanding(p, world, { site: target }).ok, true);
    assert.deepEqual(p, before);
    assert.equal(handoff.phase, 'guide');
    assert.deepEqual([...advance(handoff, p, world, 'perched').phases], ['guide', 'approach', 'flare', 'perched']);
    assert.ok(Math.hypot(p.x, p.z) < .01);
    assert.equal(p.y, .46);
    assert.equal(handoff.startWalk(p, world).ok, true);
    advance(handoff, p, world, 'walking');
    assert.equal(p.mode, 'walk');
  }
});

test('guided landing chooses dry footing beside the marker and supports cancel and retry', () => {
  const target = { x: 0, z: 0 };
  const world = makeWorld({ size: 1500, water: (x, z) => Math.hypot(x, z) < 10 });
  const p = startingPilot({ mode: 'flight', x: -169, y: 136, heading: Math.PI / 2 });
  const handoff = createCondorHandoff();
  assert.equal(handoff.startGuidedLanding(p, world, { site: target }).ok, true);
  const site = handoff.site;
  assert.ok(Math.hypot(site.x, site.z) >= 11);
  for (let i = 0; i < 25; i++) handoff.update(p, world, .05);
  const cancelledAt = { x: p.x, z: p.z };
  assert.equal(handoff.cancel(p, world).ok, true);
  advance(handoff, p, world, 'cancelled');
  assert.deepEqual({ x: p.x, z: p.z }, cancelledAt);
  assert.equal(handoff.startGuidedLanding(p, world, { site: target }).ok, true);
  advance(handoff, p, world, 'perched');
  assert.equal(world.sampleWater(p.x, p.z), false);
});

test('guided landing preserves position if its route cannot begin', () => {
  const target = { x: 0, z: 0 }, handoff = createCondorHandoff();
  const p = startingPilot({ mode: 'flight', x: -300, y: 135, heading: Math.PI / 2 });
  const world = makeWorld({ size: 1500 });
  const before = { ...p };
  assert.deepEqual(handoff.startGuidedLanding(p, world, { site: target }), { ok: false, reason: 'approach-site' });
  assert.deepEqual(p, before);
  p.x = -75;
  const submerged = makeWorld({ size: 1500, water: () => true });
  assert.deepEqual(handoff.startGuidedLanding(p, submerged, { site: target }), { ok: false, reason: 'no-site' });
  assert.equal(handoff.phase, null);
});

test('free landing turns back into a cleared approach when the only dry ground is behind', () => {
  const bank = { x: 3, z: 36 };
  const world = makeWorld({ water: (x, z) => Math.hypot(x - bank.x, z - bank.z) > 9 });
  const p = startingPilot({ mode: 'flight', y: 18, cruising: true, actualSpeed: 22 });
  const handoff = createCondorHandoff();
  assert.equal(handoff.startLanding(p, world).ok, true);
  assert.equal(handoff.phase, 'guide');
  assert.ok(handoff.site.z > 20);
  assert.equal(p.heading, 0);
  assert.equal(p.z, 0);
  let bankAngle = 0, previous = { ...p }, event;
  for (let i = 0; !event && i < 400; i++) {
    ({ event } = handoff.update(p, world, .05));
    assert.ok(Math.hypot(p.x - previous.x, p.y - previous.y, p.z - previous.z) < 4);
    const turn = ((p.heading - previous.heading + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    assert.ok(Math.abs(turn) < .4, 'heading should change continuously while turning');
    bankAngle = Math.max(bankAngle, Math.abs(p.bank));
    previous = { ...p };
  }
  assert.equal(event, 'perched');
  assert.ok(bankAngle > .12, 'the condor should bank into the turn');
  assert.equal(p.y, .46);
  assert.equal(world.sampleWater(p.x, p.z), false);
});

test('the wider free approach search rejects cliffs, water, edges, and excess height in place', () => {
  const cases = [
    [makeWorld({ height: x => x * .75 }), { y: 18 }, 'no-site'],
    [makeWorld({ water: () => true }), { y: 18 }, 'no-site'],
    [makeWorld(), { y: 18, x: 326 }, 'edge'],
    [makeWorld(), { y: 88 }, 'descend'],
  ];
  for (const [world, pose, reason] of cases) {
    const p = startingPilot({ mode: 'flight', cruising: true, ...pose });
    const before = { ...p };
    const handoff = createCondorHandoff();
    assert.deepEqual(handoff.startLanding(p, world), { ok: false, reason });
    assert.deepEqual(p, before);
    assert.equal(handoff.phase, null);
  }
});

test('quick swap walks after touchdown, while cancelling or choosing Perch clears that intent', () => {
  const pilot = startingPilot({ mode: 'flight', y: 8 });
  const travel = createPlayerTravel({
    pilot, world: makeWorld(), notice: assert.fail, releaseInputs() {}, changed() {},
  });
  const advanceUntil = phase => {
    for (let i = 0; i < 500 && travel.phase !== phase; ++i) travel.step(.04);
    assert.equal(travel.phase, phase);
  };
  assert.ok(travel.request('land', {walkOnLanding:true}));
  assert.ok(travel.cancel());
  advanceUntil(null);
  assert.equal(pilot.mode, 'flight');
  assert.ok(travel.request('land'));
  advanceUntil('perched');
  for (let i = 0; i < 30; ++i) travel.step(.04);
  assert.equal(travel.phase, 'perched');
  assert.ok(travel.request('launch'));
  advanceUntil(null);
  assert.ok(travel.request('land', {walkOnLanding:true}));
  advanceUntil('perched');
  const {x, z} = pilot;
  advanceUntil(null);
  assert.equal(pilot.mode, 'walk');
  assert.deepEqual([pilot.x, pilot.z], [x, z]);
});
