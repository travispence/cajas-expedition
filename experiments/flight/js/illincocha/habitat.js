import { DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D } from '../../vendor/three.module.js';
import { notebookPlant, plantSubject, showsFlowers } from '../../botanical/plants.js';
import { lakeId } from './site.js';
import { canopy, focalTree, woodPlan } from './wood.js';
import { flowerPlan, chuquiraga } from './flowers.js';
import { bedPlan, buttercup, milfoil, waterSprig } from './shallows.js';

const species={gynoxys:'gynoxys-corymbs',quishuar:'quishuar',quinua:'polylepis-3d'};
const distance2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;

// Keep the extra work local. The field and Canvas renderer share the exact
// contact points. Geometry lives under vegetationGroup for normal disposal.
export function createIllincocha(world,software,atlas) {
  const lake=world.lakes.find(l=>l.sourceId===lakeId);
  if(!lake)return;
  const row=(lake.index+.5)/world.lakes.length;
  const group=new Group();
  group.name='Illincocha · south grove and shallows';
  group.visible=false;
  world.vegetationGroup.add(group);

  const level=lake.worldY;
  let layout,material,lastX=Infinity,lastY=0,lastZ=0,version;
  const fine=[],batches=[],locations=[],shrubs=[];
  const dummy=new Object3D();
  function specimen(shape,at,label,id,layer,range) {
    const mesh=new Mesh(shape,material);
    mesh.name=label;
    mesh.position.copy(at);
    mesh.rotation.y=at.angle??0;
    mesh.scale.setScalar(at.size??1);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate=false;
    mesh.visible=false;
    mesh.receiveShadow=true;
    group.add(mesh);
    fine.push({mesh,layer,range:range**2});
    if(id)locations.push({mesh,id});
    return mesh;
  }
  function batch(items,geometry,from,to,layer) {
    if(!items.length)return;
    // Canvas draws a sparse subset of normal meshes. Avoid projecting a
    // whole stand when almost all of it is behind the hills or the player.
    if(software){
      const stride=layer==='wood'?3:7;
      for(let i=0;i<items.length;i+=stride){
        const t=items[i];
        specimen(geometry,t,t.type,null,layer,to);
      }
      return;
    }
    const mesh=new InstancedMesh(geometry,material,items.length);
    mesh.name='Illincocha · '+items[0].type;
    mesh.visible=false;mesh.receiveShadow=true;
    group.add(mesh);
    for(const item of items)if(!item.matrix){
      dummy.position.copy(item);dummy.rotation.y=item.angle;dummy.scale.setScalar(item.size);
      dummy.updateMatrix();item.matrix=dummy.matrix.clone();
    }
    batches.push({mesh,items,from:from**2,to:to**2,layer});
  }
  function prepare() {
    if(layout)return layout;
    material=new MeshBasicMaterial({side:DoubleSide,vertexColors:true,toneMapped:false,
      map:atlas??null,alphaTest:atlas?.isTexture ? .26 : 0});
    if(atlas)material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        if(vMapUv.x>=0.){
          vec4 leaves=texture2D(map,vMapUv);
          // Retain the species' own hue under the shared bark grain.
          if(vMapUv.x>.125)diffuseColor.rgb*=mix(vec3(1.),leaves.rgb*vec3(4.,7.,12.9),.63);
          else {
            diffuseColor*=leaves;
            diffuseColor.rgb*=1.+.55*(1.-leaves.a)/max(.45,leaves.a);
          }
        }
      `);
    };
    world.lightPlants(material);
    const {plan,plants}=woodPlan(world);
    for(const t of plan) {
      const id=species[t.type];
      specimen(focalTree(t,software),t,'Illincocha · '+t.id,id,'wood',software?19:120);
    }
    for(const p of plants)p.size=p.h/3.9;
    for(const type of ['gynoxys','quishuar']){
      const set=plants.filter(p=>p.type===type);
      const seed=type==='gynoxys'?15:57;
      if(software)batch(set,canopy(type,seed,false,true),0,36,'wood');
      else {
        batch(set,canopy(type,seed,true),0,26,'wood');
        batch(set,canopy(type,seed,false),26,620,'wood');
      }
    }
    for(const point of flowerPlan(world)){
      const {geometry,flowers,perch}=chuquiraga(point.seed,software);
      const mesh=specimen(geometry,point,'Chuquiraga · flower lookout','chuquiraga-shrub','shrub',software?18:76);
      const project=v=>v.applyMatrix4(mesh.matrix);
      shrubs.push({...point,mesh,perch:project(perch),flowers:flowers.map(project)});
    }
    const beds=bedPlan(world,level);
    for(const type of [buttercup,milfoil]){
      const near=beds.filter(b=>b.type===type && b.detail);
      const sprigs=[waterSprig(type,87,software),waterSprig(type,13,software)];
      near.forEach((p,i)=>specimen(sprigs[i%2],p,'Illincocha · '+type,type,'shore',software?14:41));
      const set=beds.filter(b=>b.type===type && !b.detail);
      batch(set,waterSprig(type,25,true),0,software?12:34,'shore');
    }
    const tucshi=plants.filter(p=>p.type==='gynoxys');
    layout={trees:Object.fromEntries(plan.map(t=>[t.id,t])),shrubs,
      stats:{tucshi:tucshi.length+2,meanHeight:+(tucshi.reduce((s,p)=>s+p.h,0)/tucshi.length).toFixed(2),
        quishuar:plants.length-tucshi.length+1,flowerShrubs:shrubs.length,waterPatches:beds.length}};
    return layout;
  }
  function update(position,enabled,quality) {
    const active=enabled && (position.x-2115)**2+(position.z+2285)**2+(position.y-level)**2 < (software?270:820)**2;
    if(!active){group.visible=false;return;}
    prepare();
    if(group.visible && version===quality.version &&
      (lastX-position.x)**2+(lastY-position.y)**2+(lastZ-position.z)**2<2.25)return;
    lastX=position.x;lastY=position.y;lastZ=position.z;version=quality.version;
    group.visible=true;
    const {share,lod}=quality;
    for(const item of fine){
      item.mesh.visible=share[item.layer]>0 && distance2(item.mesh.position,position)<item.range;
    }
    for(const {mesh,items,from,to,layer} of batches) {
      const n=Math.ceil(items.length*share[layer]);
      const low=from*lod*lod,high=to*(to>200**2?1:lod*lod);
      let count=0;
      for(let i=0;i<n;i++){
        const p=items[i],d=distance2(p,position);
        if(d>=low && d<high)mesh.setMatrixAt(count++,p.matrix);
      }
      mesh.count=count;
      mesh.visible=count>0;
      if(count){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();}
    }
  }
  function* photoTargets(camera) {
    if(!group.visible||!world.vegetationEnabled)return;
    for(const {mesh,id} of locations){
      if(!mesh.visible || mesh.position.distanceToSquared(camera.position)>46**2)continue;
      const s=plantSubject(id),plant=notebookPlant(s.id);
      const sphere=mesh.geometry.boundingSphere;
      const center=mesh.localToWorld(sphere.center.clone());
      yield {species:{...s,local:plant.local,notes:plant.mark},activity:showsFlowers(id)?'Flowering':'In leaf',
        origin:'Field',objects:[mesh],center,radius:sphere.radius*mesh.scale.x,backgroundPlant:true};
    }
  }
  // Only offer the magnifier looking towards the lake from the near shore.
  // At normal zoom the tiny stems sit below the optical centre.
  function shallowsInView(camera,point){
    if(!group.visible || !world.vegetationEnabled || camera.position.y>level+5)return false;
    for(const {mesh,id} of locations){
      if(id!==milfoil || !mesh.visible || mesh.position.distanceToSquared(camera.position)>13**2)continue;
      point.copy(mesh.position).project(camera);
      if(Math.abs(point.x)<1 && Math.abs(point.z)<1 && Math.abs(point.y)<1)return true;
    }
    return false;
  }
  return {row,group,level,update,prepare,photoTargets,shallowsInView,
    get stats(){return layout?.stats;},
    diagnostics:()=>({...layout?.stats,active:group.visible,
      instances:batches.reduce((sum,b)=>sum+(group.visible?b.mesh.count:0),0),
      specimens:group.visible?fine.filter(x=>x.mesh.visible).length:0})};
}
