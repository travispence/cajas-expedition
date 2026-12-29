// Grow only the closest few crowns off the main thread. The unmodified
// display model remains available during a job or after an interrupted job.
import {BufferAttribute,BufferGeometry} from '../vendor/three.module.js';
import {makePaperwood} from './polylepis-detail.js';

const stock=new Map();
function unpack({attributes,index}){
  const shape=new BufferGeometry();
  for(const [name,{array,itemSize}] of Object.entries(attributes))
    shape.setAttribute(name,new BufferAttribute(array,itemSize));
  shape.setIndex(new BufferAttribute(index,1));
  return shape;
}

self.onmessage=({data:{key,habit,seed,parts}})=>{
  if(parts)stock.set(habit,parts.map(unpack));
  const g=makePaperwood(stock.get(habit),seed);
  const attributes={};
  const index=g.index.array,transfer=[index.buffer];
  for(const [name,{array,itemSize}] of Object.entries(g.attributes)){
    attributes[name]={array,itemSize};
    transfer.push(array.buffer);
  }
  self.postMessage({key,attributes,index,notes:g.userData},transfer);
};

