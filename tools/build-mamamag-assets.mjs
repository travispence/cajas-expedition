// Bake a small, revision-pinned subset of the Taller procedural asset studies.
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const studio = process.argv[2];
if (!studio) throw Error('Usage: node tools/build-mamamag-assets.mjs <taller-del-paramo checkout>');
const pin = 'be166615e4225aeacdf6045a9684f7228be0fad6';
const rev = execFileSync('git', ['rev-parse', 'HEAD'], {cwd:studio, encoding:'utf8'}).trim();
if (rev !== pin || execFileSync('git', ['status','--porcelain','--','lab/rock-surface','lab/fungi','vendor/three'], {cwd:studio,encoding:'utf8'}).trim()) {
  throw Error('Use an unchanged Taller checkout at ' + pin);
}
const from = file => import(pathToFileURL(resolve(studio,file)));
const [{generateRock},{encodeRockGLB},{generateFungi},{encodeFungiGLB}] = await Promise.all([
  from('lab/rock-surface/rock.mjs'),from('lab/rock-surface/export.mjs'),
  from('lab/fungi/model.mjs'),from('lab/fungi/export.mjs'),
]);
const out = new URL('../experiments/flight/data/mamamag/', import.meta.url);
await mkdir(out,{recursive:true});
const rock = (name,opts) => writeFile(new URL(name+'.glb',out),encodeRockGLB(generateRock(opts)));
const fungi = (name,opts) => writeFile(new URL(name+'.glb',out),encodeFungiGLB(generateFungi(opts)));
await Promise.all([
  rock('cobble',{shape:'cobble',seed:4477,size:.44,resolution:8,surfaceStyle:'stream-boulder',mossCover:.17,lichenCover:.26}),
  rock('boulder',{shape:'moraine',seed:12913,size:2.6,resolution:12,surfaceStyle:'mossy-crevice',lichenCover:.45,mossCover:.63}),
  rock('ledge',{shape:'tuff',seed:4477,size:2.1,resolution:10,surfaceStyle:'lake-edge',lichenCover:.34}),
  fungi('shelf',{preset:'amber-fans',seed:4182,lod:'game',support:'trunk',count:4,scale:1.2}),
  fungi('puffballs',{preset:'ash-puffballs',seed:4182,lod:'game',support:'floor',count:5,scale:1.05}),
]);
