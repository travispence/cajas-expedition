import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Vector3} from '../vendor/three.module.js';
import {createVisual} from '../js/fauna/visuals.js';

const base=new URL('../data/fauna/',import.meta.url);
const {deer}=JSON.parse(await readFile(new URL('models.json',base)));
const {entries}=JSON.parse(await readFile(new URL('roster.json',base)));
const herd=entries.find(e=>e.id==='toreadora-deer').members;
async function build(t,member){
  const m=createVisual(deer.providers.procedural,{base,member,seed:member.seed,
    position:{x:0,y:0,z:0},heading:0,meshQuality:'medium',ground:()=>0,water:()=>null});
  t.after(()=>m.dispose());
  await m.ready;
  return m;
}

test('the fawn has a short bridge and a wider cranium relative to its muzzle',async t=>{
  const fawn=herd.find(j=>j.age==='juvenile');
  const ratios=[];
  for(const member of [herd.find(j=>j.role==='Doe'),fawn,{...fawn,seed:51}]){
    const m=await build(t,member);
    const {eyes,skeleton,materials}=m.animal.render;
    const {nose}=skeleton.joints;
    const eye=eyes[0].userData.c;
    ratios.push(eye.distanceTo(new Vector3(...nose))/Math.abs(eye.x));
    for(const coat of [materials.base,materials.shells,materials.fins]){
      assert.deepEqual(coat.uniforms.uDeerTip.value.toArray(),nose);
      assert.equal(coat.uniforms.uHerd.value.y,Number(member.age==='juvenile'));
    }
  }
  for(const ratio of ratios.slice(1))assert.ok(ratio<.9*ratios[0],ratios.join(', '));
});

test('unfold from the breast without snapping the front elbows up through the chest',async t=>{
  for(const member of herd){
    const m=await build(t,member);
    const {motion,render}=m.animal;
    const lock=motion.cfg.carpusLock,span=member.age==='juvenile'?.49:1;
    m.act('rest');
    for(let i=0;i<180;i++)m.update(1/60);
    const start=motion.fr.shC.y;
    const last=motion.legs.slice(0,2).map(l=>l.jp[1].clone());
    m.act('idle');
    for(let i=0;i<150;i++){
      m.update(1/60);
      for(let j=0;j<2;j++){
        const [shoulder,elbow]=motion.legs[j].jp;
        assert.ok(elbow.y-shoulder.y<.05*span,member.role+' elbow inversion at '+i);
        assert.ok(elbow.distanceTo(last[j])<.10*span,member.role+' elbow skip at '+i);
        last[j].copy(elbow);
      }
    }
    assert.ok(motion.fr.shC.y>start+.35*span);
    assert.equal(motion.cfg.carpusLock,lock);
    assert.ok(render.dqs.data.every(Number.isFinite));
  }
});
