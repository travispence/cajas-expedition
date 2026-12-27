/** Accessible flight model. Positions are in metres and velocities in m/s. */
export const FLIGHT_CLEARANCE = 3;

const MIN_AIRSPEED = 8;
const MAX_AIRSPEED = 450;
const MAP_MARGIN = 75;
const SOFT_CLEARANCE = 8;
const MAX_CLEARANCE_CLIMB = 55;
// A steady southwesterly for the simulation. Wind flowing uphill rises, while
// wind over the lee slope sinks. This flow is separate from the camera heading.
const WIND = { x: .8, z: -.6, speed: 12 };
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
    turnBank: 0,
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

function ridgeAirAt(world, x, y, z, wind=WIND) {
  const clearance = y - airSurfaceAt(world, x, z);
  const heightFade = clamp((400 - clearance) / 360, 0, 1);
  if (!heightFade) return 0;
  const dx = wind.x * RIDGE_SAMPLE, dz = wind.z * RIDGE_SAMPLE;
  const slope = (airSurfaceAt(world, x + dx, z + dz) - airSurfaceAt(world, x - dx, z - dz)) / (2 * RIDGE_SAMPLE);
  return clamp(slope * wind.speed, -3.3, 4.8) * heightFade * heightFade * (3 - 2 * heightFade);
}

function pauseReadouts(flight) {
  flight.phase = 'paused';
  flight.verticalSpeed = flight.ridgeLift = flight.flapAmount = 0;
  flight.clearanceAssist = false;
  flight.turnBank = 0;
}

function clearanceTarget(world, pilot, dx, dz, speed, surface, xLimit, zLimit) {
  const distance = clamp(speed * 1.15, 12, 150);
  let highest = surface;
  for (const fraction of [.1, .25, .5, .75, 1]) {
    const x = clamp(pilot.x + dx * distance * fraction, (world.centerX??0) - xLimit, (world.centerX??0) + xLimit);
    const z = clamp(pilot.z + dz * distance * fraction, -zLimit, zLimit);
    highest = Math.max(highest, flightSurfaceAt(world, x, z));
  }
  return highest + SOFT_CLEARANCE;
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
  const bank = -.46 * turn;
  pilot.bank = damp(pilot.bank, bank, 4.8, dt);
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
  flight.turnBank = damp(flight.turnBank, bank, 4.8, dt);
  const turnAuthority = clamp(28 / oldAirspeed, .55, 1.16);
  const headingChange = -(oldBank + flight.turnBank) * .5 * 1.55 * turnAuthority * dt;
  const travelHeading = pilot.heading + headingChange * .5;
  pilot.heading = wrapHeading(pilot.heading + headingChange);
  pilot.pitch = clamp(oldPitch + pitchInput * .49 * dt, -.88, .72);
  const boost = !!input.boost;
  const free = input.thermalLift !== undefined;
  const sky=free ? world.livingSky : null;
  const wind=sky?.wind;
  const convection=sky?.convection??1;
  flight.windTime+=dt;
  flight.thermalLift=damp(flight.thermalLift,(input.thermalLift||0)*convection,2.4,dt);
  const liftControl = clamp(input.lift || 0, -1, 1);
  const targetSpeed = clamp(pilot.speed, 8, 120) * (boost ? 3.5 : 1);
  flight.flapAmount = damp(flight.flapAmount, Number(!!input.flap), input.flap ? 4 : 2.6, dt);

  // Pitch climbs spend speed and dives gain it, with limited assistance from
  // the speed setting so the bird remains easy to fly across the whole map.
  const slope = Math.sin(pilot.pitch);
  const turnLoad = (flight.turnBank / .46) ** 2;
  const tradedSpeed = 6.2 * slope + 1.4 * liftControl;
  const poweredSpeed = 2.25 * flight.flapAmount - tradedSpeed - .6 * turnLoad;
  // A tucked dive sheds drag. Carry the energy through the pull-out,
  // then lose it faster in a climbing turn. Guided legs retain their trim.
  const dive = free ? clamp((-slope-.10)*2.6,0,1) : 0;
  const carry = free && oldAirspeed>targetSpeed+1 && slope<=.06 && !boost;
  const speedResponse = boost ? .53 : carry ? .18+.075*turnLoad : .43;
  const speed = damp(oldAirspeed, targetSpeed + (poweredSpeed+2.1*dive) / speedResponse, speedResponse, dt);
  flight.airspeed = clamp(speed, MIN_AIRSPEED, MAX_AIRSPEED);
  const horizontal = (oldAirspeed + flight.airspeed) * .5 * Math.cos((oldPitch + pilot.pitch) * .5);
  flight.ridgeLift = damp(flight.ridgeLift, ridgeAirAt(world, pilot.x, pilot.y, pilot.z,wind), 2.2, dt);
  const sink = .72 + .015 * flight.airspeed + .74 * turnLoad;
  const commandedClimb = .85 * slope * flight.airspeed + (liftControl >= 0 ? 8 : 10) * liftControl;
  // Spatial gusts gather over the lee slope and at a thermal's rim.
  // A small vertical component leaves heading and assisted routes predictable.
  const turbulence=free ? Math.min(1,Math.max(0,-flight.ridgeLift)*.3+
    Math.min(flight.thermalLift,9-flight.thermalLift)*.2) : 0;
  const gust=turbulence*(.83*Math.sin(pilot.x*.046+flight.windTime*1.8)
    +.44*Math.sin(pilot.z*.085-flight.windTime*2.3));
  const squall=wind ? (wind.gust-.57)*3.2*sky.cover*(1-sky.aloft)-.75*sky.rainHere : 0;
  const freeClimb = clamp(commandedClimb, -83, 44) - sink + 3.5 * flight.flapAmount + flight.ridgeLift + flight.thermalLift + gust+squall;

  const headingX = Math.sin(travelHeading), headingZ = -Math.cos(travelHeading);
  const xLimit = Math.max(0, world.width / 2 - MAP_MARGIN), zLimit = Math.max(0, world.depth / 2 - MAP_MARGIN);
  const surface = flightSurfaceAt(world, pilot.x, pilot.z);
  const ceiling = 11000 - world.baseElevation;
  const startY = Math.min(ceiling, Math.max(pilot.y, surface + FLIGHT_CLEARANCE));
  // A modest fraction of the wind advects free flight. Preview the resulting
  // ground track for clearance, including the crosswind, before moving.
  const drift=wind ? Math.min(horizontal*.22,wind.speed*.29) : 0;
  const vx=headingX*horizontal+(wind?.x??0)*drift, vz=headingZ*horizontal+(wind?.z??0)*drift;
  const groundSpeed=Math.hypot(vx,vz);
  const recoveryY = clearanceTarget(world, pilot, vx/groundSpeed, vz/groundSpeed, groundSpeed, surface, xLimit, zLimit);
  const lake=free && Number.isFinite(world.sampleWaterLevel?.(pilot.x,pilot.z));
  const skim=lake && recoveryY<=surface+SOFT_CLEARANCE+.1 && pilot.pitch<.04;
  const recoveryClimb = Math.min(MAX_CLEARANCE_CLIMB, (recoveryY - (skim?3.6:0) - startY) / 1.05);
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
    dive>.45 ? 'dive' : flight.thermalLift>1 ? 'thermal' :
    flight.ridgeLift > .8 ? 'ridge-lift' : flight.ridgeLift < -.8 ? 'lee-sink' : 'glide';
}

function wrapHeading(angle) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
