import * as T from '../vendor/three.module.js';
import { freezeStatic, shareGeometry } from './alpine-light.js';

// Keep the simulation's stable slot numbers (chopping, regrowth and digging
// all address them). Render a compact prefix of a separate instance buffer.
// Instances in these batches are rooted in world space, under identity parents.
export function createViewBatches() {
  const batches = [];
  const frustum = new T.Frustum(), matrix = new T.Matrix4();
  const eye = new T.Vector3(Infinity, Infinity, Infinity), orientation = new T.Quaternion();
  const projection=new T.Matrix4();

  function add(source, { end, start, focus, shape=source.geometry, material=source.material, name=source.name } = {}) {
    const kinds = source.geometry.attributes.plantKind;
    const capacity = source.instanceMatrix.count;
    const geometry = shareGeometry(shape);
    if (kinds) geometry.setAttribute('plantKind', new T.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(T.DynamicDrawUsage));
    const mesh = freezeStatic(new T.InstancedMesh(geometry, material, capacity));
    mesh.name = name;
    mesh.receiveShadow=source.receiveShadow;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const batch = {source, mesh, end, start, focus, lastFocus:new T.Vector3(Infinity,Infinity,Infinity)};
    if (focus) {
      mesh.customDepthMaterial = source.customDepthMaterial;
      // The nearby casters come first, including trees behind the player.
      mesh.onBeforeShadow = () => { mesh.count = batch.casters; };
      mesh.onAfterShadow = () => { mesh.count = batch.total; };
    }
    batches.push(batch);
    return mesh;
  }

  function upload(attr, count) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * attr.itemSize);
    attr.needsUpdate = true;
  }

  function fill(batch, near, far) {
    const {source, mesh, focus} = batch;
    const from = source.instanceMatrix.array, to = mesh.instanceMatrix.array;
    const colors = source.instanceColor?.array, kinds = source.geometry.attributes.plantKind?.array;
    if (colors && !mesh.instanceColor) mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(colors.length),3).setUsage(T.DynamicDrawUsage);
    const targetColors = mesh.instanceColor?.array, targetKinds = mesh.geometry.attributes.plantKind?.array;
    const planes = frustum.planes;
    // The root-to-tip bound includes lateral wind and the rotating trunk.
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const bounds = mesh.geometry.boundingSphere;
    const extent = bounds.radius + bounds.center.length() + .28;
    let count = 0;
    const shadows = focus && mesh.castShadow;
    batch.casters = 0;
    if (shadows) batch.lastFocus.copy(focus.value);
    for (let pass = shadows ? 0 : 1; pass <= 1; pass++) {
      for (let i=0; i<source.count; i++) {
        const k=i*16, x=from[k+12], y=from[k+13], z=from[k+14];
        if (shadows) {
          const caster = (x-focus.value.x)**2 + (z-focus.value.z)**2 <= 16**2;
          if (caster !== (pass===0)) continue;
        }
        if (pass===1) {
          const d = Math.sqrt((x-eye.x)**2 + (y-eye.y)**2 + (z-eye.z)**2);
          // Permit 0.65 m of travel and a 2° turn between refreshes.
          const radius = .7 + extent * Math.sqrt(Math.max(
            from[k]**2+from[k+1]**2+from[k+2]**2,
            from[k+4]**2+from[k+5]**2+from[k+6]**2,
            from[k+8]**2+from[k+9]**2+from[k+10]**2));
          if (d>far+radius || d<near-radius) continue;
          const padding = radius + d*.036;
          let visible = true;
          for (let j=0; j<6; j++) {
            const p=planes[j], n=p.normal;
            if (n.x*x+n.y*y+n.z*z+p.constant < -padding) { visible=false; break; }
          }
          if (!visible) continue;
        }
        for(let j=0;j<16;j++) to[count*16+j]=from[k+j];
        if (colors) for(let j=0;j<3;j++) targetColors[count*3+j]=colors[i*3+j];
        if (kinds) targetKinds[count]=kinds[i];
        count++;
      }
      if (pass===0) batch.casters = count;
    }
    mesh.count = batch.total = count;
    if (!count) return;
    upload(mesh.instanceMatrix,count);
    if (colors) upload(mesh.instanceColor,count);
    if (kinds) upload(mesh.geometry.attributes.plantKind,count);
  }

  function update(camera) {
    const moved = eye.distanceToSquared(camera.position)>.65**2 ||
      Math.abs(orientation.dot(camera.quaternion))<Math.cos(Math.PI/180) ||
      !projection.equals(camera.projectionMatrix);
    if (moved) {
      eye.copy(camera.position);
      orientation.copy(camera.quaternion);
      projection.copy(camera.projectionMatrix);
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    for (const batch of batches) {
      const {mesh,source,focus} = batch;
      const visible = source.visible && mesh.parent?.visible!==false && mesh.parent?.parent?.visible!==false;
      if (!visible) { mesh.visible=false; batch.dirty=true; continue; }
      const near=batch.start?.value??0, far=batch.end?.value??Infinity;
      if (moved || batch.dirty || batch.version!==source.instanceMatrix.version ||
          batch.colors!==source.instanceColor?.version || batch.kinds!==source.geometry.attributes.plantKind?.version ||
          batch.count!==source.count || batch.near!==near || batch.far!==far ||
          batch.cast!==mesh.castShadow || (focus && mesh.castShadow && batch.lastFocus.distanceToSquared(focus.value)>.6**2)) {
        fill(batch,near,far);
        batch.dirty=false;
        batch.version=source.instanceMatrix.version;
        batch.colors=source.instanceColor?.version;
        batch.kinds=source.geometry.attributes.plantKind?.version;
        batch.count=source.count;
        batch.near=near; batch.far=far; batch.cast=mesh.castShadow;
      }
      mesh.visible = mesh.count>0;
    }
  }
  return {add,update};
}

// Keep a single draw for a map-wide lake or trail surface. Only the index
// changes, and only when a whole tile enters or leaves the view. Each
// triangle belongs to one tile whose bounds include all three corners.
export function surfaceVisibility(geometry, range=Infinity) {
  const points=geometry.attributes.position, byTile=new Map();
  const indices=new T.BufferAttribute(new Uint32Array(points.count),1).setUsage(T.DynamicDrawUsage);
  const point=new T.Vector3();
  for(let i=0;i<points.count;i+=3){
    const x=Math.floor(points.getX(i)/800), z=Math.floor(points.getZ(i)/800);
    const key=x+z*65536;
    let tile=byTile.get(key);
    if(!tile){
      tile={box:new T.Box3(),corners:[],visible:null};
      byTile.set(key,tile);
    }
    tile.corners.push(i,i+1,i+2);
    for(let j=i;j<i+3;j++)tile.box.expandByPoint(point.fromBufferAttribute(points,j));
  }
  const tiles=[...byTile.values()];
  for(const tile of tiles)tile.corners=Uint32Array.from(tile.corners);
  geometry.setIndex(indices);
  geometry.setDrawRange(0,0);
  return function update(eye,inSight){
    let changed=false;
    for(const tile of tiles){
      const visible=(range===Infinity || tile.box.distanceToPoint(eye)<=range) && inSight(eye,tile.box);
      if(tile.visible!==visible)changed=true;
      tile.visible=visible;
    }
    if(!changed)return;
    let count=0;
    for(const tile of tiles){
      if(!tile.visible)continue;
      indices.array.set(tile.corners,count);
      count+=tile.corners.length;
    }
    geometry.setDrawRange(0,count);
    indices.clearUpdateRanges();
    if(count){
      indices.addUpdateRange(0,count);
      indices.needsUpdate=true;
    }
  };
}

// Lower bounds for *rendered* terrain. Minima include all the triangles of
// each 40 m cell, including the cut banks and the detailed summit patches.
// Empty cells and water cannot occlude anything.
export function createRidgeCuller({nx,ny,cell},water) {
  const width=nx-1, depth=ny-1;
  const floor=new Float32Array(width*depth).fill(Infinity);
  for(let z=0;z<depth;z++)for(let x=0;x<width;x++){
    const k=z*nx+x;
    if(water[k] || water[k+1] || water[k+nx] || water[k+nx+1])floor[z*width+x]=-Infinity;
  }
  function includeTerrain(geometry) {
    const index=geometry.index.array,p=geometry.attributes.position.array;
    for(let i=0;i<index.length;i+=3){
      const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3;
      const x=(p[a]+p[b]+p[c])/(3*cell)+width*.5;
      const z=depth*.5-(p[a+2]+p[b+2]+p[c+2])/(3*cell);
      if(x<0 || x>=width || z<0 || z>=depth)continue;
      const k=Math.floor(z)*width+Math.floor(x);
      floor[k]=Math.min(floor[k],p[a+1],p[b+1],p[c+1]);
    }
  }

  // Look for one continuous strip across the entire cone from the eye to
  // the box. A low saddle anywhere along that strip keeps the box visible.
  // The 18 m clearance also covers the walking mesh and small bank edits.
  function hidden(eye,box){
    const x=eye.x/cell+width*.5,z=depth*.5-eye.z/cell;
    if(x<0 || z<0 || x>=width || z>=depth)return false;
    const x0=(box.min.x-eye.x)/cell,x1=(box.max.x-eye.x)/cell;
    const z0=(eye.z-box.max.z)/cell,z1=(eye.z-box.min.z)/cell;
    const dx=Math.max(x0,-x1),dz=Math.max(z0,-z1);
    const near=Math.max(dx,dz);
    if(near<5)return false;
    const axis=dx>dz;
    const far=axis ? Math.max(-x0,x1) : Math.max(-z0,z1);
    const sign=(axis?x0:z0)>0 ? 1 : -1;
    const along=axis?x:z, across=axis?z:x;
    const lo=axis?z0:x0,hi=axis?z1:x1;
    const left=lo/(lo<0?near:far),right=hi/(hi>0?near:far);
    const slope=(box.max.y-eye.y)/(box.max.y>eye.y?near:far);
    const step=axis?width:1, span=axis?depth:width;
    for(let n=3;n<near-1;n=Math.ceil(n*1.32)){
      const row=Math.floor(along+sign*n);
      const distance=Math.abs(row+.5-along);
      const start=Math.floor(across+left*distance)-1, end=Math.floor(across+right*distance)+1;
      if(start<0 || end>=span || row<0 || row>=(axis?width:depth))continue;
      const top=eye.y+distance*slope+18;
      let k=row*(axis?1:width)+start*step;
      let j=start;
      for(;j<=end;j++,k+=step)if(!Number.isFinite(floor[k]) || floor[k]<=top)break;
      if(j>end)return true;
    }
    return false;
  }
  return {includeTerrain,hidden};
}
