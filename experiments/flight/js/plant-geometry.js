import * as THREE from '../vendor/three.module.js';

// Workbench's static L-system export uses one indexed primitive, Y-up metres and
// normalized linear vertex colours. Keep that precision through the decoder.
export async function loadPlantGeometry(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Missing plant model: ' + url);
  return decodePlantGeometry(await response.arrayBuffer());
}

// The local workshop can also pass the exact bytes it just inspected.
export function decodePlantGeometry(data) {
  const header = new DataView(data);
  if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2) throw new Error('Invalid plant file');
  const length = header.getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, length)));
  function attribute(index) {
    const a = gltf.accessors[index], v = gltf.bufferViews[a.bufferView];
    const Type = {5126:Float32Array, 5125:Uint32Array, 5123:Uint16Array, 5121:Uint8Array}[a.componentType];
    const size = {VEC3:3,VEC4:4,SCALAR:1}[a.type];
    return new THREE.BufferAttribute(new Type(data, 28 + length + (v.byteOffset || 0) + (a.byteOffset || 0), a.count * size), size, !!a.normalized);
  }
  const p = gltf.meshes[0].primitives[0], geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', attribute(p.attributes.POSITION));
  geometry.setAttribute('color', attribute(p.attributes.COLOR_0));
  geometry.setIndex(attribute(p.indices));
  const surfacesAt=gltf.meshes[0].extras?.surfacesAt;
  if(surfacesAt)geometry.userData.surfacesAt=surfacesAt;
  const studySpans=gltf.meshes[0].extras?.studySpans;
  if(studySpans)geometry.userData.studySpans=studySpans;
  const woodRuns=gltf.meshes[0].extras?.woodRuns;
  if(woodRuns)geometry.userData.woodRuns=woodRuns;
  const puyaRuns=gltf.meshes[0].extras?.puyaRuns;
  if(puyaRuns)geometry.userData.puyaRuns=puyaRuns;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
