// Run the two players serially. Counterbalance run order without ever
// updating the game checkout or opening the user's browser profile.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {copyFile,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {cpus,loadavg,release} from 'node:os';
import assert from 'node:assert/strict';
const base=resolve(process.argv[2]??'runs/matched');
const rounds=Number(process.argv[3]??3), frames=Number(process.argv[4]??90);
assert(Number.isInteger(rounds)&&rounds>0&&rounds<=9);
assert(Number.isInteger(frames)&&frames>0&&frames<=600);
const binary='target/release/rio-llaviucu';
const hash=async file=>createHash('sha256').update(await readFile(file)).digest('hex');
const files=[binary,'src/valley.wgsl','tools/compare.mjs','cache/snapshot.json'];
const inputs=async()=>Object.fromEntries(await Promise.all(files.map(async p=>[p,await hash(p)])));
const before=await inputs();
const execute=(cmd,...args)=>execFileSync(cmd,args,{stdio:'inherit'});
execute(process.execPath,'tools/check-inputs.mjs','cache','--source');
const dirs=[];
for(let i=0;i<rounds;i++){
  const dir=join(base,'trial-'+(i+1));
  await mkdir(dir,{recursive:true});
  const order=i%2?['web','native']:['native','web'];
  const record={os:release(),platform:process.platform,cpu:cpus()[0].model,order,inputs:before,events:[]};
  if(i%2){
    // The browser needs poses and buffer settings before the native sweep.
    for(const file of ['poses.json','native.json'])await copyFile(join(dirs[0],file),join(dir,file));
  }
  for(const runtime of order){
    console.log('Trial',i+1,'of',rounds,'·',runtime);
    record.events.push({runtime,start:new Date().toISOString(),load:loadavg()});
    if(runtime==='web')execute(process.execPath,'tools/compare.mjs',dir);
    else execute(binary,'--capture',dir,'--size','1120x720','--frames',String(frames));
    const step=record.events.at(-1);
    step.end=new Date().toISOString();step.loadAfter=loadavg();
    assert.deepEqual(await inputs(),before,'Player or benchmark changed between trials');
  }
  await writeFile(join(dir,'run.json'),JSON.stringify(record,null,2)+'\n');
  dirs.push(dir);
}
execute(process.execPath,'tools/report.mjs',...dirs);
