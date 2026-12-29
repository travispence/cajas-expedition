import {Vector3} from '../vendor/three.module.js';

// The square of ground that the sun's shadow map covers, seen from the sun.
// playerShadows moves it. The forests ask it which trees can shade that square.
export function createShadowWindow(){
  const right=new Vector3(),up=new Vector3(),axis=new Vector3();
  const window={active:false,span:0,u:0,v:0,revision:0,place,covers};
  let u=Infinity,v=Infinity,span=0;
  // Trees are only gathered again once the square has moved a stride, so
  // covers() allows for that much travel as well as the width of the crown.
  const stride=2;
  function place(centre,direction,size){
    right.set(direction.z,0,-direction.x).normalize();
    up.crossVectors(direction,right);
    window.span=size;
    window.u=centre.dot(right);window.v=centre.dot(up);
    if(span===size && axis.dot(direction)>.99999 && Math.hypot(window.u-u,window.v-v)<stride)return;
    u=window.u;v=window.v;span=size;axis.copy(direction);
    window.revision++;
  }
  function covers(x,y,z,height){
    const mid=y+height*.5,reach=span+height*.8+stride;
    return Math.abs(x*right.x+z*right.z-u)<reach &&
      Math.abs(x*up.x+mid*up.y+z*up.z-v)<reach;
  }
  return window;
}
