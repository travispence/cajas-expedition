// The original L-system shrubs and trees own their placements. Verify the
// stored canonical pairs and their turtle frames before baking extra detail.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {opticalTreeIds} from '../experiments/flight/js/optical-trees.js';

const root=resolve(import.meta.dirname,'..');
const data=join(root,'experiments/flight/data/flora');
export async function buildOpticalTrees({
  studio=resolve(root,'../taller-del-paramo'),
  output=join(data,'optical'),
  check=false
}={}){
  const lib=file=>import(pathToFileURL(join(studio,'scripts',file+'.mjs')));
  const {PLANT_MODELS,plantSettings}=await lib('plant_lsystem3d_plants');
  const {growTreeDetailV1}=await lib('plant_lsystem3d_trees');
  const {toGLB}=await lib('plant_lsystem3d');
  const {LSYSTEM_PLANTS}=await lib('plant_lsystem3d_svg');
  const {forms}=JSON.parse(await readFile(join(data,'forms.json'),'utf8'));
  const bakes=[];
  for(const id of opticalTreeIds){
    const {model}=LSYSTEM_PLANTS.find(p=>p.id===id);
    const canonical=await readFile(join(root,'examples/plants',id,'model.glb'));
    const json=JSON.parse(canonical.toString('utf8',20,20+canonical.readUInt32LE(12)));
    const {extras}=json.meshes[0],base=plantSettings(model,extras.settings);
    for(const variant of [0,1]){
      const {seed,triangles}=forms.find(p=>p.id===id&&p.variant===variant);
      const settings={...base,seed};
      const baseline=variant?await readFile(join(data,id+'.glb')):canonical;
      const frames=[],seats=[];
      const original=PLANT_MODELS[model](settings,surfaces=>{
        for(const [name,emit] of Object.entries(surfaces)){
          surfaces[name]=(m,f,p,rng)=>{
            frames.push([name,f,p]);
            emit(m,f,p,rng);
          };
        }
      });
      const bytes=toGLB(original,{name:id,extras:variant?{seed,units:'metres'}:extras});
      assert.ok(baseline.equals(bytes),id+' '+seed+' canonical mismatch');
      assert.equal(original.triangles,triangles);
      const detail=growTreeDetailV1(model,settings,(name,f,p)=>seats.push([name,f,p]));
      assert.deepEqual(frames,seats);
      assert.ok(seats.length>0&&detail.triangles>triangles&&detail.triangles<=(model==='polylepis'?114000:72000),id+' '+seed+' '+detail.triangles);
      assert.ok(detail.pos.every(Number.isFinite)&&detail.col.every(Number.isFinite));
      assert.ok(detail.idx.every(i=>Number.isInteger(i)&&i>=0&&i<detail.pos.length/3));
      const name=id+'-'+variant+'.glb';
      const meta={model,variant,seed,units:'metres',opticalVersion:1,organs:seats.length};
      if(detail.studySpans)meta.studySpans=detail.studySpans;
      if(detail.woodRuns)meta.woodRuns=detail.woodRuns;
      bakes.push({name,bytes:toGLB(detail,{name:id,extras:meta}),triangles:detail.triangles,organs:seats.length});
    }
  }
  if(!check)await mkdir(output,{recursive:true});
  for(const {name,bytes,triangles,organs} of bakes){
    const file=join(output,name);
    if(check)assert.ok((await readFile(file)).equals(bytes),'Stale tree bake '+name);
    else await writeFile(file,bytes);
    console.log(name,organs+' retained frames',triangles+' triangles',bytes.byteLength+' B');
  }
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2),options={};
  while(args.length){
    const arg=args.shift();
    if(arg==='--check')options.check=true;
    else if(arg==='--out')options.output=resolve(args.shift());
    else if(arg==='--studio')options.studio=resolve(args.shift());
    else throw Error('Unknown argument '+arg);
  }
  await buildOpticalTrees(options);
}
