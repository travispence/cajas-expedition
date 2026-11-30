// Exercise this expedition against the same prepared ground and controller used by the browser.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PerspectiveCamera, Scene } from './vendor/three.module.js';
import { createWorld } from './js/world.js';
import { makeTrailFootprint } from './js/trail-surface.js';
import { PLANT } from './js/plant-art.js';
import { SoftwareRenderer } from './js/software-renderer.js';
import { createPilot, HIKER_PACE } from './js/motion.js';
import { AIR, EVENING, HIKE, distance, followHike, makeHike } from './js/expedition-route.js';
import { figureDirection, parseSkyDate, SKY_FIGURES, skyAt } from './js/night-sky.js';

const file = (name) => new URL(name, import.meta.url);
const assets = new Map([
  ['terrain.json', file('./data/terrain.json')],
  ['lake-surface.bin', file('./data/lake-surface.bin')],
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

// Survey rings include islands too small for the original 40 m walking grid.
const islandChecks = [
  [186, 225.381, 229.341], [197, 321.326, 310.237], [198, 302.658, 308.651],
  [299, 158.100, 154.446], [299, 160.494, 152.096],
  [301, 328.474, 167.955], [301, 321.992, 162.910], [301, 324.237, 171.151],
  [301, 314.855, 182.655], [301, 310.454, 180.992], [301, 322.586, 163.899],
];
function checkLakeShores() {
  assert.equal(world.lakes.reduce((n, lake) => n + (lake.islands?.length || 0), 0), islandChecks.length);
  for (const [lake, gx, gy] of islandChecks) {
    const p = world.gridToWorld(gx, gy, 0);
    assert(!world.sampleWater(p.x, p.z), 'An IGM island was filled with water');
    assert(world.sampleHeight(p.x, p.z) > world.lakes[lake].worldY + .3, 'An island crown is underwater');
  }
  const mesh = world.waterGroup.children[0], position = mesh.geometry.attributes.position;
  const uv = mesh.geometry.attributes.lakeUv, atlas = mesh.material.uniforms.uBanks.value.image;
  const samples = [
    [197, 319.105, 301.426, 'bank'], [197, 323.060, 303.680, 'open'],
    [257, 339.207, 324.762, 'bank'], [257, 339.500, 326.050, 'open'],
  ];
  for (const [lake, gx, gy, kind] of samples) {
    const p = world.gridToWorld(gx, gy, 0);
    assert(world.sampleWater(p.x, p.z), 'The water surface missed a mapped point');
    // Mapping is affine within a lake. Recover the sample from a vertex as both renderers do.
    let i = 0;
    while (i < uv.count && Math.floor(uv.getZ(i) * world.lakes.length) !== lake) i += 3;
    assert(i < uv.count);
    const x = Math.round(uv.getX(i) * atlas.width - .5 + (p.x - position.getX(i)) / 5);
    const y = Math.round(uv.getY(i) * atlas.height - .5 - (p.z - position.getZ(i)) / 5);
    const shade = atlas.data[y * atlas.width + x];
    assert(kind === 'bank' ? shade < 80 : shade >= 248, 'Lake appearance disagrees with its mapped bank');
  }
  console.log('All 11 mapped islands are dry and raised. Toreadora and Unidas both grade from bank to open water.');
}

function checkShoreScenery() {
  const footprint = makeTrailFootprint([...routes.network, ...routes.etapa]);
  const plants = world.trailPlantTiles.flatMap(tile => tile.sites);
  for (const plant of plants) {
    assert(!world.sampleWater(plant.x, plant.z), 'A shore plant is rooted in the lake');
    assert(!footprint(plant.x, plant.z), 'A shore plant is rooted on the trail');
  }
  for (const station of [30, 800]) {
    const point = hike.at(station);
    const nearby = plants.filter(site => distance(point, site) < 55);
    assert(nearby.some(site => site.kind === PLANT.straw) && nearby.some(site => site.kind === PLANT.puya),
      'The open approach needs both tussocks and rosettes');
    const stones = world.nearbyBoulders(point.x, point.z, 85);
    assert([...stones].some(stone => stone.bankStone && stone.form === 'pavement'),
      'Missing exposed shore slabs beside the hike');
  }
}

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
    world.setVegetation(false);
    renderer.render(scene,camera,true);
    assert(actual.some((pixel,i) => pixel!==renderer.pixels[i]), 'Canvas vegetation control did not change the walking view');
    world.setVegetation(true);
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
  checkLakeShores();
  checkShoreScenery();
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
