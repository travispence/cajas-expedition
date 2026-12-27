// Pure terrain chunk geometry builder shared by world.js (main-thread fallback
// and Node tests) and terrain-worker.js (parallel Web Worker pool in browsers).

export function buildTerrainChunk({
  sx,
  sy,
  cw,
  ch,
  nx,
  ny,
  cell,
  width, origin = width/2,
  depth,
  BASE,
  colors,
  normals,
  hills,
  shore,
  beds,
  bankFills,
  cascadeBed,
  osoBed,
  meadowBank,
  terrainPatch,
  sampleGrid,
}) {
  const vx = cw + 1;
  const count = vx * (ch + 1);
  const positions = new Float32Array(count * 3);
  const c = new Float32Array(count * 3);
  const n = new Float32Array(count * 3);
  const indices = [];

  for (let y = 0; y <= ch; y++) {
    for (let x = 0; x <= cw; x++) {
      const i = (sy + y) * nx + sx + x;
      const k = (y * vx + x) * 3;
      positions[k] = (sx + x) * cell - origin;
      positions[k + 1] = hills.elevation(sx + x, sy + y) - BASE;
      positions[k + 2] = depth / 2 - (sy + y) * cell;
      c.set(colors.subarray(i * 3, i * 3 + 3), k);
      n.set(normals.subarray(i * 3, i * 3 + 3), k);
    }
  }

  const patchPositions = [];
  const patchColors = [];
  const patchNormals = [];
  const bedVertexMap = new Map();
  const halfWidth = 2 * cw + 1;
  const midpoints = new Int32Array(halfWidth * (2 * ch + 1));

  function hillNormal(hx, hy, out, index) {
    const left = Math.max(0, hx - 1);
    const right = Math.min(2 * (nx - 1), hx + 1);
    const south = Math.max(0, hy - 1);
    const north = Math.min(2 * (ny - 1), hy + 1);
    const dx = (hills.at(right, hy) - hills.at(left, hy)) / ((right - left) * cell * 0.5);
    const dz = (hills.at(hx, south) - hills.at(hx, north)) / ((north - south) * cell * 0.5);
    const invLen = 1 / Math.hypot(dx, 1, dz);
    out[index] = -dx * invLen;
    out[index + 1] = invLen;
    out[index + 2] = -dz * invLen;
  }

  function hillVertex(x, y, node) {
    const hx = 2 * x + (node % 3);
    const hy = 2 * y + Math.floor(node / 3);
    if (!(hx % 2 || hy % 2)) return (hy / 2) * vx + hx / 2;
    const key = hy * halfWidth + hx;
    if (midpoints[key]) return midpoints[key];
    const index = count + patchPositions.length / 3;
    const px = 2 * sx + hx;
    const py = 2 * sy + hy;
    midpoints[key] = index;
    patchPositions.push(px * cell * 0.5 - origin, hills.at(px, py) - BASE, depth / 2 - py * cell * 0.5);
    hillNormal(px, py, patchNormals, patchNormals.length);
    const base = (py >> 1) * nx + (px >> 1);
    const east = px & 1;
    const north = py & 1;
    const a = 3 * (base + (east && north ? 1 : 0));
    const b = 3 * (base + (north ? nx : east));
    patchColors.push(
      (colors[a] + colors[b]) * 0.5,
      (colors[a + 1] + colors[b + 1]) * 0.5,
      (colors[a + 2] + colors[b + 2]) * 0.5,
    );
    return index;
  }

  function addPatch(patch, gx, gy, side, a, b, cIdx) {
    const { land } = patch;
    const isBed = Boolean(patch.bed);
    const fine = isBed && (meadowBank?.has(gx, gy) || osoBed?.has(gx, gy) || cascadeBed?.has(gx, gy)) ? 1 : 0;
    const e = fine ? 0.004 : 0.025;
    const inv2e = 1 / (2 * e * cell);
    for (let i = 0; i < land.length; i += 3) {
      const x = land[i], y = land[i + 1], h = land[i + 2], hy = h - BASE;
      let key = -1;
      if (isBed) {
        const rx = x * 16, ry = y * 16;
        if (rx === (rx | 0) && ry === (ry | 0)) {
          key = (ry * 16384 + rx) * 2 + fine;
          const existing = bedVertexMap.get(key);
          if (existing !== undefined && Math.abs(patchPositions[existing * 3 + 1] - hy) < 1e-4) {
            indices.push(count + existing);
            continue;
          }
        }
      }
      const fx = x - gx, fy = y - gy;
      const u = side === 0 ? 1 - fx - fy : 1 - fy;
      const v = side === 0 ? fx : fx + fy - 1;
      const w = 1 - u - v;
      const localIdx = patchPositions.length / 3;
      if (key !== -1) bedVertexMap.set(key, localIdx);
      indices.push(count + localIdx);
      patchPositions.push(x * cell - origin, hy, depth / 2 - y * cell);
      const a3 = a * 3, b3 = b * 3, c3 = cIdx * 3;
      patchColors.push(
        u * colors[a3] + v * colors[b3] + w * colors[c3],
        u * colors[a3 + 1] + v * colors[b3 + 1] + w * colors[c3 + 1],
        u * colors[a3 + 2] + v * colors[b3 + 2] + w * colors[c3 + 2],
      );
      if (isBed) {
        const dx = (sampleGrid(x + e, y) - sampleGrid(x - e, y)) * inv2e;
        const dz = (sampleGrid(x, y - e) - sampleGrid(x, y + e)) * inv2e;
        const invLen = 1 / Math.hypot(dx, 1, dz);
        patchNormals.push(-dx * invLen, invLen, -dz * invLen);
      } else {
        patchNormals.push(
          u * normals[a3] + v * normals[b3] + w * normals[c3],
          u * normals[a3 + 1] + v * normals[b3 + 1] + w * normals[c3 + 1],
          u * normals[a3 + 2] + v * normals[b3 + 2] + w * normals[c3 + 2],
        );
      }
    }
  }

  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const a = y * vx + x, b = a + 1, cIdx = a + vx, d = cIdx + 1;
      const gx = sx + x, gy = sy + y, ga = gy * nx + gx;
      if (
        meadowBank?.has(gx, gy) ||
        osoBed?.has(gx, gy) ||
        cascadeBed?.has(gx, gy) ||
        bankFills?.has(gx, gy) ||
        beds?.has(gx, gy)
      ) {
        addPatch(terrainPatch(gx, gy, 0), gx, gy, 0, ga, ga + 1, ga + nx);
        addPatch(terrainPatch(gx, gy, 1), gx, gy, 1, ga + 1, ga + nx + 1, ga + nx);
        continue;
      }
      const pattern = hills.pattern(gx, gy);
      if (pattern) {
        for (const side of pattern) for (const node of side) indices.push(hillVertex(x, y, node));
        continue;
      }
      const landA = shore.patchAt(gx, gy, 0);
      const landB = shore.patchAt(gx, gy, 1);
      if (landA) addPatch(landA, gx, gy, 0, ga, ga + 1, ga + nx);
      else indices.push(a, b, cIdx);
      if (landB) addPatch(landB, gx, gy, 1, ga + 1, ga + nx + 1, ga + nx);
      else indices.push(b, d, cIdx);
    }
  }

  function joinArray(base, extra) {
    if (!extra.length) return base;
    const merged = new Float32Array(base.length + extra.length);
    merged.set(base);
    merged.set(extra, base.length);
    return merged;
  }

  const outPositions = joinArray(positions, patchPositions);
  const outNormals = joinArray(n, patchNormals);
  const outColors = joinArray(c, patchColors);
  const vertCount = outPositions.length / 3;
  const outIndices = vertCount > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);

  return {
    sx,
    sy,
    cw,
    ch,
    positions: outPositions,
    normals: outNormals,
    colors: outColors,
    indices: outIndices,
    triangleCount: outIndices.length / 3,
  };
}
