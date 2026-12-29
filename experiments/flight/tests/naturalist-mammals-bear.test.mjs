import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createVisual} from '../js/fauna/visuals.js';
import {Vector3,PerspectiveCamera} from '../vendor/three.module.js';
import {portraitOf} from '../js/fauna/mammal-detail.js';

const base=new URL('../data/fauna/',import.meta.url);
const {bear}=JSON.parse(await readFile(new URL('models.json',base)));
const config=bear.providers[bear.default];

test('a narrow crop can retain the working paws of a digging bear',()=>{
  const lens=new PerspectiveCamera(2.54,1.6,.02,400);
  const paws=[new Vector3(-.18,.03,-12),new Vector3(.18,.03,-12)];
  const motion={legs:paws.map(tip=>({jp:{4:tip}})),actionsLayer:{oneshots:[]}};
  const bear={speciesId:'bear',x:1,y:0,z:-12,profile:{body:1.2},visual:{animal:{motion}}};
  assert.equal(portraitOf([bear],lens,false,null),null);
  motion.actionsLayer.oneshots.push({name:'dig'});
  assert.equal(portraitOf([bear],lens,false,null),bear);
  assert.equal(portraitOf([bear],lens,true,null),null);
  for(const toe of paws)toe.x+=.7;
  assert.equal(portraitOf([bear],lens,false,null),null);
});

test('bear photo detail preserves the full skin and uses a separate, bounded shell index',async t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url,new URL(config.baked,base).href);
    return new Response(await readFile(new URL(url)));
  });
  const model=createVisual(config,{base,seed:7,position:{x:6400,y:548,z:3500},heading:0,
    meshQuality:'low',quality:'low',ground:()=>548,water:()=>null});
  await model.ready;
  const {render:r}=model.animal,original=r.geometry.index,shell=r.portraitFur;
  assert.equal(r.shellGeometry.index,original);
  assert.equal(shell.attributes.position,r.geometry.attributes.position);
  assert.equal(shell.attributes.skinWeight,r.geometry.attributes.skinWeight);
  assert.ok(shell.index.count<original.count*.31);
  assert.ok(shell.index.array.every(i=>i<r.geometry.attributes.position.count));
  model.setQuality('crowd',350000);
  model.update(1/60);
  assert.equal(r.shells.geometry,shell);
  assert.ok(shell.instanceCount>=6);
  const faces=shell.instanceCount*shell.index.count/3;
  const extra=r.eyes.reduce((n,e)=>n+e.geometry.index.count/3,0);
  assert.ok(faces+extra<=350000);
  model.setQuality('crowd',50000);
  assert.ok(r.eyes.every(e=>e.visible));
  assert.equal(r.shells.visible,false);
  assert.equal(r.shells.geometry,r.shellGeometry);
  model.setQuality('crowd');
  assert.ok(r.eyes.every(e=>!e.visible));
  model.setQuality('medium');
  assert.equal(r.shells.geometry.index,original);
  assert.equal(r.base.geometry.index,original);
  let releases=0;
  shell.addEventListener('dispose',()=>releases++);
  model.dispose();
  assert.equal(releases,1);
});
