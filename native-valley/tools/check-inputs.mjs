import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const root=resolve(process.argv[2]??'cache');
const manifest=JSON.parse(await readFile(resolve(root,'snapshot.json')));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(digest(JSON.stringify(manifest.hashes)),manifest.id,'Invalid manifest');
for(const [path,expected] of Object.entries(manifest.outputs)){
  const bytes=await readFile(resolve(root,path));
  assert.equal(digest(bytes),expected,path+' changed after bake');
}
if(process.argv.includes('--source')){
  for(const [p,expected] of Object.entries(manifest.hashes)){
    const path=p.startsWith('/native-valley/')?resolve('..','.'+p):resolve(root,'source','.'+p);
    assert.equal(digest(await readFile(path)),expected,p+' changed after bake');
  }
}
console.log('Verified',Object.keys(manifest.outputs).length,'inputs ·',manifest.id.slice(0,12));
