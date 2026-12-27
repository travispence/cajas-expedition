// Metres, Y up. A shot measures the bill tip against the moving flower lip.
// Position and contact are functions of time. Only advancing a visit changes
// the state used to choose a destination, so replay cannot drain a flower twice.
export const presets = {
  2611: { yaw: 0, bracts: [198, 166, 197], close: [[15, 0], [-21, 0], [15, 0]],
    initial: [.96, .72, .84], refill: [.21, .46, .33] },
  7319: { yaw: -20, bracts: [167, 185, 166], close: [[-15, 12], [-6, 3], [-9, -3]],
    initial: [.83, .96, .64], refill: [.44, .24, .32] }
};
export const letters = ['A', 'B', 'C'];
export const lastFrame = 300;
export const rate = 60;
export const tolerance = .002;
export const visits = 5;
const breeze = [1, -1, 1, 0, -1]; // direction of travel, screen right positive
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t, a, b) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const yawed = ([x, y, z], yaw) => [
  x * Math.cos(yaw) - z * Math.sin(yaw), y, z * Math.cos(yaw) + x * Math.sin(yaw)
];
const plus = (p, d, k) => p.map((v, i) => v + d[i] * k);
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

export function specimen(seed, flowers) {
  const { yaw, bracts, close, initial, refill } = presets[seed];
  const rotation = -yaw * Math.PI / 180;
  const sites = bracts.map((bract, i) => {
    const anchor = flowers.find(f => f.bract === bract);
    if (!anchor) throw new Error('Missing open flower on bract ' + bract);
    const mouth = yawed(anchor.mouth, -rotation);
    const outward = yawed(anchor.outward, -rotation);
    return { bract, mouth, outward, close: close[i], initial: initial[i], refill: refill[i] };
  });
  return { seed, sites, rotation };
}

function rank(sites, fill, previous, wind, memory) {
  const rows = sites.map(({ mouth, outward }, i) => {
    const travel = previous == null ? 0 : distance(mouth, sites[previous].mouth);
    const shelter = wind * outward[0] * .19;
    const value = (memory ? fill[i] : 1) + shelter - .52 * travel;
    return { i, travel, shelter, value };
  });
  return rows.filter(row => row.i !== previous).sort((a, b) => b.value - a.value || a.i - b.i);
}

// The field uses the same flower geometry and costs as the comparison
// study, but chooses one visit at a time using the living plant's nectar.
export function nextVisit({sites},fill,previous,flow) {
  const ranked=rank(sites,fill,previous,flow,true);
  return {flow,previous,target:ranked[0].i,hover:ranked[1].i};
}

// Selection happens before any prediction. A paired trial may ignore reward
// in the decision, but the same resource bookkeeping still measures its cost.
export function plan({ sites }, { memory = true, wind = true } = {}) {
  let fill = sites.map(s => s.initial), previous = null;
  return Array.from({ length: visits }, (_, index) => {
    const flow = wind ? breeze[index] : 0;
    const ranking = rank(sites, fill, previous, flow, memory);
    const target = ranking[0].i, hover = ranking[1].i;
    const round = { index, flow, previous, target, hover, ranking, fill, reward: fill[target] };
    fill = sites.map((site, i) => Math.min(1, (i === target ? 0 : fill[i]) + site.refill));
    previous = target;
    return round;
  });
}

// Ease around the spike in cylindrical coordinates. A direct chord could
// put the head *inside* the plant on the way from one side to the other.
const angle = p => Math.atan2(p[0], p[2]);
function arc(a, b, u) {
  const theta = mix(angle(a), angle(b), u);
  const lift = Math.sin(Math.PI * u);
  const r = mix(Math.hypot(a[0], a[2]), Math.hypot(b[0], b[2]), u) + .052 * lift;
  return [Math.sin(theta) * r, mix(a[1], b[1], u) + .048 * lift, Math.cos(theta) * r];
}

export function sample({ sites }, round, frame) {
  const t = frame / rate;
  const { flow, previous, target, hover } = round;
  const flower = sites[target], pause = sites[hover];
  const start = previous == null ? [.212, 1.24, .173] :
    plus(sites[previous].mouth, sites[previous].outward, .081);
  const pass = plus(pause.mouth, pause.outward, .046);
  const wait = plus(flower.mouth, flower.outward, .048);
  const approach = ease(t, 0, .94), cross = ease(t, 1.52, 2.8);
  const probe = ease(t, 2.98, 3.65), leave = ease(t, 4.38, 5);
  const reach = probe - leave;
  let tip;
  if (t < 1.52) tip = arc(start, pass, approach);
  else if (t < 2.8) tip = arc(pass, wait, cross);
  else tip = plus(flower.mouth, flower.outward, .048 * (1 - probe) + .081 * leave);
  tip[1] += .003 * Math.sin(t * 8) * (1 - reach) * Math.sin(Math.PI * t / 5);

  // Small forced sway and damped transient about a rooted base. The
  // observer sees the unsupported hover lag, then the bill track the head.
  const bend = -flow * (.009 * (1 - Math.exp(-t * 1.5) * Math.cos(t * 5)) + .003 * Math.sin(t * 4))
    * Math.sin(Math.PI * t / 5);
  const sway = ([x, y, z]) => [x * Math.cos(bend) - y * Math.sin(bend), y * Math.cos(bend) + x * Math.sin(bend), z];
  const mouths = sites.map(s => sway(s.mouth));
  const bill = sway(tip);
  bill[0] += bend * .34 * (1 - reach);
  const gaps = mouths.map(mouth => distance(bill, mouth));
  const nearest = gaps.indexOf(Math.min(...gaps));
  const contact = gaps[nearest] <= tolerance ? nearest : null;
  const hovering = approach === 1 && cross === 0 && nearest === hover && contact === null;
  const facing = previous == null ? 1.23 : angle(sites[previous].outward);
  const direction = mix(mix(facing, angle(pause.outward), approach), angle(flower.outward), cross);
  return { frame, t, bend, bill, mouths, contact, hovering, nearest, gap: gaps[nearest], direction,
    pitch: mix(-.17, Math.asin(flower.outward[1]), reach),
    focus: ease(t, 2.35, 3.47) - ease(t, 4.48, 5) };
}
