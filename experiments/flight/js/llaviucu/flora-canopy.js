import {bearingLimb,woodlandLimb,crownLimb,rearCane,collar,callus} from './arbor-forks.js';
import {panicle,cyme} from './arbor-fruit.js';
import {bark as sleeve,miconiaBark,bole,drape,patina,surface,bands,crook} from './arbor-bark.js';
import {crownFan,leaves,marginShoot,shoulderShoot} from './arbor-shoots.js';
import {onStem,scaffold} from './arbor-growth.js';
import { ray, turn, offset, vec } from '../illincocha/plant-mesh.js';

// Bark, leaves in shade / open light / new growth, texture tint and
// crown depth. Sprays and lower feeding limbs have different leaf forms.
const trees={
  'miconia':     [0x614432,0x284735,0x426c39,0x85a552,0xd9f6af,.34],
  'myrcianthes': [0x9b502d,0x243e2d,0x456736,0x7c8635,0xedf8ab,.39],
  'weinmannia':  [0x382f28,0x364731,0x64733b,0x9aa54f,0xfbf8ae,.49],
  'hedyosmum':   [0x5f5039,0x224638,0x336547,0x74a456,0xcaefce,.46],
  'ocotea':      [0x855435,0x1c3e32,0x35593a,0x5f8a47,0xcde7bc,.35],
  'prumnopitys': [0x493329,0x1a3931,0x2b5241,0x5c8a57,0xb3d6c9,.59],
  'cornus':      [0x513b32,0x294328,0x607c36,0x92ac50,0xf3ffbb,.38],
  'vallea':      [0x605547,0x29492b,0x4d7637,0x8aa747,0xe1fba8,.33],
};

// Closed, irregular volumes hold the silhouette in the software renderer
// and underneath the translucent sprays in the textured woodland.
function clump(m,p,w,h,a,c,n) {
  const top=m.vertex(ray(p,a,w*.16,h),c[3],.88);
  // Preserve the small volume as the fallback mesh and as bounds for
  // the leaf painter. Both use the original terminal, never a new root.
  if(m.sprays)m.sprays.push({p,w,h,a,c,first:top,count:n+2});
  const base=m.vertex(ray(p,a+.9,-w*.12,-h*.72),c[1],.52);
  for(let i=0;i<n;i++){
    const t=a+i*turn/n;
    const q=ray(p,t,w*(.98+.16*Math.cos(i*2+4.3*a)),h*.45*Math.sin(i*4+3.6*a));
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
  if(m.sprays)m.sprays.push({p,w,h,a,c,first:centre,count:12});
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

function feedingBranch(m,id,c,s,d,i,bole,phase,software,woodland) {
  const fine=d>=2;
  const p=s.perches[i],sign=Math.sign(p.x),fork=s.forks[[1,0,2][i]];
  const seat=offset(p,0,-.019,0);
  const saddle=i===1&&id==='myrcianthes';
  const elbow=offset(fork,0,-.047,0),tip=offset(seat,sign*.28,saddle?.15:-.02,saddle?.24:-.025);
  const cluster=offset(tip,.08*sign,saddle?.066:-.09,saddle?.062:-.056);
  const fruit=s.fruit[i];
  if(fruit&&i===0){
    tip.x+=.032;
    tip.y+=.019;
    cluster.x+=.061;
    cluster.y+=.013;
  }
  const bend=elbow.clone().lerp(seat,.57);
  bend.y-=.11;
  if(i===1){
    bend.x-=.15;
    bend.z-=.27;
    bend.y-=.22;
  }
  // Carry the high arm up into the gap beside the lower crown fork.
  // Stacking both on the same diagonal hid where they crossed in depth.
  if(id==='miconia'&&i===2){
    bend.x-=.211;
    bend.z+=.081;
  }
  const growth=phase+i*2.4;
  const swing=Math.sin(growth*1.77);
  if(id!=='myrcianthes'){
    bend.x+=.074*Math.cos(growth);
    bend.z+=.19*swing;
    bend.y+=.17*Math.cos(growth*5.1);
    tip.z+=.052*Math.sin(growth*4.2);
    if(id!=='miconia'&&id!=='vallea'){
      tip.y-=.053*Math.cos(growth*1.27);
      cluster.y-=.063*Math.cos(growth*1.27);
    }
  }
  const bearing=id==='ocotea'||id==='weinmannia';
  const base=onStem(bole,fork.y-.41);
  const shoulder=offset(seat,-(.139+.038*Math.cos(growth))*sign,-.034-.022*swing,-.033*swing);
  if(saddle){
    shoulder.z-=.049;
    shoulder.y-=.079;
  }
  const end=offset(seat,.08*sign,saddle?.048:0,saddle?.055:0);
  const nodes=[base,elbow,bend,shoulder,seat,end,tip];
  const radii=[.072,.047,.036,.026,.019,.014,.006];
  if(id==='myrcianthes'&&i===2){
    nodes.splice(1,0,offset(elbow,-.16,-.08,-.27));
    radii.splice(1,0,.058);
  }
  if(bearing)bearingLimb(id,i,d,growth,bole,nodes,radii,elbow,bend,seat,end,tip,cluster);
  else if(fine){
    const j=nodes.indexOf(shoulder);
    const crook=bend.clone().lerp(shoulder,.56);
    crook.z+=.069*swing;
    crook.y-=.043;
    nodes.splice(j,0,crook);
    radii.splice(j,0,.031);
    const heel=offset(tip,.058*sign,saddle?.021:-.022,.46*(cluster.z-tip.z));
    nodes.push(heel,cluster);
    radii.push(.005,.0039);
    if(d===3){
      const lift=shoulder.clone().lerp(crook,.31);
      const crest=shoulder.clone().lerp(seat,.25);
      const round=shoulder.clone().lerp(lift,.29).lerp(crest,.25);
      nodes.splice(j+1,1,lift,round,crest);
      radii.splice(j+1,1,.028,.026,.022);
      const point=end.clone().lerp(tip,.65);
      point.y+=.011*Math.sin(phase*8.4);
      point.z+=(saddle?.004:.019)*swing;
      nodes.splice(nodes.indexOf(tip),0,point);
      radii.splice(nodes.indexOf(tip)-1,0,.0093);
    }
  }
  const woodlandArm=woodland&&id==='miconia'&&d===2;
  if(woodlandArm)woodlandLimb(nodes,radii,elbow,bend,shoulder,seat);
  const fruitWood=d===3&&id==='miconia';
  if(fruitWood){
    crook(nodes,radii,nodes[nodes.indexOf(bend)+1],4,.078);
    crook(nodes,radii,elbow,4,.135,true);
    crook(nodes,radii,bend,4,.16);
    crook(nodes,radii,nodes[nodes.indexOf(tip)-1],2,.024);
    crook(nodes,radii,tip,4,.031,true);
    if(!fruit)crook(nodes,radii,nodes.at(-2),4,.038);
    else{
      // A loaded shoot bows after the fruiting node, recovering its
      // outward heading before the current season's flush of leaves.
      const dz=cluster.z-tip.z;
      const start=offset(tip,.061*sign,-.011,.22*dz);
      const finish=offset(cluster,-.043*sign,.008,-.29*dz);
      nodes.splice(-2);radii.splice(-2);
      for(let j=1;j<=6;j++){
        const u=j/6,v=1-u;
        const q=tip.clone().multiplyScalar(v**3).addScaledVector(start,3*u*v*v)
          .addScaledVector(finish,3*u*u*v).addScaledVector(cluster,u**3);
        nodes.push(q);
        radii.push(.006-.0021*u+(j===4?.00073:0));
      }
    }
  }
  const studied=fine&&bands[id],close=studied&&d===3;
  if(!fine&&bands[id]&&!bearing){
    // The arms remain visible when an observer backs away from a gap.
    // Match the two strongest changes of direction at walking distance.
    crook(nodes,radii,elbow,2,.16,true);
    crook(nodes,radii,bend,2,.19);
  }
  if(studied&&!bearing){
    if(close&&nodes.indexOf(elbow)>1)crook(nodes,radii,nodes[1],4,.19);
    crook(nodes,radii,elbow,close?6:2,.16,true);
    crook(nodes,radii,bend,close?4:2,.19);
    if(!saddle){
      // A flared junction tapers into the actual low arm. Bias the
      // underside down where increasing load forms a wider shoulder.
      const early=base.clone().lerp(nodes[1],.31);
      const collar=base.clone().lerp(nodes[1],.65);
      const swell=.095;
      early.y-=.017;
      collar.y-=.013;
      radii[0]=swell;
      if(close){
        nodes.splice(1,0,early,collar);
        radii.splice(1,0,swell*.84,.069);
      }else{
        nodes.splice(1,0,early);
        radii.splice(1,0,swell*.84);
      }
    }
  }
  const web=bearing?collar(nodes,elbow,bend,growth,id):undefined;
  const rows=fruitWood||woodlandArm?miconiaBark(m,nodes,radii,fruitWood?12:5,growth):
    sleeve(m,nodes,radii,c[0],close?12:fine?8:5,growth,.055,0,id,1,web);
  if(bearing&&close)callus(m,nodes,radii,elbow,bend,id,c[0],growth,i);
  if(fruitWood&&fruit){
    // A callused, aborted lateral at the last change of direction.
    const foot=nodes.at(-3),neck=offset(foot,.004*sign,.006,-.0006);
    const stop=offset(neck,.0022*sign,.0039,.0018);
    const rim=miconiaBark(m,[foot,neck,stop],[.0046,.0032,.0026],6,growth,.091).at(-1);
    const k=m.vertex(stop,0x613525,.78);
    for(let j=0;j<6;j++){
      const p=m.vertex(rim[j],0xad7549,.88+.13*Math.sin(j+phase));
      m.face(k,p,j===5?k+1:p+1);
    }
  }
  if(saddle&&fine){
    const support=offset(elbow,.089,-.038,-.052);
    const basin=offset(elbow,.018,-.013,.058);
    const cradle=offset(elbow,-.043,-.053,.047);
    const hook=offset(elbow,-.086,-.025,.027);
    const lip=offset(elbow,-.107,-.014,-.034);
    const snag=offset(lip,-.051,.081,-.086);
    const path=[base,support,cradle,hook,lip,snag],sizes=[.082,.064,.044,.038,.026,.009];
    if(close){
      crook(path,sizes,support,6,.078);
      crook(path,sizes,cradle,4,.033);
      crook(path,sizes,lip,4,.038);
    }
    sleeve(m,path,sizes,c[0],close?14:8,growth+.4,.12,0,id);
    sleeve(m,[cradle,basin,elbow],[.051,.043,.029],c[0],6,growth+.5,.055,0,id);
    m.bud(snag,.009,.011,0xac7640);
  }
  // The small shoot rises through the upper saddle, even where the arm
  // turns so sharply that its outer ring lies deep below the fork.
  const bud=offset(fork,0,-.012,0);
  const twig=offset(elbow,-.075*sign,.19,-.15);
  const inner=bud.clone().lerp(twig,.58);
  inner.z-=.043;
  if(id==='miconia'&&i===2)inner.x-=.033;
  if(fine){
    const twigPath=[bud,inner,twig],twigSizes=[.012,.007,.004];
    if(close||fruitWood)crook(twigPath,twigSizes,inner,4,.058);
    if(fruitWood)miconiaBark(m,twigPath,twigSizes,7,phase);
    else sleeve(m,twigPath,twigSizes,c[0],close?7:5,phase,.055,0,id);
    drape(m,nodes,rows,nodes.indexOf(elbow),growth,d,nodes.indexOf(bend)-nodes.indexOf(elbow),close,close&&id==='weinmannia'?4:9);
    if(d===3)patina(m,nodes,rows,nodes.indexOf(seat),growth,fruitWood?.56:1);
  }else m.twig(bud,twig,.012,c[0]);
  if(!fine)m.twig(tip,cluster,.006,c[0]);
  leaves(m,id,c,d,cluster,twig,i,phase,fruit&&(i?end:tip),(fruitWood||close&&bearing)&&inner,close&&bearing&&tip);
  if(i===0||Math.cos(growth)<.32){
    const branch=fine?nodes[nodes.indexOf(bend)+1]:bend;
    shoulderShoot(m,id,c,branch,growth,i,d);
  }

  if(i===2||i===1&&id!=='myrcianthes'&&swing<.31){
    // Vary the unoccupied fan at the back of the fork. Its base, depth
    // and size follow the same plant through all viewing distances.
    const exposure=bearing?Math.sin(2.11*growth):0;
    const spread=1+.33*exposure;
    const back=ray(bend,-1.4+swing*.72,.52*spread,.21+.09*exposure);
    const r=ray(back,-1.1+Math.sin(growth)+.31*exposure,.38*spread,.14+Math.sin(growth*2.1)*.21);
    if(bearing)rearCane(m,id,bend,back,r,c[0],growth,d);
    else m.branch([bend,back,r],[.026,.014,.005],c[0],3);
    const fan=1+.27*exposure;
    if(software)clump(m,r,.47*fan,.27*fan,-1,c,3);
    else crownFan(m,{tip:r,elbow:back,t:growth,span:.46*fan,rise:.29*fan},c[4],6,fine,id);
  }

  if(close&&i===2){
    // The rising shoot faces away from the camera-side epiphytes.
    marginShoot(m,id,c,bend,-1.67+.47*swing,growth);
  }
  if(fruit)panicle(m,fruit,i?end:tip,sign,phase+i,d);
  if(s.flowers[i])cyme(m,s.flowers[i],tip,phase+i,d);
}

export function canopyTree(m,{id,height:h,radius:w},s,rand,d,software,woodland=false) {
  const c=trees[id],bark=c[0],conifer=id==='prumnopitys';
  const frame=scaffold({id,height:h,radius:w},rand);
  const {r,root,axes,arms}=frame;
  const [main]=axes;
  const fine=d>=2;
  if(d)bole(m,frame,id,bark,d);
  else{
    m.branch([root,main[2],main[3],main[5],main[7]],[r*1.3,r,r*.91,r*.52,.018],bark,3);
  }
  if(!d){
    for(const {end,b,f,growth} of arms){
      const {span,rise}=growth[0];
      if(software)clump(m,end,span*1.63,rise*1.94,b,c,conifer?3:4);
      else {
        m.crown(end,span*1.49,rise*1.74,b,c[4]);
        if(!conifer&&f>.36&&f<.99)m.crown(growth[3].tip,span*1.23,rise*1.44,b+1.23,c[4]);
      }
    }
    for(const axis of axes){
      const {span,rise,t}=axis.twig[0];
      if(software)clump(m,axis.at(-1),span*1.53,rise*1.3,t,c,4);
      else m.crown(axis.at(-1),span*1.5,rise*1.27,t,c[4]);
    }
    return;
  }

  for(let i=0;i<3;i++)feedingBranch(m,id,c,s,d,i,main,frame.a,software,woodland);
  for(const axis of axes)for(const {base,span,rise,t,tip} of axis.twig){
    if(fine)m.twig(base,tip,.014,bark,3);
    if(software)clump(m,tip,span,rise,t,c,3);
    else crownFan(m,{tip,elbow:base,t,span,rise},c[4],h,fine,id);
  }
  for(const {nodes,end,b,f,growth,neck} of arms){
    const fruitArm=d===3&&id==='miconia';
    if(neck){
      crownLimb(m,id,r,b,bark,d,nodes,growth,neck);
      if(d===3&&f<=(id==='weinmannia'?.18:.34)){
        marginShoot(m,id,c,neck,b+1.66+.46*Math.sin(2.8*b),b,true);
      }
    }else if((d===3&&bands[id])||(fruitArm&&f===0)){
      const path=nodes.map(p=>p.clone());
      const widths=[r*.42,r*.26,r*.18,.015];
      // The side shoots leave the straight span between the two turns.
      // Keep both departure points on the actual parent after fairing.
      path.splice(2,0,growth[3].base,growth[2].base);
      widths.splice(2,0,r*.2328,r*.1976);
      const first=path[1],last=path[4];
      crook(path,widths,first,4,.13);
      crook(path,widths,last,4,.09,true);
      if(fruitArm)miconiaBark(m,path,widths,8,b,.047);
      else sleeve(m,path,widths,bark,8,b,.047,0,id);
      if(!fruitArm&&f<=.34){
        const start=path[0].clone().lerp(path[1],.68);
        marginShoot(m,id,c,start,b+1.66+.46*Math.sin(2.8*b),b,true);
      }
    }else if(fruitArm)miconiaBark(m,nodes,[r*.42,r*.26,r*.18,.015],8,b,.047);
    else m.branch(nodes,[r*.42,r*.26,r*.18,.015],bark,fine?6:3);
    if(software&&!fine){
      clump(m,end,growth[0].span*1.57,growth[0].rise*1.67,b,c,7);
      const shoulder=growth[2];
      clump(m,shoulder.elbow,shoulder.span*1.32,shoulder.rise*1.43,shoulder.t,c,5);
      continue;
    }
    for(const shoot of growth){
      const {tip,base,elbow,t,span,rise}=shoot;
      if(fruitArm){
        miconiaBark(m,[base,elbow,tip],[.021,.014,.004],f===0?5:3,t,.057);
      }else if(d===3&&bands[id]&&f<=.34){
        sleeve(m,[base,elbow,tip],[.021,.014,.004],bark,5,t,.058,0,id);
      }else if(fine)m.branch([base,elbow,tip],[.021,.014,.004],bark,3);
      if(software)spray(m,tip,span,rise,t,c);
      else crownFan(m,shoot,c[4],h,fine,id);
    }
  }

}

// Extend the actual terminal bark ring with a broken, bleached lip. Give
// the two ends different depth and decay, with a recessed dark heart.
function fracturedEnd(m,center,ring,sign,d){
  const n=ring.length-1;
  const hub=m.vertex(offset(center,-.046*sign,.013,-.021),0x251b16);
  let previous;
  const layers=d===2?[0,.08,.16,.23,.25,.34,.38,.56,.6,.75]:d?[0,.074,.18,.32,.41,.7]:[0];
  for(const [i,f] of layers.entries()){
    const row=[];
    for(let j=0;j<n;j++){
      const t=j*turn/n;
      const split=Math.sin(t*4+sign*2.8)>.84;
      const wear=.017+.014*Math.cos(t*2.11+sign)+.009*Math.cos(t*5.47);
      const p=ring[j].clone().lerp(center,f+.026*Math.sin(5*t)*f);
      if(i)p.x+=sign*(wear*(split?.13:1)-f*.041);
      const color=[0x664430,0x483528,0xac8151,0x825134,0xa97946,0x966a41,0x805433,0x764027,0x4a2818,0x27160f][i];
      const k=m.vertex(p,color,(split?.57:1)*(.91+.19*Math.sin(3*t)));
      row.push(k);
    }
    if(i)for(let j=0;j<n;j++){
      const next=(j+1)%n;
      m.quad(previous[j],previous[next],row[next],row[j]);
    }
    previous=row;
  }
  for(let j=0;j<n;j++)m.face(hub,previous[j],previous[(j+1)%n]);
  if(d===2)for(let j=1;j<n;j+=7){
    const outer=ring[j].clone().lerp(center,.19);
    outer.x+=.031*sign;
    const torn=outer.clone().lerp(center,.44);
    torn.z+=.012*Math.sin(j*4.1);
    const k=m.vertex(outer,0x38271a);
    m.vertex(torn,0x38190c);
    m.vertex(offset(torn,0,.009,.004),0x3d250f);
    m.vertex(offset(center,.006*sign,.005,-.012),0x251d0a);
    m.face(k,k+1,k+2);m.face(k+2,k+1,k+3);
  }
}

export function fallenLog(m,plant,s,rand,d){
  d=Math.min(2,d);
  const phase=rand()*turn;
  const nodes=[vec(-1.6,.15,0),vec(-.43,.18,.044),vec(.58,.16,.018),vec(1.6,.14,0)];
  const radii=[.19,.18,.162,.123];
  const rows=sleeve(m,nodes,radii,0x493527,[5,9,27][d],phase,.087);
  fracturedEnd(m,nodes[0],rows[0],-1,d);
  fracturedEnd(m,nodes[3],rows[3],1,d);
  for(const [a,b,r] of [[nodes[1],vec(-.54,.56,.25),.069],[nodes[2],vec(.71,.45,-.22),.054]]){
    if(!d){m.twig(a,b,r,0x49321d,3);continue;}
    const mid=a.clone().lerp(b,.64);
    mid.x+=.034;
    const wood=sleeve(m,[a,mid,b],[r,r*.77,r*.39],0x523a26,d===1?5:11,phase,.092);
    const hub=m.vertex(b,0x452710);
    for(let j=0;j<wood[2].length-1;j++){
      const x=wood[2][j],y=wood[2][j+1];
      const k=m.vertex(x,0x9b6530);
      m.face(hub,k,m.vertex(y,0xb9884c));
      if(d===2&&j%3)m.face(k,k+1,m.vertex(x.clone().lerp(mid,-.09-.16*Math.sin(j)**2),0xa57e47));
    }
  }
  // Find the actual upward bark ridges and anchor the cushions there.
  const patches=[5,13,30][d],n=rows[0].length-1;
  const top=rows[1].reduce((best,q,i)=>q.y>rows[1][best].y?i:best,0);
  for(let i=0;i<patches;i++){
    const t=.106+((i*.41421+phase)%1)*2.77;
    const x=i*2.4+phase;
    const u=top+n*.12*Math.sin(x);
    const h=.008+.005*Math.sin(x*2.14);
    const hue=[0x656935,0x68783a,0x535425][i%3];
    const center=m.vertex(surface(rows,nodes,u,t,h*1.14),hue,1.26);
    const sides=[3,6,9][d];
    const spread=.071+.016*Math.sin(x*4.19);
    for(let j=0;j<sides;j++){
      const a=j*turn/sides;
      const width=spread*(1.08+.41*Math.cos(x+3.71*j));
      const k=m.vertex(surface(rows,nodes,u+width*n*.83*Math.sin(a),t+spread*Math.cos(a),h*.69),hue,.74+.31*Math.sin(x+j*2.11));
      m.vertex(surface(rows,nodes,u+width*n*1.34*Math.sin(a),t+1.16*spread*Math.cos(a),-.004),0x463921,.53);
      const next=center+1+2*((j+1)%sides);
      m.face(center,k,next);m.quad(k,k+1,next+1,next);
    }
    if(d===2)for(let k=0;k<12;k++){
      const a=x+2.4*k,g=.53+.36*Math.cos(a*2.92+k+x*.72);
      const p=surface(rows,nodes,u+spread*n*g*Math.sin(a),t+spread*g*Math.cos(a),h*.53);
      for(let j=0;j<5;j++){
        const b=1.14*j+a;
        const tip=ray(p,b,.016,.012+.55*h+.009*Math.cos(b+x));
        m.blade(p,tip,.0057,j%2?0x758347:0x53672e,.0039);
      }
    }
  }
}
