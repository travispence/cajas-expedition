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
    halfX = (nx - 1) / 2,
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
  return { hike, bounds, meadow, rock, peat, corridor };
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
            x = (a[0] - (nx - 1) / 2) * cell + dx * u,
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
        Math.round((meta.nx - 1) / 2 + x / meta.cell);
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
