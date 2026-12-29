// Extend *rows*, keeping the original south-west datum and all historic
// world-space coordinates. The original bakes also serve the smaller studios.
import * as T from '../../vendor/three.module.js';
import { decodeShorelines } from '../shore-binary.js';
import { BED_DIVISIONS } from '../scenery.js';

export function loadValley() {
  async function read(file) {
    const response = await fetch(new URL('../../data/east/' + file, import.meta.url));
    if (!response.ok) throw new Error('Valley data missing: ' + file);
    return file.endsWith('.json') ? response.json() : response.arrayBuffer();
  }
  return Promise.all(['valley.json','cells.bin','shorelines.bin','lake-surface.bin'].map(read));
}

// Cell, node and streambed keys use three different row strides.
function widen(index, oldStride, stride) {
  return index + Math.floor(index / oldStride) * (stride - oldStride);
}

function mergeLakeData(meta, shores, lakeBuffer, valley, extra, extraBuffer) {
  const [old] = valley.original, {nx} = meta;
  const a = shores.surface, b = extra.surface;
  if (extra.grid.join() !== valley.grid.join() || a.size[0] !== b.size[0] ||
      a.directions !== b.directions || a.spacing !== b.spacing || b.origins.length !== valley.lakes.length)
    throw Error('Valley lake data does not match the water atlas.');
  const [width, height] = a.size;
  const oldPixels = width * height, morePixels = width * b.size[1], offset = oldPixels + morePixels;
  const ids = new Map(meta.lakes.map((l,i)=>[l.sourceId,i]));
  const indices = valley.lakes.map(lake => {
    // Two original basins straddle the old boundary. Keep their numbers
    // and replace their clipped triangles with the complete polygons.
    if (ids.has(lake.sourceId)) return ids.get(lake.sourceId);
    meta.lakes.push(lake);
    return meta.lakes.length-1;
  });
  const replace = new Set(indices);
  const pixels = new Uint8Array(offset + a.directions * meta.lakes.length);
  pixels.set(new Uint8Array(lakeBuffer,0,oldPixels));
  pixels.set(new Uint8Array(extraBuffer,0,morePixels),oldPixels);
  pixels.set(new Uint8Array(lakeBuffer,oldPixels),offset);
  indices.forEach((index,local)=>{
    const [x,y,u,v] = b.origins[local];
    a.origins[index] = [x,y,u,v+height];
    shores.levels[index] = extra.levels[local];
    pixels.set(new Uint8Array(extraBuffer, morePixels+local*a.directions, a.directions), offset+index*a.directions);
  });
  a.size[1] += b.size[1];
  // A bank crossing the seam has shared ground nodes. Apply each
  // correction once, using the bake that sees the whole basin.
  const updatedNodes = new Set(extra.nodes.map(([i])=>i));
  for (const node of shores.nodes) node[0] = widen(node[0],old,nx);
  shores.nodes = shores.nodes.filter(([i])=>!updatedNodes.has(i)).concat(extra.nodes);
  shores.roundedEdges = shores.roundedEdges.filter(([i])=>!replace.has(i));
  for (const [i,edge] of extra.roundedEdges) shores.roundedEdges.push([indices[i],edge]);
  shores.triangulatedPatches = shores.triangulatedPatches.filter(p=>!p.waterLakes.some(i=>replace.has(i)));
  for (const p of shores.triangulatedPatches) p.key = widen(p.key,2*(old-1),2*(nx-1));
  for (const p of extra.triangulatedPatches) {
    p.waterLakes = p.waterLakes.map(i=>indices[i]);
    shores.triangulatedPatches.push(p);
  }
  shores.grid = valley.grid;
  return pixels.buffer;
}

function extendPaths(trails,{grid,original,ways}) {
  if (trails.grid.join() !== original.join()) throw Error('Valley trails need the original Cajas grid.');
  trails.grid = grid;
  const ruta = trails.etapa.find(r=>r.number===7);
  const section = ways[32888172], end = ruta.lines[0].at(-1);
  if (Math.hypot(section[0][0]-end[0],section[0][1]-end[1])>.1) throw Error('Ruta 7 does not meet the valley.');
  ruta.lines[0].push(...section.slice(1));
  ruta.clipped = false;
  const way = trails.osm.find(r=>r.id==='way-32888172');
  way.lines[0].unshift(...section.slice(1).reverse());
  const south = [...ways[390506342], ...ways[390517064].slice(1)];
  const north = [...ways[50443340], ...ways[944107533].slice(1), ...ways[944107532].slice(1)];
  trails.network.push({ surface:'dirt', width:1.55, lines:[section,south,north,ways[47650315]] });
  trails.osm.push({
    id:'llaviucu-loop', name:'Llaviucu · Lakeside paths', kind:'way', surface:'dirt', width:1.55,
    osmWayIds:[390506342,390517064,50443340,944107533,944107532], lines:[south,north],
    approach:ways[47650315],
    sourceUrl:'https://www.openstreetmap.org/way/50443340',
    note:'Mapped paths from the end of Ruta 7 around Laguna Llaviucu. Follow the south bank for a close view of the water.',
  });
}

// Called once on the player's fresh data, before any basins, meshes or
// spatial indexes are built. No world-space shifts or second scene.
export function extendTerrain({meta,buffer,shoreData,lakeBuffer,landCover,field,trails}, [valley,cells,shoreBytes,surface]) {
  const {nx:old,ny,cell,bounds} = meta, [nx] = valley.grid;
  const add = nx-old, count = add*ny;
  if (valley.original.join() !== [old,ny,cell,...bounds].join() ||
      shoreData.grid.join() !== valley.original.join() || valley.grid[1]!==ny || valley.grid[2]!==cell ||
      valley.grid[3]!==bounds[0] || valley.grid[4]!==bounds[1] ||
      cells.byteLength!==count*6+2*valley.horizon.length*(Math.ceil((ny-1)/2)+1) || buffer.byteLength!==old*ny*2 || add<=0)
    throw Error('The eastern strip does not fit this terrain.');
  function rows(base,tail) {
    const result = new base.constructor(nx*ny);
    for (let y=0;y<ny;y++) {
      result.set(base.subarray(y*old,(y+1)*old),y*nx);
      result.set(tail.subarray(y*add,(y+1)*add),y*nx+old);
    }
    return result;
  }
  meta.originX = (old-1)/2;
  meta.nx = nx;
  meta.bounds = valley.grid.slice(3);
  if (landCover) {
    landCover.classes = rows(landCover.classes,new Uint8Array(cells,2*count,count));
    landCover.woodland = rows(landCover.woodland,new Uint8Array(cells,3*count,count));
  }
  if (field) {
    field.grid = valley.grid.slice(0,5);
    field.zones = rows(field.zones,new Uint8Array(cells,4*count,count));
    field.geology = valley.geology;
    const drainage = field.drainage;
    for (const list of [drainage.bedCuts,drainage.contourOffsets])
      for (const entry of list) entry[0] = widen(entry[0], (old-1)*BED_DIVISIONS+1, (nx-1)*BED_DIVISIONS+1);
    const reach = field.rivers.findIndex(r=>r.name==='Río Llaviucu' && r.line.at(-1)[0]===meta.originX*cell);
    if (reach<0) throw Error('Missing Río Llaviucu inlet.');
    drainage.lines[reach].push(...valley.river);
  }
  if (trails) extendPaths(trails,valley);
  return {
    lowland:rows(new Uint8Array(old*ny),new Uint8Array(cells,5*count,count)),
    horizon:{ offsets:valley.horizon, heights:new Uint16Array(cells,6*count) },
    buffer:rows(new Uint16Array(buffer),new Uint16Array(cells,0,count)).buffer,
    lakeBuffer:mergeLakeData(meta,shoreData,lakeBuffer,valley,decodeShorelines(shoreBytes),surface),
  };
}


// A light, non-interactive continuation keeps the downstream ridges on the
// horizon. The first edge uses every real boundary vertex, then drops to
// 80 m north–south spacing. Walking, collision and the atlas stop at nx-1.
export function valleySkyline(meta,{offsets,heights},gridToWorld,base,colors,material) {
  const {nx,ny,cell,originX} = meta;
  const edge = (nx-1-originX)*cell, stride = offsets.length;
  const positions = [], tint = [], indices = [];
  const low = new T.Color(0x52614b), high = new T.Color(0x98906a), colour = new T.Color();
  for (let y=0;y<ny;y++) {
    const p=gridToWorld(nx-1,y), i=(y*nx+nx-1)*3;
    positions.push(p.x,p.y,p.z);
    tint.push(colors[i],colors[i+1],colors[i+2]);
  }
  for (let row=0;row<heights.length/stride;row++) {
    const y=Math.min(row*2,ny-1), k=ny+row*stride;
    const z=((ny-1)/2-y)*cell;
    for (let j=0;j<stride;j++) {
      const h=heights[row*stride+j], x=offsets[j];
      positions.push(edge+x,h-base,z);
      colour.copy(low).lerp(high,T.MathUtils.smoothstep(h,3150,4010));
      const variation=1+.044*Math.sin(x*.009+z*.013)+.05*Math.cos(x*.017-z*.026);
      tint.push(colour.r*variation,colour.g*variation,colour.b*variation);
      if (row && j) {
        const i=k+j;
        indices.push(i-stride-1,i-stride,i-1, i-stride,i,i-1);
      }
    }
    if (row) {
      const last=2*(row-1);
      indices.push(last,k-stride,last+1);
      if (y>last+1) indices.push(last+1,k,y);
      indices.push(k-stride,k,last+1);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(tint,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Ridges east of Llaviucu';
  return mesh;
}
