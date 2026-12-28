import { mireRegion, regionalGLSL } from './mire-region.js';

// Art direction in expedition metres, informed by the Taller wetland study.
// Each chain follows a low shelf. Knot radius controls the spread of mats,
// not the width or position of the game's actual streams or lake surfaces.
const sites = [
  {name:'mamamag', center:[5720,2880], flight:[5955,3105,663,317,-17], chains:[
    [[5460,2780,26],[5550,2810,46],[5650,2820,67],[5720,2860,78],[5790,2800,54],[5880,2830,51],[5970,2900,60]],
    [[5620,2825,28],[5700,2910,48],[5740,2960,27],[5840,2950,46],[5910,2940,25],[6010,2890,36]]
  ]},
  {name:'togllacocha', center:[-100,-225], flight:[20,68,964,338,-17], chains:[
    [[-65,-496,43],[-116,-378,72],[-97,-278,69],[-148,-217,87],[-175,-114,77],[-204,-27,59],[-266,12,30]],
    [[-155,-236,41],[-65,-197,51],[45,-188,37],[113,-154,32]]
  ]},
  {name:'pools', center:[1870,4110], flight:[1750,4450,1007,31,-18], chains:[
    [[1796,4360,18],[1858,4271,50],[1922,4250,33],[1970,4150,47],[2046,4080,52],[2110,4016,26]],
    [[1868,4290,25],[1821,4200,34],[1862,4132,41],[1792,4068,33],[1810,3990,60],[1872,3950,34]]
  ]}
];

const approaches={
  north:[870,-7890,1137,313,-17],
  west:[-6950,7630,1251,354,-15],
  east:[11330,4720,270,280,-15],
  south:[8420,8520,633,318,-17],
  valley:[-1270,-2760,1036,55,-16]
};
export function wetlandFlight(site){
  const [x,z,y,heading,pitch]=Object.hasOwn(approaches,site)?approaches[site]:
    (sites.find(s=>s.name===site)??sites[0]).flight;
  return {mode:'flight',x,z,y,heading:heading*Math.PI/180,pitch:pitch*Math.PI/180};
}

const size=160, step=4, half=size*step/2;
const clamp=n=>Math.min(1,Math.max(0,n));
function smooth(t){
  t=clamp(t);
  return t*t*(3-2*t);
}

function reach(chains,x,z){
  let nearest=Infinity;
  for(const nodes of chains)for(let i=1;i<nodes.length;i++){
    const [a,b,r]=nodes[i-1], [c,d,s]=nodes[i];
    const u=c-a,v=d-b;
    const t=clamp(((x-a)*u+(z-b)*v)/(u*u+v*v));
    nearest=Math.min(nearest,Math.hypot(x-a-u*t,z-b-v*t)/(r+(s-r)*t));
  }
  return nearest;
}

// Bake once after the bank fit. The same interpolated field controls the
// turf, clearings in the tall grass and the wet terrain material in flight.
export function mireTrial(inputs,runs){
  const {ground,water,trail,eligible,noise}=inputs;
  const region=runs && mireRegion(runs,inputs,(x,z)=>sites.some(({center:[cx,cz]})=>
    Math.abs(x-cx)<=half && Math.abs(z-cz)<=half));
  const pixels=new Uint8Array(size*size*sites.length*2);
  const counts={};
  for(const [index,{center:[cx,cz],chains,name}] of sites.entries()){
    counts[name]=0;
    for(let j=1;j<size-1;j++)for(let i=1;i<size-1;i++){
      const x=cx-half+(i+.5)*step,z=cz-half+(j+.5)*step;
      const bend=noise(x*.023,z*.018),fold=noise(x*.048+14,z*.042);
      const dx=(bend-.5)*33+(fold-.5)*9;
      const dz=(noise(z*.024,x*.019)-.5)*32;
      const d=reach(chains,x+dx,z+dz);
      if(d>1.2 || !eligible(x,z) || water(x,z) || trail(x,z))continue;
      const grade=Math.hypot(ground(x+3,z)-ground(x-3,z),ground(x,z+3)-ground(x,z-3))/6;
      const level=1-smooth((grade-.105)/.19);
      if(level===0)continue;
      const edge=smooth((1.04+.29*(fold-.5)-d)/.44);
      const pocket=noise((x+dx)*.038,(z+dz)*.028);
      const mat=level*edge*(.77+.20*fold);
      const basin=smooth((.46-d)/.37)*smooth((pocket-.29)/.39)*level*edge;
      const p=((index*size+j)*size+i)*2;
      pixels[p]=Math.round(255*mat);
      pixels[p+1]=Math.round(255*basin);
      if(pixels[p]>127)counts[name]++;
    }
  }
  function at(x,z){
    if(x < -420 || x > 6040 || z < -545 || z > 4430)return region?.at(x,z)??0;
    for(let index=0;index<sites.length;index++){
      const [cx,cz]=sites[index].center;
      const u=(x-cx+half)/step-.5,v=(z-cz+half)/step-.5;
      if(u<0||v<0||u>=size-1||v>=size-1)continue;
      const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
      const p=((index*size+j)*size+i)*2,q=p+size*2;
      const sample=k=>((pixels[p+k]*(1-a)+pixels[p+k+2]*a)*(1-b)+
        (pixels[q+k]*(1-a)+pixels[q+k+2]*a)*b)/255;
      return Math.min(1,sample(0)+.25*sample(1));
    }
    return region?.at(x,z)??0;
  }
  if(region)counts.region=region.counts;
  return {pixels,width:size,height:size*sites.length,at,counts,region,
    atlasRows:width=>size+(region?.height(width)??0)};
}

// Append three side-by-side squares below the coarse shore map. The
// expedition material already uses all 16 WebGL fragment samplers.
export function appendMats(shore,width,height,mats){
  if(mats.region){
    mats.region.pack(shore,width,height);
    height+=mats.region.height(width);
  }
  if(width<mats.height)throw Error('Shore atlas too narrow for trial');
  for(let j=0;j<mats.height;j++)for(let i=0;i<mats.width;i++){
    const src=(j*mats.width+i)*2;
    const dest=((height+j%size)*width+Math.floor(j/size)*size+i)*4;
    shore[dest]=mats.pixels[src];
    shore[dest+1]=mats.pixels[src+1];
  }
}

export const trialGLSL=`

vec2 mireDetail(vec2 pos,out bool pilot){
  pilot=true;
  ${sites.map(({center:[x,z]},index)=>`{
    vec2 uv=(pos-vec2(${x}.0,${z}.0))/${size*step}.0+.5;
    if(all(lessThan(abs(uv-.5),vec2(.5)))){
      vec2 extent=vec2(textureSize(uShoreHabitat,0));
      vec2 start=vec2(${index*size}.0,extent.y-${size}.0);
      return texture2D(uShoreHabitat,(start+uv*${size}.0)/extent).rg;
    }
  }`).join('\n')}
  #ifdef MIRE_REGION
    pilot=false;
    ${regionalGLSL}
  #else
    return vec2(0.);
  #endif
}
`;
