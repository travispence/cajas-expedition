// Fictional timing, lengths and scores for the Explorer's catch-and-release game.
export const CASTS = 5;
export const fish = {
  rainbow: { id:'rainbow-trout', name:'Rainbow trout', latin:'Oncorhynchus mykiss', min:24, max:48 },
  brown: { id:'brown-trout', name:'Brown trout', latin:'Salmo trutta', min:28, max:58 },
  catfish: { id:'prenadilla', name:'Preñadilla', latin:'Astroblepus sp.' },
};
export const trout = ['rainbow','brown'];
export const CAST_TIME = .68;
export const BITE_TIME = 1.65;
export const GREEN = [.21,.76];
export const underwaterPhase = phase => ['landed','release','spot','portrait'].includes(phase);

export function records(raw) {
  const integer = (key, max, min=1) => Number.isInteger(raw?.[key]) && raw[key] >= min && raw[key] <= max ? raw[key] : 0;
  return {best:integer('best',3000), rainbow:integer('rainbow',fish.rainbow.max,fish.rainbow.min),
    brown:integer('brown',fish.brown.max,fish.brown.min), catfish:raw?.catfish === true};
}

// Periodic rises are an optional timing bonus. The same phase drives the
// ripples, the gold cue and the actual cast, independent of refresh rate.
export function rise(time, lane) {
  return (time + lane * 1.7) % 3.4;
}

const initialLine = {
  kind:null, length:0, points:0, reason:null, pattern:0, wait:0,
  precise:false, quick:false, clean:true, tension:0, danger:0, ease:false, progress:0,
};
export function newRound() {
  return {...initialLine, phase:'aim', time:0, casts:0, shotTime:0, missedAt:-10, score:0, catches:[], streak:0,
    bonusOffered:false, spotted:false, lane:0, held:false, paused:false};
}

function enter(s, phase) {
  s.phase = phase;
  s.time = 0;
  s.held = false;
}
function miss(s, reason) {
  s.reason = reason;
  s.streak = 0;
  enter(s, 'miss');
}
function next(s) {
  if (!s.angler && s.casts === CASTS) return enter(s, 'summary');
  if (!s.angler && s.catches.length === 1) s.lane = s.catches[0].kind === 'brown' ? 0 : 1;
  Object.assign(s, initialLine);
  enter(s, 'aim');
}

export function press(s, rng = Math.random) {
  if (s.paused) return;
  switch (s.phase) {
    case 'aim':
      if(s.angler){
        s.angler.power=0;
        enter(s,'load');
        break;
      }
      // The original five-cast challenge casts immediately.
    case 'load': {
      s.casts++;
      const kind = trout[s.lane], spec = fish[kind];
      s.kind = kind;
      s.length = Math.round(spec.min + (spec.max-spec.min) * (rng()+rng()) / 2);
      s.precise = rise(s.time,s.lane) < 1;
      s.wait = 1.55 + (kind === 'brown' ? .45 : 0) + rng() * 1.35;
      s.pattern = rng() * .72;
      if(s.angler)present(s);
      enter(s,'cast');
      break;
    }
    case 'wait': miss(s,'early'); break;
    case 'bite':
      s.quick = s.time <= .6;
      s.tension = .4;
      enter(s,'fight');
      s.held = true;
      break;
    case 'fight': s.held = true; break;
    case 'miss': next(s); break;
    case 'landed':
      enter(s,'release');
      break;
    case 'spot':
      if (inFrame(s)) {
        s.score += 100;
        s.spotted = true;
        s.shotTime = s.time;
        enter(s,'portrait');
      } else s.missedAt = s.time;
      break;
    case 'portrait': next(s); break;
    case 'summary': Object.assign(s,newRound()); break;
  }
}

export function skipPhoto(s) {
  if (!s.paused && s.phase === 'spot') next(s);
}

// Eye position in the underwater frame. Small, slow corrections near the
// centre of the finder avoid making this an all-or-nothing reflex test.
export function catfishX(time) {
  return .5 - .27 * Math.cos(time * 1.55);
}
export const inFrame = s => Math.abs(catfishX(s.time) - .5) <= .105;

export function pull(s) {
  const brown = s.kind === 'brown';
  const t = (s.time + s.pattern) % (brown ? 3.6 : 2.8);
  const wave = Math.max(0, Math.min(1, (t - .8) / (brown ? 1.55 : .94)));
  return Math.sin(Math.PI * wave) ** 2;
}

function fight(s,dt) {
  const brown = s.kind === 'brown';
  const surge = pull(s);
  const steady=s.angler && s.angler.rod===-runSide(s);
  // An outing leaves more time to follow a surge, particularly when a
  // player is learning to aim the rod and feather the reel together.
  const effort = ((s.held ? .4 : -.435) + surge * (brown ? .64 : .55)*(steady?.73:1))*(s.angler?.76:1);
  s.tension = Math.max(0,Math.min(1,s.tension + effort*dt));
  // Give each instruction some travel. Otherwise a small change at one
  // threshold alternates Hold and Release several times a second.
  s.ease = s.tension >= (s.ease ? .39 : .65);
  const danger = s.tension >= .98 || s.tension <= .02;
  if (danger) s.clean = false;
  s.danger = danger ? s.danger+dt : 0;
  if (s.danger >= (s.angler?.9:.6)) return miss(s,s.tension > .5 ? 'snap' : 'slack');
  const sweet = s.tension >= GREEN[0] && s.tension <= GREEN[1];
  const size = (s.length - fish[s.kind].min) / (fish[s.kind].max - fish[s.kind].min);
  const gain = s.held && sweet ? .48 - size*.08 + (steady?.13:0) : 0;
  s.progress = Math.max(0,Math.min(1,s.progress + dt * (gain - .062*surge - (danger ? .08 : 0))));
  if (s.progress < 1) return;
  s.streak++;
  s.points = (brown ? 140 : 100) + 2*s.length + (s.precise ? 30 : 0) + (s.quick ? 20 : 0) +
    (s.clean ? 20 : 0) + 25*(s.streak-1);
  s.score += s.points;
  s.catches.push({cast:s.casts,kind:s.kind,length:s.length,points:s.points});
  if(s.angler){
    s.angler.count++;
    if(s.catches.length>30)s.catches.shift();
  }
  enter(s,'landed');
}

// Keep short pressure spikes, bite windows and a late hook equivalent on
// fast and slow displays. A background tab cannot consume the whole cast.
export function advance(s, seconds) {
  if (s.paused) return;
  for (let left=Math.min(seconds,.15); left>1e-8; left-=1/120) {
    const dt = Math.min(left,1/120);
    s.time += dt;
    switch (s.phase) {
      case 'load': s.angler.power=powerAt(s.time); break;
      case 'cast': if (s.time >= CAST_TIME) enter(s,'wait'); break;
      case 'wait': if (s.time >= s.wait) enter(s,'bite'); break;
      case 'bite': if (s.time >= BITE_TIME) miss(s,'late'); break;
      case 'fight': fight(s,dt); break;
      case 'release':
        if (s.time >= .8) {
          if (s.bonusOffered) next(s);
          else {
            s.bonusOffered = true;
            s.missedAt = -10;
            enter(s,'spot');
          }
        }
        break;
    }
  }
}

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export const lures=['Dry fly','Spinner','Grass fly'];
export function sweetSpot(s){
  const {wind,lure,range}=s.angler;
  return clamp((s.lane?.74:.46)+(range-1)*.27+Math.abs(wind)*.085-(lure===1?.085:0),.24,.87);
}
export const powerAt=t=>1-Math.abs(1-(t*.92)%2);

export function present(s){
  const a=s.angler;
  const delta=a.power-sweetSpot(s);
  // An off-target cast costs time. Even a very short cast can get a bite.
  const matched=a.lure===2 || (a.lure===0 ? (a.rising||s.lane===0) : (s.lane===1||a.rain));
  s.precise=Math.abs(delta)<=.13;
  s.wait=clamp(s.wait+Math.abs(delta)*5+(matched?-.62:1.25)+a.wariness[s.lane]-
    (a.rising?.44:0),1.05,7.2);
  a.wariness[s.lane]=Math.min(2.2,a.wariness[s.lane]+(s.precise?.2:.72));
  a.wariness[1-s.lane]*=.26;
  a.rod=0;
  a.drift=clamp(a.wind*(a.lure===1?.12:.26),-.25,.25);
  a.offset=clamp(delta*.98,-.65,.65);
}
export function runSide(s){
  return Math.sin(s.pattern*7+s.time*(s.kind==='brown'?1.74:2.37))>0?1:-1;
}
