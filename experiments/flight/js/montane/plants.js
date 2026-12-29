import {plantMesh,randomStream,radial,tau,golden,v} from './mesh.js';

// Companion plants for the evergreen forest. Only the flowers enter the
// existing pollination simulation. Ferns reproduce by spores.
export const forestPlants=[
  {id:'vallea',name:'Vallea stipularis',mark:'Look for heart-shaped leaves and dangling pink flowers with notched petals.'},
  {id:'salvia',name:'Salvia corrugata',mark:'Pairs of puckered leaves sit below upright spikes of blue-violet flowers.'},
  {id:'forest-fern',name:'Forest fern',mark:'Paired leaflets taper along the frond. The young frond uncurls from a tight coil.'},
  {id:'barnadesia',name:'Barnadesia arborea',mark:'Look for spines where the leaves meet the stem and pale hairs beneath the pink flower heads.'},
];

// One of the five exposed pollen-bearing tips in the detailed bell.
// Use this same end point for the baked filament and for visiting feet.
export function bellAnther(cap,angle,size){
  return cap.clone().add(radial(angle,.19*size,-(.91+.05*Math.sin(4*angle))*size));
}

function bell(m,base,angle,size) {
  const hub=base.clone().add(radial(angle,.012,-.032));
  m.stem(base,hub,.0018,.001,0x89292c,3);
  m.stem(hub,hub.clone().add(v(0,-size*.86,0)),size*.28,size*.20,0xfbc664,5);
  for(let k=0;k<5;k++){
    const a=angle+tau*k/5;
    const center=hub.clone().add(radial(a,.42*size,-.52*size));
    const spread=radial(a+Math.PI/2,.4*size);
    const left=m.point(center.clone().sub(spread),0xb41545);
    m.point(hub,0xaf273d);
    m.point(center.clone().add(spread),0xf27788);
    m.idx.push(left,left+1,left+2);
    const mid=m.point(center,0xe94870);
    for(let j=0;j<=6;j++) {
      const p=hub.clone().add(radial(a,.63*size,-size*(j%2?1.11:.89))).addScaledVector(spread,(j/3-1)*1.2);
      const edge=m.point(p,0xff849c,j%2?1.15:.88);
      if(j)m.idx.push(mid,edge-1,edge);
      if(j===0)m.idx.push(mid,left,edge);
      if(j===6)m.idx.push(mid,edge,left+2);
    }
  }
}

// Follow a crooked leader up through the canopy. Attach new branches at
// different nodes, with a fork partway up each one. The root flare keeps
// young woody plants seated on a sloping trail shoulder.
function sapling(m,roll,bark){
  const lean=tau*roll(),nodes=[v(0,-.11,0),v(),radial(lean,.034,.14)];
  for(let i=0;i<8;i++){
    const t=i/7;
    nodes.push(radial(lean+.83*Math.sin(i*1.32),.036+t*.071,.22+t*.52+.043*roll()));
  }
  for(let i=1;i<nodes.length;i++){
    const d=.049-.0034*i;
    m.stem(nodes[i-1],nodes[i],i===1?.076:d+.004,d,bark,8,.59+.058*i);
  }
  for(let i=0;i<6;i++){
    const angle=lean+i*golden;
    const foot=radial(angle,.092+.049*roll(),.006);
    m.stem(nodes[2],foot,.022,.012,bark,5,.66);
    m.stem(foot,radial(angle+.25,.18,-.116),.013,.006,bark,4,.58);
  }
  return (index,angle,spread,rise)=>{
    const base=nodes[index+3],kink=angle+roll()*.92-.46;
    const turn=base.clone().add(radial(kink,spread*.43,rise*.3));
    const tip=base.clone().add(radial(angle,spread,rise));
    m.stem(base,turn,.021,.016,bark,6,.77);
    m.stem(turn,tip,.016,.011,bark,6,.95);
    return {turn,tip};
  };
}

function vallea(m,roll) {
  const limb=sapling(m,roll,0x674431);
  for(let i=0;i<8;i++){
    const a=i*golden+roll()*.55;
    const {turn,tip:bend}=limb(i,a,.21+roll()*.19,.23+.042*i);
    for(let j=0;j<4;j++){
      const angle=a+(j-1.5)*1.26;
      let p=turn.clone().lerp(bend,.19+.27*j);
      const reach=.23+.21*roll(),rise=.25+.38*roll();
      for(let k=0;k<6;k++) {
        const tip=p.clone().add(radial(angle,reach/6,rise*(.23-.025*k)));
        m.stem(p,tip,.009-k*.0012,.007-k*.0012,0x87523b,4);
        const side=angle+(k%2?1:-1)*(1+roll());
        const leaf=tip.clone().add(radial(side,.026,.008));
        m.stem(tip,leaf,.002,.001,0xa04f3b,3);
        m.leaf(leaf,side,.085+.052*roll(),.022-.073*roll(),.046+.014*roll(),
          k===5&&roll()<.24?0xb85f36:0x709447,.55+.35*roll()+k*.075,'heart');
        p=tip;
      }
      if(roll()>.29)for(let k=0;k<4;k++){
        const b=angle+1.6*k;
        const end=p.clone().add(radial(b,.04+roll()*.034,.021-.035*k/4));
        m.stem(p,end,.002,.0015,0x843d34,3);
        (m.bell??bell)(m,end,b,.026+.011*roll());
      }
    }
  }
}

function salvia(m,roll) {
  for(let i=0;i<14;i++) {
    const a=i*golden,r=.12+roll()*.39,h=.46+.45*roll();
    let p=radial(a,r*.13,-.045);
    for(let k=0;k<6;k++) {
      const t=(k+1)/6;
      const tip=radial(a,r*(.14+.86*Math.sin(t*1.51)),h*t);
      m.stem(p,tip,.008-k*.0009,.007-k*.0009,0x695037,4);
      const angle=a+k*Math.PI/2;
      for(const side of [angle,angle+Math.PI]){
        const size=.87+.28*roll()-.31*t;
        m.leaf(tip,side,.104*size,(roll()-.6)*.058,.013*size,0x4c804b,.63+.48*roll()+t*.22,'sage');
      }
      p=tip;
    }
    for(let k=0;k<7;k++){
      const angle=a+k*1.62;
      const tip=p.clone().add(radial(a,.005,.029));
      m.stem(p,tip,.003,.0024,0x592853,4);
      for(const b of [angle,angle+Math.PI]){
        const lip=tip.clone().add(radial(b,.012,.007));
        if(m.sageFlower){m.sageFlower(tip,b,lip,k);continue;}
        m.stem(tip,lip,.003,.005,0x693260,4);
        if(k<5){
          const throat=lip.clone().add(radial(b,.021,.008));
          m.stem(lip,throat,.003,.006,0x523298,5);
          m.leaf(throat,b,.011,-.007,.008,0x7661ee,1.25);
          m.leaf(throat,b,.006,.011,.005,0x4c3bba,1.13);
        }
      }
      p=tip;
    }
  }
}

function fern(m,roll) {
  for(let j=0;j<12;j++){
    const a=j*golden+.35*roll(),length=.49+.32*roll();
    const upright=j/12,h=length*(.48+.63*upright);
    const point=t=>radial(a,length*(1-.44*upright)*t**1.52,h*(t*(2.05-1.38*t)+.24*t*upright)-.014);
    for(let i=0;i<17;i++) {
      const t=i/17,base=point(t);
      m.stem(base,point(t+1/17),.006-.005*t,.0056-.005*t,0x92ad4f,3,.52+t);
      m.scale?.(base,a,t,j);
      if(i<3)continue;
      const size=.155*length*(.16+Math.sin(Math.PI*(t-.07)))**.82;
      for(const sign of [-1,1]){
        const angle=a+sign*(1.22-.69*t*t);
        const light=.56+.64*t+roll()*.2;
        if(m.pinna)m.pinna(base,a,angle,size,t,j,sign,light,point(t+1/17));
        else m.leaf(base,angle,size,(.49-t)*size*.68,.013*(1.25-t*t),j%3?0x66973c:0x42783f,light);
      }
    }
  }
  const coil=t=>radial(.7,.048*Math.cos(t)*(1-t*.066),.68+.048*Math.sin(t)*(1-t*.066));
  if(m.fiddlehead)return m.fiddlehead(coil);
  m.stem(v(0,-.02,0),coil(0),.009,.005,0x89a439,5);
  for(let i=0;i<26;i++)m.stem(coil(i*.4),coil(i*.4+.4),.005,.004,0xb3c85b,4);
}

function barnadesia(m,roll){
  function flower(start,a,open){
    const cup=start.clone().add(radial(a,.016,.023));
    if(m.thistleHead){
      const tips=Array.from({length:11},(_,i)=>cup.clone().add(radial(a+i*golden,.006+.004*roll(),.016+.01*roll())));
      return m.thistleHead(start,cup,a,tips,open);
    }
    m.stem(start,cup,.005,.012,0x874060,7);
    for(let i=0;i<10;i++){
      const b=a+i*golden;
      const base=start.clone().lerp(cup,.12+.04*i);
      // Light hairs at the tips of the overlapping bracts.
      const tip=base.clone().add(radial(b,.013,.016));
      m.leaf(base,b,.013,.016,.005,0xac7281,.94);
      m.stem(tip,tip.clone().add(radial(b,.002,.005)),.00096,.0001,0xf2d2cc,3);
    }
    for(let i=0;i<11;i++){
      const b=a+i*golden;
      const tip=cup.clone().add(radial(b,.006+.004*roll(),.016+.01*roll()));
      m.stem(cup,tip,.0018,.0025,0xbe2874,3);
      m.leaf(tip,b,open?.016:.006,open?.005:.012,.0036,i%4?0xf24292:0xff8ab2,1.21);
    }
  }
  const limb=sapling(m,roll,0x664731);
  for(let j=0;j<8;j++){
    const a=j*golden+.4*roll(),r=.23+.26*roll();
    const {turn,tip}=limb(j,a,r*.63,.25+.035*j);
    for(let i=0;i<3;i++){
      const angle=a+(i-1)*(1.04+.42*roll());
      const elbow=turn.clone().lerp(tip,.26+.36*i);
      let p=elbow;
      const h=.38+.52*roll(),extent=r*(.78+.23*roll());
      for(let k=0;k<9;k++){
        const t=(k+1)/9;
        const end=elbow.clone().add(radial(angle+.15*Math.sin(t*5+j),extent*Math.sin(t*1.44),h*t));
        m.stem(p,end,.009-.006*t,.008-.006*t,0x724233,4);
        const side=angle+k*golden,light=.58+.38*t+.26*roll();
        m.leaf(end,side,.07+.031*roll(),.036*roll()-.022,.021,0x547a35,light);
        m.leaf(end,side+.83,.055,.034,.014,0x849e4c,light);
        if(k%2===0){
          for(const offset of [-.87,.87]){
            m.stem(end,end.clone().add(radial(side+offset,.039,-.014)),.0021,.00011,0xbe925c,3);
          }
        }
        p=end;
      }
      if(roll()<.29)continue;
      for(let k=0;k<2;k++){
        const b=angle+k*2.8;
        const base=p.clone().add(radial(b,.037,.041+.02*roll()));
        m.stem(p,base,.003,.002,0x9c5552,4);
        flower(base,b,roll()>.26);
      }
    }
  }
}

// Compact version for repeated branch colonies. The close specimen below
// resolves the channel, the basal spotting and individual floral bracts.
export function bromeliad(m,base,size,roll,flower=true) {
  for(let j=0;j<19;j++){
    const a=j*golden+.24*roll(),age=j/19;
    const len=(.31+.18*roll())*size;
    const spread=radial(a+Math.PI/2,size*(.024+.019*roll()));
    const hex=j<2?0x956334:j%3?0x77933d:0x9fa449;
    let last;
    for(let i=0;i<=7;i++){
      const t=i/7,w=.016+(1-t**2)*(.72+.24*Math.sin(4*t));
      const p=base.clone().add(radial(a,len*t*(.23+.78*(1-age)),len*t*(1.35-.5*age-(1.68-1.6*age)*t)));
      const light=.35+.94*t+.13*age;
      const k=m.point(p.clone().addScaledVector(spread,-w),hex,light);
      m.point(p.clone().sub(radial(a,-.012*w*size,.016*w*size)),hex,.63*light);
      m.point(p.clone().addScaledVector(spread,w),hex,light*1.15);
      if(i){m.quad(last,k,k+1,last+1);m.quad(last+1,k+1,k+2,last+2);}
      last=k;
    }
  }
  if(!flower)return;
  for(let j=0;j<3;j++){
    const a=j*golden;
    let p=base.clone().add(radial(a,.19*size,(.19+j*.045)*size));
    m.stem(base,p,.009*size,.005*size,0xb63e1e);
    for(let i=0;i<10;i++){
      const b=a+(i%2?1:-1)*1.13;
      const end=p.clone().add(radial(a,.012*size,.014*size));
      m.stem(p,end,.006*size,.006*size,0xee4428);
      m.leaf(p,b,.030*size,.051*size,.017*size,i<6?0xe52239:0xfe6530,1.05);
      if(i===5 || i===7)m.stem(p,p.clone().add(radial(b,.044*size,.061*size)),.006*size,.008*size,0x844cdd,5);
      p=end;
    }
  }
}

function tank(m,roll){
  // Roots run down and around the bark, behind the basal leaf sheaths.
  for(let i=0;i<16;i++){
    const width=(roll()-.5)*.166,length=.06+.105*roll(),phase=roll()*tau;
    let p=v();
    for(let k=1;k<=12;k++){
      const t=k/12,x=width*t+.009*Math.sin(13*t+phase);
      const end=v(x,-t*length,.004*Math.cos(8*t+phase)-x*x*2.25+.17*t*length);
      m.stem(p,end,.0046-.003*t,.0043-.003*t,i%3?0x785133:0xb29965,4);
      p=end;
    }
  }
  // Roll the leaf section around its tangent as the blade arches out.
  // The younger leaves overlap tightly to form the centre of the tank.
  for(let j=0;j<29;j++){
    const angle=j*golden+roll()*.21,inner=j/29;
    const dead=j<4,length=(.36+.17*roll())*(1-.39*inner**4);
    const spread=.027+.015*roll(),twist=roll()*1.56-.78,phase=roll()*tau;
    const pigment=dead?0x986839:[0x87a842,0x6f9539,0x91a93d,0x547b36][j%4];
    const driedFrom=1.02-roll()**4*.17;
    const forward=radial(angle,1),across=radial(angle+Math.PI/2,1);
    const point=t=>{
      const reach=length*(1.03-.81*inner)*(.41*t+.74*t*t-.32*t**4);
      const h=length*t*(1.06+.1*inner-(1.57-1.41*inner)*t**1.3);
      return forward.clone().multiplyScalar(reach+.024*(1-inner))
        .addScaledVector(across,twist*length*t*t*.34).add(v(0,h,.10*t));
    };
    const veins=Array.from({length:11},()=>.88+.23*roll());
    for(let i=0;i<=29;i++){
      const t=i/29,center=point(t),tangent=point(t+.001).sub(center).normalize();
      const side=across.clone().applyAxisAngle(tangent,twist*t);
      const up=side.clone().cross(tangent).negate().normalize();
      const width=spread*(.014+(1-t**2.27)*(.94+.095*Math.cos(8*t)));
      for(let k=0;k<=10;k++){
        const u=k/5-1;
        const q=center.clone().addScaledVector(side,u*width)
          .addScaledVector(up,width*(.44*u*u+.16*u*Math.sin(9*t+phase)+.022*(k%2)));
        const mottled=!dead && roll()<.36*Math.max(0,1-t*2.03);
        const color=t>driedFrom?0xa7743d:mottled?0x623549:pigment;
        const gain=(.4+.71*Math.sin(1.72*t)+.23*inner)*veins[k]*(k===0||k===10?1.25:.94+.09*roll());
        const n=m.point(q,color,gain);
        if(i && k)m.quad(n-12,n-1,n,n-11);
      }
    }
  }
  // Multiple curved lateral spikes, each with overlapping ranks of
  // crimson bracts and a few open tubular flowers toward the tip.
  for(const [a,span,rise] of [[-1.45,.36,.245],[-.57,.28,.36],[.71,.335,.315],[1.58,.32,.205]]){
    const spike=t=>radial(a+.17*t,span*(.32*t+.68*t*t),rise*(1.62*t-.62*t*t)).add(v(0,0,.035));
    let p=spike(0);
    for(let i=1;i<=23;i++){
      const t=i/23,b=a+(i%2?1:-1)*.94,end=spike(t);
      m.stem(p,end,.005,.0046,i<10?0x9a4423:0xf24431,6);
      const dir=end.clone().sub(p).normalize();
      const size=.051-.016*t;
      const tip=dir.clone().multiplyScalar(size).add(radial(b,.019,size*.39));
      const turn=Math.atan2(tip.x,tip.z);
      m.leaf(p,turn,Math.hypot(tip.x,tip.z),tip.y,.013*(1.25-.43*t),
        i<9?0xb8382b:i<18?0xe92742:0xff6738,.8+.48*t);
      if(i===14 || i===17 || i===19){
        const lip=p.clone().addScaledVector(tip,1.15).add(radial(b,.004,.019));
        m.stem(p,lip,.0043,.0059,0x7351af,8);
        for(let j=0;j<3;j++)m.leaf(lip,b+j*tau/3,.008,.008,.005,0xa489dc,1.2);
        m.stem(lip,lip.clone().add(radial(a,.005,.012)),.0015,.0012,0xfbe4a5,5);
      }
      p=end;
    }
  }
}

function forestRoll(variant){return randomStream(1738+variant*731);}

// Replay just the plant's structural draws for a visitor arriving before its
// mesh has loaded. Mouths are in model metres. Axis points out of the opening.
// The recipe matches both meshes. Upper closed sage buds are excluded.
export function montaneNectar(id,variant=0,withAnthers=false){
  const openings=[];
  const observer={
    stem(){},leaf(){},
    bell(_,base,a,size){
      const cap=base.clone().add(radial(a,.012,-.032));
      const entry={mouth:cap.clone().add(v(0,-size,0)),axis:v(0,-1,0)};
      if(withAnthers){
        entry.cap=cap;
        entry.anthers=Array.from({length:5},(_,i)=>bellAnther(cap,a+tau*i/5,size));
      }
      openings.push(entry);
    },
    sageFlower(_,a,lip,k){
      if(k>=5)return;
      const mouth=lip.clone().add(radial(a,.021,.008));
      openings.push({mouth,axis:radial(a,.021,.008).normalize()});
    }
  };
  if(id==='vallea')vallea(observer,forestRoll(variant));
  if(id==='salvia')salvia(observer,forestRoll(variant));
  return openings;
}

// A bake may provide finer organ surfaces. Keep all main-axis and branch
// decisions in this generator, using identical draws for either resolution.
export function forestPlant(id,variant=0,prepare) {
  const m=plantMesh(),roll=forestRoll(variant);
  prepare?.(m,id,variant);
  ({vallea,salvia,'forest-fern':fern,bromeliad:tank,barnadesia})[id](m,roll);
  return m.finish(id);
}
