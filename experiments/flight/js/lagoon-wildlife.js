import * as THREE from '../vendor/three.module.js';
import { speciesCard } from './birds.js';
import { readModel } from './teal-model.js';

// Nearshore patrols in world metres, checked against the fitted water polygons.
export const tealActions = { swim:'Swimming', takeoff:'Taking off', flight:'Flying', approach:'Approaching the lake', landing:'Landing' };
const swimmingActions = [
  {id:'swim',label:'Paddle'}, {id:'drift',label:'Drift'}, {id:'flush',label:'Take flight'},
];
function duckActivity(duck) {
  if (duck.state==='swim' && duck.swim?.pace) return duck.swim.pace==='drift' ? 'Drifting' : 'Paddling';
  return tealActions[duck.state] ?? 'Away from the lake';
}
const HABITATS = [
  ['Toreadora', 2923.39, -2473.82, -1.7743],
  ['Unidas', 3501.39, -3100.16, 1.0960],
  ['Luspa', -862.59, 691.39, -1.4393],
  ['Laguna Larga', 822.41, -800.50, 1.8719],
  ['Laguna del Riñón', 2232.82, -3902.48, -.8059],
  ['Toreador', 3111.12, -3718.76, .0357],
  // Parallel to the south bank, in view from the end of the descent.
  ['Llaviucu', 11411.7, 4914.9, -.093],
];
const TAU = 2 * Math.PI;
const SIGHT_RANGE = 120;
const HEARING_RANGE = 48;
const STARTLE_RANGE = 10.5;
const SWIM_SPEED = .76;
const SWIM_STEP = 1 / 60;
const MIN_SPACING = .51;
const STAND_CLEARANCE = .67;
const TURN_RATE = 2.65;
const DENSE_REEDS = .55;
const APPROACH_SECONDS = 3.1;
const INITIAL_PAIR = [.205, .278];
const FLIGHT_SECONDS = 7;
const smooth = THREE.MathUtils.smoothstep;
const { clamp, lerp, euclideanModulo } = THREE.MathUtils;
const angleDelta = (from, to) => euclideanModulo(to - from + Math.PI, TAU) - Math.PI;

function reedDensity(world, x, z) {
  return world.shoreHabitat?.densityAt(x, z) ?? 0;
}

function openWater(world, x, z) {
  return world.sampleWater(x, z) && reedDensity(world, x, z) < DENSE_REEDS;
}

function randomFor(id, event) {
  let value = Math.imul(id + 257, 0x7feb352d) ^ Math.imul(event + 109, 0x846ca68b);
  value = Math.imul(value ^ value >>> 16, 0x7feb352d);
  return ((value ^ value >>> 15) >>> 0) / 4294967296;
}

function patrol(world, x, z, angle, major, minor) {
  const curve = new THREE.EllipseCurve(x, z, major, minor, 0, TAU, false, angle);
  if (curve.getSpacedPoints(96).some(point => !world.sampleWater(point.x, point.y))) return null;
  const length = curve.getLength();
  return { curve, length, period: length / SWIM_SPEED };
}

function reedRail(world, patch) {
  let best, score = -Infinity;
  for (const side of [1, -1]) {
    const nx = -patch.uz * side, nz = patch.ux * side;
    for (const offset of [.52, .72, .92].map(fraction => fraction * patch.halfWidth)) {
      const rail = [-(patch.halfLength + .9), 0, patch.halfLength + .9].map(along =>
        new THREE.Vector2(patch.x + patch.ux * along + nx * offset, patch.z + patch.uz * along + nz * offset));
      const water = rail.every(p => [0, 1.4, 2.7].every(out => openWater(world, p.x + nx * out, p.y + nz * out)));
      if (!water) continue;
      const density = reedDensity(world, rail[1].x, rail[1].y);
      const merit = 1 - Math.abs(.24 - density);
      if (density > .035 && merit > score) {
        score = merit;
        best = { rail, nx, nz, patch };
      }
    }
  }
  return best;
}

function forageLoop(world, rails) {
  const near = rails.flatMap(entry => entry.rail);
  const returning = rails.slice().reverse().flatMap(({ rail, nx, nz }) => rail.slice().reverse().map(point =>
    new THREE.Vector2(point.x + nx * 2.7, point.y + nz * 2.7)));
  const curve = new THREE.SplineCurve([...near, ...returning, near[0]]);
  const length = curve.getLength();
  let fringe = 0, open = 0;
  for (const point of curve.getSpacedPoints(Math.ceil(length / .28))) {
    if (!openWater(world, point.x, point.y)) return null;
    if (reedDensity(world, point.x, point.y) > .025) fringe++;
    else open++;
  }
  if (fringe < 12 || open < 12) return null;
  return { curve, length, period: length / SWIM_SPEED, foraging: true, centre: rails[0].rail[1],
    stands: rails.length };
}

function shoreTracks(world, name, x, z) {
  const patches = world.shoreHabitat?.patchesNear?.(x, z, 175).filter(patch => patch.lakeName === name) ?? [];
  patches.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z) || a.seed - b.seed);
  const rails = patches.slice(0, 8).map(patch => reedRail(world, patch)).filter(Boolean);
  const tracks = [], used = new Set();
  for (const a of rails) {
    if (used.has(a.patch.seed)) continue;
    for (const b of rails) {
      if (a === b || used.has(b.patch.seed) || a.patch.ringIndex !== b.patch.ringIndex || a.rail[1].distanceTo(b.rail[1]) > 60) continue;
      let best;
      for (const orderA of [a.rail, a.rail.slice().reverse()]) {
        for (const orderB of [b.rail, b.rail.slice().reverse()]) {
          const gap = orderA[2].distanceTo(orderB[0]);
          if ((!best || gap < best.gap) && gap <= 47) {
            const track = forageLoop(world, [{ ...a, rail: orderA }, { ...b, rail: orderB }]);
            if (track) best = { gap, track };
          }
        }
      }
      if (best) {
        tracks.push(best.track);
        used.add(a.patch.seed);
        used.add(b.patch.seed);
        break;
      }
    }
    if (!used.has(a.patch.seed)) {
      const track = forageLoop(world, [a]);
      if (track) tracks.push(track);
      used.add(a.patch.seed);
    }
    if (tracks.length >= 3) break;
  }
  return tracks;
}

function habitats(world) {
  return HABITATS.flatMap(([name, x, z, angle]) => {
    const lake = world.lakes.find(lake => lake.name === name);
    if (!lake) return [];
    const inner = patrol(world, x, z, angle, 8.6, 2.6);
    if (!inner) return [];
    const nx = -Math.sin(angle), nz = Math.cos(angle);
    const side = world.sampleWater(x + 13 * nx, z + 13 * nz) ? 1 : -1;
    const tracks = [inner];
    for (const [i, offset] of [5, 11, 17, 24, 32].entries()) {
      const track = patrol(world, x + offset * nx * side, z + offset * nz * side, angle,
                           9.5 + i * 1.5, 2.3 + i * .48);
      if (track) tracks.push(track);
    }
    return [{ name, x, z, y: lake.worldY, tracks, forageTracks: shoreTracks(world, name, x, z), flock: [],
      tick: 0, remainder: 0, lastFrame: null }];
  });
}

function trackSeed(duck, phase, world, nearby) {
  const point = new THREE.Vector2(), tangent = new THREE.Vector2();
  for (let i = 0; i < 44; i++) {
    const u = (phase + i * .071) % 1;
    duck.track.curve.getPointAt(u, point);
    if (!openWater(world, point.x, point.y) || nearby.some(other => Math.hypot(other.x - point.x, other.z - point.y) < 1.05)) continue;
    duck.track.curve.getTangentAt(u, tangent);
    return { x: point.x, z: point.y, heading: Math.atan2(tangent.y, tangent.x), speed: SWIM_SPEED,
      phase: u, stroke: duck.id * .55, pairResponse: 0, shoreResponse: 0 };
  }
  return null;
}

function resizeFlock(site, count, time, world) {
  const firstVisit = site.flock.length === 0;
  const residents = Math.max(2, Math.ceil(count * .57));
  site.flock.length = Math.min(site.flock.length, count);
  const occupied = site.flock.flatMap(duck => duck.swim ? [duck.swim] : []);
  while (site.flock.length < count) {
    const id = site.flock.length;
    const legacyTrack = site.tracks[id < 2 ? 0 : id % site.tracks.length];
    const shorelineBand = id - (site.name === 'Toreadora' ? 4 : 2);
    const forage = shorelineBand >= 0 && (id < 8 || id % 3 === 0) && site.forageTracks.length;
    const track = forage ? site.forageTracks[shorelineBand % site.forageTracks.length] : legacyTrack;
    const phase = INITIAL_PAIR[id] ?? (id * .61803398875) % 1;
    const duck = { id, track, legacyTrack, phase, swim: null, due: null, arrival: null, departure: null, scares: 0,
      rhythm: randomFor(id, 1) * TAU };
    if (firstVisit && id < residents) duck.swim = trackSeed(duck, phase, world, occupied);
    if (duck.swim) { duck.swim.track = track; occupied.push(duck.swim); }
    else duck.due = time + 1.7 + Math.max(0, id - 2) * .42;
    site.flock.push(duck);
  }
}

const WATER_TURN_OFFSETS = [0, .33, -.33, .65, -.65, 1.03, -1.03, 1.48, -1.48, 2.13, -2.13, Math.PI];

function shorelineCost(world, bird, heading, speed) {
  // Sweep the turn as well as its destination, following the limited heading rate.
  const segment = .29;
  const turn = angleDelta(bird.heading, heading);
  let x = bird.x, z = bird.z, pressure = 0;
  for (let i = 0; i < 5; i++) {
    const angle = bird.heading + clamp(turn, -(i + .5) * segment * TURN_RATE, (i + .5) * segment * TURN_RATE);
    x += Math.cos(angle) * speed * segment;
    z += Math.sin(angle) * speed * segment;
    if (!world.sampleWater(x, z)) return 1;
    const density = reedDensity(world, x, z);
    if (density >= DENSE_REEDS) return 1;
    pressure = Math.max(pressure, density);
  }
  return pressure;
}

function neighborCost(bird, neighbors, heading, speed) {
  const vx = Math.cos(heading) * speed, vz = Math.sin(heading) * speed;
  let pressure = 0;
  for (const other of neighbors) {
    const dx = other.x - bird.x, dz = other.z - bird.z;
    const dvx = (other.vx ?? 0) - vx, dvz = (other.vz ?? 0) - vz;
    const relativeSpeed = dvx * dvx + dvz * dvz;
    const closest = clamp(-(dx * dvx + dz * dvz) / Math.max(relativeSpeed, .0001), .16, 1.55);
    const gap = Math.hypot(dx + dvx * closest, dz + dvz * closest);
    const future = Math.hypot(dx + dvx * .85, dz + dvz * .85);
    pressure = Math.max(pressure, smooth(.96 - gap, 0, .7) + .32 * smooth(.91 - future, 0, .65));
  }
  return pressure;
}

function steerSwimmer(world, bird, neighbors, heading, speed) {
  const pairResponse = neighborCost(bird, neighbors, heading, speed);
  const shoreResponse = shorelineCost(world, bird, heading, speed);
  if (bird.bankTurn) {
    const align = Math.abs(angleDelta(bird.heading, bird.bankTurn.heading)) < .28;
    if (align) bird.bankTurn.remaining -= SWIM_STEP;
    const direction = bird.bankTurn.heading;
    if (bird.bankTurn.remaining <= 0) bird.bankTurn = null;
    return { heading: direction, speed: align ? .46 : 0, pairResponse, shoreResponse: 1 };
  }
  if (pairResponse < .015 && shoreResponse < .40) return { heading, speed, pairResponse, shoreResponse };
  let best = Infinity, direction = bird.heading + .85, pace = 0;
  for (const factor of [1, .56]) {
    for (const offset of WATER_TURN_OFFSETS) {
      const at = heading + offset, velocity = speed * factor;
      const shore = shorelineCost(world, bird, at, velocity);
      if (shore === 1) continue;
      const pair = neighborCost(bird, neighbors, at, velocity);
      // Teals on reciprocal courses favor their own right-hand opening.
      const cost = pair * 3.9 + smooth(shore, .25, DENSE_REEDS) * 1.05 + Math.abs(offset) * .26 + (1 - factor) * .62 +
        Math.abs(angleDelta(bird.heading, at)) * .06 + (offset < 0 ? .05 : 0);
      if (cost < best) { best = cost; direction = at; pace = velocity; }
    }
  }
  return { heading: direction, speed: pace, pairResponse, shoreResponse };
}

function bankTurn(world, bird) {
  for (const offset of [1.03, -1.03, 1.48, -1.48, 2.13, -2.13, Math.PI]) {
    const heading = bird.targetHeading + offset;
    const dx = Math.cos(heading), dz = Math.sin(heading);
    if ([.001, .01, .045, .16, .35, .65, .9].every(distance => openWater(world, bird.x + dx * distance, bird.z + dz * distance))) {
      return { heading, remaining: 1.1 };
    }
  }
  return { heading: bird.heading + Math.PI, remaining: .75 };
}

// A fixed step, independent of rendering and camera location. All swimmers make
// their decisions from the same prior positions. The final sweep enforces physical
// spacing and water, even at a crowded landing or a very narrow opening.
export function advanceTealSwimming(swimmers, world, time, reservations = []) {
  const poses = swimmers.map(bird => ({ x: bird.x, z: bird.z, vx: bird.speed * Math.cos(bird.heading), vz: bird.speed * Math.sin(bird.heading) }));
  const proposals = swimmers.map((bird, i) => {
    const neighbors = poses.filter((other, j) => i !== j && Math.hypot(other.x - bird.x, other.z - bird.z) < 3.9);
    for (const marker of reservations) {
      if (Math.hypot(marker.x - bird.x, marker.z - bird.z) < 3.9) neighbors.push(marker);
    }
    const { targetHeading, targetSpeed } = bird;
    const guide = steerSwimmer(world, bird, neighbors, targetHeading, targetSpeed);
    const heading = bird.heading + clamp(angleDelta(bird.heading, guide.heading), -TURN_RATE * SWIM_STEP, TURN_RATE * SWIM_STEP);
    const speed = bird.speed + clamp(guide.speed - bird.speed, -1.65 * SWIM_STEP, .76 * SWIM_STEP);
    return { x: bird.x + Math.cos(heading) * speed * SWIM_STEP, z: bird.z + Math.sin(heading) * speed * SWIM_STEP,
      heading, speed, pairResponse: guide.pairResponse, shoreResponse: guide.shoreResponse };
  });
  // Rotate priority so one bird does not always get to enter a small gap first.
  const first = Math.round(time / SWIM_STEP) % Math.max(1, swimmers.length);
  for (let i = 0; i < swimmers.length; i++) {
    const index = (first + i) % swimmers.length;
    const bird = swimmers[index], next = proposals[index];
    const reservation = reservations.some(marker => Math.hypot(next.x - marker.x, next.z - marker.z) < STAND_CLEARANCE);
    const neighbor = poses.some((other, j) => index !== j && Math.hypot(next.x - other.x, next.z - other.z) < MIN_SPACING);
    const safeWater = openWater(world, next.x, next.z);
    if (!safeWater && !bird.bankTurn) bird.bankTurn = bankTurn(world, bird);
    const clear = !reservation && !neighbor && safeWater;
    bird.heading = next.heading;
    bird.pairResponse = Math.min(1, next.pairResponse);
    bird.shoreResponse = next.shoreResponse;
    bird.speed = clear ? next.speed : Math.max(0, bird.speed - 3.2 * SWIM_STEP);
    if (clear) { bird.x = next.x; bird.z = next.z; }
    bird.stroke += SWIM_STEP * clamp((clear ? bird.speed : 0) / .63, .18, 1.55);
    poses[index].x = bird.x; poses[index].z = bird.z;
  }
}

function arrivalReservations(arrival, duration) {
  // Reserve the complete low flare, including before either foot meets water.
  const cutoff = Math.cbrt(.46 / .94);
  const length = cutoff * (SWIM_SPEED * duration + 4.3 * cutoff);
  const steps = Math.ceil(length / .82);
  return Array.from({ length: steps + 1 }, (_, step) => {
    const distance = length * step / steps;
    return { x: arrival.x - arrival.dx * distance, z: arrival.z - arrival.dz * distance };
  });
}

// Distances are measured back from the point where the final paddle stroke begins.
// The deceleration curve finishes at swimming speed and zero descent rate.
function arrivalMotion(age, landingDuration) {
  const beforeFlare = APPROACH_SECONDS - age;
  const atFlare = .76 * landingDuration;
  if (beforeFlare > 0) {
    return { distance: atFlare + 4.3 + beforeFlare * (SWIM_SPEED + 8.6 / landingDuration),
      height: .94 + beforeFlare * 2.82 / landingDuration };
  }
  const remaining = Math.max(0, 1 + beforeFlare / landingDuration);
  return { distance: remaining * (atFlare + 4.3 * remaining), height: .94 * remaining ** 3 };
}

function planArrival(site, duck, time, pilot, world, duration, track = duck.track) {
  const finish = time + APPROACH_SECONDS + duration;
  const preferred = (duck.phase + finish / track.period) % 1;
  const point = new THREE.Vector2(), tangent = new THREE.Vector2();
  const protectedWater = site.flock.flatMap(other => other.arrival ? other.arrival.reservations : other.swim ? [other.swim] : []);
  for (let i = 0; i < 32; i++) {
    const phase = (preferred + i * .071) % 1;
    track.curve.getPointAt(phase, point);
    track.curve.getTangentAt(phase, tangent);
    if (pilot && Math.hypot(point.x - pilot.x, point.y - pilot.z, (site.y - pilot.y) * 1.65) < STARTLE_RANGE + 1.3) continue;
    const arrival = { time, finish, phase, track, x: point.x, z: point.y, dx: tangent.x, dz: tangent.y,
      heading: Math.atan2(tangent.y, tangent.x) };
    arrival.reservations = arrivalReservations(arrival, duration);
    if (arrival.reservations.some(marker => !openWater(world, marker.x, marker.z) ||
        protectedWater.some(other => Math.hypot(marker.x - other.x, marker.z - other.z) < 1.10))) continue;
    let clear = true;
    for (let step = 0; step <= 32; step++) {
      const age = step * (APPROACH_SECONDS + duration) / 32;
      const { distance, height } = arrivalMotion(age, duration);
      const x = point.x - tangent.x * distance, z = point.y - tangent.y * distance;
      if (height < .35 ? !openWater(world, x, z) : world.sampleHeight(x, z) > site.y + height - .2) {
        clear = false;
        break;
      }
    }
    if (clear) return arrival;
  }
  return track !== duck.legacyTrack ? planArrival(site, duck, time, pilot, world, duration, duck.legacyTrack) : null;
}

function makeCalls(camera) {
  let listener, player, recording, pending;
  let unavailable = false;
  let enabled = true;
  const url = new URL('../data/XC76269.mp3', import.meta.url);
  return {
    unlock() {
      if (!enabled || unavailable) return;
      try {
        if (!listener) {
          listener = new THREE.AudioListener();
          camera.add(listener);
          player = new THREE.PositionalAudio(listener);
          player.setDistanceModel('linear').setRefDistance(5).setMaxDistance(HEARING_RANGE).setVolume(.55);
        }
        if (listener.context.state !== 'running') listener.context.resume().catch(() => {});
      } catch {
        unavailable = true;
      }
    },
    setEnabled(value) {
      enabled = value;
      if (!enabled) this.quiet();
    },
    quiet() {
      pending = undefined;
      if (player?.isPlaying) player.stop();
      player?.removeFromParent();
    },
    play(emitter, started) {
      if (!enabled || unavailable || pending || player?.isPlaying || listener?.context.state !== 'running') return false;
      const request = { emitter };
      pending = request;
      recording ??= fetch(url).then(response => {
        if (!response.ok) throw new Error(`Teal recording: ${response.status}`);
        return response.arrayBuffer();
      }).then(bytes => listener.context.decodeAudioData(bytes));
      recording.then(buffer => {
        if (pending !== request) return;
        pending = undefined;
        emitter.add(player);
        player.setBuffer(buffer).play();
        started?.(buffer.duration);
      }).catch(error => {
        unavailable = true;
        pending = undefined;
        console.warn('Lagoon sound unavailable.', error);
      });
      return true;
    },
    playing() { return Boolean(player?.isPlaying); },
  };
}

function makeWake() {
  const positions = [], indices = [];
  for (const side of [-1, 1]) {
    const start = positions.length / 3;
    for (let i = 0; i <= 15; i++) {
      const t = i / 15;
      const x = -.12 - 1.48 * t;
      const z = side * (.055 + .37 * t ** 1.34);
      const halfWidth = .016 * Math.sin(Math.PI * t) ** .65;
      positions.push(x, .018, z - halfWidth, x, .018, z + halfWidth);
      if (i) {
        const k = start + 2 * i;
        indices.push(k - 2, k, k - 1, k - 1, k, k + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: 0xb7d2c5, transparent: true, opacity: .32, depthWrite: false, side: THREE.DoubleSide,
  }));
}

function makeRig(bytes, software) {
  const model = readModel(bytes);
  const mixer = new THREE.AnimationMixer(model.root);
  const actions = Object.fromEntries(model.clips.map(clip => [clip.name, mixer.clipAction(clip)]));
  const launch = actions.Takeoff.getClip();
  const translation = launch.tracks.find(track => track.name === model.bird.uuid + '.position');
  const launchOffset = new THREE.Vector3().fromArray(translation.values, translation.values.length - 3);
  const wake = software ? null : makeWake();
  if (wake) model.root.add(wake);
  let lastClip, lastSample = -Infinity;
  const landingDuration = actions.Landing.getClip().duration;
  return {
    ...model, launchOffset, wake, takeoffDuration: launch.duration, landingDuration,
    pose(name, time, swimTime, now) {
      if (software && lastClip === name && now - lastSample < 1 / 24) return;
      lastSample = now;
      if (name !== lastClip) {
        mixer.stopAllAction();
        lastClip = name;
      }
      const action = actions[name];
      const blend = name === 'Takeoff' ? smooth(time, 0, .18) : 1;
      if (blend < 1) {
        actions.Swim.play().setEffectiveWeight(1 - blend);
        actions.Swim.time = (swimTime + time) % actions.Swim.getClip().duration;
      } else if (name === 'Takeoff') {
        actions.Swim.stop();
      }
      action.play().setEffectiveWeight(blend);
      action.time = name === 'Takeoff' || name === 'Landing' ? time : THREE.MathUtils.euclideanModulo(time, action.getClip().duration);
      mixer.update(0);
    },
  };
}

function flightHeading(world, x, z, away, neighbors) {
  // Prefer clear water away from the player and leave room for the takeoff stroke.
  let heading = away, best = Infinity;
  for (const offset of [0, .32, -.32, .65, -.65, .95, -.95, 1.5, -1.5]) {
    const angle = away + offset, dx = Math.cos(angle), dz = Math.sin(angle);
    const water = world.sampleWater(x + dx * 2, z + dz * 2) && world.sampleWater(x + dx * 14, z + dz * 14);
    const crowd = neighborCost({ x, z }, neighbors, angle, SWIM_SPEED);
    const penalty = Math.abs(offset) + (water ? 0 : 2.6) + crowd * 4.8;
    if (penalty < best) { best = penalty; heading = angle; }
  }
  return heading;
}

function approaching(pilot, previous, duck) {
  const dx = pilot.x - previous.x;
  const dz = pilot.z - previous.z;
  const step = dx * dx + dz * dz;
  // Ignore the traversed segment for map jumps and restored checkpoints.
  const t = step > .00001 && step < 900
    ? THREE.MathUtils.clamp(((duck.x - previous.x) * dx + (duck.z - previous.z) * dz) / step, 0, 1)
    : 1;
  return Math.hypot(
    duck.x - THREE.MathUtils.lerp(previous.x, pilot.x, t),
    duck.z - THREE.MathUtils.lerp(previous.z, pilot.z, t),
    (duck.y - THREE.MathUtils.lerp(previous.y, pilot.y, t)) * 1.65,
  ) < STARTLE_RANGE;
}

function departurePose(site, launch, time, dt, model, world) {
  const age = time - launch.time;
  if (age < model.takeoffDuration) {
    const difference = THREE.MathUtils.euclideanModulo(launch.heading - launch.from + Math.PI, TAU) - Math.PI;
    return { state: 'takeoff', clip: 'Takeoff', age, x: launch.x, y: site.y, z: launch.z,
      heading: launch.from + difference * smooth(age, 0, .37) };
  }
  const air = age - model.takeoffDuration;
  const travel = model.launchOffset.x + 10.5 * air - 6.55 * (1 - Math.exp(-air / .83));
  const dx = Math.cos(launch.heading), dz = Math.sin(launch.heading);
  const x = launch.x + travel * dx, z = launch.z + travel * dz;
  const climb = site.y + model.launchOffset.y + 3.0 * air;
  const terrain = world.sampleHeight(x + 4 * dx, z + 4 * dz) + .45;
  const floor = world.sampleHeight(x, z) + .18;
  launch.rise = Math.max(climb, floor, lerp(climb, terrain, smooth(air, 0, .42)), launch.rise - dt * .3);
  return { state: 'flight', clip: 'Flight', age: air, x, y: launch.rise, z, heading: launch.heading };
}

function incomingPose(site, arrival, time, duration) {
  const age = time - arrival.time;
  const { distance, height } = arrivalMotion(age, duration);
  const landing = age >= APPROACH_SECONDS;
  return {
    state: landing ? 'landing' : 'approach', clip: landing ? 'Landing' : 'Flight',
    age: age - APPROACH_SECONDS, heading: arrival.heading,
    x: arrival.x - arrival.dx * distance, y: site.y + height, z: arrival.z - arrival.dz * distance,
  };
}

export function createLagoonWildlife(scene, camera, world, { software = false, density = 8, onSound } = {}) {
  const sites = habitats(world);
  const calls = makeCalls(camera);
  const forageRoutes = sites.map(site => ({ lake: site.name, tracks: site.forageTracks.map(track => ({
    x: track.centre.x, z: track.centre.y, length: track.length, stands: track.stands,
  })) }));
  const group = new THREE.Group();
  group.name = 'Lagoon wildlife';
  const soundAnchor = new THREE.Object3D();
  group.add(soundAnchor);
  scene.add(group);
  const previous = new THREE.Vector3(), lastStepObserver = new THREE.Vector3(), stepObserver = new THREE.Vector3();
  const tangent = new THREE.Vector2(), point = new THREE.Vector2();
  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const bounds = new THREE.Sphere(new THREE.Vector3(), .47);
  const rigs = [];
  let enabled = true, pinned = null, calm = false, timeScale = 1;
  let assets, loading, active, poses = [], nextCall = 0, speaker = -1, drawn = 0;

  function rigFor(index) {
    if (!rigs[index]) {
      const bytes = index < 4 && assets.detail ? assets.detail : assets.flock;
      rigs[index] = makeRig(bytes, software);
      group.add(rigs[index].root);
    }
    return rigs[index];
  }

  function load() {
    if (loading) return loading;
    const fetchModel = async file => {
      const response = await fetch(new URL('../data/' + file, import.meta.url));
      if (!response.ok) throw new Error(`Teal model: ${response.status}`);
      return response.arrayBuffer();
    };
    loading = Promise.all([
      fetchModel(software ? 'andean-teal-canvas.glb' : 'andean-teal-flock.glb'),
      software ? null : fetchModel('andean-teal.glb'),
    ]).then(([flock, detail]) => {
      assets = { flock, detail };
      rigFor(0).root.visible = false;
    }).catch(error => {
      loading = assets = undefined;
      console.warn('Lagoon wildlife unavailable.', error);
    });
    return loading;
  }

  function updateDuckState(duck, time, pilot, model) {
    const flightEnds = model.takeoffDuration + FLIGHT_SECONDS;
    if (duck.departure && time >= duck.departure.time + flightEnds) duck.departure = null;
    if (duck.arrival && time >= duck.arrival.finish) {
      const { x, z, heading, phase, track } = duck.arrival;
      duck.swim = { x, z, heading, phase, track, speed: SWIM_SPEED, stroke: 0, pairResponse: 0, shoreResponse: 0 };
      duck.arrival = null;
    }
    if (!duck.departure && duck.due !== null && time >= duck.due) {
      duck.arrival = planArrival(active, duck, time, calm ? null : pilot, world, model.landingDuration);
      duck.due = duck.arrival ? null : time + 2.4;
    }
    const bird = duck.swim;
    if (!bird) return;
    bird.y = active.y;
    if (duck.flush || (!calm && approaching(pilot, lastStepObserver, bird))) {
      duck.flush = false;
      const away = Math.atan2(bird.z - pilot.z, bird.x - pilot.x);
      const neighbors = active.flock.flatMap(other => {
        if (other === duck || !other.swim || Math.hypot(other.swim.x - bird.x, other.swim.z - bird.z) > 3.9) return [];
        const { x, z, speed, heading } = other.swim;
        return [{ x, z, vx: speed * Math.cos(heading), vz: speed * Math.sin(heading) }];
      });
      duck.departure = { time, x: bird.x, z: bird.z, from: bird.heading, stroke: bird.stroke,
        heading: flightHeading(world, bird.x, bird.z, away, neighbors), rise: active.y };
      duck.due = time + flightEnds + 18 + randomFor(duck.id, ++duck.scares + 3) * 15;
      duck.swim = null;
      return;
    }
    const { track } = bird, { rhythm } = duck;
    const foraging = smooth(Math.sin(time * .29 + rhythm), .43, .98);
    bird.targetSpeed = (track.foraging ? .62 : .72) + .085 * Math.sin(time * .83 + rhythm) - .22 * foraging;
    // Direct the desired pace only. The same acceleration, flock spacing,
    // safe landing corridors and shoreline steering still apply.
    if (bird.pace && time>=bird.until) bird.pace=null;
    if (bird.pace) bird.targetSpeed = bird.pace==='drift' ? .06 : 1.06;
    bird.phase = (bird.phase + bird.targetSpeed * SWIM_STEP / track.length) % 1;
    const ahead = track.foraging ? .92 + .23 * foraging : 1.7 + .85 * foraging;
    const guidePhase = (bird.phase + ahead / track.length) % 1;
    track.curve.getPointAt(guidePhase, point);
    track.curve.getTangentAt(guidePhase, tangent);
    const drift = (.34 * Math.sin(time * .49 + rhythm) + .39 * foraging) * (track.foraging ? .30 : 1);
    bird.targetHeading = Math.atan2(point.y - bird.z + drift * tangent.x, point.x - bird.x - drift * tangent.y);
  }

  function duckPose(duck, time, dt, model, site=active) {
    if (duck.departure) return departurePose(site, duck.departure, time, dt, model, world);
    if (duck.arrival) return incomingPose(site, duck.arrival, time, model.landingDuration);
    const bird = duck.swim;
    if (!bird) return { state: 'away' };
    return { state: 'swim', clip: 'Swim', age: bird.stroke, x: bird.x, y: site.y, z: bird.z,
      heading: bird.heading, speed: bird.speed, pairResponse: bird.pairResponse, shoreResponse: bird.shoreResponse };
  }

  function advanceSite(delta, pilot, model) {
    if (!active.current || active.current.length !== active.flock.length) {
      active.current = active.flock.map(duck => duckPose(duck, active.tick * SWIM_STEP, 0, model));
      active.prior = active.current;
    }
    const remainder = active.remainder;
    active.remainder += delta;
    let offset = SWIM_STEP - remainder;
    while (active.remainder + 1e-9 >= SWIM_STEP) {
      active.remainder = Math.max(0, active.remainder - SWIM_STEP);
      const time = ++active.tick * SWIM_STEP;
      stepObserver.copy(previous).lerp(pilot, clamp(offset / delta, 0, 1));
      offset += SWIM_STEP;
      const swimmers = [], reservations = [];
      for (const duck of active.flock) {
        updateDuckState(duck, time, stepObserver, model);
        if (duck.swim) swimmers.push(duck.swim);
        if (duck.arrival) reservations.push(...duck.arrival.reservations);
        const launch = duck.departure;
        if (launch && time - launch.time < model.takeoffDuration) {
          reservations.push(launch, { x: launch.x + .40 * Math.cos(launch.heading), z: launch.z + .40 * Math.sin(launch.heading) });
        }
      }
      advanceTealSwimming(swimmers, world, time, reservations);
      lastStepObserver.copy(stepObserver);
      active.prior = active.current;
      active.current = active.flock.map(duck => duckPose(duck, time, SWIM_STEP, model));
    }
    if (active.remainder < 1e-9) active.remainder = 0;
    const fraction = active.remainder / SWIM_STEP;
    return active.current.map((pose, index) => {
      const prior = active.prior[index];
      const sameState = pose.state === prior.state;
      const touchesDown = (prior.state === 'approach' && pose.state === 'landing') || (prior.state === 'landing' && pose.state === 'swim');
      if (pose.state === 'away' || (!sameState && !touchesDown)) return pose;
      return { ...pose, x: lerp(prior.x, pose.x, fraction), y: lerp(prior.y, pose.y, fraction), z: lerp(prior.z, pose.z, fraction),
        heading: prior.heading + angleDelta(prior.heading, pose.heading) * fraction,
        age: sameState ? lerp(prior.age, pose.age, fraction) : pose.age };
    });
  }

  function drawDuck(index, duck, pose, time) {
    if (pose.state !== 'away') bounds.center.set(pose.x, pose.y + .12, pose.z);
    const inView = pose.state !== 'away' && frustum.intersectsSphere(bounds);
    if (!inView) {
      if (rigs[index]) rigs[index].root.visible = false;
      return;
    }
    const rig = rigFor(index);
    rig.root.position.set(pose.x, pose.y, pose.z);
    rig.root.rotation.y = -pose.heading;
    rig.root.visible = true;
    rig.pose(pose.clip, pose.age, duck.departure?.stroke ?? pose.age, time);
    if (rig.wake) {
      const settling = pose.state === 'landing' && pose.y - active.y < .12;
      rig.wake.visible = pose.state === 'swim' || settling;
      if(rig.wake.visible)world.disturbances?.trail(rig,pose.x,pose.z,active.y,settling);
      rig.wake.position.y = active.y - pose.y;
      rig.wake.scale.setScalar(settling ? 1.5 : 1);
      rig.wake.material.opacity = settling ? .56 : .19 + .13 * smooth(pose.speed ?? 0, .10, SWIM_SPEED) + .08 * Math.sin(TAU * pose.age);
    }
    drawn++;
  }

  function update(_dt, time, pilot, exploring) {
    const observer = active;
    active = enabled && (pinned?.site ?? (exploring && sites.find(site =>
      Math.abs(site.y - pilot.y) < 75 && (Math.hypot(site.x - pilot.x, site.z - pilot.z) < SIGHT_RANGE ||
        site.forageTracks.some(track => Math.hypot(track.centre.x - pilot.x, track.centre.y - pilot.z) < SIGHT_RANGE)))));
    if (active !== observer) {
      calls.quiet();
      speaker = -1;
      nextCall = time + 5 + Math.random() * 7;
      lastStepObserver.copy(pilot);
    }
    group.visible = Boolean(active);
    poses = [];
    drawn = 0;
    if (!active || !assets) {
      if (active) { load(); active.lastFrame = time; }
      previous.copy(pilot);
      return;
    }

    const delta = active === observer && active.lastFrame !== null ? clamp(time - active.lastFrame, 0, .25) * timeScale : 0;
    active.lastFrame = time;
    resizeFlock(active, density, active.tick * SWIM_STEP, world);
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let caller = -1;
    let callerDistance = HEARING_RANGE;
    poses = advanceSite(delta, pilot, rigs[0]);
    active.flock.forEach((duck, index) => {
      const pose = poses[index];
      // Store the interpolated pose on the individual, not on the pooled rig.
      // The shore tracks measure heading from +X, the player from -Z.
      syncTarget(active, duck, pose);
      drawDuck(index, duck, pose, active.tick * SWIM_STEP + active.remainder);
      if (pose.state === 'swim') {
        const distance = Math.hypot(pose.x - pilot.x, pose.y - pilot.y, pose.z - pilot.z);
        if (distance < callerDistance) {
          caller = index;
          callerDistance = distance;
        }
      }
    });
    for (let index = active.flock.length; index < rigs.length; index++) {
      if (rigs[index]) rigs[index].root.visible = false;
    }
    previous.set(pilot.x, pilot.y, pilot.z);

    if (speaker >= 0) {
      const pose = poses[speaker];
      if (pose?.state !== 'swim' || Math.hypot(pose.x - pilot.x, pose.y - pilot.y, pose.z - pilot.z) > HEARING_RANGE) {
        speaker = -1;
        calls.quiet();
      } else {
        soundAnchor.position.set(pose.x, pose.y, pose.z);
      }
    }
    if (timeScale && caller >= 0 && time >= nextCall && calls.play(soundAnchor, duration => onSound?.({ kind: 'bird', id: 'teal', role: 'call', source: soundAnchor.position, duration }))) {
      speaker = caller;
      const pose = poses[caller];
      soundAnchor.position.set(pose.x, pose.y, pose.z);
      nextCall = time + 33 + Math.random() * 25;
    }
  }

  function prepareObservation(time, valleyBank) {
    const site = sites.find(site => site.name === (valleyBank ? 'Llaviucu' : 'Toreadora'));
    const {x,z} = valleyBank ?? {x:2938,z:-2474.5};
    if (!site || world.sampleWater(x, z)) return null;
    // The viewing bank points to the same flock already using this lagoon.
    resizeFlock(site, density, site.tick * SWIM_STEP, world);
    const pair = site.flock.flatMap(duck => duck.swim ? [duck.swim] : []).slice(0, INITIAL_PAIR.length);
    const centre = new THREE.Vector2();
    if (pair.length) {
      for (const bird of pair) { centre.x += bird.x; centre.y += bird.z; }
      centre.divideScalar(pair.length);
    } else {
      site.tracks[0].curve.getPointAt(INITIAL_PAIR[0], centre);
    }
    const position = new THREE.Vector3(x, world.sampleHeight(x, z) + 1.85, z);
    previous.copy(position);
    lastStepObserver.copy(position);
    calls.quiet();
    speaker = -1;
    nextCall = time + 5 + Math.random() * 7;
    return { position, subject: { name: 'Andean teals', x: centre.x, y: site.y + .12, z: centre.y } };
  }

  function syncTarget(site,duck,pose) {
    duck.site = site;
    duck.kind = 'teal';
    duck.state = pose.state;
    if (pose.state !== 'away') {
      duck.x = pose.x; duck.y = pose.y; duck.z = pose.z;
      duck.heading = pose.heading + Math.PI/2;
    }
  }
  const alive = duck => enabled && !!duck?.site && duck.site.flock.includes(duck) &&
    duck.state !== 'away';
  const watch = {
    alive,
    targets: () => active ? active.flock.filter(alive) : [],
    pin(duck) { pinned = duck; },
    describe: duck => ({ species:speciesCard('teal'), activity:duckActivity(duck), action:duck.swim?.pace }),
    viewing: () => ({camera:1.9,height:.14,yaw:1.8,pitch:.19}),
    behaviours: duck => alive(duck) && duck.swim && !duck.flush ? swimmingActions : [],
    trigger(duck,id) {
      if (!watch.behaviours(duck).some(a=>a.id===id)) return false;
      if (id==='flush') duck.flush = true;
      else {
        duck.swim.pace = id;
        duck.swim.until = duck.site.tick * SWIM_STEP + 7;
      }
      return true;
    },
    get calm() {return calm;}, setCalm(value) {calm = !!value;},
    get timeScale() {return timeScale;}, setTimeScale(value) {timeScale = value; if (!value) calls.quiet();},
  };
  async function watchFlock(name='Toreadora') {
    const site = sites.find(site=>site.name === name);
    if (!enabled || !site) return null;
    await load();
    if (!assets || !enabled) return null;
    resizeFlock(site,density,site.tick*SWIM_STEP,world);
    for (const duck of site.flock) {
      const pose = duckPose(duck,site.tick*SWIM_STEP,0,rigs[0],site);
      syncTarget(site,duck,pose);
      if (pose.state !== 'away') return duck;
    }
    return null;
  }

  return {
    update, watch, watchFlock,
    lagoonAt:(x,z)=>sites.some(site=>Math.hypot(x-site.x,z-site.z)<SIGHT_RANGE),
    setEnabled(value) {
      enabled = !!value;
      if (!enabled) { group.visible = false; pinned = null; calls.quiet(); }
    },
    prepareObservation,
    *photoTargets() {
      if (!group.visible) return;
      for (const [index, pose] of poses.entries()) {
        const rig = rigs[index];
        if (pose.state === 'away' || !rig?.root.visible) continue;
        const center = rig.bird.getWorldPosition(new THREE.Vector3());
        center.y += .12;
        yield { animal:active.flock[index], center, radius: .55, state: pose.state, activity:duckActivity(active.flock[index]), place: active.name,
          objects: rig.root.children.filter(child => child !== rig.wake) };
      }
    },
    setDensity: count => { density = count; },
    unlockCalls: () => calls.unlock(),
    setCalls: enabled => calls.setEnabled(enabled),
    quiet: () => calls.quiet(),
    diagnostics: () => ({
      lake: active?.name ?? null, density, drawn, simulationTime: active ? active.tick * SWIM_STEP : null,
      forageRoutes,
      flock: poses.map(({ state, x, y, z, heading, speed, pairResponse, shoreResponse }, id) => ({ id, state, x, y, z, heading, speed, pairResponse, shoreResponse })),
      calling: calls.playing(),
    }),
  };
}
