import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Group,InstancedBufferAttribute,InstancedMesh,Vector3} from '../vendor/three.module.js';
import {rootRank} from './vegetation/quality.js';
import {makePaperwood} from './polylepis-detail.js';

const UP_LIMIT=3;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

// A branch can be well away from the trunk in a reclining tree. Test the
// root, high fork and long elbow against the optical axis. A narrow lens
// favours the subject over a close trunk just beside the photographer.
const aims=[
  [[.015,.21,0,.22],[.09,.62,0,.38],[.36,.48,-.12,.31]],
  [[0,.16,0,.24],[.095,.58,-.21,.43],[.18,.70,.06,.37]],
  [[.032,.15,0,.20],[.05,.61,.036,.38],[-.50,.14,.122,.29],[-.99,.25,.31,.34]],
];

export function shootSeed({x,z}){
  return rootRank(x+16.831,z-211.45)>.5?28:197;
}

function snapshot(part){
  const attributes={};
  for(const name of ['position','uv','_light','_cover']){
    const a=part.attributes[name];
    if(a)attributes[name]={array:a.array,itemSize:a.itemSize};
  }
  return {attributes,index:part.index.array};
}

export function observationGrove(parent,trees,material,cut){
  const display=new Group();
  display.name='Polylepis · close observation';
  parent.add(display);
  const batches=new Map(),sent=new Set(),active=new Map();
  const look=new Vector3(),v=new Vector3(),choices=[];
  let worker,busy,dead=false,mainThread=false,idle;
  const stats={living:0,triangles:0,variants:0,growing:false};
  const add=(key,geometry)=>{
    if(dead){geometry.dispose();return;}
    geometry.computeBoundingSphere();
    const growth=new InstancedBufferAttribute(new Float32Array(UP_LIMIT),1).setUsage(DynamicDrawUsage);
    geometry.setAttribute('paperGrowth',growth);
    const mesh=new InstancedMesh(geometry,material,UP_LIMIT);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.name='Polylepis · '+key;mesh.count=0;
    mesh.visible=false;
    mesh.receiveShadow=true;
    mesh.matrixAutoUpdate=false;
    // Root and camera tests narrow the set before submission.
    mesh.frustumCulled=false;
    batches.set(key,mesh);display.add(mesh);
    stats.variants=batches.size;
    busy=undefined;
  };
  const finish=({data:{key,attributes,index,notes}})=>{
    const g=new BufferGeometry();
    for(const [name,{array,itemSize}] of Object.entries(attributes))
      g.setAttribute(name,new BufferAttribute(array,itemSize));
    g.setIndex(new BufferAttribute(index,1));
    g.userData=notes;
    add(key,g);
  };
  function fallback(){
    worker?.terminate();worker=undefined;mainThread=true;
    if(!dead&&busy){
      const {key,habit,seed}=busy;
      const run=()=>{if(!dead)add(key,makePaperwood(trees.forms[habit],seed));};
      if(globalThis.requestIdleCallback)idle=requestIdleCallback(run,{timeout:800});
      else run();
    }
  }
  function grow(request){
    busy=request;
    const {key,habit,seed}=request;
    if(mainThread||typeof Worker==='undefined'){fallback();return;}
    try {
      if(!worker){
        worker=new Worker(new URL('./polylepis-worker.js',import.meta.url),{type:'module'});
        worker.onmessage=finish;
        worker.onerror=fallback;
      }
      const parts=sent.has(habit)?undefined:trees.forms[habit].map(snapshot);
      // Copy source buffers once per habit. Transferring them would detach
      // the forest's original geometry and invalidate all the contacts.
      worker.postMessage({key,habit,seed,parts});
      sent.add(habit);
    }catch{fallback();}
  }
  function update(camera,roots,quality,limit,dt){
    const eye=camera.position;
    display.visible=!!roots&&quality.share.wood>0&&!quality.simple&&quality.extra;
    stats.living=stats.triangles=0;
    stats.growing=Boolean(busy);
    if(!display.visible){active.clear();return;}
    camera.getWorldDirection(look);
    const narrow=camera.fov<25;
    const tangent=Math.tan(camera.fov*Math.PI/360);
    const count=quality.lod>1.1?UP_LIMIT:narrow||quality.lod<.94?1:2;
    const range=Math.min(limit*.94,narrow?32*quality.lod:10.5*quality.lod);
    choices.length=0;
    for(const root of roots){
      const {x,y,z,habit,matrix}=root;
      if(habit>=aims.length)continue;
      const d2=(eye.x-x)**2+(eye.y-y)**2+(eye.z-z)**2;
      const h=Math.abs(matrix.elements[5]);
      if(d2>(range+h)**2||cut(root)?.felled)continue;
      let score=Infinity;
      for(const [a,b,c,r] of aims[habit]){
        v.set(a,b,c).applyMatrix4(matrix).sub(eye);
        const depth=v.dot(look);
        if(depth< -h*r)continue;
        const field=Math.max(.25,depth*tangent);
        const offset=v.addScaledVector(look,-depth).length();
        if(offset>field*1.25+h*r)continue;
        score=Math.min(score,offset/(field+r*h)+Math.sqrt(d2)/range);
      }
      if(!Number.isFinite(score))continue;
      const id=x+'/'+z;
      score-=active.has(id) ? .12 : 0;
      const seed=shootSeed(root);
      choices.push({score,root,id,seed,habit,key:habit+':'+seed});
    }
    choices.sort((a,b)=>a.score-b.score);
    for(const m of batches.values())m.count=0;
    const next=new Map();
    function show(choice,fade){
      const {root,id,key}=choice,mesh=batches.get(key);
      if(mesh.count===UP_LIMIT)return;
      next.set(id,{choice,fade});
      mesh.setMatrixAt(mesh.count,root.matrix);mesh.setColorAt(mesh.count,root.color);
      mesh.geometry.attributes.paperGrowth.setX(mesh.count++,fade);
      stats.living++;stats.triangles+=mesh.geometry.index.count/3;
    }
    const ease=dt*2.4;
    for(let i=0;i<Math.min(choices.length,count);i++){
      const choice=choices[i];
      if(!batches.has(choice.key)){if(!busy)grow(choice);continue;}
      show(choice,dt>0?Math.min(1,(active.get(choice.id)?.fade??0)+ease):1);
    }
    // A tree that lost its place lets go of the detail as gently as it came.
    if(dt>0)for(const [id,{choice,fade}] of active)
      if(!next.has(id)&&fade>ease&&!cut(choice.root)?.felled)show(choice,fade-ease);
    active.clear();for(const [id,entry] of next)active.set(id,entry);
    for(const m of batches.values()){
      m.visible=m.count>0;
      if(!m.visible)continue;
      m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;
      m.geometry.attributes.paperGrowth.needsUpdate=true;
    }
    stats.growing=Boolean(busy);
  }
  function dispose(){
    dead=true;worker?.terminate();
    if(idle!==undefined)globalThis.cancelIdleCallback?.(idle);
    if(!batches.size)material.dispose();
    // Rendered meshes, geometries and material share normal world disposal.
  }
  return {update,dispose,stats};
}
