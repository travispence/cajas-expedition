import assert from 'node:assert/strict';
import { Vector3 } from './vendor/three.module.js';
import {
  createSkyClock,
  figureDirection,
  localSkyDate,
  nextDarkView,
  parseSkyDate,
  SKY_FIGURES,
  skyAt,
} from './js/night-sky.js';

const rad = Math.PI / 180;
const geo = { lat: -2.8, lon: -79.25 };
const instant = Date.parse('2026-06-16T01:30:00Z');
assert.equal(parseSkyDate('2026-06-15T20:30'), instant);
assert.equal(localSkyDate(instant), '2026-06-15T20:30');
assert(Number.isNaN(parseSkyDate('2026-02-30T21:00')));
assert.equal(localSkyDate(createSkyClock({}, true, instant).read(instant)), '2026-06-15T21:00');
const clock = createSkyClock({}, false, instant);
// Opening Sky after a daytime flight starts tonight on the current Cajas date.
const tomorrow = instant + 86400000;
clock.enter(tomorrow);
assert.equal(localSkyDate(clock.read(tomorrow)), '2026-06-16T21:00');
clock.choose(instant, instant, 600);
assert.equal(clock.read(instant + 1000), instant + 600000);
clock.leave(instant + 1000);
clock.enter(tomorrow);
assert.equal(clock.read(tomorrow), instant + 600000);
clock.choose(instant, instant, 600);
clock.setRate(0, instant + 1000);
assert.equal(clock.read(instant + 5000), instant + 600000);
assert.equal(createSkyClock(clock.settings(), false, instant + 6000).read(instant + 7000), instant + 600000);
clock.now(instant);
assert.equal(clock.read(instant + 6000), instant + 6000);

// Independent airless, topocentric altitudes/azimuths from Astronomy Engine 2.1.19,
// at the centre of the Cajas crop and 3,900 m. Directions are [azimuth, altitude].
const reference = [
  ['2026-06-16T01:30Z', [295.76356, -31.33969], [297.69457, -18.35468], [190.28887, 27.68234]],
  ['2026-11-30T17:00Z', [175.9142, 71.02864], [280.16898, -3.40628], [203.51017, 16.25045]],
  ['2045-03-20T11:22Z', [89.92564, -0.59114], [78.53622, -19.08402], [206.54788, 5.92204]],
];
function direction([az, alt]) {
  return new Vector3(
    Math.sin(az * rad) * Math.cos(alt * rad),
    Math.sin(alt * rad),
    -Math.cos(az * rad) * Math.cos(alt * rad),
  );
}
const ra = 186.64958 * rad,
  dec = -63.09917 * rad;
const acrux = new Vector3(Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec));
for (const [date, sun, moon, star] of reference) {
  const frame = skyAt(Date.parse(date), geo.lat, geo.lon);
  assert(frame.sun.angleTo(direction(sun)) < 0.03 * rad, date + ' Sun');
  assert(frame.moon.angleTo(direction(moon)) < 0.35 * rad, date + ' Moon');
  assert(acrux.clone().applyMatrix3(frame.worldFromStars).angleTo(direction(star)) < 0.02 * rad, date + ' Acrux');
}
const night = skyAt(instant, geo.lat, geo.lon);
assert.equal(night.dark, 1);
assert(night.phase < 0.03);
const cluster = SKY_FIGURES.find(f => f.id === 'pleiades');
assert(figureDirection(cluster, night).y < 0);
const next = skyAt(nextDarkView(cluster, instant, geo), geo.lat, geo.lon);
assert(next.ms > instant && next.sunAltitude < -14 && figureDirection(cluster, next).y > Math.sin(16 * rad));
console.log('Sky clock, Ecuador dates, Sun, Moon, star directions and seasonal visibility passed.');

// The original identifiers are saved in player preferences and expedition records.
assert.deepEqual(SKY_FIGURES.filter(f => f.tradition === 'Andes').map(f => f.id),
  ['mayu', 'yacana', 'yutu', 'crux', 'pleiades']);
assert.equal(new Set(SKY_FIGURES.map(f => f.id)).size, SKY_FIGURES.length);
const targets = new Map();
for (const f of SKY_FIGURES) {
  assert(f.name && f.title && f.story && f.tradition && f.credit, f.id);
  assert.equal(new URL(f.source).protocol, 'https:', f.id);
  for (const [ra, dec] of [...f.anchors, ...(f.lines?.flat() ?? [])]) {
    assert(ra >= 0 && ra < 360 && Math.abs(dec) <= 90, f.id);
  }
  if (f.target) {
    if (targets.has(f.target)) assert.deepEqual(f.anchors, targets.get(f.target), f.id);
    targets.set(f.target, f.anchors);
  }
  const time = nextDarkView(f, instant, geo);
  assert(time && time > instant, f.id);
  const view = skyAt(time, geo.lat, geo.lon);
  assert(view.sunAltitude < -14 && figureDirection(f, view).y > Math.sin(16 * rad), f.id);
  for (const line of f.strokes || []) {
    assert(line.length >= 2 && line.every(star => Math.abs(star.length() - 1) < 1e-6), f.id);
  }
}
console.log('Verified dark viewing times and comparison anchors for', SKY_FIGURES.length, 'sky entries.');
