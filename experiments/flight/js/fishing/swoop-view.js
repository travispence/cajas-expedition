import * as T from '../../vendor/three.module.js';
import { clamp } from '../motion.js';
import { arc, CLIMB, LOW_END, LOW_START, RECOVER, RELEASE, REVEAL, targetInfo } from './swoop.js';

const tau=Math.PI*2;
const paint=colour=>new T.MeshBasicMaterial({color:colour,side:T.DoubleSide,toneMapped:false});
function mesh(parent,geometry,material,x=0,y=0,z=0) {
  const part=new T.Mesh(geometry,material);
  part.position.set(x,y,z);
  parent.add(part);
  return part;
}

// Local +X is the nose. The fish can move between a ripple and the feet
// without swapping a 3D animal for a screen-space icon.
function troutModel(kind) {
  const fish=new T.Group(), brown=kind==='brown';
  const spine=[[-.33,.045],[-.19,.094],[.04,.137],[.24,.121],[.37,.073],[.45,.024]];
  const bands=brown?['#65441c','#b37a24','#efb145','#ffe3a0','#fff2d4']:
    ['#405c4c','#7dada2','#f37d88','#dee0c5','#fff9e4'];
  const vertices=[],colours=[],triangles=[];
  const count=16;
  for(const [i,[x,radius]] of spine.entries()){
    for(let j=0;j<count;j++){
      const a=j*tau/count;
      vertices.push(x,Math.cos(a)*radius,Math.sin(a)*radius*.57);
      const v=Math.min(j,count-j)/2;
      const colour=new T.Color(bands[Math.floor(v)]).lerp(new T.Color(bands[Math.ceil(v)]),v%1);
      colours.push(colour.r,colour.g,colour.b);
      if(!i)continue;
      const b=count*i+j,c=count*i+(j+1)%count;
      triangles.push(b-count,b,c,c,c-count,b-count);
    }
  }
  const body=new T.BufferGeometry();
  body.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  body.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  body.setIndex(triangles);
  mesh(fish,body,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}));
  const fin=paint(brown?'#ad501e':'#625648');
  const flap=(parent,points)=>{
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
    mesh(parent,geo,fin);
  };
  const tail=new T.Group();tail.position.x=-.29;fish.add(tail);
  for(const sign of [-1,1]){
    flap(tail,[[0,.055*sign,0],[-.295,.145*sign,0],[-.21,0,0]]);
    flap(tail,[[0,.055*sign,0],[-.21,0,0],[0,-.04*sign,0]]);
    flap(fish,[[.24,-.039,.054*sign],[.13,-.06,.055*sign],[.05,-.16,.155*sign]]);
  }
  flap(fish,[[-.10,.099,0],[.08,.24,0],[.145,.108,0]]);
  flap(fish,[[-.22,-.07,0],[-.20,-.16,0],[-.06,-.095,0]]);
  const sphere=new T.SphereGeometry(1,8,5),dark=paint('#192524'),light=paint('#fff7c0'),red=paint('#b8371e');
  for(const sign of [-1,1]){
    mesh(fish,sphere,light,.34,.02,.044*sign).scale.set(.031,.031,.014);
    mesh(fish,sphere,dark,.348,.02,.053*sign).scale.set(.021,.022,.009);
    for(let n=0;n<13;n++){
      const x=.227-n*.034;
      const r=(.13-Math.abs(x-.04)*.11);
      const a=.32+(n*1.33%1)*1.38;
      mesh(fish,sphere,brown&&n%3===1?red:dark,x,r*Math.cos(a),r*.57*Math.sin(a)*sign).scale.setScalar(.014);
    }
  }
  fish.userData.tail=tail;
  return fish;
}

export function createSwoopView({camera,condor,hiker,canvas,reduced,world}) {
  const root=new T.Group();
  root.name='Condor fishing';
  // The software renderer draws the same player subtree as WebGL.
  condor.group.parent.add(root);
  root.visible=false;
  const models={rainbow:troutModel('rainbow'),brown:troutModel('brown')};
  root.add(...Object.values(models));
  const rings=new T.Group();root.add(rings);
  const glint=paint('#fffce4'), outer=paint('#255550'), target=paint('#ffda72');
  for(const [a,b,material] of [[.93,.95,outer],[.95,1,target],[1,1.02,outer],[.79,.81,glint]]){
    const circle=mesh(rings,new T.RingGeometry(a,b,72),material);
    circle.rotation.x=-Math.PI/2;
  }
  const droplets=new T.Group(),drop=new T.OctahedronGeometry(1);
  for(let i=0;i<38;i++)mesh(droplets,drop,glint);
  root.add(droplets);
  const half=[[0,.45],[.12,.19],[.77,.3],[1.24,.27],[1.74,.13],
    [1.51,.076],[1.72,-.02],[1.47,-.043],[1.63,-.18],[1.18,-.09],
    [.84,-.15],[.17,-.18],[.095,-.38],[.26,-.78],[0,-.85]];
  const shape=new T.Shape([...half,...half.slice(1,-1).reverse().map(([x,y])=>[-x,y])]
    .map(([x,y])=>new T.Vector2(x,y)));
  const shadow=mesh(root,new T.ShapeGeometry(shape),
    new T.MeshBasicMaterial({color:'#0d373a',transparent:true,opacity:.3,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;
  const c=canvas.getContext('2d'),at=new T.Vector3();
  const worldAt=(x,y,z)=>at.set(x,y,z).applyMatrix4(root.matrixWorld);
  const foot=new T.Vector3();
  let width=0,height=0,release=null,last=null,metresPerPixel=0;
  function start(course) {
    root.position.set(course.x,world.sampleWaterLevel(course.x,course.z),course.z);
    root.rotation.y=-course.heading;
    release=last=null;
    resume();
  }
  function resume() {
    root.visible=true;
    root.updateMatrixWorld(true);
    hiker.group.visible=false;
    condor.group.visible=true;
    width=0;
  }
  function stop(){
    root.visible=false;
    condor.group.visible=false;
    // The bank and this view have independent pixel scales.
    c.clearRect(0,0,width,height);
  }

  function splash(x,z,age) {
    droplets.visible=!reduced && age>=0 && age<.58;
    if(!droplets.visible)return;
    droplets.position.set(x,0,z);
    droplets.children.forEach((p,i)=>{
      const t=age/.58,a=i*2.4,d=t*(.47+Math.sin(7*i)**2*1.42);
      p.position.set(d*Math.sin(a),(.75+.38*Math.cos(i*4))*4*t*(1-t),d*Math.cos(a));
      p.scale.set(.043,.099,.043).multiplyScalar(1-.86*t);
    });
  }
  function birdAndCamera(s,dt,dip,carryAge) {
    const {age,height,drop,reach,climbing}=dip;
    const steering=s.lateral/s.course.rate;
    const bank=-steering*(.46-.4*drop);
    const pitch=age<0||age>RECOVER?0:climbing?.2*Math.sin((age-LOW_END)*Math.PI/CLIMB):
      age<LOW_START?-.34*Math.sin(age*Math.PI/LOW_START):0;
    const bird=condor.group;
    bird.position.copy(worldAt(s.lane,height,-s.distance));
    bird.rotation.set(pitch,-s.course.heading-steering*.17,bank,'YXZ');
    const grip=clamp(1-(carryAge-RELEASE)/.4,0,1);
    condor.update(dt,s.time,{phase:'swoop',phaseProgress:drop,reach:Math.max(grip,reach),
      bank,pitch,cruising:true,flap:climbing && drop<.65,reducedMotion:reduced});
    shadow.position.set(s.lane,.074,-s.distance);
    shadow.scale.set(Math.cos(bank),1,1).multiplyScalar(.8+.2*drop);
    shadow.material.opacity=.08+.2*drop;

    // As the bird climbs out, drift alongside for a view of the catch.
    const show=carryAge<REVEAL?Math.sin(carryAge*Math.PI/REVEAL)**2:0;
    const turn=reduced?0:show;
    const back=Math.max(5.6,4.45/camera.aspect)*(1-.35*turn);
    const up=back*(.50-(reduced?.24:.39)*show);
    const swing=.89*turn;
    camera.position.copy(worldAt(s.lane+back*Math.sin(swing),height+up,-s.distance+back*Math.cos(swing)));
    const offset=(innerHeight<480?.043:innerWidth<540?.08:.137)-.21*turn;
    camera.rotation.set(-Math.atan2(up,back)+offset,-s.course.heading+swing,0,'YXZ');
    camera.fov=60;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  function drawTarget(s,info,dip) {
    if(!info)return;
    const {target:t,lane,distance,aligned,glowing:flash}=info;
    const y=.13;
    rings.visible=true;
    rings.position.set(lane,y,-t.distance);
    target.color.set(flash?'#ffce4c':aligned?'#92f6d7':'#fffbe1');
    rings.scale.setScalar(s.course.radius*(reduced?1:.95+.05*Math.sin(s.time*5)));
    const model=models[t.kind];
    model.visible=true;
    // Swim the last part of a well-aimed approach into the grasp. Without
    // this, a trout near the edge of the ripple snaps sideways at pickup.
    const close=clamp(1-info.eta/.35,0,1);
    const near=clamp((s.course.radius+.6-Math.abs(info.gap))/.6,0,1);
    const meet=close*close*(3-2*close)*near*dip.drop;
    const leap=reduced?0:Math.sin(s.time*4+t.wave)*(1-close);
    model.position.set(lane-info.gap*meet,.09+.37*Math.max(0,leap),-t.distance);
    model.rotation.set(.18*meet,.2*(1-meet),leap*.26);
    model.scale.setScalar(.76+t.length/205);
    model.userData.tail.rotation.y=.42*Math.sin(s.time*17);
    if(distance<5 || distance>110)return;
    const loc=worldAt(lane,y,-t.distance).applyMatrix4(camera.matrixWorldInverse);
    metresPerPixel=-2*loc.z/(camera.projectionMatrix.elements[0]*width);
    loc.applyMatrix4(camera.projectionMatrix);
    const x=clamp((1+loc.x)*width/2,39,width-39);
    const cy=(1-loc.y)*height/2;
    const radius=clamp(width/36,17,31)+(flash?5:0);
    c.save();
    c.translate(x,cy);
    c.globalAlpha=clamp((distance-5)/5,0,1);
    const colour=flash?'#ffda67':aligned?'#abffe3':'#fff9dc';
    const marker=new Path2D();
    for(const side of [-1,1]) {
      marker.moveTo(side*(radius-7),-radius*.46);
      marker.lineTo(side*radius,-radius*.46);
      marker.lineTo(side*radius,radius*.46);
      marker.lineTo(side*(radius-7),radius*.46);
    }
    marker.moveTo(-6,-radius*.55-6);marker.lineTo(0,-radius*.55);marker.lineTo(6,-radius*.55-6);
    c.lineJoin=c.lineCap='round';
    c.lineWidth=6;c.strokeStyle='#12322d';c.stroke(marker);
    c.lineWidth=3;c.strokeStyle=colour;c.stroke(marker);
    if(flash){
      c.fillStyle='#ffdf91';
      c.beginPath();c.roundRect(-36,-radius*.55-37,72,24,12);c.fill();
      c.lineWidth=1.5;c.strokeStyle='#142d26';c.stroke();
      c.font='bold 14px system-ui';c.textAlign='center';c.fillStyle='#142d26';
      c.fillText('Swoop!',0,-radius*.55-20);
    }
    c.restore();
  }

  function draw(s,dt) {
    hiker.group.visible=false;
    condor.group.visible=true;
    if(width!==canvas.clientWidth || height!==canvas.clientHeight){
      width=canvas.clientWidth;height=canvas.clientHeight;
      const d=Math.min(2,devicePixelRatio||1,2100/Math.max(width,height));
      canvas.width=Math.round(width*d);canvas.height=Math.round(height*d);
      c.setTransform(d,0,0,d,0,0);
    }
    c.clearRect(0,0,width,height);
    const dip=arc(s);
    const age=s.last?.hit?s.time-s.last.time:Infinity;
    if(last!==s.last){release=null;last=s.last;}
    birdAndCamera(s,dt,dip,age);
    for(const model of Object.values(models))model.visible=false;
    rings.visible=droplets.visible=false;
    if(age<2.55) {
      const model=models[s.last.kind];
      model.visible=true;
      model.scale.setScalar(.76+s.last.length/205);
      model.userData.tail.rotation.y=.33*Math.sin(s.time*19);
      model.rotation.set(.18,0,.15*Math.sin(s.time*11));
      if(!release) {
        // Transfer to the extended feet, then let gravity carry the trout
        // back to the water with the bird's forward momentum.
        foot.set(0,-.49,.077).applyQuaternion(condor.group.quaternion).add(condor.group.position);
        model.position.copy(root.worldToLocal(foot));
        if(age>=RELEASE)release={time:s.time,...model.position};
      }
      splash(last.lane,-last.distance,age);
      if(release){
        const t=s.time-release.time;
        const impact=Math.sqrt(2*release.y/9.81);
        model.position.set(release.x,release.y-4.905*t*t,release.z-s.course.speed*t);
        model.rotation.z-=t*.88;
        model.visible=t<impact;
        if(!model.visible)splash(release.x,release.z-s.course.speed*impact,t-impact);
      }
    } else if(dip.age<1.52 && dip.drop>.97) {
      splash(s.lane,-s.distance+1,(dip.age-.72)%.59);
    }
    if(age>=REVEAL)drawTarget(s,targetInfo(s),dip);
  }
  return {start,resume,stop,draw,get metresPerPixel(){return metresPerPixel;}};
}
