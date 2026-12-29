import { ray, turn, offset, vec } from '../illincocha/plant-mesh.js';

// Bark, leaves in shade / open light / new growth, texture tint and
// crown depth. Sprays and lower feeding limbs have different leaf forms.
const trees={
  'miconia':     [0x614432,0x284735,0x426c39,0x85a552,0xd9f6af,.34],
  'myrcianthes': [0x9b502d,0x243e2d,0x456736,0x7c8635,0xedf8ab,.39],
  'weinmannia':  [0x564331,0x364731,0x64733b,0x9aa54f,0xfbf8ae,.49],
  'hedyosmum':   [0x5f5039,0x224638,0x336547,0x74a456,0xcaefce,.46],
  'ocotea':      [0x665643,0x1c3e32,0x35593a,0x5f8a47,0xcde7bc,.35],
  'prumnopitys': [0x493329,0x1a3931,0x2b5241,0x5c8a57,0xb3d6c9,.59],
  'cornus':      [0x625344,0x394c2c,0x607c36,0x92ac50,0xf3ffbb,.38],
  'vallea':      [0x654331,0x29492b,0x4d7637,0x8aa747,0xe1fba8,.33],
};

// Closed, irregular volumes hold the silhouette in the software renderer
// and underneath the translucent sprays in the textured woodland.
function clump(m,p,w,h,a,c,n) {
  const top=m.vertex(ray(p,a,w*.16,h),c[3],.88);
  const base=m.vertex(ray(p,a+.9,-w*.12,-h*.72),c[1],.52);
  for(let i=0;i<n;i++){
    const q=ray(p,a+i*turn/n,w*(.97+.07*Math.cos(i*2)),h*.23*Math.sin(i*4));
    const j=m.vertex(q,c[2],.69+.36*Math.cos(i*1.7));
    const next=base+1+(i+1)%n;
    m.face(j,top,next);
    m.face(j,next,base);
  }
}

// Two staggered rings soften the canopy against bright sky. Small scallops
// interrupt the contour so adjacent masses can overlap without a regular grid.
function spray(m,p,w,h,a,c) {
  const centre=m.vertex(ray(p,a,.21*w,.91*h),c[3],.86);
  const underside=m.vertex(ray(p,a,-.18*w,-.76*h),c[1],.4);
  for(let j=0;j<5;j++){
    const t=a+j*turn/5;
    const square=.86+.14*Math.sin(4.3*t);
    const k=m.vertex(ray(p,t,w*square,-h*(.15+.28*Math.cos(t*3.12))),c[1],.72);
    m.vertex(ray(p,t+.46,w*square*.91,h*(.51+.23*Math.cos(t*3))),c[2],.86+.4*Math.sin(t*1.6));
    const next=underside+1+(j+1)%5*2;
    m.face(k,next,underside);
    m.face(k+1,centre,next+1);
    m.quad(k,k+1,next+1,next);
  }
}

function leafFan(m,origin,a,id,c,rand,fine) {
  const feather=id==='prumnopitys'||id==='weinmannia';
  const end=ray(origin,a,feather?.225:.17,.08);
  m.twig(origin,end,.004,c[0],3);
  const count=feather?11:id==='myrcianthes'?6:4;
  for(let j=0;j<count;j++){
    const start=origin.clone().lerp(end,(j+1)/count);
    const axis=a+(id==='hedyosmum'?(j%2)*1.57:0);
    for(const sign of [-1,1]){
      const l=feather?.032+.01*rand():id==='myrcianthes'?.061:.123+.04*rand();
      const w=l*(id==='prumnopitys'?.078:id==='vallea'?.42:id==='ocotea'?.18:.28);
      const b=axis+sign*(1.19-.48*j/count);
      const tip=ray(start,b,l,l*(.23-.45*rand()));
      const leaf=c[(j%2)+2];
      if(fine&&!feather && j===1){
        m.leaf(start,tip,w,leaf,0x8b995e,.012,id==='miconia');
        if(id==='miconia')for(const d of [-1,1]){
          const mid=ray(start,b+d*.36,l*.48,.018+(tip.y-start.y)*.5);
          m.branch([start,mid,tip],[.0007,.0006,.00012],0xbec86b,3);
        }
      } else {
        m.blade(start,tip,w,leaf,l*.13,.73+rand()*.27);
        if(id==='vallea')for(const d of [-1,1])m.blade(start,ray(start,b+d*.59,l*.56,.024),w*.56,leaf,.01);
      }
    }
  }
}

function feedingBranch(m,id,c,s,rand,fine,i) {
  const p=s.perches[i],sign=Math.sign(p.x),fork=s.forks[[1,0,2][i]];
  const seat=offset(p,0,-.019,0);
  const elbow=offset(fork,0,-.047,0),tip=offset(seat,sign*.28,-.02,-.025);
  const bend=elbow.clone().lerp(seat,.57);
  bend.y-=.11;
  const nodes=[vec(0,fork.y-.41,0),elbow,bend,offset(seat,-.11*sign,.002,0),seat,offset(seat,.08*sign,0,0),tip];
  m.branch(nodes,[.072,.047,.036,.026,.019,.014,.006],c[0],fine?8:5);
  const twig=offset(elbow,-.075*sign,.19,-.15);
  m.twig(elbow,twig,.024,c[0]);
  if(fine) {
    for(let j=0;j<12;j++){
      const t=j/12,v=elbow.clone().lerp(bend,t),r=.018+rand()*.035;
      m.bud(offset(v,rand()*.04,.032,.018),r,r*.58,[0x798044,0x687031,0x9a9b55][j%3],4);
      const tail=offset(v,.012,-.03,.027);
      m.blade(tail,offset(tail,.018,-.08-rand()*.21,.02),.008,0x747742,.01);
    }
    leafFan(m,twig,i*2.4,id,c,rand,id!=='miconia');
    for(let j=0;j<3;j++){
      const q=ray(twig,i*2.3+j*2.1,.24,.22*rand());
      m.twig(twig,q,.005,c[0],3);
      for(let k=0;k<8;k++)m.blade(q,ray(q,k*2.4,.16,.094*rand()-.041),.048,c[k%2+2],.018);
    }
  }
  const cluster=offset(tip,.08*sign,-.09,-.056);
  m.twig(tip,cluster,.006,c[0]);
  for(let j=0;j<(fine?4:1);j++)leafFan(m,cluster,i*2+j*1.68,id,c,rand,fine&&j===0&&id==='miconia');

  if(s.fruit[i]){
    // The nearest berries are placed with the bill in mind. Keep the top
    // of the twig open for arriving birds, including the shorter tanager.
    const f=s.fruit[i],stem=offset(f,.019*sign,-.059,-.017);
    m.twig(i?nodes[5]:tip,stem,.005,c[0]);
    m.twig(stem,f,.002,0x834a29);
    m.bud(f,.012,.011,0x431f49,6);
    for(let j=0;j<(fine?17:4);j++){
      const q=ray(stem,2.4*j,.019+rand()*.027,.008+rand()*.053);
      m.twig(stem,q,.0013,0xa25339,3);
      m.bud(q,.008,.009,[0x46204d,0x634070,0x883053,0xbe6561,0x4b3563][j%5],5);
      if(fine)m.bud(offset(q,0,.0087,0),.003,.0017,0x2f142b,4);
    }
  }
  if(s.flowers[i]){
    const f=s.flowers[i];
    m.twig(tip,f,.002,c[0]);
    m.bud(f,.012,.021,0xe67775);
    for(let k=0;k<5;k++){
      const a=k*turn/5;
      for(const j of [-1,1])m.blade(f,ray(f,a+.21*j,.023,-.037),.01,0xf86789);
    }
  }
}

export function canopyTree(m,{id,height:h,radius:w},s,rand,d,software) {
  const c=trees[id],bark=c[0],conifer=id==='prumnopitys';
  const root=vec(0,-.29,0),a=turn*rand()+h*.61,r=.057+h*.014;
  const knee=vec(0,1.18,0),crotch=vec(0,2.95,0);
  const leader=ray(crotch,a,w*(conifer?.033:.14),h*.94-crotch.y);
  // Keep tree identity (incl lean and major limbs) stable as detail changes.
  const arms=[];
  for(let i=0;i<(conifer?10:7);i++){
    const f=i/(conifer?9:6),b=a+i*2.39996+rand()*.31;
    const level=h*(.89-c[5]*(1-f)+.045*Math.sin(i*5.91+a));
    const foot=w*(conifer?.65-.62*f:.63-.41*f*f);
    const end=ray(vec(0,level,0),b,foot*(.77+.32*rand()),0);
    const y=Math.max(2,level-h*.13);
    const start=y>crotch.y?crotch.clone().lerp(leader,(y-crotch.y)/(leader.y-crotch.y)):vec(0,y,0);
    const p=ray(start,b-.16,w*.21,h*.076);
    arms.push({start,p,end,b,f});
  }
  m.branch([root,knee,crotch,leader],[r*1.29,r,r*.84,.033],bark,[3,6,9][d]);
  if(!d){
    // Keep every skyline limb textured, even on trees reduced for the
    // frame budget. A smaller solid interior catches gaps between sprays.
    for(const [i,{end,b,f}] of arms.entries()){
      const span=w*(conifer?.71-.37*f:.63),rise=h*(conifer?.13:.14);
      if(software){
        clump(m,end,span,rise,b,c,4);
        continue;
      }
      m.crown(end,span*1.19,rise*1.31,b,c[4]);
      if(i%3===1)clump(m,end,span*.48,rise*.56,b,c,3);
      else if(!conifer&&i<6)m.crown(ray(end,b,.31*span,.07*rise),span,rise,b+1.23,c[4]);
    }
    return;
  }
  const fine=d===2;
  for(let j=0;j<(fine?7:4);j++){
    const b=j*2.4+a;
    m.branch([vec(0,.58,0),ray(root,b,r*1.32,.39),ray(root,b,r*4,.1)],[r*.56,r*.44,.028],bark,fine?6:3);
  }
  for(let i=0;i<3;i++)feedingBranch(m,id,c,s,rand,fine,i);
  for(const {start,p,end,b,f} of arms){
    const width=w*(conifer?.52-.29*f:.49);
    const twist=Math.cos(8*b)*.16;
    const rise=conifer?h*.069:h*.088;
    m.branch([start,p,end],[r*.43,r*.26,.022],bark,fine?6:3);
    clump(m,end,width*(software?.78:.52),rise*(software?1:.61),b,c,6);
    for(let j=0;j<(fine?6:3);j++){
      const t=b+j*2.4;
      const tip=ray(end,t,width*(.5+twist),rise*(1.52*rand()-.63));
      if(fine)m.twig(end,tip,.018,bark,3);
      if(software&&fine)spray(m,tip,width*.81,rise*(1+twist),t,c);
      else if(software)clump(m,tip,width*.72,rise*.89,t,c,3);
      else m.crown(tip,width*.83,rise*.96,t,c[4]);
      if(fine)for(let k=0;k<10;k++){
        const origin=ray(tip,k*2.4,width*.51,rise*(rand()-.5));
        m.blade(origin,ray(origin,k*2.4,width*.43,rise*.41*(rand()-.36)),width*.09,c[k%2+2],.047);
      }
    }
  }
  // WebGL already shades these trunks with the park’s bark and moss maps.
  if(fine&&software)for(let i=0;i<40;i++){
    const a=i*2.4;
    const p=ray(root,a,r*(1.02-.14*i/40),.39+i*.061);
    const size=.012+rand()*.031;
    m.bud(p,size,size*1.46,[0x657045,0x8f8a5c,0x433b2a,0xa1a27c][i%4],4);
  }
}

export function fallenLog(m,plant,s,rand,d){
  const nodes=[vec(-1.6,.15,0),vec(-.43,.18,.044),vec(.58,.16,.018),vec(1.6,.14,0)];
  const radii=[.19,.18,.162,.123];
  m.branch(nodes,radii,0x493527,[5,9,16][d]);
  // Uneven split ends with pale sapwood outside a dark decaying heart.
  for(const [p,r,sign] of [[nodes[0],radii[0],-1],[nodes[3],radii[3],1]]){
    const hub=m.vertex(offset(p,-.09*sign,0,0),0x311f18);
    const n=[5,9,16][d];
    for(let j=0;j<n;j++){
      const a=turn*j/n;
      const q=offset(p,0,r*Math.sin(a),r*Math.cos(a));
      const b=m.vertex(q,j%3?0x855637:0xb08c60);
      m.face(hub,b,hub+1+(j+1)%n);
    }
  }
  m.twig(nodes[1],vec(-.54,.56,.25),.069,0x49321d);
  m.twig(nodes[2],vec(.71,.45,-.22),.054,0x58412c);
  for(let i=0;i<[4,32,122][d];i++){
    const t=rand()*2.999,j=Math.floor(t),p=nodes[j].clone().lerp(nodes[j+1],t-j);
    const q=offset(p,0,radii[j]-.024,rand()*.19-.09);
    const v=.036+rand()*.073;
    m.bud(q,v,v*.62,[0x53612c,0x74813d,0x414d26][i%3],4);
    if(d===2)for(let k=0;k<4;k++)m.blade(q,ray(q,k*1.5,.043,.079),.01,0x91a249);
  }
}
