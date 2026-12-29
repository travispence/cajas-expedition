// Reuse only Taller's GLB encoder. No L-system, texture tools or image
// dependencies are needed to promote a local forest plant.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {forestPlant} from '../experiments/flight/js/montane/plants.js';
import {montaneSurfaces} from '../experiments/flight/js/montane/botany-optics.js';
import {opticalMontaneIds} from '../experiments/flight/js/optical-montane.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const flora=path.join(root,'experiments/flight/data/flora');
const sRGB=c=>c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055;

export async function buildMontane({
  studio=path.join(root,'../taller-del-paramo'),output=path.join(flora,'optical'),
  ids=opticalMontaneIds,check=false
}={}){
  const {toGLB}=await import(pathToFileURL(path.join(studio,'scripts/plant_lsystem3d.mjs')));
  if(!ids.length||ids.some(id=>!opticalMontaneIds.includes(id)))throw Error('Unknown montane selection');
  const bakes=[];
  for(const id of ids)for(const variant of [0,1]){
    const name=id+'-'+variant+'.glb';
    for(const detail of [false,true]){
      const g=forestPlant(id,variant,detail?montaneSurfaces:undefined);
      const pos=g.attributes.position.array,idx=g.index.array;
      const col=Uint8ClampedArray.from(g.attributes.color.array,c=>255*sRGB(c));
      const extras={variant,units:'metres'};
      if(detail)Object.assign(extras,{seed:1738+variant*731,opticalVersion:1});
      const bytes=Buffer.from(toGLB({pos,idx,col},{name:id,extras}));
      if(detail)bakes.push({name,bytes,triangles:idx.length/3});
      else if(!bytes.equals(await readFile(path.join(flora,name))))throw Error('Canonical mismatch '+name);
      g.dispose();
    }
  }
  if(!check)await mkdir(output,{recursive:true});
  for(const {name,bytes,triangles} of bakes){
    const file=path.join(output,name);
    if(check){
      if(!bytes.equals(await readFile(file)))throw Error('Stale optical bake '+name);
    }else await writeFile(file,bytes);
    console.log(name,triangles+' triangles',bytes.length+' B');
  }
  console.log(bakes.length+' originals verified, '+bakes.length+' optical models '+(check?'verified':'written'));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2),options={};
  while(args.length){
    const arg=args.shift();
    if(arg==='--check')options.check=true;
    else if(arg==='--only')options.ids=args.shift().split(',');
    else if(arg==='--out')options.output=path.resolve(args.shift());
    else if(arg==='--studio')options.studio=path.resolve(args.shift());
    else throw Error('Unknown argument '+arg);
  }
  await buildMontane(options);
}
