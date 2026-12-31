import * as T from '../../../vendor/three.module.js';
import {makeCradle,makeRodGrip} from './cradle.js';
import {preloadGrip} from './grip.js';
import {rng} from '../../../vendor/river-morning/habitat.js';

function reeds({x,z,r}) {
  const random=rng(76);
  const positions=[], colors=[], indices=[];
  for(let clump=0;clump<14;clump++){
    const a=random()*Math.PI*2,d=r*Math.sqrt(random())*.8;
    const cx=x+Math.cos(a)*d,cz=z+Math.sin(a)*d;
    const h=.18+random()*.37;
    for(let i=0;i<22;i++){
      const angle=random()*Math.PI*2,l=h*(.3+.7*random()),b=.03+.25*random();
      const cos=Math.cos(angle),sin=Math.sin(angle);
      const width=.002+.007*random(),green=.05+.23*random();
      for(let j=0;j<=4;j++){
        const u=j/4,side=width*(1-u),out=.08+u*u*b;
        const n=positions.length/3;
        for(const sign of [1,-1]) {
          positions.push(cx+out*cos+sign*sin*side,l*u-.025,cz+out*sin-sign*cos*side);
          colors.push(.032+u*green,.056+u*green*.83,.011+u*green*.29);
        }
        if(j) indices.push(n-2,n-1,n,n-1,n+1,n);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  return new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
}

// The cork stays inside the grip. Bake soft contact shadows from the
// actual finger positions, without a shadow pass or a texture lookup.
function shadeHandle(root,hand){
  const cork=root.children.find(m=>m.geometry?.parameters?.height===.24);
  if(!cork)return;
  const {radiusTop,radiusBottom,height}=cork.geometry.parameters;
  cork.geometry.dispose();
  const geo=cork.geometry=new T.CylinderGeometry(radiusTop,radiusBottom,height,20,36);
  const p=geo.attributes.position,pads=hand.geometry.attributes.position;
  const tint=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i)+cork.position.y,z=p.getZ(i);
    let nearest=.024**2;
    // A subsample is sufficient for a soft shadow at this scale.
    for(let k=0;k<pads.count;k+=5){
      const dy=y-pads.getY(k);
      if(dy*dy>=nearest)continue;
      const dx=x-pads.getX(k),dz=z-pads.getZ(k);
      nearest=Math.min(nearest,dx*dx+dy*dy+dz*dz);
    }
    const light=.26+.74*T.MathUtils.smoothstep(Math.sqrt(nearest),0,.024);
    tint.fill(light,i*3,i*3+3);
  }
  geo.setAttribute('color',new T.BufferAttribute(tint,3));
  cork.material.vertexColors=true;
}

function dressRod(rod) {
  const brass=new T.MeshStandardMaterial({color:0xe6b15d,metalness:.37,roughness:.34});
  const steel=new T.MeshStandardMaterial({color:0x344344,metalness:.28});
  const edge=new T.MeshStandardMaterial({color:0x57362a,roughness:.9});
  const add=(parent,geo,mat,x,y,z)=>{
    const m=new T.Mesh(geo,mat);
    m.position.set(x,y,z);
    parent.add(m);
    return m;
  };
  // Keep the split cane readable at playing distance. Thread the line
  // through brass eyes along the actual articulated segments.
  const root=rod.root;
  const ring=new T.TorusGeometry(.008,.0013,6,16);
  const eyes=[];
  for(const [i,segment] of rod.segs.entries()){
    segment.children[0].geometry.scale(1.68,1,1.68);
    if (!i) continue;
    const guide=add(segment,ring,brass,0,.014,-.014);
    guide.rotation.x=Math.PI/2;
    eyes.push(guide);
    segment.children.find(c=>c.isMesh && c.geometry.parameters?.height===.012)?.geometry.scale(1.7,1,1.7);
  }
  const reel=root.getObjectByName('Rod_Reel');
  reel.position.set(0,.03,-.052);
  reel.rotation.y=Math.PI+.34;
  reel.children[0].material=steel;
  reel.scale.setScalar(1.14);
  add(root,new T.BoxGeometry(.009,.018,.037),steel,0,.03,-.022);
  add(root,new T.CylinderGeometry(.014,.014,.095,16),edge,0,-.021,0);
  add(root,new T.CylinderGeometry(.015,.014,.008,16),brass,0,-.070,0);
  rod.handle.children[0].material=brass;
  rod.handle.children[1].material=edge;
  const bezel=new T.TorusGeometry(.032,.002,6,36);
  for(const x of [-.012,.012]) add(reel,bezel,brass,x,0,0).rotation.y=Math.PI/2;
  add(reel,new T.CylinderGeometry(.027,.027,.026,32),brass,0,0,0).rotation.z=Math.PI/2;
  const perforation=new T.CylinderGeometry(.0043,.0043,.027,10);
  for(let i=0;i<10;i++) {
    const a=i*Math.PI/5;
    add(reel,perforation,steel,0,.019*Math.cos(a),.019*Math.sin(a)).rotation.z=Math.PI/2;
  }
  const band=new T.CylinderGeometry(.016,.016,.007,16);
  for(const y of [.057,.19,.28,.293,.305]) add(root,band,brass,0,y,0);
  const hand=makeRodGrip();
  root.add(hand);
  shadeHandle(root,hand);

  const end=add(rod.segs.at(-1),ring,brass,...rod.tipLocal.toArray());
  end.rotation.x=Math.PI/2;
  eyes.push(end);
  const thread=new T.BufferGeometry();
  const points=new T.BufferAttribute(new Float32Array(3*(eyes.length+1)),3);
  thread.setAttribute('position',points);
  const leader=new T.Line(thread,new T.LineBasicMaterial({color:0xf5dba2,transparent:true,opacity:.78}));
  leader.frustumCulled=false;
  root.add(leader);
  const p=new T.Vector3();
  return (state,reduced)=>{
    // Ease the fingers by a millimetre as the reel unloads. The thumb
    // and heel stay in contact with the cork throughout the stroke.
    const load=state.phase==='load'?T.MathUtils.smoothstep(state.time,0,.46):
      Math.max(state.drive,state.pressure);
    hand.morphTargetInfluences[0]=reduced?0:.055*(1-Math.min(1,load));
    points.setXYZ(0,0,.047,-.078);
    for(const [i,eye] of eyes.entries()){
      root.worldToLocal(eye.getWorldPosition(p));
      points.setXYZ(i+1,p.x,p.y,p.z);
    }
    points.needsUpdate=true;
  };
}

// All tackle is relative to the same bank as the free-swimming school.
export function sceneAtBank({scene,game,renderer,camera,software}) {
  const group=new T.Group();
  const {bank,height}=game.pool;
  const origin=bank.point(0,0);
  group.name='Trout rises';
  group.position.copy(origin);
  group.rotation.y=-bank.heading;
  const grip=new T.Group();
  group.add(grip);
  grip.add(game.rod.root);
  const loaded=preloadGrip();
  let cradle,thread,approaching,ready=false;
  if(!software) {
    scene.add(group);
    group.updateMatrixWorld(true);
    thread=dressRod(game.rod);
    if(game.pool.cover)group.add(reeds(game.pool.cover));
    cradle=makeCradle();
    group.add(cradle.group);
    loaded?.then(()=>{ready=true;});
  }
  // On a sight cast the size is known as soon as the line goes out.
  // Otherwise fit the first follower. Bound the delay on busy screens
  // where a short fight can be over before the first idle callback.
  function prepare(fish){
    if(!ready || !renderer?.compile || approaching===fish)return;
    approaching=fish;
    if(!fish)return;
    const fit=()=>{
      if(approaching!==fish || !group.parent || cradle.group.visible)return;
      if(cradle.fit(fish.sp.id,fish.length))renderer.compile(cradle.group,camera,scene);
    };
    if(globalThis.requestIdleCallback)requestIdleCallback(fit,{timeout:320});
    else setTimeout(fit,0);
  }
  function update(aspect,pan=0) {
    if(software)return;
    const s=game.state,held=s.phase==='landed'||s.lift>0;
    if(s.phase==='cast' || s.phase==='wait'){
      prepare(game.school.fish[s.follower>=0?s.follower:s.targetId]);
    }else if(s.phase==='fight'){
      prepare(game.school.fish[s.fishId]);
    }else if(s.phase!=='bite')approaching=null;
    game.rod.root.visible=!held && s.phase!=='release';
    if(game.rod.root.visible){
      // In portrait, turn the handle in toward the body around the
      // last guide. The guide is the pivot so neither the line nor
      // the launch position moves when the screen rotates.
      const {tip}=game.gear,base=game.rod.root.position;
      const c=Math.cos(pan),sn=Math.sin(pan);
      const side=c*base.x+sn*base.z,forward=sn*base.x-c*base.z;
      const reach=Math.max(.6,c*(base.z-tip.z)-sn*(base.x-tip.x));
      const margin=Math.max(.08,forward*.225);
      const shift=T.MathUtils.clamp(side,-margin,margin)-side;
      grip.rotation.y=shift/reach*(1-T.MathUtils.smoothstep(aspect,.78,1.28));
      grip.position.copy(tip).applyQuaternion(grip.quaternion).negate().add(tip);
      thread(s,game.reduced);
    }
    return cradle.update(s,height,aspect,game.reduced,game.school.fish[s.fishId]?.length);
  }
  function dispose() {
    group.removeFromParent();
    cradle?.dispose();
    const materials=new Set(),geometries=new Set();
    group.traverse(m=>{
      if(m.material)materials.add(m.material);
      if(m.geometry)geometries.add(m.geometry);
    });
    for(const part of [...materials,...geometries])part.dispose();
  }
  return {update,dispose};
}
