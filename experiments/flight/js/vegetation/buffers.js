import * as T from '../../vendor/three.module.js';

// Write the same Y-axis rotation and horizontal scale as Matrix4.compose
// directly into a grass slot. Set every element so even a previously
// trampled or leaning plant returns upright when a page is reused.
export function uprightRoot(data,slot,x,y,z,turn,width,height,orientation){
  const k=slot*16;
  const s=orientation?.sinHalf??Math.sin(.5*turn),c=orientation?.cosHalf??Math.cos(.5*turn);
  const side=(1-2*s*s)*width,forward=2*c*s*width;
  data[k]=side;data[k+1]=0;data[k+2]=-forward;data[k+3]=0;
  data[k+4]=0;data[k+5]=height;data[k+6]=0;data[k+7]=0;
  data[k+8]=forward;data[k+9]=0;data[k+10]=side;data[k+11]=0;
  data[k+12]=x;data[k+13]=y;data[k+14]=z;data[k+15]=1;
}

// Only virtual sources may grow in place. The simulation keeps these
// attributes and their versions. A separate view owns the GL allocations.
export function plantBuffer(shape, material, limit, reserve = limit) {
  const n = Math.min(limit, Math.max(64, Math.ceil(reserve / 128) * 128));
  const source = new T.InstancedMesh(shape, material, n);
  source.count = 0;
  source.userData.plantLimit = limit;
  source.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return source;
}

// Grow at most logarithmically and retain the high-water mark across
// streaming and preset changes. The caller commits the scatter once.
export function moreSlots(source) {
  const matrix = source.instanceMatrix;
  const limit = source.userData.plantLimit;
  if (!limit || matrix.count >= limit) return false;
  const size = Math.min(limit, Math.ceil((matrix.count * 1.6) / 128) * 128);
  const offset = matrix.count * 16;
  function extend(attr) {
    const next = new attr.array.constructor(size * attr.itemSize);
    next.set(attr.array);
    attr.array = next;
    attr.count = size;
  }
  extend(matrix);
  for (let i = offset + 15; i < size * 16; i += 16) matrix.array[i] = 1;
  if (source.instanceColor) extend(source.instanceColor);
  return true;
}

const dynamic = (size, n) =>
  new T.InstancedBufferAttribute(new Float32Array(size * n), n).setUsage(T.DynamicDrawUsage);

// Three.js cannot resize uploaded attributes. Retire the previous display
// allocation before reusing this object with new attributes. No scene or
// material is recreated. The next fill writes even unchanged slots.
export function enlargeView(batch) {
  const { source, mesh } = batch;
  const size = source.instanceMatrix.count;
  const geometry = mesh.geometry;
  if (mesh.isInstancedMesh) {
    // Artwork. Only the matrix belongs to the view, the quad is shared.
    mesh.dispose();
    mesh.instanceMatrix = dynamic(size, 16);
    mesh.instanceColor = null;
  } else {
    // Compact ground layers have their own geometry and use the source's
    // unchanging blades, which are never bound to a second rendered mesh.
    geometry.dispose();
    geometry.setAttribute('stemRoot', dynamic(size, 4));
    geometry.setAttribute('stemAxis', dynamic(size, 2));
    geometry.deleteAttribute('instanceColor');
  }
  batch.slots = new Uint32Array(size);
  batch.radii = null;
  if (batch.edge) batch.edge = new Uint8Array(size);
  batch.version = -1;
  batch.high = 0;
}
