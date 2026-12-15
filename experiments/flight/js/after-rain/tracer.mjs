import { sample } from './bed.mjs';

// Only the probe advances at real speed. The storm clock can run faster
// than a particle, so the view holds that minute while a leaf is in play.
export function release(field,x=.25,z=-3.9) {
  if(Math.abs(x)>3.95||Math.abs(z)>10.25||sample(field.depth,x,z)<.019) return null;
  return {x,z,t:0,remainder:0,travel:0,path:[[x,z]],status:'drifting',ford:null,side:null};
}
export function carry(field,leaf,seconds) {
  if(!leaf || leaf.status!=='drifting') return;
  const v=(array,x,z)=>sample(array,x,z);
  leaf.remainder+=seconds;
  const h=.025;
  while(leaf.remainder>=h-1e-9) {
    leaf.remainder-=h;
    const {x,z}=leaf;
    const a=x+v(field.ux,x,z)*h*.5,b=z+v(field.uz,x,z)*h*.5;
    const nextX=x+v(field.ux,a,b)*h,nextZ=z+v(field.uz,a,b)*h;
    leaf.t+=h;
    if(nextZ>10.28){leaf.status='downstream';return;}
    if(Math.abs(nextX)>3.95 || nextZ< -10.25 || sample(field.depth,nextX,nextZ)<.009){
      leaf.status='stranded';return;
    }
    leaf.travel+=Math.hypot(nextX-x,nextZ-z);
    if(z<-.625 && nextZ>=-.625) leaf.side=nextX<.25?'left':'right';
    if(z<2.25 && nextZ>=2.25 && leaf.ford===null) leaf.ford=leaf.t;
    leaf.x=nextX;leaf.z=nextZ;
    const [px,pz]=leaf.path.at(-1);
    if(Math.hypot(px-nextX,pz-nextZ)>.055) leaf.path.push([nextX,nextZ]);
    if(leaf.t>36){leaf.status='held';return;}
  }
}
export function viewOfLeaf(field,leaf){
  const {x,z}=leaf;
  return {y:sample(field.y,x,z)+.034, spin:Math.atan2(sample(field.ux,x,z),sample(field.uz,x,z))+.28*Math.sin(leaf.t*4.3)};
}
