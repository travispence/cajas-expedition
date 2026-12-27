// Exercise this expedition against the same prepared ground and controller used by the browser.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PerspectiveCamera, Raycaster, Scene, Vector3 } from './vendor/three.module.js';
import {bankFungiForms,ledgeForms} from './js/rock-habitat.js';
import {fieldRockForms} from './js/field-props.js';
import { courses } from './js/race-courses.js';
import { curves } from './js/after-rain/memory.mjs';
import { stageHeight } from './js/hydrology/channel.js';
import { createWorld } from './js/world.js';
import { GLTFLoader } from './vendor/addons/loaders/GLTFLoader.js';
import { mamamagLayout, buildMamamagStudy } from './js/mamamag-study.js';
import { makeTrailFootprint } from './js/trail-surface.js';
import { PLANT } from './js/plant-art.js';
import { SoftwareRenderer } from './js/software-renderer.js';
import { createPilot, advancePilot, HIKER_PACE } from './js/motion.js';
import { sites } from './js/atlas-stories.js';
import { approach } from './js/field-atlas.js';
import { AIR, EVENING, HIKE, distance, followHike, makeHike } from './js/expedition-route.js';
import { figureDirection, parseSkyDate, SKY_FIGURES, skyAt } from './js/night-sky.js';

const file = (name) => new URL(name, import.meta.url);
const assets = new Map([
  ...[...fieldRockForms,...fieldRockForms.map(form=>form+'-far'),...ledgeForms,...bankFungiForms].map(form => [form+'.glb', file('./data/field-props/'+form+'.glb')]),
  ['sites.bin', file('./data/field/sites.bin')],
  ['sites.json', file('./data/field/sites.json')],
  ['zones.bin', file('./data/field/zones.bin')],
  ['terrain.json', file('./data/terrain.json')],
  ['lake-surface.bin', file('./data/lake-surface.bin')],
  ['terrain.bin', file('./data/terrain.bin')],
  ['shorelines.bin', file('./data/shorelines.bin')],
  ['shorelines.json', file('./data/shorelines.json')],
  ['shore-bank-grades.bin', file('./data/shore-bank-grades.bin')],
  ['shore-bank-grades.json', file('./data/shore-bank-grades.json')],
  ['scenery.json', file('./data/scenery.json')],
  ['land-cover.bin', file('./data/land-cover.bin')],
  ...['valley.json','cells.bin','shorelines.bin','lake-surface.bin'].map(name=>['east/'+name,file('./data/east/'+name)]),
]);
globalThis.fetch = async (url) => {
  const path = new URL(url).pathname.split('/');
  const target = assets.get(path.at(-2)==='east'?path.slice(-2).join('/'):path.at(-1));
  assert(target, 'Unexpected runtime request in the itinerary check');
  try { return new Response(await readFile(target)); }
  catch (error) { if (error.code === 'ENOENT') return new Response(null, {status:404}); throw error; }
};
const routes = JSON.parse(await readFile(file('./data/routes.json')));
const hike = makeHike(routes);
const scene = new Scene();
// Keep reproducing the original generator audit exactly. Then exercise the
// fitted game, including its walking detail and the mapped stream reaches.
const sourceGround = process.argv.includes('--source-ground');
const world = await createWorld(scene, {
  trailData:routes, withPlantTextures:false, withFieldSites:true,
  ...sourceGround ? {groundFit:null} : {withMappedReaches:true,withEastValley:true,terrainTextureSize:4096},
});
const farGround = sourceGround ? world.sampleBase : world.groundFit.field.ground;
const charco = world.lakes.find(lake=>lake.sourceId===2844);
assert.equal(charco.waterLevel,sourceGround ? 4046 : 4016);
if (!sourceGround) assert.equal(charco.mappedLevel,4046);
// Every wind rose should have dry footing and a short, flyable lead-in.
for (const site of sites) {
  const hiker=approach(site,world,true);
  for (const {x,z} of [site,hiker]) {
    assert(!world.sampleWater(x,z),site.name+' lake');
    assert(!world.streams.contains(x,z),site.name+' stream');
  }
  const bird=Object.assign(createPilot(),approach(site,world),{cruising:true});
  const gap=()=>Math.hypot(bird.x-site.x,bird.z-site.z);
  for(let i=0;i<800 && gap()>220;i++)advancePilot(bird,{thermalLift:0},.04,world);
  assert(gap()<=220,site.name+' flight misses the wind rose');
}
console.log('All nine field atlas walks and glides reach their wind roses.');
// Include camera overhang and a margin beyond both lateral stops. Check
// the fitted ground and water, not just the uncut DEM under each gate.
for(const course of courses) {
  const cos=Math.cos(course.heading),sin=Math.sin(course.heading);
  let minimum=Infinity;
  for(let d=-10;d<=course.length+5;d+=5)for(let side=-50;side<=50;side+=5){
    const x=course.x+sin*d+cos*side, z=course.z-cos*d+sin*side;
    const surface=Math.max(world.sampleHeight(x,z),world.sampleWaterLevel(x,z)??-Infinity);
    minimum=Math.min(minimum,course.altitude(d)-surface);
  }
  assert(minimum>course.radius+2,course.name+' race clearance '+minimum);
  console.log(course.name+' slalom minimum clearance '+minimum.toFixed(1)+' m.');
}


// Check the optional dressing on the same bundled terrain as the player.
const mamamag=mamamagLayout(world);
assert(mamamag && !world.sampleWater(mamamag.poses.walk.x,mamamag.poses.walk.z));
assert(!world.streams.contains(mamamag.poses.walk.x,mamamag.poses.walk.z));
assert(mamamag.poses.condor.y-world.sampleHeight(mamamag.poses.condor.x,mamamag.poses.condor.z)>8);
assert(Object.values(mamamag.rows).every(row=>row.length>0));
assert(mamamag.rows.puffballs.every(p=>!world.streams.contains(p.x,p.z)));
assert(mamamag.logs.every(log=>[log.a,log.b].every(p=>!world.streams.contains(p.x,p.z))));
const outletLoader=new GLTFLoader();
const mamamagProps=await buildMamamagStudy(mamamag,{loader:{async loadAsync(url){
  const bytes=await readFile(new URL(url));
  return outletLoader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
}}});
assert.equal(mamamagProps.children.filter(mesh=>mesh.isInstancedMesh).length,5);
assert.equal(mamamagProps.children.length,5+mamamag.logs.length);
assert(mamamagProps.children.every(mesh=>mesh.geometry.attributes.position.count>0));

// Sources share the same south-to-north DEM grid and north-negative world Z.
assert(world.streamMesh.geometry.index.count > 0);
const drainage = world.field.drainage;
assert(drainage.report.inferred > 0 && drainage.report.after.netUphill === 0);
assert(drainage.report.after.totalAscentM < drainage.report.before.totalAscentM);
assert(drainage.report.after.adverseOver1m < drainage.report.before.adverseOver1m);
const {carving,routed,after,erosion,prior,detourAudit} = drainage.report;
assert(after.worstAdverseM < routed.worstAdverseM && after.totalAscentM < routed.totalAscentM);
assert(carving.ranked.every(r=>r.after<=r.before));
assert(drainage.bedCuts.every(([,cm])=>cm>0 && cm<=carving.maxDepthM*100));
const ray=new Raycaster(), down=new Vector3(0,-1,0);
// Verify broad distribution and contact on the playable map using real instances.
const quadrantForms = Array.from({length:4},()=>new Set());
const rockColonies = new Set();
for (const stone of world.nearbyBoulders(0,0,Math.max(world.width,world.depth))) {
  if (stone.setting==='trail') continue;
  const e=stone.matrix.elements;
  quadrantForms[Number(e[12]>0)+2*Number(e[14]>0)].add(stone.form);
  if (stone.fungus && world.fungiOnStone(stone).length) rockColonies.add(stone.fungus);
}
for(const forms of quadrantForms) assert(fieldRockForms.every(form=>forms.has(form)));
assert(ledgeForms.every(form=>rockColonies.has(form)));
for (const form of fieldRockForms) {
  const mesh = world.terrainGroup.children.find(child => child.name === 'Boulders: '+form);
  assert(mesh?.count > 0, 'No field placement for '+form);
  const centre = new Vector3();
  const placement = mesh.matrix.clone();
  mesh.getMatrixAt(0, placement);
  centre.setFromMatrixPosition(placement);
  ray.set(centre.clone().add(new Vector3(0,20,0)), down);
  const hit = ray.intersectObject(mesh)[0];
  assert(hit, 'Ray missed '+form);
  assert(Math.abs(world.sampleHeight(centre.x,centre.z) -
    Math.max(world.sampleBase(centre.x,centre.z),hit.point.y)) < .002, 'Walk surface disagrees with '+form);
}
for(const {peak:[x,z],before,after:residual} of carving.ranked) {
  if(residual>=before)continue;
  ray.set(new Vector3(x,3000,z),down);
  const hit=ray.intersectObjects(world.terrainGroup.children.filter(mesh=>mesh.name.startsWith('Terrain ')),false)[0];
  assert(hit && Math.abs(hit.point.y-farGround(x,z))<.012,'Terrain mesh disagrees with the carved bed at '+[x,z]);
}
// The meadow trial cuts into the outside slope. Both the walk surface and
// rendered terrain should meet the river at its foot and the turf at its lip.
const cutbank=world.streams.cutbank.reduce((a,b)=>a.retreat>b.retreat?a:b);
const bankHeight=offset=>{
  const x=cutbank.x+offset*cutbank.nx,z=cutbank.z+offset*cutbank.nz;
  ray.set(new Vector3(x,3000,z),down);
  const hit=ray.intersectObjects(world.terrainGroup.children.filter(m=>m.name.startsWith('Terrain ')),false)[0];
  assert(hit && Math.abs(hit.point.y-world.sampleBase(x,z))<.016);
  return hit.point.y;
};
assert(Math.abs(bankHeight(-1)-cutbank.bed)<.04);
assert(bankHeight(.55)-cutbank.bed>.65);
assert(world.bankFringe.geometry.index.count>0);
// Repeat the generator's audit on the loaded player surface, including the
// exact same two-metre sampling through each junction and local crest.
assert(detourAudit.adverseOver1m<prior.adverseOver1m);
assert(erosion.example && erosion.reaches.includes(erosion.exampleReach));
assert(drainage.report.rerouted.includes(erosion.exampleReach));
const [bendX,bendZ]=erosion.example;
ray.set(new Vector3(bendX,3000,bendZ),down);
const groundHit=ray.intersectObjects(world.terrainGroup.children.filter(mesh=>mesh.name.startsWith('Terrain ')),false)[0];
assert(groundHit && Math.abs(groundHit.point.y-farGround(bendX,bendZ))<.012);
let worst=0,uphillMetres=0,overOne=0,underOne=0;
for (const [i,outlet] of drainage.outlets.entries()) {
  const line=drainage.lines[i], end=line.at(-1);
  assert(world.sampleBase(...end) <= world.sampleBase(...line[0]) + .02,'Stream '+i+' ends above its source');
  let low=world.sampleBase(...line[0]),previous=low,rise=0;
  for(let k=1;k<line.length;k++) {
    const [x,z]=line[k-1], dx=line[k][0]-x, dz=line[k][1]-z, steps=Math.ceil(Math.hypot(dx,dz)/2);
    for(let j=1;j<=steps;j++) {
      const h=world.sampleBase(x+dx*j/steps,z+dz*j/steps);
      low=Math.min(low,h);rise=Math.max(rise,h-low);uphillMetres+=Math.max(0,h-previous);previous=h;
    }
  }
  if(i===drainage.report.contourAudit.llaviucu.reach){
    if(sourceGround) assert(Math.abs(rise-drainage.report.contourAudit.llaviucu.after)<.001);
    let minimum=Infinity,climb=0;
    for(let k=1;k<line.length;k++){
      const [x,z]=line[k-1],dx=line[k][0]-x,dz=line[k][1]-z,n=Math.ceil(Math.hypot(dx,dz)/.1);
      for(let j=0;j<=n;j++){
        const h=world.sampleBase(x+dx*j/n,z+dz*j/n);
        minimum=Math.min(minimum,h);climb=Math.max(climb,h-minimum);
      }
    }
    assert(climb<1,'A local rise on Río Llaviucu exceeds 1 m between audit stations');
  }
  worst=Math.max(worst,rise);if(rise>1)overOne++;if(rise<1)underOne++;
  if(outlet.type==='wetland')assert.equal(world.sampleLandCover(...end),'Herbaceous wetland');
  if(outlet.type==='lake')assert(world.sampleWater(...end));
}
const audit=drainage.report.contourAudit;
if (sourceGround) {
  assert.equal(Math.round(10*worst)/10,after.worstAdverseM);
  assert.equal(Math.round(10*uphillMetres)/10,after.totalAscentM);
  assert.equal(overOne,after.adverseOver1m);
  assert.equal(underOne,audit.underOne);
  assert.equal(underOne-erosion.underOne,audit.newlyUnderOne);
} else {
  assert(worst<after.worstAdverseM && uphillMetres<after.totalAscentM);
  assert(overOne<after.adverseOver1m && underOne>audit.underOne);
}
console.log(`${sourceGround?'Survey':'Game'} drainage, ${drainage.lines.length} reaches, ${overOne} with a rise over 1 m. Worst rise ${worst.toFixed(1)} m, total ${uphillMetres.toFixed(1)} m.`);
assert(audit.llaviucu.after<1 && audit.llaviucu.upperRise<1);
assert.equal(world.field.rivers[audit.llaviucu.reach].name,'Río Llaviucu');
assert(drainage.contourOffsets.length>0);

// The field-study seed must survive a Taller refresh, and every visible stone
// must still participate in the walking surface after a park terrain update.
const bankStudy=world.llaviucuBoulders;
const mainBoulder=bankStudy.view.target;
const meadowRocks=[...world.nearbyBoulders(mainBoulder.x,mainBoulder.z,12)]
  .filter(stone=>stone.setting==='llaviucu-bank');
assert.equal(meadowRocks.length,18);
assert(meadowRocks.some(stone=>stone.seed===4171015352 && world.fungiOnStone(stone).length>0));
for (const stone of meadowRocks) {
  const [x,,z]=stone.matrix.elements.slice(12);
  assert(!world.sampleWater(x,z) && !world.streams.contains(x,z));
  assert(world.sampleHeight(x,z)>world.sampleBase(x,z)+.04);
}

// Network placements must stay dry and walkable, even outside detail range.
const streamBanks=world.streamBoulders;
assert(new Set(streamBanks.banks.map(b=>b.reach)).size>10);
for (const bank of streamBanks.banks) {
  assert(bank.poses.length>=3);
  for (const p of bank.poses) {
    assert(!world.streams.contains(p.x,p.z) && !world.sampleWater(p.x,p.z));
    assert(world.sampleHeight(p.x,p.z)>world.sampleBase(p.x,p.z)+p.size*.07);
  }
}
for (const kind of ['steep-bank','inside-bend','low-bank']) {
  const view=streamBanks.views[kind], eye=view.bank;
  streamBanks.update(new Vector3(eye.x,world.sampleBase(eye.x,eye.z)+1.85,eye.z));
  const bank=streamBanks.banks.find(b=>b.kind===kind && b.detail?.visible);
  assert(bank?.detail.children.length>0);
  assert(bank.poses.every(p=>p.mesh.geometry!==p.shape.support));
  // Software tufts retain a complete nine-vertex blade and both basal corners.
  for (const grass of bank.detail.children) {
    if(grass===bank.colony) continue;
    const pos=grass.geometry.attributes.position;
    for (let i=0;i<pos.count;i+=9*19) {
      const x=(pos.getX(i)+pos.getX(i+1))/2,z=(pos.getZ(i)+pos.getZ(i+1))/2;
      assert(Math.abs(pos.getY(i)-world.sampleBase(x,z))<.035);
      assert(!world.streams.contains(x,z));
    }
  }
}
for(const preset of bankFungiForms) {
  const {bank:eye}=streamBanks.views[preset];
  streamBanks.update(new Vector3(eye.x,world.sampleBase(eye.x,eye.z)+1.85,eye.z));
  const bank=streamBanks.banks.find(b=>b.colony?.visible && b.colony.name===preset);
  assert(bank?.colony.children.length>=2);
  const {x,z}=bank.colonySite;
  assert(!world.streams.contains(x,z) && !world.sampleWater(x,z));
  const host=bank.colony.children[0];
  bank.colony.updateMatrixWorld(true);
  for(const body of bank.colony.children.slice(1)) {
    const root=new Vector3().setFromMatrixPosition(body.matrixWorld);
    const normal=new Vector3(0,preset==='pale-wood'?0:1,preset==='pale-wood'?1:0).transformDirection(body.matrixWorld);
    const ray=new Raycaster(root.clone().addScaledVector(normal,.005),normal.negate());
    assert(ray.intersectObject(host).some(hit=>hit.faceIndex<host.geometry.userData.hostFaces && Math.abs(hit.distance-.005)<.0001));
  }
}
// Re-entering a bank must reproduce the same attached colony after detail eviction.
const bendView=streamBanks.views['inside-bend'].bank;
const bendEye=new Vector3(bendView.x,world.sampleBase(bendView.x,bendView.z)+1.85,bendView.z);
function bendColony() {
  streamBanks.update(bendEye);
  const bank=streamBanks.banks.find(b=>b.kind==='inside-bend' && b.detail?.visible);
  return bank.poses.flatMap(p=>world.fungiOnStone(p.stone).map(body=>{
    assert(p.stone.contacts.length>0 && p.mesh.geometry.hasAttribute('lichenCover'));
    assert(body.matrix.elements[13]>world.sampleBase(body.matrix.elements[12],body.matrix.elements[14]));
    return [p.seed,p.stone.fungus,...body.matrix.elements];
  }));
}
const initialColony=bendColony();
assert(initialColony.length>0);
streamBanks.update(new Vector3(0,10000,0));
assert.deepEqual(bendColony(),initialColony);
streamBanks.update(new Vector3(0,10000,0));
assert(streamBanks.banks.every(b=>!b.detail && !b.group.visible));

const {position: streamPosition,flowing,bedrock,studyCut} = world.streamMesh.geometry.attributes;
const connections = world.streamMesh.geometry.index.array;
// Original rows retain three water vertices and two dry-bank vertices.
let checkedCascadeRows=0;
for(let i=0;i<world.streams.sections*5;i+=5) {
  // Only mapped oblique stair lips spill first on one side.
  for (const edge of [i,i+2]) {
    const delta=Math.abs(streamPosition.getY(edge)-streamPosition.getY(i+1));
    if (!sourceGround && bedrock.getX(i+1)>1) assert(delta<.6);
    else assert.equal(delta,0);
  }
  const x=streamPosition.getX(i+1),z=streamPosition.getZ(i+1);
  if(Math.hypot(x-3978.66,z+5815.38)<25) {
    const clearance=streamPosition.getY(i+1)-world.sampleBase(x,z);
    assert(clearance>.025 && clearance<.045,'Water at the showcase cascade must skim the bed');
    checkedCascadeRows++;
  }
}
assert(checkedCascadeRows>0);
// The rounded pool cuts back an exposed cap and fills the opposite notch.
for(const [x,z,wet] of [[5760.80,2838.61,false],[5767.10,2841.18,true]]) {
  ray.set(new Vector3(x,3000,z),down);
  const hits=ray.intersectObject(world.streamMesh,false).filter(hit=>{
    const margin=world.streamMesh.geometry.attributes.margin;
    return [hit.face.a,hit.face.b,hit.face.c].every(id=>margin.getX(id)===0);
  });
  assert.equal(hits.length,Number(wet),'Rounded confluence shoreline at '+[x,z]);
  if(wet)assert(hits[0].point.y>world.sampleBase(x,z),'Terrain masks the rounded inlet');
}
const {current:station,transit,hydraulic,stageLift,response,margin:drySide}=world.streamMesh.geometry.attributes;
// Count only connected, unclipped centre-to-centre edges, once per span.
// Survey rises above and visible current below are different measurements.
let connected=0,running=0,upstream=0,deep=0,maxBed=0,variable=0;
for(let i=0;i<connections.length;i+=3)for(let k=0;k<3;k++) {
  const a=connections[i+k],b=connections[i+(k+1)%3];
  if(station.getX(a)!==0 || station.getX(b)!==0)continue;
  const [from,to]=station.getY(a)<station.getY(b)?[a,b]:[b,a];
  const rise=streamPosition.getY(to)-streamPosition.getY(from);
  const nearRise=studyCut ? rise-studyCut.getX(to)+studyCut.getX(from) : rise;
  if(!sourceGround && a===from && to===from+5 && !drySide.getX(a) && !drySide.getX(b)
      && station.getY(to)>station.getY(from)) {
    const length=Math.hypot(streamPosition.getX(to)-streamPosition.getX(from),streamPosition.getZ(to)-streamPosition.getZ(from));
    connected+=length;
    assert(transit.getX(to)>transit.getX(from),'Travel time reversed on a connected channel');
    if(flowing.getX(a) && flowing.getX(b)){
      running+=length;
      let worst=Math.max(rise,nearRise);
      const head=stageLift.getX(from),tail=stageLift.getX(to);
      const before=curves[response.getX(from)],after=curves[response.getX(to)];
      // Equal lift and stage cannot change the grade. Else check all
      // storm knots. The difference is linear between each pair.
      if(head!==tail || before!==after){
        variable++;
        const base=worst;
        for(let n=0;n<before.length;n++)
          worst=Math.max(worst,base+stageHeight*(after[n].level*tail-before[n].level*head));
      }
      if(worst>.0021)upstream+=length;
    }
    const bed=hydraulic.getX(from)*1.2;
    if(bed>.5)deep+=length;
    maxBed=Math.max(maxBed,bed);
  }
  if(station.getY(to)>station.getY(from) && Math.max(rise,nearRise)>.021)
    assert.equal(flowing.getX(from)+flowing.getX(to),0,'Current animates across an uphill seam');
}
if(!sourceGround){
  console.log(`Current active at both ends of ${(running/1000).toFixed(2)} of ${(connected/1000).toFixed(2)} km checked, ${upstream.toFixed(1)} m uphill. Deep channel profiles over ${(deep/1000).toFixed(2)} km, maximum ${maxBed.toFixed(2)} m.`);
  assert(connected>175000 && running>.86*connected && deep>1500 && maxBed>.70);
  assert(variable>0);
  console.log(`Checked all ${curves[0].length} storm stages on ${variable} spans with changing grade.`);
  assert.equal(upstream,0,'Current climbing a seam over 2 mm');
  const wetlandEnds=drainage.outlets.flatMap((outlet,i)=>outlet.type==='wetland'?[drainage.lines[i].at(-1)]:[]);
  const mapped=world.wetlands.describe(10440,4742);
  assert.equal(mapped.way,1122465174);
  assert(wetlandEnds.length===11 && wetlandEnds.every(([x,z])=>world.wetlands.at(x,z)>.50));
  console.log(`Wetland margins at all ${new Set(wetlandEnds.map(p=>p.join(','))).size} distinct drainage termini. Llaviucu way ${mapped.way} present.`);
}
const flow = world.streamMesh.geometry.attributes.current;
assert(flow.count === world.streamMesh.geometry.attributes.position.count);
assert(world.streams.ledges.length > 0);
for (const ledge of world.streams.ledges) {
  assert(world.streams.contains(ledge.x,ledge.z), 'Cascade outside its wet footprint');
  assert(ledge.rise > 0 && ledge.rise < 1);
}
assert(Math.max(...world.streams.ledges.map(s => s.width)) > 2 * Math.min(...world.streams.ledges.map(s => s.width)));
assert(world.field.crossings.length > 0 && world.field.spotHeights.length > 0);
const shorePhoto = world.field.photos.find(photo => photo.title === 'Lagunas Unidas from a grassy shore');
assert(shorePhoto && world.localZone(shorePhoto.x,shorePhoto.z).includes('Páramo'));
const location = world.worldToGeo(shorePhoto.x,shorePhoto.z);
assert(Math.abs(location.lon + 79.2195) < .00001 && Math.abs(location.lat + 2.7713) < .00001);
for (const photo of world.field.photos) {
  let accessible = false;
  for (let r = 0; r <= 35 && !accessible; r += 5) {
    for (let direction = 0; direction < 16; direction++) {
      const angle = direction * Math.PI / 8;
      const x = photo.x + r*Math.cos(angle), z = photo.z + r*Math.sin(angle);
      if (!world.sampleWater(x,z) && Math.hypot(
        (world.sampleHeight(x+1,z)-world.sampleHeight(x-1,z))/2,
        (world.sampleHeight(x,z+1)-world.sampleHeight(x,z-1))/2) < 1.1) { accessible = true; break; }
    }
  }
  assert(accessible, 'No reachable ground at ' + photo.title);
  assert((await readFile(file('./data/field/' + photo.file))).subarray(8,12).toString() === 'WEBP');
}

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
  const terrain = world.terrainGroup.children.filter(mesh => mesh.name.startsWith('Terrain '));
  const gradedBanks = [[197, 2932, -2489.72, .4], [257, 3565.16, -3250.88, .4], [186, -1683.69, 349.74, 1.05]];
  for (const [lake, x, z, tolerance] of gradedBanks) {
    const ground = world.sampleBase(x, z);
    assert(!world.sampleWater(x, z), 'The graded bank should be dry');
    const rise = ground-world.lakes[lake].worldY;
    if (sourceGround) assert(Math.abs(rise)<tolerance, 'The low bank still drops away from the lake');
    else assert(rise>=0 && rise<1.5, 'The dry bank should rise gently above the lake');
    ray.set(new Vector3(x, 3000, z), down);
    const hit = ray.intersectObjects(terrain, false)[0];
    assert(hit && Math.abs(hit.point.y - ground) < .015, 'The graded bank mesh disagrees with the walking surface');
  }
  console.log('All 11 mapped islands are dry and raised. Toreadora and Unidas both grade from bank to open water.');
}

function checkWalkingDetail() {
  const camera = new PerspectiveCamera();
  const terrain = () => world.terrainGroup.children.filter(mesh=>mesh.name.startsWith('Terrain '));
  const {x,z} = hike.at(688);
  const floor = world.sampleBase(x,z);
  const original = terrain().map(mesh=>mesh.geometry.index.array.slice());
  function walk() {
    camera.position.set(x,floor+1.85,z);
    world.update(0,10,camera,true);
    ray.set(new Vector3(x,3000,z),down);
    const [hit]=ray.intersectObjects(terrain(),false);
    assert(hit?.object.name.startsWith('Terrain detail '));
    assert(Math.abs(hit.point.y-floor)<.035,'The worn tread and the walk height disagree');
    return hit.object.geometry.attributes.studyFit.getY(hit.face.a);
  }
  assert(Math.abs(floor-farGround(x,z))>.03,'The trail must be cut into the hill');
  assert(walk()>1);
  world.groundFit.field.showTrails({osm:false,etapa:false});
  assert.equal(walk(),0);
  world.groundFit.field.showTrails({osm:true,etapa:true});
  assert(walk()>1);
  camera.position.y+=250;
  world.update(0,10,camera,true);
  assert.equal(terrain().length,original.length);
  for (const [i,mesh] of terrain().entries()) {
    // Cell ranges may have been regrouped but every face must be back.
    const indices=mesh.geometry.index.array;
    if (mesh.geometry.index.version) assert.deepEqual(indices.slice().sort(),original[i].sort());
  }
}

function checkShoreScenery() {
  const footprint = makeTrailFootprint([...routes.network, ...routes.etapa]);
  const plants = world.trailPlantTiles.flatMap(tile => tile.sites);
  for (const plant of plants) {
    assert(!world.streams.contains(plant.x, plant.z), 'A trail plant is rooted in the streambed');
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
  if (!sourceGround) checkWalkingDetail();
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
    if(Math.abs(x-world.centerX)>world.width/2 || Math.abs(z)>world.depth/2)break;
    assert(world.sampleHeight(x,z)<eye+ray.y*d,'Yacana is below the modeled skyline');
  }
  console.log('Walked '+Math.round(pilot.distance)+' m at '+(HIKER_PACE.initial*HIKER_PACE.walk)+' m/s. Both lake sightlines and Yacana clear the terrain.');
} finally {world.dispose();}
