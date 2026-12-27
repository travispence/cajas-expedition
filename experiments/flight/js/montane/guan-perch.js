// The feeding fork and the landing fork are extensions of two existing
// Arrayanes on opposite sides of the path. All local distances are metres.
import * as T from '../../vendor/three.module.js';
import {arrayanLeaf,footShadows,timber} from './trees.js';
import {plantMesh,randomStream,radial,v,golden} from './mesh.js';

const curve=points=>new T.CatmullRomCurve3(points);
export const gripRadius=.062;
const berries=[v(-.094,.208,-.413),v(-.126,.226,-.406),v(-.111,.191,-.423)];

function fruitCluster(seat,mesh,roll,leaf,compact){
  const fruit=[],stalk=v(-.191,.247,-.451);
  const tip=v(-.128,.237,-.432);
  const limb=curve([v(-.455,.064,-.63),v(-.368,.173,-.531),stalk,tip]);
  for(let i=0;i<12;i++){
    mesh.stem(limb.getPoint(i/12),limb.getPoint((i+1)/12),.007-i*.00045,.0066-i*.00045,0x95603a,5);
    if(i<8 && i%2===0){
      leaf(limb.getPoint(i/12),1.35+golden*i);
      leaf(limb.getPoint(i/12),3.97+golden*i);
    }
  }
  // Each stem has a different angle. A plucked berry leaves the spur bare.
  for(const [i,center] of berries.entries()){
    mesh.stem(tip,center,.0018,.001,0x89533d,4);
    const berry=new T.Mesh(new T.SphereGeometry(.0115,compact?6:16,compact?4:12),
      new T.MeshStandardMaterial({color:[0x9c3444,0x642637,0x94313b][i],roughness:.35}));
    berry.name='Ripe fruit '+(i+1);
    berry.position.copy(center);berry.scale.y=1.12;
    seat.add(berry);fruit.push(berry);
  }
  for(let i=0;i<7;i++){
    const p=stalk.clone().add(radial(i*golden,.018+.022*roll(),-.017-.026*roll()));
    mesh.stem(stalk,p,.0015,.001,0x865837,4);
    const r=.007+.003*roll(),tint=[0x592134,0x8c2840,0x825637][i%3];
    for(let j=0;j<=6;j++){
      const a=Math.PI*j/6;
      for(let k=0;k<=9;k++){
        const q=p.clone().add(radial(k*Math.PI*2/9,r*Math.sin(a),r*1.14*Math.cos(a)));
        const index=mesh.point(q,tint,.85+.32*Math.cos(a));
        if(k&&j)mesh.quad(index-11,index-10,index,index-1);
      }
    }
  }
  return fruit;
}

// Sprigs follow the bark triangles, including the fork's bends. Leave the
// top of the limb clear where the guan has to put its feet.
function moss(mesh,bark,seed){
  const roll=randomStream(seed),{position,normal}=bark.attributes;
  const sample=(index,attr)=>v().fromBufferAttribute(attr,bark.index.getX(index));
  const green=[0x82904b,0xa2a452,0x909448,0x73823f];
  for(let i=0;i<bark.index.count;i+=3){
    const p=sample(i,position),n=sample(i,normal);
    if(Math.abs(p.x)>.44 || p.y>.025 || n.y<-.12)continue;
    if(Math.abs(p.z)<.36 && Math.abs(p.x)<.047)continue;
    const patch=.42+.24*Math.sin(39*p.z+7*p.x)+.17*Math.sin(p.z*65+33*p.y);
    if(roll()>patch)continue;
    p.lerp(sample(i+1,position),roll()).lerp(sample(i+2,position),roll());
    const h=.009+.013*roll();
    for(let j=0;j<9;j++){
      const a=j*golden,r=.012*roll(),w=.0014+roll()*.0027;
      const mid=p.clone().add(radial(a,r,(roll()-.2)*.012));
      const root=mid.clone().addScaledVector(n,-.008);
      const tip=mid.clone().addScaledVector(n,h*(roll()*.78+.24));
      tip.y+=.004*roll();tip.z-=.008*roll();
      const colour=green[j%4],u=radial(a,w,.001);
      const k=mesh.point(root,0x4c5127);
      mesh.point(mid.clone().sub(u),colour,.79);
      mesh.point(tip,colour,1.3);
      mesh.point(mid.clone().add(u),colour,.91);
      mesh.quad(k,k+1,k+2,k+3);
    }
    if(Math.abs(p.x)<.056 || roll()>.083)continue;
    const count=4+Math.floor(10*roll());
    let stem=p.clone();
    for(let j=0;j<count;j++){
      const end=stem.clone().add(radial(golden*j,.005,-.009-.006*roll()));
      mesh.stem(stem,end,.0014,.0011,0x7c854c,3);
      for(const a of [0,Math.PI])mesh.leaf(stem,a+.31*j,.013+roll()*.014,-.014,.0035,
        roll()<.42?0x989454:0x768043,.79+.42*roll());
      stem=end;
    }
  }
}

function fork(host,anchor,root,heading,landing,wood,compact){
  const group=new T.Group(),hinge=new T.Group(),seat=new T.Group();
  group.name=landing?'Llaviucu · Guan shelter':'Llaviucu · Guan fruiting fork';
  group.position.copy(anchor);
  group.rotation.y=-heading;
  seat.position.copy(root).negate();
  group.add(hinge);hinge.add(seat);
  const r=gripRadius,sign=landing?-1:1;
  const point=(x,y,z)=>v(x,y,sign*z);
  const axis=curve([root,root.clone().lerp(point(-.47,-.15,.52),.54).add(v(.12,.113,-.08)),
    point(-.56,-.192,.49),point(-.17,-.126,.629),point(-.031,-r-.007,.548),
    point(.012,-r+.005,.392),point(0,-r,.263),point(0,-r,.096),point(0,-r,-.08),
    point(0,-r,-.26),point(-.021,-r+.012,-.414),point(-.195,-.044,-.554),point(-.455,.064,-.63)]);
  const fork=curve([axis.getPoint(.19),point(-.79,-.044,.812),point(-.566,.074,.954),point(-.344,.201,1.059)]);
  const spur=curve([axis.getPoint(.86),point(-.088,-.112,-.56),point(-.063,-.046,-.736),point(-.202,.041,-.943)]);
  const overhang=curve([axis.getPoint(.24),point(.049,-.147,.788),point(.18,-.061,.834),point(.253,.012,.744)]);
  const tips=[axis,fork,spur,overhang];
  // Timber uses the same bark frequency and tree-height units as forestTree.
  const scale=host.h,roll=randomStream(landing?5987:1331);
  const axes=tips.map((path,i)=>({
    curve:curve(path.points.map(p=>p.clone().divideScalar(scale))),
    radius:[.124,.046,.022,.016][i]/scale,tip:(i?.003:.013)/scale,
    order:i?2:1,perchRadius:i?null:r/scale,
  }));
  const bark=timber(axes,roll,!compact);
  bark.scale(scale,scale,scale);
  // Denser bark grain on the two limbs that fill the field camera.
  const uv=bark.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,2*uv.getX(i),1.86*uv.getY(i));
  const branch=new T.Mesh(bark,wood);
  branch.name='Load-bearing fork';
  seat.add(branch);
  const mesh=plantMesh();
  const leaf=(p,a)=>compact?mesh.leaf(p,a,.092,.024,.022,0x52723a,.94):arrayanLeaf(mesh,p,a,roll,roll()<.2);
  for(const path of tips){
    if(!landing && path===axis)continue;
    for(let i=0;i<9;i++){
      const base=path.getPoint(1-.039*i);
      const angle=i*golden+roll()*.35;
      leaf(base,angle);leaf(base,angle+Math.PI);
    }
  }
  const fruit=landing?[]:fruitCluster(seat,mesh,roll,leaf,compact);
  if(!compact)moss(mesh,bark,landing?417:743);
  const foliage=new T.Mesh(mesh.finish('Guan perch · leaf sprays'),new T.MeshStandardMaterial({
    side:T.DoubleSide,vertexColors:true,roughness:.81,emissive:0x161906}));
  seat.add(foliage);
  seat.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true;});
  function bend(amount){
    // Pivot at living wood, never at the free end beneath the animal.
    hinge.rotation.z=-amount/seat.position.x;
    group.updateMatrixWorld(true);
  }
  bend(0);
  const at=(distance=0)=>seat.localToWorld(v(0,0,-distance));
  return {group,seat,branch,heading,at,bend,fruit,feet:footShadows(wood),
    get tilt(){return hinge.rotation.z;},x:host.x,z:host.z,rest:at()};
}

export function guanPerches(feeding,shelter,compact){
  const a=feeding.trunkAt(.555),b=shelter.trunkAt(.46);
  const heading=Math.atan2(b.x-a.x,a.z-b.z);
  const forks=[fork(feeding,a,v(-2.12,-.43,.23),heading,false,feeding.wood,compact),
    fork(shelter,b,v(-2.12,-.32,-1.96),heading,true,shelter.wood,compact)];
  function reset(){
    for(const f of forks){
      f.bend(0);
      for(const target of f.feet)target.set(0,0,0);
      for(const berry of f.fruit)berry.visible=true;
    }
  }
  return {forks,heading,reset,inRange:eye=>forks.some(f=>f.rest.distanceToSquared(eye)<(compact?13:44)**2)};
}
