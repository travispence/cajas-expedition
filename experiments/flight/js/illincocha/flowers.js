import { offset, plantMesh, ray, turn, vec } from './plant-mesh.js';
import { randomSequence, stops } from './site.js';
import { section, lamina } from '../llaviucu/botany-organs.js';

// Preserve the exact perch and every previous WebGL nectar coordinate.
// The old generator used a single random stream for supports *and*
// decorative parts. Those intervening draws (98 for the lookout and
// 90 on each flowering branch) are now isolated from mesh resolution.
function scaffold(seed,base,perch){
  const layout=randomSequence(seed);
  return Array.from({length:15},(_,i)=>{
    const a=i*2.4+layout()*.23;
    const tip=i?ray(base,a,.2+.43*layout(),.76+.57*layout()):offset(perch,0,-.004,0);
    const knuckle=base.clone().lerp(tip,.58);
    knuckle.x+=layout()*.21-.1;
    knuckle.z+=.12;
    for(let j=0;j<(i?90:98);j++)layout();
    return {a,tip,knuckle};
  });
}

// Narrow stiff blades spiral up the young shoots. The tip turns into
// a pale point, and the two halves shade differently around the keel.
function spine(m,node,b,length,pigment,fold,radius){
  const p=ray(node,b,radius*.77,0);
  const tip=ray(p,b,length*.72,length*.73);
  if(!fold){
    const w=length*.314;
    m.face(m.vertex(ray(p,b+1.57,w,0),pigment,.71,-2),m.vertex(ray(p,b-1.57,w,0),pigment,.92,-2),m.vertex(tip,pigment,1.36,-2));
    return;
  }
  const mid=ray(p,b,length*.44,length*.32);
  const bottom=m.vertex(p,pigment,.55,-2);
  const left=m.vertex(ray(mid,b+Math.PI/2,length*.21,0),pigment,1,-2);
  const centre=m.vertex(offset(mid,0,.0011,0),pigment,1.24,-2);
  const right=m.vertex(ray(mid,b-Math.PI/2,length*.21,0),pigment,.76,-2);
  const edge=m.vertex(tip,0xb9b25b,1.1,-2);
  m.quad(bottom,left,edge,centre);m.quad(bottom,centre,edge,right);
}

// The feeding point sits in the centre of the open florets. A compact
// involucral cup carries the roots of the individual orange bracts.
function headAt(m,head,up,roll,simple,macro){
  const phase=turn*roll();
  if(simple){
    m.bud(offset(head,0,-.023,0),.014,.026,0xed7e14,5);
    for(let i=0;i<7;i++)m.blade(offset(head,0,-.037,0),ray(head,2.4*i,.012,-.004),.0048,0xff9822);
    m.bud(head,.007,.004,0xffbd23,4);
    return;
  }
  section(m,head,up,[[-.053,.0024,0x86703a],[-.046,.006,0x84732b],
    [-.034,.011,0xb35b14],[-.019,.011,0xc66211],[-.017,.0001,0xe38012]],8);
  for(let i=0;i<33;i++){
    const t=i/33,a=phase+i*2.4;
    const origin=ray(head.clone().addScaledVector(up,-.048+.022*t),a,.004+.004*t,0);
    const length=.015+.012*t+.003*roll();
    const reach=.0092+.003*roll()-.005*t*t;
    const dye=t<.18?0xb64b13:t<.67?0xea7612:0xff941d;
    const width=.0036+.001*roll();
    if(macro){
      lamina(m,4,2,(v,u)=>{
        const bow=Math.sin(Math.PI*v);
        const widthHere=width*(.034+.43*(1-v)+.71*bow);
        const axis=ray(origin,a,reach*v+(.002-.0024*u*u)*bow,0).addScaledVector(up,length*v);
        const side=ray(axis,a+Math.PI/2,widthHere*u+.0013*Math.sin(i*7)*v*v,0);
        return [side,v>.88?0xffbf3f:dye,.54+.67*v+.21*u+.23*(1-u*u)];
      },-3);
      continue;
    }
    const mid=ray(origin,a,reach*.73,0).addScaledVector(up,length*.48);
    const tip=ray(origin,a,reach,0).addScaledVector(up,length);
    const base=m.vertex(origin,dye,.57,-3);
    const left=m.vertex(ray(mid,a-Math.PI/2,width,0),dye,.79,-3);
    const ridge=m.vertex(ray(mid,a,.0013,0),dye,1.21,-3);
    const right=m.vertex(ray(mid,a+Math.PI/2,width,0),dye,1,-3);
    const end=m.vertex(tip,0xffb147,1.3,-3);
    m.quad(base,left,end,ridge);m.quad(base,ridge,end,right);
  }
  for(let j=0;j<24;j++){
    const b=phase+j*2.4,r=.008*Math.sqrt(j/24);
    const end=ray(head,b,r,.003*roll()-.0019);
    const dir=ray(up,b,r*24,0).normalize();
    if(macro){
      section(m,end,dir,[[-.021,.00077,0xd8660b],[-.004,.0011,0xed9014],[0,.00145,0xffbf23]],4);
      for(let l=0;l<3;l++)m.blade(end,ray(end,b+turn*l/3,.0014,.0016),.00074,0xffcf34);
      m.twig(end,ray(end,b,.00077,.0031+.0019*Math.sin(j*6+phase)),.00037,0xffda62,3);
    }else{
      const base=offset(end,0,-.019,0);
      m.blade(base,ray(end,b,.0009,.001),.0016,0xf99a12);
      m.blade(end,ray(end,b,.0011,.0024),.00081,0xffde4b);
    }
  }
}

export function chuquiraga(seed,simple=false,inspection=false){
  const macro=inspection&&!simple;
  const m=plantMesh(randomSequence(seed^61612)),roll=randomSequence(seed^88659);
  const base=vec(0,-.07,0),perch=vec(0,1.32,0),flowers=[];
  const stems=scaffold(seed,base,perch);
  const nodes=Array.from({length:4},(_,j)=>ray(base,j*1.57,.063+.043*roll(),.18+.19*roll()));
  for(const q of nodes)m.twig(base,q,.023,0x563722,simple?3:5);
  for(const [i,{a,tip:source,knuckle}] of stems.entries()){
    const head=offset(source,0,.053,0);
    const lean=.094+.104*Math.cos(a*3+seed);
    const up=vec(lean*Math.cos(a),1,lean*Math.sin(a)).normalize();
    const tip=i?head.clone().addScaledVector(up,-.053):source;
    const foot=nodes[Math.round((a%turn)*4/turn)%4];
    const shoulder=tip.clone().lerp(knuckle,.26);
    if(i){
      m.twig(foot,knuckle,.011,0x72452b,simple?3:5);
      m.branch([knuckle,shoulder,tip],[.0056,.0048,.0033],0x455528,simple?3:5);
    }
    else{
      shoulder.copy(offset(tip,-.125,-.16,.048));
      const joint=offset(tip,-.054,-.012,.009),end=offset(tip,.082,-.024,.016);
      const elbow=offset(tip,-.098,-.072,.021),arm=offset(tip,.051,-.01,.009);
      m.branch([foot,knuckle,shoulder,elbow,offset(tip,-.075,-.032,.017),joint,
        offset(tip,-.019,-.001,0),tip,offset(tip,.018,-.001,0),arm,end],
        [.013,.011,.008,.0069,.0062,.006,.0046,.004,.0036,.0026,.0019],0x71482d,simple?4:6);
      m.twig(joint,offset(joint,-.015,.017,.006),.0024,0x71482d);
      m.twig(end,offset(end,.017,.009,.018),.0017,0x70402e);
      for(let j=0;j<14;j++){
        const t=shoulder.clone().lerp(elbow,.14+.056*j);
        spine(m,t,j*2.4,.012,0x738449,!simple,.006);
      }
    }
    const hue=[0x56642e,0x707532,0x587435,0x626c35][i%4];
    const n=simple?24:204;
    for(let j=0;j<n;j++){
      const u=1-(1-j/n)**1.31;
      const start=u<.74?knuckle.clone().lerp(shoulder,u/.74):shoulder.clone().lerp(tip,(u-.74)/.26);
      if(!i&&u>.74)continue;
      const color=j%5? hue:0x819544;
      const fold=macro&&j%2===1;
      spine(m,start,a+2.4*j,simple?.029:.0107+.0013*roll(),color,fold,.0056-.002*u);
    }
    if(!simple)for(let k=0;k<8;k++){
      const start=k<3?foot.clone().lerp(knuckle,.36+.22*k):knuckle.clone().lerp(shoulder,.17*(k-3));
      const b=a+(k%2?1:-1)*(.38+.31*k);
      const lower=k<3;
      const end=ray(start,b,(lower?.17:.07)+.048*roll(),.076+.097*roll());
      if(lower)end.y+=.098;
      const joint=start.clone().lerp(end,.36);
      joint.y-=.015;
      m.branch([start,joint,end],[.004,.0041,.0032],0x55602f,3);
      const nLeaf=lower?26:34;
      for(let l=0;l<nLeaf;l++){
        const p=joint.clone().lerp(end,l/nLeaf);
        const length=.0107+.0013*roll();
        if(macro||l%4)spine(m,p,b+2.4*l,length,hue,false,.004-.000019*l);
      }
      // Short shoots form second-order fans around the older branches.
      if(lower)for(const sign of [-1,1]){
        const from=joint.clone().lerp(end,.38);
        const sprig=ray(from,b+sign*1.07,.084,.064);
        m.twig(from,sprig,.0039,0x475122,3);
        for(let l=0;l<12;l++)spine(m,from.clone().lerp(sprig,l/12),b+l*2.4,.012,hue,false,.0027);
      }
      for(let l=0;l<4;l++)spine(m,end,l*2.4+b,.011,0x7d923b,false,.001);
      if((i+k)%3===1){
        const bud=offset(end,0,.007,0);
        m.bud(bud,.006,.009,k%3?0x829439:0xb9781f,4);
        if(macro)for(let l=0;l<7;l++)m.blade(end,ray(bud,l*2.4,.006,.006),.003,0x7b8437);
      }
    }
    if(!i)continue;
    flowers.push(head);
    headAt(m,head,up,roll,simple,macro);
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
