import {caseBuilder,nymph,pondweed} from './lake-benthos.js';
import {fishPortrait} from './lake-fish.js';
import {waterFlea,copepod} from './lake-plankton.js';

// Profiles use coordinates centred about the animal. One plate width is
// 100 drawing units. Convert to a common scale before the plate is drawn.
export function drawLife(c,p,t,detail=true){
  const length=p.id.startsWith('plant:')?p.h:p.w;
  c.save();c.scale(length/100,length/100);c.rotate(p.angle??0);
  c.lineJoin='round';c.lineCap='round';
  switch(p.id){
    case 'prenadilla':case 'rainbow-trout':fishPortrait(c,t,p.id==='rainbow-trout',p.behavior,detail);break;
    case 'helicopsyche':caseBuilder(c,t,p.behavior,detail);break;
    case 'andesiops':nymph(c,t,p.behavior);break;
    case 'plant:potamogeton-paramoanus':pondweed(c,t,detail);break;
    case 'daphnia':case 'bosmina':waterFlea(c,t,p.id==='bosmina',p.stroke);break;
    case 'boeckella':copepod(c,t,p.stroke);break;
  }
  c.restore();
}
