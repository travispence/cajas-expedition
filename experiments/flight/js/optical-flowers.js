// Only advertise completed pairs. Ordinary walk and landscape meshes remain
// the source of placement, contact, identification, bounds and atlas data.
export const opticalFlowerIds=Object.freeze([
  'eryngium-humile','gentianella-cerastioides','orthrosanthus-fan',
  'epidendrum-canes','pedicularis-incurva','gaultheria-shoots','chuquiraga-shrub',
  'pinguicula-rosettes','oreocallis-racemes','brachyotum-bells','valeriana-microphylla',
  'lupine-shrub','berberis-shrub','gentianella-globito','gentianella-hyssopifolia'
]);

export function opticalFlowerURL(id,variant=0){
  if(!opticalFlowerIds.includes(id)||(variant!==0&&variant!==1))return null;
  return new URL('../data/flora/optical/'+id+'-'+variant+'.glb',import.meta.url).href;
}
