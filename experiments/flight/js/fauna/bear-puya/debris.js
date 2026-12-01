import * as THREE from '../../../vendor/three.module.js';

const BITE_COUNT = 6;
const PIECES_PER_BITE = 8;
const TOTAL = BITE_COUNT * PIECES_PER_BITE;
const GRAVITY = 9.81;
const TAU = Math.PI * 2;

// Stable per-piece variation, independent of playback frame rate or other
// encounters. Scrubbing recreates the same launches and the same ground litter.
function random(index, channel) {
  let n = Math.imul(index + 17, 0x45d9f3b) ^ Math.imul(channel + 101, 0x27d4eb2d);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function bractGeometry() {
  // A bent, tapering leaf/bract scrap; its solid crease catches the light as it
  // tumbles. Coordinates are normalized so each instance has metre dimensions.
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -.45, -.5, -.12, .28, -.42, -.12, .5, .12, -.12,
    -.45, -.5, -.12, .5, .12, -.12, -.10, .5, -.12,
    -.45, -.5, -.12, -.10, .5, -.12, -.04, .04, .5,
    -.10, .5, -.12, .5, .12, -.12, -.04, .04, .5,
    .5, .12, -.12, .28, -.42, -.12, -.04, .04, .5,
    .28, -.42, -.12, -.45, -.5, -.12, -.04, .04, .5,
  ], 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * A finite, deterministic bank of plant scraps for the six authored bites.
 * Positions, forward and ground use the encounter's world-space metres; the
 * parent must retain an identity transform, matching the procedural animal.
 *
 * emitBite captures the solved bite location once. update uses absolute scene
 * time, so reset + fixed-step replay yields identical trajectories and litter.
 * There are two draw calls and no geometry allocation in emitBite or update.
 */
export function createFeedingDebris({ parent, ground = () => 0, scale = 1 } = {}) {
  if (!parent?.isObject3D) throw new TypeError('Pass an identity-transformed Three.js parent for the debris.');
  if (!(Number.isFinite(scale) && scale > 0)) throw new RangeError('Debris scale must be positive.');
  const object = new THREE.Group();
  object.name = 'puya-feeding-debris';
  object.visible = false;
  parent.add(object);

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 1, metalness: 0, flatShading: true, side: THREE.DoubleSide,
  });
  const geometries = [bractGeometry(), new THREE.DodecahedronGeometry(.5, 0)];
  const meshes = geometries.map((geometry, type) => {
    const mesh = new THREE.InstancedMesh(geometry, material, TOTAL / 2);
    mesh.name = type === 0 ? 'puya-falling-bracts' : 'puya-falling-floret-pieces';
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    object.add(mesh);
    return mesh;
  });
  // Beige fibres, dry olive bracts, pale pith and an occasional blue flower
  // fragment echo the supplied puya asset rather than a generic particle glow.
  const colors = [0xc1b28b, 0xaaa47b, 0xe1d3a8, 0x8e9068, 0xb7aa84, 0x87afb2];
  const color = new THREE.Color();
  const position = new THREE.Vector3();
  const forwardDirection = new THREE.Vector3();
  const sideDirection = new THREE.Vector3();
  const size = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const matrix = new THREE.Matrix4();
  const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  const emitted = new Uint8Array(BITE_COUNT);
  const pieces = Array.from({ length: TOTAL }, (_, index) => {
    const type = index % 2, slot = Math.floor(index / 2);
    const sx = (type === 0 ? .015 + .014 * random(index, 0) : .022 + .014 * random(index, 0)) * scale;
    const sy = (type === 0 ? .029 + .024 * random(index, 1) : .021 + .020 * random(index, 1)) * scale;
    const sz = (type === 0 ? .006 + .004 * random(index, 2) : .009 + .006 * random(index, 2)) * scale;
    const restQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, TAU * random(index, 3), 0, 'YXZ'));
    const paletteIndex = index % 8 === 5 ? 5 : Math.floor(random(index, 4) * 5);
    meshes[type].setColorAt(slot, color.setHex(colors[paletteIndex]));
    meshes[type].setMatrixAt(slot, zeroMatrix);
    return {
      type, slot, bite: Math.floor(index / PIECES_PER_BITE), sx, sy, sz, restQ,
      active: false, visible: false, settled: false, releaseTime: 0,
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      px: 0, py: 0, pz: 0, groundHeight: 0,
      firstLanding: 0, bounceDuration: 0, bounceHeight: 0,
      landX: 0, landY: 0, landZ: 0, finalX: 0, finalZ: 0,
      rx: TAU * random(index, 5), ry: TAU * random(index, 6), rz: TAU * random(index, 7),
      spinX: 4 + 9 * random(index, 8), spinY: -6 + 12 * random(index, 9), spinZ: -7 + 14 * random(index, 10),
    };
  });
  for (const mesh of meshes) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }
  let disposed = false, lastTime = NaN, dirty = true;

  function terrain(x, z) {
    const y = ground(x, z);
    return Number.isFinite(y) ? y : 0;
  }

  function emitBite({ index, time, position: origin, forward } = {}) {
    if (disposed) return false;
    if (!Number.isInteger(index) || index < 0 || index >= BITE_COUNT) throw new RangeError('Bite index must be 0–5.');
    if (!Number.isFinite(time) || !origin?.isVector3 || !origin.toArray().every(Number.isFinite)) {
      throw new TypeError('A bite needs finite time and a Three.js world position.');
    }
    if (emitted[index]) return false;
    emitted[index] = 1;
    forwardDirection.set(forward?.x ?? 0, 0, forward?.z ?? 1);
    if (!Number.isFinite(forwardDirection.lengthSq()) || forwardDirection.lengthSq() < 1e-8) forwardDirection.set(0, 0, 1);
    forwardDirection.normalize();
    sideDirection.set(forwardDirection.z, 0, -forwardDirection.x);
    for (let j = 0; j < PIECES_PER_BITE; j++) {
      const n = index * PIECES_PER_BITE + j, p = pieces[n];
      const spread = (random(n, 11) - .5) * .050 * scale;
      const lip = (.026 + .022 * random(n, 12)) * scale;
      p.x = origin.x + sideDirection.x * spread + forwardDirection.x * lip;
      p.y = origin.y - (.018 + .012 * random(n, 13)) * scale;
      p.z = origin.z + sideDirection.z * spread + forwardDirection.z * lip;
      const out = (.14 + .22 * random(n, 14)) * scale;
      const across = (random(n, 15) - .5) * .44 * scale;
      p.vx = forwardDirection.x * out + sideDirection.x * across;
      p.vy = (-.08 + .13 * random(n, 16)) * scale;
      p.vz = forwardDirection.z * out + sideDirection.z * across;
      // Stagger the handful over the actual bite, not one instantaneous burst.
      p.releaseTime = time + j * .014 + random(n, 17) * .023;
      p.active = true;
      p.visible = false;
      p.settled = false;
      p.landY = terrain(p.x, p.z) + p.sz * .5 + .001;
      for (let solve = 0; solve < 3; solve++) {
        p.firstLanding = Math.max(0, (p.vy + Math.sqrt(p.vy * p.vy + 2 * GRAVITY * Math.max(0, p.y - p.landY))) / GRAVITY);
        p.landX = p.x + p.vx * p.firstLanding;
        p.landZ = p.z + p.vz * p.firstLanding;
        p.landY = terrain(p.landX, p.landZ) + p.sz * .5 + .001;
      }
      p.bounceHeight = (.008 + .014 * random(n, 18)) * scale;
      p.bounceDuration = Math.sqrt(8 * p.bounceHeight / GRAVITY);
      p.finalX = p.landX + p.vx * p.bounceDuration * .22;
      p.finalZ = p.landZ + p.vz * p.bounceDuration * .22;
      p.groundHeight = terrain(p.finalX, p.finalZ);
    }
    dirty = true;
    return true;
  }

  function update(time) {
    if (disposed || !Number.isFinite(time) || (!dirty && time === lastTime)) return api;
    let visible = false;
    for (const p of pieces) {
      const age = time - p.releaseTime;
      if (!p.active || age < 0) {
        p.visible = false;
        p.settled = false;
        meshes[p.type].setMatrixAt(p.slot, zeroMatrix);
        continue;
      }
      p.visible = true;
      visible = true;
      p.settled = age >= p.firstLanding + p.bounceDuration;
      const flight = Math.min(age, p.firstLanding);
      if (age < p.firstLanding) {
        p.px = p.x + p.vx * flight;
        p.py = p.y + p.vy * flight - .5 * GRAVITY * flight * flight;
        p.pz = p.z + p.vz * flight;
        quaternion.setFromEuler(euler.set(p.rx + p.spinX * flight, p.ry + p.spinY * flight, p.rz + p.spinZ * flight));
        // Land flat over the final fraction of the descent so the solid scrap
        // never plants a long corner below the ground while its center bounces.
        const landing = Math.max(0, Math.min(1, (age / Math.max(p.firstLanding, .001) - .68) / .32));
        quaternion.slerp(p.restQ, landing * landing * (3 - 2 * landing));
      } else {
        const b = Math.min(1, (age - p.firstLanding) / p.bounceDuration);
        p.px = p.landX + (p.finalX - p.landX) * b;
        p.pz = p.landZ + (p.finalZ - p.landZ) * b;
        p.py = terrain(p.px, p.pz) + p.sz * .5 + .001 + p.bounceHeight * 4 * b * (1 - b);
        quaternion.copy(p.restQ);
      }
      // This inexpensive floor also handles a slightly varying host ground.
      p.py = Math.max(p.py, terrain(p.px, p.pz) + p.sz * .5 + .001);
      position.set(p.px, p.py, p.pz);
      size.set(p.sx, p.sy, p.sz);
      matrix.compose(position, quaternion, size);
      meshes[p.type].setMatrixAt(p.slot, matrix);
    }
    object.visible = visible;
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    lastTime = time;
    dirty = false;
    return api;
  }

  function reset() {
    if (disposed) return api;
    emitted.fill(0);
    for (const p of pieces) {
      p.active = p.visible = p.settled = false;
      p.px = p.py = p.pz = 0;
      meshes[p.type].setMatrixAt(p.slot, zeroMatrix);
    }
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    object.visible = false;
    lastTime = NaN;
    dirty = true;
    return api;
  }

  const api = {
    object, emitBite, update, reset,
    dispose() {
      if (disposed) return;
      reset();
      disposed = true;
      object.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      for (const mesh of meshes) mesh.dispose();
      material.dispose();
    },
    diagnostics() {
      const active = pieces.filter(p => p.active);
      return {
        disposed, capacity: TOTAL, piecesPerBite: PIECES_PER_BITE,
        emittedBites: Array.from(emitted).flatMap((value, i) => value ? [i] : []),
        count: active.filter(p => p.visible).length,
        airborne: active.filter(p => p.visible && !p.settled).length,
        settled: active.filter(p => p.visible && p.settled).length,
        pieces: active.map(p => ({
          bite: p.bite, position: [p.px, p.py, p.pz], releaseTime: p.releaseTime,
          groundHeight: p.groundHeight, settled: p.settled, visible: p.visible,
        })),
      };
    },
  };
  return api;
}
