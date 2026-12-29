import { COVER } from './scenery.js';

// Game responses to the material at a boot, in metres and seconds.
// Travel above the normal pace is intentionally compressed by the pace
// control. The route follower budgets its own distance to each waypoint.
const surface=(id,label,pace,stride,clearance,drive,brake)=>Object.freeze({
  id,label,pace,stride,clearance,drive,brake,
});
export const groundTypes=Object.freeze({
  trail:surface('trail','Trail',1,1,0,11,25),
  earth:surface('earth','Firm soil',1,1,0,10,24),
  grass:surface('grass','Páramo grass',.94,.97,.031,9.5,24),
  brush:surface('brush','Scrub',.84,.89,.054,8,25),
  litter:surface('litter','Leaf litter',.92,.95,.018,9,22),
  gravel:surface('gravel','Loose gravel',.86,.89,.033,8,20),
  rock:surface('rock','Rock',.88,.9,.056,9,23),
  mud:surface('mud','Mud',.76,.83,.058,7,20),
  peat:surface('peat','Wetland turf',.78,.86,.042,7.4,23),
  stream:surface('stream','Shallow stream',.69,.82,.064,7,22),
});

// Reuse the splash, track and audio family. The hiker takes shorter
// steps while wading, with a small extra drag in a fast current.
const wading=Array.from({length:9},(_,i)=>surface('stream','Wading',
  .69-.028*i,.82-.022*i,.064+.002*i,7-.16*i,22-i*.28));

export function footingAt(world,x,z,y=world.sampleHeight(x,z)) {
  const g=groundTypes;
  if(world.heritage?.deckAt(x,z)!=null)return g.trail;
  const base=world.sampleBase?.(x,z) ?? y;
  const bank=world.streamBanks;
  const cell=bank?.channel(x,z) ?? world.shallowsAt?.(x,z);
  if(cell && !cell.shingle && y<cell.y+.12 && y>cell.y-1.5) {
    const depth=!bank && y<=base+.035 && cell.depth!==undefined ? cell.depth : cell.y-y;
    if(depth<=.25)return g.stream;
    const resistance=(depth-.25)*(10+Math.min(4,cell.speed??0));
    return wading[Math.min(8,Math.round(resistance))];
  }
  if(world.togllacocha?.heightAt(x,z)!=null) return g.peat;
  if(y>base+.035 || world.ford?.stoneAt?.(x,z)) return g.rock;
  if(cell?.shingle) return g.gravel;
  const wet=world.livingSky?.wetness ?? 0;
  if(bank?.dampAt(x,z,y)) return g.mud;
  const trail=world.onTrail?.materialAt ? world.onTrail.materialAt(x,z) : world.onTrail?.(x,z);
  if(trail==='rock' || trail==='gravel')return g[trail];
  if(trail)return wet>.48 ? g.mud : g.trail;
  const code=world.sampleCoverClass?.(x,z);
  if(code===COVER.bare) return g.gravel;
  if(code===COVER.built) return g.earth;
  if(code===COVER.pasture) return g.peat; // WorldCover herbaceous wetland
  if(code===COVER.nativeForest || code===COVER.plantation) return g.litter;
  if(world.wetlands?.saturation(x,z,world.wetlands.charge)>.61)return g.peat;
  if(code===COVER.shrubAndHerb) return g.brush;
  if(code===COVER.paramo) return g.grass;
  return wet>.48 ? g.mud : g.earth;
}

// A single low lip can be stepped up or down. Beyond it there must be a
// boot-length of support, not more wall, a drop, or a strip of lake. Never
// use a step to change the XZ destination or to bypass a crossing gate.
export function canStep(world,x,z,y,dirX,dirZ,rise,fromRock=false) {
  // On the far edge of a low boulder a controlled step down reaches
  // farther than an uphill step. Never extend this to a cliff edge.
  const down=fromRock && rise<0;
  if(rise>.32 || rise<(down ? -.52 : -.37))return false;
  // A rounded rim can be split across two probes. In that case judge its
  // total rise before measuring the slope of the supporting upper face.
  let rim=y;
  for(const d of [.115,.245]){
    const px=x+dirX*d, pz=z+dirZ*d;
    const floor=world.sampleHeight(px,pz);
    if(rise>0 && floor-rim>.045+.72*d && d===.115){
      const forward=world.sampleHeight(x+dirX*.024,z+dirZ*.024);
      if(forward>rim && rise+forward-y<=.32+.72*.024)rim=forward;
    }
    // The first few centimetres may still be a steep facet of the
    // boulder. Measure the whole descent from the last supported point.
    const fallLimit=down ? .52+rise : .045+.72*d;
    if(!Number.isFinite(floor) || floor-rim>.045+.72*d || y-floor>fallLimit ||
        world.sampleWater(px,pz) || world.ford?.blocks(x,z,px,pz)) return false;
  }
  return true;
}

export function walkingHintFor(barrier,jumpAction='press Space') {
  switch(barrier) {
    case 'water': return 'Lake edge · Turn along the bank or take flight.';
    case 'hacienda': return 'Old hacienda · Step back and face the wall with your camera.';
    case 'drop': return 'Sharp drop · Look for a gentler descent.';
    case 'rock': return 'Low rock ahead · '+jumpAction+' to jump.';
    case 'wall': return 'Too high to jump · Walk around the rock or take flight.';
    case 'slope': return 'Steep ground · Try walking across the slope.';
    default: return 'Path blocked · Try another approach.';
  }
}

// Smooth the camera alone. The collision capsule, planted boots, tools and
// interaction distances always use the exact terrain height.
export function createWalkingEye() {
  let x,z,y;
  return function eye(pilot,dt,snap=false) {
    const feet=pilot.y-1.85;
    const ground=pilot.jump ? Math.max(pilot.jump.floor,feet-(feet-pilot.jump.origin)*(snap ? .8 : .46)) : feet;
    if(snap || y===undefined || Math.hypot(pilot.x-x,pilot.z-z)>2.5 || Math.abs(ground-y)>.65)
      y=ground;
    else {
      y+=(ground-y)*-Math.expm1(-15*Math.max(0,dt));
      y=Math.max(ground-.22,Math.min(ground+.24,y));
    }
    x=pilot.x;
    z=pilot.z;
    return y;
  };
}
