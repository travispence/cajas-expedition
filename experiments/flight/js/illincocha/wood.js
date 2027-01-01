import {bark as sleeve,surface} from '../llaviucu/arbor-bark.js';
import {blade,crownFan} from '../llaviucu/arbor-shoots.js';
import { offset, plantMesh, ray, turn, vec } from './plant-mesh.js';
import { insideWood, randomSequence, stops } from './site.js';

// A feeding twig is also a physical seat. The fitted ground is sampled
// from the current terrain detail in both renderers. Never hard-code Y.
export const trees=[
  {id:'tucshi',type:'gynoxys',stop:'leaves'},
  {id:'mate',type:'gynoxys',at:[2166.4,-2231.8,2.42]},
  {id:'rest',type:'quinua',at:[2152.7,-2226.5,3.74]},
  {id:'trunk',type:'quinua',stop:'bark'},
  {id:'scrub',type:'scrub',stop:'thicket'},
  {id:'quishuar',type:'quishuar',at:[2159.2,-2234.6,2.06]},
  {id:'rise',type:'scrub',at:[2189.3,-2214.7,1.27]},
  {id:'snag',type:'quinua',stop:'dusk'},
];
export function woodPlan(world) {
  const random=randomSequence(0x1dca),sight=Object.values(stops).filter(s=>!s.above);
  const plan=[];
  const byType={quinua:'Polylepis',gynoxys:'Gynoxys',scrub:'Scrub',quishuar:'Quishuar'};
  for(const t of trees){
    const s=stops[t.stop];
    const [x,z,h]=s?[...s.look,s.height]:t.at;
    const y=world.sampleHeight(x,z)+h;
    // Trees are solved from the tip back down to a root on this slope.
    const rootX=x-(t.type==='scrub'?.38:.83),rootZ=z+(t.type==='scrub'?.23:.61);
    const rootY=world.sampleHeight(rootX,rootZ);
    const origin=vec(x,y,z);
    const local=(dx,dy,dz)=>offset(origin,dx,dy,dz);
    const seats=[];
    const seat=(dx,dy,dz,side=1,feature='twig')=>{
      const p=local(dx,dy,dz);
      const slot={...p,id:'illincocha/'+t.id+'/'+seats.length,kind:'tree',treeName:byType[t.type],
        parent:'illincocha/'+t.id,feature,rootX,rootZ,heading:side*Math.PI/2,
        height:p.y-rootY,bark:feature==='bark',taken:null};
      if(feature!=='bark' && feature!=='lookout'){
        slot.bearingArm=true;
        slot.twig={x,z};
      }
      if(feature==='leaf')slot.leaf=local(dx+.026*side,dy+.107,dz);
      seats.push(slot);
    };
    if(t.id==='snag'){
      // A broad open limb above the canopy. Allow room to turn the
      // head and spread both wings without touching the growing tips.
      seat(0,-.19,0,1,'lookout');seat(-1.4,-.49,.22,-1,'lookout');
      seats[0].heading=.34;seats[1].heading=-.52;
    }else if(t.type==='gynoxys'){
      seat(0,0,0,1,'leaf');
      seat(.43,.17,.12,-1,'leaf');
      seat(-.66,.43,-.025,1,'flower');
    }else if(t.id==='trunk'){
      seat(0,0,0,1,'bark');seat(0,.29,0,1,'bark');seat(0,-.24,0,1,'bark');
      seat(-.79,.59,.12,-1);
    }else {
      seat(0,0,0);seat(.43,.22,.17,-1);
    }
    plan.push({...t,x,y,z,rootX,rootZ,rootY,origin,seats});
  }
  // Preserve small clearings on the bank. Represent the 2011 stand's
  // measured 326 plants and mean height, not a census of today's trees.
  const plants=[];
  const gap=(x,z)=>sight.some(s=>{
    const a=s.look[0]-s.x,b=s.look[1]-s.z;
    const u=Math.max(0,Math.min(1,((x-s.x)*a+(z-s.z)*b)/(a*a+b*b)));
    return (s.x+a*u-x)**2+(s.z+b*u-z)**2<2.35**2;
  });
  for(let i=0;i<12000 && plants.length<352;i++){
    const x=2036+random()*205,z=-2238+random()*123;
    if(!insideWood(x,z) || gap(x,z) || world.sampleWater(x,z) || world.onTrail?.(x,z))continue;
    if(plan.some(t=>(x-t.x)**2+(z-t.z)**2<2.45**2))continue;
    const y=world.sampleHeight(x,z);
    if(y-world.sampleBase(x,z)>.26)continue;
    if(plants.some(p=>(x-p.x)**2+(z-p.z)**2<2.08**2))continue;
    // Favour the brighter scrub edge, with gaps between cohorts.
    if(insideWood(x,z-14) && random()>.48+.24*Math.sin(x*.25)*Math.cos(z*.21))continue;
    const normal=random()+random()+random()+random()-2;
    const h=Math.max(1.45,Math.min(6.3,3.9+2.25*normal));
    plants.push({x,y,z,h,angle:turn*random(),type:plants.length<324?'gynoxys':'quishuar'});
  }
  // Scale the stand as a whole. The published mean comes from a small
  // sample and does not give the heights of individual trees.
  const shrubs=plants.filter(p=>p.type==='gynoxys');
  const scale=3.9*shrubs.length/shrubs.reduce((sum,p)=>sum+p.h,0);
  for(const p of shrubs)p.h*=scale;
  return {plan,plants};
}

const colors={
  gynoxys:[0x586d39,0x466438,0x79924c,0x728047,0xa7b18a],
  quishuar:[0x48684e,0x67804a,0x6f915c,0x63845f,0xbcc4ad],
  quinua:[0x284629,0x385d35,0x647a3c,0x566e34,0x7d944d],
  scrub:[0x505b27,0x637038,0x8b8e39,0x778b35,0x9fab5d],
};
const wood={quinua:0x864124,gynoxys:0x64503a,quishuar:0x67543a,scrub:0x695436};

// Design the stand prototype before tessellation. Camera distance and
// the number of sides around a twig must not roll the next branch.
function profile(type,seed){
  const roll=randomSequence(seed);
  const angle=turn*roll()+seed*.47;
  const wide=type==='quishuar';
  const knee=ray(vec(0,.16,0),angle,.084,0);
  const fork=ray(knee,angle+.84,.144,.27+.29*roll());
  const arms=[];
  for(let j=0;j<7;j++){
    const b=angle+j*2.4+roll()*.61;
    const light=.47+.53*Math.cos(b-angle);
    const reach=(j<2?.26:.66)+.46*roll()+.29*light;
    const top=j===0?3.28:1.74+1.18*roll()+.22*light;
    const tip=ray(fork,b,reach*(wide?1.17:1),top-fork.y);
    const joint=ray(fork,b+.54,reach*.41,.54+roll()*.41);
    const shoulder=joint.clone().lerp(tip,.52);
    const c=b+1.36+.36*roll();
    const spur=ray(shoulder,c,.34+.39*roll(),.26+.33*roll());
    const elbow=shoulder.clone().lerp(spur,.43);
    elbow.y-=.09;
    const width=(.75+.18*roll())*(wide?.93:1);
    const base=j<2?fork:j%3===0?knee.clone().lerp(fork,.24+.41*roll()):
      fork.clone().lerp(arms[j%2].joint,.28+.47*roll());
    arms.push({base,joint,shoulder,tip,elbow,spur,b,c,width});
  }
  return {knee,fork,arms,angle};
}

export function canopy(type,seed,near,software=false){
  const m=plantMesh(randomSequence(303+seed));
  const {knee,fork,arms,angle}=profile(type,seed);
  const c=colors[type],bark=wood[type],root=vec(0,-.29,0);
  const tint=type==='gynoxys'?0xe2edbb:0xc9e2cb;
  sleeve(m,[root,knee,fork],[.119,.082,.073],bark,near?7:3,angle,.091);
  for(const {base,joint,shoulder,tip,elbow,spur,b,c:a,width} of arms){
    if(near){
      m.branch([base,joint,shoulder,tip],[.042,.021,.014,.005],bark,4);
      m.branch([shoulder,elbow,spur],[.012,.008,.003],bark,3);
    }else if(base===fork)m.branch([base,joint,tip],[.041,.03,.008],bark,3);
    else m.twig(base,tip,.038,bark,3);
    if(software){
      for(const [p,t,w] of [[tip,b,width],[shoulder,b+.92,width*.83],[spur,a,width*.68]]){
        const top=m.vertex(ray(p,t,w*.14,.42),c[2]),base=m.vertex(ray(p,t,-w*.17,-.29),c[0],.57);
        for(let j=0;j<5;j++){
          const k=m.vertex(ray(p,t+j*turn/5,w*(.72+.15*Math.sin(b+j)),.19*Math.cos(j*1.83)),c[j%3]);
          const next=base+1+(j+1)%5;
          m.face(k,top,next);m.face(k,next,base);
        }
      }
      continue;
    }
    m.crown(tip,width,.66,b,tint);
    m.crown(shoulder,width*.84,.56,b+.79,tint);
    if(near){
      crownFan(m,{tip:spur,elbow,t:a,span:width*.79,rise:.57},tint,3.9,true);
      const lower=joint.clone().lerp(shoulder,.73);
      const shoots=ray(lower,b-.83,.43,.34);
      m.twig(lower,shoots,.009,bark,3);
      crownFan(m,{tip:shoots,elbow:lower,t:b,span:.57,rise:.43},tint,3.9,true);
      for(let k=0;k<4;k++)m.blade(spur,ray(spur,a+k*2.4,.113,.032+.06*Math.sin(k+b)),.025,c[k],.017);
    }
  }
  return m.geometry();
}

// ETAPA plate 38. A yellow tucshi head carries two flower types. The
// strap-shaped rays and a packed centre are resolved on the feeding tips.
function head(m,p,a,small){
  const hub=ray(p,a,.0014,.0041);
  m.bud(p,.0047,.0043,0x808447,5);
  m.bud(hub,.0051,.0031,0xd48a1e,5);
  for(let k=0;k<8;k++){
    const angle=a+k*turn/8;
    const q=ray(hub,angle,.012+.002*Math.sin(k*1.67),.004*Math.cos(k+a));
    if(small)m.blade(hub,q,.0027,0xffcf35,.001);
    else {
      const middle=hub.clone().lerp(q,.64);
      middle.y+=.0021;
      const c=0xffcb33;
      const b=m.vertex(hub,c,.74,-3);
      m.vertex(ray(middle,angle+1.57,.0019,0),c,1.05,-3);
      m.vertex(ray(middle,angle-1.57,.0019,0),c,.92,-3);
      m.vertex(ray(q,angle+1.57,.0016,0),c,1.16,-3);
      m.vertex(ray(q,angle,.00042,-.00045),c,1.19,-3);
      m.vertex(ray(q,angle-1.57,.0016,0),c,1.07,-3);
      m.face(b,b+1,b+2);m.face(b+1,b+3,b+4);
      m.face(b+1,b+4,b+2);m.face(b+2,b+4,b+5);
    }
  }
  if(!small)for(let k=0;k<18;k++){
    const f=Math.sqrt(k/18),b=k*2.4;
    const bud=ray(hub,b,.0043*f,.0031-.0013*f);
    m.bud(bud,.00081,.0013,k%2?0xffb625:0xf3d743,3);
  }
}

// Quishuar bears small four-lobed flowers in compact clusters. Keep cream
// at the newest mouths and a deeper orange below.
function globe(m,p,a,small){
  if(small){m.bud(p,.0089,.0093,0xe5972b);return;}
  m.bud(p,.0069,.0061,0xb96c23);
  for(let k=0;k<14;k++){
    const t=a+k*2.4,f=k/14;
    const q=ray(p,t,.0087*Math.cos(f*1.28),.012*f-.0031);
    const base=p.clone().lerp(q,.53);
    const color=f>.79?0xffce5f:f<.46?0xcb7925:0xf6a627;
    m.twig(base,q,.0018,color,3);
    for(let j=0;j<4;j++)m.blade(q,ray(q,j*1.57+a,.0023,.0012),.00091,color,.0006);
  }
}

function flowers(m,p,rng,orange,small) {
  const count=small?4:orange?5:6;
  for(let j=0;j<count;j++){
    const a=j*2.4;
    const center=ray(p,a,.014+.019*rng(),.029+.021*rng());
    const bend=ray(p,a+.34,.012,.024);
    if(small)m.twig(p,center,.0016,0x949553,3);
    else m.branch([p,bend,center],[.0014,.0011,.00087],0x949553,3);
    if(orange)globe(m,center,a,small);
    else head(m,center,a,small);
  }
}

// The pale felt catches the eye from below. A rolled margin and skinnier
// tip keep the feeding sprays from reading as a flat white arrowhead.
function feltLeaf(m,start,tip,width,color,back,rng){
  const lateral=vec(tip.z-start.z,0,start.x-tip.x).normalize();
  const normal=tip.clone().sub(start).cross(lateral).normalize();
  const shade=.78+.26*rng(),curl=.08+.18*rng();
  for(const face of [1,-1]){
    const hue=face===1?color:back;
    const first=m.vertex(start,hue,shade*.66);
    for(let k=1;k<8;k++){
      const f=k/8,bow=Math.sin(f*Math.PI);
      const w=width*bow**.77*(1.16-.36*f);
      const p=start.clone().lerp(tip,f).addScaledVector(normal,.009*bow+face*.00022);
      for(let side=-1;side<=1;side++){
        const q=p.clone().addScaledVector(lateral,w*side);
        q.addScaledVector(normal,w*side*(f*.49-curl-.21*side));
        const light=shade*(.73+.18*f+.12*Math.sin(4.9*f+side));
        const v=m.vertex(q,side===0&&face<0?0xc5c994:hue,light);
        if(side>-1){
          if(k===1)m.face(first,v-1,v);
          else m.quad(v-4,v-1,v,v-3);
        }
      }
    }
    const end=m.vertex(tip,hue,shade);
    m.face(end-3,end,end-2);
    m.face(end-2,end,end-1);
  }
}

// Opposite leaves, grey undersides and yellow heads for tucshi. The
// quishuar sprays have narrower leaves and rounded orange flower clusters.
function spray(m,p,rng,type,scale,detail=false,near=false) {
  const c=colors[type],orange=type==='quishuar',tiny=type==='scrub'||type==='quinua';
  const count=detail?4:3;
  const a=rng()*turn,stem=ray(p,a,.095*scale,.13*scale);
  m.twig(p,stem,.0047*scale,wood[type]);
  for(let j=0;j<count;j++){
    const t=p.clone().lerp(stem,.18+.8*j/count);
    const angle=a+1.57*j;
    for(const side of [0,Math.PI]){
      const dir=angle+side;
      const l=Math.min(orange?.15:.10,(.069+.029*rng())*scale*(orange?1.38:tiny?.56:1));
      const w=l*(orange?.155:tiny?.217:.194);
      const rise=(rng()-.35)*l;
      const q=ray(t,dir,l,rise);
      if(detail){
        const petiole=ray(t,dir,l*.109,.003);
        m.twig(t,petiole,.0014,0x8e874e,3);
        if(!tiny&&j!==2)feltLeaf(m,petiole,q,w,c[j%4],c[4],rng);
        else m.leaf(petiole,q,w,c[j%4],c[4],.009*scale,j===2&&!tiny);
      }else blade(m,t,dir,rise/l,l,w,c[j%4],.86+.16*Math.sin(dir),.125,.19*Math.cos(a+j),near&&!tiny?4:3);
      if(type==='quinua')for(const f of [-1,1])m.blade(t,ray(t,dir+f*.71,l*.74,.009),w*.66,c[2],.005);
    }
  }
  if(!tiny && (detail||rng()<.27))flowers(m,stem,rng,orange,!detail);
}

// Thin quinua sheets lift from the face with a ragged, rolled edge. Keep
// the western quarter clear where a conebill grips x = .036 m.
function paper(m,path,rows,rng,software) {
  const n=rows[0].length-1;
  for(let i=0;i<(software?30:87);i++){
    const center=(.36+.76*rng())*n;
    const base=.029+rng()*2.34;
    const height=.087+.39*rng()**2;
    const width=.27+.49*rng();
    const lift=.0019+.0072*rng();
    const bias=.6*rng()-.3;
    const color=[0x975032,0xa8613e,0x854126,0xc07949,0x633424][i%5];
    const count=software?3:8;
    for(let k=0;k<=count;k++){
      const f=k/count;
      const u=center+bias*Math.sin(f*3.28);
      for(let side=-1;side<=1;side++){
        const twist=Math.sin(i+1.7*k+side*2.1);
        const bend=f*f;
        const level=base+height*(f*(.93+.043*twist)-.094*f**8);
        const column=u+width*side*(.61+.29*Math.sin(f*3.1)-.14*bend+.16*twist);
        const out=.00088+.00052*(i%4)+lift*bend*(1+.24*side+.11*twist);
        const v=m.vertex(surface(rows,path,column,level,out),color,
          (.67+.094*side+.22*twist+.73*f)*(k===count?1.36:1));
        if(k&&side>-1)m.quad(v-4,v-3,v,v-1);
      }
    }
  }
  for(let i=0;i<21;i++){
    const col=n*(.36+.72*rng()),level=.08+rng()*2.78;
    for(let j=0;j<(software?1:8);j++){
      const x=col+.46*Math.cos(j*2.4)*rng(),y=level+.064*Math.sin(j*2.4)*rng();
      const width=.068+.23*rng();
      const color=[0x918f63,0x879065,0xb0ad89,0x6e7a48][j%4];
      const center=m.vertex(surface(rows,path,x,y,.0022),color,.86);
      for(let k=0;k<6;k++){
        const t=turn*k/6;
        const p=surface(rows,path,x+width*Math.sin(t),y+width*.089*Math.cos(t),.00066);
        const edge=m.vertex(p,color,.76+.44*rng());
        m.face(center,edge,center+1+(k+1)%6);
      }
    }
  }
}

export function focalTree(t,software=false){
  const rng=randomSequence(1000+Math.round(t.x)),m=plantMesh(rng);
  const type=t.type,bark=wood[type],c=colors[type],quinua=type==='quinua',low=type==='scrub';
  const root=vec(t.rootX-t.x,t.rootY-t.y-.18,t.rootZ-t.z);
  const knee=root.clone().multiplyScalar(.76);knee.x-=low?.1:.23;knee.z+=.05;
  const crotch=root.clone().multiplyScalar(.43);crotch.x-=.28;crotch.z+=.07;
  const r=quinua?.17:low?.029:.081;
  const phase=t.x*.7;
  sleeve(m,[root,knee,crotch],[r*1.25,r,r*.69],bark,software?6:11,phase,.088);
  if(!software)for(let j=0;j<5;j++){
    const b=phase+j*2.4;
    const toe=ray(root,b,r*(1.91+.39*Math.sin(b)),.198);
    const heel=root.clone().lerp(knee,.58);
    sleeve(m,[heel,toe,ray(toe,b+.61,r*2.92,-.26)],[r*.65,r*.48,r*.18],bark,5,b);
  }
  const roll=randomSequence(1007+Math.round(t.x));
  const n=software?5:9;
  const arms=[];
  for(let j=0;j<n;j++){
    const a=j*2.4+roll()*.71;
    const q=ray(crotch,a,.36+roll()*.61,.88+roll()*1.07);
    if(quinua)q.y+=.45;
    if(low)q.multiplyScalar(.48);
    if(q.z<.64&&q.x>-.83&&q.x<.78)q.z+=1.06;
    const base=j<2?crotch:j%3===0?knee.clone().lerp(crotch,.45+roll()*.38):
      crotch.clone().lerp(arms[j%2],.18+.46*roll());
    const mid=base.clone().lerp(q,.45+.13*roll());
    mid.x-=.09+.12*roll();
    mid.z+=.09+.11*roll();
    arms.push(mid);
    const shoulder=mid.clone().lerp(q,.58);
    shoulder.x+=.11*Math.cos(a);
    shoulder.y-=.079;
    sleeve(m,[base,mid,shoulder,q],[r*.46,r*.33,r*.15,.006],bark,software?3:6,a);
    if(!software){
      const tint=quinua?0xc4e3b3:0xe6efc2;
      crownFan(m,{tip:q,elbow:shoulder,t:a,span:low?.42:.72,rise:low?.34:.56},tint,1.95,true);
      if(mid.z>.33)m.crown(mid,low?.37:.56,low?.26:.42,a+.69,tint);
    }
    for(let k=0;k<(software?4:10);k++){
      const b=a+k*2.4;
      const from=k%3===0?shoulder:q;
      const p=ray(from,b,.14+rng()*(low?.19:.33),rng()*.39-.17);
      if(p.z<.38&&p.x>-.58&&p.x<.66)p.z=.42+.14*Math.cos(b);
      const axis=ray(p,b,.138,.18);
      m.twig(from,p,.008,bark,3);
      m.twig(p,axis,.0034,bark,3);
      for(let side=0;side<4;side++){
        const dir=b+side*1.57;
        const l=(.061+rng()*.039)*(quinua?.54:1);
        const start=p.clone().lerp(axis,side%2?.94:.46);
        blade(m,start,dir,.36-.51*rng(),l,l*.21,c[(side+j)%4],.93,.14,.21*Math.sin(dir),2);
      }
      if(!software&&k%3===0)spray(m,p,rng,type,1.1);
    }
  }
  if(t.id==='trunk'){
    // A flat west-facing surface for the conebill's feet, tail and bill.
    const face=.036,x=face+.106,base=vec(x,-.47,0),end=vec(x,.70,0);
    m.branch([crotch,offset(base,-.16,-.16,.19),base],[.134,.116,.105],bark,10);
    const shaft=[base,vec(x,-.08,0),vec(x,.31,0),end];
    const rows=sleeve(m,shaft,[.106,.106,.106,.106],bark,20,phase,0,.134);
    m.branch([end,offset(end,.22,.18,.19),offset(end,.37,.62,.29)],[.1,.069,.028],bark,8);
    paper(m,shaft,rows,rng,software);
  }
  for(const s of t.seats){
    if(s.bark)continue;
    const seat=vec(s.x-t.x,s.y-t.y,s.z-t.z);
    const side=Math.sign(s.heading);
    if(s.feature==='lookout'){
      const axis=offset(seat,0,-.042,0),joint=offset(axis,-.39*side,-.23,.23);
      const tip=offset(axis,.32*side,.023,.047);
      const knots=[crotch,offset(joint,-.13*side,-.42,.06),joint,
        offset(axis,-.31*side,-.14,.094),offset(axis,-.267*side,-.055,.033),
        offset(axis,-.16*side,-.016,.002),offset(axis,-.095*side,-.003,-.006),
        axis,offset(axis,.086*side,.003,.007),offset(axis,.173*side,-.012,.03),
        offset(tip,-.06*side,-.029,.012),tip];
      const radii=[.104,.088,.079,.072,.069,.049,.047,.042,.039,.033,.037,.023];
      m.branch(knots,radii,bark,11);
      const snag=offset(tip,.087*side,.106,.045);
      m.branch([tip,offset(tip,.029*side,.069,.019),snag],[.024,.017,.011],bark,6);
      m.bud(snag,.012,.019,0xcc905e);
      m.twig(knots[9],offset(tip,.032,.016,-.136),.014,0x562d21);
      // Fine islands of pale lichen along the shaded underside of the limb.
      for(let i=3;i<knots.length-1;i++)for(let j=0;j<(software?2:8);j++){
        const f=rng(),p=knots[i].clone().lerp(knots[i+1],f);
        const a=-.22+1.19*rng(),radius=(1-f)*radii[i]+f*radii[i+1];
        p.z-=radius*Math.cos(a);p.y-=radius*Math.sin(a);
        const r=.003+rng()*.008;
        m.bud(p,r,r*.62,[0xb5ab7b,0x574630,0x7b835b,0xa7875b][j%4]);
      }
      for(let j=0;j<8;j++){
        const p=ray(joint,j*2.4,.15+rng()*.16,rng()*.22-.23);
        m.twig(joint,p,.013,bark);
        spray(m,p,rng,type,1.37,!software);
      }
      continue;
    }
    const axis=offset(seat,0,-.008,0),joint=offset(axis,-.17*side,-.062,.157);
    const tip=offset(axis,.116*side,-.018,.034);
    const bend=crotch.clone().lerp(joint,.51);
    bend.y-=.071;
    bend.z+=.067*side;
    const shoulder=offset(joint,-.052*side,-.043,.041);
    const cross=offset(axis,-.081*side,-.007,.031);
    sleeve(m,[crotch,bend,shoulder,joint,cross,offset(axis,-.053*side,0,0),axis,offset(axis,.046*side,0,0),tip],
      [.031,.022,.016,.014,.01,.008,.008,.007,.004],bark,software?5:9,phase+s.heading);
    if(low)for(let j=0;j<21;j++){
      const bud=j%2?joint.clone().lerp(shoulder,rng()):shoulder.clone().lerp(bend,rng());
      m.bud(bud,.012,.009,0x778346,4);
    }
    if(s.leaf) {
      // The bill reaches the lower surface near the midvein. Maintain a
      // clear view of the body and leave the bird room to spring upwards.
      const target=s.leaf.clone().sub(t.origin);
      const start=offset(target,side*.047,.007,.009),end=offset(target,-side*.048,-.009,-.009);
      const elbow=offset(start,side*.037,-.049,.039);
      m.branch([tip,elbow,start],[.004,.003,.0018],bark);
      m.leaf(start,end,.024,0x638239,0xabb594,.001,true);
      m.leaf(start,offset(start,.066*side,.034,.035),.022,0x668135,0xa3b286,.008,true);
      const leafAxil=offset(elbow,.027*side,.012,.071);
      m.twig(elbow,leafAxil,.003,bark,3);
      spray(m,leafAxil,rng,type,.88,!software);
    }else{
      spray(m,tip,rng,type,.96,!software);
      if(s.feature==='flower')flowers(m,offset(tip,0,.01,0),rng,false,false);
    }
    spray(m,joint,rng,type,1.16,!software);
    if(!software)for(let j=0;j<9;j++){
      const p=ray(joint,j*2.4,.19+rng()*.17,rng()*.32-.19);
      // Grow the leaf clusters behind the open side of the branch.
      p.z=Math.max(seat.z+.32,p.z+.24);
      m.twig(joint,p,.006,bark);
      spray(m,p,rng,type,1.06,false,true);
    }
  }
  return m.geometry();
}
