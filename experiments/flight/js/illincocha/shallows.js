import { offset, plantMesh, ray, turn, vec } from './plant-mesh.js';
import { matCoverAt } from './milfoil.js';
import { randomSequence } from './site.js';

export const milfoil='myriophyllum-quitense',buttercup='ranunculus-limoselloides';

// The surface shader carries the submerged layer. Use geometry for emerging
// tips, and for low marginal leaves and flowers that can be photographed.
export function waterSprig(type,seed,small=false){
  const rng=randomSequence(seed),m=plantMesh(rng);
  const white=type===buttercup;
  const n=white?(small?13:28):(small?7:15);
  for(let j=0;j<n;j++){
    const p=ray(vec(0,0,0),2.4*j,.29*Math.sqrt(rng()),.005+.006*rng());
    const a=rng()*turn;
    if(white){
      const l=.025+.023*rng();
      const color=[0x687731,0x7d8f3c,0x4f672c,0x8d9937][j%4];
      m.leaf(p,ray(p,a,l,rng()*.004),l*.36,color,0x67713a,.003);
      if(j%5)continue;
      const center=ray(p,a,.017,.032+rng()*.023);
      m.twig(offset(p,0,-.018,0),center,.0015,0x705629,3);
      for(let k=0;k<5;k++){
        const theta=a+k*turn/5;
        m.leaf(center,ray(center,theta,.012,.004),.0056,0xfffcda,0xf8eed0,-.002);
      }
      m.bud(offset(center,0,.003,0),.0044,.0043,0xf4ae19,7);
    }else{
      const top=ray(p,a,.012+.041*rng(),.022+.064*rng());
      const base=offset(p,0,-.038,0);
      m.twig(base,top,.0027,0x934128,3);
      for(let k=0;k<4;k++){
        const t=p.clone().lerp(top,k*.26);
        const color=k<2?[0x808332,0x777f32,0x77842c][j%3]:j%2===0?0xae4925:0x935731;
        for(let i=0;i<4;i++){
          const d=a+k*.69+i*turn/4;
          const end=ray(t,d,.028-k*.004,.007+.006*rng());
          m.blade(t,end,.003,color,.001);
          if(small)continue;
          for(let n=1;n<=2;n++){
            const leaf=t.clone().lerp(end,n*.29);
            for(const f of [-1,1])m.blade(leaf,ray(leaf,d+f*.74,.012,.003),.0019,color);
          }
        }
      }
    }
  }
  return m.geometry();
}

export function bedPlan(world,level) {
  const random=randomSequence(1852),beds=[];
  const inside=(x,z,r)=>world.sampleWaterLevel(x,z)===level &&
    world.sampleWaterLevel(x+r,z)===level && world.sampleWaterLevel(x-r,z)===level &&
    world.sampleWaterLevel(x,z+r)===level && world.sampleWaterLevel(x,z-r)===level;
  const place=(x,z,type,detail=false)=>{
    if(!inside(x,z,.43))return;
    beds.push({x,y:level,z,type,angle:random()*turn,size:.78+.49*random(),detail});
  };
  // Two openings in the sedges near the south bank. A close view here
  // still works from the shore without walking into the shallow water.
  for(const [x,z,type] of [[2115.5,-2274.4,buttercup],[2114.1,-2274.2,milfoil],
    [2116.8,-2275.5,milfoil],[2113.2,-2275.6,buttercup],[2117.4,-2275.9,buttercup],
    [2115,-2275.3,milfoil],[2118.6,-2276.8,milfoil],[2112.3,-2276.8,milfoil],
    [2128,-2274,milfoil],[2129.2,-2274.6,buttercup],[2126.7,-2275.1,milfoil]])place(x,z,type,true);
  for(let i=0;i<1280;i++){
    const x=2010+random()*218,z=-2460+random()*233;
    if(!inside(x,z,.6)||matCoverAt(x,z)<.58)continue;
    const shallow=!inside(x,z,7);
    if(!shallow && random()>.43)continue;
    const type=shallow && random()<.41?buttercup:milfoil;
    for(let j=0;j<(shallow?5:3);j++)place(x+random()*2-.92,z+random()*1.1,type);
  }
  return beds;
}
