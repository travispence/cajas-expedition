import * as T from '../../vendor/three.module.js';
import { freezeStatic } from '../alpine-light.js';
import { refineCell } from './contact.js';
import { bankAtlas } from './ground.js';
import { bankTextures, blendGround } from './materials.js';

// The player owns one atlas. A comparison in Taller can reuse it because
// both views use the same horizontal outlines and drainage lines.
export function prepareTerrain(world, maxTextureSize, { levels, maps, shoreEdges } = {}) {
  const fit = world.groundFit;
  const { field } = fit;
  if (field?.incision) {
    const cut = new T.BufferAttribute(field.incision, 1);
    world.streamMesh.geometry.setAttribute('studyCut', cut);
    for (const mesh of world.streams.chunks.children) mesh.geometry.setAttribute('studyCut', cut);
  }
  if ((fit.lakes || fit.streams) && !maps) {
    const atlas = bankAtlas(world.meta, world.streams?.network?.lines ?? world.field?.drainage?.lines ?? [], maxTextureSize, 2, shoreEdges);
    maps = bankTextures(world, atlas);
  }
  blendGround(world, fit, maps);
  const update = field && localGround(world, field, levels);
  return { maps, update };
}

// Reuse the game's original indexed chunks outside a close, moving window.
// Replace complete 40 m cells while they are close. Only those small ranges
// are uploaded again on a cell crossing. Far triangles remain in their chunks.
function localGround(world, field, levels) {
  const { nx, ny, cell } = world.meta;
  const parts = new Map(), visible = new Map();
  let previous, layers = field.layers, stride = Infinity;
  for (const mesh of world.terrainGroup.children) {
    const match = /^Terrain (\d+),(\d+)$/.exec(mesh.name);
    if (!match) continue;
    const sx = +match[1], sy = +match[2];
    if (sx > 0) stride = Math.min(stride, sx);
    parts.set(sy*nx+sx, { geometry: mesh.geometry });
  }
  if (!Number.isFinite(stride)) throw Error('Cannot locate Cajas terrain chunks.');
  function ranges(part) {
    if (part.ranges) return part.ranges;
    const { index, attributes: { position: p } } = part.geometry;
    const cells = new Map();
    // Keep each cell in a contiguous index range, including clipped shore
    // triangles. Slivers on cell boundaries can round into the next cell.
    for (let i=0; i<index.count; i+=3) {
      const a=index.array[i], b=index.array[i+1], c=index.array[i+2];
      const x=(p.getX(a)+p.getX(b)+p.getX(c))/3, z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
      const id=Math.floor((world.depth/2-z)/cell)*nx+Math.floor((x+(world.width/2-(world.centerX??0)))/cell);
      if (!cells.has(id)) cells.set(id,[]);
      cells.get(id).push(a,b,c);
    }
    let offset = 0;
    for (const [id, faces] of cells) {
      index.array.set(faces, offset);
      cells.set(id, [offset, offset + faces.length]);
      offset += faces.length;
    }
    upload(index, 0, offset);
    return part.ranges = cells;
  }
  function upload(index, start, size) {
    index.addUpdateRange(start, size);
    index.needsUpdate = true;
  }
  function open(id) {
    const gx = id % nx, gy = Math.floor(id/nx);
    const part = parts.get((gy-gy%stride)*nx + gx-gx%stride);
    if (!part) return;
    const range = ranges(part).get(id);
    if (!range) return;
    const [start,end] = range;
    const data = refineCell(part.geometry, start, end, field);
    if (!data) return;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(data.positions,3));
    geometry.setAttribute('color', new T.BufferAttribute(data.colors,3));
    geometry.setAttribute('normal', new T.BufferAttribute(data.normals,3));
    geometry.setAttribute('streamBank', new T.BufferAttribute(data.bank,1));
    geometry.setAttribute('studyFit', new T.BufferAttribute(data.profile,4));
    geometry.setIndex(data.ids);
    const mesh = freezeStatic(new T.Mesh(geometry, world.terrainMaterial));
    mesh.receiveShadow = true;
    mesh.name = 'Terrain detail ' + id;
    const unbind = levels?.terrain(geometry);
    const { index } = part.geometry, saved = index.array.slice(start,end);
    index.array.fill(0,start,end);
    upload(index, start, saved.length);
    world.terrainGroup.add(mesh);
    return () => {
      unbind?.();
      world.terrainGroup.remove(mesh);
      geometry.dispose();
      index.array.set(saved, start);
      upload(index, start, saved.length);
    };
  }
  return camera => {
    if (layers !== field.layers) {
      for (const close of visible.values()) close?.();
      visible.clear();
      previous = undefined;
      layers = field.layers;
    }
    const { x,y,z } = camera.position;
    const gx = Math.floor((x + (world.width/2-(world.centerX??0)))/cell), gy = Math.floor((world.depth/2-z)/cell);
    const high = y - world.sampleBase(x,z) > 180;
    const key = high ? -1 : gy*nx + gx;
    if (key === previous) return;
    previous = key;
    const need = new Set();
    if (!high) for (let j=gy-3; j<=gy+3; j++) for (let i=gx-3; i<=gx+3; i++) {
      if (i<0 || i>=nx-1 || j<0 || j>=ny-1) continue;
      const id = j*nx+i;
      if (visible.has(id)) { need.add(id); continue; }
      const west=i*cell-(world.width/2-(world.centerX??0)), north=world.depth/2-(j+1)*cell;
      for (let u=0; u<=cell && !need.has(id); u+=8) for (let v=0; v<=cell; v+=8) {
        if (field.nearby(west+u,north+v)) { need.add(id); break; }
      }
    }
    for (const [id, close] of visible) if (!need.has(id)) { close?.(); visible.delete(id); }
    for (const id of need) if (!visible.has(id)) visible.set(id, open(id));
  };
}
