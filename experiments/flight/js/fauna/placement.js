import { SPECIES } from '../birds.js';
import { COVER, nonVegetated } from '../scenery.js';
import { profileFor } from './species.js';

// All distances are game metres. A request is for a whole group. Plan every
// footprint first so a narrow bank or an occupied patch never stacks animals.
const distance = (a,b) => Math.hypot(a.x-b.x, a.z-b.z);
const offset = (from,h,d) => ({x:from.x + Math.sin(h)*d, z:from.z - Math.cos(h)*d});
const crowded = (spot,spacing) => other =>
  distance(spot,other) < Math.max(spacing,other.spacing ?? other.profile?.spacing ?? 1) - .001;
const goldenAngle = Math.PI * (3 - Math.sqrt(5));
const puya = {habitat:'flowers',spacing:2.8,distance:28,maxSlope:.35};
export const habitatName = {
  ground:'Open ground', water:'Open water', shore:'Dry shore', flowers:'Flowering shrubs', air:'Ridges',
};

export function placementProfile(id) {
  const bird = SPECIES[id];
  if (bird) {
    const habitat = bird.habitat === 'lake-air' ? 'water' : bird.habitat ?? 'ground';
    return { id, habitat, spacing:Math.max(.8, bird.length*2.4), maxSlope:.45,
      distance:Math.ceil(bird.flush*2.1+3), max:bird.social[1], count:bird.social[0] };
  }
  const p = profileFor(id);
  return { id, habitat:p.plan === 'swimming' ? 'water' : 'ground', maxSlope:Math.min(.48,p.maxSlope),
    spacing:p.spacing, distance:Math.ceil(p.alert.enter*1.2+2), max:p.group[1], count:p.group[0] };
}

export function suitableGround(world,x,z,maxSlope) {
  if (world.sampleWater(x,z)) return false;
  const h = world.sampleHeight(x,z);
  if (!Number.isFinite(h) || (world.sampleBase && h - world.sampleBase(x,z) > .3)) return false;
  return Math.max(Math.abs(world.sampleHeight(x+1,z)-world.sampleHeight(x-1,z)),
    Math.abs(world.sampleHeight(x,z+1)-world.sampleHeight(x,z-1))) < maxSlope*2;
}

const axes = [[1,0],[-1,0],[0,1],[0,-1]];
export const floweringCover = code => code===COVER.shrubAndHerb || code===COVER.nativeForest ||
  code===COVER.paramo || code===COVER.unclassified;
export const usableCover = code => !nonVegetated(code) && code!==COVER.plantation;
function fits(world, spot, spec) {
  const {x,z} = spot;
  if (Math.abs(x - (world.centerX ?? 0)) >= world.width/2-70 || Math.abs(z) >= world.depth/2-70) return false;
  const water = (r,all) => axes[all ? 'every' : 'some'](([dx,dz])=>world.sampleWater(x+dx*r,z+dz*r));
  if (spec.habitat === 'water') return world.sampleWater(x,z) && water(2.5,true) &&
    (world.shoreHabitat?.densityAt(x,z) ?? 0) < .55;
  if (!suitableGround(world,x,z,spec.maxSlope) || water(Math.min(1,spec.spacing/3),false)) return false;
  if (spec.habitat === 'shore' && !water(9,false)) return false;
  const cover = world.sampleCoverClass?.(x,z) ?? COVER.unclassified;
  if (!usableCover(cover)) return false;
  if (spec.habitat === 'flowers') return floweringCover(cover);
  return cover !== COVER.nativeForest || spec.id === 'bear';
}

// Prefer the sightline. Broaden the arc before searching more distant water,
// where a fixed "metres ahead" button would otherwise put swimmers on land.
function* candidates(world, from, heading, d, habitat) {
  for (const scale of [1,1.25,1.65,2.2]) {
    for (const turn of [0,.18,-.18,.36,-.36,.63,-.63,.95,-.95]) yield offset(from,heading+turn,d*scale);
  }
  // A hiker facing the lake can still place land animals on the bank.
  if (habitat === 'ground' || habitat === 'flowers') {
    for (let r=d; r<=300; r+=Math.max(12,r*.33))
      for (let i=1; i<=24; i++) yield offset(from,heading+i*goldenAngle,r);
    return;
  }
  for (let r=d; r<=300; r+=Math.max(6,r*.14)) {
    const steps = Math.ceil(Math.PI*r/Math.max(4,r*.09));
    for (let i=0; i<=2*steps; i++) {
      const turn = (i%2 ? 1 : -1)*Math.ceil(i/2)*Math.PI/steps;
      yield offset(from,heading+turn,r);
    }
  }
  // A distant water visit uses the mapped lagoons as search anchors.
  // Always test the actual shoreline, even for a named lake centre.
  const lakes = (world.lakes ?? []).map(l=>({x:l.worldX,z:l.worldZ}))
    .map(p=>({...p,d:distance(from,p)})).filter(p=>p.d<=2000).sort((a,b)=>a.d-b.d);
  for (const lake of lakes) {
    const h = Math.atan2(lake.x-from.x,from.z-lake.z);
    for (let r=300; r<=lake.d+40; r+=6) yield offset(from,h,r);
  }
}

function* groups(world,from,profiles,occupied,preferred) {
  if (!profiles.length || ![from.x,from.z,from.heading].every(Number.isFinite)) return;
  const d = Math.max(preferred, ...profiles.map(p=>p.distance));
  const habitat = profiles[0].habitat;
  for (const centre of candidates(world,from,from.heading,d,habitat)) {
    if (!fits(world,centre,profiles[0])) continue;
    const spots = [];
    for (const p of profiles) {
      let found;
      for (let i=0;i<48;i++) {
        const spot = i ? offset(centre,from.heading+i*goldenAngle,Math.sqrt(i)*p.spacing) : centre;
        if (distance(spot,from) + .001 < Math.max(p.distance,preferred) || !fits(world,spot,p)) continue;
        if (habitat==='water' && world.sampleWaterLevel &&
            Math.abs(world.sampleWaterLevel(spot.x,spot.z)-world.sampleWaterLevel(centre.x,centre.z))>.2) continue;
        const overlaps = crowded(spot,p.spacing);
        if (spots.some(overlaps) || occupied.some(overlaps)) continue;
        found = {...spot,spacing:p.spacing};
        break;
      }
      if (!found) break;
      spots.push(found);
    }
    if (spots.length === profiles.length) yield {centre,spots};
  }
}

export function planGroup(world,from,profiles,occupied=[],preferred=0) {
  return groups(world,from,profiles,occupied,preferred).next().value ?? null;
}

// Only commit a patch when each bear has a route to a different rosette.
// Use the feeding controller's actual reach and path checks, including the
// smaller height tolerance for the flowering puya animation.
export function planBearPatch(world,from,count,occupied,canReach) {
  const bear = placementProfile('bear');
  if (count!==1 && count!==2) return null;
  for (const {centre,spots} of groups(world,from,Array(5).fill(puya),occupied,34)) {
    const starts = [];
    const h = Math.atan2(centre.x-from.x,from.z-centre.z);
    for (const turn of [-.35,1.1,.35,-1.1,1.5,-1.5,2,-2,2.6,-2.6,0,Math.PI]) {
      const spot = offset(centre,h+turn,13);
      const overlaps = crowded(spot,bear.spacing);
      if (distance(spot,from)<bear.distance || !fits(world,spot,bear) ||
          occupied.some(overlaps) || spots.some(overlaps) || starts.some(overlaps)) continue;
      const target = spots.filter(p=>!starts.some(s=>s.target===p))
        .sort((a,b)=>distance(spot,a)-distance(spot,b)).find(p=>canReach(spot,p));
      if (!target) continue;
      starts.push({...spot,target});
      if (starts.length===count) return {centre,spots,starts};
    }
  }
  return null;
}

// Roster entries already specify the habitat centre. Use a repeatable
// spiral to find free footprints inside the configured home range. Authored
// family poses with individual offsets are handled separately by the roster.
export function residentSpots(world, entry, occupied=[]) {
  const profile = entry.species==='puya' ? puya : placementProfile(entry.species);
  const [x,z] = entry.at, radius = entry.radius ?? 15, count = entry.count ?? 1;
  const spots = [];
  const step = Math.max(1,Math.min(3,radius/8));
  const limit = Math.min(256,Math.floor((radius/step)**2));
  for (let i=0;i<=limit && spots.length<count;i++) {
    const spot = offset({x,z},i*goldenAngle,step*Math.sqrt(i));
    const overlaps = crowded(spot,profile.spacing);
    if (occupied.some(overlaps) || spots.some(overlaps) || !fits(world,spot,profile)) continue;
    spots.push({...spot,spacing:profile.spacing});
  }
  return spots;
}

export function bearing(from, t) {
  const angle = (Math.atan2(t.x-from.x,from.z-t.z)*180/Math.PI+360)%360;
  const metres = Math.round(distance(from,t));
  const compass = ['N','NE','E','SE','S','SW','W','NW'][Math.round(angle/45)%8];
  return {angle,metres,compass, label:(metres<1000 ? metres+' m' : (metres/1000).toFixed(1)+' km')+' '+compass};
}
