import { bearing, makeHike } from './expedition-route.js';

const WALK_HEIGHT = 1.85;
const FLIGHT_MARGIN = 75;
const APPROACH_DISTANCE = 36;
const APPROACH_HEIGHT = 12;
const FLAT_STATION = 848;
const SLOPE_STATION = 150;

function along(point, heading, metres) {
  return { x: point.x + Math.sin(heading) * metres, z: point.z - Math.cos(heading) * metres };
}

function trailStart(routes, from, toward, pitch = -.045) {
  try {
    const hike = makeHike(routes);
    const { x, z } = hike.at(from);
    return { x, z, heading: bearing({ x, z }, hike.at(toward)), pitch };
  } catch {
    return null;
  }
}

function toreadora(world) {
  const lake = world.lakes?.find(site => site.name === 'Toreadora');
  return lake && { x: lake.worldX, z: lake.worldZ };
}

function wet(world, { x, z }) {
  return world.sampleWater(x, z) || Boolean(world.streams?.contains(x, z));
}

function shoreStart(world) {
  const lake = toreadora(world);
  if (!lake) return null;
  const shore = { x: 2946.01, z: -2402.43 };
  const heading = bearing(shore, lake);
  if (!wet(world, along(shore, heading, 6))) return null;
  return { ...shore, heading, pitch: -.13 };
}

function streamStart(world) {
  const bank = { x: 5855.4, z: 2912.1 };
  if (!world.streams?.contains(bank.x, bank.z - 4)) return null;
  return { ...bank, heading: 0, pitch: -.14 };
}

function lakeFlightStart(world) {
  const lake = toreadora(world);
  if (!lake || !wet(world, lake)) return null;
  return { ...lake, heading: Math.PI / 2, pitch: 0, clearance: 12 };
}

function landingStart(target) {
  if (!target) return null;
  const landingSite = { x: target.x, z: target.z };
  return { ...along(target, target.heading, -APPROACH_DISTANCE), heading: target.heading, pitch: -.1, landingSite };
}

const sites = [
  {
    id: 'ruta-flat', group: 'hiking', mode: 'walk', label: 'Ruta 1 · Flat trail',
    description: 'Build up speed, release the controls, then compare a walk and a run on the same stretch.',
    start: (world, routes) => trailStart(routes, FLAT_STATION, FLAT_STATION + 12),
  },
  {
    id: 'ruta-steep', group: 'hiking', mode: 'walk', label: 'Ruta 1 · Steep trail',
    description: 'Walk uphill along the trail, then turn around and compare the descent.',
    start: (world, routes) => trailStart(routes, 390, 378),
  },
  {
    id: 'polylepis', group: 'hiking', mode: 'walk', label: 'Polylepis grove',
    description: 'Follow the woodland trail and switch between first and third person near the trees.',
    start: (world, routes) => trailStart(routes, 600, 626, .04),
  },
  {
    id: 'toreadora-shore', group: 'hiking', mode: 'walk', label: 'Toreadora shore',
    description: 'Start on the dry bank. Walk straight toward the lake and check where the hiker stops.',
    start: shoreStart,
  },
  {
    id: 'stream-bank', group: 'hiking', mode: 'walk', label: 'Río Taitachugo · Gravel bar',
    description: 'Approach the stream from the dry bar and watch the hiker follow the cut bank.',
    start: streamStart,
  },
  {
    id: 'toreadora-low-flight', group: 'flight', mode: 'flight', label: 'Low over Toreadora',
    description: 'Cruise east from 12 m over the lake. Lower the nose and watch the water clearance.',
    start: lakeFlightStart,
  },
  {
    id: 'ridge-windward', group: 'flight', mode: 'flight', label: 'Windward ridge',
    description: 'At 24 m/s, cruise straight along the southwest face and watch for ridge lift.',
    start: () => ({ x: 4000, z: -3300, heading: 2.093438, pitch: 0, clearance: 60 }),
  },
  {
    id: 'flat-launch', group: 'handoff', mode: 'walk', label: 'Takeoff · Flat trail',
    description: 'Take flight from a nearly level stretch of Ruta 1 and let the launch finish.',
    start: (world, routes) => trailStart(routes, FLAT_STATION, FLAT_STATION + 12),
  },
  {
    id: 'slope-launch', group: 'handoff', mode: 'walk', label: 'Takeoff · Grassy slope',
    description: 'Take flight facing uphill on the open approach to the grove.',
    start: (world, routes) => trailStart(routes, SLOPE_STATION, SLOPE_STATION + 12),
  },
  {
    id: 'flat-landing', group: 'handoff', mode: 'flight', label: 'Landing · Flat trail',
    description: 'Land on dry, nearly level ground, then switch from the perched condor to the hiker.',
    start: (world, routes) => landingStart(trailStart(routes, FLAT_STATION, FLAT_STATION + 12)),
  },
  {
    id: 'slope-landing', group: 'handoff', mode: 'flight', label: 'Landing · Grassy slope',
    description: 'Land facing uphill and compare touchdown with the flat-trail approach.',
    start: (world, routes) => landingStart(trailStart(routes, SLOPE_STATION, SLOPE_STATION + 12)),
  },
  {
    id: 'eastern-lookout-landing', group: 'handoff', mode: 'flight', label: 'Landing · Eastern lookout',
    description: 'Land from the aligned approach to a dry shelf near the expedition’s eastern lookout.',
    start: () => landingStart({ x: 6244, z: -3104, heading: 0 }),
  },
];

export const PRACTICE_SITES = sites.map(({ id, group, label, description }) => ({ id, group, label, description }));

export function practicePose(id, world, rawRoutes) {
  const site = sites.find(entry => entry.id === id);
  if (!site || !world) return null;
  const start = site.start(world, rawRoutes);
  if (!start) return null;
  const { x, z, pitch, heading, clearance, landingSite } = start;
  const { mode, label, description } = site;
  if (![x, z, heading, pitch].every(Number.isFinite)) return null;
  if (Math.abs(x) >= world.width / 2 - FLIGHT_MARGIN || Math.abs(z) >= world.depth / 2 - FLIGHT_MARGIN) return null;

  const ground = world.sampleHeight(x, z);
  if (!Number.isFinite(ground) || (mode === 'walk' && wet(world, start))) return null;
  const surface = Math.max(ground, world.sampleWaterLevel?.(x, z) ?? -Infinity);
  const pose = { mode, x, z, y: surface + (clearance ?? WALK_HEIGHT), heading, pitch, cruising: false, label, description };
  if (landingSite) {
    if (wet(world, landingSite)) return null;
    pose.y = world.sampleHeight(landingSite.x, landingSite.z) + APPROACH_HEIGHT;
    if (!Number.isFinite(pose.y) || pose.y < surface + 3) return null;
    pose.landingSite = landingSite;
  }
  return pose;
}
