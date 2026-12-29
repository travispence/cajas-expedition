// Observation layers only. Do not replace the field walk, anchor JSON,
// or the reduced-mesh software illustrations.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {deepStrictEqual,ok} from 'node:assert';
const root=fileURLToPath(new URL('../',import.meta.url));
const game=path.join(root,'experiments/flight');
const id='puya-clava-herculis';

export async function buildPuya({studio=path.join(root,'../taller-del-paramo'),output=path.join(game,'data/flora/optical'),check=false}={}){
  const source=module=>import(pathToFileURL(path.join(studio,'scripts',module+'.mjs')));
  const {growEstrellascochaPuyaDetailV1,growPuyaSurfaces}=await source('plant_lsystem3d_plants');
  const {toGLB}=await source('plant_lsystem3d');
  const {growOpticalPuya}=await source('plant_lsystem3d_puya');
  const products=[];
  for(const field of [false,true])for(const [variant,seed] of (field?[2611,7319]:[2611,6404]).entries()){
    const canonical=field?path.join(game,'js/close-up/puya-'+seed+'.glb'):
      variant?path.join(game,'data/flora',id+'.glb'):path.join(root,'examples/plants',id,'model.glb');
    const bytes=await readFile(canonical);
    const {name,extras}=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12))).meshes[0];
    const original=growPuyaSurfaces({seed},field);
    const before=field?growEstrellascochaPuyaDetailV1({seed}).middle:original.mesh;
    ok(bytes.equals(toGLB(before,{name,extras})),'Mismatched historical model '+name);
    const {mesh,flowers,strips,studySpans}=growOpticalPuya({seed},field);
    deepStrictEqual(flowers,original.flowers,'Changed the open flowers of '+name);
    if(field){
      const saved=JSON.parse(await readFile(canonical.replace('.glb','.json'),'utf8'));
      deepStrictEqual(flowers,saved.flowers,'Unexpected new flower coordinates');
    }
    ok(mesh.pos.every(Number.isFinite)&&mesh.col.every(Number.isFinite));
    ok(mesh.idx.length%3===0&&mesh.idx.every(i=>Number.isInteger(i)&&i>=0&&i*3<mesh.pos.length));
    const asset=(field?'estrellascocha-'+seed:id+'-'+variant);
    const meta={model:'puya',seed,variant,units:'metres',field,open:flowers.length,puyaRuns:strips,studySpans};
    products.push({file:path.join(output,asset+'.glb'),mesh:toGLB(mesh,{name:asset,extras:meta}),triangles:mesh.triangles,open:flowers.length});
  }
  if(!check)await mkdir(output,{recursive:true});
  for(const p of products){
    if(check)ok((await readFile(p.file)).equals(p.mesh),'Stale optical mesh '+p.file);
    else await writeFile(p.file,p.mesh);
    console.log(path.basename(p.file),p.open,'open',p.triangles,'triangles',p.mesh.byteLength,'bytes');
  }
  return products;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))
  await buildPuya({check:process.argv.includes('--check'),studio:process.env.TALLER_ROOT});

