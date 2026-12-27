import * as THREE from '../../vendor/three.module.js';

// Food plants for the Wildlife Lab: Puya rosettes a bear can find, reserve,
// approach, tear open and eat. Each plant is an interaction target with a
// stable id, an edible point at the basal heart, approach positions around it,
// remaining food, a reservation owner and a visible condition. The feeding patch
// uses flowering models with detachable stalks. Articulated fixtures use a rosette.
//
// Placed fixtures stay depleted until reset. The resident patch regrows on
// the field clock, including while the player is elsewhere in the massif.

const STALE = 5;           // seconds without a renewal before a reservation lapses
const TAU = Math.PI * 2;
const conditionOf = p => p.recovering && !p.reservedBy ? 'regrowing' : p.food <= .08 ? 'depleted' : p.food < .6 ? 'partly eaten' : p.parted > .05 ? 'disturbed' : 'intact';

let shared = null;
function sharedAssets() {
  if (shared) return shared;
  shared = {
    leafMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide }),
    heart: new THREE.SphereGeometry(1, 12, 8),
    hollow: new THREE.CircleGeometry(.11, 16).rotateX(-Math.PI / 2),
    fragment: new THREE.PlaneGeometry(.05, .3).rotateX(-Math.PI / 2),
    deadMat: new THREE.MeshStandardMaterial({ color: '#a8935e', roughness: .9, side: THREE.DoubleSide }),
    heartMat: new THREE.MeshStandardMaterial({ color: '#e2dcae', roughness: .7 }),
    hollowMat: new THREE.MeshStandardMaterial({ color: '#4a3a24', roughness: 1 }),
  };
  return shared;
}
// The same rosette as the world's Puya (plant-art.js): 39 keeled leaves on a
// golden-angle spiral. Each leaf is five vertices, recomputed when the plant's
// condition changes, so one mesh per plant can still show parted, torn and
// dried leaves.
const LEAVES = 39, GOLDEN = Math.PI * (3 - Math.sqrt(5));
const INK = { young: new THREE.Color('#7f9889'), old: new THREE.Color('#768371'), dry: new THREE.Color('#99805c'), base: new THREE.Color('#414e43'), tip: new THREE.Color('#a8ad91'), dryTip: new THREE.Color('#ae9976') };
function rosetteGeometry() {
  const g = new THREE.BufferGeometry(), index = [];
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(LEAVES * 15), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(LEAVES * 15), 3));
  for (let i = 0; i < LEAVES; i++) { const o = i * 5; index.push(o, o + 1, o + 2, o, o + 2, o + 3, o + 1, o + 4, o + 2, o + 2, o + 4, o + 3); }
  g.setIndex(index);
  return g;
}

export function createFoodField(scene, world) {
  const group = new THREE.Group();
  group.name = 'Wildlife Lab food plants';
  scene.add(group);
  const plants = new Map();
  let nextId = 1, now = 0;

  function add(x, z, opts = {}) {
    const a = sharedAssets(), y = world.sampleHeight(x, z), scale = opts.scale ?? (1 + Math.random() * .35);
    const id = opts.id ?? `puya-${nextId++}`;
    const root = new THREE.Group(); root.name = `Puya ${id}`; root.position.set(x, y, z); root.scale.setScalar(scale);
    root.rotation.y = Math.random() * TAU;
    const leaves = [];
    for (let i = 0; i < LEAVES; i++) {
      const age = Math.sqrt((i + .5) / LEAVES);
      leaves.push({ az: i * GOLDEN, age, dryBase: age > .87 && Math.random() > .34 });
    }
    const rosette = new THREE.Mesh(rosetteGeometry(), a.leafMat); rosette.name = 'Puya leaves'; root.add(rosette);
    const heart = new THREE.Mesh(a.heart, a.heartMat); heart.position.y = .1; heart.scale.set(.08, .11, .08); root.add(heart);
    const hollow = new THREE.Mesh(a.hollow, a.hollowMat); hollow.position.y = .03; hollow.visible = false; root.add(hollow);
    const fragments = [];
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(a.fragment, a.deadMat); f.visible = false; f.position.y = .02; root.add(f); fragments.push(f);
    }
    group.add(root);
    const plant = {
      id, x, z, y, scale, origin:opts.origin ?? 'Wildlife Lab', root, leaves, rosette, heart, hollow, fragments, food: 1, parted: 0, partSide: 0,
      reservedBy: null, reservedAt: -Infinity, visits: 0,
      get condition() { return conditionOf(plant); },
      // The basal heart, where a bear bites.
      edible(out = new THREE.Vector3()) { return out.set(x, y + .1 * scale, z); },
    };
    plants.set(id, plant);
    restoreHeart(plant);
    refresh(plant);
    return plant;
  }

  function addFlower(x, z, flower, startMeal, opts = {}) {
    const y = world.sampleHeight(x, z), id = opts.id ?? `puya-${nextId++}`;
    const root = flower.root;
    root.position.set(x, y, z);
    group.add(root);
    root.updateMatrixWorld(true);
    const plant = { id, x, y, z, root, flower, startMeal, food: 1, parted: 0, visits: 0,
      reservedBy: null, reservedAt: -Infinity, origin: opts.origin ?? 'Wildlife Lab',
      get condition() { return flower.detached && plant.food > .08 ? 'broken stalk' : conditionOf(plant); },
      edible(out = new THREE.Vector3()) { return flower.getBitePoint(out); },
    };
    plants.set(id, plant);
    restoreHeart(plant);
    return plant;
  }

  function restoreHeart(p){
    if(p.origin!=='Field' || !world.habitats)return;
    const memory=world.habitats.site('heart',p);
    if(memory.growth<1){
      p.recovering=true;
      p.food=0;
      if(p.flower)p.flower.setBroken(true);
      grow(p,memory.growth);
    }
  }
  function grow(p,growth){
    if(growth>=1){
      p.recovering=false;
      p.scraps?.dispose();
      p.scraps=null;
      p.food=1;p.parted=0;
      p.flower?.reset();
      refresh(p);
    }else if(p.flower){
      // Leave the fallen stem and scraps to settle before a new spike rises.
      if(growth<.36 && p.flower.detached)return;
      if(p.flower.detached)p.flower.reset();
      const t=THREE.MathUtils.smoothstep(growth,.36,1);
      p.flower.top.visible=t>0;
      p.flower.top.scale.set(.52+.48*t,t,.52+.48*t);
      p.flower.setBroken(!t);
    }else{
      p.food=growth;
      p.parted=1-growth;
      refresh(p);
    }
  }

  // Approach positions: around the plant at the animal's feeding reach, on
  // walkable ground, nearest to where the animal stands first.
  function approaches(plant, reach, from, walkable) {
    const out = [];
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * TAU, x = plant.x + Math.sin(a) * reach, z = plant.z - Math.cos(a) * reach;
      if (!walkable(x, z)) continue;
      // Facing the heart from here.
      out.push({ x, z, y: world.sampleHeight(x, z), heading: Math.atan2(plant.x - x, -(plant.z - z)), azimuth: a });
    }
    return out.sort((p, q) => Math.hypot(p.x - from.x, p.z - from.z) - Math.hypot(q.x - from.x, q.z - from.z));
  }

  function available(plant, owner, ownerAlive = () => true) {
    if (plant.recovering || plant.food <= .08 || plant.flower?.detached) return false;
    if (!plant.reservedBy || plant.reservedBy === owner) return true;
    // Stale reservations: the owner vanished or stopped renewing.
    return now - plant.reservedAt > STALE || !ownerAlive(plant.reservedBy);
  }
  function reserve(plant, owner) { plant.reservedBy = owner; plant.reservedAt = now; plant.visits++; }
  function renew(plant, owner) { if (plant.reservedBy === owner) plant.reservedAt = now; }
  function release(plant, owner) { if (plant && plant.reservedBy === owner) { plant.reservedBy = null; plant.reservedAt = -Infinity; } }
  function releaseAll(owner) { for (const p of plants.values()) release(p, owner); }

  // Damage from the side the bear works on: leaves there part and flatten,
  // inner leaves go, the heart shrinks to an exposed brown hollow.
  function disturb(plant, amount, azimuth) {
    if (plant.parted < .01) plant.partSide = azimuth - plant.root.rotation.y;
    plant.parted = Math.min(1, plant.parted + amount);
    refresh(plant);
  }
  function eat(plant, amount) {
    plant.food = Math.max(0, plant.food - amount);
    plant.parted = Math.max(plant.parted, .6);
    refresh(plant);
  }
  function refresh(p) {
    if (p.flower) { p.flower.setConsumed(1 - p.food); return; }
    const a = sharedAssets(), eaten = 1 - p.food;
    const pos = p.rosette.geometry.attributes.position, col = p.rosette.geometry.attributes.color;
    const v = (k, x, y, z, c) => { pos.setXYZ(k, x, y, z); col.setXYZ(k, c.r, c.g, c.b); };
    const tmp = new THREE.Color(), tipC = new THREE.Color();
    p.leaves.forEach((leaf, i) => {
      const { az, age } = leaf, o = i * 5;
      // Torn out: the youngest leaves around the heart go first.
      if (age < eaten * .92) { for (let k = 0; k < 5; k++) v(o + k, 0, .02, 0, INK.dry); return; }
      const facing = Math.max(0, Math.cos(az - p.partSide)), open = p.parted * facing ** 1.5;
      const ox = Math.cos(az), oz = Math.sin(az), sx = -oz, sz = ox;
      // Parted leaves fold outward and down; everything droops as the heart is eaten.
      const reach = (.08 + .66 * age * age) * (1 + open * .35), lift = (.78 - .39 * age) * (1 - open * .75) * (1 - eaten * .25);
      const bx = ox * reach * .46, bz = oz * reach * .46, by = lift * (.48 + .42 * age);
      const tx = ox * reach, tz = oz * reach, ty = Math.max(.02, lift * (1.13 - .82 * age * age));
      const w = .016 + .025 * age, dry = leaf.dryBase || open > .5 || eaten > .45 && age > .6;
      const ink = tmp.copy(dry ? INK.dry : age > .68 ? INK.old : INK.young);
      v(o, ox * .06 * age, 0, oz * .06 * age, INK.base);
      v(o + 1, bx - sx * w, by, bz - sz * w, tipC.copy(ink).multiplyScalar(.72));
      v(o + 2, bx, by + .029, bz, tipC.copy(ink).multiplyScalar(1.14));
      v(o + 3, bx + sx * w, by, bz + sz * w, tipC.copy(ink).multiplyScalar(.91));
      v(o + 4, tx, ty, tz, dry ? INK.dryTip : INK.tip);
    });
    pos.needsUpdate = true; col.needsUpdate = true;
    p.rosette.geometry.computeVertexNormals(); p.rosette.geometry.computeBoundingSphere();
    const heart = Math.max(0, 1 - eaten * 1.15);
    p.heart.visible = heart > .05;
    p.heart.scale.set(.08 * (.4 + .6 * heart), .11 * heart, .08 * (.4 + .6 * heart));
    p.hollow.visible = p.parted > .3 || eaten > .1;
    p.hollow.scale.setScalar(.6 + eaten * .8);
    // Torn leaf pieces scattered on the worked side.
    p.fragments.forEach((f, i) => {
      f.visible = eaten > .15 + i * .15;
      const a2 = p.partSide + (i - 2) * .35;
      f.position.set(Math.sin(a2) * (.45 + i * .07), .02, -Math.cos(a2) * (.45 + i * .07));
      f.rotation.y = a2 + i;
    });
  }

  function reset(origin) {
    for (const p of plants.values()) {
      if (origin && origin !== p.origin) continue;
      if(p.recovering && world.habitats)world.habitats.site('heart',p).growth=1;
      p.recovering=false;
      p.scraps?.dispose(); p.scraps = null; p.flower?.reset(); p.food = 1; p.parted = 0; p.reservedBy = null; p.reservedAt = -Infinity; p.visits = 0; refresh(p); }
  }
  function remove(plant) {
    plant.scraps?.dispose();
    if (plant.flower) plant.flower.dispose();
    else { plant.root.removeFromParent(); plant.rosette.geometry.dispose(); }
    plants.delete(plant.id);
  }
  function clear(origin) {
    for (const p of [...plants.values()]) if (!origin || (p.origin ?? 'Wildlife Lab') === origin) remove(p);
  }
  function update(dt) {
    now += dt;
    for (const p of plants.values()) {
      if (p.scraps && p.scrapTime < 23) {
        p.scrapTime += dt; p.scraps.update(p.scrapTime);
      }
      if (p.origin!=='Field' || !world.habitats || !dt)continue;
      if (!p.recovering && p.food>.08 && !p.flower?.detached)continue;
      const memory=world.habitats.site('heart',p);
      if (!p.recovering || p.reservedBy) {
        if(!p.recovering)memory.visits++;
        p.recovering=true;
        memory.growth=0;
      } else grow(p,memory.growth);
    }
  }
  function dispose() { clear(); group.removeFromParent(); }
  return {
    group, add, addFlower, approaches, available, reserve, renew, release, releaseAll, disturb, eat, reset, remove, clear, update, dispose,
    get plants() { return [...plants.values()]; }, get now() { return now; },
  };
}
