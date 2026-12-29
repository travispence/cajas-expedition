import * as THREE from '../vendor/three.module.js';
import { plantSubject, showsFlowers } from '../botanical/plants.js';
import { addBrushContact } from './brush-contact.js';
import { plantWind } from './landscape-weather.js';
import { loadPlantGeometry } from './plant-geometry.js';
import {cuticle} from './plant-cuticle.js';
import {puyaFleece} from './optical-puya.js';
import {inspectionCache,inspectionSite,specimenSurface,opticalBark} from './optical-plants.js';
import { treeHabit } from './plant-art.js';
import { blendModels } from './foliar-material.js';

// Illustrative associations within the simulator's existing terrain classifications.
const associations = {
  subnival: ['gentianella-globito','gentianella-cerastioides','valeriana-microphylla'],
  open: ['puya-clava-herculis','chuquiraga-shrub','lupine-shrub','orthrosanthus-fan','eryngium-humile','gentianella-globito'],
  meadow: ['orthrosanthus-fan','lupine-shrub','gentianella-hyssopifolia','pedicularis-incurva','gentianella-cerastioides','valeriana-microphylla'],
  wet: ['pinguicula-rosettes','gentianella-cerastioides','pedicularis-incurva','eryngium-humile','gentianella-globito'],
  cushions: ['plantago-rigida','plantago-rigida','firmoss','pinguicula-rosettes','gentianella-cerastioides','eryngium-humile'],
  montane: ['forest-fern','forest-fern','vallea','oreocallis-racemes','epidendrum-canes','salvia'],
  margin: ['salvia','vallea','barnadesia','oreocallis-racemes','forest-fern','barnadesia'],
  woodland: ['polylepis-3d','gynoxys-corymbs','berberis-shrub','brachyotum-bells','oreocallis-racemes','epidendrum-canes','gaultheria-shoots'],
  scrub: ['chuquiraga-shrub','brachyotum-bells','gaultheria-shoots','berberis-shrub','oreocallis-racemes','valeriana-microphylla','gynoxys-corymbs'],
};
const data = new URL('../data/flora/',import.meta.url);
const MAX_SITES=1500;
const rootUp=new THREE.Vector3(0,1,0);

const shrubs = new Set(['salvia','vallea','barnadesia','chuquiraga-shrub','lupine-shrub','berberis-shrub','gynoxys-corymbs',
  'brachyotum-bells','oreocallis-racemes','gaultheria-shoots','valeriana-microphylla']);

export function createWildFlora({parent, software, scatter, habitatAt, ground, hash, cuts, canvasSites, canvasTrees, canvasHabit=treeHabit, light = material => material,sampleCoverage,qualityState,colonyGround,activity,wind,brush,barkMaps}) {
  const group=new THREE.Group();
  group.name='Wild páramo flora';
  parent.add(group);
  const leafMaterial=new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,side:THREE.DoubleSide,roughness:1});
  const cardMaterial=new THREE.MeshBasicMaterial({alphaTest:.27,side:THREE.DoubleSide});
  const bloom={value:new THREE.Vector4(0,0,0,-1)};
  // The free visitor also lands outside the habitat lens. A full gust
  // would move these centimetre-wide bells farther than a whole leg.
  // Ease out the old host before bracing a different stem on approach.
  const brace={value:new THREE.Vector3()};
  let support=0;
  function gripVisitor(site,dt){
    if(software||!wind)return;
    const b=brace.value;
    if(!support&&site)b.set(site.x,site.z,0);
    const hold=site&&site.x===b.x&&site.z===b.y;
    support=THREE.MathUtils.clamp(support+(hold?dt:-dt)*2,0,1);
    b.z=THREE.MathUtils.smoothstep(support,0,1);
  }
  // Keep the observed flower registered with the visitor's bill and lens.
  // Nearby leaves yield to the same body and foot contacts as meadow grass.
  if(!software && wind)leafMaterial.onBeforeCompile=shader=>{
    addBrushContact(shader,brush);
    Object.assign(shader.uniforms,{uBloom:bloom,uBrace:brace,uPetalClock:wind,uWindGain:wind.gain});
    shader.vertexShader=plantWind(shader,wind)+'uniform vec4 uBloom;uniform vec3 uBrace;uniform float uPetalClock;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 stem=instanceMatrix[3].xyz;
        bool study=uBloom.w>=0. && distance(stem.xz,uBloom.xz)<.02;
        if(study){
          float pollen=uBloom.w*smoothstep(.09,.49,position.y);
          vColor.rgb=mix(vColor.rgb,vec3(1.,.71,.28),.12*pollen);
        }else{
          float t=clamp(position.y,0.,1.6);
          transformed.xz+=bendInWind(stem.xz,uPetalClock,windGust(stem.xz,uPetalClock))*.041*t*t;
          transformed=bendForHiker(transformed,stem,mat3(modelMatrix*instanceMatrix),.27);
          if(uBrace.z>0. && distance(stem.xz,uBrace.xy)<.02)
            transformed=mix(transformed,position,uBrace.z);
        }
      `);
  };
  const closeMaterial=specimenSurface(false),spikeMaterial=specimenSurface(false);
  closeMaterial.onBeforeCompile=spikeMaterial.onBeforeCompile=leafMaterial.onBeforeCompile;
  if(!software){
    blendModels(leafMaterial,sampleCoverage,true);
    light(leafMaterial,{facets:true});
    light(closeMaterial,{facets:true});
    light(spikeMaterial,{facets:true});
    cuticle(closeMaterial,wind?.wetness);
    puyaFleece(spikeMaterial);
    if(barkMaps)opticalBark(closeMaterial,barkMaps);
  }
  const materials=[leafMaterial,cardMaterial,closeMaterial,spikeMaterial], models=new Map(), formsById=new Map();
  const transform=new THREE.Object3D(), normal=new THREE.Vector3();
  const closeTrees=software && canvasTrees?.map(geometry=>new THREE.Mesh(geometry,leafMaterial));
  let atlas, stamps, cards, tiles, pending=false, retryAt=0, disposed=false, revision=0, renderedRevision=-1;
  let sites=[], visible=[], originX=Infinity, originZ=Infinity, previous=new THREE.Vector3(Infinity,Infinity,Infinity);
  let specimen,lastVersion=-1,choice,inspection,shown;
  const close=inspectionCache({onReady:()=>{revision++;}});
  let visibleForms=[];
  const frustum=new THREE.Frustum(), projection=new THREE.Matrix4(), bounds=new THREE.Sphere();
  const previousRotation=new THREE.Quaternion();
  let lastAspect=0,lastFov=0, lastQuality='', meshTriangles=0;
  // How much of each plant shows, while its card and its model trade places
  const shares=n=>new THREE.InstancedBufferAttribute(new Float32Array(n),1).setUsage(THREE.DynamicDrawUsage);
  let settling=false;
  function stand(mesh,share){
    const i=mesh.count++;
    mesh.setMatrixAt(i,transform.matrix);
    mesh.geometry.attributes.stand?.setX(i,share);
    return {mesh,instance:i};
  }
  function buildCards(image) {
    const texture=new THREE.Texture(image);
    texture.colorSpace=THREE.SRGBColorSpace; texture.needsUpdate=true;
    cardMaterial.map=texture;
    cardMaterial.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec2 atlasCell;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\n vMapUv = (vMapUv + atlasCell) / vec2('+atlas.columns+'.0,'+atlas.rows+'.0);');
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>', `
        vec4 mvPosition=modelViewMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
        mvPosition.xy += position.xy * vec2(instanceMatrix[0][0],instanceMatrix[1][1]);
        mvPosition.xyz += mat3(modelViewMatrix)*vec3(instanceMatrix[1].x,0.,instanceMatrix[1].z)*position.y;
        gl_Position=projectionMatrix*mvPosition;`);
    };
    blendModels(cardMaterial,sampleCoverage,true);
    light(cardMaterial);
    const quad=new THREE.PlaneGeometry(1,1).translate(0,.375,0);
    tiles=new THREE.InstancedBufferAttribute(new Float32Array(MAX_SITES*2),2);
    quad.setAttribute('atlasCell',tiles);
    quad.setAttribute('stand',shares(MAX_SITES));
    cards=new THREE.InstancedMesh(quad,cardMaterial,MAX_SITES);
    cards.frustumCulled=false; cards.count=0; group.add(cards);
  }
  async function loadAtlas() {
    pending=true;
    try {
      const image=new Image(); image.src=new URL('plants.webp',data).href;
      const [metadata]=await Promise.all([fetch(new URL('forms.json',data)).then(r=>{
        if(!r.ok)throw Error('Wild flora manifest: '+r.status);
        return r.json();
      }),image.decode()]);
      if(disposed)return;
      atlas=metadata;
      atlas.forms.forEach((form,tile)=>{
        form.tile=tile;
        if(!formsById.has(form.id))formsById.set(form.id,[]);
        formsById.get(form.id)[form.variant]=form;
      });
      if(software) {
        const canvas=document.createElement('canvas');
        canvas.width=image.width; canvas.height=image.height;
        const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
        stamps=atlas.forms.map(({tile})=>ctx.getImageData(tile%atlas.columns*atlas.cell,
          Math.floor(tile/atlas.columns)*atlas.cell,atlas.cell,atlas.cell).data);
      } else buildCards(image);
      revision++;
    } catch(error) {
      atlas=null;pending=false;retryAt=performance.now()+30000;
      console.warn('Wild flora artwork unavailable.',error);
    }
  }
  function loadForm(form) {
    if(models.has(form))return;
    models.set(form,null);
    const url=form.file ? new URL(form.file,data) : form.variant ? new URL(form.id+'.glb',data) : new URL('../../../examples/plants/'+form.id+'/model.glb',import.meta.url);
    loadPlantGeometry(url).then(geometry=>{
      if(disposed){geometry.dispose();return;}
      if(software){
        models.set(form,new THREE.Mesh(geometry,leafMaterial));
        revision++;
        return;
      }
      geometry.setAttribute('stand',shares(16));
      const mesh=new THREE.InstancedMesh(geometry,leafMaterial,16);
      mesh.count=0; mesh.frustumCulled=false; group.add(mesh);
      models.set(form,mesh); revision++;
    }).catch(error=>console.warn('Using plant artwork for '+form.id,error));
  }
  function fieldSites(cx,cz,radius,visit,buffer){
    // The scatter callback is also used for the world's native vegetation. It excludes paths,
    // water and protruding rocks before testing habitat and the seeded patch density.
    scatter(cx,cz,radius,4.1,(px,pz,i,roll,y,cell)=>{
      const density=qualityState?.density.flower??1;
      if(density<1 && hash(px*16+423,pz*31+105)>=density)return;
      if(roll>.48)return;
      const habitat=habitatAt(i,px,pz);
      if(!habitat)return;
      const patchX=Math.floor(px/13),patchZ=Math.floor(pz/13);
      const pool=associations[habitat];
      const species=pool[Math.floor(hash(patchX+61,patchZ+973)*pool.length)];
      const variant=Number(hash(px+72,pz+81)>.5);
      const form=formsById.get(species)[variant];
      visit({x:px,y,z:pz,form,turn:hash(px+27,pz-62)*Math.PI*2,
        scale:.78+hash(px-421,pz+167)*.45,flip:hash(px+18,pz+48)>.5?-1:1});
      const tuft=species==='firmoss',mat=species==='plantago-rigida';
      if((density<=1 && !tuft && !mat) || !cell || !colonyGround || buffer===0 ||
        species==='polylepis-3d' || species==='puya-clava-herculis' || (px-cx)**2+(pz-cz)**2>75**2)return;
      // Colonies echo their parent, including the atlas variant. Younger
      // stems appear on one side of a patch, with solitary plants between.
      if(!cell.shoots){
        const shoots=cell.shoots=[],seed=hash(px*7-18,pz*7+24);
        // Root the shoots just outside the rosettes. The partner stays
        // with the parent even on low settings. Reject open water, paths,
        // rock and the far side of the wetland boundary independently.
        if(tuft || (mat && seed<.5)){
          const angle=seed*2*Math.PI;
          const x=px+Math.sin(angle)*.56,z=pz+Math.cos(angle)*.56;
          const height=colonyGround(x,z,habitat);
          if(height!==undefined && Math.abs(height-y)<.15){
            const partner=formsById.get(tuft?'plantago-rigida':'firmoss')[1-variant];
            shoots.push({x,y:height,z,form:partner,turn:angle,scale:.86+.19*seed,flip:1,shoot:true,rank:-1});
          }
        }
        const count=seed<.24?0:shrubs.has(species)?(form.side>.72?1:2):2+Math.floor(seed*8);
        for(let j=0;j<count;j++){
          const angle=seed*6.28+2.39996*(j+(tuft||mat?1:0)),amount=hash(px*12+j,pz*8-91);
          const d=(.46+Math.sqrt(j+.2)*.39)*(.47+form.side*.64);
          const x=px+Math.sin(angle)*d,z=pz+Math.cos(angle)*d;
          const y=colonyGround(x,z,habitat);
          if(y===undefined)continue;
          shoots.push({x,y,z,form,turn:angle,scale:.62+.38*amount,flip:amount<.48?-1:1,shoot:true,rank:j+seed});
        }
      }
      for(const s of cell.shoots)if(s.rank<density-1)visit(s);
    },buffer);
  }
  function scatterSites(x,z) {
    originX=Math.round(x/16)*16;originZ=Math.round(z/16)*16;sites=[];
    fieldSites(originX,originZ,77,s=>sites.push(s));
    if(software)canvasSites?.(originX,originZ,(id,x,y,z,height,turn)=>{
      const form=formsById.get(id)[Number(hash(x+81,z+37)>.5)];
      sites.push({x,y,z,form,turn,scale:height/(form.side*.8),flip:turn>Math.PI?-1:1,landscape:true});
    });
  }
  function flowerNear({x,z},range=22){
    if(!atlas)return;
    let best,score=Infinity;
    function candidate(s){
      if(s.landscape || s.shoot || !showsFlowers(s.form.id) || cuts?.cutAt(s))return;
      const d=Math.hypot(s.x-x,s.z-z);
      const cost=d+3/Math.min(1,s.form.side*s.scale);
      if(d<range && cost<score){best=s;score=cost;}
    }
    if(Math.hypot(x-originX,z-originZ)+range<76)sites.forEach(candidate);
    else fieldSites(x,z,range,candidate,0);
    return best;
  }
  // Select three contrasting petal tips on the actual growth form. Cache in
  // model space, then apply exactly the slope and turn used to draw the root.
  const tips=new Map();
  function flowers(s){
    const {form}=s;
    const geo=models.get(form)?.geometry;
    if(!geo){
      const r=s.scale*form.side;
      return [-.09,.09,0].map((u,i)=>new THREE.Vector3(s.x+u*r,s.y+(.7+i*.04)*r,s.z));
    }
    if(!tips.has(form)){
      const pos=geo.attributes.position, col=geo.attributes.color, choices=[];
      const top=geo.boundingBox.max.y;
      for(let i=0;i<pos.count;i++){
        const height=pos.getY(i)/top;
        if(height<.48)continue;
        const r=col.getX(i),g=col.getY(i),b=col.getZ(i);
        const hue=Math.max(b-g,r-g,.5*Math.min(r,g,b));
        const score=height+Math.min(1.4,2.5*hue);
        choices.push({i,score});
      }
      choices.sort((a,b)=>b.score-a.score);
      const points=[];
      for(const {i} of choices){
        const point=new THREE.Vector3().fromBufferAttribute(pos,i);
        if(points.every(p=>p.distanceTo(point)>.115*form.side))points.push(point);
        if(points.length===3)break;
      }
      if(!points.length)points.push(new THREE.Vector3(0,top,0));
      tips.set(form,points);
    }
    setTransform(s);
    const points=tips.get(form);
    return [0,1,2].map(i=>points[i%points.length].clone().applyMatrix4(transform.matrix));
  }
  function setTransform(s){
    transform.position.set(s.x,s.y,s.z);transform.quaternion.identity();
    if(s.form.side<.65 || s.form.id==='plantago-rigida'){
      normal.set(ground(s.x-.1,s.z)-ground(s.x+.1,s.z),.2,ground(s.x,s.z-.1)-ground(s.x,s.z+.1)).normalize();
      transform.quaternion.setFromUnitVectors(rootUp,normal);
    }
    transform.rotateY(s.turn); transform.scale.setScalar(s.scale);transform.updateMatrix();
  }
  function focus(s){
    if(s!==specimen)previous.x=Infinity;
    specimen=s;
    if(!software){
      if(s)bloom.value.set(s.x,s.y,s.z,0);
      else bloom.value.w=-1;
      return;
    }
    if(s && s.form.triangles<24000)loadForm(s.form);
  }
  function plantModel(s){
    if(!specimen || s.form!==specimen.form || Math.hypot(s.x-specimen.x,s.z-specimen.z)>.01)return;
    const mesh=models.get(s.form);
    if(!mesh)return;
    setTransform(s);
    mesh.position.copy(transform.position);
    mesh.scale.copy(transform.scale);
    mesh.quaternion.copy(transform.quaternion);
    return mesh;
  }
  function visitPlants(x,z,range,visit){
    if(!group.visible)return;
    for(const site of sites){
      if((site.x-x)**2+(site.z-z)**2>range*range)continue;
      const id=site.form.id;
      if(id==='polylepis-3d')visit({...site,height:site.form.side*site.scale*.8},'tree');
      else if(shrubs.has(id))visit(site,'bush');
    }
  }
  // These local reference points stay on one canonical seed even after
  // promotion. Include the highest visible flower tissue as well as the
  // green body. Identical neighbouring bushes can then be told apart.
  const samples=new WeakMap(),testPoint=new THREE.Vector3(),testMatrix=new THREE.Matrix4();
  function reticleGap(site){
    const geo=models.get(site.form)?.geometry;
    if(!geo)return;
    let points=samples.get(geo);
    const {position:p,color:c}=geo.attributes;
    if(!points){
      points=[];
      const stride=Math.max(1,Math.round(p.count/230));
      let best=-Infinity,tip;
      for(let i=0;i<p.count;i++){
        const r=c.getX(i),g=c.getY(i),b=c.getZ(i);
        const score=p.getY(i)/Math.max(.001,geo.boundingBox.max.y)+Math.min(1.4,2.5*Math.max(b-g,r-g,.5*Math.min(r,g,b)));
        if(score>best){best=score;tip=i;}
        if(i%stride===0)points.push(i);
      }
      if(tip!==undefined)points.push(tip);
      samples.set(geo,points);
    }
    setTransform(site);
    testMatrix.multiplyMatrices(projection,transform.matrix);
    let best=4;
    for(const i of points){
      testPoint.fromBufferAttribute(p,i).applyMatrix4(testMatrix);
      const {x,y,z}=testPoint;
      if(z< -1||z>1)continue;
      const d=x*x*lastAspect*lastAspect+y*y;
      if(d<best)best=d;
    }
    return Math.sqrt(best);
  }
  function update(camera, enabled, quality, dt=0) {
    group.visible=enabled;
    if(!enabled){visible.length=0;visibleForms.length=0;previous.x=Infinity;return;}
    if(!atlas){if(!pending && performance.now()>=retryAt)loadAtlas();return;}
    if(specimen && activity){
      const memory=activity(specimen.x,specimen.z);
      bloom.value.w=memory?Math.max(...memory.pollen):0;
    }
    const eye=camera.position;
    if(qualityState && lastVersion!==qualityState.version){
      if(lastVersion!==-1)originX=Infinity;
      previous.x=Infinity;
      lastVersion=qualityState.version;
    }
    const tight=camera.fov<25;
    const viewStable=previous.distanceToSquared(eye)<(tight?.008:1) &&
      Math.abs(previousRotation.dot(camera.quaternion))>(tight?.999998:.99985);
    if(viewStable && !settling && renderedRevision===revision && lastFov===camera.fov && lastAspect===camera.aspect && lastQuality===quality)return;
    if(Math.abs(eye.x-originX)>16 || Math.abs(eye.z-originZ)>16)scatterSites(eye.x,eye.z);
    previous.copy(eye);renderedRevision=revision;lastFov=camera.fov;lastQuality=quality;
    const zoom=1/Math.tan(camera.fov*Math.PI/360);
    previousRotation.copy(camera.quaternion);lastAspect=camera.aspect;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    visible=[];
    for(const s of sites) {
      const d=Math.hypot(s.x-eye.x,s.y-eye.y,s.z-eye.z);
      const cover=s.form.side*s.scale*zoom/Math.max(.1,d);
      if(d>110 || cover<.003 || s.shoot && d>48)continue;
      // Pad the view by the motion tolerated above, so turns never expose an empty strip.
      bounds.center.set(s.x,s.y,s.z);bounds.radius=s.form.side*s.scale+1+d*.04;
      if(!frustum.intersectsSphere(bounds))continue;
      // Small plants at the walker's feet must survive the mesh budget
      // alongside a broad cushion. The geometry and the pixel cutoff stay
      // true to scale. Only their place in the loading queue changes.
      s.cover=cover;
      s.priority=cover+Math.max(0,3.6-d)*.36;
      visible.push(s);
    }
    visible.sort((a,b)=>b.priority-a.priority);
    if(visible.length>MAX_SITES)visible.length=MAX_SITES;
    visibleForms=[...new Set(visible.map(s=>s.form.id+'/'+s.form.variant))];
    if(software)return;
    cards.count=0;meshTriangles=0;
    if(inspection)inspection.count=0;
    shown=null;
    for(const mesh of models.values())if(mesh)mesh.count=0;
    choice=inspectionSite(visible,camera,specimen,choice,cuts,reticleGap);
    const detailed=close.request(choice?.form.id,choice?.form.variant);
    const lod=qualityState?.lod??1;
    const detail=specimen || camera.fov<=35;
    const budget=detail?195000:quality==='low'?40000:quality==='high'?Math.round(102000*lod):70000;
    let reserved=0;
    settling=false;
    for(const s of visible) {
      const form=s.form;
      let model=null;
      s.twin=null;
      if(s===choice || (s.cover>(detail?.057:.076/lod) && reserved+form.triangles<=budget)){
        reserved+=form.triangles;
        loadForm(form);
        let mesh=models.get(form);
        // Even under a tight lens the original body owns attachment
        // points. Only the draw instance is exchanged. Preserve shutter
        // hiding, cut and regrowth through the ordinary group and IDs.
        const promote=mesh && s===choice && detailed;
        if(promote){
          if(!inspection){
            inspection=new THREE.InstancedMesh(detailed,closeMaterial,1);
            // The constructor allocates a full pool. Start it empty so
            // the first visit is visible even in a stationary viewfinder.
            inspection.count=0;
            inspection.name='Flower under observation';
            inspection.frustumCulled=false;
            group.add(inspection);
          }
          inspection.geometry=detailed;
          inspection.material=detailed.attributes.puyaSurface?spikeMaterial:closeMaterial;
          shown=form.id+'/'+form.variant;
          mesh=inspection;
        }
        if(mesh && mesh.count<mesh.instanceMatrix.count){
          model=mesh;
          meshTriangles+=promote?detailed.index.count/3:form.triangles;
        }
      }
      // Never trade a card for its model on one frame. The arriving one is
      // whole by half way, and only then does the other start to thin.
      const goal=Number(!!model),was=s.solid??goal;
      s.solid=dt>0?THREE.MathUtils.clamp(was+(goal?dt:-dt)*2.6,0,1):goal;
      if(s.solid!==goal){
        settling=true;
        const plain=models.get(form);
        if(!model && plain && plain.count<plain.instanceMatrix.count)model=plain;
      }
      let solid=null;
      if(model && s.solid>0){
        setTransform(s);
        solid=stand(model,Math.min(1,2*s.solid));
        Object.assign(s,solid);
      }
      if(solid && s.solid===1)continue;
      const size=form.side*s.scale*(s.shoot ? Math.min(1,(48-Math.hypot(s.x-eye.x,s.y-eye.y,s.z-eye.z))*.115):1);
      transform.position.set(s.x,s.y,s.z);transform.quaternion.identity();transform.scale.set(s.flip*size,size,1);transform.updateMatrix();
      tiles.setXY(cards.count,form.tile%atlas.columns,atlas.rows-1-Math.floor(form.tile/atlas.columns));
      const card=stand(cards,solid?Math.min(1,2-2*s.solid):1);
      if(solid && goal)s.twin=card;
      else{s.twin=solid;Object.assign(s,card);}
    }
    // A turn can reorder the entire pool. Keep that upload when a cut also
    // changes a single instance before the next draw.
    for(const mesh of group.children){
      if(!mesh.count)continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
      mesh.instanceMatrix.needsUpdate=true;
      const share=mesh.geometry.attributes.stand;
      if(!share)continue;
      share.clearUpdateRanges();
      share.addUpdateRange(0,mesh.count);
      share.needsUpdate=true;
    }
    if(cards.count){
      tiles.clearUpdateRanges();
      tiles.addUpdateRange(0,2*cards.count);
      tiles.needsUpdate=true;
    }
  }
  // A single instanced mesh can draw several different plants. Remove only the
  // chosen instance for the shutter's visibility check, then put it back.
  function hideSite(site) {
    if (software) {
      site.photoHidden = true;
      return () => { site.photoHidden = false; };
    }
    // While a card and its model trade places, both are on screen.
    const drawn = [{ mesh: site.mesh, instance: site.instance }, site.twin].filter(Boolean).map(({ mesh, instance }) => {
      const original = new THREE.Matrix4();
      mesh.getMatrixAt(instance, original);
      mesh.setMatrixAt(instance, new THREE.Matrix4().makeScale(0, 0, 0));
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.needsUpdate = true;
      return { mesh, instance, original };
    });
    return () => {
      for (const { mesh, instance, original } of drawn) {
        mesh.setMatrixAt(instance, original);
        mesh.instanceMatrix.needsUpdate = true;
      }
      // The temporary write changed the buffer version. Restore the upright
      // transforms before the cut system rebinds any neighbouring plants.
      revision++;
    };
  }
  // In a close crop the woody centre can be off screen. Sample the actual
  // visible model, including the unfurling crozier on the forest fern. A
  // fern remains ineligible for nectar visits. The shutter still hides the
  // individual and requires enough changed pixels in the photograph.
  const subjectPoints=new WeakMap();
  function frameFlower(site,camera,matrix,center){
    if(camera.fov>35)return;
    const id=site.form.id;
    const petal=['vallea','salvia','barnadesia'].includes(id);
    const fern=id==='forest-fern';
    if(site!==choice&&(!petal&&!fern||camera.position.distanceToSquared(center)>64))return;
    const p=center.clone().project(camera);
    if(!petal&&!fern&&Math.max(Math.abs(p.x),Math.abs(p.y))<.75)return;
    const geo=site.mesh.geometry;
    const {position,color}=geo.attributes;
    if(!position||!color)return;
    let subset=subjectPoints.get(geo);
    if(!subset){
      const step=Math.max(1,Math.floor(position.count/480));
      subset=[];
      for(let i=0;i<position.count;i++){
        if(petal&&color.getZ(i)<color.getY(i)+.08)continue;
        if(fern&&position.getY(i)<.46)continue;
        if(!petal&&!fern&&i%step!==0)continue;
        subset.push(i);
      }
      if(subset.length>640){
        const all=subset;
        subset=Array.from({length:640},(_,i)=>all[Math.floor(i*all.length/640)]);
      }
      subjectPoints.set(geo,subset);
    }
    let best=Math.hypot(p.x*camera.aspect,p.y),index=-1;
    const clip=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(matrix);
    for(const i of subset){
      p.fromBufferAttribute(position,i).applyMatrix4(clip);
      if(Math.abs(p.z)>1||Math.abs(p.x)>1||Math.abs(p.y)>1)continue;
      const d=Math.hypot(p.x*camera.aspect,p.y);
      if(d<best){best=d;index=i;}
    }
    if(index!==-1)center.fromBufferAttribute(position,index).applyMatrix4(matrix);
  }
  function* photoTargets(camera) {
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const matrix = new THREE.Matrix4();
    for (const site of visible) {
      if(site.landscape || cuts?.cutAt(site))continue;
      const species = plantSubject(site.form.id);
      if (!species) continue;
      const side = site.form.side * site.scale;
      let center, radius;
      if (!software && site.mesh !== cards) {
        site.mesh.getMatrixAt(site.instance, matrix);
        const bound = (models.get(site.form)?.geometry??site.mesh.geometry).boundingSphere;
        center = bound.center.clone().applyMatrix4(matrix);
        radius = bound.radius * site.scale;
        frameFlower(site,camera,matrix,center);
      } else {
        center = new THREE.Vector3(site.x, site.y, site.z).addScaledVector(up, side * .375);
        radius = side * .72;
      }
      yield { species, center, radius, origin: 'Field', hide: () => hideSite(site) };
    }
  }
  return {
    materials,update,photoTargets,visitPlants,flowerNear,flowers,focus,gripVisitor,plantModel,meshes:group.children,closeTrees,canvasHabit,
    get studiedFlower(){return specimen;},
    get inspectedPlant(){return group.visible&&shown?choice:null;},
    get visible(){return visible;},get stamps(){return stamps;},get cell(){return atlas?.cell;},
    stats(){return {sites:visible.length,forms:visibleForms.slice(),inspection:group.visible?shown:null,
      meshTriangles:group.visible?meshTriangles:0, sprites:software?visible.length:group.visible?cards?.count||0:0};},
    dispose(){disposed=true;close.dispose();cardMaterial.map?.dispose();for(const mesh of group.children){
        if(mesh!==inspection)mesh.geometry.dispose();
        mesh.dispose();
      }
      if(software)for(const mesh of models.values())mesh?.geometry.dispose();
      materials.forEach(m=>m.dispose());parent.remove(group);},
  };
}

// Canvas uses the same atlas, ground anchors and depth buffer as the landscape.
export function drawWildFlora(target,camera,m,sx,sy,shade,paintActors) {
  const flora=target.world.wildFlora;
  if(!flora?.stamps || !flora.visible.length)return;
  const colors=new Map(), cell=flora.cell;
  for(const s of flora.visible){
    if(s.photoHidden)continue;
    const cut=target.world.plantCuts.cutAt(s);
    const model=!cut && flora.plantModel(s);
    if(model){paintActors(model,true);continue;}
    // A close trunk needs actual depth when the player looks past a fork
    // or chops it down. Reuse one model per habit for the nearby trees.
    if(s.landscape && s.form.id==='polylepis-3d' && flora.closeTrees &&
        Math.hypot(s.x-camera.position.x,s.y-camera.position.y,s.z-camera.position.z)<13){
      if(cut?.scale===0)continue;
      const tree=flora.closeTrees[flora.canvasHabit(s.x,s.z)];
      tree.position.set(s.x,s.y,s.z);
      tree.quaternion.identity();
      if(cut?.tilt)tree.quaternion.setFromAxisAngle(cut.axis,cut.tilt);
      tree.rotateY(s.turn);
      tree.scale.setScalar(s.form.side*s.scale*.8*(cut?.scale??1));
      paintActors(tree,true);
      continue;
    }
    const d=-(m[2]*s.x+m[6]*s.y+m[10]*s.z+m[14]);
    if(d<=Math.max(.3,camera.near,(target.fieldFocus??0)-.65))continue;
    const inv=1/d, side=s.form.side*s.scale*sy*inv;
    const lean=cut?.tilt??0;
    const w=side*(cut?.width??1);
    const h=side*(cut?.scale??1)*Math.max(.12,Math.cos(lean));
    if(h<1 || w<1)continue;
    const shift=lean ? side*cut.scale*Math.sin(lean)*(m[0]*-cut.axis.z+m[8]*cut.axis.x) : 0;
    const left=target.centerX+(m[0]*s.x+m[4]*s.y+m[8]*s.z+m[12])*sx*inv-w*.5;
    const top=target.centerY-(m[1]*s.x+m[5]*s.y+m[9]*s.z+m[13])*sy*inv-h*.875;
    const endY=Math.min(target.height,Math.ceil(top+h));
    const stamp=flora.stamps[s.form.tile];
    for(let y=Math.max(0,Math.ceil(top));y<endY;y++){
      const v=(y-top)/h, row=Math.min(cell-1,Math.floor(v*cell))*cell;
      const start=left+shift*(.875-v), endX=Math.min(target.width,Math.ceil(start+w));
      for(let x=Math.max(0,Math.ceil(start));x<endX;x++){
        const pixel=y*target.width+x;
        if(inv<=target.depth[pixel])continue;
        const u=Math.min(cell-1,Math.floor((x-start)*cell/w));
        const j=(row+(s.flip<0?cell-1-u:u))*4;
        if(stamp[j+3]<72)continue;
        const key=(stamp[j]>>3)<<10|(stamp[j+1]>>3)<<5|stamp[j+2]>>3;
        if(!colors.has(key))colors.set(key,shade([stamp[j],stamp[j+1],stamp[j+2]],[0,1,0],false,50));
        target.pixels[pixel]=colors.get(key);target.depth[pixel]=inv;
      }
    }
  }
}
