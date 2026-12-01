import * as THREE from '../../../vendor/three.module.js';
import { GLTFLoader } from '../../../vendor/addons/loaders/GLTFLoader.js';

// The supplied puya is retained as geometry. A horizontal cut clips every crossing
// triangle and interpolates its attributes; it is not replaced by a proxy plant.
const EPS = 1e-7;
const clamp01 = (n) => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));

function readVertex(geometry, i) {
  const result = {};
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    const value = [];
    for (let k = 0; k < attr.itemSize; k++) value.push(attr.getComponent(i, k));
    result[name] = value;
  }
  return result;
}

function interpolate(a, b, t) {
  const v = {};
  for (const name of Object.keys(a)) v[name] = a[name].map((n, k) => n + (b[name][k] - n) * t);
  if (v.normal) {
    const d = Math.hypot(...v.normal) || 1;
    v.normal = v.normal.map((n) => n / d);
  }
  return v;
}

function clipPolygon(triangle, y, above) {
  const output = [];
  for (let i = 0; i < triangle.length; i++) {
    const a = triangle[i], b = triangle[(i + 1) % triangle.length];
    const da = a.position[1] - y, db = b.position[1] - y;
    const insideA = above ? da >= -EPS : da <= EPS;
    const insideB = above ? db >= -EPS : db <= EPS;
    if (insideA) output.push(a);
    if (insideA !== insideB && Math.abs(da - db) > EPS) {
      const v = interpolate(a, b, da / (da - db));
      v.position[1] = y;
      output.push(v);
    }
  }
  return output;
}

function builder(geometry) {
  const arrays = Object.fromEntries(Object.keys(geometry.attributes).map((name) => [name, []]));
  const groups = [];
  let count = 0;
  return {
    triangle(vertices, materialIndex) {
      const [a, b, c] = vertices.map((v) => v.position);
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-13) return;
      for (const vertex of vertices) for (const [name, array] of Object.entries(arrays)) array.push(...vertex[name]);
      const last = groups[groups.length - 1];
      if (last?.materialIndex === materialIndex) last.count += 3;
      else groups.push({ start: count, count: 3, materialIndex });
      count += 3;
    },
    finish() {
      const result = new THREE.BufferGeometry();
      for (const [name, array] of Object.entries(arrays)) {
        // getComponent has already decoded normalized colours, so use floats.
        result.setAttribute(name, new THREE.Float32BufferAttribute(array, geometry.attributes[name].itemSize));
      }
      for (const group of groups) result.addGroup(group.start, group.count, group.materialIndex);
      if (!result.attributes.normal && count) result.computeVertexNormals();
      result.computeBoundingBox();
      result.computeBoundingSphere();
      return result;
    },
  };
}

/** Clip a BufferGeometry in its own coordinates. Returned geometry owns its data. */
export function splitGeometryAtHeight(geometry, y) {
  if (!Number.isFinite(y)) throw new TypeError('Cut height must be finite.');
  const lower = builder(geometry), upper = builder(geometry), segments = [];
  const indices = geometry.index;
  const n = indices ? indices.count : geometry.attributes.position.count;
  const groups = geometry.groups.length ? geometry.groups : [{ start: 0, count: n, materialIndex: 0 }];
  let groupIndex = 0;
  for (let offset = 0; offset + 2 < n; offset += 3) {
    while (groupIndex < groups.length - 1 && offset >= groups[groupIndex].start + groups[groupIndex].count) groupIndex++;
    const materialIndex = groups[groupIndex].materialIndex;
    const triangle = [0, 1, 2].map((k) => readVertex(geometry, indices ? indices.getX(offset + k) : offset + k));
    for (const [above, out] of [[false, lower], [true, upper]]) {
      const polygon = clipPolygon(triangle, y, above);
      for (let k = 1; k < polygon.length - 1; k++) out.triangle([polygon[0], polygon[k], polygon[k + 1]], materialIndex);
    }
    const cross = [];
    for (let k = 0; k < 3; k++) {
      const a = triangle[k].position, b = triangle[(k + 1) % 3].position;
      const da = a[1] - y, db = b[1] - y;
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        const t = da / (da - db);
        cross.push(new THREE.Vector2(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t));
      } else if (Math.abs(da) < EPS) cross.push(new THREE.Vector2(a[0], a[2]));
    }
    const distinct = cross.filter((p, i) => !cross.slice(0, i).some((q) => q.distanceToSquared(p) < 1e-12));
    if (distinct.length === 2 && distinct[0].distanceToSquared(distinct[1]) > 1e-12) segments.push(distinct);
  }
  return { lower: lower.finish(), upper: upper.finish(), loops: joinCutLoops(segments) };
}

function joinCutLoops(segments) {
  const key = (p) => `${Math.round(p.x * 1e5)},${Math.round(p.y * 1e5)}`;
  const nodes = new Map(), edges = [];
  for (const [a, b] of segments) {
    const ak = key(a), bk = key(b);
    if (ak === bk) continue;
    const edge = { a: ak, b: bk, used: false };
    edges.push(edge);
    for (const [k, point] of [[ak, a], [bk, b]]) {
      if (!nodes.has(k)) nodes.set(k, { point, edges: [] });
      nodes.get(k).edges.push(edge);
    }
  }
  const loops = [];
  for (const edge of edges) {
    if (edge.used) continue;
    const first = edge.a;
    let previous = first, current = edge.b;
    const points = [nodes.get(first).point];
    edge.used = true;
    for (let guard = 0; guard < edges.length && current !== first; guard++) {
      points.push(nodes.get(current).point);
      const next = nodes.get(current).edges.find((e) => !e.used && (e.a === current ? e.b : e.a) !== previous);
      if (!next) break;
      next.used = true;
      previous = current;
      current = next.a === current ? next.b : next.a;
    }
    // Open leaf ribbons do not enclose solid material, and need no cap.
    if (current === first && points.length >= 3) loops.push(points);
  }
  return loops;
}

function capGeometry(loops, y, upward = true) {
  const vertices = [];
  for (const loop of loops) {
    for (const face of THREE.ShapeUtils.triangulateShape(loop, [])) {
      const points = face.map((i) => loop[i]);
      const area = (points[1].x - points[0].x) * (points[2].y - points[0].y) -
        (points[1].y - points[0].y) * (points[2].x - points[0].x);
      // X/Z positive area points toward -Y.
      if ((upward && area > 0) || (!upward && area < 0)) points.reverse();
      for (const p of points) vertices.push(p.x, y, p.y);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function coreOf(loops, fallback = new THREE.Vector2()) {
  let best = null, score = Infinity;
  for (const loop of loops) {
    const center = new THREE.Vector2();
    for (const p of loop) center.add(p);
    center.multiplyScalar(1 / loop.length);
    const radius = loop.reduce((s, p) => s + p.distanceTo(center), 0) / loop.length;
    const candidate = center.distanceTo(fallback) - Math.min(radius, .08) * .15;
    if (radius > .003 && candidate < score) { best = { center, radius }; score = candidate; }
  }
  return best ?? { center: fallback.clone(), radius: .045 };
}

function makeFibres(radius, material) {
  const geometry = new THREE.BufferGeometry();
  const values = [];
  for (let i = 0; i < 32; i++) {
    const a = i * 2.399963229728653, r = radius * (.15 + .75 * Math.sqrt((i + .5) / 32));
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    values.push(x, 0, z, x + Math.sin(i * 1.8) * .009, .012 + (i % 7) * .004, z + Math.cos(i * 2.1) * .009);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(values, 3));
  return new THREE.LineSegments(geometry, material);
}

/** Build from an already loaded Object3D; useful when a game shares a GLTF cache. */
export function createPuyaFromObject(source, options = {}) {
  const height = options.height ?? 1.55;
  const cutRatio = options.cutRatio ?? .48;
  if (!(height > 0) || !(cutRatio > .05 && cutRatio < .95)) throw new RangeError('Use positive height and cutRatio between .05 and .95.');
  source.updateWorldMatrix(true, true);
  const sourceBounds = new THREE.Box3().setFromObject(source);
  if (sourceBounds.isEmpty()) throw new Error('Puya model contains no geometry.');
  const size = sourceBounds.getSize(new THREE.Vector3());
  const center = sourceBounds.getCenter(new THREE.Vector3());
  const scale = height / size.y;
  const normalization = new THREE.Matrix4().makeScale(scale, scale, scale)
    .multiply(new THREE.Matrix4().makeTranslation(-center.x, -sourceBounds.min.y, -center.z));
  const cutHeight = height * cutRatio;
  const root = new THREE.Group(), lower = new THREE.Group(), top = new THREE.Group();
  root.name = 'interactive-puya'; lower.name = 'puya-rooted-lower-half'; top.name = 'puya-detached-top-half';
  root.add(lower, top);
  const capMaterial = new THREE.MeshStandardMaterial({ color: 0xe7d9a4, roughness: 1, side: THREE.DoubleSide });
  const fibreMaterial = new THREE.LineBasicMaterial({ color: 0xeee4bb, transparent: true, opacity: .9 });
  const parts = [], allLoops = [], ownedMaterials = new Set([capMaterial, fibreMaterial]);
  source.traverse((mesh) => {
    if (!mesh.isMesh) return;
    if (mesh.isSkinnedMesh) throw new Error('Puya interaction expects a static plant GLB.');
    const geometry = mesh.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(normalization, mesh.matrixWorld));
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    const materials = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => { const c = m.clone(); ownedMaterials.add(c); return c; });
    const material = Array.isArray(mesh.material) ? materials : materials[0];
    const split = splitGeometryAtHeight(geometry, cutHeight);
    geometry.dispose();
    allLoops.push(...split.loops);
    const base = new THREE.Mesh(split.lower, material), crown = new THREE.Mesh(split.upper, material);
    base.name = `${mesh.name || 'puya'}-lower`; crown.name = `${mesh.name || 'puya'}-top`;
    for (const part of [base, crown]) { part.castShadow = true; part.receiveShadow = true; }
    lower.add(base); top.add(crown);
    parts.push({ base, crown, original: null });
  });
  if (!parts.length) throw new Error('Puya model contains no mesh.');
  const core = coreOf(allLoops, new THREE.Vector2(-center.x * scale, -center.z * scale));
  const cutPoint = new THREE.Vector3(core.center.x, cutHeight, core.center.y);
  top.position.copy(cutPoint);
  for (const part of parts) {
    part.crown.geometry.translate(-cutPoint.x, -cutPoint.y, -cutPoint.z);
    part.original = part.crown.geometry;
  }
  const localLoops = allLoops.map((loop) => loop.map((p) => new THREE.Vector2(p.x - cutPoint.x, p.y - cutPoint.z)));
  const lowerCap = new THREE.Mesh(capGeometry(allLoops, cutHeight + .0003), capMaterial);
  const topCap = new THREE.Mesh(capGeometry(localLoops, -.0003, false), capMaterial);
  const biteCap = new THREE.Mesh(capGeometry([], height - cutHeight), capMaterial);
  const bottomFibres = makeFibres(core.radius, fibreMaterial), topFibres = makeFibres(core.radius, fibreMaterial);
  lowerCap.name = 'puya-pale-broken-core'; topCap.name = 'puya-detached-basal-fracture';
  biteCap.name = 'puya-chewed-upper-face';
  bottomFibres.position.copy(cutPoint); topFibres.rotation.z = Math.PI;
  lower.add(lowerCap, bottomFibres); top.add(topCap, biteCap, topFibres);
  const topHeight = height - cutHeight;
  const basalCore = { center: new THREE.Vector2(), radius: core.radius };
  const tipCore = { center: new THREE.Vector2(), radius: 0 };
  let tipVertices = 0;
  for (const part of parts) {
    const position = part.original.attributes.position;
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) < topHeight - 1e-5) continue;
      tipCore.center.x += position.getX(i);
      tipCore.center.y += position.getZ(i);
      tipVertices++;
    }
  }
  if (tipVertices) tipCore.center.multiplyScalar(1 / tipVertices);
  const biteLocal = new THREE.Vector3();
  const gripLocalLeft = new THREE.Vector3(), gripLocalRight = new THREE.Vector3();
  const gripCoreCenter = new THREE.Vector2();
  const consumptionFrames = new Map();
  let consumed = 0, detached = false, broken = false, consumptionStep = -1, disposed = false;
  let gripOffset = .10, feedingGrip = 0, remainingHeight = topHeight;

  function sourceCoreAtHeight(y, outCenter) {
    // Interpolate the source stalk's sampled cross-section at the actual grip
    // height. Consumption frames run from the flower tip down to the fracture.
    const section = Math.max(0, Math.min(24, (1 - y / topHeight) * 24));
    const a = Math.floor(section), w = section - a;
    const upperCore = prepareFrame(a).core;
    const lowerCore = prepareFrame(Math.min(24, a + 1)).core;
    outCenter.copy(upperCore.center).lerp(lowerCore.center, w);
    return THREE.MathUtils.lerp(upperCore.radius, lowerCore.radius, w);
  }
  function updateLocalPoints(frame) {
    const y = frame.remainingY;
    biteLocal.set(frame.core.center.x, y, frame.core.center.y);
    // Hold near the original fracture while pulling, then slide the hands
    // below the flower tip as it turns toward the mouth. The feeding grip
    // follows the descending bite face while remaining on retained material.
    const attachedY = Math.min(gripOffset, Math.max(0, y - .035));
    const feedingY = y - Math.min(.10, y * .38);
    const gripY = THREE.MathUtils.lerp(attachedY, feedingY, feedingGrip);
    const gripRadius = Math.max(.04, sourceCoreAtHeight(gripY, gripCoreCenter) + .022);
    gripLocalLeft.set(gripCoreCenter.x + gripRadius, gripY, gripCoreCenter.y);
    gripLocalRight.set(gripCoreCenter.x - gripRadius, gripY, gripCoreCenter.y);
  }
  function updateFractureVisibility() {
    lowerCap.visible = broken; bottomFibres.visible = broken;
    topCap.visible = broken && consumptionStep < 24;
    topFibres.visible = broken && consumptionStep < 24;
    biteCap.visible = broken && consumptionStep > 0 && consumptionStep < 24;
  }
  function setBroken(value) {
    broken = Boolean(value);
    updateFractureVisibility();
  }
  function prepareFrame(step) {
    if (consumptionFrames.has(step)) return consumptionFrames.get(step);
    const remainingY = topHeight * (1 - step / 24);
    const loops = [], geometries = [];
    for (const part of parts) {
      if (step === 0) geometries.push(part.original);
      else {
        const split = splitGeometryAtHeight(part.original, remainingY);
        geometries.push(split.lower);
        split.upper.dispose();
        loops.push(...split.loops);
      }
    }
    const frame = {
      remainingY, geometries,
      cap: step === 0 ? biteCap.geometry : capGeometry(loops, remainingY + .0003),
      core: step === 0 ? tipCore : step === 24 ? basalCore : coreOf(loops),
    };
    consumptionFrames.set(step, frame);
    return frame;
  }
  function setConsumed(amount) {
    consumed = clamp01(amount);
    // A finite bank of bite silhouettes avoids allocations during animation and
    // makes backward scrubbing/reset exactly reversible.
    const step = Math.min(24, Math.floor(consumed * 24 + 1e-6));
    if (step === consumptionStep) return api;
    consumptionStep = step;
    const frame = prepareFrame(step);
    parts.forEach((part, i) => { part.crown.geometry = frame.geometries[i]; });
    biteCap.geometry = frame.cap;
    remainingHeight = frame.remainingY;
    updateLocalPoints(frame);
    top.visible = step < 24;
    updateFractureVisibility();
    return api;
  }
  function reset() {
    root.add(top);
    top.position.copy(cutPoint); top.quaternion.identity(); top.scale.setScalar(1);
    top.visible = true; detached = false; gripOffset = .10; feedingGrip = 0;
    consumptionStep = -1; setConsumed(0); setBroken(false);
    root.updateMatrixWorld(true);
    return api;
  }
  const api = {
    root, lower, top, lowerCap, topCap, biteCap, bottomFibres, topFibres,
    height, cutHeight, cutRatio, topHeight, sourceBounds, cutPoint,
    coreCenter: new THREE.Vector3(), coreRadius: core.radius,
    biteLocal, gripLocalLeft, gripLocalRight,
    get remaining() { return 1 - consumed; },
    get remainingHeight() { return remainingHeight; },
    get consumed() { return consumed; },
    get detached() { return detached; },
    get broken() { return broken; },
    setConsumed, setConsumption: setConsumed, setBroken, reset,
    setGripOffset(distance) {
      const next = Math.max(.025, Math.min(topHeight, Number(distance) || .10));
      if (Math.abs(next - gripOffset) < 1e-9) return api;
      gripOffset = next;
      const frame = prepareFrame(Math.max(0, consumptionStep));
      updateLocalPoints(frame);
      return api;
    },
    setFeedingGrip(weight) {
      const next = clamp01(weight);
      if (Math.abs(next - feedingGrip) < 1e-9) return api;
      feedingGrip = next;
      updateLocalPoints(prepareFrame(Math.max(0, consumptionStep)));
      return api;
    },
    async prepareConsumption() {
      for (let step = 0; step <= 24; step++) {
        if (disposed) break;
        prepareFrame(step);
        // Yield so a host can keep showing its loading indicator.
        if (step % 3 === 2) await new Promise((resolve) => setTimeout(resolve, 0));
      }
      return api;
    },
    setBend(angle, twist = 0) {
      top.rotation.set(angle, twist, 0);
      if (Math.abs(angle) > .035 || detached) setBroken(true);
      return api;
    },
    detach(parent = root.parent ?? root) {
      if (!parent?.isObject3D) throw new TypeError('detach parent must be an Object3D.');
      root.updateWorldMatrix(true, true); parent.updateWorldMatrix(true, false);
      parent.attach(top); detached = true; setBroken(true);
      return top;
    },
    getGripPoints(outLeft = new THREE.Vector3(), outRight = new THREE.Vector3()) {
      top.updateWorldMatrix(true, false);
      return { left: outLeft.copy(gripLocalLeft).applyMatrix4(top.matrixWorld), right: outRight.copy(gripLocalRight).applyMatrix4(top.matrixWorld) };
    },
    getBitePoint(out = new THREE.Vector3()) {
      top.updateWorldMatrix(true, false);
      return out.copy(biteLocal).applyMatrix4(top.matrixWorld);
    },
    getBreakPoint(out = new THREE.Vector3()) {
      top.updateWorldMatrix(true, false);
      return out.set(0, 0, 0).applyMatrix4(top.matrixWorld);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      const geometries = new Set();
      for (const item of [root, top]) item.traverse((o) => { if (o.geometry) geometries.add(o.geometry); });
      for (const part of parts) geometries.add(part.original);
      for (const frame of consumptionFrames.values()) {
        for (const geometry of frame.geometries) geometries.add(geometry);
        geometries.add(frame.cap);
      }
      for (const geometry of geometries) geometry.dispose();
      for (const material of ownedMaterials) material.dispose();
      root.removeFromParent(); top.removeFromParent();
    },
  };
  reset();
  return api;
}

/** Load the supplied GLB, or pass an ArrayBuffer / cached glTF scene for offline use. */
export async function createPuya(options = {}) {
  const loader = new GLTFLoader();
  let source = options.object;
  if (!source) {
    const gltf = options.buffer
      ? await loader.parseAsync(options.buffer, options.resourcePath ?? '')
      : await loader.loadAsync(options.url ?? new URL('../assets/puya-clava-herculis.glb', import.meta.url).href);
    source = gltf.scene;
  }
  const plant = createPuyaFromObject(source, options);
  if (options.precompute !== false) await plant.prepareConsumption();
  return plant;
}
