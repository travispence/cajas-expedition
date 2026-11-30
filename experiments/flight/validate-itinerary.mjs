// Exercise this expedition against the same prepared ground and controller used by the browser.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PerspectiveCamera, Scene } from './vendor/three.module.js';
import { createWorld } from './js/world.js';
import { SoftwareRenderer } from './js/software-renderer.js';
import { createPilot, HIKER_PACE } from './js/motion.js';
import { AIR, EVENING, HIKE, distance, followHike, makeHike } from './js/expedition-route.js';
import { figureDirection, parseSkyDate, SKY_FIGURES, skyAt } from './js/night-sky.js';

const file = (name) => new URL(name, import.meta.url);
const assets = new Map([
  ['terrain.json', file('./data/terrain.json')],
  ['terrain.bin', file('./data/terrain.bin')],
  ['shorelines.json', file('./data/shorelines.json')],
  ['scenery.json', file('./data/scenery.json')],
  ['land-cover.bin', file('./data/land-cover.bin')],
]);
globalThis.fetch = async (url) => {
  const target = assets.get(new URL(url).pathname.split('/').at(-1));
  assert(target, 'Unexpected runtime request in the itinerary check');
  try { return new Response(await readFile(target)); }
  catch (error) { if (error.code === 'ENOENT') return new Response(null, {status:404}); throw error; }
};
const routes = JSON.parse(await readFile(file('./data/routes.json')));
const hike = makeHike(routes);
const scene = new Scene();
const world = await createWorld(scene, {trailData:routes,withPlantTextures:false});

function checkTrailheadRendering(start, lake) {
  const context = {
    createImageData: (w, h) => ({data:new Uint8ClampedArray(w*h*4)}),
    putImageData() {},
  };
  const renderer = new SoftwareRenderer({style:{},getContext:()=>context});
  try {
    renderer.setSize(640, 400);
    renderer.setWorld(world);
    const camera = new PerspectiveCamera(65, 640/400, .5, 70000);
    camera.position.set(start.x, world.sampleHeight(start.x,start.z)+2, start.z);
    camera.lookAt(lake.worldX,lake.worldY+7,lake.worldZ);
    renderer.render(scene,camera,true);
    const actual = renderer.pixels.slice(), visible = renderer.info.render.triangles;
    // Compare against the same depth-tested scene with every visible batch submitted.
    renderer.depthTiles.hides = () => false;
    renderer.render(scene,camera,true);
    assert(visible > 0 && visible < renderer.info.render.triangles / 2, 'The trailhead should skip most hidden terrain');
    assert(actual.every((pixel,i)=>pixel===renderer.pixels[i]), 'Occlusion changed the trailhead image');
    console.log(`Canvas trailhead matches all ${actual.length} reference pixels with ${visible} of ${renderer.info.render.triangles} triangles.`);
    renderer.adaptResolution(8, 1.2);
    renderer.setSize(640,400);
    assert(renderer.width < 640, 'A slow walking view should reduce its drawing resolution');
    renderer.render(scene,camera,true);
    assert.equal(renderer.width,640,'The field camera must still receive full resolution');
    assert(actual.every((pixel,i)=>pixel===renderer.pixels[i]), 'The full-size exposure changed');
  } finally { renderer.dispose(); }
}
try {
  assert.equal(world.lakes[197].name,'Toreadora');
  assert.equal(world.lakes[257].name,'Unidas');
  assert.equal(hike.end.s,1000);
  const start=hike.points[0], pilot=Object.assign(createPilot(), start, {mode:'walk'});
  checkTrailheadRendering(start, world.lakes[197]);
  assert(!world.sampleWater(start.x,start.z));
  const cursor={index:1,join:null,direction:1};
  for(let i=0; i<9000; i++) {
    const walking=followHike(pilot,.04,world,hike,cursor,false);
    assert(!pilot.walkingBlocked,'The hiker hit water or a rock along the authored route');
    if(!walking) break;
  }
  assert(distance(pilot,hike.end)<.03);
  assert(Math.abs(pilot.distance-(HIKE.end-HIKE.start))<.25);
  for(const [position,lake] of [[start,world.lakes[197]],[hike.end,world.lakes[257]]]) {
    const eye=world.sampleHeight(position.x,position.z)+1.85;
    const steps=Math.ceil(Math.hypot(position.x-lake.worldX,position.z-lake.worldZ)/2);
    for(let i=1; i<steps; i++) {
      const t=i/steps,x=position.x+(lake.worldX-position.x)*t,z=position.z+(lake.worldZ-position.z)*t;
      assert(world.sampleHeight(x,z)<=eye+(lake.worldY+.3-eye)*t+.1,'Lake blocked in the field camera');
    }
  }
  const lookout=AIR.at(-1),geo=world.worldToGeo(lookout.x,lookout.z);
  assert(!world.sampleWater(lookout.x,lookout.z));
  const sky=skyAt(parseSkyDate(EVENING),geo.lat,geo.lon);
  const ray=figureDirection(SKY_FIGURES.find(f=>f.id==='yacana'),sky);
  assert(sky.sunAltitude < -12 && ray.y>0);
  const eye=world.sampleHeight(lookout.x,lookout.z)+1.85;
  for(let d=5; d<24000; d+=8) {
    const x=lookout.x+ray.x*d,z=lookout.z+ray.z*d;
    if(Math.abs(x)>world.width/2 || Math.abs(z)>world.depth/2)break;
    assert(world.sampleHeight(x,z)<eye+ray.y*d,'Yacana is below the modeled skyline');
  }
  console.log('Walked '+Math.round(pilot.distance)+' m at '+(HIKER_PACE.initial*HIKER_PACE.walk)+' m/s. Both lake sightlines and Yacana clear the terrain.');
} finally {world.dispose();}
