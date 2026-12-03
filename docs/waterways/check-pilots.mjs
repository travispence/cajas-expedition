// Run from any directory. Report playable elevations in metres at <= 0.5 m spacing.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Scene, Raycaster, Vector3} from '../../experiments/flight/vendor/three.module.js';
import {createWorld} from '../../experiments/flight/js/world.js';

const read=async path=>JSON.parse(await readFile(new URL(path,import.meta.url)));
globalThis.fetch=async url=>new Response(await readFile(url));
const field='../../experiments/flight/data/';
const [routes,pilot,atlas,source] = await Promise.all([
  read(field+'routes.json'),read(field+'field/osohuaycu-pilot.json'),read('atlas.json'),read('osm-waterways.json')
]);
const r=atlas.records.find(v=>v.id==='o390489753-9'),way=source.ways.find(w=>w.id===r.way);
const osm=way.coords.slice(way.nodes.indexOf(r.startNode),way.nodes.indexOf(r.endNode)+1)
  .map(([lon,lat])=>[(lon-atlas.origin[0])*atlas.scale[0]-atlas.size[0]/2,
    atlas.size[1]/2-(lat-atlas.origin[1])*atlas.scale[1]]);
function measure(world,line) {
  let low=Infinity,high=0,first,last,station=0,crest;
  for(let i=1;i<line.length;i++){
    const [x,z]=line[i-1],[bx,bz]=line[i],length=Math.hypot(bx-x,bz-z),steps=Math.max(1,Math.ceil(length/.5));
    for(let j=i===1 ? 0 : 1;j<=steps;j++){
      const t=j/steps;
      last=world.sampleBase(x+t*(bx-x),z+t*(bz-z))+world.baseElevation;
      first??=last; low=Math.min(low,last);
      if(last-low>high){high=last-low;crest=station+length*t;}
    }
    station+=length;
  }
  return {length:+station.toFixed(2),drop:+(first-last).toFixed(2),rise:+high.toFixed(2),crest:+(crest??0).toFixed(1)};
}
async function inspect(enabled){
  const scene=new Scene(), world=await createWorld(scene,{trailData:routes,withPlantTextures:false,
    withFieldSites:true,toreadoraPilot:enabled,osohuaycuPilot:enabled});
  const {lines,outlets}=world.field.drainage;
  if(enabled){
    const join=lines[242].at(-1);
    assert.deepEqual(lines[241].at(-1),lines[242][0]);
    assert(lines[21].some(([x,z])=>x===join[0] && z===join[1]));
    assert.equal(outlets[240].target,241);assert.equal(outlets[241].target,242);assert.equal(outlets[242].target,21);
    scene.updateMatrixWorld(true);
    const terrain=world.terrainGroup.children.filter(m=>m.name.startsWith('Terrain '));
    const ray=new Raycaster(),down=new Vector3(0,-1,0);
    for(const path of pilot.profiles)for(const [x,z] of [...path.filter((_,i)=>i%11===0),path.at(-1)]){
      ray.set(new Vector3(x,3000,z),down);
      const hit=ray.intersectObjects(terrain,false)[0];
      assert(hit && Math.abs(hit.point.y-world.sampleBase(x,z))<.012,'walking and drawn terrain at '+[x,z]);
      const water=ray.intersectObject(world.streamMesh,false)[0];
      assert(water && water.point.y>hit.point.y-.005,'water surface at '+[x,z]);
    }
    assert(world.streams.rockMargins.length>0);
  }
  const paths={west:pilot.profiles[0],north:pilot.profiles[1],out:pilot.profiles[2],osm,
    main:lines[21],g240:lines[240],g243:lines[243],toreadora:lines[235]};
  const report=Object.fromEntries(Object.entries(paths).map(([k,p])=>[k,measure(world,p)]));
  const elevations=pilot.profiles.flatMap(path=>path.map(([x,z])=>world.sampleBase(x,z)));
  world.dispose();
  return {report,elevations};
}
const {report:original,elevations:oldHeight}=await inspect(false);
const {report:pilotResult,elevations:newHeight}=await inspect(true);
const change=newHeight.map((h,i)=>h-oldHeight[i]);
console.log('Centreline station corrections (m)',Math.min(...change).toFixed(2),Math.max(...change).toFixed(2));
console.table(Object.keys(original).map(reach=>({reach,length:pilotResult[reach].length,
  originalRise:original[reach].rise,pilotRise:pilotResult[reach].rise,pilotDrop:pilotResult[reach].drop})));
for(const key of ['west','north','out'])assert(pilotResult[key].rise<=.02);
for(const key of ['main','g240','g243'])assert(pilotResult[key].rise<=original[key].rise+.02);
assert.deepEqual(original.toreadora,pilotResult.toreadora);
assert(original.osm.rise-pilotResult.osm.rise>5);
