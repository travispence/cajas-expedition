import * as THREE from '../vendor/three.module.js';
import { createBird, createFloweringShrub, neutralPose, SPECIES, speciesCard } from './birds.js';
import { createCondor } from './characters.js';
import { nextThermal, scoutStep, thermalLift, thermalSection } from './mountain-air.js';
import { COVER } from './scenery.js';
import { floweringCover, usableCover } from './fauna/placement.js';
import { createGuanEncounter, guanCard } from './montane/guan-encounter.js';
import { createJayEncounter, jayCard } from './montane/jay-encounter.js';
import { canVocalize } from './montane/calls.js';
import { birdById, birdGuide, condorCard, fitsRange, regionAt, selectResident } from './avifauna/guide.js';
import { observeShrubs, disposeShrubLens } from './avifauna/shrub-lens.js';
import { flowerFlight, alongFlowerRoute, faceFlower } from './avifauna/flower-flight.js';
import { corollaVisit, probeCorolla, alignProbe, studyFlower } from './avifauna/corolla.js';
import { createNectarPlant, disposeNectarPlants } from './avifauna/nectar.js';
import { createForagingCover, createThicket, thicketPlantId, disposeThickets } from './avifauna/thickets.js';
import { createBough, disposeBoughAssets } from './avifauna/bough.js';
import { barkPose } from './avifauna/forest.js';
import { workSnag } from './avifauna/climbing.js';
import { birdWakes } from './avifauna/wakes.js';
import { aquaticPose, waterDepth, waterComfort, shorePose } from './avifauna/paddling.js';
import { createStreamRock, disposeStreamRockAssets } from './avifauna/stream-rock.js';
import { studySites } from './avifauna/study-sites.js';
import { createResidents, nextBranch, reachUnderLeaf, dabbleChance } from './illincocha/residents.js';
import { chooseCrossing, crossingHeight, lineUp, launchStroke, landingFeet, landingRun, roomToOpen, slideOnWater, touchDown } from './illincocha/pintail-flight.js';
import {carryBird} from './llaviucu/bough-wind.js';
import {squallAt,refugeThreshold,leePocket,rideWater,shedWater,fieldPose} from './avifauna/weather.js';
import { createValleyBirds, valleyBranch, chooseValleyPerch, valleyPose, takeBerry, pendantTarget,
  feedingLook, vineHeading, vineTransfer, probeVine, huntBank, foragePair, valleyActivity } from './llaviucu/birds.js';
import { groundWeather, sip } from './habitat-cycle.js';

// Ambient Cajas birds. Three layers, after Reynolds's split between action
// selection, steering and locomotion:
//   behaviour  — each bird's brain picks an activity (forage, dabble, dive,
//                hover-feed, patrol…) and reacts to the observer;
//   movement   — walking, swimming and Bézier-like flight paths that keep
//                clear of the terrain and end in a proper landing;
//   animation  — birds.js poses the body from a handful of smoothed values.
//
// Habitats come from the terrain itself: every 150 m cell is surveyed once
// (water, shore, open ground, shrubs), so a lake or a shrub patch keeps the
// same residents whenever the player returns.

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const wrap = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const dampAngle = (a, b, rate, dt) => a + wrap(b - a) * (1 - Math.exp(-rate * dt));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const headingTo = (dx, dz) => Math.atan2(dx, -dz);
function mulberry(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const cellSeed = (ix, iz) => (Math.imul(ix, 73856093) ^ Math.imul(iz, 19349663) ^ 0x5bd1e995) >>> 0;

const CELL = 150, SPAWN_RADIUS = 330, DESPAWN_RADIUS = 460, THINK_INTERVAL = .15;
// The journal's first suggested 150 m square for each species is also
// a place to look during a regular walk. These squares are distinct.
const atlasResidents = new Map(Object.entries(studySites).map(([number,[cell]])=>
  [cell.join(','),birdGuide[number-1]]));
const BRAIN = { caracara: 'ground', lapwing: 'ground', cinclodes: 'ground', finch: 'ground', teal: 'water', grebe: 'water', metaltail: 'hummer', gull: 'gull' };
// How high a swimmer's body centre floats above the water, in body heights.
const FLOAT = { teal: .3, grebe: .02, gull: .42 };
const TAKEOFF_BEAT = 1.25;
const SMOOTH_RATE = { headYaw: 14, headPitch: 18, tailPitch: 16, fold: 7, flapAmp: 8, bodyPitch: 7, legTuck: 6, legReach: 6, crouch: 12, bodyLift: 14 };
// Perches: which models each species uses, how often a flushed bird heads for
// one, how often a resting bird hops up, and how long it stays.
const PERCH_KINDS = { caracara: ['rock'], cinclodes: ['rock'], finch: ['tree', 'rock'], metaltail: ['puya', 'tree'] };
const PERCH_ON_FLEE = { caracara: .55, cinclodes: .6, finch: .7 };
const PERCH_IDLE = { caracara: .08, cinclodes: .14, finch: .03 };
const PERCH_STAY = { caracara: [20, 60], cinclodes: [10, 30], finch: [14, 40] };
// Caracaras want a proper lookout, not a pebble.
const PERCH_MIN_HEIGHT = { caracara: .3, cinclodes: .15, finch: .2 };
// How far each species will fly to a lookout when asked.
const PERCH_REACH = { caracara: 150, cinclodes: 60, finch: 80 };
// Habitat and movement are independent. A forest owl and a chat-tyrant
// can share a perch while choosing different flights and rest intervals.
for (const [id,sp] of Object.entries(SPECIES)) {
  if (!sp.guide) continue;
  BRAIN[id]=sp.brain;
  if (!sp.groundOnly && ['percher','raptor','ground'].includes(sp.brain) && sp.zone!=='shore') {
    const trees=['forest','polylepis'].includes(sp.zone);
    PERCH_KINDS[id]=trees ? ['tree'] : sp.zone==='stream' || sp.zone==='cliff' ? ['rock'] : ['tree','rock'];
    PERCH_ON_FLEE[id]=sp.brain==='percher' ? 1 : .45;
    PERCH_IDLE[id]=sp.brain==='percher' ? .75 : sp.brain==='raptor' ? .55 : trees ? .15 : .03;
    PERCH_STAY[id]=sp.brain==='percher' ? [12,38] : [8,24];
    PERCH_MIN_HEIGHT[id]=sp.brain==='raptor' ? .45 : .12;
    PERCH_REACH[id]=sp.brain==='raptor' ? 95 : 38;
  }
}
const PERCH_NAMES = { rock: 'boulder', tree: 'Polylepis', puya: 'Puya spike' };
const POSE_KEYS = Object.keys(neutralPose()).filter(k => k !== 'wingPhase' && k !== 'legPhase');
const ACTIVITY_LABELS = {
  sweep:'sweeping over the slope', sing: 'singing from a perch', look: 'looking around', walk: 'foraging', peck: 'feeding', preen: 'preening', watch: 'watching you', retreat: 'moving away',
  fly: 'flying', flee: 'flushed', settle: 'landing', swim: 'swimming', dabble: 'upending to feed', dive: 'diving', under: 'under water',
  surface: 'surfacing', rest: 'resting', perch: 'perched on a lookout', hover: 'feeding at a flower', sally: 'catching insects', patrol: 'patrolling the lake',
  mob: 'calling and circling you', soar: 'soaring on rising air', glide: 'gliding between thermals', home: 'returning',
};

export function createWildlife(scene, world, options = {}) {
  const group = new THREE.Group();
  group.name = 'Cajas wildlife';
  scene.add(group);
  const trailOnly = !!options.trailOnly;
  const software=!!options.software || trailOnly;
  const MAX_BIRDS=software ? 18 : 60;
  const period={dusk:false,month:options.month ?? new Date().getMonth()+1};
  const autoPopulate = !trailOnly && options.autoPopulate !== false;
  const withCondors = !trailOnly && options.condors !== false;
  const cells = new Map(), birds = new Set(), soarers = [];
  const illincocha=autoPopulate && world.illincocha ? createResidents(world,{birds,addBird,removeBird,makeRoom,settleOn,maxBirds:MAX_BIRDS}) : null;
  const llaviucu=autoPopulate && world.valleyForest ? createValleyBirds(world,{birds,addBird,removeBird,makeRoom,settleOn,maxBirds:MAX_BIRDS}) : null;
  const boughs=!software&&autoPopulate?world.boughs??world.valleyForest?.boughs:null;
  const jays=createJayEncounter(group,world,software);
  const guan=createGuanEncounter(group,world,software);
  const sites=new Map([[jayCard.id,jays],[guanCard.id,guan]]);
  const trailCard=kind=>kind===jayCard.id?jayCard:kind===guanCard.id?guanCard:null;
  const cardFor=b=>trailCard(b.kind)??speciesCard(b.kind);
  function* fieldBirds(){yield* birds;yield* jays.residents;yield* guan.residents;}
  const sightings = new Map(), staged = new Set();
  let neighbours = [];
  let enabled = true, now = 0, spawnClock = 0, reduced = false;
  // Observation aids: birds can ignore the observer, time can run slower, and a
  // watched bird keeps its habitat cell resident wherever it flies.
  let calm = false, timeScale = 1, pinned = null;
  const focus = { x: 0, z: 0 };
  const observer = { x: 0, y: 0, z: 0, vx: 0, vz: 0, speed: 0, flying: false, ready: false };

  /* --------------------------------------------------------- terrain queries */
  const halfW = world.width / 2, halfD = world.depth / 2;
  const inBounds = (x, z, margin = 70) => Math.abs(x - (world.centerX ?? 0)) < halfW - margin && Math.abs(z) < halfD - margin;
  const groundY = (x, z) => world.sampleHeight(x, z);
  const isWater = (x, z) => world.sampleWater(x, z);
  const waterY = (x, z) => world.sampleWaterLevel ? world.sampleWaterLevel(x, z) : (isWater(x, z) ? groundY(x, z) : undefined);
  const slope = (x, z) => (Math.abs(groundY(x + 1.5, z) - groundY(x - 1.5, z)) + Math.abs(groundY(x, z + 1.5) - groundY(x, z - 1.5))) / 3;
  const isLand = (x, z) => inBounds(x, z, 50) && !isWater(x, z) && slope(x, z) < .6;
  const isOpenWater = (x, z, r = 3) => inBounds(x, z, 50) && isWater(x, z) && isWater(x + r, z) && isWater(x - r, z) && isWater(x, z + r) && isWater(x, z - r);
  const nearWater = (x, z, r) => isWater(x + r, z) || isWater(x - r, z) || isWater(x, z + r) || isWater(x, z - r);
  // Keep foraging and landing choices near the same kind of water. A
  // leader landing inland should not pull an entire shore flock after it.
  const bankFor=b=>{
    if (b.sp.zone==='stream') return (x,z)=>isLand(x,z) && nearStream(x,z);
    if (b.sp.zone==='shore') return (x,z)=>isLand(x,z) && nearWater(x,z,11);
    return isLand;
  };
  function pointNear(cx, cz, r, test, tries = 14, min = 0, rng = Math.random) {
    for (let i = 0; i < tries; i++) {
      const a = rng() * TAU, d = lerp(min, r, Math.sqrt(rng()));
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (test(x, z)) return { x, z };
    }
    return null;
  }
  // A destination away from a threat: try a fan of headings around "away".
  function pointAway(b, from, distance, test) {
    const away = headingTo(b.x - from.x, b.z - from.z);
    for (let i = 0; i < 16; i++) {
      const a = away + (Math.random() - .5) * (i < 8 ? 1.4 : 3.4), d = distance * rand(.75, 1.25);
      const x = b.x + Math.sin(a) * d, z = b.z - Math.cos(a) * d;
      if (test(x, z)) return { x, z };
    }
    return null;
  }

  const wakes=birdWakes(world,group,software);

  /* ------------------------------------------------------------------- birds */
  function addBird(kind, x, z, home, flock, variant = 0) {
    if (birds.size >= MAX_BIRDS) return null;
    // A plumage seed belongs to this individual for its entire visit.
    // Do not consume the flock's behavioural random stream.
    const seed=Math.imul(Math.round(x*10),37)+Math.round(z*10);
    const model = createBird(kind, variant, undefined, seed), sp=model.profile;
    const b = {
      kind, sp, model, brain: BRAIN[kind], home, flock, airSeed:seed*.037, x, z, y: 0, heading: Math.random() * TAU, yawRate: 0,
      mode: 'ground', act: 'look', actT: 0, dur: rand(1, 3), target: null, path: null, aux: {},
      fear: 0, think: Math.random() * THINK_INTERVAL, pending: null, calm: 0,
      pose: neutralPose(), tp: neutralPose(), wingPhase: Math.random() * TAU, legPhase: 0, flapClock: Math.random() * 4,
      visible: false, distance: Infinity,
    };
    flock?.push(b);
    if (b.brain === 'water' || b.brain === 'gull' && Number.isFinite(home.water)) {
      b.mode = 'water'; b.wy = home.water; b.y = floatY(b, b.wy); b.act = 'swim'; b.dur = rand(2, 6);
      b.pose.hideLegs = b.tp.hideLegs = 1;
    } else if (b.brain === 'hummer' && home.shrubs?.length) {
      const shrub = home.shrubs[(flock.length-1)%home.shrubs.length];
      b.x = shrub.perch.x; b.z = shrub.perch.z; b.y = shrub.perch.y; b.mode = 'perch'; b.act = 'perch'; b.perch = shrub.perch; b.dur = rand(3, 8);
    } else {
      b.y = groundY(x, z);
    }
    group.add(model.group);
    birds.add(b);
    return b;
  }
  function removeBird(b) {
    release(b);
    b.model.group.removeFromParent();
    birds.delete(b);
    if (b.flock) b.flock.splice(b.flock.indexOf(b), 1);
  }
  /* ---------------------------------------------------------------- perches */
  // Perch points come from the world's own models: boulder tops, Polylepis
  // crown tips and flowering Puya spikes. Each point is a slot that one bird
  // claims while flying to it and releases when it leaves.
  const slots = new Map(), perchCache = new Map();
  let perchRevision=0;
  // Several overlapping searches can share a tip. Keep its identity while
  // occupied, even if the hiker has moved beyond the last cached search.
  function forgetPerches(key) {
    const found=perchCache.get(key);
    if (!found) return;
    for (const slot of found.list) {
      if (!--slot.refs && !slot.taken) slots.delete(slot.id);
    }
    perchCache.delete(key);
  }
  function perchSlots(near, range, kinds) {
    if (!world.perchesNear) return [];
    // Include the corners of the cache tile. The exact range is checked at
    // the bird, especially important for little streamside lookout stones.
    const step=range<12 ? 4 : 25;
    const x=Math.round(near.x/step)*step, z=Math.round(near.z/step)*step;
    const key = `${x},${z},${range}`;
    let found = perchCache.get(key);
    if (!found || now - found.at > 90) {
      forgetPerches(key);
      const list = [];
      for (const p of world.perchesNear(x,z,range+step/Math.SQRT2)) {
        const points = p.kind === 'tree' ? p.points.map((pt, k) => ({ ...pt, id: `${p.id}#${k}` })) : [{ ...(p.top ?? p), id: p.id }];
        for (const pt of points) {
          let slot = slots.get(pt.id);
          if (!slot) { slot = { id: pt.id, x: pt.x, y: pt.y, z: pt.z, kind: p.kind, treeName:p.treeName, parent: p.id, rootX:p.x, rootZ:p.z, height: p.height ?? 1, crownHeight:p.rootY==null?null:(pt.y-p.rootY)/p.height, taken: null, refs:0 }; slots.set(pt.id, slot); }
          slot.refs++;
          list.push(slot);
        }
      }
      found = { at: now, list };
      perchCache.set(key, found);
      if (perchCache.size > 200) forgetPerches(perchCache.keys().next().value);
    }
    return found.list.filter(s => kinds.includes(s.kind));
  }
  function pickSlot(b, near, range, { awayFromObserver = true, parent = null, kinds = PERCH_KINDS[b.kind], exposed=false } = {}) {
    if (!kinds) return null;
    const choices=perchSlots(near, range, kinds);
    for(const slot of b.home.perches??[]) if(kinds.includes(slot.kind)) choices.push(slot);
    const free = choices.filter(s => !s.taken && (!parent || s.parent === parent) && s.height >= (PERCH_MIN_HEIGHT[b.kind] ?? 0) &&
      (b.sp.zone!=='polylepis' || s.treeName!=='montane tree') &&
      (b.sp.zone!=='stream' || nearStream(s.x,s.z)) &&
      Math.hypot(s.x - near.x, s.z - near.z) <= range &&
      (!awayFromObserver || Math.hypot(s.x - observer.x, s.z - observer.z) > b.sp.flush * 1.4));
    if (!free.length) return null;
    // Species list their favourite perch first; take one of the closest of that kind.
    const best = kinds.find(kind => free.some(s => s.kind === kind));
    const options = free.filter(s => s.kind === best).sort((a, c) => Math.hypot(a.x - near.x, a.z - near.z) - Math.hypot(c.x - near.x, c.z - near.z));
    if (exposed && best==='tree') {
      // Keep the guided camera on the open side of a crown. A high tip can
      // still be buried in the leaves of a taller neighbour on a steep slope.
      let chosen, score=-Infinity;
      for (const s of options.slice(0,90)) {
        const angle=headingTo(s.x-s.rootX,s.z-s.rootZ);
        const x=s.x+Math.sin(angle)*1.7,z=s.z-Math.cos(angle)*1.7;
        let room=Math.min(2.5,s.y-groundY(x,z));
        for(const other of choices) {
          if(other.parent===s.parent || other.kind!=='tree') continue;
          const d2=(other.x-x)**2+(other.z-z)**2;
          if (d2<25) room=Math.min(room,s.y-other.y+.15*d2);
        }
        const value=room+.3*Math.hypot(s.x-s.rootX,s.z-s.rootZ)-.014*Math.hypot(s.x-near.x,s.z-near.z);
        if (value>score) { chosen=s;score=value; }
      }
      return chosen;
    }
    return options[Math.floor(Math.random() * Math.min(3, options.length))];
  }
  function claim(b, slot) {
    if (b.slot === slot) return;
    release(b);
    (slot.support??slot).taken = b;
    b.slot = slot;
  }
  function release(b) {
    const base=b.slot?.support??b.slot;
    if (base?.taken===b) {
      base.taken=null;
      if (base.refs===0 && slots.get(base.id)===base) slots.delete(base.id);
    }
    b.slot = null;
  }
  function flyToPerch(b, slot, opts = {}) {
    flyTo(b, slot.x, slot.y, slot.z, 'perch', { cruise: Math.max(1.5, slot.y - groundY(slot.x, slot.z) + 1.5), ...opts, slot });
  }
  function settleOn(b,slot) {
    claim(b,slot);
    if (Number.isFinite(slot.heading)) b.heading=slot.heading;
    Object.assign(b,{x:slot.x,y:slot.y,z:slot.z,mode:'perch',perchSince:now,perchStay:rand(...PERCH_STAY[b.kind])});
    if (slot.bark) Object.assign(b.pose,barkPose());
    setAct(b,'look',rand(1,3));
  }
  function floatY(b, level) { return level - b.model.restBodyY + b.sp.body[1] * (b.sp.float ?? FLOAT[b.kind] ?? .3); }
  function setAct(b, act, dur = 1) { b.act = act; b.actT = 0; b.dur = dur; b.aux = {}; }

  /* ----------------------------------------------------------------- flight */
  function flyTo(b, tx, ty, tz, end, opts = {}) {
    const sp = b.sp, sx = b.x, sy = b.y, sz = b.z;
    const dx = tx - sx, dz = tz - sz, d = Math.hypot(dx, dz) || .01;
    const level = !!opts.level;
    const cruise = level ? 0 : Math.min(opts.cruise ?? rand(sp.clearance[0], sp.clearance[1]), Math.max(.4, d * .45));
    const p = {
      sx, sy, sz, tx, ty, tz, d, cruise, level, curve: (opts.curve ?? rand(-.22, .22)) * d, nx: -dz / d, nz: dx / d,
      u: 0, end, then: opts.then, startSpeed: opts.startSpeed ?? (b.mode === 'air' || b.mode === 'hover' ? .9 : .3),
      endSpeed: opts.endSpeed ?? (end === 'air' ? 1 : end === 'hover' ? .08 : .22), length: 1,
      lift: opts.lift ?? (sp.flight === 'dart' ? .8 : 1), crossing:opts.crossing, run:opts.run,
    };
    const from = b.mode==='hover' && b.flowerStop;
    const to = end==='hover' && b.target?.corolla && b.target;
    b.flowerStop=null;
    if ((from || to) && !opts.flee && !opts.then) {
      p.route=flowerFlight(b,p,from,to);
      p.length=p.route.length;
    } else {
      let length = 0, prev = pathPos(p, 0, false);
      for (let i = 1; i <= 12; i++) { const q = pathPos(p, i / 12, false); length += Math.hypot(q.x - prev.x, q.y - prev.y, q.z - prev.z); prev = q; }
      p.length = Math.max(length, .2);
    }
    if(b.home.valley==='nectar' && b.target?.lift && !opts.flee &&
       b.target.shrub.perch===b.perch && (end==='hover'||end==='perch'))p.fromHeading=b.heading;
    p.slot = opts.slot ?? null;
    if (opts.slot) claim(b, opts.slot); else release(b);
    b.path = p;
    b.wasMode = b.mode;
    b.mode = 'air';
    b.fleeing = !!opts.flee;
    setAct(b, opts.act || 'fly', Infinity);
  }
  function pathPos(p, u, terrain = true, out = {}) {
    const s = Math.sin(Math.PI * u);
    const x = lerp(p.sx, p.tx, u) + p.nx * p.curve * s, z = lerp(p.sz, p.tz, u) + p.nz * p.curve * s;
    if(p.crossing){
      out.x=x;out.z=z;out.y=lerp(p.sy,p.ty,u)+crossingHeight(u,p.cruise);
      return out;
    }
    // Climb steeply out, cruise, then descend into the landing.
    const rise = p.level ? 0 : smooth(clamp(u / (.28 * p.lift), 0, 1)) * smooth(clamp((1 - u) / .36, 0, 1));
    let y = lerp(p.sy, p.ty, p.level ? u : smooth(u)) + p.cruise * rise;
    if (terrain) {
      const floor = waterY(x, z) ?? groundY(x, z);
      const margin = Math.min(1, u * 10, (1 - u) * 10) * Math.min(1.5, p.cruise + (p.level ? 3 : .3));
      y = Math.max(y, floor + margin);
    }
    out.x = x; out.y = y; out.z = z;
    return out;
  }
  const flightPoint = new THREE.Vector3();
  function stepFlight(b, dt, tp) {
    const p = b.path, sp = b.sp;
    if(p.fromHeading!==undefined){
      vineTransfer(b,dt,tp);
      if(p.u===1)arrive(b);
      return;
    }
    const along = p.u * p.length, left = (1 - p.u) * p.length, cruiseSpeed = sp.speed * (b.fleeing ? 1.15 : 1);
    // Speed up and brake over distances that also suit very short hops.
    const accel = lerp(p.startSpeed, 1, smooth(clamp(along / Math.max(.15, Math.min(cruiseSpeed * .7, p.length * .35)), 0, 1)));
    const brake = lerp(p.endSpeed, 1, smooth(clamp(left / Math.max(.12, Math.min(cruiseSpeed * .55, p.length * .45)), 0, 1)));
    const speed = cruiseSpeed * Math.min(accel, brake);
    if(p.route){
      p.u=alongFlowerRoute(p.route,dt,flightPoint);
      const {x,z}=flightPoint;
      const height=waterY(x,z)??groundY(x,z);
      const margin=Math.min(.14,p.u*p.length,(1-p.u)*p.length);
      flightPoint.y=Math.max(height+margin,flightPoint.y);
    }else{
      p.u = Math.min(1, p.u + speed * dt / p.length);
      pathPos(p, p.u, true, flightPoint);
    }
    const vx = (flightPoint.x - b.x) / Math.max(dt, 1e-4), vy = (flightPoint.y - b.y) / Math.max(dt, 1e-4), vz = (flightPoint.z - b.z) / Math.max(dt, 1e-4);
    const horizontal = Math.hypot(vx, vz);
    b.x = flightPoint.x; b.y = flightPoint.y; b.z = flightPoint.z;
    const previous = b.heading;
    if (horizontal > .05) b.heading = dampAngle(b.heading, headingTo(vx, vz), sp.flight === 'dart' ? 14 : 7, dt);
    else if (p.end === 'hover' && b.target) b.heading = dampAngle(b.heading, b.target.facing, 8, dt);
    let align=0;
    if(p.slot?.fruit&&b.home.valley==='fruit'){
      // A mountain-toucan can land facing back across the opening. Turn
      // into its grip while braking, before the toes touch the branch.
      align=smooth(clamp(1-(1-p.u)*p.length/Math.min(p.length*.38,2.3),0,1));
      if(align>0){
        p.arrivalBearing??=previous;
        b.heading=p.arrivalBearing+align*wrap(p.slot.heading-p.arrivalBearing);
      }
    }
    b.yawRate = damp(b.yawRate, wrap(b.heading - previous) / Math.max(dt, 1e-4), 5, dt);
    const takeoff = along < Math.min(p.length * .3, Math.max(.6, sp.speed * .35)) && b.wasMode !== 'air';
    const landing = p.end !== 'air' && left < Math.min(p.length * .35, Math.max(.5, sp.speed * .32));
    flightPose(b, dt, tp, { takeoff, landing, climb: Math.atan2(vy, Math.max(horizontal, .3)), speed: horizontal, end: p.end, u: p.u });
    if(align>0)tp.bodyRoll*=1-align;
    if(p.route)faceFlower(p.route,b,tp,previous);
    if (p.u >= 1) arrive(b);
  }
  function flightPose(b, dt, tp, f) {
    const sp = b.sp, style = sp.flight;
    tp.fold = 0; tp.legTuck = 1; tp.legReach = 0; tp.hideLegs = 0;
    tp.bodyPitch = clamp(f.climb * .6, -.5, .6);
    tp.bodyRoll = clamp(-b.yawRate * (style === 'flapglide' ? .5 : .3), -.75, .75);
    tp.headPitch = -tp.bodyPitch * .3;
    let beat = sp.wingbeat, amp = .95, dihedral = .1;
    if (style === 'dart') {
      tp.hover = 1; amp = 0;
      tp.bodyPitch = lerp(1.0, .25, clamp(f.speed / sp.speed, 0, 1));
      tp.legTuck = .6;
    } else if (f.takeoff) {
      amp = 1.15; beat *= TAKEOFF_BEAT; tp.bodyPitch = .45; tp.legTuck = smooth(clamp(b.actT / .35, 0, 1));
      tp.tailSpread = .7;
    } else if (f.landing) {
      // Flare: wings high and forward, tail fanned and lowered, feet reaching.
      amp = .55; beat *= .8; dihedral = .45; tp.sweep = .45; tp.bodyPitch = .65;
      // A flaring pintail tips its body back about 37 degrees. Fan
      // the tail almost level so the webs are the first contact.
      tp.tailSpread=1;tp.tailPitch=b.path?.crossing||b.path?.run ? .57 : -.35;
      tp.legTuck=0;tp.legReach=f.end==='water'?.3:1;
    } else if (style === 'flapglide') {
      // A few deep beats, then a long glide on set wings.
      b.flapClock += dt;
      const cycle = b.kind === 'gull' ? 4.2 : 3.4, flapping = b.flapClock % cycle < (f.climb > .15 ? cycle : 1.1);
      amp = flapping ? .8 : 0; dihedral = b.kind === 'gull' ? .04 : .14; tp.sweep = flapping ? 0 : b.kind === 'gull' ? -.12 : 0;
    } else if (style === 'bound') {
      // Finches: a burst of beats, then wings closed in a shallow ballistic dip.
      b.flapClock += dt;
      const closed = b.flapClock % .62 > .4 && f.u > .15 && f.u < .85;
      amp = closed ? 0 : 1; tp.fold = closed ? .92 : 0;
    }
    if (reduced) amp *= .6;
    tp.flapAmp = amp; tp.dihedral = dihedral;
    b.wingPhase += dt * TAU * beat * (amp > 0 || tp.hover ? 1 : .2);
  }
  function arrive(b) {
    const p = b.path;
    b.path = null; b.fleeing = false; b.yawRate = 0;
    b.pose.flapAmp *= .5;
    if (p.then) { p.then(b); return; }
    if (p.end === 'water') {
      b.mode='water';
      if(p.crossing||p.run){
        touchDown(b,p.crossing??p.run,now,setAct);
        waterKick(b,1);
      }else{
        wakes?.disturb(b.x,b.wy,b.z,b.sp.length,b.heading);
        setAct(b,'settle',.7);
      }
    }
    else if (p.end === 'perch') {
      b.mode = 'perch'; setAct(b, 'settle', .45);
      if(b.home.valley==='nectar'){
        const vine=b.home.shrubs.find(shrub=>shrub.perch===b.perch);
        if(vine)b.heading=vineHeading(vine);
      }
      if((b.home.illincocha || b.home.valley) && Number.isFinite(b.slot?.heading))b.heading=b.slot.heading;
      if (b.brain !== 'hummer') { b.perchSince = now; b.perchStay = rand(...(PERCH_STAY[b.kind] ?? [10, 30])); }
    }
    else if (p.end === 'hover') {
      b.mode='hover';
      b.flowerStop=p.route?.to;
      setAct(b,'hover',b.target?.lift?1.98:rand(1.2,2.6));
    }
    else { b.mode = 'ground'; b.y = groundY(b.x, b.z); setAct(b, 'settle', .6); }
  }

  /* --------------------------------------------------------------- reactions */
  function threat(b) {
    const dx = b.x - observer.x, dz = b.z - observer.z, dy = b.y - observer.y;
    const flat = Math.hypot(dx, dz), distance = Math.hypot(flat, dy * (observer.flying ? 1 : .4));
    const approach = flat > .1 ? -(observer.vx * dx + observer.vz * dz) / flat : 0;
    let flush = b.sp.flush * (1 + .35 * b.fear) * (observer.flying ? 2 : 1);
    if (approach > 2.5) flush *= 1.35;
    if (observer.speed < .05) flush *= .75;
    return { distance, approach, flush, alert: flush * 2.1 };
  }
  function think(b) {
    if (!observer.ready || b.mode === 'under') return;
    if (b.pending && now >= b.pending.at) { const { leader, quiet } = b.pending; b.pending = null; flee(b, leader, quiet); return; }
    if (b.mode === 'air') return;
    // A grazing herd can displace a foraging bird. Keep the departure local
    // to the animal walking through the flock, even during a remote watch.
    if (b.mode === 'ground' && b.act !== 'settle') {
      const passer = neighbours.find(a => a.profile.body > 1 && a.speed > .35 &&
        Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y) < Math.min(7, 2+a.speed*1.6));
      if (passer) {
        const target = pointAway(b,passer,Math.min(25,b.sp.flee[0]),bankFor(b));
        if (target) {
          flyTo(b,target.x,groundY(target.x,target.z),target.z,'ground',{flee:true});
          spread(b);
          return;
        }
      }
    }
    if (calm) { b.calm += THINK_INTERVAL; b.distance = Math.hypot(b.x - observer.x, b.z - observer.z); return; }
    const t = threat(b);
    b.distance = t.distance;
    if (t.distance < t.flush) { flee(b); return; }
    const watching = t.distance < t.alert && (t.approach > .2 || t.distance < t.flush * 1.4);
    if (watching) {
      b.calm = 0;
      if (b.act === 'watch' || b.act === 'retreat') return;
      // A slow approach first makes walkers step away (Reynolds's pigeons).
      if (b.mode === 'ground' && b.sp.walkSpeed > 0 && t.approach > .25 && t.approach < 2.2 && Math.random() < .6) {
        const away = pointAway(b, observer, rand(2.5, 6), isLand);
        if (away) { b.target = away; setAct(b, 'retreat', 5); return; }
      }
      if (b.mode === 'water' && b.kind !== 'gull') {
        const away = pointAway(b, observer, rand(6, 12), (x, z) => isOpenWater(x, z, 2.5));
        if (away) { b.target = away; setAct(b, 'retreat', 8); return; }
      }
      if (b.act !== 'dabble' && b.act !== 'dive' && b.act !== 'hover') setAct(b, 'watch', rand(2, 4));
    } else b.calm += THINK_INTERVAL;
  }
  function spread(b, quiet = false) {
    // Neighbours react to a bird taking flight, with a short, uneven delay.
    // A quiet move (a flock hopping up into a tree) carries no alarm.
    if (!b.flock) return;
    for (const m of b.flock) {
      if (m === b || m.mode === 'air' || m.mode === 'under' || m.pending) continue;
      if (Math.hypot(m.x - b.x, m.z - b.z) < (b.kind === 'finch' ? 14 : 30)) m.pending = { at: now + rand(.08, .55) * (quiet ? 3 : 1), leader: b, quiet };
    }
  }
  function flee(b, leader = null, quiet = false) {
    if (!quiet) { b.fear = Math.min(3, b.fear + 1); b.calm = 0; }
    const sp = b.sp, distance = rand(sp.flee[0], sp.flee[1]) * (1 + .35 * b.fear);
    if (b.brain === 'water' && sp.dives) {
      const away = pointAway(b, observer, rand(9, 16), (x, z) => isOpenWater(x, z, 2)) ?? pointNear(b.x, b.z, 12, (x, z) => isOpenWater(x, z, 2));
      startDive(b, away, rand(5, 9));
      return;
    }
    if (b.brain === 'hummer') { hummerFlee(b); return; }
    if (b.brain==='raptor' || b.brain==='aerial') { startCircuit(b);return; }
    if (b.brain==='percher') {
      const refuge=(b.home.illincocha && nextBranch(b,observer,true)) ||
        (b.home.route && valleyBranch(b,observer,true)) || pickSlot(b,b,42);
      if(b.home.valley==='flock' && !leader)spread(b);
      if (refuge) { flyToPerch(b,refuge,{flee:true}); return; }
    }
    if (b.kind === 'lapwing' && b.fear < 2.5 && !leader) { startMobbing(b); spread(b); return; }
    if (b.kind === 'lapwing' && leader?.act === 'mob') { startMobbing(b, leader); return; }
    let target;
    if (b.brain === 'water' || b.brain === 'gull' && b.mode === 'water') {
      if (b.kind === 'gull') { b.fear = Math.max(0, b.fear - .5); startPatrol(b); spread(b); return; }
      const lead = leader?.path?.end === 'water' ? leader.path : null;
      target = lead ? pointNear(lead.tx, lead.tz, 6, (x, z) => isOpenWater(x, z, 2.5)) : null;
      target ??= pointAway(b, observer, distance, (x, z) => isOpenWater(x, z, 4));
      // No other open water in range: loop out and drop back onto the far side of this lake.
      target ??= pointNear(b.home.x, b.home.z, b.home.r, (x, z) => isOpenWater(x, z, 3) && Math.hypot(x - observer.x, z - observer.z) > sp.flush * 1.6, 20);
      // A small pond: settle for the open water farthest from the intruder.
      if (!target) {
        let best = -1;
        for (let i = 0; i < 16; i++) {
          const p = pointNear(b.home.x, b.home.z, b.home.r * 1.5, (x, z) => isOpenWater(x, z, 3), 4);
          const d = p ? Math.hypot(p.x - observer.x, p.z - observer.z) : -1;
          if (d > best && Math.hypot(p.x - b.x, p.z - b.z) > 6) { best = d; target = p; }
        }
      }
      if (!target) return;
      if(b.kind==='yellow-billed-pintail')waterKick(b,.96,true);
      else wakes?.disturb(b.x,b.wy,b.z,sp.length,b.heading);
      b.wy = waterY(target.x, target.z);
      const cruise=rand(sp.clearance[0],sp.clearance[1]),curve=rand(-.6,.6);
      const run=landingRun(b,world,target.x,target.z,curve);
      flyTo(b,target.x,floatY(b,b.wy)+(run?.footHeight??0),target.z,'water',
        {flee:true,cruise,curve,lift:.45,run});
    } else {
      // Perching species often make for a lookout: a boulder or a tree crown.
      // Followers take the free points on the leader's tree or rock nearby.
      if (PERCH_KINDS[b.kind]) {
        let slot = null;
        const ls = leader?.path?.slot ?? (leader?.mode === 'perch' ? leader.slot : null);
        if (ls) {
          slot = pickSlot(b, ls, 4, { awayFromObserver: false, parent: ls.parent }) ?? pickSlot(b, ls, 12, { awayFromObserver: false });
        } else if (!leader && Math.random() < (quiet ? 1 : PERCH_ON_FLEE[b.kind])) {
          const aim = quiet ? b : pointAway(b, observer, distance, isLand);
          if (aim) slot = pickSlot(b, aim, quiet ? 30 : 35);
        }
        if (slot) { flyToPerch(b, slot, { flee: !quiet }); spread(b, quiet); return; }
        if (quiet) return;
      }
      const lead = leader?.path && leader.path.end === 'ground' ? leader.path : null;
      const bank=bankFor(b);
      target = lead ? pointNear(lead.tx, lead.tz, b.kind === 'finch' ? 3.5 : 8, bank) : null;
      target ??= pointAway(b, observer, distance, bank);
      if (!target && bank!==isLand) target=pointNear(b.home.x,b.home.z,b.home.r,bank,16,1);
      if (!target) return;
      flyTo(b, target.x, groundY(target.x, target.z), target.z, 'ground', { flee: !quiet });
    }
    spread(b, quiet);
  }
  function startMobbing(b, leader = null) {
    // Lapwings circle an intruder at a few metres, then settle well away.
    const laps = leader ? leader.aux.laps : rand(1.2, 2.2), radius = rand(9, 15), dir = Math.random() < .5 ? -1 : 1;
    const angle0 = headingTo(b.x - observer.x, b.z - observer.z);
    let step = 0;
    const total = Math.ceil(laps * 8);
    const next = bird => {
      step++;
      if (step > total) {
        // Settle well away, or back on home turf; never straight down onto water.
        const land = pointAway(bird, observer, rand(bird.sp.flee[0], bird.sp.flee[1]), isLand)
          ?? pointNear(bird.home.x, bird.home.z, bird.home.r, isLand, 20);
        if (land) flyTo(bird, land.x, groundY(land.x, land.z), land.z, 'ground', { startSpeed: 1 });
        else { step = total - 2; next(bird); }
        return;
      }
      const a = angle0 + dir * step / 8 * TAU, cx = observer.x, cz = observer.z;
      const x = cx + Math.sin(a) * radius, z = cz - Math.cos(a) * radius;
      const y = Math.max(groundY(x, z), observer.y - 1.5) + rand(6, 10);
      flyTo(bird, x, y, z, 'air', { level: true, then: next, act: 'mob', startSpeed: 1, curve: dir * .15 });
      bird.aux.laps = laps;
    };
    const a = angle0 + dir * TAU / 8, x = observer.x + Math.sin(a) * radius, z = observer.z - Math.cos(a) * radius;
    flyTo(b, x, Math.max(groundY(x, z), observer.y - 1.5) + rand(6, 9), z, 'air', { then: next, act: 'mob', flee: true });
    b.aux.laps = laps;
  }

  // Flight patrols describe a gently changing circuit above the home patch.
  // Connecting tangents keep bank continuous at segment boundaries. Always
  // check the surface between waypoints too (pathPos), including lake levels.
  function startCircuit(b,initial=false) {
    const hawk=b.brain==='raptor', r=hawk?rand(26,47):rand(13,29);
    const dir=Math.random()<.5?-1:1;
    let angle=b.heading-dir*Math.PI/2, left=8+Math.floor(Math.random()*15);
    const altitude=rand(...b.sp.clearance);
    const height=(x,z)=>Math.max(groundY(x,z),waterY(x,z)??-Infinity)+Math.max(4,altitude);
    if (initial) {
      b.y=height(b.x,b.z);
      b.pose.fold=0;b.pose.legTuck=1;
    }
    function arc(bird) {
      if (hawk && --left<=0) {
        const slot=pickSlot(bird,bird.home,55);
        if (slot) { flyToPerch(bird,slot);return; }
        left=8;
      }
      angle+=dir*TAU/10;
      const x=bird.home.x+Math.cos(angle)*r, z=bird.home.z+Math.sin(angle)*r;
      flyTo(bird,x,height(x,z),z,'air',{level:true,act:hawk?'soar':'sweep',then:arc,
        startSpeed:1,curve:-dir*.08});
    }
    arc(b);
  }

  /* ------------------------------------------------------------- activities */
  function look(b, dt, tp) {
    b.aux.next ??= 0;
    if (b.actT >= b.aux.next) { b.aux.yaw = rand(-1.1, 1.1); b.aux.pitch = rand(-.15, .2); b.aux.next = b.actT + rand(.35, 1.3); }
    tp.headYaw = b.aux.yaw; tp.headPitch = b.aux.pitch;
  }
  function faceObserver(b, tp) {
    const rel = wrap(headingTo(observer.x - b.x, observer.z - b.z) - b.heading);
    tp.headYaw = clamp(-rel, -1.7, 1.7); tp.headPitch = .2;
    if (Math.abs(rel) > 1.8) b.heading = dampAngle(b.heading, b.heading + rel, 2, .016);
  }
  // Antpittas move both feet at once. Store each take-off and landing
  // point, so neither the length of a hop nor the final toe placement
  // depends on which animation frames happened to fall between them.
  function hopToward(b,dt,tp,speed){
    const {sp,aux,target}=b;
    let arc=aux.bound;
    if(!arc){
      const dx=target.x-b.x,dz=target.z-b.z,d=Math.hypot(dx,dz);
      if(d<.002)return true;
      const turn=wrap(headingTo(dx,dz)-b.heading);
      const stride=sp.stride*speed*1.18;
      const distance=Math.abs(turn)>1.35?0:d/Math.ceil(d/stride);
      const x=b.x+dx*distance/d,z=b.z+dz*distance/d;
      if(!isLand(x,z)||!isLand((b.x+x)*.5,(b.z+z)*.5))return true;
      const y=groundY(x,z);
      if(Math.abs(y-b.y)>sp.length*.39)return true;
      const lift=(reduced?.093:.148)*sp.length+.043*distance;
      const air=Math.sqrt(8*lift/9.81);
      arc=aux.bound={x:b.x,y:b.y,z:b.z,heading:b.heading,turn:clamp(turn,-1.23,1.23),
        tx:x,ty:y,tz:z,air,time:aux.carry??0,wait:.127/speed,land:.148/speed};
    }
    const t=arc.time+=dt;
    const u=clamp((t-arc.wait)/arc.air,0,1);
    const spring=smooth(clamp(t/(arc.wait*.61),0,1))*
      (1-smooth(clamp((t-arc.wait*.61)/(arc.wait*.39),0,1)));
    const settle=clamp((t-arc.wait-arc.air)/arc.land,0,1);
    const weight=spring*.61+Math.sin(Math.PI*settle)*.51;
    const arcHeight=.5*9.81*arc.air*arc.air*u*(1-u);
    // Roll off the toes at takeoff and reach forward just before
    // landing. The lateral speed is constant between those short phases.
    const end=Math.min(u,1-u);
    const run=(end<.09?end*end/.18:end-.045)/.91;
    const travel=u<.5?run:1-run;
    b.x=lerp(arc.x,arc.tx,travel);b.z=lerp(arc.z,arc.tz,travel);
    b.y=lerp(arc.y,arc.ty,travel);
    b.heading=arc.heading+arc.turn*smooth(u);
    tp.bodyLift=arcHeight;
    tp.legTuck=(reduced?.072:.17)*Math.sin(Math.PI*u);
    tp.crouch=weight*(reduced?.55:1);
    tp.bodyPitch-=tp.crouch*.19+.10*Math.sin(Math.PI*u);
    tp.headPitch=-.19+tp.crouch*.05;
    if(settle<1)return false;
    aux.carry=t-arc.wait-arc.air-arc.land;
    aux.bound=null;
    return Math.hypot(b.x-target.x,b.z-target.z)<.002;
  }
  function walkToward(b, dt, tp, speedScale = 1) {
    if(b.sp.paramoForm==='antpitta')return hopToward(b,dt,tp,speedScale);
    const sp = b.sp, dx = b.target.x - b.x, dz = b.target.z - b.z, d = Math.hypot(dx, dz);
    if (d < .05) return true;
    const want = headingTo(dx, dz), fromX = b.x, fromZ = b.z;
    b.heading = dampAngle(b.heading, want, 9, dt);
    const facing = Math.cos(wrap(want - b.heading));
    if (sp.gait === 'hop') {
      // Discrete two-footed hops, each a quick crouch and spring.
      b.aux.hop ??= -rand(0, .2);
      b.aux.hop += dt;
      const hopTime = .2, rest = .12 / speedScale;
      if (b.aux.hop > 0 && b.aux.hop < hopTime && facing > .3) {
        const step = Math.min(d, sp.stride * speedScale * dt / hopTime);
        b.x += dx / d * step; b.z += dz / d * step;
        tp.bodyLift = Math.sin(Math.PI * b.aux.hop / hopTime) * sp.length * .22;
        tp.legTuck = .35;
      } else tp.crouch = b.aux.hop < 0 ? .7 : 0;
      if (b.aux.hop > hopTime + rest) b.aux.hop = -rand(.02, .1) / speedScale;
    } else {
      const speed = sp.walkSpeed * speedScale * clamp(facing, 0, 1);
      const step = Math.min(d, speed * dt);
      b.x += dx / d * step; b.z += dz / d * step;
      b.legPhase += step / sp.stride * Math.PI;
      tp.legSwing = .55; tp.bodyLift = Math.abs(Math.sin(b.legPhase)) * sp.length * .025;
      tp.headPitch = Math.sin(b.legPhase * 2) * .08;
      if (sp.gait === 'run') tp.bodyPitch = -.12;
    }
    // Never step onto water or a cliff: stay put and choose again.
    if (!isLand(b.x, b.z)) { b.x = fromX; b.z = fromZ; return true; }
    b.y = groundY(b.x, b.z);
    return d < .08;
  }
  function swimToward(b, dt, tp, speed) {
    const dx = b.target.x - b.x, dz = b.target.z - b.z, d = Math.hypot(dx, dz);
    if (d < .1) return true;
    let want=headingTo(dx,dz);
    if(b.kind==='yellow-billed-pintail'&&b.flock){
      // A feeding companion can spend several seconds almost stationary.
      // Follow a tangent round it while turning, then resume the old line.
      for(const m of b.flock){
        if(m===b||m.mode!=='water'||m.wy!==b.wy)continue;
        const x=m.x-b.x,z=m.z-b.z,r=Math.hypot(x,z);
        if(r>2.1)continue;
        if(d<1.2&&Math.hypot(m.x-b.target.x,m.z-b.target.z)<.74)return true;
        const bearing=wrap(headingTo(x,z)-want);
        const side=bearing<-.015?1:-1;
        const turn=Math.asin(Math.min(.99,.86/Math.max(.1,r)))+.13;
        if(Math.abs(bearing)<turn)want+=(bearing+side*turn)*smooth(clamp((2.1-r)/.86,0,1));
      }
    }
    b.heading = dampAngle(b.heading, want, 2.2, dt);
    const step = Math.min(d, speed * dt * clamp(Math.cos(wrap(want - b.heading)) + .3, 0, 1));
    const nx = b.x + Math.sin(b.heading) * step, nz = b.z - Math.cos(b.heading) * step;
    if (!isWater(nx, nz)) return true;
    b.x = nx; b.z = nz;
    b.legPhase += step * 6;
    tp.bodyLift = Math.sin(b.legPhase) * .004;
    return false;
  }

  function stepGround(b, dt, tp) {
    const sp = b.sp;
    tp.fold = 1; tp.flapAmp = 0; tp.bodyPitch = sp.stance ?? 0;
    if (sp.tailFlick && !sp.teeter) {
      b.aux.flick ??= rand(.5, 2);
      if (b.actT > b.aux.flick) { b.aux.flickAt = b.actT; b.aux.flick = b.actT + rand(.8, 2.5); }
      if (b.aux.flickAt !== undefined && b.actT - b.aux.flickAt < .25) tp.tailPitch = .9 * Math.sin(Math.PI * (b.actT - b.aux.flickAt) / .25);
    }
    let done = b.actT >= b.dur;
    switch (b.act) {
      case 'settle': tp.crouch = .5 * (1 - b.actT / b.dur); tp.tailSpread = .4 * (1 - b.actT / b.dur); tp.fold = smooth(clamp(b.actT / (b.dur * .8), 0, 1)); break;
      case 'look': {
        look(b,dt,tp);
        const point=b.aux.search;
        if(point){
          const turn=wrap(headingTo(point.x-b.x,point.z-b.z)-b.heading);
          const sight=smooth(clamp((b.actT-b.dur+.83)/.46,0,1));
          tp.headYaw=lerp(tp.headYaw,-turn,sight);
          tp.headPitch=lerp(tp.headPitch,-.75,sight);
          tp.bodyPitch-=.15*sight;
        }
        break;
      }
      case 'watch':
        faceObserver(b, tp);
        if (b.kind === 'lapwing') tp.headPitch = .2 + Math.max(0, Math.sin(b.actT * 7)) * .25;
        if (b.kind === 'caracara') tp.bodyPitch = .1;
        break;
      case 'retreat': done = walkToward(b, dt, tp, sp.gait === 'hop' ? 1.6 : 2.2) || b.actT > b.dur; if (sp.gait !== 'hop') tp.headPitch = .15; break;
      case 'walk': done = walkToward(b, dt, tp, sp.gait === 'run' ? 1 : 1) || b.actT > b.dur; break;
      case 'strike': huntBank(b,tp,world); break;
      case 'peck': {
        // A short series of pecks; caracaras dig with heavier, slower strokes.
        const period = b.kind === 'caracara' ? .55 : b.kind === 'lapwing' ? .5 : .32;
        const k = (b.actT % period) / period, strike = k < .45 ? Math.sin(Math.PI * k / .45) : 0;
        tp.bodyPitch = -.32 - (b.kind === 'lapwing' ? .25 : 0);
        tp.headPitch = -.25 - 1.05 * strike;
        tp.crouch = .25;
        break;
      }
      case 'preen': {
        const side = b.aux.side ??= Math.random() < .5 ? -1 : 1;
        tp.headYaw = side * (2.1 + Math.sin(b.actT * 9) * .15); tp.headPitch = -.55; tp.fold = .82; tp.crouch = .2;
        if (b.actT > b.dur * .5 && !b.aux.flipped) { b.aux.flipped = true; b.aux.side = -side; }
        break;
      }
      case 'home': done = true; break;
      default: done = true;
    }
    if(sp.teeter && (b.act==='look'||b.act==='walk'||b.act==='watch'))
      sp.teeter(tp,now+b.wingPhase,reduced);
    if (done) chooseGround(b);
  }
  function chooseGround(b) {
    const sp = b.sp, home = b.home;
    const bank=bankFor(b);
    const away = Math.hypot(b.x - home.x, b.z - home.z);
    // Only the first quiet search is tied to this loose leaf. Any
    // interruption clears the intention through the normal action change.
    const spot=b.aux.search;
    if(spot&&b.calm>1&&b.fear<.35){
      if(b.act==='look'&&bank(spot.x,spot.z)){
        b.target=spot;
        setAct(b,'walk',2);
        b.aux.search=spot;
        return;
      }
      if(b.act==='walk'&&Math.hypot(b.x-spot.x,b.z-spot.z)<.002){
        setAct(b,'peck',sp.groundProbe.period*1.16);
        b.aux.leaf=spot.leaf;
        return;
      }
    }
    if(b.aux.leaf){setAct(b,'look',rand(1.35,3.1));return;}
    if(home.bank && away<.05 && b.act!=='watch'){
      if(b.act==='strike')setAct(b,'look',rand(5,10));
      else setAct(b,'strike',3);
      return;
    }
    if (away > home.r * 2.5 && b.calm > 15 && b.fear < 1) {
      const back = pointNear(home.x, home.z, home.r, bank);
      if (back) { flyTo(b, back.x, groundY(back.x, back.z), back.z, 'ground', { act: 'home' }); return; }
    }
    // Now and then a resting bird hops up to a lookout; a finch takes its flock.
    if (PERCH_IDLE[b.kind] && b.calm > 4 && Math.random() < PERCH_IDLE[b.kind]) {
      const slot = pickSlot(b, b, 30);
      if (slot) { flyToPerch(b, slot); if (b.kind === 'finch') spread(b, true); return; }
    }
    const roll = Math.random();
    if (b.act === 'walk' && roll < .72) { setAct(b, 'peck', sp.gait === 'run' ? rand(.4, .6) : rand(1, 3.2)); return; }
    if (roll < .12) { setAct(b, 'preen', rand(2, 4.5)); return; }
    if (roll < .34 || b.act === 'retreat') { setAct(b, 'look', rand(.8, 2.6)); return; }
    // Flock members keep near one another; pairs drift around their partner.
    let cx = home.x, cz = home.z, r = home.r;
    if (b.flock?.length > 1 && b.kind !== 'cinclodes') {
      const others = b.flock.filter(m => m !== b && m.mode === 'ground');
      if (others.length) { const m = pick(others); cx = m.x; cz = m.z; r = b.kind === 'finch' ? 2.5 : 7; }
    }
    if (away > home.r * 1.3) { cx = lerp(b.x, home.x, .4); cz = lerp(b.z, home.z, .4); r = home.r * .5; }
    const stride = sp.gait === 'run' ? rand(1.5, 4) : sp.gait === 'hop' ? rand(.3, 1.4) : rand(.6, 3);
    const a = b.heading + rand(-1.4, 1.4);
    let t = { x: b.x + Math.sin(a) * stride, z: b.z - Math.cos(a) * stride };
    if (Math.hypot(t.x - cx, t.z - cz) > r || !bank(t.x, t.z)) t = pointNear(cx, cz, r, bank, 8) ?? t;
    if (!bank(t.x, t.z)) { setAct(b, 'look', 1); return; }
    b.target = t;
    setAct(b, 'walk', 8);
  }

  function stepPerched(b, dt, tp) {
    const sp = b.sp;
    tp.fold = 1; tp.flapAmp = 0; tp.bodyPitch = (sp.stance ?? 0) + .06; tp.crouch = .25; tp.legTuck = .1;
    if (b.slot) { b.x = b.slot.x; b.y = b.slot.y; b.z = b.slot.z; }
    if (b.home.illincocha && b.kind==='mouse-colored-thistletail')tp.tailPitch=-.45+.17*Math.sin(5*b.actT);
    if(b.slot?.feature==='lookout' && b.act==='look'){
      // Listen in a succession of still poses. The owl scans the turf
      // below its limb with head movements independent of the torso.
      const phase=(now-b.perchSince)%12;
      tp.headYaw=b.slot.heading+(phase<3.5?0:phase<5?.86:phase<7?.51:phase<9?-.64:-.14);
      tp.headPitch=phase<3.5?-.41:phase<7?-.21:phase<9?-.51:-.31;
      tp.crouch=.36+.022*Math.sin(now*3);
      if(b.actT>=b.dur)choosePerched(b);
      return;
    }
    if (b.slot?.bark) {
      b.heading=b.slot.heading;
      if(sp.barkReach)workSnag(b,tp,reduced);
      else Object.assign(tp,barkPose(b.sp.gripReach?b.actT*.36:b.actT,b.act==='peck'));
      if (b.actT>=b.dur) choosePerched(b);
      return;
    }
    if(sp.reveal && b.act==='look' && !b.home.route && !b.slot?.fruit)
      sp.reveal(tp,b.actT,reduced);
    let done = b.actT >= b.dur;
    switch (b.act) {
      case 'settle': tp.fold = smooth(clamp(b.actT / (b.dur * .8), 0, 1)); tp.tailSpread = .4 * (1 - b.actT / b.dur); break;
      case 'look':
        if(b.home.valley==='fruit' && b.slot?.fruit)feedingLook(b,tp,reduced);
        else look(b,dt,tp);
        break;
      case 'glean': reachUnderLeaf(tp,b.actT,b.dur); break;
      case 'pluck': takeBerry(b,now); valleyPose(b,tp); break;
      case 'still': case 'inspect': valleyPose(b,tp); break;
      case 'sing': tp.headPitch = .38 + Math.sin(b.actT * 11) * .05; tp.tailPitch = sp.tailFlick ? .35 : .1; break;
      case 'preen': {
        const side = b.aux.side ??= Math.random() < .5 ? -1 : 1;
        tp.headYaw = side * (2.1 + Math.sin(b.actT * 9) * .15); tp.headPitch = -.55; tp.fold = .82;
        break;
      }
      case 'watch': faceObserver(b, tp); break;
      default: done = true;
    }
    if (done) choosePerched(b);
  }
  function choosePerched(b) {
    if(b.home.route)return chooseValleyPerch(b,observer,now,setAct,flyToPerch);
    if(b.home.illincocha){
      const leaf=b.slot?.leaf,bark=b.slot?.bark;
      const stay=leaf?8:bark?5:b.kind==='mouse-colored-thistletail'?7:b.sp.nocturnal?26:4;
      if(now-b.perchSince>stay){
        const next=nextBranch(b,observer);
        if(next){
          const close=Math.hypot(next.x-b.x,next.z-b.z)<1;
          flyToPerch(b,next,{cruise:close?.105:.75,curve:close?-.06:.1});
          return;
        }
      }
      if(b.sp.nocturnal){
        setAct(b,'look',rand(3,6));return;
      }
      if(leaf && b.act!=='glean'){
        setAct(b,'glean',rand(1.35,2.6));return;
      }
      if(bark && b.act!=='peck'){
        setAct(b,'peck',rand(.72,1.7));return;
      }
      setAct(b,Math.random()<.18?'sing':'look',rand(1.3,2.8));
      return;
    }
    if (now - (b.perchSince ?? now) > (b.perchStay ?? 20)) {
      if (b.brain==='raptor') startCircuit(b);
      else if (b.brain==='percher') {
        const next=pickSlot(b,b.home,38,{awayFromObserver:!calm});
        if (next) flyToPerch(b,next,{cruise:.9});
        else { b.perchSince=now; setAct(b,'look',rand(1,3)); }
      } else leavePerch(b);
      return;
    }
    const roll = Math.random();
    if (b.slot?.bark) {
      if (b.act==='look') setAct(b,'peck',rand(.8,1.6));
      else setAct(b,'look',rand(1,3));
    }
    else if ((b.kind === 'cinclodes' || b.kind === 'finch' || b.brain==='percher') && roll < .35) setAct(b, 'sing', rand(1.5, 3));
    else if (roll < .5) setAct(b, 'preen', rand(2, 4));
    else setAct(b, 'look', rand(1.5, 4));
  }
  function leavePerch(b) {
    // Drop back to forage, drifting toward home.
    const p = pointNear(lerp(b.x, b.home.x, .5), lerp(b.z, b.home.z, .5), Math.max(4, b.home.r * .6), bankFor(b), 12, 1);
    if (!p) { setAct(b, 'look', 2); return; }
    b.perchSince = b.perchStay = undefined;
    flyTo(b, p.x, groundY(p.x, p.z), p.z, 'ground', { cruise: 1.5 });
  }
  function waterKick(b,power,launch=false){
    if((b.x-observer.x)**2+(b.z-observer.z)**2>55*55)return;
    world.disturbances?.add(b.x,b.z,b.wy,power);
    if(reduced||!wakes)return;
    wakes.disturb(b.x,b.wy,b.z,b.sp.length,b.heading,power);
    wakes.spray(b,launch,power);
  }
  function stepWater(b, dt, tp) {
    const sp = b.sp;
    tp.fold = 1; tp.flapAmp = 0; tp.hideLegs = 1; tp.bodyPitch = sp.stance ?? 0; tp.tailPitch = b.kind === 'teal' ? .15 : 0;
    let done = b.actT >= b.dur, sink = 0;
    switch (b.act) {
      case 'settle':
        if(b.aux.slide){
          sink=slideOnWater(b,tp);
          if(b.actT>=.17&&!b.aux.keel){b.aux.keel=true;waterKick(b,.82);}
        }else{
          tp.tailSpread=.4*(1-b.actT/b.dur);
          tp.fold=smooth(clamp(b.actT/(b.dur*.8),0,1));
          sink=-.02*Math.sin(Math.PI*b.actT/b.dur);
        }
        break;
      case 'swim':
        if(b.aux.crossing){
          const flight=b.aux.crossing;
          if(b.dur-b.actT<.46&&!roomToOpen(b)){done=true;break;}
          const push=smooth(clamp(1-(b.dur-b.actT)/.44,0,1));
          swimToward(b,dt,tp,.3+.67*push);
          tp.bodyPitch=.07+.28*push;
          tp.headPitch=-.19*push;
          tp.fold=1-.56*push;
          tp.dihedral=.71*push;
          if(done){
            // Recheck the approach if the player moved during the turn.
            if(Math.hypot(flight.tx-observer.x,flight.tz-observer.z)>sp.flush*1.1 &&
               squallAt(world,b)<.45 && !b.pending){
              // Recover from the rowing stroke before the next downstroke.
              // Keep that clock running when the observer looks away.
              b.wingPhase=Math.PI/2-.088*TAU*sp.wingbeat*TAKEOFF_BEAT;
              waterKick(b,.96,true);
              flyTo(b,flight.tx,floatY(b,b.wy),flight.tz,'water',{crossing:flight,
                cruise:flight.cruise,curve:flight.curve,startSpeed:.24,endSpeed:.26});
              return;
            }
          }
          break;
        }
        if(b.target)done=swimToward(b,dt,tp,b.aux.refuge?.58:b.kind==='grebe'?.3:.35)||done;
        if(done && b.aux.refuge){restInLee(b);done=false;}
        else {look(b,dt,tp);tp.headPitch=.05;}
        break;
      case 'retreat': done = swimToward(b, dt, tp, .75) || done; faceObserver(b, tp); tp.headPitch = .3; break;
      case 'watch': faceObserver(b, tp); tp.headPitch = .3; break;
      case 'rest':
      case 'preen': waterComfort(b,tp,reduced); break;
      case 'surface': {
        sink = waterDepth(b,tp);
        break;
      }
      case 'dabble': {
        sink = waterDepth(b,tp);
        if (b.actT > .2) b.aux.rippled=true;
        break;
      }
      case 'dive': {
        // Grebes leap forward and slip under head first.
        const k = clamp(b.actT / b.dur, 0, 1);
        sink = waterDepth(b,tp);
        const x=b.x+Math.sin(b.heading)*dt*.6, z=b.z-Math.cos(b.heading)*dt*.6;
        if (isWater(x,z) && Math.abs((waterY(x,z)??-Infinity)-b.wy)<.2) {
          b.x=x; b.z=z;
        }
        if (k >= 1) { b.mode = 'under'; setAct(b, 'under', b.aux.under ?? rand(8, 16)); b.aux.under = 0; return; }
        done = false;
        break;
      }
      default: done = true;
    }
    b.y = floatY(b, b.wy) + sink;
    if ((b.home.illincocha || b.home.pair) && world.disturbances &&
        (b.x-observer.x)**2+(b.z-observer.z)**2 < 55*55) {
      // Use the lake's shared disturbance budget. A moving bird leaves
      // a short track. Tipping forward puts the impact ahead of its feet.
      if(b.act==='swim'||b.act==='retreat')world.disturbances.trail(b,b.x,b.z,b.wy);
      else if(b.act==='dabble' && b.aux.rippled && !b.aux.dip){
        b.aux.dip=true;
        world.disturbances.add(b.x+.12*Math.sin(b.heading),b.z-.12*Math.cos(b.heading),b.wy,.38);
      }
    }
    if (done) chooseWater(b);
  }
  function startDive(b, target, under) {
    b.mode = 'water'; b.path = null;
    // Never cut across a peninsula or surface in another body of water.
    if (target) {
      const steps = Math.ceil(Math.hypot(target.x-b.x,target.z-b.z));
      for (let i=1;i<=steps;i++) {
        const x=lerp(b.x,target.x,i/steps), z=lerp(b.z,target.z,i/steps);
        if (!isOpenWater(x,z,1) || Math.abs((waterY(x,z) ?? -Infinity)-b.wy)>.2) {
          target=null;
          break;
        }
      }
    }
    // Commit to the water facing forward. A distant underwater goal
    // should not spin a bird round on the surface in a single frame.
    setAct(b, 'dive', .45); b.aux.target = target; b.aux.under = under;
    b.target = target;
  }
  function stepUnder(b, dt) {
    // Out of sight: travel to the surfacing point.
    if (b.target) {
      const dx = b.target.x - b.x, dz = b.target.z - b.z, d = Math.hypot(dx, dz);
      if (d > .1) { b.heading=headingTo(dx,dz); const step = Math.min(d, dt * 1.1); b.x += dx / d * step; b.z += dz / d * step; }
    }
    b.y = floatY(b, b.wy) - .5;
    if (b===pinned && Math.floor(b.actT/1.3)!==Math.floor((b.actT-dt)/1.3)) wakes?.disturb(b.x,b.wy,b.z,b.sp.length,b.heading,.32);
    if (b.actT >= b.dur) {
      b.mode = 'water';
      setAct(b, 'surface', .6);
    }
  }
  function chooseWater(b) {
    const sp = b.sp, home = b.home;
    if (b.act === 'surface') { setAct(b, 'look', rand(1, 2.5)); return; }
    if(home.pair && b.fear<1 && b.act!=='retreat')return foragePair(b,pointNear,isOpenWater,startDive,setAct);
    const roll = Math.random();
    if (b.kind === 'gull') {
      if (roll < .3 || b.calm > 30) { startPatrol(b); return; }
      if (roll < .45) { setAct(b, 'preen', rand(2, 4)); return; }
    }
    if (sp.dabbles && roll < (home.illincocha?dabbleChance(b):.3)) { setAct(b, 'dabble', rand(2, 4.5)); return; }
    if (sp.dives && roll < .32) {
      startDive(b, pointNear(b.x, b.z, 8, (x, z) => isOpenWater(x, z, 2)), rand(8, 18));
      return;
    }
    if (roll < .42) { setAct(b, roll < .37 ? 'preen' : 'rest', rand(3, 7)); return; }
    const homeward = Math.hypot(b.x - home.x, b.z - home.z) > home.r;
    let cx = homeward ? lerp(b.x, home.x, .5) : b.x, cz = homeward ? lerp(b.z, home.z, .5) : b.z, r = rand(3, 9);
    const mates = b.flock?.filter(m => m !== b && m.mode === 'water' && m.wy === b.wy);
    if (mates?.length && Math.random() < .5) { const m = pick(mates); cx = m.x; cz = m.z; r = 3; }
    const t = pointNear(cx, cz, r, (x, z) => isOpenWater(x, z, 2) && Math.abs((waterY(x, z) ?? -1e9) - b.wy) < .5 &&
      (!home.illincocha || Math.hypot(x-home.x,z-home.z)<home.r || homeward), 10);
    b.target = t;
    setAct(b, 'swim', t ? 30 : rand(2, 4));
  }

  function startPatrol(b) {
    // Gulls work the lake on a loose loop of waypoints, then drop to rest.
    const home = b.home;
    let legs = Math.floor(rand(4, 9));
    const next = bird => {
      if (--legs <= 0) {
        const t = pointNear(home.x, home.z, home.r, (x, z) => isOpenWater(x, z, 4));
        if (t) { bird.wy = waterY(t.x, t.z); flyTo(bird, t.x, floatY(bird, bird.wy), t.z, 'water', { startSpeed: 1, cruise: 3 }); return; }
        legs = 3;
      }
      const w = pointNear(home.x, home.z, home.r * 1.3, (x, z) => isWater(x, z), 10) ?? { x: home.x + rand(-40, 40), z: home.z + rand(-40, 40) };
      const y = (home.water ?? groundY(w.x, w.z)) + rand(bird.sp.clearance[0], bird.sp.clearance[1]);
      flyTo(bird, w.x, y, w.z, 'air', { level: true, then: next, act: 'patrol', curve: rand(-.35, .35) });
    };
    const w = pointNear(home.x, home.z, home.r, (x, z) => isWater(x, z), 10) ?? home;
    flyTo(b, w.x, (home.water ?? b.y) + rand(b.sp.clearance[0], b.sp.clearance[1]), w.z, 'air', { then: next, act: 'patrol', lift: .5 });
  }

  /* ------------------------------------------------------------ hummingbird */
  function visitShrubs(visit) {
    for(const bird of birds)if(bird.brain==='hummer'){
      for(const shrub of bird.home.shrubs)if(shrub.mesh)visit(shrub.mesh.position);
    }
  }
  const flowering = home => home.shrubs.filter(s=>!s.cut);
  function updatePerches(b) {
    if((b.slot?.kind==='rock' && world.rockSmash?.missingAt(b.slot.rootX,b.slot.rootZ)) ||
       (b.slot?.kind==='tree' && world.plantCuts?.at(b.slot.rootX,b.slot.rootZ)?.felled)){
      flee(b);
    }
    if(b.brain!=='hummer' || !world.plantCuts)return;
    for(const shrub of b.home.shrubs){
      if(!shrub.mesh)continue;
      const cut=world.plantCuts.cutAt(shrub);
      if(!cut && !shrub.cut)continue;
      shrub.cut=!!cut;
      const width=shrub.size*(cut?.width??1);
      shrub.mesh.scale.set(width,shrub.size*(cut?.scale??1),width);
      if(!shrub.mesh.matrixAutoUpdate)shrub.mesh.updateMatrix();
      if(cut && (b.perch===shrub.perch || b.target?.shrub===shrub)){
        b.perch=null;
        b.target=null;
        hummerFlee(b);
      }
    }
  }
  function shrubFlowerTarget(shrub, exclude, sp, eye) {
    const options = shrub.flowers.filter(f => f !== exclude);
    // The simulation tracks three flowering areas on each plant, even on
    // shrubs with many small corollas. Prefer a fresh area after a visit.
    const patch=world.habitats?.site('flowers',shrub);
    const sector=f=>shrub.flowers.indexOf(f)%3;
    const fresh=patch && options.filter(f=>patch.nectar[sector(f)]>.38);
    const choices=fresh?.length ? fresh : options;
    const flower = eye && shrub.axes ? studyFlower(shrub,choices,eye) :
      shrub.pendant && !exclude ? choices[0] : pick(choices);
    if(shrub.pendant)return pendantTarget(shrub,flower,sector(flower),sp);
    const axis = sp.probe && shrub.axes?.[shrub.flowers.indexOf(flower)];
    const skew = rand(-.5, .5);
    const corolla = axis && corollaVisit(shrub,axis,sp.beak,skew);
    const outward = axis ? Math.atan2(axis.x,-axis.z) : Math.atan2(flower.x - shrub.x, -(flower.z - shrub.z)) + skew;
    // Hover just outside the flower, bill pointing in.
    const reach = sp.probe?.reach ?? .068;
    return { flower, corolla, sector:sector(flower), x: flower.x + Math.sin(outward) * reach, y: flower.y - (sp.probe?.height ?? .028), z: flower.z - Math.cos(outward) * reach, facing: outward + Math.PI };
  }
  function stepHummer(b, dt, tp) {
    const sp = b.sp, home = b.home;
    let done = b.actT >= b.dur;
    if (b.mode === 'perch') {
      tp.fold = 1; tp.flapAmp = 0; tp.legTuck = .4; tp.crouch = .3; tp.bodyPitch = sp.stance;
      if (b.act === 'settle') tp.fold = smooth(clamp(b.actT / b.dur, 0, 1));
      else if (b.act === 'watch') faceObserver(b, tp);
      else if(home.valley==='nectar')feedingLook(b,tp,reduced);
      else {
        // Quick, jerky head turns and the odd tail flick.
        b.aux.next ??= 0;
        if (b.actT >= b.aux.next) { b.aux.yaw = rand(-1.4, 1.4); b.aux.next = b.actT + rand(.2, .9); b.aux.flick = b.actT; }
        tp.headYaw = b.aux.yaw; tp.headPitch = rand(-.02, .02);
        if (b.actT - b.aux.flick < .12) tp.tailSpread = .8;
      }
      b.y = b.perch?.y ?? b.y;
      b.wingPhase += dt * 3;
      if (done) chooseHummer(b);
      return;
    }
    // Hovering: wings in figure-of-eight stroke, body tilted up, small drifts.
    tp.hover = 1; tp.fold = 0; tp.flapAmp = 0; tp.bodyPitch = .85; tp.legTuck = .7; tp.tailSpread = .5;
    tp.tailPitch = .15 * Math.sin(b.actT * 5);
    b.wingPhase += dt * TAU * sp.wingbeat;
    const tgt = b.target;
    if (tgt) {
      if(tgt.leaf){
        // Hover below an unoccupied leaf. Do not spend flower nectar here.
        const reach=Math.max(0,Math.sin(b.actT*5.4));
        b.x=damp(b.x,tgt.x,11,dt);b.z=damp(b.z,tgt.z,11,dt);
        b.y=damp(b.y,tgt.y+.012*reach,12,dt);
        b.heading=dampAngle(b.heading,tgt.facing,12,dt);
        tp.headPitch=.43+.32*reach;
        if(done)chooseHummer(b);
        return;
      }
      if(tgt.lift){
        if(probeVine(b,tp) && !tgt.probed){
          tgt.probed=true;
          if(world.habitats)sip(world.habitats.site('flowers',tgt.shrub),tgt.sector,b.pollen??={});
        }
        if(done)chooseHummer(b);
        return;
      }
      if(tgt.corolla){
        if(probeCorolla(b,tp,reduced) && !tgt.probed){
          tgt.probed=true;
          if(world.habitats)sip(world.habitats.site('flowers',tgt.shrub),tgt.sector,b.pollen??={});
        }
        if(done)chooseHummer(b);
        return;
      }
      // Probe in and back out of the flower in short bouts.
      const probe = Math.max(0, Math.sin(b.actT * 3.1)) * .02;
      if (probe>.017 && !tgt.probed && tgt.shrub && world.habitats) {
        tgt.probed=true;
        const patch=world.habitats.site('flowers',tgt.shrub);
        sip(patch,tgt.sector,b.pollen??={});
      }
      const fx = tgt.x + Math.sin(tgt.facing) * probe, fz = tgt.z - Math.cos(tgt.facing) * probe;
      b.x = damp(b.x, fx, 10, dt); b.z = damp(b.z, fz, 10, dt);
      b.y = damp(b.y, tgt.y + Math.sin(b.actT * 7.3) * .004, 10, dt);
      b.heading = dampAngle(b.heading, tgt.facing, 9, dt);
    }
    if (done) chooseHummer(b);
  }
  function chooseHummer(b) {
    const shrubs=flowering(b.home);
    if(!shrubs.length)return hummerFlee(b);
    if(b.firstBloom){
      const {shrub,eye}=b.firstBloom;
      b.firstBloom=null;
      if(b===pinned && b.mode==='perch' && !b.target && shrubs.includes(shrub))
        return hummerToFlower(b,shrub,eye);
    }
    const roll = Math.random();
    if (b.mode === 'perch' && (b.act === 'settle' || b.act === 'watch')) { setAct(b, 'perch', rand(3, 9)); return; }
    if(b.home.valley==='nectar'){
      if(b.mode==='perch' && !b.target)return hummerToFlower(b,shrubs[0]);
      if(b.target?.sector===0){
        if(b.mode==='hover')return hummerToPerch(b);
        // After resting, carry pollen on to an unvisited opening. If the
        // vine is exhausted, resume the usual choice of sallies and flights.
        if(b.mode==='perch' && b.target.probed && shrubs.includes(b.target.shrub) &&
           world.habitats?.site('flowers',b.target.shrub).nectar.some((n,i)=>i!==0&&n>.38)){
          return hummerToFlower(b,b.target.shrub);
        }
      }
    }
    if(b.home.leaves && world.vegetation?.current?.share.wood!==0 && !b.target?.leaf && roll<.77){
      const slot=b.home.leaves.find(s=>!s.taken && Math.hypot(s.x-observer.x,s.z-observer.z)>b.sp.flush);
      if(slot){
        const {leaf,heading}=slot;
        const t={leaf,facing:heading,x:leaf.x-.015*Math.sin(heading),y:leaf.y-.071,z:leaf.z};
        b.target=t;
        flyTo(b,t.x,t.y,t.z,'hover',{slot,cruise:.23,curve:-.17});
        return;
      }
    }
    if (b.mode === 'hover' && b.target?.flower && roll < .55 &&
        (!world.habitats || world.habitats.site('flowers',b.target.shrub).nectar.some(n=>n>.24))) {
      // Work the next flower on the same or a neighbouring shrub.
      const shrub = roll < .38 ? b.target.shrub : pick(shrubs);
      const t = shrubFlowerTarget(shrub, b.target.flower, b.sp); t.shrub = shrub;
      b.target = t;
      flyTo(b, t.x, t.y, t.z, 'hover', { cruise: .25, curve: rand(-.3, .3) });
      return;
    }
    if (b.mode === 'perch' && roll < .22) { hummerSally(b); return; }
    if (b.mode === 'perch' && roll < .8) { hummerToFlower(b, pick(shrubs)); return; }
    if (b.mode === 'perch') { setAct(b, 'perch', rand(3, 9)); return; }
    hummerToPerch(b);
  }
  function hummerSally(b) {
    // A quick climb to snatch an insect, then back to the lookout.
    const a = rand(0, TAU), d = rand(.8, 2.5);
    const t = { x: b.x + Math.sin(a) * d, y: b.y + rand(.6, 2), z: b.z - Math.cos(a) * d, facing: a };
    b.target = t;
    const perch = b.perch;
    flyTo(b, t.x, t.y, t.z, 'air', { level: true, act: 'sally', then: bird => flyTo(bird, perch.x, perch.y, perch.z, 'perch', { cruise: .3 }) });
  }
  function hummerToFlower(b, shrub, eye) {
    if(!shrub || shrub.cut)return hummerFlee(b);
    const t = shrubFlowerTarget(shrub, b.target?.flower, b.sp, eye); t.shrub = shrub;
    b.target = t;
    flyTo(b, t.x, t.y, t.z, 'hover', { cruise: b.mode === 'hover' ? .25 : .4 });
  }
  function hummerToPerch(b) {
    if(b.target?.leaf)b.target=null;
    // Back to a lookout: usually its own twig, sometimes a Polylepis crown.
    const lookout = !b.home.illincocha && !b.home.valley && Math.random() < .3 ? pickSlot(b, b.home, b.home.r + 20, { awayFromObserver: false, kinds: ['tree'] }) : null;
    if (lookout) { b.perch = lookout; flyToPerch(b, lookout, { cruise: .8 }); return; }
    const shrubs = flowering(b.home), shrub = shrubs.find(s => s.perch === b.perch) ?? pick(shrubs);
    if(!shrub)return hummerFlee(b);
    b.perch = shrub.perch;
    flyTo(b, shrub.perch.x, shrub.perch.y, shrub.perch.z, 'perch', { cruise: .5 });
  }
  function hummerFlee(b) {
    if(b.target?.leaf)b.target=null;
    // Zip to the shrub farthest from the intruder, or hang high and wait.
    const shrubs = flowering(b.home);
    const far = shrubs.map(s => ({ s, d: Math.hypot(s.x - observer.x, s.z - observer.z) })).sort((a, c) => c.d - a.d)[0];
    if (far && far.d > b.sp.flush * 2) {
      b.perch = far.s.perch;
      flyTo(b, far.s.perch.x, far.s.perch.y, far.s.perch.z, 'perch', { flee: true, cruise: 1.2 });
      return;
    }
    const away = pointAway(b, observer, rand(b.sp.flee[0], b.sp.flee[1]), () => true) ?? { x: b.x + 10, z: b.z };
    const y = groundY(away.x, away.z) + rand(3, 5);
    b.target = { x: away.x, y, z: away.z, facing: headingTo(observer.x - away.x, observer.z - away.z) };
    flyTo(b, away.x, y, away.z, 'hover', { flee: true, cruise: 2, then: bird => { bird.mode = 'hover'; setAct(bird, 'hover', rand(3, 6)); } });
  }

  /* ---------------------------------------------------------------- update */
  function restInLee(b){
    b.target=null;
    setAct(b,'rest',Infinity);
    b.aux.refuge=true;
  }
  function shelterBird(b){
    if(b.mode==='air' || b.mode==='under' || b.directedUntil>now || b.pending)return;
    if(!world.livingSky && b.act!=='shelter' && !b.aux.refuge)return;
    const squall=squallAt(world,b),threshold=refugeThreshold(b);
    if(b.aux.refuge){
      if(squall<threshold-.19){
        if(b.act==='rest')setAct(b,'rest',.62);
        else b.aux.refuge=false;
      }
      return;
    }
    if(b.act==='shelter'){
      if(squall<threshold-.19){
        // Finish a shake already in progress, without starting a second
        // one as the rain passes. A shorter shower can end before it starts.
        const start=b.aux.shedAt;
        if(!reduced && start!=null && b.actT>=start && b.actT<start+.88)return;
        const wet=start!=null && b.actT>1.1 && b.actT<start;
        setAct(b,'look',wet?1.02:.65);
        if(wet)b.aux.shedAt=0;
      }
      return;
    }
    if(squall<threshold || ['watch','retreat','settle','dive','surface','dabble','pluck','glean'].includes(b.act))return;
    if(b.mode==='hover'){hummerToPerch(b);return;}
    if(b.mode==='water'){
      if(b.home.illincocha){
        const edge=leePocket(b,(x,z)=>isOpenWater(x,z,.81) && Math.abs((waterY(x,z)??-1e9)-b.wy)<.15);
        if(edge){
          b.target=edge;
          setAct(b,'swim',26);
          b.aux.refuge=true;
        }else restInLee(b);
      }else if(b.act!=='rest')setAct(b,'rest',3);
      return;
    }
    if(b.mode==='ground' && b.kind==='finch'){
      const slot=pickSlot(b,b,29,{kinds:['tree'],awayFromObserver:!calm});
      if(slot){flyToPerch(b,slot);return;}
    }
    if(b.mode==='perch'||b.mode==='ground'){
      setAct(b,'shelter',Infinity);
      // Perched birds can shed water while still in the shower. Use a
      // different latency per bird, independent of the player's sky clock.
      if(b.brain==='hummer' && b.mode==='perch' && groundWeather(world.livingSky,b)?.rain>.05)
        b.aux.shedAt=2.15+.42*Math.sin(b.airSeed);
      b.aux.brace=clamp(.31+.41*squall-.34*b.sp.length,.22,.71);
    }
  }
  function stepBird(b, dt) {
    b.actT += dt;
    b.fear = Math.max(0, b.fear - dt * .02);
    b.think -= dt;
    if (b.think <= 0) {
      b.think=THINK_INTERVAL;think(b);shelterBird(b);
      if(b.kind==='yellow-billed-pintail'&&b.home.illincocha){
        const crossing=chooseCrossing(b,world,observer,now);
        if(crossing)lineUp(b,crossing,setAct);
      }
    }
    const tp = b.tp;
    Object.assign(tp, NEUTRAL);
    tp.bodyPitch = 0;
    if(b.act==='shelter' && b.slot?.bark) Object.assign(tp,barkPose());
    else if(b.act==='shelter'){
      tp.fold=1;tp.flapAmp=0;tp.crouch=b.aux.brace??.57;tp.headPitch=-.24;
      tp.bodyPitch=b.sp.stance??0;
      tp.headYaw=.29*Math.sin(b.actT*1.7+b.airSeed);
      if(b.slot){b.x=b.slot.x;b.y=b.slot.y;b.z=b.slot.z;}
    }
    else if (b.mode === 'air') stepFlight(b, dt, tp);
    else if (b.mode === 'under') stepUnder(b, dt);
    else if (b.brain === 'hummer') stepHummer(b, dt, tp);
    else if (b.mode === 'perch') stepPerched(b, dt, tp);
    else if (b.mode === 'water') stepWater(b, dt, tp);
    else stepGround(b, dt, tp);
  }
  const NEUTRAL = neutralPose();
  function poseBird(b, dt, distance) {
    const p = b.pose, tp = b.tp;
    for (const k of POSE_KEYS) p[k] = damp(p[k], tp[k], SMOOTH_RATE[k] ?? 10, dt);
    if (tp.cling && b.act==='peck') {
      // Preserve the sharp end of a woodpecker's stroke at low frame rates.
      p.bodyPitch=tp.bodyPitch; p.headPitch=tp.headPitch;
    }
    if(b.sp.barkReach){
      const gripping=tp.cling && b.slot?.bark;
      if(!gripping)b.hitch=0;
      p.hitch=gripping?(b.hitch??0):damp(p.hitch??0,0,18,dt);
      p.blink=gripping&&b.act==='peck'?tp.blink??0:0;
      p.release=gripping&&b.act==='peck'?tp.release??0:0;
      if(p.blink || (gripping&&b.act==='peck' && b.actT>.21))p.headYaw=tp.headYaw;
    }
    // Hover and leg hiding switch cleanly rather than blending through odd poses.
    p.hover = tp.hover; p.hideLegs = tp.hideLegs;
    p.wingPhase = b.wingPhase; p.legPhase = b.legPhase;
    p.perch = b.mode === 'perch' && !b.slot?.bark ? 1 : 0;
    // The fruit spur runs forward under the toes, along the bird's axis.
    p.fruitPerch = b.home.valley==='fruit' && b.slot?.fruit && b.mode==='perch' ? 1 : 0;
    if(b.home.valley==='nectar'){
      if(tp.hover && reduced)p.wingPhase=.64;
      p.tailRoll=tp.hover?-.22:.174;
      if(b.path?.fromHeading!==undefined && tp.hover){
        p.bodyPitch=tp.bodyPitch;p.headPitch=tp.headPitch;
      }
      if(b.mode==='hover' && b.target?.lift){
        // Once lined up, let the measured tip follow the flower directly.
        p.bodyPitch=tp.bodyPitch;p.headPitch=tp.headPitch;
        p.headYaw=p.bodyRoll=p.crouch=0;
      }
    }else if(b.home.valley==='fruit'){
      p.morsel=b.act==='pluck'?tp.morsel:0;
      p.gape=b.act==='pluck'?tp.gape:0;
      if(b.act==='pluck' && b.actT>.06){
        p.bodyPitch=tp.bodyPitch;p.headPitch=tp.headPitch;p.headYaw=tp.headYaw;p.crouch=tp.crouch;
      }
    }
    if(b.sp.blurWings){
      // A brief upper-lid blink during an occasional rapid glance. Reuse
      // the chosen turn and the simulation clock. The bird's choice of
      // its next action must not change just because a camera was near.
      if(!reduced && b.mode==='perch' && b.actT>.14 &&
         Math.abs(tp.headYaw-p.headYaw)>.72 && now-(b.blinkAt??-2)>1.18)b.blinkAt=now;
      const age=now-(b.blinkAt??-2);
      p.blink=reduced||b.mode!=='perch'?0:
        smooth(clamp(age/.039,0,1))*(1-smooth(clamp((age-.044)/.064,0,1)));
    }
    p.tongue=0;
    if(b.mode==='hover' && b.target?.corolla && b.actT>0){
      alignProbe(p,tp,b.actT);
    }
    if(reduced && tp.hover && (b.path?.route || b.flowerStop))p.wingPhase=.919;
    if(b.sp.paramoForm==='antpitta'&&b.mode==='ground'&&(b.act==='walk'||b.act==='retreat')){
      p.bodyLift=tp.bodyLift;p.crouch=tp.crouch;p.legTuck=tp.legTuck;
    }
    if (b.sp.groundProbe) shorePose(b,p,groundY,reduced,distance);
    if(!reduced && b.aux.leaf && b.act==='peck'){
      const point=b.aux.leaf;
      world.valleyForest?.litterTouch?.set(point.x,point.z,b.aux.press,b.aux.recoil);
    }
    if (b.mode==='water') aquaticPose(b,p,reduced,distance);
    else if (b.sp.swimmer) { p.paddle=false; p.bob=0; }
    if(b.kind==='yellow-billed-pintail'){
      landingFeet(b,p);
      launchStroke(b,p,reduced);
    }
    // A bird balances about the planted feet. Keep that adjustment out
    // of the low-pass pose solver and out of the navigation coordinates.
    const bearing=boughs&&!reduced&&(b.mode==='perch'||b.mode==='air');
    const shedAge=b.aux.shedAt==null?-1:b.actT-b.aux.shedAt;
    const shaking=!reduced && b.mode==='perch' && shedAge>=0 && shedAge<.88;
    const floating=!reduced && b.mode==='water' && distance<75 && b.sp.swimmer;
    const pose=(bearing&&b.slot?.bearingArm)||shaking||floating?fieldPose(b,p):p;
    if(shaking)shedWater(pose,shedAge,b.sp.body[1]);
    if(floating)rideWater(b,pose,world,distance);
    const bend=bearing&&boughs.touch(b,pose);
    b.model.apply(pose);
    const g = b.model.group;
    g.position.set(b.x, b.y, b.z);
    if(bearing)carryBird(b,bend);
    g.rotation.set(0, -b.heading, 0);
    if(shaking && distance<14 && b.home.valley)world.valleyForest?.shedDrops?.(b,dt,shedAge);
  }

  /* -------------------------------------------------------------- habitats */
  function nearStream(x,z) {
    const streams=world.streams;
    if (!streams?.contains || streams.contains(x,z)) return false;
    for(const r of [2,5,8]) if(streams.contains(x-r,z) || streams.contains(x+r,z) ||
      streams.contains(x,z-r) || streams.contains(x,z+r)) return true;
    return false;
  }
  function surveyCell(ix, iz) {
    const rng = mulberry(cellSeed(ix, iz));
    const land = [], water = [], shore = [];
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) {
      const x = (ix + (i + .2 + .6 * rng()) / 5) * CELL, z = (iz + (j + .2 + .6 * rng()) / 5) * CELL;
      if (!inBounds(x, z, 90)) continue;
      if (isWater(x, z)) { if (isOpenWater(x, z, 5)) water.push({ x, z }); continue; }
      if (slope(x, z) > .45) continue;
      const cover = world.sampleCoverClass?.(x, z) ?? COVER.unclassified;
      if (!usableCover(cover)) continue;
      land.push({ x, z, cover });
      if (nearWater(x, z, 9)) shore.push({ x, z });
    }
    return { rng, land, water, shore };
  }
  function patches(survey) {
    const {land,water,shore}=survey;
    const grass=[],forest=[],polylepis=[],scrub=[],flowers=[],stream=[],cliff=[];
    for(const p of land) {
      const h=world.vegetation?.habitat?.(p.x,p.z);
      p.forest=p.cover===COVER.nativeForest || h?.forestBelt==='montane';
      p.scrub=p.cover===COVER.shrubAndHerb || h?.forestBelt==='margin';
      if (p.forest || p.scrub) forest.push(p);
      if (p.scrub || p.forest) scrub.push(p);
      if (!p.forest) grass.push(p);
      if (!h?.forestBelt && (p.forest || h?.canopy>.22)) polylepis.push(p);
      if (floweringCover(p.cover)) flowers.push(p);
      if (nearStream(p.x,p.z)) stream.push(p);
      if (!p.forest && (h?.exposure>.5 || h?.slope>17)) cliff.push(p);
    }
    return {grass,water,shore,stream,flowers,forest,polylepis,scrub,sky:land,cliff};
  }
  function atPoint(p) {
    const {x,z}=p;
    const elevation=(waterY(x,z)??groundY(x,z))+(world.baseElevation??0);
    return {...p,elevation,region:regionAt(x,z),lagoon:!!options.lagoonAt?.(x,z)};
  }
  // Use the same terrain probes when building and revisiting study sites.
  function studyPatches(ix,iz) {
    const result=patches(surveyCell(ix,iz)), lookup=new Map();
    for (const zone in result) result[zone]=result[zone].map(p=>{
      if (!lookup.has(p)) lookup.set(p,atPoint(p));
      return lookup.get(p);
    });
    return result;
  }
  function populateCell(cell) {
    const survey=surveyCell(cell.ix,cell.iz), {rng}=survey;
    const available=patches(survey);
    // Sample habitats first. Adding another entry to the book cannot
    // multiply the population. Keep each patch stable across visits.
    const offers=[
      ['water',.92,20],['stream',.78,6],['shore',.55,9],
      ['polylepis',.62,18],['forest',.61,17],['scrub',.42,13],
      ['grass',.68,15],['flowers',available.scrub.length?.46:.24,8],
      ['cliff',.11,36],['sky',.13,42],
    ];
    // Give one ordinary flock first use of its habitat in an atlas square.
    // Seasonal, dusk, terrain, disturbance and population limits still apply.
    const chosen=new Set(), local=atlasResidents.get(cell.key);
    if (local) {
      // Survey order always starts in the northwest corner, often beyond
      // the draw distance of a hummingbird. Prefer a patch within earshot,
      // leaving space between a walker at the marker and a resting flock.
      const x=(cell.ix+.5)*CELL, z=(cell.iz+.5)*CELL;
      const standOff=Math.max(15,SPECIES[local.id].flush*1.8);
      const gap=p=>Math.abs(Math.hypot(p.x-x,p.z-z)-standOff);
      for (const point of [...available[local.zone]].sort((a,b)=>gap(a)-gap(b))) {
        if (!fitsRange(local,atPoint(point),period)) continue;
        if (spawnGroup(local.id,point.x,point.z,{cell,rng,r:HOME_RADIUS[local.id]}).length) {
          chosen.add(local.id);
          if (software) return;
          break;
        }
      }
    }
    for(const [zone,chance,r] of offers) {
      if (local?.zone===zone && chosen.has(local.id)) continue;
      const points=available[zone];
      if (!points.length || rng()>chance) continue;
      const p=atPoint(points[Math.floor(rng()*points.length)]);
      const kind=selectResident(zone,p,period,rng,chosen);
      if (!kind || chosen.has(kind)) continue;
      const group=spawnGroup(kind,p.x,p.z,{cell,r,rng});
      if (group.length) chosen.add(kind);
      if (chosen.size>=(software?1:3)) break;
    }
  }
  function plantHabitat(x,z) {
    const h=world.vegetation?.habitat?.(x,z), cover=world.sampleCoverClass?.(x,z);
    return {
      elevation:groundY(x,z)+(world.baseElevation??0),
      forest:h?.forestBelt==='montane' || cover===COVER.nativeForest,
      scrub:h?.forestBelt==='margin' || cover===COVER.shrubAndHerb,
    };
  }
  function foragingCover(b,cell) {
    const {x,y,z}=b;
    if (!cell || world.onTrail?.(x,z) || world.plantCuts?.at(x,z) ||
        ![[-.4,0],[.4,0],[0,-.4],[0,.4]].every(([dx,dz])=>
          !isWater(x+dx,z+dz) && Math.abs(y-groundY(x+dx,z+dz))<.14)) return;
    const normal=new THREE.Vector3(groundY(x-.25,z)-groundY(x+.25,z),.5,
      groundY(x,z-.25)-groundY(x,z+.25)).normalize();
    const seed=cellSeed(Math.round(x*5),Math.round(z*5));
    const mesh=createForagingCover(seed,b.sp.zone??birdById.get(b.kind)?.zone);
    mesh.position.set(x,y,z);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),normal);
    mesh.rotateY((seed>>>0)*.619);
    mesh.scale.setScalar(clamp(b.sp.length/.17,.83,1.28));
    cell.props.push(mesh);
    group.add(mesh);
  }
  // The coarse crown and close foliage have different outlines. Grow a
  // continuous branch out from a real tip and reserve that tip for the bird.
  function branchPerch(b,base,cell) {
    const outward=headingTo(base.x-base.rootX,base.z-base.rootZ);
    const heading=outward+Math.PI/2,bark=!!b.sp.barkReach;
    const {mesh,perch}=createBough(cellSeed(Math.round(base.x),Math.round(base.z)),{
      length:b.sp.length,woodland:base.treeName,barkReach:b.sp.barkReach,barkMaps:world.barkMaps,
    });
    mesh.rotation.y=bark?-heading:-outward;
    mesh.position.set(base.x,base.y,base.z);
    group.add(mesh);cell.props.push(mesh);
    const point=mesh.localToWorld(perch.clone());
    return {...base,x:point.x,y:point.y,z:point.z,heading,bark,support:base};
  }
  // A shrub or bank stone belongs to the same cell as the flock. Never
  // add it to the global cache, which outlives the local render group.
  function habitatPerch(b,cell,rng) {
    const {x,z,home}=b, stream=b.sp.zone==='stream';
    if (!cell || !isLand(x,z) || world.onTrail?.(x,z) || world.plantCuts?.at(x,z)?.felled ||
        (stream && !nearStream(x,z))) return null;
    const seed=1+Math.floor(10000*rng());
    const {mesh,perch}=stream ? createStreamRock(seed) : createThicket(seed,plantHabitat(x,z));
    if (stream) {
      const toward=[[1,0],[-1,0],[0,1],[0,-1]].find(([dx,dz])=>
        [2,5,8].some(r=>world.streams.contains(x+dx*r,z+dz*r)));
      mesh.rotation.y=-headingTo(...toward);
    }
    mesh.position.set(x,groundY(x,z)-.018,z);
    group.add(mesh); cell.props.push(mesh);
    const pt=mesh.localToWorld(perch.clone());
    const id='perch:'+x+','+z;
    const slot={id,parent:id,kind:stream?'rock':'tree',rootX:x,rootZ:z,
      x:pt.x,y:pt.y,z:pt.z,height:pt.y-mesh.position.y,taken:null,
      treeName:stream?'stream boulder':mesh.name.split(' · ')[0],heading:-mesh.rotation.y};
    (home.perches??=[]).push(slot);
    return slot;
  }
  function makeShrubs(home, rng, cell, anchor) {
    home.shrubs = [];
    const nearby=world.perchesNear?.(home.x,home.z,home.r+14)??[];
    const trees=nearby.filter(p=>p.kind==='tree');
    const count = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < count * 3 && home.shrubs.length < count; i++) {
      const a = rng() * TAU, d = anchor && !i ? 0 : 1.5 + rng() * home.r;
      const x = home.x + Math.cos(a) * d, z = home.z + Math.sin(a) * d;
      if (!(anchor && !i) && (!isLand(x, z) || home.shrubs.some(s => Math.hypot(s.x - x, s.z - z) < 2.2))) continue;
      const y=groundY(x,z);
      // A low feeding twig needs clearance from the splayed roots and
      // lower branches of a large tree as well as from the trunk itself.
      if (!anchor && trees.some(p=>Math.hypot(x-p.x,z-p.z)<Math.min(2.8,.8+.14*p.height))) continue;
      if (!anchor && world.sampleBase) {
        // Leave space for the corollas and the approach to the perch, even
        // when a boulder projects past its contact with the hillside.
        if (y>world.sampleBase(x,z)+.15 || Math.max(groundY(x+.75,z),groundY(x-.75,z),
          groundY(x,z+.75),groundY(x,z-.75))>y+.68) continue;
      }
      const seed=Math.floor(rng()*1000)+1;
      const shrub = home.kind==='metaltail' || home.kind==='ecuadorian-hillstar' && !i
        ? createFloweringShrub(seed)
        : createNectarPlant(seed,{...plantHabitat(x,z),kind:home.kind,bill:SPECIES[home.kind].beak.length});
      shrub.mesh.position.set(x, y - .03, z);
      if (anchor) shrub.mesh.userData.placed=true;
      group.add(shrub.mesh);
      shrub.mesh.updateMatrixWorld(true);
      const toWorld = v => v.clone().applyMatrix4(shrub.mesh.matrixWorld);
      home.shrubs.push({ x, z, mesh: shrub.mesh, size:shrub.mesh.scale.y, perch: toWorld(shrub.perch), flowers: shrub.flowers.map(toWorld),
        axes: shrub.axes?.map(v => v.clone().transformDirection(shrub.mesh.matrixWorld)) });
      cell?.props.push(shrub.mesh);
    }
    // Flowering Puya nearby become feeding sources; Polylepis crowns, lookouts.
    for (const p of nearby) {
      if (p.kind !== 'puya') continue;
      const v = q => new THREE.Vector3(q.x, q.y, q.z);
      home.shrubs.push({ x: p.x, z: p.z, mesh: null, puya: true, perch: v(p.top), flowers: p.flowers.map(v) });
    }
    return home.shrubs.length > 0;
  }
  function spawnGroup(kind, x, z, opts = {}) {
    const sp = SPECIES[kind], rng = opts.rng ?? Math.random;
    const home = { x, z, r: opts.r ?? 20, water: opts.water, kind };
    if (BRAIN[kind] === 'water' || kind === 'gull') home.water ??= waterY(x, z);
    if (birds.size >= MAX_BIRDS || !sp || (BRAIN[kind]==='water' && !Number.isFinite(home.water))) return [];
    if (sp.brain === 'hummer' || kind==='metaltail') {
      if (!makeShrubs(home, rng, opts.cell, opts.spots)) return [];
    }
    const [low, high] = sp.social;
    const count = opts.spots?.length ?? Math.min(software ? 2 : high,low + Math.floor(rng() * (high - low + 1)));
    const flock = [];
    for (let i = 0; i < count; i++) {
      const wet = BRAIN[kind] === 'water' || kind === 'gull';
      const clear = (px,pz) => {
        if (wet ? !isOpenWater(px,pz,2) || Math.abs(waterY(px,pz)-home.water)>.2 ||
          (world.shoreHabitat?.densityAt(px,pz)??0)>.55 : !isLand(px,pz)) return false;
        if (sp.zone==='shore' && !nearWater(px,pz,10)) return false;
        if (sp.zone==='stream' && !nearStream(px,pz)) return false;
        for (const m of birds) {
          if (m.mode!=='air' && Math.hypot(px-m.x,pz-m.z)<Math.max(.65,sp.length*2,m.sp.length*2)) return false;
        }
        return !neighbours.some(m=>Math.hypot(px-m.x,pz-m.z)<m.profile.spacing);
      };
      const spot = opts.spots?.[i] ?? pointNear(x,z,wet ? Math.min(home.r,8) : kind === 'finch' ? 3 : 6,clear,18,0,rng);
      if (!spot) continue;
      const variant = sp.variants?.length === 2 ? (rng() < .45 ? 1 : 0) : sp.variants?.length ? Math.floor(rng() * sp.variants.length) : 0;
      const b = addBird(kind, spot.x, spot.z, home, flock, variant);
      if (!b) break;
      if (sp.brain==='aerial' || sp.brain==='raptor') {
        const perch=sp.brain==='raptor' && rng()<.42 && pickSlot(b,b,33,{awayFromObserver:false});
        if (perch) settleOn(b,perch);
        else startCircuit(b,true);
      } else if (sp.brain==='percher' || sp.zone==='stream') {
        const range=sp.zone==='stream' ? 4 : sp.zone==='scrub' ? 7 : 35;
        // Shrub specialists should rest on an actual twig at bush height,
        // even when a taller landscape tree also falls within reach.
        let perch=sp.zone==='scrub' && !opts.spots ? habitatPerch(b,opts.cell,rng) : null;
        if (!perch) {
          perch=pickSlot(b,b,range,{awayFromObserver:false,exposed:opts.study && !i});
          if (perch?.kind==='tree' && opts.cell && !opts.spots) perch=branchPerch(b,perch,opts.cell);
        }
        if (!perch && !opts.spots && (sp.zone==='stream' ||
            (sp.zone==='forest' && sp.length<.25))) perch=habitatPerch(b,opts.cell,rng);
        if (perch) settleOn(b,perch);
        else if (!opts.spots && (sp.zone==='forest' || sp.zone==='polylepis')) {
          removeBird(b);continue;
        }
      }
      if (b.mode==='ground' && opts.cell && !opts.spots && !i) foragingCover(b,opts.cell);
      opts.cell?.birds.push(b);
      if (!opts.spots && !opts.study && kind === 'gull' && i === 0 && rng() < .6) b.think = 0, startPatrol(b);
    }
    return flock;
  }
  // Staged flocks use the same birds, animation, perches and reactions as
  // residents, but own their props and do not vanish with a habitat cell.
  function stage(kind, spots) {
    if (!spots.length || !SPECIES[kind] || spots.length > MAX_BIRDS) return {error:'Choose a bird and a group size.'};
    if (birds.size + spots.length > MAX_BIRDS) makeRoom(spots[0]);
    const batch = { kind, spots, props:[], birds:[] };
    const rng = mulberry(cellSeed(Math.round(spots[0].x),Math.round(spots[0].z)));
    const flock = spawnGroup(kind,spots[0].x,spots[0].z,{cell:batch,spots,r:HOME_RADIUS[kind],rng});
    if (flock.length !== spots.length) {
      for (const bird of [...flock]) removeBird(bird);
      for (const mesh of batch.props) mesh.removeFromParent();
      return {error:'No room for this flock. Try a smaller group or another habitat.'};
    }
    for (const b of flock) { b.source = 'lab'; b.batch = batch; }
    staged.add(batch);
    return {animals:flock};
  }
  function removeStaged(b) {
    const batch = b?.batch;
    if (!staged.has(batch) || !birds.has(b)) return;
    const index = batch.birds.indexOf(b);
    batch.birds.splice(index,1);
    batch.spots.splice(index,1);
    removeBird(b);
    if (!batch.birds.length) {
      for (const mesh of batch.props) mesh.removeFromParent();
      staged.delete(batch);
    }
  }
  function clearStaged(reset=false) {
    const specs = [...staged].map(batch=>({kind:batch.kind,spots:[...batch.spots]}));
    for (const batch of staged) for (const b of [...batch.birds]) removeStaged(b);
    if (reset) for (const {kind,spots} of specs) {
      const r = stage(kind,spots);
      if (r.error) return r;
    }
  }

  function manageCells() {
    illincocha?.update(focus,pinned,period.dusk,period.dark);
    llaviucu?.update(focus,pinned,period);
    // Survey the nearest unvisited cells first; a few per tick right after a
    // jump, then one at a time so frame times stay even.
    const cx = Math.floor(focus.x / CELL), cz = Math.floor(focus.z / CELL), reach = Math.ceil(SPAWN_RADIUS / CELL);
    const pending = [];
    for (let iz = cz - reach; iz <= cz + reach; iz++) for (let ix = cx - reach; ix <= cx + reach; ix++) {
      if (cells.has(`${ix},${iz}`)) continue;
      const d = Math.hypot((ix + .5) * CELL - focus.x, (iz + .5) * CELL - focus.z);
      if (d <= SPAWN_RADIUS) pending.push({ ix, iz, d });
    }
    pending.sort((a, b) => a.d - b.d);
    let budget = pending[0]?.d < CELL * 1.5 ? 3 : 1;
    for (const { ix, iz } of pending) {
      if (budget-- <= 0 || birds.size >= MAX_BIRDS - 4) break;
      const cell = { ix, iz, key: `${ix},${iz}`, birds: [], props: [] };
      cells.set(cell.key, cell);
      populateCell(cell);
    }
    for (const cell of cells.values()) {
      const mx = (cell.ix + .5) * CELL, mz = (cell.iz + .5) * CELL;
      if (Math.hypot(mx - focus.x, mz - focus.z) < DESPAWN_RADIUS || (pinned && cell.birds.includes(pinned))) continue;
      for (const b of [...cell.birds]) removeBird(b);
      for (const prop of cell.props) prop.removeFromParent();
      cells.delete(cell.key);
    }
  }

  /* ---------------------------------------------------------------- condors */
  let thermals=[];
  function thermalNear(x, z, min, max) {
    const nearby=thermals.filter(c=>{
      const d=Math.hypot(c.x-x,c.z-z);
      return d>=min && d<=max;
    });
    if(nearby.length){
      const c=nearby[Math.floor(Math.random()*nearby.length)];
      return {x:c.x,z:c.z,h:c.y,source:c};
    }
    // Rising air over sunlit ridges: pick the highest of a few candidates.
    let best = null;
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * TAU, d = rand(min, max), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (!inBounds(px, pz, 400)) continue;
      const h = groundY(px, pz);
      if (!best || h > best.h) best = { x: px, z: pz, h };
    }
    return best ?? { x, z, h: groundY(x, z) };
  }
  function addSoarer() {
    const model = createCondor();
    model.group.name = 'Wild Andean condor';
    group.add(model.group);
    const s = { model, kind: 'condor', isSoarer: true, mode: 'soar', heading: 0, bank: 0, pitch: 0, flap: 0, t: 0, x: 0, y: 0, z: 0 };
    placeSoarer(s, 1300, 2600);
    soarers.push(s);
  }
  function placeSoarer(s, min, max) {
    const th = thermalNear(observer.x, observer.z, min, max);
    s.source=th.source;
    s.cx = th.x; s.cz = th.z; s.radius = rand(70, 140); s.dir = Math.random() < .5 ? -1 : 1; s.angle = Math.random() * TAU;
    s.y = th.h + rand(130, 260); s.ceiling = th.h + rand(380, 620); s.t = 0; s.mode = 'soar'; s.dur = rand(45, 110);
    s.x = s.cx + Math.cos(s.angle) * s.radius; s.z = s.cz + Math.sin(s.angle) * s.radius;
  }
  function stepSoarer(s, dt, elapsed, formation) {
    // Join from the side once, then fly independently. The bird is free
    // to leave the view, and never snaps onto a banking or rolling player.
    const p=formation;
    const distance=Math.hypot(s.x-observer.x,s.z-observer.z);
    const air=world.livingSky;
    const canJoin=p && !p.flight?.roll && p.y-groundY(p.x,p.z)>36 &&
      p.actualSpeed<49 && (air?.convection??1)>.3 && !pinned;
    if(canJoin && !s.escorting && !s.joined && thermals.length){
      const target=nextThermal(thermals,p,air);
      const x=p.x+Math.sin(p.heading)*12+Math.cos(p.heading)*6;
      const z=p.z-Math.cos(p.heading)*12+Math.sin(p.heading)*6;
      if(target && inBounds(x,z,14) && groundY(x,z)<p.y-16){
        if(distance>210){
          Object.assign(s,{x,z,y:p.y+1,heading:p.heading,bank:0,pitch:0});
        }
        s.dir=1;
        s.t=0;
        s.source=target.source;
        s.escorting=s.joined=true;
      }
    }
    if(s.escorting && observer.flying && (air?.convection??1)>.27 && s.t<75 &&
       distance<1100 && s.y<s.source.top-24){
      const load=scoutStep(s,s.source,air,dt,groundY);
      const g=s.model.group;
      g.position.set(s.x,s.y,s.z);
      g.rotation.set(s.pitch,-s.heading,s.bank,'YXZ');
      s.model.update(dt,elapsed,{phase:s.mode,cruising:true,bank:s.bank,pitch:s.pitch,
        air:load,reducedMotion:reduced});
      return;
    }
    if(s.escorting){
      s.escorting=false;
      s.mode='glide';
      const next=thermalNear(s.x,s.z,500,2200);
      s.tx=next.x; s.tz=next.z; s.nextH=next.h; s.source=next.source; s.t=0;
    }
    if(!observer.flying || distance>1700)s.joined=false;
    s.t += dt;
    const far = Math.hypot(s.x - observer.x, s.z - observer.z);
    if (far > 4200) placeSoarer(s, 1600, 3000);
    let turn = 0;
    if (s.mode === 'soar') {
      // Circle in the thermal, climbing slowly, with a lazy wobble in radius.
      const speed = 12, r = s.radius * (1 + .12 * Math.sin(s.t * .21));
      s.angle += s.dir * speed / r * dt;
      const section=thermalSection(s.source,s.y,air);
      const nx = (section?.x??s.cx) + Math.cos(s.angle) * r, nz = (section?.z??s.cz) + Math.sin(s.angle) * r;
      const h = headingTo(nx - s.x, nz - s.z);
      turn = wrap(h - s.heading) / Math.max(dt, 1e-3);
      s.heading = h; s.x = nx; s.z = nz;
      const rising=air?.convection??1;
      const lift=section ? thermalLift(section,s)*rising-1.3 : .85*rising;
      s.y = Math.max(groundY(s.x,s.z)+20,Math.min(s.ceiling, s.y + dt*lift));
      s.pitch = damp(s.pitch, .04, 2, dt);
      if (s.t > s.dur || s.y>=s.ceiling || (section && lift<0 && s.t>9)) {
        const next = thermalNear(s.x, s.z, 500, 2250);
        s.mode = 'glide'; s.tx = next.x; s.tz = next.z; s.nextH = next.h; s.source=next.source; s.t = 0;
      }
    } else {
      // Long, straight glide between thermals, trading height for distance.
      const want = headingTo(s.tx - s.x, s.tz - s.z), before = s.heading;
      s.heading = dampAngle(s.heading, want, .4, dt);
      turn = wrap(s.heading - before) / Math.max(dt, 1e-3);
      s.x += Math.sin(s.heading) * 17 * dt; s.z -= Math.cos(s.heading) * 17 * dt;
      s.y = Math.max(groundY(s.x, s.z) + 60, s.y - dt * 1.1);
      s.pitch = damp(s.pitch, -.08, 2, dt);
      if (Math.hypot(s.tx - s.x, s.tz - s.z) < 120) {
        s.mode = 'soar'; s.cx = s.tx; s.cz = s.tz; s.radius = rand(70, 140); s.t = 0; s.dur = rand(45, 110);
        s.angle = Math.atan2(s.z - s.cz, s.x - s.cx); s.ceiling = s.nextH + rand(380, 620); s.dir = Math.random() < .5 ? -1 : 1;
        s.flap = 1.6; // A few beats to settle into the new column of air.
      }
    }
    s.flap = Math.max(0, s.flap - dt);
    s.bank = damp(s.bank, clamp(-turn * 2.2, -.45, .45), 1.5, dt);
    const g = s.model.group;
    g.position.set(s.x, s.y, s.z);
    g.rotation.set(s.pitch, -s.heading, s.bank, 'YXZ');
    s.model.update(dt, elapsed, { phase:s.mode, cruising: false, flap: s.flap > 0, bank: s.bank, pitch: s.pitch, reducedMotion: reduced });
  }

  /* ------------------------------------------------------------------ public */
  // One of each material, so the renderer can compile bird shaders while the
  // world is loading instead of hitching when the first bird appears.
  let warm = null;
  function prewarm() {
    if (warm) return;
    warm = new THREE.Group();
    warm.name = 'Wildlife shader warm-up';
    warm.add(createBird('cinclodes').group, createBird('metaltail').group, createFloweringShrub(1).mesh);
    wakes?.prewarm();
    group.add(warm);
  }
  function releaseFloor(){
    world.valleyForest?.litterTouch?.set(0,0,0,0);
    if(world.forager)world.forager.uForager.value.z=0;
  }
  function update(dt, elapsed, ctx) {
    if (warm) { warm.removeFromParent(); warm = null; }
    // Motion uses a clamped step; the observer's velocity uses the true frame
    // time so a slow frame is not mistaken for a sudden charge.
    const frameDt = Math.max(Number(ctx.frameDt ?? dt) || 0, 0);
    dt = clamp(Number(dt) || 0, 0, .1) * timeScale;
    now += dt;
    reduced = !!ctx.reducedMotion;
    neighbours = ctx.animals ?? [];
    group.visible = enabled;
    releaseFloor();
    if (!enabled) return;
    const o = ctx.observer;
    if (observer.ready && frameDt > 0) {
      observer.vx = damp(observer.vx, (o.x - observer.x) / frameDt, 6, frameDt);
      observer.vz = damp(observer.vz, (o.z - observer.z) / frameDt, 6, frameDt);
      observer.speed = Math.hypot(observer.vx, observer.vz);
    }
    // Large jumps (a new place, a reset) are not approaches.
    if (Math.hypot(o.x - observer.x, o.z - observer.z) > 60) { observer.vx = observer.vz = observer.speed = 0; }
    observer.x = o.x; observer.y = o.y; observer.z = o.z; observer.flying = !!ctx.flying; observer.ready = true;
    if (pinned && !alive(pinned)) pinned = null;
    // Habitat cells follow a watched bird; reactions still follow the observer.
    const centre = ctx.focus ?? (pinned ? pinned : o);
    focus.x = centre.x; focus.z = centre.z;
    const hour=world.livingSky?.hour;
    const dusk=ctx.atmosphere==='golden' || (ctx.atmosphere==='living' && (hour>=17.5 || hour<6.7));
    period.dark=ctx.atmosphere==='living' && (hour>=18.45 || hour<5.7);
    if (dusk!==period.dusk) {
      period.dusk=dusk;
      for(const cell of cells.values()) if (!pinned || !cell.birds.includes(pinned)) {
        for(const b of [...cell.birds]) removeBird(b);
        for(const prop of cell.props) prop.removeFromParent();
        cells.delete(cell.key);
      }
      spawnClock=0;
    }
    spawnClock -= dt;
    if (autoPopulate && spawnClock <= 0) { spawnClock = .35; manageCells(); }
    thermals=ctx.thermals??[];
    if (withCondors && soarers.length < (software?1:2) && world.width > 3000) addSoarer();
    const cam = ctx.camera?.position ?? observer;
    if(autoPopulate || trailOnly)for(const site of sites.values()){
      site.update(dt,ctx.camera??{position:observer,fov:60},ctx.height??800,reduced,pinned,calm?null:observer);
      for(const b of site.residents)if(b.visible && b.model.group.position.distanceTo(cam)<17)noteSighting(b);
    }
    const revision=(world.plantCuts?.revision??0)+(world.rockSmash?.revision??0);
    if(perchRevision!==revision){
      perchRevision=revision;
      for (const key of perchCache.keys()) forgetPerches(key);
    }
    boughs?.begin(elapsed,reduced,cam);
    let nearestForager=18;
    for (const b of birds) {
      updatePerches(b);
      if(b.firstBloom && b===pinned)b.firstBloom.eye=cam;
      if (dt > 0) stepBird(b, dt);
      const d = Math.hypot(b.x - cam.x, b.y - cam.y, b.z - cam.z);
      b.visible = b.mode !== 'under' && d < b.sp.visible;
      b.model.group.visible = b.visible;
      if (b.visible){
        // The painted lid is only a few pixels across on a flying bird.
        // Switch once, below resolving size, then keep the same head on
        // the way out until its projected radius drops below 16 pixels.
        if(b.model.portrait&&!software&&ctx.camera?.isPerspectiveCamera){
          const radius=.5*(ctx.height??800)*ctx.camera.projectionMatrix.elements[5]*b.sp.head.r;
          const detail=radius>d*(b.faceDetail?16:24);
          if(detail!==!!b.faceDetail)b.faceDetail=b.model.portrait(detail);
        }
        poseBird(b, dt, d);
        if(world.forager&&d<nearestForager&&b.mode==='ground'&&b.sp.paramoForm==='antpitta'){
          // Any of the four solitary species can occupy this small patch.
          // The same contact light reaches the terrain and its loose leaves.
          const {uForager,uForagerPose}=world.forager;
          const lift=clamp(b.pose.bodyLift/(b.sp.length*.17),0,1);
          uForager.value.set(b.x,b.z,b.sp.length,smooth(clamp((18-d)/5,0,1)));
          uForagerPose.value.set(Math.sin(b.heading),-Math.cos(b.heading),lift,b.pose.crouch);
          nearestForager=d;
        }
      }
      if (b.visible && d < b.sp.visible * .45) noteSighting(b);
    }
    boughs?.finish(llaviucu?.fruitRoute);
    for (const s of soarers) {
      if (dt > 0) stepSoarer(s, dt, now, ctx.formation && s===soarers[0] ? o : null);
      s.model.group.visible = Math.hypot(s.x - cam.x, s.y - cam.y, s.z - cam.z) < 5000;
    }
    if(!software)observeShrubs(group,ctx.camera,world.livingSky?.wetness??(ctx.atmosphere==='mist'?.54:0));
    wakes?.update(birds,cam,dt,reduced,pinned);
  }
  function noteSighting(b) {
    if (sightings.has(b.kind)) return;
    sightings.set(b.kind, now);
    options.onSighting?.(cardFor(b), b);
  }
  function nearest(maxDistance = 60, cam = observer, matches) {
    let best = null, bestD = maxDistance;
    for (const b of fieldBirds()) {
      if (!b.visible) continue;
      const d = Math.hypot(b.x - cam.x, b.y - cam.y, b.z - cam.z);
      if (d < Math.min(bestD, b.sp.visible * .5) && (!matches || matches(b))) { best = b; bestD = d; }
    }
    return best && { species: cardFor(best), activity: activityLabel(best), distance: bestD, bird: best };
  }
  function activityLabel(b) {
    if(b.calling)return 'calling';
    if(b.kind===guanCard.id)return b.label;
    if(b.kind===jayCard.id)return {look:'watching from an Arrayán',notice:'looking toward the trail',push:'crouching to hop',hop:'hopping along the branch',settle:'balancing on the branch'}[b.act];
    if(b.act==='shelter')return b.mode==='perch'?'sheltering on a perch':'crouching in the rain';
    if(b.act==='glean')return 'probing beneath a Gynoxys leaf';
    if(b.home?.valley){
      const label=valleyActivity(b);
      if(label)return label;
    }
    if(b.slot?.feature==='lookout' && b.mode==='perch' && b.act==='look')return 'scanning the slope from a high branch';
    if(b.slot?.treeName==='Scrub' && b.mode==='perch')return b.act==='sing'?'singing in low scrub':'perched in low scrub';
    if(b.mode==='hover' && b.target?.leaf)return 'hovering and probing beneath a Gynoxys leaf';
    if (b.mode === 'perch' && b.slot) {
      if (b.slot.bark) return b.act==='peck'?'probing bark':'clinging to a tree';
      const on = b.slot.treeName==='Polylepis' && b.y+(world.baseElevation??0)<3000 ?
        'woodland tree' : b.slot.treeName ?? PERCH_NAMES[b.slot.kind] ?? 'perch';
      return { sing: `singing from a ${on}`, preen: `preening on a ${on}`, watch: `watching you from a ${on}` }[b.act] ?? `perched on a ${on}`;
    }
    if (b.mode === 'air') return ACTIVITY_LABELS[b.act === 'fly' && b.fleeing ? 'flee' : b.act] ?? 'flying';
    return ACTIVITY_LABELS[b.act] ?? b.act;
  }
  function setEnabled(value) {
    enabled = !!value;
    group.visible = enabled;
    if (!enabled) {
      boughs?.clear();wakes?.clear();
      releaseFloor();
      for(const site of sites.values())site.clear();
      observer.ready=false;pinned=null;
    }
  }
  function clear() {
    illincocha?.clear();
    llaviucu?.clear();
    releaseFloor();
    boughs?.clear();
    clearStaged();
    for(const site of sites.values())site.clear();
    slots.clear(); perchCache.clear();
    for (const b of [...birds]) removeBird(b);
    for (const cell of cells.values()) for (const prop of cell.props) prop.removeFromParent();
    cells.clear();
    wakes?.clear();
  }
  function diagnostics() {
    const bySpecies = {};
    const all=[...fieldBirds()];
    for (const b of all) bySpecies[b.kind] = (bySpecies[b.kind] ?? 0) + 1;
    return {
      enabled, clock: Math.round(now * 10) / 10, observer: { speed: Math.round(observer.speed * 100) / 100, flying: observer.flying }, birds: all.length, visible: all.filter(b => b.visible).length, cells: cells.size,
      condors: soarers.map(s => ({ mode:s.mode, scouting:!!s.escorting, bank:s.bank, distance: Math.round(Math.hypot(s.x - observer.x, s.z - observer.z)), height: Math.round(s.y - groundY(s.x, s.z)) })),
      illincocha:illincocha?.diagnostics()??[],
      llaviucu:llaviucu?.diagnostics()??[],
      bySpecies, seen: [...sightings.keys()],
      perched: [...birds].filter(b => b.mode === 'perch' && b.slot).map(b => `${b.kind} on ${b.slot.kind}`),
      guan:guan.residents.map(({x,y,z,act,detail,index,task})=>({x,y,z,act,detail,index,task,berries:guan.remaining()})),
      jays:jays.residents.map(({x,y,z,act,detail,index})=>({x,y,z,act,detail,index})),
      nearby: all.map(b => ({ kind: b.kind, mode: b.mode, act: b.act, label: activityLabel(b), t: Math.round(b.actT * 10) / 10, bearing: Math.round((headingTo(b.x - observer.x, b.z - observer.z) * 180 / Math.PI + 360) % 360), distance: Math.round(Math.hypot(b.x - observer.x, b.z - observer.z) * 10) / 10, fear: Math.round(b.fear * 10) / 10 }))
        .sort((a, c) => a.distance - c.distance).slice(0, 12),
    };
  }
  function dispose() {
    clear();
    disposeShrubLens();
    disposeNectarPlants();
    disposeThickets();
    disposeStreamRockAssets();
    disposeBoughAssets();
    for(const site of sites.values())site.dispose();
    for (const s of soarers) s.model.dispose();
    wakes?.dispose();
    group.removeFromParent();
  }
  /* -------------------------------------------------------- observation aids */
  const HOME_RADIUS = { teal: 30, grebe: 22, gull: 70, cinclodes: 14, finch: 16, lapwing: 22, caracara: 28, metaltail: 9 };
  const alive = t => !!t && (t.isSoarer ? soarers.includes(t) : birds.has(t) || !!sites.get(t.kind)?.residents.includes(t));
  const nearestOf = (list, p) => list.reduce((best, t) => {
    const d = Math.hypot(t.x - p.x, t.z - p.z);
    return d < best.d ? { t, d } : best;
  }, { t: null, d: Infinity }).t;
  function habitatFor(kind, s) {
    const take = list => list[Math.floor(Math.random() * list.length)];
    if (SPECIES[kind]?.guide) {
      const entry=birdById.get(kind);
      const candidates=patches(s)[entry.zone].filter(p=>fitsRange(entry,atPoint(p),period));
      return candidates.length ? take(candidates) : null;
    }
    if (kind === 'teal' || kind === 'grebe') return s.water.length ? take(s.water) : null;
    if (kind === 'gull') return s.water.length >= 7 ? take(s.water) : null;
    if (kind === 'cinclodes') return s.shore.length ? take(s.shore) : null;
    if (kind === 'metaltail') {
      const shrubby = s.land.filter(p => floweringCover(p.cover));
      return shrubby.length >= 3 ? take(shrubby) : null;
    }
    const open = s.land.filter(p => p.cover !== COVER.nativeForest);
    return open.length >= 6 ? take(open) : null;
  }
  function makeRoom(near) {
    // Drop the farthest resident cells so a requested species always fits.
    const far = [...cells.values()].map(cell => ({ cell, d: Math.hypot((cell.ix + .5) * CELL - near.x, (cell.iz + .5) * CELL - near.z) })).sort((a, b) => b.d - a.d);
    for (const { cell } of far) {
      if (birds.size < MAX_BIRDS - 10) break;
      if (pinned && cell.birds.includes(pinned)) continue;
      for (const b of [...cell.birds]) removeBird(b);
      for (const prop of cell.props) prop.removeFromParent();
      cells.delete(cell.key);
    }
  }
  // The nearest bird of a species, or a new group settled in the closest
  // suitable habitat within about two kilometres.
  function find(kind, near = observer) {
    if (!birdById.has(kind)) return null;
    if (kind === 'condor') return nearestOf(soarers, near);
    if (sites.has(kind)) return nearestOf(sites.get(kind).residents,near);
    const existing = nearestOf([...birds].filter(b => b.kind === kind), near);
    if (existing && Math.hypot(existing.x - near.x, existing.z - near.z) < 900) return existing;
    const cx = Math.floor(near.x / CELL), cz = Math.floor(near.z / CELL), list = [];
    for (let iz = cz - 14; iz <= cz + 14; iz++) for (let ix = cx - 14; ix <= cx + 14; ix++) {
      list.push({ ix, iz, d: Math.hypot((ix + .5) * CELL - near.x, (iz + .5) * CELL - near.z) });
    }
    list.sort((a, b) => a.d - b.d);
    for (const { ix, iz } of list) {
      const spot = habitatFor(kind, surveyCell(ix, iz));
      if (!spot) continue;
      makeRoom(spot);
      const key = `${ix},${iz}`;
      let cell = cells.get(key);
      if (!cell) { cell = { ix, iz, key, birds: [], props: [] }; cells.set(key, cell); }
      const flock = spawnGroup(kind, spot.x, spot.z, { cell, r: HOME_RADIUS[kind] });
      if (flock.length) return flock[0];
    }
    return existing;
  }
  // A notebook visit creates a temporary encounter. The photo stores where
  // it came from. The pilot, staged animals and their saved positions stay put.
  function prepareStudy(kind,plantId) {
    const entry=birdById.get(kind);
    if (!entry || !enabled) return;
    if (sites.has(kind)) {
      const site=sites.get(kind), tree=world.jayTree;
      const position=kind===jayCard.id ?
        tree && new THREE.Vector3(tree.x,groundY(tree.x,tree.z)+4,tree.z) :
        world.guanSite?.forks[0].rest;
      if (!position) return;
      site.update(0,{position,fov:56},800,reduced,null,null);
      const target=site.residents[0];
      if (target) return {target};
      return;
    }
    if (kind==='condor') {
      if (!soarers.length) addSoarer();
      const target=nearestOf(soarers,observer);
      return {target,remove(){
        if (!withCondors && soarers.includes(target)) {
          soarers.splice(soarers.indexOf(target),1);
          target.model.group.removeFromParent(); target.model.dispose();
        }
      }};
    }
    const month=entry.months && !entry.months.includes(period.month) ? entry.months[0] : period.month;
    const season={dusk:entry.nocturnal || period.dusk,month};
    // Probe the live world again. The generated cells are starting points,
    // not permission to put a waterbird on a dry slope or into a felled tree.
    for (const [ix,iz] of studySites[entry.number]??[]) {
      const patches=studyPatches(ix,iz)[entry.zone];
      const rng=mulberry(cellSeed(ix,iz)^entry.number);
      for (const point of patches) {
        if (!fitsRange(entry,point,season)) continue;
        if (plantId && entry.zone==='scrub' && thicketPlantId(point)!==plantId) continue;
        makeRoom(point);
        const cell={birds:[],props:[]};
        const flock=spawnGroup(kind,point.x,point.z,{cell,rng,r:HOME_RADIUS[kind],study:true});
        const remove=()=>{
          for (const b of cell.birds) if (birds.has(b)) removeBird(b);
          for (const mesh of cell.props) mesh.removeFromParent();
        };
        // A shrub clue needs the requested mesh, even when a flock
        // settled a few metres away from the original habitat sample.
        const plant=plantId && cell.props.find(mesh=>mesh.userData.plantId===plantId);
        if (!flock.length || (plantId && !plant)) { remove();continue; }
        for (const b of flock) b.source='study';
        // At the notebook's slower pace it can otherwise take minutes
        // to see a bird visit the actual plant selected for this watch.
        const target=flock[0];
        if(plant && target.sp.probe && target.mode==='perch'){
          const shrub=target.home.shrubs?.find(s=>s.mesh===plant && s.axes);
          if(shrub){
            target.firstBloom={shrub};
            target.dur=Math.min(target.dur,1.2);
          }
        }
        return {target,plant,month,remove};
      }
    }
  }
  function describe(t) {
    if (!t) return null;
    if (t.isSoarer) return { species: condorCard, activity: ACTIVITY_LABELS[t.mode] };
    return { species: cardFor(t), activity: activityLabel(t), action:t.calling?'call':undefined };
  }
  // Where a watcher can stand without being noticed, and how far the camera sits.
  function viewing(t) {
    if (t.kind===guanCard.id)return {standOff:6,camera:.913,frameWidth:.956,yaw:-1.44,pitch:.145,height:t.model.restBodyY};
    if (t.kind === jayCard.id) {
      const lower = t === t.flock[0];
      return { standOff: 4, camera: .69, yaw: lower ? 1.82 : -2.07, pitch: lower ? .115 : .21, height: t.model.restBodyY };
    }
    if (t.isSoarer) return { standOff: 0, camera: 13, height: 0 };
    const sp = t.sp;
    return { standOff: calm ? Math.max(5, sp.flush * .8) : sp.flush * 2.4 + 2,
      camera:clamp(Math.max(sp.length*4.6,sp.halfSpan*3.2),.7,4.5),
      // On the crimson woodpecker's journal snag the usual side of the
      // branch faces into a curtain of leaves. Look across the opening.
      yaw:t.slot?.bark ? (t.source==='study' && sp.guide===64 ? -1.52 : 1.02)
        : t.brain==='hummer' ? 1.9 : 1.35, height:t.model.restBodyY };
  }
  function* visibleBirds() {
    if (!enabled) return;
    for (const bird of fieldBirds()) if (bird.model.group.visible && bird.mode !== 'under') yield bird;
    for (const condor of soarers) if (condor.model.group.visible) yield condor;
  }
  function targets(near = observer) {
    if (!enabled) return [];
    return [...fieldBirds()].filter(b => b.mode !== 'under').concat(soarers)
      .map(t => ({ t, d: Math.hypot(t.x - near.x, t.z - near.z) })).filter(e => e.d < 3500 || e.t.source === 'lab' || e.t === pinned).sort((a, b) => a.d - b.d).map(e => e.t);
  }
  const B = (id, label) => ({ id, label });
  function behaviours(t) {
    if (!alive(t)) return [];
    if(sites.has(t.kind)){
      const actions=t.kind===guanCard.id ? guan.actions(t) :
        jays.residents.some(b=>b.hop!==null)?[]:[B('hop','Hop along branch')];
      if(canVocalize(t) && options.canCall?.(t.kind))actions.push(B('call','Call'));
      return actions;
    }
    if (t.isSoarer) return [B('glide', 'Glide on'), B('soar', 'Circle here'), B('flap', 'Flap')];
    if (t.mode === 'under') return [B('surface','Surface')];
    if (t.aux?.slide) return [];
    if (t.mode==='perch' && t.slot?.bark) return [B('peck','Probe bark'),B('look','Look around'),B('flush','Take flight')];
    if (t.mode === 'air') return t.kind === 'gull' && t.act === 'patrol' ? [B('land', 'Land on the water')] : [];
    switch (t.brain) {
      case 'raptor':
      case 'percher':
      case 'ground':
        if (t.mode === 'perch') return [B('look', 'Look around'), B('preen', 'Preen'), ...(t.kind === 'cinclodes' || t.kind === 'finch' || t.brain==='percher' ? [B('sing', 'Sing')] : []), B('down', 'Fly down'), B('flush', 'Take flight')];
        return [...(PERCH_REACH[t.kind] && pickSlot(t, t, PERCH_REACH[t.kind], { awayFromObserver: false }) ? [B('perch', 'Fly to a perch')] : []), B('forage', 'Forage'), B('peck', 'Feed'), B('preen', 'Preen'), B('look', 'Look around'), ...(t.kind === 'lapwing' ? [B('mob', 'Circle you')] : []), B('flush', 'Take flight')];
      case 'water': return t.sp.dives ? [B('swim', 'Swim'), B('dive', 'Dive'), B('preen', 'Preen'), B('rest', 'Rest')] : [B('swim', 'Swim'), B('dabble', 'Upend'), B('preen', 'Preen'), B('rest', 'Rest'), B('flush', 'Take flight')];
      case 'gull': return [B('swim', 'Swim'), B('preen', 'Preen'), B('patrol', 'Patrol')];
      case 'hummer': {
        if (t.mode!=='perch') return [B('hover', 'Next flower'), B('perch', 'Back to perch')];
        const lookout = pickSlot(t,t.home,t.home.r+30,{awayFromObserver:false,kinds:['tree']});
        return [B('hover','Feed at a flower'), B('sally','Catch an insect'),
          ...(lookout ? [B('lookout','Move to a lookout')] : []), B('flush','Startle')];
      }
    }
    return [];
  }
  function trigger(t, id) {
    if (!behaviours(t).some(item => item.id === id)) return false;
    if(id==='call'){t.callRequested=true;return true;}
    if(t.kind===guanCard.id)return guan.trigger(t,id);
    if(t.kind===jayCard.id)return jays.hop(t);
    if (t.isSoarer) {
      if(id==='soar'){t.escorting=false;t.source=null;}
      if(id==='glide' && t.escorting){t.t=75;return true;}
      if (id === 'glide' && t.mode === 'soar') t.t = t.dur;
      else if (id === 'soar') { t.mode = 'soar'; t.cx = t.x + Math.sin(t.heading + 1.57) * 90; t.cz = t.z - Math.cos(t.heading + 1.57) * 90; t.radius = 90; t.angle = Math.atan2(t.z - t.cz, t.x - t.cx); t.dir = 1; t.t = 0; t.dur = rand(45, 110); t.ceiling = groundY(t.cx, t.cz) + rand(380, 620); }
      else if (id === 'flap') t.flap = 2.5;
      return true;
    }
    const b = t, fear = b.fear;
    switch (id) {
      case 'flush': if (b.brain === 'hummer') hummerFlee(b); else { flee(b); b.fear = fear; } break;
      case 'forage': { const p = pointNear(b.x, b.z, 3, bankFor(b), 10, 1); if (!p) return false; b.target = p; setAct(b, 'walk', 8); break; }
      case 'peck': setAct(b, 'peck', 3); break;
      case 'perch': {
        if (b.brain === 'hummer') { hummerToPerch(b); break; }
        const slot = pickSlot(b, b, PERCH_REACH[b.kind] ?? 45, { awayFromObserver: false });
        if (!slot) return false;
        flyToPerch(b, slot); if (b.kind === 'finch') spread(b, true); break;
      }
      case 'lookout': {
        const slot = pickSlot(b, b.home, b.home.r + 30, { awayFromObserver: false, kinds: ['tree'] });
        if (!slot) return false;
        b.perch = slot; flyToPerch(b, slot, { cruise: .8 }); break;
      }
      case 'sing': setAct(b, 'sing', 3); break;
      case 'down': b.perchStay = 0; leavePerch(b); break;
      case 'preen': setAct(b, 'preen', 4.5); break;
      case 'look': setAct(b, 'look', 3); break;
      case 'rest': setAct(b, 'rest', 8); break;
      case 'dabble': setAct(b, 'dabble', 4); break;
      case 'mob': startMobbing(b); spread(b); break;
      case 'dive': startDive(b, pointNear(b.x, b.z, 9, (x, z) => isOpenWater(x, z, 2), 12, 3), rand(7, 12)); break;
      case 'surface': b.actT = b.dur; break;
      case 'swim': {
        const p = pointNear(b.x, b.z, 9, (x, z) => isOpenWater(x, z, 2) && Math.abs((waterY(x, z) ?? -1e9) - b.wy) < .5, 12, 3);
        if (!p) return false; b.target = p; setAct(b, 'swim', 30); break;
      }
      case 'patrol': startPatrol(b); break;
      case 'land': {
        const p = pointNear(b.home.x, b.home.z, b.home.r, (x, z) => isOpenWater(x, z, 4), 20);
        if (!p) return false; b.wy = waterY(p.x, p.z); flyTo(b, p.x, floatY(b, b.wy), p.z, 'water', { startSpeed: 1, cruise: 3 }); break;
      }
      case 'hover': hummerToFlower(b, b.mode === 'hover' && b.target?.shrub && Math.random() < .5 ? b.target.shrub : pick(flowering(b.home))); break;
      case 'sally': hummerSally(b); break;
      default: return false;
    }
    b.directedUntil=now+Math.max(4,Math.min(10,b.dur));
    return true;
  }
  function setCalm(value) { calm = !!value; if (calm) for (const b of birds) b.pending = null; }
  function setTimeScale(value) { timeScale = value === 0 ? 0 : clamp(Number(value) || 1, .05, 2); }
  function pin(t) { pinned = t && !t.isSoarer && alive(t) ? t : null; }
  return { group, update, prewarm, stage, removeStaged, clearStaged, studyPatches, prepareStudy,
    get jays() { return jays.residents; },
    get trailResidents() { return guan.residents.length ? guan.residents : jays.residents; },
    trailCard,
    get placed() { return [...staged].flatMap(batch=>batch.birds); }, setEnabled, visitShrubs, spawnGroup, find, describe, viewing, targets, visibleBirds, behaviours, trigger, alive, pin, setCalm, setTimeScale,
    get calm() { return calm; }, get timeScale() { return timeScale; }, condorCard, jayCard, nearest, diagnostics, dispose, activityLabel, get birds() { return birds; }, get enabled() { return enabled; } };
}
