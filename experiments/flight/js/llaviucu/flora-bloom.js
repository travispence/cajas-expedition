import { vec, ray, turn, offset } from '../illincocha/plant-mesh.js';

// A climbing vine spans its support shrub. Each contact sits at the mouth,
// just below the angled ~11 cm tube, rather than at the end of the pedicel.
export function passionVine(m,plant,s,rand,d,software){
  const root=vec(0,-.08,0),fork=vec(-.076,.8,-.09),joint=vec(.11,1.55,-.085);
  const seat=offset(s.perches[0],0,-.008,0);
  const end=vec(.13,2.2,-.04);
  m.branch([root,fork,joint,end],[.045,.031,.021,.008],0x553922,d?6:3);
  m.branch([fork,vec(.42,1.19,.06),seat,offset(seat,.12,-.006,0)],[.022,.013,.008,.005],0x61432f,d?5:3);
  if(d){
    for(let j=0;j<(d===2?8:4);j++){
      const p=ray(fork,j*2.4,.45,.24+rand()*.72);
      p.z=Math.min(-.11,p.z);
      m.twig(fork,p,.013,0x6c492b);
      if(d===2&&!software)m.crown(p,.32,.26,j,0xe1f4bc);
      for(let k=0;k<(d===2?21:9);k++){
        const t=fork.clone().lerp(p,.57+.43*rand());
        m.blade(t,ray(t,k*2.4,.14+rand()*.17,.31*rand()-.14),.047,k%2?0x59763b:0x496b36,.019);
      }
    }
    const vine=[];
    for(let i=0;i<16;i++){
      const v=i/16;
      const p=v<.5?root.clone().lerp(fork,v*2):fork.clone().lerp(joint,2*v-1);
      vine.push(ray(p,v*27,.052,0));
    }
    m.branch(vine,vine.map(()=>.0046),0x5d7138,3);
  }
  for(const [j,mouth] of s.flowers.entries()){
    const back=offset(mouth,0,.105,-.034);
    const elbow=offset(back,0,.118,-.03);
    const shoulder=vec(mouth.x*.71,elbow.y+.055,.05);
    const top=j===2?end:joint;
    if(!d){
      m.twig(top,elbow,.015,0x556020,3);
      m.twig(elbow,mouth,.022,0xda386b,3);
      m.bud(mouth,.048,.032,0xf66699,3);
      m.blade(top,shoulder,.18,0x498443);
      continue;
    }
    const shoulderLow=offset(shoulder,0,-.044,0);
    m.branch([top,shoulderLow,elbow],[.017,.011,.006],0x553922,4);
    m.branch([top,shoulder,elbow,back],[.005,.004,.003,.002],0x708435,4);
    for(let k=0;k<(d===2?13:5);k++){
      const stem=k%2?shoulder.clone().lerp(elbow,rand()):top.clone().lerp(shoulder,rand());
      const a=k*2.4;
      const start=ray(stem,a,.056,.032);
      m.twig(stem,start,.0018,0xa5ac58,3);
      for(const l of [-1,0,1]){
        const tip=ray(start,a+.71*l,l?.085:.126,.037*rand()-.02);
        if(d===2&&k%2===0)m.leaf(start,tip,.026,k%3?0x407641:0x58863f,0x88a367,.012);
        else m.blade(start,tip,.037,0x527e3d,.008);
      }
      if(d===2&&k%2===1){
        const side=ray(start,a+.4,.095,.074);
        m.twig(start,side,.0018,0x6c873c,3);
        for(const l of [-1,0,1])m.blade(side,ray(side,a+.61*l,.127,.055*rand()-.037),.033,0x59803b,.013);
      }
      if(d===2&&k%3===0){
        const tendril=[];
        for(let n=0;n<13;n++)tendril.push(ray(stem,n*.89,.02*(n/12),n*.007));
        m.branch(tendril,tendril.map(()=>.00078),0x96a942,3);
      }
    }
    const cup=offset(mouth,0,.025,-.008);
    m.branch([back,cup,mouth],[.007,.009,.018],0xd43867,d===2?10:6);
    m.bud(back,.009,.011,0xa9bb55);
    m.bud(mouth,.016,.009,0x9c164a);
    for(let k=0;k<10;k++){
      const a=k*turn/10;
      const base=ray(mouth,a,.009,.001);
      const tip=ray(mouth,a,k%2?.055:.051,-.011+.014*Math.sin(a));
      const col=k%2?0xf44584:0xff79a5;
      if(d===2)m.leaf(base,tip,.012,col,k%2?0xd93664:0xe46382,-.006);
      else m.blade(base,tip,.014,col,-.004);
      if(d===2)m.blade(base,ray(mouth,a,.017,-.009),.002,0xfff1ca);
    }
    const centre=offset(mouth,0,-.035,.012);
    m.twig(mouth,centre,.0025,0xf4d58d);
    for(let k=0;k<5;k++){
      const p=ray(centre,k*turn/5,.014,.003);
      m.twig(centre,p,.0015,0xc8b969,3);
      m.bud(p,.0048,.0023,0xf7c848,4);
    }
  }
}

const shrubs={
  // leaf length and half-width, colour, number per node, distant flower
  axinaea:[.17,.056,0x356338,2,0xe48ba1],
  'viburnum-triphyllum':[.127,.052,0x416b39,3,0xfff5ce],
  monnina:[.132,.019,0x497b48,1,0x5856cb],
  'berberis-conferta':[.061,.017,0x3b6129,3,0xffbf23],
  baccharis:[.078,.016,0x617d43,1,0xf2eed6],
  hypericum:[.043,.011,0x496835,2,0xffcc19],
  'gaultheria-shoots':[.056,.022,0x435933,1,0xff93be],
  'gynoxys-corymbs':[.128,.04,0x6b823d,2,0xffc927],
  calceolaria:[.068,.015,0x568735,1,0xffd21d],
  'fuchsia-loxensis':[.097,.021,0x4a7532,3,0xe31e35],
  palicourea:[.151,.054,0x365530,2,0xffcf32],
};

function pendant(m,p,id,colour,fine){
  if(id==='fuchsia-loxensis'){
    const base=offset(p,0,.06,0),tip=offset(p,0,-.025,0);
    m.twig(base,p,.009,0xdd1b31,5);
    m.bud(p,.013,.02,0xb61533);
    for(let i=0;i<4;i++)m.blade(p,ray(p,i*turn/4,.026,-.03),.008,0xfc353c);
    if(fine)for(let i=0;i<8;i++){
      const q=ray(tip,i*turn/8,.006,-.024);
      m.twig(p,q,.0009,0xdb2a48,3);
      m.bud(q,.0016,.003,0xf9c73c,4);
    }
    return;
  }
  const n=fine?6:2;
  for(let j=0;j<n;j++){
    const tip=ray(p,j*2.4,.022,j*.011);
    const top=offset(p,0,.059,0);
    m.twig(top,tip,.0015,0x806432,3);
    m.bud(tip,.009,.013,colour);
    if(fine){
      if(id==='gaultheria-shoots')m.bud(offset(tip,0,-.012,0),.005,.003,0xfce8d6,4);
      else for(let k=0;k<5;k++)m.blade(tip,ray(tip,k*turn/5,.009,-.013),.006,0xffcf37);
    }
  }
}

function inflorescence(m,p,id,col,rand,fine){
  if(id==='hypericum'||id==='axinaea'){
    const rose=id==='axinaea';
    for(let i=0;i<5;i++){
      const a=i*turn/5;
      const tip=ray(p,a,rose?.021:.026,rose?.026:.007);
      if(fine)m.leaf(p,tip,.011,col,rose?0xde7a88:0xe8a21b,-.004);
      else m.blade(p,tip,.012,col);
    }
    m.bud(p,.01,.012,0xe69316);
    if(fine)for(let i=0;i<12;i++){
      const tip=ray(p,i*2.4,.009,.012+.008*rand());
      m.twig(p,tip,.00064,0xffb42c,3);
      m.bud(tip,rose?.003:.0016,.003,0xffb929,3);
    }
  } else if(id==='calceolaria'){
    const q=offset(p,0,.009,-.003);
    m.bud(p,.018,.021,col,fine?10:6);
    m.bud(q,.012,.015,0xe6a614,5);
    m.bud(offset(q,0,.009,.009),.01,.006,0xffdf22,5);
  } else if(id==='monnina'){
    const tip=offset(p,.008,.089,.01);
    m.twig(p,tip,.003,0x708938,4);
    for(let j=0;j<(fine?18:6);j++){
      const start=p.clone().lerp(tip,j/(fine?18:6));
      const q=ray(start,j*2.4,.013,.005);
      m.blade(start,q,.006,col,.004);
      if(fine)m.bud(q,.004,.006,j%3?0x7069cb:0xbebaf1,4);
    }
  } else {
    const warm=id==='palicourea',gold=id==='gynoxys-corymbs';
    const stalk=warm?0xe8a925:0x88903f;
    const n=fine?10:4;
    for(let i=0;i<n;i++){
      const q=i?ray(p,i*2.4,.022+i*.004,rand()*.03):p;
      if(i)m.twig(offset(p,0,-.028,0),q,.0015,stalk,3);
      m.bud(q,fine?.008:.014,gold?.013:.008,col,4);
      if(fine)for(let j=0;j<6;j++)m.blade(q,ray(q,j*turn/6,.011,.01),.003,
        warm?0xffda67:gold?0xffd43c:0xfffce2);
    }
  }
}

export function shrub(m,{id,height:h,radius:r},s,rand,d) {
  const [length,width,leaf,whorl,col]=shrubs[id];
  const hanging=['gaultheria-shoots','fuchsia-loxensis','berberis-conferta'].includes(id);
  const root=vec(0,-.055,0),trunk=vec(.012,h*.29,-.03);
  if(d)m.twig(root,trunk,.027,0x644333,5);
  for(const [j,p] of s.flowers.entries()){
    if(!d){
      m.twig(root,p,.017,0x594835,3);
      m.blade(root,p,r*.26,leaf,r*.21,.8);
      m.bud(p,.043,.032,col,3);
      continue;
    }
    const b=j*2.4+.66;
    const tip=offset(p,0,hanging?.06:-.028,0);
    const mid=ray(trunk,b+.35-.59*rand(),r*(.33+.38*rand()),(tip.y-trunk.y)*(hanging?.87:.35+.28*rand()));
    const start=j%2?trunk:root;
    const thickness=.009*h+.001;
    const shoulder=mid.clone().lerp(tip,.62);
    shoulder.y+=hanging?.083:0;
    m.branch([start,mid,shoulder,tip],[thickness,thickness*.49,thickness*.3,.002],0x6b4729,d===2?5:3);
    if(!hanging)m.twig(tip,p,.0027,0x9c9548,3);
    const fine=d===2;
    if(hanging)pendant(m,p,id,col,fine);
    else inflorescence(m,p,id,col,rand,fine);
    const count=(fine?36:10)/whorl;
    for(let i=0;i<count;i++){
      const t=i/count;
      const node=t<.4?start.clone().lerp(mid,.43+1.425*t):t<.8?
        mid.clone().lerp(shoulder,(t-.4)*2.5):shoulder.clone().lerp(tip,(t-.8)*5);
      const a=b+i*(whorl===1?2.4:Math.PI/whorl);
      if(id==='berberis-conferta')m.blade(node,ray(node,a+.27,.04,-.027),.0021,0xd3994e);
      for(let j=0;j<whorl;j++){
        const dir=a+turn*j/whorl;
        const q=ray(node,dir,length*(.77+.34*rand()),(.64*rand()-.28)*length);
        if(fine&&i%7===1)m.leaf(node,q,width,leaf,id==='gynoxys-corymbs'?0xc7c998:0x91a55d,.009);
        else m.blade(node,q,width,leaf,.008,.73+.54*rand());
      }
    }
    if(fine)for(let k=0;k<6;k++){
      const node=start.clone().lerp(mid,.41+k*.113);
      const q=ray(node,b+k*1.99,r*(.21+.22*rand()),(.13+.15*rand())*h);
      m.twig(node,q,.005,0x554235,3);
      for(let i=0;i<11;i++){
        const point=node.clone().lerp(q,i/11);
        m.blade(point,ray(point,i*2.4,length*1.12,.088*rand()-.042),width*1.08,leaf,.008,.74+.31*rand());
      }
    }
  }
}
