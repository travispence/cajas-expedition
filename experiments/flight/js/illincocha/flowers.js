import { offset, plantMesh, ray, turn, vec } from './plant-mesh.js';
import { randomSequence, stops } from './site.js';

// Chuquiraga at the exposed edge of the wood. A bare twig on each
// plant serves as a lookout between visits to the heads around it.
export function chuquiraga(seed,simple=false){
  const rng=randomSequence(seed),m=plantMesh(rng);
  const base=vec(0,-.07,0),perch=vec(0,1.32,0),flowers=[];
  const count=simple?8:15;
  for(let i=0;i<count;i++){
    const a=i*2.4+rng()*.23;
    const tip=i?ray(base,a,.2+.43*rng(),.76+.57*rng()):offset(perch,0,-.004,0);
    const knuckle=base.clone().lerp(tip,.58);
    knuckle.x+=rng()*.21-.1;
    knuckle.z+=.12;
    const shoulder=tip.clone().lerp(knuckle,.26);
    if(i)m.branch([base,knuckle,shoulder,tip],[.023,.014,.007,.004],0x654129,5);
    else {
      // Leave the tips clear for the feet. A bent shoot joins the natural
      // fork lower down, with a few paired leaves below the lookout.
      shoulder.copy(offset(tip,-.125,-.16,.048));
      const joint=offset(tip,-.054,-.012,.009),end=offset(tip,.082,-.024,.016);
      m.branch([base,knuckle,shoulder,joint,offset(tip,-.019,-.001,0),tip,offset(tip,.018,-.001,0),end],
        [.023,.015,.009,.006,.0046,.004,.0036,.0019],0x71482d,6);
      m.twig(joint,offset(joint,-.015,.017,.006),.0024,0x71482d);
      m.twig(end,offset(end,.017,.009,.018),.0017,0x70402e);
      for(let j=0;j<7;j++){
        const t=shoulder.clone().lerp(joint,.1+.102*j);
        for(const b of [j*1.57,j*1.57+Math.PI])m.blade(t,ray(t,b,.039,.032),.011,0x829449,-.004);
      }
    }
    const n=simple?11:26;
    for(let j=0;j<n;j++){
      const u=j/n;
      const start=u<.74?knuckle.clone().lerp(shoulder,u/.74):shoulder.clone().lerp(tip,(u-.74)/.26);
      if(!i && u>.74)continue;
      const l=(.045+.039*rng())*(1-.49*u);
      for(const b of [a+2.4*j,a+2.4*j+Math.PI]){
        const end=ray(start,b,l,l*(.54+.48*u));
        m.blade(start,end,l*.28,[0x555d30,0x777f37,0x768841,0x5e692c][j%4],-.007);
      }
    }
    if(!i)continue;
    const head=offset(tip,0,.053,0);
    flowers.push(head);
    m.bud(offset(tip,0,.023,0),.019,.034,0xd86516,7);
    for(let j=0;j<(simple?11:27);j++){
      const v=j/(simple?11:27),b=turn*v*2.7;
      const start=ray(tip,b,.009,.022*v);
      const end=ray(tip,b,.024-.009*v,.031+.034*v+.006*rng());
      m.blade(start,end,.005,v>.5?0xff9d1c:0xe97611,.001);
    }
    m.bud(head,.013,.012,0xffb436);
  }
  return {geometry:m.geometry(),flowers,perch};
}

export function flowerPlan(world){
  const [x,z]=stops.flowers.look;
  return [[x,z,1],[x-2.6,z+1.4,.91],[x+2.25,z+.6,.84],
    [x+5.8,z+2.1,1.06],[x+6.6,z+5.2,.86],[x+.78,z+4.3,1.08],
    [2160.1,-2231.9,.89],[2165.5,-2232.6,1.07]].map(([x,z,size],i)=>
    ({x,y:world.sampleHeight(x,z),z,size,seed:51+i}));
}
