import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {mountainLight,alpineGLSL,landscapeLight,ridgeSunlight,playerShadows,shareGeometry,freezeStatic,finishOpaqueFrame,playerSun} from '../js/alpine-light.js';
import {ringGLSL} from '../js/hydrology/surface.js';
import {bankGLSL} from '../js/meadow-bank.js';
import {makeTrailSurface} from '../js/trail-surface.js';

const noise='float n2(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); }';
function lighting(overrides={}) {
  const alpine=mountainLight({nx:2,ny:3,cell:40},[10,20,30,40,50,60],0);
  const sun=overrides.sun??{value:new THREE.Vector3(0,.3,-1)};
  const strength=overrides.strength??{value:1};
  const time=overrides.time??{value:0};
  return {alpine,sun,strength,time,...landscapeLight({alpine,noiseGLSL:noise,sun,strength,time})};
}
function compile(material,renderer=null) {
  const source=THREE.ShaderLib[material.isMeshLambertMaterial ? 'lambert' : material.toneMapped ? 'standard' : 'basic'];
  const shader={uniforms:{},vertexShader:source.vertexShader,fragmentShader:source.fragmentShader};
  material.onBeforeCompile(shader,renderer);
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
  const kinds=[{stone:true},{ground:true},{leaf:0},{},{leaf:.55},{tips:true},{facets:true}];
  const materials=kinds.map(kind=>light(new THREE.MeshBasicMaterial({toneMapped:false}),kind));
  assert.equal(new Set(materials.map(m=>m.customProgramCacheKey())).size,kinds.length);
  const [,,wood,,,grass,leaves]=materials.map(material=>compile(material));
  assert.doesNotMatch(wood.vertexShader,/vTip|vEyePoint/);
  assert.doesNotMatch(wood.fragmentShader,/pigment|float thin=/);
  assert.match(grass.vertexShader,/vTip=/);
  assert.match(grass.fragmentShader,/if\(vAir\.w>\.001\)/);
  assert.match(leaves.vertexShader,/vEyePoint=/);
});

test('only painted plants, which skip tone mapping, convert to scene light and back',()=>{
  const {light}=lighting();
  const painted=compile(light(new THREE.MeshBasicMaterial({toneMapped:false})));
  const mapped=compile(light(new THREE.MeshStandardMaterial()));
  assert.match(painted.fragmentShader,/outgoingLight=displayLight\(lit\)/);
  assert.doesNotMatch(mapped.fragmentShader,/displayLight|sceneLight/);
});

test('the light map caches ridge shade until the sun moves and leaves the render target as it was',()=>{
  const plants=lighting();
  const camera=new THREE.PerspectiveCamera();
  camera.position.set(3,4,5);camera.updateMatrixWorld();
  const before={}, targets=[before], passes=[];
  let lens;
  const renderer={
    getRenderTarget:()=>targets.at(-1),
    setRenderTarget:t=>targets.push(t),
    render:(_,view)=>{
      const current=targets.at(-1);
      assert.ok(current.isWebGLRenderTarget);
      passes.push(current);
      lens=view.position.toArray();
    },
  };
  plants.update(renderer,camera);
  assert.deepEqual(lens,[3,4,5]);
  assert.equal(targets.at(-1),before);
  assert.equal(passes.length,2,'initial draw populates both shade and air maps');
  const [shadeTarget,airTarget]=passes;
  assert.notEqual(shadeTarget,airTarget);

  // Stationary camera, sun and time need no GPU pass at all.
  plants.update(renderer,camera);
  assert.equal(passes.length,2);

  // Moving the camera updates mist only, reusing the cached ridge-shade map.
  camera.position.set(20,4,5);camera.updateMatrixWorld();
  plants.update(renderer,camera);
  assert.equal(passes.length,3);
  assert.equal(passes.at(-1),airTarget);

  // Moving the sun invalidates ridge shade as well.
  plants.sun.value.set(.4,.35,-.85).normalize();
  plants.update(renderer,camera);
  assert.equal(passes.length,5);
  assert.deepEqual(passes.slice(-2),[shadeTarget,airTarget]);
  plants.dispose();
});

test('a ridge takes only the direct sun off a rock, and rock never glows',()=>{
  const {light}=lighting();
  for(const material of [new THREE.MeshLambertMaterial(),new THREE.MeshStandardMaterial()]){
    const shader=compile(light(material,{stone:true}));
    assert.match(shader.fragmentShader,/outgoingLight-\(reflectedLight\.directDiffuse\+reflectedLight\.directSpecular\)\*vAir\.z/);
    assert.doesNotMatch(shader.fragmentShader,/float thin=/);
    assert.doesNotMatch(shader.vertexShader,/float facing=/);
    assert.match(shader.vertexShader,/fourth=air\.w;/);
    assert.match(shader.fragmentShader,/float localWet=clamp\(vAir\.w/);
    const wet=shader.fragmentShader.indexOf('if(localWet>.001)');
    assert.ok(wet>shader.fragmentShader.indexOf('outgoingLight-(reflectedLight.directDiffuse'),
      'remove blocked direct light before wet surfaces absorb the remaining light');
  }
});

test('the moving front wets a distant patch on its own clock without redrawing the ridge',()=>{
  const alpine=mountainLight({nx:2,ny:3,cell:40},[10,20,30,40,50,60],0);
  const cell=alpine.uCell={value:new THREE.Vector4(70,15,20,-1)};
  alpine.uWetness={value:.35};
  alpine.uMist.value=0;
  const map=landscapeLight({alpine,noiseGLSL:noise,sun:{value:new THREE.Vector3(0,.6,.8)},
    strength:{value:1},time:{value:10}});
  const passes=[],camera=new THREE.PerspectiveCamera();
  const renderer={getRenderTarget:()=>null,setRenderTarget(){},
    render:scene=>passes.push(scene.children[0].material)};
  const draw=()=>map.update(renderer,camera);
  draw();
  const [ridge,front]=passes;
  assert.equal(front.uniforms.uCell,cell);
  assert.equal(front.uniforms.uWetness,alpine.uWetness);
  assert.match(front.fragmentShader,/ridge\+\(1\.-ridge\)\*cover,surfaceFilm\(p,uWetness\)/);
  assert.match(front.fragmentShader,/dot\(weatherBand\(p\)\.yzw,vec3\(1\.23,\.83,\.66\)\)/);
  assert.match(alpineGLSL,/float sunlightBlocked\(vec4 air\)\{return air\.b;\}/);
  const plant=compile(map.light(new THREE.MeshBasicMaterial(),{tips:true}));
  assert.match(plant.vertexShader,/\.75,\.85,\.87\),air\.w/);
  draw();
  cell.value.z+=.08;draw();
  cell.value.x+=300;draw();
  cell.value.w=.44;draw();
  cell.value.z+=.5;draw();
  alpine.uWetness.value=.56;draw();
  assert.deepEqual(passes,[ridge,front,front,front,front,front]);
  map.dispose();
});

test('distant trails get full ground mist, distance haze and ridge shade without leaf glow',()=>{
  const {light}=lighting();
  const world={
    meta:{nx:3,ny:3,cell:40},width:80,depth:80,baseElevation:0,
    terrainPatch:()=>null,terrainElevation:()=>12,
    lightTrails:material=>light(material,{ground:true}),
  };
  const mesh=makeTrailSurface([{width:1.8,surface:'dirt',lines:[[[-20,-20],[20,20]]]}],world);
  const shader=compile(mesh.material);
  assert.match(shader.vertexShader,/vTreadFilm=air\.w/);
  assert.match(shader.fragmentShader,/localWet=clamp\(vTreadFilm/);
  assert.match(shader.vertexShader,/vAir=vec4\(1\.\*air\.x,2\.\*air\.y/);
  assert.match(shader.fragmentShader,/diffuseColor\.rgb=mix\(diffuseColor\.rgb,vec3\(\.155,\.245,\.34\),vAir\.w\)/);
  assert.match(shader.fragmentShader,/outgoingLight-\(reflectedLight\.directDiffuse\+reflectedLight\.directSpecular\)\*vAir\.z/);
  assert.doesNotMatch(shader.fragmentShader,/float thin=/);
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test('mist cools after sunset and cuts off underground sunbeams while keeping golden hour intact',()=>{
  assert.match(alpineGLSL,/mix\(vec3\(\.020,\.033,\.072\),day,smoothstep\(-\.20,\.14,sun\.y\)\)/);
  assert.match(alpineGLSL,/mist\.y\*smoothstep\(-\.04,\.16,sun\.y\)/);
  assert.match(alpineGLSL,/if\(viewLight>1e-4\)/);
  // Mirror mistColour's exact GLSL curve to verify night, golden hour and noon values.
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  function mistColour(veil,rays,sunY){
    const day=mix([.38,.54,.65],[.72,.55,.38],1-smoothstep(.26,.61,sunY));
    const ambient=mix([.020,.033,.072],day,smoothstep(-.20,.14,sunY));
    const beams=smoothstep(-.04,.16,sunY);
    return ambient.map((c,i)=>c*veil+[1,.82,.56][i]*rays*beams);
  }
  const noon=mistColour(.6,.2,.64);
  const golden=mistColour(.6,.2,.31);
  const midnight=mistColour(.6,.2,-.85);
  assert.ok(golden[0]>noon[0] && golden[0]>.5,'golden hour keeps warm mist and sunbeams');
  assert.ok(midnight[0]<.02 && midnight[2]>midnight[0],'night mist is dark and cool blue, never tan');
  assert.deepEqual(midnight,mistColour(.6,0,-.85),'sunbeams vanish completely below the horizon');
});

test('player shadows fade out and stop redrawing when a ridge blocks the sun',()=>{
  const valley=(x)=>x>80 ? 220 : 0;
  const lowEast=new THREE.Vector3(1,.28,0).normalize();
  const clearWest=new THREE.Vector3(-1,.28,0).normalize();
  assert.equal(ridgeSunlight(valley,new THREE.Vector3(0,0,0),lowEast),0);
  assert.equal(ridgeSunlight(valley,new THREE.Vector3(0,0,0),clearWest),1);

  const renderer={shadowMap:{}};
  const scene=new THREE.Scene(), sun=new THREE.DirectionalLight();
  sun.shadow.map={};
  const group=new THREE.Group();
  const parent=new THREE.Group();
  parent.add(group);
  const world={sampleHeight:()=>0,sampleBase:valley};
  const update=playerShadows(renderer,scene,sun,world,{group:{visible:false,position:group.position,parent}},{group});
  update(new THREE.Vector3(-100,28,0),true);
  assert.ok(sun.shadow.intensity>.8);
  assert.equal(sun.shadow.needsUpdate,true);

  update(new THREE.Vector3(100,28,0),true);
  assert.equal(sun.shadow.intensity,0);
  assert.equal(sun.shadow.needsUpdate,false);
});

test('shareGeometry gives each instanced tile its own VAO identity without duplicating buffers, and freezeStatic locks matrices',()=>{
  const source=new THREE.BoxGeometry(2,3,4);
  source.computeBoundingBox();
  source.computeBoundingSphere();
  const a=shareGeometry(source), b=shareGeometry(source);
  assert.notEqual(a.id,source.id);
  assert.notEqual(a.id,b.id);
  assert.equal(a.attributes.position,source.attributes.position);
  assert.equal(a.index,source.index);
  assert.notEqual(a.boundingSphere,source.boundingSphere);
  assert.deepEqual(a.boundingSphere.center,source.boundingSphere.center);

  const mesh=new THREE.Mesh(a);
  mesh.position.set(12,34,-56);
  freezeStatic(mesh);
  assert.equal(mesh.matrixAutoUpdate,false);
  assert.equal(mesh.matrixWorldAutoUpdate,false);
  assert.equal(mesh.matrixWorld.elements[12],12);
  assert.equal(mesh.matrixWorld.elements[13],34);
  assert.equal(mesh.matrixWorld.elements[14],-56);
});

test('air map exposes half-float texture with extension fallback and player shadows widen smoothly in Polylepis groves',()=>{
  const lightSys=lighting();
  assert.equal(lightSys.texture.type,THREE.HalfFloatType);
  assert.match(alpineGLSL,/#ifdef USE_AIR_MAP[\s\S]*ridgeShadow[\s\S]*valleyLight/);
  const camera=new THREE.PerspectiveCamera();
  lightSys.update({
    extensions:{has:()=>false},
    getRenderTarget:()=>null,
    setRenderTarget:()=>{},
    render:()=>{},
  },camera);
  assert.equal(lightSys.texture.type,THREE.UnsignedByteType);
  lightSys.dispose();

  const renderer={shadowMap:{}};
  const scene=new THREE.Scene(), sun=new THREE.DirectionalLight();
  sun.shadow.map={};
  const hikerGroup=new THREE.Group(), condorGroup=new THREE.Group(), parent=new THREE.Group();
  condorGroup.visible=false;
  parent.add(hikerGroup,condorGroup);
  let nearTrees=false, treeShadowCalls=[];
  const world={
    sampleHeight:()=>0,
    sampleBase:()=>0,
    treesNear:()=>nearTrees,
    setTreeShadows:(active,area,strength)=>treeShadowCalls.push([active,area.active,area.covers(42,0,-10,1),strength]),
  };
  const update=playerShadows(renderer,scene,sun,world,{group:condorGroup},{group:hikerGroup});
  hikerGroup.position.set(42,0,-10);
  update(new THREE.Vector3(-40,30,0),true);
  assert.equal(sun.shadow.camera.right,5);
  assert.deepEqual(treeShadowCalls.at(-1).slice(0,2),[false,false]);

  nearTrees=true;
  for(let i=0;i<36;i++)update(new THREE.Vector3(-40,30,0),true);
  assert.equal(sun.shadow.camera.right,18);
  assert.deepEqual(treeShadowCalls.at(-1),[true,true,true,1]);

  // A capable renderer sees further, at about the same size of texel.
  const texel=2*sun.shadow.camera.right/sun.shadow.mapSize.x;
  world.fineShadows=true;
  for(let i=0;i<60;i++)update(new THREE.Vector3(-40,30,0),true);
  assert.equal(sun.shadow.camera.right,32);
  assert.equal(sun.shadow.mapSize.x,2048);
  assert.ok(Math.abs(2*32/2048-texel)<.005);
});

test('sunlit leaves use the same moving depth map as the trail, including after it resizes',()=>{
  const pass=lighting(),{alpine,light}=pass;
  const floor=new THREE.DataTexture();
  Object.assign(alpine,{uUnderstory:{value:floor},uUnderstoryActive:{value:1},uTreeShade:{value:0},
    uUnderstoryOrigin:{value:new THREE.Vector2()},uUnderstoryScale:{value:1/216}});
  const painted=()=>new THREE.MeshBasicMaterial({toneMapped:false});
  const foliage=light(painted(),{grove:true,facets:true});
  const plain=light(painted(),{facets:true});
  const scene=new THREE.Scene(),sun=new THREE.DirectionalLight(),bird=new THREE.Group(),hiker=new THREE.Group();
  scene.add(hiker,bird,sun);
  bird.visible=false;
  const world={fineShadows:true,sampleHeight:()=>0,sampleBase:()=>0,treesNear:()=>true,
    setTreeShadows:(on,area,strength)=>{alpine.uTreeShade.value=on?strength:0;}};
  const renderer={shadowMap:{}};
  const update=playerShadows(renderer,scene,sun,world,{group:bird},{group:hiker});
  const botanical={shadowMap:{enabled:true,type:THREE.PCFShadowMap}};
  assert.equal(playerSun(botanical),undefined,'the botanical walk uses a packed map for its specimen');
  const study=compile(foliage,botanical);
  assert.equal(study.uniforms.uSunDepth,undefined);
  assert.doesNotMatch(study.vertexShader,/vGrove|uGroveMatrix/);
  assert.doesNotMatch(study.fragmentShader,/sampler2DShadow|sunlightInGaps/);
  assert.equal(study.uniforms.uUnderstory.value,floor,'the crown footprint still shades the walk');
  const leaf=compile(foliage,renderer);
  assert.notEqual(foliage.customProgramCacheKey(),plain.customProgramCacheKey());
  assert.equal(leaf.uniforms.uTreeShade,alpine.uTreeShade);
  assert.equal(leaf.uniforms.uSunDepth,playerSun(renderer).depth);
  assert.ok(leaf.vertexShader.includes('vGrove.w=air.z+(1.-air.z)*.79*rock*near*low'));
  assert.ok(leaf.fragmentShader.includes('coarse-vGrove.w*uLandSunlight'));
  for(const material of [plain,light(painted(),{stone:true,grove:true}),
    light(new THREE.MeshLambertMaterial(),{grove:true})]){
    const shader=compile(material,renderer);
    assert.ok(!shader.uniforms.uSunDepth&&!shader.vertexShader.includes('vGrove'));
    assert.ok(!shader.fragmentShader.includes('sunlightInGaps'));
  }
  const depth=leaf.uniforms.uSunDepth.value;
  update(new THREE.Vector3(-1,2,0),true);
  assert.ok(leaf.uniforms.uTreeShade.value>.9);
  assert.equal(leaf.uniforms.uGroveMatrix.value,sun.shadow.matrix);
  assert.notEqual(leaf.uniforms.uSunDepth.value,depth);
  assert.equal(leaf.uniforms.uSunDepth.value,sun.shadow.map.depthTexture);
  update(new THREE.Vector3(-1,2,0),false);
  assert.equal(leaf.uniforms.uTreeShade.value,0);
  assert.equal(leaf.uniforms.uSunDepth.value,sun.shadow.map.depthTexture);
  sun.shadow.map.dispose();floor.dispose();pass.dispose();alpine.uMassif.value.dispose();
});

test('the ground always has a drawn sun depth buffer to read',()=>{
  // Stand in for the GPU side of a render target, which exists once drawn.
  let gpu=new WeakMap();
  const properties={get:o=>{if(!gpu.has(o))gpu.set(o,{});return gpu.get(o);}};
  const renderer={shadowMap:{},properties},scene=new THREE.Scene(),sun=new THREE.DirectionalLight();
  const draw=()=>{if(sun.shadow.needsUpdate){properties.get(sun.shadow.map).__webglFramebuffer={};sun.shadow.needsUpdate=false;}};
  const ready=()=>playerSun(renderer).depth.value===sun.shadow.map.depthTexture && Boolean(properties.get(sun.shadow.map).__webglFramebuffer);
  const parent=new THREE.Group(),hiker=new THREE.Group(),bird=new THREE.Group();
  parent.add(hiker,bird);
  bird.visible=false;
  let trees=false;
  const world={fineShadows:true,sampleHeight:()=>0,sampleBase:()=>0,treesNear:()=>trees,setTreeShadows(){}};
  const update=playerShadows(renderer,scene,sun,world,{group:bird},{group:hiker});
  const depth=sun.shadow.map.depthTexture;
  assert.equal(depth.compareFunction,THREE.LessEqualCompare);
  assert.equal(depth.magFilter,THREE.LinearFilter);

  // The game draws once while loading, before the first shadow update.
  draw();
  assert.ok(ready(),'first frame');
  const day=new THREE.Vector3(-6,6,-4),night=new THREE.Vector3(0,-1,0);
  const step=(light,name)=>{update(light,true,null,true);draw();assert.ok(ready(),name);};
  step(day,'open ground');
  trees=true;
  for(let i=0;i<4;i++)step(day,'forest');
  assert.equal(sun.shadow.map.width,2048);
  // Night brings the small map back with no shadow to put in it.
  step(night,'night');
  assert.equal(sun.shadow.map.width,1024);
  // Two updates can pass before a draw.
  trees=false;gpu=new WeakMap();
  update(night,true,null,true);update(night,true,null,true);draw();
  assert.ok(ready(),'restored graphics context');
  // Once drawn, an unlit map is left alone.
  update(night,true,null,true);
  assert.equal(sun.shadow.needsUpdate,false);
});

test('the ring and boot print loops stay free of break and continue',()=>{
  // Either one slows the whole ground shader on Apple GPUs, even with no rings.
  for(const [glsl,name] of [[ringGLSL,'surfaceRings'],[bankGLSL,'prints']]){
    const start=glsl.search(new RegExp(`\\b${name}\\(vec2 p\\)`));
    assert.ok(start>=0,name);
    assert.doesNotMatch(glsl.slice(start,glsl.indexOf('return',start)),/\b(break|continue)\b/,name);
  }
});

test('the shade of a tree is settled long before the hiker reaches it',()=>{
  const renderer={shadowMap:{}},scene=new THREE.Scene(),sun=new THREE.DirectionalLight();
  const parent=new THREE.Group(),hiker=new THREE.Group(),bird=new THREE.Group();
  parent.add(hiker,bird);
  bird.visible=false;
  const camera=new THREE.PerspectiveCamera();
  camera.lookAt(1,0,0);
  camera.updateMatrixWorld();
  let area,strength;
  const world={fineShadows:true,sampleHeight:()=>0,sampleBase:()=>0,treesNear:()=>true,setTreeShadows:(on,a,s)=>{area=a;strength=s;}};
  const update=playerShadows(renderer,scene,sun,world,{group:bird},{group:hiker},camera);
  const seen=[];
  // An 8 m tree stands at the origin. Walk up to it from 60 m away.
  for(let x=-60;x<=-1;x+=.5){
    hiker.position.set(x,0,0);
    sun.shadow.map??={dispose(){}};
    update(new THREE.Vector3(-30,45,12),true,null,true);
    seen.push([-x,area.covers(0,0,0,8),strength]);
  }
  const first=seen.find(([,on])=>on);
  assert.ok(first[0]>38,'the tree casts from '+first[0]+' m');
  // Once it casts it never lets go, and the darkness stays the same.
  for(const [d,on,s] of seen)if(d<=first[0]){assert.ok(on,d+' m');assert.equal(s,1);}
});

test('first person can receive grove shadows without rendering a hiker in open terrain or under a hidden parent',()=>{
  const renderer={shadowMap:{}},scene=new THREE.Scene(),sun=new THREE.DirectionalLight();
  const parent=new THREE.Group(),hiker=new THREE.Group(),bird=new THREE.Group();
  parent.add(hiker,bird);
  hiker.visible=bird.visible=false;
  let trees=true,casting;
  const world={sampleHeight:()=>0,treesNear:()=>trees,setTreeShadows:value=>{casting=value;}};
  const update=playerShadows(renderer,scene,sun,world,{group:bird},{group:hiker});
  sun.shadow.map={};
  const day=new THREE.Vector3(-6,6,-4);
  update(day,true,null,true);
  assert.equal(casting,true);
  // Only the wind moves this shade, so every second frame reuses the map.
  const drawn=[sun.shadow.needsUpdate];
  for(let i=0;i<3;i++){update(day,true,null,true);drawn.push(sun.shadow.needsUpdate);}
  assert.ok(drawn[0]!==drawn[1]&&drawn[1]!==drawn[2]&&drawn[2]!==drawn[3]);
  assert.equal(hiker.visible,false);
  for(const state of [[true,true,false,true],[false,true,true,true],[true,false,true,true],[true,true,true,false]]){
    const [visible,enabled,near,walking]=state;
    parent.visible=visible;
    trees=near;
    update(day,enabled,null,walking);
    assert.equal(casting,false);
    assert.equal(sun.shadow.needsUpdate,false);
  }
});

test('the opaque frame finish preserves RGB, offscreen targets and transparent views',()=>{
  const calls=[];
  const gl={COLOR_BUFFER_BIT:16384,colorMask:(...mask)=>calls.push(mask),clear:mask=>calls.push(mask)};
  const renderer={getRenderTarget:()=>null,getClearAlpha:()=>1,getContext:()=>gl};
  finishOpaqueFrame({...renderer,getRenderTarget:()=>({})});
  finishOpaqueFrame({...renderer,getClearAlpha:()=>0});
  assert.equal(calls.length,0);
  finishOpaqueFrame(renderer);
  assert.deepEqual(calls,[[false,false,false,true],gl.COLOR_BUFFER_BIT,[true,true,true,true]]);
});

test('a cloud change refreshes the shared air map without retracing the ridge',()=>{
  const alpine=mountainLight({nx:2,ny:2,cell:40},[20,20,30,30],0);
  const cloudAmount={value:.51};
  const system=landscapeLight({alpine,noiseGLSL:noise,sun:{value:new THREE.Vector3(0,.73,-.68)},
    time:{value:10},strength:{value:1},cloudAmount});
  const camera=new THREE.PerspectiveCamera();
  const targets=[];
  const renderer={setRenderTarget:target=>{if(target)targets.push(target);},getRenderTarget:()=>null,render(){}};
  system.update(renderer,camera);
  system.update(renderer,camera);
  cloudAmount.value=.7;
  system.update(renderer,camera);
  assert.equal(targets.length,3);
  assert.equal(targets[2],targets[1]);
  system.dispose();
  alpine.uMassif.value.dispose();
});
