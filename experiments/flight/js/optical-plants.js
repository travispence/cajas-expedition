// The near flower has exactly the root, phenotype and seed of a field
// specimen. Use the canonical body for sites, bounds and animal contacts.
import {Vector3,MeshStandardMaterial,DoubleSide} from '../vendor/three.module.js';
import {attachOpticalGrain,opticalBark,opticalTreeURL,opticalTreeIds} from './optical-trees.js';
import {opticalMontaneIds,opticalMontaneURL} from './optical-montane.js';
import {puyaId,opticalPuyaURL,attachPuya} from './optical-puya.js';
import {opticalFlowerURL,opticalFlowerIds} from './optical-flowers.js';
import {leafCoordinates,cuticle} from './plant-cuticle.js';
import {loadPlantGeometry,decodePlantGeometry} from './plant-geometry.js';

export {opticalBark};
export const opticalIds=Object.freeze([puyaId,...opticalFlowerIds,...opticalTreeIds,...opticalMontaneIds]);
export function inspectionURL(id,variant=0){
  return opticalFlowerURL(id,variant)??opticalTreeURL(id,variant)??opticalMontaneURL(id,variant)??opticalPuyaURL(id,variant);
}
export async function loadInspection(url,bytes){
  const g=bytes?decodePlantGeometry(bytes):await loadPlantGeometry(url);
  // Each original organ is its own patch, with no vertices shared across
  // petal, leaf, stem or bud boundaries. Smooth only within a patch.
  g.computeVertexNormals();
  attachOpticalGrain(g,url);
  attachPuya(g);
  leafCoordinates(g);
  return g;
}
export function specimenSurface(tissue=true,wetness){
  const material=new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.93});
  return tissue?cuticle(material,wetness):material;
}

// Limit rising memory and avoid leaving a queue of stale loads during a
// fast pan. A loader delivering late can only populate the cache, never
// put its subject in the currently selected specimen's place.
export function inspectionCache({onReady,load=loadInspection,release=g=>g.dispose(),limit=3}={}){
  const cache=new Map(),failed=new Set();
  let active,latest,closed=false;
  function request(id,variant=0){
    const url=inspectionURL(id,variant);
    latest=url;
    if(closed||!url||failed.has(url))return;
    if(cache.has(url)){
      const found=cache.get(url);
      cache.delete(url);cache.set(url,found);
      return found;
    }
    if(active)return;
    active=url;
    load(url).then(g=>{
      if(closed){release(g);return;}
      cache.set(url,g);
      if(cache.size>limit){
        const [key,old]=cache.entries().next().value;
        cache.delete(key);release(old);
      }
    }).catch(error=>{
      failed.add(url);
      if(!closed)console.warn('Keeping the field form for '+id,error);
    }).finally(()=>{
      active=null;
      if(!closed&&latest)onReady?.();
    });
  }
  function dispose(){
    closed=true;
    for(const g of cache.values())release(g);
    cache.clear();failed.clear();
  }
  return {request,dispose,get size(){return cache.size;}};
}

// Choose a single specimen that occupies enough of the frame and is
// actually inside the lens. The padded scene frustum alone admits large
// plants just behind the photographer, particularly at 12× and 24×.
export function inspectionSite(visible,camera,specimen,previous,cuts,reticleGap){
  const p=new Vector3();
  let best,score=0;
  for(const site of visible){
    const f=site.form;
    if(!opticalIds.includes(f.id)||site.landscape||site.cover<.145||cuts?.cutAt(site))continue;
    if(specimen&&Math.hypot(site.x-specimen.x,site.z-specimen.z)<.01)return site;
    if(camera.fov>35&&site.cover<.61)continue;
    const size=f.side*site.scale;
    p.set(site.x,site.y+.47*size,site.z).applyMatrix4(camera.matrixWorldInverse);
    if(p.z>=-.01)continue;
    const scale=camera.projectionMatrix.elements[5]/-p.z,r=.55*size*scale;
    const x=Math.abs(p.x*scale),y=Math.abs(p.y*scale);
    const d=Math.hypot(x,y);
    if(x>camera.aspect+r||y>1+r||d>.67+r)continue;
    // A tall raceme can project far outside the centre of its own
    // bounding sphere. At 24× prefer tissues on the actual line of sight
    // to a nearer neighbour whose empty bounding volume covers the lens.
    const gap=camera.fov<=35?reticleGap?.(site):undefined;
    const offset=gap??Math.max(0,d-r*.47);
    const q=(gap===undefined?Math.min(2.5,site.cover):.62+Math.min(1.5,site.cover)**.56)/
      (1+(gap===undefined?2.6:6.4)*offset)*(site===previous?1.13:1);
    if(q>score){best=site;score=q;}
  }
  return best;
}

// Magnifying a tall spike should bring its flowers into the middle of
// the study. At normal distance the whole original plant stays framed.
// Anchors measured on the canonical bakes. The off-axis flowers would
// otherwise leave the field of view while zooming into the plant's centre.
export const studyFlower={
  'pinguicula-rosettes':{point:[-.055826,.043719,.00239],drop:.004,yaw:-1.5,power:1},
  'oreocallis-racemes':{point:[.3241,1.4687,.3252],drop:.039,yaw:.5,power:4.1}
};
const focusHeight={
  'valeriana-microphylla':.89,'brachyotum-bells':.71,'pinguicula-rosettes':.55,'berberis-shrub':.6,
  'gynoxys-corymbs':.82,'polylepis-3d':.36,
  'epidendrum-canes':.88,'pedicularis-incurva':.83,'chuquiraga-shrub':.76,'gaultheria-shoots':.63,
  'orthrosanthus-fan':.80,'eryngium-humile':.62,'gentianella-cerastioides':.68,'puya-clava-herculis':.73,
  'lupine-shrub':.74,'oreocallis-racemes':.72,'gentianella-globito':.71,'gentianella-hyssopifolia':.74,
};
export function studyLift(id,zoom){
  const t=Math.min(1,Math.max(0,(1-zoom)/.6));
  return -.095+((focusHeight[id]??.5)-.405)*t*t*(3-2*t);
}
