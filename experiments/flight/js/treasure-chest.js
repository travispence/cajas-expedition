import * as THREE from '../vendor/three.module.js';
import {ease} from './plant-cuts.js';

// The lid pivots about its rear edge. All the fixed hardware on each part
// shares one mesh, including the brass straps over the arched planks.
export function treasureChest(){
  const group=new THREE.Group();
  group.name='Buried treasure';
  const material=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  const points=[],colors=[],ink=new THREE.Color();
  function face(a,b,c,d,tone,light=1){
    points.push(...a,...b,...c,...a,...c,...d);
    ink.set(tone).multiplyScalar(light);
    for(let i=0;i<6;i++)colors.push(ink.r,ink.g,ink.b);
  }
  function block(x,y,z,w,h,d,tone,under=.39){
    const u=x-w/2,v=x+w/2,l=y-h/2,r=y+h/2,b=z-d/2,f=z+d/2;
    const a=[u,l,f],e=[v,l,f],j=[v,r,f],k=[u,r,f];
    const m=[u,l,b],n=[v,l,b],p=[v,r,b],q=[u,r,b];
    face(a,e,j,k,tone);
    face(m,n,p,q,tone,.74);
    face(m,a,k,q,tone,.83);
    face(e,n,p,j,tone,.58);
    face(k,j,p,q,tone,1.37);
    face(m,n,e,a,tone,under);
  }
  function part(){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    points.length=colors.length=0;
    const mesh=new THREE.Mesh(geometry,material);
    group.add(mesh);
    return mesh;
  }
  const brass=0xffbb35, trim=0xffe38d;
  block(0,-.202,0,.936,.366,.532,0x582515);
  for(let i=0;i<3;i++)block(0,-.315+i*.107,0,.946,.097,.55,[0x984218,0xaf501c,0xbf5922][i]);
  for(const x of [-.374,.374]){
    block(x,-.2,0,.087,.391,.573,brass);
    for(const y of [-.30,-.115])block(x,y,.293,.033,.035,.017,trim);
  }
  block(0,-.368,0,.965,.043,.575,0xd48b26);
  block(0,-.039,0,.974,.057,.582,brass);
  block(0,-.013,0,.84,.008,.43,0x51201c);
  block(0,-.114,.308,.179,.186,.045,brass);
  block(0,-.105,.335,.061,.057,.01,0x56251a);
  block(0,-.145,.335,.03,.053,.01,0x56251a);
  for(let i=0;i<11;i++)block(.306*Math.cos(i*2.4),.007+i*.004,.144*Math.sin(i*2.4),.15,.06,.13,i%2?brass:trim);
  part();

  // Lid space has its hinge at z = 0.
  block(0,.023,.288,.978,.046,.576,trim,.8);
  for(let i=0;i<3;i++)block(0,-.002,.132+i*.157,.811,.016,.152,0x9a481e,.8);
  for(const x of [-.35,.35])block(x,-.011,.288,.053,.017,.478,0xf5a638,.87);
  const arch=(x,i,r)=>[x,.048+.224*r*Math.sin(i*Math.PI/8),.288+.276*r*Math.cos(i*Math.PI/8)];
  for(let i=0;i<8;i++){
    const light=.7+.56*Math.sin((i+.6)*Math.PI/8);
    face(arch(-.47,i,1),arch(.47,i,1),arch(.47,i+1,1),arch(-.47,i+1,1),i%2 ? 0xab4218 : 0xcd6421,light);
    for(const s of [-1,1]){
      const x=.47*s;
      face(arch(x,i,1),arch(x,i+1,1),[x,.046,.288],[x,.046,.288],0x81361a);
      face(arch(x*.70,i,1.04),arch(x*.89,i,1.04),arch(x*.89,i+1,1.04),arch(x*.70,i+1,1.04),brass,light);
    }
  }
  const lid=part();
  lid.position.z=-.288;
  const rim=(i,z,r)=>[Math.cos(i*Math.PI/6)*r,Math.sin(i*Math.PI/6)*r,z];
  for(let i=0;i<12;i++){
    face(rim(i,-.014,.084),rim(i+1,-.014,.084),rim(i+1,.014,.084),rim(i,.014,.084),0xe17e11);
    for(const z of [-.014,.014]){
      face(rim(i,z,.084),rim(i+1,z,.084),rim(i+1,z,.062),rim(i,z,.062),trim);
      face(rim(i,z,.062),rim(i+1,z,.062),[0,0,z],[0,0,z],brass);
    }
  }
  const coin=part(),coins=[coin,coin.clone(),coin.clone()];
  group.add(coins[1],coins[2]);
  function open(age){
    const t=ease((age-.16)/.25);
    lid.rotation.x=-1.67*t-.12*Math.sin(t*Math.PI);
    group.rotation.x=.2+.18*t;
    coins.forEach((mesh,i)=>{
      const u=(age-.29-.057*i)/.51;
      mesh.visible=u>0 && u<1;
      if(!mesh.visible)return;
      mesh.position.set((i-1)*(.13+.37*u),.09+4*u*(1-u)*(i===1?.72:.53),.14);
      mesh.rotation.set(.21,u*8+i,.35*i);
      mesh.scale.setScalar(1-ease((u-.69)/.31));
    });
  }
  return {group,open};
}
