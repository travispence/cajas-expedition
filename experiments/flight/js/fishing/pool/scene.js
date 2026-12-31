import * as T from '../../../vendor/three.module.js';
import {makeCradle,makeRodGrip,makeTackleHands,tacklePainter} from './cradle.js';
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
function shadeHandle(root,pads,stride=3){
  const cork=root.children.find(m=>m.geometry?.parameters?.height===.24);
  if(!cork)return;
  const {radiusTop,radiusBottom,height}=cork.geometry.parameters;
  cork.geometry.dispose();
  const geo=cork.geometry=new T.CylinderGeometry(radiusTop,radiusBottom,height,20,36);
  const p=geo.attributes.position;
  const tint=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i)+cork.position.y,z=p.getZ(i);
    let nearest=.024**2;
    // A subsample is sufficient for a soft shadow at this scale.
    for(let k=0;k<pads.length;k+=stride){
      const dy=y-pads[k+1];
      if(dy*dy>=nearest)continue;
      const dx=x-pads[k],dz=z-pads[k+2];
      nearest=Math.min(nearest,dx*dx+dy*dy+dz*dz);
    }
    const light=.26+.74*T.MathUtils.smoothstep(Math.sqrt(nearest),0,.024);
    tint.fill(light,i*3,i*3+3);
  }
  geo.setAttribute('color',new T.BufferAttribute(tint,3));
  cork.material.vertexColors=true;
}

function dressRod(game,rig,software) {
  const {rod,gear}=game;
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
  reel.rotation.y=Math.PI+.24;
  reel.children[0].material=steel;
  reel.scale.setScalar(1.14);
  add(root,new T.BoxGeometry(.009,.018,.037),steel,0,.03,-.022);
  add(root,new T.CylinderGeometry(.014,.014,.095,16),edge,0,-.021,0);
  add(root,new T.CylinderGeometry(.015,.014,.008,16),brass,0,-.070,0);
  rod.handle.children[0].material=brass;
  const knob=rod.handle.children[1];
  knob.material=edge;
  knob.geometry.dispose();
  knob.geometry=new T.CapsuleGeometry(.0064,.0158,5,14);
  knob.position.x=.025;
  add(rod.handle,new T.CylinderGeometry(.0026,.0026,.012,10),brass,.01,-.024,0).rotation.z=Math.PI/2;
  const bezel=new T.TorusGeometry(.032,.002,6,36);
  for(const x of [-.012,.012]) add(reel,bezel,brass,x,0,0).rotation.y=Math.PI/2;
  const spool=new T.Group();
  spool.name='Spool';
  reel.add(spool);
  add(spool,new T.CylinderGeometry(.027,.027,.026,32),brass,0,0,0).rotation.z=Math.PI/2;
  const perforation=new T.CylinderGeometry(.0043,.0043,.027,10);
  for(let i=0;i<10;i++) {
    const a=i*Math.PI/5;
    add(spool,perforation,steel,0,.019*Math.cos(a),.019*Math.sin(a)).rotation.z=Math.PI/2;
  }
  const band=new T.CylinderGeometry(.016,.016,.007,16);
  for(const y of [.057,.28,.293,.305]) add(root,band,brass,0,y,0);
  let hands,fallback;
  function fitHands(){
    if(hands)return;
    hands=makeTackleHands(rig);
    if(hands){
      if(fallback){
        fallback.removeFromParent();
        fallback.material.dispose();
        fallback.geometry.dispose();
        fallback=null;
      }
      root.add(hands.cork.root,hands.reel.root);
      shadeHandle(root,hands.contacts);
    }else if(!fallback && !software){
      fallback=makeRodGrip();
      root.add(fallback);
      shadeHandle(root,fallback.geometry.attributes.position.array,15);
    }
  }
  fitHands();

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
  let last=game.school.time,reach=0;
  function update(state,reduced,clock){
    // The trigger can stop the hand while the drag still pays line out.
    // Keep the fingers on the knob, never rotate the wrist with the crank.
    const casting=state.phase==='cast', fighting=state.phase==='fight';
    const draw=state.phase==='load'?T.MathUtils.smoothstep(state.time,0,.46):
      casting?T.MathUtils.smoothstep(state.cast.draw,0,1)*Math.exp(-state.time*13):0;
    const squeeze=Math.min(1,Math.max(draw,state.drive,state.pressure));
    if(!reduced)spool.rotation.x=(gear.turns%1)*2*Math.PI;
    if(fallback)fallback.morphTargetInfluences[0]=reduced?0:.055*(1-squeeze);
    if(hands){
      const {cork,reel:left}=hands;
      const flick=casting?T.MathUtils.smoothstep(state.time,.025,.105)*
        (1-T.MathUtils.smoothstep(state.time,.12,.39)):0;
      cork.flex(reduced?0:1-squeeze+flick);
      const taking=fighting || state.phase==='bite' || state.phase==='wait' ||
        (casting && !reduced && state.cast.flight-state.time<.18);
      const elapsed=state.paused?0:Math.max(0,clock-last);
      last=clock;
      reach=reduced?Number(taking):T.MathUtils.clamp(reach+elapsed*(taking?2.85:-3.9),0,1);
      left.root.visible=reach>0;
      if(reach>0){
        const away=1-T.MathUtils.smoothstep(reach,0,.82);
        const close=T.MathUtils.smoothstep(reach,.72,1);
        const slack=fighting?1-state.drive:state.held?0:1;
        left.flex(reduced?0:2-(2-slack)*close);
        // The knob moves in a circle around the reel axis. The hand
        // rides that circle without inheriting the spin of the spindle.
        p.copy(knob.position).applyQuaternion(rod.handle.quaternion).add(rod.handle.position)
          .multiply(reel.scale).applyQuaternion(reel.quaternion).add(reel.position);
        // Approach the last few centimetres along the spindle. A
        // straight reach up from below drags the thumb through it.
        const roll=reduced?0:.10+.14*state.steer+.095*Math.sin(rod.crankAngle);
        left.root.rotation.set(roll,reel.rotation.y-Math.PI,-.32*away,'YXZ');
        left.root.position.set(-.14*away-.036*(1-close),-.1*away,-.48*away)
          .applyQuaternion(left.root.quaternion).add(p);
      }
    }
    points.setXYZ(0,0,.047,-.078);
    for(const [i,eye] of eyes.entries()){
      root.worldToLocal(eye.getWorldPosition(p));
      points.setXYZ(i+1,p.x,p.y,p.z);
    }
    points.needsUpdate=true;
  }
  // The wake layer sits above WebGL. Clear only the marks behind
  // the occupied grip, before the cast marker or controls are drawn.
  function maskWakes(ctx,w,h,camera){
    const focal=.5*h*camera.projectionMatrix.elements[5];
    ctx.save();
    ctx.globalCompositeOperation='destination-out';
    ctx.fillStyle='#000';
    ctx.beginPath();
    for(const hand of [hands.cork,hands.reel]){
      if(!hand.root.visible)continue;
      hand.root.updateWorldMatrix(true,false);
      for(const dot of hand.cover){
        p.copy(dot.p).applyMatrix4(hand.root.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        if(p.z>=-camera.near)continue;
        const scale=-focal/p.z,x=w*.5+p.x*scale,y=h*.5-p.y*scale,r=dot.r*scale;
        if(x+r<0 || x-r>w || y+r<0 || y-r>h)continue;
        ctx.moveTo(x+r,y);
        ctx.arc(x,y,r,0,Math.PI*2);
      }
    }
    ctx.fill();
    ctx.restore();
  }
  return {fitHands,update,maskWakes,get ready(){return !!hands;}};
}

// All tackle is relative to the same bank as the free-swimming school.
export function sceneAtBank({scene,game,renderer,camera,software,rig}) {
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
  let cradle,approaching,disposed=false;
  group.updateMatrixWorld(true);
  const thread=dressRod(game,rig,software);
  if(!software) {
    scene.add(group);
    if(game.pool.cover)group.add(reeds(game.pool.cover));
    cradle=makeCradle(rig);
    group.add(cradle.group);
  }
  loaded?.then(()=>{if(!disposed)thread.fitHands();});
  // On a sight cast the size is known as soon as the line goes out.
  // Otherwise fit the first follower. Bound the delay on busy screens
  // where a short fight can be over before the first idle callback.
  function prepare(fish){
    if(!cradle || !thread.ready || !renderer?.compile || approaching===fish)return;
    approaching=fish;
    if(!fish)return;
    const fit=()=>{
      if(approaching!==fish || !group.parent || cradle.group.visible)return;
      if(cradle.fit(fish.sp.id,fish.length))renderer.compile(cradle.group,camera,scene);
    };
    if(globalThis.requestIdleCallback)requestIdleCallback(fit,{timeout:320});
    else setTimeout(fit,0);
  }
  const lower=new T.Quaternion(),axis=new T.Vector3();
  function update(aspect,pan=0) {
    const s=game.state,held=s.phase==='landed'||s.lift>0;
    if(s.phase==='cast' || s.phase==='wait'){
      prepare(game.school.fish[s.follower>=0?s.follower:s.targetId]);
    }else if(s.phase==='fight'){
      prepare(game.school.fish[s.fishId]);
    }else if(s.phase!=='bite')approaching=null;
    // Put the cane down as we lift a catch. This is visual only,
    // after the fish leaves the physical line.
    const landing=!game.reduced && s.phase==='landed' && s.time<.17;
    game.rod.root.visible=landing || (!held && s.phase!=='release');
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
      grip.rotation.set(0,shift/reach*(1-T.MathUtils.smoothstep(aspect,.78,1.28)),0);
      grip.position.copy(tip).applyQuaternion(grip.quaternion).negate().add(tip);
      if(landing){
        lower.setFromAxisAngle(axis.set(c,0,sn),-1.52*T.MathUtils.smoothstep(s.time,0,.17));
        grip.position.y-=height;
        grip.position.applyQuaternion(lower);
        grip.position.y+=height;
        grip.quaternion.premultiply(lower);
      }
      thread.update(s,game.reduced,game.school.time);
    }
    return cradle?.update(s,height,aspect,game.reduced,game.school.fish[s.fishId]?.length);
  }
  function dispose() {
    disposed=true;
    group.removeFromParent();
    cradle?.dispose();
    const materials=new Set(),geometries=new Set();
    group.traverse(m=>{
      m.skeleton?.dispose();
      if(m.material)materials.add(m.material);
      if(m.geometry)geometries.add(m.geometry);
    });
    for(const part of [...materials,...geometries])part.dispose();
  }
  let paint;
  function paintRod(ctx,w,h){
    if(!thread.ready || !game.rod.root.visible)return false;
    if(software){
      paint??=tacklePainter(game.rod.root,camera);
      paint(ctx,w,h);
    }else thread.maskWakes(ctx,w,h,camera);
    return true;
  }
  return {update,dispose,paintRod};
}
