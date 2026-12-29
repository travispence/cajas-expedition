// Compact shrubs stay resident. A handful of larger equivalents are shared
// only by near observers. Each entry is produced from its original stations.
import {Box3,BufferAttribute,BufferGeometry,DoubleSide,MeshStandardMaterial,Quaternion,Sphere,Vector3} from '../../vendor/three.module.js';
import {cuticle} from '../plant-cuticle.js';
const recipes=new WeakMap();
const wet={value:0};
const lens=cuticle(new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.88}),wet);
const detail=new Map(),wanted=new Set();
let worker,busy,inline=false;

function remember(id,g){
  detail.delete(id);
  detail.set(id,g);
  if(detail.size<=7)return;
  for(const [name,expired] of detail){
    if(wanted.has(name)||name===id)continue;
    expired.dispose();detail.delete(name);break;
  }
}

// A pan can make every queued request stale. Keep just the work in
// progress, then ask the next frame which crown matters. Arrival warms
// the cache only. Promotion still depends on visibility and current aim.
function request(id,key,level){
  if(busy)return;
  const fallback=()=>{
    worker?.terminate();worker=undefined;
    busy=undefined;inline=true;
  };
  try{
    if(!worker){
      const thread=new Worker(new URL('./shrub-worker.js',import.meta.url),{type:'module'});
      worker=thread;
      thread.onerror=()=>{if(worker===thread)fallback();};
      thread.onmessage=({data:q})=>{
        if(worker!==thread||q.id!==busy)return;
        busy=undefined;
        if(detail.has(q.id))return;
        const g=new BufferGeometry();
        for(const [name,{array,itemSize,normalized}] of Object.entries(q.attributes))
          g.setAttribute(name,new BufferAttribute(array,itemSize,normalized));
        g.setIndex(new BufferAttribute(q.index,1));
        g.boundingBox=new Box3().copy(q.boundingBox);
        g.boundingSphere=new Sphere().copy(q.boundingSphere);
        g.userData.organs=Object.fromEntries(Object.entries(q.organs).map(([label,points])=>
          [label,points.map(p=>new Vector3().copy(p))]));
        remember(q.id,g);
      };
    }
    busy=id;worker.postMessage({id,key,level});
  }catch{fallback();}
}

export function shrubSource(mesh,key,grow,level=0){
  recipes.set(mesh,{key,grow,geometry:mesh.geometry,material:mesh.material,level:0});
  if(level)shrubLevel(mesh,level);
  return mesh;
}

export function shrubLevel(mesh,level,async=false){
  const entry=recipes.get(mesh);
  if(!entry)return;
  if(async&&level)wanted.add(entry.key+'.'+level);
  if(entry.level===level)return;
  if(level===0){
    mesh.geometry=entry.geometry;
    mesh.material=entry.material;
  }else{
    const id=entry.key+'.'+level;
    if(async&&!inline&&!detail.has(id)&&typeof Worker!=='undefined'){
      request(id,entry.key,level);
      return;
    }
    const g=detail.get(id)??entry.grow(level);
    mesh.geometry=g;
    mesh.material=lens;
    remember(id,g);
  }
  entry.level=level;
}

export function shrubWeather(amount){wet.value=amount;}

const inverse=new Quaternion(),local=new Vector3(),aim=new Vector3();
const nearby=[];

// Only the four most exposed crowns qualify. Frustum selection must
// consider the outermost flowers, as the stem can be outside a 24× view.
// Keep the last level a little longer at both thresholds.
export function observeShrubs(group,camera,wetness=0){
  if(!camera?.isPerspectiveCamera)return;
  shrubWeather(wetness);
  const lens=camera.projectionMatrix.elements[5];
  const halfWidth=camera.aspect/lens,halfHeight=1/lens;
  nearby.length=0;wanted.clear();
  inverse.copy(camera.quaternion).invert();
  for(const p of group.children){
    const recipe=recipes.get(p);
    if(!recipe)continue;
    const hull=recipe.geometry.boundingSphere;
    const radius=hull.radius*p.scale.y;
    const boosted=recipe.level?1.27:1;
    local.copy(hull.center).multiplyScalar(p.scale.y).applyQuaternion(p.quaternion).add(p.position).sub(camera.position);
    if(!p.visible||local.lengthSq()>(radius*9.6*lens*boosted)**2){
      shrubLevel(p,0);continue;
    }
    // Rotate into view without forcing an update of the scene graph.
    aim.copy(local).applyQuaternion(inverse);
    const depth=-aim.z;
    if(depth<-radius||Math.abs(aim.x)>radius*boosted+depth*halfWidth||
      Math.abs(aim.y)>radius*boosted+depth*halfHeight){shrubLevel(p,0);continue;}
    const size=radius*lens/Math.max(.01,depth);
    const offset=Math.hypot(aim.x,aim.y)/radius;
    recipe.score=size*boosted/(1+offset*offset);
    recipe.size=size;
    nearby.push(p);
  }
  nearby.sort((a,b)=>recipes.get(b).score-recipes.get(a).score);
  for(let i=0;i<nearby.length;i++){
    const p=nearby[i],r=recipes.get(p);
    const observe=!i&&r.size>(r.level===2?.39:.51);
    shrubLevel(p,i>=4?0:observe?2:1,true);
  }
  nearby.length=0;
}
export function disposeShrubLens(){
  for(const g of detail.values())g.dispose();
  detail.clear();wanted.clear();lens.dispose();
  worker?.terminate();worker=undefined;busy=undefined;inline=false;
}
