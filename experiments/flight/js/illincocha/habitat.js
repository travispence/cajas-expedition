import { Group, InstancedMesh, Mesh, Object3D, Vector3 } from '../../vendor/three.module.js';
import { notebookPlant, plantSubject, showsFlowers } from '../../botanical/plants.js';
import {rootRank} from '../vegetation/quality.js';
import {forestMaterial,wrapBark} from '../foliar-material.js';
import {bendGrove} from '../llaviucu/bough-wind.js';
import {bedLace,bedUniforms,bendSprigs} from './water-motion.js';
import { marginMesh, waterline } from './waterline.js';
import { lakeId } from './site.js';
import { canopy, focalTree, woodPlan } from './wood.js';
import { flowerPlan, chuquiraga } from './flowers.js';
import { bedPlan, buttercup, milfoil, waterSprig } from './shallows.js';

const species={gynoxys:'gynoxys-corymbs',quishuar:'quishuar',quinua:'polylepis-3d'};
const distance2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;

// Keep the extra work local. The field and Canvas renderer share the exact
// contact points. Geometry lives under vegetationGroup for normal disposal.
export function createIllincocha(world,software,atlas,motion,bindSway) {
  const lake=world.lakes.find(l=>l.sourceId===lakeId);
  if(!lake)return;
  const row=(lake.index+.5)/world.lakes.length;
  const group=new Group();
  group.name='Illincocha · south grove and shallows';
  group.visible=false;
  world.vegetationGroup.add(group);

  const level=lake.worldY;
  const water=world.waterGroup?.children.find(m=>m.material?.uniforms?.uMilfoilRow)?.material.uniforms;
  const currents=software?null:bedUniforms(water,motion);
  const mineral=water?.uLakeStone;
  const packed={value:null};
  let layout,material,aquatic,grove,lastX=Infinity,lastY=0,lastZ=0,version;
  const fine=[],batches=[],locations=[],shrubs=[],sprigs=[];
  let waterSubject,film,laceShapes,sheet,surface,print=false;
  const waterCache=new Map();
  const dummy=new Object3D();
  let magnified;
  const axis=new Vector3(),offset=new Vector3();
  const plantCache=new Map();
  const coating=layer=>layer==='shore'?aquatic:layer==='wood'?grove:material;
  function specimen(shape,at,label,id,layer,range) {
    if(!software)wrapBark(shape);
    const mesh=new Mesh(shape,coating(layer));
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
    if(id)locations.push({mesh,id,sphere:shape.boundingSphere});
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
    wrapBark(geometry);
    const mesh=new InstancedMesh(geometry,coating(layer),items.length);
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
    material=forestMaterial(world,atlas);
    grove=world.boughs&&bindSway?bendGrove(forestMaterial(world,atlas),world.boughs,bindSway):material;
    aquatic=software?material:bendSprigs(forestMaterial(world,atlas),currents);
    const {plan,plants}=woodPlan(world);
    for(const t of plan) {
      const id=species[t.type];
      specimen(focalTree(t,software),t,'Illincocha · '+t.id,id,'wood',software?19:120);
    }
    for(const p of plants)p.size=p.h/3.9;
    for(const type of ['gynoxys','quishuar']){
      const set=plants.filter(p=>p.type===type);
      const seeds=type==='gynoxys'?[15,61,127]:[57,113];
      if(software)batch(set,canopy(type,seeds[0],false,true),0,36,'wood');
      else {
        // Keep the thinning order within each cohort. Both viewing ranges
        // use the same roots, seed and heading. The stand still has the
        // sampled count and mean height from the original layout.
        for(const [i,seed] of seeds.entries()){
          const cohort=set.filter(p=>Math.floor(rootRank(p.x-78.141,p.z+175.35)*seeds.length)===i);
          if(!cohort.length)continue;
          batch(cohort,canopy(type,seed,true),0,26,'wood');
          batch(cohort,canopy(type,seed,false),26,620,'wood');
        }
      }
    }
    for(const point of flowerPlan(world)){
      const {geometry,flowers,perch}=chuquiraga(point.seed,software);
      const mesh=specimen(geometry,point,'Chuquiraga · flower lookout','chuquiraga-shrub','shrub',software?18:76);
      const project=v=>v.applyMatrix4(mesh.matrix);
      shrubs.push({...point,mesh,body:geometry,perch:project(perch),flowers:flowers.map(project)});
    }
    const beds=bedPlan(world,level);
    for(const type of [buttercup,milfoil]){
      const near=beds.filter(b=>b.type===type && b.detail);
      const seeds=[87,13];
      const bodies=seeds.map(seed=>waterSprig(type,seed,software));
      if(type===milfoil && mineral && !software)laceShapes=bodies;
      near.forEach((p,i)=>{
        const body=bodies[i%2];
        const mesh=specimen(body,p,'Illincocha · '+type,type,'shore',software?14:41);
        if(!software)sprigs.push({mesh,body,type,seed:seeds[i%2]});
      });
      const set=beds.filter(b=>b.type===type && !b.detail);
      batch(set,waterSprig(type,25,true),0,software?12:34,'shore');
    }
    const tucshi=plants.filter(p=>p.type==='gynoxys');
    layout={trees:Object.fromEntries(plan.map(t=>[t.id,t])),shrubs,
      stats:{tucshi:tucshi.length+2,meanHeight:+(tucshi.reduce((s,p)=>s+p.h,0)/tucshi.length).toFixed(2),
        quishuar:plants.length-tucshi.length+1,flowerShrubs:shrubs.length,waterPatches:beds.length}};
    return layout;
  }
  function inspect(camera,quality){
    // The nearer eye can be on a feeding spur far from the bush centre.
    // Keep the original photo volume and animate against the same targets.
    let best,score=Infinity;
    if(!software&&camera?.fov<=(magnified?26:21)&&quality.share.shrub>0&&!quality.simple&&quality.extra!==false){
      camera.getWorldDirection(axis);
      for(const bush of shrubs){
        const d2=camera.position.distanceToSquared(bush.mesh.position);
        if(d2>42**2)continue;
        const hit=p=>{
          offset.subVectors(p,camera.position);
          const d=offset.dot(axis);
          if(d<=.05)return;
          const miss=offset.addScaledVector(axis,-d).length();
          const field=Math.max(.16,d*Math.tan(camera.fov*Math.PI/360));
          const candidate=miss/field+.011*d-(magnified===bush ? .16 : 0);
          if(miss<1.1*field+.13 && candidate<score){best=bush;score=candidate;}
        };
        hit(bush.perch);
        for(const p of bush.flowers)hit(p);
      }
    }
    if(magnified===best)return;
    if(magnified)magnified.mesh.geometry=magnified.body;
    magnified=best;
    if(!best)return;
    let detail=plantCache.get(best.seed);
    if(!detail){
      detail=chuquiraga(best.seed,false,true).geometry;
      wrapBark(detail);
    }
    plantCache.delete(best.seed);
    plantCache.set(best.seed,detail);
    best.mesh.geometry=detail;
    while(plantCache.size>2){
      const oldest=plantCache.keys().next().value;
      plantCache.get(oldest).dispose();plantCache.delete(oldest);
    }
  }
  // Promote just the photographed bed. Its original sphere stays in
  // locations so the change in sampling cannot move the camera target.
  // Up to four shapes (two seeds per species) are created on demand.
  function inspectWater(camera,quality){
    let best,score=Infinity;
    if(!software&&camera?.fov<=(waterSubject?16:13)&&quality.share.shore>0&&!quality.simple&&quality.extra!==false){
      camera.getWorldDirection(axis);
      for(const q of sprigs){
        const {position,scale}=q.mesh;
        offset.subVectors(position,camera.position);
        const d=offset.dot(axis);
        if(d<.05||d>22)continue;
        const miss=offset.addScaledVector(axis,-d).length();
        const field=d*Math.tan(camera.fov*Math.PI/360);
        const radius=q.body.boundingSphere.radius*scale.x;
        const candidate=miss+.02*d-(q===waterSubject?.12:0);
        if(miss<field*1.4+radius&&candidate<score){best=q;score=candidate;}
      }
    }
    if(waterSubject===best)return;
    if(waterSubject)waterSubject.mesh.geometry=waterSubject.body;
    if(film)film.visible=false;
    waterSubject=best;
    if(!best)return;
    if(!waterCache.has(best.body)){
      const margin=waterline();
      const geometry=waterSprig(best.type,best.seed,false,true,margin);
      wrapBark(geometry);
      waterCache.set(best.body,{geometry,contact:margin.geometry(geometry,best.body)});
    }
    const {geometry,contact}=waterCache.get(best.body);
    best.mesh.geometry=geometry;
    if(!film){
      film=marginMesh(world,contact,currents);
      group.add(film);
    }
    film.geometry=contact;
    film.matrix.copy(best.mesh.matrix);
    film.matrixWorldNeedsUpdate=true;
    film.visible=true;
  }
  function clearLace(){
    if(!sheet)return;
    sheet.dispose();
    sheet=null;
    water.uLakeStone=mineral;
    packed.value=null;
    water.uBedDetail.value=0;
    surface.removeEventListener('webglcontextrestored',clearLace);
  }
  function imprint(renderer){
    if(!mineral)return;
    if(print && !sheet){
      sheet=bedLace(renderer,laceShapes,mineral.value);
      packed.value=sheet.texture;
      surface=renderer.domElement;
      surface.addEventListener('webglcontextrestored',clearLace);
    }
    water.uLakeStone=print?packed:mineral;
    water.uBedDetail.value=print?1:0;
  }
  function dispose(){
    inspectWater(null);
    clearLace();
    if(film){
      group.remove(film);
      film.material.dispose();
      film=undefined;
    }
    for(const {geometry,contact} of waterCache.values()){
      geometry.dispose();contact.dispose();
    }
    waterCache.clear();
    if(magnified)magnified.mesh.geometry=magnified.body;
    magnified=undefined;
    for(const shape of plantCache.values())shape.dispose();
    plantCache.clear();
  }
  function update(position,enabled,quality,camera) {
    const active=enabled && (position.x-2115)**2+(position.z+2285)**2+(position.y-level)**2 < (software?270:820)**2;
    if(!active){print=false;group.visible=false;if(magnified)inspect(null,quality);if(waterSubject)inspectWater(null);return;}
    prepare();
    print=laceShapes && quality.share.shore>0 && !quality.simple &&
      (position.x-2115)**2+(position.z+2285)**2+(position.y-level)**2<235**2;
    inspect(camera,quality);
    inspectWater(camera,quality);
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
    for(const {mesh,id,sphere} of locations){
      if(!mesh.visible || mesh.position.distanceToSquared(camera.position)>46**2)continue;
      const s=plantSubject(id),plant=notebookPlant(s.id);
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
  return {row,group,level,update,prepare,imprint,dispose,photoTargets,shallowsInView,
    get stats(){return layout?.stats;},
    diagnostics:()=>({...layout?.stats,active:group.visible,inspection:magnified?.seed??null,
      instances:batches.reduce((sum,b)=>sum+(group.visible?b.mesh.count:0),0),
      specimens:group.visible?fine.filter(x=>x.mesh.visible).length:0})};
}
