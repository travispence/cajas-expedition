import * as T from '../vendor/three.module.js';
import {clamp} from './motion.js';

// One brass wind rose at the nearest discovery. The pole is fixed to the
// bank. Farther out its compass lifts above it like a kite for the condor.
const brass = '#e2a044', gold = '#ffdb83', jade = '#157977', light = '#82e7c8';
const shadow = '#61371d', ink = '#153435', paper = '#fff3c6';
function panel() {
  const positions = [], colors = [], tint = new T.Color();
  function triangle(color, a, b, c) {
    positions.push(...a, ...b, ...c);
    tint.set(color);
    for (let i=0; i<3; i++) tint.toArray(colors,colors.length);
  }
  function mesh() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    return new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}));
  }
  return {triangle,mesh};
}

const radial = (a,r,z) => [Math.sin(a)*r,Math.cos(a)*r,z];
function compass() {
  const {mesh,triangle} = panel();
  const step = Math.PI / 32;
  for (let i=0; i<64; i++) {
    const a=i*step, b=a+step;
    for (const [lo,hi,z,color] of [[.452,.51,0,shadow],[.46,.505,.01,brass],[.47,.495,.015,ink],[.13,.16,.044,gold]]) {
      const p=radial(a,lo,z),q=radial(b,hi,z);
      triangle(color,p,radial(a,hi,z),q);
      triangle(color,p,q,radial(b,lo,z));
    }
    if (i%2===0) triangle(i%4===0?paper:gold,radial(a-.018,.49,.02),radial(a+.018,.49,.02),radial(a,i%4===0?.41:.45,.02));
  }
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/4, tip=radial(a,i%2?.39:.63,.027);
    const left=radial(a-.7,.163,.03),right=radial(a+.7,.163,.03),centre=radial(a,.12,.115);
    triangle(i%2?light:paper,left,tip,centre);
    triangle(i%2?jade:brass,centre,tip,right);
    triangle(ink,left,centre,right);
    const a1=radial(a,.14,.13),b1=radial(a+Math.PI/4,.14,.13);
    triangle(i%2?brass:gold,a1,b1,[0,0,.16]);
    triangle(i<3?light:jade,radial(a,.096,.17),radial(a+Math.PI/4,.096,.17),[0,0,.24]);
  }
  return mesh();
}

function makePost() {
  const {triangle,mesh}=panel();
  for (let j=0;j<8;j++) {
    const a=j*Math.PI/4,b=a+Math.PI/4;
    for (const [lo,hi,r,color] of [[-.32,1.85,.048,j%3?shadow:'#94583a'],[.52,.62,.065,brass],
      [1.29,1.38,.054,gold],[1.44,1.65,.06,jade],[1.68,1.74,.065,gold],[1.82,1.91,.066,brass]]) {
      const pt=(t,y)=>[Math.cos(t)*r,y,Math.sin(t)*r];
      triangle(color,pt(a,lo),pt(b,lo),pt(a,hi));
      triangle(color,pt(b,lo),pt(b,hi),pt(a,hi));
    }
  }
  return mesh();
}

function silks() {
  const {triangle,mesh}=panel();
  const bands=[gold,'#c75332',light];
  const steps=14, zero=[0,0,0];
  for(const color of bands) for(let j=0;j<steps;j++) {
    triangle(color,zero,zero,zero);
    triangle(j%3===0?paper:color,zero,zero,zero);
  }
  const ribbon=mesh(), attr=ribbon.geometry.attributes.position;
  ribbon.frustumCulled=false;
  attr.setUsage(T.DynamicDrawUsage);
  function flutter(t) {
    let index=0;
    for (let i=0;i<3;i++) {
      const vertex=(j,side)=>{
        const s=j/steps, u=6*s-3.8*t+i;
        const x=s*(.25+.11*i+.24*Math.sin(t*1.3))+.063*Math.sin(u);
        const y=-.23-s*(.99+.25*Math.cos(i*3))+.065*Math.cos(u)*s;
        attr.setXYZ(index++,x+side*.04*(1-s*.75),y+side*.018*Math.sin(u),-.035+.08*s*Math.sin(u*.68));
      };
      for (let j=0;j<steps;j++){
        vertex(j,-1);vertex(j+1,1);vertex(j+1,-1);
        vertex(j,-1);vertex(j,1);vertex(j+1,1);
      }
    }
    attr.needsUpdate=true;
  }
  return {ribbon,flutter};
}

export function createWindRose(scene,world,camera,reduced) {
  const group=new T.Group(), kite=new T.Group(), wheel=compass(), post=makePost();
  const cloth=silks(), pos=new T.Vector3();
  group.name='Cajas atlas wind rose';
  group.visible=false;
  group.add(post,kite);kite.add(wheel,cloth.ribbon);
  scene.add(group);
  let active=null, radius=0, raised=0;
  function frame(site,t,found) {
    group.visible=!!site;
    if(!site){active=null;return;}
    if(active!==site){
      active=site;
      group.position.set(site.x,world.sampleHeight(site.x,site.z),site.z);
    }
    const eye=camera.position, ground=group.position.y;
    const d=group.position.distanceTo(eye);
    const scale=clamp(d*.046,1,36);
    const rise=clamp((d-22)/110,0,1);
    raised=ground+1.89+rise*(scale*1.45+Math.max(0,eye.y-ground)*.12);
    const tick=reduced ? 0 : t;
    kite.position.y=raised-ground+.034*Math.sin(tick*2);
    kite.scale.setScalar(scale);
    kite.quaternion.copy(camera.quaternion);
    wheel.rotation.z=tick*(found?.09:.36)+.09*Math.sin(tick*1.7);
    cloth.flutter(tick);
    post.visible=d<120;
    radius=scale*.65;
  }
  function hit(x,y) {
    if(!active || !group.visible)return false;
    camera.updateMatrixWorld();
    pos.set(active.x,raised,active.z);
    const d=pos.distanceTo(camera.position);
    pos.project(camera);
    if(Math.abs(pos.z)>1)return false;
    const px=(pos.x+1)*innerWidth/2,py=(1-pos.y)*innerHeight/2;
    if(Math.hypot(px-x,py-y)>Math.max(22,innerHeight*radius/(2*d*Math.tan(camera.fov*Math.PI/360))))return false;
    for(let i=1;i<16;i++){
      const s=i/16, eye=camera.position;
      if(world.sampleHeight(eye.x+(active.x-eye.x)*s,eye.z+(active.z-eye.z)*s)>eye.y+(raised-eye.y)*s+.1)return false;
    }
    return true;
  }
  return {frame,hit};
}
