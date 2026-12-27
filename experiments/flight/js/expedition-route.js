import { HIKER_PACE, advancePilot } from './motion.js';

// Distances are metres along the stored OSM alignment of Ruta 1, in its original direction.
export const HIKE = Object.freeze({ routeId: 'etapa-route-1', start: 800, end: 1800, discovery: 85 });
export const EVENING = '2026-06-15T20:30';
export const STOPS = {
  toreadora: 'Toreadora shore',
  unidas: 'Unidas overlook',
  photo: 'Photograph of Unidas',
  ridge: 'Condor ridge',
  lookout: 'Eastern lookout',
  sky: 'Yacana in the evening sky',
};
export const AIR = [
  { id: 'ridge', x: 4610, z: -3430, radius: 160 },
  // Prepared terrain overlook 20, above the Toreadora basin.
  { id: 'lookout', x: 6200, z: -3060, radius: 170 },
];
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);
export { distance, bearing };

export function makeHike(routes) {
  const line = routes.etapa?.find((route) => route.id === HIKE.routeId)?.lines?.[0];
  if (!line?.length) throw new Error('The Toreadora–Unidas expedition requires the bundled Ruta 1 alignment.');
  return trailSegment(line, HIKE.start, HIKE.end);
}

export function trailSegment(line, start = 0, end = Infinity) {
  const points = [];
  let along = 0;
  for (let i = 1; i < line.length; i++) {
    const [x, z] = line[i - 1],
      dx = line[i][0] - x,
      dz = line[i][1] - z;
    const length = Math.hypot(dx, dz);
    if (!length) continue;
    for (const mark of [Math.max(start, along), Math.min(end, along + length)]) {
      if (
        mark < along ||
        mark > along + length ||
        mark < start ||
        mark > end ||
        points.at(-1)?.s === mark - start
      )
        continue;
      const t = (mark - along) / length;
      points.push({ x: x + dx * t, z: z + dz * t, s: mark - start });
    }
    along += length;
    if (along >= end) break;
  }
  if (!points.length || (Number.isFinite(end) && points.at(-1).s !== end - start)) throw new Error('The expedition trail is incomplete.');
  function at(s) {
    const i = points.findIndex((p) => p.s >= s);
    if (i <= 0) return i === 0 ? points[0] : points.at(-1);
    const a = points[i - 1],
      b = points[i],
      t = (s - a.s) / (b.s - a.s);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, s };
  }
  function nearest(p) {
    let best,
      closest = Infinity;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i],
        dx = b.x - a.x,
        dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
      const x = a.x + t * dx,
        z = a.z + t * dz,
        d = Math.hypot(p.x - x, p.z - z);
      if (d < closest) {
        closest = d;
        best = { x, z, s: a.s + t * (b.s - a.s), distance: d, next: i };
      }
    }
    return best;
  }
  return { points, at, nearest, end: points.at(-1) };
}

// Each guided step uses the ordinary walking controller, including water and rock collision.
export function followHike(pilot, dt, world, hike, cursor, running, forward = 1) {
  const speed = forward * pilot.walkPace * (running ? HIKER_PACE.run : HIKER_PACE.walk);
  let remaining = dt;
  while (remaining > 0.000001 && cursor.index >= 0 && cursor.index < hike.points.length) {
    const target = cursor.join || hike.points[cursor.index];
    const d = distance(pilot, target);
    if (d < 0.025) {
      if (cursor.join) cursor.join = null;
      else cursor.index += cursor.direction;
      continue;
    }
    pilot.heading = bearing(pilot, target);
    const step = Math.min(remaining, d / speed);
    advancePilot(pilot, { forward, boost: running, guided: true }, step, world);
    if (pilot.walkingBlocked) return false;
    remaining -= step;
  }
  return cursor.index >= 0 && cursor.index < hike.points.length;
}
