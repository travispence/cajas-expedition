// One job at a time, requested by the current camera. No world or DOM
// references cross the boundary, and no need to transfer the base plant.
import {nectarDetail} from './nectar.js';
import {thicketDetail} from './thickets.js';

self.onmessage=({data:{id,key,level}})=>{
  const [template,form]=key.split('~');
  const name=template.slice(0,-1),variant=Number(template.at(-1));
  const geometry=nectarDetail(name,variant,level,Number(form??0))??thicketDetail(name,variant,level);
  const index=geometry.index.array;
  const attributes={},transfer=[index.buffer];
  for(const [name,{array,itemSize,normalized}] of Object.entries(geometry.attributes)){
    attributes[name]={array,itemSize,normalized};
    transfer.push(array.buffer);
  }
  const {boundingSphere,boundingBox}=geometry;
  self.postMessage({id,attributes,index,boundingSphere,boundingBox,organs:geometry.userData.organs},transfer);
};

