import {
  DoubleSide, DynamicDrawUsage, Frustum, Group, InstancedMesh, Matrix4,
  Mesh, MeshBasicMaterial, Quaternion, Sphere, Vector3,
} from '../../vendor/three.module.js';
import { notebookPlant, plantSubject } from '../../botanical/plants.js';
import { valleyBounds } from './geography.js';
import { stops } from './site.js';
import { makeValleyPlant } from './flora.js';
import { createValleyPlots, plantLookouts } from './forest-plan.js';

function forestMaterial(world,atlas,bindSway) {
  // The shared sheet supplies the distant cut-out leaf clusters. Only
  // mature bark gets the existing repeating wood and lichen textures.
  // Modelled flowers and leaves keep their own pigment.
  const material=new MeshBasicMaterial({
    side:DoubleSide,vertexColors:true,toneMapped:false,
    map:atlas??null,alphaTest:atlas?.isTexture ? .26 : 0,
  });
  if(atlas){
    const maps=world.barkMaps;
    material.customProgramCacheKey=()=>'valley-'+Boolean(maps)+'-'+Boolean(bindSway);
    material.onBeforeCompile=shader=>{
      if(bindSway){
        bindSway(shader);
        // Above the highest feeding spur, sway in phase with the native
        // canopy. The shared shader handles shelter and reduced motion.
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          #ifdef USE_INSTANCING
            if(position.y>4.){
              vec3 crown=transformed;
              swayCrown(crown,instanceMatrix[3].xz);
              transformed.xz+=(crown.xz-transformed.xz)*5.*smoothstep(4.,11.,position.y);
            }
          #endif
        `);
      }
      let bark='';
      if(maps){
        shader.uniforms.valleyBark={value:maps.bark};
        shader.uniforms.valleyMoss={value:maps.moss};
        shader.vertexShader='varying vec2 vTimber;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
          #include <uv_vertex>
          vTimber=vec2(8.*uv.x-1.,position.y*1.37+position.x*.53+position.z*.61);
        `);
        shader.fragmentShader='uniform sampler2D valleyBark,valleyMoss; varying vec2 vTimber;\n'+shader.fragmentShader;
        bark=`
          if(vMapUv.x>.125){
            vec3 grain=texture2D(valleyBark,vTimber).rgb;
            vec3 moss=texture2D(valleyMoss,vTimber*vec2(1.8,1.17)).rgb;
            vec3 bark=diffuseColor.rgb*(.44+3.4*grain.g)+.14*grain;
            float cover=smoothstep(.17,.32,moss.g+.09*grain.g);
            diffuseColor.rgb=mix(bark,moss,.73*cover);
          }
        `;
      }
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        if(vMapUv.x>=0.&&vMapUv.x<.125){
          vec4 texel=texture2D(map,vMapUv);
          diffuseColor*=texel;
          diffuseColor.rgb*=1.+.55*(1.-texel.a)/max(.45,texel.a);
        }
      `).replace('#include <color_fragment>','#include <color_fragment>\n'+bark);
    };
  }
  world.lightPlants(material,{leaf:.69,facets:true});
  return material;
}

// Branch rings mirror the bark around the stem. On an odd-sided ring the
// two points opposite the seam have the same U, stretching one column of
// the bark map across an entire face. Give that face the unused end strip.
function wrapBark(geometry) {
  const {uv}=geometry.attributes;
  for(let i=1;i<uv.count;i++){
    const u=uv.getX(i);
    if(u>.1875&&u===uv.getX(i-1)&&uv.getY(i)===uv.getY(i-1))uv.setX(i,1.988/8);
  }
}

// Pool only shapes that reach the lens. The canvas painter needs ordinary
// meshes. WebGL shares a single instanced draw per species, seed and detail.
function nursery(world,group,software,atlas,bindSway) {
  const material=forestMaterial(world,atlas,bindSway),forms=new Map();
  let built=0,pending=false;
  function model(p,level) {
    const variant=!p.stop&&p.rank<.4&&level>0?1:0;
    const key=p.id+':'+level+':'+variant;
    let form=forms.get(key);
    if(form)return form;
    // Build the actual contact plants right away. During first entry, grow
    // the surrounding stand from inexpensive silhouettes over several frames.
    if(!p.stop&&level>0&&built>=2){
      pending=true;
      return model(p,0);
    }
    if(level>0)built++;
    const {geometry}=makeValleyPlant(p.id,155+variant*371,level,software);
    if(!software)wrapBark(geometry);
    form={geometry,level,triangles:geometry.index.count/3,pool:[],count:0};
    forms.set(key,form);
    return form;
  }
  function draw(p,form) {
    const {geometry,pool}=form;
    const slot=software?form.count:0;
    let mesh=pool[slot];
    if(!mesh){
      mesh=software?new Mesh(geometry,material):new InstancedMesh(geometry,material,384);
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
      mesh.setMatrixAt(form.count,p.matrix);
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
    for(const mesh of group.children)if(mesh.visible){
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
      mesh.instanceMatrix.needsUpdate=true;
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
  put(absent);
  return ()=>put(p.matrix);
}

const ranges={tree:81,shrub:34,log:32,vine:34,epiphyte:23,fern:23,wetland:23,herb:23};
const distant=new Vector3(Infinity,Infinity,Infinity);
export function createValleyForest(world,software,atlas,bindSway) {
  const group=new Group();
  group.name='Llaviucu · San Antonio forest and valley floor';
  group.visible=false;
  world.vegetationGroup.add(group);
  const {west,east,north,south}=valleyBounds;
  const previous=distant.clone(),rotation=new Quaternion(),frustum=new Frustum();
  const projection=new Matrix4(),bounds=new Sphere();
  let layout,plots,collection,lastVersion,lastFov,lastAspect;
  const featured=[],visible=[],shade=[];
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
        triangles=0;
      }
      group.visible=false;
      return;
    }
    if(group.visible&&!collection.pending&&lastVersion===quality.version&&previous.distanceToSquared(eye)<.36&&
      (!camera||lastFov===camera.fov&&lastAspect===camera.aspect&&Math.abs(rotation.dot(camera.quaternion))>.9999))return;
    prepare();
    group.visible=true;
    previous.copy(eye);
    lastVersion=quality.version;
    if(camera){
      rotation.copy(camera.quaternion);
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
    visible.sort((a,b)=>Number(!!b.stop)-Number(!!a.stop)||a.order-b.order);
    pass++;
    let count=0;
    for(const p of visible){
      if(p.host&&p.host.branches!==pass)continue;
      const size=Math.max(p.form.height,p.form.radius)*p.size;
      const coverage=zoom*size/Math.max(.3,p.distance);
      let level;
      if(software)level=p.stop?1:0;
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
      instances:visible.length,draws:group.visible?group.children.filter(m=>m.visible).length:0,
      plants:[...new Set(visible.map(p=>p.id))]};
  }
  return {group,update,prepare,guidePlant,photoTargets,diagnostics,roots};
}
