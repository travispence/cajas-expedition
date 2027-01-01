// Reproductive structures retain the floral centre / first fruit used by
// the journal and the feeding animation. World units are metres.
import {offset,ray,turn,vec} from '../illincocha/plant-mesh.js';

// Three berries in reach of the hooked bill on the projecting shoot.
// Offsets from its tip, in metres. Each has its own final approach in
// the bird's local frame, calibrated against the model's upper mandible.
export const ripeTips=[
  {x:0,y:0,z:0,yaw:0,pitch:0},
  {x:-.002,y:-.006,z:-.013,yaw:.078,pitch:-.038},
  {x:-.003,y:-.01,z:.013,yaw:-.079,pitch:-.060},
];

// Tip and disc follow each fruit's own pedicel, including outward and
// nodding berries. The raised edge of the hypanthium surrounds a small
// depressed disc where the flower was shed.
function berry(m,p,from,r,color,d,t){
  if(d===1){m.bud(p,r,.93*r,color,4);return;}
  const axis=p.clone().sub(from).normalize();
  const right=axis.clone().cross(vec(0,0,1)).normalize();
  const normal=right.clone().cross(axis);
  const fine=d===3,n=fine?10:4;
  const bottom=m.vertex(p.clone().addScaledVector(axis,-r),color,.42);
  const top=m.vertex(p.clone().addScaledVector(axis,r*.61),0x361e2b,.61);
  const rings=fine?[[.62,-.77],[.95,-.36],[1,.15],[.75,.64],[.35,.84],[.22,.81]]:[[.88,-.44],[.8,.54]];
  for(const [i,[w,h]] of rings.entries()){
    for(let j=0;j<n;j++){
      const a=t+j*turn/n;
      const lip=fine&&i>3;
      const point=lip&&j%2&&i===4?.067:0;
      const q=p.clone().addScaledVector(axis,r*(h+point))
        .addScaledVector(right,r*(w+.027*Math.sin(t+3*a))*Math.cos(a))
        .addScaledVector(normal,r*w*Math.sin(a));
      const shade=.89+.38*h+.16*Math.sin(a);
      const k=m.vertex(q,lip?i===4?0x744238:0x542332:color,shade);
      const next=j===n-1?k-n+1:k+1;
      if(i)m.quad(k-n,k,next,next-n);
      else m.face(k,next,bottom);
      if(i===rings.length-1)m.face(k,top,next);
    }
  }
}

export function panicle(m,f,base,sign,a,d){
  // The highest ripe fruit is the actual feeding point. Build the
  // panicle back from this datum to a lateral of the bearing shoot.
  const stem=offset(f,.023*sign,-.054,-.006);
  const joint=offset(f,.009*sign,-.024,.004);
  const bow=base.clone().lerp(stem,.49);
  bow.x+=.014*sign;
  bow.y+=.007;
  bow.z+=.009*Math.cos(a);
  const red=0xa34835;
  if(d===3){
    const path=[base],radii=[.0039];
    for(let i=1;i<=5;i++){
      const t=i/5;
      path.push(base.clone().lerp(bow,t).lerp(bow.clone().lerp(stem,t),t));
      radii.push(.0039-.0021*t);
    }
    m.branch([...path,joint,f],[...radii,.00119,.00061],red,6);
  }else{
    bow.lerp(base.clone().lerp(stem,.5),.5);
    m.branch([base,bow,stem,joint,f],[.0039,.0026,.0018,.00119,.00061],red,3);
  }
  const tips=sign>0?ripeTips.map(({x,y,z})=>offset(f,x,y,z)):[f];
  function ripe(index,from,r,t){
    const first=m.vertexCount;
    berry(m,tips[index],from,r,0x4d2b56,d,t);
    if(sign>0)(m.ripe??=[]).push({first,end:m.vertexCount});
  }
  ripe(0,joint,.0059,a);
  const hues=[0x4e284d,0x6c436d,0x8f4149,0xb66a4c,0x533465,0x903548,0x97a443];
  const occupied=tips.map(p=>[p,.0059]);
  for(let j=0;j<(d===1?3:5);j++){
    const t=a+Math.PI*j+1.48*Math.floor(j/2)+(j===4?.83:0);
    const start=stem.clone().lerp(joint,Math.floor(j/2)*.30+.09*(j%2));
    const branch=ray(start,t,.026+.004*Math.cos(4.3*t)-.002*j,.011+.009*Math.sin(t)**2);
    // The terminal berry is borne above the lateral sprays. Keep a
    // fruit-width of headroom as the bill closes from the side.
    branch.y=Math.min(branch.y,f.y-.025);
    m.twig(start,branch,.00132,red,d===3?5:3);
    for(let k=0;k<(d===1?1:3);k++){
      const theta=t+(k-1)*1.92;
      if(!k&&j+1<tips.length){
        // Keep the two short pedicels after the fruit has been taken.
        m.twig(joint,tips[j+1],.00086,0xb65d3c,d===3?5:3);
        ripe(j+1,joint,.0056,theta);
        continue;
      }
      const end=ray(branch,theta,.008+.001*Math.sin(theta*3.42),.010+.004*Math.cos(theta*2.54));
      const r=(j===4?.00446:.0051)+.00117*Math.cos(1.76*theta);
      // Keep the ripe tip available to the bill and let neighbouring
      // fruit touch without growing through one another.
      for(let pass=0;pass<6;pass++){
        let moved=false;
        for(const [p,radius] of occupied){
          const gap=radius+r+.00037;
          if(end.distanceToSquared(p)<gap*gap){
            end.sub(p).setLength(gap).add(p);
            moved=true;
          }
        }
        if(!moved)break;
      }
      occupied.push([end,r]);
      m.twig(branch,end,.00086,0xb65d3c,d===3?5:3);
      berry(m,end,branch,r,hues[(j+2*k)%hues.length],d,theta);
    }
  }
}

function flower(m,p,a,d,open){
  const fine=d===3,n=fine?6:2,height=fine?4:2;
  for(let j=0;j<5;j++){
    const t=a+j*turn/5;
    const calyx=ray(p,t,.00043,-.00021);
    const point=ray(p,t,.0049,.00076);
    m.blade(p,point,.00138,0x818838,.00051);
    for(let k=0;k<=height;k++){
      const f=k/height;
      const scale=.56+.53*f;
      const r=.00051+open*f*(.0071+.00049*Math.sin(t));
      for(let s=0;s<=n;s++){
        const u=2*s/n-1;
        const lobe=k===height&&s%2?1:0;
        const depth=f*(.0092-.0011*open)-.0009*u*u*f+.00138*lobe;
        const q=ray(calyx,t+u*.77*scale,r+.0007*Math.sin(Math.PI*f),-depth);
        const k0=m.vertex(q,k===0?0x961e3a:0xf36785,.77+.34*f+.14*Math.cos(3*t+u*5),-3);
        if(k&&s)m.quad(k0-n-2,k0-n-1,k0,k0-1);
      }
    }
  }
  if(!fine)return;
  for(let j=0;j<16;j++){
    const t=j*2.4+a;
    const q=ray(p,t,j%2?.0028:.0016,-.0051-.0015*Math.sin(2*t));
    m.twig(p,q,.00022,0x5b2a38,3);
    m.bud(q,.00039,.00074,0x261528,4);
  }
  m.twig(p,offset(p,0,-.0076,0),.00063,0x99474a);
}

export function cyme(m,f,tip,a,d){
  const joint=offset(f,-.012,.052,-.006);
  const bend=offset(f,.003,.023,-.008);
  m.branch([tip,joint,bend,f],[.0021,.0014,.001,.00076],0x805134,3);
  flower(m,f,a,d,1);
  if(d===1)return;
  for(let j=0;j<4;j++){
    const theta=a+j*2.4;
    const apex=ray(joint,theta,.019+.009*Math.sin(theta),.011);
    const p=ray(apex,theta+.32,.008,-.029+.014*Math.cos(theta*2));
    m.branch([joint,apex,p],[.0009,.00072,.00048],0x856443,3);
    if(j===2)m.bud(p,.0031,.0042,0xc34c5b);
    else flower(m,p,theta,d,.49+.28*(j%3));
  }
}
