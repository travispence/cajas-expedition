import * as T from '../vendor/three.module.js';
import { freezeStatic } from './alpine-light.js';

// Each tree casts from the same plain model near and far. The detailed bark
// and leaves can come and go around the hiker without their shade changing.
// sway: the vertex code that moves the visible crown
// extra: changes to the leaf lookup, for sprays on a second sheet
export function casterDepth(key,bindSway,sway,extra){
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  depth.customProgramCacheKey=()=>'tree-caster-'+key;
  depth.onBeforeCompile=shader=>{
    bindSway?.(shader);
    if(bindSway)shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        ${sway}
      #endif
    `);
    extra?.(shader);
  };
  return depth;
}

// Three copies the map and cutoff from the visible material to the depth
// pass. The mesh holds no instances outside that pass, so it is never drawn.
export function treeCaster(geometry,material,depth,capacity,name){
  const mesh=freezeStatic(new T.InstancedMesh(geometry,material,capacity));
  mesh.name=name;
  mesh.count=0;
  mesh.castShadow=true;
  mesh.frustumCulled=false;
  mesh.customDepthMaterial=depth;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  let trees=0;
  mesh.onBeforeShadow=()=>{mesh.count=trees;};
  mesh.onAfterShadow=()=>{mesh.count=0;};
  return {
    mesh,
    get trees(){return trees;},
    clear(){trees=0;},
    add(matrix){
      if(trees>=capacity)return;
      matrix.toArray(mesh.instanceMatrix.array,16*trees++);
    },
    commit(){
      mesh.visible=trees>0;
      if(!trees)return;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0,16*trees);
      mesh.instanceMatrix.needsUpdate=true;
    },
  };
}
