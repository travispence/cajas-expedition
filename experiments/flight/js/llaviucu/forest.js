import {
  Color, DynamicDrawUsage, Frustum, Group, InstancedMesh, Matrix4,
  Mesh, Quaternion, Ray, Sphere, Vector3,
} from '../../vendor/three.module.js';
import { notebookPlant, plantSubject } from '../../botanical/plants.js';
import { valleyBounds } from './geography.js';
import { stops } from './site.js';
import {scaffold,taper} from './arbor-growth.js';
import { makeValleyPlant, valleyFlora, floraAnchors } from './flora.js';
import { rootRank } from '../vegetation/quality.js';
import { createValleyPlots, plantLookouts } from './forest-plan.js';

import {forestMaterial,wrapBark} from '../foliar-material.js';
export {forestMaterial,wrapBark};

// A root keeps its scaffold from the far layer through inspection. Rank
// determines thinning, so a different, salted coordinate decides form.
const watchSeed=155;
export function valleySeed(p){
  if(p.stop)return watchSeed;
  const count=p.form.kind==='tree'?4:2;
  return watchSeed+371*Math.floor(count*rootRank(p.z+23.173,p.x-19.912));
}

// Pool only shapes that reach the lens. The canvas painter needs ordinary
// meshes. WebGL shares a single instanced draw per species, seed and detail.
function nursery(world,group,software,atlas,bindSway) {
  const material=forestMaterial(world,atlas,bindSway),forms=new Map();
  const tint=new Color(),offset=new Matrix4();
  const close=new Map();
  let built=0,pending=false;
  function model(p,level) {
    const seed=valleySeed(p);
    const key=p.id+':'+level+':'+seed;
    let form=forms.get(key);
    if(form){
      if(level===3){close.delete(key);close.set(key,form);}
      return form;
    }
    // Build the actual contact plants right away. During first entry, grow
    // the surrounding stand from inexpensive silhouettes over several frames.
    if(!p.stop&&level>0&&level<3&&built>=2){
      pending=true;
      // Hold the best already-grown scaffold when entering a denser plot.
      return forms.get(p.id+':1:'+seed)??model(p,0);
    }
    if(level>0)built++;
    // Non-station roots sharing the watch seed also share its mesh.
    const {geometry}=makeValleyPlant(p.id,seed,level,software,seed!==watchSeed);
    if(!software)wrapBark(geometry);
    form={geometry,level,triangles:geometry.index.count/3,pool:[],count:0};
    forms.set(key,form);
    if(level===3)close.set(key,form);
    return form;
  }
  function draw(p,form) {
    const {geometry,pool}=form;
    const slot=software?form.count:0;
    let mesh=pool[slot];
    if(!mesh){
      mesh=software?new Mesh(geometry,material):new InstancedMesh(geometry,material,form.level===3?2:384);
      mesh.name='Llaviucu · '+p.id;
      mesh.matrixAutoUpdate=false;
      mesh.receiveShadow=true;
      if(!software){
        // Per-plant culling already happened against this camera.
        mesh.frustumCulled=false;
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      }
      pool.push(mesh);
      group.add(mesh);
    }
    if(software)mesh.matrix.copy(p.matrix);
    else {
      if(form.count>=mesh.instanceMatrix.count)return false;
      if(form.level===3){
        // A Float32 at Llaviucu's easting advances in steps of 0.98 mm.
        // Beads, veins, moss and toes can be smaller. Translate the
        // inspection batch in JS precision, so the GPU sees only short
        // local offsets. Wildlife and survey anchors stay in world space.
        if(!form.count){
          mesh.matrix.makeTranslation(p.x,p.y,p.z);
          mesh.matrixWorldNeedsUpdate=true;
        }
        const origin=mesh.matrix.elements;
        offset.copy(p.matrix);
        for(let i=12;i<=14;i++)offset.elements[i]-=origin[i];
        mesh.setMatrixAt(form.count,offset);
      }else mesh.setMatrixAt(form.count,p.matrix);
      // Mild coherent differences in exposure at the stand boundary and
      // between stems. Keep field exemplars at the reference pigmentation.
      const sun=p.stop?0:.55*Math.sin(.18*p.x+.091*p.z)+.45*(2*p.rank-1);
      mesh.setColorAt(form.count,tint.setRGB(1+.16*sun,1+.09*sun,1-.045*sun));
      mesh.count=form.count+1;
    }
    p.slot=form.count++;
    p.mesh=mesh;
    mesh.visible=true;
    return true;
  }
  function reset(){
    pending=false;built=0;
    for(const form of forms.values())form.count=0;
    for(const mesh of group.children)mesh.visible=false;
  }
  function flush(){
    if(software)return;
    // Each new stop may introduce a different subject. Keep a bounded
    // working set and release GPU attributes when leaving older sites.
    for(const [key,form] of close){
      if(close.size<=8)break;
      if(form.count)continue;
      for(const mesh of form.pool){group.remove(mesh);mesh.dispose();}
      form.geometry.dispose();
      forms.delete(key);close.delete(key);
    }
    for(const mesh of group.children)if(mesh.visible){
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
      mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor.clearUpdateRanges();
      mesh.instanceColor.addUpdateRange(0,mesh.count*3);
      mesh.instanceColor.needsUpdate=true;
    }
  }
  return {model,draw,reset,flush,get pending(){return pending;}};
}

// Hide exactly this root for the shutter's second exposure. Moving the
// whole batch would falsely credit flowers hidden behind neighbouring plants.
const absent=new Matrix4().makeScale(0,0,0);
function hide(p) {
  const {mesh,slot}=p;
  if(!mesh.visible)return null;
  if(!mesh.isInstancedMesh){
    mesh.visible=false;
    return ()=>{mesh.visible=true;};
  }
  function put(matrix){
    mesh.setMatrixAt(slot,matrix);
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.needsUpdate=true;
  }
  // Restore the exact local transform, including a rebased inspection.
  const saved=new Matrix4();
  mesh.getMatrixAt(slot,saved);
  put(absent);
  return ()=>put(saved);
}

const ranges={tree:81,shrub:34,log:32,vine:34,epiphyte:23,fern:23,wetland:23,herb:23};
const distant=new Vector3(Infinity,Infinity,Infinity);
const anchors=new Map(valleyFlora.map(p=>{
  const contacts=floraAnchors(p.id);
  const points=Object.values(contacts).flat();
  // The nectar watch frames the flight between perch and pendant flower.
  // At 24× both anchors approach the edge of the frame. The bird is over
  // the same vine, even when a shrub farther back falls under the reticle.
  if(p.kind==='vine'&&contacts.perches.length&&contacts.flowers.length)
    points.push(contacts.perches[0].clone().lerp(contacts.flowers[0],.5));
  return [p.id,points];
}));

// Small local volumes in metres, following botany-epiphytes.js. Leave
// the middle of the moss cushion clear of the orchid's pseudobulbs at
// the same fork. The lichen hangs below its anchor. No mesh is built
// merely to find the subject.
const mountedTissue={
  orchid:[[0,.048,0,.04],[0,.125,0,.078],[0,.185,0,.12],
    [.12,.15,.063,.056],[.165,.181,.081,.046],[.189,.229,.087,.04]],
  bromeliad:[[0,.025,0,.067],[0,.132,0,.13],[0,.204,0,.204],
    [.016,.31,.04,.1],[.04,.421,.065,.082]],
  moss:[[0,-.023,0,.036]],
  lichen:[[0,-.061,0,.07],[0,-.19,0,.09],[0,-.306,0,.061]],
};

// Score the direction to living tissue, not just a tree's root. A camera
// looking down a leaf at a frog should resolve both the blade and its stem.
// Select at most one tree and one smaller subject, never the entire stand.
function inspection(){
  const ray=new Vector3(),point=new Vector3(),v=new Vector3();
  // A view through a low fork may miss the root, crown and every animal
  // marker. Test the sightline against the two tapered leaders themselves.
  // Only the four forms used by the nursery are cached for each species.
  const leaders=new Map(),sight=new Ray(new Vector3(),ray);
  const from=new Vector3(),to=new Vector3(),nearest=new Vector3();
  function trunkScore(p,aperture){
    let state=valleySeed(p);
    const key=p.id+':'+state;
    let stem=leaders.get(key);
    if(!stem){
      stem=scaffold(p.form,()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296),true);
      leaders.set(key,stem);
    }
    let score=Infinity;
    for(let j=0;j<stem.axes.length;j++){
      const axis=stem.axes[j],width=taper[j];
      from.copy(axis[0]).applyMatrix4(p.matrix);
      for(let i=1;i<axis.length;i++){
        to.copy(axis[i]).applyMatrix4(p.matrix);
        const miss=Math.sqrt(Math.max(0,sight.distanceSqToSegment(from,to,point,nearest)));
        const t=v.subVectors(point,sight.origin).dot(ray);
        if(t>.01){
          const f=from.distanceTo(nearest)/from.distanceTo(to);
          const r=stem.r*p.size*(width[i-1]*(1-f)+width[i]*f);
          score=Math.min(score,Math.max(0,miss-r)/(t*aperture+r)+t*.003+.018);
        }
        from.copy(to);
      }
    }
    return score;
  }
  let tree,plant;
  function select(visible,camera,eye,lod,probe=false){
    let topTree,topPlant,woodScore=Infinity,leafScore=Infinity;
    if(camera && camera.fov<=(tree||plant?26:21) && lod>.65){
      camera.getWorldDirection(ray);
      sight.origin.copy(eye);
      const aperture=Math.tan(camera.fov*Math.PI/360);
      function alignment(r,extent=0){
        v.subVectors(point,eye);
        const t=v.dot(ray);
        if(t<=0)return Infinity;
        const axis=Math.sqrt(Math.max(0,v.lengthSq()-t*t));
        return Math.max(0,axis-extent)/(t*aperture+r)+t*.003;
      }
      for(const p of visible){
        if(p.distance>46||p.form.kind==='log')continue;
        const wood=p.form.kind==='tree';
        const h=p.form.height*p.size,w=p.form.radius*p.size;
        if(Math.max(h,w)<.28*aperture*p.distance)continue;
        point.set(p.x,p.y+h*.51,p.z);
        let score=alignment(wood?w*.68:w*.58)+.26;
        for(const local of anchors.get(p.id)){
          point.copy(local).applyMatrix4(p.matrix);
          score=Math.min(score,alignment(.075));
        }
        if(p.host&&mountedTissue[p.id]){
          for(const [x,y,z,r] of mountedTissue[p.id]){
            point.set(x,y,z).applyMatrix4(p.matrix);
            score=Math.min(score,alignment(.022*p.size,r*p.size));
          }
        }
        // Within a few strides a single shaft can fill the view. Yield
        // that preference to flowers, perches and forks farther down a
        // longer sightline. Do not scan trunk segments across the stand.
        if(wood&&p.distance<16){
          const bias=Math.max(0,p.distance-8)/8;
          score=Math.min(score,trunkScore(p,aperture)+bias*bias);
        }
        if(p===tree||p===plant)score*=.77;
        if(score>1.12)continue;
        if(wood && score<woodScore){topTree=p;woodScore=score;}
        if(!wood && score<leafScore){topPlant=p;leafScore=score;}
      }
    }
    if(probe)return !!(plant?.host||topPlant?.host)&&plant!==topPlant;
    tree=topPlant?.host??topTree;
    plant=topPlant;
  }
  return {select,chosen:p=>p===plant||p===tree};
}
export function createValleyForest(world,software,atlas,bindSway) {
  const group=new Group();
  group.name='Llaviucu · San Antonio forest and valley floor';
  group.visible=false;
  world.vegetationGroup.add(group);
  const {west,east,north,south}=valleyBounds;
  const previous=distant.clone(),rotation=new Quaternion(),frustum=new Frustum();
  const probeEye=distant.clone(),probeRotation=new Quaternion();
  let garden=false;
  const projection=new Matrix4(),bounds=new Sphere();
  let layout,plots,collection,lastVersion,lastFov,lastAspect;
  const featured=[],visible=[],shade=[];
  const focus=inspection(),examined=[];
  let triangles=0,pass=0;
  function prepare(){
    if(!layout){
      layout=plantLookouts(world,stops);
      featured.push(...Object.values(layout).flat());
      plots=createValleyPlots(world,stops,layout);
      collection=nursery(world,group,software,atlas,bindSway);
    }
    return layout;
  }
  // A visit from a page in the journal can be for the host tree, an
  // epiphyte or another plant beside it. Aim at that specimen. The lens
  // still has to establish visibility and the player makes the exposure.
  function guidePlant(key,id){
    const p=prepare()[key]?.find(p=>'plant:'+p.id===id && p.form.kind!=='log');
    if(!p)return;
    const {geometry}=collection.model(p,software?1:2);
    return {aim:specimenCenter(p,geometry),hint:p.form.hint};
  }
  function specimenCenter(p,geometry){
    if(p.aim && p.form.kind!=='tree')return p.aim.clone();
    return geometry.boundingSphere.center.clone().applyMatrix4(p.matrix);
  }
  function update(eye,enabled,quality,camera) {
    if(!enabled||eye.x<west-120||eye.x>east+120||eye.z<north-120||eye.z>south+120||
       eye.y-world.sampleBase(eye.x,eye.z)>300){
      if(group.visible){
        plots.clear();
        visible.length=shade.length=0;
        examined.length=0;
        focus.select([]);
        triangles=0;
      }
      group.visible=false;
      return;
    }
    if(group.visible&&!collection.pending&&lastVersion===quality.version&&previous.distanceToSquared(eye)<.36&&
      (!camera||lastFov===camera.fov&&lastAspect===camera.aspect&&Math.abs(rotation.dot(camera.quaternion))>.9999)){
      // The usual 1.62° pan threshold can cross most of a 24× frame.
      // Check the existing visible list at a finer interval near a mount.
      // Rebuild the stand only when the inspection subject changes.
      if(!garden||!camera||camera.fov>21||quality.lod<=.65)return;
      const step=Math.min(1,camera.fov/18)**2;
      if(probeEye.distanceToSquared(eye)<.0064*step&&
        Math.abs(probeRotation.dot(camera.quaternion))>1-.0001*step)return;
      probeEye.copy(eye);probeRotation.copy(camera.quaternion);
      if(!focus.select(visible,camera,eye,quality.lod,true))return;
    }
    prepare();
    group.visible=true;
    previous.copy(eye);
    lastVersion=quality.version;
    if(camera){
      rotation.copy(camera.quaternion);
      probeEye.copy(eye);probeRotation.copy(camera.quaternion);
      lastAspect=camera.aspect;
      lastFov=camera.fov;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    const {share,lod}=quality;
    const reach=software?.38:Math.min(1.22,quality.reach??1);
    const detail=camera?.fov<=35;
    const budget=software?5200:Math.round((detail?134000:79000)*lod);
    const zoom=detail?Math.min(4,70/camera.fov):1;
    collection.reset();
    visible.length=shade.length=0;
    triangles=0;
    function consider(p){
      const {x,y,z,form,size,layer,host,rank,stop}=p;
      if(!(share[layer]>0)||(!stop&&rank>=share[layer]))return;
      if(host&&(!(share.wood>0)||(!stop&&host.rank>=share.wood)))return;
      const d=Math.hypot(x-eye.x,y-eye.y,z-eye.z);
      const reachHere=stop?(p.perches.length?290:software?28:64):ranges[form.kind]*reach;
      if(d>reachHere)return;
      if(!software&&d<64&&(form.kind==='tree'||form.kind==='log'))shade.push(p);
      const h=form.height*size;
      if(camera){
        bounds.center.set(x,y+h*.5,z);
        // Include the motion tolerated above and overhanging branches.
        bounds.radius=Math.hypot(form.radius*size,h*.62)+1.1+d*.045;
        if(!frustum.intersectsSphere(bounds))return;
      }
      p.distance=d;
      p.order=host?Math.hypot(host.x-eye.x,host.y-eye.y,host.z-eye.z)+.001:d;
      visible.push(p);
    }
    featured.forEach(consider);
    function inView(x,z){
      // A 24 m plot, its hillside relief and the uppermost crowns.
      bounds.center.set(x,world.sampleBase(x,z)+7,z);
      bounds.radius=38;
      return frustum.intersectsSphere(bounds);
    }
    if(quality.extra!==false&&eye.y-world.sampleBase(eye.x,eye.z)<120)
      plots.visit(eye,[81*reach,34*reach,23*reach],consider,camera?inView:null);
    else plots.clear();
    // A flower growing on a branch needs that particular branch to exist.
    // Spend the near budget on its host before trying to draw the epiphyte.
    focus.select(visible,software?null:camera,eye,lod);
    examined.length=0;
    garden=false;
    visible.sort((a,b)=>Number(focus.chosen(b))-Number(focus.chosen(a))||Number(!!b.stop)-Number(!!a.stop)||a.order-b.order);
    pass++;
    let count=0;
    for(const p of visible){
      if(p.host&&p.host.branches!==pass)continue;
      const size=Math.max(p.form.height,p.form.radius)*p.size;
      const coverage=zoom*size/Math.max(.3,p.distance);
      let level;
      if(software)level=p.stop?1:0;
      else if(focus.chosen(p))level=3;
      else if(p.stop&&p.distance<27)level=2;
      else if(p.stop&&p.perches.length)level=1;
      else if(p.distance<17*lod*zoom&&coverage>.24/lod)level=2;
      else level=coverage>.075/lod?1:0;
      if(!p.stop&&triangles>=budget)level=0;
      let model=collection.model(p,level);
      if(!p.stop){
        while(level>0&&triangles+model.triangles>budget)model=collection.model(p,--level);
        if(software&&triangles+model.triangles>budget)continue;
      }
      if(!collection.draw(p,model))continue;
      if(!software&&p.host&&p.distance<14)garden=true;
      if(model.level===3)examined.push(p.id);
      if(model.level&&p.form.kind==='tree')p.branches=pass;
      triangles+=model.triangles;
      visible[count++]=p;
    }
    visible.length=count;
    collection.flush();
  }

  // Share the terrain's existing ground-contact and projected-shade channels.
  // Stamp the actual roots, including those just behind the observer.
  function roots(markRoot){
    if(!group.visible)return;
    for(const p of shade){
      const {x,z,size,form}=p;
      if(form.kind==='tree'){
        const r=form.radius*size;
        markRoot(x,z,r*.58,.8);
        markRoot(x,z,r*1.16,.82,r*1.09,2);
      }else{
        for(let j=-2;j<=2;j++){
          const d=j*.65*size;
          markRoot(x+d*Math.cos(p.turn),z-d*Math.sin(p.turn),.64*size,.71);
        }
      }
    }
  }

  function* photoTargets(camera){
    if(!group.visible||!world.vegetationEnabled)return;
    const point=new Vector3();
    const best=new Map();
    for(const p of visible){
      if(p.distance>46||p.form.kind==='log')continue;
      const sphere=p.mesh.geometry.boundingSphere;
      const center=specimenCenter(p,p.mesh.geometry);
      const radius=sphere.radius*p.size;
      // A close-up of the feeding branch can leave the crown out of frame.
      // Keep the real plant's identity across instancing and LOD changes.
      if(p.perches?.length&&p.form.kind==='tree'){
        point.copy(center).project(camera);
        if(Math.abs(point.y)>.94)center.copy(p.perches[0]);
      }
      // Each shutter check re-renders the whole game. Offer the specimen
      // nearest the crosshair of each kind, not every leaf in a colony.
      point.copy(center).project(camera);
      if(Math.abs(point.z)>1||Math.abs(point.x)>1||Math.abs(point.y)>1)continue;
      const score=point.x**2+point.y**2;
      if(score<(best.get(p.id)?.score??Infinity))best.set(p.id,{p,center,radius,score});
    }
    for(const {p,center,radius} of [...best.values()].sort((a,b)=>a.score-b.score).slice(0,6)){
      const s=plantSubject(p.id),page=notebookPlant(s?.id);
      if(!s||!page)continue;
      const activity=p.form.flowers?'Flowering':p.id==='miconia'?'Fruiting':
        p.form.kind==='epiphyte'?'On bark':'In leaf';
      yield {species:{...s,local:page.local,notes:page.mark},activity,origin:'Field',objects:[p],center,radius,
        backgroundPlant:!(p.stop==='epiphyte'&&p.host),hide:()=>hide(p)};
    }
  }
  function diagnostics(){
    return {active:group.visible,tiles:plots?.size??0,triangles,
      instances:visible.length,draws:group.visible?group.children.filter(m=>m.visible).length:0,inspection:[...examined],
      plants:[...new Set(visible.map(p=>p.id))]};
  }
  return {group,update,prepare,guidePlant,photoTargets,diagnostics,roots};
}
