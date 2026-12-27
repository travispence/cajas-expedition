// Freeze the local player's inputs before running the conversion. Both the
// original WebGL scenes and native runtime will now see these same bytes,
// even if the active game checkout changes between trials.
import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const base=fileURLToPath(new URL('../',import.meta.url)), cache=join(base,'cache');
const src=join(cache,'source'), tools=join(src,'native-valley/tools');
const sha=b=>createHash('sha256').update(b).digest('hex');
const reuse=process.argv.includes('--reuse');
const published=JSON.parse(await readFile(reuse?join(src,'files.json'):join(base,'../files.json')));
const files=published.filter(p=>!p.startsWith('/docs/')&&!p.endsWith('.mp3'));
const hashes={};
const runtime=[
  'data/land-cover.bin','data/aerial.webp','data/polylepis/bark.webp',
  'data/polylepis/moss.webp','data/polylepis/leaves.webp','llaviucu/terrain.json',
  'llaviucu/erratic.webp','llaviucu/streambed.webp','llaviucu/valley.webp',
];
for(const p of [...files,'/start.mjs']){
  const file=resolve(src,'.'+p);
  assert(file.startsWith(src+'/'));
  const bytes=await readFile(reuse?file:join(base,'..',p));
  hashes[p]=sha(bytes);
  if(reuse)continue;
  await mkdir(dirname(file),{recursive:true});
  await writeFile(file,bytes);
}
await writeFile(join(src,'files.json'),JSON.stringify(files));
await writeFile(join(src,'package.json'),'{"private":true,"type":"module"}\n');
// Expose the original deterministic woodland sampler to the converter.
// This extra module lives in the private cache and is absent from the
// browser launcher's allowlist. The replay uses the unmodified world.js.
const js=join(src,'experiments/flight/js');
const source=await readFile(join(js,'world.js'),'utf8');
const marker='const world = {';
assert.equal(source.split(marker).length,2,'Check the woodland sampler entry point');
await writeFile(join(js,'world.valley.mjs'),source.replace(marker,marker+
  'woodlandHabit, scatterInfill, infillTree, INFILL_TREE_SPACING, INFILL_RANGES,'));
await mkdir(tools,{recursive:true});
for(const name of ['terrain','models','forest','assets']){
  const path='tools/'+name+'.mjs';
  const bytes=await readFile(join(base,path));
  hashes['/native-valley/'+path]=sha(bytes);
  await writeFile(join(src,'native-valley',path),bytes);
}
hashes['/native-valley/tools/bake.mjs']=sha(await readFile(new URL(import.meta.url)));
const id=sha(JSON.stringify(hashes));
console.log('Local scene snapshot',id.slice(0,12));
for(const batch of ['terrain','forest','models']){
  execFileSync(process.execPath,[join(tools,batch+'.mjs')],{
    stdio:'inherit',env:{...process.env,VALLEY_CACHE:cache},
  });
}
for(const name of runtime){
  const dest=join(cache,'flight',name);
  await mkdir(dirname(dest),{recursive:true});
  await copyFile(join(src,'experiments/flight',name),dest);
}
const outputs={};
for(const p of ['forest.json','ground.f32','indices.u32','models.json','plant-atlas.png',
    'terrain.json','turf.rgba','vertices.f32',...runtime.map(p=>'flight/'+p)]){
  outputs[p]=sha(await readFile(join(cache,p)));
}
await writeFile(join(cache,'snapshot.json'),JSON.stringify({id,hashes,outputs},null,2)+'\n');
console.log('Ready ·',files.length,'local scene files,',Object.keys(outputs).length,'runtime inputs');
