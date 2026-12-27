// Rebuild the wild variants from the approved botanical walk models.
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

import { forestPlant, forestPlants } from '../experiments/flight/js/montane/plants.js';
import { wetlandPlant, wetlandPlants } from '../experiments/flight/js/montane/wetland.js';
import { plants } from '../experiments/flight/botanical/plants.js';

const toSRGB=c=>c<=.0031308 ? 12.92*c : 1.055*c**(1/2.4)-.055;
const cell = 128;
const columns = 6;
const rad = Math.PI / 180;

function bake(mesh, tile, pixels) {
  const width = columns * cell;
  const projected=[], indices=mesh.idx;
  let side=.001;
  for(let i=0;i<mesh.pos.length;i+=3) {
    const [x,y,z]=mesh.pos.slice(i,i+3);
    const u=x*Math.cos(30*rad)-z*Math.sin(30*rad);
    const depth=x*Math.sin(30*rad)+z*Math.cos(30*rad);
    const v=y*Math.cos(12*rad)-depth*Math.sin(12*rad);
    side=Math.max(side,Math.abs(u)/.47,v/.83,-v/.105);
    projected.push([u,v,y*Math.sin(12*rad)+depth*Math.cos(12*rad)]);
  }
  for(const p of projected){p[0]=cell*(.5+p[0]/side);p[1]=cell*(.875-p[1]/side);}
  const zBuffer=new Float64Array(cell*cell).fill(-Infinity);
  const left=(tile%columns)*cell,top=Math.floor(tile/columns)*cell;
  for(let i=0;i<indices.length;i+=3){
    const a=projected[indices[i]], b=projected[indices[i+1]], c=projected[indices[i+2]];
    const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],det=bx*cy-by*cx;
    if(Math.abs(det)<1e-8)continue;
    const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(cell-1,Math.ceil(Math.max(a[0],b[0],c[0])));
    const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(cell-1,Math.ceil(Math.max(a[1],b[1],c[1])));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++) {
      const dx=x+.5-a[0],dy=y+.5-a[1],u=(dx*cy-dy*cx)/det,v=(bx*dy-by*dx)/det,w=1-u-v;
      if(Math.min(u,v,w)<0)continue;
      const z=w*a[2]+u*b[2]+v*c[2], zi=y*cell+x;
      if(z<zBuffer[zi])continue;
      zBuffer[zi]=z;
      const at=((top+y)*width+left+x)*4;
      for(let k=0;k<3;k++)pixels[at+k]=Math.round(w*mesh.col[indices[i]*3+k]+u*mesh.col[indices[i+1]*3+k]+v*mesh.col[indices[i+2]*3+k]);
      pixels[at+3]=255;
    }
  }
  return +side.toFixed(5);
}

export async function buildWildFlora(studio, plantDirectory, out) {
  const source = file => pathToFileURL(path.join(studio, 'scripts', file)).href;
  const { growPlant, plantSettings } = await import(source('plant_lsystem3d_plants.mjs'));
  const { toGLB } = await import(source('plant_lsystem3d.mjs'));
  const { LSYSTEM_PLANTS } = await import(source('plant_lsystem3d_svg.mjs'));
  await fs.mkdir(out, { recursive: true });
  const forms = [];
  const localPlants = [...forestPlants,...wetlandPlants];
  const rows = Math.ceil((plants.length + localPlants.length) * 2 / columns);
  const width = columns * cell;
  const height = rows * cell;
  const pixels = Buffer.alloc(width * height * 4);
  for(const {id} of plants) {
    const plant=LSYSTEM_PLANTS.find(p=>p.id===id);
    if (!plant) throw new Error(`No Taller del Páramo growth model for ${id}.`);
    const folder=path.join(plantDirectory,id);
    const canonical=await fs.readFile(path.join(folder,'model.glb'));
    const info=JSON.parse(canonical.toString('utf8',20,20+canonical.readUInt32LE(12)));
    const settings=plantSettings(plant.model, info.meshes[0].extras?.settings);
    for(const variant of [0,1]) {
      const seed=variant ? (settings.seed+3793)%100000 : settings.seed;
      const mesh=growPlant(plant.model,{...settings,seed});
      // Prevent the distant silhouette from being baked from a different source revision.
      if(!variant) {
        const rebuilt=Buffer.from(toGLB(mesh,{name:id,extras:info.meshes[0].extras}));
        if (!canonical.equals(rebuilt)) throw Error('Taller del Páramo source differs from the approved model: '+id);
      } else {
        await fs.writeFile(path.join(out,id+'.glb'),toGLB(mesh,{name:id,extras:{seed,units:'metres'}}));
      }
      forms.push({id,variant,seed,side:bake(mesh,forms.length,pixels),triangles:mesh.idx.length/3});
    }
  }
  // The walk and the game share these growth forms. Preserve all 36
  // approved Taller tiles and append the two rows of local forms.
  for(const plant of localPlants)for(const variant of [0,1]){
    const {id}=plant;
    const geometry=(wetlandPlants.includes(plant)?wetlandPlant:forestPlant)(id,variant);
    const mesh={pos:geometry.attributes.position.array,idx:geometry.index.array,
      col:Uint8ClampedArray.from(geometry.attributes.color.array,c=>255*toSRGB(c))};
    const file=id+'-'+variant+'.glb';
    await fs.writeFile(path.join(out,file),toGLB(mesh,{name:id,extras:{variant,units:'metres'}}));
    forms.push({id,variant,file,side:bake(mesh,forms.length,pixels),triangles:mesh.idx.length/3});
  }
  execFileSync('magick',['-size',width+'x'+height,'-depth','8','rgba:-','-define','webp:lossless=true',path.join(out,'plants.webp')],{input:pixels});
  await fs.writeFile(path.join(out,'forms.json'),JSON.stringify({cell,columns,rows,forms})+'\n');
  console.log(forms.length+' plant forms');
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const studio = path.resolve(process.argv[2] ?? path.join(root, '../taller-del-paramo'));
  await buildWildFlora(studio, path.join(root, 'examples/plants'), path.join(root, 'experiments/flight/data/flora'));
}
