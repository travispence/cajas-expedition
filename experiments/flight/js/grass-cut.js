import * as THREE from '../vendor/three.module.js';
import { ease, halfArc, reach, stroke } from './plant-cuts.js';
import { handleGrip } from './rock-effects.js';
import { createShovel } from './shovel.js';

// Tools run along +Y from the wrapped grip up to the steel head.
function handTool(kind) {
  // A single mesh keeps even the wrapped grip cheap in the Canvas preview.
  const positions=[], colors=[], indices=[];
  const tint=new THREE.Color();
  function vertex(point,color,value=1) {
    positions.push(point.x,point.y,point.z);
    tint.set(color).multiplyScalar(value);
    colors.push(tint.r,tint.g,tint.b);
  }
  function quad(i,stride) {
    indices.push(i,i+1,i+stride,i+1,i+stride+1,i+stride);
  }
  const v=new THREE.Vector3();
  const grip=[
    [kind==='hammer'?-.106:-.19,.031,'#593e2c'],
    [kind==='hammer'?-.089:-.16,.036,kind==='hammer'?'#d29747':'#986444'],[.035,.033,'#794c32'],
    [.047,.038,'#e2be70'],[.06,.037,'#326661'],[.18,.036,'#134644'],
    [.195,.037,'#d29747'],[.21,.032,'#aa6c40'],[.278,.032,'#74452c'],
    [.285,.039,'#a2632a'],[.35,.038,'#e9b663'],[.366,.037,'#ffe5a2'],
  ];
  if(kind!=='sickle')grip.push([.61,.036,'#985633'],[.63,.046,'#deb466'],[.69,.045,'#8a4b21'],[.85,.038,'#6a3924']);
  for(let i=0;i<10;i++) {
    const a=i*Math.PI/5;
    const light=.38+.81*Math.max(0,Math.sin(a-.32));
    for(const [j,[y,r,color]] of grip.entries()) {
      vertex(v.set(r*Math.cos(a),y,r*Math.sin(a)),color,light);
      if(j) {
        const current=i*grip.length+j, next=((i+1)%10)*grip.length+j;
        indices.push(current-1,next-1,current,current,next-1,next);
      }
    }
  }

  if(kind==='hammer'){
    // Forged, chamfered steel with two brass retaining bands. +X is
    // the leading face, kept tangent to the head's path during the blow.
    const rings=[
      [-.275,.095,'#718999'],[-.258,.116,'#d6edf7'],[-.20,.116,'#829dae'],
      [-.18,.103,'#2a4050'],[-.144,.106,'#3e596b'],[-.125,.123,'#edab4e'],
      [-.104,.123,'#ffdc87'],[-.098,.115,'#375268'],[.098,.115,'#375268'],
      [.104,.123,'#edab4e'],[.125,.123,'#ffdc87'],[.144,.106,'#263f50'],
      [.18,.103,'#253849'],[.20,.116,'#839dab'],[.258,.116,'#bfd9e3'],[.275,.095,'#f7fbef'],
    ];
    const base=positions.length/3;
    for(const [i,[x,r,ink]] of rings.entries()){
      for(let j=0;j<=8;j++){
        const a=Math.PI*(j+.5)/4;
        vertex(v.set(x,.75+r*Math.cos(a),r*Math.sin(a)),ink,.69+.60*Math.cos(a-.43));
        if(i && j)quad(base+9*(i-1)+j-1,9);
      }
    }
    for(const start of [base,base+9*(rings.length-1)])
      for(let j=1;j<7;j++)indices.push(start,start+j,start+j+1);
  }else if(kind==='axe'){
    // Faceted cheeks taper to a bowed cutting edge. Each station is a
    // four-sided section of the head, from the squared poll to the bit.
    const stations=[
      [.13,.66,.81,.05,'#455965'],[.10,.65,.82,.054,'#899fa7'],
      [.04,.655,.817,.057,'#495e6a'],[-.055,.65,.81,.055,'#263d4d'],
      [-.14,.62,.825,.039,'#7994a1'],[-.23,.545,.86,.026,'#9ebfc5'],
      [-.248,.536,.866,.023,'#455762'],[-.25,.535,.867,.022,'#faedc7'],
      [-.29,.52,.878,.002,'#fffdeb'],
    ];
    const base=positions.length/3;
    for(const [i,[x,bottom,top,r,ink]] of stations.entries()){
      vertex(v.set(x,bottom,-r),ink,.62);vertex(v.set(x,top,-r),ink,1.1);
      vertex(v.set(x,top,r),ink,1.32);vertex(v.set(x,bottom,r),ink,.81);
      if(i){
        const at=base+(i-1)*4;
        for(let j=0;j<3;j++)quad(at+j,4);
        indices.push(at,at+3,at+7,at,at+7,at+4);
      }
    }
    for(const i of [base,base+(stations.length-1)*4])indices.push(i,i+1,i+2,i,i+2,i+3);
  }else{
    // Sample the bevel and spine together so the polished edge meets the tip.
    const V=THREE.Vector3;
    const edge=new THREE.CubicBezierCurve3(new V(-.03,.366,0),new V(-.02,.56,0),new V(-.065,.73,0),new V(-.44,.795,0));
    const spine=new THREE.CubicBezierCurve3(new V(.03,.366,0),new V(.128,.666,0),new V(.02,.873,0),new V(-.44,.795,0));
    const base=positions.length/3;
    for(let i=0;i<=24;i++) {
      const t=i/24, inner=edge.getPoint(t), outer=spine.getPoint(t);
      const sheen=.6+.4*Math.sin(3*t)+.68*Math.exp(-((t-.62)**2)/.004);
      vertex(inner,'#fff8cf');
      vertex(v.lerpVectors(inner,outer,.25),'#f4e8bd',sheen);
      vertex(v.lerpVectors(inner,outer,.27),'#799095',sheen);
      vertex(v.lerpVectors(inner,outer,.9),'#a6c0c4',sheen);
      vertex(outer,'#40585d',sheen);
      if(i)for(let j=0;j<4;j++)quad(base+(i-1)*5+j,5);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  return new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));
}

// Both renderers draw the player group. Keep the physical blade, the trailing
// edge and the flying stems here so they also disappear in the viewfinder.
export function createToolSwing(parent) {
  const effect=new THREE.Group(), sickle=handTool('sickle'), axe=handTool('axe'), hammer=handTool('hammer');
  effect.name='Field tools';
  parent.add(effect);
  effect.add(sickle,axe,hammer);
  const grip=handleGrip(hammer,effect);
  const shovel=createShovel(effect);
  const segments=24, maxBlades=72;
  function triangles(count,color) {
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*9),3).setUsage(THREE.DynamicDrawUsage));
    const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,toneMapped:false}));
    mesh.frustumCulled=false;
    effect.add(mesh);
    return mesh;
  }
  const ribbon=triangles(segments*2,'#fff2b5');
  ribbon.material.transparent=true;
  ribbon.material.depthWrite=false;
  const scraps=triangles(maxBlades,'white');
  const colors=new THREE.BufferAttribute(new Float32Array(maxBlades*9),3);
  scraps.geometry.setAttribute('color',colors);
  scraps.material.vertexColors=true;
  const palettes={
    grass:['#c2c852','#efd785','#92ab47','#ffe398','#829b43'],
    bush:['#72b73c','#abd544','#478558','#f4a338','#5e9e32'],
    reed:['#b5c66f','#e8d49a','#7f9636','#f7e49b','#91b65a'],
    tree:['#ffc47d','#d78142','#ffe0a0','#ac562c','#ffeabb'],
  };
  const ink=new THREE.Color();
  const hand=new THREE.Vector3();
  const fragments=[];
  let age=Infinity, origin, trunk, rock, soil, recovery;
  function cancel() {
    effect.visible=false;
    grip(false);
    shovel.hide();
    age=Infinity;
    fragments.length=0;
  }
  cancel();

  function start(pose,hits,reduced) {
    cancel();
    age=0;
    origin=pose;
    trunk=hits[0]?.kind==='tree' ? hits[0] : null;
    rock=hits[0]?.kind==='rock' ? hits[0] : null;
    soil=hits[0]?.kind==='soil' ? hits[0] : null;
    recovery=soil ? 1 : rock ? .66 : trunk ? .56 : .43;
    sickle.visible=axe.visible=hammer.visible=ribbon.visible=scraps.visible=false;
    if (reduced) return;
    effect.visible=true;
    if (!hits.length || rock || soil) return;
    const count=trunk ? (trunk.felled?36:15) : Math.min(maxBlades,hits.length*5+6);
    const kick=trunk ? 1 : 0, sin=Math.sin(pose.heading), cos=Math.cos(pose.heading);
    for (let i=0;i<count;i++) {
      const root=hits[Math.floor(i*hits.length/count)];
      const palette=palettes[root.kind];
      ink.set(palette[i%palette.length]);
      const side=trunk ? Math.random()*4-2 : Math.random()*1.8-1.55;
      fragments.push({
        delay:root.delay,r:ink.r,g:ink.g,b:ink.b,
        x:root.x+(Math.random()-.5)*.27,y:root.y+(trunk ? .75 : .23)+Math.random()*.27,z:root.z+(Math.random()-.5)*.27,
        vx:side*cos-kick*sin,vz:side*sin+kick*cos,vy:2.1+Math.random()*3,
        spin:Math.random()*19-9,angle:Math.random()*6.28,size:(trunk ? .65 : 1)*(.075+Math.random()*.15),
        width:root.kind==='bush' ? .48 : root.kind==='tree' ? .29 : root.kind==='reed' ? .09 : .18,
      });
    }
  }
  function fly(age) {
    const attr=scraps.geometry.attributes.position;
    let n=0;
    for(const f of fragments) {
      const t=age-f.delay;
      if (t<0)continue;
      const y=f.y+t*(f.vy-5.6*t);
      if(y<f.y-.24)continue;
      const x=f.x+f.vx*t,z=f.z+f.vz*t;
      const a=f.angle+f.spin*t, size=f.size*(1-ease((t-.42)/.39));
      const dx=Math.cos(a)*size, dy=Math.sin(a)*size;
      colors.setXYZ(n,f.r*.53,f.g*.53,f.b*.53);
      colors.setXYZ(n+1,f.r,f.g,f.b);
      colors.setXYZ(n+2,f.r,f.g,f.b);
      attr.setXYZ(n++,x-dx*.48,y-dy*.48,z);
      attr.setXYZ(n++,x-dy*f.width,y+dx*f.width,z+size*.17);
      attr.setXYZ(n++,x+dx*.64,y+dy*.64,z+size*.47);
    }
    attr.needsUpdate=true;
    colors.needsUpdate=true;
    scraps.geometry.setDrawRange(0,n);
    scraps.visible=n>0;
  }
  function trail(t) {
    const attr=ribbon.geometry.attributes.position;
    const tip=ease(t/stroke), tail=ease((t-.15)/.26);
    ribbon.material.opacity=.84*(1-ease((t-.21)/.2));
    let n=0;
    function point(i,outer) {
      const u=i/segments, angle=origin.heading+halfArc*(1-2*(tail+(tip-tail)*u));
      const r=reach*.83-(outer?0:.22*Math.sin(Math.PI*u));
      attr.setXYZ(n++,origin.x+Math.sin(angle)*r,origin.y+.49+.17*u,origin.z-Math.cos(angle)*r);
    }
    for(let i=0;i<segments;i++) {
      point(i,false);point(i,true);point(i+1,true);
      point(i,false);point(i+1,true);point(i+1,false);
    }
    attr.needsUpdate=true;
  }
  const head=new THREE.Vector3(), shaft=new THREE.Vector3(), side=new THREE.Vector3();
  const axes=new THREE.Matrix4(), aim=new THREE.Vector3(), inverse=new THREE.Quaternion();
  const raised=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.35,-.64,.43,'YXZ'));
  const strikeRotation=new THREE.Quaternion();
  function hammerStroke(t,camera,hiker,first){
    hammer.visible=t<.61;
    if(!hammer.visible){grip(false);return;}
    const lift=ease(t/.1), swing=ease((t-.09)/.15), rebound=ease((t-.24)/.1);
    const arc=(swing-.23*rebound)*(1-ease((t-.34)/.26));
    const weight=ease(t/.075)*(1-ease((t-.41)/.2));
    aim.set(rock.x,rock.y,rock.z);
    if(first){
      aim.sub(camera.position).applyQuaternion(inverse.copy(camera.quaternion).invert());
      const depth=Math.max(.45,-aim.z);
      aim.set(THREE.MathUtils.clamp(aim.x/depth,-.32,.32),THREE.MathUtils.clamp(aim.y/depth,-.37,.17),-1);
      // Align the striking face with the actual point of impact as seen by
      // the camera. Leave the wrist down and to the right of the head.
      shaft.set(-.47,.46,-.68).normalize();
      head.set(-.15,-1,-.64);
      head.addScaledVector(shaft,-head.dot(shaft)).normalize();
      axes.makeBasis(head,shaft,side.crossVectors(head,shaft));
      strikeRotation.setFromRotationMatrix(axes);
      hand.copy(aim).multiplyScalar(1.44).addScaledVector(shaft,-.75).addScaledVector(head,-.275);
      hammer.position.set(.63,-.64+.22*lift,-.93).lerp(hand,arc);
      hammer.position.y-=.67*(1-weight);
      hammer.position.applyQuaternion(camera.quaternion).add(camera.position);
      hammer.quaternion.slerpQuaternions(raised,strikeRotation,arc).premultiply(camera.quaternion);
      hammer.scale.setScalar(weight);
      grip(true,camera);
      return;
    }
    grip(false);
    hiker.cutPose(weight,arc,hand,'hammer');
    hammer.position.copy(hand);
    aim.sub(hand);
    const down=Math.atan2(Math.hypot(aim.x,aim.z),aim.y)-.33;
    const angle=.55-.46*lift+arc*(down-.09);
    const size=THREE.MathUtils.clamp(aim.length()/.8,1.1,1.65);
    head.set(0,-Math.sin(angle),-Math.cos(angle));
    shaft.set(0,Math.cos(angle),-Math.sin(angle));
    axes.makeBasis(head,shaft,side.crossVectors(head,shaft));
    hammer.quaternion.setFromAxisAngle(side.set(0,1,0),Math.atan2(-aim.x,-aim.z));
    hammer.quaternion.multiply(inverse.setFromRotationMatrix(axes));
    hammer.scale.setScalar(weight*size);
  }
  function frame(dt,camera,hiker,first) {
    if(age===Infinity)return;
    age+=dt;
    const t=age;
    if(t>1.1 || (!effect.visible && t>=recovery)) {cancel();return;}
    if(!effect.visible)return;
    if(soil){shovel.frame(t,soil,origin,camera,hiker,first);return;}
    if(rock){hammerStroke(t,camera,hiker,first);return;}
    if(trunk){
      const strike=ease((t-.055)/.16);
      const weight=ease(t/.08)*(1-ease((t-.29)/.22));
      const pull=1-ease((t-.24)/.24);
      const arc=strike*pull;
      axe.visible=t<.51;
      ribbon.visible=false;
      if(first){
        axe.position.set(.58-.42*arc,-.53-.17*arc-.46*(1-weight),-.82-.26*arc).applyQuaternion(camera.quaternion).add(camera.position);
        axe.rotation.set(-.25-.50*arc,-.32,-.31+1.06*arc,'YXZ');
        axe.quaternion.premultiply(camera.quaternion);
      }else{
        hiker.cutPose(weight,arc,hand,'axe');
        axe.position.copy(hand);
        const facing=Math.atan2(trunk.x-origin.x,origin.z-trunk.z);
        axe.rotation.set(-.72-1.08*arc,-facing-1.12+1.28*arc,.13,'YXZ');
      }
      axe.scale.setScalar(weight*(first ? .91 : 1.4));
      fly(t);
      return;
    }
    const tool=sickle;
    const swing=ease(t/stroke), weight=ease(t/.08)*(1-ease((t-.28)/.16));
    tool.visible=t<.44;
    if(tool.visible && first) {
      // Keep the grip below the bottom edge as the hook crosses the view.
      tool.position.set(.72-.68*swing,-.72-.5*(1-weight),-.89).applyQuaternion(camera.quaternion).add(camera.position);
      tool.rotation.set(-.58,.14,-1.16+2.28*swing,'YXZ');
      tool.quaternion.premultiply(camera.quaternion);
    } else if(tool.visible) {
      hiker.cutPose(weight,swing,hand);
      tool.position.copy(hand);
      tool.rotation.set(-2.08,-origin.heading-1.1+2.25*swing,0,'YXZ');
    }
    tool.scale.setScalar(weight*(first?1:1.54));
    ribbon.visible=t<.41;
    if(ribbon.visible)trail(t);
    fly(t);
  }
  return {start,cancel,frame,
    get ready(){return age===Infinity || age>=recovery;},
    get disturbing(){return soil ? age<.92 : age<.36 && (!!rock || fragments.length>0);},
    get digLean(){return soil && effect.visible ? ease(age/.31)*(1-ease((age-.66)/.43)) : 0;},
  };
}
