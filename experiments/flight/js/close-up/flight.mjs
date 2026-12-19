// A staged interception in a vertical plane. Positions in plate units,
// seconds of slow motion. The hunter commits to one course at takeoff.
export const courses = [
  { name: 'Still water', wind: 0, speed: 102, reach: 35 },
  { name: 'Headwind', wind: -60, speed: 130, reach: 29 },
  { name: 'Tailwind', wind: 70, speed: 162, reach: 24 },
];
export const strike = 1.15;
export const returnTime = 3.45;
export const perch = { x: 217, y: 346 };
const mix = (a, b, u) => a + (b - a) * u;
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = u => clamp(u) ** 2 * (3 - 2 * clamp(u));
const cubic = (a, b, c, d, t) =>
  (1-t)**3*a + 3*(1-t)**2*t*b + 3*(1-t)*t*t*c + t**3*d;

const huntingLine = x => 209 + 12 * Math.sin((x-550)*.028);
export function midge(t, course) {
  const x = 932 - t * course.speed;
  return { x, y: huntingLine(x) + 4 * Math.sin(t*8) };
}

export function hunter(elapsed, course) {
  const { x, y } = perch;
  const drift = course.wind;
  if (elapsed <= 0 || elapsed >= returnTime)
    return { x, y, pitch: -.12, facing: 1, flying: 0 };
  const u = clamp(elapsed/strike);
  const v = clamp((elapsed-strike)/(returnTime-strike));
  const flying = smooth(elapsed/.14) * smooth((returnTime-elapsed)/.36);
  // The basket passes through the hunting line, arcs back, then flares.
  const basket = 550 + drift;
  if (elapsed <= strike) return {
    x: cubic(x, x+12, 359+drift*.28, basket,u),
    y: cubic(y, y-131, 189, huntingLine(basket),u),
    pitch: -.12 - .52*Math.sin(Math.PI*u) + .18*u, facing: 1, flying,
  };
  return {
    x: cubic(basket, 827+drift, x-32, x,v),
    y: cubic(huntingLine(basket), 239, 48, y,v),
    pitch: .06 + .29*Math.sin(3*Math.PI*v) - .18*v,
    facing: 1 - 2*smooth((v-.15)/.18) + 2*smooth((v-.72)/.23), flying,
  };
}

// The midge's x at launch to meet the basket exactly at the strike.
export function cue(course) {
  return hunter(strike,course).x + strike*course.speed;
}

export function resolve(launch, course) {
  const t = launch + strike, a = midge(t,course), b = hunter(strike,course);
  const offset = a.x-b.x, gap = Math.hypot(offset, a.y-b.y);
  const caught = gap <= course.reach;
  return { gap, offset, caught, timing: caught ? 'Caught' : offset > 0 ? 'Early' : 'Late',
    points: caught ? Math.round(100 - 50*gap/course.reach) : 0 };
}

export function moment(t, launch, course) {
  const elapsed = launch == null ? 0 : t-launch;
  const result = elapsed >= strike-1e-9 ? resolve(launch,course) : null;
  const dragon = hunter(elapsed,course);
  const prey = midge(t,course);
  // Fold the catch under the thorax after the basket closes.
  if (result?.caught) {
    const k = smooth((elapsed-strike)/.095);
    prey.x = mix(prey.x, dragon.x,k);
    prey.y = mix(prey.y, dragon.y,k);
  }
  return { t, elapsed, dragon, prey, result, home: elapsed >= returnTime-1e-9 };
}
