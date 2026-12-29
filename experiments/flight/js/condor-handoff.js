import { clamp, wrapAngle } from './motion.js';

const WALK_HEIGHT = 1.85;
const FLIGHT_MARGIN = 75;
const WING_RADIUS = 1.7;
const APPROACH_RANGE = 80;
const APPROACH_HEIGHT = 65;
export const GLIDE_APPROACH_HEIGHT = 285;
const LOOKOUT_RANGE = 265;
const TURNBACK_RANGE = 126;
const TURNBACK_LENGTH = 225;
const TURNBACK_CANDIDATES = 12;
const TURNBACK_GUIDE_CHECKS = 132;
export const LOOKOUT_LANDING_RADIUS = 76;
const FLARE_AT = .8;
const UNFOLD_SECONDS = .65;
const SETTLE_SECONDS = .48;
const NO_MOVEMENT = { handled: false };

const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const horizontal = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
const reject = reason => ({ ok: false, reason });
const accepted = { ok: true };

function frame(heading) {
  const sin = Math.sin(heading), cos = Math.cos(heading);
  return { fx: sin, fz: -cos, sx: cos, sz: sin };
}

function inside(world, x, z) {
  return Math.abs(x - (world.centerX ?? 0)) <= world.width / 2 - FLIGHT_MARGIN && Math.abs(z) <= world.depth / 2 - FLIGHT_MARGIN;
}

function isWet(world, x, z) {
  return world.sampleWater(x, z) || world.streams?.contains(x, z);
}

function surfaceAt(world, x, z) {
  return Math.max(world.sampleHeight(x, z), world.sampleWaterLevel?.(x, z) ?? -Infinity);
}

function groundFooting(world, x, z, maxGrade = .34, rings = [.5, 1.6]) {
  if (!inside(world, x, z)) return { reason: 'edge' };
  if (isWet(world, x, z)) return { reason: 'wet-ground' };
  const y = world.sampleHeight(x, z);
  if (!Number.isFinite(y)) return { reason: 'rough-ground' };

  // Check the feet, body and usable ground surrounding them, including ledges
  // between the two sample rings. A height at the center alone can be a rock tip.
  let roughness = 0;
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    let previous = y, lastRadius = 0;
    for (const radius of rings) {
      const xx = x + dx * radius, zz = z + dz * radius;
      if (!inside(world, xx, zz)) return { reason: 'edge' };
      if (isWet(world, xx, zz)) return { reason: 'wet-ground' };
      const height = world.sampleHeight(xx, zz);
      const grade = Math.abs(height - previous) / (radius - lastRadius);
      if (!Number.isFinite(grade) || grade > maxGrade) return { reason: 'rough-ground' };
      roughness = Math.max(roughness, grade);
      previous = height;
      lastRadius = radius;
    }
  }
  return { y, roughness };
}

function nearbyFeatures(world, p, range) {
  const rocks = [], vegetation = [];
  for (const item of world.perchesNear?.(p.x, p.z, range + 5) ?? []) {
    if (item.kind === 'rock') {
      rocks.push(item);
    } else if (item.kind === 'tree') {
      let radius = Math.max(.75, item.height * .25);
      for (const point of item.points ?? []) radius = Math.max(radius, horizontal(item, point));
      vegetation.push({ x: item.x, z: item.z, y: item.y, radius: radius + .28 });
    } else if (item.kind === 'puya') {
      const { x, y, z } = item.top ?? item;
      vegetation.push({ x, z, y, radius: .58 });
    }
  }
  const cells = new Map();
  const size = 10;
  for (const item of vegetation) {
    for (let iz = Math.floor((item.z - item.radius) / size); iz <= Math.floor((item.z + item.radius) / size); iz++) {
      for (let ix = Math.floor((item.x - item.radius) / size); ix <= Math.floor((item.x + item.radius) / size); ix++) {
        const key = `${ix},${iz}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(item);
      }
    }
  }
  const empty = [];
  return { rocks, vegetation: (x, z) => cells.get(`${Math.floor(x / size)},${Math.floor(z / size)}`) ?? empty };
}

function clearPose(world, vegetationAt, pose, centerClearance) {
  const { sx, sz } = frame(pose.heading);
  for (const offset of [-WING_RADIUS, -.85, 0, .85, WING_RADIUS]) {
    const x = pose.x + sx * offset, z = pose.z + sz * offset;
    if (!inside(world, x, z)) return false;
    const clearance = offset ? .15 : centerClearance;
    const y = pose.y + offset * Math.sin(pose.bank);
    if (!(y >= surfaceAt(world, x, z) + clearance)) return false;
    if (vegetationAt(x, z).some(item => y < item.y + .4 && Math.hypot(item.x - x, item.z - z) < item.radius)) return false;
  }
  return true;
}

function clearRoute(world, plan, from = 0, to = 1) {
  const count = Math.max(1, Math.ceil(plan.travel * (to - from) / .45));
  const clearance = plan.clearance ?? .35;
  // A narrow or obstructed arrival can fail before sweeping the corridor.
  if (!clearPose(world, plan.vegetation, plan.pose(from), clearance)) return false;
  if (!clearPose(world, plan.vegetation, plan.pose(to), clearance)) return false;
  for (let i = 1; i < count; i++) {
    if (!clearPose(world, plan.vegetation, plan.pose(mix(from, to, i / count)), clearance)) return false;
  }
  return true;
}

function launchPath(p, world, terrain, flightClearance, perchOffset) {
  const { vegetation } = nearbyFeatures(world, p, 33);
  const x = p.x, z = p.z, y = terrain.y + perchOffset;
  for (const offset of [0, -.3, .3, -.6, .6, -.9, .9, -1.2, 1.2, -Math.PI / 2, Math.PI / 2]) {
    const heading = wrapAngle(p.heading + offset);
    const { fx, fz } = frame(heading);
    const wind=world.livingSky?.wind;
    const headwind=wind ? -(fx*wind.x+fz*wind.z)*wind.speed : 0;
    for (const length of [32, 25, 18]) {
      const endX = x + fx * length, endZ = z + fz * length;
      if (!inside(world, endX, endZ)) continue;
      const height = Math.max(y + 12+clamp(.21*headwind,-2,4), surfaceAt(world, endX, endZ) + flightClearance + 1.3);
      if (!Number.isFinite(height) || height - y > 29) continue;
      const duration = Math.max(2, length * 2 / (22-clamp(.25*headwind,-3,5)));
      const plan = {
        duration, travel: length * 2, vegetation, airspeed: length * 2 / duration+clamp(.25*headwind,-3,5),
        pose: t => ({
          x: mix(x, endX, t * t),
          y: mix(y, height, smooth(t)),
          z: mix(z, endZ, t * t),
          heading,
          pitch: .065 * t + .26 * Math.sin(Math.PI * t),
          bank: 0,
        }),
      };
      if (clearRoute(world, plan)) return plan;
    }
  }
  return null;
}

function landingPath(p, site, forward, lateral, axes, vegetation, perchOffset) {
  const { x, y, z, heading, pitch, bank } = p;
  const { fx, fz, sx, sz } = axes;
  const length = Math.hypot(forward, lateral);
  const touchdown = site.y + perchOffset;
  const incoming = p.cruising ? clamp(p.actualSpeed || p.speed || 24, 10, 34) : 13;
  const duration = clamp(length * 1.75 / incoming, 2.35, 7.5);
  const initialRate = clamp(incoming * duration / length, 1.25, 2.7);
  function travelAt(t) {
    // Cubic distance profile. It enters at flying speed and reaches zero speed at contact.
    return t * (initialRate + t * (3 - 2 * initialRate + t * (initialRate - 2)));
  }
  let lo = 0, hi = 1;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    if (travelAt(mid) < FLARE_AT) lo = mid;
    else hi = mid;
  }
  const flareAt = (lo + hi) / 2;
  return {
    duration, flareAt, travel: length * 3, vegetation,
    pose(t) {
      const u = clamp(travelAt(t), 0, 1);
      const flare = clamp((u - FLARE_AT) / (1 - FLARE_AT), 0, 1);
      const ahead = forward * u, aside = lateral * smooth(u);
      const slope = (touchdown - y) * 1.42 * (1 - u) ** .42 / length;
      const nose = mix(Math.atan(slope), 0, smooth(flare)) + .18 * Math.sin(flare * Math.PI);
      return {
        x: x + fx * ahead + sx * aside,
        y: touchdown + (y - touchdown) * (1 - u) ** 1.42,
        z: z + fz * ahead + sz * aside,
        heading: wrapAngle(heading + Math.atan2(lateral * 6 * u * (1 - u), forward)),
        pitch: mix(pitch, nose, smooth(clamp(t * 5, 0, 1))),
        bank: bank * (1 - smooth(clamp(t * 3, 0, 1))),
      };
    },
  };
}

function findLanding(p, world, designated, perchOffset) {
  if (!inside(world, p.x, p.z)) return { reason: 'edge' };
  if (p.y - surfaceAt(world, p.x, p.z) > APPROACH_HEIGHT) return { reason: 'descend' };

  const axes = frame(p.heading);
  const { fx, fz, sx, sz } = axes;
  const { rocks, vegetation } = nearbyFeatures(world, p, APPROACH_RANGE);
  const candidates = [];
  let reason = 'no-site';
  const wind=world.livingSky?.wind;
  const downwind=wind ? (wind.x*fx+wind.z*fz)*wind.speed : 0;
  const speed=p.cruising && p.actualSpeed ? p.actualSpeed : p.speed || 24;
  const desired = clamp(Math.max(speed*.95+.48*downwind, (p.y - surfaceAt(world, p.x, p.z)) * 1.48), 14, 72);
  function consider(point, kind) {
    const dx = point.x - p.x, dz = point.z - p.z;
    const forward = dx * fx + dz * fz, lateral = dx * sx + dz * sz;
    const length = Math.hypot(forward, lateral);
    if (forward < 8 || length > APPROACH_RANGE || Math.abs(lateral) > .53 * forward) {
      if (designated) reason = 'approach-site';
      return;
    }
    const terrain = groundFooting(world, point.x, point.z);
    if (terrain.reason) {
      if (designated) reason = terrain.reason;
      return;
    }
    if (kind === 'rock' && Math.abs(point.y - terrain.y) > .15) return;
    const drop = p.y - terrain.y - perchOffset;
    if (drop > Math.min(APPROACH_HEIGHT, .82 * length)) {
      if (designated) reason = 'descend';
      return;
    }
    if (drop < .65) {
      if (designated) reason = 'approach-site';
      return;
    }
    const site = { x: point.x, y: terrain.y, z: point.z, kind };
    const score = Math.abs(forward - desired) + .42 * Math.abs(lateral) + 14 * terrain.roughness - (kind === 'rock' ? 4 : 0);
    candidates.push({ site, forward, lateral, score });
  }

  if (designated) {
    consider(designated, 'lookout');
  } else {
    for (const length of [12, 18, 26, 36, 48, 62, 76]) {
      for (const spread of [0, -.23, .23, -.462, .462]) {
        const lateral = length * spread;
        consider({ x: p.x + fx * length + sx * lateral, z: p.z + fz * length + sz * lateral }, 'ground');
      }
    }
    for (const rock of rocks) consider(rock, 'rock');
  }
  candidates.sort((a, b) => a.score - b.score);
  for (const { site, forward, lateral } of candidates) {
    const plan = landingPath(p, site, forward, lateral, axes, vegetation, perchOffset);
    if (clearRoute(world, plan)) return { site, plan };
  }
  return { reason: candidates.length ? 'path-blocked' : reason };
}

function approachCurve(start, end, startLead, endLead) {
  const startFrame = frame(start.heading), endFrame = frame(end.heading);
  const a = { x: start.x + startFrame.fx * startLead, z: start.z + startFrame.fz * startLead };
  const b = { x: end.x - endFrame.fx * endLead, z: end.z - endFrame.fz * endLead };
  function curve(t) {
    const u = 1 - t;
    const x = u ** 3 * start.x + 3 * u * u * t * a.x + 3 * u * t * t * b.x + t ** 3 * end.x;
    const z = u ** 3 * start.z + 3 * u * u * t * a.z + 3 * u * t * t * b.z + t ** 3 * end.z;
    const dx = u * u * (a.x - start.x) + 2 * u * t * (b.x - a.x) + t * t * (end.x - b.x);
    const dz = u * u * (a.z - start.z) + 2 * u * t * (b.z - a.z) + t * t * (end.z - b.z);
    const ddx = 2 * (u * (b.x - 2 * a.x + start.x) + t * (end.x - 2 * b.x + a.x));
    const ddz = 2 * (u * (b.z - 2 * a.z + start.z) + t * (end.z - 2 * b.z + a.z));
    const curvature = (dx * ddz - dz * ddx) / (3 * Math.hypot(dx, dz) ** 3);
    return { x, z, heading: Math.atan2(dx, -dz), curvature };
  }
  // Resample the curve by distance so control-point spacing cannot create a
  // burst of speed or a sudden direction change at either end.
  const samples = 80;
  const cumulative = [0];
  let previous = curve(0);
  for (let i = 1; i <= samples; i++) {
    const point = curve(i / samples), step = horizontal(previous, point);
    if (Math.abs(wrapAngle(point.heading - previous.heading)) * 5 > step) return null;
    cumulative.push(cumulative[i - 1] + step);
    previous = point;
  }
  const length = cumulative.at(-1);
  function at(u) {
    const travel = u * length;
    let lo = 0, hi = samples;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] < travel) lo = mid;
      else hi = mid;
    }
    return curve((lo + (travel - cumulative[lo]) / (cumulative[hi] - cumulative[lo])) / samples);
  }
  return { length, at };
}

function guidePath(world, p, entry, vegetation, flightClearance, turningBack) {
  const start = { x: p.x, y: p.y, z: p.z, heading: p.heading, pitch: p.pitch, bank: p.bank };
  const chord = horizontal(start, entry), change = entry.y - start.y;
  const lead = clamp(Math.max(chord * .34, Math.abs(change) * .74), 14, 150);
  const maxLength = turningBack ? TURNBACK_LENGTH : 440;
  const clearanceRises = turningBack ? [0, 9, 19] : [0, 18, 38, 65];
  for (const [a, b] of [[1, 1], [1.35, 1.35], [1.6, .78], [.78, 1.6], [.45, .55]]) {
    const route = approachCurve(start, entry, lead * a, lead * b);
    if (!route || route.length < Math.max(9, Math.abs(change) * 1.02) || route.length > maxLength) continue;
    const { length } = route;
    const duration = clamp(length / 26, 2.2, 16);
    const incoming = p.cruising ? clamp((p.actualSpeed || p.speed) * duration / length, .3, 1.7) : 0;
    for (const rise of clearanceRises) {
      const plan = {
        duration, travel: length * Math.max(1.36, incoming), vegetation, clearance: flightClearance - .04,
        airspeed: length / duration,
        pose(t) {
          const u = clamp(t * (incoming + (1 - incoming) * t * (2 - t)), 0, 1);
          const rate = incoming + (1 - incoming) * t * (4 - 3 * t);
          const { curvature, ...point } = route.at(u);
          const bend = Math.sin(Math.PI * u);
          const yawRate = curvature * length / duration * rate;
          const bank = clamp(-.45 * yawRate, -.45, .45) * smooth(clamp((1 - t) * 7, 0, 1));
          return {
            ...point,
            y: mix(start.y, entry.y, smooth(u)) + rise * bend * bend,
            pitch: mix(start.pitch, Math.atan2(6 * u * (1 - u) * change + rise * Math.PI * Math.sin(2 * Math.PI * u), length), smooth(clamp(t * 5, 0, 1))),
            bank: mix(start.bank, bank, smooth(clamp(t * 4, 0, 1))),
          };
        },
      };
      if (clearRoute(world, plan)) return plan;
    }
  }
  return null;
}

function nearbyGround(world, center, radii, kind, heading = 0) {
  const sites = [];
  for (const radius of radii) {
    for (let i = 0; i < (radius ? 16 : 1); i++) {
      const angle = heading + i * Math.PI / 8;
      const x = center.x + Math.sin(angle) * radius, z = center.z - Math.cos(angle) * radius;
      const terrain = groundFooting(world, x, z);
      if (!terrain.reason) {
        sites.push({ site: { x, z, y: terrain.y, kind }, roughness: terrain.roughness, distance: radius });
      }
    }
  }
  return sites;
}

function stagedLanding(p, world, sites, vegetation, perchOffset, flightClearance, turningBack = false, budget=Infinity) {
  const lengths = turningBack ? [25, 36, 18] : [34, 47, 24];
  let guideBudget = turningBack ? TURNBACK_GUIDE_CHECKS : budget;
  for (const { site } of sites) {
    const bearing = Math.atan2(site.x - p.x, p.z - site.z);
    const wind=world.livingSky?.wind;
    const headings=[0, .55, -.55, 1.1, -1.1, 1.65, -1.65, 2.2, -2.2, Math.PI].map(a=>wrapAngle(bearing+a));
    if(wind && wind.speed>7 && Number.isFinite(budget))headings.unshift(Math.atan2(-wind.x,wind.z));
    for (const heading of headings) {
      const axes = frame(heading);
      for (const distance of lengths) {
        const x = site.x - axes.fx * distance, z = site.z - axes.fz * distance;
        if (!inside(world, x, z)) continue;
        const surface = surfaceAt(world, x, z);
        const y = Math.max(site.y + (turningBack ? 8.5 : 13), surface + flightClearance + 3);
        if (y - site.y - perchOffset > .82 * distance || y - surface > APPROACH_HEIGHT) continue;
        const entry = { x, y, z, heading, pitch: 0, bank: 0, cruising: true };
        if (!clearPose(world, vegetation, entry, flightClearance)) continue;
        const landing = landingPath(entry, site, distance, 0, axes, vegetation, perchOffset);
        if (!clearRoute(world, landing)) continue;
        if (guideBudget-- === 0) return { reason: 'path-blocked' };
        const guide = guidePath(world, p, entry, vegetation, flightClearance, turningBack);
        if (!guide) continue;
        entry.actualSpeed = guide.airspeed;
        return { site, plan: { ...guide, landing: landingPath(entry, site, distance, 0, axes, vegetation, perchOffset) } };
      }
    }
  }
  return { reason: sites.length ? 'path-blocked' : 'no-site' };
}

// A free-flight request above the short final can now use a longer glide.
// Search only a fan ahead of the pilot. A ridge, lake, or wall is never
// permission to relocate the bird to a more convenient point on the map.
function glideLanding(p,world,perchOffset,flightClearance) {
  const height=p.y-surfaceAt(world,p.x,p.z);
  if(height>GLIDE_APPROACH_HEIGHT)return {reason:'descend'};
  const reach=clamp(height*1.42+36,130,326);
  const sites=[];
  for(const scale of [1,.79,1.17,.54]){
    const distance=Math.min(362,reach*scale);
    for(const angle of [0,.22,-.22,.49,-.49,.82,-.82]){
      const bearing=p.heading+angle;
      const x=p.x+Math.sin(bearing)*distance,z=p.z-Math.cos(bearing)*distance;
      const terrain=groundFooting(world,x,z);
      if(terrain.reason)continue;
      const drop=p.y-terrain.y;
      if(drop<4 || drop>distance*.95)continue;
      const site={x,y:terrain.y,z,kind:'ground'};
      const wet=world.wetlands;
      const peat=wet?.saturation?.(x,z,wet.charge)??0;
      const score=50*Math.abs(angle)+terrain.roughness*18+Math.abs(reach-distance)*.31+peat*48;
      sites.push({site,score});
    }
  }
  if(!sites.length)return {reason:'no-site'};
  sites.sort((a,b)=>a.score-b.score);
  const {vegetation}=nearbyFeatures(world,p,440);
  return stagedLanding(p,world,sites.slice(0,8),vegetation,perchOffset,flightClearance,false,28);
}

function findGuidedLanding(p, world, target, perchOffset, flightClearance) {
  if (!target || !inside(world, p.x, p.z) || !inside(world, target.x, target.z)) return { reason: 'edge' };
  const markerY = surfaceAt(world, target.x, target.z);
  if (horizontal(p, target) > LOOKOUT_RANGE) return { reason: 'approach-site' };
  if (p.y > markerY + 240) return { reason: 'descend' };

  const { vegetation } = nearbyFeatures(world, target, 465);
  const sites = nearbyGround(world, target, [0, 7, 14, 22, 31, 43, 56, 64, LOOKOUT_LANDING_RADIUS], 'lookout');
  sites.sort((a, b) => (a.distance + 10 * a.roughness) - (b.distance + 10 * b.roughness));
  return stagedLanding(p, world, sites, vegetation, perchOffset, flightClearance);
}

function turnbackLanding(p, world, perchOffset, flightClearance, takeoff) {
  const { rocks, vegetation } = nearbyFeatures(world, p, TURNBACK_LENGTH);
  const sites = nearbyGround(world, p, [0, 10, 18, 28, 40, 55, 72, 91, 111, TURNBACK_RANGE], 'ground', p.heading);
  function consider(point, kind) {
    const distance = horizontal(p, point);
    if (distance > TURNBACK_RANGE) return;
    const terrain = groundFooting(world, point.x, point.z);
    if (terrain.reason || (kind === 'rock' && Math.abs(point.y - terrain.y) > .15)) return;
    const candidate = { site: { x: point.x, z: point.z, y: terrain.y, kind }, distance, roughness: terrain.roughness };
    sites.push(candidate);
    return candidate;
  }
  const home = takeoff && consider(takeoff, 'ground');
  for (const rock of rocks) consider(rock, 'rock');
  const nearby = sites.filter(({ site }) => site.y - p.y < 8 && p.y - site.y < APPROACH_HEIGHT);
  function score({ site, distance, roughness }) {
    const yaw = Math.atan2(site.x - p.x, p.z - site.z) - p.heading;
    return distance + 8 * Math.abs(wrapAngle(yaw)) + 18 * roughness + .48 * Math.abs(p.y - site.y - 15);
  }
  nearby.sort((a, b) => score(a) - score(b));
  // Several samples can fall on the same bank. Leave room to check other ground.
  const shortlist = [];
  for (const candidate of nearby) {
    if (shortlist.some(other => horizontal(other.site, candidate.site) < 12)) continue;
    shortlist.push(candidate);
    if (shortlist.length === TURNBACK_CANDIDATES) break;
  }
  if (home && nearby.includes(home) && !shortlist.includes(home)) shortlist[shortlist.length - 1] = home;
  return stagedLanding(p, world, shortlist, vegetation, perchOffset, flightClearance, true);
}

/** Manages contextual handoffs. While update().handled is true, the caller
 * skips regular walking or flight physics. Do not update while paused.
 * reset() drops the active plan before an explicit placement or mode change.
 */
export function createCondorHandoff({
  flightClearance = 3,
  perchOffset = .46,
  resetFlightDynamics = () => {},
} = {}) {
  let phase = null, progress = 0, site = null, plan = null, time = 0, takeoff = null;
  function begin(next, path = null) {
    phase = next;
    plan = path;
    progress = time = 0;
  }
  function clear() {
    begin(null);
    site = null;
  }
  function reset() {
    clear();
    takeoff = null;
  }
  function startLaunch(p, world) {
    if (phase && phase !== 'perched') return reject('busy');
    if (p.mode !== 'walk' && phase !== 'perched') return reject('wrong-mode');
    // Walking-grade footing is sufficient for a launch. The full wing
    // corridor is checked separately as each heading leaves that footing.
    const terrain = groundFooting(world, p.x, p.z, .95, [.35, .8]);
    if (terrain.reason) return reject(terrain.reason);
    const launch = launchPath(p, world, terrain, flightClearance, perchOffset);
    if (!launch) return reject('path-blocked');

    const priorPhase = phase;
    const start = { x: p.x, y: p.y, z: p.z, heading: p.heading, pitch: p.pitch, bank: p.bank };
    const end = launch.pose(0);
    p.cruising = false;
    const turn = Math.abs(wrapAngle(end.heading - start.heading));
    const duration = Math.max(UNFOLD_SECONDS, turn / 1.6 + .30);
    begin('unfold', { duration, launch, start, end, priorPhase });
    return accepted;
  }
  function startLanding(p, world, { site: designated, allowGlide=false } = {}) {
    if (phase) return reject('busy');
    if (p.mode !== 'flight') return reject('wrong-mode');
    let result = findLanding(p, world, designated, perchOffset);
    if(allowGlide && !designated && result.reason==='descend'){
      result=glideLanding(p,world,perchOffset,flightClearance);
    }
    else if (!designated && ['no-site', 'path-blocked'].includes(result.reason)) {
      const alternative = turnbackLanding(p, world, perchOffset, flightClearance, takeoff);
      if (alternative.plan || result.reason === 'no-site') result = alternative;
    }
    if (!result.plan) return reject(result.reason);
    p.cruising = false;
    site = result.site;
    begin(result.plan.landing ? 'guide' : 'approach', result.plan);
    return accepted;
  }
  function startGuidedLanding(p, world, { site: target } = {}) {
    if (phase) return reject('busy');
    if (p.mode !== 'flight') return reject('wrong-mode');
    // A local approach uses the ordinary landing first. A high or overhead
    // arrival needs a wider, preflighted descent that ends at the same flare.
    const local = target && findLanding(p, world, target, perchOffset);
    if (local?.plan) {
      p.cruising = false;
      site = local.site;
      begin('approach', local.plan);
      return accepted;
    }
    const result = findGuidedLanding(p, world, target, perchOffset, flightClearance);
    if (!result.plan) return reject(result.reason);
    p.cruising = false;
    site = result.site;
    begin('guide', result.plan);
    return accepted;
  }
  function settle(p, endY, endPitch, endPhase, endMode, event, endHeading = p.heading) {
    const start = { x: p.x, y: p.y, z: p.z, heading: p.heading, pitch: p.pitch, bank: p.bank };
    const end = { ...start, y: endY, heading: endHeading, pitch: endPitch, bank: 0 };
    begin('settle', { start, end, endPhase, endMode, event, duration: SETTLE_SECONDS });
  }
  function startWalk(p, world) {
    if (phase !== 'perched') return reject(phase ? 'busy' : 'not-perched');
    const terrain = groundFooting(world, p.x, p.z);
    if (terrain.reason) return reject(terrain.reason);
    settle(p, terrain.y + WALK_HEIGHT, -.03, null, 'walk', 'walking');
    return accepted;
  }
  function recover(p, world, event, reason) {
    const start = { x: p.x, y: p.y, z: p.z, heading: p.heading, pitch: p.pitch, bank: p.bank };
    const y = Math.max(p.y, surfaceAt(world, p.x, p.z) + flightClearance + .35);
    const end = { ...start, y, pitch: 0, bank: 0 };
    p.mode = 'flight';
    p.cruising = false;
    site = null;
    begin('recover', { start, end, event, reason, duration: clamp((y - p.y) / 7, .55, 1.3) });
  }
  function cancel(p, world) {
    if (!phase || phase === 'perched') return reject('idle');
    if (phase === 'recover' || (phase === 'settle' && plan.event === 'cancelled')) return reject('busy');
    if (phase === 'unfold') {
      settle(p, plan.start.y, plan.start.pitch, plan.priorPhase, p.mode, 'cancelled', plan.start.heading);
    } else if (phase === 'settle') {
      settle(p, plan.start.y, plan.start.pitch, 'perched', 'flight', 'cancelled');
    } else {
      recover(p, world, 'cancelled');
    }
    return accepted;
  }

  function apply(p, pose, dt) {
    const moved = horizontal(p, pose), rise = pose.y - p.y;
    Object.assign(p, pose);
    p.distance += moved;
    p.actualSpeed = Math.hypot(moved, rise) / dt;
  }

  function update(p, world, dt) {
    if (!phase) return NO_MOVEMENT;
    p.edge = p.protected = p.walkingBlocked = false;
    p.actualSpeed = 0;
    if (phase === 'perched' || !(dt > 0)) return { handled: true };
    dt = Math.min(dt, .1);
    const t = clamp((time + dt) / plan.duration, 0, 1);
    if (phase === 'unfold' || phase === 'settle' || phase === 'recover') {
      const { start, end } = plan;
      const u = smooth(t);
      const pose = {
        ...end,
        y: mix(start.y, end.y, u),
        heading: wrapAngle(start.heading + wrapAngle(end.heading - start.heading) * u),
        pitch: mix(start.pitch, end.pitch, u),
        bank: mix(start.bank, end.bank, u),
      };
      apply(p, pose, dt);
    } else {
      if (!clearRoute(world, plan, time / plan.duration, t)) {
        recover(p, world, 'rejected', 'terrain-changed');
        return { handled: true };
      }
      apply(p, plan.pose(t), dt);
    }
    time += dt;
    if (phase === 'approach' || phase === 'flare') {
      phase = t < plan.flareAt ? 'approach' : 'flare';
      progress = phase === 'approach' ? t / plan.flareAt : (t - plan.flareAt) / (1 - plan.flareAt);
    } else {
      progress = t;
    }
    if (t < 1) return { handled: true };

    if (phase === 'unfold') {
      site = null;
      p.mode = 'flight';
      begin('launch', plan.launch);
      return { handled: true };
    }
    if (phase === 'guide') {
      begin('approach', plan.landing);
      return { handled: true };
    }
    if (phase === 'launch') {
      const { airspeed } = plan;
      takeoff = plan.pose(0);
      p.cruising = true;
      p.actualSpeed = airspeed;
      resetFlightDynamics(p, { airspeed, verticalSpeed: 0 });
      clear();
      return { handled: true, event: 'airborne' };
    }
    if (phase === 'flare') {
      p.actualSpeed = 0;
      begin('perched');
      progress = 1;
      return { handled: true, event: 'perched' };
    }
    const { endPhase, endMode, event, reason } = plan;
    p.actualSpeed = 0;
    if (phase === 'recover') resetFlightDynamics(p, { airspeed: 0, verticalSpeed: 0 });
    if (endMode) p.mode = endMode;
    if (endPhase === 'perched') {
      begin('perched');
      progress = 1;
    } else {
      clear();
    }
    return { handled: true, event, reason };
  }

  return {
    get phase() { return phase; },
    get progress() { return progress; },
    get site() { return site && { ...site }; },
    startLaunch, startLanding, startGuidedLanding, startWalk, cancel, update, reset,
  };
}
