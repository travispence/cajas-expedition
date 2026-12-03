import test from 'node:test';
import assert from 'node:assert/strict';
import {rockForm, fungusHabitat} from '../js/rock-habitat.js';

test('mapped material and local landform jointly control exposed stone',()=>{
  const choose=(unit,slope,relief,roll=.3)=>rockForm('block','slope',unit,slope,relief,.72,roll);
  assert.equal(choose('Formación Soldados',35,4),'tuff');
  assert.equal(choose('Formación Soldados',18,22),'tuff');
  assert.equal(choose('Formación Soldados',18,-22),'block');
  assert.equal(choose('Formación Chanlud',35,4),'crag');
  assert.equal(choose('Granodiorita',35,4),'split');
  assert.equal(choose('Glaciar',18,-22),'moraine');
  assert.equal(choose('Glaciar',36,-22),'block');
  assert.equal(choose(undefined,18,-22),'block');
  assert.equal(choose('Formación Soldados',35,4,.8),'block');
});

test('debris fans, gentle water margins and sheltered fungal hosts differ',()=>{
  assert.equal(rockForm('block','talus','Formación Soldados',28,12,.8,.25),'scree');
  assert.equal(rockForm('block','lake-bank','Glaciar',8,0,.2,.25),'cobble');
  assert.equal(rockForm('block','stream-bar','Granodiorita',4,-10,.2,.25),'cobble');
  assert(fungusHabitat(.85,.60,.15,false)>fungusHabitat(.25,.60,.80,false));
  assert(fungusHabitat(.10,.30,.15,true)>fungusHabitat(.10,.30,.15,false));
});

test('baked moraine roots meet painted, upward joint faces after scaling',async()=>{
  const T=await import('../vendor/three.module.js');
  const {readFile}=await import('node:fs/promises');
  const {GLTFLoader}=await import('../vendor/addons/loaders/GLTFLoader.js');
  const {colonyContacts,colonyMatrices}=await import('../js/field-props.js');
  const bytes=await readFile(new URL('../data/field-props/moraine.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const g=scene.children[0].geometry, hits=colonyContacts(g,false);
  assert.equal(hits.length,3);
  const host=new T.Matrix4().makeRotationY(.7).scale(new T.Vector3(1.12,.83,1.26)).setPosition(34,5,-17);
  for(const [i,matrix] of colonyMatrices(g,host,false).entries()){
    const hit=hits[i],ids=[0,1,2].map(k=>g.index.getX(3*hit.faceIndex+k));
    const mask=g.attributes._moss_joint;
    assert(ids.reduce((sum,id)=>sum+mask.getX(id),0)/3>=.58);
    assert(ids.reduce((sum,id)=>sum+mask.getY(id),0)/3>=.12);
    const tri=new T.Triangle().setFromAttributeAndIndices(g.attributes.position,...ids);
    assert(tri.getNormal(new T.Vector3()).y>=.58);
    assert(tri.getMidpoint(new T.Vector3()).applyMatrix4(host).distanceTo(new T.Vector3().setFromMatrixPosition(matrix))<1e-6);
  }
  const bare=g.clone();bare.attributes._moss_joint.array.fill(0);
  assert.deepEqual(colonyContacts(bare,false),[]);
});

test('the Llaviucu inside bar grades from damp coarse cobbles to buried fine gravel',async()=>{
  const {sediment}=await import('../js/rock-habitat.js');
  const {readFile}=await import('node:fs/promises');
  const {makeLandscape}=await import('../llaviucu/landscape.js');
  const data=JSON.parse(await readFile(new URL('../llaviucu/terrain.json',import.meta.url)));
  const land=makeLandscape(data),wet=sediment(0,.5),high=sediment(1,.5);
  assert(wet.diameter>high.diameter && wet.light<high.light && wet.burial<high.burial);
  const toe=land.barPoint(2,.6,.07),back=land.barPoint(2,.6,.93);
  assert(land.channel(...back).edge>land.channel(...toe).edge+3);
  assert(land.height(...back)>land.height(...toe));
});
