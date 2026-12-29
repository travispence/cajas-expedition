import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Vector3} from '../vendor/three.module.js';
import {createVisual} from '../js/fauna/visuals.js';

const base=new URL('../data/fauna/',import.meta.url);
const book=JSON.parse(await readFile(new URL('models.json',base)));
const grade=(x,z)=>.091*x+.21*z+.00323*Math.sin((x*3+z*5)/.17);
const dt=1/60;
async function build(t,id,seed,ground=()=>0,canGraze){
  const config=book[id].providers.procedural;
  if(id==='bear')t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url,new URL(config.baked,base).href);
    return new Response(await readFile(new URL(url)));
  });
  const m=createVisual(config,{base,seed,position:{x:0,y:0,z:0},heading:0,
    meshQuality:id==='rabbit'?'medium':'low',ground,water:()=>null,canGraze});
  t.after(()=>m.dispose());
  await m.ready;
  return m;
}

function height(m,bone){
  return m.animal.render.skeleton.byName[bone].matrixWorld.elements[13];
}

function holdAndRelease(m,action,minimum){
  m.act(action,{loop:true});
  const p=new Vector3();
  for(let i=0;i<260;i++){
    m.update(dt);
    assert.ok(Number.isFinite(m.attachment('head',p).y));
  }
  assert.ok(p.y>minimum,action+' '+p.y);
  assert.ok(m.animal.render.dqs.data.every(Number.isFinite));
  m.act('idle');
  for(let i=0;i<95;i++)m.update(dt);
  assert.ok(m.attachment('head',p).y<minimum);
}

test('wild rabbit plucks close to the grass, washes its cheeks, then holds a long alert',async t=>{
  const m=await build(t,'rabbit',56);
  const {materials}=m.animal.render;
  assert.ok(materials.base.fragmentShader.includes('uIndividual'));
  assert.equal(materials.base.uniforms.uIndividual.value,materials.shells.uniforms.uIndividual.value);
  assert.equal(materials.base.uniforms.uEyeClosed,m.animal.render.eyeUniforms.uBlink);
  assert.equal(m.animal.render.eyes[0].material.defines.LID_ARC,1);
  m.act('graze',{loop:true});
  const mouth=new Vector3(),heights=[];
  for(let i=0;i<192;i++){
    m.update(dt);
    if(i>54)heights.push(m.attachment('mouth',mouth).y);
  }
  assert.ok(Math.min(...heights)>.003&&Math.min(...heights)<.018);
  assert.ok(Math.max(...heights)-Math.min(...heights)>.012);
  m.act('groom');
  let wipes=0,up=false;
  for(let i=0;i<160;i++){
    m.update(dt);
    const [left,right]=m.animal.motion.legs;
    const a=left.jp[4].y,b=right.jp[4].y;
    // Elbows used to flip through the chest and cross to the opposite
    // shoulder when the wrist approached the eye.
    if(i>45&&i<134){
      assert.ok(left.jp[1].x<0&&right.jp[1].x>0);
      assert.ok(left.jp[1].y<left.jp[0].y&&right.jp[1].y<right.jp[0].y);
    }
    if(i===69||i===109)assert.ok(m.animal.render.eyeUniforms.uBlink.value>.87);
    if(!up&&Math.min(a,b)>.16){wipes++;up=true;}
    else if(up&&Math.max(a,b)<.145)up=false;
    if(i>42)assert.ok(height(m,'hpawL')<.015);
  }
  assert.equal(wipes,2);
  holdAndRelease(m,'alert',.244);
});

function rigidPads(m,height){
  const r=m.animal.render,sk=r.skeleton;
  const {position:p,skinIndex,skinWeight}=r.geometry.attributes;
  // Use the rigidly weighted tips as independent witnesses. A visual's
  // public foot point is a target and can reach a slope while skin floats.
  const pads=[[],[],[],[]];
  for(let i=0;i<p.count;i++){
    if(p.getY(i)>height||skinWeight.getX(i)<.999)continue;
    const bone=skinIndex.getX(i),v=new Vector3().fromBufferAttribute(p,i);
    const pad=pads[(v.z>0?0:2)+(v.x>0?0:1)];
    pad.push([v.applyMatrix4(sk.inverses[bone]),sk.bones[bone].matrixWorld]);
  }
  return pads;
}

test('downhill rabbit bounds include both supported and free phases on the actual paw skin',async t=>{
  const m=await build(t,'rabbit',56,grade);
  const a=m.animal,pads=rigidPads(m,.018);
  const feet=m.feet([]);
  assert.equal(feet.length,4);
  assert.notEqual(feet[0],a.state.legs[0].contact);
  const v=new Vector3(),plants=[0,0,0,0];
  a.move({heading:Math.PI,speed:3.5});
  let flying=0;
  for(let i=0;i<=210;i++){
    m.update(dt);
    if(i<60)continue;
    let lowest=Infinity;
    for(const [j,pad] of pads.entries()){
      let y=Infinity;
      for(const [local,world] of pad){
        v.copy(local).applyMatrix4(world);
        y=Math.min(y,v.y-grade(v.x,v.z));
      }
      lowest=Math.min(lowest,y);
      if(a.state.legs[j].stance){
        plants[j]++;
        assert.ok(Math.abs(y)<.009,'paw '+j+' frame '+i+' gap '+y);
      }
    }
    if(lowest>.004)flying++;
  }
  assert.ok(plants.every(n=>n>=4));
  assert.ok(flying>10&&flying<125);
});

test('spectacled bear lowers its nose, braces on its heels while digging, and can hold a lookout',async t=>{
  const m=await build(t,'bear',14);
  m.act('sniff');
  const mouth=new Vector3(),sniff=[];
  for(let i=0;i<160;i++){
    m.update(dt);
    sniff.push(m.attachment('mouth',mouth).y);
  }
  assert.ok(Math.min(...sniff)<.18);
  assert.ok(sniff.at(-1)>.68);
  m.act('manipulate');
  let left=false,right=false;
  for(let i=0;i<160;i++){
    m.update(dt);
    if(i<65)continue;
    for(const side of ['L','R'])assert.ok(height(m,'metatarsus'+side)<.10);
    const difference=height(m,'fpawL')-height(m,'fpawR');
    left||=difference>.08;
    right||=difference<-.08;
  }
  assert.ok(left&&right);
  holdAndRelease(m,'standup',1.2);
});

test('the observed bear only scatters stems on a loaded stroke in suitable turf',async t=>{
  let turf=false;
  const media={matches:false};
  const saved=globalThis.matchMedia;
  globalThis.matchMedia=()=>media;
  t.after(()=>{if(saved)globalThis.matchMedia=saved;else delete globalThis.matchMedia;});
  const m=await build(t,'bear',14,()=>0,()=>turf);
  const stems=()=>m.object.getObjectByName('Raked stems');
  const {base,shells,fins}=m.animal.render.materials;
  const field=base.uniforms.uCombNoise.value;
  assert.ok(field.isData3DTexture);
  assert.equal(field.image.data.byteLength,64000);
  for(const material of [base,shells,fins]){
    assert.equal(material.uniforms.uCombNoise.value,field);
    assert.ok(material.fragmentShader.includes('sampler3D uCombNoise'));
  }
  function strokes(time){
    let active=0;
    for(let i=0;i<time*60;i++){
      m.update(dt);
      if(stems()?.visible)active++;
    }
    return active;
  }
  m.act('manipulate',{loop:true});
  m.setQuality('crowd',350000);
  assert.equal(strokes(2),0);
  turf=true;
  m.setQuality('crowd',50000);
  assert.equal(strokes(1),0);
  m.setQuality('crowd',350000);
  media.matches=true;
  assert.equal(strokes(1),0);
  m.setQuality('crowd',350000,false);
  assert.ok(strokes(1)>.5/dt);
  media.matches=false;
  m.setQuality('crowd',350000,true);
  assert.equal(strokes(1),0);
  m.setQuality('crowd',350000);
  assert.ok(strokes(1)>.5/dt);
  assert.ok(stems().geometry.attributes.position.array.every(Number.isFinite));
  media.matches=true;
  assert.equal(strokes(.3),0);
  media.matches=false;
  m.act('idle');
  strokes(.6);
  assert.equal(strokes(1),0);
  let disposed=0;
  for(const resource of [field,stems().geometry,stems().material]){
    resource.addEventListener('dispose',()=>disposed++);
  }
  m.dispose();
  assert.equal(disposed,3);
});

test('both bear heels brace on a bank during downhill rakes',async t=>{
  const m=await build(t,'bear',14,grade);
  const rear=rigidPads(m,.08).slice(2);
  m.act('manipulate');
  const v=new Vector3();
  for(let i=0;i<172;i++){
    m.update(dt);
    if(i<58)continue;
    for(const pad of rear){
      let y=Infinity;
      for(const [local,world] of pad){
        v.copy(local).applyMatrix4(world);
        y=Math.min(y,v.y-grade(v.x,v.z));
      }
      assert.ok(Math.abs(y)<.009,'frame '+i+' gap '+y);
    }
    for(const arm of m.animal.motion.legs.slice(0,2)){
      assert.ok(arm.jp[4].z<arm.jp[2].z-.051,'wrist folded under itself at '+i);
    }
  }
});
