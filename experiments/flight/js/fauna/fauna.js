import * as THREE from '../../vendor/three.module.js';
import { FAUNA, MANDATORY, profileFor, ACTIONS } from './species.js';
import { createVisual } from './visuals.js';
import { createFoodField } from './food.js';
import * as brain from './brain.js';

// The Wildlife Lab's large animals: spawning, model swaps, presets, the
// optional normal-scene roster, debug markers and the follow-camera interface.
// An animal is identity + behaviour; its visual can be replaced at any time.

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const headingTo = (dx, dz) => Math.atan2(dx, -dz);
const VISIBLE = 220;

export function createFauna(scene, world, options = {}) {
  const group = new THREE.Group(); group.name = 'Wildlife Lab animals'; scene.add(group);
  const food = createFoodField(scene, world);
  const base = options.base ?? new URL('../../data/fauna/', import.meta.url);
  const animals = [];
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  let manifest = options.manifest ?? null, roster = options.roster ?? null, nextId = 1;
  let paused = false, timeScale = 1, calm = false, quality = 'low', cap = options.cap ?? 8, pinned = null;
  const debug = { labels: false, targets: false, contacts: false, bounds: false, reservations: false };
  const observer = { x: 0, y: 0, z: 0, vx: 0, vz: 0, ready: false };
  const ready = (manifest ? Promise.resolve() : fetch(new URL('models.json', base)).then(r => r.json()).then(m => { manifest = m; }))
    .then(() => roster || options.roster === false ? null : fetch(new URL('roster.json', base)).then(r => r.ok ? r.json() : null).then(r => { roster = r; }).catch(() => {}));

  /* ------------------------------------------------------- ground queries */
  const half = () => Math.min(world.width, world.depth) / 2 - 70;
  // The terrain grid has a flat lake at surface height and no bathymetry.
  // Giving the motion engine that same height twice strands every swimmer.
  // Use an illustrative water column only for the Lab's catalog previews.
  const water = (x, z) => world.sampleWaterLevel?.(x, z) ?? null;
  function swimBed(x, z) {
    const surface = water(x, z);
    return surface === null ? world.sampleHeight(x, z) : surface - 4;
  }
  function walkable(x, z, profile) {
    if (Math.abs(x) > world.width / 2 - 70 || Math.abs(z) > world.depth / 2 - 70) return false;
    // Swimmers keep to open water, clear of the shore.
    if (profile?.plan === 'swimming') return [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].every(([dx, dz]) => world.sampleWater(x + dx, z + dz));
    if (world.sampleWater(x, z)) return false;
    const h = world.sampleHeight(x, z);
    // Rock tops count as ground in sampleHeight; animals don't climb boulders.
    if (world.sampleBase && h - world.sampleBase(x, z) > .3) return false;
    const slope = Math.max(Math.abs(world.sampleHeight(x + 1, z) - world.sampleHeight(x - 1, z)), Math.abs(world.sampleHeight(x, z + 1) - world.sampleHeight(x, z - 1))) / 2;
    return slope < (profile?.maxSlope ?? .8);
  }
  function pathClear(x0, z0, x1, z1, profile) {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 2));
    for (let i = 1; i <= n; i++) if (!walkable(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, profile)) return false;
    return true;
  }
  const alive = id => animals.some(a => a.id === id && !a.removed);
  const ctx = () => ({ world, food, animals, observer: observer.ready ? observer : null, walkable, pathClear, alive, calm, tmp, tmp2 });

  /* ---------------------------------------------------------- providers */
  function providersFor(speciesId) {
    if (manifest?.[speciesId]) return manifest[speciesId].providers;
    return { procedural: { type: 'procedural', label: `Procedural ${speciesId}`, species: speciesId, quality, credit: 'threejs-procedural-animals, MIT, Majid Manzarpour' } };
  }
  function defaultProvider(speciesId) { return manifest?.[speciesId]?.default ?? 'procedural'; }

  async function spawn(speciesId, opts = {}) {
    await ready;
    // The cap limits Lab encounters; the roster places its own fixed numbers.
    if ((opts.source ?? 'lab') === 'lab' && animals.filter(a => a.source === 'lab').length >= cap) return { error: `Population cap (${cap}) reached. Remove an animal or raise the cap.` };
    const profile = profileFor(speciesId);
    let { x, z } = opts;
    if (!walkable(x, z, profile)) {
      const spot = profile.plan === 'swimming' ? findWater(x, z, 300, profile) : findNear(x, z, 12, profile);
      if (!spot) return { error: profile.plan === 'swimming' ? 'No lake within 300 m for a swimmer.' : 'No walkable ground there.' };
      ({ x, z } = spot);
    }
    const a = {
      id: `${speciesId}-${nextId++}`, speciesId, profile, x, z, y: world.sampleHeight(x, z),
      heading: opts.heading ?? rand(0, TAU), speed: 0, pitch: 0, roll: 0, state: 'idle', stateT: 0, stateMin: 0, duration: 1,
      vary: { speed: rand(.9, 1.1), timing: rand(.8, 1.25), wary: rand(.85, 1.15) },
      home: opts.home ?? { x, z, r: 25 }, herd: opts.herd ?? null, think: rand(0, brain.THINK_INTERVAL),
      member: opts.member, seed: opts.member?.seed ?? opts.seed ?? nextId * 7, source: opts.source ?? 'lab', spawnSpec: { speciesId, ...opts, x, z }, loadError: null, removed: false,
    };
    a.herd?.push(a);
    // A placeholder is usable at once; the chosen model replaces it when ready.
    const shape = FAUNA[speciesId] ? speciesId : 'deer';
    a.visual = createVisual({ type: 'articulated', shape, label: 'Loading placeholder', temporary: true }, {});
    a.providerId = 'placeholder';
    a.visual.setTransform(a.x, a.y, a.z, a.heading);
    group.add(a.visual.object);
    animals.push(a);
    brain.enter(a, 'idle', ctx(), { duration: 1 });
    const provider = opts.provider ?? defaultProvider(speciesId);
    const loading = setProvider(a, provider, opts.providerConfig ?? null);
    if (opts.wait) await loading;
    return { animal: a, loading };
  }

  // Replace the visual, keeping identity, position, heading, state and goal.
  // The new model must load before the old one goes; a failure leaves the
  // animal on its current model with the error recorded.
  async function setProvider(a, providerId, configOverride = null) {
    const config = configOverride ?? providersFor(a.speciesId)[providerId];
    if (!config) { a.loadError = `No provider "${providerId}" for ${a.speciesId}.`; return false; }
    a.pending?.dispose();
    const visual = createVisual(config.type === 'procedural' ? { ...config, quality: config.quality ?? quality } : config, {
      base, position: { x: a.x, y: a.y, z: a.z }, heading: a.heading, seed: a.seed, quality,
      member: a.member, meshQuality: a.member ? 'medium' : undefined,
      ground: a.profile.plan === 'swimming' ? swimBed : (x, z) => world.sampleHeight(x, z), water,
    });
    a.pending = visual; a.loadingProvider = providerId;
    try { await visual.ready; } catch (error) {
      if (a.pending === visual) { a.pending = null; a.loadingProvider = null; }
      visual.dispose();
      if (!/disposed/.test(error.message)) a.loadError = `${config.label ?? providerId} failed: ${error.message}`;
      return false;
    }
    if (a.removed || a.pending !== visual) { visual.dispose(); return false; }
    a.pending = null; a.loadingProvider = null; a.loadError = null;
    const old = a.visual;
    if (a.meal) { brain.abandonFood(a, ctx(), 'model changed'); brain.enter(a, 'idle', ctx()); }
    old.stopAction?.();
    group.add(visual.object);
    a.visual = visual; a.providerId = providerId; a.providerConfig = config; a.acting = null;
    if (!visual.ownsLocomotion) visual.setTransform(a.x, a.y, a.z, a.heading, a.pitch, a.roll);
    visual.setQuality?.(quality);
    old.dispose();
    return true;
  }

  function remove(a) {
    if (!a || a.removed) return;
    if (a.meal) brain.abandonFood(a, ctx(), 'bear removed');
    a.removed = true;
    food.releaseAll(a.id);
    a.pending?.dispose(); a.visual.dispose();
    if (a.herd) a.herd.splice(a.herd.indexOf(a), 1);
    animals.splice(animals.indexOf(a), 1);
    if (pinned === a) pinned = null;
  }
  function removeAll(source = null) { for (const a of [...animals]) if (!source || a.source === source) remove(a); }
  // Reset: plants restored, animals back where they were spawned, idle.
  async function reset() {
    const specs = animals.filter(a => a.source === 'lab').map(a => ({ ...a.spawnSpec, provider: a.providerId === 'placeholder' ? undefined : a.providerId,
      providerConfig: a.providerId === 'placeholder' ? a.spawnSpec.providerConfig : a.providerConfig, herdKey: a.herdKey }));
    removeAll('lab');
    for (const a of animals) if (a.plant) {
      brain.abandonFood(a, ctx(), 'patch reset'); brain.enter(a, 'idle', ctx());
    }
    food.reset();
    const herds = {};
    for (const s of specs) {
      const herd = s.herdKey ? (herds[s.herdKey] ??= []) : null;
      const { animal } = await spawn(s.speciesId, { ...s, herd });
      if (!animal) continue;
      animal.herdKey = s.herdKey;
      animal.resumeFeeding = s.seekPuya;
    }
  }

  function findWater(x, z, radius, profile) {
    for (let r = 10; r <= radius; r += 10) for (let k = 0; k < 16; k++) {
      const a = k / 16 * TAU, px = x + Math.sin(a) * r, pz = z - Math.cos(a) * r;
      if (walkable(px, pz, profile)) return { x: px, z: pz };
    }
    return null;
  }
  function findNear(x, z, radius, profile) {
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * radius, px = x + Math.sin(a) * d, pz = z - Math.cos(a) * d;
      if (walkable(px, pz, profile)) return { x: px, z: pz };
    }
    return null;
  }
  // An open, gently sloping site ahead of the observer for an encounter.
  function findSite(from, heading, { distance = 26, radius = 12 } = {}) {
    let best = null;
    for (let i = 0; i < 48; i++) {
      const h = heading + rand(-.9, .9), d = distance * rand(.7, 1.4);
      const x = from.x + Math.sin(h) * d, z = from.z - Math.cos(h) * d;
      if (!walkable(x, z, { maxSlope: .35 })) continue;
      let good = 0;
      for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; if (walkable(x + Math.sin(a) * radius, z - Math.cos(a) * radius, { maxSlope: .45 })) good++; }
      const score = good - Math.abs(d - distance) * .05;
      if (!best || score > best.score) best = { x, z, score };
      if (good === 12) break;
    }
    return best;
  }

  /* -------------------------------------------------------------- presets */
  async function presetGrazing(from, heading) {
    // Just beyond the deer's alert distance, so the group starts out relaxed.
    const site = findSite(from, heading, { distance: 42, radius: 16 });
    if (!site) return { error: 'No open ground ahead. Turn toward flatter páramo and try again.' };
    const groups = [['deer', 2, 'procedural'], ['horse', 2, null], ['llama', 3, 'quaternius']];
    const results = [];
    let skipped = 0;
    for (const [id, n, provider] of groups) {
      const herd = [], herdKey = `${id}-${Date.now()}`, cx = site.x + rand(-8, 8), cz = site.z + rand(-8, 8);
      for (let i = 0; i < n; i++) {
        // The two horses use different models: one procedural, one glTF.
        const p = id === 'horse' ? (i === 0 ? 'procedural' : 'quaternius') : provider;
        const r = await spawn(id, { x: cx + rand(-4, 4), z: cz + rand(-4, 4), herd, provider: p, home: { x: site.x, z: site.z, r: 22 } });
        if (r.animal) { r.animal.herdKey = herdKey; results.push(r.animal); } else skipped++;
      }
    }
    return { site, animals: results, warning: skipped ? `${skipped} animal(s) not added: the population cap is ${cap}.` : null };
  }
  async function prepareBearPatch(provider = defaultProvider('bear')) {
    if (providersFor('bear')[provider]?.species !== 'spectacled-bear') return food.add;
    const { loadFloweringPuya, startMeal } = await import('./bear-puya/field.js');
    const createFlower = await loadFloweringPuya();
    return (x, z, opts) => food.addFlower(x, z, createFlower(), startMeal, opts);
  }
  async function presetBearPuya(from, heading, { bears = 1 } = {}) {
    // Beyond the bear's alert distance from the hiker; Follow brings the camera close.
    const site = findSite(from, heading, { distance: 34, radius: 10 });
    if (!site) return { error: 'No open ground ahead. Turn toward flatter páramo and try again.' };
    if (animals.filter(a => a.source === 'lab').length >= cap) return { error: 'Population cap reached. Remove an animal or raise the cap.' };
    let addPlant;
    try { addPlant = await prepareBearPatch(); }
    catch (error) { return { error: 'Could not load the flowering puya: ' + error.message }; }
    const patch = [];
    for (let i = 0; i < 6 && patch.length < 5; i++) {
      const spot = i === 0 ? site : findNear(site.x, site.z, 5, { maxSlope: .45 });
      if (spot && patch.every(p => Math.hypot(p.x - spot.x, p.z - spot.z) > 2.2)) patch.push(addPlant(spot.x, spot.z));
    }
    const out = [];
    for (let b = 0; b < bears; b++) {
      // Bears start on the far side of the patch, walking toward it and the hiker.
      const h = heading + (b ? 1.1 : -.35), start = findNear(site.x + Math.sin(h) * 13, site.z - Math.cos(h) * 13, 4, FAUNA.bear) ?? site;
      const r = await spawn('bear', { x: start.x, z: start.z, heading: headingTo(site.x - start.x, site.z - start.z), home: { x: site.x, z: site.z, r: 18 }, wait: true, seekPuya: true, herdKey: 'bears' });
      if (r.animal) out.push(r.animal);
    }
    if (!out.length || out.every(a => a.loadError)) {
      for (const a of out) remove(a);
      for (const p of patch) food.remove(p);
      return { error: 'The bear could not be placed. Try an open patch of ground again.' };
    }
    // Start the demonstration straight away rather than waiting for chance.
    for (const a of out) brain.request(a, 'feed', ctx());
    return { site, plants: patch, animals: out };
  }

  /* --------------------------------------------------------------- roster */
  // Only explicitly configured animals enter the normal scene, near the player.
  let rosterClock = 0;
  const view = new THREE.Frustum(), clip = new THREE.Matrix4(), bounds = new THREE.Sphere();
  // Walking into a group and choosing it from the journal can happen together.
  // Share one loading job per group and give each member a stable appearance.
  async function populate(entry) {
    if (entry.spawning) return entry.spawning;
    const live = animals.filter(a => a.rosterKey === entry.id);
    if (live.length) return live;
    const herd = [];
    entry.spawning = (async () => {
      const profile = profileFor(entry.species);
      for (let i = 0; i < (entry.members?.length ?? entry.count ?? 1); i++) {
        const member = entry.members?.[i];
        const spot = member
          ? { x:entry.at[0]+member.offset[0], z:entry.at[1]+member.offset[1] }
          : findNear(entry.at[0], entry.at[1], entry.radius ?? 15, profile);
        if (!spot) continue;
        const r = await spawn(entry.species, { ...spot, herd, member, heading: member?.heading,
          provider: entry.provider, source: 'roster', home: { x: entry.at[0], z: entry.at[1], r: entry.radius ?? 25 } });
        if (!r.animal) continue;
        r.animal.rosterKey = entry.id;
        r.animal.encounter = entry.encounter;
        // Bound worker fan-out on the trail. The second visit uses cached meshes.
        if (member) {
          r.animal.order = i;
          await r.loading;
          if (!r.animal.removed && !r.animal.loadError) {
            // Hold the first lookout pose long enough to frame a photograph.
            brain.enter(r.animal, member.role === 'Doe' ? 'scan' : 'graze', ctx(), {duration: 5+i});
            entry.onMember?.(r.animal);
          }
        }
      }
      if (entry.puya) {
        const addPlant = await prepareBearPatch(entry.provider);
        if (herd.some(a => !a.removed)) for (let i = 0; i < entry.puya; i++) {
          const s = findNear(entry.at[0], entry.at[1], 8, { maxSlope: .45 });
          if (s) addPlant(s.x, s.z, { id: entry.id+'-puya-'+i, origin: 'Field' });
        }
      }
      return herd;
    })();
    try { return await entry.spawning; } finally { entry.spawning = null; }
  }
  function meadowAnimals() {
    return animals.filter(a => a.encounter === 'meadow' && !a.pending && !a.loadError)
      .sort((a,b) => a.speciesId.localeCompare(b.speciesId) || a.order-b.order);
  }
  async function meadow() {
    await ready;
    if (!roster?.enabled) return null;
    const entries = roster.entries.filter(entry => entry.encounter === 'meadow');
    // Begin watching as soon as the first deer is ready. Other animals
    // continue loading in the same jobs that serve the ordinary trail.
    const first = entries.find(entry => entry.species === 'deer');
    const existing = meadowAnimals()[0];
    const opening = new Promise(resolve => {
      if (existing) resolve(existing);
      else if (first) first.onMember = resolve;
    });
    const all = Promise.all(entries.map(populate)).then(() => meadowAnimals()[0]);
    try { return await Promise.race([opening, all]); }
    finally { if (first) first.onMember = null; }
  }
  function manageRoster() {
    if (!roster?.enabled || !observer.ready) return;
    for (const entry of roster.entries ?? []) {
      const d = Math.hypot(entry.at[0] - observer.x, entry.at[1] - observer.z);
      const live = animals.filter(a => a.rosterKey === entry.id);
      if (d < (entry.spawnWithin ?? 450) && !live.length && !entry.spawning) {
        populate(entry).catch(error => console.warn('Could not place wildlife at ' + entry.id, error));
      } else if (d > (entry.despawnBeyond ?? 650) && live.length && !entry.spawning &&
                 !(entry.encounter && entry.encounter === pinned?.encounter)) {
        for (const a of live) remove(a);
        for (const p of food.plants) if (p.id.startsWith(`${entry.id}-puya`)) food.remove(p);
      }
    }
  }

  /* ---------------------------------------------------------------- update */
  let lastUpdateMs = 0;
  function update(dt, state) {
    const t0 = performance.now();
    const o = state.observer;
    if (o) {
      if (observer.ready && state.frameDt > 0) {
        observer.vx += ((o.x - observer.x) / state.frameDt - observer.vx) * .2;
        observer.vz += ((o.z - observer.z) / state.frameDt - observer.vz) * .2;
      }
      if (Math.hypot(o.x - observer.x, o.z - observer.z) > 50) observer.vx = observer.vz = 0;
      observer.x = o.x; observer.y = o.y; observer.z = o.z; observer.ready = true;
    }
    rosterClock -= dt;
    if (rosterClock <= 0 && !state.deferRoster) { rosterClock = 1; manageRoster(); }
    const step = paused ? 0 : Math.min(dt, .1) * timeScale;
    food.update(step);
    const c = ctx(), cam = state.camera?.position;
    const cull = state.camera?.isPerspectiveCamera;
    if (cull) view.setFromProjectionMatrix(clip.multiplyMatrices(state.camera.projectionMatrix, state.camera.matrixWorldInverse));
    for (const a of [...animals]) {
      if (a.removed) continue;
      // Hold still while a self-moving model loads, so it appears where we are.
      if (a.pending?.ownsLocomotion && a.state !== 'flee') {
        if (a.member) a.visual.object.visible = false;
        if (!a.meal) { a.visual.setGait?.(0); a.visual.update(step); }
        else food.renew(a.plant, a.id);
        continue;
      }
      if (step > 0 && a.resumeFeeding) {
        a.resumeFeeding = false;
        brain.request(a, 'feed', c);
      }
      a.think -= step;
      if (a.think <= 0 && step > 0) { a.think = brain.THINK_INTERVAL * a.vary.timing; brain.think(a, c); }
      const animated = step > 0 && brain.step(a, step, c);
      const distance = cam ? Math.hypot(a.x-cam.x, a.y-cam.y, a.z-cam.z) : 0;
      const far = distance > VISIBLE;
      // The procedural fur meshes opt out of automatic culling because
      // the skeleton moves in world space. Cull the whole rig together.
      bounds.center.set(a.x,a.y+a.profile.body*.5,a.z);
      bounds.radius = a.profile.body*1.6;
      const outside = cull && a.member && a !== pinned && distance > 5 && !view.intersectsSphere(bounds);
      a.visual.object.visible = !far && !outside && !(a.member && a.providerId === 'placeholder');
      if (a.visual.kind === 'procedural') {
        const close = a === pinned && state.detail !== 'low';
        const tier = close ? (state.detail === 'high' ? 'high' : 'medium') : distance > 6 ? 'crowd' : quality;
        a.visual.setQuality(tier);
      }
      // Distant animals still behave but skip most of their animation work.
      if (animated || a.meal) continue;
      if (!far) a.visual.update(step);
      else if ((a.farClock = (a.farClock ?? 0) + step) > .25) { a.visual.update(a.farClock); a.farClock = 0; }
      // The lake shader is opaque. Show the swimmer at the waterline while
      // retaining the rig's actual depth and the shoreline constraints.
      if (a.profile.plan === 'swimming' && a.visual.ownsLocomotion && a.visual.position) {
        const p = a.visual.position;
        a.visual.object.position.y = Math.max(0, (water(p.x, p.z) ?? p.y) - p.y);
      }
    }
    updateDebug();
    lastUpdateMs = lastUpdateMs * .9 + (performance.now() - t0) * .1;
  }

  /* ---------------------------------------------------------------- debug */
  const debugGroup = new THREE.Group(); debugGroup.name = 'Wildlife Lab debug'; scene.add(debugGroup);
  const dot = (color, r) => new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: .9 }));
  const pools = { mouth: [], paw: [], foot: [], target: [], ring: [], box: [] };
  function pooled(kind, i, make) { const list = pools[kind]; if (!list[i]) { list[i] = make(); list[i].renderOrder = 10; debugGroup.add(list[i]); } list[i].visible = true; return list[i]; }
  function updateDebug() {
    for (const list of Object.values(pools)) for (const o of list) o.visible = false;
    debugGroup.visible = Object.values(debug).some(Boolean);
    if (!debugGroup.visible) return;
    let feet = 0, lines = 0;
    animals.forEach((a, i) => {
      if (debug.contacts) {
        if (a.visual.attachment('mouth', tmp)) pooled('mouth', i, () => dot(0xff3b30, .06)).position.copy(tmp);
        if (a.profile.feeding && a.visual.attachment('paw', tmp)) pooled('paw', i, () => dot(0xff9f0a, .05)).position.copy(tmp);
        for (const f of a.visual.feet?.([]) ?? []) pooled('foot', feet++, () => dot(0x0a84ff, .04)).position.copy(f);
      }
      if (debug.targets) {
        const t = a.approach && ['approach', 'align', 'investigate', 'manipulate', 'feed'].includes(a.state) ? a.approach : a.target;
        if (t) {
          const line = pooled('target', lines++, () => new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffd60a, depthTest: false })));
          line.geometry.attributes.position.setXYZ(0, a.x, a.y + .3, a.z);
          line.geometry.attributes.position.setXYZ(1, t.x, world.sampleHeight(t.x, t.z) + .3, t.z);
          line.geometry.attributes.position.needsUpdate = true;
        }
      }
      if (debug.bounds) {
        const box = pooled('box', i, () => new THREE.Box3Helper(new THREE.Box3(), 0x64d2ff));
        box.box.setFromObject(a.visual.object);
      }
    });
    if (debug.reservations || debug.targets) food.plants.forEach((p, i) => {
      const ring = pooled('ring', i, () => new THREE.Mesh(new THREE.RingGeometry(.55, .65, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x30d158, depthTest: false, transparent: true, opacity: .8 })));
      ring.position.set(p.x, p.y + .05, p.z);
      ring.material.color.set(p.food <= .08 ? 0x8e8e93 : p.reservedBy ? 0xff375f : 0x30d158);
    });
  }

  /* ------------------------------------------------------ watch interface */
  const actionLabels = { idle: 'Stand', walk: 'Walk', run: 'Run', graze: 'Graze', feed: 'Feed', sniff: 'Sniff', manipulate: 'Paw at plant', alert: 'Alert', rest: 'Rest', groom: 'Groom', thump: 'Thump' };
  function actionLabel(a, action) {
    if (a.profile.plan === 'swimming') {
      if (action === 'walk') return 'Swim';
      if (action === 'run') return 'Swim fast';
    }
    return actionLabels[action];
  }
  function activity(a) {
    if (a.meal) return a.meal.state.label;
    if (a.state === 'manual') return actionLabel(a, a.manual.action);
    if (a.state === 'fly') return a.landing ? 'landing' : 'flying';
    if (a.profile.plan === 'swimming') {
      if (a.state === 'wander') return 'swimming';
      if (a.state === 'idle' || a.state === 'scan') return 'holding position in water';
    }
    return brain.STATE_LABELS[a.state] ?? a.state;
  }
  const watch = {
    alive: a => !!a && !a.removed && animals.includes(a),
    describe: a => ({ species: { id: a.speciesId, name: a.profile.name, local: a.profile.local || a.profile.name, latin: a.profile.latin }, activity: activity(a) }),
    viewing: a => ({ yaw: a.speciesId === 'bear' ? 2.05 : 2.17, pitch: a.profile.plan === 'swimming' ? .58 : a.speciesId === 'bear' ? .38 : a.speciesId === 'rabbit' ? .29 : .15, standOff: a.profile.alert.enter * 1.15, camera: a.speciesId === 'fish' ? 1.25 : a.speciesId === 'bear' ? 3.35 : a.speciesId === 'rabbit' ? .89 : a.member?.role === 'Fawn' ? 1.95 : a.speciesId === 'deer' ? 3.2 : Math.max(4, a.profile.body * 3),
      get height() {
        if (a.profile.plan === 'swimming') return Math.max(0, (water(a.x, a.z) ?? a.y) - a.y) + .04;
        return a.member?.role === 'Fawn' ? .42 : a.speciesId === 'rabbit' ? .16 : a.profile.body * .45;
      } }),
    behaviours: a => {
      if (!watch.alive(a)) return [];
      const list = [{ id: 'auto', label: 'Automatic' }];
      if (a.profile.feeding) list.push({ id: 'feed', label: 'Find a Puya' });
      for (const act of ACTIONS) if (act !== 'idle' && act !== 'feed' && a.visual.capabilities[act] && a.visual.capabilities[act] !== 'missing') list.push({ id: act, label: actionLabel(a, act) });
      list.push({ id: 'disturb', label: 'Disturb' });
      return list;
    },
    trigger: (a, id) => {
      if (!watch.alive(a)) return false;
      if (id === 'auto') { brain.abandonFood(a, ctx(), 'auto'); brain.enter(a, 'idle', ctx(), { duration: .5 }); return true; }
      if (id === 'disturb') { brain.disturb(a, ctx()); return true; }
      return brain.request(a, id, ctx());
    },
    targets: (near) => animals.filter(a => !a.removed).sort((p, q) => Math.hypot(p.x - near.x, p.z - near.z) - Math.hypot(q.x - near.x, q.z - near.z)),
    pin: a => { pinned = a; },
    get timeScale() { return timeScale; }, setTimeScale: v => { timeScale = Math.max(.05, Math.min(2, Number(v) || 1)); },
    get calm() { return calm; }, setCalm: v => { calm = !!v; },
  };

  function goal(a) {
    const target = a.state === 'manual' ? a.manual.target : a.approach ?? a.target;
    return target ? { x: target.x, z: target.z } : null;
  }

  function diagnostics() {
    let vertices = 0, triangles = 0;
    for (const a of animals) { const s = a.visual.stats?.() ?? {}; vertices += s.vertices ?? 0; triangles += s.triangles ?? 0; }
    return {
      animals: animals.map(a => ({
        id: a.id, species: a.speciesId, role: a.member?.role, detail: a.visual.animal?.quality, provider: a.providerId, loading: a.loadingProvider, error: a.loadError, state: a.state, source: a.source,
        x: +a.x.toFixed(1), z: +a.z.toFixed(1), speed: +a.speed.toFixed(2), plant: a.plant?.id ?? null,
        goal: goal(a), action: a.state === 'manual' ? a.manual.action : a.acting,
        ...(a.profile.plan === 'flying' ? { landing: !!a.landing, clearance: +(a.y - world.sampleHeight(a.x, a.z)).toFixed(2) } : {}),
        ...(a.profile.plan === 'swimming' ? { overWater: !!world.sampleWater(a.x, a.z), surface: world.sampleWaterLevel?.(a.x, a.z) ?? null, y: a.y } : {}),
        feedingPhase: a.meal?.state.phase ?? null, contact: a.contact, contactDistance: a.contactDistance === undefined ? null : +a.contactDistance.toFixed(2), observer: Number.isFinite(a.observerDistance) ? +a.observerDistance.toFixed(1) : null,
        capabilities: a.visual.capabilities, temporary: !!(a.providerConfig?.temporary ?? a.visual.config?.temporary), log: a.feedLog?.slice(-4),
      })),
      plants: food.plants.map(p => ({ id: p.id, food: +p.food.toFixed(2), condition: p.condition, broken: p.flower?.detached ?? false, reservedBy: p.reservedBy })),
      vertices, triangles, updateMs: +lastUpdateMs.toFixed(2), paused, timeScale, calm, cap, quality,
    };
  }
  function setQuality(q) { quality = q; for (const a of animals) a.visual.setQuality?.(q); }
  function dispose() { removeAll(); food.dispose(); group.removeFromParent(); debugGroup.removeFromParent(); }
  return {
    ready, meadow, meadowAnimals, spawn, setProvider, remove, removeAll, reset, presetGrazing, presetBearPuya, update, diagnostics, dispose, findSite, food, providersFor, defaultProvider,
    request: (a, action) => brain.request(a, action, ctx()), disturb: a => brain.disturb(a, ctx()), watch, debug,
    get animals() { return animals; }, get manifest() { return manifest; },
    get paused() { return paused; }, set paused(v) { paused = !!v; },
    get timeScale() { return timeScale; }, set timeScale(v) { watch.setTimeScale(v); },
    get calm() { return calm; }, set calm(v) { calm = !!v; },
    get cap() { return cap; }, set cap(v) { cap = Math.max(1, Math.min(16, Math.round(v))); },
    get quality() { return quality; }, setQuality, MANDATORY,
  };
}
