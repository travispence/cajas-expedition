import * as THREE from '../../vendor/three.module.js';
import { dressAnimal, setAnimalTier } from './mammal-detail.js';
import { highlandShape } from './mammal-highlands.js';
import { trackAnimal } from './mammal-tracks.js';
import { ACTIONS } from './species.js';

// Visual adapters: the only part of an animal that knows about its model.
// The behaviour controller asks for semantic actions (idle, walk, run, graze,
// feed, sniff, manipulate, alert, rest) and either steers the animal
// (procedural library animals move themselves) or sets its transform
// (glTF and articulated models, moved by our own code). Each adapter reports
// which actions are native, which use an explicit fallback, and which are
// missing, so a replacement model never silently pretends to feed.
//
// Shared contract:
//   ready              Promise, resolves when the model can be shown
//   object             Object3D the manager adds to the scene
//   ownsLocomotion     true: steer(); false: setTransform()
//   capabilities       { action: 'native' | 'fallback' | 'missing' }, notes
//   act(name, opts)    start a semantic action; actionActive(name) reports it
//   attachment(name, out) world position of mouth, head, paw; feet(list)

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const V = () => new THREE.Vector3();
const LOCOMOTION = new Set(['idle', 'walk', 'run']);

/* ------------------------------------------------- procedural animal library */
let libraryPromise = null;
const library = () => (libraryPromise ??= import('../../vendor/procedural-animals/src/index.js'));
export async function speciesInfo(id) {
  const lib = await library();
  const s = await lib.loadSpecies(id);
  return { id, name: s.name ?? id, latin: s.latin ?? '', plan: s.plan, group: s.group, variants: (s.variants ?? []).map(v => ({ id: v.id, name: v.name ?? v.id })) };
}
export async function libraryCatalog() {
  const lib = await library();
  return lib.listSpecies();
}

// Mesh data is shared between bears. Each animal creates its own skeleton and motion.
const bakes = new Map();
function loadBake(url) {
  if (!bakes.has(url)) bakes.set(url, fetch(url).then(response => {
    if (!response.ok) throw new Error('Bear model: HTTP ' + response.status);
    return response.arrayBuffer();
  }).catch(error => { bakes.delete(url); throw error; }));
  return bakes.get(url);
}

class ProceduralVisual {
  constructor(config, ctx) {
    this.kind = 'procedural'; this.config = config; this.ownsLocomotion = true;
    this.object = new THREE.Group(); this.object.name = `Procedural ${config.species}`;
    this.capabilities = {}; this.notes = {}; this.maxSpeed = Infinity;
    this.current = null; this.lastTarget = null; this.lastSpeed = -1; this.held = null;
    const pos = new THREE.Vector3(ctx.position.x, ctx.position.y, ctx.position.z);
    // The fitted lakes supply a waterline, not bathymetry. Give the optional
    // swimmer rigs room to steer below it, leaving dry banks intact.
    const swimmer = ctx.plan === 'swimming';
    const ground = swimmer ? (x,z)=>{
      const surface = ctx.water(x,z);
      return surface === null ? ctx.ground(x,z) : surface - (config.species==='shark' ? 5 : 1);
    } : ctx.ground;
    this.ready = Promise.all([library(), config.baked ? loadBake(new URL(config.baked, ctx.base).href) : null])
      .then(([lib, baked]) => lib.createAnimal(config.species, { baked,
      seed: ctx.seed ?? 1, quality: ctx.meshQuality ?? ctx.quality ?? config.quality ?? 'low',
      variant: ctx.member?.variant ?? config.variant, sex: ctx.member?.sex, age: ctx.member?.age,
      overrides: highlandShape(config, ctx.seed ?? 1, ctx.member?.variant ?? config.variant),
      ground, water: ctx.water, position: pos, heading: Math.PI - ctx.heading,
    })).then(animal => {
      if (this.disposed) { animal.dispose(); throw new Error('disposed while loading'); }
      this.animal = animal;
      this.rake = trackAnimal(animal, ctx.seed ?? animal.seed, ctx.canGraze);
      this.trimming = dressAnimal(animal, ctx.seed ?? animal.seed);
      this.object.add(animal.object);
      if (swimmer) {
        this.length = animal.motion.cfg.L;
        this.surfacePosition = new THREE.Vector3();
        this.updateSurface();
      }
      for (const name of ACTIONS) {
        if (LOCOMOTION.has(name)) { this.capabilities[name] = 'native'; continue; }
        const mapped = config.actions?.[name] ?? (animal.actions.includes(name) ? name : null);
        this.capabilities[name] = mapped && animal.actions.includes(mapped) ? (mapped === name ? 'native' : 'mapped') : 'missing';
        if (mapped && mapped !== name && animal.actions.includes(mapped)) this.notes[name] = `Plays the library's "${mapped}" action.`;
      }
      this.gears = animal.gears;
      // Ground movement above this limit triggers an implicit takeoff.
      this.maxSpeed = ctx.plan==='flying' ? animal.motion.cfg.ground.maxSpeed : Math.max(...Object.values(animal.gears));
    });
  }
  // The library's heading is 0 toward +Z; ours is 0 toward -Z (north).
  get position() { return this.surfacePosition ?? this.animal?.position; }
  get heading() { return this.animal ? Math.PI - this.animal.heading : 0; }
  steer({ target, speed = 0, heading = null, climb = null }) {
    const a = this.animal;
    if (!a) return;
    // Free flight: speed, heading and climb rate, no destination.
    if (climb !== null) {
      this.inFlight = true;
      this.lastTarget = null;
      a.move({ speed, heading: Math.PI - heading, climb });
      return;
    }
    // moveTo leaves the previous free-flight climb and speed intact. Clear
    // them at touchdown or a grounded bird can immediately take off again.
    if (this.inFlight) { this.inFlight = false; a.stop(); }
    if (target && speed > .02) {
      const changed = !this.lastTarget || this.lastTarget.distanceToSquared(target) > .0025 || Math.abs(speed - this.lastSpeed) > .2;
      if (changed) {
        // The library's moveTo stops about 0.38 m short (measured); aim that far
        // beyond the target so short adjustments really happen.
        const dx = target.x - a.position.x, dz = target.z - a.position.z, d = Math.hypot(dx, dz) || 1;
        const over = this.config.arriveOffset ?? .38;
        a.moveTo(new THREE.Vector3(target.x + dx / d * over, target.y, target.z + dz / d * over), { speed });
        this.lastTarget = new THREE.Vector3(target.x, target.y, target.z); this.lastSpeed = speed;
      }
    } else {
      if (this.lastTarget) { a.stop(); this.lastTarget = null; this.lastSpeed = -1; }
      if (heading !== null) a.move({ speed: 0, heading: Math.PI - heading });
    }
  }
  act(name, opts = {}) {
    const a = this.animal;
    if (!a || LOCOMOTION.has(name)) { this.stopAction(); return this.capabilities[name] ?? 'native'; }
    const mapped = this.config.actions?.[name] ?? name;
    if (!a.actions.includes(mapped)) return 'missing';
    if (this.current?.name === name && this.current.pending) return this.capabilities[name];
    this.stopAction();
    const entry = { name, mapped, pending: true, result: null };
    this.current = entry;
    const target = opts.target ? new THREE.Vector3(opts.target.x, opts.target.y, opts.target.z) : undefined;
    a.play(mapped, { target, loop: !!opts.loop }).then(result => { entry.pending = false; entry.result = result; });
    if (mapped === 'lie') this.held = 'lie';
    return this.capabilities[name];
  }
  actionActive(name) { return this.current?.name === name && this.current.pending; }
  stopAction() {
    if (!this.animal) return;
    if (this.current?.pending) this.animal.stopAction(this.current.mapped);
    if (this.held === 'lie') { this.animal.play('stand'); this.held = null; }
    this.current = null;
  }
  lookAt(point) { this.animal?.lookAt(point ? new THREE.Vector3(point.x, point.y, point.z) : null); }
  attachment(name, out) {
    const node = this.animal?.attachments[name === 'paw' ? 'mouth' : name];
    return node ? node.getWorldPosition(out) : null;
  }
  feet(list) {
    const legs = this.animal?.state.legs;
    if (!Array.isArray(legs)) return list;
    for (const leg of legs) {
      const point = leg?.foot?.isVector3 ? leg.foot : leg?.position?.isVector3 ? leg.position : leg?.contact;
      if (point?.isVector3) list.push(point.clone());
    }
    return list;
  }
  // Show the back above the opaque lake. Leave the skeleton, horizontal
  // steering and any leap under the rig's control.
  updateSurface() {
    const {depth} = this.animal.state;
    this.object.position.y = Number.isFinite(depth) ? Math.max(0,depth) : 0;
    this.surfacePosition.copy(this.animal.position).add(this.object.position);
  }
  update(dt) {
    this.animal?.update(dt);
    this.trimming?.update();
    this.rake?.update(dt);
    if (this.surfacePosition) this.updateSurface();
  }
  setQuality(q, budget = 0, reducedMotion) {
    this.rake?.detail(q === 'high' || q === 'hero' || budget >= 350000, reducedMotion);
    if (!this.animal || (this.lastTier === q && this.lastBudget === budget)) return;
    this.lastTier = q;
    this.lastBudget = budget;
    setAnimalTier(this.animal, q, budget);
    this.trimming?.update();
  }
  stats() { const s = this.animal?.stats; return s ? { vertices: s.vertices, triangles: s.triangles, updateMs: s.updateMs } : { vertices: 0, triangles: 0 }; }
  dispose() { this.disposed = true; this.trimming?.dispose(); this.rake?.dispose(); this.animal?.dispose(); this.object.removeFromParent(); }
}

/* -------------------------------------------------------------- glTF models */
let gltfTools = null;
const loadTools = () => (gltfTools ??= Promise.all([
  import('../../vendor/addons/loaders/GLTFLoader.js'), import('../../vendor/addons/utils/SkeletonUtils.js'),
]).then(([loader, skeleton]) => ({ GLTFLoader: loader.GLTFLoader, clone: skeleton.clone })));
// One parsed asset per URL, shared by every instance and freed with the last one.
const assets = new Map();
async function loadAsset(url) {
  const { GLTFLoader } = await loadTools();
  // Local previews are single files. Embedded buffers and textures can
  // create more blob URLs, but their model must never fetch a remote file.
  if (!url.startsWith('blob:')) return new GLTFLoader().loadAsync(url);
  const manager = new THREE.LoadingManager();
  manager.setURLModifier(resource=>{
    if (/^(blob:|data:)/i.test(resource)) return resource;
    throw new Error('Use a self-contained GLB or glTF with embedded textures and buffers.');
  });
  return new GLTFLoader(manager).loadAsync(url);
}
function acquire(url) {
  let entry = assets.get(url);
  if (!entry) {
    entry = { refs: 0, promise: loadAsset(url).then(gltf => {
      // Lock any horizontal root translation: our code owns world movement.
      for (const clip of gltf.animations) for (const track of clip.tracks) {
        if (!/^root\.position$/i.test(track.name)) continue;
        const v = track.values;
        for (let i = 3; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; }
      }
      return gltf;
    }) };
    assets.set(url, entry);
    entry.promise.catch(() => { if (assets.get(url)===entry) assets.delete(url); });
  }
  entry.refs++;
  return entry.promise;
}
function release(url) {
  const entry = assets.get(url);
  if (!entry || --entry.refs > 0) return;
  assets.delete(url);
  entry.promise.then(gltf => gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    for (const m of [o.material].flat()) { for (const key of ['map', 'normalMap', 'roughnessMap']) m[key]?.dispose(); m.dispose(); }
  })).catch(() => {});
}
export function sharedAssetCount() { return assets.size; }

// File previews share the same parse and disposal path as packaged assets.
function inferClips(config,animations) {
  const names = animations.map(c=>c.name), find = re=>names.find(n=>re.test(n));
  const clips = { idle:find(/idle|stand/i), walk:find(/walk(?!.*slow)/i) ?? find(/walk/i),
    walkSlow:find(/walk.*slow|slow.*walk/i), run:find(/run|gallop|trot/i), graze:find(/eat|graze|feed/i),
    rest:find(/lie|rest|sleep|sit/i) };
  config.clips = Object.fromEntries(Object.entries(clips).filter(([,name])=>name));
  config.clipSpeeds = Object.fromEntries(Object.values(config.clips).map(n=>[n,/run|gallop|trot/i.test(n) ? 3 : /slow/i.test(n) ? .5 : 1]));
  config.note = names.length ? 'Available clips include '+names.join(', ')+'. Movement speeds are estimated.' : 'Static model without animation clips.';
}

class GltfVisual {
  constructor(config, ctx) {
    this.kind = 'gltf'; this.config = config; this.ownsLocomotion = false;
    this.object = new THREE.Group(); this.object.name = `glTF ${config.label ?? config.url}`;
    this.url = new URL(config.url, ctx.base).href;
    this.capabilities = {}; this.notes = { ...(config.missing ?? {}) };
    this.poseWeight = 0; this.pose = null; this.semantic = 'idle'; this.speed = 0;
    this.maxSpeed = Infinity;
    const llama = config.url === 'models/Llama.gltf' ? import('./mammal-llama.js') : null;
    this.ready = Promise.all([acquire(this.url), loadTools(), llama]).then(([gltf, tools, skin]) => {
      if (this.disposed) throw new Error('disposed while loading');
      this.owned = true;
      if (config.inferClips) inferClips(config,gltf.animations);
      const speeds = Object.values(config.clipSpeeds ?? {});
      if (speeds.length) this.maxSpeed = Math.max(...speeds) * (config.maxTimeScale ?? 2.5);
      const model = tools.clone(gltf.scene);
      model.scale.setScalar(config.scale ?? 1);
      // Our forward is -Z; turn models authored facing +Z around.
      model.rotation.y = (config.forward ?? '+z') === '+z' ? Math.PI : 0;
      model.position.y = config.groundOffset ?? 0;
      model.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
      this.object.add(model);
      this.model = model;
      this.bones = {};
      model.traverse(o => { if (o.isBone) this.bones[o.name] = o; });
      // Rest rotations of every posed bone: reset each frame so poses never accumulate
      // on bones the current clip doesn't animate.
      this.poseRest = new Map();
      for (const pose of Object.values(config.poses ?? {})) for (const name of Object.keys(pose)) if (this.bones[name]) this.poseRest.set(this.bones[name], this.bones[name].quaternion.clone());
      this.mixer = new THREE.AnimationMixer(model);
      this.clips = Object.fromEntries(gltf.animations.map(c => [c.name, c]));
      for (const name of ACTIONS) {
        const clip = config.clips?.[name];
        if (clip && this.clips[clip]) this.capabilities[name] = 'native';
        else if (name === 'run' && config.clips?.walk) this.capabilities[name] = 'fallback';
        else if (config.poses?.[name] || ((name === 'feed' || name === 'sniff') && config.poses?.graze)) this.capabilities[name] = 'fallback';
        else this.capabilities[name] = 'missing';
      }
      if (!this.notes.feed && this.capabilities.feed === 'fallback') this.notes.feed = 'Feeding uses the graze pose; there is no paw or bite clip.';
      if (this.capabilities.manipulate === 'missing') this.notes.manipulate = 'No forelimb clip or pose: cannot part leaves.';
      this.playClip(config.clips?.idle, 1, 0);
      if (skin) {
        // All moving tracks of this particular CC0 Walk clip finish at
        // frame 32. The remaining 32 frames repeat that last pose. Keep
        // the shared asset untouched, including the full slow walk.
        const walk = config.clips.walk;
        this.clips[walk] = this.clips[walk].clone();
        this.clips[walk].duration = 32 / 24;
        this.mixer.update(0);
        model.visible = false;
        this.skin = skin.llamaSkin(this.object, this.bones, config.attachments.mouth.offset, ctx.seed ?? 1, ctx.ground);
      }
    });
    this.ready.catch(() => { if (this.owned === undefined) release(this.url); });
  }
  playClip(name, timeScale, fade = .3) {
    const clip = this.clips?.[name];
    if (!clip) return;
    const action = this.mixer.clipAction(clip);
    action.timeScale = timeScale;
    if (this.active === action) return;
    action.reset().setEffectiveWeight(1).fadeIn(fade).play();
    this.active?.fadeOut(fade);
    this.active = action;
  }
  setTransform(x, y, z, heading, pitch = 0, roll = 0) {
    this.object.position.set(x, y, z);
    this.object.rotation.set(pitch, -heading, roll, 'YXZ');
  }
  setGait(speed) { this.speed = speed; }
  act(name) {
    this.semantic = name;
    this.pose = this.config.poses?.[name] ?? ((name === 'feed' || name === 'sniff') ? this.config.poses?.graze : null);
    return this.capabilities[name] ?? 'missing';
  }
  actionActive(name) { return this.semantic === name && (this.pose ? this.poseWeight > .8 : this.capabilities[name] === 'native'); }
  stopAction() { this.semantic = 'idle'; this.pose = null; }
  lookAt() {}
  attachment(name, out) {
    const spec = this.config.attachments?.[name === 'paw' ? 'mouth' : name];
    const bone = spec && this.bones?.[spec.bone];
    if (!bone) return null;
    return bone.localToWorld(out.set(...(spec.offset ?? [0, 0, 0])));
  }
  feet(list) {
    if (this.skin) return this.skin.feet(list);
    for (const name of ['FrontFootL', 'FrontFootR', 'BackFootL', 'BackFootR']) if (this.bones?.[name]) list.push(this.bones[name].getWorldPosition(V()));
    return list;
  }
  update(dt) {
    if (!this.mixer) return;
    const c = this.config, speeds = c.clipSpeeds ?? {};
    const cycle = this.skin?.advance(this.speed, dt);
    // Pick the matching clip. A llama's phase follows the actual path,
    // so changing clips partway through a step keeps the same support.
    if (this.speed > .05) {
      const slow = c.clips?.walkSlow, walk = c.clips?.walk;
      const useSlow = slow && this.speed < (speeds[slow] ?? .4) * 1.4;
      const clip = useSlow ? slow : walk;
      this.playClip(clip, this.skin ? 0 : clamp(this.speed / (speeds[clip] ?? 1), .3, c.maxTimeScale ?? 2.5));
      if (this.skin) this.active.time = cycle * this.clips[clip].duration;
    } else this.playClip(c.clips?.idle, 1);
    this.skin?.reset();
    for (const [bone, rest] of this.poseRest) bone.quaternion.copy(rest);
    this.mixer.update(dt);
    // Pose overlay on top of the clip, for actions the model has no clip for.
    this.poseWeight = damp(this.poseWeight, this.pose && this.speed < .1 ? 1 : 0, 4, dt);
    const pose = this.pose ?? this.lastPose;
    if (this.skin) this.skin.applyPose(this.speed < .1 ? this.pose : null, dt);
    else if (pose && this.poseWeight > .001) {
      for (const [bone, [x, y, z]] of Object.entries(pose)) {
        const b = this.bones[bone];
        if (b) b.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x * this.poseWeight, y * this.poseWeight, z * this.poseWeight)));
      }
    }
    if (this.pose) this.lastPose = this.pose;
    this.skin?.update(dt);
  }
  setQuality() {}
  stats() {
    let triangles = 0, vertices = 0;
    (this.skin?.group ?? this.model)?.traverse(o => { if (o.isMesh) { triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; vertices += o.geometry.attributes.position.count; } });
    return { vertices, triangles };
  }
  dispose() {
    this.disposed = true;
    if (this.mixer) { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.model); }
    this.object.removeFromParent();
    this.skin?.dispose();
    if (this.owned) release(this.url);
  }
}

/* ------------------------------------------- articulated placeholder quadruped */
// Built from primitives so every semantic action has a real pose, including a
// forepaw reach and a mouth that meets a target. Used as a placeholder, while a
// model loads, and when a model fails.
const SHAPES = {
  deer: { body: [.22, .26, .62], leg: .82, neck: .42, neckRest: -.75, head: [.09, .1, .24], colors: ['#8b6a4a', '#d9cbb5', '#7a5a3c', '#4b3a2c'], ears: 'deer', tail: 'flag', stride: .9 },
  horse: { body: [.3, .36, .85], leg: .95, neck: .62, neckRest: -.6, head: [.11, .14, .36], colors: ['#7a4a2e', '#6a3f27', '#6b3f26', '#2b211b'], ears: 'small', tail: 'long', mane: true, stride: 1.2 },
  llama: { body: [.26, .3, .6], leg: .78, neck: .72, neckRest: -1.25, head: [.09, .1, .2], colors: ['#c9b494', '#e8dcc4', '#bba582', '#5a4a3a'], ears: 'banana', tail: 'short', wool: true, stride: .85 },
  bear: { body: [.38, .42, .7], leg: .55, neck: .25, neckRest: -.25, head: [.17, .16, .22], colors: ['#231d19', '#2a2420', '#2a221d', '#18130f'], ears: 'round', tail: 'none', spectacles: true, stride: .75, paws: true },
};
class ArticulatedVisual {
  constructor(config, ctx) {
    this.kind = 'articulated'; this.config = config; this.ownsLocomotion = false;
    this.shape = SHAPES[config.shape] ?? SHAPES.deer;
    if(config.meadow)this.shape={...this.shape,neck:.62};
    this.object = new THREE.Group(); this.object.name = `Articulated ${config.shape}`;
    this.capabilities = Object.fromEntries(ACTIONS.map(a => [a, 'native']));
    this.capabilities.groom = this.capabilities.thump = 'missing';
    if (!this.shape.paws) { this.capabilities.manipulate = 'missing'; }
    this.notes = this.shape.paws ? {} : { manipulate: 'Hoofed placeholder: no forepaw reach.' };
    this.maxSpeed = Infinity;
    this.p = { neck: this.shape.neckRest, head: 0, lie: 0, gait: 0, phase: 0, paw: 0, chew: 0 };
    this.semantic = 'idle'; this.speed = 0; this.target = null; this.time = 0;
    this.build();
    this.ready = Promise.resolve();
  }
  build() {
    const s = this.shape, [bx, by, bz] = s.body, mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: .9 });
    const [body, belly, headColor, legColor] = s.colors.map(mat);
    this.materials = [body, belly, headColor, legColor];
    const sphere = new THREE.SphereGeometry(1, 14, 10), cyl = new THREE.CylinderGeometry(1, .8, 1, 8).translate(0, -.5, 0);
    this.geometries = [sphere, cyl];
    const add = (parent, geo, m, pos, scale, rot) => { const o = new THREE.Mesh(geo, m); o.position.set(...pos); o.scale.set(...scale); if (rot) o.rotation.set(...rot); parent.add(o); return o; };
    this.rig = new THREE.Group(); this.object.add(this.rig);
    this.bodyY = s.leg + by * .55;
    this.torso = new THREE.Group(); this.torso.position.y = this.bodyY; this.rig.add(this.torso);
    add(this.torso, sphere, body, [0, 0, 0], [bx, by, bz]);
    add(this.torso, sphere, belly, [0, -by * .35, 0], [bx * .85, by * .6, bz * .85]);
    if (s.wool) add(this.torso, sphere, body, [0, by * .25, -bz * .1], [bx * 1.08, by * .9, bz * .9]);
    // Neck pivots at the shoulders; forward is -Z.
    this.neck = new THREE.Group(); this.neck.position.set(0, by * .45, -bz * .78); this.torso.add(this.neck);
    add(this.neck, cyl, s.wool ? body : headColor, [0, 0, 0], [bx * .32, s.neck, bx * .32], [Math.PI, 0, 0]);
    if (s.mane) add(this.neck, sphere, legColor, [0, s.neck * .5, bx * .2], [.03, s.neck * .5, .06]);
    this.headPivot = new THREE.Group(); this.headPivot.position.y = s.neck; this.neck.add(this.headPivot);
    const [hx, hy, hz] = s.head;
    add(this.headPivot, sphere, headColor, [0, 0, -hz * .5], [hx, hy, hz]);
    add(this.headPivot, sphere, headColor, [0, -hy * .25, -hz * 1.05], [hx * .62, hy * .6, hz * .45]);
    if(this.config.meadow){
      const dark=mat('#241611');this.materials.push(dark);
      add(this.headPivot,sphere,dark,[0,-hy*.23,-hz*1.42],[.047,.034,.038]);
      add(this.neck,sphere,belly,[0,s.neck*.63,-.043],[.058,s.neck*.29,.047]);
      for(const side of [-1,1]){
        add(this.headPivot,sphere,dark,[side*hx*.92,hy*.16,-hz*.55],[.019,.021,.026]);
        add(this.torso,sphere,body,[side*.093,-.019,bz*.52],[.147,.268,.254]);
        add(this.torso,sphere,belly,[side*.053,.029,bz*.85],[.089,.136,.1]);
      }
    }
    if (s.spectacles) {
      // Pale spectacle rings and muzzle: the spectacled bear's field mark.
      const cream = mat('#e9dcc0'); this.materials.push(cream);
      for (const side of [-1, 1]) add(this.headPivot, new THREE.TorusGeometry(.045, .016, 6, 14), cream, [side * hx * .55, hy * .25, -hz * .82], [1, 1, 1], [0, side * .5, 0]);
      add(this.headPivot, sphere, cream, [0, -hy * .35, -hz * 1.2], [hx * .5, hy * .35, hz * .3]);
      add(this.headPivot, sphere, cream, [0, -hy * .95, -hz * .55], [hx * .6, hy * .25, hz * .3]);
    }
    for (const side of [-1, 1]) {
      const ear = s.ears === 'banana' ? [.03, .13, .03] : s.ears === 'deer' ? [.035, .1, .02] : s.ears === 'round' ? [.05, .05, .03] : [.025, .07, .02];
      add(this.headPivot, sphere, headColor, [side * hx * .7, hy * .9, -hz * .2], ear, [0, 0, side * (s.ears === 'round' ? 0 : -.35)]);
    }
    this.mouthLocal = new THREE.Vector3(0, -hy * .4, -hz * 1.45);
    if (s.tail === 'long') add(this.torso, cyl, legColor, [0, by * .2, bz * .95], [.06, .7, .06], [-.4, 0, 0]);
    else if (s.tail === 'flag') add(this.torso, sphere, belly, [0, by * .3, bz * .98], [.06, .1, .05]);
    else if (s.tail === 'short') add(this.torso, sphere, body, [0, by * .3, bz * .98], [.07, .08, .07]);
    this.legs = [];
    for (const [front, side] of [[1, -1], [1, 1], [0, -1], [0, 1]]) {
      const hip = new THREE.Group(); hip.position.set(side * bx * .55, -by * .3, (front ? -1 : 1) * bz * .62); this.torso.add(hip);
      const upper = s.leg * .52, lower = s.leg * .55;
      add(hip, cyl, legColor, [0, 0, 0], [bx * (s.paws ? .3 : .17), upper, bx * (s.paws ? .3 : .17)]);
      const knee = new THREE.Group(); knee.position.y = -upper; hip.add(knee);
      add(knee, cyl, legColor, [0, 0, 0], [bx * (s.paws ? .25 : .12), lower, bx * (s.paws ? .25 : .12)]);
      const foot = new THREE.Group(); foot.position.y = -lower; knee.add(foot);
      add(foot, sphere, legColor, [0, 0, -.02], s.paws ? [.09, .05, .12] : [.05, .04, .06]);
      this.legs.push({ hip, knee, foot, front, side, upper, lower });
    }
    this.object.traverse(o => { if (o.isMesh) o.castShadow = false; });
  }
  setTransform(x, y, z, heading, pitch = 0, roll = 0) { this.object.position.set(x, y, z); this.object.rotation.set(pitch, -heading, roll, 'YXZ'); }
  setGait(speed) { this.speed = speed; }
  act(name, opts = {}) { if (this.semantic !== name) this.actStart = this.time; this.semantic = name; this.target = opts.target ?? null; return this.capabilities[name]; }
  actionActive(name) { return this.semantic === name; }
  stopAction() { this.semantic = 'idle'; this.target = null; }
  lookAt() {}
  // Neck angle that brings the mouth to a given height above the feet.
  neckFor(height) {
    let lo = -1.6, hi = 1.6;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      this.neck.rotation.x = mid; this.headPivot.rotation.x = mid * .4; this.object.updateMatrixWorld(true);
      const m = this.headPivot.localToWorld(this.mouthLocal.clone());
      const y = this.object.worldToLocal(m).y;
      if (y > height) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }
  update(dt) {
    this.time += dt;
    const s = this.shape, p = this.p, sem = this.semantic;
    const moving = this.speed > .05;
    // Targets for each pose parameter.
    let neck = s.neckRest, head = 0, lie = 0, paw = 0, chew = 0;
    if (!moving) {
      if (sem === 'graze' || sem === 'feed' || sem === 'sniff' || sem === 'manipulate') {
        const reach = this.target ? Math.max(.02, this.target.y - this.object.position.y) : .04;
        neck = this.cachedNeck?.reach === reach ? this.cachedNeck.angle : (this.cachedNeck = { reach, angle: this.neckFor(reach + (sem === 'sniff' ? .08 : 0)) }).angle;
        if (sem === 'feed' || sem === 'graze') chew = 1;
        if (sem === 'sniff') head = Math.sin(this.time * 6) * .12;
        if (sem === 'manipulate') { paw = 1; neck = s.neckRest + .5; }
      } else if (sem === 'alert') { neck = s.neckRest - .35; head = -.15; }
      else if (sem === 'rest') { lie = 1; neck = s.neckRest + .2; }
    }
    p.neck = damp(p.neck, neck, 4, dt); p.head = damp(p.head, head, 6, dt); p.lie = damp(p.lie, lie, 2.5, dt);
    p.paw = damp(p.paw, paw, 4, dt); p.chew = damp(p.chew, chew, 5, dt);
    p.gait = damp(p.gait, moving ? clamp(this.speed / (s.stride * 1.6), .35, 1.1) : 0, 6, dt);
    p.phase += dt * (this.speed / s.stride) * Math.PI;
    this.neck.rotation.x = p.neck;
    this.headPivot.rotation.x = p.neck * .4 + p.head + Math.sin(this.time * 9) * .05 * p.chew;
    this.torso.position.y = this.bodyY - p.lie * s.leg * .78 + Math.abs(Math.sin(p.phase)) * .02 * p.gait;
    if(this.config.meadow){
      // Reach below the shoulder while the muzzle keeps pointing down.
      // Folding both joints the same way would push the head into the chest.
      const bite=p.chew;
      this.neck.rotation.x=-.69-1.96*bite;
      this.headPivot.rotation.x=.51+.91*bite+.052*bite*Math.sin(this.time*7);
      this.torso.rotation.x=-.135*bite;
    }
    for (const leg of this.legs) {
      const t = p.phase + (leg.front ? 0 : Math.PI) + (leg.side > 0 ? Math.PI : 0);
      let swing = Math.sin(t) * .55 * p.gait, bend = Math.max(0, -Math.cos(t)) * .7 * p.gait;
      // Forepaw reach: the left foreleg lifts forward and sweeps down, parting leaves.
      if (leg.front && leg.side < 0 && p.paw > .01) { swing = -1.1 * p.paw + Math.sin(this.time * 3) * .3 * p.paw; bend = .5 * p.paw; }
      leg.hip.rotation.x = swing * (1 - p.lie) + p.lie * (leg.front ? -1.3 : 1.3);
      leg.knee.rotation.x = bend * (1 - p.lie) + p.lie * (leg.front ? 2.4 : -2.4) * .9;
      if(this.config.meadow){
        leg.hip.rotation.x+=p.chew*(leg.front ? .14+.40*leg.side : .1);
        leg.hip.scale.y=1+(leg.front?0:.053)*p.chew;
      }
    }
  }
  attachment(name, out) {
    if (name === 'paw') { this.object.updateMatrixWorld(true); return this.legs[0].foot.getWorldPosition(out); }
    if (name === 'mouth') { this.object.updateMatrixWorld(true); return this.headPivot.localToWorld(out.copy(this.mouthLocal)); }
    if (name === 'head') return this.headPivot.getWorldPosition(out);
    return null;
  }
  feet(list) { for (const leg of this.legs) list.push(leg.foot.getWorldPosition(V())); return list; }
  setQuality() {}
  stats() { let v = 0, t = 0; this.object.traverse(o => { if (o.isMesh) { v += o.geometry.attributes.position.count; t += (o.geometry.index?.count ?? 0) / 3; } }); return { vertices: v, triangles: t }; }
  dispose() {
    this.object.removeFromParent();
    this.object.traverse(o => { if (o.isMesh && !this.geometries.includes(o.geometry)) o.geometry.dispose(); });
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}

export function createVisual(config, ctx) {
  if (config.type === 'procedural') return new ProceduralVisual(config, ctx);
  if (config.type === 'gltf') return new GltfVisual(config, ctx);
  return new ArticulatedVisual(config, ctx);
}
