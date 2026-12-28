import { SPECIES, SPECIES_ORDER, speciesCard } from '../birds.js';
import { FAUNA, MANDATORY, profileFor } from './species.js';
import { bearing, habitatName, placementProfile, planGroup } from './placement.js';

// Keep the live animal as the selection. Indexes into a flock or a draw pool
// can change as individuals leave the area or disappear under water.
export function createWildlifeGuide({world, birds, fauna, lagoon, observer}) {
  const sources = [fauna.watch, lagoon.watch, birds];
  const ids = new WeakMap();
  let serial = 0, speed = 1, busy = false;
  const id = t => {
    if (!ids.has(t)) ids.set(t,++serial);
    return ids.get(t);
  };
  const source = t => t?.site ? lagoon.watch : t?.profile ? fauna.watch : birds;
  const alive = t => !!t && birds.enabled && source(t).alive(t);
  const kind = t => t.speciesId ?? t.kind;
  const card = k => k === 'condor' ? birds.condorCard : birds.trailCard?.(k) ?? (SPECIES[k] ? speciesCard(k) : profileFor(k));
  const placed = () => [...fauna.animals.filter(t=>t.source==='lab'),...birds.placed];
  const range = (from,t) => Math.hypot(t.x-from.x,t.z-from.z);
  const roster = [...MANDATORY,...SPECIES_ORDER,'condor'];
  const occupied = () => [
    ...fauna.animals,
    ...fauna.food.plants.map(p=>({x:p.x,z:p.z,spacing:2.8})),
    ...[...birds.targets(observer()),...lagoon.watch.targets()].filter(t=>!t.isSoarer && !birds.trailCard?.(t.kind) && t.mode!=='air')
      .map(t=>({x:t.x,z:t.z,spacing:placementProfile(kind(t)).spacing})),
  ];
  const origin = t => t.profile?.catalog ? 'Library preview' : t.source === 'lab' ? 'Placed' :
    t.site?.name ?? (t.encounter === 'meadow' ? 'Toreadora meadow' : 'Field');
  const title = t => [card(kind(t)).name,t.member?.role].filter(Boolean).join(' · ');
  function list() {
    if (!birds.enabled) return [];
    const from = observer();
    const animals = sources.flatMap(s=>s.targets(from)).filter(alive);
    // A placed diver still occupies a slot. Keep it available for removal
    // or surfacing, even though it cannot appear in a photograph.
    for (const b of birds.placed) if (b.mode==='under' && alive(b)) animals.push(b);
    for (const a of animals) id(a);
    return animals.sort((a,b)=>range(from,a)-range(from,b) || id(a)-id(b));
  }
  function companions(t) {
    if (t.encounter === 'meadow') return fauna.meadowAnimals();
    if (t.batch) return placed().filter(a=>a.batch === t.batch && alive(a));
    if (t.site) return t.site.flock.filter(alive);
    return (t.herd ?? t.flock ?? []).filter(alive);
  }
  // Preserve a stable cycle when animals walk past each other. The meadow
  // and placements have their own casts. A lone animal can step into the
  // wider population, including other kinds of animal.
  function cycle(t, previous=[]) {
    const group = companions(t);
    if (group.length>1 || t.encounter === 'meadow') return group;
    const all = list();
    const live = new Set(all);
    const keep = previous.filter(a=>live.has(a));
    const seen = new Set(keep);
    return keep.concat(all.filter(a=>!seen.has(a)));
  }
  function setSpeed(value) {
    if (![0,.1,.25,.5,1].includes(value)) return;
    speed = value;
    fauna.paused = value === 0;
    for (const s of sources) if (s !== fauna.watch || value) s.setTimeScale(value);
  }
  function setCalm(value) { for (const s of sources) s.setCalm(value); }
  function command(t,action) {
    if (!alive(t)) return 'That animal has moved away. Choose another in the guide.';
    if (!source(t).trigger(t,action)) {
      if (action==='feed' && t.kind==='andean-guan') return 'Wait for the guan to settle by the fruit.';
      if (action==='feed') return 'No reachable puya is free. Try Bear and puya under Place.';
      if (action==='perch' || action==='lookout') return 'No free perch nearby. Try another bird.';
      if (action==='walk' || action==='run') return 'No clear path. Try another patch of ground.';
      if (action==='swim') return 'No clear swimming route. Try a more open stretch of water.';
      return 'The animal has changed activity. Choose an available action.';
    }
    if (speed === 0) setSpeed(1);
    return '';
  }
  const space = n => {
    const free = Math.max(0,fauna.cap-placed().length);
    return n > free ? `Only ${free} of ${fauna.cap} places free. Remove animals or raise the limit under Lab settings.` : '';
  };
  async function run(task) {
    if (busy) return {error:'Still preparing the last encounter.'};
    if (!birds.enabled) return {error:'Wildlife is unavailable. Check daylight and wildlife settings.'};
    busy = true;
    try { return await task(); }
    catch (e) { return {error:e.message || 'Could not load that encounter. Try another species.'}; }
    finally { busy = false; }
  }
  function plan(k,count,preferred) {
    const spec = placementProfile(k);
    if (k==='condor' || !Number.isInteger(count) || count < 1 || count > spec.max)
      return {error:'Choose a valid species and group size.'};
    const error = space(count);
    if (error) return {error};
    const from = observer();
    const group = planGroup(world,from,Array(count).fill(spec),occupied(),preferred);
    if (!group) return {error:['water','shore'].includes(spec.habitat)
      ? 'No suitable '+habitatName[spec.habitat].toLowerCase()+' nearby. Try a smaller group or move closer to a lake.'
      : 'No clear patch within 300 m for this group. Try gentler ground or reduce the group size.'};
    return {...group,location:bearing(from,group.spots[0]),habitat:habitatName[spec.habitat]};
  }
  function place(k,count,preferred,model={}) {
    return run(async()=>{
      await fauna.ready;
      const result = plan(k,count,preferred);
      if (result.error) return result;
      const {centre,spots} = result;
      if (SPECIES[k]) return birds.stage(k,spots);
      const home = {...centre,r:FAUNA[k]?.cohesion || 18};
      return fauna.stage(spots.map(({x,z})=>({x,z,...model,home,speciesId:k})));
    });
  }
  function encounter(name, species) {
    return run(async()=>{
      if (name==='teals' || name==='meadow') {
        const t = await (name==='teals' ? lagoon.watchFlock() : fauna.meadow(species));
        return t ? {animals:[t]} : {error:'No animals available here right now. Try another encounter.'};
      }
      const from = observer(), n = name==='mixed' ? 7 : name==='pair' ? 2 : 1;
      const error = space(n);
      if (error) return {error};
      await fauna.ready;
      return name==='mixed' ? fauna.presetGrazing(from,from.heading,occupied()) :
        fauna.presetBearPuya(from,from.heading,{bears:n,occupied:occupied()});
    });
  }
  function remove(t) {
    if (busy || t.source !== 'lab') return;
    if (t.profile) fauna.remove(t);
    else birds.removeStaged(t);
    if (!fauna.animals.some(a=>a.source==='lab' && a.speciesId==='bear')) fauna.food.clear('Wildlife Lab');
  }
  function clear() {
    if (busy) return;
    birds.clearStaged();
    fauna.removeAll('lab');
    fauna.food.clear('Wildlife Lab');
  }
  function reset() {
    return run(async()=>{
      const result = await fauna.reset();
      if (result?.error) return result;
      return birds.clearStaged(true) ?? {};
    });
  }
  return { roster, source, id, kind, card, title, origin, alive, list, cycle, placed, plan, place, encounter,
    command, clear, remove, reset, setSpeed, setCalm, get speed(){return speed;},
    get calm(){return birds.calm;}, get busy(){return busy;} };
}
