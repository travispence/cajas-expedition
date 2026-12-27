// The reviewed set is a small, fixed scenery layer. No imagery or classifier
// runs in the player. Ground heights and exclusions come from this world.
import {reviewedLedges} from './reviewed-ledges.js';
import {buildLedge} from '../togllacocha.js';

export function* reviewedOutcrops(ground,excluded,clearance){
  for(const [id,width,rise,points,support] of reviewedLedges){
    const dx=points.at(-2)-points[0], dz=points.at(-1)-points[1];
    const span=Math.hypot(dx,dz);
    let nx=dz/span,nz=-dx/span;
    const mid=2*Math.floor(points.length/4), x=points[mid], z=points[mid+1];
    let exposure=0;
    for(let i=0;i<points.length;i+=2){
      const a=points[i],b=points[i+1];
      exposure+=ground(a+nx*12,b+nz*12)-ground(a-nx*12,b-nz*12);
    }
    // Orient the steep steps toward lower ground. Keep survey points intact.
    let line=points;
    if(exposure>0){
      nx=-nx;nz=-nz;
      line=[];
      for(let i=points.length-2;i>=0;i-=2)line.push(points[i],points[i+1]);
    }
    const mesh=buildLedge(width,rise,line,ground,excluded,clearance,true,
      exposure>0 && support ? [...support].reverse() : support);
    if(!mesh)continue;
    // Look diagonally along the face from its lower end to reveal the steps.
    const distance=Math.min(114,Math.max(48,span*.58));
    const side=ground(x+nz*30,z-nx*30)<ground(x-nz*30,z+nx*30) ? .6 : -.6;
    const eyeX=x+(.8*nx+side*nz)*distance,eyeZ=z+(.8*nz-side*nx)*distance;
    const target=ground(x,z)+rise*.45;
    const y=Math.max(target+12,ground(eyeX,eyeZ)+24);
    const pose={mode:'flight',x:eyeX,z:eyeZ,y,heading:Math.atan2(x-eyeX,eyeZ-z),
      pitch:Math.atan2(target-y,distance)};
    yield {id,x,z,pose,mesh};
  }
}
