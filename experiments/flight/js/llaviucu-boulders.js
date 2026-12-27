import {createBankColony, findBankColony} from './stream-bank-fungi.js';
import {freezeStatic, shareGeometry} from './alpine-light.js';
import * as THREE from '../vendor/three.module.js';
import {arrange, random, seatRock, specimen} from './taller-boulders/placement.js';
import {cushionSites, fruitingColony, hostLayers, paintHost} from './taller-boulders/growth.js';
import {makeGrowthMeshes} from './taller-boulders/contact-meshes.js';

// Illustrative placement in the grassland beside Río Llaviucu, in park metres.
// Keep the field study's three clusters together, including their orientation.
const center = {x:8165.12, z:3637.95};

function buildGeometry(model, color, lichen) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(model.positions,3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(model.normals,3));
  geometry.setAttribute('color', new THREE.BufferAttribute(color,3));
  geometry.setAttribute('lichenCover',new THREE.BufferAttribute(lichen,1));
  geometry.setIndex(new THREE.BufferAttribute(model.indices,1));
  geometry.computeBoundingBox();
  return geometry;
}

function supportGeometry(geometry, model) {
  if (model.params.support !== 'shared-v1') return geometry;
  // Taller subdivides every support face into four coplanar triangles. Recover
  // the three original corners for collision and the middle-distance mesh.
  const corners = new Uint16Array(model.indices.length / 4);
  let vertices = 0;
  for (let i=0; i<model.indices.length; i+=12) {
    const a=model.indices[i], b=model.indices[i+4], c=model.indices[i+8];
    corners.set([a,b,c], i/4);
    vertices=Math.max(vertices,a+1,b+1,c+1);
  }
  const coarse = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    coarse.setAttribute(name,new THREE.BufferAttribute(attr.array.subarray(0,vertices*attr.itemSize),attr.itemSize));
  }
  coarse.setIndex(new THREE.BufferAttribute(corners,1));
  coarse.computeBoundingBox();
  return coarse;
}

// The park instances its existing Taller fungi meshes. Roots and body scales
// come from the very same seated surface and occupancy rule as the workshop.
function fitColony(stone,model,growth,pose,treatment) {
  const bodies=fruitingColony(model,growth,pose,treatment);
  stone.contacts=bodies.map(({point,normal,recipe})=>({
    point:new THREE.Vector3(...point),face:{normal:new THREE.Vector3(...normal)},size:recipe.scale,
  }));
  stone.fungus=bodies[0]?.recipe.preset;
}

// Moss, lichen and grass share a few materials. Light each one only once.
function growthMeshes(light,quality) {
  const lit=new Set();
  return {...makeGrowthMeshes(),quality,light(parts) {
    for(const mesh of parts){
      const {material}=mesh;
      if(!lit.has(material)){lit.add(material);light(material)}
      mesh.userData.vegetationLayer='understory';
    }
    return parts;
  }};
}

// Keep the studio's full geometry in reach of the field camera. Lead the
// index with the main stems of every lichen or the first blade of every
// rooted tuft. Successive rings of detail resolve as the lens comes closer.
export function scaleContactDetail(mesh,lichen=false,quality){
  const shape=mesh.geometry, count=shape.attributes.position.count;
  // The generated mesh has 13 stalks of 18 five-sided segments, or six
  // three-triangle blades per tuft. Unknown layouts retain their original draw.
  const stride=lichen ? 30 : 9, parts=lichen ? 18 : 6;
  if(!count || shape.index || (lichen ? count!==13*parts*stride : count%(parts*stride)))return;
  const order=lichen ? [0,1,2,6,10,14,3,7,11,15,4,8,12,16,5,9,13,17] : [0,1,2,3,4,5];
  const corners=count<65535 ? new Uint16Array(count) : new Uint32Array(count);
  let k=0;
  for(const part of order){
    for(let first=part*stride;first<count;first+=parts*stride){
      for(let j=0;j<stride;j++)corners[k++]=first+j;
    }
  }
  // All lichen hosts start with the same geometry. Keep their draw ranges
  // separate while sharing the original position, colour and normal buffers.
  if(lichen)mesh.geometry=shareGeometry(shape);
  mesh.geometry.setIndex(new THREE.BufferAttribute(corners,1));
  contactRange(mesh,quality,(geometry,ppm)=>{
    const smooth=THREE.MathUtils.smoothstep;
    const detail=lichen ? 2+4*smooth(ppm,94,265)+12*smooth(ppm,275,516)
      : 1+5*smooth(ppm,58,320);
    geometry.setDrawRange(0,stride*Math.round(detail*count/(stride*parts)));
  });
}

function contactRange(mesh,quality,draw){
  const centre=new THREE.Vector3(), size=new THREE.Vector2();
  mesh.onBeforeRender=(renderer,scene,camera,geometry)=>{
    const bounds=mesh.isInstancedMesh ? mesh : geometry;
    if(!bounds.boundingSphere)bounds.computeBoundingSphere();
    const sphere=bounds.boundingSphere;
    centre.copy(sphere.center).applyMatrix4(mesh.matrixWorld);
    const distance=Math.max(.01,centre.distanceTo(camera.position)-sphere.radius*.65);
    const height=renderer.getRenderTarget()?.height??renderer.getDrawingBufferSize(size).y;
    const ppm=height*camera.projectionMatrix.elements[5]*.5/distance;
    draw(geometry,ppm*(quality?.lod??1));
  };
}

// The studio skin is an icosahedron subdivided into 16 triangles per face.
// Reuse its actual displaced vertices for two coarser surfaces. All levels
// share the original pigments, roots, normals and buffers, including the
// extra 55 shoots reserved for close focus. Never edit the Taller source.
let cushion;
function cushionIndices(){
  const key=(a,i)=>[a.getX(i),a.getY(i),a.getZ(i)].map(n=>Math.round(n*1e4)).join('/');
  const source=new THREE.IcosahedronGeometry(1,3);
  const pos=source.attributes.position,indices=new Map();
  for(let i=0;i<pos.count;i++)indices.set(key(pos,i),i);
  const corners=[];
  for(const detail of [0,1]){
    const simpler=new THREE.IcosahedronGeometry(1,detail);
    const verts=simpler.attributes.position;
    for(let i=0;i<verts.count;i++)corners.push(indices.get(key(verts,i)));
    simpler.dispose();
  }
  source.dispose();
  if(corners.some(k=>k===undefined))return null;
  // The coarser surface can sprout the very same tips before the
  // shape itself resolves. The full mesh remains a contiguous range.
  const tips=55*9,body=pos.count;
  for(let i=0;i<tips;i++)corners.push(body+i);
  for(let i=0;i<body+tips;i++)corners.push(i);
  return new THREE.Uint16BufferAttribute(corners,1);
}
export function scaleCushionDetail(mesh,quality){
  const shape=mesh.geometry,count=shape.attributes.position.count;
  if(shape.index||count!==960+55*9)return;
  if(cushion===undefined)cushion=cushionIndices();
  if(!cushion)return;
  mesh.geometry=shareGeometry(shape);
  mesh.geometry.setIndex(cushion);
  contactRange(mesh,quality,(g,ppm)=>{
    if(ppm<95)g.setDrawRange(0,60);
    else if(ppm<365)g.setDrawRange(60,240+9*Math.round(55*THREE.MathUtils.smoothstep(ppm,135,365)));
    else g.setDrawRange(300+55*9,count);
  });
}

// Deterministic sites are distributed over the whole stone in sampling
// order. Taking a prefix preserves all surviving roots and broken hosts.
function coverDetail(parts,quality){
  const share=quality?.share.understory??1;
  for(const part of parts)if(part.isInstancedMesh && part.userData.vegetationLayer){
    part.count=Math.round(part.instanceMatrix.count*share);
  }
}

function addContactVegetation(studio,fringe,mesh,model,pose,growth,ground,dry,software,host) {
  const start=fringe.children.length;
  if (host && !software) {
    const tufts=studio.lichens(model,growth,pose.seed);
    if(tufts) {
      scaleContactDetail(tufts,true,studio.quality);
      tufts.position.copy(mesh.position);tufts.rotation.copy(mesh.rotation);freezeStatic(tufts);fringe.add(tufts);
    }
    const sites = cushionSites(model,growth,random(pose.seed));
    if (sites.length) {
      // Centimetre-scale relief uses instanced tufts over the full vertex
      // moss mask. Bound the number of subpixel cushions in the park renderer.
      const step = Math.ceil(sites.length/240);
      const moss = studio.cushions(sites.filter((_,i) => i%step === 0));
      moss.name='Moss cushions';
      scaleCushionDetail(moss,studio.quality);
      moss.position.copy(mesh.position);
      moss.rotation.copy(mesh.rotation);
      freezeStatic(moss);
      fringe.add(moss);
    }
  }
  if (pose.size > .42) {
    const blades = studio.grass(model,pose,growth,ground,dry);
    if (software) {
      // The studio emits six nine-vertex blades per tuft. Keep one whole
      // blade per tuft for the CPU rasterizer, with its original root and tip.
      for (const name of ['position','color','normal']) {
        const attr = blades.geometry.getAttribute(name);
        blades.geometry.setAttribute(name,new THREE.BufferAttribute(
          attr.array.filter((_,i) => i % (54*attr.itemSize) < 9*attr.itemSize),attr.itemSize));
      }
    }
    blades.name='Boulder grass';
    if(!software)scaleContactDetail(blades,false,studio.quality);
    freezeStatic(blades);
    fringe.add(blades);
  }
  return studio.light(fringe.children.slice(start));
}

export function createLlaviucuBoulders({ground, dry, trailClearance, surface, material, software, quality, light=material=>material}) {
  const rocks = freezeStatic(new THREE.Group()), fringe = freezeStatic(new THREE.Group()), specimens = [];
  rocks.name = 'Llaviucu meadow boulders';
  fringe.name = 'Llaviucu boulder contact vegetation';
  const studio = growthMeshes(light,quality);
  const poses = arrange('meadow',4477).map(p => ({...p,x:p.x+center.x,z:p.z+center.z}))
    .filter(p => dry(p.x,p.z) && trailClearance(p.x,p.z)>p.size/2+.6);
  let view;
  for (const pose of poses) {
    const model = specimen(pose);
    pose.y = seatRock(pose,model,ground);
    const growth = paintHost(model,pose,poses,ground,'field');
    const geometry = buildGeometry(model,growth.color,growth.lichenMask);
    const support = supportGeometry(geometry,model);
    const mesh = new THREE.Mesh(geometry,material);
    mesh.name = 'Llaviucu boulder ' + pose.id;
    mesh.receiveShadow=true;
    mesh.position.set(pose.x,pose.y,pose.z);
    mesh.rotation.y = pose.yaw;
    freezeStatic(mesh);
    rocks.add(mesh);
    const host = pose.id <= 3;
    const stone = {form:'moraine', mesh, geometry, distantGeometry:support, matrix:mesh.matrix,
      seed:pose.seed, setting:'llaviucu-bank', bankStone:true, wetTint:1};
    fitColony(stone,model,growth,pose,'field');
    surface.add(support,mesh.matrix,stone);
    specimens.push({pose,mesh,geometry,support});
    stone.fringe=addContactVegetation(studio,fringe,mesh,model,pose,growth,ground,dry,software,host);
    if (pose.id === 1) {
      const distance = 4.4;
      view = {target:{x:pose.x,y:pose.y+model.bounds.max[1]*.50,z:pose.z},
        bank:{x:pose.x+distance*Math.sin(.35),z:pose.z+distance*Math.cos(.35)}};
    }
  }
  const origin = new THREE.Vector3(center.x,ground(center.x,center.z),center.z);
  let detailed;
  function update(eye) {
    const d = eye.distanceToSquared(origin);
    rocks.visible = d < 650**2;
    fringe.visible = d < 32**2;
    if(fringe.visible)coverDetail(fringe.children,quality);
    const near = d < 45**2;
    if (near === detailed) return;
    detailed = near;
    for (const s of specimens) s.mesh.geometry = near ? s.geometry : s.support;
  }
  function overlaps(x,z,reach) {
    if (Math.abs(x-center.x)>reach+9 || Math.abs(z-center.z)>reach+9) return false;
    return specimens.some(({pose:p}) => Math.hypot(x-p.x,z-p.z)<reach+p.size*.55);
  }
  function dispose() {
    for (const s of specimens) {
      // world.dispose collects the currently attached geometry.
      if (s.support !== s.geometry) (s.mesh.geometry === s.geometry ? s.support : s.geometry).dispose();
    }
  }
  return {rocks,fringe,view,update,overlaps,dispose,count:specimens.length};
}

// A small family of Taller specimens is shared across the drainage network.
// Geometry determines the walking surface at every distance. Each host gets
// its own ground-contact paint and vegetation when approached.
export function createStreamBoulders(candidates,{ground,dry,trailClearance,surface,material,software,quality,cover,groundColor,fieldProps,light=material=>material}) {
  const rocks=freezeStatic(new THREE.Group()), fringe=freezeStatic(new THREE.Group()), banks=[], views={};
  rocks.name='Stream bank boulders'; fringe.name='Stream bank contact vegetation';
  const studio=growthMeshes(light,quality), prototypes=new Map(), tiles=new Map();
  const sizes=[.29,.43,.57,.78,.96,1.23,1.48,1.83,2.20,2.52];
  const treatments={'low-bank':'field','inside-bend':'seam','steep-bank':'crust'};
  function prototype(index) {
    if (prototypes.has(index)) return prototypes.get(index);
    const size=sizes[index], seed=(489151+index*767747)>>>0;
    const model=specimen({id:size>=1.48 ? (index%3)+1 : index+4, size,seed,shape:'moraine'});
    const layers=hostLayers(model,'field');
    const neutral=buildGeometry(model,layers.skin.surface,layers.skin.fields.lichen);
    const support=supportGeometry(neutral,model);
    if (neutral!==support) neutral.dispose();
    const ray=new THREE.Raycaster(new THREE.Vector3(0,model.bounds.max[1]+1,0),new THREE.Vector3(0,-1,0));
    const top=ray.intersectObject(new THREE.Mesh(support,material))[0].point.y;
    const sample={model,support,top,layers:{field:layers}};
    prototypes.set(index,sample);
    return sample;
  }

  // A steep bank traps stones against the contour. A gentle inside bend
  // fans small stones out from a rounded head along the channel.
  function place(bank) {
    const rng=random(bank.seed), steep=bank.kind==='steep-bank', bend=bank.kind==='inside-bend';
    const count=(steep?4:bend?8:5)+Math.floor(rng()*3);
    const poses=[];
    for (let i=0;i<count;i++) {
      const index=i===0 ? (steep?7:bend?5:6)+Math.floor(rng()*3)
        : Math.floor(rng()*(steep?7:bend?4:6));
      const size=sizes[index], shape=prototype(index);
      for (let trial=0;trial<12;trial++) {
        const along=i===0 ? 0 : steep ? (rng()-.5)*6 : bend ? (rng()-.25)*10 : (rng()-.5)*8;
        let across=i===0 ? 0 : (rng()-.5)*(steep?2.4:bend?2:5);
        if (steep) across-=along*Math.max(-.55,Math.min(.55,bank.run/bank.grade));
        if (bend) across+=.055*along**2;
        const x=bank.x+bank.tx*along+bank.nx*across,z=bank.z+bank.tz*along+bank.nz*across;
        const radius=size*.68;
        if (trailClearance(x,z)<radius+.65 || poses.some(p=>Math.hypot(x-p.x,z-p.z)<(p.size+size)*.60)) continue;
        if (!dry(x,z) || surface.heightAt(x,z,ground(x,z))>ground(x,z)+.07) continue;
        let fits=true;
        for (let j=0;j<8 && fits;j++) fits=dry(x+radius*Math.cos(j*Math.PI/4),z+radius*Math.sin(j*Math.PI/4));
        if (!fits) continue;
        const yaw=Math.atan2(bank.tx,bank.tz)+(steep?.75:2.7)*(rng()-.5);
        const burial=(steep?.36:bend?.15:.23)+rng()*.10;
        const p={x,z,yaw,burial,size,seed:Math.floor(rng()*4294967296),id:i+1,shape};
        p.y=seatRock(p,shape.model,ground);
        if (p.y+shape.top<ground(x,z)+size*.08) continue;
        poses.push(p);
        break;
      }
      if (!poses.length) break;
    }
    return poses;
  }

  for (const candidate of candidates) {
    if (Math.hypot(candidate.x-center.x,candidate.z-center.z)<45) continue;
    const poses=place(candidate);
    if (poses.length<3) continue;
    const group=freezeStatic(new THREE.Group());
    group.visible=false; rocks.add(group);
    const bank={...candidate,poses,group,detail:null,y:ground(candidate.x,candidate.z)};
    banks.push(bank);
    for (const p of poses) {
      p.mesh=new THREE.Mesh(p.shape.support,material);
      p.mesh.receiveShadow=true;
      p.mesh.position.set(p.x,p.y,p.z);p.mesh.rotation.y=p.yaw;freezeStatic(p.mesh);
      group.add(p.mesh);
      p.stone={form:'moraine',mesh:p.mesh,setting:bank.kind,bankStone:true,seed:p.seed,wetTint:1,
        matrix:p.mesh.matrix,geometry:p.shape.support,distantGeometry:p.shape.support};
      surface.add(p.shape.support,p.mesh.matrix,p.stone);
      // Index the footprints for the existing lake and slope scatter.
      for (let ix=Math.floor((p.x-p.size)/64);ix<=Math.floor((p.x+p.size)/64);ix++) {
        for (let iz=Math.floor((p.z-p.size)/64);iz<=Math.floor((p.z+p.size)/64);iz++) {
          const key=ix+','+iz;
          if (!tiles.has(key)) tiles.set(key,[]);
          tiles.get(key).push(p);
        }
      }
    }
    bank.colonySite=findBankColony(bank,{ground,dry,cover,trailClearance,surface});
    if(bank.colonySite) {
      const {x,y,z,preset}=bank.colonySite;
      const wood=preset==='pale-wood';
      const bx=x+(wood?Math.sin(bank.colonySite.yaw):bank.nx)*.93;
      const bz=z+(wood?Math.cos(bank.colonySite.yaw):bank.nz)*.93;
      if((!views[preset] || (preset==='brown-ground' && bank.kind==='inside-bend' && views[preset].kind!=='inside-bend')) && dry(bx,bz) && trailClearance(bx,bz)>.45 &&
          !poses.some(p=>Math.hypot(bx-p.x,bz-p.z)<p.size*.68))
        views[preset]={name:bank.name,kind:bank.kind,bank:{x:bx,z:bz},target:{x,y:y+.08,z}};
    }
    const anchor=poses[0];
    const bx=anchor.x+bank.nx*3.7-bank.tx*2.2, bz=anchor.z+bank.nz*3.7-bank.tz*2.2;
    if (!dry(bx,bz) || bank.name==='Tributary' || trailClearance(bx,bz)<.5 ||
        poses.some(p=>Math.hypot(p.x-bx,p.z-bz)<p.size*.65)) continue;
    const land=cover(bx,bz);
    const score=(land==='Grassland'?5:land==='Bare or sparse vegetation'?3:0)+
      Math.min(1,poses.length/8)+anchor.size*.25-Math.abs(bank.run);
    if (score>(views[bank.kind]?.score ?? -Infinity)) {
      views[bank.kind]={score,name:bank.name, bank:{x:bx,z:bz},
        target:{x:anchor.x,y:anchor.y+anchor.shape.top*.65,z:anchor.z}};
    }
  }

  let colonyVersion=0;
  function prepareStone(bank,p) {
    const {model,layers}=p.shape, treatment=treatments[bank.kind];
    layers[treatment] ??= hostLayers(model,treatment);
    const growth=paintHost(model,p,bank.poses,ground,treatment,layers[treatment]);
    p.mesh.geometry=buildGeometry(model,growth.color,growth.lichenMask);
    p.stone.geometry=p.mesh.geometry;
    if (!p.stone.contacts) {
      fitColony(p.stone,model,growth,p,treatment);
      if (p.stone.fungus) colonyVersion++;
    }

    // Leave exposed stretches between tufts. On a steep bank the lower toe
    // stays grassy. On a bend the inner, stream-facing edge stays more open.
    const neighbours=bank.poses.filter(other=>other!==p && Math.hypot(p.x-other.x,p.z-other.z)<p.size+other.size);
    const grassy=(x,z)=>{
      const across=((x-p.x)*bank.nx+(z-p.z)*bank.nz)/p.size;
      const along=((x-p.x)*bank.tx+(z-p.z)*bank.tz)/p.size;
      const ripple=.14*Math.sin(along*7+bank.seed%17);
      if (bank.kind==='steep-bank' && across>.13+ripple) return false;
      if (bank.kind==='inside-bend' && across<-.12+ripple) return false;
      return dry(x,z) && !neighbours.some(other=>Math.hypot(x-other.x,z-other.z)<other.size*.42);
    };
    p.stone.fringe=addContactVegetation(studio,bank.detail,p.mesh,model,p,growth,ground,grassy,software,p===bank.poses[0]);
    if(p.stone.broken)for(const part of p.stone.fringe)part.visible=false;
  }
  const colonyMaterial=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  const floorMaterial=colonyMaterial.clone();
  floorMaterial.transparent=true;floorMaterial.alphaTest=.025;
  light(colonyMaterial);light(floorMaterial);
  const sharedGrowthResources = new Set();
  function hideDetail(bank) {
    for (const p of bank.poses.slice(0,bank.prepared)) {
      p.mesh.geometry.dispose();
      p.stone.fringe=null;
      p.stone.geometry=p.mesh.geometry=p.shape.support;
    }
    if(bank.colony) {
      bank.colony.removeFromParent();
      bank.colony.children[0].geometry.dispose();
      bank.colony=null;
    }
    for (const child of bank.detail.children) {
      sharedGrowthResources.add(child.material);
      if (child.isInstancedMesh) {
        sharedGrowthResources.add(child.geometry);
        child.dispose();
      } else child.geometry.dispose();
    }
    bank.detail.removeFromParent(); bank.detail=null; bank.prepared=0;
  }
  function update(eye) {
    for (const bank of banks) {
      const d=(bank.x-eye.x)**2+(bank.z-eye.z)**2+(bank.y-eye.y)**2;
      bank.group.visible=d<460**2;
      if (d<65**2) {
        if (!bank.detail) {
          bank.detail=new THREE.Group();bank.prepared=0;fringe.add(bank.detail);
          if(bank.colonySite) {
            bank.colony=createBankColony(bank.colonySite,ground,groundColor,fieldProps,colonyMaterial,floorMaterial);
            if(bank.colony) bank.detail.add(bank.colony);
          }
        }
        // On approach, prepare one host per frame before the fringe appears.
        // A walking shortcut lands at the anchor and needs the complete group.
        const end=d<14**2 ? bank.poses.length : Math.min(bank.poses.length,bank.prepared+1);
        while (bank.prepared<end) prepareStone(bank,bank.poses[bank.prepared++]);
      }
      if (bank.detail) {
        bank.detail.visible=d<38**2;
        if(bank.detail.visible)coverDetail(bank.detail.children,quality);
        if(bank.colony) bank.colony.visible=d<(software?9:23)**2;
        if (d>85**2) hideDetail(bank);
      }
    }
  }
  function overlaps(x,z,r) {
    for (let ix=Math.floor((x-r)/64);ix<=Math.floor((x+r)/64);ix++) {
      for (let iz=Math.floor((z-r)/64);iz<=Math.floor((z+r)/64);iz++) {
        if (tiles.get(ix+','+iz)?.some(p=>Math.hypot(x-p.x,z-p.z)<r+p.size*.60)) return true;
      }
    }
    return false;
  }
  function dispose() {
    // Remove the transient buffers before world.dispose collects shared stones.
    for (const bank of banks) if (bank.detail) hideDetail(bank);
    colonyMaterial.dispose();floorMaterial.dispose();
    for (const resource of sharedGrowthResources) resource.dispose();
    for (const {support} of prototypes.values()) support.dispose();
    rocks.clear();
  }
  return {rocks,fringe,banks,views,update,overlaps,dispose,get colonyVersion(){return colonyVersion;},count:banks.reduce((n,b)=>n+b.poses.length,0)};
}
