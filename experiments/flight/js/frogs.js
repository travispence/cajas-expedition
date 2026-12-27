// A frog chorus around the listener: unseen callers in damp ground, seeded by
// world cell so each stays put, and calling when its species is active.
//
// Flight World has no clock, so activity follows the light settings, a game
// approximation of each species' habits:
//   Pristimantis unistrigatus (rain frog): dusk and night, and in drizzle.
//   Gastrotheca (marsupial frog): night, starting around dusk.
//   Hyloxalus vertebralis (Cajas rocket frog): by day, along streams and shores.
// Callers near the observer fall silent and start again after a quiet spell.

import { COVER, nonVegetated } from './scenery.js';

const CELL = 10, RADIUS = 70, QUIET_RADIUS = 4.5;
export const FROG_SPECIES = {
  pristimantis: { latin: 'Pristimantis unistrigatus', activity: { daylight: 0, golden: .65, mist: .45, sky: 1 }, interval: [2.5, 7], reference: 2.5 },
  gastrotheca: { latin: 'Gastrotheca cuencana', activity: { daylight: 0, golden: .25, mist: .08, sky: .85 }, interval: [9, 24], reference: 3.5 },
  hyloxalus: { latin: 'Hyloxalus vertebralis', activity: { daylight: .45, golden: .3, mist: .55, sky: 0 }, interval: [5, 15], reference: 2.5 },
};
const rand = (a, b) => a + Math.random() * (b - a);
function hash(ix, iz, salt = 0) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(salt + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function createFrogChorus(world) {
  const cells = new Map();
  let refreshClock = 0, now = 0;
  const near = (x, z, r) => [[r, 0], [-r, 0], [0, r], [0, -r]].some(([dx, dz]) => world.sampleWater(x + dx, z + dz));

  function callerAt(ix, iz) {
    if (hash(ix, iz) > .55) return null;
    const x = (ix + hash(ix, iz, 1)) * CELL, z = (iz + hash(ix, iz, 2)) * CELL;
    if (Math.abs(x - (world.centerX ?? 0)) > world.width / 2 - 60 || Math.abs(z) > world.depth / 2 - 60 || world.sampleWater(x, z)) return null;
    const cover = world.sampleCoverClass?.(x, z) ?? COVER.unclassified;
    if (nonVegetated(cover)) return null;
    const shore = near(x, z, 5), damp = shore || near(x, z, 16);
    const h = world.sampleHeight(x, z);
    const steep = Math.abs(world.sampleHeight(x + 4, z) - h) + Math.abs(world.sampleHeight(x, z + 4) - h) > 1.4;
    const roll = hash(ix, iz, 3);
    // Shores hold all three; damp ground mostly rain frogs; shrubs and woods
    // some rain frogs; open turf only the odd one.
    let species = null;
    if (shore) species = roll < .38 ? 'gastrotheca' : roll < (steep ? .62 : .82) ? 'pristimantis' : 'hyloxalus';
    else if (damp) species = roll < .55 ? 'pristimantis' : roll < (steep ? .75 : .62) ? 'hyloxalus' : null;
    else if (cover === COVER.shrubAndHerb || cover === COVER.nativeForest) species = roll < .3 ? 'pristimantis' : null;
    else species = roll < .07 ? 'pristimantis' : null;
    if (!species) return null;
    return {
      id: `${ix},${iz}`, species, x, y: h + .06, z,
      // Individuals differ in keenness and pitch.
      threshold: hash(ix, iz, 4), pitch: .94 + hash(ix, iz, 5) * .12, level: .6 + hash(ix, iz, 6) * .4,
      next: 0, quietUntil: 0,
    };
  }
  function refresh(listener) {
    const cx = Math.floor(listener.x / CELL), cz = Math.floor(listener.z / CELL), reach = Math.ceil(RADIUS / CELL);
    for (const [key, cell] of cells) {
      if (Math.hypot(cell.cx * CELL - listener.x, cell.cz * CELL - listener.z) > RADIUS + 25) cells.delete(key);
    }
    for (let iz = cz - reach; iz <= cz + reach; iz++) for (let ix = cx - reach; ix <= cx + reach; ix++) {
      const key = `${ix},${iz}`;
      if (cells.has(key) || Math.hypot(ix * CELL - listener.x, iz * CELL - listener.z) > RADIUS) continue;
      const caller = callerAt(ix, iz);
      if (caller) caller.next = now + rand(0, FROG_SPECIES[caller.species].interval[1]);
      cells.set(key, { cx: ix, cz: iz, caller });
    }
  }
  // Returns the callers that call this frame.
  function update(dt, { listener, observer = listener, atmosphere = 'daylight' }) {
    now += dt;
    const ground = world.sampleHeight(listener.x, listener.z);
    // Too high to hear frogs: skip the work until the listener comes down.
    if (listener.y - ground > 60) return [];
    refreshClock -= dt;
    if (refreshClock <= 0) { refreshClock = .5; refresh(listener); }
    const calls = [];
    for (const { caller } of cells.values()) {
      if (!caller) continue;
      const spec = FROG_SPECIES[caller.species], activity = spec.activity[atmosphere] ?? 0;
      // At low activity only the keenest individuals call.
      if (activity <= caller.threshold * .9) continue;
      if (Math.hypot(caller.x - observer.x, caller.z - observer.z) < QUIET_RADIUS) caller.quietUntil = now + rand(12, 25);
      if (now < caller.quietUntil || now < caller.next) continue;
      calls.push(caller);
      caller.next = now + rand(spec.interval[0], spec.interval[1]) / (.6 + activity * .8);
    }
    return calls;
  }
  function diagnostics(atmosphere) {
    const callers = {}, active = {};
    for (const { caller } of cells.values()) {
      if (!caller) continue;
      callers[caller.species] = (callers[caller.species] ?? 0) + 1;
      if ((FROG_SPECIES[caller.species].activity[atmosphere] ?? 0) > caller.threshold * .9) active[caller.species] = (active[caller.species] ?? 0) + 1;
    }
    return { callers, active };
  }
  return { update, diagnostics, get callers() { return [...cells.values()].map(c => c.caller).filter(Boolean); } };
}
