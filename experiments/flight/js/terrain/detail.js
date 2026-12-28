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
  const { nx, cell } = world.meta;
  const parts = new Map();
  let stride = Infinity;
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
  function prepare(id) {
    const gx = id % nx, gy = Math.floor(id/nx);
    const part = parts.get((gy-gy%stride)*nx + gx-gx%stride);
    if (!part) return;
    const west=gx*cell-(world.width/2-(world.centerX??0)), north=world.depth/2-(gy+1)*cell;
    let nearby=false;
    for (let u=0; u<=cell && !nearby; u+=8) for (let v=0; v<=cell; v+=8) {
      if (field.nearby(west+u,north+v)) { nearby=true; break; }
    }
    if (!nearby) return;
    const range = ranges(part).get(id);
    if (!range) return;
    const [start,end] = range;
    const data = refineCell(part.geometry, start, end, field);
    if (!data) return;
    return {part,start,end,data};
  }
  function open(id,{part,start,end,data}) {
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
  return terrainWindow(world,field,prepare,open);
}

// Fit the next trail or bank before it enters the moving detail window.
// The forecast owns CPU data only. The current 7×7 cells alone can replace
// source triangles, receive shadows or register with a changing lake level.
export function terrainWindow(world,field,prepare,open) {
  const {nx,ny,cell}=world.meta, west=world.width/2-(world.centerX??0);
  const visible=new Map(), ready=new Map();
  let lastX,lastY,layers,planX,planY,queue=[],cursor=0;
  function windowAt(x,y,visit){
    for(let j=Math.max(0,y-3); j<=Math.min(ny-2,y+3); j++){
      for(let i=Math.max(0,x-3); i<=Math.min(nx-2,x+3); i++)visit(j*nx+i,i,j);
    }
  }
  return (camera,travel) => {
    const {x,y,z}=camera.position;
    const high=y-world.sampleBase(x,z)>180;
    const gx=high?null:Math.floor((x+west)/cell), gy=high?null:Math.floor((world.depth/2-z)/cell);
    if(layers!==field.layers){
      for(const close of visible.values())close?.();
      visible.clear();ready.clear();
      layers=field.layers;lastX=undefined;
    }
    if(gx!==lastX || gy!==lastY){
      lastX=gx;lastY=gy;planX=undefined;
      for(const [id,close] of visible){
        if(!high && Math.abs(id%nx-gx)<=3 && Math.abs(Math.floor(id/nx)-gy)<=3)continue;
        close?.();visible.delete(id);
      }
      if(high){ready.clear();queue.length=0;return;}
      // Never wait for the forecast after a turn, fast descent or map trip.
      windowAt(gx,gy,id=>{
        if(visible.has(id))return;
        const patch=ready.has(id)?ready.get(id):prepare(id);
        visible.set(id,patch && open(id,patch));
        ready.delete(id);
      });
    }
    if(high || !travel || travel.speed<1)return;
    // A short look ahead, capped at two cells even at full boost. Rank the
    // entering corners by distance along the actual track, including strafes.
    const dt=Math.min(.55,2*cell/travel.speed);
    const px=Math.floor((x+west+dt*travel.vx)/cell);
    const py=Math.floor((world.depth/2-z-dt*travel.vz)/cell);
    if(px!==planX || py!==planY){
      planX=px;planY=py;
      queue.length=cursor=0;
      for(const id of ready.keys()){
        if(Math.abs(id%nx-px)>3 || Math.abs(Math.floor(id/nx)-py)>3)ready.delete(id);
      }
      windowAt(px,py,(id,i,j)=>{
        if(visible.has(id) || ready.has(id))return;
        const dx=(i+.5)*cell-west-x,dz=world.depth/2-(j+.5)*cell-z;
        queue.push({id,d2:dx*dx+dz*dz});
      });
      queue.sort((a,b)=>a.d2-b.d2);
    }
    // Up to four empty cells, at most one expensive subdivision per tick.
    for(let i=0;i<4 && cursor<queue.length;i++){
      const id=queue[cursor++].id, patch=prepare(id);
      ready.set(id,patch);
      if(patch)break;
    }
  };
}
