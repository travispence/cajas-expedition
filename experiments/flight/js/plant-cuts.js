import * as THREE from '../vendor/three.module.js';
import { PLANT } from './plant-art.js';

export const reach = 2.65, halfArc = 1.26, stroke = .28;
export const ease = t => (1-Math.cos(Math.PI*Math.max(0,Math.min(1,t))))/2;
const cycles = {
  grass: {short:.17, rest:42, growth:8},
  bush:  {short:.14, rest:50, growth:10},
  reed:  {short:.22, rest:32, growth:8},
  tree:  {short:0, rest:75, growth:15},
};
const groundKinds = {[PLANT.straw]:'grass',[PLANT.green]:'grass',[PLANT.shrub]:'bush'};

// The same root can be a detailed model, crossed planes or a Canvas stamp.
// Round to the GPU's precision before matching it across buffer rebuilds.
const mm = n => Math.round(Math.fround(n)*1000);
const rootKey = (x,z) => mm(x)*100000000 + mm(z);

function stumpModel() {
  const vertices=[], colors=[];
  const inks=['#663e29','#804a30','#905032','#583427','#a3643e','#c78445','#f1be78','#cd8748','#e9ad60'];
  const ring = (i,r,h) => {
    const angle=i*Math.PI/6, radius=r*(1+.08*Math.cos(angle*5));
    return [Math.cos(angle)*radius,h+Math.sin(angle)*r*.06,Math.sin(angle)*radius];
  };
  function face(a,b,c,ink){
    vertices.push(...a,...b,...c);
    const color=new THREE.Color(inks[ink]);
    for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b);
  }
  // Flared bark, a bevel, and growth rings on the fresh cross-section.
  const profile=[[1.7,-1],[1.08,.47],[.94,1.75],[.77,1.78],[.55,1.78],[.48,1.78],[0,1.78]];
  for(let i=0;i<12;i++)for(let j=0;j<profile.length-1;j++){
    const a=ring(i,...profile[j]), b=ring(i+1,...profile[j]);
    const c=ring(i,...profile[j+1]), d=ring(i+1,...profile[j+1]);
    const ink=j<2 ? (i*7+j)%5 : j+3;
    face(a,c,b,ink);
    if(j<profile.length-2)face(c,d,b,ink);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  return new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
}

export function createPlantCuts({tiles=[], groundLayers=()=>[], otherLayers=()=>[],
    visitNearby=()=>{}, ground, parent}={}) {
  const roots=new Map(), batches=new Map();
  const stumps=new THREE.Group();
  stumps.name='Regrowing stumps';
  parent?.add(stumps);
  const basis=new THREE.Matrix4(), rotation=new THREE.Matrix4();
  let stump, time=0, swings=0, lastHit=0, lastPlant=null, revision=0;
  let footprintRevision=0;
  const active={grass:0,bush:0,reed:0,tree:0};
  const at=(x,z)=>roots.get(rootKey(x,z));

  function apply(mesh, batch) {
    const attr=mesh.instanceMatrix;
    let start=Infinity, end=0;
    for(const [offset,binding] of batch.slots){
      const {root}=binding;
      if(binding.scale!==root.scale || binding.tilt!==root.tilt){
        // Always transform the upright matrix. A moving buffer must never
        // accumulate the previous frame's tilt or scale.
        basis.fromArray(binding.original);
        if(root.kind==='tree'){
          if(root.tilt)basis.premultiply(rotation.makeRotationAxis(root.axis,root.tilt));
          basis.multiplyScalar(root.scale);
        }else{
          for(const i of [0,1,2,8,9,10])basis.elements[i]*=root.width;
          for(const i of [4,5,6])basis.elements[i]*=root.scale;
        }
        for(let i=0;i<11;i++)attr.array[offset+i]=basis.elements[i];
        start=Math.min(start,offset);
        end=Math.max(end,offset+11);
        binding.scale=root.scale;
        binding.tilt=root.tilt;
      }
      if(root.done)batch.slots.delete(offset);
    }
    if(end){
      // Coalesce any outstanding upload, including a full buffer refill.
      for(const range of attr.updateRanges){
        start=Math.min(start,range.start);
        end=Math.max(end,range.start+range.count);
      }
      attr.clearUpdateRanges();
      attr.addUpdateRange(start,end-start);
      attr.needsUpdate=true;
    }
    batch.version=attr.version;
  }

  function bind(mesh, strike, kind){
    const attr=mesh.instanceMatrix, data=attr.array;
    let batch=batches.get(mesh);
    if(!batch || batch.version!==attr.version){
      batch={slots:new Map()};
      batches.set(mesh,batch);
    }else if(!strike)return;
    const kinds=mesh.geometry.attributes.plantKind;
    for(let i=0;i<mesh.count;i++){
      const offset=i*16;
      if(batch.slots.has(offset))continue;
      const x=data[offset+12], z=data[offset+14];
      const type=kinds ? groundKinds[kinds.getX(i)] : kind;
      if(kinds && !type)continue;
      const root=strike ? strike(x,data[offset+13],z,type) : at(x,z);
      if(root)batch.slots.set(offset,{root,original:data.slice(offset,offset+16),scale:1,tilt:0});
    }
    apply(mesh,batch);
  }

  function sync() {
    for(const [mesh,batch] of batches){
      if(mesh.instanceMatrix.version!==batch.version)bind(mesh);
      else apply(mesh,batch);
    }
    if(!roots.size){batches.clear();return;}
    for(const [mesh] of groundLayers())if(!batches.has(mesh))bind(mesh);
    for(const mesh of otherLayers(active))if(!batches.has(mesh))bind(mesh);
  }

  function register(x,y,z,kind,delay) {
    const root={x,y,z,kind,scale:1,width:1,tilt:0,delay,at:time+delay};
    roots.set(rootKey(x,z),root);
    active[kind]++;
    return root;
  }

  // Root shade follows the cut and regrowth. Quantize width so a long
  // regrowth doesn't invalidate the ground texture every animation frame.
  function animate(root){
    const old=Math.floor(8*root.width);
    grow(root);
    if(root.kind!=='reed' && Math.floor(8*root.width)!==old)footprintRevision++;
  }
  function grow(root){
    const t=time-root.at;
    if(t<0)return;
    const {rest,growth}=cycles[root.kind];
    const short=root.dug ? .01 : cycles[root.kind].short;
    if(root.kind!=='tree' && t<rest && root.scale===short)return;
    const progress=ease((t-rest)/growth);
    root.done=t>=rest+growth;
    if(root.kind!=='tree'){
      root.scale=short+(1-short)*progress;
      root.width=.32+.68*root.scale;
      return;
    }
    if(!root.felled){
      root.tilt=root.reduced || t>.5 ? 0 : .055*Math.sin(t*20)*Math.exp(-t*8);
      root.done=t>=15;
      return;
    }
    // Let gravity take over after a brief lean, bounce once on the hillside,
    // then settle into the ground. Regrow upright from the same stump.
    const fall=root.reduced ? 2 : t/root.duration;
    const angle=fall<1 ? root.angle*(.12*fall+.88*fall*fall) :
      root.angle-.065*Math.sin(Math.PI*Math.min(1,(fall-1)/.24));
    root.tilt=fall<1.78 ? angle : 0;
    root.scale=fall<1.78 ? 1-ease((fall-1.26)/.52) : progress;
    root.width=root.scale;
    root.stump.visible=true;
    root.stump.scale.setScalar(root.radius*(1-ease(progress*2)));
  }

  function chop(site,pose,reduced) {
    const {x,y,z,height}=site;
    const delay=reduced ? 0 : .20;
    const root=at(x,z) ?? register(x,y,z,'tree',delay);
    root.at=time+delay;
    root.delay=delay;
    root.reduced=reduced;
    root.tilt=0;
    root.chops=(root.chops??0)+1;
    root.required=height<4 ? 2 : height<7 ? 3 : 4;
    root.felled=root.chops>=root.required;
    const heading=Math.atan2(x-pose.x,pose.z-z);
    const dx=Math.sin(heading), dz=-Math.cos(heading);
    root.axis=new THREE.Vector3(dz,0,-dx);
    if(root.felled){
      const end=ground?.(x+dx*height*.8,z+dz*height*.8) ?? y;
      root.angle=THREE.MathUtils.clamp(Math.atan2(height*.8,end-y+height*.14),.85,1.94);
      root.duration=.65+Math.min(10,height)*.035;
      root.radius=THREE.MathUtils.clamp(height*.037,.11,.32);
      stump??=stumpModel();
      root.stump=stump.clone();
      root.stump.position.set(x,y,z);
      root.stump.visible=false;
      stumps.add(root.stump);
      revision++;
    }
    animate(root);
    return root;
  }

  function targets(pose,plants){
    const {x,y,z,heading}=pose, dx=Math.sin(heading), dz=-Math.cos(heading);
    let target, best=Infinity;
    visitNearby(pose,(site,kind,meshes)=>{
      const a=site.x-x, b=site.z-z, d2=a*a+b*b;
      if(d2>reach*reach || Math.abs(site.y-y)>1.45)return;
      if(kind!=='tree'){plants?.push({site,kind,meshes});return;}
      const forward=a*dx+b*dz, side=Math.abs(b*dx-a*dz);
      // Focus the axe on one trunk. A tree at the edge of a sweep should
      // not keep the hiker from cutting the thicket alongside it.
      if(forward<=0 || side>.4+forward*.31 || at(site.x,site.z)?.felled)return;
      const score=d2+side*side*4;
      if(score<best){target={site,meshes};best=score;}
    });

    return target;
  }

  function visitGround(x,z,strike){
    for(const [mesh,kind] of groundLayers())bind(mesh,strike,kind);
    for(const tile of tiles){
      if(Math.abs(tile.x-x)>55 || Math.abs(tile.z-z)>55)continue;
      if(tile.mesh)bind(tile.mesh,strike);
      else for(const site of tile.sites){
        const kind=groundKinds[site.kind];
        if(kind)strike(site.x,site.y,site.z,kind);
      }
    }
  }

  // A spade lifts the sod in its footprint. This is deliberately separate
  // from a blade sweep, which can also target shrubs, wood and reeds.
  function clearGrass({x,y,z}){
    function lift(px,py,pz,kind){
      if(kind!=='grass' || Math.abs(py-y)>.75 || (px-x)**2+(pz-z)**2>.65**2)return;
      const root=at(px,pz) ?? register(px,py,pz,'grass',0);
      if(root.kind!=='grass')return;
      root.dug=true;
      root.at=time;
      animate(root);
      return root;
    }
    for(const root of roots.values())lift(root.x,root.y,root.z,root.kind);
    visitGround(x,z,lift);
    sync();
  }

  function swing(pose,reduced=false,visitShrubs){
    const {x,y,z,heading}=pose, dx=Math.sin(heading), dz=-Math.cos(heading);
    const hits=[], plants=[], fixed=new Set();
    const target=targets(pose,plants);
    function strike(px,py,pz,kind){
      const a=px-x,b=pz-z,d2=a*a+b*b;
      if(d2>reach*reach || Math.abs(py-y)>1.45)return;
      const forward=a*dx+b*dz;
      if(forward<Math.sqrt(d2)*Math.cos(halfArc))return;
      const old=at(px,pz);
      if(old)return old;
      // Match the blade's eased right-to-left passage over each stem.
      const angle=Math.atan2(b*dx-a*dz,forward);
      const delay=reduced ? 0 : stroke*Math.acos(Math.max(-1,Math.min(1,angle/halfArc)))/Math.PI;
      const root=register(px,py,pz,kind,delay);
      animate(root);
      hits.push(root);
      if(kind==='reed')revision++;
      return root;
    }
    if(target){
      hits.push(chop(target.site,pose,reduced));
      for(const mesh of target.meshes??[])fixed.add(mesh);
    }else{
      for(const {site,kind,meshes} of plants){
        if(strike(site.x,site.y,site.z,kind))for(const mesh of meshes??[])fixed.add(mesh);
      }
      visitShrubs?.(site=>strike(site.x,site.y,site.z,'bush'));
      visitGround(x,z,strike);
    }
    // The far tiles never move. Refresh only the tiles we actually struck.
    for(const mesh of fixed)bind(mesh,atPosition);
    for(const mesh of otherLayers(active))bind(mesh,atPosition);
    sync();
    swings++;
    lastHit=hits.length;
    lastPlant=primaryCut(hits)?.kind??null;
    return hits;
  }
  function atPosition(x,y,z){return at(x,z);}

  function update(dt){
    if(!roots.size)return;
    time+=dt;
    for(const [key,root] of roots){
      animate(root);
      if(!root.done)continue;
      root.stump?.removeFromParent();
      roots.delete(key);
      active[root.kind]--;
      if(root.kind==='reed'||root.felled)revision++;
    }
    sync();
  }

  return {swing,clearGrass,update,at,stumps,cutAt:site=>at(site.x,site.z),treeAhead:pose=>!!targets(pose),
    get revision(){return revision;},
    get footprintRevision(){return footprintRevision;},
    dispose(){stumps.removeFromParent();stump?.geometry.dispose();stump?.material.dispose();},
    stats:()=>({swings,lastHit,lastPlant,shortened:roots.size,active:{...active},felled:stumps.children.length}),
  };
}

// In a mixed patch give shoreline clumps and shrubs priority over the much
// denser grass, so a handful of meadow blades never steals their reward.
export function primaryCut(hits){
  return hits.find(hit=>hit.kind==='reed') ?? hits.find(hit=>hit.kind==='bush') ?? hits[0];
}
