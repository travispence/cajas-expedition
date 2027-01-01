import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { decodeFieldSites } from '../js/field-binary.js';
import { advancePilot, createPilot } from '../js/motion.js';
import { sampleWeather } from '../js/weather.js';
import { fitCrossing, flowAt, makeCrossing, stormMinute, stormSecond, streamRunoff } from '../js/after-rain/crossing.js';
import { createStreamSurface } from '../js/after-rain/water.js';
import { makeStreams } from '../js/field-landscape.js';
import { Group, ShaderChunk, Vector3 } from '../vendor/three.module.js';

const bytes=async name=>{
  const data=await readFile(new URL('../data/'+name,import.meta.url));
  return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
};
const {lines}=decodeFieldSites(await bytes('field/sites.bin')).drainage;
const assets=await bytes('after-rain.bin');
const base=(x,z)=>942-.06*(x-2506)-.06*(z+2630);
const site=fitCrossing(lines,base);
const ford=makeCrossing(site,assets);

test('the reference ford follows the delayed storm, including fixed weather and daylight',()=>{
  const stage=(seconds,front)=>streamRunoff(sampleWeather(15,seconds,front));
  assert.equal(streamRunoff(null),0);
  assert.equal(stage(73,'clear'),0);
  assert.equal(stage(0,'clearing'),1);
  assert.ok(stage(0,'rain')>0 && stage(0,'rain')<stage(0,'storm'));
  assert.ok(stage(65)<stage(73));
  assert.equal(stage(73),1);
  assert.ok(stage(101)<stage(73));
  assert.equal(stage(135),0);
});

test('mapped streams declare exposure exactly once with the player’s ACES renderer',()=>{
  const surface=createStreamSurface({},null,{itemsNear:()=>[]});
  const {material}=surface;
  const prefix=material.toneMapped ? ShaderChunk.tonemapping_pars_fragment : '';
  const shader=prefix+material.fragmentShader;
  assert.equal(shader.match(/uniform\s+float\s+toneMappingExposure\s*;/g)?.length,1);
  // The stream, dry bank and mouth use display colours. Transmit light
  // through the cloud in scene space, ahead of the mouth and distance fog.
  const path=['sceneLight(sRGBTransferEOTF(gl_FragColor).rgb)',
    'displayLight(throughCloud(sceneCol,dist))','#include <colorspace_fragment>',
    'mixLakeFlow(gl_FragColor.rgb,point,uSky)','#include <fog_fragment>'];
  let end=0;
  for(const stage of path){
    const pos=shader.indexOf(stage,end);
    assert.ok(pos>=end,stage);
    end=pos+stage.length;
  }
  surface.dispose();
});

test('tributaries carry their own flow into the same tiled water as the river',()=>{
  const field={rivers:[{name:'Río',line:[[-20,0],[0,0],[20,0]]}],
    channels:[[[0,18],[0,0]]],drainage:{outlets:[{},{type:'stream',target:0}]}};
  const surface=createStreamSurface({},null,{itemsNear:()=>[]});
  const build=(ground,water)=>makeStreams(field,ground,()=>false,()=>.5,{},'',null,true,new Map(),water);
  const downhill=(x,z)=>Math.max(0,z-3)*.55;
  const streams=build(downhill,surface);
  const {attributes:a,index}=streams.mesh.geometry;
  assert.equal(a.river.count,a.position.count);
  assert.equal(a.river.array.BYTES_PER_ELEMENT,1);
  assert.deepEqual(index.array,build(downhill,null).mesh.geometry.index.array);
  for(const tile of streams.chunks.children){
    assert.equal(tile.geometry.attributes.river,a.river);
    assert.equal(tile.material,surface.material);
  }
  assert.equal(a.river.getX(1),1);
  assert.equal(a.river.getZ(1),0);
  const firstChannel=s=>Array.from({length:s.sections},(_,i)=>5*i+1).find(i=>s.mesh.geometry.attributes.position.getZ(i)===18);
  const head=firstChannel(streams);
  assert.equal(a.river.getY(head),-1);
  assert.ok(Math.abs(a.river.getZ(head)-.55)<.01);
  assert.ok(a.river.getW(head)>0 && a.river.getW(head)<a.river.getW(1));
  const uphill=build((x,z)=>-z*.2,surface);
  const rising=uphill.mesh.geometry.attributes;
  assert.equal(rising.flowing.getX(firstChannel(uphill)),0);
  assert.equal(rising.river.getZ(firstChannel(uphill)),0);
  const group=new Group(),spray=surface.addSpray(group,streams),eye=new Vector3(0,8,14);
  spray(eye,false);
  assert.ok(group.children[0].visible && group.children[0].geometry.drawRange.count>0);
  spray(eye,true);
  assert.equal(group.children[0].visible,false);
  spray(eye,false);
  assert.equal(group.children[0].visible,true);
  spray(new Vector3(100,20,0),false);
  assert.equal(group.children[0].visible,false);
  const tile=streams.chunks.children[0];
  const fullCount=tile.geometry.index.count;
  streams.update(new Vector3(2200,120,0),'high');
  assert.ok(tile.visible && tile.geometry.index.count<fullCount,'mid-distance stream tiles strip aprons and narrow trickles');
  streams.update(new Vector3(6000,400,0),'high');
  assert.equal(tile.visible,false,'far stream tiles cull cleanly beyond valley visibility');
  streams.update(new Vector3(0,10,0),'high');
  assert.equal(tile.visible,true);
  assert.equal(tile.geometry.index.count,fullCount,'approaching restores full stream and bank triangles');
  surface.dispose();
});

test('the channel stays on the prepared Toreadora line and rejoins the unmodified banks',()=>{
  const r=site.reach;
  assert.equal(r.index,235);
  assert.ok(r.start+r.length<352);
  for(const s of [0,6,18,29,36])for(const x of [-7,-2,0,3,7]){
    const p=r.at(s,x),hit=r.project(...p);
    assert.ok(Math.abs(hit.station-s)<1e-8);
    assert.ok(Math.abs(hit.cross-x)<1e-8);
    if(s===0 || s===r.length || Math.abs(x)===7)assert.equal(r.terrain(s,x,base(...p)),base(...p));
  }
  assert.equal(fitCrossing([],base),null);
  const replacement=lines.slice();
  replacement[235]=lines[235].slice(0,5);
  assert.equal(fitCrossing(replacement,base),null);
  assert.throws(()=>makeCrossing(site,assets.slice(0,200)),/Incompatible/);
});

test('rain stops before the flood crest, then the side channel drains',()=>{
  for(let i=0;i<75;i++)assert.ok(Math.abs(stormMinute(stormSecond(i))-i)<1e-8);
  assert.equal(stormMinute(135),0);
  assert.equal(sampleWeather(15,stormSecond(13)).rain,0);
  assert.equal(sampleWeather(15,stormSecond(17)).rain,0);
  assert.ok(flowAt(13)<flowAt(17));
  for(const [minute,exposed,cm] of [[0,5,0],[13,0,30],[17,0,40],[30,1,17],[75,5,0]]){
    ford.setMinute(minute);
    assert.equal(ford.state.exposed,exposed);
    assert.equal(Math.round(ford.state.branch*100),cm);
  }
});

test('one launch point takes two paths around the rock at actual simulation speed',()=>{
  for(const [minute,side,time] of [[0,'left',21.275],[17,'right',4.825]]){
    ford.setMinute(minute);
    assert.equal(ford.leaf,null);
    ford.float();
    for(let i=0;i<330;i++)ford.tick(.073);
    assert.equal(ford.leaf.side,side);
    assert.ok(Math.abs(ford.leaf.ford-time)<1e-6);
    assert.equal(ford.minute,minute);
  }
});

const world={ford,width:20000,depth:20000,sampleWater:()=>false,sampleHeight(x,z){
  const {station,cross}=site.reach.project(x,z);
  return Math.max(site.reach.terrain(station,cross,base(x,z)),ford.floor(x,z));
}};
function walk(p,forward,target) {
  for(let i=0;i<650;i++){
    advancePilot(p,{forward},[.008,.0167,.013,.028][i%4],world);
    const {x}=ford.local(p.x,p.z);
    if(p.walkingBlocked || forward*(x-target)>=0)return x;
  }
  assert.fail('Hiker never reached the target');
}
test('a continuous low-water stride works both ways, including at slow and fast paces',()=>{
  for(const minute of [0,75])for(const walkPace of [1,2,12]) {
    ford.setMinute(minute);
    const p={...createPilot(),...ford.view('steps'),walkPace};
    assert.ok(walk(p,1,3)>2.98);
    assert.ok(walk(p,-1,-3)<-2.98);
  }
});
test('a submerged route stops an arriving hiker but permits retreat as water rises',()=>{
  ford.setMinute(17);
  const p={...createPilot(),...ford.view('steps'),walkPace:12};
  assert.ok(walk(p,1,3)<-1.25);
  assert.ok(p.walkingBlocked);
  ford.setMinute(0);
  const mid={...createPilot(),...ford.view('steps')};
  assert.ok(walk(mid,1,-.45)>-.5);
  ford.setMinute(17);
  // Forward momentum is stopped first, then the player reverses direction.
  advancePilot(mid,{forward:1},.02,world);
  assert.ok(mid.walkingBlocked);
  assert.ok(walk(mid,-1,-3)<-2.98);
  assert.equal(ford.blocks(0,0,1,1),false);
});
test('the standalone player includes the full field and all the local dependencies',async()=>{
  const paths=JSON.parse(await readFile(new URL('../../../files.json',import.meta.url)));
  for(const part of ['data/after-rain.bin',...['bed.mjs','tracer.mjs','fields.mjs','controls.js','crossing.js','water.js','memory.mjs','reach-weather.js','river-walk.js'].map(n=>'js/after-rain/'+n)]) {
    assert.ok(paths.includes('/experiments/flight/'+part),part);
  }
});
