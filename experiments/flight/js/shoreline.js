import { ShapeUtils, Vector2 } from '../vendor/three.module.js';

export function triangulateRings(rings, output, level) {
  const polygon = [], holes = [], vertices = [];
  for (const ring of rings) {
    const contour = [];
    for (const point of ring) {
      const [x, y] = point;
      if (!contour.at(-1)?.equals({ x, y })) {
        contour.push(new Vector2(x, y));
        vertices.push(point);
      }
    }
    if (contour.length > 1 && contour[0].equals(contour.at(-1))) {
      contour.pop(); vertices.pop();
    }
    if (contour.length < 3) {
      vertices.length -= contour.length;
      if (!polygon.length) return;
      continue;
    }
    if (!polygon.length) polygon.push(...contour);
    else holes.push(contour);
  }
  for (const face of ShapeUtils.triangulateShape(polygon, holes)) {
    const [a, b, c] = face.map(index => vertices[index]);
    const winding = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (winding === 0) continue;
    for (const [x, y, height] of winding > 0 ? [a, b, c] : [a, c, b]) output.push(x, y, level ?? height);
  }
}

function interpolate(triangles, x, y) {
  for (let i = 0; i < triangles.length; i += 9) {
    const ax = triangles[i], ay = triangles[i + 1];
    const bx = triangles[i + 3] - ax, by = triangles[i + 4] - ay;
    const cx = triangles[i + 6] - ax, cy = triangles[i + 7] - ay;
    const u = x - ax, v = y - ay, area = bx * cy - by * cx;
    const b = (u * cy - v * cx) / area, c = (bx * v - by * u) / area;
    if (b >= -1e-7 && c >= -1e-7 && b + c <= 1 + 1e-7) {
      const h = triangles[i + 2];
      return h + b * (triangles[i + 5] - h) + c * (triangles[i + 8] - h);
    }
  }
}

export function fitShorelines(data, meta, heights, mask) {
  const { nx, ny, cell, bounds } = meta, stride = nx - 1;
  if (data.grid.join() !== [nx, ny, cell, ...bounds].join() || data.levels.length !== meta.lakes.length) {
    throw new Error('The fitted lake shores do not match the Cajas terrain grid.');
  }
  for (const [i, height, wet] of data.nodes) {
    heights[i] = height; mask[i] = wet;
  }
  const patches = new Map(), waterTriangles = [], waterLake = [];
  if (data.triangulatedPatches) {
    // Fast path for pre-triangulated SHL2 binary: skips ShapeUtils.triangulateShape completely.
    for (const entry of data.triangulatedPatches) {
      const { key, land, water, waterHeight, waterLakes } = entry;
      if (water.length) {
        for (let i = 0; i < water.length; i++) waterTriangles.push(water[i]);
        for (let i = 0; i < waterLakes.length; i++) waterLake.push(waterLakes[i]);
      }
      patches.set(key, { land, water, waterHeight });
    }
  } else {
    for (const [key, dry, ...wet] of data.patches) {
      const land = [], water = [];
      let waterHeight;
      for (const rings of dry) triangulateRings(rings, land);
      for (const [lake, polygons] of wet) {
        const height = data.levels[lake], first = water.length;
        if (polygons) {
          for (const rings of polygons) triangulateRings(rings, water, height);
        } else {
          const index = Math.floor(key / 2), x = index % stride, y = Math.floor(index / stride);
          if (key % 2) water.push(x + 1, y, height, x + 1, y + 1, height, x, y + 1, height);
          else water.push(x, y, height, x + 1, y, height, x, y + 1, height);
          waterHeight = height;
        }
        for (let i = first; i < water.length; i += 9) waterLake.push(lake);
      }
      for (const coordinate of water) waterTriangles.push(coordinate);
      patches.set(key, { land, water, waterHeight });
    }
  }
  function patchAt(x, y, side) {
    return patches.get((y * stride + x) * 2 + side);
  }
  function waterAt(x, y) {
    if (x < 0 || y < 0 || x > stride || y > ny - 1) return;
    const gx = Math.min(stride - 1, Math.floor(x)), gy = Math.min(ny - 2, Math.floor(y));
    const patch = patchAt(gx, gy, x - gx + y - gy <= 1 ? 0 : 1);
    if (patch) return patch.waterHeight ?? interpolate(patch.water, x, y);
  }
  function heightAt(x, y, gx, gy, side) {
    const patch = patchAt(gx, gy, side);
    if (!patch) return;
    const h=patch.waterHeight ?? interpolate(patch.water,x,y) ?? interpolate(patch.land,x,y);
    if (h!==undefined)return h;
    // A shared SHL2 vertex is rounded independently in x and y (float32).
    // Near Llaviucu this puts a sliver of dry trail across the mathematical
    // cell diagonal. Try the adjoining land triangle before falling through
    // to the coarse hillside. Neither lake extent nor water level changes.
    if(Math.abs((x-gx)+(y-gy)-1)<=(Math.abs(x)+Math.abs(y))*2**-24){
      const other=patchAt(gx,gy,1-side);
      if(other)return interpolate(other.land,x,y);
    }
  }
  return { patchAt, waterAt, heightAt, waterTriangles, waterLake, levels: data.levels };
}
