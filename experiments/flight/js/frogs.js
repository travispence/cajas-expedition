// A frog chorus around the listener: unseen callers in damp ground, seeded by
// world cell so each stays put, and calling when its species is active.
//
// Fixed lighting keeps its original mix. Living Weather blends those
// parts at each caller's position, using the game's local light and rain.
//   Pristimantis (rain frog voice): dusk and night, and in drizzle.
//   Gastrotheca (marsupial frog): night, starting around dusk.
//   Hyloxalus vertebralis (Cajas rocket frog): by day, along streams and shores.
// Callers near the observer fall silent and start again after a quiet spell.

import { COVER, nonVegetated } from './scenery.js';
import { groundWeather } from './habitat-cycle.js';

const CELL = 10, RADIUS = 70, QUIET_RADIUS = 4.5;
export const FROG_SPECIES = {
  pristimantis: { latin: 'Pristimantis unistrigatus', activity: { daylight: 0, golden: .65, mist: .45, sky: 1 }, interval: [2.5, 7], reference: 2.5 },
  gastrotheca: { latin: 'Gastrotheca cuencana', activity: { daylight: 0, golden: .25, mist: .08, sky: .85 }, interval: [9, 24], reference: 3.5 },
  hyloxalus: { latin: 'Hyloxalus vertebralis', activity: { daylight: .45, golden: .3, mist: .55, sky: 0 }, interval: [5, 15], reference: 2.5 },
};
// Published elevation spans are a ceiling on where the game places
// callers. They do not establish that a frog was seen at a field stop.
// The rain-frog bank represents the group, with its own recording credits.
const elevation={pristimantis:[1500,3499],gastrotheca:[2381,3329],hyloxalus:[1742,3859]};
const rise=(x,a,b)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
export function frogActivity(caller,atmosphere,sky){
  const light=FROG_SPECIES[caller.species].activity;
  if(atmosphere!=='living')return light[atmosphere]??0;
  const air=groundWeather(sky,caller);
  if(!air)return 0;
  const day=air.day??1,gold=air.gold??0;
  const rain=air.rain??0,hail=air.hail??0,wet=air.wetness??0;
  const rest=day*light.daylight+(1-day)*light.sky;
  let active=rest+(light.golden-rest)*gold;
  // An intermittent drizzle and the wet minutes just after it favour
  // the rain-frog part. Hail and a downpour mask even nearby calls.
  const drizzle=rise(rain,.01,.18)*(1-rise(rain,.32,.66));
  const clearing=rise(wet,.07,.64)*(1-rise(rain,.02,.27));
  if(caller.species==='pristimantis'){
    const respond=Math.max(drizzle,.71*clearing);
    active+=(1-active)*respond*.68;
  }else if(caller.species==='hyloxalus'){
    active+=day*drizzle*.1;
  }
  return active*(1-rise(rain,.4,.87))*(1-rise(hail,.03,.32));
}

function hash(ix, iz, salt = 0) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(salt + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function createFrogChorus(world) {
  const cells = new Map();
  let refreshClock = 0, now = 0, lastX=0, lastZ=0;
  let sampleAt=0, lastLight;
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
    if(Number.isFinite(world.baseElevation)){
      const [floor,top]=elevation[species],level=world.baseElevation+h;
      if(level<floor || level>top)return null;
    }
    const perch=species==='gastrotheca' && cover===COVER.shrubAndHerb ? .8+.2*hash(ix,iz,7) : .06;
    return {
      id: `${ix},${iz}`, species, x, y: h + perch, z,
      // Individuals differ in keenness and pitch.
      threshold: hash(ix, iz, 4), pitch: .94 + hash(ix, iz, 5) * .12, level: .6 + hash(ix, iz, 6) * .4,
      next:0,quietUntil:0,recovery:12+13*hash(ix,iz,8),
      awake:false,sequence:9,ix,iz,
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
      cells.set(key, { cx: ix, cz: iz, caller });
    }
  }
  // Returns the callers that call this frame.
  function update(dt, { listener, observer = listener, atmosphere = 'daylight' }) {
    now += dt;
    const ground = world.sampleHeight(listener.x, listener.z);
    // Too high to hear frogs: skip the work until the listener comes down.
    if (listener.y - ground > 60) {
      if(cells.size)cells.clear();
      refreshClock=0;
      return [];
    }
    refreshClock -= dt;
    if (refreshClock <= 0 || (listener.x-lastX)**2+(listener.z-lastZ)**2>12**2) {
      lastX=listener.x;lastZ=listener.z;
      refreshClock=.5;refresh(listener);
    }
    // Local light changes far more slowly than the observer moves.
    // Refresh the mix at 8 Hz, keeping contact checks on each update.
    const sample=now>=sampleAt || atmosphere!==lastLight;
    if(sample){sampleAt=now+.125;lastLight=atmosphere;}
    const calls = [];
    for (const { caller } of cells.values()) {
      if (!caller) continue;
      if((caller.x-observer.x)**2+(caller.z-observer.z)**2<QUIET_RADIUS**2)
        caller.quietUntil=now+caller.recovery;
      if(sample || caller.activity===undefined)caller.activity=frogActivity(caller,atmosphere,world.livingSky);
      const activity=caller.activity;
      if(activity<=caller.threshold*.9){
        caller.awake=false;
        continue;
      }
      const [short,long]=FROG_SPECIES[caller.species].interval;
      // When a shower passes, avoid triggering every overdue clip on
      // the same frame. Each cell has its own repeatable cadence.
      if(!caller.awake){
        caller.awake=true;
        caller.next=Math.max(caller.next,now+long*hash(caller.ix,caller.iz,caller.sequence++));
      }
      if(now<caller.quietUntil || now<caller.next)continue;
      calls.push(caller);
      caller.next=now+(short+(long-short)*hash(caller.ix,caller.iz,caller.sequence++))/(.6+activity*.8);
    }
    return calls;
  }
  function diagnostics(atmosphere) {
    const callers = {}, active = {};
    for (const { caller } of cells.values()) {
      if (!caller) continue;
      callers[caller.species] = (callers[caller.species] ?? 0) + 1;
      if (frogActivity(caller,atmosphere,world.livingSky) > caller.threshold * .9) active[caller.species] = (active[caller.species] ?? 0) + 1;
    }
    return { callers, active };
  }
  function audible(caller){
    return caller.awake && now>=caller.quietUntil && cells.get(caller.id)?.caller===caller;
  }
  return { update, diagnostics, audible, get callers() { return [...cells.values()].map(c => c.caller).filter(Boolean); } };
}
