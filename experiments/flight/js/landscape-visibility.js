import {enlargeView} from './vegetation/buffers.js';
import {rootRank} from './vegetation/quality.js';
import * as T from '../vendor/three.module.js';
import { freezeStatic, shareGeometry } from './alpine-light.js';

// A six-metre crown covers about two pixels at three focal lengths. Keep
// every tree inside that distance and until the near/far crossover finishes.
// Each tile is already sorted by a seed, so declining projected area can
// select a stable prefix. A longer lens restores the original slots.
export function crownRange(forestEnd,projection,height){
  return Math.max(forestEnd,1.5*height*projection);
}
export function crownLimits(count){
  return Float32Array.from({length:count},(_,i)=>1.28*Math.sqrt(count/(i+.5)));
}
export function crownCount(limits,active,nearest,range){
  if(!active || nearest<=range)return active;
  // Include a metre of outward rounding for shader arithmetic. Only drop
  // a slot once its whole card has contracted to zero in the vertex shader.
  const ratio=(nearest-1)/range;
  let lo=0,hi=active;
  while(lo<hi){
    const i=(lo+hi)>>>1;
    if(limits[i]>=ratio)lo=i+1;
    else hi=i;
  }
  return lo;
}

// The five instanced rock shapes occupy the same shelves. Test each
// occupied patch against the terrain only once per eye, and only after
// the inexpensive distance and frustum tests have accepted a member.
// All transforms must be static. The box includes the tapered rock's
// endpoint as well as motion before the next visibility refresh.
export function ledgeVisibility(hidden,travel){
  const cells=new Map(),matrix=new T.Matrix4(),bounds=new T.Box3();
  return source=>{
    const g=source.geometry;
    if(!g.boundingBox)g.computeBoundingBox();
    const footprint=g.boundingBox.clone().expandByPoint(new T.Vector3(0,-1.2,0));
    const patches=new Array(source.count);
    for(let i=0;i<source.count;i++){
      source.getMatrixAt(i,matrix);
      const x=Math.floor(matrix.elements[12]/128),z=Math.floor(matrix.elements[14]/128);
      const key=x+','+z;
      let patch=cells.get(key);
      if(!patch){
        patch={bounds:new T.Box3(),eye:new T.Vector3(Infinity,Infinity,Infinity)};
        cells.set(key,patch);
      }
      patch.bounds.union(bounds.copy(footprint).applyMatrix4(matrix).expandByScalar(travel));
      patches[i]=patch;
    }
    return (i,eye)=>{
      const patch=patches[i];
      if(!patch.eye.equals(eye)){
        patch.eye.copy(eye);
        patch.visible=!hidden(eye,patch.bounds);
      }
      return patch.visible;
    };
  };
}

// Upright plants only need the origin, height and two horizontal basis
// terms. Keep all six floats lossless, including the scale of a recovering
// blade. Trees, rocks and plants with tilted axes keep normal Three matrices.
const uprightMaterials=new WeakSet();
function uprightBatch(shape,material,capacity,tint){
  const geometry=new T.InstancedBufferGeometry();
  for(const [key,a] of Object.entries(shape.attributes))geometry.setAttribute(key,a);
  if(shape.index)geometry.setIndex(shape.index);
  geometry.instanceCount=0;
  const attr=n=>new T.InstancedBufferAttribute(new Float32Array(n*capacity),n).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('stemRoot',attr(4));
  geometry.setAttribute('stemAxis',attr(2));
  if(!uprightMaterials.has(material)){
    uprightMaterials.add(material);
    const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'-upright-'+Boolean(tint);
    material.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer);
      shader.vertexShader=`
        #define USE_INSTANCING
        attribute vec4 stemRoot;
        attribute vec2 stemAxis;
        ${tint?'#define USE_INSTANCING_COLOR\nattribute vec3 instanceColor;':''}
        mat4 instanceMatrix;
      `+shader.vertexShader.replace(/void\s+main\s*\(\s*\)\s*\{/,`
        void main(){
          instanceMatrix=mat4(
            vec4(stemAxis.x,0.,stemAxis.y,0.),
            vec4(0.,stemRoot.w,0.,0.),
            vec4(-stemAxis.y,0.,stemAxis.x,0.),
            vec4(stemRoot.xyz,1.));
      `);
    };
  }
  return new T.Mesh(geometry,material);
}

// A conservative upper bound on the world-anchored fade in world.js and
// vegetation/blades.js. Cache one byte per source root. This skips vertices
// that the shader would otherwise project off screen after their last pixel.
// Match the shader's float products, retain the full range at the wrap seam,
// and round outwards to include drift in the dot product and sine terms.
function lastPixel(x,z,card){
  const u=Math.fround(x*Math.fround(.371)),v=Math.fround(z*Math.fround(.163));
  const n=(u-Math.floor(u))*31.85+(v-Math.floor(v))*19.74;
  const site=n-Math.floor(n);
  if(site<.005 || site>.995)return 255;
  const band=card ? .5+.28*Math.sin(.069*x+.083*z)+.22*Math.sin(-.211*x+.137*z):0;
  const edge=card ? .67+.33*(.64*site+.36*band):.78+.22*site;
  return Math.min(255,Math.ceil(255*edge)+1);
}

// Keep the simulation's stable slot numbers (chopping, regrowth and digging
// all address them). Render a compact prefix of a separate instance buffer.
// Instances in these batches are rooted in world space, under identity parents.
export function createViewBatches(quality) {
  const batches = [];
  const frustum = new T.Frustum(), matrix = new T.Matrix4();
  const eye = new T.Vector3(Infinity, Infinity, Infinity), orientation = new T.Quaternion();
  const projection=new T.Matrix4();
  const angularMargin=Math.PI/90;
  const rotationLimit=Math.cos(angularMargin/2);

  function add(source, { end, start, focus, layer, mixed=false, upright=false, fade=false, attribute, travel=.65, optical=false, visibleFrom, shape=source.geometry, material=source.material, name=source.name } = {}) {
    const kinds = source.geometry.attributes.plantKind;
    const capacity = source.instanceMatrix.count;
    let geometry = shareGeometry(shape);
    const extra=attribute && source.geometry.attributes[attribute];
    if(extra){
      const values=new extra.array.constructor(extra.array.length);
      geometry.setAttribute(attribute,new T.InstancedBufferAttribute(values,extra.itemSize,extra.normalized).setUsage(T.DynamicDrawUsage));
    }
    if (kinds) geometry.setAttribute('plantKind', new T.InstancedBufferAttribute(new Uint8Array(capacity), 1).setUsage(T.DynamicDrawUsage));
    const mesh=freezeStatic(upright ? uprightBatch(geometry,material,capacity,upright==='tinted') :
      new T.InstancedMesh(geometry,material,capacity));
    geometry=mesh.geometry;
    mesh.name = name;
    if(layer)mesh.userData.vegetationLayer=layer;
    mesh.receiveShadow=source.receiveShadow;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.instanceMatrix?.setUsage(T.DynamicDrawUsage);
    const batch = {source, mesh, end, start, focus, travel, optical, visibleFrom, layer,mixed,extra,target:geometry.attributes[attribute],
      eye:new T.Vector3(Infinity,Infinity,Infinity), orientation:new T.Quaternion(),
      edge:fade ? new Uint8Array(capacity) : null,
      slots:new Uint32Array(capacity), blocks:[], skipped:0, lastFocus:new T.Vector3(Infinity,Infinity,Infinity)};
    if (focus) {
      mesh.customDepthMaterial = source.customDepthMaterial;
      // The nearby casters come first, including trees behind the player.
      const shadowCount=shape.userData.shadowCount;
      mesh.onBeforeShadow = () => {
        mesh.count=batch.casters;
        if(shadowCount){
          batch.range=geometry.drawRange.count;
          geometry.drawRange.count=Math.min(batch.range,shadowCount);
        }
      };
      mesh.onAfterShadow = () => {
        mesh.count=batch.total;
        if(shadowCount)geometry.drawRange.count=batch.range;
      };
    }
    batches.push(batch);
    return mesh;
  }

  // Adjacent slots come from adjacent terrain cells. Reject a run of 32
  // roots at once before testing the individual bounds along the edge.
  const stride=32;
  // Draw the nearest runs first, so a trunk or tussock in front hides the
  // leaves behind it before they are shaded. Rings widen with distance: a
  // step along the trail then moves few runs, and most slots stay uploaded.
  let runs=new Uint32Array(256);
  function nearestRuns(blocks,seen){
    if(blocks.length>runs.length)runs=new Uint32Array(blocks.length*2);
    let n=0;
    for(let i=0;i<blocks.length;i++){
      const b=blocks[i];
      if(!seen(b))continue;
      const gap=Math.sqrt((b.x-eye.x)**2+(b.y-eye.y)**2+(b.z-eye.z)**2)-b.radius;
      runs[n++]=Math.min(2047,Math.floor(2*Math.sqrt(Math.max(0,gap))))*2**21+i;
    }
    return runs.subarray(0,n).sort();
  }
  function index(batch,edit) {
    const {source,mesh,blocks,edge}=batch;
    const card=Boolean(source.geometry.attributes.plantKind);
    if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere();
    const sphere=mesh.geometry.boundingSphere;
    const extent=sphere.radius+sphere.center.length()+.28;
    const a=source.instanceMatrix.array;
    const radii=batch.radii??=new Float32Array(source.instanceMatrix.count);
    // A bite or regrowth changes only scale and orientation. Update
    // the affected blocks and leave position-dependent fades untouched.
    let n=edit?Math.floor(edit.first/(16*stride)):0;
    const limit=edit?Math.min(source.count,Math.ceil(edit.limit/16)):source.count;
    for(let first=n*stride;first<limit;first+=stride){
      const end=Math.min(source.count,first+stride);
      let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
      for(let i=first;i<end;i++){
        const k=16*i,x=a[k+12],y=a[k+13],z=a[k+14];
        const radius=extent*Math.sqrt(Math.max(
          a[k]**2+a[k+1]**2+a[k+2]**2,a[k+4]**2+a[k+5]**2+a[k+6]**2,a[k+8]**2+a[k+9]**2+a[k+10]**2));
        radii[i]=radius;
        if(edge&&!edit)edge[i]=lastPixel(x,z,card);
        minX=Math.min(minX,x-radius);minY=Math.min(minY,y-radius);minZ=Math.min(minZ,z-radius);
        maxX=Math.max(maxX,x+radius);maxY=Math.max(maxY,y+radius);maxZ=Math.max(maxZ,z+radius);
      }
      const b=blocks[n++]??={};
      b.x=(minX+maxX)*.5;b.y=(minY+maxY)*.5;b.z=(minZ+maxZ)*.5;
      b.radius=Math.sqrt((maxX-minX)**2+(maxY-minY)**2+(maxZ-minZ)**2)*.5;
    }
    if(!edit)blocks.length=n;
  }

  function upload(attr,first,end) {
    let offset=first*attr.itemSize,limit=end*attr.itemSize;
    for(const r of attr.updateRanges){
      offset=Math.min(offset,r.start);
      limit=Math.max(limit,r.start+r.count);
    }
    attr.clearUpdateRanges();
    attr.addUpdateRange(offset,limit-offset);
    attr.needsUpdate=true;
  }

  function fill(batch, near, far, paddingTravel, turnPad) {
    if(batch.source.userData.plantLimit && batch.source.count>batch.slots.length)enlargeView(batch);
    const {source,mesh,focus,slots,blocks,extra,target}=batch;
    const selection=batch.mixed&&quality?.filterGround?quality.ground:null;
    const share=quality?.share?.[batch.layer]??1;
    const from=source.instanceMatrix.array;
    const {stemRoot,stemAxis}=mesh.geometry.attributes;
    const to=mesh.instanceMatrix?.array??stemRoot.array,axis=stemAxis?.array;
    const colors=source.instanceColor?.array,kinds=source.geometry.attributes.plantKind?.array;
    let tint=stemRoot?mesh.geometry.attributes.instanceColor:mesh.instanceColor;
    if(colors&&!tint){
      tint=new T.InstancedBufferAttribute(new colors.constructor(colors.length),3,source.instanceColor.normalized).setUsage(T.DynamicDrawUsage);
      if(stemRoot)mesh.geometry.setAttribute('instanceColor',tint);
      else mesh.instanceColor=tint;
    }
    const targetColors=tint?.array,targetKinds=mesh.geometry.attributes.plantKind?.array;
    const repositioned=batch.count!==source.count || batch.version!==source.instanceMatrix.version;
    // A cut changes the scale of a few roots, not the order of a whole
    // landscape. Preserve the untouched prefix and suffix in GPU storage.
    const edit=source.userData.plantEdit;
    const local=edit?.from===batch.version && edit?.to===source.instanceMatrix.version && batch.count===source.count;
    const changed=(repositioned && !local) || batch.kinds!==source.geometry.attributes.plantKind?.version ||
      batch.colors!==source.instanceColor?.version || batch.extraVersion!==extra?.version;
    if(repositioned)index(batch,local ? edit : null);
    batch.skipped=0;
    batch.eye.copy(eye);
    batch.orientation.copy(orientation);
    const planes=frustum.planes, r=batch.radii,edge=batch.edge;
    const scale=far/255;
    // Include travel before the next refresh and two degrees of rotation.
    const slack=paddingTravel+.05;
    function intersects(x,y,z,radius,limit){
      const d2=(x-eye.x)**2+(y-eye.y)**2+(z-eye.z)**2;
      if(d2>(limit+slack)**2)return false;
      const d=Math.sqrt(d2);
      if(d<near-radius-slack)return false;
      const padding=radius+slack+d*turnPad;
      for(let j=0;j<6;j++){
        const p=planes[j],a=p.normal;
        if(a.x*x+a.y*y+a.z*z+p.constant < -padding)return false;
      }
      return true;
    }
    let count=0,first=Infinity,last=0;
    const shadows = focus && mesh.castShadow;
    batch.casters = 0;
    if (shadows) batch.lastFocus.copy(focus.value);
    const pick=(i,close)=>{
      const k=i*16,x=from[k+12],y=from[k+13],z=from[k+14];
      if(shadows && ((x-focus.value.x)**2+(z-focus.value.z)**2<=16**2)!==close)return;
      if(!close&&!intersects(x,y,z,r[i],edge?edge[i]*scale:far+r[i]))return;
      if(batch.visibleFrom && !batch.visibleFrom(i,eye))return;
      if(selection || share<1){
        // A shore tile has both a habitat switch and individual species.
        // Intersect the two masks using the same rank at every distance.
        const probability=selection?Math.min(share,selection[kinds[i]]):share;
        if(probability<=0 || (probability<1 && rootRank(x,z)>=probability))return;
      }
      if(changed || slots[count]!==i+1 || (local && k>=edit.first && k<edit.limit)){
        first=Math.min(first,count);
        last=count+1;
        slots[count]=i+1;
        if(stemRoot){
          const r=count*4;
          to[r]=x;to[r+1]=y;to[r+2]=z;to[r+3]=from[k+5];
          axis[count*2]=from[k];axis[count*2+1]=from[k+2];
        }else for(let j=0;j<16;j++)to[count*16+j]=from[k+j];
        if(colors)for(let j=0;j<3;j++)targetColors[count*3+j]=colors[i*3+j];
        if(kinds)targetKinds[count]=kinds[i];
        if(extra){
          const n=extra.itemSize;
          for(let j=0;j<n;j++)target.array[count*n+j]=extra.array[i*n+j];
        }
      }
      count++;
    };
    if(shadows){
      for(let i=0;i<source.count;i++)pick(i,true);
      batch.casters=count;
    }
    const few=source.count<128;
    batch.skipped=source.count;
    for(const run of nearestRuns(blocks,b=>few || intersects(b.x,b.y,b.z,b.radius,far+b.radius))){
      const start=(run%2**21)*stride,end=Math.min(source.count,start+stride);
      batch.skipped-=end-start;
      for(let i=start;i<end;i++)pick(i,false);
    }
    mesh.count = batch.total = count;
    if(stemRoot)mesh.geometry.instanceCount=count;
    // Invalidate the dormant suffix too on a new source revision.
    if((changed || local) && batch.high>count)slots.fill(0,count,batch.high);
    batch.high=(changed || local)?count:Math.max(batch.high??0,count);
    if(!last)return;
    upload(stemRoot??mesh.instanceMatrix,first,last);
    if(stemAxis)upload(stemAxis,first,last);
    if(colors)upload(tint,first,last);
    if(kinds)upload(mesh.geometry.attributes.plantKind,first,last);
    if(extra)upload(target,first,last);
  }

  function update(camera) {
    // The chase lens breathes with airspeed. Spend the same two degrees
    // of frustum padding on lens movement AND rotation since each batch
    // was filled. Always invalidate on offsets, clip changes or a new lens.
    const m=camera.projectionMatrix.elements;
    if(camera.isPerspectiveCamera && m[8]===0 && m[9]===0){
      projection.elements[0]=m[0];projection.elements[5]=m[5];
    }
    const projectionChanged=!projection.equals(camera.projectionMatrix);
    const angleX=Math.atan2(1,m[0]),angleY=Math.atan2(1,m[5]);
    eye.copy(camera.position);
    orientation.copy(camera.quaternion);
    projection.copy(camera.projectionMatrix);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for (const batch of batches) {
      const {mesh,source,focus} = batch;
      const included=!batch.layer || quality?.share?.[batch.layer]!==0;
      const visible = included && source.visible && mesh.parent?.visible!==false && mesh.parent?.parent?.visible!==false;
      const near=batch.start?.value??0, far=batch.end?.value??Infinity;
      if (!visible || far<=0) { mesh.visible=false; batch.dirty=true; continue; }
      const lens=Math.max(Math.abs(batch.angleX-angleX),Math.abs(batch.angleY-angleY));
      // At long focal lengths a six-metre padding ring can contain more
      // grass than the entire visible meadow. Reduce the allowed motion
      // AND its culling margin together. Refill as soon as the mode changes.
      const narrow=batch.optical&&camera.isPerspectiveCamera&&Math.abs(m[5])>3.6;
      const travel=narrow?Math.min(.45,batch.travel):batch.travel;
      const allowance=narrow?.009:angularMargin;
      const moved=projectionChanged || narrow!==batch.narrow || batch.eye.distanceToSquared(eye)>travel**2 || lens>=allowance ||
        Math.abs(batch.orientation.dot(orientation))<(lens||narrow ? Math.cos((allowance-lens)/2) : rotationLimit);
      if (moved || batch.dirty || batch.policy!==quality?.version || batch.version!==source.instanceMatrix.version ||
          batch.colors!==source.instanceColor?.version || batch.kinds!==source.geometry.attributes.plantKind?.version ||
          batch.count!==source.count || batch.near!==near || batch.far!==far || batch.extraVersion!==batch.extra?.version ||
          batch.cast!==mesh.castShadow || (focus && mesh.castShadow && batch.lastFocus.distanceToSquared(focus.value)>.6**2)) {
        fill(batch,near,far,travel,narrow?.0091:.036);
        batch.narrow=narrow;
        batch.angleX=angleX;batch.angleY=angleY;
        batch.dirty=false;
        batch.policy=quality?.version;
        batch.version=source.instanceMatrix.version;
        batch.colors=source.instanceColor?.version;
        batch.extraVersion=batch.extra?.version;
        batch.kinds=source.geometry.attributes.plantKind?.version;
        batch.count=source.count;
        batch.near=near; batch.far=far; batch.cast=mesh.castShadow;
      }
      mesh.visible = mesh.count>0;
    }
  }
  function summary(){
    return batches.filter(b=>b.source.visible && b.mesh.parent?.visible!==false).map(b=>({
      name:b.mesh.name,layer:b.layer??b.mesh.userData.vegetationLayer,start:b.near||0,end:b.far,source:b.source.count,submitted:b.mesh.visible?b.mesh.count:0,
      blocks:b.blocks.length,skipped:b.skipped,casters:b.casters||0
    }));
  }
  return {add,update,summary};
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
export function createRidgeCuller({nx,ny,cell,originX=(nx-1)/2},water) {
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
      const x=(p[a]+p[b]+p[c])/(3*cell)+originX;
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
    const x=eye.x/cell+originX,z=depth*.5-eye.z/cell;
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
