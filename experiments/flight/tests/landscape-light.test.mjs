import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {mountainLight,landscapeLight} from '../js/alpine-light.js';

const noise='float n2(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); }';
function lighting() {
  const alpine=mountainLight({nx:2,ny:3,cell:40},[10,20,30,40,50,60],0);
  return landscapeLight({alpine,noiseGLSL:noise,sun:{value:new THREE.Vector3(0,.3,-1)},strength:{value:1},time:{value:0}});
}
function compile(material) {
  const source=material.toneMapped ? THREE.ShaderLib.standard : THREE.ShaderLib.basic;
  const shader={uniforms:{},vertexShader:source.vertexShader,fragmentShader:source.fragmentShader};
  material.onBeforeCompile(shader,null);
  return shader;
}

test('plant light keeps the shader changes a plant already had',()=>{
  const {light}=lighting();
  const material=new THREE.MeshBasicMaterial({toneMapped:false});
  material.onBeforeCompile=shader=>{
    shader.uniforms.uWind={value:0};
    shader.vertexShader=shader.vertexShader.replace('#include <fog_vertex>','#include <fog_vertex>\nfloat facing=1.;');
  };
  material.customProgramCacheKey=()=>'tussock';
  assert.equal(light(material,{tips:true}),material);
  const shader=compile(material);
  assert.ok(shader.uniforms.uWind && shader.uniforms.uAirMap.value.isTexture);
  assert.match(shader.vertexShader,/float facing=1\.;/);
  assert.match(shader.vertexShader,/texture2D\(uAirMap/);
  assert.match(material.customProgramCacheKey(),/^tussock-/);
});

test('each kind of plant gets its own shader, with only the data it needs',()=>{
  const {light}=lighting();
  const kinds=[{stone:true},{leaf:0},{},{leaf:.55},{tips:true},{facets:true}];
  const materials=kinds.map(kind=>light(new THREE.MeshBasicMaterial({toneMapped:false}),kind));
  assert.equal(new Set(materials.map(m=>m.customProgramCacheKey())).size,kinds.length);
  const [,wood,,,grass,leaves]=materials.map(compile);
  assert.doesNotMatch(wood.vertexShader,/vTip|vEyePoint/);
  assert.match(grass.vertexShader,/vTip=/);
  assert.match(leaves.vertexShader,/vEyePoint=/);
});

test('only painted plants, which skip tone mapping, convert to scene light and back',()=>{
  const {light}=lighting();
  const painted=compile(light(new THREE.MeshBasicMaterial({toneMapped:false})));
  const mapped=compile(light(new THREE.MeshStandardMaterial()));
  assert.match(painted.fragmentShader,/outgoingLight=displayLight\(lit\)/);
  assert.doesNotMatch(mapped.fragmentShader,/displayLight|sceneLight/);
});

test('the light map is drawn from the viewing camera and leaves the render target as it was',()=>{
  const plants=lighting();
  const camera=new THREE.PerspectiveCamera();
  camera.position.set(3,4,5);camera.updateMatrixWorld();
  const before={}, targets=[before]; let lens;
  plants.update({getRenderTarget:()=>targets.at(-1),setRenderTarget:t=>targets.push(t),
    render:(_,view)=>{assert.ok(targets.at(-1).isWebGLRenderTarget);lens=view.position.toArray();}},camera);
  assert.deepEqual(lens,[3,4,5]);
  assert.equal(targets.at(-1),before);
  plants.dispose();
});

test('a ridge takes only the direct sun off a rock, and rock never glows',()=>{
  const {light}=lighting();
  for(const material of [new THREE.MeshLambertMaterial(),new THREE.MeshStandardMaterial()]){
    const source=THREE.ShaderLib[material.isMeshLambertMaterial ? 'lambert' : 'standard'];
    const shader={uniforms:{},vertexShader:source.vertexShader,fragmentShader:source.fragmentShader};
    light(material,{stone:true}).onBeforeCompile(shader,null);
    assert.match(shader.fragmentShader,/outgoingLight-\(reflectedLight\.directDiffuse\+reflectedLight\.directSpecular\)\*vAir\.z/);
    assert.doesNotMatch(shader.fragmentShader,/float thin=/);
    assert.doesNotMatch(shader.vertexShader,/float facing=/);
  }
});
