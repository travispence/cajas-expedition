// Headless check of the Flight World birds: run every species for ten
// simulated minutes while a hiker walks through each group, then stands still.
//   node experiments/flight/validate-wildlife.mjs
import * as THREE from './vendor/three.module.js';
import { createWildlife } from './js/wildlife.js';
import { SPECIES, ORIGINAL_BIRDS } from './js/birds.js';
import { POND, terrain, world } from './js/bird-valley.js';

const inPond = (x, z) => Math.hypot(x - POND.x, z - POND.z) < POND.r;

let seed = 7;
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const scene = new THREE.Scene();
const wildlife = createWildlife(scene, world, { autoPopulate: false, condors: false });
const groups = {
  caracara: [-20, 30], lapwing: [10, 40], cinclodes: [30, 14], finch: [-10, -40],
  metaltail: [-60, 10], teal: [30, -14], grebe: [22, -6], gull: [36, -20],
};
const flocks = {};
for (const [kind, [x, z]] of Object.entries(groups)) flocks[kind] = wildlife.spawnGroup(kind, x, z, { r: kind === 'metaltail' ? 7 : 14 });

// The hiker visits each group in turn, walking at 1.4 m/s, then waits.
// That leg follows the metaltail itself, which roams between shrubs, Puya and trees.
const metaltail = flocks.metaltail[0];
const route = [[-90, 80], [-20, 34], [10, 44], [30, 18], [-10, -36], () => [metaltail.x + .8, metaltail.z + .8], [8, -14], [-90, 80]];
const hiker = { x: route[0][0], z: route[0][1] };
let leg = 1;
const dt = 1 / 30, duration = 600;
const failures = [], stats = {};
for (const kind of ORIGINAL_BIRDS) stats[kind] = { flushes: 0, reactions: 0, landings: 0, perched: new Set(), acts: new Set(), maxAir: 0, maxUnder: 0, maxAct: 0, maxActName: '' };
const track = new Map();
for (let step = 0, t = 0; t < duration; step++, t += dt) {
  if (leg < route.length) {
    const [tx, tz] = typeof route[leg] === 'function' ? route[leg]() : route[leg], d = Math.hypot(tx - hiker.x, tz - hiker.z);
    if (d < .5) leg++;
    else { hiker.x += (tx - hiker.x) / d * 1.4 * dt; hiker.z += (tz - hiker.z) / d * 1.4 * dt; }
  }
  wildlife.update(dt, t, { observer: { x: hiker.x, y: terrain(hiker.x, hiker.z) + 1.55, z: hiker.z }, camera: { position: new THREE.Vector3(hiker.x, 4, hiker.z + 6) } });
  for (const b of wildlife.birds) {
    const s = stats[b.kind];
    let k = track.get(b);
    if (!k) { k = { mode: b.mode, act: b.act, since: t, modeSince: t }; track.set(b, k); }
    if (![b.x, b.y, b.z, b.heading].every(Number.isFinite)) { failures.push(`${b.kind}: non-finite position at ${t.toFixed(1)} s`); break; }
    if (b.mode !== k.mode) {
      if (b.mode === 'air' && b.fleeing) s.flushes++;
      if (k.mode === 'air' && b.mode !== 'air') s.landings++;
      k.mode = b.mode; k.modeSince = t;
    }
    // A repeated activity restarts its clock, so compare the activity timer too.
    if (b.act !== k.act || b.actT < k.actT) {
      if (b.act !== k.act && (b.act === 'watch' || b.act === 'retreat' || b.act === 'dive' || b.act === 'mob')) s.reactions++;
      k.act = b.act; k.since = t;
    }
    k.actT = b.actT;
    s.acts.add(b.act);
    const inMode = t - k.modeSince, inAct = t - k.since;
    if (b.mode === 'air') s.maxAir = Math.max(s.maxAir, inMode);
    if (b.mode === 'under') s.maxUnder = Math.max(s.maxUnder, inMode);
    if (b.mode !== 'air' && inAct > s.maxAct) { s.maxAct = inAct; s.maxActName = b.act; }
    if (b.mode === 'ground' && inPond(b.x, b.z)) failures.push(`${b.kind}: walking on water at ${t.toFixed(1)} s`);
    if ((b.mode === 'water' || b.mode === 'under') && !inPond(b.x, b.z)) failures.push(`${b.kind}: swimming on land at ${t.toFixed(1)} s`);
    if (b.mode === 'perch' && b.slot) {
      s.perched.add(b.slot.kind);
      if (Math.hypot(b.x - b.slot.x, b.y - b.slot.y, b.z - b.slot.z) > .01) failures.push(`${b.kind}: perched ${Math.hypot(b.x - b.slot.x, b.y - b.slot.y, b.z - b.slot.z).toFixed(2)} m off its perch`);
      if (b.slot.taken !== b) failures.push(`${b.kind}: sitting on a perch claimed by another bird`);
    }
    if (b.mode === 'ground' && Math.abs(b.y - world.sampleHeight(b.x, b.z)) > .3) failures.push(`${b.kind}: ${(b.y - world.sampleHeight(b.x, b.z)).toFixed(2)} m off the ground`);
    if (b.mode === 'air' && b.y < terrain(b.x, b.z) - .05 && !inPond(b.x, b.z)) failures.push(`${b.kind}: flew into the ground at ${t.toFixed(1)} s`);
  }
  const occupied = new Map();
  for (const b of wildlife.birds) if (b.mode === 'perch' && b.slot) {
    if (occupied.has(b.slot.id)) failures.push(`${b.kind} and ${occupied.get(b.slot.id)} share perch ${b.slot.id}`);
    occupied.set(b.slot.id, b.kind);
  }
  if (failures.length > 20) break;
}
// Pose every bird once so the rig code runs too.
for (const b of wildlife.birds) { b.model.apply(b.pose); b.model.group.updateMatrixWorld(true); }

// Metaltails feed at the flowering Puya as well as their shrubs.
const puyaVisits = [...wildlife.birds].filter(b => b.kind === 'metaltail').some(b => b.home.shrubs.some(s => s.puya));
if (!puyaVisits) failures.push('metaltail: no Puya among its flower sources');
const limits = { air: { gull: 200, default: 60 }, under: 22, act: 70 };
for (const [kind, s] of Object.entries(stats)) {
  const sp = SPECIES[kind];
  const airLimit = limits.air[kind] ?? limits.air.default;
  if (s.maxAir > airLimit) failures.push(`${kind}: stayed airborne ${s.maxAir.toFixed(0)} s (limit ${airLimit} s)`);
  if (s.maxUnder > limits.under) failures.push(`${kind}: stayed under water ${s.maxUnder.toFixed(0)} s`);
  if (s.maxAct > limits.act) failures.push(`${kind}: held "${s.maxActName}" for ${s.maxAct.toFixed(0)} s`);
  // Gulls patrolling overhead rightly ignore a hiker on the shore.
  if (kind !== 'gull' && s.flushes + s.reactions === 0) failures.push(`${kind}: never reacted to the passing hiker`);
  const expect = { caracara: 'rock', cinclodes: 'rock', finch: 'tree', metaltail: 'tree' }[kind];
  if (expect && !s.perched.has(expect)) failures.push(`${kind}: never perched on a ${expect}`);
  if (s.acts.size < 3) failures.push(`${kind}: only ${[...s.acts].join(', ')}`);
  console.log(`${sp.name.padEnd(28)} flushes ${String(s.flushes).padStart(3)}  other reactions ${String(s.reactions).padStart(3)}  landings ${String(s.landings).padStart(3)}  longest flight ${s.maxAir.toFixed(0).padStart(3)} s  perches ${[...s.perched].join('/') || '—'}  activities ${[...s.acts].sort().join(', ')}`);
}
const end = [...wildlife.birds].filter(b => b.mode === 'air' && b.act !== 'patrol').length;
console.log(`\n${wildlife.birds.size} birds after ${duration / 60} simulated minutes, ${end} still in transit (gull patrols excluded).`);

// Observation aids: find each species, run every behaviour it offers, and
// confirm calm birds ignore a hiker walking right through them.
const tick = (seconds, at) => { for (let t = 0; t < seconds; t += dt) wildlife.update(dt, t, { observer: at, camera: { position: new THREE.Vector3(at.x, 4, at.z) } }); };
const standAt = { x: -90, y: terrain(-90, 80) + 1.55, z: 80 };
let triggered = 0;
for (const kind of ORIGINAL_BIRDS) {
  const bird = wildlife.find(kind, standAt);
  if (!bird || bird.kind !== kind) { failures.push(`find("${kind}") returned ${bird?.kind ?? 'nothing'}`); continue; }
  for (const { id } of wildlife.behaviours(bird)) {
    if (!wildlife.alive(bird) || !wildlife.behaviours(bird).some(b => b.id === id)) continue;
    wildlife.trigger(bird, id); triggered++;
    tick(4, standAt);
    if (![bird.x, bird.y, bird.z].every(Number.isFinite)) failures.push(`${kind}: "${id}" left a non-finite position`);
  }
}
wildlife.setCalm(true);
const calmBirds = [...wildlife.birds].filter(b => b.mode === 'ground');
tick(2, standAt);
for (const b of calmBirds.slice(0, 6)) {
  if (b.mode !== 'ground') continue;
  tick(3, { x: b.x + .8, y: b.y + 1.55, z: b.z + .8 });
  if (b.mode === 'air' && b.fleeing) failures.push(`${b.kind}: flushed while birds ignore the observer`);
}
wildlife.setCalm(false);
console.log(`Triggered ${triggered} behaviours across ${ORIGINAL_BIRDS.length} species; calm birds checked: ${Math.min(6, calmBirds.length)}.`);
if (failures.length) {
  console.error(`\n${failures.length} problem(s):\n- ${[...new Set(failures)].slice(0, 20).join('\n- ')}`);
  process.exit(1);
}
console.log('Wildlife behaviour checks passed.');
