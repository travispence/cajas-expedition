import * as THREE from '../vendor/three.module.js';
import { PLANT } from './plant-art.js';

export const reach = 2.65, halfArc = 1.26, stroke = .28;
export const ease = t => (1-Math.cos(Math.PI*Math.max(0,Math.min(1,t))))/2;
const cycles = {
  grass: {short:.17, rest:42, growth:8},
  bush:  {short:.14, rest:50, growth:10},
  reed:  {short:.22, rest:6, growth:34},
  tree:  {short:0, rest:75, growth:15},
};
const grazedCycle={rest:11,growth:39};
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
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  function include(x,z){
    // A millimetre covers conversion to both a Float32 matrix and a save key.
    minX=Math.min(minX,x-.001);maxX=Math.max(maxX,x+.001);
    minZ=Math.min(minZ,z-.001);maxZ=Math.max(maxZ,z+.001);
  }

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
      // A virtual source mesh is never drawn. Its pending GPU upload may
      // still span a full scatter, but compact views need just these slots.
      const first=Math.floor(start/16)*16,limit=end;
      // Coalesce any outstanding upload, including a full buffer refill.
      for(const range of attr.updateRanges){
        start=Math.min(start,range.start);
        end=Math.max(end,range.start+range.count);
      }
      attr.clearUpdateRanges();
      attr.addUpdateRange(start,end-start);
      const from=attr.version;
      attr.needsUpdate=true;
      mesh.userData.plantEdit={from,to:attr.version,first,limit};
    }
    batch.version=attr.version;
  }

  function bind(mesh, strike, kind, cx, cz, radius){
    const attr=mesh.instanceMatrix, data=attr.array;
    let batch=batches.get(mesh);
    const fresh=!batch||batch.version!==attr.version;
    if(fresh){
      batch={slots:new Map()};
      batches.set(mesh,batch);
    }else if(!strike)return;
    const kinds=mesh.geometry.attributes.plantKind;
    const hit=radius!==undefined;
    const x0=hit?cx-radius:Infinity,x1=hit?cx+radius:-Infinity;
    const z0=hit?cz-radius:Infinity,z1=hit?cz+radius:-Infinity;
    // Immediately reject everything outside this sweep. On a new buffer
    // revision look for earlier cuts too, even when the latest swing misses.
    const prior=fresh||!hit;
    const left=prior?Math.min(x0,minX):x0,right=prior?Math.max(x1,maxX):x1;
    const top=prior?Math.min(z0,minZ):z0,bottom=prior?Math.max(z1,maxZ):z1;
    for(let i=0;i<mesh.count;i++){
      const offset=i*16;
      const x=data[offset+12], z=data[offset+14];
      if(x<left||x>right||z<top||z>bottom||batch.slots.has(offset))continue;
      const type=kinds ? groundKinds[kinds.getX(i)] : kind;
      if(kinds && !type)continue;
      let root;
      if(hit&&x>=x0&&x<=x1&&z>=z0&&z<=z1)root=strike(x,data[offset+13],z,type);
      if(!root&&prior)root=at(x,z);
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
    include(x,z);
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
    const {rest,growth}=root.grazed?grazedCycle:cycles[root.kind];
    const short=root.dug ? .01 : root.grazed ? .38 : cycles[root.kind].short;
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

  function addStump(root,radius) {
    root.radius=radius;
    stump??=stumpModel();
    root.stump=stump.clone();
    root.stump.position.set(root.x,root.y,root.z);
    root.stump.visible=false;
    stumps.add(root.stump);
    revision++;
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
      addStump(root,THREE.MathUtils.clamp(height*.037,.11,.32));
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

  function visitGround(x,z,strike,radius=reach){
    for(const [mesh,kind] of groundLayers())bind(mesh,strike,kind,x,z,radius);
    for(const tile of tiles){
      if(Math.abs(tile.x-x)>55 || Math.abs(tile.z-z)>55)continue;
      if(tile.mesh)bind(tile.mesh,strike,undefined,x,z,radius);
      else for(const site of tile.sites){
        const kind=groundKinds[site.kind];
        if(kind)strike(site.x,site.y,site.z,kind);
      }
    }
  }

  // A spade lifts the sod in its footprint. This is deliberately separate
  // from a blade sweep, which can also target shrubs, wood and reeds.
  function shortenGrass({x,y,z},grazed){
    function lift(px,py,pz,kind){
      if(kind!=='grass' || Math.abs(py-y)>.75 || (px-x)**2+(pz-z)**2>.65**2)return;
      const root=at(px,pz) ?? register(px,py,pz,'grass',0);
      if(root.kind!=='grass')return;
      // Teeth cannot raise a blade that the spade or machete cut lower.
      if(grazed && root.scale<=.38)return root;
      root.grazed=grazed;
      root.dug=!grazed;
      root.at=time;
      animate(root);
      return root;
    }
    for(const root of roots.values())lift(root.x,root.y,root.z,root.kind);
    visitGround(x,z,lift,.65);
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

  // The field lens can trim just the perch being studied. Rebind both
  // levels of detail, without treating a remote observation as a tool hit.
  function trimReed(top){
    if(at(top.x,top.z))return false;
    let clipped=false;
    visitNearby(top,(s,kind,meshes)=>{
      if(kind!=='reed' || clipped || rootKey(s.x,s.z)!==rootKey(top.x,top.z))return;
      animate(register(s.x,s.y,s.z,'reed',0));
      revision++;clipped=true;
      for(const mesh of meshes??[])bind(mesh,atPosition);
    });
    if(clipped){
      for(const mesh of otherLayers(active))bind(mesh,atPosition);
      sync();
    }
    return clipped;
  }

  // Store the actual roots. A different camera, draw distance or renderer
  // can use a different instance number for the same tuft. Keep the sparser
  // woody and wetland plants even when a sweep trims hundreds of blades.
  function snapshot(){
    const grass=[],others=[];
    for(const r of roots.values()){
      if(r.kind==='tree' && !r.felled)continue;
      const row=[r.kind,r.x,r.y,r.z,Math.max(0,time-r.at),r.grazed?1:r.dug?2:r.radius??0,r.moisture??0];
      (r.kind==='grass'?grass:others).push(row);
    }
    return grass.concat(others).slice(-768);
  }
  function restore(rows){
    if(!Array.isArray(rows))return;
    const fixed=new Set();
    for(const row of rows.slice(-768)){
      if(!Array.isArray(row) || (row.length!==6 && row.length!==7))continue;
      const [kind,x,y,z,age,detail,moisture=0]=row;
      if(typeof kind!=='string' || !Object.hasOwn(cycles,kind) ||
        !row.slice(1).every(n=>Number.isFinite(n) && Math.abs(n)<50000) || at(x,z))continue;
      const {rest,growth}=cycles[kind];
      if(age<0 || age>=rest+growth)continue;
      if(kind==='tree' && (detail<.1 || detail>.4))continue;
      const r=register(x,y,z,kind,0);
      r.moisture=Math.min(1,Math.max(0,moisture));
      if(kind==='tree'){
        r.felled=r.reduced=true;
        addStump(r,detail);
      }
      r.at=time-age;
      r.grazed=kind==='grass'&&detail===1;
      r.dug=kind==='grass'&&detail===2;
      animate(r);
      if(kind==='tree'||kind==='reed')visitNearby(r,(site,type,meshes)=>{
        if(type===kind)for(const mesh of meshes??[])fixed.add(mesh);
      });
    }
    for(const r of roots.values())if(r.kind==='grass'||r.kind==='bush')for(const tile of tiles){
      if(tile.mesh && Math.abs(r.x-tile.x)<=55 && Math.abs(r.z-tile.z)<=55)fixed.add(tile.mesh);
    }
    for(const mesh of fixed)bind(mesh,atPosition);
    sync();
  }

  function update(dt,growthRate=1){
    if(!roots.size)return;
    time+=dt;
    minX=minZ=Infinity;maxX=maxZ=-Infinity;
    for(const [key,root] of roots){
      // Never accelerate a swing or a falling trunk.
      if(dt>0 && time-root.at>(root.kind==='tree'?2:0)){
        const rate=typeof growthRate==='function'?growthRate(root,dt):growthRate;
        root.at-=dt*(rate-1);
      }
      animate(root);
      if(!root.done){include(root.x,root.z);continue;}
      root.stump?.removeFromParent();
      roots.delete(key);
      active[root.kind]--;
      if(root.kind==='reed'||root.felled)revision++;
    }
    sync();
  }

  return {swing,trimReed,clearGrass:p=>shortenGrass(p,false),graze:p=>shortenGrass(p,true),snapshot,restore,
    update,at,stumps,cutAt:site=>at(site.x,site.z),treeAhead:pose=>!!targets(pose),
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
