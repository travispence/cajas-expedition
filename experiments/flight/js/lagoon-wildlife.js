import * as THREE from '../vendor/three.module.js';
import { readModel } from './teal-model.js';

// Nearshore patrols in world metres, checked against the fitted water polygons.
const HABITATS = [
  ['Toreadora', 2923.39, -2473.82, -1.7743],
  ['Unidas', 3501.39, -3100.16, 1.0960],
  ['Luspa', -862.59, 691.39, -1.4393],
  ['Laguna Larga', 822.41, -800.50, 1.8719],
  ['Laguna del Riñón', 2232.82, -3902.48, -.8059],
  ['Toreador', 3111.12, -3718.76, .0357],
];
const TAU = 2 * Math.PI;
const SIGHT_RANGE = 120;
const HEARING_RANGE = 48;
const STARTLE_RANGE = 10.5;
const SWIM_SPEED = .76;
const APPROACH_SECONDS = 3.1;
const INITIAL_PAIR = [.205, .278];
const FLIGHT_SECONDS = 7;
const smooth = THREE.MathUtils.smoothstep;

function patrol(world, x, z, angle, major, minor) {
  const curve = new THREE.EllipseCurve(x, z, major, minor, 0, TAU, false, angle);
  if (curve.getSpacedPoints(96).some(point => !world.sampleWater(point.x, point.y))) return null;
  return { curve, period: curve.getLength() / SWIM_SPEED };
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
    return [{ name, x, z, y: lake.worldY, tracks, flock: [] }];
  });
}

function resizeFlock(site, count, time) {
  const firstVisit = site.flock.length === 0;
  const residents = Math.max(2, Math.ceil(count * .57));
  site.flock.length = Math.min(site.flock.length, count);
  while (site.flock.length < count) {
    const index = site.flock.length;
    const track = site.tracks[index < 2 ? 0 : index % site.tracks.length];
    const phase = INITIAL_PAIR[index] ?? (index * .61803398875) % 1;
    const due = firstVisit && index < residents ? null : time + 1.7 + (index - 2) * .42;
    site.flock.push({
      track, phase: THREE.MathUtils.euclideanModulo(phase - time / track.period, 1),
      stroke: index * .55, due, arrival: null, departure: null,
    });
  }
}

function patrolPhase(duck, time) {
  return THREE.MathUtils.euclideanModulo(time / duck.track.period + duck.phase, 1);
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

function planArrival(site, duck, time, pilot, world, duration) {
  const finish = time + APPROACH_SECONDS + duration;
  const preferred = patrolPhase(duck, finish);
  const point = new THREE.Vector2();
  const tangent = new THREE.Vector2();
  for (let i = 0; i < 20; i++) {
    const phase = (preferred + i * .071) % 1;
    duck.track.curve.getPointAt(phase, point);
    duck.track.curve.getTangentAt(phase, tangent);
    if (Math.hypot(point.x - pilot.x, point.y - pilot.z, (site.y - pilot.y) * 1.65) < STARTLE_RANGE + 1.3) continue;
    if (site.flock.some(other => other !== duck && other.arrival &&
        Math.hypot(other.arrival.x - point.x, other.arrival.z - point.y) < 2.1)) continue;
    let clear = true;
    for (let step = 0; step <= 24; step++) {
      const age = step * (APPROACH_SECONDS + duration) / 24;
      const { distance, height } = arrivalMotion(age, duration);
      const x = point.x - tangent.x * distance, z = point.y - tangent.y * distance;
      if (height < .35 ? !world.sampleWater(x, z) : world.sampleHeight(x, z) > site.y + height - .2) {
        clear = false;
        break;
      }
    }
    if (clear) {
      return { time, finish, phase, x: point.x, z: point.y, dx: tangent.x, dz: tangent.y,
        heading: Math.atan2(tangent.y, tangent.x) };
    }
  }
  return null;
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
    play(emitter) {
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

function flightHeading(world, x, z, away) {
  // Prefer an escape over water close to the direction away from the player.
  for (const offset of [0, .32, -.32, .65, -.65, .95, -.95]) {
    const angle = away + offset;
    if (world.sampleWater(x + Math.cos(angle) * 14, z + Math.sin(angle) * 14)) return angle;
  }
  return away;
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
  const terrain = world.sampleHeight(x + 4 * dx, z + 4 * dz) + .18 + .27 * smooth(air, 0, .26);
  launch.rise = Math.max(climb, terrain, launch.rise - dt * .3);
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

export function createLagoonWildlife(scene, camera, world, { software = false, density = 8 } = {}) {
  const sites = habitats(world);
  const calls = makeCalls(camera);
  const group = new THREE.Group();
  group.name = 'Lagoon wildlife';
  const soundAnchor = new THREE.Object3D();
  group.add(soundAnchor);
  scene.add(group);
  const previous = new THREE.Vector3();
  const tangent = new THREE.Vector2();
  const point = new THREE.Vector2();
  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const bounds = new THREE.Sphere(new THREE.Vector3(), .47);
  const rigs = [];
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
    if (loading) return;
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
      assets = undefined;
      console.warn('Lagoon wildlife unavailable.', error);
    });
  }

  function advanceDuck(duck, time, dt, pilot, model) {
    const flightEnds = model.takeoffDuration + FLIGHT_SECONDS;
    if (duck.departure) {
      if (time < duck.departure.time + flightEnds) return departurePose(active, duck.departure, time, dt, model, world);
      duck.departure = null;
    }

    if (duck.arrival && time >= duck.arrival.finish) {
      duck.phase = THREE.MathUtils.euclideanModulo(duck.arrival.phase - duck.arrival.finish / duck.track.period, 1);
      duck.stroke = -duck.arrival.finish;
      duck.arrival = null;
    }

    if (duck.due !== null) {
      if (time < duck.due) return { state: 'away' };
      duck.arrival = planArrival(active, duck, time, pilot, world, model.landingDuration);
      duck.due = duck.arrival ? null : time + 2.4;
      if (!duck.arrival) return { state: 'away' };
    }
    if (duck.arrival) return incomingPose(active, duck.arrival, time, model.landingDuration);

    const u = patrolPhase(duck, time);
    duck.track.curve.getPointAt(u, point);
    duck.track.curve.getTangentAt(u, tangent);
    const pose = { state: 'swim', clip: 'Swim', age: time + duck.stroke,
      x: point.x, y: active.y, z: point.y, heading: Math.atan2(tangent.y, tangent.x) };
    if (!approaching(pilot, previous, pose)) return pose;
    const away = Math.atan2(pose.z - pilot.z, pose.x - pilot.x);
    duck.departure = { time, x: pose.x, z: pose.z, from: pose.heading,
      heading: flightHeading(world, pose.x, pose.z, away), rise: active.y };
    duck.due = time + flightEnds + 18 + Math.random() * 15;
    return departurePose(active, duck.departure, time, dt, model, world);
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
    rig.pose(pose.clip, pose.age, (duck.departure?.time ?? time) + duck.stroke, time);
    if (rig.wake) {
      const settling = pose.state === 'landing' && pose.y - active.y < .12;
      rig.wake.visible = pose.state === 'swim' || settling;
      rig.wake.position.y = active.y - pose.y;
      rig.wake.scale.setScalar(settling ? 1.5 : 1);
      rig.wake.material.opacity = settling ? .56 : .25 + .11 * Math.sin(TAU * (time + duck.stroke));
    }
    drawn++;
  }

  function update(dt, time, pilot, exploring) {
    const observer = active;
    active = exploring && sites.find(site =>
      Math.abs(site.y - pilot.y) < 75 && Math.hypot(site.x - pilot.x, site.z - pilot.z) < SIGHT_RANGE);
    if (active !== observer) {
      calls.quiet();
      speaker = -1;
      nextCall = time + 5 + Math.random() * 7;
    }
    group.visible = Boolean(active);
    poses = [];
    drawn = 0;
    if (!active || !assets) {
      if (active) load();
      previous.set(pilot.x, pilot.y, pilot.z);
      return;
    }

    resizeFlock(active, density, time);
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let caller = -1;
    let callerDistance = HEARING_RANGE;
    const model = rigs[0];
    active.flock.forEach((duck, index) => {
      const pose = advanceDuck(duck, time, dt, pilot, model);
      poses.push(pose);
      drawDuck(index, duck, pose, time);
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
    if (caller >= 0 && time >= nextCall && calls.play(soundAnchor)) {
      speaker = caller;
      const pose = poses[caller];
      soundAnchor.position.set(pose.x, pose.y, pose.z);
      nextCall = time + 33 + Math.random() * 25;
    }
  }

  function prepareObservation(time) {
    const site = sites.find(site => site.name === 'Toreadora');
    const x = 2938, z = -2474.5;
    if (!site || world.sampleWater(x, z)) return null;
    // A new viewing session starts with swimmers and a staggered set of arrivals.
    site.flock.length = 0;
    resizeFlock(site, density, time);
    const centre = new THREE.Vector2();
    for (let index = 0; index < INITIAL_PAIR.length; index++) {
      centre.add(site.tracks[0].curve.getPointAt(INITIAL_PAIR[index]));
    }
    centre.divideScalar(INITIAL_PAIR.length);
    const position = new THREE.Vector3(x, world.sampleHeight(x, z) + 1.85, z);
    previous.copy(position);
    calls.quiet();
    speaker = -1;
    nextCall = time + 5 + Math.random() * 7;
    return { position, subject: { name: 'Andean teals', x: centre.x, y: site.y + .12, z: centre.y } };
  }

  return {
    update,
    prepareObservation,
    *photoTargets() {
      if (!group.visible) return;
      for (const [index, pose] of poses.entries()) {
        const rig = rigs[index];
        if (pose.state === 'away' || !rig?.root.visible) continue;
        const center = rig.bird.getWorldPosition(new THREE.Vector3());
        center.y += .12;
        yield { center, radius: .55, state: pose.state, place: active.name,
          objects: rig.root.children.filter(child => child !== rig.wake) };
      }
    },
    setDensity: count => { density = count; },
    unlockCalls: () => calls.unlock(),
    setCalls: enabled => calls.setEnabled(enabled),
    quiet: () => calls.quiet(),
    diagnostics: () => ({
      lake: active?.name ?? null, density, drawn,
      flock: poses.map(({ state, x, y, z, heading }) => ({ state, x, y, z, heading })),
      calling: calls.playing(),
    }),
  };
}
