// Behaviour and movement for the Wildlife Lab's large animals.
//
// think() runs a few times a second and chooses the state; step() runs every
// frame and turns the state into movement and a semantic action. World
// movement has one owner per animal: models from the procedural library move
// themselves and are steered here; glTF and articulated models are moved by
// move() below, which follows the terrain and avoids water, rocks and steep
// ground.
//
// Interruption priority: flee > alert > manual request > routine activity.

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrap = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const rand = (a, b) => a + Math.random() * (b - a);
const headingTo = (dx, dz) => Math.atan2(dx, -dz);
export const THINK_INTERVAL = .2;

// Minimum time in each state before a routine (non-interrupt) change.
const MIN_TIME = { idle: 1, wander: 1.5, graze: 3, scan: 1.5, forage: 3, rest: 6, approach: 1, align: .4, investigate: 1, manipulate: 1, feed: 2, alert: 2, flee: 2, manual: .5 };
const FEEDING = new Set(['approach', 'align', 'investigate', 'manipulate', 'feed']);
export const STATE_LABELS = {
  shelter: 'moving to shelter', hunker: 'waiting out the squall',
  follow: 'catching up with the doe', groom: 'washing its face', thump: 'thumping a warning', idle: 'standing', wander: 'walking', graze: 'grazing', scan: 'head up, looking around', forage: 'sniffing along the ground',
  rest: 'resting', approach: 'approaching a Puya', align: 'lining up with the Puya', investigate: 'investigating the Puya',
  manipulate: 'parting the leaves', feed: 'eating the Puya heart', alert: 'alert, watching you', flee: 'fleeing', manual: 'requested action',
};

export function enter(a, state, ctx, extra = {}) {
  leave(a, ctx);
  if (state==='fly') a.landing=false;
  a.state = state; a.stateT = 0; a.stateMin = (MIN_TIME[state] ?? 1) * a.vary.timing;
  a.duration = extra.duration ?? Infinity; a.target = extra.target ?? null;
  a.stuckT = 0; a.bestDist = Infinity;
  Object.assign(a, extra.set ?? {});
}
// Cleanup whenever a state ends: stop poses, free the food reservation unless
// the feeding sequence continues, clear any head tracking.
function leave(a, ctx) {
  a.visual.stopAction?.();
  a.visual.lookAt?.(null);
  a.acting = null;
}
function abandonFood(a, ctx, reason) {
  if (a.meal) {
    const meal = a.meal, plant = a.plant;
    if (meal.state.broken) {
      plant.scraps = meal.debris;
      plant.scrapTime = meal.time;
    }
    meal.dispose({ keepDebris: meal.state.broken });
    a.meal = null;
    a.contact = null; a.contactDistance = undefined;
  }
  if (a.plant) ctx.food.release(a.plant, a.id);
  a.plant = null; a.approach = null; a.feedLog?.push(reason);
}

/* ------------------------------------------------------------------ think */
export function think(a, ctx) {
  const p = a.profile, o = ctx.observer;
  const dist = o ? Math.hypot(a.x - o.x, a.z - o.z) : Infinity;
  const closing = o ? ((o.vx ?? 0) * (a.x - o.x) + (o.vz ?? 0) * (a.z - o.z)) / Math.max(dist, .1) : 0;
  a.observerDistance = dist;
  // A hiker passing under a bird cannot trigger a running gait in midair.
  if (a.state==='fly') {
    if (!a.landing && a.stateT>a.duration) beginLanding(a);
    else if (a.landing && a.stateT>a.duration+.6 &&
        (a.visual.animal?.state.grounded || a.stateT>a.duration+30))
      enter(a,'scan',ctx,{duration:rand(2,4)});
    return;
  }
  const threat = !ctx.calm && dist < Infinity;
  if (a.warningAt && now(ctx) >= a.warningAt) {
    a.warningAt = 0;
    if (!['alert','flee','thump'].includes(a.state)) goAlert(a, ctx);
  }
  if (threat) {
    // Approaching fast makes an animal react sooner.
    const k = a.vary.wary * (closing > 1.2 ? 1.3 : 1);
    if (a.state !== 'flee' && dist < p.flee.enter * k) {
      goFlee(a, ctx);
      // Only a direct startle propagates. One frightened animal cannot
      // repeatedly re-trigger its neighbours after the hiker has gone.
      if (a.speciesId === 'deer' || a.speciesId === 'rabbit') {
        for (const other of a.herd ?? []) {
          if (other === a || other.removed || other.state === 'flee') continue;
          const gap = Math.hypot(other.x-a.x, other.z-a.z);
          if (gap < p.cohesion*1.6) other.alarmAt = now(ctx) + .13 + gap*.025;
        }
      }
      return;
    }
    if (a.alarmAt && now(ctx) >= a.alarmAt) {
      const fresh = now(ctx)-a.alarmAt < 1;
      a.alarmAt = 0;
      if (fresh && a.state !== 'flee' && dist < p.alert.exit) { goFlee(a, ctx); return; }
    }
    if (a.state !== 'flee' && a.state !== 'alert' && a.state !== 'thump' && dist < p.alert.enter * k && now(ctx) > (a.alertCooldownUntil ?? 0)) { goAlert(a, ctx); return; }
  }
  // Hysteresis: leave flight and alertness only well beyond the entry distance.
  if (a.state === 'flee') {
    // The motor releases its target for the last 30 cm, which can clear
    // its own arrived flag before the next behaviour decision.
    const reached = !a.target || a.arrived || Math.hypot(a.x-a.target.x,a.z-a.target.z)<.3;
    if ((!threat || dist > p.flee.exit) && a.stateT > a.stateMin) goAlert(a, ctx);
    else if (threat && dist <= p.flee.exit && (reached || a.blocked > .4)) goFlee(a, ctx);
    return;
  }
  if (a.state === 'alert') {
    if (!threat || dist > p.alert.exit) {
      a.calmT = (a.calmT ?? 0) + THINK_INTERVAL;
      if (a.calmT > 2 && a.stateT > a.stateMin) { a.alertCooldownUntil = now(ctx) + 3; resume(a, ctx); }
    } else a.calmT = 0;
    return;
  }
  if (a.state === 'thump') {
    if (a.stateT > a.duration) enter(a, 'alert', ctx);
    return;
  }
  if (a.state === 'manual') {
    if(a.manual?.action==='graze'){
      if(shelterFromRain(a,ctx))return;
      const spot=a.manual.target;
      if(spot && Math.hypot(spot.x-a.x,spot.z-a.z)<.42){
        a.manual.target=null;
        a.manual.speed=0;
        a.stateT=0;
      }
      const bite=a.lastBite;
      if(!spot && bite && bite!==a.manual.before && Math.hypot(a.x-bite.x,a.z-bite.z)<1.7 && ctx.world.habitats?.forage(bite.x,bite.z)<.16){
        resume(a,ctx);
        return;
      }
    }
    if (a.stateT > a.duration) resume(a, ctx);
    return;
  }
  if (a.member?.role === 'Fawn' && followDoe(a, ctx)) return;
  if (a.meal) { ctx.food.renew(a.plant, a.id); return; }
  if (FEEDING.has(a.state)) { thinkFeeding(a, ctx); return; }
  if (p.plan==='ground' && shelterFromRain(a,ctx)) return;
  if (a.state==='graze' && a.lastBite && ctx.world.habitats?.forage(a.lastBite.x,a.lastBite.z)<.21)
    a.duration=Math.min(a.duration,a.stateMin);
  if (a.stateT < a.stateMin) return;
  if (a.stateT > a.duration || a.state === 'idle' || (a.state === 'wander' && !a.target)) chooseActivity(a, ctx);
}
// A short move, with the same walkability, spacing and path checks as a
// normal foraging bout. If there is no better cover, settle where we are.
function shelterFromRain(a,ctx){
  const sky=ctx.world.livingSky;
  const waiting=a.state==='shelter'||a.state==='hunker';
  if(!sky || sky.cover<(waiting ? .42 : .59)){
    if(waiting)resume(a,ctx);
    return waiting;
  }
  if(a.state==='hunker')return true;
  if(a.state==='shelter'){
    if(!a.target || a.stateT>=a.duration || a.blocked>.45 || Math.hypot(a.x-a.target.x,a.z-a.target.z)<.45)
      enter(a,'hunker',ctx);
    return true;
  }
  if(a.stateT<.85*a.vary.timing)return false;
  const {world}=ctx,p=a.profile;
  const score=(x,z)=>{
    const upwind=world.sampleHeight(x-sky.wind.x*7,z-sky.wind.z*7)-world.sampleHeight(x,z);
    return (world.canopyCover?.(x,z)??0)+.38*clamp(upwind/2,0,1);
  };
  let best=score(a.x,a.z)+.095,target=null;
  for(let i=0;i<12;i++){
    const heading=i*2.4+a.heading,d=(i<6?3:7)*Math.min(1,p.speeds.walk);
    const x=a.x+Math.sin(heading)*d,z=a.z-Math.cos(heading)*d;
    if(Math.hypot(x-a.home.x,z-a.home.z)>a.home.r || !ctx.walkable(x,z,p))continue;
    if(a.herd?.some(m=>m!==a && !m.removed && Math.hypot(x-m.x,z-m.z)<p.spacing))continue;
    const value=score(x,z)-.009*d;
    if(value>best && ctx.pathClear(a.x,a.z,x,z,p)){target={x,z};best=value;}
  }
  enter(a,target?'shelter':'hunker',ctx,{target,duration:target?10:Infinity});
  return true;
}
function beginLanding(a) {
  a.duration = a.stateT;
  a.landing = true;
  a.acting = null;
}
const now = ctx => ctx.food.now;
function resume(a, ctx) { enter(a, 'idle', ctx, { duration: rand(.5, 1.5) }); }

// Stay near the doe, leaving a gap between the two animals. Keep the
// destination steady between decisions so the gait can actually settle.
function followDoe(a, ctx) {
  const doe = a.herd?.find(m => !m.removed && m.member?.role === 'Doe');
  const d = doe ? Math.hypot(doe.x-a.x,doe.z-a.z) : 0;
  if (d > (a.state === 'follow' ? 2.2 : 4)) {
    const target = {x:doe.x + 1.45*(a.x-doe.x)/d, z:doe.z + 1.45*(a.z-doe.z)/d};
    if (ctx.pathClear(a.x,a.z,target.x,target.z,a.profile)) {
      if (a.state !== 'follow') enter(a,'follow',ctx,{target});
      else if (Math.hypot(a.target.x-target.x,a.target.z-target.z) > .7) a.target = target;
      return true;
    }
  }
  if (a.state === 'follow') resume(a,ctx);
  return false;
}

function goAlert(a, ctx, reason = 'interrupted: alert') {
  if (FEEDING.has(a.state)) abandonFood(a, ctx, reason);
  if (a.speciesId === 'rabbit' && a.state !== 'flee') enter(a, 'thump', ctx, {duration:1.45});
  else enter(a, 'alert', ctx);
  a.calmT = 0;
}
function goFlee(a, ctx) {
  if (FEEDING.has(a.state)) abandonFood(a, ctx, 'interrupted: fled');
  const o = ctx.observer, away = headingTo(a.x - o.x, a.z - o.z);
  let target = null;
  for (let i = 0; i < 12 && !target; i++) {
    const rabbit = a.speciesId === 'rabbit';
    const h = away + rand(-.7, .7) * (1 + i / 6);
    const d = (rabbit ? rand(5, 10) : rand(30, 50)) * (i > 6 ? .45 : 1);
    const x = a.x + Math.sin(h) * d, z = a.z - Math.cos(h) * d;
    if (ctx.walkable(x, z, a.profile) && ctx.pathClear(a.x, a.z, x, z, a.profile)) target = { x, z };
  }
  a.arrived = false; a.blocked = 0; a.alarmAt = 0;
  enter(a, 'flee', ctx, { target });
}

// Pick a stance for a bite, turning first and taking a short walk only
// if the muzzle can't reach any grass here. Probe both sides of the bite
// so a small change in pose won't put the nose back over the path.
function grassAhead(world,x,z,heading,reach){
  const px=x+Math.sin(heading)*reach, pz=z-Math.cos(heading)*reach;
  return world.canGraze(px,pz) && world.habitats.forage(px,pz)>=.25;
}
function grazingStance(a,ctx){
  const reach=a.profile.body*.52;
  for(const step of [0,1.35,2.7,4]){
    for(let i=0;i<16;i++){
      const face=a.heading+Math.ceil(i/2)*(i%2 ? 1 : -1)*Math.PI/8;
      const x=a.x+Math.sin(face)*step,z=a.z-Math.cos(face)*step;
      if(!grassAhead(ctx.world,x,z,face,reach) ||
         !grassAhead(ctx.world,x,z,face,.6*reach) ||
         !grassAhead(ctx.world,x,z,face,1.35*reach))continue;
      if(step && (!ctx.walkable(x,z,a.profile) || !ctx.pathClear(a.x,a.z,x,z,a.profile)))continue;
      return {face,target:step ? {x,z}:null};
    }
  }
}
function chooseActivity(a, ctx) {
  const p = a.profile, w = p.weights, roll = Math.random();
  const pick = list => { let r = roll * list.reduce((s, [, v]) => s + v, 0); for (const [k, v] of list) if ((r -= v) <= 0) return k; return list[0][0]; };
  let next = pick(Object.entries(w).filter(([k]) => k !== 'food' || p.feeding));
  if(next==='graze' && ctx.world.habitats && p.diet?.grass &&
     (ctx.world.canGraze ? !grassAhead(ctx.world,a.x,a.z,a.heading,p.body*.52) :
       ctx.world.habitats.forage(a.x,a.z)<.32))next='wander';
  if (next === 'food' && now(ctx) < (a.foodCooldownUntil ?? 0)) next = 'wander';
  if (next === 'food') { if (seekFood(a, ctx)) return; next = 'forage'; }
  if (next === 'wander') {
    const target = wanderTarget(a, ctx);
    enter(a, 'wander', ctx, { target, duration: rand(...p.activities.wander) * a.vary.timing });
  } else enter(a, next, ctx, { duration: rand(...(p.activities[next] ?? [4, 8])) * a.vary.timing });
}
function wanderTarget(a, ctx) {
  const p = a.profile;
  // Herding species stay near their group; others range around home.
  let cx = a.home.x, cz = a.home.z, r = a.home.r;
  const mates = a.herd?.filter(m => m !== a && !m.removed);
  if (mates?.length && p.cohesion) {
    cx = mates.reduce((s, m) => s + m.x, 0) / mates.length; cz = mates.reduce((s, m) => s + m.z, 0) / mates.length; r = p.cohesion;
  }
  for (let i = 0; i < 12; i++) {
    const h = Math.random() * TAU, d = Math.sqrt(Math.random()) * r;
    const x = cx + Math.sin(h) * d, z = cz - Math.cos(h) * d;
    if (Math.hypot(x - a.x, z - a.z) < (a.speciesId === 'rabbit' ? .6 : 2)) continue;
    if (mates?.some(m => Math.hypot(m.x-x,m.z-z) < p.spacing*.72)) continue;
    if (p.diet?.grass && ctx.world.habitats?.forage(x,z)<.45 && i<9) continue;
    if (a.member && Math.hypot(x-a.home.x,z-a.home.z) > a.home.r && Math.hypot(x-a.home.x,z-a.home.z) >= Math.hypot(a.x-a.home.x,a.z-a.home.z)) continue;
    if (ctx.walkable(x, z, p) && ctx.pathClear(a.x, a.z, x, z, p)) return { x, z };
  }
  return null;
}

/* -------------------------------------------------------- bear and puya */
// Choose an available, reachable Puya, reserve it, and head for it.
export function seekFood(a, ctx, { nearest = false, plants = ctx.food.plants } = {}) {
  const f = a.profile.feeding;
  if (!f) return false;
  const options = plants
    .filter(pl => !pl.origin || pl.origin === (a.source === 'roster' ? 'Field' : 'Wildlife Lab'))
    .filter(pl => ctx.food.available(pl, a.id, ctx.alive) && Math.hypot(pl.x - a.x, pl.z - a.z) < f.search)
    .map(pl => ({ pl, d: Math.hypot(pl.x - a.x, pl.z - a.z) + (nearest ? 0 : rand(0, 6)) }))
    .sort((p, q) => p.d - q.d);
  for (const { pl } of options) {
    const spot = feedingApproach(a, pl, ctx);
    if (!spot) continue;
    ctx.food.reserve(pl, a.id);
    a.plant = pl; a.approach = spot; a.approachTries = 0; a.shuffles = 0; a.shuffle = null; a.feedLog = [`chose ${pl.id}`];
    enter(a, 'approach', ctx, { target: spot });
    return true;
  }
  return false;
}
function authoredMeal(a, plant) {
  return plant.flower && a.visual.animal?.species.id === 'spectacled-bear';
}
export function feedingApproach(a, plant, ctx, authored = authoredMeal(a, plant)) {
  return feedingApproaches(a, plant, ctx, authored)
    .find(s => ctx.pathClear(a.x, a.z, s.x, s.z, a.profile));
}
function feedingApproaches(a, plant, ctx, authored = authoredMeal(a, plant)) {
  return ctx.food.approaches(plant, authored ? 2.7 : a.profile.feeding.reach, a, (x, z) => ctx.walkable(x, z, a.profile))
    .filter(s => !authored || (Math.abs(s.y - plant.y) < .42 && ctx.pathClear(s.x, s.z, plant.x, plant.z, a.profile)));
}
function thinkFeeding(a, ctx) {
  const pl = a.plant, f = a.profile.feeding;
  // The plant was taken or eaten out from under us: let go.
  if (!pl || pl.reservedBy !== a.id || pl.food <= .08) {
    const done = pl && pl.food <= .08 && a.state === 'feed';
    abandonFood(a, ctx, done ? 'finished: depleted' : 'lost reservation');
    return finishFeeding(a, ctx, done);
  }
  ctx.food.renew(pl, a.id);
  if (a.state === 'approach') {
    const d = Math.hypot(a.approach.x - a.x, a.approach.z - a.z);
    // Recovery: no progress for a while, try another side, then give up.
    if (d < a.bestDist - .1) { a.bestDist = d; a.stuckT = 0; } else a.stuckT += THINK_INTERVAL;
    if (a.stuckT > 4) {
      const spots = feedingApproaches(a, pl, ctx).filter(s => Math.hypot(s.x - a.approach.x, s.z - a.approach.z) > .5);
      if (++a.approachTries > 2 || !spots.length) { abandonFood(a, ctx, 'failed to reach'); a.foodCooldownUntil = now(ctx) + 10; return resume(a, ctx); }
      a.approach = spots[0]; enter(a, 'approach', ctx, { target: spots[0] });
    }
    if (d < .35 || (a.visual.ownsLocomotion && a.arrived)) {
      enter(a, 'align', ctx);
      if (authoredMeal(a, pl)) a.meal = pl.startMeal(a.visual.animal, pl.flower);
    }
    return;
  }
  if (a.state === 'align') {
    if (Math.abs(wrap(a.approach.heading - a.heading)) < f.align && a.speed < .08) enter(a, 'investigate', ctx, { duration: rand(...f.investigate) });
    else if (a.stateT > 6) { abandonFood(a, ctx, 'could not align'); a.foodCooldownUntil = now(ctx) + 6; resume(a, ctx); }
    return;
  }
  if (a.state === 'investigate') {
    // Calibrate: once the head is down, measure where the mouth really is and
    // shuffle so it meets the heart, whatever model the bear is wearing.
    if (!a.shuffle && a.stateT > .9 && (a.shuffles ?? 0) < 3) {
      const mouth = a.visual.attachment('mouth', ctx.tmp), heart = pl.edible(ctx.tmp2);
      if (mouth) {
        const fx = Math.sin(a.heading), fz = -Math.cos(a.heading);
        const along = (heart.x - mouth.x) * fx + (heart.z - mouth.z) * fz;
        if (Math.abs(along) > .12) {
          const e = clamp(along, -.9, .9);
          a.shuffle = { x: a.x + fx * e, z: a.z + fz * e }; a.shuffles = (a.shuffles ?? 0) + 1; a.feedLog.push(`shuffle ${e.toFixed(2)} m`);
          a.stateT = 0;
        }
      }
    }
    if (a.shuffle) return;
  }
  if (a.state === 'investigate' && a.stateT > a.duration) {
    const canPart = a.visual.capabilities.manipulate && a.visual.capabilities.manipulate !== 'missing';
    if (canPart) enter(a, 'manipulate', ctx, { duration: rand(...f.manipulate) });
    else { ctx.food.disturb(pl, .6, a.approach.azimuth); enter(a, 'feed', ctx, { duration: rand(...f.bout) }); }
    return;
  }
  if (a.state === 'manipulate' && a.stateT > a.duration) { enter(a, 'feed', ctx, { duration: rand(...f.bout) }); return; }
  if (a.state === 'feed') {
    // Contact must hold: if the mouth drifts off the heart, shuffle and retry.
    if (a.contact === false) a.offT = (a.offT ?? 0) + THINK_INTERVAL; else a.offT = 0;
    if (a.offT > 3) {
      if (++a.approachTries > 2) { abandonFood(a, ctx, 'lost contact'); a.foodCooldownUntil = now(ctx) + 8; return resume(a, ctx); }
      a.offT = 0; a.shuffles = 0; a.feedLog.push('lost contact: re-checking reach');
      enter(a, 'investigate', ctx, { duration: rand(...f.investigate) });
      return;
    }
    if (a.stateT > a.duration) { abandonFood(a, ctx, 'finished: bout over'); finishFeeding(a, ctx, true); }
  }
}
function finishFeeding(a, ctx, fed) {
  a.foodCooldownUntil = now(ctx) + (fed ? 25 : 8);
  if (fed && Math.random() < (a.profile.feeding?.afterRest ?? 0)) enter(a, 'rest', ctx, { duration: rand(...a.profile.activities.rest) });
  else enter(a, 'wander', ctx, { target: wanderTarget(a, ctx), duration: rand(6, 12) });
}

/* -------------------------------------------------------------- per frame */
export function step(a, dt, ctx) {
  a.stateT += dt;
  if (a.meal) {
    a.meal.update(dt);
    const state = a.meal.state, v = a.visual;
    a.x = v.position.x; a.y = v.position.y; a.z = v.position.z; a.heading = v.heading;
    a.speed = v.animal.speed;
    a.plant.food = 1 - state.consumed;
    a.contact = state.phase === 'eat'; a.contactDistance = a.contact ? state.mouthError : undefined;
    const next = { approach:'approach', inspect:'investigate', eat:'feed', finish:'feed' }[state.phase] ?? 'manipulate';
    if (next !== a.state) { a.state = next; a.stateT = 0; }
    if (state.finished) {
      abandonFood(a, ctx, 'finished flowering puya');
      finishFeeding(a, ctx, true);
    }
    return true; // The feeding controller already updated the skeleton this frame.
  }
  const p = a.profile, v = a.visual;
  let target = null, speed = 0, face = null, action = 'idle', actionTarget = null;
  switch (a.state) {
    case 'groom': case 'thump': action = a.state; break;
    case 'follow': target = a.target; speed = p.speeds.trot; action = 'walk'; break;
    case 'shelter':
    case 'wander': target = a.target; speed = p.speeds.walk; action = 'walk'; break;
    case 'hunker': action = 'rest'; break;
    case 'graze': action = 'graze'; break;
    case 'forage': action = 'sniff'; if (!a.target || a.stateT % 5 < dt) a.target = nudge(a, ctx, 2.5); if (a.stateT % 5 < 2) { target = a.target; speed = p.speeds.walk * .5; action = 'walk'; } break;
    case 'scan': action = 'alert'; break;
    case 'fly': {
      // Flying previews: take off, circle home at 8-15 m, then land.
      if (a.landing) { action = 'land'; break; }
      action = a.stateT < 2 ? 'takeoff' : 'idle';
      if (a.stateT > 1.5) {
        a.orbit = (a.orbit ?? Math.random() * TAU) + dt * .12;
        const cx = a.home.x + Math.sin(a.orbit) * 18, cz = a.home.z - Math.cos(a.orbit) * 18;
        const alt = a.y - ctx.world.sampleHeight(a.x, a.z), goal = 8 + Math.sin(a.stateT * .2) * 3.5;
        v.steer({ speed: (v.gears?.fly ?? 8) * .55, heading: headingTo(cx - a.x, cz - a.z), climb: clamp((goal - alt) * .25, -1, 1) });
        if (v.position) { a.x = v.position.x; a.y = v.position.y; a.z = v.position.z; a.heading = v.heading; }
        if (a.acting !== action) { v.act(action); a.acting = action; }
        return;
      }
      break;
    }
    case 'rest': action = 'rest'; break;
    case 'alert': action = 'alert'; face = ctx.observer ? headingTo(ctx.observer.x - a.x, ctx.observer.z - a.z) : null; break;
    case 'flee': target = a.target; speed = Math.min(p.speeds.run, v.maxSpeed ?? Infinity); action = 'run'; break;
    case 'approach': {
      target = a.approach; action = 'walk';
      const d = Math.hypot(a.approach.x - a.x, a.approach.z - a.z);
      // Slow down for the last few metres.
      speed = p.speeds.walk * clamp(d / 3, .3, 1);
      break;
    }
    case 'align': face = a.approach.heading; break;
    case 'investigate':
      if (a.shuffle) {
        // A short, slow step forward or back toward the right reach.
        target = a.shuffle; speed = .3; action = 'walk';
        if (Math.hypot(a.shuffle.x - a.x, a.shuffle.z - a.z) < .06 || a.stateT > 4) { a.shuffle = null; a.stateT = 0; target = null; speed = 0; }
        break;
      }
      face = a.approach.heading; action = 'sniff'; actionTarget = a.plant?.edible(); break;
    case 'manipulate': face = a.approach.heading; action = 'manipulate'; actionTarget = a.plant?.edible(); break;
    case 'feed': face = a.approach.heading; action = 'feed'; actionTarget = a.plant?.edible(); break;
    case 'manual':
      ({ target, speed, action, face } = a.manual);
      if(action==='graze' && target)action='walk';
      actionTarget = a.manual.actionTarget ?? null;
      break;
  }
  // Semantic action: restart only when it changes (or a one-shot ended).
  if (a.acting !== action || (!v.actionActive?.(action) && ['feed', 'sniff', 'manipulate', 'graze'].includes(action) && a.actRetry <= 0)) {
    if (a.acting !== action) a.visual.stopAction?.();
    a.actionResult = v.act(action, { target: actionTarget, loop: action === 'graze' });
    a.acting = action; a.actRetry = .4;
  }
  a.actRetry -= dt;
  if (a.state === 'alert' && ctx.observer) v.lookAt?.({ x: ctx.observer.x, y: ctx.observer.y ?? a.y + 1.5, z: ctx.observer.z });
  if (target && Math.hypot(target.x - a.x, target.z - a.z) < .3 && a.state !== 'approach' && !a.shuffle) { target = null; speed = 0; if (a.state === 'wander') a.target = null; }
  drive(a, dt, ctx, target, speed, face);
  feedProgress(a, dt, ctx);
  if(action==='graze' && p.diet?.grass && ctx.world.habitats && a.speed<.16 && a.stateT>.85 &&
    a.stateT - dt <= .85 + Math.floor((a.stateT-.85)/2.7)*2.7) {
    const mouth=v.attachment?.('mouth',ctx.tmp);
    const reach=p.body*.52;
    const x=mouth?.x ?? a.x+Math.sin(a.heading)*reach, z=mouth?.z ?? a.z-Math.cos(a.heading)*reach;
    if(ctx.world.canGraze ? ctx.world.canGraze(x,z) : !ctx.world.sampleWater(x,z)){
      const bite={x,y:ctx.world.sampleHeight(x,z),z};
      if(ctx.world.habitats.graze(bite,a.speciesId==='rabbit'?.15:.34))a.lastBite=bite;
    }else if(a.state==='graze'){
      resume(a,ctx);
    }
  }
}
function nudge(a, ctx, r) {
  for (let i = 0; i < 6; i++) {
    const h = a.heading + rand(-1.2, 1.2), x = a.x + Math.sin(h) * r, z = a.z - Math.cos(h) * r;
    if (ctx.walkable(x, z, a.profile)) return { x, z };
  }
  return null;
}
// Feeding progresses only while the bear is in place, aligned, and actually
// performing the action with its mouth (or paw) at the heart.
function feedProgress(a, dt, ctx) {
  const pl = a.plant, f = a.profile.feeding;
  if (!pl || !f || !['manipulate', 'feed'].includes(a.state)) { a.contact = null; return; }
  const part = a.state === 'manipulate' ? 'paw' : 'mouth';
  const point = a.visual.attachment(part, ctx.tmp) ?? a.visual.attachment('mouth', ctx.tmp);
  const heart = pl.edible(ctx.tmp2);
  const reach = point ? Math.hypot(point.x - heart.x, point.z - heart.z) : Infinity;
  const aligned = Math.abs(wrap(a.approach.heading - a.heading)) < f.align * 1.5;
  const performing = a.visual.actionActive?.(a.state === 'manipulate' ? 'manipulate' : 'feed');
  a.contactDistance = reach;
  a.contact = reach < f.tolerance && aligned && a.speed < .1;
  if (!a.contact || !performing) return;
  if (a.state === 'manipulate') ctx.food.disturb(pl, dt * .35, a.approach.azimuth);
  else ctx.food.eat(pl, dt * f.rate);
}

/* --------------------------------------------------------------- movement */
function drive(a, dt, ctx, target, speed, face) {
  const p = a.profile, v = a.visual;
  if (v.ownsLocomotion) {
    // The library moves the animal; we steer and read back.
    if (target && speed > 0) v.steer({ target: { x: target.x, y: ctx.world.sampleHeight(target.x, target.z), z: target.z }, speed: Math.min(speed * a.vary.speed, v.maxSpeed) });
    else v.steer({ heading: face });
    if (v.position) {
      const moved = Math.hypot(v.position.x - a.x, v.position.z - a.z);
      a.speed = dt > 0 ? moved / dt : 0;
      a.x = v.position.x; a.y = v.position.y; a.z = v.position.z; a.heading = v.heading;
    }
    a.arrived = target ? Math.hypot(target.x - a.x, target.z - a.z) < .6 && a.speed < .1 : false;
    return;
  }
  move(a, dt, ctx, target, speed * a.vary.speed, face);
  v.setGait(a.speed);
  v.setTransform(a.x, a.y, a.z, a.heading, a.pitch, a.roll);
}
export function move(a, dt, ctx, target, speed, face) {
  const p = a.profile, w = ctx.world;
  let want = face ?? a.heading;
  if (target) {
    want = headingTo(target.x - a.x, target.z - a.z);
    // Local avoidance: steer around close neighbours.
    let ax = 0, az = 0;
    for (const m of ctx.animals) {
      if (m === a || m.removed || m.staging || m.providerId==='placeholder') continue;
      const dx = a.x - m.x, dz = a.z - m.z, d = Math.hypot(dx, dz), keep = Math.max(p.spacing, m.profile.spacing) * .6 + 1;
      if (d < keep && d > .01) { ax += dx / d * (keep - d); az += dz / d * (keep - d); }
    }
    if (ax || az) want = headingTo(Math.sin(want) + ax * .6, -Math.cos(want) + az * .6);
  }
  const err = wrap(want - a.heading), turn = clamp(err, -p.turnRate * dt, p.turnRate * dt);
  a.heading = wrap(a.heading + turn);
  // Ease off while turning hard; accelerate and brake gently.
  const goal = target ? Math.min(speed, a.visual.maxSpeed) * clamp(Math.cos(err), .15, 1) : 0;
  a.speed += clamp(goal - a.speed, -p.accel * 1.5 * dt, p.accel * dt);
  if (a.speed > .001) {
    const step = a.speed * dt, nx = a.x + Math.sin(a.heading) * step, nz = a.z - Math.cos(a.heading) * step;
    if (ctx.walkable(nx, nz, p) && Math.abs(w.sampleHeight(nx, nz) - w.sampleHeight(a.x, a.z)) < step * p.maxSlope * 1.6 + .05) { a.x = nx; a.z = nz; a.blocked = 0; }
    else { a.speed = 0; a.blocked = (a.blocked ?? 0) + dt; if (a.state === 'wander') a.target = null; }
  }
  // Follow the ground, pitching and rolling with the slope.
  const L = p.body * .5, fx = Math.sin(a.heading), fz = -Math.cos(a.heading);
  const front = w.sampleHeight(a.x + fx * L, a.z + fz * L), back = w.sampleHeight(a.x - fx * L, a.z - fz * L);
  const left = w.sampleHeight(a.x + fz * .4, a.z - fx * .4), right = w.sampleHeight(a.x - fz * .4, a.z + fx * .4);
  a.y = w.sampleHeight(a.x, a.z);
  a.pitch = clamp(Math.atan2(front - back, L * 2), -.45, .45);
  a.roll = clamp(Math.atan2(left - right, .8) * .6, -.3, .3);
}

/* ---------------------------------------------------------------- requests */
// A requested action from the Lab panel. Runs for a while, then auto resumes.
export function request(a, action, ctx) {
  const p = a.profile;
  if (action==='takeoff' && p.plan==='flying') {
    enter(a,'fly',ctx,{duration:rand(...p.activities.fly)});
    return true;
  }
  if (action==='land' && a.state==='fly') { beginLanding(a); return true; }
  if (action==='swim' && p.plan==='swimming') action='walk';
  if (action === 'feed' && p.feeding) { if (FEEDING.has(a.state)) return true; abandonFood(a, ctx, 'request'); return seekFood(a, ctx, { nearest: true }); }
  const manual = { target: null, speed: 0, action, face: null };
  if(action==='graze' && p.diet?.grass && ctx.world.habitats && ctx.world.canGraze){
    const stance=grazingStance(a,ctx);
    if(!stance)return false;
    Object.assign(manual,stance,{before:a.lastBite,speed:stance.target ? p.speeds.walk : 0});
  }
  if (action === 'walk' || action === 'run') {
    manual.target = wanderTarget(a, ctx) ?? nudge(a, ctx, 6);
    if (!manual.target || !ctx.pathClear(a.x, a.z, manual.target.x, manual.target.z, p)) return false;
    manual.speed = action === 'run' ? Math.min(p.speeds.run, a.visual.maxSpeed ?? Infinity) : p.speeds.walk;
  }
  if (action === 'sniff' || action === 'manipulate') manual.actionTarget = { x: a.x + Math.sin(a.heading) * (p.feeding?.reach ?? 1), y: a.y, z: a.z - Math.cos(a.heading) * (p.feeding?.reach ?? 1) };
  if (FEEDING.has(a.state)) abandonFood(a, ctx, 'interrupted: request');
  a.warningAt = 0;
  const duration = {rest:20,walk:8,run:8,jump:4,burst:1.2}[action] ?? 7;
  enter(a, 'manual', ctx, { duration, set: { manual } });
  return true;
}
export function disturb(a, ctx) {
  // A sudden disturbance: as if someone burst out right beside the animal.
  goAlert(a, ctx, 'interrupted: disturbed');
  a.alertCooldownUntil = 0;
  // A directed disturbance travels only to neighbours in this herd.
  // It doesn't manufacture a hiker approach or start a repeated alarm.
  if (!a.profile.cohesion) return;
  for (const mate of a.herd ?? []) {
    const d = Math.hypot(mate.x-a.x, mate.z-a.z);
    if (mate !== a && !mate.removed && d < a.profile.cohesion*1.6) mate.warningAt = now(ctx)+.14+d*.034;
  }
}
export { abandonFood, FEEDING };
