import {rootRank} from './quality.js';
// Quantise the contact stain to a quarter texel. The live matrix still tells
// us which root has been trampled or cut. Retain the stronger of two shadows,
// so a colony never darkens the ground once per overlapping blade.
export function meadowShade(pixels,size,span){
  const stride=pixels.length/(size*size);
  const scale=size/span,center=(size-1)*.5,cache=[];
  function kernel(r,x,z){
    const stamps=[];
    const radius=r*.25,depth=radius*.36/.39;
    const px=x*.25,pz=z*.25;
    for(let v=Math.ceil(pz-depth);v<=pz+depth;v++){
      for(let u=Math.ceil(px-radius);u<=px+radius;u++){
        const a=1-((u-px)/radius)**2-((v-pz)/depth)**2;
        if(a>0)stamps.push((v*size+u)*stride,Math.round(204*a*(.24+.76*a)));
      }
    }
    return Int32Array.from(stamps);
  }
  return function paint(mesh,eye,share=1){
    for(let i=1;i<pixels.length;i+=stride)pixels[i]=0;
    const a=mesh.instanceMatrix.array;
    for(let i=0;i<mesh.count*16;i+=16){
      if(share<1 && rootRank(a[i+12],a[i+14])>=share)continue;
      const r=Math.min(24,Math.round(1.56*scale*Math.sqrt(a[i]**2+a[i+2]**2)));
      if(!r)continue;
      const x=Math.round(4*((a[i+12]-eye.x)*scale+center));
      const z=Math.round(4*((a[i+14]-eye.z)*scale+center));
      // This rim lies beyond the shader's final fade pixel.
      if(x<28 || z<28 || x>(size-8)*4 || z>(size-8)*4)continue;
      const id=(r<<4)+((z&3)<<2)+(x&3);
      const stamps=cache[id]??=kernel(r,x&3,z&3);
      const origin=((z>>2)*size+(x>>2))*stride+1;
      for(let j=0;j<stamps.length;j+=2){
        const p=origin+stamps[j];
        if(stamps[j+1]>pixels[p])pixels[p]=stamps[j+1];
      }
    }
  };
}
