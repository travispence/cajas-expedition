import test from 'node:test';
import assert from 'node:assert/strict';
import {MeshStandardMaterial, ShaderLib} from '../vendor/three.module.js';
import {createWorldStyle} from '../js/world-style.js';

test('world styles fade from the visible mix, even if Z interrupts a transition',()=>{
  const style=createWorldStyle(false);
  const mix=()=>{const {neon,psychedelic}=style.status();return [neon,psychedelic];};
  style.update(10);
  assert.equal(style.selected,'normal');
  assert.deepEqual(mix(),[0,0]);
  style.cycle();
  assert.equal(style.selected,'neon');
  style.update(.6);
  const [partial]=mix();
  assert.ok(partial>0 && partial<1);
  style.cycle();
  style.update(0);
  assert.deepEqual(mix(),[partial,0]);
  assert.equal(style.selected,'psychedelic');
  style.update(.3);
  const [n,p]=mix();
  assert.ok(n>0 && n<partial && p>0 && n+p<=1);
  style.update(2);
  assert.deepEqual(mix(),[0,1]);
  style.cycle();
  style.update(2);
  assert.equal(style.selected,'normal');
  assert.deepEqual(mix(),[0,0]);
});

test('a direct switch blends just the two chosen looks and observation views suspend it',()=>{
  const style=createWorldStyle(false);
  style.select('neon');
  style.update(2);
  style.select('psychedelic');
  style.update(.72);
  const snapshot=style.status();
  assert.equal(snapshot.neon+snapshot.psychedelic,1);
  assert.ok(snapshot.neon>.46 && snapshot.neon<.54);
  style.update(2,false);
  assert.deepEqual(style.status(),{...snapshot,neon:0,psychedelic:0});
  style.update(0);
  assert.deepEqual(style.status(),snapshot);
  style.select('unknown');
  style.update(1);
  assert.equal(style.status().psychedelic,1);
});

test('reduced motion uses a short dissolve and a stationary palette',()=>{
  const style=createWorldStyle(true);
  style.select('psychedelic');
  style.update(.125);
  assert.equal(style.status().psychedelic,.5);
  style.update(.125);
  assert.equal(style.status().psychedelic,1);
  const snapshot=style.status();
  style.update(60);
  assert.deepEqual(style.status(),snapshot);
});

test('a single live uniform reaches materials without rebuilding their existing shaders',()=>{
  const style=createWorldStyle(false);
  const material=new MeshStandardMaterial();
  material.onBeforeCompile=shader=>{shader.uniforms.existing={value:7};};
  material.customProgramCacheKey=()=>'existing';
  const compile=kind=>{
    const target=material.clone();
    target.onBeforeCompile=material.onBeforeCompile;
    target.customProgramCacheKey=material.customProgramCacheKey;
    style.bind(target,kind);
    const shader={uniforms:{},fragmentShader:ShaderLib.standard.fragmentShader};
    target.onBeforeCompile(shader);
    assert.equal(shader.uniforms.existing.value,7);
    return {target,uniform:shader.uniforms.uWorldStyle};
  };
  const bird=compile('player'),rock=compile('stone');
  assert.equal(bird.uniform,rock.uniform);
  const key=bird.target.customProgramCacheKey();
  assert.notEqual(key,rock.target.customProgramCacheKey());
  style.cycle();
  style.update(2);
  assert.equal(bird.uniform.value.x,1);
  assert.equal(bird.target.customProgramCacheKey(),key);
  assert.equal(bird.target.version,0);
});
