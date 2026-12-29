// These four plants have no separate Ruta 1 source. Both variants share the
// ground frame and development sequence of their original local mesh.
export const opticalMontaneIds=Object.freeze(['vallea','salvia','forest-fern','barnadesia']);
export function opticalMontaneURL(id,variant=0){
  if(!opticalMontaneIds.includes(id)||(variant!==0&&variant!==1))return null;
  return new URL('../data/flora/optical/'+id+'-'+variant+'.glb',import.meta.url).href;
}
