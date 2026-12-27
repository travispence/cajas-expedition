// Within the Rust renderer, repeat three views with and without the plant
// passes. V also switches the local shadow map and grass contact shading.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {loadavg} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';

const out=resolve(process.argv[2]??'runs/plant-cost');
const exe='target/release/rio-llaviucu';
const files=[exe,'src/valley.wgsl','cache/snapshot.json'];
const hash=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
const inputs=async()=>Object.fromEntries(await Promise.all(files.map(async p=>[p,await hash(p)])));
const before=await inputs();
const snapshot=JSON.parse(await readFile('cache/snapshot.json')).id;
const ids=['reeds','forest','bend'],frames=90;
const trials=[];
const median=a=>[...a].sort((a,b)=>a-b)[Math.ceil(a.length/2)-1];
execFileSync(process.execPath,['tools/check-inputs.mjs'],{stdio:'inherit'});
for(let i=1;i<=3;i++){
  const pair={order:i%2?['on','off']:['off','on']};
  for(const mode of pair.order){
    const dir=join(out,i+'-'+mode);
    const start=new Date().toISOString(),load=loadavg();
    console.log('Plant check',i,mode);
    execFileSync(exe,['--capture',dir,'--size','1120x720','--frames',String(frames),
      '--only',ids.join(','),...mode==='off'?['--bare']:[]],{stdio:'inherit'});
    const run=JSON.parse(await readFile(join(dir,'native.json')));
    assert.deepEqual(await inputs(),before);
    assert.equal(run.snapshot,snapshot);
    assert.equal(run.plants,mode==='on');
    assert.equal(run.samples,4);
    assert.deepEqual(run.size,[1120,720]);
    assert.deepEqual(run.views.map(v=>v.id),ids);
    for(const v of run.views){
      assert.equal(v.gpu.length,frames);
      assert(v.gpu.every(n=>n>0&&Number.isFinite(n)));
      assert.equal(median(v.gpu),v.stats.gpu.median);
    }
    if(trials.length||mode==='off'){
      const reference=trials[0]?.on??pair.on;
      assert.equal(reference.adapter,run.adapter);
      assert.equal(reference.backend,run.backend);
      assert.deepEqual(reference.views.map(v=>v.camera),run.views.map(v=>v.camera));
    }
    pair[mode]={...run,start,load,end:new Date().toISOString(),loadAfter:loadavg()};
  }
  trials.push(pair);
}
const views=ids.map((id,i)=>{
  const on=trials.map(t=>t.on.views[i].stats.gpu.median);
  const off=trials.map(t=>t.off.views[i].stats.gpu.median);
  const saved=on.map((v,k)=>1-off[k]/v);
  return {id,on:median(on),off:median(off),medianFractionSaved:median(saved),
    minFractionSaved:Math.min(...saved),maxFractionSaved:Math.max(...saved)};
});
await writeFile(join(out,'summary.json'),JSON.stringify({inputs:before,views,trials},null,2)+'\n');
console.table(views);
