import * as THREE from '../../vendor/three.module.js';
import { placementProfile, planBearPatch, planGroup, residentSpots, suitableGround } from './placement.js';
import { FAUNA, MANDATORY, profileFor, ACTIONS } from './species.js';
import { portraitOf } from './mammal-detail.js';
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
  let enabled = true, paused = false, timeScale = 1, calm = false, quality = 'low', cap = options.cap ?? 8, pinned = null;
  const debug = { labels: false, targets: false, contacts: false, bounds: false, reservations: false };
  const observer = { x: 0, y: 0, z: 0, vx: 0, vz: 0, ready: false };
  const ready = (manifest ? Promise.resolve() : fetch(new URL('models.json', base)).then(r => r.json()).then(m => { manifest = m; }))
    .then(() => roster || options.roster === false ? null : fetch(new URL('roster.json', base)).then(r => r.ok ? r.json() : null).then(r => { roster = r; }).catch(() => {}));

  /* ------------------------------------------------------- ground queries */
  function walkable(x, z, profile) {
    if (Math.abs(x - (world.centerX ?? 0)) > world.width / 2 - 70 || Math.abs(z) > world.depth / 2 - 70) return false;
    // Swimmers keep to open water, clear of the shore.
    if (profile?.plan === 'swimming') return [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].every(([dx, dz]) => world.sampleWater(x + dx, z + dz));
    return suitableGround(world, x, z, profile?.maxSlope ?? .8);
  }
  function pathClear(x0, z0, x1, z1, profile) {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 2));
    for (let i = 1; i <= n; i++) if (!walkable(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, profile)) return false;
    return true;
  }
  const alive = id => animals.some(a => a.id === id && !a.removed);
  const ctx = () => ({ world, food, animals, observer: observer.ready && !observer.high ? observer : null, walkable, pathClear, alive, calm, tmp, tmp2 });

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
    if (!Number.isFinite(x) || !Number.isFinite(z)) return { error: 'Choose a point inside the landscape.' };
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
      herdKey: opts.herdKey, batch: opts.batch, member: opts.member, seed: opts.member?.seed ?? opts.seed ?? nextId * 7, source: opts.source ?? 'lab', spawnSpec: { speciesId, ...opts, x, z }, loadError: null, removed: false,
    };
    a.herd?.push(a);
    // Hold a group offstage until all its models are ready.
    a.staging = !!opts.staging;
    const shape = FAUNA[speciesId] ? speciesId : 'deer';
    a.visual = createVisual({ type: 'articulated', shape, label: 'Loading placeholder', temporary: true }, {});
    a.providerId = 'placeholder';
    a.visual.setTransform(a.x, a.y, a.z, a.heading);
    a.visual.object.visible = false;
    group.add(a.visual.object);
    animals.push(a);
    brain.enter(a, 'idle', ctx(), { duration: 1 });
    const provider = opts.provider ?? defaultProvider(speciesId);
    const loading = setProvider(a, provider, opts.providerConfig ?? null);
    if (opts.wait) {
      try { await loading; }
      catch (error) { remove(a); throw error; }
    }
    return { animal: a, loading };
  }

  // Replace the visual, keeping identity, position, heading, state and goal.
  // The new model must load before the old one goes; a failure leaves the
  // animal on its current model with the error recorded.
  async function setProvider(a, providerId, configOverride = null) {
    if (a.removed) return false;
    const config = configOverride ?? providersFor(a.speciesId)[providerId];
    if (!config) { a.loadError = `No provider "${providerId}" for ${a.speciesId}.`; return false; }
    a.pending?.dispose();
    const visual = createVisual(config.type === 'procedural' ? { ...config, quality: config.quality ?? quality } : config, {
      base, plan:a.profile.plan, position: { x: a.x, y: a.y, z: a.z }, heading: a.heading, seed: a.seed, quality,
      member: a.member, meshQuality: a.member ? 'medium' : undefined,
      ground: (x, z) => world.sampleHeight(x, z), water: (x, z) => world.sampleWaterLevel?.(x, z) ?? null,
      canGraze: world.canGraze,
    });
    a.pending = visual; a.loadingProvider = providerId;
    try { await visual.ready; } catch (error) {
      if (a.pending !== visual || a.removed) return false;
      a.pending = null; a.loadingProvider = null;
      visual.dispose();
      if (!/disposed/.test(error.message)) a.loadError = `${config.label ?? providerId} failed: ${error.message}`;
      return false;
    }
    if (a.removed || a.pending !== visual) return false;
    a.pending = null; a.loadingProvider = null; a.loadError = null;
    const old = a.visual;
    if (a.providerId === 'local' && a.providerConfig.url !== config.url) URL.revokeObjectURL(a.providerConfig.url);
    if (a.meal) { brain.abandonFood(a, ctx(), 'model changed'); brain.enter(a, 'idle', ctx()); }
    old.stopAction?.();
    group.add(visual.object);
    if (a.staging) visual.object.visible = false;
    a.visual = visual; a.providerId = providerId; a.providerConfig = config; a.acting = null;
    if (!visual.ownsLocomotion) visual.setTransform(a.x, a.y, a.z, a.heading, a.pitch, a.roll);
    visual.setQuality?.(quality);
    old.dispose();
    return true;
  }

  function remove(a, keepPreview = false) {
    if (!a || a.removed) return;
    if (a.meal) brain.abandonFood(a, ctx(), 'bear removed');
    a.removed = true;
    food.releaseAll(a.id);
    a.pending?.dispose(); a.visual.dispose();
    if (a.providerId === 'local' && !keepPreview) URL.revokeObjectURL(a.providerConfig.url);
    if (a.herd) a.herd.splice(a.herd.indexOf(a), 1);
    animals.splice(animals.indexOf(a), 1);
    if (pinned === a) pinned = null;
  }
  function removeAll(source = null) { for (const a of [...animals]) if (!source || a.source === source) remove(a); }
  const staged = () => animals.filter(a => a.source === 'lab');
  const noSpace = n => staged().length + n > cap ? {error: `This group needs ${n} places. Remove animals or raise the limit of ${cap}.`} : null;

  // Each staged group has a shared identity for cycling and a separate herd
  // per species. Never leave a half-loaded group behind on a model failure.
  async function stage(specs) {
    const error = noSpace(specs.length);
    if (error) return error;
    const batch = Symbol('encounter'), herds = new Map(), added = [];
    try {
      for (const s of specs) {
        const herdKey = s.herdKey ?? s.speciesId;
        if (!herds.has(herdKey)) herds.set(herdKey, []);
        const r = await spawn(s.speciesId, { ...s, herdKey, herd:herds.get(herdKey), batch, wait:true, staging:true });
        if (r.error) throw new Error(r.error);
        const a = r.animal;
        added.push(a);
        if (a.removed || a.providerId === 'placeholder') throw new Error(a.loadError || 'Placement cancelled.');
      }
      for (const a of added) {
        a.staging = false;
        if (a.profile.diet.grass && a.visual.capabilities.graze && a.visual.capabilities.graze !== 'missing')
          brain.enter(a, 'graze', ctx(), {duration:rand(4,9)});
      }
      return { animals:added };
    } catch (error) {
      for (const a of added) remove(a);
      return { error:error.message };
    }
  }

  async function reset() {
    const specs = staged().map(a => ({...a.spawnSpec, seed:a.seed, provider:a.providerId,
      providerConfig:a.providerConfig, herdKey:a.herdKey, batch:a.batch}));
    if (specs.length > cap) return {error:'Raise the limit before resetting these animals.'};
    for (const a of staged()) remove(a,true);
    food.reset('Wildlife Lab');
    const herds = new Map(), restored = [], errors = [];
    for (const s of specs) {
      const key = s.herd;
      if (key && !herds.has(key)) herds.set(key, []);
      const { animal, error } = await spawn(s.speciesId, { ...s, herd:key ? herds.get(key) : null, wait:true, staging:false });
      if (!animal || animal.providerId==='placeholder') {
        if (s.provider==='local') URL.revokeObjectURL(s.providerConfig.url);
        if (animal) remove(animal);
        errors.push(error || animal?.loadError || 'Could not restore that animal.');
        continue;
      }
      animal.resumeFeeding = s.seekPuya;
      restored.push(animal);
    }
    return errors.length ? {error:errors[0]} : {animals:restored};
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
  /* -------------------------------------------------------------- presets */
  async function presetGrazing(from, heading, occupied = animals) {
    const specs = [['deer','procedural'],['deer','procedural'],['horse','procedural'],['horse','quaternius'],
      ['llama','quaternius'],['llama','quaternius'],['llama','quaternius']];
    const error = noSpace(specs.length);
    if (error) return error;
    const plan = planGroup(world,{...from,heading},specs.map(([id])=>placementProfile(id)),
      occupied,42);
    if (!plan) return { error: 'No room for all seven here. Move closer to open páramo and try again.' };
    const home = {...plan.centre,r:22};
    return stage(specs.map(([speciesId,provider],i)=>({speciesId,provider,...plan.spots[i],home})));
  }
  async function prepareBearPatch(provider = defaultProvider('bear')) {
    if (providersFor('bear')[provider]?.species !== 'spectacled-bear') return food.add;
    const { loadFloweringPuya, startMeal } = await import('./bear-puya/field.js');
    const createFlower = await loadFloweringPuya();
    return (x, z, opts) => food.addFlower(x, z, createFlower(), startMeal, opts);
  }
  async function presetBearPuya(from, heading, { bears = 1, occupied = [...animals,...food.plants] } = {}) {
    const error = noSpace(bears);
    if (error) return error;
    await ready;
    const authored = providersFor('bear')[defaultProvider('bear')]?.species === 'spectacled-bear';
    const plan = planBearPatch(world,{...from,heading},bears,occupied,(spot,p)=>
      brain.feedingApproach({...spot,profile:FAUNA.bear},{...p,y:world.sampleHeight(p.x,p.z)},ctx(),authored));
    if (!plan) return {error:'No clear path to a puya here. Try more open ground.'};
    const {centre:site,spots,starts} = plan;
    let addPlant;
    try { addPlant = await prepareBearPatch(); }
    catch (error) { return { error: 'Could not load the flowering puya: ' + error.message }; }
    const result = await stage(starts.map(({x,z,target})=>({
      speciesId:'bear',x,z,heading:headingTo(target.x-x,target.z-z),home:{...site,r:18},seekPuya:true,
    })));
    if (result.error) return result;
    const patch = [];
    try {
      for (const p of spots) patch.push(addPlant(p.x,p.z));
      for (const [i,a] of result.animals.entries()) {
        const plant = patch[spots.indexOf(starts[i].target)];
        if (!brain.seekFood(a,ctx(),{plants:[plant],nearest:true})) throw new Error('Could not reach the puya. Try more open ground.');
      }
      return { site, plants:patch, animals:result.animals };
    } catch (error) {
      for (const a of result.animals) remove(a);
      for (const p of patch) food.remove(p);
      return {error:error.message};
    }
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
      const spots = entry.members ? null : residentSpots(world,entry,animals);
      for (let i = 0; i < (entry.members?.length ?? spots.length); i++) {
        const member = entry.members?.[i];
        const spot = member
          ? { x:entry.at[0]+member.offset[0], z:entry.at[1]+member.offset[1] }
          : spots[i];
        const r = await spawn(entry.species, { ...spot, herd, member, heading: member?.heading,
          provider: entry.provider, source: 'roster', home: { x: entry.at[0], z: entry.at[1], r: entry.radius ?? 25 } });
        if (!r.animal) continue;
        r.animal.rosterKey = entry.id;
        r.animal.encounter = entry.encounter;
        // Bound worker fan-out on the trail. The second visit uses cached meshes.
        r.animal.order = i;
        if (!await r.loading) {
          remove(r.animal);
          continue;
        }
        if (member) {
          // Hold the first lookout pose long enough to frame a photograph.
          brain.enter(r.animal, member.role === 'Doe' ? 'scan' : 'graze', ctx(), {duration: 5+i});
          entry.onMember?.(r.animal);
        }
      }
      if (entry.puya) {
        const addPlant = await prepareBearPatch(entry.provider);
        if (herd.some(a => !a.removed)) {
          const patch = {at:entry.at, species:'puya', radius:Math.min(entry.radius ?? 15,18), count:entry.puya};
          const plants = residentSpots(world,patch,[...animals,...food.plants]);
          plants.forEach((p,i)=>addPlant(p.x,p.z,{id:entry.id+'-puya-'+i,origin:'Field'}));
        }
      }
      return herd;
    })();
    try { return await entry.spawning; } finally { entry.spawning = null; }
  }
  function meadowAnimals() {
    return animals.filter(a => a.encounter === 'meadow' && watch.alive(a))
      .sort((a,b) => a.speciesId.localeCompare(b.speciesId) || a.order-b.order);
  }
  async function meadow(requested) {
    await ready;
    if (!roster?.enabled) return null;
    const entries = roster.entries.filter(entry => entry.encounter === 'meadow');
    // The journal follows a specific clue. Ordinary visits can still start
    // with any resident while the rest of the herd finishes loading.
    const target = () => meadowAnimals().find(animal => !requested || animal.speciesId === requested);
    const first = entries.find(entry => entry.species === (requested ?? 'deer'));
    const existing = target();
    const opening = new Promise(resolve => {
      if (existing) resolve(existing);
      else if (first) first.onMember = resolve;
    });
    const all = Promise.all(entries.map(populate)).then(target);
    try { return await Promise.race([opening, all]); }
    finally { if (first) first.onMember = null; }
  }
  function manageRoster() {
    if (!roster?.enabled || !observer.ready) return;
    for (const entry of roster.entries ?? []) {
      const d = Math.hypot(entry.at[0] - observer.x, entry.at[1] - observer.z);
      const live = animals.filter(a => a.rosterKey === entry.id);
      if (!observer.high && d < (entry.spawnWithin ?? 450) && !live.length && !entry.spawning) {
        populate(entry).catch(error => console.warn('Could not place wildlife at ' + entry.id, error));
      } else if (d > (entry.despawnBeyond ?? 650) && live.length && !entry.spawning &&
                 pinned?.rosterKey !== entry.id && !(entry.encounter && entry.encounter === pinned?.encounter)) {
        for (const a of live) remove(a);
        for (const p of [...food.plants]) if (p.id.startsWith(`${entry.id}-puya`)) food.remove(p);
      }
    }
  }

  /* ---------------------------------------------------------------- update */
  let lastUpdateMs = 0;
  function update(dt, state) {
    if (!enabled) return;
    const t0 = performance.now();
    const o = state.observer;
    if (o) {
      if (observer.ready && state.frameDt > 0) {
        observer.vx += ((o.x - observer.x) / state.frameDt - observer.vx) * .2;
        observer.vz += ((o.z - observer.z) / state.frameDt - observer.vz) * .2;
      }
      if (Math.hypot(o.x - observer.x, o.z - observer.z) > 50) observer.vx = observer.vz = 0;
      observer.x = o.x; observer.y = o.y; observer.z = o.z; observer.ready = true;
      observer.high = !!state.high;
    }
    rosterClock -= dt;
    if (rosterClock <= 0 && !state.deferRoster) { rosterClock = 1; manageRoster(); }
    const step = paused ? 0 : Math.min(dt, .1) * timeScale;
    food.update(step);
    const c = ctx(), cam = state.camera?.position;
    const cull = state.camera?.isPerspectiveCamera;
    const portrait = portraitOf(animals, state.camera, state.studying, pinned);
    if (cull) view.setFromProjectionMatrix(clip.multiplyMatrices(state.camera.projectionMatrix, state.camera.matrixWorldInverse));
    for (const a of [...animals]) {
      if (a.removed || a.staging || a.providerId==='placeholder') continue;
      // Hold still while a self-moving model loads, so it appears where we are.
      if (a.pending?.ownsLocomotion && a.state !== 'flee') {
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
      a.visual.object.visible = !far && !outside && a.providerId !== 'placeholder';
      if (a.visual.kind === 'procedural') {
        const close = a === pinned && state.detail !== 'low';
        // The macro view draws the rest of the herd out of focus. Keep
        // close fur on the subject only, even if another doe crosses it.
        const tier = state.studying ? (a===pinned ? 'low' : 'crowd')
          : close ? (state.detail === 'high' ? 'high' : 'medium') : distance > 6 ? 'crowd' : quality;
        // One projected subject gets a capped eye and fur pass in the
        // field lens. All ordinary-distance and study tiers stay intact.
        const budget = a !== portrait || tier !== 'crowd' ? 0 :
          state.detail === 'low' ? 50000 : state.detail === 'high' ? 350000 : 205000;
        a.visual.setQuality(tier, budget, state.reducedMotion);
      }
      // Distant animals still behave but skip most of their animation work.
      if (animated || a.meal || !step) continue;
      if (!far) a.visual.update(step);
      else if ((a.farClock = (a.farClock ?? 0) + step) > .25) { a.visual.update(a.farClock); a.farClock = 0; }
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
  function describe(a) {
    const { speciesId:id, profile:p, state } = a;
    let activity = a.meal?.state.label ?? (state==='manual' ? actionLabels[a.manual.action] : brain.STATE_LABELS[state]);
    let action = state==='manual' ? a.manual.action : undefined;
    if (state==='fly') {
      action = a.landing ? 'land' : 'takeoff';
      activity = a.landing ? 'landing' : a.stateT<1.5 ? 'taking off' : 'flying';
    } else if (p.plan==='swimming') {
      if (action==='walk') action='swim';
      if (state==='manual') activity = {swim:'swimming',burst:'darting',jump:'leaping'}[action];
      else activity = {idle:'drifting',scan:'drifting',wander:'swimming'}[state] ?? activity;
    }
    return {species:{id,name:p.name,local:p.local || p.name,latin:p.latin},activity:activity ?? state,action};
  }
  function viewing(a) {
    const p=a.profile;
    if (p.plan==='swimming') return {
      yaw:1.45, pitch:.94, height:0, camera:Math.max(.5,(a.visual.length ?? p.body)*2.1),
    };
    if (p.plan==='flying') return {yaw:1.27,pitch:.22,height:.14,camera:a.speciesId==='crow' ? 2.3 : 4};
    const bear=a.speciesId==='bear', rabbit=a.speciesId==='rabbit', fawn=a.member?.role==='Fawn';
    return {yaw:bear ? 2.05 : 2.17, pitch:bear ? .38 : rabbit ? .29 : .15, standOff:p.alert.enter*1.15,
      camera:bear ? 3.35 : rabbit ? .89 : fawn ? 1.95 : a.speciesId==='deer' ? 3.2 : Math.max(4,p.body*3),
      height:fawn ? .42 : rabbit ? .16 : p.body*.45};
  }
  const watch = {
    alive: a => enabled && !!a && !a.removed && !a.staging && a.providerId !== 'placeholder' && animals.includes(a),
    describe, viewing,
    behaviours: a => {
      if (!watch.alive(a)) return [];
      if (a.state==='fly') return a.landing ? [] : [{id:'land',label:'Land'}];
      const list = [{ id: 'auto', label: 'Automatic' }];
      const supports = name=>a.visual.animal?.actions.includes(name);
      if (a.profile.plan==='swimming') {
        list.push({id:'swim',label:'Swim'});
        if (supports('burst')) list.push({id:'burst',label:'Dart'});
        if (supports('jump')) list.push({id:'jump',label:'Leap'});
        return list;
      }
      if (a.profile.plan==='flying' && supports('takeoff')) list.push({id:'takeoff',label:'Take flight'});
      if (a.profile.feeding) list.push({ id: 'feed', label: 'Find a Puya' });
      for (const act of ACTIONS) if (act !== 'idle' && act !== 'feed' && a.visual.capabilities[act] && a.visual.capabilities[act] !== 'missing') list.push({ id: act, label: actionLabels[act] });
      list.push({ id: 'disturb', label: 'Disturb' });
      return list;
    },
    trigger: (a, id) => {
      if (!watch.behaviours(a).some(item => item.id === id)) return false;
      if (id === 'auto') { brain.abandonFood(a, ctx(), 'auto'); brain.enter(a, 'idle', ctx(), { duration: .5 }); return true; }
      if (id === 'disturb') { brain.disturb(a, ctx()); return true; }
      return brain.request(a, id, ctx());
    },
    targets: (near) => animals.filter(watch.alive).sort((p, q) => Math.hypot(p.x - near.x, p.z - near.z) - Math.hypot(q.x - near.x, q.z - near.z)),
    pin: a => { pinned = a; },
    get timeScale() { return timeScale; }, setTimeScale: v => { timeScale = Math.max(.05, Math.min(2, Number(v) || 1)); },
    get calm() { return calm; }, setCalm: v => { calm = !!v; },
  };

  function diagnostics() {
    let vertices = 0, triangles = 0;
    for (const a of animals) { const s = a.visual.stats?.() ?? {}; vertices += s.vertices ?? 0; triangles += s.triangles ?? 0; }
    return {
      animals: animals.map(a => ({
        id: a.id, species: a.speciesId, role: a.member?.role, detail: a.visual.animal?.quality, provider: a.providerId, loading: a.loadingProvider, error: a.loadError, state: a.state, source: a.source,
        x: +a.x.toFixed(1), z: +a.z.toFixed(1), speed: +a.speed.toFixed(2), plant: a.plant?.id ?? null,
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
    get enabled() {return enabled;},
    setEnabled(value) {
      enabled = group.visible = food.group.visible = !!value;
      if (!enabled) { debugGroup.visible = false; observer.ready = false; }
    },
    ready, meadow, meadowAnimals, spawn, stage, setProvider, remove, removeAll, reset, presetGrazing, presetBearPuya, update, diagnostics, dispose, food, providersFor, defaultProvider,
    request: (a, action) => brain.request(a, action, ctx()), disturb: a => brain.disturb(a, ctx()), watch, debug,
    get animals() { return animals; }, get manifest() { return manifest; },
    get paused() { return paused; }, set paused(v) { paused = !!v; },
    get timeScale() { return timeScale; }, set timeScale(v) { watch.setTimeScale(v); },
    get calm() { return calm; }, set calm(v) { calm = !!v; },
    get cap() { return cap; }, set cap(v) { cap = Math.max(1, Math.min(16, Math.round(v) || 1)); },
    get quality() { return quality; }, setQuality, MANDATORY,
  };
}
