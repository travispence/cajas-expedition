import {
  AdditiveBlending,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from '../vendor/three.module.js';
import { bearing } from './expedition-route.js';
import { wrapAngle } from './motion.js';

const radius = 35;
const clueRadius = 120;
const glintRadius = 480;
const fadeStart = 390;
const stemHeight = 2.1;
const fieldDir = new URL('../data/field/', import.meta.url);
const $ = id => document.getElementById(id);

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

export function makeFieldPhotos(field, world, pilot, camera, pause, scene = null, use3dMarkers = Boolean(scene)) {
  const mote = $('photo-mote'), open = $('field-photo-open'), dialog = $('field-print');
  const clue = $('field-photo-clue'), arrow = $('field-photo-bearing'), distanceText = $('field-photo-distance');
  const image = $('field-print-image'), heading = $('field-print-title');
  const point = new Vector3();
  const up = new Vector3(0, 1, 0);
  const normal = new Vector3();
  const pos = new Vector3();
  const scale = new Vector3();
  const identityQuat = new Quaternion();
  const matrix = new Matrix4();
  const preloaded = new Set();
  let gallery = [], index = 0;
  let lockedFallbackSite = null;

  // Cache each photo site's ground height and slope orientation once so markers
  // stay physically pegged to their exact spot on the terrain without drifting.
  const sites = (field?.photos ?? []).map((photo, id) => {
    const groundY = world.sampleHeight(photo.x, photo.z);
    const dx = (world.sampleHeight(photo.x + 1, photo.z) - world.sampleHeight(photo.x - 1, photo.z)) * 0.5;
    const dz = (world.sampleHeight(photo.x, photo.z + 1) - world.sampleHeight(photo.x, photo.z - 1)) * 0.5;
    normal.set(-dx, 1, -dz).normalize();
    // RingGeometry lies in the XY plane facing +Z; rotate +Z onto the terrain normal.
    const ringQuat = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal);
    return { id, photo, x: photo.x, z: photo.z, groundY, moteY: groundY + stemHeight, ringQuat };
  });

  // Build instanced 3D world-space markers (ground ring + vertical pin + glowing mote + soft halo).
  let markersGroup = null;
  let ringMesh = null, stemMesh = null, coreMesh = null, haloMesh = null;
  const geometries = [];
  const materials = [];
  if (use3dMarkers && scene && sites.length) {
    markersGroup = new Group();
    markersGroup.name = 'Field photograph markers';

    const ringGeo = new RingGeometry(0.38, 0.58, 24);
    const stemGeo = new CylinderGeometry(0.022, 0.032, 1, 8, 1, false);
    stemGeo.translate(0, 0.5, 0);
    const coreGeo = new SphereGeometry(0.15, 12, 10);
    const haloGeo = new SphereGeometry(0.4, 12, 10);
    geometries.push(ringGeo, stemGeo, coreGeo, haloGeo);

    const ringMat = new MeshBasicMaterial({
      color: 0xf2de94,
      transparent: true,
      opacity: 0.72,
      side: DoubleSide,
      depthWrite: false,
    });
    const stemMat = new MeshBasicMaterial({
      color: 0xffe9a6,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    });
    const coreMat = new MeshBasicMaterial({
      color: 0xfff8cf,
      toneMapped: false,
    });
    const haloMat = new MeshBasicMaterial({
      color: 0xffeb9c,
      transparent: true,
      opacity: 0.28,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    materials.push(ringMat, stemMat, coreMat, haloMat);

    const capacity = sites.length;
    ringMesh = new InstancedMesh(ringGeo, ringMat, capacity);
    stemMesh = new InstancedMesh(stemGeo, stemMat, capacity);
    coreMesh = new InstancedMesh(coreGeo, coreMat, capacity);
    haloMesh = new InstancedMesh(haloGeo, haloMat, capacity);
    for (const mesh of [ringMesh, stemMesh, coreMesh, haloMesh]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      markersGroup.add(mesh);
    }
    scene.add(markersGroup);
    if (mote) mote.hidden = true;
  }

  function preloadPhoto(photo) {
    if (typeof Image === 'undefined') return;
    const href = new URL(photo.file, fieldDir).href;
    if (preloaded.has(href)) return;
    preloaded.add(href);
    const img = new Image();
    img.decoding = 'async';
    img.src = href;
  }

  function within(distance) {
    const nearby = [];
    for (const site of sites) {
      const separation = Math.hypot(site.x - pilot.x, site.z - pilot.z);
      if (separation <= distance) nearby.push({ site, photo: site.photo, distance: separation });
    }
    return nearby.sort((a, b) => a.distance - b.distance);
  }

  function show() {
    const photo = gallery[index].photo;
    image.alt = photo.alt; image.src = new URL(photo.file, fieldDir).href;
    heading.textContent = photo.title;
    $('field-print-credit').textContent = 'Photograph by ' + photo.credit;
    $('print-position').textContent = gallery.length > 1 ? (index + 1) + ' / ' + gallery.length : '';
    for (const id of ['print-next', 'print-prev']) $(id).hidden = gallery.length < 2;
  }

  function view() {
    if (open.hidden || pilot.mode !== 'walk' || dialog.open) return false;
    gallery = within(radius);
    if (!gallery.length) return false;
    index = 0;
    pause();
    show();
    open.focus({ preventScroll: true });
    dialog.showModal();
    return true;
  }

  if (open) open.addEventListener('click', view);
  for (const [id, step] of [['print-next', 1], ['print-prev', -1]]) {
    const button = $(id);
    if (button) button.addEventListener('click', () => { index = (index + step + gallery.length) % gallery.length; show(); });
  }

  function canSee(site) {
    const y = site.moteY;
    point.set(site.x, y, site.z).project(camera);
    if (Math.abs(point.x) > .94 || Math.abs(point.y) > .84 || Math.abs(point.z) > 1) return false;
    const eye = camera.position;
    for (let j = 1; j <= 15; j++) {
      const t = j / 16;
      if (world.sampleHeight(eye.x + (site.x - eye.x) * t, eye.z + (site.z - eye.z) * t) > eye.y + (y - eye.y) * t + .35) {
        return false;
      }
    }
    return true;
  }

  // Called every render frame so 3D markers (and Canvas fallback mote) stay locked
  // to the camera projection at full frame rate with zero 150 ms stutter.
  function frame(elapsed, enabled, reducedMotion = false) {
    const active = enabled && pilot.mode !== 'orbit';
    if (markersGroup) {
      if (mote && !mote.hidden) mote.hidden = true;
      if (!active) {
        ringMesh.count = stemMesh.count = coreMesh.count = haloMesh.count = 0;
        markersGroup.visible = false;
        return;
      }
      markersGroup.visible = true;
      let count = 0;
      const eye = camera.position;
      for (let i = 0; i < sites.length; i++) {
        const site = sites[i];
        const dist = Math.hypot(site.x - pilot.x, site.z - pilot.z);
        if (dist > glintRadius) continue;
        // Smooth distance fade at outer range so motes emerge gently instead of popping.
        const fade = dist <= fadeStart ? 1 : clamp(1 - (dist - fadeStart) / (glintRadius - fadeStart), 0, 1);
        const camDist = Math.hypot(site.x - eye.x, site.moteY - eye.y, site.z - eye.z);
        const inReach = pilot.mode === 'walk' && dist <= radius;
        const pulse = reducedMotion ? 0 : Math.sin(elapsed * 2.1 + site.id * 1.7);
        const bob = reducedMotion ? 0 : pulse * 0.045;
        const farBoost = 1 + clamp((camDist - 36) / 140, 0, 2.2);
        const reachBoost = inReach ? 1.12 + pulse * 0.06 : 1;

        // Ground ring flush with the terrain slope.
        const ringScale = (0.95 + clamp((camDist - 40) / 260, 0, 0.9)) * fade * (inReach ? 1.15 : 1);
        pos.set(site.x, site.groundY + 0.08, site.z);
        scale.set(ringScale, ringScale, ringScale);
        matrix.compose(pos, site.ringQuat, scale);
        ringMesh.setMatrixAt(count, matrix);

        // Slender vertical pin pegging the mote directly to the ground spot.
        const pinHeight = (stemHeight + bob) * fade;
        const pinWidth = (1 + clamp((camDist - 50) / 220, 0, 1.4)) * fade;
        pos.set(site.x, site.groundY + 0.04, site.z);
        scale.set(pinWidth, Math.max(0.001, pinHeight), pinWidth);
        matrix.compose(pos, identityQuat, scale);
        stemMesh.setMatrixAt(count, matrix);

        // Glowing golden mote at the top of the pin.
        const orbScale = farBoost * fade * reachBoost;
        pos.set(site.x, site.groundY + 0.04 + pinHeight, site.z);
        scale.set(orbScale, orbScale, orbScale);
        matrix.compose(pos, identityQuat, scale);
        coreMesh.setMatrixAt(count, matrix);

        const haloScale = orbScale * (1 + (reducedMotion ? 0 : pulse * 0.1));
        scale.set(haloScale, haloScale, haloScale);
        matrix.compose(pos, identityQuat, scale);
        haloMesh.setMatrixAt(count, matrix);

        count++;
      }
      ringMesh.count = stemMesh.count = coreMesh.count = haloMesh.count = count;
      if (count > 0) {
        ringMesh.instanceMatrix.needsUpdate = true;
        stemMesh.instanceMatrix.needsUpdate = true;
        coreMesh.instanceMatrix.needsUpdate = true;
        haloMesh.instanceMatrix.needsUpdate = true;
      }
      return;
    }

    // Software Canvas fallback: project the DOM mote every frame (not at 150 ms)
    // with target hysteresis so it stays pegged to one spot instead of jumping.
    if (!mote) return;
    if (!active) {
      lockedFallbackSite = null;
      mote.hidden = true;
      return;
    }
    const nearby = within(glintRadius);
    const nearest = nearby[0];
    let target = null;
    if (pilot.mode === 'walk' && nearest && nearest.distance <= clueRadius) {
      target = canSee(nearest.site) ? nearest.site : null;
    } else if (lockedFallbackSite && nearby.some(n => n.site === lockedFallbackSite) && canSee(lockedFallbackSite)) {
      target = lockedFallbackSite;
    } else {
      const hit = nearby.find(({ site }) => canSee(site));
      target = hit ? hit.site : null;
    }
    lockedFallbackSite = target;
    mote.hidden = !target;
    if (target) {
      point.set(target.x, target.moteY, target.z).project(camera);
      mote.style.left = (point.x * 50 + 50) + '%';
      mote.style.top = (50 - point.y * 50) + '%';
    }
  }

  // Called on the HUD cadence to manage the "View photograph" button, directional
  // walking clue, and background image preloading for nearby sites.
  function update(enabled) {
    const walking = pilot.mode === 'walk';
    const nearby = enabled && pilot.mode !== 'orbit' ? within(clueRadius) : [];
    const nearest = nearby[0];
    const walkTarget = walking && Boolean(nearest);
    const inReach = walkTarget && nearest.distance <= radius;
    if (walkTarget) {
      preloadPhoto(nearest.photo);
      if (nearby[1] && nearby[1].distance <= radius) preloadPhoto(nearby[1].photo);
    }
    const visible = walkTarget && canSee(nearest.site);
    if (open) open.hidden = !inReach && !dialog?.open;
    if (clue) clue.hidden = !walkTarget || inReach || visible;
    if (clue && !clue.hidden) {
      const angle = wrapAngle(bearing(pilot, nearest.photo) - pilot.heading);
      const sector = Math.round(angle / (Math.PI / 4));
      const direction = ['ahead', 'ahead right', 'right', 'behind right', 'behind', 'behind left', 'left', 'ahead left'][(sector + 8) % 8];
      arrow.style.transform = `rotate(${sector * 45}deg)`;
      const label = `Field photograph · ${Math.round(nearest.distance / 5) * 5} m ${direction}`;
      if (distanceText.textContent !== label) distanceText.textContent = label;
    }
  }

  function dispose() {
    if (markersGroup && scene) scene.remove(markersGroup);
    for (const mesh of [ringMesh, stemMesh, coreMesh, haloMesh]) mesh?.dispose();
    for (const geo of geometries) geo.dispose();
    for (const mat of materials) mat.dispose();
  }

  return { frame, update, view, dispose, sites, markersGroup };
}

export function drawFieldMap(ctx, field, world) {
  const x = value => (.5 + value / world.width) * ctx.canvas.width;
  const y = value => (.5 + value / world.depth) * ctx.canvas.height;
  ctx.save();
  ctx.beginPath();
  for (const line of field.channels) {
    line.forEach(([px,pz],i) => i ? ctx.lineTo(x(px),y(pz)) : ctx.moveTo(x(px),y(pz)));
  }
  ctx.strokeStyle = '#709f9a'; ctx.lineWidth = .65; ctx.stroke();
  ctx.strokeStyle = '#79b8b7'; ctx.lineWidth = 1.35;
  ctx.beginPath();
  for (const {line} of field.rivers) {
    line.forEach(([px, pz], i) => i ? ctx.lineTo(x(px), y(pz)) : ctx.moveTo(x(px), y(pz)));
  }
  ctx.stroke();
  ctx.fillStyle = '#fff3bd'; ctx.strokeStyle = '#39422c'; ctx.lineWidth = 1;
  for (const photo of field.photos) {
    ctx.beginPath(); ctx.arc(x(photo.x), y(photo.z), 2.8, 0, 2*Math.PI); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
