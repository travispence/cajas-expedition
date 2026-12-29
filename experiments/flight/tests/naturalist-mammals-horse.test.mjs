import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createVisual} from '../js/fauna/visuals.js';

test('loose bay mane ends share bind weights, follow the portrait tier and release with the skin',async t=>{
  const base=new URL('../data/fauna/',import.meta.url);
  const {horse}=JSON.parse(await readFile(new URL('models.json',base)));
  const visual=createVisual(horse.providers[horse.default],{base,seed:13,position:{x:0,y:0,z:0},heading:0,
    meshQuality:'low',quality:'low',ground:()=>0,water:()=>null});
  await visual.ready;
  t.after(()=>{if(!visual.disposed)visual.dispose();});
  const {render:r}=visual.animal;
  const hair=r.base.getObjectByName('Loose mane ends');
  assert.ok(hair);
  assert.equal(hair.material,r.materials.base);
  const g=hair.geometry;
  assert.ok(g.index.count/3<1900);
  function influence(a,j){
    return ['skinIndex','skinWeight'].flatMap(name=>Array.from(a[name].array.subarray(j*4,j*4+4))).join('/');
  }
  const skin=r.geometry.attributes;
  const roots=new Set(Array.from({length:skin.position.count},(_,i)=>influence(skin,i)));
  const lock=g.attributes;
  for(let i=0;i<lock.position.count;i++)assert.ok(roots.has(influence(lock,i)));
  visual.setQuality('crowd');
  assert.equal(hair.visible,false);
  visual.setQuality('crowd',350000);
  visual.update(1/30);
  assert.equal(hair.visible,true);
  const tips=lock.position;
  const rest=tips.array.slice(),before=tips.version;
  assert.ok(Array.from({length:tips.count},(_,i)=>tips.getZ(i)).some(z=>z<0));
  visual.act('rest');
  for(let i=0;i<154;i++)visual.update(1/60);
  assert.ok(tips.version>before,'the low switch bends onto the slope through the kneel');
  visual.act('idle');
  for(let i=0;i<147;i++)visual.update(1/60);
  assert.deepEqual(tips.array,rest);
  const still=tips.version;
  for(let i=0;i<24;i++)visual.update(1/60);
  assert.equal(tips.version,still,'no geometry uploads with switch clear of soil');
  const {uPoll,uWither}=r.materials.base.uniforms;
  assert.equal(uWither.value.w,0);
  visual.act('graze');
  for(let i=0;i<78;i++)visual.update(1/60);
  assert.ok(uPoll.value.y<uWither.value.y-.25);
  assert.ok(uWither.value.w>.7&&uWither.value.w<1);
  for(const material of [r.materials.shells,r.materials.fins]){
    assert.equal(material.uniforms.uPoll.value,uPoll.value);
    assert.equal(material.uniforms.uWither.value,uWither.value);
    assert.ok(material.vertexShader.includes('sP-=move*drop'));
  }
  visual.act('idle');
  for(let i=0;i<90;i++)visual.update(1/60);
  assert.equal(uWither.value.w,0);
  let released=0;
  g.addEventListener('dispose',()=>released++);
  visual.dispose();
  assert.equal(released,1);
});
