import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from '../vendor/three.module.js';
import { skyAt, parseSkyDate } from '../js/night-sky.js';
import { nightUniforms, bindNight, paintSoftwareSky, lightForSky } from '../js/night-renderer.js';
import { planets, planetSampler, nextPlanet, showers, showerAt, showerWindow, shootingStars } from '../js/sky-events.js';

const geo = {lat:-2.8,lon:-79.25};
const jan = parseSkyDate('2026-01-15T21:00');
const at = ms=>skyAt(ms,geo.lat,geo.lon);
const gem = showers.find(s=>s.id==='geminids');
const maximum = parseSkyDate('2026-12-14T02:30');

test('seven apparent planet directions match JPL Horizons at the same instant in Cajas',()=>{
  // Observer table, JD 2461056.583333 UT, geodetic -79.25,-2.8,4 km.
  // Quantities 4 and 9, targets 199, 299, 499, 599, 699, 799, 899.
  const reference = [[238.073909,-36.246984,-1.105],[242.501847,-31.694031,-3.908],
    [240.221677,-35.051411,1.048],[57.697780,39.663661,-2.671],[267.749498,22.147202,1.026],
    [334.749370,65.320667,5.668],[269.813165,24.055477,7.785]];
  const sample = planetSampler(), bodies = sample(at(jan),geo);
  assert.deepEqual(bodies.map(b=>b.name),planets);
  bodies.forEach(({name,dir,altitude,mag,visible},i)=>{
    const [az,alt,m] = reference[i];
    assert.ok(Math.abs((Math.atan2(dir.x,-dir.z)*180/Math.PI+360)%360-az)<.01,name);
    assert.ok(Math.abs(altitude-alt)<.01,name);
    assert.ok(Math.abs(mag-m)<.2,name);
    assert.equal(visible,alt>0);
  });
  assert.ok(sample(at(jan+30000),geo)[3].dir.distanceTo(bodies[3].dir)>.001);
  assert.ok(sample(at(parseSkyDate('2026-01-16T12:00')),geo).every(p=>!p.light));
  for (const name of planets) {
    const time = nextPlanet(name,jan,geo);
    assert.ok(time>jan && sample(at(time),geo).find(p=>p.name===name).visible,name);
  }
});

test('annual activity follows solar longitude, local darkness and a rising radiant',()=>{
  const peak = showerAt(gem,at(maximum));
  assert.ok(peak.active && peak.visible && peak.altitude>45);
  assert.ok(!showerAt(gem,at(jan)).active);
  assert.ok(!showerAt(gem,at(parseSkyDate('2026-12-14T12:00'))).visible);
  assert.ok(!showerAt(gem,at(parseSkyDate('2026-12-13T19:30'))).visible);
  const quadrantids = showers[0];
  for (const stamp of ['2026-12-31T23:00','2027-01-03T04:00'])
    assert.ok(showerAt(quadrantids,at(parseSkyDate(stamp))).active);
  for (const s of showers) {
    const {peak,time} = showerWindow(s,jan,geo), sky = at(time);
    assert.ok(Math.abs(showerAt(s,at(peak)).delta)<.001,s.id);
    assert.ok(time>=jan && sky.sunAltitude<-12 && showerAt(s,sky).visible,s.id);
  }
});

test('the last selectable local minute does not produce a jump outside the date field',()=>{
  const end = parseSkyDate('9999-12-31T23:59');
  assert.ok(Number.isFinite(end));
  assert.equal(nextPlanet('Mars',end,geo),null);
  assert.equal(showerWindow(gem,end,geo),null);
});

test('trails travel outward, respect reduced motion and vanish outside the shower window',()=>{
  const streak=shootingStars(), event=showerAt(gem,at(maximum));
  const ray = new Vector3();
  let seen=0;
  for(let i=0;i<600;i++){
    streak.update([event],i/30,gem.id,false);
    if(!streak.head.w)continue;
    seen++;
    ray.copy(streak.head);
    assert.ok(ray.angleTo(event.dir)>streak.tail.angleTo(event.dir));
  }
  assert.ok(seen>0);
  streak.update([event],4,gem.id,true);
  assert.equal(streak.head.w,0);
  for(let i=0;i<120;i++){
    streak.update([showerAt(gem,at(jan))],i/12,gem.id,false);
    assert.equal(streak.head.w,0);
  }
});

test('WebGL and Canvas use the same planet direction and preserve foreground depth',()=>{
  const frame = at(jan), light=lightForSky(frame);
  frame.planets=planetSampler()(frame,geo);
  frame.streak=shootingStars();
  const jupiter=frame.planets[3], uniforms=nightUniforms();
  bindNight(uniforms,frame,null,false);
  assert.equal(uniforms.uPlanets.value[3].w,jupiter.light);
  assert.equal(uniforms.uMeteorHead.value,frame.streak.head);
  const camera=new PerspectiveCamera(60,1,.1,100);
  camera.lookAt(jupiter.dir);camera.updateMatrixWorld();
  const renderer={width:41,height:41,pixels:new Uint32Array(1681),depth:new Float32Array(1681)};
  paintSoftwareSky(renderer,camera,{frame,light});
  assert.ok((renderer.pixels[840]&255)>200);
  renderer.depth[840]=1;
  renderer.pixels[840]=42;
  paintSoftwareSky(renderer,camera,{frame,light});
  assert.equal(renderer.pixels[840],42);
});
