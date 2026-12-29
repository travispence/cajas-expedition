// Detailed flowering and fruiting branches around the unchanged landing
// rail. Dimensions are approximate. See Taller's thickets/field.md.
import {up,tau,radial,mix,offset,along,frame,blend,shade,randomStream,sprig,cane,blade,velvet} from './shrub-shoots.js';

function fruit(m,kind,a,b,angle,at){
  const casha=kind==='casha',axis=along(a,b);
  if(casha){
    const tip=offset(b,axis,.024+.006*Math.cos(angle*5)).addScaledVector(radial(angle+2.1),.0044);
    m.sweep([[b,.00246,0x73523a],[offset(b,axis,.011),.00164,0x673826],[tip,.000082,0x361f1d]],m.high?8:4);
  }
  for(let i=0;i<(casha?3:5);i++){
    const root=at(casha?.91-i*.104:.99-i*.017);
    const out=radial(angle+2.4*i,casha?-.28-.35*Math.sin(i*4):.69+.42*Math.cos(i*5)).normalize();
    const r=casha?.00468+.00049*Math.sin(i*6):.00273+.00029*Math.cos(i*4);
    const p=offset(root,out,casha?.0151:.0143).addScaledVector(up,casha?.0027*(1-i):.0031);
    const pigment=casha?[0xcb362b,0x912336,0x632334][i]:[0x51786c,0x352b4e,0x403855,0x65526f,0x52755f][i];
    m.tube(root,p,.00068,.00049,casha?0x853d21:0x843d2e,0x92422e,m.high?5:3);
    m.bead(p,out,r,r*.99,shade(pigment,.54),shade(pigment,1.27),m.high?12:5);
    const scar=offset(p,out,r*.92);
    m.tube(scar,offset(scar,out,.24*r),.33*r,.15*r,0x623526,0x321b1a,5);
    if(i===0)m.mark('Fruit',p);
  }
}

function rañas(m,b,angle){
  const heart=offset(b,up,.029);
  m.tube(b,heart,.0018,.00146,0x777538,0x8b983a,5);
  const size=m.high?9:5;
  for(let i=0;i<7;i++){
    const a=angle+i*2.39996,r=.012+.004*i;
    const point=offset(heart,radial(a),r).addScaledVector(up,.021-i*.00192);
    m.tube(heart,point,.00123,.00083,0x808e38,0xbbab59,4);
    for(let j=0;j<size;j++){
      const yaw=a+j*2.4;
      const d=Math.sqrt((j+.25)/size);
      const out=radial(yaw,1.6-1.13*d).normalize();
      const centre=offset(point,radial(yaw),.014*d).addScaledVector(up,.0138-.0057*d**2);
      m.tube(point,centre,.00054,.00022,0xb0ae55,0xc7c96e,3);
      const basis=frame(out);
      for(let k=0;k<5;k++){
        const dir=basis(k*tau/5+a+j);
        const tangent=dir.clone().cross(out);
        const edge=offset(centre,dir,.00198).addScaledVector(out,.00155);
        const top=offset(centre,dir,.0034).addScaledVector(out,.00198);
        m.sheet(2,2,4,(t,k)=>u=>{
          m.vertex(offset(k===0?centre:k===1?edge:top,tangent,(k===0?.00044:k===1?.00126:.00067)*u),
            k===0?0xc9b968:0xfff9d9);
        });
      }
      m.tube(centre,offset(centre,out,.00242),.00086,.00053,0xddab48,0xf2d972,4);
    }
    if(i===0)m.mark('Flowers',offset(point,up,.013));
  }
}


// Foliage between the long flowering shoots. A compressed blade keeps
// the midrib fold and two sides at only four triangles. Whole sprays
// grow from one parent node, not a cloud centred on the trunk.
function lateral(m,form,start,end,az,rng,amount){
  const n=form.leaves,thin=n===2,wide=n===3;
  // Secondary leaves at eye height can fill the foreground of a
  // notebook view. Reserve curved blades there even on a side shoot.
  const face=end.y>form.height-(wide?.64:thin?.263:.208);
  const varied=randomStream(Math.floor(18561+end.x*11134+end.z*6682));
  const kind=thin?'miconia':wide?'ranas':'casha';
  const tone=blend(form.shade,form.light,.07+rng()*.49);
  const colour=blend(tone,form.tip,.09+.23*rng());
  const mid=mix(start,end,.59).addScaledVector(radial(az+.93),.008);
  const mature=wide?.00174:thin?.001:.00128;
  m.sweep([[start,mature,form.bark],[mid,mature*.67,thin?0xad6934:0x865635],
    [end,.00049,thin?0xbb7040:0x95693a]],3);
  const nodes=Math.max(3,Math.round(amount*(.72+.37*rng())));
  const turn=n===1?2.4:Math.PI/n;
  for(let i=0;i<nodes;i++){
    const t=.12+.88*((i+1)/nodes);
    const p=t<.59?mix(start,mid,t/.59):mix(mid,end,(t-.59)/.41);
    const angle=az+i*turn+.29*rng();
    const length=(wide?.094:thin?.044:.025)*(.76+.42*rng())*(1-.31*t**5);
    for(let j=0;j<n;j++){
      const yaw=angle+j*tau/n;
      const rise=.79*t-.46+rng()*.57;
      const axis=radial(yaw,rise).normalize();
      const side=radial(yaw+Math.PI/2,.74*(rng()-.5)).normalize();
      const w=(wide?.247:thin?.118:.33)*length;
      const hub=offset(p,axis,length*(thin?.43:.59));
      const ridge=offset(hub,up,w*.62);
      const tip=offset(p,axis,length).addScaledVector(up,-length*(.09+.18*rng()));
      const c=blend(tone,colour,t*t*(.6+rng()*.37));
      const k=.85+.28*rng();
      if(m.high&&face){
        blade(m,kind,p,yaw,length*(thin?1.41:wide?1:1.88),rise,c,false,varied);
      }else if(!m.high&&j&&i%2&&(wide===false)){
        continue;
      }else m.fold(p,offset(hub,side,-w),ridge,offset(hub,side,w),tip,c,k);
    }
  }
}

export function lookout(base,form,kind,variant,detail){
  const m=sprig(detail,8629+variant*482+form.leaves*193);
  const rng=randomStream(73431+variant*783+form.leaves*61);
  const {stems,sprays}=base;
  const {height,leaves,bark,shade:green,light,tip}=form;
  const limbs=[],loadBearing=[];
  function attachment(p){
    for(const {a,b,at} of limbs){
      const t=a.distanceTo(p)/a.distanceTo(b);
      if(t<=1.0001&&mix(a,b,t).distanceToSquared(p)<1e-11)return at(Math.min(1,t));
    }
    return p;
  }
  for(const [i,[a,b,r,s,n]] of stems.entries()){
    const root=attachment(a);
    const end=kind==='miconia'?0x8b4a2a:0x78523a;
    if(i===5){
      const turn=radial(1.57,0,(variant-1)*.0055);
      // Only the centre 68 mm carries weight. Keep that stretch true and
      // roll the wood to either side into its own growth habit.
      const joint=mix(a,b,.255),end=mix(a,b,.742);
      loadBearing.push([mix(a,b,.09).add(turn),.00724,0x73523b],
        [joint,.00711,0x77503a],[end,.00639,0x69402d],
        [mix(a,b,.88).sub(turn),.00631,0x795034],[b,s,0x684034]);
      continue;
    }
    const bow=i<3?.063:i<=6?.092:i%2===0?.094:.126;
    const old=i<=6;
    const at=cane(m,root,b,r,s,bark,end,n,old?bow*.81:bow,old?loadBearing:null);
    limbs.push({a,b,at});
    if(i===6){
      // Keep the uppermost point vertically aligned under both feet.
      // A shared row across the forks avoids dark collars at section ends.
      const axis=[];
      for(const [k,row] of loadBearing.entries()){
        const [x,d,c]=row,prev=loadBearing[k-1],next=loadBearing[k+1];
        // Keep every landing station fixed. Round only the outer bends.
        if(prev&&next&&(x.x<.126||x.x>.237)){
          const r1=Math.min(.34,d*.83/x.distanceTo(prev[0]));
          const r2=Math.min(.34,d*.83/x.distanceTo(next[0]));
          const p=mix(x,prev[0],r1),q=mix(x,next[0],r2);
          axis.push([p,d*.99,c],[mix(x,mix(p,q,.5),.5),d*1.02,c],[q,d,c]);
        }else axis.push(row);
      }
      m.sweep(axis,m.high?16:10,7,0,0,4,up);
    }
    if(m.high&&i!==4){
      const a0=at(.37),a1=at(.42);
      const side=frame(along(a0,a1))(i*1.87);
      const d=.62*r+.38*s;
      const spur=offset(a0,side,1.72*d).addScaledVector(up,d*.8);
      m.sweep([[a0,d*.64,bark],[mix(a0,spur,.78),d*.42,0x81553b],
        [spur,d*.33,0xb49064],[offset(spur,side,.00037),d*.03,0x482517]],7,7);
    }
  }

  const twigs=randomStream(8713+variant*473+form.leaves*138);
  function fan(at,az,count){
    const narrow=leaves===2,wide=leaves===3;
    const reach=(wide?.196:narrow?.118:.085)*(.74+twigs()*.48);
    for(let j=0;j<count;j++){
      const angle=az+j*2.4+twigs()*.43;
      const start=at(.17+(.21+twigs()*.55+j)*.78/count);
      const length=reach*(.69+.39*twigs());
      const rise=(narrow?.78:.35)+twigs()*.56;
      const end=start.clone().add(radial(angle,length*rise,length*(narrow?.63:.94)));
      const head=Math.max(0,Math.min(1,.5+end.x*3.6));
      const limit=height-(wide?.062:narrow?.098+.096*head:.056);
      if(end.y>limit-.068)end.y=limit-.068+.066*Math.tanh((end.y-limit+.068)/.096);
      lateral(m,form,start,end,angle,twigs,wide?3:narrow?7:9);
    }
  }
  function spray(root,b,angle,fertile,side=false){
    const miconia=kind==='miconia';
    const at=cane(m,root,b,side?.00291:.0049,side?.00088:.00172,bark,miconia?0xaf6436:0x965033,4,.071);
    const count=side?(miconia?6:5):leaves===3?4:miconia?9:12;
    for(let i=0;i<count;i++){
      const t=(i+1)/count;
      const p=at(t);
      const yaw=angle+i*(leaves===1?2.4:Math.PI/leaves)+rng()*.31;
      for(let j=0;j<leaves;j++){
        const length=form.length*(.77+.33*rng())*(1-.21*t*t)*(side?.91:1);
        const rise=t*(fertile?.67:.92)-.39+rng()*.51;
        const tone=blend(blend(green,light,.15+.25*rng()+t*.38),tip,.51*t**6);
        blade(m,kind,p,yaw+j*tau/leaves,length,rise,tone,fertile||(!side&&t>.88));
      }
    }
    if(fertile) {
      if(kind==='ranas')rañas(m,b,angle);
      else fruit(m,kind,root,b,angle,at);
    }else if(kind==='casha'){
      const thorn=offset(b,along(root,b),side?.013:.021+.008*Math.sin(5*angle));
      m.tube(b,thorn,side?.00087:.00155,.000086,0x814433,0x3b2222,5);
    }
    if(b.y<height-.096)fan(at,angle,leaves===3?2:leaves===1?6:3);
    return at;
  }
  for(const [i,{a,b,angle,fertile}] of sprays.entries()){
    const at=spray(attachment(a),b,angle,fertile);
    if(i===2&&leaves!==3){
      // A short fruiting spur bends towards the centre of the crown
      // below the lookout, visible from the opposite side of the bush.
      const p=at(.31);
      const elbow=p.clone().add(radial(-2.75,-.037,.057));
      const last=elbow.clone().add(radial(2.93,leaves===2?.003:.016,.069));
      cane(m,p,elbow,.0023,.00186,bark,0x995231,4,.131);
      const tip=cane(m,elbow,last,.00182,.00093,0x90543a,0x94492a,4,.054);
      for(let j=0;j<4;j++){
        const a=2.09+j*(leaves===1?2.41:1.57);
        for(let k=0;k<leaves;k++)
          blade(m,kind,tip(.14+.16*j),a+k*Math.PI,form.length*.74,.09*j-.25,light,true,randomStream(65419+j*786+k*59));
      }
      fruit(m,kind,elbow,last,2.69,tip);
    }
    if(i===2||i===0){
      const point=at(i?.33:.48);
      const yaw=i===0?angle+1.41:angle+(leaves===1?1.69:1.29);
      const end=point.clone().add(radial(yaw,i?(leaves===2?.019:-.014):.029,.081));
      spray(point,end,yaw,i!==0,true);
      if(i===2){
        const x=at(.24),side=leaves===3?-1.46:-1.16;
        const q=x.clone().add(radial(side,leaves===3?.022:.026,leaves===2?.061:.106));
        spray(x,q,side,true,true);
      }
    }
  }
  for(const {at} of limbs.slice(0,3)){
    const count=leaves===3?1:leaves===2?4:3;
    for(let i=0;i<count;i++){
      const start=at((i+.5)/count);
      if(start.y<height*.36)continue;
      const a=i*2.38+2.76;
      const h=.68*(height-start.y);
      spray(start,start.clone().add(radial(a,Math.min(h,.14),leaves===3?.11:.067)),a,false,true);
    }
  }
  for(const {at} of limbs.slice(6)){
    const count=kind==='miconia'?4:kind==='casha'?4:2;
    for(let j=0;j<count;j++){
      const start=at(.21+.7*((j+.25+.66*rng())/count));
      const turn=Math.atan2(start.z,start.x)+(rng()-.5)*3.85;
      const lift=(kind==='miconia'?.154:.094)*(.64+.65*rng());
      const dist=(kind==='miconia'?.071:.137)*(.46+.74*rng());
      spray(start,start.clone().add(radial(turn,lift,dist)),turn,false,true);
    }
  }
  // A lookout grows from the upper crown. The crown is held back
  // below the toes, with a different outline around each occupied axis.
  const crest=randomStream(7845+variant*393+leaves*67);
  const narrow=leaves===2,wide=leaves===3;
  const total=wide?7:narrow?9:9;
  for(let j=0;j<total;j++){
    const yaw=2.399*j+.27*crest();
    const x=limbs[2].at(.53+.45*crest());
    const span=(wide?.297:narrow?.167:.216)*(.53+.52*crest());
    const rise=height-x.y-(wide?.136:narrow?.103:.078)-.214*crest();
    const q=x.clone().add(radial(yaw,rise,span));
    const mid=mix(x,q,.51).add(radial(yaw+.26,narrow?-.04:-.052,span*.39));
    const edge=cane(m,x,mid,.0058,.00343,bark,0x815439,4,.156);
    const above=cane(m,mid,q,.00347,.00067,bark,0x965439,4,.115);
    fan(edge,yaw,wide?3:4);
    fan(above,yaw+.9,wide?3:5);
    if(!wide&&j%3===0){
      const p=above(.68);
      const last=offset(p,radial(yaw+.61),.058);
      last.y=Math.min(height-.038,last.y+(narrow?.081:.018));
      spray(p,last,yaw,false,true);
    }
  }
  return m.finish();
}

