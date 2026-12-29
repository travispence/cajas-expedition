import { FAIR_WIND as WIND, wingPressure } from './mountain-air.js';
import { stepRoll } from './condor-roll.js';

/** Accessible flight model. Positions are in metres and velocities in m/s. */
export const FLIGHT_CLEARANCE = 3;

const MIN_AIRSPEED = 8;
const MAX_AIRSPEED = 450;
const MAP_MARGIN = 75;
const SOFT_CLEARANCE = 8;
const MAX_CLEARANCE_CLIMB = 55;
const RIDGE_SAMPLE = 80;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const damp = (value, target, rate, dt) => target + (value - target) * Math.exp(-rate * dt);

export function resetFlightDynamics(pilot, { airspeed, verticalSpeed = 0 } = {}) {
  const initialSpeed = Math.min(pilot.speed ?? 24, 24);
  pilot.flight = {
    phase: 'paused',
    airspeed: clamp(airspeed ?? initialSpeed, MIN_AIRSPEED, MAX_AIRSPEED),
    verticalSpeed: 0,
    ridgeLift: 0,
    thermalLift: 0, thermalGain: 0, skim: 0, windTime: 0,
    flapAmount: 0,
    clearanceAssist: false,
    // Keep momentum independent of altitude corrections and paused HUD readouts.
    climbRate: clamp(verticalSpeed, -85, MAX_CLEARANCE_CLIMB),
    turnBank: 0, roll:null, wingLoad:0, pressure:0, tuck:0, pull:0, climbReserve:0,
    groundSpeed:0, windDrift:0, turbulence:0, circling:0, turnRate:0, approachBrake:0,
  };
  return pilot.flight;
}

export function flightSurfaceAt(world, x, z) {
  return Math.max(world.sampleHeight(x, z), world.sampleWaterLevel?.(x, z) ?? -Infinity);
}

function airSurfaceAt(world, x, z) {
  x = clamp(x, (world.centerX??0) - world.width / 2, (world.centerX??0) + world.width / 2);
  z = clamp(z, -world.depth / 2, world.depth / 2);
  return Math.max(world.sampleBase?.(x, z) ?? world.sampleHeight(x, z), world.sampleWaterLevel?.(x, z) ?? -Infinity);
}

function ridgeAirAt(world, x, y, z, wind=WIND, free=false) {
  const ground=airSurfaceAt(world,x,z);
  const clearance = y - ground;
  const heightFade = clamp((400 - clearance) / 360, 0, 1);
  if (!heightFade) return 0;
  const dx = wind.x * RIDGE_SAMPLE, dz = wind.z * RIDGE_SAMPLE;
  const back=airSurfaceAt(world,x-dx,z-dz);
  let slope = (airSurfaceAt(world, x + dx, z + dz) - back) / (2 * RIDGE_SAMPLE);
  if(free){
    // The crest still gets a push from the upwind face. Behind it the
    // slope below the wing may be flat even though the air is descending.
    const upwind=(ground-back)/RIDGE_SAMPLE;
    const shelter=clamp((airSurfaceAt(world,x-2.4*dx,z-2.4*dz)-y)/100,0,1);
    slope=.63*slope+.37*upwind;
    slope=slope*(1-.65*shelter)-.14*shelter;
  }
  return clamp(slope * wind.speed, -3.3, 4.8) * heightFade * heightFade * (3 - 2 * heightFade);
}

function pauseReadouts(flight) {
  flight.phase = 'paused';
  flight.verticalSpeed = flight.ridgeLift = flight.flapAmount = 0;
  flight.clearanceAssist = false;
  flight.turnBank = 0;
  flight.turnRate = flight.groundSpeed = 0;
}

function clearanceTarget(world, pilot, dx, dz, speed, surface, xLimit, zLimit, approach) {
  const distance = clamp(speed * 1.15, 12, 150);
  let highest = surface;
  for (const fraction of [.1, .25, .5, .75, 1]) {
    const x = clamp(pilot.x + dx * distance * fraction, (world.centerX??0) - xLimit, (world.centerX??0) + xLimit);
    const z = clamp(pilot.z + dz * distance * fraction, -zLimit, zLimit);
    const height = flightSurfaceAt(world, x, z);
    highest = Math.max(highest, height);
    // A narrow crest can fall between the longer probes. Reuse the near
    // samples at their actual arrival times while the wings are loaded.
    if(approach && height>surface+.1 && height+SOFT_CLEARANCE>pilot.y){
      const time=Math.max(.15,distance*fraction/speed-.12);
      approach.climb=Math.max(approach.climb,(height+SOFT_CLEARANCE-pilot.y)/time);
    }
  }
  return highest + SOFT_CLEARANCE;
}

// At full boost the short ground probe covers less than half a second.
// Sample the intended arc farther out and compare the required climb to
// the bird's recovery rate. Slow only on a sustained steep approach. The
// per-metre sweep below is still the last word on narrow ledges and water.
function ridgeApproach(world,p,dx,dz,speed,xLimit,zLimit){
  let climb=-Infinity,brake=0;
  const center=world.centerX??0;
  const range=Math.min(speed*(2.55+2.4*p.flight.approachBrake),940);
  for(const fraction of [.16,.27,.4,.57,.78,1]){
    const distance=range*fraction;
    const t=distance/speed;
    const a=clamp(p.flight.turnRate*t,-1.3,1.3)*.5;
    const bend=distance*(1-a*a/6);
    const x=clamp(p.x+(dx*Math.cos(a)-dz*Math.sin(a))*bend,center-xLimit,center+xLimit);
    const z=clamp(p.z+(dz*Math.cos(a)+dx*Math.sin(a))*bend,-zLimit,zLimit);
    const rise=flightSurfaceAt(world,x,z)+SOFT_CLEARANCE-p.y;
    if(rise<=0)continue;
    const need=rise/Math.max(.26,t-.16);
    climb=Math.max(climb,need);
    if(need>MAX_CLEARANCE_CLIMB*.94)brake=Math.max(brake,1-MAX_CLEARANCE_CLIMB*.94/need);
  }
  return {climb,brake};
}

function sweepFlight(pilot, world, endX, endY, endZ, startY, ceiling, dt) {
  const dx = endX - pilot.x, dz = endZ - pilot.z;
  const maxY = Math.min(ceiling, startY + MAX_CLEARANCE_CLIMB * dt);
  let safeFraction = 0;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz)));
  for (let i = 1; i <= steps; i++) {
    const fraction = i / steps;
    const floor = flightSurfaceAt(world, pilot.x + dx * fraction, pilot.z + dz * fraction) + FLIGHT_CLEARANCE;
    const resultingHeight = startY + (endY - startY) * fraction;
    if (floor > resultingHeight) {
      // Raise the path if it can clear the obstacle this step. Otherwise stop
      // before the face and let the clearance climb take place over time.
      const requiredY = startY + (floor - startY) / fraction;
      pilot.protected = true;
      if (requiredY > maxY) {
        endY = maxY;
        break;
      }
      endY = requiredY;
    }
    safeFraction = fraction;
  }
  pilot.x += dx * safeFraction;
  pilot.z += dz * safeFraction;
  pilot.y = endY;
  return safeFraction;
}

export function advanceFlight(pilot, input, dt, world) {
  const flight = pilot.flight ?? resetFlightDynamics(pilot);
  if (!dt) return;
  const turn = clamp(input.turn || 0, -1, 1);
  const pitchInput = clamp(input.pitch || 0, -1, 1);
  if(flight.roll){
    if(!pilot.cruising){pauseReadouts(flight);return;}
    const remaining=flight.roll.duration-flight.roll.seconds;
    if(stepRoll(pilot,world,dt)){
      dt-=remaining;
      if(dt<1e-8)return;
    }
  }
  const free = input.thermalLift !== undefined;
  const span=free && pilot.cruising ? .63 : .46;
  const bank = -span * turn;
  const response=free ? 5.5 : 4.8;
  pilot.bank = damp(pilot.bank, bank, response, dt);
  if (!pilot.cruising) {
    pilot.heading = wrapHeading(pilot.heading + turn * .70 * dt);
    pilot.pitch = clamp(pilot.pitch + pitchInput * .49 * dt, -1.15, 1.15);
    pauseReadouts(flight);
    return;
  }

  // The camera may also show a bank when the view is aligned to a route. Only
  // a steering input should turn that chosen heading.
  const oldBank = flight.turnBank;
  const oldAirspeed = flight.airspeed;
  const oldPitch = pilot.pitch;
  flight.turnBank = damp(flight.turnBank, bank, response, dt);
  const midBank=(oldBank+flight.turnBank)*.5;
  const column=input.column;
  const centring=free && !input.boost && column && Math.abs(turn)>.35 ?
    Math.min(1,(input.thermalLift||0)/3)*Math.abs(turn) : 0;
  flight.circling=damp(flight.circling,centring,3.6,dt);
  // Ease the turn on the way in and tighten it on the way out. The pilot
  // chooses the direction and must keep banking to stay in the core.
  const along=column ? ((column.x-pilot.x)*Math.sin(pilot.heading)-
    (column.z-pilot.z)*Math.cos(pilot.heading))/column.radius : 0;
  const turnAuthority = clamp(28 / oldAirspeed, .55, 1.16);
  flight.turnRate=free ? -Math.tan(midBank)*1.05*clamp(25/oldAirspeed,.39,1.24)*
    (1-.62*clamp(along,-.8,.8)*flight.circling) : -midBank*1.55*turnAuthority;
  const headingChange = flight.turnRate * dt;
  const travelHeading = pilot.heading + headingChange * .5;
  pilot.heading = wrapHeading(pilot.heading + headingChange);
  pilot.pitch = clamp(oldPitch + pitchInput * .49 * dt, -.88, .72);
  const boost = !!input.boost;
  const sky=free ? world.livingSky : null;
  const wind=sky?.wind;
  const convection=sky?.convection??1;
  flight.windTime+=dt;
  flight.thermalLift=damp(flight.thermalLift,(input.thermalLift||0)*convection,2.4,dt);
  const liftControl = clamp(input.lift || 0, -1, 1);
  const trim=clamp(flight.lessonTrim??pilot.speed,8,120);
  const targetSpeed = boost ? trim*3.5 : trim-Math.max(0,trim-23)*flight.circling;
  flight.flapAmount = damp(flight.flapAmount, Number(!!input.flap), input.flap ? 4 : 2.6, dt);

  // Pitch climbs spend speed and dives gain it, with limited assistance from
  // the speed setting so the bird remains easy to fly across the whole map.
  const slope = Math.sin(pilot.pitch);
  const turnLoad = (flight.turnBank / span) ** 2;
  const tradedSpeed = (free?8.35:6.2) * slope + 1.4 * liftControl;
  const poweredSpeed = 2.25 * flight.flapAmount - tradedSpeed - .6 * turnLoad;
  // A tucked dive sheds drag. Carry the energy through the pull-out,
  // then lose it faster in a climbing turn. Guided legs retain their trim.
  const dive = free ? clamp((-slope-.10)*2.6,0,1) : 0;
  const carry = free && oldAirspeed>targetSpeed && !boost;
  // Low drag in a tucked glide, induced drag under load. Boost above the
  // normal dive envelope bleeds off faster than speed earned in a dive.
  const drag=.125+.085*turnLoad+.19*clamp((oldAirspeed-trim-22)/33,0,1)+.09*Math.max(0,slope);
  const speedResponse = boost ? .53 : carry ? drag : .43;
  const speed = damp(oldAirspeed, targetSpeed + (poweredSpeed+.68*dive) / speedResponse, speedResponse, dt);
  flight.airspeed = clamp(speed, MIN_AIRSPEED, MAX_AIRSPEED);
  const horizontal = (oldAirspeed + flight.airspeed) * .5 * Math.cos((oldPitch + pilot.pitch) * .5);
  flight.ridgeLift = damp(flight.ridgeLift, ridgeAirAt(world, pilot.x, pilot.y, pilot.z,wind,free), 2.2, dt);
  const sink = .72 + .015 * flight.airspeed + .74 * turnLoad +
    (free ? .38*turnLoad**2 + .0014*Math.min(42,Math.max(0,flight.airspeed-trim))**2*(1-.73*dive) : 0);
  const authority=free && slope>0 ? clamp((flight.airspeed-8)/9,.12,1) : 1;
  const commandedClimb = .85 * slope * flight.airspeed * authority + (liftControl >= 0 ? 8 : 10) * liftControl;
  // Spatial gusts gather over the lee slope and at a thermal's rim.
  // A small vertical component leaves heading and assisted routes predictable.
  const turbulence=free ? clamp(Math.max(0,-flight.ridgeLift)*.3+
    Math.max(0,Math.min(flight.thermalLift,9-flight.thermalLift))*.2+
    (sky?.hailHere??0)*.48,0,1) : 0;
  const gust=turbulence*(.83*Math.sin(pilot.x*.046+flight.windTime*1.8)
    +.44*Math.sin(pilot.z*.085-flight.windTime*2.3));
  const squall=wind ? ((wind.gust??.57)-.57)*3.2*(sky.cover??0)*(1-(sky.aloft??0))-.75*(sky.rainHere??0) : 0;
  const freeClimb = clamp(commandedClimb, -83, 44) - sink + 3.5 * flight.flapAmount + flight.ridgeLift + flight.thermalLift + gust+squall;

  const headingX = Math.sin(travelHeading), headingZ = -Math.cos(travelHeading);
  const xLimit = Math.max(0, world.width / 2 - MAP_MARGIN), zLimit = Math.max(0, world.depth / 2 - MAP_MARGIN);
  const surface = flightSurfaceAt(world, pilot.x, pilot.z);
  const ceiling = 11000 - world.baseElevation;
  const startY = Math.min(ceiling, Math.max(pilot.y, surface + FLIGHT_CLEARANCE));
  // A modest fraction of the wind advects free flight. Preview the resulting
  // ground track for clearance, including the crosswind, before moving.
  const air=wind??WIND;
  const drift=free ? Math.min(horizontal*.22,air.speed*(wind ? .29 : .12))*(1-.9*flight.circling) : 0;
  let vx=headingX*horizontal+air.x*drift, vz=headingZ*horizontal+air.z*drift;
  let groundSpeed=Math.hypot(vx,vz);
  const approach=free && (groundSpeed>60 || flight.approachBrake>.03) ?
    ridgeApproach(world,pilot,vx/groundSpeed,vz/groundSpeed,groundSpeed,xLimit,zLimit) : null;
  flight.approachBrake=damp(flight.approachBrake,approach?.brake??0,4,dt);
  if(approach?.brake>0){
    // Match the closure speed to the space still available for recovery.
    // A hard boost into rising ground should not end in a stationary climb.
    const before=flight.airspeed;
    const safe=Math.max(22,before*(1-approach.brake));
    flight.airspeed=damp(before,Math.min(before,safe),5.6,dt);
    const scale=flight.airspeed/before;
    vx*=scale;vz*=scale;groundSpeed*=scale;
  }
  const recoveryY = clearanceTarget(world, pilot, vx/groundSpeed, vz/groundSpeed, groundSpeed, surface, xLimit, zLimit, approach);
  const lake=free && Number.isFinite(world.sampleWaterLevel?.(pilot.x,pilot.z));
  const skim=lake && recoveryY<=surface+SOFT_CLEARANCE+.1 && pilot.pitch<.04;
  const recoveryClimb = Math.min(MAX_CLEARANCE_CLIMB,Math.max(approach?.climb??-Infinity,(recoveryY - (skim?3.6:0) - startY) / 1.05));
  const recovering = recoveryClimb > freeClimb + .2;
  const nextClimb = Math.max(freeClimb, recoveryClimb);
  const oldClimb = flight.climbRate;
  flight.climbRate = damp(oldClimb, nextClimb, recovering ? 5.5 : 2.8, dt);
  const plannedY = startY + (oldClimb + flight.climbRate) * .5 * dt;
  const endY = clamp(plannedY, surface + FLIGHT_CLEARANCE, ceiling);
  const nextX = pilot.x + vx * dt, nextZ = pilot.z + vz * dt;
  const endX = clamp(nextX, (world.centerX??0) - xLimit, (world.centerX??0) + xLimit), endZ = clamp(nextZ, -zLimit, zLimit);
  const oldY = pilot.y;
  const moved = sweepFlight(pilot, world, endX, endY, endZ, startY, ceiling, dt);
  const hardCorrection = startY !== oldY || pilot.y !== plannedY;
  flight.clearanceAssist = recovering || pilot.protected || hardCorrection && pilot.y < ceiling;
  pilot.protected = flight.clearanceAssist;
  if (flight.clearanceAssist && pilot.pitch < 0) pilot.pitch *= Math.exp(-2.4 * dt);
  if (moved < 1) flight.airspeed = Math.max(MIN_AIRSPEED, flight.airspeed - 24 * dt);
  flight.verticalSpeed = (pilot.y - oldY) / dt;
  flight.groundSpeed=groundSpeed*moved;
  flight.windDrift=drift;
  flight.turbulence=turbulence;
  flight.pressure=damp(flight.pressure,wingPressure(column,pilot)*convection+gust*.21,5,dt);
  flight.pull=damp(flight.pull,free ? clamp((flight.climbRate-oldClimb)/dt/19,0,1) : 0,6,dt);
  flight.wingLoad=damp(flight.wingLoad,clamp((flight.ridgeLift+flight.thermalLift)*.12+
    .33*turnLoad+.58*flight.pull,-.42,1),4.4,dt);
  flight.tuck=damp(flight.tuck,dive*(1-.8*flight.pull),5.8,dt);
  flight.climbReserve=Math.max(0,(flight.airspeed**2-trim**2)/19.6);
  if (hardCorrection) flight.climbRate = clamp(flight.verticalSpeed, -85, MAX_CLEARANCE_CLIMB);
  if (endX !== nextX || endZ !== nextZ) {
    pilot.edge = true;
    pilot.cruising = false;
    pauseReadouts(flight);
    return;
  }
  flight.thermalGain=flight.thermalLift>1 ? Math.max(0,flight.thermalGain+pilot.y-oldY) : 0;
  flight.skim=lake && pilot.y-surface<9 && horizontal>=18 ? flight.skim+horizontal*dt*moved : 0;
  flight.phase = flight.skim>0 ? 'skim' : flight.clearanceAssist ? 'clearance-assist' : flight.flapAmount > .35 ? 'flap' :
    dive>.45 ? 'dive' : free && slope>.08 && oldAirspeed>trim+2 ? 'pull-out' : flight.thermalLift>1 ? 'thermal' :
    flight.ridgeLift > .8 ? 'ridge-lift' : flight.ridgeLift < -.8 ? 'lee-sink' : 'glide';
}

function wrapHeading(angle) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
