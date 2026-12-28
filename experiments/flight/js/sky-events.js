// Topocentric J2000 coordinates use the same precession and horizon as the atlas.
import { Equator, Illumination, Observer } from '../vendor/astronomy.js';
import { Vector3, Vector4, MathUtils } from '../vendor/three.module.js';
import { parseSkyDate, skyAt } from './night-sky.js';

const DEG = Math.PI / 180, DAY = 86400000;
const { clamp, smoothstep } = MathUtils;
const lastInput = parseSkyDate('9999-12-31T23:59');
export const planets = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];

function orbit(name, ms, geo) {
  const date = new Date(ms);
  const { vec } = Equator(name, date, new Observer(geo.lat, geo.lon, 4000), false, true);
  return { name, eq: new Vector3(vec.x, vec.y, vec.z).normalize(), mag: Illumination(name, date).mag };
}

function place(body, frame) {
  const dir = body.eq.clone().applyMatrix3(frame.worldFromStars);
  const altitude = Math.asin(dir.y) / DEG;
  const separation = dir.angleTo(frame.sun) / DEG;
  const occulted = dir.angleTo(frame.moon) < frame.moonRadius;
  // A clear-sky illustration. Bright planets emerge earlier in twilight.
  const dusk = clamp(4 + body.mag * 1.35, 3, 14);
  const transmission = smoothstep(altitude, 0, 9) * smoothstep(-frame.sunAltitude, dusk-2, dusk+3)
    * smoothstep(separation, 5, 16);
  const light = occulted ? 0 : transmission * clamp(1 - body.mag * .112, .12, 1.6);
  return { name: body.name, dir, altitude, mag: body.mag, light,
    visible: light > .045 && altitude > 3, occulted, separation };
}

// Reuse slow orbital motion for a minute. Keep rotating the observer continuously.
export function planetSampler() {
  let minute, lat, lon, bodies;
  return (frame, geo) => {
    const key = Math.floor(frame.ms / 60000);
    if (key !== minute || Math.abs(geo.lat-lat)+Math.abs(geo.lon-lon) > .01) {
      bodies = planets.map(name => orbit(name, frame.ms, geo));
      minute = key; lat = geo.lat; lon = geo.lon;
    }
    return bodies.map(body => place(body, frame));
  };
}

// Coarse daily positions cheaply reject daytime and low passes, then recheck
// the actual instant. Mercury and Venus often need the twilight window.
export function nextPlanet(name, ms, geo) {
  const step = 600000;
  const start = Math.floor(ms / step) * step + step;
  for (let day = 0; day < 400; day++) {
    const approx = orbit(name, start + (day+.5)*DAY, geo);
    let best = null;
    for (let time = start+day*DAY; time < start+(day+1)*DAY; time += step) {
      if (time > lastInput) return null;
      const frame = skyAt(time, geo.lat, geo.lon);
      if (frame.sunAltitude > -4) continue;
      const p = place(approx, frame);
      if (p.altitude < 7 || p.light < .035) continue;
      const score = p.light * Math.sqrt(p.altitude);
      if (!best || best.score < score) best = { score, time, frame };
    }
    if (best && place(orbit(name, best.time, geo), best.frame).visible) return best.time;
  }
  return null;
}

// IMO 2026 Calendar tables 5–6. Nominal solar longitude of maximum (J2000),
// days before/after, radiant RA/Dec and approximate daily drift in degrees,
// characteristic speed km/s, ideal zenithal hourly rate. Broad annual models.
export const showers = [
  ['quadrantids', 'Quadrantids', 283.15, 6, 9, 230,49,.6,-.2,41,80],
  ['centaurids', 'α-Centaurids', 319.4, 8,12, 211,-58,1.2,-.3,58,6],
  ['lyrids', 'Lyrids', 32.32, 8,8, 271,34,1.1,0,49,18],
  ['eta-aquariids', 'η-Aquariids', 45.5, 17,22, 338,-1,.85,.4,66,50],
  ['delta-aquariids', 'Southern δ-Aquariids', 128, 19,23, 340,-16,.8,.2,41,25],
  ['capricornids', 'α-Capricornids', 128, 28,15, 307,-10,.9,.25,23,5],
  ['perseids', 'Perseids', 140, 27,11, 48,58,1.4,.25,59,100],
  ['aurigids', 'Aurigids', 158.6, 4,4, 91,39,1.1,.1,66,6],
  ['draconids', 'Draconids', 195.4, 3,1, 262,54,.8,.2,20,5],
  ['orionids', 'Orionids', 208, 19,17, 95,16,1,.1,66,20],
  ['south-taurids', 'Southern Taurids', 223, 46,15, 52,15,.8,.2,27,7],
  ['north-taurids', 'Northern Taurids', 230, 23,28, 58,22,.85,.2,29,5],
  ['leonids', 'Leonids', 235.27, 11,13, 152,22,.7,-.35,71,15],
  ['geminids', 'Geminids', 262.2, 10,6, 112,33,1,-.1,35,150],
  ['ursids', 'Ursids', 270.7, 5,4, 217,76,0,0,33,10],
].map(([id,name,peak,before,after,ra,dec,dx,dy,speed,zhr]) =>
  ({id,name,peak,before,after,ra,dec,dx,dy,speed,zhr}));

function longitude(frame) {
  const {x,y,z} = frame.sun.clone().applyMatrix3(frame.starsFromWorld);
  return (360 + Math.atan2(.917482*y + .397777*z, x)/DEG) % 360;
}

export function showerAt(s, frame) {
  const delta = ((longitude(frame) - s.peak + 540) % 360 - 180) / .9856;
  const span = delta < 0 ? s.before : s.after;
  const active = Math.abs(delta) <= span;
  const a = (s.ra + s.dx*delta)*DEG, d = (s.dec + s.dy*delta)*DEG;
  const dir = new Vector3(Math.cos(a)*Math.cos(d),Math.sin(a)*Math.cos(d),Math.sin(d))
    .applyMatrix3(frame.worldFromStars);
  const altitude = Math.asin(dir.y)/DEG;
  const visible = active && altitude > 1 && frame.sunAltitude < -10;
  const strength = visible ? Math.exp(-4*Math.abs(delta)/span)*dir.y*frame.dark*(1-.72*frame.moonlight) : 0;
  return { ...s, delta, active, dir, altitude, visible, strength };
}

// Refit to the actual solar longitude each year. Never send a viewer into
// daylight just because the calendar maximum happens during local daytime.
export function showerWindow(s, ms, geo) {
  const at = t => skyAt(t, geo.lat, geo.lon);
  let peak = ms + ((s.peak - longitude(at(ms)) + 360) % 360) * DAY/.9856;
  if (peak-ms > (365.25-s.after)*DAY) peak -= 365.25*DAY;
  for (let pass=0; pass<2; pass++) {
    for (let i=0;i<3;i++) peak -= showerAt(s, at(peak)).delta * DAY;
    let score = -1, time = null;
    const step = 900000;
    for (let t = Math.ceil(Math.max(ms,peak-1.5*DAY)/step)*step; t < peak+1.5*DAY; t+=step) {
      if (t > lastInput) break;
      const frame = at(t);
      if (frame.sunAltitude > -13) continue;
      const event = showerAt(s, frame);
      if (event.altitude > 5 && event.strength > score && event.visible) {
        time = t; score = event.strength;
      }
    }
    if (time !== null) return {peak,time};
    peak += 365.25*DAY;
  }
  return null;
}

const random = n => { const x = Math.sin(n*12.9898)*43758.5453; return x-Math.floor(x); };

// The physical clock controls the shower, radiant and light. Like the lake
// ripples, individual streaks animate in real seconds even on a held date.
export function shootingStars() {
  const head = new Vector4(0,0,0,0), tail = new Vector3();
  let flight, last = -1;
  function update(events, now, featured, reduced) {
    head.w = 0;
    if (reduced) return;
    const slot = Math.floor(now / 1.25);
    if (last !== slot) {
      last = slot;
      flight = null;
      for (const s of events) {
        if (!s.visible) continue;
        const focus = s.id === featured;
        const seed = slot + Math.round(s.peak*1000);
        // Normal mode approximates the clear-sky rate. A focused watch
        // compresses the gaps between meteors for a short game session.
        const chance = focus ? .12 + .55*Math.sqrt(s.strength) : s.zhr*s.strength*1.25/3600;
        if (random(seed) > chance) continue;
        const angle = random(seed+11)*Math.PI*2;
        const side = new Vector3(s.dir.z,0,-s.dir.x).normalize().applyAxisAngle(s.dir,angle);
        const start = (focus ? 6+random(seed+7)*12 : 10+random(seed+7)*62)*DEG;
        if (s.dir.y*Math.cos(start)+side.y*Math.sin(start) < .08) side.negate();
        flight = {id:s.id, start, side, offset:random(seed+2)*.3,
          length: (.08+random(seed+4)*.14), seconds: .22+(72-s.speed)*.008 + random(seed+6)*.17};
        if (focus) break;
      }
    }
    const s = flight && events.find(e=>e.id===flight.id && e.visible);
    if (!s) return;
    const t = (now - slot*1.25 - flight.offset)/flight.seconds;
    if (t<=0 || t>=1) return;
    const ray = v=>s.dir.clone().multiplyScalar(Math.cos(v)).addScaledVector(flight.side,Math.sin(v)).normalize();
    const p=ray(flight.start + flight.length*t);
    if (p.y <= .02) return;
    tail.copy(ray(flight.start + flight.length*Math.max(0,t-.6)));
    head.set(p.x,p.y,p.z,Math.sin(Math.PI*t)**.5);
  }
  return {head,tail,update};
}
