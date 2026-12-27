// Produce a standalone file:// viewer and preserve each measured frame.
// No chart framework, server or browser storage is needed at review time.
import {copyFile,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const dirs=process.argv.slice(2).map(d=>resolve(d));
assert(dirs.length>0 && new Set(dirs).size===dirs.length,'Supply one or more separate trial directories');
const out=resolve(process.env.VALLEY_REPORT??'dist/Comparison');
const load=async path=>JSON.parse(await readFile(path));
const trials=[];
const quantile=(values,q)=>{
  const ordered=[...values].sort((a,b)=>a-b);
  return ordered[Math.ceil(q*ordered.length)-1];
};
const middle=a=>quantile(a,.50);
for(const dir of dirs){
  const trial={};
  for(const key of ['native','web','poses'])trial[key]=await load(join(dir,key+'.json'));
  const {native,web,poses}=trial;
  assert.equal(native.views.length,7);
  assert.equal(web.views.length,7);
  assert.equal(poses.length,7);
  assert.equal(web.frames,native.frames);
  assert.equal(web.snapshot,native.snapshot);
  assert(native.frames>0&&native.plants);
  assert.equal(native.samples,4);
  assert.deepEqual(native.size,web.size);
  assert.deepEqual(web.errors,[]);
  if(trials.length){
    const first=trials[0];
    assert.deepEqual(first.poses,poses);
    assert.equal(first.native.snapshot,native.snapshot);
    assert.deepEqual(first.native.size,native.size);
    assert.equal(first.native.adapter,native.adapter);
    assert.equal(first.native.backend,native.backend);
    assert.equal(first.native.frames,native.frames);
    assert.equal(first.web.browser,web.browser);
  }
  for(const [i,pose] of poses.entries()){
    const a=native.views[i],b=web.views[i];
    assert.equal(a.id,pose.id);
    assert.equal(b.id,pose.id);
    assert.equal(b.samples,native.samples);
    assert(b.adapter.includes(native.adapter),'Hardware adapter mismatch');
    assert.equal(pose.source,b.source);
    for(const lens of ['eye','yaw','pitch','fov','flying']){
      // serde_json::Value promotes the native f32 to f64. The pose file
      // uses shortest round-trip f32 decimals. Compare at rendering precision.
      const fp=v=>typeof v==='boolean'?v:Array.isArray(v)?v.map(Math.fround):Math.fround(v);
      assert.deepEqual(fp(a.camera[lens]),fp(pose.camera[lens]));
      assert.deepEqual(fp(b.camera[lens]),fp(pose.camera[lens]));
    }
    for(const v of [a,b]){
      for(const key of ['gpu','submission','completion']){
        const values=v[key];
        assert.equal(values.length,native.frames,'Incomplete '+key+' samples for '+pose.id);
        assert(values.every(v=>Number.isFinite(v)&&v>=0));
        assert.equal(middle(values),v.stats[key].median);
        assert.equal(quantile(values,.90),v.stats[key].p90);
      }
    }
  }
  trials.push(trial);
}
const {native,web,poses}=trials[0];
const snapshot=await load('cache/snapshot.json');
assert.equal(snapshot.id,native.snapshot);
const models=await load('cache/models.json'),terrain=await load('cache/terrain.json'),forest=await load('cache/forest.json');
const data={
  id:native.snapshot,size:native.size,frames:native.frames,runs:trials.length,
  adapter:native.adapter,backend:native.backend,browser:web.browser,webAdapter:web.views[0].adapter,
  samples:native.samples,
  counts:{trees:terrain.trees.length,near:terrain.copses?.length,reeds:terrain.reeds.length,lower:forest.sites.length,models:Object.keys(models.meshes).length},
  stops:poses.map((p,i)=>{
    const row={...p};
    for(const k of ['native','web']){
      const all=trials.map(t=>t[k].views[i]);
      const m=row[k]={};
      for(const field of ['gpu','submission','completion']){
        const values=all.map(v=>v.stats[field].median);
        m[field]={median:middle(values),p90:middle(all.map(v=>v.stats[field].p90)),min:Math.min(...values),max:Math.max(...values)};
      }
      for(const field of ['triangles','calls'])m[field]=middle(all.map(v=>v[field]));
    }
    row.fraction=1-row.native.gpu.median/row.web.gpu.median;
    row.paired=trials.map(t=>t.native.views[i].stats.gpu.median<t.web.views[i].stats.gpu.median);
    return row;
  })
};
for(const folder of ['rust','web','data'])await mkdir(join(out,folder),{recursive:true});
const csv=['trial,station,source,runtime,frame,submission_ms,gpu_ms,completion_ms'];
for(const [index,trial] of trials.entries()){
  try{
    const info=await load(join(dirs[index],'run.json'));
    if(index)assert.deepEqual(info.inputs,(await load(join(dirs[0],'run.json'))).inputs);
    for(const [file,expected] of Object.entries(info.inputs)){
      assert.equal(createHash('sha256').update(await readFile(file)).digest('hex'),expected,file+' changed after measurements');
    }
    await writeFile(join(out,'data','trial-'+(index+1)+'.json'),JSON.stringify(info,null,2)+'\n');
    data.trialRecords=true;
  }catch(error){if(error.code!=='ENOENT')throw error;}

  for(const k of ['native','web']){
    await copyFile(join(dirs[index],k+'.json'),join(out,'data',k+'-'+(index+1)+'.json'));
    for(const [i,v] of trial[k].views.entries()){
      for(let j=0;j<native.frames;j++)csv.push([index+1,v.id,poses[i].source,k,j,v.submission[j],v.gpu[j],v.completion[j]].join(','));
    }
  }
}
for(const p of poses){
  await copyFile(join(dirs[0],p.id+'.png'),join(out,'rust',p.id+'.png'));
  await copyFile(join(dirs[0],'browser',p.id+'.png'),join(out,'web',p.id+'.png'));
}
const save=(file,s)=>writeFile(join(out,file),s);
// A separate Rust-only experiment is opt-in. Reject unrelated builds or
// camera settings before adding its forest stills to the paired report.
if(process.env.VALLEY_PLANT_RUN){
  const dir=resolve(process.env.VALLEY_PLANT_RUN);
  const detail=await load(join(dir,'summary.json'));
  assert.deepEqual(detail.trials.length,3);
  for(const [path,hash] of Object.entries(detail.inputs)){
    assert.equal(createHash('sha256').update(await readFile(path)).digest('hex'),hash);
  }
  const forest=native.views.find(v=>v.id==='forest');
  const get=(pair,k)=>{
    const run=pair[k];
    assert.equal(run.snapshot,native.snapshot);
    assert.deepEqual(run.size,native.size);
    for(const key of ['adapter','backend','samples'])assert.equal(run[key],native[key]);
    assert.equal(run.plants,k==='on');
    const view=run.views.find(v=>v.id==='forest');
    assert.deepEqual(view.camera,forest.camera);
    assert.equal(view.gpu.length,run.frames);
    return middle(view.gpu);
  };
  const withPlants=detail.trials.map(p=>get(p,'on'));
  const bare=detail.trials.map(p=>get(p,'off'));
  const savings=withPlants.map((n,i)=>1-bare[i]/n);
  data.plantCheck={runs:savings.length,on:middle(withPlants),off:middle(bare),
    fraction:middle(savings),low:Math.min(...savings),high:Math.max(...savings)};
  for(const k of ['on','off'])await copyFile(join(dir,'3-'+k,'forest.png'),join(out,'data','forest-'+k+'.png'));
  await copyFile(join(dir,'summary.json'),join(out,'data','plant-cost.json'));
}
await save('data/frames.csv',csv.join('\n')+'\n');
await save('data/summary.json',JSON.stringify(data,null,2)+'\n');
await save('data/poses.json',JSON.stringify(poses,null,2)+'\n');
await save('data/sources.json',JSON.stringify(snapshot,null,2)+'\n');
await copyFile('cache/source/experiments/flight/DATA-SOURCES.md',join(out,'data/credits.md'));
const template=await readFile('tools/comparison.html','utf8');
await save('index.html',template.replace('/*MEASUREMENTS*/null',()=>JSON.stringify(data).replaceAll('<','\\u003c')));
const digest=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
const names=['target/release/rio-llaviucu','src/valley.wgsl','tools/compare.mjs'];
const builds=Object.fromEntries(await Promise.all(names.map(async p=>[p,await digest(p)])));
await save('data/build.json',JSON.stringify(builds,null,2)+'\n');
console.table(data.stops.map(s=>({view:s.id,web:s.web.gpu.median.toFixed(2),rust:s.native.gpu.median.toFixed(2),
  'web p90':s.web.gpu.p90.toFixed(2),'rust p90':s.native.gpu.p90.toFixed(2),
  'lower in Rust':s.paired.filter(Boolean).length,'change %':(-100*s.fraction).toFixed(1)})));
console.log(csv.length-1,'timed frames ·',out);
