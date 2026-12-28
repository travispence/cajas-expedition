import * as THREE from '../vendor/three.module.js';
import { createBird, createFloweringShrub, neutralPose, SPECIES, ORIGINAL_BIRDS } from './birds.js';
import { createHiker } from './characters.js';
import { createWildlife } from './wildlife.js';
import { createSoundscape } from './sound.js';
import { PERCHES, POND, SIZE, terrain, world } from './bird-valley.js';

// A small synthetic valley with a pond, open turf and a shrubby slope, using
// the same world interface as Flight World so wildlife.js runs unchanged.
const $ = id => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb8c4);
scene.fog = new THREE.Fog(0xa9bfc6, 90, 260);
const camera = new THREE.PerspectiveCamera(50, 1, .05, 800);
scene.add(new THREE.HemisphereLight(0xc8dcdf, 0x655638, 2.0));
const sun = new THREE.DirectionalLight(0xffe2b0, 2.3); sun.position.set(-60, 90, -40); scene.add(sun);

// Ground with turf, wet margin and shrub colours baked into the vertices.
const ground = new THREE.PlaneGeometry(SIZE, SIZE, 150, 150).rotateX(-Math.PI / 2);
const colors = [], position = ground.attributes.position, tint = new THREE.Color();
for (let i = 0; i < position.count; i++) {
  const x = position.getX(i), z = position.getZ(i), y = terrain(x, z);
  position.setY(i, y);
  const d = Math.hypot(x - POND.x, z - POND.z), n = Math.sin(x * 1.7) * Math.cos(z * 1.3) * .5 + .5;
  tint.set(x < -40 ? 0x5e6a3c : 0x8a8450).lerp(new THREE.Color(0xa49862), n * .35);
  if (d < POND.r + 5) tint.lerp(new THREE.Color(0x4c5a3a), smooth(POND.r + 5, POND.r, d));
  colors.push(tint.r, tint.g, tint.b);
}
ground.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
ground.computeVertexNormals();
scene.add(new THREE.Mesh(ground, new THREE.MeshLambertMaterial({ vertexColors: true })));
const water = new THREE.Mesh(new THREE.CircleGeometry(POND.r, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4f6f78, roughness: .15, metalness: .1, transparent: true, opacity: .92 }));
water.position.set(POND.x, POND.level, POND.z);
scene.add(water);
// A few tussocks give the small birds something to read against.
const tussock = new THREE.ConeGeometry(.28, .55, 7, 1).translate(0, .26, 0);
const tussocks = new THREE.InstancedMesh(tussock, new THREE.MeshLambertMaterial({ color: 0xb4a467 }), 700);
const m4 = new THREE.Matrix4();
let placed = 0;
for (let i = 0; i < 2000 && placed < 700; i++) {
  const x = (Math.random() - .5) * 220, z = (Math.random() - .5) * 220;
  if (world.sampleWater(x, z) || Math.hypot(x, z) < 6) continue;
  const s = .6 + Math.random() * .9;
  m4.compose(new THREE.Vector3(x, terrain(x, z) - .05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.random() * 6, 0)), new THREE.Vector3(s, s * (.7 + Math.random() * .6), s));
  tussocks.setMatrixAt(placed++, m4);
}
tussocks.count = placed;
scene.add(tussocks);

// Stand-ins for Flight World's boulders, Polylepis and flowering Puya, built
// to the same perch points the birds use.
{
  const rock = new THREE.MeshLambertMaterial({ color: 0x8a877c }), bark = new THREE.MeshLambertMaterial({ color: 0x8b4a32 });
  const crown = new THREE.MeshLambertMaterial({ color: 0x55663b }), leaf = new THREE.MeshLambertMaterial({ color: 0x6f7a4a });
  const scape = new THREE.MeshLambertMaterial({ color: 0x7d8a52 }), bloom = new THREE.MeshLambertMaterial({ color: 0x3f8c8a });
  for (const p of PERCHES) {
    const y0 = terrain(p.x, p.z);
    if (p.kind === 'rock') {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rock);
      m.scale.set(p.size * .5, p.height + .1, p.size * .42); m.position.set(p.x, y0 + .02, p.z); m.rotation.y = p.x;
      scene.add(m);
    } else if (p.kind === 'tree') {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.12, .22, p.height * .7, 6).translate(0, p.height * .35, 0), bark);
      trunk.position.set(p.x, y0, p.z); trunk.rotation.z = .08; scene.add(trunk);
      for (const q of p.points) {
        const tuft = new THREE.Mesh(new THREE.SphereGeometry(p.height * .16, 7, 5), crown);
        tuft.position.set(q.x, q.y - p.height * .12, q.z); tuft.scale.y = .7; scene.add(tuft);
      }
      const core = new THREE.Mesh(new THREE.SphereGeometry(p.height * .22, 8, 6), crown);
      core.position.set(p.x, y0 + p.height * .72, p.z); core.scale.y = .6; scene.add(core);
    } else {
      const rosette = new THREE.Mesh(new THREE.ConeGeometry(.55, .5, 9, 1, true).translate(0, .25, 0), leaf);
      rosette.position.set(p.x, y0, p.z); rosette.rotation.x = Math.PI; rosette.position.y += .5; scene.add(rosette);
      const spike = new THREE.Mesh(new THREE.CylinderGeometry(.08, .12, p.height, 6).translate(0, p.height / 2, 0), scape);
      spike.position.set(p.x, y0, p.z); scene.add(spike);
      for (const f of p.flowers) { const b = new THREE.Mesh(new THREE.SphereGeometry(.05, 6, 4), bloom); b.position.set(f.x, f.y, f.z); scene.add(b); }
    }
  }
}

const hiker = createHiker();
scene.add(hiker.group);
const player = { x: -6, z: 18, heading: 0, pace: 1.6 };
const wildlife = createWildlife(scene, world, { autoPopulate: false, condors: false });
const soundscape = createSoundscape({ world, wildlife });
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { if ($('sound').checked) soundscape.unlock(); }, { passive: true });

/* ---------------------------------------------------------------- gallery */
const gallery = new THREE.Group();
gallery.visible = false;
scene.add(gallery);
const galleryBirds = [];
{
  let x = 0;
  const gz = 40, gy = terrain(0, gz) + .02;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1, .04, 1), new THREE.MeshLambertMaterial({ color: 0x6d6a55 }));
  for (const id of ORIGINAL_BIRDS) {
    const sp = SPECIES[id], spacing = Math.max(.42, sp.halfSpan * 2.3);
    x += spacing / 2;
    const poses = [
      { label: 'standing', y: 0, set: p => { p.fold = 1; p.bodyPitch = sp.stance; } },
      { label: 'flapping', y: .9, set: (p, t) => { p.fold = 0; p.flapAmp = .95; p.legTuck = 1; p.wingPhase = t * sp.wingbeat * Math.PI * 2; } },
      { label: id === 'metaltail' ? 'hovering' : 'landing', y: 1.8, set: (p, t) => {
        if (id === 'metaltail') { p.hover = 1; p.fold = 0; p.bodyPitch = .85; p.legTuck = .7; p.wingPhase = t * 4 * Math.PI * 2; return; }
        p.fold = 0; p.flapAmp = .55; p.dihedral = .45; p.sweep = .45; p.bodyPitch = .65; p.tailSpread = 1; p.tailPitch = -.35; p.legReach = 1; p.wingPhase = t * sp.wingbeat * .8 * Math.PI * 2;
      } },
    ];
    for (const pose of poses) {
      const bird = createBird(id);
      bird.group.position.set(x - 2.2, gy + pose.y * 1.1, gz);
      bird.group.rotation.y = -Math.PI / 2;
      gallery.add(bird.group);
      galleryBirds.push({ bird, pose });
    }
    const base = plinth.clone(); base.scale.set(spacing * .9, 1, .5); base.position.set(x - 2.2, gy - .02, gz); gallery.add(base);
    x += spacing / 2;
  }
  gallery.userData.center = new THREE.Vector3(x / 2 - 2.2, gy + .9, gz);
  const shrub = createFloweringShrub(3);
  shrub.mesh.position.set(x - 1.4, gy, gz);
  gallery.add(shrub.mesh);
}

/* --------------------------------------------------------------- controls */
const keys = new Set();
addEventListener('keydown', e => { if (e.target.tagName === 'SELECT') return; keys.add(e.code); if (e.code === 'Space') { paused = !paused; e.preventDefault(); } });
addEventListener('keyup', e => keys.delete(e.code));
const view = { yaw: .6, pitch: .38, distance: 12 };
let drag = null, paused = false, timeScale = 1, follow = false;
renderer.domElement.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; renderer.domElement.setPointerCapture(e.pointerId); });
renderer.domElement.addEventListener('pointermove', e => {
  if (!drag) return;
  view.yaw -= (e.clientX - drag.x) * .006; view.pitch = clamp(view.pitch + (e.clientY - drag.y) * .005, -.15, 1.45);
  drag = { x: e.clientX, y: e.clientY };
});
renderer.domElement.addEventListener('pointerup', () => { drag = null; });
renderer.domElement.addEventListener('wheel', e => { view.distance = clamp(view.distance * Math.exp(e.deltaY * .0012), .8, 160); e.preventDefault(); }, { passive: false });

const select = $('species');
for (const id of ORIGINAL_BIRDS) {
  const option = document.createElement('option');
  option.value = id; option.textContent = `${SPECIES[id].name} · ${SPECIES[id].local}`;
  select.append(option);
}
const describe = () => {
  const sp = SPECIES[select.value];
  $('species-note').replaceChildren();
  const b = document.createElement('b'); b.textContent = sp.latin;
  $('species-note').append(b, ` — ${sp.notes}`);
};
select.addEventListener('change', describe);
describe();
function spawn(id) {
  const sp = SPECIES[id], ahead = player.heading + (Math.random() - .5) * .8;
  if (sp.habitat === 'water' || id === 'gull') { wildlife.spawnGroup(id, POND.x + (Math.random() - .5) * 10, POND.z + (Math.random() - .5) * 10, { r: 16 }); return; }
  let x, z;
  if (sp.habitat === 'flowers') { x = Math.min(-44, player.x - 8); z = player.z - 6; }
  else if (sp.habitat === 'shore') { const a = Math.atan2(player.z - POND.z, player.x - POND.x) + (Math.random() - .5); x = POND.x + Math.cos(a) * (POND.r + 4); z = POND.z + Math.sin(a) * (POND.r + 4); }
  else { const d = 14 + Math.random() * 6; x = player.x + Math.sin(ahead) * d; z = player.z - Math.cos(ahead) * d; if (world.sampleWater(x, z)) { x = player.x - 14; } }
  wildlife.spawnGroup(id, x, z, { r: id === 'metaltail' ? 7 : 14 });
}
$('spawn').addEventListener('click', () => spawn(select.value));
$('spawn-all').addEventListener('click', () => ORIGINAL_BIRDS.forEach(spawn));
$('clear').addEventListener('click', () => { wildlife.setEnabled(false); wildlife.setEnabled(true); });
$('gallery').addEventListener('click', e => {
  gallery.visible = !gallery.visible;
  e.currentTarget.setAttribute('aria-pressed', String(gallery.visible));
  if (gallery.visible) { view.distance = 7; view.yaw = 0; view.pitch = .12; }
});
$('follow').addEventListener('click', e => { follow = !follow; e.currentTarget.setAttribute('aria-pressed', String(follow)); if (!follow) followTarget = null; });
// Next: the closest other bird to the one being followed (or to the hiker).
$('next').addEventListener('click', () => {
  const from = followTarget ?? player;
  const others = [...wildlife.birds].filter(b => b !== followTarget && b.mode !== 'under')
    .sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z));
  const next = others.find(b => !visited.has(b)) ?? others[0];
  if (!next) return;
  if (followTarget) visited.add(followTarget);
  if (visited.size > 20) visited.clear();
  followTarget = next;
  if (!follow) $('follow').click(), followTarget = next;
});
$('calm').addEventListener('change', e => wildlife.setCalm(e.target.checked));
$('sound').addEventListener('change', e => { soundscape.setEnabled(e.target.checked); if (e.target.checked) soundscape.unlock(); });
const visited = new Set();
let actionsKey = '';
function renderWatching() {
  $('watching').hidden = !followTarget;
  if (!followTarget) { actionsKey = ''; return; }
  const info = wildlife.describe(followTarget);
  $('watch-title').replaceChildren(Object.assign(document.createElement('b'), { textContent: info.species.name }), ` · ${info.activity}`);
  const actions = wildlife.behaviours(followTarget), key = actions.map(a => a.id).join();
  if (key === actionsKey) return;
  actionsKey = key;
  $('watch-actions').replaceChildren(...actions.map(action => {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = action.label;
    button.addEventListener('click', () => { wildlife.trigger(followTarget, action.id); actionsKey = ''; renderWatching(); });
    return button;
  }));
}
$('speed').addEventListener('input', e => { timeScale = Number(e.target.value); $('speed-out').textContent = `${timeScale}×`; });
$('pace').addEventListener('input', e => { player.pace = Number(e.target.value); $('pace-out').textContent = `${player.pace} m/s`; });

/* ------------------------------------------------------------------ loop */
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
let last = performance.now(), elapsed = 0, rosterClock = 0;
var followTarget = null;
const focus = new THREE.Vector3();
function frame(time) {
  const raw = Math.min(.1, (time - last) / 1000), previousFrame = last; last = time;
  const dt = paused ? 0 : raw * timeScale;
  elapsed += dt;
  // Walk the hiker relative to the camera's view.
  const forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const strafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const moving = (forward || strafe) && !gallery.visible;
  const speed = player.pace * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 2.5 : 1);
  if (moving) {
    const camHeading = -view.yaw;
    const dirX = Math.sin(camHeading) * forward + Math.cos(camHeading) * strafe, dirZ = -Math.cos(camHeading) * forward + Math.sin(camHeading) * strafe;
    const len = Math.hypot(dirX, dirZ), nx = player.x + dirX / len * speed * dt, nz = player.z + dirZ / len * speed * dt;
    if (!world.sampleWater(nx, nz)) { player.x = nx; player.z = nz; }
    player.heading = Math.atan2(dirX, -dirZ);
  }
  const py = terrain(player.x, player.z);
  hiker.group.position.set(player.x, py, player.z);
  hiker.group.rotation.y = -player.heading;
  hiker.update(dt, elapsed, { moving: !!moving && dt > 0, speed: moving ? speed : 0, running: speed > 2.55 });
  wildlife.update(dt, elapsed, { observer: { x: player.x, y: py + 1.55, z: player.z }, flying: false, camera, frameDt: paused ? 0 : Math.min(1, (time - previousFrame) / 1000) * timeScale });
  soundscape.update(dt, { camera, speed: moving ? speed : 0, atmosphere: $('light').value, timeScale: paused ? .1 : timeScale, observer: { x: player.x, y: py, z: player.z } });
  for (const { bird, pose } of galleryBirds) {
    if (!gallery.visible) break;
    const p = Object.assign(bird.pose, neutralPose());
    pose.set(p, elapsed);
    bird.apply(p);
  }
  if (follow && !gallery.visible) {
    if (!followTarget || !wildlife.birds.has(followTarget)) {
      let best = null, bd = Infinity;
      for (const b of wildlife.birds) { const d = Math.hypot(b.x - player.x, b.z - player.z); if (d < bd && b.mode !== 'under') { bd = d; best = b; } }
      followTarget = best;
    }
  } else followTarget = null;
  const target = gallery.visible ? gallery.userData.center : followTarget ? { x: followTarget.x, y: followTarget.y + followTarget.model.restBodyY, z: followTarget.z } : { x: player.x, y: py + 1.2, z: player.z };
  focus.lerp(new THREE.Vector3(target.x, target.y, target.z), 1 - Math.exp(-(followTarget ? 16 : 8) * raw));
  const distance = followTarget ? Math.min(view.distance, wildlife.viewing(followTarget).camera * 1.4) : view.distance;
  camera.position.set(focus.x + Math.sin(view.yaw) * Math.cos(view.pitch) * distance, focus.y + Math.sin(view.pitch) * distance, focus.z + Math.cos(view.yaw) * Math.cos(view.pitch) * distance);
  camera.position.y = Math.max(camera.position.y, terrain(camera.position.x, camera.position.z) + .3);
  camera.lookAt(focus);
  renderer.render(scene, camera);
  rosterClock += raw;
  if (rosterClock > .25) {
    rosterClock = 0;
    renderWatching();
    const roster = wildlife.diagnostics().nearby;
    $('roster').replaceChildren(...roster.map(r => {
      const li = document.createElement('li');
      const a = document.createElement('span'); a.textContent = `${SPECIES[r.kind].name}`;
      const b = document.createElement('span'); b.textContent = `${r.label} · ${r.distance} m${r.fear > .2 ? ` · wary ${r.fear}` : ''}`;
      li.append(a, b); return li;
    }));
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.birdSandbox = { scene, camera, world, wildlife, soundscape, spawn, player, view, gallery, galleryBirds, get followTarget() { return followTarget; },
  setGallery: on => { if (gallery.visible !== on) $('gallery').click(); },
  // Centre the gallery camera on one species' column of poses.
  inspect(id, distance = 1.6, yaw = 0, pitch = .1) {
    const entry = galleryBirds.find(g => g.bird.species === id && g.pose.label === 'flapping');
    if (!entry) return false;
    gallery.userData.center.copy(entry.bird.group.position);
    Object.assign(view, { distance, yaw, pitch });
    return true;
  } };
