// Build selected observation meshes only. Never update the approved model,
// its companion wild variant, atlas, placement data or contact geometry.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {deepStrictEqual} from 'node:assert';
import {plants} from '../experiments/flight/botanical/plants.js';
import {opticalFlowerIds} from '../experiments/flight/js/optical-flowers.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const examples=path.join(root,'examples/plants');
const flora=path.join(root,'experiments/flight/data/flora');

export async function buildOpticalFlowers({
  studio=path.join(root,'../taller-del-paramo'),
  output=path.join(flora,'optical'),
  ids=opticalFlowerIds,
  check=false
}={}){
  const module=file=>import(pathToFileURL(path.join(studio,'scripts',file+'.mjs')));
  const {PLANT_MODELS,growPlant,plantSettings}=await module('plant_lsystem3d_plants');
  const {growPlantDetailV1}=await module('plant_lsystem3d_optics');
  const {toGLB}=await module('plant_lsystem3d');
  const {flowerShelter}=await module('plant_lsystem3d_light');
  const {LSYSTEM_PLANTS}=await module('plant_lsystem3d_svg');
  if(!ids.length||ids.some(id=>!plants.some(p=>p.id===id)))throw Error('Unknown or empty observation selection.');
  const bakes=[];
  for(const {id} of plants){
    const {model}=LSYSTEM_PLANTS.find(p=>p.id===id);
    const canonical=await readFile(path.join(examples,id,'model.glb'));
    const info=JSON.parse(canonical.toString('utf8',20,20+canonical.readUInt32LE(12)));
    const {extras}=info.meshes[0];
    const settings=plantSettings(model,extras?.settings);
    for(const variant of [0,1]){
      const seed=variant?(settings.seed+3793)%100000:settings.seed;
      const options={...settings,seed};
      const expected=variant?await readFile(path.join(flora,id+'.glb')):canonical;
      const primary=growPlant(model,options);
      const rebuilt=toGLB(primary,{name:id,extras:variant?{seed,units:'metres'}:extras});
      if(!expected.equals(rebuilt))throw Error('Canonical generator mismatch for '+id+' '+variant);
      if(!ids.includes(id))continue;
      const original=[],actual=[];
      PLANT_MODELS[model](options,surfaces=>{
        for(const [name,draw] of Object.entries(surfaces)){
          surfaces[name]=(mesh,frame,params,rng)=>{
            original.push([name,frame,params]);
            draw(mesh,frame,params,rng);
          };
        }
      });
      const studySpans=[];
      const detail=growPlantDetailV1(model,options,(name,frame,params,start,end)=>{
        actual.push([name,frame,params]);
        // Keep an index of actual reproductive tissues for the optical
        // bench. A flower has an extent. Its base can be hidden well
        // below the visible lip, especially on a corymb or a long bell.
        if(start===end||!['flower','head','cluster','urn','bell','fruit'].includes(name))return;
        if(model==='chuquiraga'&&params[0]<2||model==='oreocallis'&&params[0]>.7)return;
        const span=[start,end,name];
        // At 24× a whole bract can fill the photograph. Put the point
        // of interest by the outgoing styles or the contorted apex.
        // The picker still requires visible surface in this span.
        const rise=model==='chuquiraga'?.0545:model==='gentianella'?.0187:name==='urn'?.00693:0;
        if(rise)span.push(frame.pos.map((x,i)=>Number((x+frame.H[i]*rise).toFixed(6))));
        if(name==='urn')span.push(frame.H.map(x=>Number(x.toFixed(5))));
        studySpans.push(span);
      });
      deepStrictEqual(actual,original,id+' '+variant+' changed an attachment or development stage');
      if(!actual.length||!detail.pos.every(Number.isFinite)||!detail.col.every(Number.isFinite))throw Error('Invalid '+id);
      flowerShelter(detail,model);
      const meta={model,variant,seed,units:'metres',opticalVersion:1,organs:actual.length,studySpans,surfacesAt:detail.surfacesAt};
      const bytes=toGLB(detail,{name:id,extras:meta});
      bakes.push({file:path.join(output,id+'-'+variant+'.glb'),bytes,triangles:detail.triangles});
    }
  }
  // Finish all provenance checks before writing anything.
  if(!check)await mkdir(output,{recursive:true});
  for(const {file,bytes,triangles} of bakes){
    if(check){
      if(!(await readFile(file)).equals(bytes))throw Error('Stale observation mesh '+file);
    }else await writeFile(file,bytes);
    console.log(path.basename(file),triangles+' triangles',bytes.byteLength+' B');
  }
  console.log(plants.length*2+' primary bakes verified, '+bakes.length+' optical bakes '+(check?'verified':'written'));
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const options={};
  const args=process.argv.slice(2);
  while(args.length){
    const arg=args.shift();
    if(arg==='--check')options.check=true;
    else if(arg==='--only')options.ids=args.shift().split(',');
    else if(arg==='--out')options.output=path.resolve(args.shift());
    else if(arg==='--studio')options.studio=path.resolve(args.shift());
    else throw Error('Unknown argument '+arg);
  }
  await buildOpticalFlowers(options);
}
