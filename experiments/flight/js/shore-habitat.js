import { PLANT } from './plant-art.js';
import { HIKE, makeHike } from './expedition-route.js';

const fade = (near, far, distance) => {
  const t = Math.max(0, Math.min(1, (distance - near) / (far - near)));
  return 1 - t * t * (3 - 2 * t);
};

// Measure from the mapped banks, including island shores. The field is prepared once
// at the terrain nodes. Walking and rock placement still use the exact water triangles.
export function makeShoreHabitat(meta, routes, noise) {
  const { nx, ny, cell, lakes } = meta,
    halfX = (meta.originX ?? (nx - 1) / 2),
    halfZ = (ny - 1) / 2;
  const nearest = new Float32Array(nx * ny).fill(Infinity),
    owner = new Int16Array(nx * ny).fill(-1);
  const reach = 125 / cell;
  lakes.forEach((lake, id) => {
    for (const ring of [lake.outline, ...(lake.islands || [])]) {
      for (let j = 0; j < ring.length; j++) {
        const [x, y] = ring[j],
          [u, v] = ring[(j + 1) % ring.length],
          dx = u - x,
          dy = v - y,
          length = dx * dx + dy * dy;
        if (!length) continue;
        const x0 = Math.max(0, Math.ceil(Math.min(x, u) - reach)),
          x1 = Math.min(nx - 1, Math.floor(Math.max(x, u) + reach));
        const y0 = Math.max(0, Math.ceil(Math.min(y, v) - reach)),
          y1 = Math.min(ny - 1, Math.floor(Math.max(y, v) + reach));
        for (let gy = y0; gy <= y1; gy++)
          for (let gx = x0; gx <= x1; gx++) {
            const i = gy * nx + gx,
              t = Math.max(0, Math.min(1, ((gx - x) * dx + (gy - y) * dy) / length));
            const d = (gx - x - t * dx) ** 2 + (gy - y - t * dy) ** 2;
            if (d < nearest[i]) {
              nearest[i] = d;
              owner[i] = id;
            }
          }
      }
    }
  });
  const hike = routes?.etapa?.some((r) => r.id === HIKE.routeId) ? makeHike(routes) : null;
  const bounds = hike && {
    left: Math.min(...hike.points.map((p) => p.x)) - 175,
    right: Math.max(...hike.points.map((p) => p.x)) + 175,
    top: Math.min(...hike.points.map((p) => p.z)) - 175,
    bottom: Math.max(...hike.points.map((p) => p.z)) + 175,
  };
  const meadow = new Float32Array(nx * ny),
    rock = new Float32Array(nx * ny),
    peat = new Float32Array(nx * ny);
  const corridor = new Float32Array(nx * ny);
  for (let gy = 0; gy < ny; gy++)
    for (let gx = 0; gx < nx; gx++) {
      const i = gy * nx + gx,
        x = (gx - halfX) * cell,
        z = (halfZ - gy) * cell;
      const bank = fade(12, 120, Math.sqrt(nearest[i]) * cell);
      let passage = 0,
        slab = 0;
      if (bounds && x >= bounds.left && x <= bounds.right && z >= bounds.top && z <= bounds.bottom) {
        const { distance, s } = hike.nearest({ x, z });
        corridor[i] = fade(65, 170, distance);
        // Open grass on both approaches, with a sheltered woodland fold between them.
        const fold = fade(50, 200, Math.abs(s - 565));
        passage = corridor[i] * (1 - 0.89 * fold);
        slab = corridor[i] * (0.37 + 0.63 * fade(80, 300, s));
      }
      if (!bank && !corridor[i]) continue;
      const patch = noise(x / 73 + 9, z / 73 - 4);
      const local = lakes[owner[i]]?.name,
        grassy = local === 'Unidas',
        ledges = local === 'Toreadora';
      meadow[i] = Math.max(passage, bank * (grassy ? 0.96 : 0.3 + 0.35 * patch));
      rock[i] = Math.max(
        slab * (0.45 + 0.55 * patch),
        bank * (ledges ? 0.95 : grassy ? 0.26 : 0.56) * (0.4 + 0.6 * patch),
      );
      peat[i] = bank * (0.35 + 0.65 * noise(x / 41, z / 41));
    }
  return { hike, bounds, meadow, rock, peat, corridor, nearest, owner };
}

// Scatter pockets along a shoreline by metres of shoreline, independent of its vertex density.
export function visitBankSites(meta, hash, visit) {
  const { nx, ny, cell } = meta;
  meta.lakes.forEach((lake, id) => {
    for (const ring of [lake.outline, ...(lake.islands || [])]) {
      let along = 0,
        next = 12 + hash(id, 71) * 41,
        index = 0;
      for (let j = 0; j < ring.length; j++) {
        const a = ring[j],
          b = ring[(j + 1) % ring.length];
        const dx = (b[0] - a[0]) * cell,
          dz = (a[1] - b[1]) * cell,
          length = Math.hypot(dx, dz);
        while (next < along + length) {
          const u = (next - along) / length,
            x = (a[0] - (meta.originX ?? (nx - 1) / 2)) * cell + dx * u,
            z = ((ny - 1) / 2 - a[1]) * cell + dz * u;
          const seed = hash(id + 64, index + 197);
          visit(x, z, -dz / length, dx / length, seed, lake);
          next += (lake.name === 'Toreadora' || lake.name === 'Unidas' ? 41 : 137) * (0.64 + seed);
          index++;
        }
        along += length;
      }
    }
  });
}

const reedTileSize = 32;
const bankProbes = [0.6, 1.4, 2.8, 5.2];
const fetchProbes = [4, 9, 17, 28, 43, 62, 86, 115, 150, 195, 245];
const fetchAngles = [[1, 0], [Math.cos(0.56), Math.sin(0.56)], [Math.cos(0.56), -Math.sin(0.56)]];
const unit = value => Math.max(0, Math.min(1, value));
const smooth = (low, high, value) => {
  const t = unit((value - low) / (high - low));
  return t * t * (3 - 2 * t);
};

function reedSeed(seed, index) {
  let value = seed ^ Math.imul(index + 1, 0x9e3779b9);
  value = Math.imul(value ^ (value >>> 16), 0x21f0aaad);
  value = Math.imul(value ^ (value >>> 15), 0x735a2d97);
  return (value ^ (value >>> 15)) >>> 0;
}

const reedRoll = (seed, index) => reedSeed(seed, index) / 0x100000000;

function reedBankAt(x, z, ux, uz, sampleWater) {
  for (const offset of bankProbes) {
    const before = sampleWater(x + uz * offset, z - ux * offset);
    const after = sampleWater(x - uz * offset, z + ux * offset);
    if (before === after) continue;
    const sign = after ? 1 : -1;
    const nx = -uz * sign, nz = ux * sign;
    let dry = -offset, wet = offset;
    // Reconcile the mapped ring with the exact fitted triangle boundary.
    for (let i = 0; i < 6; i++) {
      const middle = (dry + wet) / 2;
      if (sampleWater(x + nx * middle, z + nz * middle)) wet = middle;
      else dry = middle;
    }
    return { x: x + nx * wet, z: z + nz * wet, nx, nz };
  }
  return null;
}

function reedBankGrade(bank, level, sampleWater, sampleBankHeight) {
  let grade = 0, lastHeight = level, lastDistance = 0;
  for (const distance of [3, 8, 15]) {
    const x = bank.x - bank.nx * distance, z = bank.z - bank.nz * distance;
    if (sampleWater(x, z)) break;
    const height = sampleBankHeight(x, z);
    if (!Number.isFinite(height)) return Infinity;
    grade = Math.max(grade, Math.abs(height - lastHeight) / (distance - lastDistance));
    lastHeight = height;
    lastDistance = distance;
  }
  return lastDistance ? grade : Infinity;
}

function reedFetch(bank, level, sampleWaterLevel) {
  // Three short water-side rays measure enclosure. This fetch proxy uses neither
  // local wind records nor underwater slope. Probes on islands end a ray.
  let sum = 0;
  for (const [cos, sin] of fetchAngles) {
    const dx = bank.nx * cos - bank.nz * sin, dz = bank.nz * cos + bank.nx * sin;
    let length = 0;
    for (const distance of fetchProbes) {
      const surface = sampleWaterLevel(bank.x + dx * distance, bank.z + dz * distance);
      if (!Number.isFinite(surface) || Math.abs(surface - level) > 0.08) {
        length = (length + distance) / 2;
        break;
      }
      length = distance;
    }
    sum += length;
  }
  return sum / fetchAngles.length;
}

export function shoreRingSegments(ring, meta) {
  let length = 0;
  const segments = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = (b[0] - a[0]) * meta.cell, dz = (a[1] - b[1]) * meta.cell;
    const metres = Math.hypot(dx, dz);
    if (!metres) continue;
    segments.push({
      x: (a[0] - (meta.originX ?? (meta.nx - 1) / 2)) * meta.cell,
      z: ((meta.ny - 1) / 2 - a[1]) * meta.cell,
      ux: dx / metres, uz: dz / metres, start: length, end: length + metres,
    });
    length += metres;
  }
  return { segments, length };
}

function reedFootprint(patch, x, z) {
  const dx = x - patch.x, dz = z - patch.z;
  return ((dx * patch.ux + dz * patch.uz) / patch.halfLength) ** 2 +
    ((dz * patch.ux - dx * patch.uz) / patch.halfWidth) ** 2;
}

/** Illustrative emergent reed cover along the fitted lakes, including island shores. */
export function makeReedHabitat(meta, { mats, sampleHeight, sampleWater, sampleWaterLevel, sampleBankHeight = sampleHeight }) {
  const patches = [], tiles = new Map();
  const tile = coordinate => Math.floor(coordinate / reedTileSize);
  const key = (x, z) => x + ',' + z;
  const limits = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  function add(patch) {
    patches.push(patch);
    const extentX = Math.hypot(patch.ux * patch.halfLength, patch.uz * patch.halfWidth);
    const extentZ = Math.hypot(patch.uz * patch.halfLength, patch.ux * patch.halfWidth);
    const minX = tile(patch.x - extentX), maxX = tile(patch.x + extentX);
    const minZ = tile(patch.z - extentZ), maxZ = tile(patch.z + extentZ);
    limits.minX = Math.min(limits.minX, minX);
    limits.maxX = Math.max(limits.maxX, maxX);
    limits.minZ = Math.min(limits.minZ, minZ);
    limits.maxZ = Math.max(limits.maxZ, maxZ);
    for (let iz = minZ; iz <= maxZ; iz++) {
      for (let ix = minX; ix <= maxX; ix++) {
        const id = key(ix, iz);
        if (!tiles.has(id)) tiles.set(id, []);
        tiles.get(id).push(patch);
      }
    }
  }
  for (const [lakeIndex, lake] of meta.lakes.entries()) {
    for (const [ringIndex, ring] of [lake.outline, ...(lake.islands ?? [])].entries()) {
      const { segments, length } = shoreRingSegments(ring, meta);
      const ringSeed = reedSeed(Number.isInteger(lake.sourceId) ? lake.sourceId : lakeIndex, ringIndex);
      let start = 0, segment = 0, pocket = 0;
      while (length - start >= 12) {
        const seed = reedSeed(ringSeed, pocket++);
        const slotLength = Math.min(length - start, 18 + 25 * reedRoll(seed, 0));
        const offset = slotLength * (0.42 + 0.16 * reedRoll(seed, 1));
        const shoreStation = start + offset;
        start += slotLength;
        while (segments[segment].end < shoreStation) segment++;
        const { x, z, ux, uz, start: from } = segments[segment];
        const bank = reedBankAt(x + ux * (shoreStation - from), z + uz * (shoreStation - from), ux, uz, sampleWater);
        if (!bank) continue;
        const surface = sampleWaterLevel(bank.x + bank.nx * 0.2, bank.z + bank.nz * 0.2);
        if (!Number.isFinite(surface)) continue;
        const bankGrade = reedBankGrade(bank, surface, sampleWater, sampleBankHeight);
        const gentle = 1 - smooth(0.12, 0.56, bankGrade);
        if (!gentle) continue;
        const fetch = reedFetch(bank, surface, sampleWaterLevel);
        const shelter = 1 - smooth(22, 180, fetch);
        // Broken rush beds extend out from the low mats. Test the land
        // behind this bank, then retain the usual water checks on every root.
        const marsh=mats ? Math.max(...[5,12,20].map(d=>mats.at(bank.x-bank.nx*d,bank.z-bank.nz*d))) : 0;
        const suitability = gentle * Math.min(.94,0.12 + 0.72 * shelter + .64*marsh);
        if (reedRoll(seed, 2) >= suitability) continue;

        // One patch per slot, with its ends held well inside the slot. A rejected
        // site opens the full slot. The fitted water mask trims every query.
        const halfLength = Math.min(10, 0.65 * Math.min(offset, slotLength - offset),
          2.7 + 7 * (0.28 + 0.72 * shelter) * (0.42 + 0.58 * reedRoll(seed, 3)));
        const halfWidth = 0.55 + .82*marsh + 1.18 * gentle * (0.25 + 0.75 * shelter) * reedRoll(seed, 4);
        const inset = halfWidth + 0.33 + 0.42 * reedRoll(seed, 5);
        const cx = bank.x + bank.nx * inset, cz = bank.z + bank.nz * inset;
        const y = sampleWaterLevel(cx, cz);
        if (!sampleWater(cx, cz) || !Number.isFinite(y) || Math.abs(y - surface) > 0.08) continue;
        const density = 0.32 + .1*marsh + 0.58 * gentle * (0.25 + 0.75 * shelter) * (0.55 + 0.45 * reedRoll(seed, 6));
        add({
          x: cx, z: cz, y, ux, uz, halfLength, halfWidth, density, seed,
          lakeIndex, lakeName: lake.name, ringIndex, shoreStation, bankGrade, fetch,
        });
      }
    }
  }
  function densityAt(x, z) {
    const local = tiles.get(key(tile(x), tile(z)));
    if (!local) return 0;
    let density = 0, surface;
    for (const patch of local) {
      const d = reedFootprint(patch, x, z);
      if (d >= 1) continue;
      if (surface === undefined) {
        surface = sampleWaterLevel(x, z);
        if (!Number.isFinite(surface)) return 0;
      }
      if (Math.abs(surface - patch.y) <= 0.08) density = Math.max(density, patch.density * (1 - smooth(0.16, 1, d)));
    }
    return density;
  }
  function patchesNear(x, z, radius) {
    if (!(Number.isFinite(x) && Number.isFinite(z) && Number.isFinite(radius) && radius >= 0)) return [];
    const nearby = new Set();
    const maxZ = Math.min(limits.maxZ, tile(z + radius));
    const maxX = Math.min(limits.maxX, tile(x + radius));
    for (let iz = Math.max(limits.minZ, tile(z - radius)); iz <= maxZ; iz++) {
      for (let ix = Math.max(limits.minX, tile(x - radius)); ix <= maxX; ix++) {
        for (const patch of tiles.get(key(ix, iz)) ?? []) {
          const dx = x - patch.x, dz = z - patch.z;
          const along = Math.max(0, Math.abs(dx * patch.ux + dz * patch.uz) - patch.halfLength);
          const across = Math.max(0, Math.abs(dz * patch.ux - dx * patch.uz) - patch.halfWidth);
          if (along * along + across * across <= radius * radius) nearby.add(patch);
        }
      }
    }
    return [...nearby];
  }
  return { patches, densityAt, patchesNear };
}

// A persistent layer fills the middle distance on the hike. Both renderers use these sites.
export function makeTrailPlantTiles(meta, fields, { hash, noise, canGrow, ground }) {
  if (!fields.bounds) return [];
  const { left, right, top, bottom } = fields.bounds,
    tiles = new Map(),
    tileSize = 96,
    spacing = 3.8;
  for (let iz = Math.floor(top / spacing); iz <= Math.ceil(bottom / spacing); iz++) {
    for (let ix = Math.floor(left / spacing); ix <= Math.ceil(right / spacing); ix++) {
      const x = (ix + hash(ix + 91, iz + 5)) * spacing,
        z = (iz + hash(ix + 45, iz + 66)) * spacing;
      const i =
        Math.round((meta.ny - 1) / 2 - z / meta.cell) * meta.nx +
        Math.round((meta.originX ?? (meta.nx - 1) / 2) + x / meta.cell);
      const opening = fields.meadow[i] * fields.corridor[i];
      if (opening < 0.15) continue;
      const swath = noise(x / 24 + z / 63, z / 12),
        seed = hash(ix + 711, iz + 58);
      if (seed > opening * (0.27 + 0.72 * swath)) continue;
      const tx = Math.floor(x / tileSize),
        tz = Math.floor(z / tileSize),
        key = tx + ',' + tz;
      for (let k = 0; k < (swath > 0.5 ? 3 : 2); k++) {
        const r = hash(ix + k * 63, iz + 721),
          xx = x + (k ? (r - 0.5) * 2.8 : 0),
          zz = z + (k ? (hash(ix + 119, iz + k * 19) - 0.5) * 2.7 : 0);
        if (!canGrow(xx, zz, i)) continue;
        const y = ground(xx, zz);
        // Green centres and tawny skirts intermingle within the same stand.
        const kind = r > 0.948 ? PLANT.puya : r < 0.12 + fields.peat[i] * 0.14 ? PLANT.green : PLANT.straw;
        const site = {
          x: xx,
          y,
          z: zz,
          kind,
          size: (0.5 + 0.8 * r) * (0.84 + 0.38 * swath),
          turn: r * 6.283 + swath * 0.96,
        };
        if (!tiles.has(key))
          tiles.set(key, { x: (tx + 0.5) * tileSize, z: (tz + 0.5) * tileSize, sites: [] });
        tiles.get(key).sites.push(site);
      }
    }
  }
  return [...tiles.values()];
}
