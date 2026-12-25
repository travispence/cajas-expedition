import * as THREE from '../vendor/three.module.js';
import { plantSubject } from '../botanical/plants.js';
import { loadPlantGeometry } from './plant-geometry.js';
import { treeHabit } from './plant-art.js';

// Illustrative associations within the simulator's existing terrain classifications.
const associations = {
  subnival: ['gentianella-globito','gentianella-cerastioides','valeriana-microphylla'],
  open: ['puya-clava-herculis','chuquiraga-shrub','lupine-shrub','orthrosanthus-fan','eryngium-humile','gentianella-globito'],
  meadow: ['orthrosanthus-fan','lupine-shrub','gentianella-hyssopifolia','pedicularis-incurva','gentianella-cerastioides','valeriana-microphylla'],
  wet: ['pinguicula-rosettes','gentianella-cerastioides','pedicularis-incurva','eryngium-humile','gentianella-globito'],
  woodland: ['polylepis-3d','gynoxys-corymbs','berberis-shrub','brachyotum-bells','oreocallis-racemes','epidendrum-canes','gaultheria-shoots'],
  scrub: ['chuquiraga-shrub','brachyotum-bells','gaultheria-shoots','berberis-shrub','oreocallis-racemes','valeriana-microphylla','gynoxys-corymbs'],
};
const data = new URL('../data/flora/',import.meta.url);
const MAX_SITES=1500;
const rootUp=new THREE.Vector3(0,1,0);

const shrubs = new Set(['chuquiraga-shrub','lupine-shrub','berberis-shrub','gynoxys-corymbs',
  'brachyotum-bells','oreocallis-racemes','gaultheria-shoots','valeriana-microphylla']);

export function createWildFlora({parent, software, scatter, habitatAt, ground, hash, cuts, canvasSites, canvasTrees, light = material => material}) {
  const group=new THREE.Group();
  group.name='Wild páramo flora';
  parent.add(group);
  const leafMaterial=new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,side:THREE.DoubleSide,roughness:1});
  const cardMaterial=new THREE.MeshBasicMaterial({alphaTest:.27,side:THREE.DoubleSide});
  if(!software)light(leafMaterial,{facets:true});
  const materials=[leafMaterial,cardMaterial], models=new Map(), formsById=new Map();
  const transform=new THREE.Object3D(), normal=new THREE.Vector3();
  const closeTrees=software && canvasTrees?.map(geometry=>new THREE.Mesh(geometry,leafMaterial));
  let atlas, stamps, cards, tiles, pending=false, retryAt=0, disposed=false, revision=0, renderedRevision=-1;
  let sites=[], visible=[], originX=Infinity, originZ=Infinity, previous=new THREE.Vector3(Infinity,Infinity,Infinity);
  let visibleForms=[];
  const frustum=new THREE.Frustum(), projection=new THREE.Matrix4(), bounds=new THREE.Sphere();
  const previousRotation=new THREE.Quaternion();
  let lastAspect=0,lastFov=0, lastQuality='', meshTriangles=0;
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
    light(cardMaterial);
    const quad=new THREE.PlaneGeometry(1,1).translate(0,.375,0);
    tiles=new THREE.InstancedBufferAttribute(new Float32Array(MAX_SITES*2),2);
    quad.setAttribute('atlasCell',tiles);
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
    const url=form.variant ? new URL(form.id+'.glb',data) : new URL('../../../examples/plants/'+form.id+'/model.glb',import.meta.url);
    loadPlantGeometry(url).then(geometry=>{
      if(disposed){geometry.dispose();return;}
      const mesh=new THREE.InstancedMesh(geometry,leafMaterial,16);
      mesh.count=0; mesh.frustumCulled=false; group.add(mesh);
      models.set(form,mesh); revision++;
    }).catch(error=>console.warn('Using plant artwork for '+form.id,error));
  }
  function scatterSites(x,z) {
    originX=Math.round(x/16)*16;originZ=Math.round(z/16)*16;sites=[];
    // The scatter callback is also used for the world's native vegetation. It excludes paths,
    // water and protruding rocks before testing habitat and the seeded patch density.
    scatter(originX,originZ,77,4.1,(px,pz,i,roll,y)=>{
      if(roll>.48)return;
      const habitat=habitatAt(i,px,pz);
      if(!habitat)return;
      const patchX=Math.floor(px/13),patchZ=Math.floor(pz/13);
      const pool=associations[habitat];
      const species=pool[Math.floor(hash(patchX+61,patchZ+973)*pool.length)];
      const variant=Number(hash(px+72,pz+81)>.5);
      const form=formsById.get(species)[variant];
      sites.push({x:px,y,z:pz,form,turn:hash(px+27,pz-62)*Math.PI*2,
        scale:.78+hash(px-421,pz+167)*.45,flip:hash(px+18,pz+48)>.5?-1:1});
    });
    if(software)canvasSites?.(originX,originZ,(id,x,y,z,height,turn)=>{
      const form=formsById.get(id)[Number(hash(x+81,z+37)>.5)];
      sites.push({x,y,z,form,turn,scale:height/(form.side*.8),flip:turn>Math.PI?-1:1,landscape:true});
    });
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
  function update(camera, enabled, quality) {
    group.visible=enabled;
    if(!enabled){visible.length=0;visibleForms.length=0;previous.x=Infinity;return;}
    if(!atlas){if(!pending && performance.now()>=retryAt)loadAtlas();return;}
    const eye=camera.position;
    const viewStable=previous.distanceToSquared(eye)<1 && Math.abs(previousRotation.dot(camera.quaternion))>.99985;
    if(viewStable && renderedRevision===revision && lastFov===camera.fov && lastAspect===camera.aspect && lastQuality===quality)return;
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
      if(d>110 || cover<.003)continue;
      // Pad the view by the motion tolerated above, so turns never expose an empty strip.
      bounds.center.set(s.x,s.y,s.z);bounds.radius=s.form.side*s.scale+1+d*.04;
      if(!frustum.intersectsSphere(bounds))continue;
      s.cover=cover; visible.push(s);
    }
    visible.sort((a,b)=>b.cover-a.cover);
    if(visible.length>MAX_SITES)visible.length=MAX_SITES;
    visibleForms=[...new Set(visible.map(s=>s.form.id+'/'+s.form.variant))];
    if(software)return;
    cards.count=0;meshTriangles=0;
    for(const mesh of models.values())if(mesh)mesh.count=0;
    const budget=quality==='low'?55000:quality==='high'?180000:100000;
    let reserved=0;
    for(const s of visible) {
      const form=s.form;
      if(s.cover>.065 && reserved+form.triangles<=budget){
        reserved+=form.triangles;
        loadForm(form);
        const mesh=models.get(form);
        if(mesh && mesh.count<mesh.instanceMatrix.count){
          transform.position.set(s.x,s.y,s.z);transform.quaternion.identity();
          if(form.side<.65){
            normal.set(ground(s.x-.1,s.z)-ground(s.x+.1,s.z),.2,ground(s.x,s.z-.1)-ground(s.x,s.z+.1)).normalize();
            transform.quaternion.setFromUnitVectors(rootUp,normal);
          }
          transform.rotateY(s.turn); transform.scale.setScalar(s.scale);transform.updateMatrix();
          s.mesh=mesh; s.instance=mesh.count;
          mesh.setMatrixAt(mesh.count++,transform.matrix);meshTriangles+=form.triangles;
          continue;
        }
      }
      const size=form.side*s.scale;
      transform.position.set(s.x,s.y,s.z);transform.quaternion.identity();transform.scale.set(s.flip*size,size,1);transform.updateMatrix();
      tiles.setXY(cards.count,form.tile%atlas.columns,atlas.rows-1-Math.floor(form.tile/atlas.columns));
      s.mesh=cards; s.instance=cards.count;
      cards.setMatrixAt(cards.count++,transform.matrix);
    }
    // A turn can reorder the entire pool. Keep that upload when a cut also
    // changes a single instance before the next draw.
    for(const mesh of group.children){
      if(!mesh.count)continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
      mesh.instanceMatrix.needsUpdate=true;
    }
    tiles.needsUpdate=true;
  }
  // A single instanced mesh can draw several different plants. Remove only the
  // chosen instance for the shutter's visibility check, then put it back.
  function hideSite(site) {
    if (software) {
      site.photoHidden = true;
      return () => { site.photoHidden = false; };
    }
    const { mesh, instance } = site, original = new THREE.Matrix4();
    mesh.getMatrixAt(instance, original);
    mesh.setMatrixAt(instance, new THREE.Matrix4().makeScale(0, 0, 0));
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.needsUpdate = true;
    return () => {
      mesh.setMatrixAt(instance, original);
      mesh.instanceMatrix.needsUpdate = true;
      // The temporary write changed the buffer version. Restore the upright
      // transforms before the cut system rebinds any neighbouring plants.
      revision++;
    };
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
        const bound = site.mesh.geometry.boundingSphere;
        center = bound.center.clone().applyMatrix4(matrix);
        radius = bound.radius * site.scale;
      } else {
        center = new THREE.Vector3(site.x, site.y, site.z).addScaledVector(up, side * .375);
        radius = side * .72;
      }
      yield { species, center, radius, origin: 'Field', hide: () => hideSite(site) };
    }
  }
  return {
    materials,update,photoTargets,visitPlants,meshes:group.children,closeTrees,
    get visible(){return visible;},get stamps(){return stamps;},get cell(){return atlas?.cell;},
    stats(){return {sites:visible.length,forms:visibleForms.slice(),
      meshTriangles:group.visible?meshTriangles:0, sprites:software?visible.length:group.visible?cards?.count||0:0};},
    dispose(){disposed=true;cardMaterial.map?.dispose();for(const mesh of group.children){mesh.geometry.dispose();mesh.dispose();}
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
    // A close trunk needs actual depth when the player looks past a fork
    // or chops it down. Reuse one model per habit for the nearby trees.
    if(s.landscape && s.form.id==='polylepis-3d' && flora.closeTrees &&
        Math.hypot(s.x-camera.position.x,s.y-camera.position.y,s.z-camera.position.z)<13){
      if(cut?.scale===0)continue;
      const tree=flora.closeTrees[treeHabit(s.x,s.z)];
      tree.position.set(s.x,s.y,s.z);
      tree.quaternion.identity();
      if(cut?.tilt)tree.quaternion.setFromAxisAngle(cut.axis,cut.tilt);
      tree.rotateY(s.turn);
      tree.scale.setScalar(s.form.side*s.scale*.8*(cut?.scale??1));
      paintActors(tree,true);
      continue;
    }
    const d=-(m[2]*s.x+m[6]*s.y+m[10]*s.z+m[14]);
    if(d<=.3)continue;
    const inv=1/d, side=s.form.side*s.scale*sy*inv;
    const lean=cut?.tilt??0;
    const w=side*(cut?.width??1);
    const h=side*(cut?.scale??1)*Math.max(.12,Math.cos(lean));
    if(h<1 || w<1)continue;
    const shift=lean ? side*cut.scale*Math.sin(lean)*(m[0]*-cut.axis.z+m[8]*cut.axis.x) : 0;
    const left=target.width/2+(m[0]*s.x+m[4]*s.y+m[8]*s.z+m[12])*sx*inv-w*.5;
    const top=target.height/2-(m[1]*s.x+m[5]*s.y+m[9]*s.z+m[13])*sy*inv-h*.875;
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
