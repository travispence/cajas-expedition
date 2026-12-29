// Male Priscula llaviucu. Millimetres. Body, colours and proportions
// informed by Huber et al. 2023, pp. 19–23, figs. 5C, 12 and 14.
import {Euler,Float32BufferAttribute,Vector3} from '../../vendor/three.module.js';
import {rig,sides} from './fauna-shapes.js';

function abdomen(body,seed){
  const shape=[[-2.96,1.1,.32,.37],[-2.83,1.09,.84,.84],[-2.54,1.03,1.32,1.19],
    [-2.05,.94,1.68,1.38],[-1.34,.79,1.89,1.56],[-.68,.67,1.84,1.49],
    [-.05,.51,1.41,1.25],[.35,.36,.92,.81],[.5,.21,.42,.38]];
  const spot=(j,a)=>{
    const f=Math.cos(a),v=Math.abs(Math.sin(a)),band=v-.51-.08*Math.sin(j*1.58);
    const ink=Math.sin(j*2.38+a*11+.63*seed);
    if(f<-.72)return j>4?0x764737:ink>.58?0x534348:0x726369;
    if(Math.abs(band)<.15&&f>.4)return ink>.41?0xf2dfb0:0x9e8975;
    if(v<.46&&f>0)return ink>.22?0x766f6d:0x645f63;
    return ink>.68?0x443e3d:ink<-.78?0x978771:0x242025;
  };
  body.shell(shape.length,18,(j,a)=>{
    const [x,y,h,w]=shape[j];
    return [x,y+h*Math.cos(a),w*Math.sin(a),spot(j,a)];
  });
  // Broken paired tracks on the actual abdominal surface.
  let state=seed>>>0;
  const roll=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  for(let n=0;n<350;n++){
    const u=.67+6.65*roll(),j=Math.floor(u),t=u-j;
    const a=(.52+roll()**2*1.97+.09*Math.sin(u*2.14))*(n%2?-1:1);
    const [x,y,h,w]=shape[j].map((x,k)=>x+t*(shape[j+1][k]-x));
    const r=.023+.062*roll()**2;
    const dot=(u,v)=>[x+r*u,y+(h+.021)*Math.cos(a+r*v),(w+.021)*Math.sin(a+r*v)];
    const tone=n%3?0x2a2020:n%2?0xf7ddb4:0xc6ad83;
    body.triangle(dot(-1,.35),dot(.84,.61),dot(.51,-.8),tone);
    body.triangle(dot(.51,-.8),dot(-.64,-.53),dot(-1,.35),tone);
  }
}

// Femur, patella, tibia, metatarsus and tarsus. The source gives all
// five lengths for I, and the tibiae for II–IV. Scale the remaining
// lengths from I and keep some extra diameter for distance visibility.
function supports(i,s){
  const root=[2.13-.48*i,-.04,.81*s];
  const reach=[7.3,5.6,4.1,5.3][i]/7.3;
  const yaw=[.46,1.23,1.94,2.75][i]+s*.09;
  const incline=[.71,1.02,1.16,.82][i]+.057*s;
  const swing=[-.14,.12,-.055,-.12][i]+.09*s;
  const links=[
    [7.1,incline,yaw],[.9,.12,yaw],[7.3,-.91+.052*s,yaw+swing],
    [10.6,-.18+.08*Math.sin(i+1.3*s),yaw+swing*1.7],[2,-.41,yaw+swing*2.23],
  ];
  const path=[root];
  for(const [length,a,b] of links){
    const [x,y,z]=path.at(-1);
    const r=length*reach;
    path.push([x+r*Math.cos(a)*Math.cos(b),y+r*Math.sin(a),z+s*r*Math.cos(a)*Math.sin(b)]);
  }
  return path;
}

function legShape(leg,path){
  const ink=0x391f23,ochre=0xb96e3a,pale=0xe9bf8b;
  const rows=[];
  function section(i,bands){
    const a=path[i],b=path[i+1];
    for(const [u,r,tone] of bands){
      const p=a.map((x,j)=>x+(b[j]-x)*u);
      rows.push([...p,r,r,tone]);
    }
  }
  section(0,[[0,.36,ink],[.09,.32,ochre],[.21,.23,0x794330],[.26,.22,ochre],
    [.45,.205,pale],[.52,.202,0x82462b],[.59,.2,ochre],[.81,.2,pale],
    [.85,.2,ink],[.923,.21,ink],[.95,.216,pale],[1,.228,ochre]]);
  section(1,[[.54,.24,ochre],[1,.2,pale]]);
  section(2,[[.04,.19,ink],[.108,.19,ink],[.15,.17,pale],[.44,.165,ochre],
    [.49,.16,0x76432e],[.56,.16,ochre],[.79,.16,pale],[.84,.16,ink],[.93,.16,ink],
    [.96,.17,pale],[1,.17,ochre]]);
  section(3,[[.19,.14,ochre],[.74,.094,0xc88758],[.97,.081,pale],[1,.078,ink]]);
  section(4,[[.26,.076,ochre],[.8,.059,ink],[1,.039,ink]]);
  leg.sweep(rows,6);
  for(let i=0;i<rows.length-5;i++){
    const [x,y,z,r]=rows[i],q=rows[i+1];
    const u=Math.cos(i*2.4),v=Math.sin(i*2.4);
    leg.triangle([x,y+r*.84*u,z+r*.84*v],[x+.063,y+.85*r*u+.03,z+.85*r*v],
      [x+.086*(q[0]-x),y+2.35*r*u,z+2.45*r*v],0x573328);
  }
}

export function spider(seed){
  const {part,finish}=rig('priscula',.001);
  const body=part(),legs=[];
  const ink=0x362228;
  abdomen(body,seed);
  body.shell(7,16,(k,a)=>{
    const [x,y,h,w]=[[.25,.11,.19,.61],[.54,.06,.39,.97],[.92,.07,.48,1.12],
      [1.39,.08,.57,1.13],[1.99,.07,.62,.94],[2.46,.08,.54,.69],[2.8,.18,.31,.44]][k];
    const f=Math.cos(a),v=Math.sin(a),band=Math.abs(v);
    const tone=f<-.24?0x6c3526:band>.93?0x783627:band<.28?ink:k<2?0xded1b5:0xdeaa73;
    return [x,y+f*h-(band<.12&&k===3?.15:0),w*v,tone];
  });
  body.oval(2.05,.58,0,.7,.42,.63,0x351f21);
  for(const s of sides){
    body.oval(2.56,-.21,s*.22,.32,.52,.26,0x663627);
    // Ocular triads and a smaller anterior median pair.
    for(const [x,y,z,r] of [[2.12,.97,.2,.11],[2.14,.89,.43,.145],
      [2.42,.85,.4,.136],[2.58,.83,.054,.05]]){
      body.oval(x,y,s*z,r,r,r,0x100e15,0,5,4);
      body.oval(x+r*.38,y+r*.86,s*(z+r*.26),r*.35,r*.21,r*.26,0xb69b78,0,4,3);
    }
    body.sweep([[2.2,-.14,s*.64,.19,.22,0x65362a],[2.72,-.39,s*.94,.25,.24,0x94462d],
      [3.13,-.65,s*.89,.17,.19,0x4b2623],[3.43,-.56,s*.73,.23,.26,0xbd613e],
      [3.47,-.19,s*.59,.19,.2,0x713621],[3.24,-.02,s*.51,.11,.14,0x34201d]],7);
    for(let i=0;i<4;i++){
      const leg=part(body.mesh);
      legShape(leg,supports(i,s));
      legs.push([leg.mesh,i,s]);
    }
  }
  const animal=finish();
  for(const [leg,i,s] of legs){
    const g=leg.geometry,p=g.attributes.position;
    const bend=[];
    for(let n=0;n<p.count;n++){
      const x=p.getX(n),y=p.getY(n),z=p.getZ(n);
      // The knee twitches while the planted distal tarsus stays anchored.
      const amount=Math.min(1,Math.max(0,(5.2-y)*.74));
      const radial=Math.hypot(x-1.24,z)/[23,17,12,17][i];
      const flex=Math.sin(Math.PI*Math.min(1,1.2*radial))**2;
      bend.push(-.14*flex,flex*(.72+.2*amount),s*.38*flex);
    }
    g.morphTargetsRelative=true;
    g.morphAttributes.position=[new Float32BufferAttribute(bend,3)];
    leg.updateMorphTargets();g.computeBoundingSphere();
  }
  animal.animate=(t,activity)=>{
    const pluck=activity==='Testing silk';
    for(const [leg,i,s] of legs){
      leg.morphTargetInfluences[0]=(i===0&&pluck?.92:.16)*Math.sin(t*(i?3:6)+i+2*s);
    }
  };
  return animal;
}

// The game's hanging pose and 1.64× display scale are shared by the leg
// tips and the silk. Keep the strands on the bank, outside the photo target.
export const hanging=new Euler(Math.PI-.52,.24,.09);
export function tangle(wood){
  const tip=(i,s)=>new Vector3(...supports(i,s).at(-1)).applyEuler(hanging)
    .multiplyScalar(.00164).add(new Vector3(0,.137,.1));
  const line=(a,b,hue=0x918375,r=.000088)=>wood.rod(a.toArray(),b.toArray(),r,r*.8,hue,3);
  const knots=[];
  for(const s of sides){
    for(let i=0;i<4;i++){
      const p=tip(i,s),k=i*13.9+s*2.1;
      const side=p.x>0?1:-1;
      const q=new Vector3(side*(.066+.028*Math.sin(k)),.082+.036*Math.cos(k),.083+.027*Math.sin(k*2.6));
      const f=p.clone().lerp(q,.42);
      f.y+=.007*Math.sin(k*1.3);
      line(p,f);line(f,q,0xbeb2a0);
      const h=new Vector3(-side*(.077+.016*Math.cos(k)),.106+.023*Math.sin(k),.09+.035*Math.cos(k*3.7));
      const b=p.clone().lerp(h,.54);
      b.y+=.01*Math.cos(k*2);b.z+=.012*s;
      line(p,b,0x706866,.000065);line(b,h);
      knots.push(f,b);
    }
  }
  for(let i=0;i<knots.length;i++){
    const p=knots[i],q=knots[(i*3+5)%knots.length];
    if(p.x*q.x>0||i%3===0)line(p,q,0x877c70,.000069);
  }
}
