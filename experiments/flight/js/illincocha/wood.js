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

// Uneven fans of leaves silhouette the patch against the cliff. The
// shorter and taller plants share prototypes, culled in small batches.
export function canopy(type,seed,near,software=false){
  const rng=randomSequence(seed),m=plantMesh(rng),h=3.9;
  const c=colors[type],bark=wood[type];
  const start=vec(0,-.35,0),fork=vec(.17,.46,-.21);
  m.twig(start,fork,.093,bark);
  const n=near?10:6;
  for(let j=0;j<n;j++){
    const angle=2.4*j+rng()*.38;
    const end=ray(start,angle,(j<2?.25:.76)+rng()*.74,h-.12-rng()*(j<2?.4:1.69));
    const joint=ray(fork,angle,.36,.78);
    if(near)m.branch([fork,joint,end],[.042,.024,.007],bark,4);
    else m.twig(fork,end,.035,bark,3);
    if(!software){
      const tint=type==='gynoxys'?0xefffb9:0xc5fff3;
      m.crown(end,.85+rng()*.37,.59+rng()*.34,angle,tint);
      const clump=joint.clone().lerp(end,.54);
      m.crown(clump,.84,.67,angle+.36,tint);
      if(near)for(let k=0;k<3;k++){
        const tip=ray(clump,k*2.4+angle,.47+rng()*.52,.26+.46*rng());
        m.twig(clump,tip,.015,bark,3);
        m.crown(tip,.46,.39,k*1.23,tint);
        for(let i=0;i<4;i++)m.blade(tip,ray(tip,i*1.6,.29,.18-.24*rng()),.062,c[i],.045);
      }
      continue;
    }
    for(let k=0;k<3;k++){
      const a=k*2.4,w=.36+rng()*.25;
      const centre=ray(end,a,w*.63,.21*rng());
      const l=ray(centre,a-1.77,w*.68,.07),r=ray(centre,a+1.77,w*.68,-.06);
      const tip=ray(centre,a,w,.11+(.5-rng())*.36);
      const a0=m.vertex(offset(end,0,-.26,0),c[0],.65),a1=m.vertex(l,c[1]),a2=m.vertex(tip,c[k%4]),
        a3=m.vertex(r,c[2],.76),a4=m.vertex(offset(centre,0,.29,0),c[2],1.04);
      m.quad(a0,a1,a4,a3);m.quad(a1,a2,a3,a4);

    }
  }
  return m.geometry();
}

function flowers(m,p,rng,orange,small) {
  const count=orange?5:6;
  for(let j=0;j<count;j++){
    const a=j*2.4;
    const centre=ray(p,a,.012+.017*rng(),.031+.018*rng());
    m.twig(p,centre,.0016,0x949553,3);
    if(orange) {
      m.bud(centre,.012,.014,0xd87a21);
      if(!small)for(let k=0;k<10;k++)m.bud(ray(centre,k*2.4,.009,.019*rng()-.007),.004,.004,0xf9a836,4);
    } else {
      m.bud(centre,.006,.004,0xd98c11);
      for(let k=0;k<8;k++)m.blade(centre,ray(centre,k*turn/8,.013,.004*rng()),.0027,0xffcf35,.001);
    }
  }
}

// Opposite leaves, grey undersides and yellow heads for tucshi. The
// quishuar sprays have narrower leaves and rounded orange flower clusters.
function spray(m,p,rng,type,scale,detail=false) {
  const c=colors[type],orange=type==='quishuar',tiny=type==='scrub'||type==='quinua';
  const count=detail?5:3;
  const a=rng()*turn,stem=ray(p,a,.095*scale,.13*scale);
  m.twig(p,stem,.0047*scale,wood[type]);
  for(let j=0;j<count;j++){
    const t=p.clone().lerp(stem,.18+.8*j/count);
    const angle=a+1.57*j;
    for(const side of [0,Math.PI]){
      const dir=angle+side;
      const l=(.075+.026*rng())*scale*(orange?1.34:tiny?.64:1);
      const w=l*(orange?.134:tiny?.217:.265);
      const q=ray(t,dir,l,(rng()-.35)*l);
      if(detail)m.leaf(t,q,w,c[j%4],c[4],.009*scale,j===3&&!tiny);
      else m.blade(t,q,w,c[j%4],.01*scale);
      if(type==='quinua')for(const f of [-1,1])m.blade(t,ray(t,dir+f*.71,l*.74,.009),w*.66,c[2],.005);
    }
  }
  if(!tiny && (detail||rng()<.27))flowers(m,stem,rng,orange,!detail);
}

function paper(m,start,end,r,rng) {
  // Curl strips of paper bark away from the red limb. Keep the west face
  // clear for the conebill. The front of the trunk is at negative z.
  for(let j=0;j<138;j++){
    const a=3.53+rng()*(turn-.85),h=.019+rng()**2*.139,w=.056+rng()*.36;
    const p=start.clone().lerp(end,rng()*.89);
    const hue=[0xc68344,0xae522c,0x6a3321,0xde9950,0x884029,0x4e261c][j%6];
    const bow=rng()*.17-.085,length=.27+.67*rng(),curl=.003+rng()*.013;
    let left,right;
    for(let i=0;i<5;i++){
      const f=i*.25,rad=r+f*f*curl+.0004,sweep=a+bow*f*f;
      const height=h*(f-.28*f**6);
      const x=m.vertex(ray(p,sweep+.2*w*f,rad,height),hue,.44+.87*f);
      const y=m.vertex(ray(p,sweep+w*(1-.32*f*f),rad+.0002,height*length+h*.11),hue,.74+.4*f);
      if(i)m.quad(left,right,y,x);
      left=x;right=y;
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
  m.branch([root,knee,crotch],[r*1.25,r,r*.69],bark,7);
  const n=software?5:11;
  for(let j=0;j<n;j++){
    const a=j*2.4+rng()*.34;
    const q=ray(crotch,a,.36+rng()*.56,1.05+rng()*.89);
    q.y+=quinua?.45:0;
    if(low)q.multiplyScalar(.48);
    if(q.z<.29 && q.x>-.73 && q.x<.78)q.z+=.94;
    const mid=crotch.clone().lerp(q,.57);
    mid.x-=.14;mid.z+=.24;
    m.branch([crotch,mid,q],[r*.48,r*.32,.009],bark,5);
    if(!software){
      m.crown(q,low?.39:.66,low?.31:.48,a,quinua?0xbce5ae:0xf6ffce);
      if(q.z>.33)m.crown(mid,low?.42:.59,low?.29:.48,a+.69,0xe4ffcd);
    }
    for(let k=0;k<(software?4:12);k++){
      const b=2.4*k;
      const p=ray(q,b,.15+rng()*(low?.19:.33),rng()*.44-.21);
      const axis=ray(p,b,.12,.21);
      m.twig(q,p,.009,bark,3);
      for(let i=0;i<5;i++)m.blade(p,ray(axis,i*1.26,.11*rng()+.05,.18*rng()-.13),
        .024+rng()*.02,c[(i+j)%4],.03);
      if(!software && k%3===0)spray(m,p,rng,type,1.41);
    }
  }
  if(t.id==='trunk'){
    // A flat west-facing surface for the conebill's feet, tail and bill.
    const face=.036,x=face+.106,base=vec(x,-.47,0),end=vec(x,.70,0);
    m.branch([crotch,offset(base,-.16,-.16,.19),base],[.134,.116,.105],bark,10);
    m.branch([base,vec(x,-.14,0),vec(x,.43,0),end],[.106,.106,.106,.106],bark,16);
    m.branch([end,offset(end,.22,.18,.19),offset(end,.37,.62,.29)],[.1,.069,.028],bark,8);
    paper(m,base,end,.106,rng);
    // Broken lichen colonies follow the curvature on the damp side.
    for(let i=0;i<21;i++){
      const a=3.72+rng()*4.95,h=rng()*1.1;
      for(let j=0;j<(software?2:9);j++){
        const p=ray(base,a+.24*rng(),.106+rng()*.002,h+.039*rng());
        const size=.002+rng()*.008;
        m.bud(p,size,size*.74,[0x85885a,0x616731,0xb6b88e,0x5b5729][j%4],5);
      }
    }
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
    m.branch([crotch,joint,offset(axis,-.053*side,0,0),axis,offset(axis,.046*side,0,0),tip],
      [.027,.014,.008,.008,.007,.004],bark,7);
    if(low)for(let j=0;j<21;j++)m.bud(joint.clone().lerp(crotch,rng()),.031,.024,0x778346,4);
    if(s.leaf) {
      // The bill reaches the lower surface near the midvein. Maintain a
      // clear view of the body and leave the bird room to spring upwards.
      const target=s.leaf.clone().sub(t.origin);
      const start=offset(target,side*.047,.007,.009),end=offset(target,-side*.048,-.009,-.009);
      const elbow=offset(start,side*.037,-.049,.039);
      m.branch([tip,elbow,start],[.004,.003,.0018],bark);
      m.leaf(start,end,.024,0x638239,0xabb594,.001,true);
      m.leaf(start,offset(start,.066*side,.034,.035),.022,0x668135,0xa3b286,.008,true);
      spray(m,elbow,rng,type,.88,!software);
    }else{
      spray(m,tip,rng,type,.96,!software);
      if(s.feature==='flower')flowers(m,offset(tip,0,.01,0),rng,false,false);
    }
    spray(m,offset(joint,0,0,.018),rng,type,1.16,!software);
    if(!software)for(let j=0;j<9;j++){
      const p=ray(joint,j*2.4,.23+rng()*.17,rng()*.28-.16);
      // Grow the leaf clusters behind the open side of the branch.
      p.z=Math.max(seat.z+.27,p.z+.21);
      m.twig(joint,p,.006,bark);
      spray(m,p,rng,type,1.06);
    }
  }
  return m.geometry();
}
