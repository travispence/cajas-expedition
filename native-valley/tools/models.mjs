import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {GLTFLoader} from '../../experiments/flight/vendor/addons/loaders/GLTFLoader.js';
import {createGrassBlades,createLandscapePlants,closeTree} from '../../experiments/flight/js/plant-art.js';
import {createSurfaceTextures} from '../../experiments/flight/js/scenery.js';
import {forestTree} from '../../experiments/flight/js/montane/trees.js';
import {forestPlant} from '../../experiments/flight/js/montane/plants.js';
import {loadPlantGeometry} from '../../experiments/flight/js/plant-geometry.js';
import {readFile} from 'node:fs/promises';
import {read,json,root,cache,save,manifest,sources} from './assets.mjs';

// Store a single interleaved vertex stream. Pigments in Three.js are linear,
// including normalized 8-bit blade colours. Keep the UV convention on export.
const vertices=[],indices=[],meshes={};
function add(id,geometry,kind=0) {
  const start=indices.length;
  for (const [part,g] of [geometry].flat().entries()){
    if(!g.attributes.normal)g.computeVertexNormals();
    const {position:p,color:c,uv,normal:n,_light:light,_cover:cover}=g.attributes;
    const mat=Array.isArray(kind)?kind[part]:kind;
    const base=vertices.length/12;
    for(let i=0;i<p.count;i++){
      const rgb=c?[c.getX(i),c.getY(i),c.getZ(i)]:[light?.getX(i)??1,cover?.getX(i)??1,1];
      vertices.push(p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),
        ...rgb,uv?.getX(i)??0,1-(uv?.getY(i)??0),mat);
    }
    for(let i=0;i<(g.index?.count??p.count);i++)indices.push(base+(g.index?.getX(i)??i));
  }
  assert((indices.length-start)%3===0);
  meshes[id]=[start,indices.length-start];
}
globalThis.ProgressEvent ??= class extends Event { constructor(name,props){super(name);Object.assign(this,props)} };
const loader=new GLTFLoader();
const gltf=await json('data/polylepis/trees.gltf');
gltf.buffers[0].uri=new URL('data/polylepis/trees.bin',root).href;
const {scene}=await loader.parseAsync(JSON.stringify(gltf),'');
for(const [i,habit] of ['zigzag','leaning','reclining'].entries()){
  add('high'+i,['wood','crown'].map(p=>scene.getObjectByName(habit+'_'+p).geometry),[1,2]);
}
const {sites}=JSON.parse(await readFile(new URL('forest.json',cache)));
const plantsInForest=new Set(['forest-fern','vallea','salvia']);
for(const {id} of sites)if(!['tree','scrub'].includes(id))plantsInForest.add(id);
for(let i=0;i<2;i++){
  const form=forestTree(i);
  add('lower'+i,form.parts,[1,2,0]);
  add('branch'+i,closeTree(form.model,true),3);
  for(const id of plantsInForest)add(id+i,forestPlant(id,i));
}
add('bromeliad',forestPlant('bromeliad'));
for(const name of ['oreocallis-racemes','orthrosanthus-fan','chuquiraga-shrub','lupine-shrub','puya-clava-herculis'])
  add(name,await loadPlantGeometry(new URL('data/flora/'+name+'.glb',root)));
for(const name of ['cobble','boulder','ledge','cobble-far','moraine-far']) {
  const b=await read('data/'+(name.endsWith('-far')?'field-props':'mamamag')+'/'+name+'.glb');
  const prop=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  add(name,prop.scene.children[0].geometry,5);
}
for(const form of ['stand','meadow','rush','fern','tussock'])add(form,createGrassBlades({},{},form).geometry,4);
globalThis.document={createElement:()=>createCanvas(1,1)};
const {turf}=createSurfaceTextures();
assert.equal(turf.image.data.length,384*384*4);
await save('turf.rgba',turf.image.data);
const plants=createLandscapePlants(true);
plants.trees.forEach((g,i)=>add('tree'+i,g,3));
add('woodland',plants.woodland,3);
add('distant',plants.distant,3);
// Cluster only stones too small on screen for their full mesh. Average
// position, normal and pigment in each cell, then remove collapsed faces.
function cluster(name,steps){
  const [start,count]=meshes[name];
  const ids=indices.slice(start,start+count),groups=new Map(),mapped=new Map();
  const axes=[0,1,2].map(i=>ids.map(j=>vertices[j*12+i]));
  const lo=axes.map(a=>Math.min(...a)),hi=axes.map(a=>Math.max(...a));
  const dx=Math.max(...hi.map((x,i)=>x-lo[i]))/steps;
  for(const id of new Set(ids)){
    const key=lo.map((v,i)=>Math.round((vertices[id*12+i]-v)/dx)).join(',');
    if(!groups.has(key))groups.set(key,{count:0,id:vertices.length/12+groups.size,sum:Array(12).fill(0)});
    const g=groups.get(key);
    for(let i=0;i<12;i++)g.sum[i]+=vertices[id*12+i];
    g.count++;
    mapped.set(id,g.id);
  }
  for(const {sum,count} of groups.values())vertices.push(...sum.map(x=>x/count));
  const offset=indices.length,faces=new Set();
  for(let i=0;i<ids.length;i+=3){
    const tri=ids.slice(i,i+3).map(id=>mapped.get(id));
    const key=[...tri].sort((a,b)=>a-b).join(',');
    if(new Set(tri).size!==3||faces.has(key))continue;
    faces.add(key);indices.push(...tri);
  }
  assert(faces.size>25&&faces.size<count/3);
  meshes[name+'-small']=[offset,indices.length-offset];
}
for(const id of ['cobble-far','moraine-far','boulder','cobble'])cluster(id,5);
await save('plant-atlas.png',plants.texture.image.toBuffer('image/png'));
assert(vertices.every(Number.isFinite));
await save('vertices.f32',new Float32Array(vertices));
await save('indices.u32',new Uint32Array(indices));
for(const file of ['data/polylepis/leaves.webp','data/polylepis/bark.webp','data/polylepis/moss.webp',
  'js/montane/trees.js','js/montane/plants.js','js/plant-art.js','js/vegetation/blades.js'])await read(file);
console.log(Object.keys(meshes).length,'forms,',vertices.length/12,'vertices,',indices.length/3,'triangles');
await manifest('models.json',{meshes,sources});
