import * as THREE from '../vendor/three.module.js';

const sharedAssets = new WeakMap();

// Each bird gets its own skeleton and morph weights. Geometry and materials are shared.
export function readModel(buffer) {
  const header = new DataView(buffer);
  if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2) {
    throw new Error('Expected a glTF 2.0 binary.');
  }
  const jsonLength = header.getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)));
  const binaryOffset = 28 + jsonLength;
  const arrayTypes = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const sizes = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 };

  function attribute(index) {
    const accessor = gltf.accessors[index];
    const view = gltf.bufferViews[accessor.bufferView];
    const size = sizes[accessor.type];
    const ArrayType = arrayTypes[accessor.componentType];
    const offset = binaryOffset + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const array = new ArrayType(buffer, offset, accessor.count * size);
    return new THREE.BufferAttribute(array, size, Boolean(accessor.normalized));
  }

  const bones = new Set(gltf.skins.flatMap(skin => skin.joints));
  const nodes = gltf.nodes.map((node, index) => {
    const object = bones.has(index) ? new THREE.Bone() : new THREE.Group();
    object.name = node.name;
    object.position.fromArray(node.translation ?? [0, 0, 0]);
    return object;
  });
  const root = new THREE.Group();
  for (const index of gltf.scenes[gltf.scene].nodes) root.add(nodes[index]);
  gltf.nodes.forEach((node, index) => {
    for (const child of node.children ?? []) nodes[index].add(nodes[child]);
  });
  root.updateMatrixWorld(true);

  const skeletons = gltf.skins.map(skin => {
    const matrices = attribute(skin.inverseBindMatrices).array;
    const inverses = skin.joints.map((_, index) => new THREE.Matrix4().fromArray(matrices, index * 16));
    return new THREE.Skeleton(skin.joints.map(index => nodes[index]), inverses);
  });
  const attributes = {
    POSITION: 'position', NORMAL: 'normal', COLOR_0: 'color',
    JOINTS_0: 'skinIndex', WEIGHTS_0: 'skinWeight',
  };
  let meshes = sharedAssets.get(buffer);
  if (!meshes) {
    const materials = gltf.materials.map(({ pbrMetallicRoughness }) => new THREE.MeshStandardMaterial({
      vertexColors: true,
      metalness: pbrMetallicRoughness.metallicFactor,
      roughness: pbrMetallicRoughness.roughnessFactor,
    }));
    meshes = gltf.meshes.map(mesh => mesh.primitives.map(primitive => {
      const geometry = new THREE.BufferGeometry();
      for (const [name, id] of Object.entries(primitive.attributes)) {
        geometry.setAttribute(attributes[name], attribute(id));
      }
      geometry.setIndex(attribute(primitive.indices));
      if (primitive.targets) {
        geometry.morphTargetsRelative = true;
        geometry.morphAttributes.position = primitive.targets.map(target => attribute(target.POSITION));
        geometry.morphAttributes.normal = primitive.targets.map(target => attribute(target.NORMAL));
      }
      return { geometry, material: materials[primitive.material], morph: Boolean(primitive.targets) };
    }));
    sharedAssets.set(buffer, meshes);
  }

  const morphMeshes = new Map();
  gltf.nodes.forEach((node, index) => {
    if (node.mesh === undefined) return;
    for (const { geometry, material, morph } of meshes[node.mesh]) {
      const mesh = node.skin === undefined ? new THREE.Mesh(geometry, material) : new THREE.SkinnedMesh(geometry, material);
      nodes[index].add(mesh);
      if (node.skin !== undefined) mesh.bind(skeletons[node.skin], new THREE.Matrix4());
      if (morph) {
        if (!morphMeshes.has(index)) morphMeshes.set(index, []);
        morphMeshes.get(index).push(mesh);
      }
      mesh.frustumCulled = false;
    }
  });

  const transformTracks = {
    translation: ['position', THREE.VectorKeyframeTrack],
    rotation: ['quaternion', THREE.QuaternionKeyframeTrack],
    scale: ['scale', THREE.VectorKeyframeTrack],
  };
  const clips = gltf.animations.map(animation => {
    const tracks = animation.channels.flatMap(({ sampler, target }) => {
      const { input, output } = animation.samplers[sampler];
      const times = attribute(input).array;
      const values = attribute(output).array;
      if (target.path === 'weights') {
        return morphMeshes.get(target.node).map(mesh => new THREE.NumberKeyframeTrack(
          mesh.uuid + '.morphTargetInfluences', times, values,
        ));
      }
      const [property, Track] = transformTracks[target.path];
      return [new Track(nodes[target.node].uuid + '.' + property, times, values)];
    });
    return new THREE.AnimationClip(animation.name, -1, tracks);
  });
  return { root, bird: nodes[gltf.nodes.findIndex(node => node.name === 'Bird')], clips };
}
