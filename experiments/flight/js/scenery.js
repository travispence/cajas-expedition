import {packSward,packGrassProfiles} from './vegetation/hillside.js';
import * as THREE from '../vendor/three.module.js';

export const COVER = Object.freeze({
  unclassified: 0, nativeForest: 1, plantation: 2, paramo: 3, shrubAndHerb: 4,
  pasture: 5, agriculture: 6, bare: 7, built: 8, water: 9,
});
export const COVER_NAMES = [
  '', 'Tree cover', '', 'Grassland', 'Shrubland',
  'Herbaceous wetland', 'Cropland', 'Bare or sparse vegetation', 'Built-up', 'Open water',
];
export const GROUND_STYLES = ['aerial', 'satellite', 'illustrated'];
const sceneryPath = new URL('../data/', import.meta.url);

export function nonVegetated(landCover) {
  return landCover === COVER.bare || landCover === COVER.built || landCover === COVER.water;
}

export function woodlandSuitability(terrainScore, landCover, woodlandShare) {
  if (!landCover) return terrainScore;
  if (nonVegetated(landCover)) return 0;
  const terrainWeight = landCover === COVER.paramo || landCover === COVER.shrubAndHerb ? .72 : .55;
  // WorldCover cells guide the stand pattern. Allow small terrain-favored groves
  // within broad páramo polygons, which can generalize away valley pockets.
  return Math.max(.34 + woodlandShare * 1.68, terrainScore * terrainWeight - .06);
}

export function prefetchScenery() {
  const manifest = fetch(new URL('scenery.json', sceneryPath)).catch(error => ({ error }));
  const cover = fetch(new URL('land-cover.bin', sceneryPath)).catch(error => ({ error }));
  return { manifest, cover };
}

export async function loadSceneryManifest(terrain, prefetched) {
  try {
    const response = await (prefetched?.manifest ?? prefetched ?? fetch(new URL('scenery.json', sceneryPath)));
    if (response?.error) throw response.error;
    if (response.status === 204) return null;
    if (!response.ok) throw new Error(`Scenery manifest (${response.status}).`);
    const manifest = await response.json();
    const [west, south] = terrain.bounds;
    const expectedBounds = [west, south,
      west + (terrain.nx - 1) * terrain.cell / terrain.metresPerDegree[0],
      south + (terrain.ny - 1) * terrain.cell / terrain.metresPerDegree[1],
    ];
    if (manifest.version !== 1 || manifest.grid?.[0] !== terrain.nx || manifest.grid?.[1] !== terrain.ny ||
        !expectedBounds.every((value, i) => Math.abs(value - manifest.bounds?.[i]) < 1e-9)) {
      throw new Error('The scenery crop does not match this terrain grid.');
    }
    return manifest;
  } catch (error) {
    console.warn('Using illustrated scenery.', error.message);
    return null;
  }
}

export async function loadLandCover(manifest, prefetched) {
  if (!manifest?.cover) return null;
  try {
    const response = await (prefetched?.cover ?? prefetched ?? fetch(new URL('land-cover.bin', sceneryPath)));
    if (response?.error) throw response.error;
    if (!response.ok) throw new Error(`Land cover (${response.status}).`);
    const data = new Uint8Array(await response.arrayBuffer());
    const count = manifest.grid[0] * manifest.grid[1];
    if (data.length !== count * 2 || data.subarray(0, count).some(code => code >= COVER_NAMES.length)) {
      throw new Error('The land-cover grid has an invalid size or class.');
    }
    return { classes: data.subarray(0, count), woodland: data.subarray(count) };
  } catch (error) {
    console.warn('Using terrain rules for plant placement.', error.message);
    return null;
  }
}

export async function loadGroundTexture(style, east = false) {
  const loader = new THREE.ImageLoader();
  const [core, strip] = await Promise.all([
    loader.loadAsync(new URL(`${style}.webp`,sceneryPath).href),
    east ? loader.loadAsync(new URL(`east/${style}.webp`,sceneryPath).href) : null,
  ]);
  let image = core;
  if (strip) {
    image = document.createElement('canvas');
    image.width = core.width + strip.width;
    image.height = core.height;
    const ctx = image.getContext('2d');
    ctx.drawImage(core,0,0);
    ctx.drawImage(strip,core.width,0);
  }
  const texture = new THREE.Texture(image);
  texture.needsUpdate = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Tileable hand-built surface studies. The aerial photograph has no blade or
// stone detail at walking distance, so a few metres of material repeat there.
export function createSurfaceTextures(tuftSprays) {
  function paint(size, seed, base, draw, seedLayer) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    // Repeat marks that straddle a boundary, including their antialiased edge.
    function wrap(x, y, reach, mark) {
      const xs = x < reach ? [x, x + size] : x > size - reach ? [x, x - size] : [x];
      const ys = y < reach ? [y, y + size] : y > size - reach ? [y, y - size] : [y];
      for (const px of xs) for (const py of ys) mark(px, py);
    }
    // Seamless multi-scale colour underneath the individual blades and flakes.
    const grids = [5, 12, 32, 78].map((n) => ({ n, data: Float32Array.from({ length: n * n }, random) }));
    function sample({ n, data }, x, y) {
      const u = (x * n) / size,
        v = (y * n) / size,
        i = Math.floor(u),
        j = Math.floor(v);
      const s = u - i,
        t = v - j,
        fx = s * s * (3 - 2 * s),
        fy = t * t * (3 - 2 * t);
      const a = data[j * n + i],
        b = data[j * n + ((i + 1) % n)],
        c = data[((j + 1) % n) * n + i],
        d = data[((j + 1) % n) * n + ((i + 1) % n)];
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    }
    const pixels = ctx.createImageData(size, size),
      channels = [1, 3, 5].map((i) => parseInt(base.slice(i, i + 2), 16));
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const coarse = sample(grids[0], x, y) - 0.5,
          middle = sample(grids[1], x, y) - 0.5;
        const v =
          coarse * 43 +
          middle * 42 +
          (sample(grids[2], x, y) - 0.5) * 45 +
          (sample(grids[3], x, y) - 0.5) * 32 +
          (random() - 0.5) * 27;
        const i = (y * size + x) * 4;
        pixels.data.set(
          [channels[0] + v + middle * 13, channels[1] + v, channels[2] + v - middle * 10, 255],
          i,
        );
      }
    ctx.putImageData(pixels, 0, 0);
    draw(ctx, random, wrap, size);
    let texture;
    if(seedLayer){
      const pixels=ctx.getImageData(0,0,size,size);
      const data=seedLayer(new Uint8Array(pixels.data.buffer),size,tuftSprays);
      texture=new THREE.DataTexture(data,size,size);
      texture.flipY=true;
      texture.generateMipmaps=true;
      texture.magFilter=THREE.LinearFilter;
      texture.minFilter=THREE.LinearMipmapLinearFilter;
      texture.needsUpdate=true;
    }else texture=new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }
  const turf = paint(384, 883, '#796d4c', (ctx, r, wrap, size) => {
    ctx.globalAlpha = 0.72;
    for (let i = 0; i < 7400; i++) {
      const x = r() * size,
        y = r() * size,
        angle = r() * 3.8 + Math.sin((y / size) * 6.283),
        rad = 0.8 + r() ** 2 * 13;
      const dx = Math.cos(angle) * rad,
        dy = Math.sin(angle) * rad;
      ctx.strokeStyle = ['#423e30', '#58523b', '#857e55', '#9e905f', '#b7a376', '#68704b'][i % 6];
      ctx.lineWidth = 0.48 + r() * 1.35;
      wrap(x, y, rad + 2, (px, py) => {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + dx * 0.6 - dy * 0.18, py + dy * 0.6, px + dx, py + dy);
        ctx.stroke();
      });
    }
  },packSward);
  const stone = paint(384, 2145, '#736f66', (ctx, r, wrap, size) => {
    ctx.globalAlpha = 0.6;
    for (let i = 0; i < 3900; i++) {
      const x = r() * size,
        y = r() * size,
        rad = 0.45 + r() ** 5 * 14,
        angle = r() * 3.14;
      ctx.fillStyle = ['#65645e', '#88847a', '#817c72', '#6c6c64', '#979388', '#68645f'][i % 6];
      wrap(x, y, rad + 1, (px, py) => {
        ctx.beginPath();
        ctx.ellipse(px, py, rad, rad * 0.48, angle, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    for (let i = 0; i < 24; i++) {
      const x = r() * size,
        y = r() * size,
        dx = 8 + r() * 32,
        dy = (r() - 0.35) * 16,
        bend = (r() - 0.5) * 8;
      ctx.strokeStyle = i % 3 ? '#565651' : '#aaa598';
      ctx.lineWidth = 0.6 + r() * 0.7;
      wrap(x, y, 42, (px, py) => {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + dx * 0.42, py + dy * 0.42 + bend);
        ctx.lineTo(px + dx, py + dy);
        ctx.stroke();
      });
    }
  },tuftSprays && packGrassProfiles);
  return { turf, stone };
}

function stoneGeometry(positions, colors, normals, indices) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  if (indices) geometry.setIndex(indices);
  if (normals) geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  else geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

// Each profile has a buried foot, an exposed belly, a chipped shoulder and a
// worn crown. Rounded surfaces share some shading across facets. The split
// blocks keep their sharp inward faces and a real, open cleft between them.
export function createRockGeometry(form) {
  const feet = [];
  const positions = [],
    colors = [],
    normals = [];
  const round = form === 'erratic',
    split = form === 'split';
  function block(ox, oz, rx, ry, rz, seed, cut) {
    const n = round ? 15 : 9;
    const profile = round
      ? [
          [-1, 0.68],
          [0.012, 0.92],
          [0.25, 1],
          [0.48, 0.97],
          [0.67, 0.81],
          [0.81, 0.56],
          [0.89, 0.27],
        ]
      : [
          [-1.12, 0.77],
          [0.03, 1],
          [0.44, 0.98],
          [0.63, 0.78],
        ];
    const rim = Array.from({ length: n }, (_, i) => {
      const a = ((i + 0.19 * Math.sin(i * 5.6 + seed)) / n) * Math.PI * 2;
      const edge = 1 + 0.11 * Math.sin(i * 2.12 + seed);
      const shape = v => Math.sign(v) * Math.pow(Math.abs(v), round ? 0.85 : 0.58) * edge;
      return [shape(Math.cos(a)), shape(Math.sin(a))];
    });
    const rings = profile.map(([h, r], k) =>
      rim.map(([u, v], i) => {
        const taper = r * (1 + 0.06 * Math.sin(i * 2.7 + k * 0.83 + seed));
        const x = u * taper - 0.16 * Math.max(0, h);
        const cutX = cut === 0 ? x : cut > 0 ? Math.max(-0.58, x) : Math.min(0.58, x);
        const z = v * taper + 0.09 * h;
        const tilt = round
          ? -0.19 * u * r + 0.075 * v * r + 0.025 * Math.cos(i * 2.1 + seed)
          : -0.24 * u + 0.1 * v + 0.085 * Math.cos(i * 2.3 + seed);
        const crown = h + Math.max(0, h + 0.16) * tilt;
        return [ox + (cutX + (cut ? 0.1 * z : 0)) * rx, ry * crown, oz + z * rz];
      }),
    );
    feet.push(rings[0]);
    const top = [ox - rx * 0.22, ry * (round ? 0.92 : 0.75), oz + rz * 0.14];
    const a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      normal = new THREE.Vector3(),
      rounded = new THREE.Vector3();
    function face(p, q, r, tone) {
      a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      b.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]);
      normal.crossVectors(a, b).normalize();
      for (const v of [p, q, r]) {
        positions.push(...v);
        colors.push(tone, tone * 0.985, tone * 0.96);
        rounded.set((v[0] - ox) / (rx * rx), (v[1] - 0.12 * ry) / (ry * ry), (v[2] - oz) / (rz * rz)).normalize();
        rounded.lerp(normal, round ? 0.21 : 0.91).normalize();
        normals.push(rounded.x, rounded.y, rounded.z);
      }
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const shade = 0.84 + 0.11 * Math.sin(i * 3.5 + seed);
      for (let k = 1; k < rings.length; k++) {
        const low = rings[k - 1],
          high = rings[k],
          light = shade + 0.038 * k;
        face(low[i], high[i], low[j], light);
        face(low[j], high[i], high[j], light);
      }
      const cap = rings[rings.length - 1];
      face(cap[j], cap[i], top, 0.98 + 0.018 * Math.sin(i + seed));
    }
  }
  if (split) {
    block(-0.33, 0.02, 0.68, 1.04, 0.9, 3, -1);
    block(0.56, -0.08, 0.8, 0.82, 0.74, 13, 1);
  } else if (form === 'pavement') {
    // Low fractured slabs rise just above the peat, with an offset lip at one end.
    block(-.14,.04,1.12,.43,.81,81,0);
    block(.53,-.39,.71,.30,.62,103,0);
  } else if (form === 'shelf') {
    block(0, 0, 1.18, 0.72, 0.87, 18, 0);
    block(0.69, -0.41, 0.67, 0.45, 0.65, 25, 0);
  } else block(0, 0, 1, round ? 1.18 : 0.83, round ? 0.92 : 0.76, round ? 37 : 8, 0);
  const geometry = stoneGeometry(positions, colors, normals);
  geometry.userData.feet = feet;
  return geometry;
}

// The GPU and ground contact use the same upward-facing triangles. A reusable
// boulder stores its projected triangles once, regardless of its instance count.
function topFaces(geometry) {
  const a = geometry.attributes.position.array,
    index = geometry.index?.array,
    faces = [];
  const count = index?.length ?? a.length / 3;
  for (let i = 0; i < count; i += 3) {
    const p = (index?.[i] ?? i) * 3,
      q = (index?.[i + 1] ?? i + 1) * 3,
      r = (index?.[i + 2] ?? i + 2) * 3;
    const x = a[p],
      y = a[p + 1],
      z = a[p + 2];
    const ux = a[q] - x,
      uy = a[q + 1] - y,
      uz = a[q + 2] - z;
    const vx = a[r] - x,
      vy = a[r + 1] - y,
      vz = a[r + 2] - z;
    const det = ux * vz - uz * vx;
    if (det >= -1e-12) continue;
    faces.push({ x, y, z, uy, vy, ax: vz / det, az: -vx / det, bx: -uz / det, bz: ux / det });
  }
  return faces;
}

export function createRockSurface(meta) {
  const { nx, ny, cell } = meta,
    halfX = (meta.originX ?? (nx-1)/2)*cell,
    halfZ = ((ny - 1) * cell) / 2;
  const bins = new Array(nx * ny),
    shared = new WeakMap();
  const binX = x => Math.max(0, Math.min(nx - 1, Math.floor((x + halfX) / cell)));
  const binZ = z => Math.max(0, Math.min(ny - 1, Math.floor((z + halfZ) / cell)));
  function describe(geometry, matrix, boulder) {
    if (!shared.has(geometry)) shared.set(geometry, topFaces(geometry));
    const e = matrix.elements,
      box = geometry.boundingBox.clone().applyMatrix4(matrix);
    // Placements are yaw, translation and per-axis scale. Only XZ is inverted.
    const det = e[0] * e[10] - e[2] * e[8];
    return {
      box,
      faces: shared.get(geometry),
      x: e[12],
      y: e[13],
      z: e[14],
      height: e[5],
      ax: e[10] / det,
      az: -e[8] / det,
      bx: -e[2] / det,
      bz: e[0] / det,
      boulder,
    };
  }
  function add(geometry, matrix, boulder) {
    indexItem(describe(geometry,matrix,boulder));
  }
  function addPatch(box,sample){
    indexItem({box,sample});
  }
  function indexItem(item){
    const {box}=item;
    for (let j = binZ(box.min.z); j <= binZ(box.max.z); j++)
      for (let i = binX(box.min.x); i <= binX(box.max.x); i++) {
        const k = j * nx + i;
        (bins[k] ??= []).push(item);
      }
  }
  // Evaluate one rock's upward-facing triangles. Hammer contact, walking
  // and the fracture lines all use this same surface, including split stones.
  function heightOn(p,x,z,ground=-Infinity) {
    const {min,max}=p.box;
    if (x < min.x || x > max.x || z < min.z || z > max.z || ground >= max.y) return ground;
    if(p.sample)return p.sample(x,z,ground);
    const dx = x - p.x,
      dz = z - p.z,
      lx = dx * p.ax + dz * p.az,
      lz = dx * p.bx + dz * p.bz;
    for (const f of p.faces) {
      const u = (lx - f.x) * f.ax + (lz - f.z) * f.az,
        v = (lx - f.x) * f.bx + (lz - f.z) * f.bz;
      if (u >= -1e-7 && v >= -1e-7 && u + v <= 1.0000001)
        ground = Math.max(ground, p.y + p.height * (f.y + u * f.uy + v * f.vy));
    }
    return ground;
  }
  function heightAt(x, z, ground, intact=false) {
    const nearby = bins[binZ(z) * nx + binX(x)];
    if (!nearby) return ground;
    for (const p of nearby) {
      if (intact || !p.boulder?.broken) ground=heightOn(p,x,z,ground);
    }
    return ground;
  }
  function nearbyBoulders(x, z, range) {
    const result = new Set();
    for (let j = binZ(z - range); j <= binZ(z + range); j++)
      for (let i = binX(x - range); i <= binX(x + range); i++) {
        for (const item of bins[j * nx + i] ?? []) if (item.boulder && !item.boulder.broken) result.add(item.boulder);
      }
    return result;
  }
  function itemsNear(x, z, range) {
    const result = new Set();
    for (let j = binZ(z - range); j <= binZ(z + range); j++)
      for (let i = binX(x - range); i <= binX(x + range); i++) {
        for (const item of bins[j * nx + i] ?? []) result.add(item);
      }
    return [...result];
  }
  // Grid Y increases to the north while the spatial index increases south.
  const hasRock = (gx, gy) => Boolean(bins[(ny - 2 - gy) * nx + gx]?.length);
  return { add, addPatch, describe, heightAt, heightOn, nearbyBoulders, itemsNear, hasRock };
}

// Select two-sided crests at two scales. A high point on a uniformly inclined
// hillside still has an uphill neighbour, while a genuine ridge drops both ways.
export function buildSummitCrags({ meta, heights, habitat, sampleBase, excluded, trailClearance, hash, surface, localRidge, regional }) {
  const { nx, ny, cell } = meta,
    halfX = (meta.originX ?? (nx-1)/2)*cell,
    halfZ = ((ny - 1) * cell) / 2;
  const candidates = [],
    tiles = new Map(),
    summits = [];
  const directions = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 8,
      x = Math.cos(a),
      z = Math.sin(a);
    return {
      x,
      z,
      near: Math.round(x * 3) - nx * Math.round(z * 3),
      far: Math.round(x * 7) - nx * Math.round(z * 7),
    };
  });
  for (let gy = 8; gy < ny - 8; gy++)
    for (let gx = 8; gx < nx - 8; gx++) {
      const i = gy * nx + gx,
        h = heights[i];
      if (h < 3890 || habitat[i * 4 + 1] > 115 || localRidge?.contains(gx*cell-halfX,halfZ-gy*cell)) continue;
      const top =
        h >=
        Math.max(
          heights[i - 1],
          heights[i + 1],
          heights[i + nx],
          heights[i - nx],
          heights[i + nx - 1],
          heights[i + nx + 1],
          heights[i - nx - 1],
          heights[i - nx + 1],
        );
      if (!top && (gx % 2 || gy % 2)) continue;
      let prominence = 0,
        cross;
      for (const d of directions) {
        const drop = h - Math.max(heights[i + d.near], heights[i - d.near]);
        const wide = h - Math.max(heights[i + d.far], heights[i - d.far]);
        const score = 0.6 * drop + 0.4 * wide;
        if (score > prominence) {
          prominence = score;
          cross = d;
        }
      }
      const seed = hash(gx + 513, gy + 921);
      if (prominence < 33 + 21 * seed + Math.max(0, 4160 - h) * 0.092) continue;
      const face = heights[i + cross.far] < heights[i - cross.far] ? 1 : -1;
      candidates.push({
        gx,
        gy,
        x: gx * cell - halfX,
        z: halfZ - gy * cell,
        dx: cross.x * face,
        dz: cross.z * face,
        seed,
        prominence,
        rank: prominence * (0.82 + 0.31 * seed) + (top ? 74 : 0),
      });
    }
  candidates.sort((a, b) => b.rank - a.rank);
  const identity = new THREE.Matrix4();
  // One contact mesh per ledge, batched by terrain tile for rendering.
  function appendLedge(key,{positions,colors,indices}){
    const geometry = stoneGeometry(positions,colors,null,indices);
    surface.add(geometry,identity);
    if(!tiles.has(key))tiles.set(key,{positions:[],colors:[],normals:[],indices:[]});
    const tile=tiles.get(key),offset=tile.positions.length/3;
    tile.positions.push(...positions);
    tile.normals.push(...geometry.attributes.normal.array);
    tile.colors.push(...colors);
    for(const index of indices)tile.indices.push(index+offset);
    geometry.dispose();
  }
  if(localRidge){
    for(const mesh of localRidge.ledges(sampleBase,excluded,trailClearance))appendLedge('east-ridge',mesh);
  }
  for (const c of candidates) {
    const { x, z, dx, dz, seed, prominence, gx, gy } = c;
    const gap = 230 + 130 * seed;
    if (summits.some(s => (s.x - x) ** 2 + (s.z - z) ** 2 < gap * gap)) continue;
    const random = n => hash(gx + n * 131, gy + 67 * n);
    const length = 75 + Math.min(55, prominence * 0.48) + random(1) * 70;
    const breadth = 13 + random(2) * 12 + Math.min(12, prominence * 0.095);
    const lift = Math.min(28, 7 + prominence * 0.15 + 8 * seed);
    // Irregularly spaced sets of shoulders and slots along the strike. Some
    // carry one massive crown, others a handful of teeth with a low saddle.
    const stations = [{ t: 0, crest: 0 }],
      count = 2 + Math.floor(random(3) * 3);
    for (let k = 0; k < count; k++) {
      const left = (k + 0.2 + 0.14 * random(13 + k)) / count,
        right = (k + 0.6 + 0.18 * random(19 + k)) / count;
      const crown = 0.54 + 0.46 * random(27 + k);
      stations.push({ t: left, crest: crown }, { t: right, crest: crown * (0.7 + 0.32 * random(33 + k)) });
      if (k < count - 1)
        stations.push({ t: (k + 0.88 + 0.07 * random(41 + k)) / count, crest: 0.12 + 0.41 * random(47 + k) });
    }
    stations.push({ t: 1, crest: 0 });
    const sections = [stations[0]];
    for (let k = 1; k < stations.length; k++) {
      const a = stations[k - 1],
        b = stations[k],
        steps = Math.ceil((length * (b.t - a.t)) / 8);
      for (let n = 1; n <= steps; n++) {
        const t = n / steps,
          blend = t * (0.3 + 0.7 * t * (3 - 2 * t));
        sections.push({ t: a.t + (b.t - a.t) * t, crest: a.crest + (b.crest - a.crest) * blend });
      }
    }
    const positions = [],
      colors = [],
      normals = [],
      indices = [],
      bands = [];
    const toes = [
      -1.18, -0.94, -0.71, -0.48, -0.3, -0.14, 0.05, 0.23, 0.32, 0.51, 0.74, 0.99, 1.19, 1.39, 1.61, 1.93,
    ];
    let exposed = false,
      blocked = false;
    for (const { t, crest } of sections) {
      const along = (t - 0.5) * length,
        end = Math.min(1, t * 6, (1 - t) * 6),
        width = breadth * (0.35 + 0.65 * end);
      const bend = breadth * (0.22 * Math.sin(t * 6 + seed * 4) + 0.11 * Math.sin(t * 14 + seed * 9));
      const peak = lift * crest,
        waviness = Math.sin(t * 11 + seed * 27);
      // Long rock backs and blunt shoulders lead into a steeper joint face.
      const levels = [
        -4.5,
        -1,
        peak * 0.18,
        peak * 0.43,
        peak * 0.7,
        peak * 0.9,
        peak,
        peak * (0.84 + 0.07 * waviness),
        peak * 0.41,
        peak * 0.31,
        peak * 0.15,
        peak * (0.21 + 0.06 * waviness),
        peak * 0.18,
        peak * 0.04,
        -1.3,
        -4.5,
      ];
      bands.push(
        toes.map((across, j) => {
          const cleft = Math.max(0, Math.cos(t * 35 + seed * 17 + across * 1.36)) ** 2;
          const lateral = bend + across * width * (1 + 0.12 * waviness - 0.15 * cleft)
            + Math.sin(t * 16 + across * 2.3) * width * 0.07;
          const strike = along + across * width * (0.22 * Math.sin(t * 4 + seed * 5) + 0.13);
          const px = x + dz * strike + dx * lateral,
            pz = z - dx * strike + dz * lateral;
          if (excluded(px, pz)) blocked = true;
          const u = Math.max(0, Math.min(1, (trailClearance(px, pz) - 6) / 11)),
            mask = u * u * (3 - 2 * u);
          const ledge = levels[j] - Math.max(0, levels[j]) * cleft * .23;
          const offset = -4.5 + mask * ((end ? ledge : -4.5) + 4.5);
          if (offset > 3) exposed = true;
          return [px, sampleBase(px, pz) + offset, pz];
        }),
      );
    }
    if (blocked || !exposed) continue;
    const span = new THREE.Vector3(),
      cross = new THREE.Vector3(),
      normal = new THREE.Vector3();
    function difference(out, a, b) {
      return out.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    }
    for (let k = 0; k < bands.length; k++)
      for (let j = 0; j < toes.length; j++) {
        const row = bands[k];
        difference(span, bands[Math.min(k + 1, bands.length - 1)][j], bands[Math.max(0, k - 1)][j]);
        difference(cross, row[Math.min(j + 1, row.length - 1)], row[Math.max(0, j - 1)]);
        normal.crossVectors(cross, span).normalize();
        positions.push(...row[j]);
        normals.push(normal.x, normal.y, normal.z);
        const tone = 0.94 + 0.034 * Math.sin(sections[k].t * 8 + seed * 14) + 0.032 * Math.sin(j * 1.72 + seed);
        colors.push(tone, tone * 0.985, tone * 0.965);
        if (k && j) {
          const d = k * toes.length + j,
            a = d - toes.length - 1;
          indices.push(a, a + 1, d - 1, d - 1, a + 1, d);
        }
      }
    const geometry = stoneGeometry(positions, colors, normals, indices);
    surface.add(geometry, identity);
    const key = Math.floor(gx / 64) + Math.floor(gy / 64) * Math.ceil(nx / 64);
    if (!tiles.has(key)) tiles.set(key, { positions: [], colors: [], normals: [], indices: [] });
    const tile = tiles.get(key),
      base = tile.positions.length / 3;
    tile.positions.push(...positions);
    tile.colors.push(...colors);
    tile.normals.push(...normals);
    for (const i of indices) tile.indices.push(base + i);
    geometry.dispose();

    // A weathered apron continues the bedrock down the face. Terrain texels
    // interpolate between the wide upper slope and the narrow talus runout.
    const extent = Math.ceil((length + breadth * 4) / cell);
    for (let iy = Math.max(0, gy - extent); iy <= Math.min(ny - 1, gy + extent); iy++)
      for (let ix = Math.max(0, gx - extent); ix <= Math.min(nx - 1, gx + extent); ix++) {
        const east = (ix - gx) * cell,
          south = (gy - iy) * cell;
        const along = dz * east - dx * south,
          across = dx * east + dz * south;
        const radius = Math.hypot(along / (length * 0.71), (across - breadth * 0.62) / (breadth * 2.65));
        const strength = Math.max(0, Math.min(1, (1.14 - radius) * 1.6));
        const channel = (iy * nx + ix) * 4 + 3;
        habitat[channel] = Math.max(habitat[channel], Math.round(255 * strength));
      }
    summits.push({ ...c, length, breadth });
  }
  const outcrops=[];
  if(regional){
    for(const {mesh,...record} of regional(sampleBase,excluded,trailClearance)){
      const gx=(record.x+halfX)/cell,gy=(halfZ-record.z)/cell;
      const key=Math.floor(gx/64)+Math.floor(gy/64)*Math.ceil(nx/64);
      appendLedge(key,mesh);
      outcrops.push(record);
    }
  }
  return {
    summits,outcrops,
    geometries: Array.from(tiles.values(), t => stoneGeometry(t.positions, t.colors, t.normals, t.indices)),
  };
}

// Seeded 2-D gradient noise. Quintic blending keeps the slope continuous across
// the lattice, including where the three scales of rolling relief overlap.
function createHillNoise() {
  const permutation = Uint8Array.from({ length: 256 }, (_, i) => i);
  let seed = 0x9ac732;
  for (let i = 255; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((seed / 4294967296) * (i + 1));
    [permutation[i], permutation[j]] = [permutation[j], permutation[i]];
  }
  const gradientX = [1, Math.SQRT1_2, 0, -Math.SQRT1_2, -1, -Math.SQRT1_2, 0, Math.SQRT1_2];
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  function corner(x, y, u, v) {
    const k = permutation[(permutation[x & 255] + y) & 255] & 7;
    return gradientX[k] * u + gradientX[(k + 6) & 7] * v;
  }
  return (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j,
      wx = fade(u),
      wy = fade(v);
    const a = corner(i, j, u, v),
      b = corner(i + 1, j, u - 1, v),
      c = corner(i, j + 1, u, v - 1),
      d = corner(i + 1, j + 1, u - 1, v - 1);
    return (a + (b - a) * wx) * (1 - wy) + (c + (d - c) * wx) * wy;
  };
}

// Number the 3 × 3 half-cell samples left-to-right, south-to-north. Both
// source triangles share point 4 on their diagonal. Every split boundary edge
// has exactly the same midpoint in both neighbouring cells and mesh chunks.
const hillPatterns = Array.from({ length: 16 }, (_, bits) => {
  const edges = [
    [0, 1, 2],
    [2, 5, 8],
    [8, 7, 6],
    [6, 3, 0],
  ];
  function side(which) {
    const vertices = [];
    for (const k of which) {
      const [a, m, b] = edges[k];
      if (bits & (1 << k)) vertices.push(4, a, m, 4, m, b);
      else vertices.push(4, a, b);
    }
    return vertices;
  }
  return [side([3, 0]), side([1, 2])];
});
const hillEase = t => {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
};

export function buildHillRelief({ nx, ny, cell, originX }, heights, water, shore, cover, tolerance = 1.25,
  { broad = 46, fold = 17, shoulder = 6 } = {}, refine) {
  const halfWidth = 2 * nx - 1,
    halfHeight = 2 * ny - 1,
    cellColumns = nx - 1;
  const samples = new Float32Array(halfWidth * halfHeight),
    cellFlags = new Uint8Array(cellColumns * (ny - 1));
  const distance = new Uint8Array(nx * ny).fill(4),
    strength = new Float32Array(nx * ny);
  // The streambed corrections in the original survey were fitted with
  // zero extra relief on its last column. Retain that taper for the
  // original channels. The extended valley has its own continuous grade.
  const surveyEdge = originX === undefined ? nx-1 : 2*originX;
  const valleyDistance = y => Math.abs(((ny-1)/2-y)*cell-4750);
  for (let y = 0; y < ny - 1; y++)
    for (let x = 0; x < nx - 1; x++) {
      if (shore.patchAt(x, y, 0) || shore.patchAt(x, y, 1)) {
        const i = y * nx + x;
        distance[i] = distance[i + 1] = distance[i + nx] = distance[i + nx + 1] = 0;
      }
    }
  // Fade over the neighbouring dry cells. The fitted shore triangles, tiny
  // lakes within a single source cell, and the outer skirt all retain their fit.
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      const i = y * nx + x;
      if (!x || !y || x === nx - 1 || y === ny - 1 || water[i] || cover?.[i] === COVER.built ||
          (x === surveyEdge && valleyDistance(y)>=1200)) distance[i] = 0;
      else
        distance[i] = Math.min(
          distance[i],
          distance[i - 1] + 1,
          distance[i - nx] + 1,
          distance[i - nx - 1] + 1,
          distance[i - nx + 1] + 1,
        );
    }
  for (let y = ny - 2; y > 0; y--)
    for (let x = nx - 2; x > 0; x--) {
      const i = y * nx + x;
      distance[i] = Math.min(
        distance[i],
        distance[i + 1] + 1,
        distance[i + nx] + 1,
        distance[i + nx - 1] + 1,
        distance[i + nx + 1] + 1,
      );
      const grade = Math.hypot(heights[i + 1] - heights[i - 1], heights[i + nx] - heights[i - nx]) / (2 * cell);
      const openSlope = 1 - 0.86 * hillEase((grade - 0.24) / 0.58);
      const crest = 1 - 0.65 * hillEase((heights[i] - 4140) / 300);
      strength[i] = hillEase(distance[i] / 3.5) * openSlope * crest;
      // The synthetic high páramo folds can lift the flat valley floor
      // by tens of metres and reverse the inlet. Keep the elevation model here.
      if (originX !== undefined && x>2*originX-4) {
        strength[i] *= 1 - hillEase((x-surveyEdge+4)/4) * hillEase((3290-heights[i])/90)
          * hillEase((1200-valleyDistance(y))/500);
      }
    }

  const perlin = createHillNoise();
  function displacement(x, y, weight) {
    if (!weight) return 0;
    const u = 0.9 * x + 0.435 * y,
      v = 0.9 * y - 0.435 * x;
    const rolling = perlin(u / 355 + 12.31, v / 282 - 4.53);
    const ridge = perlin((0.87 * u - 0.49 * v) / 135 + 37.56 + rolling * 0.64, (0.49 * u + 0.87 * v) / 99 + 14.28);
    const detail = perlin(u / 71 + 4.63 + ridge * 0.28, v / 58 - 23.47);
    return weight * (rolling * broad + ridge * fold + detail * shoulder);
  }
  for (let hy = 0; hy < halfHeight; hy++)
    for (let hx = 0; hx < halfWidth; hx++) {
      const x = hx >> 1,
        y = hy >> 1,
        i = y * nx + x,
        east = hx & 1,
        north = hy & 1;
      // The centre lies on the existing mesh's SE–NW diagonal.
      const a = i + (east && north ? 1 : 0),
        b = i + (north ? nx : east);
      const source = (heights[a] + heights[b]) * 0.5;
      const weight = (strength[a] + strength[b]) * 0.5;
      samples[hy * halfWidth + hx] =
        source + displacement((hx / 2 - (originX ?? (nx-1)/2)) * cell, (hy / 2 - (ny - 1) / 2) * cell, weight);
    }
  // Refine before deciding which edges to split. Workers and footing then
  // consume the same corrected samples, flags and mesh diagonals.
  refine?.(samples, distance);
  const split = new Uint8Array(samples.length);
  // Retain a midpoint when linear interpolation misses the displaced height.
  // The tolerance limits triangle count on almost planar grass and rock.
  for (let hy = 0; hy < halfHeight; hy++)
    for (let hx = 1 - (hy & 1); hx < halfWidth; hx += 2) {
      const i = hy * halfWidth + hx,
        step = hx & 1 ? 1 : halfWidth,
        straight = (samples[i - step] + samples[i + step]) * 0.5;
      if (Math.abs(samples[i] - straight) > tolerance) split[i] = 1;
      else samples[i] = straight;
    }
  for (let y = 0; y < ny - 1; y++)
    for (let x = 0; x < nx - 1; x++) {
      const i = (2 * y + 1) * halfWidth + 2 * x + 1;
      const bits = split[i - halfWidth] | (split[i + 1] << 1) | (split[i + halfWidth] << 2) | (split[i - 1] << 3);
      const diagonal = (samples[i - halfWidth + 1] + samples[i + halfWidth - 1]) * 0.5;
      if (bits || Math.abs(samples[i] - diagonal) > tolerance) cellFlags[y * cellColumns + x] = 16 | bits;
      else samples[i] = diagonal;
    }

  return createHillRelief({ nx, ny }, samples, cellFlags);
}

export function createHillRelief({ nx, ny }, samples, cellFlags) {
  const halfWidth = 2 * nx - 1,
    cellColumns = nx - 1;
  const at = (hx, hy) => samples[hy * halfWidth + hx];
  const elevation = (x, y) => at(2 * x, 2 * y);
  function sample(x, y, fx, fy) {
    const i = 2 * y * halfWidth + 2 * x,
      mask = cellFlags[y * cellColumns + x];
    if (!mask) {
      if (fx + fy <= 1)
        return samples[i] + fx * (samples[i + 2] - samples[i]) + fy * (samples[i + 2 * halfWidth] - samples[i]);
      const d = samples[i + 2 * halfWidth + 2];
      return d + (1 - fx) * (samples[i + 2 * halfWidth] - d) + (1 - fy) * (samples[i + 2] - d);
    }
    // Interpolate the same centre-to-edge fan used by the draw indices.
    let edge, start, end, alongEdge, centreWeight;
    if (fy <= fx && fy <= 1 - fx) {
      edge = 1;
      start = i;
      end = i + 2;
      alongEdge = fx;
      centreWeight = 2 * fy;
    } else if (fx >= fy && fx >= 1 - fy) {
      edge = 2;
      start = i + 2;
      end = i + 2 * halfWidth + 2;
      alongEdge = fy;
      centreWeight = 2 * (1 - fx);
    } else if (fy >= fx && fy >= 1 - fx) {
      edge = 4;
      start = i + 2 * halfWidth + 2;
      end = i + 2 * halfWidth;
      alongEdge = 1 - fx;
      centreWeight = 2 * (1 - fy);
    } else {
      edge = 8;
      start = i + 2 * halfWidth;
      end = i;
      alongEdge = 1 - fy;
      centreWeight = 2 * fx;
    }
    let endWeight = alongEdge - 0.5 * centreWeight;
    if (mask & edge) {
      const mid = (start + end) / 2;
      if (alongEdge < 0.5) {
        end = mid;
        endWeight *= 2;
      } else {
        start = mid;
        endWeight = 2 * endWeight - (1 - centreWeight);
      }
    }
    return (
      centreWeight * samples[i + halfWidth + 1] +
      (1 - centreWeight - endWeight) * samples[start] +
      endWeight * samples[end]
    );
  }
  function pattern(x, y) {
    const mask = cellFlags[y * cellColumns + x];
    return mask ? hillPatterns[mask & 15] : null;
  }
  function patchAt(x, y, side) {
    const topology = pattern(x, y);
    if (!topology) return;
    const land = [];
    for (const node of topology[side]) {
      const hx = 2 * x + (node % 3),
        hy = 2 * y + Math.floor(node / 3);
      land.push(hx * 0.5, hy * 0.5, at(hx, hy));
    }
    return { land, hill: true };
  }
  return { at, elevation, sample, pattern, patchAt, samples, cellFlags };
}

// Sparse depths in centimetres on an eighth-cell lattice. Each affected cell
// replaces its original land triangles in both renderers and in ground queries.
export const BED_DIVISIONS = 8;
export function streambedSurface(meta, nodes, originalHeight, hillCell, shorePatch, subdivisions=BED_DIVISIONS, coarseNodes=[]) {
  const countOf = src => (src?.nodes ? src.nodes.length : src?.length || 0);
  if (!countOf(nodes) && !countOf(coarseNodes)) return null;
  const n = subdivisions, nx = meta.nx, ny = meta.ny, columns = (nx - 1) * n + 1;
  const coarseColumns = (nx - 1) * BED_DIVISIONS + 1;
  function buildDepthMap(src) {
    if (!src) return new Map();
    if (src.nodes && src.values) {
      const map = new Map(), scale = src.scale ?? 1, keys = src.nodes, vals = src.values;
      for (let i = 0; i < keys.length; i++) map.set(keys[i], vals[i] * scale);
      return map;
    }
    return new Map(src);
  }
  const depths = buildDepthMap(nodes), coarse = buildDepthMap(coarseNodes), cells = new Map();
  const hasCoarse = coarse.size > 0;
  const hasCell = new Uint8Array(nx * ny);
  function markCells(values, cols, divisions) {
    for (const [key] of values) {
      const u = key % cols, v = Math.floor(key / cols);
      const x0 = Math.max(0, Math.floor((u - 1) / divisions)), x1 = Math.min(nx - 1, Math.floor(u / divisions));
      const y0 = Math.max(0, Math.floor((v - 1) / divisions)), y1 = Math.min(ny - 1, Math.floor(v / divisions));
      for (let x = x0; x <= x1; x++)
        for (let y = y0; y <= y1; y++) {
          const idx = y * nx + x;
          if (!hasCell[idx]) { hasCell[idx] = 1; cells.set(idx, null); }
        }
    }
  }
  markCells(depths, columns, n);
  markCells(coarse, coarseColumns, BED_DIVISIONS);
  // Fine local cuts need dense triangles only in the five-metre squares they touch.
  const stride=n/BED_DIVISIONS, refined=new Set();
  if(stride>1) for(const [key] of depths) {
    const u=key%columns,v=Math.floor(key/columns);
    for(const i of [u-1,u])for(const j of [v-1,v])
      refined.add(Math.floor(j/stride)*columns+Math.floor(i/stride));
  }
  const denseAt = (x,y,i,j) => stride > 1 && refined.has((y*n+j)/stride*columns+(x*n+i)/stride);
  const fineDepth = (u,v) => (depths.get(v*columns+u) || 0)/100;
  const coarseDepth = (u,v) => (coarse.get(v*coarseColumns+u) || 0)/100;
  const has = (x,y) => x >= 0 && y >= 0 && x < nx && y < ny && hasCell[y*nx+x] === 1;
  // The hill fan has a SW-to-NE diagonal as well as the source DEM diagonal.
  const flipped = (x,y,i,j) => i === j && hillCell(x,y);
  function interpolateDepth(gx,gy,x,y,divisions,depth) {
    const u=Math.floor(gx*divisions), v=Math.floor(gy*divisions), a=gx*divisions-u, b=gy*divisions-v;
    const sw=depth(u,v), se=depth(u+1,v), nw=depth(u,v+1), ne=depth(u+1,v+1);
    if (flipped(x,y,u%divisions,v%divisions)) return a>=b ? sw+(se-sw)*a+(ne-se)*b : sw+(ne-nw)*a+(nw-sw)*b;
    return a+b<=1 ? sw+(se-sw)*a+(nw-sw)*b : ne+(nw-ne)*(1-a)+(se-ne)*(1-b);
  }
  function depthAt(gx,gy) {
    const x=Math.floor(gx), y=Math.floor(gy);
    if (!has(x,y)) return 0;
    return interpolateDepth(gx,gy,x,y,n,fineDepth)
      + (hasCoarse ? interpolateDepth(gx,gy,x,y,BED_DIVISIONS,coarseDepth) : 0);
  }
  // Clip fitted shore land against the same depth triangles. New vertices
  // interpolate the source shore plane and the incision independently.
  function clippedShore(shore,x,y) {
    const land=[];
    function clip(poly,distance) {
      const out=[];
      for(let i=0;i<poly.length;i++) {
        const a=poly[i], b=poly[(i+1)%poly.length], da=distance(a), db=distance(b);
        if(da>=0)out.push(a);
        if((da<0 && db>0)||(da>0 && db<0)) {
          const t=da/(da-db);out.push(a.map((v,k)=>v+t*(b[k]-v)));
        }
      }
      return out;
    }
    for(let k=0;k<shore.land.length;k+=9) {
      const tri=[0,3,6].map(a=>shore.land.slice(k+a,k+a+3));
      const u=tri.map(p=>p[0]), v=tri.map(p=>p[1]);
      function addTile(i,j,step) {
        const left=x+i/n,bottom=y+j/n,width=step/n;
        const tile=clip(clip(clip(clip(tri,p=>p[0]-left),p=>left+width-p[0]),p=>p[1]-bottom),p=>bottom+width-p[1]);
        if (!tile.length) return;
        const diagonal = flipped(x,y,i,j) ? p=>p[0]-left-p[1]+bottom : p=>left+bottom+width-p[0]-p[1];
        for(const sign of [1,-1]) {
          const poly=clip(tile,p=>sign*diagonal(p));
          for(let m=1;m+1<poly.length;m++)for(const [gx,gy,h] of [poly[0],poly[m],poly[m+1]])
            land.push(gx,gy,h-depthAt(gx,gy));
        }
      }
      for(let j=Math.floor((Math.min(...v)-y)*n/stride)*stride;j<Math.ceil((Math.max(...v)-y)*n);j+=stride)
        for(let i=Math.floor((Math.min(...u)-x)*n/stride)*stride;i<Math.ceil((Math.max(...u)-x)*n);i+=stride) {
          if(denseAt(x,y,i,j))for(let v=j;v<j+stride;v++)for(let u=i;u<i+stride;u++)addTile(u,v,1);
          else addTile(i,j,stride);
        }
    }
    return {...shore,land,bed:true};
  }
  function patchAt(x,y,side) {
    if (!has(x,y)) return;
    const key=y*nx+x;
    let pair=cells.get(key);
    if (!pair) {
      pair=[{land:[],bed:true},{land:[],bed:true}];
      const n1 = n + 1, cached = new Array(n1 * n1);
      const vertex=(i,j)=>{
        const idx = j * n1 + i;
        let v = cached[idx];
        if (v !== undefined) return v;
        const gx=x+i/n, gy=y+j/n;
        const base = hasCoarse ? interpolateDepth(gx,gy,Math.floor(gx),Math.floor(gy),BED_DIVISIONS,coarseDepth) : 0;
        v = [gx,gy,originalHeight(gx,gy)-fineDepth(x*n+i,y*n+j)-base];
        cached[idx] = v;
        return v;
      };
      function square(i,j,step) {
        const sw=vertex(i,j), se=vertex(i+step,j), nw=vertex(i,j+step), ne=vertex(i+step,j+step);
        const below=pair[Number(i+j>=n)].land, above=pair[Number(i+j+step>=n)].land;
        if (flipped(x,y,i,j)) { below.push(sw[0],sw[1],sw[2],se[0],se[1],se[2],ne[0],ne[1],ne[2]); above.push(sw[0],sw[1],sw[2],ne[0],ne[1],ne[2],nw[0],nw[1],nw[2]); }
        else { below.push(sw[0],sw[1],sw[2],se[0],se[1],se[2],nw[0],nw[1],nw[2]); above.push(se[0],se[1],se[2],ne[0],ne[1],ne[2],nw[0],nw[1],nw[2]); }
      }
      for(let j=0;j<n;j+=stride)for(let i=0;i<n;i+=stride) {
        if(denseAt(x,y,i,j))for(let v=j;v<j+stride;v++)for(let u=i;u<i+stride;u++)square(u,v,1);
        else square(i,j,stride);
      }
      for(const s of [0,1]) {
        const shore=shorePatch?.(x,y,s);
        if(shore)pair[s]=clippedShore(shore,x,y);
      }
      cells.set(key,pair);
    }
    return pair[side];
  }
  return {has, depthAt, patchAt};
}
