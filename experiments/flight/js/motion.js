import { barBlocks } from './after-rain/reach-weather.js';
import { advanceFlight } from './flight-dynamics.js';
import { canStep, footingAt } from './footing.js';

/** World coordinates are metres: +X east, -Z north, Y = metres ASL - 3000. */
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const wrapAngle = angle => ((angle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

export const HIKER_PACE = Object.freeze({ min: 1, max: 12, initial: 2, walk: 1.65, run: 4.125 });

const WALK_STEP = 1 / 120;
const WALK_PROBE = .85;
const WALK_EYE_HEIGHT = 1.85;

export function createPilot() {
  return {x: 0, y: 1400, z: 0, heading: 0, pitch: -.12, bank: 0,
    speed: 24, walkPace: HIKER_PACE.initial, actualSpeed: 0, mode: 'flight', cruising: false, distance: 0,
    edge: false, protected: false, walkingBlocked: false, walkVelocityX: 0, walkVelocityZ: 0,
    jump:null, landed:null};
}

// A standing hop and a running leap have the same vertical reach. Limit
// horizontal launch speed independently of accelerated travel at 2–12×.
const LAUNCH_SPEED=3.62, GRAVITY=9.81, AIR_SPEED=4.25;
const MAX_JUMP_RISE=LAUNCH_SPEED**2/(2*GRAVITY);
export function startJump(p,world) {
  if(p.mode!=='walk' || p.jump || world.sampleWater(p.x,p.z)) return false;
  const floor=world.sampleHeight(p.x,p.z);
  if(!Number.isFinite(floor))return false;
  p.jump={x:p.x,z:p.z,origin:floor,floor,velocity:LAUNCH_SPEED,time:0};
  p.y=floor+WALK_EYE_HEIGHT;
  p.landed=null;
  const scale=AIR_SPEED/Math.max(AIR_SPEED,Math.hypot(p.walkVelocityX,p.walkVelocityZ));
  p.walkVelocityX*=scale;
  p.walkVelocityZ*=scale;
  return true;
}

export function resetWalkMotion(p) {
  if(p.jump && p.mode==='walk')p.y=p.jump.floor+WALK_EYE_HEIGHT;
  p.jump=null;
  p.landed=null;
  p.walkVelocityX = p.walkVelocityZ = 0;
  p.walkingBlocked = false;
  p.walkBarrier = null;
  p.stepHeight = 0;
}

function walkSlopeFactor(p, world, dirX, dirZ) {
  const ahead = world.sampleHeight(p.x + dirX * WALK_PROBE, p.z + dirZ * WALK_PROBE);
  const grade = (ahead - (p.y - WALK_EYE_HEIGHT)) / WALK_PROBE;
  if (grade >= 0) return Math.max(.43, 1 - .85 * grade);
  // A gentle descent quickens the stride. Steeper ground calls for braking.
  const downhill = -grade;
  return clamp(1 + .6 * downhill - 1.2 * Math.max(0, downhill - .25), .52, 1.15);
}

function boundary(p,world,x,z,next) {
  if(Math.abs(x - (world.centerX ?? 0))>=world.width/2-60 || Math.abs(z)>=world.depth/2-60 || !Number.isFinite(next)) return 'edge';
  if(world.sampleWater(x,z)) return 'water';
  if(world.heritage?.blocks(p.x,p.z,x,z)) return 'hacienda';
  if(world.ford?.blocks(p.x,p.z,x,z)) return 'ford';
  if(world.streams?.climate?.challenge && barBlocks(world.streams.climate,p.x,p.z,x,z)) return 'bar';
  return null;
}

// Called at most 1/120 s at a time, so no more than 36 mm elapse between
// probes. A blocked face stops horizontal progress, never the jump clock.
function advanceJump(p,world,dx,dz,dt) {
  const jump=p.jump;
  const x=p.x+dx, z=p.z+dz;
  const next=world.sampleHeight(x,z);
  const height=p.y-WALK_EYE_HEIGHT;
  const proposed=height+jump.velocity*dt-GRAVITY*dt*dt/2;
  jump.velocity-=GRAVITY*dt;
  jump.time+=dt;
  let blocked=boundary(p,world,x,z,next);
  if(!blocked && next>Math.max(height,proposed)+1e-6)blocked='rock';
  if(!blocked && next<jump.origin-1.05)blocked='drop';
  if(blocked){
    p.walkVelocityX=p.walkVelocityZ=0;
    p.walkBarrier=blocked;
    p.walkingBlocked=true;
    p.edge=blocked==='edge';
  }else{
    p.x=x;p.z=z;
    jump.floor=next;
  }
  p.y=Math.max(proposed,jump.floor)+WALK_EYE_HEIGHT;
  if(jump.velocity<=0 && proposed<=jump.floor+1e-6){
    p.y=jump.floor+WALK_EYE_HEIGHT;
    p.jump=null;
    // A slow frame may contain several more walking substeps. Preserve
    // the actual touchdown for the terrain profile and jump distance.
    p.landed={x:p.x,y:jump.floor,z:p.z,rise:jump.floor-jump.origin,
      range:Math.hypot(p.x-jump.x,p.z-jump.z)};
  }
  return blocked ? 0 : Math.hypot(dx,dz);
}

// A probe close to a bevel can hit the first few millimetres of rock
// or the full face. Give the same advice for either point of contact.
function uphillBarrier(world,x,z,y,dirX,dirZ,from) {
  if(!world.sampleBase)return 'slope';
  const aheadX=x+.15*dirX, aheadZ=z+.15*dirZ;
  const ahead=world.sampleHeight(aheadX,aheadZ);
  if(y-world.sampleBase(x,z)<=.035 && ahead-world.sampleBase(aheadX,aheadZ)<=.035)return 'slope';
  return Math.max(y,ahead)-from>MAX_JUMP_RISE ? 'wall' : 'rock';
}

function sweepWalk(p, world, dx, dz) {
  const startX = p.x, startZ = p.z;
  const distance = Math.hypot(dx, dz);
  // A fast run still meets the same shore or boulder face as a single step.
  const steps = Math.ceil(distance / .22);
  for (let i = 1; i <= steps; i++) {
    const x = startX + dx * i / steps;
    const z = startZ + dz * i / steps;
    const next = world.sampleHeight(x, z);
    const rise=next-(p.y-WALK_EYE_HEIGHT);
    let blocked=boundary(p,world,x,z,next);
    if(!blocked && Math.abs(rise)>1.5*distance/steps){
      const fromRock=rise<0 && world.sampleBase && p.y-WALK_EYE_HEIGHT>world.sampleBase(p.x,p.z)+.035;
      if(canStep(world,x,z,next,dx/distance,dz/distance,rise,fromRock)){
        if(Math.abs(rise)>Math.abs(p.stepHeight)) p.stepHeight=rise;
      }else blocked=rise<0?'drop':uphillBarrier(world,x,z,next,dx/distance,dz/distance,p.y-WALK_EYE_HEIGHT);
    }
    if (blocked) {
      resetWalkMotion(p);
      p.walkingBlocked = true;
      p.walkBarrier=blocked;
      p.edge = blocked==='edge';
      break;
    }
    p.x = x;
    p.z = z;
    p.y = next + WALK_EYE_HEIGHT;
  }
  return Math.hypot(p.x - startX, p.z - startZ);
}

function advanceHiker(p, input, dt, world) {
  const heading = p.heading;
  const turn = (input.turn || 0) * 1.55;
  p.heading = wrapAngle(heading + turn * dt);
  p.pitch = clamp(p.pitch + (input.pitch || 0) * dt, -1.12, 1.12);
  p.bank *= Math.exp(-8 * dt);
  if(!p.jump)p.y = world.sampleHeight(p.x, p.z) + WALK_EYE_HEIGHT;

  const forward = input.forward || 0, strafe = input.strafe || 0;
  const magnitude = Math.hypot(forward, strafe);
  if (input.guided) resetWalkMotion(p);
  if (!p.jump && !magnitude && !p.walkVelocityX && !p.walkVelocityZ) return 0;

  const footing=footingAt(world,p.x,p.z,p.jump?.floor ?? p.y-WALK_EYE_HEIGHT);
  const pace = (input.boost ? HIKER_PACE.run : HIKER_PACE.walk) * (p.walkPace ?? HIKER_PACE.initial)
    * (input.guided ? 1 : footing.pace);
  const steps = input.guided ? 1 : Math.max(1, Math.ceil(dt / WALK_STEP));
  const step = dt / steps;
  let moved = 0;

  for (let i = 0; i < steps; i++) {
    const angle = heading + turn * (i + .5) * step;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const dirX = magnitude ? (sin * forward + cos * strafe) / magnitude : 0;
    const dirZ = magnitude ? (-cos * forward + sin * strafe) / magnitude : 0;
    const slope = magnitude && !input.guided && !p.jump ? walkSlopeFactor(p, world, dirX, dirZ) : 1;
    const speed = (p.jump ? Math.min(pace,AIR_SPEED) : pace) * Math.min(1, magnitude) * slope;
    const targetX = dirX * speed, targetZ = dirZ * speed;

    if (input.guided) {
      // The route follower budgets each step to land on its next waypoint.
      moved += sweepWalk(p, world, targetX * step, targetZ * step);
    } else {
      const velocityX = p.walkVelocityX ?? 0, velocityZ = p.walkVelocityZ ?? 0;
      const braking = speed < Math.hypot(velocityX, velocityZ) || velocityX * targetX + velocityZ * targetZ < 0;
      const rate = p.jump ? (magnitude ? 5.5 : 2.6) : braking ? footing.brake : footing.drive;
      const blend = -Math.expm1(-rate * step);
      // Integrate the velocity over the step so input feel is stable across frame rates.
      const dx = targetX * step + (velocityX - targetX) * blend / rate;
      const dz = targetZ * step + (velocityZ - targetZ) * blend / rate;
      p.walkVelocityX = velocityX + (targetX - velocityX) * blend;
      p.walkVelocityZ = velocityZ + (targetZ - velocityZ) * blend;
      if(p.jump) moved+=advanceJump(p,world,dx,dz,step);
      else {
        if (!magnitude && Math.hypot(p.walkVelocityX, p.walkVelocityZ) < .025) p.walkVelocityX=p.walkVelocityZ=0;
        moved += sweepWalk(p, world, dx, dz);
      }
    }
    if (p.walkingBlocked && !p.jump) break;
  }
  return moved;
}

export function advancePilot(p, input, dt, world) {
  dt = clamp(dt, 0, .05);
  p.edge = p.protected = p.walkingBlocked = false;
  p.landed=null;
  p.walkBarrier = null;
  p.stepHeight = 0;
  if (p.mode === 'walk') {
    const moved = advanceHiker(p, input, dt, world);
    p.distance += moved;
    p.actualSpeed = dt > 0 ? moved / dt : 0;
    return p;
  }
  if (p.jump || p.walkVelocityX || p.walkVelocityZ) resetWalkMotion(p);
  const oldX = p.x, oldY = p.y, oldZ = p.z;
  if (p.mode === 'flight') advanceFlight(p, input, dt, world);
  const moved = Math.hypot(p.x - oldX, p.z - oldZ);
  p.distance += moved;
  p.actualSpeed = dt > 0 ? Math.hypot(moved, p.y - oldY) / dt : 0;
  return p;
}
