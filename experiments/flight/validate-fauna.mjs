// Headless checks for the large animals using articulated visuals.
// tests/wildlife-guide.test.mjs also exercises the swimming and flying rigs.
//   node experiments/flight/validate-fauna.mjs
import * as THREE from './vendor/three.module.js';
import { readFileSync } from 'node:fs';
import { createFauna } from './js/fauna/fauna.js';
import { POND, terrain, world } from './js/bird-valley.js';

let seed = Number(process.env.SEED ?? 11);
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const manifest = JSON.parse(readFileSync(new URL('./data/fauna/models.json', import.meta.url), 'utf8'));
// Headless: every species on its articulated provider.
for (const [id, entry] of Object.entries(manifest)) if (id !== '_readme') entry.default = 'articulated';
const failures = [], notes = [];
const fail = m => failures.push(m);
const inPond = (x, z) => Math.hypot(x - POND.x, z - POND.z) < POND.r;
const dt = 1 / 20;

function sim(fauna, seconds, observer = null, each = null) {
  for (let t = 0; t < seconds; t += dt) {
    const o = typeof observer === 'function' ? observer(t) : observer;
    fauna.update(dt, { observer: o ?? { x: 1e5, y: 0, z: 1e5 }, frameDt: dt, camera: { position: new THREE.Vector3(0, 30, 0) } });
    for (const a of fauna.animals) {
      if (![a.x, a.y, a.z, a.heading].every(Number.isFinite)) fail(`${a.id}: non-finite position`);
      if (inPond(a.x, a.z)) fail(`${a.id}: standing in the pond`);
      if (!a.visual.ownsLocomotion && Math.abs(a.y - world.sampleHeight(a.x, a.z)) > .05) fail(`${a.id}: ${(a.y - world.sampleHeight(a.x, a.z)).toFixed(2)} m off the ground`);
    }
    each?.(t);
    if (failures.length > 15) return;
  }
}
const fresh = () => createFauna(new THREE.Scene(), world, { manifest: structuredClone(manifest), roster: false, cap: 12 });

// 1. Behaviour loops for the four mandatory animals, undisturbed.
{
  const fauna = fresh(); await fauna.ready;
  const herds = { deer: [], horse: [], llama: [] };
  for (const [id, n, x, z] of [['deer', 2, -40, 40], ['horse', 2, -20, 50], ['llama', 3, -60, 30], ['bear', 1, -80, -40]]) {
    for (let i = 0; i < n; i++) await fauna.spawn(id, { x: x + i * 3, z, herd: herds[id] ?? null, home: { x, z, r: 25 }, wait: true });
  }
  const seen = {};
  sim(fauna, 240, null, () => { for (const a of fauna.animals) (seen[a.speciesId] ??= new Set()).add(a.state); });
  const need = { deer: ['graze', 'wander'], horse: ['graze', 'wander'], llama: ['graze', 'wander'], bear: ['wander'] };
  for (const [id, states] of Object.entries(need)) for (const s of states) if (!seen[id]?.has(s)) fail(`${id}: never ${s} in four minutes (saw ${[...(seen[id] ?? [])].join(', ')})`);
  for (const id of ['deer', 'horse', 'llama']) if (!['scan', 'rest'].some(s => seen[id]?.has(s))) fail(`${id}: never scanned or rested`);
  // Loose spacing: herd members don't pile onto one spot.
  for (const herd of Object.values(herds)) for (const a of herd) for (const b of herd) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < .6) fail(`${a.id} and ${b.id} overlap`);
  notes.push(`Loops: ${Object.entries(seen).map(([k, v]) => `${k} ${[...v].sort().join('/')}`).join('; ')}`);
  fauna.dispose();
}

// 2. A hiker walking up: alert, then flee, then settle once left alone.
{
  const fauna = fresh(); await fauna.ready;
  const { animal: deer } = await fauna.spawn('deer', { x: -40, z: 40, wait: true });
  const states = [];
  sim(fauna, 60, t => t < 25 ? { x: -40, y: 1, z: 40 + 60 - t * 2 } : { x: -40, y: 1, z: 300 }, () => { if (states.at(-1) !== deer.state) states.push(deer.state); });
  for (const s of ['alert', 'flee']) if (!states.includes(s)) fail(`deer: never ${s} as the hiker approached (${states.join(' → ')})`);
  if (['alert', 'flee'].includes(deer.state)) fail(`deer: still ${deer.state} long after the hiker left`);
  notes.push(`Approach: ${states.join(' → ')}`);
  fauna.dispose();
}

// 3. The bear and the Puya.
async function bearScene(bears) {
  const fauna = fresh(); await fauna.ready;
  const r = await fauna.presetBearPuya({ x: -70, z: -20 }, Math.PI, { bears });
  if (r.error) { fail(`bear preset: ${r.error}`); return null; }
  return { fauna, ...r };
}
{
  const s = await bearScene(1);
  if (s) {
    const { fauna, animals: [bear], plants } = s;
    const path = [], contacts = [];
    let fed = 0;
    sim(fauna, 120, null, () => {
      if (path.at(-1) !== bear.state) path.push(bear.state);
      if (bear.state === 'feed' && bear.contact) { contacts.push(bear.contactDistance); fed++; }
    });
    const order = ['approach', 'align', 'investigate', 'manipulate', 'feed'];
    let k = 0; for (const st of path) if (st === order[k]) k++;
    if (k < order.length) fail(`bear: feeding sequence incomplete (${path.join(' → ')})`);
    const eaten = plants.filter(p => p.food < 1);
    if (!eaten.length) fail('bear: no Puya was eaten');
    for (const p of eaten) if (p.condition === 'intact') fail(`${p.id}: eaten but still looks intact`);
    if (contacts.some(d => d > .55)) fail(`bear: fed from ${Math.max(...contacts).toFixed(2)} m away`);
    if (!['approach', 'align', 'investigate', 'manipulate', 'feed'].includes(bear.state) && plants.some(p => p.reservedBy)) fail('bear: reservation still held after feeding');
    notes.push(`Bear: ${path.slice(0, 9).join(' → ')}; ate ${eaten.map(p => `${p.id} to ${(p.food * 100).toFixed(0)}% (${p.condition})`).join(', ')}; mouth within ${contacts.length ? Math.max(...contacts).toFixed(2) : '—'} m while feeding`);
    fauna.dispose();
  }
}
// 4. Disturbance interrupts feeding and frees the plant.
{
  const s = await bearScene(1);
  if (s) {
    const { fauna, animals: [bear], plants } = s;
    let interrupted = false, before = null;
    sim(fauna, 90, null, () => {
      if (!interrupted && bear.state === 'feed' && bear.stateT > 2) {
        before = bear.plant;
        fauna.disturb(bear); interrupted = true;
        if (bear.state !== 'alert') fail(`bear: disturbed while feeding but went to ${bear.state}`);
        if (before.reservedBy) fail('bear: disturbance left the Puya reserved');
        if (bear.acting === 'feed') fail('bear: feeding pose not cleaned up');
      }
    });
    if (!interrupted) fail('bear: never reached feeding to be disturbed');
    else if (['alert', 'flee'].includes(bear.state)) fail('bear: never settled after the disturbance');
    fauna.dispose();
  }
}
// 5. Two bears and one patch: no shared plant, no deadlock.
{
  const s = await bearScene(2);
  if (s) {
    const { fauna, animals: bears, plants } = s;
    const fedBy = new Set();
    sim(fauna, 150, null, () => {
      const held = bears.filter(b => b.plant).map(b => b.plant.id);
      if (new Set(held).size < held.length) fail(`bears: both holding ${held[0]}`);
      for (const b of bears) if (b.state === 'feed' && b.contact) fedBy.add(b.id);
    });
    if (fedBy.size < 2) fail(`bears: only ${fedBy.size} of 2 got to feed`);
    // A depleted plant stays unavailable regardless of the reservation.
    // Give this check its own fresh rosette outside the feeding patch.
    const p = fauna.food.add(60, 60);
    fauna.food.reserve(p, 'ghost-bear');
    if (fauna.food.available(p, bears[0].id)) fail('active reservation ignored');
    if (!fauna.food.available(p, bears[0].id, () => false)) fail('vanished owner kept a reservation');
    sim(fauna, 7);
    if (!fauna.food.available(p, bears[0].id)) fail('stale reservation never lapsed');
    fauna.food.remove(p);
    // Remove and reset clean up.
    fauna.remove(bears[0]);
    if (fauna.food.plants.some(pl => pl.reservedBy === bears[0].id)) fail('removed bear still holds a reservation');
    await fauna.reset();
    if (fauna.food.plants.some(pl => pl.food < 1 || pl.reservedBy)) fail('reset left a Puya eaten or reserved');
    if (fauna.animals.length !== 1) fail(`reset: expected 1 bear, found ${fauna.animals.length}`);
    fauna.dispose();
  }
}
// 6. Model swaps keep the behaviour; a failed load keeps the current model.
{
  const s = await bearScene(1);
  if (s) {
    const { fauna, animals: [bear] } = s;
    sim(fauna, 40, null, () => {});
    const before = { id: bear.id, state: bear.state, plant: bear.plant?.id, x: bear.x, z: bear.z };
    const ok = await fauna.setProvider(bear, 'alt', { type: 'articulated', shape: 'bear', label: 'Second articulated bear' });
    if (!ok || bear.providerId !== 'alt') fail('swap to a second model failed');
    if (bear.id !== before.id || bear.state !== before.state || (bear.plant?.id ?? undefined) !== before.plant || Math.hypot(bear.x - before.x, bear.z - before.z) > .01) fail('swap changed identity, state, goal or position');
    const visual = bear.visual;
    const bad = await fauna.setProvider(bear, 'broken', { type: 'gltf', url: 'models/Missing.gltf', label: 'Missing model' });
    if (bad || bear.visual !== visual) fail('failed load replaced the working model');
    if (!bear.loadError) fail('failed load left no error for the panel');
    notes.push(`Failed load: ${bear.loadError?.slice(0, 80)}`);
    fauna.dispose();
  }
}
// 7. Missing capabilities are reported, not faked.
{
  const fauna = fresh(); await fauna.ready;
  const { animal: horse } = await fauna.spawn('horse', { x: -20, z: 50, wait: true });
  if (horse.visual.capabilities.manipulate !== 'missing') fail('hoofed placeholder claims it can paw at plants');
  if (fauna.watch.behaviours(horse).some(b => b.id === 'manipulate')) fail('panel offers an action the model cannot do');
  fauna.dispose();
}

console.log(notes.join('\n'));
if (failures.length) { console.error(`\n${failures.length} problem(s):\n- ${[...new Set(failures)].slice(0, 20).join('\n- ')}`); process.exit(1); }
console.log('Wildlife Lab checks passed.');
