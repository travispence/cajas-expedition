// Stage 34 trees baked from Taller del Páramo. Positions are in units of tree height.
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';

const assets = new URL('../data/polylepis/', import.meta.url);

export async function loadPolylepis() {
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
  const wood = new THREE.MeshBasicMaterial({map: bark, side: THREE.DoubleSide});
  wood.onBeforeCompile = shader => {
    shader.uniforms.mossMap = {value: moss};
    shader.vertexShader = 'attribute float _cover, _light; varying float vCover, vLight;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCover = _cover; vLight = _light;');
    shader.fragmentShader = 'uniform sampler2D mossMap; varying float vCover, vLight;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
        vec3 bark = texture2D(map, vMapUv).rgb;
        vec3 moss = texture2D(mossMap, vMapUv * vec2(2., 7.)).rgb;
        float cover = smoothstep(.18, .78, vCover + (moss.g - .15) * .6);
        diffuseColor.rgb *= mix(bark, moss, cover) * vLight;
      `);
  };
  const crown = new THREE.MeshBasicMaterial({map: leaves, side: THREE.DoubleSide, alphaTest: .2});
  const forms = ['zigzag', 'leaning', 'reclining'].map(habit =>
    ['wood', 'crown'].map(part => model.scene.getObjectByName(habit + '_' + part).geometry));
  const imported = new Set();
  model.scene.traverse(mesh => { if (mesh.material) imported.add(mesh.material); });
  for (const material of imported) material.dispose();
  return {forms, wood, crown, textures};
}
