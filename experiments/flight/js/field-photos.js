import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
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

// A single engraving for the textured 3D slab, Canvas preview and full-size rim.
// Leave the middle clear for the native image when inspecting a photograph.
function engrave(canvas, inset, photo) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height, u = inset;
  ctx.clearRect(0, 0, w, h);
  const brass = ctx.createLinearGradient(0, 0, w * .7, h);
  for (const [stop, color] of [[0,'#fff3b9'],[.17,'#bc813c'],[.36,'#ffe9a5'],[.56,'#98622e'],[.8,'#f4cd7e'],[1,'#ad743b']]) {
    brass.addColorStop(stop, color);
  }
  // The preview is always landscape. Inspection preserves the complete original.
  if (photo) {
    const zoom = Math.max(w / photo.naturalWidth, h / photo.naturalHeight);
    const pw = photo.naturalWidth * zoom, ph = photo.naturalHeight * zoom;
    ctx.drawImage(photo, (w-pw)/2, (h-ph)/2, pw, ph);
  }
  function band(offset, thickness, color) {
    const d = u * (offset + thickness / 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness * u;
    ctx.strokeRect(d, d, w - d*2, h - d*2);
  }
  band(0, 1, '#172d27');
  band(.06, .22, brass);
  band(.68, .15, brass);
  band(.86, .07, '#64451f');
  // Stepped corner mounts and a small turquoise stone in each setting.
  const corner = new Path2D('M0 0H3.5V.6H2.6V1.1H1.65V1.65H1.1V2.6H.6V3.5H0Z');
  const stone = new Path2D('M.28 .82 .82 .28 1.36 .82 .82 1.36Z');
  for (const x of [0, w]) for (const y of [0, h]) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(x ? -u : u, y ? -u : u);
    ctx.lineWidth = .12;
    ctx.strokeStyle = '#503e22';
    const bevel = ctx.createLinearGradient(0,0,1.8,1.8);
    bevel.addColorStop(0,'#96602b');
    bevel.addColorStop(.34,'#fff3be');
    bevel.addColorStop(.58,'#b97d39');
    bevel.addColorStop(.82,'#f2d385');
    bevel.addColorStop(1,'#79542a');
    ctx.fillStyle = bevel;
    ctx.fill(corner); ctx.stroke(corner);
    ctx.fillStyle = '#257265';
    ctx.fill(stone); ctx.stroke(stone);
    ctx.fillStyle = '#70bda2';
    ctx.fill(new Path2D('M.38 .82 .82 .38 1.26 .82Z'));
    ctx.restore();
  }
  // Radiating cuts around the sun above and below the image.
  for (const y of [0,h]) {
    ctx.save();
    ctx.translate(w/2,y);
    ctx.scale(u,y ? -u : u);
    ctx.fillStyle = '#182f28';
    ctx.strokeStyle = brass;
    ctx.lineWidth = .14;
    ctx.beginPath();
    ctx.arc(0,0,1.75,0,Math.PI);
    ctx.fill(); ctx.stroke();
    for (let i = 0; i < 15; i++) {
      ctx.rotate(Math.PI / 16);
      ctx.beginPath();
      ctx.moveTo(.85,0); ctx.lineTo(i%2 ? 1.53 : 1.25,0); ctx.stroke();
    }
    ctx.fillStyle = brass;
    ctx.beginPath(); ctx.arc(0,0,.63,0,2*Math.PI); ctx.fill();
    ctx.restore();
  }
}

export function makeFieldPhotos(field, world, pilot, camera, pause, scene = null, use3dMarkers = Boolean(scene)) {
  const mote = $('photo-mote'), open = $('field-photo-open'), dialog = $('field-print');
  const clue = $('field-photo-clue'), arrow = $('field-photo-bearing'), distanceText = $('field-photo-distance');
  const image = $('field-print-image'), heading = $('field-print-title');
  const point = new Vector3();
  const preview = $('photo-relic'), rim = $('print-rim'), error = $('print-error');
  const direction = $('relic-direction'), action = open?.querySelector('.relic-action');
  let slab, texture, targetSite, paintedSite, enteredAt = 0;
  let reduced = false, lastFrame = 0, resize;
  const coarse = globalThis.matchMedia?.('(pointer:coarse)');
  const normal = new Vector3();
  const pos = new Vector3();
  const scale = new Vector3();
  const identityQuat = new Quaternion();
  const matrix = new Matrix4();
  const preloaded = new Map();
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
    if (preview) {
      texture = new CanvasTexture(preview);
      texture.colorSpace = SRGBColorSpace;
      const box = new BoxGeometry(1, .6, .055);
      // Wrap just the brass edge around the sides, without stretching the photo.
      const { normal, uv } = box.attributes;
      for (let i = 0; i < uv.count; i++) {
        if (normal.getX(i)) uv.setX(i, .008);
        if (normal.getY(i)) uv.setY(i, .012);
      }
      slab = new Mesh(box, new MeshBasicMaterial({ map: texture, toneMapped: false }));
      slab.visible = false;
      markersGroup.add(slab);
      geometries.push(box);
      materials.push(slab.material);
    }
    scene.add(markersGroup);
    if (mote) mote.hidden = true;
  }

  function preloadPhoto(photo) {
    if (typeof Image === 'undefined') return;
    if (preloaded.has(photo)) return;
    const img = new Image();
    img.decoding = 'async';
    img.src = new URL(photo.file, fieldDir).href;
    preloaded.set(photo, img);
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
    error.hidden = true;
    image.hidden = false;
    const href = new URL(photo.file, fieldDir).href;
    const cached = preloaded.get(photo);
    image.alt = photo.alt;
    image.width = cached?.naturalWidth || 1280;
    image.height = cached?.naturalHeight || 720;
    image.src = href;
    heading.textContent = photo.title;
    $('field-print-credit').textContent = 'Photograph by ' + photo.credit;
    $('print-position').textContent = gallery.length > 1 ? (index + 1) + ' / ' + gallery.length : '';
    for (const id of ['print-next', 'print-prev']) $(id).hidden = gallery.length < 2;
  }

  if (rim) {
    const frame = rim.parentElement;
    resize = new ResizeObserver(() => {
      if (!frame.clientWidth) return;
      const ratio = Math.min(2, window.devicePixelRatio);
      rim.width = Math.round(frame.clientWidth * ratio);
      rim.height = Math.round(frame.clientHeight * ratio);
      engrave(rim, parseFloat(getComputedStyle(frame).paddingTop) * ratio);
    });
    resize.observe(frame);
    image.onerror = () => { image.hidden = true; error.hidden = false; };
    image.onload = () => { error.hidden = true; image.hidden = false; };
  }

  function view() {
    if (open.hidden || pilot.mode !== 'walk' || dialog.open) return false;
    gallery = within(radius);
    if (!gallery.length) return false;
    index = 0;
    const source = open.getBoundingClientRect();
    pause();
    show();
    open.focus({ preventScroll: true });
    dialog.showModal();
    if (!reduced) {
      // Lift from the current projected site, turn towards the viewer, then settle.
      const dest = rim.getBoundingClientRect();
      const x = source.left + source.width/2 - dest.left - dest.width/2;
      const y = source.top + source.height/2 - dest.top - dest.height/2;
      const scale = clamp(source.width / dest.width, .08, .55);
      rim.parentElement.animate([
        { transform: `translate(${x}px,${y}px) scale(${scale})` },
        { transform: `perspective(1100px) translate(${x*.63}px,${y*.63-54}px) rotateY(-29deg) rotateX(12deg) scale(${scale+.12})`, offset: .32 },
        { transform: 'perspective(1100px) translateY(-5px) rotateY(3deg) scale(1.015)', offset: .82 },
        { transform: 'none' },
      ], {duration: 800, easing: 'cubic-bezier(.25,.55,.36,1)'});
    }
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

  // Only the nearest reachable glint unfolds. Keep the action's hit area on
  // its projection even between HUD updates, including in first-person view.
  function placeRelic(elapsed, active) {
    if (slab) slab.visible = false;
    if (!preview || !targetSite || !active || dialog.open) return false;
    const site = targetSite;
    const photo = preloaded.get(site.photo);
    const ready = photo?.complete && photo.naturalWidth > 0;
    camera.updateMatrixWorld();
    if (!ready || !canSee(site)) {
      open.classList.remove('anchored');
      preview.hidden = true;
      const turn = wrapAngle(bearing(pilot, site.photo) - pilot.heading);
      direction.style.transform = `rotate(${turn}rad)`;
      enteredAt = elapsed;
      return false;
    }
    if (paintedSite !== site) {
      engrave(preview, 32, photo);
      if (texture) texture.needsUpdate = true;
      paintedSite = site;
    }

    const t = reduced ? 1 : 1 - (1 - clamp((elapsed - enteredAt) / .65, 0, 1)) ** 3;
    const drift = reduced ? 0 : Math.sin(elapsed * 1.9);
    // Size in metres, with readable limits at the edge of reach and close up.
    const depth = -pos.set(site.x,site.moteY,site.z).applyMatrix4(camera.matrixWorldInverse).z;
    const pixelsPerMetre = innerHeight * camera.projectionMatrix.elements[5] / (2 * depth);
    const width = clamp(1.8 * pixelsPerMetre, 104, Math.min(208, innerWidth * .42, innerHeight * .34));
    const lift = (width * .34 + 18) * t + drift * 3;
    const size = width * (.24 + .76*t);
    // Keep the raised edges inside the viewport while the pin stays fixed.
    const margin = size * .55 + 8;
    const x = clamp((point.x + 1) * innerWidth/2, margin, innerWidth - margin);
    const bottom = innerHeight - (coarse?.matches ? 184 : 90);
    const y = clamp((1 - point.y) * innerHeight/2 - lift, 76 + size*.32, bottom - size*.32);
    if (slab) {
      slab.position.set(x * 2/innerWidth - 1, 1 - y * 2/innerHeight, point.z).unproject(camera);
      slab.quaternion.copy(camera.quaternion);
      slab.rotateY((1-t)*1.35 + drift*.105);
      slab.scale.setScalar(size / pixelsPerMetre);
      slab.visible = true;
    } else {
      preview.hidden = false;
    }
    open.classList.add('anchored');
    open.style.setProperty('--site-x', x + 'px');
    open.style.setProperty('--site-y', y + 'px');
    open.style.setProperty('--site-width', size + 'px');
    action.classList.toggle('above', y + size*.3 + 66 > bottom);
    return true;
  }

  // Called every render frame so 3D markers (and Canvas fallback mote) stay locked
  // to the camera projection at full frame rate with zero 150 ms stutter.
  function frame(elapsed, enabled, reducedMotion = false) {
    lastFrame = elapsed;
    reduced = reducedMotion;
    const active = enabled && pilot.mode !== 'orbit' && !dialog?.open;
    const anchored = placeRelic(elapsed, active && pilot.mode === 'walk');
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
        const orbScale = anchored && site === targetSite ? .32 : farBoost * fade * reachBoost;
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
    if (!active || anchored) {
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

  // Called on the HUD cadence to manage the retrieval button, directional
  // walking clue, and background image preloading for nearby sites.
  function update(enabled) {
    const walking = pilot.mode === 'walk';
    const nearby = enabled && pilot.mode !== 'orbit' ? within(clueRadius) : [];
    const nearest = nearby[0];
    const walkTarget = walking && Boolean(nearest);
    const inReach = walkTarget && nearest.distance <= radius;
    if (!dialog?.open) {
      // Keep only the current site's preview and the next reachable photograph.
      const first = walkTarget ? nearest.photo : null;
      const second = walkTarget && nearby[1]?.distance <= radius ? nearby[1].photo : null;
      for (const photo of preloaded.keys()) {
        if (photo !== first && photo !== second) preloaded.delete(photo);
      }
      if (first) preloadPhoto(first);
      if (second) preloadPhoto(second);

      const next = inReach ? nearest.site : null;
      if (targetSite !== next) {
        targetSite = next;
        enteredAt = lastFrame;
        open?.classList.remove('anchored');
        if (preview) preview.hidden = true;
      }
      if (open) open.hidden = !inReach;
    }
    if (clue) clue.hidden = !walkTarget || inReach || canSee(nearest.site);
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
    resize?.disconnect();
    preloaded.clear();
    texture?.dispose();
    for (const geo of geometries) geo.dispose();
    for (const mat of materials) mat.dispose();
  }

  return { frame, update, view, dispose, sites, markersGroup };
}

export function drawFieldMap(ctx, field, world) {
  const x = value => (.5 + (value - (world.centerX??0)) / world.width) * ctx.canvas.width;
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
