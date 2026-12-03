// Run the original Taller comparison on the complete DEM instead of its fixed Toreadora window.
import {readFile} from 'node:fs/promises';
import {text} from 'node:stream/consumers';
import {routeDrainage,terminalKind} from '../../../taller-del-paramo/lab/drainage/routing.mjs';
import {compareReach} from '../../../taller-del-paramo/lab/drainage/channel.mjs';
const base=new URL('../../experiments/flight/data/',import.meta.url);
const meta=JSON.parse(await readFile(new URL('terrain.json',base)));
const bytes=await readFile(new URL('terrain.bin',base));
const bins=new Uint16Array(bytes.buffer,bytes.byteOffset,bytes.length/2);
const grid={x:0,y:0,width:meta.nx,height:meta.ny,cell:meta.cell,
  heights:Float32Array.from(bins,v=>(v&32767)/4),lakes:Uint8Array.from(bins,v=>v>>15)};
const flow=routeDrainage(grid), kinds=Object.fromEntries(Object.entries(terminalKind).map(([k,v])=>[v,k]));
const width=(meta.nx-1)*meta.cell,depth=(meta.ny-1)*meta.cell;
const result=JSON.parse(await text(process.stdin)).map(line=>{
  const coordinates=line.map(([x,z])=>[meta.bounds[0]+(x+width/2)/meta.metresPerDegree[0],
    meta.bounds[1]+(depth/2-z)/meta.metresPerDegree[1]]);
  try {
    const d=compareReach({geometry:{type:'LineString',coordinates}},meta,grid,flow);
    return {near:d.near,count:d.stations.length,end:kinds[d.traceEnd],
      trace:d.trace.map(([x,y])=>[x*meta.cell-width/2,depth/2-y*meta.cell])};
  }catch(e){if(e.message==='The mapped reach crosses no land cells.')return null;throw e;}
});
process.stdout.write(JSON.stringify(result));
