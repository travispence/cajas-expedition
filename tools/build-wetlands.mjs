// node tools/build-wetlands.mjs /path/to/cajas-context.osm.pbf [--check]
// Reuse the archived local OSM extract used by build-east-valley.py.
// Only closed wetland ways and their public IDs enter the player.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const game=new URL('../experiments/flight/',import.meta.url);
const read=path=>JSON.parse(readFileSync(new URL(path,game),'utf8'));
const {nx,ny,cell,bounds,metresPerDegree:[mx,my]}=read('data/terrain.json');
const [east]=read('data/east/valley.json').grid;
const origin=(nx-1)*cell/2,north=(ny-1)*cell/2;
const [input,option,...extra]=process.argv.slice(2);
if(!input || input.startsWith('-') || option && option!=='--check' || extra.length)
  throw Error('Usage: node tools/build-wetlands.mjs /path/to/cajas-context.osm.pbf [--check]');
const {features}=JSON.parse(execFileSync('osmium',['export','-f','geojson','--add-unique-id=type_id',resolve(input)],
  {encoding:'utf8',maxBuffer:20*1024*1024}));
const rings=[];
for(const {id,geometry,properties} of features){
  if(properties.natural!=='wetland' || geometry.type!=='LineString' || !/^w\d+$/.test(id))continue;
  const points=geometry.coordinates;
  // This input has no wetland relations or open wetland ways. Fail
  // explicitly on an incomplete boundary instead of joining across it.
  assert.deepEqual(points[0],points.at(-1),id+' is open');
  const ring=[];
  for(const [lon,lat] of points.slice(0,-1)){
    const x=Math.round(mx*(lon-bounds[0])-origin), z=Math.round(north-my*(lat-bounds[1]));
    if(ring.at(-2)!==x || ring.at(-1)!==z)ring.push(x,z);
  }
  if(ring.length<6 || !ring.some((x,i)=>i%2===0 && x>=-origin && x<=(east-1)*cell-origin && Math.abs(ring[i+1])<=north))continue;
  rings.push([Number(id.slice(1)),properties.wetland??'',ring]);
}
assert.ok(rings.length>0);
const byId=rings.sort((a,b)=>a[0]-b[0]);
const header=`// © OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright
// tools/build-wetlands.mjs · way ID, subtype, alternating X/Z metres.
export const wetlandWays=[
`;
const output=new URL('js/hydrology/wetland-shapes.js',game);
const text=header+byId.map(r=>'  '+JSON.stringify(r)+',').join('\n')+'\n];\n';
if(option==='--check'){
  assert.ok(readFileSync(output,'utf8')===text,'The wetland layer differs from the supplied extract.');
}else writeFileSync(output,text);
console.log(rings.length+' wetland outlines '+(option==='--check'?'verified':'written'));
