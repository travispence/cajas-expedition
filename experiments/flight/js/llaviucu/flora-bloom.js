import { vec, ray, turn, offset } from '../illincocha/plant-mesh.js';
import { hostSpray, frond as arborFrond } from './arbor-shoots.js';
import { grain, lamina, section, growthStream, stemCurve } from './botany-organs.js';

// A Tacsonia comparator. The cup is aligned with the roughly 11 cm tube
// and the bill's path, rather than a flower drawn in the horizontal plane.
function tacso(m,mouth,back,j,d) {
  const axis=mouth.clone().sub(back).normalize(),length=mouth.distanceTo(back);
  const radial=(a,r=1)=>vec(Math.cos(a)*r,Math.sin(a)*axis.z*r,-Math.sin(a)*axis.y*r);
  const polar=(a,r,z)=>mouth.clone().add(radial(a,r)).addScaledVector(axis,z);
  const fine=d>=2,macro=d>2;
  if(fine){
    section(m,mouth,axis,[[-length,.0049,0x7d9a4b],[-.084,.0065,0xc69e6a],
      [-.028,.0069,0xec6c84],[-.007,.008,0xe23769],[0,.0104,0xe64175],
      [.0008,.0075,0x822048],[-.018,.0043,0x4e1a31]],macro?16:8);
    for(let i=0;i<3;i++){
      const a=turn*i/3+.4*j;
      lamina(m,macro?8:3,macro?4:2,(t,u)=>{
        const bow=Math.sin(Math.PI*t);
        const r=.0021+.0047*bow+.0058*t+(macro?.0012*bow*(1-u*u):0);
        const q=polar(a,r,-length-.007+.026*t+.0013*u*u)
          .add(radial(a+Math.PI/2,.007*u*(.09+bow**.68)));
        const tint=macro&&u===0?0x92a654:t<.55?0x68803d:0xbcc76b;
        return [q,tint,.79+.23*t+.13*u];
      });
    }
  }else{
    m.twig(back,mouth,.007,0xe65571,4);
    m.bud(mouth,.009,.008,0x972142,4);
  }
  for(let i=0;i<10;i++){
    const a=turn*i/10+.72*j+.047*Math.sin(i*13+j),outer=i%2===0;
    const L=(outer?.035:.033)*(.97+.07*Math.cos(i*17+j));
    const w=outer?.0069:.0073;
    const fall=.007+.004*Math.sin(5.3*i+j)+.003*j;
    if(!fine){
      m.blade(polar(a,.006,0),polar(a,.044,fall),.0105,outer?0xe8517a:0xff7d9b);
      continue;
    }
    lamina(m,macro?11:5,macro?4:2,(t,u)=>{
      const bow=Math.sin(t*Math.PI);
      const width=w*(.17+1.04*bow**.41)*(.81+.37*t);
      const p=polar(a,.0077+t*L-.0018*u*u,
        (outer?-.0012:0)+fall*t+.004*bow-.0043*t*t+.002*u*u*bow+.0024*u*t*Math.sin(i*1.58+j));
      p.add(radial(a+Math.PI/2,u*width+.002*bow*Math.sin(a)));
      const shade=.74+.32*t+.119*u+.18*u*u+(macro?.08*Math.sin(i+16*t+3*u):0);
      const pigment=t<.15?0xbe2755:outer?0xed4a7d:0xff7496;
      if(macro&&outer&&u===0)p.addScaledVector(axis,-.00074*bow);
      return [p,macro&&u===0&&t>.6?0xff97a7:pigment,shade];
    },-3);
    if(macro&&outer){
      const apical=polar(a,.0077+L,fall-.0055);
      const horn=polar(a,.0095+L,fall-.0081);
      m.twig(apical,horn,.00059,0xa9a85f,4);
    }
  }
  // Tacsonia has a reduced, low corona at the mouth. Keep a dark
  // annular opening between this short rim and the central column.
  if(fine){
    const teeth=macro?28:14;
    for(let i=0;i<teeth;i++){
      const a=turn*i/teeth;
      const tip=polar(a,.0088,.0026+.0009*Math.sin(7*a+j));
      m.face(m.vertex(polar(a-turn*.55/teeth,.008,.00045),0x801540),
        m.vertex(polar(a+turn*.55/teeth,.008,.00045),0x9d1f45),m.vertex(tip,0xfff2dd,1.2));
    }
    if(macro)for(let i=0;i<5;i++){
      const a=i*turn/5+.72*j;
      const start=polar(a,.0063,-.072),knee=polar(a,.0071,-.024),end=polar(a,.0103,-.001);
      m.branch([start,knee,end],[.00023,.00039,.00032],0xe0a376,3);
    }
  }
  const junction=polar(0,0,.020);
  if(macro)section(m,mouth,axis,[[0,.0022,0xf5ad83],[.004,.00183,0xffcb9c],
    [.017,.00126,0xffeac6],[.02,.00158,0xffe5a7]],8);
  else m.twig(mouth,junction,.0022,0xffdead,4);
  for(let i=0;i<5;i++){
    const a=turn*i/5+.29*j;
    const tip=polar(a,.011,.027);
    if(macro){
      const crook=polar(a+.16,.0041,.0253);
      m.branch([junction,crook,tip],[.00112,.00091,.00056],0xffca77,5);
    }else m.twig(junction,tip,.0012,0xf9c97f,3);
    if(fine){
      grain(m,tip,radial(a+1.46),.0048,.0019,0xffb834,macro?7:4,.7);
      if(macro)grain(m,tip.clone().addScaledVector(axis,.0014),radial(a+1.46),.0043,.00054,0xfada56,5);
    }
    else m.bud(tip,.004,.002,0xf8b946,3);
  }
  if(!fine)return;
  grain(m,polar(0,0,.025),axis,.006,.0037,0xb4a94a,macro?8:5);
  for(let i=0;i<3;i++){
    const a=turn*i/3+j*.45;
    const p=polar(a,.008,.036);
    m.branch([polar(0,0,.028),polar(a,.003,.034),p],[.0011,.00082,.0009],0xf9d685,4);
    grain(m,p,axis,.0017,.0022,0x898347,macro?6:4);
  }
}


// The three primary veins leave one petiole. Up to the sinus each blade
// shares its inner edge with the next blade, even when the whole leaf twists.
function trifidLeaf(m,stem,base,a,rise,scale,young,veins){
  const phase=a*3.2+stem.y*8+stem.x;
  const pigment=young?0x83a54b:Math.sin(phase)<0?0x396735:0x497331;
  const opening=.803+.061*Math.cos(a*5);
  const length=s=>(s?.064+.003*s*Math.sin(phase):.083)*scale;
  const lift=t=>scale*(.011*Math.sin(t*Math.PI)+.005*t*t*Math.sin(a*6));
  const axis=(s,t)=>{
    const p=ray(base,a+opening*s,length(s)*t,length(s)*t*(rise+.14*s)+lift(t));
    return ray(p,a-Math.PI/2,.005*Math.sin(phase+s)*Math.sin(t*Math.PI),0);
  };
  for(const sign of [-1,0,1]){
    const dir=a+sign*opening;
    const fold=.41*Math.sin(dir+phase);
    const at=(t,u,k)=>{
      const bow=Math.sin(Math.PI*t);
      const teeth=(k%2?.91:1)+.035*Math.sin(4*k+u+sign*2+phase);
      const w=(.016+.002*Math.cos(phase+sign))*(sign?.9:1)*scale;
      const spread=(.02+bow**.67)*(1.18-.49*t)*teeth;
      const p=axis(sign,t);
      const v=ray(p,dir-Math.PI/2,u*w*spread,
        w*spread*u*(.23*u+fold+.13*Math.sin(phase+7*t)));
      const inner=sign===0||sign*u>0;
      if(inner&&u&&t<=.405){
        const s=sign||-Math.sign(u);
        // Both margins meet at the same saddle, then separate.
        const seam=axis(0,t).lerp(axis(s,t),.49);
        seam.y+=scale*(.00035+.002*bow);
        v.copy(p).lerp(seam,Math.abs(u));
      }
      if(!u)v.y+=.00049*bow;
      return v;
    };
    const rows=veins?14:8,surface=[];
    lamina(m,rows,4,(t,u,k,c)=>{
      // Keep a minute open wedge at the leaf base around the petiole.
      const p=at(k?t:.004,u,k);
      if(veins)surface[5*k+c]=p;
      const edge=Math.abs(u)===1;
      const colour=edge&&k===rows-1&&Math.sin(phase)>.81?0x9d8036:
        !u?(young?0x9fb356:0x65883a):pigment;
      return [p,colour,.58+.42*t+.23*u*u+.091*u+.115*Math.sin(phase+k*2.46+u)];
    });
    if(!veins)continue;
    const nerve=[0,2,5,8,11,13].map(k=>surface[5*k+2]);
    m.branch(nerve,[.0006,.00054,.00046,.00033,.00022,.00009],young?0xbdc764:0x93a354,3);
    for(const side of [-1,1])for(let i=3;i<11;i+=2){
      const root=surface[5*i+2],mid=surface[5*(i+1)+2+side];
      const end=5*(i+2)+2+side;
      const to=surface[end].clone().lerp(surface[end+side],.82);
      const e=offset(root,0,.00016,0),f=offset(mid,0,.00015,0);
      const w=.00023*scale;
      const color=young?0xc3cc75:0x8cad5a;
      const v=m.vertex(ray(e,dir,-w,0),color,.97,-2);
      m.vertex(ray(e,dir,w,0),color,.97,-2);
      m.vertex(ray(f,dir,-w*.72,0),color,.9,-2);
      m.vertex(ray(f,dir,w*.72,0),color,.9,-2);
      m.vertex(to,color,.82,-2);
      m.quad(v,v+2,v+3,v+1);m.face(v+2,v+4,v+3);
    }
  }
}

function vineLeaf(m,stem,a,rise,scale,d,young,veins=true){
  const base=ray(stem,a,.026*scale,.012*scale);
  m.twig(stem,base,.00165*scale,0x91a354,3);
  if(d>2){
    if(young&&veins)for(let j=0;j<6;j++){
      // Paired glands are most exposed on the unfurling leaves.
      const side=j%2?1:-1;
      const p=stem.clone().lerp(base,.48+.076*j);
      const q=ray(p,a+side*Math.PI/2,.00113*scale,.00057*scale);
      m.bud(q,.0007*scale,.00078*scale,0xc5b254,4);
    }
    return trifidLeaf(m,stem,base,a,rise,scale,young,veins);
  }
  const pigment=young?0x7d9d43:0x416d35;
  for(const sign of [-1,0,1]){
    const dir=a+sign*(.803+.061*Math.cos(a*5));
    const length=(sign?.064:.083)*scale;
    const tip=ray(base,dir,length,length*(rise+.14*sign));
    if(d===1){m.blade(base,tip,.019*scale,pigment,.006);continue;}
    const lift=Math.sin(dir)*.48;
    const at=(t,u)=>{
      const bow=Math.sin(Math.PI*t);
      const width=(.0045*(1-t)+.0118*bow**.67+.0064*(1-t)**3)*scale;
      const centre=base.clone().lerp(tip,t);
      const edge=ray(centre,dir-Math.PI/2,width*u,scale*(.011*bow+.005*t*t*Math.sin(a*6)+.0035*u*u*bow));
      edge.y+=width*u*(.28*u+lift);
      return edge;
    };
    lamina(m,4,2,(t,u,i)=>[
      at(t,u),pigment,.71+.26*t+.22*u*u+.08*u+.09*Math.sin(i)]);
  }
}

// Tendrils searching free air have an extending tip. The opposite state
// bends round a real, tapered twig and tightens along the wood.
function tendril(m,stem,a,d,wood){
  const count=d>2?36:15;
  const path=[];
  if(wood){
    // Ring 3 sits halfway along a 13 to 7 mm taper. Resolve the first
    // two turns along this straight section, before the thin distal hook.
    const centre=wood[3],unit=wood[4].clone().sub(centre).normalize();
    const span=Math.min(1,.015/centre.distanceTo(wood[4]));
    const radial=stem.clone().sub(centre);
    radial.addScaledVector(unit,-radial.dot(unit)).normalize();
    const across=unit.clone().cross(radial);
    const touch=centre.clone().addScaledVector(radial,.00943);
    const side=Math.cos(a)>0?-1:1;
    for(let i=0;i<9;i++){
      const t=i/9;
      const p=stem.clone().lerp(touch,t);
      p.addScaledVector(radial,.016*t*(1-t)).addScaledVector(across,-side*.017*Math.sin(Math.PI*t));
      path.push(p);
    }
    for(let i=9;i<=count;i++){
      const t=(i-9)/(count-9),turns=turn*2.16*side*t;
      const r=.00943-(.00036+.00081*span)*t;
      path.push(centre.clone().lerp(wood[4],span*t)
        .addScaledVector(radial,r*Math.cos(turns)).addScaledVector(across,r*Math.sin(turns)));
    }
  }else{
    const turns=2.91+.52*Math.sin(a*4);
    for(let i=0;i<=count;i++){
      const t=i/count;
      const r=.009*(1-Math.exp(-8*t))*(1-.45*t);
      const centre=ray(stem,a,.048*t+.011*Math.sin(Math.PI*t),.083*t);
      path.push(ray(centre,turn*t*(.96+(turns-.96)*t)+a,r,0));
    }
  }
  m.branch(path,path.map((_,i)=>.00095-.00049*i/count),wood?0x9f9042:0x96aa52,3);
}
// Keep 162 tips across the woody crown, plus the six shorter leaves by
// the pedicels. A pair of folds follows each blade from petiole to tip.
function hostLeaf(m,base,tip,a,age,color,scale=1){
  const phase=age*1.69+base.y*7.2+base.x*4.3;
  const mature=age%2===0;
  const w=(.028+.0052*Math.sin(phase))*scale;
  const roll=.43*Math.sin(phase*5);
  // A curved primary vein and a few uninterrupted lateral folds.
  // Keep the same blade budget by moving the narrower rib into UV space.
  const stripe=2+2*(age%7);
  const heel=m.vertex(base,0x46582c,.61,-4.5,stripe);
  const rows=mature ? [.054,.154,.332,.528,.705,.858,.95] : [.067,.263,.52,.762,.936];
  const cols=5;
  let prev;
  for(const s of rows){
    let first;
    for(const u of [-1,-.46,0,.46,1]){
      const edge=u*u;
      const t=s+.063*edge*Math.sin(s*Math.PI);
      const bow=Math.sin(t*Math.PI);
      const bend=bow*scale*(.017+.009*Math.cos(phase));
      const spread=w*bow**.66*(1+.12*u*Math.sin(phase+4*t)-.17*t*t);
      const x=spread*u+bow*.012*Math.sin(phase+2.7*t);
      const pleat=u===0 ? .0012 : edge<.5 ? .0023 : -.001*Math.sin(t*13+phase);
      const y=bend+spread*(u*(roll+.29*t)+edge*(.19*Math.cos(phase+7*t)-.29))+pleat*bow;
      const q=ray(base.clone().lerp(tip,t),a-Math.PI/2,x,y);
      const gain=.49+.39*t+.24*edge+.13*u+.14*Math.sin(13*t+phase+u*3);
      const k=m.vertex(q,color,gain,-4.5+.5*u,stripe+s);
      if(u===-1)first=k;
      else if(prev===undefined)m.face(heel,k-1,k);
      else m.quad(k-cols-1,k-1,k,k-cols);
    }
    prev=first;
  }
  const point=m.vertex(tip,phase%3>.2?color:0x8c7435,1.07,-4.5,stripe+1);
  for(let j=0;j<cols-1;j++)m.face(prev+j,point,prev+j+1);
}

// A developing hypanthium still held between the three bracts. Alternate
// green seams and a blush between the five folded sepals as it ripens.
function vineBud(m,p,dir,index){
  const age=[.41,.26,.91][index];
  const length=.037+.011*age,width=.007+.003*age;
  const facing=vec(1,0,0).cross(dir).normalize(),side=facing.clone().cross(dir);
  const polar=(a,r,t)=>p.clone().addScaledVector(dir,length*t)
    .addScaledVector(facing,Math.cos(a)*r).addScaledVector(side,Math.sin(a)*r);
  const rows=[.25,.52,.81,1,.96,.72,.46,.06];
  const n=15;
  for(let i=0;i<rows.length;i++){
    const t=i/(rows.length-1);
    for(let j=0;j<n;j++){
      const seam=j%3===0;
      const point=polar(turn*j/n+.46*t+index,rows[i]*width*(seam?.98:1.05),t);
      const color=seam?(t>.59?0xa2a856:0x638540):t<.4?0x8c9b48:
        t>.63&&index===2?0xf15878:t>.63&&index===0?0xdd8158:0xd3be71;
      const k=m.vertex(point,color,.68+.31*t+.13*Math.cos(j*turn/n),-3);
      if(i){
        const next=j===n-1?k+1-n:k+1;
        m.quad(k-n,k,next,next-n);
      }
    }
  }
  for(let i=0;i<3;i++){
    const theta=turn*i/3+index;
    lamina(m,6,2,(t,u)=>{
      const bow=Math.sin(Math.PI*t);
      const r=width*(.21+.96*t+.31*bow+.092*(1-u*u));
      const a=theta+u*(.22+.84*bow**.6);
      const q=polar(a,r,t*(.54+.075*Math.cos(theta))-.028);
      return [q,u?0x65823f:0x95a74c,.65+.39*t+.19*u];
    });
  }
}

// A climbing vine spans a woody support. The three mouths and the lookout
// stay clear even as individual shoots and leaves vary among specimens.
export function passionVine(m,plant,s,rand,d,software){
  const roll=growthStream(rand),fine=d>=2;
  const root=vec(0,-.08,0),fork=vec(-.076,.8,-.09),joint=vec(.11,1.55,-.085);
  const seat=offset(s.perches[0],0,-.005,0),end=vec(.13,2.2,-.04);
  const trunk=[root,vec(.049,.16,-.021),vec(-.068,.44,-.034),fork,vec(-.023,.93,-.14),
    vec(.08,1.22,-.151),joint,vec(.036,1.87,-.14),end];
  const girth=[.069,.043,.035,.033,.027,.021,.017,.013,.006];
  let supportAxis;
  if(d>2)supportAxis=stemCurve(m,trunk,girth,0x553922,8,4);
  else if(fine)m.branch(trunk,girth,0x553922,6);
  else m.branch([root,fork,joint,end],[.045,.031,.021,.008],0x553922,3);
  // The last internode lies across both feet, with the heavy part of
  // the bow behind them. Keep a five-millimetre radius at the toes.
  const grip=t=>offset(seat,.95*t,0,.32*t);
  const bow=[
    [fork,.022],[vec(.19,.98,-.023),.016],[vec(.38,1.141,.037),.012],
    [vec(.469,1.244,.062),.01],[vec(.511,1.311,.106),.0087],
    [vec(.555,1.361,.154),.0075],[vec(.617,1.381,.204),.0062],
    [offset(seat,-.037,-.001,-.023),.0058],[grip(-.016),.0053],[seat,.0051],[grip(.021),.00485],
    [offset(seat,.036,-.002,.015),.0037],[offset(seat,.047,-.004,.025),.0023],
    [offset(seat,.053,.001,.039),.00044]
  ];
  const support=d>2?bow:(d?[0,2,4,6,8,9,10,11,13]:[0,5,9,13]).map(i=>bow[i]);
  m.branch(support.map(([p])=>p),support.map(([,r])=>r),0x654833,d>2?6:d?5:3);
  const limbs=[];
  for(let j=0;j<9;j++){
    const p=ray(fork,j*2.4,.34+.32*roll(),.39+.095*j+.24*roll());
    p.z=Math.min(-.11,p.z);
    const elbow=fork.clone().lerp(p,.61);
    elbow.x+=.19*roll()-.08;
    limbs.push({p,elbow});
  }
  const leaders=[joint,joint,end];
  if(d){
    for(let j=0;j<(fine?limbs.length:6);j++){
      const {p,elbow}=limbs[j];
      const start=fine?trunk[2+j%4]:fork;
      if(d>2){
        const bend=start.clone().lerp(elbow,.6);
        bend.x+=.036*Math.sin(j*5.4);
        bend.z-=.045;
        stemCurve(m,[start,bend,elbow],[.012,.010,.009],0x6c492b,5,3);
        // Straight outer stretch supports all 18 leaf insertions.
        m.branch([elbow,p],[.009,.003],0x6c492b,5);
      }else m.branch([start,elbow,p],[.012,.009,.003],0x6c492b,3);
      if(fine&&!software)hostSpray(m,p,elbow,j,0xd4e1b2);
      for(let k=0;k<(fine?18:6);k++){
        const t=elbow.clone().lerp(p,k/(fine?18:6));
        const a=k*2.4,tip=ray(t,a,.136+.053*Math.sin(k),.079*Math.sin(k*17));
        const color=k%2?0x557635:0x496b36;
        if(d>2)hostLeaf(m,t,tip,a,k,color);
        else m.blade(t,tip,.036,color,.016);
      }
    }
    const vine=[];
    const steps=d>2?32:fine?24:7;
    for(let i=0;i<=steps;i++){
      const t=i/steps;
      if(d>2){
        const axis=supportAxis;
        const tangent=axis[Math.min(i+1,steps)].clone().sub(axis[Math.max(0,i-1)]).normalize();
        const angle=19*i/24;
        const side=vec(Math.cos(angle),0,Math.sin(angle));
        side.addScaledVector(tangent,-side.dot(tangent)).normalize();
        const n=Math.min(7,Math.floor(i/4)),u=i/4-n;
        const radius=(girth[n]*(1-u)+girth[n+1]*u)*(1-.092*Math.sin(Math.PI*u)**.7);
        vine.push(axis[i].clone().addScaledVector(side,radius+.0036));
      }else{
        const n=Math.floor(t*6),u=t*6-n;
        const p=fine?trunk[n].clone().lerp(trunk[n+1],u):
          t<.5?root.clone().lerp(fork,t*2):fork.clone().lerp(joint,2*t-1);
        const radius=girth[n]*(1-u)+girth[n+1]*u;
        vine.push(ray(p,t*19,fine?radius+.004:.052*(1-.71*t),0));
      }
    }
    if(d>2){
      leaders[0]=leaders[1]=vine[24];
      leaders[2]=vine[32];
    }
    const thickness=vine.map((_,i)=>.0056-.0018*i/steps);
    if(d>2)stemCurve(m,vine,thickness,0x5d7138,5,2);
    else m.branch(vine,thickness,0x5d7138,3);
    if(fine)for(let i=3;i<24;i+=4){
      const p=vine[i],a=i*2.4;
      const q=ray(p,a,.19+.05*Math.sin(i),.21);
      const axil=p.clone().lerp(q,.7);
      if(d>2){
        const knee=ray(p,a+.18,p.distanceTo(q)*.28,.076);
        stemCurve(m,[p,knee,axil,q],[.005,.0038,.0035,.0024],0x779449,5,4);
      }else m.twig(p,q,.005,0x779449,4);
      vineLeaf(m,axil,a-.92,-.36,1.31,d,false,false);
      vineLeaf(m,q,a+.67,.17,1.4,d,true,false);
    }
  }
  for(const [j,mouth] of s.flowers.entries()){
    // The swordbill may return to any of the three flowers. Keep the
    // tube within reach while the stem and branches vary independently.
    const back=offset(mouth,(roll()-.5)*.003,.105,-.034);
    const elbow=offset(back,roll()*.048-.024,.079+.044*roll(),-.016);
    const shoulder=vec(mouth.x*.71,elbow.y+.031+.053*roll(),.024+.07*roll());
    const top=j===2?end:joint;
    if(!d){
      m.twig(top,elbow,.015,0x556020,3);
      m.twig(elbow,mouth,.022,0xda386b,3);
      m.bud(mouth,.048,.032,0xf66699,3);
      m.blade(top,shoulder,.18,0x498443);
      continue;
    }
    const shoulderLow=offset(shoulder,.019,-.031,-.012);
    const bend=shoulder.clone().lerp(elbow,.65);
    bend.y+=.046;
    const knuckle=offset(back,.008,.043,-.007);
    const arc=top.clone().lerp(shoulder,.53);
    arc.x-=.064;
    // The slender green outer leader carries the flower. Supporting
    // wood dwindles behind it instead of continuing to the pedicel.
    const spur=shoulderLow.clone().lerp(bend,.48);
    spur.y-=.021;
    const wood=d>2?stemCurve(m,[top,shoulderLow,spur],[.013,.007,.0013],0x553922,9,6):
      m.branch([top,shoulderLow,spur],[.013,.007,.0013],0x553922,4);
    if(d>2)for(let l=0;l<2;l++){
      const node=wood[10+l];
      hostLeaf(m,node,ray(node,l*3+.78,.064,.03),l*3+.78,l,0x47613c,.42);
    }
    if(fine){
      const bud=offset(shoulder,-.042+.037*j,-.096,.058);
      const dir=vec(.22*Math.sin(j*5),-.979,.07).normalize();
      const branch=[shoulder,offset(bud,0,.039,-.009),bud];
      if(d>2)stemCurve(m,branch,[.0026,.002,.0019],0x839346,6,5);
      else m.branch(branch,[.0026,.002,.0019],0x839346,3);
      if(d>2)vineBud(m,bud,dir,j);
      else section(m,bud,dir,[[0,.003,0x77933f],[.011,.008,0x748e3c],[.024,.01,0xc49f60],
        [.037,.007,j===2?0xe45b76:0xb6bb6d],[.045,.0006,0xc7a370]],6);
    }
    const branch=[leaders[j],arc,shoulder,bend,elbow,knuckle,back];
    const radii=[.005,.004,.004,.003,.003,.0025,.002];
    const axis=d>2?stemCurve(m,branch,radii,0x708435,7,5):branch;
    if(d<=2)m.branch(branch,radii,0x708435,4);
    for(let k=0;k<10;k++){
      const t=k*.4,index=Math.floor(t);
      const stem=d>2?axis[2*k]:branch[index].clone().lerp(branch[index+1],t-index);
      const a=k*2.4+.53*roll(),rise=roll()*.51-.43,scale=1.27+.29*roll()-.035*k;
      if(fine||k%2===0)vineLeaf(m,stem,a,rise,scale,d,k>7);
      if(fine&&(k===3||k===8))tendril(m,stem,a+.63,d,d>2&&k===3?wood:null);
    }
    tacso(m,mouth,back,j,d);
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

function pendant(m,p,id,colour,d){
  const fine=d>=2,macro=d>2;
  const top=offset(p,0,.06,0);
  const down=vec(0,-1,0);
  if(id==='fuchsia-loxensis'){
    if(!fine){
      m.twig(top,p,.006,0xc81b28,4);
      m.bud(p,.011,.014,0xe01e33,5);
      for(let i=0;i<4;i++)m.blade(p,ray(p,i*turn/4,.026,-.03),.008,0xfc353c);
      return;
    }
    section(m,p,down,[[-.06,.0016,0x916532],[-.051,.0014,0x9f5e29],[-.046,.0049,0x9f922b],
      [-.04,.0036,0xbd4e1f],[-.034,.0043,0xec3640],[-.01,.006,0xeb1128],
      [0,.008,0xe81b32],[.001,.0068,0xaa1022],[-.006,.0056,0x8d0e22]],macro?12:7);
    for(let i=0;i<8;i++){
      const a=i*turn/8+.7,outer=i%2===0;
      lamina(m,macro?8:4,macro?4:2,(t,u)=>{
        const bow=Math.sin(t*Math.PI);
        const width=outer?.0065*(.51*(1-t)+.7*bow):.007*(.17+.44*t+.75*bow**.63);
        const r=outer?.0078+.016*t+.002*bow:.0048+.0056*t+.0009*bow;
        const depth=outer?-.019*t-.004*bow:-.016*t;
        return [ray(ray(p,a,r,depth),a-Math.PI/2,width*u,u*u*width*.27),
          outer?0xfc2b39:0xb71d48,.75+.42*t+.21*u*u];
      },-3);
      const end=ray(p,a,.005+.002*Math.sin(i*7),-.034+.003*Math.sin(i*13));
      m.twig(p,end,.00071,0xe64048,3);
      if(macro)grain(m,end,down,.0021,.00091,0xffc851,4);
      else m.bud(end,.0011,.0022,0xffbd35,3);
    }
    const style=offset(p,0,-.042,.002);
    m.twig(p,style,.0012,0xf25b63,4);
    m.bud(style,.0019,.0016,0xffda95,6);
    return;
  }
  const pink=id==='gaultheria-shoots';
  for(let j=0;j<(fine?6:2);j++){
    const tip=j?ray(p,j*2.4,.017+.003*j,.009*j):p;
    const attach=offset(tip,0,.007,0);
    m.twig(top,attach,.0013,0x7e652d,3);
    if(!fine){m.bud(tip,.008,.012,colour,4);continue;}
    if(pink){
      section(m,tip,down,[[-.008,.0015,0x718132],[-.006,.0053,0x8a752f],[-.003,.007,0xc64d71],
        [.003,.0075,0xff8bae],[.008,.0042,0xffc6cd],[.0094,.0025,0xffdfdc],
        [.0082,.0016,0xc86d78],[.006,.0016,0x611928]],macro?10:5);
      if(macro)for(let k=0;k<5;k++){
        const a=k*turn/5;
        m.blade(ray(tip,a,.0023,-.009),ray(tip,a,.0042,-.01),.0013,0xffe9dc,-.001);
      }
    }else{
      m.bud(attach,.004,.0035,0xc38417,5);
      for(let k=0;k<6;k++){
        const a=k*turn/6+j*.52;
        if(!macro)m.blade(attach,ray(tip,a,.007,-.006),.005,0xffbf1d);
        else lamina(m,4,2,(t,u)=>{
          const w=.0044*(.07+Math.sin(Math.PI*t)**.58);
          const mid=ray(attach,a,.007*t+.002*Math.sin(Math.PI*t),-.014*t);
          return [ray(mid,a-Math.PI/2,w*u,.001*u*u),k%2?0xffcc28:0xffae19,.83+.33*t+.11*u];
        },-3);
      }
      if(macro)grain(m,tip,down,.007,.002,0xe99a19);
    }
  }
}

function slipper(m,p,d){
  if(d<2){m.bud(p,.012,.014,0xffd524,5);return;}
  const front=vec(.67,.67,.32).normalize();
  const below=offset(p,.004,-.004,.002);
  // The lower lip turns back on itself to leave a real shaded pocket.
  section(m,below,front,[[-.012,.002,0xd37c13],[-.009,.009,0xf19a12],[-.004,.013,0xffbc12],
    [.003,.014,0xffcc13],[.009,.012,0xffed3a],[.012,.008,0xffdb1d,.98,.73],
    [.012,.0059,0xd97e12,.8,.68],[.008,.005,0xa3541a,.65,.6],[.006,.0004,0x6e3524]],d>2?16:9);
  const upper=offset(p,.002,.009,.003);
  grain(m,upper,front,.01,.0081,0xffda16,d>2?10:5,.76);
  for(const s of [-1,1]){
    const inner=upper.clone().add(vec(.003+.0017*s,-.002,.003-.003*s));
    grain(m,inner,front,.003,.0014,0x8d5121);
  }
}

// Default to the central 25-floret Baccharis crown, relative to its
// attachment point, so the bee can find the same openings at any LOD.
export function compositeTip(j,p=vec(0,0,0),n=25,i=0,r=.0108){
  const f=Math.sqrt((j+.5)/n);
  return ray(p,j*2.4+i*1.89,f*r*1.05,.0099+.0011*Math.cos(j*37+i*7));
}

// An open disk floret ends at the visitor's measured point. A narrow
// rim supports the tarsi and the darker throat sits below the proboscis.
function discFloret(m,base,tip,a,big,cream){
  const style=cream?0xb67d37:0x985114;
  const edge=cream?0xfff6d8:0xffca24;
  const foot=cream?0xb69561:0xbf6d16;
  const phase=Math.sin(a*17.9+tip.x*8+tip.z*13);
  const width=big?.00112:.00105+.00024*phase;
  const centre=m.vertex(offset(tip,0,-.00065,0),style,.5,-3);
  const step=turn/5;
  const footIndex=big?-1:m.vertex(base,foot,.64,-3);
  // Both versions start with one throat and one basal vertex.
  const rim=centre+2,stride=big?2:1;
  for(let i=0;i<5;i++){
    const theta=a-step*i;
    if(big)m.vertex(ray(base,theta,width*.56,0),foot,.65,-3);
    const k=m.vertex(ray(tip,theta,width,0),edge,.74+.15*Math.sin(theta+phase),-3);
    const l=i<4?k+stride:rim;
    if(big)m.quad(k-1,l-1,l,k);
    else m.face(footIndex,l,k);
    m.face(centre,k,l);
  }
  for(let i=0;i<5;i++){
    const theta=a-step*(i+.5),start=rim+stride*i,end=rim+stride*((i+1)%5);
    const h=.00042+.00049*Math.cos(theta+phase*4);
    const color=cream?(phase<-.65?0xffdeb3:0xfff9e7):0xffdb3c;
    if(big){
      const reach=.00184+.00023*phase+.00013*Math.sin(theta*7);
      const b=m.vertex(ray(tip,theta+.26,.00147,h),color,.97,-3);
      m.vertex(ray(tip,theta-.26,.00148,h),color,1.04,-3);
      m.vertex(ray(tip,theta,reach,h-.00054),color,.94,-3);
      m.quad(start,b,b+1,end);m.face(b,b+2,b+1);
    }else{
      // Sharing a buried base frees a second triangle for every rolled tip.
      const reach=.00187+.00025*phase+.00014*Math.sin(theta*7);
      const b=m.vertex(ray(tip,theta+.26,reach,h-.00015*phase),color,.86,-3);
      m.vertex(ray(tip,theta-.21,reach-.00009,h-.00034*phase-.00021),color,1.05,-3);
      m.quad(start,b,b+1,end);
    }
  }
}

// Overlapping phyllaries clutch the head from below. Baccharis shows
// several ranks. Gynoxys has a single row with tawny tips.
function compositeCup(m,p,r,big,cream,phase){
  const up=vec(0,1,0);
  const count=big?12:8;
  phase+=p.x*11.3-p.y*6.94;
  const age=big?1:.84+.13*Math.sin(phase*8);
  section(m,p,up,[[-.005,.0017,0x5d7333],[.0004,r*.72,0x798536],
    [big?.0069:.0065,r*.85,cream?0xb99e63:0xc8791f],
    [.0076,0,cream?0xdfbc74:0xa35910]],count);
  const n=cream?count+count/2:count;
  for(let i=0;i<n;i++){
    const outer=i>=count;
    const theta=i*turn/count*(outer?2:1)+phase;
    const a=theta+(outer?.5*turn/count:0);
    const taper=(outer?.81:1)*(.91+.09*age);
    const radius=r*taper;
    const height=.00728+.00131*Math.cos(i*16.8+phase)-(outer?.0028:0);
    const foot=m.vertex(ray(p,a,.0012,-.0045),0x556928,.66,-2);
    const v=a+Math.PI/2;
    const half=radius*(3.44+.29*Math.sin(a*4))/count;
    const mid=ray(p,a,radius*.85,.00018-(outer?.0023:0));
    const tip=ray(p,a+.13*Math.sin(i*11+phase),radius*(1.02+.083*Math.cos(i*7.1+phase)),height);
    const bend=ray(p,a+.055*Math.sin(i*11+phase),radius*(1+.033*Math.cos(i*7.1+phase)),height*.73);
    const near=cream?0x637e38:0x6d8745;
    const far=cream?(i%3===0?0xaf9350:0xc0bd78):0xb39747;
    const l=m.vertex(ray(mid,v,-half,0),near,.72,-2);
    m.vertex(ray(mid,v,half,0),near,1.02,-2);
    m.vertex(ray(bend,v,-.65*half,0),near,.91,-2);
    m.vertex(ray(bend,v,.53*half,.00033),far,.93,-2);
    m.vertex(tip,far,1.12,-2);
    m.face(foot,l,l+1);
    m.quad(l,l+2,l+3,l+1);
    m.face(l+2,l+4,l+3);
    if(cream&&!outer){
      // A few white pappus hairs catch the light above the involucre.
      const base=ray(p,a+.19,r*.85,.0054);
      const point=ray(p,a+.19+.051*Math.sin(a),r*(1+.13*age),.0087+.0013*Math.sin(a*7.64+phase));
      const start=m.vertex(ray(base,v,-.00016,0),0xc6aa60,.84,-3);
      m.vertex(ray(base,v,.00016,0),0xc6aa60,.84,-3);
      m.vertex(point,0xfff5da,1.07,-3);
      m.face(start,start+2,start+1);
    }
  }
}

// Uniseriate strap florets. Three teeth at the tip on the largest heads.
function rayFloret(m,p,r,a,big,phase){
  const width=big?.0021:.00142;
  const reach=(big?.0102:.0066)*(.96+.17*Math.cos(phase));
  const lift=.0046+.0033*Math.sin(phase*7.3);
  const base=ray(p,a,r*.72,.0044);
  const k=m.vertex(base,0xe58a1e,.69,-3);
  const mid=ray(base,a,reach*.53,.0032+.5*lift);
  const cross=a-Math.PI/2;
  m.vertex(ray(mid,cross,-width,.00058),0xffd431,.83,-3);
  m.vertex(mid,0xffb721,1,-3);
  m.vertex(ray(mid,cross,width,.00044),0xffcc2d,1.07,-3);
  m.face(k,k+1,k+2);m.face(k,k+2,k+3);
  const tip=ray(base,a,reach,lift);
  for(let j=0;j<=4;j++){
    const u=j*.5-1;
    const q=ray(tip,cross,u*width*.94,.00048*u*u+.00116*u*Math.sin(phase));
    const v=m.vertex(ray(q,a,j%2===0?.00042:-.00029,0),0xffdc37,1+.08*u,-3);
    if(j)m.face(k+(j>2?3:1),v-1,v);
    if(j===2){
      m.face(k+1,v,k+2);m.face(k+2,v,k+3);
    }
  }
}

// A composite head rather than one large daisy per branch. The cream
// plateau on Baccharis is the landing surface for the meadow visitor.
function composite(m,p,id,d,random){
  const fine=d>=2,macro=d>=3,cream=id==='baccharis';
  const up=vec(0,1,0),gold=cream?0xfff3cd:0xffb614,pale=cream?0xfffbe7:0xffdb39;
  const stalk=offset(p,0,-.028,0);
  for(let i=0;i<(d===1?4:8);i++){
    const a=i*2.4;
    const q=i?ray(p,a,.023+i*.004,random()*.022-.016):p;
    if(i){
      if(macro){
        const mid=stalk.clone().lerp(q,.65);
        m.branch([stalk,mid,q],[.0014,.00075,.00067],0x738642,4);
      }else m.twig(stalk,q,.0014,0x96a553,3);
    }
    if(!fine){
      m.bud(q,.011,.01,pale,4);
      continue;
    }
    const big=!i;
    const r=big?.0108:.0067;
    if(macro)compositeCup(m,q,r,big,cream,a);
    else if(big)section(m,q,up,[[-.005,.0017,0x6a7f32],[.001,r*.67,0x9a9d48],
      [.006,r,cream?0xebe0ae:0xf29917],[.008,r*.88,gold],[.009,0,pale]],8);
    else m.bud(q,r,.009,gold,4);
    const n=big?(macro?25:11):macro?9:6;
    for(let j=0;j<n;j++){
      const b=j*2.4+i*1.89;
      const f=Math.sqrt((j+.5)/n);
      const base=ray(q,b,f*r*.7,.005);
      const tip=compositeTip(j,q,n,i,r);
      if(macro){
        discFloret(m,base,tip,b+(big?0:.61*Math.sin(q.z*14+q.x*8)),big,cream);
        // Small exposed anther tubes in the surrounding, unvisited heads.
        // The main crown retains a free central lumen for each bee target.
        if(!big&&j%3===0){
          const style=ray(tip,b,.00034,.00142+.00034*Math.sin(7*b));
          m.twig(offset(tip,0,-.00063,0),style,.00029,cream?0xcf942d:0x9d3c11,3);
        }
      }else m.blade(q,tip,.0026,j%2?pale:gold);
    }
    if(!cream)for(let j=0;j<5;j++){
      const b=turn*j/5+a;
      if(macro)rayFloret(m,q,r,b,big,i*3.7+j*6.3);
      else m.blade(q,ray(q,b,.013,.008),.0027,0xffd231,.001);
    }
  }
}

// Axinaea has partly open, cupped flowers with dark curved anthers.
// The Hypericum spray rises above a much shallower five-petalled bowl.
function cup(m,p,id,col,d,roll){
  const rose=id==='axinaea',macro=d>2;
  const up=vec(0,1,0);
  const tilt=q=>rose?q.sub(p).applyAxisAngle(vec(-p.z,0,p.x).normalize(),-.46).add(p):q;
  for(let i=0;i<5;i++){
    const a=turn*i/5+.056*roll();
    const rise=(rose?.013:.004)*(.8+.27*roll());
    const length=(rose?.0096:.019)*(.95+.15*roll());
    if(d===1){m.blade(p,tilt(ray(p,a,length,rise)),.008,col);continue;}
    lamina(m,macro?8:4,macro?4:2,(t,u)=>{
      const bow=Math.sin(t*Math.PI),w=(rose?.006:.0089)*(.07+bow**.55)*(.59+.78*t);
      const mid=ray(p,a,length*t+bow*(rose?.003:.0008),rise*t-.002*bow);
      const tip=ray(mid,a-Math.PI/2,w*u-.13*bow*w,w*(.2*u*u+.13*u*Math.sin(a)));
      return [tilt(tip),rose&&t>.65?0xffbdc8:col,.72+.51*t+.14*u];
    },-3);
  }
  m.bud(p,.004,.004,rose?0xb43a4a:0xe88e13,5);
  if(d===1)return;
  const n=rose?10:macro?26:14;
  for(let i=0;i<n;i++){
    const a=turn*i/10+(rose?0:i*1.13);
    const tip=tilt(ray(p,a,rose?.005:.003+.006*roll(),rose?.006+.0017*roll():.008+.006*roll()));
    m.twig(p,tip,.00052,rose?0xb03c53:0xffbe27,3);
    if(rose){
      m.bud(tip,.0016,.0023,0xffb72e,5);
      const end=ray(tip,a+Math.PI,.002,.003);
      m.twig(tip,end,.00081,0x541d39,3);
    }else if(macro)grain(m,tip,up,.00091,.00056,0xe57a23,4);
    else m.bud(tip,.00068,.00094,0xd16718,3);
  }
}

function inflorescence(m,p,id,col,roll,d){
  const fine=d>=2,macro=d>2;
  if(id==='hypericum'||id==='axinaea')return cup(m,p,id,col,d,roll);
  if(id==='monnina'){
    const tip=offset(p,.008,.089,.01);
    m.twig(p,tip,.0027,0x708938,4);
    for(let j=0;j<18;j++){
      if(!fine&&j%3)continue;
      const a=j*2.4,t=j/18;
      const start=p.clone().lerp(tip,t);
      const q=ray(start,a,.013-.004*t,.005);
      if(!fine){m.blade(start,q,.006,col,.004);continue;}
      m.twig(start,q,.001,0x75773d,3);
      if(t>.78)m.bud(q,.003,.004,0x8779b5,5);
      else{
        const right=vec(Math.sin(a),0,-Math.cos(a));
        for(const sign of [-1,1]){
          if(macro)lamina(m,4,2,(v,u)=>{
            const b=ray(q,a,.007*v,.004*v+.004*u*Math.sin(v*Math.PI));
            b.addScaledVector(right,sign*(.004*v+.001*Math.sin(v*3)));
            return [b,v>.8?0x786fd8:0x4c4dbe,.78+.23*v+.17*u];
          },-3);
          else m.blade(start,ray(q,a+sign*.51,.006,.004),.003,col,.004);
        }
        m.bud(ray(q,a,.003,-.001),.0028,.0024,0xe4d6ef,4);
      }
    }
    return;
  }
  const warm=id==='palicourea',stalk=warm?0xe8a925:0x788443;
  const up=vec(0,1,0),base=offset(p,0,-.028,0);
  const groups=fine?6:3;
  for(let i=0;i<groups;i++){
    const a=i*2.4;
    const fork=i?ray(base,a,.029,.012+.013*roll()):p;
    if(i)m.twig(base,fork,.0017,stalk,3);
    for(let j=0;j<(fine?3:1);j++){
      const b=a+.93*(j-1);
      const q=i?ray(fork,b,.012+.013*roll(),warm?.026*roll()+.009:p.y-fork.y+.006*roll()):
        j?ray(p,b,.012,.005):p;
      if(i||j)m.twig(fork,q,.0012,stalk,3);
      if(!fine){m.bud(q,.008,.008,col,4);continue;}
      if(warm){
        if(macro)section(m,q,up,[[0,.0014,0xb87b29],[.008,.0022,0xffbe3a],[.011,.0031,0xffed96]],7);
        else m.twig(q,offset(q,0,.011,0),.003,0xf2b33d,3);
        for(let k=0;k<5;k++){
          const center=offset(q,0,.011,0);
          m.blade(center,ray(center,b+turn*k/5,.005,.001),.0018,0xffdb5b);
        }
      }else{
        m.bud(q,.0023,.0022,0xc3ad42,4);
        for(let k=0;k<5;k++){
          const angle=b+turn*k/5;
          if(macro)lamina(m,3,2,(v,u)=>{
            const edge=ray(q,angle,.006*v,.003*v);
            return [ray(edge,angle-Math.PI/2,.0024*u*Math.sin(v*2.98),.00052*u*u),0xfffde3,.74+.42*v];
          },-3);
          else m.blade(q,ray(q,angle,.006,.003),.0024,0xfff9e4);
        }
      }
    }
  }
}

// One silhouette from petiole to tip at every station. Two lateral
// nerves leave the Baccharis midrib near the base. Gynoxys grows broader
// opposite blades with an entire margin and a much paler reverse.
function compositeLeaf(m,base,tip,a,reach,half,age,phase,light,level,cream,colour){
  const rows=level===3?7:5;
  const cols=level===3?7:level===2?5:3;
  const heel=m.vertex(base,0x53652f,.72*light,-2);
  const off=(Math.sin(phase*7)+.42*Math.cos(phase+age*3))*.24;
  const lean=.41*Math.sin(phase);
  let prev,nerve;
  for(let i=0;i<rows;i++){
    const t=(i+.58)/(rows+.27),bow=Math.sin(Math.PI*t);
    const tooth=cream&&i%2&&t>.31?.89:1;
    const spread=half*bow**(cream?.69:.57)*(cream?.85+.18*t:1.23-.48*t);
    const mid=base.clone().lerp(tip,t);
    mid.y+=reach*(.093*bow-.063*t**3+.029*bow*Math.sin(phase+7*t));
    const rib=.059-.026*t;
    const lateral=.11+.57*bow**.55;
    const offsets=cols===7?[-1,-lateral,-rib,0,rib,lateral,1]:cols===5?[-1,-rib,0,rib,1]:[-1,0,1];
    let first;
    for(const u of offsets){
      const edge=Math.abs(u)===1;
      const x=spread*(u*(edge?tooth:1)+off*bow);
      const y=spread*(.19*u*u+u*(lean+.18*Math.sin(phase+t*6))+(u===0?.045:0));
      const q=ray(mid,a-Math.PI/2,x,y);
      const gain=light*(.57+.38*t+.23*u*u+.19*Math.cos(phase+3*u+9*t));
      const worn=edge&&i===rows-2&&phase>5.94;
      const vein=u===0&&cols>3;
      const pigment=worn?0x99723a:vein?0x87a355:cream&&Math.abs(u)===lateral?0x618642:colour;
      const k=m.vertex(q,pigment,gain+(u?0:.11),-2);
      if(u===-1)first=k;
      else if(prev===undefined)m.face(heel,k-1,k);
      else {
        const back=prev+k-first;
        m.quad(back-1,k-1,k,back);
      }
    }
    if(cols===3&&age>.57){
      const line=ray(mid,a-Math.PI/2,spread*off*bow,.045*spread+.00015);
      const width=.006*reach*(.96-.68*t);
      const k=m.vertex(ray(line,a-Math.PI/2,-width,0),0x769149,light*.78,-2);
      m.vertex(ray(line,a-Math.PI/2,width,0),0x739249,light*.67,-2);
      if(nerve!==undefined)m.quad(nerve,k,k+1,nerve+1);
      nerve=k;
    }
    prev=first;
  }
  const apex=m.vertex(offset(tip,0,-.063*reach,0),phase>5.91?0x957443:colour,light,-2);
  for(let i=0;i<cols-1;i++)m.face(prev+i,apex,prev+i+1);
}

// The flower, main shoot and lateral shoots have separate random streams.
// A walking leaf starts at the same node as its folded observation version.
function shrubLeaf(m,at,angle,id,t,roll,level,macro,lateral=false){
  const [length,width,green]=shrubs[id];
  const cream=id==='baccharis',gold=id==='gynoxys-corymbs';
  // Apply leaf maturity equally at every distance. Terminal pairs on
  // lateral Gynoxys shoots are still expanding.
  const growth=gold&&lateral?1-.66*t**5:1;
  const age=(.83+.36*roll())*growth,reach=length*age*(1-.31*t**7);
  const lift=(.66*roll()-.34+.21*t**3)*reach;
  const tip=ray(at,angle,reach,lift);
  const phase=roll()*turn;
  const half=width*age*(.87+.17*roll())*(cream?.77:gold?.82:1);
  const light=(.61+.34*t+.27*roll())*(1-.16*Math.cos(phase));
  const pigment=cream?(t<.9?0x305832:0x4c8347):gold?(t<.9?0x3f6230:0x57843c):t>.93?0x738641:green;
  if(level===0){m.blade(at,tip,half,pigment,.086*reach,light);return;}
  const base=level<2?at:ray(at,angle,.14*reach,.22*lift);
  if(level>=2)m.twig(at,base,.014*reach,0x829348,3);
  if(macro&&(cream||gold)){
    return compositeLeaf(m,base,tip,angle,reach,half,t,phase,light,level,cream,pigment);
  }
  const ribbed=id==='axinaea',lobes=id==='hypericum'||id==='berberis-conferta';
  const cols=level<=2?2:ribbed?8:4;
  lamina(m,level===1?3:level===2?4:7,cols,(v,u,i)=>{
    const bow=Math.sin(Math.PI*v);
    const tooth=level>2&&i%2&&(id==='viburnum-triphyllum'||id==='calceolaria')?.9:1;
    const width=half*(.015+bow**(lobes?.46:.73))*(lobes?.7+.62*v:1.19-.42*v)*tooth;
    const mid=base.clone().lerp(tip,v);
    mid.y+=reach*(.091*bow-.063*v**3+.034*bow*Math.sin(phase+7*v));
    const fold=width*(.25*u*u+.29*u*Math.sin(phase+3*v));
    const q=ray(mid,angle-Math.PI/2,width*u+.082*width*Math.cos(phase),fold);
    const vein=!u||ribbed&&Math.abs(u)===.5;
    if(!u&&level>=2)q.y-=width*.081;
    const worn=t<.76&&phase>5.5&&i===5&&u===1;
    return [q,worn?0x9b672e:pigment,light*(.73+.22*v+.14*u*u+(vein?.23:0))];
  });
}

// At high zoom a distant shrub can fill the space behind a small visitor.
// Seat a cut-out spray along each of the seven real flowering stems. The
// near models express each species' own leaf arrangement and venation.
function distantShoot(m,root,p,id,j,r){
  const [length,halfWidth]=shrubs[id];
  const sheet=halfWidth/length<.24?'ocotea':halfWidth>.045?'miconia':'myrcianthes';
  const start=root.clone().lerp(p,.27+.15*Math.sin(j*2.78));
  const depth=Math.hypot(p.z-start.z,p.x-start.x);
  const heading=Math.atan2(p.z-start.z,p.x-start.x);
  arborFrond(m,sheet,start,heading,r*(.61+.09*Math.cos(j*1.78)),
    p.y-start.y,depth,.26*Math.sin(j*5.1),j%2===1,0xd9f6af,1.03);
}

// Bow a lateral away when its direct path would pass through a flower
// cluster. Both branch ends stay put and every leaf follows the new path.
function lateralSpray(m,node,end,heads){
  const direction=end.clone().sub(node),length2=direction.lengthSq();
  let clearance=.061,away;
  for(const head of heads){
    const t=head.clone().sub(node).dot(direction)/length2;
    if(t<.1||t>.9)continue;
    const delta=node.clone().addScaledVector(direction,t).sub(head);
    const gap=delta.length();
    if(gap>=clearance)continue;
    clearance=gap;
    away=delta.setLength(Math.min(.057,(.067-gap)/(4*t*(1-t))));
  }
  if(!away)return;
  const axis=[];
  for(let i=0;i<=4;i++){
    const t=i/4;
    axis.push(node.clone().lerp(end,t).addScaledVector(away,4*t*(1-t)));
  }
  m.branch(axis,[.0046,.0041,.0033,.0029,.00221],0x63452a,3);
  return t=>{
    const i=Math.floor(t*4);
    return axis[i].clone().lerp(axis[i+1],4*t-i);
  };
}

export function shrub(m,{id,height:h,radius:r},s,random,d,software) {
  const [,,leaf,whorl,col]=shrubs[id];
  const hanging=['gaultheria-shoots','fuchsia-loxensis','berberis-conferta'].includes(id);
  const root=vec(0,-.055,0),trunk=vec(.012,h*.29,-.03);
  const growth=growthStream(random);
  const lateral=whorl===1?.88:id==='hypericum'?1.15:id==='axinaea'?.81:1;
  const fine=d>=2,macro=d>=3;
  if(d)m.twig(root,trunk,.027,0x644333,5);
  for(const [j,p] of s.flowers.entries()){
    if(!d){
      m.twig(root,p,.017,0x594835,3);
      if(software)m.blade(root,p,r*.26,leaf,r*.21,.8);
      else distantShoot(m,root,p,id,j,r);
      m.bud(p,.043,.032,col,3);
      continue;
    }
    const roll=growthStream(growth),flower=growthStream(growth);
    const b=j*2.4+.66;
    const tip=offset(p,0,hanging?.06:-.028,0);
    const mid=ray(trunk,b+.35-.59*roll(),r*(.27+.31*roll()),(tip.y-trunk.y)*(hanging?.73:.35+.28*roll()));
    const start=j%2?trunk:root;
    const thickness=.009*h+.001;
    const shoulder=mid.clone().lerp(tip,.64);
    shoulder.y+=hanging?.094:0;
    const knee=ray(start.clone().lerp(mid,.51),b+1.87,.07*r,.019*h);
    m.branch([start,knee,mid,shoulder,tip],[thickness,thickness*.79,thickness*.49,thickness*.3,.002],0x6b4729,fine?5:3);
    if(!hanging)m.twig(tip,p,.0027,0x9c9548,3);
    if(id==='baccharis'||id==='gynoxys-corymbs')composite(m,p,id,d,flower);
    else if(hanging)pendant(m,p,id,col,d);
    else if(id==='calceolaria')slipper(m,p,d);
    else inflorescence(m,p,id,col,flower,d);
    const n=30/whorl;
    for(let i=0;i<n;i++){
      const t=i/n;
      const node=t<.4?knee.clone().lerp(mid,2.5*t):t<.8?
        mid.clone().lerp(shoulder,(t-.4)*2.5):shoulder.clone().lerp(tip,(t-.8)*4.45);
      const a=b+i*(whorl===1?2.4:Math.PI/whorl)+.25*roll();
      if(id==='berberis-conferta'&&fine)m.blade(node,ray(node,a+.27,.04,-.027),.0021,0xd3994e);
      for(let l=0;l<whorl;l++){
        const dir=a+turn*l/whorl;
        const level=macro?(t>.77?3:t>(id==='baccharis'?.35:.55)?2:1):fine&&t>.77?2:0;
        const leafRoll=growthStream(roll);
        if(fine||i%3===1)shrubLeaf(m,node,dir,id,t,leafRoll,level,macro);
      }
    }
    // Laterals rise off real stem segments and produce a second tier
    // of leaves with the species' own node count and arrangement.
    for(let k=0;k<5;k++){
      const node=k===0?start.clone().lerp(knee,.78):k<3?knee.clone().lerp(mid,k*.29):mid.clone().lerp(shoulder,(k-3)*.39);
      const theta=b+(k%2?1:-1)*(.45+roll()*1.31);
      const end=ray(node,theta,lateral*r*(.26+.28*roll()),(.1+.16*roll())*h/lateral);
      const curved=fine&&id==='gynoxys-corymbs'&&lateralSpray(m,node,end,s.flowers);
      if(!curved&&macro&&(id==='baccharis'||id==='gynoxys-corymbs')){
        // Wood is older at the fork, with a green tint towards the tip.
        // Preserve the whole axis used by the lateral leaf insertions.
        const axis=end.clone().sub(node),len=axis.length();
        section(m,node,axis.normalize(),[[0,.0046,0x533826,.65],[len*.28,.00373,0x745331],
          [len*.71,.00302,0x805a35,.86],[len,.00221,0x75803e]],4,-3);
      }else if(!curved&&(fine||k===1))m.twig(node,end,.0046,0x61402a,3);
      const count=Math.ceil(9/whorl);
      for(let i=0;i<count;i++){
        const t=(i+.94)/count;
        const point=curved?curved(t):node.clone().lerp(end,t);
        const a=theta+i*(whorl===1?2.4:Math.PI/whorl);
        for(let l=0;l<whorl;l++){
          const leafRoll=growthStream(roll);
          if(fine||k===1)shrubLeaf(m,point,a+l*turn/whorl,id,t*.91,leafRoll,macro?1:0,macro,true);
        }
      }
    }
  }
}
