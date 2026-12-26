// Stage 34 trees baked from Taller del Páramo. Positions are in units of tree height.
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';

const assets = new URL('../data/polylepis/', import.meta.url);

export async function loadPolylepis(sun={value:new THREE.Vector3(-.53,.69,-.49).normalize()},strength={value:1}) {
  const loader = new THREE.TextureLoader();
  const textures = [];
  const results = await Promise.allSettled([
    new GLTFLoader().loadAsync(new URL('trees.gltf', assets).href),
    ...['bark', 'moss', 'leaves'].map(async name => {
      const texture = await loader.loadAsync(new URL(name + '.webp', assets).href);
      texture.colorSpace = THREE.SRGBColorSpace;
      if (name !== 'leaves') texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      textures.push(texture);
      return texture;
    }),
  ]);
  const failure = results.find(result => result.status === 'rejected');
  if (failure) {
    for (const texture of textures) texture.dispose();
    results[0].value?.scene.traverse(mesh => { mesh.geometry?.dispose(); mesh.material?.dispose(); });
    throw failure.reason;
  }
  const [model, bark, moss, leaves] = results.map(result => result.value);
  const forms = ['zigzag', 'leaning', 'reclining'].map(habit =>
    ['wood', 'crown'].map(part => {
      const geometry = model.scene.getObjectByName(habit + '_' + part).geometry;
      geometry.computeVertexNormals();
      return geometry;
    }));
  const wood = new THREE.MeshBasicMaterial({map: bark, side: THREE.DoubleSide});
  wood.onBeforeCompile = shader => {
    shader.uniforms.mossMap = {value: moss};
    shader.uniforms.uTreeSun = sun;
    shader.uniforms.uTreeSunlight = strength;
    shader.vertexShader = 'attribute float _cover, _light; uniform vec3 uTreeSun; uniform float uTreeSunlight; varying float vCover, vLight;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 woodAxis = normal;
        #ifdef USE_INSTANCING
          woodAxis = mat3(instanceMatrix) * woodAxis;
        #endif
        woodAxis = mat3(modelMatrix) * woodAxis;
        woodAxis /= max(1e-4, length(woodAxis));
        float wrap = clamp(dot(woodAxis, uTreeSun) * .55 + .45, 0., 1.);
        float skyFill = .66 + .34 * clamp(woodAxis.y * .5 + .5, 0., 1.);
        float rootAo = .76 + .24 * smoothstep(0., .24, position.y);
        vCover = _cover;
        vLight = _light * rootAo * mix(skyFill * .92, skyFill * (.68 + .64 * wrap), uTreeSunlight);
      `);
    shader.fragmentShader = 'uniform sampler2D mossMap; varying float vCover, vLight;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
        vec3 bark = texture2D(map, vMapUv).rgb;
        vec3 moss = texture2D(mossMap, vMapUv * vec2(2., 7.)).rgb;
        float cover = smoothstep(.18, .78, vCover + (moss.g - .15) * .6);
        diffuseColor.rgb *= mix(bark, moss, cover) * vLight;
      `);
  };
  const crown = new THREE.MeshBasicMaterial({map: leaves, side: THREE.DoubleSide, alphaTest: .2});
  crown.onBeforeCompile = shader => {
    shader.uniforms.uTreeSun = sun;
    shader.uniforms.uTreeSunlight = strength;
    shader.vertexShader = 'uniform vec3 uTreeSun; uniform float uTreeSunlight; varying float vCrownLight;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 crownDir = vec3(position.x, max(.06, position.y - .38), position.z);
        vec3 leafNormal = normal;
        #ifdef USE_INSTANCING
          crownDir = mat3(instanceMatrix) * crownDir;
          leafNormal = mat3(instanceMatrix) * leafNormal;
        #endif
        crownDir = mat3(modelMatrix) * crownDir;
        crownDir /= max(1e-4, length(crownDir));
        leafNormal = mat3(modelMatrix) * leafNormal;
        leafNormal /= max(1e-4, length(leafNormal));
        float canopyAo = .64 + .36 * clamp(smoothstep(.12, .95, position.y) * .68 + smoothstep(.08, .54, length(position.xz)) * .32, 0., 1.);
        float sunSide = clamp(dot(crownDir, uTreeSun) * .5 + .5, 0., 1.);
        float facet = abs(dot(leafNormal, uTreeSun));
        vCrownLight = canopyAo * mix(.94, (.74 + .52 * sunSide) * (.90 + .20 * facet), uTreeSunlight);
      `);
    shader.fragmentShader = 'varying float vCrownLight;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vCrownLight;');
  };
  const imported = new Set();
  model.scene.traverse(mesh => { if (mesh.material) imported.add(mesh.material); });
  for (const material of imported) material.dispose();
  return {forms, wood, crown, textures};
}
