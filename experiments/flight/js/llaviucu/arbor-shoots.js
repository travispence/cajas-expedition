// Keep the soft, distant crown volume behind a finer silhouette. The first
// cell is the game's painted leaf cloud. Taller's shoot sheet (12 × 9)
// supplies small, broken tips on woody headings in the middle distance.
import {bark,crook,miconiaBark} from './arbor-bark.js';
import {vec,ray} from '../illincocha/plant-mesh.js';

function card(m,center,angle,width,depth,lift,roll,tint,light,tile,row){
  const side=vec(Math.cos(angle)*width,roll*width,Math.sin(angle)*width);
  const axis=vec(-Math.sin(angle)*depth,lift,Math.cos(angle)*depth);
  let first;
  for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]]){
    const q=center.clone().addScaledVector(side,2*x-1).addScaledVector(axis,2*y-1);
    const u=tile===undefined?(.037+.926*x)/8:2+(tile+.026+.948*x)/12;
    const v=tile===undefined?(.036+.928*y)/4:1-(row+.972-.944*y)/9;
    const k=m.vertex(q,tint,light*(.73+.43*y),u,v);
    first??=k;
  }
  m.quad(first,first+1,first+2,first+3);
}

// Match the 4 × 4 field sheet. The lower stem starts at (0.5, 26/448).
const canopyKinds=['miconia','myrcianthes','cornus','vallea','hedyosmum','ocotea','prumnopitys','weinmannia'];
export function frond(m,id,start,angle,w,lift,depth,roll,small,tint,light=1){
  // Bank around the actual axis. Adding a vertical component to the
  // side vector would shear the blade contours on steep shoots.
  const along=vec(Math.cos(angle)*depth,lift,Math.sin(angle)*depth);
  const side=vec(-Math.sin(angle),0,Math.cos(angle)).applyAxisAngle(along.clone().normalize(),-roll);
  side.multiplyScalar(Math.min(w,along.length()*.68));
  const tile=canopyKinds.indexOf(id)*2+Number(small);
  const col=tile%4,row=Math.floor(tile/4);
  let first;
  for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]]){
    const u=(col+x)/4,v=1-(row+1-y)/4;
    const q=start.clone().addScaledVector(side,2*x-1).addScaledVector(along,y-26/448);
    const k=m.vertex(q,tint,light*(.81+.41*y),4+u,v);
    first??=k;
  }
  m.quad(first,first+1,first+2,first+3);
}
// The unnamed support of the passion vine has short opposite blades.
// Keep the three existing planes and seat each on the rising wood.
export function hostSpray(m,tip,elbow,j,tint){
  const axis=Math.atan2(tip.z-elbow.z,tip.x-elbow.x);
  for(let i=0;i<3;i++){
    const stem=elbow.clone().lerp(tip,.36+.27*i);
    const heading=axis+(i-1)*1.67+.28*Math.sin(j*2.39);
    const depth=.273+.091*Math.cos(heading*4.8);
    const height=.066+.217*Math.sin(heading*2.32);
    const bank=.84*Math.sin(heading*1.94);
    frond(m,'myrcianthes',stem,heading,.219,height,depth,bank,i!==0,tint,.81+.18*i);
  }
}
function treeTips(m,id,tip,elbow,t,span,rise,open,tint,light){
  const day=id==='myrcianthes'&&tip.y<4;
  for(let j=0;j<14;j++){
    const b=t+j*2.399963229728653;
    const turn=b+.53*Math.cos(b*3.76);
    const upper=j%4===2;
    const drop=j%4===1;
    const pitch=.39*Math.sin(b*1.66)+(upper?.76:drop?-.78:0);
    const small=j>=6;
    const width=span*(small?.37:.57)*(1+.24*Math.cos(4.87*b));
    const length=span*(.84+.246*Math.cos(b*2.16))*(upper||drop?.74:1);
    const start=elbow.clone().lerp(tip,(j%7+.18)/6.24);
    const up=rise*(open||day?.24+pitch*.61:pitch*1.21);
    frond(m,id,start,turn,width,up,length,.62*Math.cos(b*5.1),small,tint,
      light*(1.025+.21*Math.cos(b*1.8)+.16*pitch));
  }
}

function innerSprays(m,id,tip,root,t,span,rise,tint,light){
  const angle=Math.atan2(tip.z-root.z,tip.x-root.x);
  const distance=Math.hypot(tip.x-root.x,tip.z-root.z);
  for(let i=0;i<3;i++){
    const reach=distance+span*(i?.91:.55);
    const depth=i===2?reach*.76:reach;
    const lift=tip.y-root.y+rise*[.57,-.77,1.07][i];
    const w=span*(i===0?.83:.66);
    const yaw=angle+[0,.53,-.68][i];
    frond(m,id,root,yaw,w,lift,depth,.78*Math.sin(t*2.64+i*2.37),false,tint,light);
  }
}
export function crownFan(m,{tip,elbow,base,t,span,rise,open},tint,height,fine,id){
  const light=.51+.51*tip.y/height+.12*Math.sin(t*1.4);
  const tilt=.53*Math.sin(t*4.47);
  if(open&&fine)rise*=.81;
  if(id&&!fine)return innerSprays(m,id,tip,base??elbow,t,span,rise,tint,light);
  if(id&&fine)return treeTips(m,id,tip,elbow,t,span,rise,open,tint,light);
  for(let j=0;j<(open&&fine?1:3);j++){
    const b=t+j*1.12;
    const q=ray(tip,b,j?.28*span:.01,.19*Math.cos(b)*rise);
    card(m,q,b,span*(j===0?.78:.61),span*(j===2?.55:.14),rise*(j===2?.28:.72),
      .26*Math.sin(b*5.3),tint,light);
  }
  if(!fine)return;
  if(!open)card(m,elbow,t+1.37,span*.65,span*.26,rise*.82,.22,tint,light*.73);
  const row=Math.min(8,Math.max(0,Math.floor(1+tip.y/height*6+Math.cos(t))));
  for(let j=0;j<(open?13:10);j++){
    const b=t+j*2.399963229728653;
    const edge=span*(.39+.15*Math.sin(2.32*b));
    const y=(.42*Math.cos(3.98*b)+.12)*rise+tilt*edge*.27;
    const q=ray(tip.clone().lerp(elbow,j%4===0?.57:.09),b,edge,y);
    const width=span*(.39+.125*Math.cos(t+1.58*j));
    const tile=Math.floor(6+5.99*Math.sin(59*b));
    card(m,q,b+1.86,width,width*(j%3===1?.91:.32),width*(j%3===1?.31:.8),
      .36*Math.cos(3*b),tint,light*1.54,tile,row);
  }
}

// Blade length, half width / length, petiole, nodes, paired, petiole colour.
// Keep growth dimensions in metres. Do not scale the shoots with the trunk.
const shoots={
  miconia:     [.112,.241,.016,3,true,0x8b5240],
  myrcianthes: [.053,.235,.005,5,true,0x866334],
  cornus:      [.123,.21,.008,3,true,0x848b39],
  vallea:      [.079,.374,.024,5,false,0x9a5a3e],
  hedyosmum:   [.115,.181,.014,3,true,0x875869],
  ocotea:      [.139,.199,.019,5,false,0xc3a83f],
  prumnopitys: [.019,.083,0,19,false,0x5b632e],
  weinmannia:  [.047,.21,.004,4,true,0x7b6334],
};

export function blade(m,base,t,angle,length,width,color,light,curl,bank,n){
  const tip=ray(base,t,length*Math.cos(angle),length*Math.sin(angle));
  const lateral=vec(Math.sin(t),bank,-Math.cos(t)).normalize();
  let previous;
  for(let j=0;j<=n;j++){
    const f=j/n,bow=Math.sin(f*Math.PI);
    const mid=base.clone().lerp(tip,f);
    mid.y+=bow*length*curl;
    const spread=width*bow**.71;
    const rim=mid.clone();rim.y+=spread*.18;
    const k=m.vertex(mid,color,light*(.81+f*.21),-2);
    if(j&&j<n){
      m.vertex(rim.clone().addScaledVector(lateral,-spread),color,light*.93,-2);
      m.vertex(rim.clone().addScaledVector(lateral,spread),color,light*1.12,-2);
    }
    if(j===1){m.face(previous,k+1,k);m.face(previous,k,k+2);}
    else if(j===n){m.face(previous+1,k,previous);m.face(previous,k,previous+2);}
    else if(j){
      m.quad(previous+1,k+1,k,previous);
      m.quad(previous,k,k+2,previous+2);
    }
    previous=k;
  }
}

// A longitudinal fold and two independently undulating margins. The
// front face points towards the sky on a flat blade. In the detailed mesh
// the main veins lie in the leaf surface itself, even as it curls.
function lamina(m,id,d,base,t,angle,length,width,color,light,curl,bank,phase){
  const heart=id==='vallea',saw=id==='hedyosmum';
  const pointed=id==='ocotea'||id==='cornus'||saw;
  // Miconia has three strong nerves running from the petiole to
  // the tip. Ramp the pigment across the blade, so a foreshortened
  // nerve cannot collapse to a line of alternating bright pixels.
  const veins=id==='miconia',n=d!==3?4:heart?12:saw?18:veins?8:9;
  const ribs=d!==3?[-1,0,1]:veins?[-1,-.78,-.56,-.27,0,.27,.56,.78,1]:[-1,-.047,0,.047,1];
  const arch=vec(Math.cos(t)*Math.cos(angle),Math.sin(angle),Math.sin(t)*Math.cos(angle));
  const lateral=vec(Math.sin(t),0,-Math.cos(t)).applyAxisAngle(arch,bank);
  const normal=arch.clone().cross(lateral);
  const lateralVeins=d===3&&(id==='cornus'||id==='ocotea')?[]:null;
  const tissue=veins&&d===3;
  const first=m.vertex(base,color,light*.59,tissue?-4.5:-2);
  for(let j=1;j<n;j++){
    const f=j/n,bow=Math.sin(f*Math.PI);
    const taper=veins?1.19-.42*f:heart?1.34-.86*f:pointed?1.24-.49*f:1;
    const spread=width*taper*bow**(heart?.49:pointed?.88:veins?.72:.63);
    const mid=base.clone().addScaledVector(arch,length*f).addScaledVector(normal,bow*length*curl)
      .addScaledVector(lateral,bow*bank*width*.42);
    let previous;
    const row=lateralVeins&&[];
    for(const x of ribs){
      const side=Math.sign(x),u=Math.abs(x);
      const uneven=.061*Math.sin(phase+5.39*f+side);
      const fray=d===3&&saw&&j%2===1?.083:0;
      const delta=x*spread*(1+uneven-fray);
      const rib=d===3&&(u===0||u===.56);
      const ridge=veins
        ?spread*(u*.098+.063*u*u*Math.sin(phase+side+f*8)+.31*x*f*Math.sin(phase))
        :spread*(u*.23+u*u*.096*Math.sin(phase+side+f*9)+.23*x*f);
      const q=mid.clone().addScaledVector(lateral,delta).addScaledVector(normal,ridge+(rib?(veins?-.019:.009)*width:0));
      if(heart&&j<=n/3)q.addScaledVector(arch,-length*.214*Math.sin(3.8*f*Math.PI)**2*u);
      if(row)row.push(q);
      const shade=light*(.74+.22*f+.09*x+.19*u);
      const k=tissue?m.vertex(q,color,shade*(rib?1.14:1),-4.5+.5*x,f):
        m.vertex(q,rib?0xb5c176:color,rib?light*.9:shade,-2);
      if(previous!==undefined){
        if(j===1)m.face(first,previous,k);
        else m.quad(previous-ribs.length,previous,k,k-ribs.length);
      }
      previous=k;
    }
    if(row)lateralVeins.push(row);
  }
  const tip=m.vertex(base.clone().addScaledVector(arch,length),color,light*1.16,tissue?-4.5:-2,tissue?1:0);
  for(let j=1;j<ribs.length;j++)m.face(tip-j-1,tip,tip-j);
  if(lateralVeins){
    // Curve five pairs up the Cornus margin. Every station follows the
    // already bent section, even on a blade pointing downwards.
    for(let j=0;j<5;j++)for(const side of [-1,1]){
      const n=id==='cornus'?3:2;
      const pigment=id==='cornus'?0xa7bb6e:0x7f9857;
      for(let k=0;k<=n;k++){
        const strip=lateralVeins[j+k];
        const f=k/n,reach=(1-(1-f)**1.74)*.85;
        const p=strip[2+side].clone().lerp(strip[2+2*side],reach);
        const q=p.clone().addScaledVector(normal,.00022);
        const w=.00037*(1-.83*f);
        const v=m.vertex(q.clone().addScaledVector(lateral,-w),pigment,light*.78);
        m.vertex(q.addScaledVector(lateral,w),pigment,light*.83);
        if(k)m.quad(v-2,v,v+1,v-1);
      }
    }
  }
}

function leaf(m,id,c,d,start,b,angle,phase,f){
  const [length,width,petiole,,,stalk]=shoots[id];
  const l=length*(.82+.124*Math.cos(phase*3.74)-.11*f);
  const r=l*width*(.95+.12*Math.cos(phase*8.3));
  const light=.91+.19*Math.sin(phase);
  const curl=id==='miconia'?.071+.046*Math.cos(phase*4.1):.095+.071*Math.cos(phase*4.1);
  const bank=(id==='miconia'?.54:.37)*Math.sin(phase*1.4);
  const color=f>.91?(id==='ocotea'?0x9a6342:c[3]):c[2];
  const base=ray(start,b,petiole*.89,petiole*.41);
  if(petiole)m.twig(start,base,.0015,stalk,3);
  if(id==='vallea'&&d===3){
    for(const side of [-1,1])blade(m,start,b+side*1.26,.41,.011,.0047,c[2],light,.14,.23*side,4);
  }
  if(id==='weinmannia'){
    const tip=ray(base,b,l,.21*l);
    m.twig(base,tip,.00076,stalk,3);
    for(let k=0;k<6;k++){
      const p=base.clone().lerp(tip,.15+.17*k);
      if(d===3&&k>0){
        const last=base.clone().lerp(tip,.15+.17*(k-1));
        m.blade(last,p,.0014,c[2],.0003,light);
      }
      for(const sign of k===5?[0]:[-1,1]){
        if(d===3)blade(m,p,b+sign*1.04,angle,.008,.0027,color,light,curl,bank,4);
        else m.blade(p,ray(p,b+sign*1.04,.008,.008*angle),.0027,color,.0007,light);
      }
    }
  }else if(id==='prumnopitys')blade(m,base,b,angle,l,r,color,light,curl,bank,d===3?5:2);
  else lamina(m,id,d,base,b,angle,l,r,color,light,curl,bank,phase);
}

export function leaves(m,id,c,d,cluster,twig,i,phase,axil,previous,terminal){
  const [length,width,,count,paired]=shoots[id];
  const pine=id==='prumnopitys',feather=pine||id==='weinmannia';
  const fan=feather?3:4;
  for(let j=0;j<(d===1?1:fan);j++){
    const heading=i*2.1+j*2.39+Math.sin(phase+j)*.72;
    const a=phase+j*2.74+i;
    const origin=j===fan-1?twig:cluster;
    const rise=.24+.3*Math.sin(a*3.1)+(axil&&j===1?.11:0);
    const extent=(feather?.134:.179)*(.91+.19*Math.sin(a*4.31));
    const end=ray(origin,heading,extent,extent*rise);
    const mid=ray(origin.clone().lerp(end,.48),heading+1.57,.015*Math.cos(a),-.016);
    if(d===1){
      m.twig(origin,end,.004,c[0],3);
      const k=paired?3:4;
      for(let v=0;v<k;v++){
        const p=origin.clone().lerp(end,(v+1)/k);
        for(const sign of paired?[-1,1]:[v%2?1:-1]){
          const l=pine?.028:length;
          const q=ray(p,heading+sign*(1.1-.24*v/k),l,.23*l);
          m.blade(p,q,l*width,c[v===k-1?3:2],l*.11);
        }
      }
      continue;
    }
    let extension;
    const last=origin===twig?previous:terminal;
    if(last){
      // Continue along the arriving twig before turning into the
      // canopy. Sample every leaf pair on its own ring of the curve.
      const tangent=origin.clone().sub(last).setLength(extent*.44);
      if(terminal)tangent.lerp(end.clone().sub(origin).multiplyScalar(.51),origin===twig?.38:.63);
      const control=origin.clone().add(tangent);
      extension=[];
      const radii=[];
      const step=terminal&&id==='weinmannia'?1:2;
      for(let k=0;k<=step*count;k++){
        const u=k?.12+.88*k/(step*count):0;
        extension.push(origin.clone().lerp(control,u).lerp(control.clone().lerp(end,u),u));
        radii.push(.004-.0029*u);
      }
      if(terminal)bark(m,extension,radii,c[0],id==='weinmannia'?3:4,a,.055,0,id);
      else miconiaBark(m,extension,radii,4,a);
    }else m.branch([origin,mid,end],[.004,.0024,.0011],axil?0x81503a:c[0],3);
    for(let k=0;k<count;k++){
      if(axil&&j===2&&k===0){
        // Move one opposite pair up to the node bearing the panicle.
        for(const side of [-1,1]){
          leaf(m,id,c,d,axil,side*1.57-1.09+.31*Math.sin(a),side*.21+.22,a+side,.64);
        }
        continue;
      }
      const f=(k+1)/count,t=.12+f*.88;
      const node=extension?extension[(extension.length-1)/count*(k+1)]:t<.48?origin.clone().lerp(mid,t/.48):mid.clone().lerp(end,(t-.48)/.52);
      const b=heading+(paired&&k%2?(id==='hedyosmum'?1.57:1.19):0);
      const phi=a+k*4.8;
      for(const sign of paired?[-1,1]:[k%2?1:-1]){
        const angle=.23-.42*Math.cos(phi*2.1+sign)+.17*(f-.6);
        const theta=b+sign*(paired?1.57:1.36-.64*f+.21*Math.sin(phi));
        leaf(m,id,c,d,node,theta,angle,phi+sign,f);
      }
    }
  }
}

// The upper surface of the seat and the bill approach stay open. A smaller
// daughter can catch the light farther behind, or break off on the underside.
export function shoulderShoot(m,id,c,start,phase,i,d){
  const pine=id==='prumnopitys',small=id==='weinmannia';
  const angle=phase+i*2.4,sign=i===1?-1:1;
  const distance=.127+.041*Math.cos(3.4*angle);
  const back=ray(start,-1.61,distance,-.027);
  const elbow=ray(back,-1.56-sign*.92,.119+.043*Math.sin(angle),.021);
  const tip=ray(elbow,-1.38+sign*.72,.093,.18+.086*Math.sin(angle));
  const n=small?1:pine?9:id==='miconia'?2:d===3?4:3;
  if(d===1){
    m.twig(start,tip,.008,c[0],3);
    return;
  }
  const path=[start,back,elbow,tip],radii=[.009,.0064,.004,.0017];
  const bowed=id==='ocotea'||id==='weinmannia';
  if(bowed){
    // Gradually change from the heading of the branch to the light
    // above. Each petiole starts at the centre of a sampled ring.
    const pathLength=d===3?8:3;
    const origin=back.clone(),control=elbow.clone();
    path.length=radii.length=0;
    for(let k=0;k<=pathLength;k++){
      const u=k/pathLength,t=1-u;
      path.push(start.clone().multiplyScalar(t**3).addScaledVector(origin,3*t*t*u)
        .addScaledVector(control,3*t*u*u).addScaledVector(tip,u**3));
      radii.push(.008-.0063*u);
    }
    bark(m,path,radii,c[0],d===3?5:4,angle,.056,0,id);
  }else if(id==='miconia'&&d===3){
    crook(path,radii,back,4,.048);
    crook(path,radii,elbow,4,.04);
    miconiaBark(m,path,radii,5,phase,.037);
  }else m.branch(path,radii,c[0],4);
  for(let j=0;j<n;j++){
    const f=(j+1)/n;
    const p=bowed?path[Math.round(f*(path.length-1))]:f>.49?elbow.clone().lerp(tip,(f-.49)/.51):back.clone().lerp(elbow,f/.49);
    const b=angle+j*1.57;
    const pair=shoots[id][4];
    for(const side of pair?[-1,1]:[j%2?1:-1]){
      const t=pine?-1.56+side*1.31:b+side*1.57;
      leaf(m,id,c,d,p,t,.12+.29*Math.cos(b+side),phase+j*.76+side,f);
    }
  }
}

// Real short shoots along the lower margin of the crown. The parent
// supplies the exact point of emergence. A woody heel carries the first
// node to open light before the axis turns up and unfurls its leaves.
export function marginShoot(m,id,c,start,heading,phase,hanging=false){
  const paired=shoots[id][4],small=id==='weinmannia';
  const count=paired?3:5;
  const heel=ray(start,heading,hanging?.113:.063,(hanging?-.092:.032)+.022*Math.sin(phase));
  const length=small?.038:paired?.046:.052;
  const points=[start,heel];
  for(let j=0;j<count;j++){
    const f=(j+1)/count;
    const bend=heading+.37*Math.sin(phase+1.83*f)+.1*Math.cos(4.74*j);
    const rise=length*((hanging?-.17:.27)+.62*f+.37*Math.sin(phase+1.24*j));
    const node=ray(points.at(-1),bend,length*(1.09-.43*f),rise);
    points.push(node);
    for(const sign of paired?[-1,1]:[j%2===0?1:-1]){
      const turn=paired?(j%2?1.52:0):0;
      const b=bend+turn+sign*(1.46-.28*f);
      const pitch=.47*f+.35*Math.cos(phase+j*3.46+sign);
      leaf(m,id,c,3,node,b,pitch,phase+j*.76+sign,f);
    }
  }
  const sizes=points.map((_,i)=>.0051-.0041*i/(count+1));
  if(!hanging&&(small||id==='ocotea')){
    crook(points,sizes,heel,4,.034);
    bark(m,points,sizes,c[0],4,phase,.056,0,id);
  }else m.branch(points,sizes,c[0],4);
}
