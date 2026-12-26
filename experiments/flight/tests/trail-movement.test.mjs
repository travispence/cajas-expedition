import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3} from '../vendor/three.module.js';
import {COVER} from '../js/scenery.js';
import {advancePilot,createPilot,resetWalkMotion,startJump} from '../js/motion.js';
import {createWalkingEye,footingAt,groundTypes} from '../js/footing.js';
import {createHiker} from '../js/characters.js';
import {createBrushContact} from '../js/brush-contact.js';
import {createTrailContact} from '../js/trail-contact.js';
import {createFootsteps,stepSound} from '../js/footsteps.js';

const surface=(extra={})=>({width:4000,depth:4000,sampleHeight:()=>0,sampleWater:()=>false,...extra});
const walker=()=>({...createPilot(),mode:'walk',y:1.85,walkPace:1});
const forward={forward:1};
const near=(a,b,eps=.0001)=>assert.ok(Math.abs(a-b)<eps,`${a} not within ${eps} of ${b}`);

test('trails, plants, rocks, stream flow and weather affect footing in the same place',()=>{
  const world=surface({sampleBase:()=>0,sampleCoverClass:()=>COVER.paramo});
  const read=()=>footingAt(world,0,0).id;
  assert.equal(read(),'grass');
  for(const [cover,id] of [[COVER.bare,'gravel'],[COVER.pasture,'peat'],[COVER.nativeForest,'litter'],[COVER.shrubAndHerb,'brush']]){
    world.sampleCoverClass=()=>cover;
    assert.equal(read(),id);
  }
  world.onTrail=()=>true;
  assert.equal(read(),'trail');
  world.livingSky={wetness:.7};
  assert.equal(read(),'mud');
  world.sampleHeight=()=>.25;
  assert.equal(read(),'rock');
  world.streamBanks={channel:()=>({y:.03}),dampAt:()=>false};
  assert.equal(read(),'rock');
  world.sampleHeight=()=>0;
  assert.equal(read(),'stream');
  world.streamBanks.channel=()=>({y:.03,shingle:true});
  assert.equal(read(),'gravel');
});

test('slippery footing shortens steps without changing guided waypoint distances',()=>{
  function run(guided,wetness){
    const p=walker(), world=surface({onTrail:()=>true,livingSky:{wetness}});
    for(let i=0;i<60;i++)advancePilot(p,{forward:1,guided},1/60,world);
    return p.distance;
  }
  assert.ok(run(false,.9)<.8*run(false,0));
  near(run(true,.9),run(true,0));
  assert.ok(groundTypes.mud.stride<groundTypes.trail.stride);
});

test('step up onto a supported ledge, reject a narrow lip, high wall or closed crossing',()=>{
  function cross(height,extras){
    const p=walker(),world=surface({sampleHeight:(_x,z)=>z<-.6 ? height(z) : 0,...extras});
    let stepped=0;
    for(let i=0;i<90;i++){
      advancePilot(p,forward,1/60,world);
      if(p.stepHeight)stepped=p.stepHeight;
    }
    return {p,stepped};
  }
  const {p,stepped}=cross(()=>.28);
  near(stepped,.28);
  near(p.y,2.13);
  assert.ok(p.z<-1.7);
  for(const blocked of [cross(()=>.4),cross(z=>z>-.695?.24:0),cross(()=>.24,{sampleWater:(_x,z)=>z<-.69}),
    cross(()=>.24,{ford:{blocks:(_a,_b,_x,z)=>z<-.69}})]){
    assert.ok(blocked.p.z>=-.6);
    assert.ok(blocked.p.walkingBlocked);
  }
});

test('the first bevel of a rock gives a stable jump cue, but a tall wall asks for a detour',()=>{
  for(const [rise,expected] of [[.45,'rock'],[.78,'wall']]){
    for(const fps of [25,60,120]){
      const p=walker(),barriers=new Set();
      const world=surface({sampleBase:()=>0,sampleHeight:(_x,z)=>Math.min(rise,Math.max(0,(-z-.65)*7))});
      for(let i=0;i<2*fps;i++){
        advancePilot(p,forward,1/fps,world);
        if(p.walkingBlocked)barriers.add(p.walkBarrier);
      }
      assert.deepEqual([...barriers],[expected]);
    }
  }
});

test('a controlled step off a boulder needs support and cannot extend over a cliff',()=>{
  for(const [height,cliff,passes] of [[.46,0,true],[.54,0,false],[.42,.36,false]]){
    const p=walker();
    const w=surface({sampleBase:()=>0,sampleHeight:(_x,z)=>z>-.6 ? height : z>-.73 ? 0 : -cliff});
    for(let i=0;i<90;i++)advancePilot(p,forward,1/60,w);
    if(passes){
      assert.ok(p.z<-1.7);
      near(p.y,1.85);
    }else{
      assert.ok(p.z>=-.6);
      assert.equal(p.walkBarrier,'drop');
    }
  }
});

test('restarting mid-stride restores both boots and clears the previous motion',()=>{
  const h=createHiker();
  for(let i=0;i<19;i++){
    h.group.position.z-=.06;
    h.update(1/60,i/60,{moving:true,distance:.06,speed:3.6,running:true,groundHeight:()=>0});
  }
  h.resetPose();
  h.group.position.set(112,9,50);
  const pose=h.update(0,1,{groundHeight:()=>9});
  assert.equal(pose.motionState,'Standing');
  assert.equal(pose.stridePhase,0);
  assert.equal(pose.landing,null);
  for(const leg of [h.joints.leftFoot,h.joints.rightFoot]){
    const sole=leg.getObjectByName('Boot sole').localToWorld(new Vector3(0,-.024,0));
    near(sole.y,9);
    near(leg.getWorldPosition(new Vector3()).z,50);
  }
  h.dispose();
});

test('a jump has a single takeoff, apex and landing, including when standing still',()=>{
  for(const hz of [25,30,60,120]){
    const p=walker(),w=surface();
    assert.ok(startJump(p,w));
    let peak=0,hits=0;
    for(let i=0;i<hz;i++){
      if(i===5)assert.equal(startJump(p,w),false);
      advancePilot(p,{},1/hz,w);
      peak=Math.max(peak,p.y-1.85);
      if(p.landed){
        hits++;
        near(p.landed.range,0);
        near(p.landed.rise,0);
      }
    }
    near(peak,.668,.004);
    near(p.y,1.85);
    near(p.distance,0);
    assert.equal(hits,1);
    assert.equal(p.jump,null);
  }
});

test('a running jump clears knee-high rock but never a cliff, water, ford or excessive drop',()=>{
  const run=(world,pace=1)=>{
    const p=walker();p.walkPace=pace;p.walkVelocityZ=-4.125*pace;
    const start=startJump(p,world);
    assert.ok(start);
    let peak=0;
    for(let i=0;i<70 && p.jump;i++){
      advancePilot(p,{...forward,boost:true},1/60,world);
      peak=Math.max(peak,p.y);
    }
    assert.ok(!p.jump && p.landed);
    near(p.y,world.sampleHeight(p.x,p.z)+1.85);
    assert.ok(peak<=2.52);
    return p;
  };
  const shelf=h=>surface({sampleHeight:(_x,z)=>z<-1.15 ? h : 0});
  const raised=run(shelf(.54));
  assert.ok(raised.z<-1.8);
  near(raised.landed.rise,.54);
  near(raised.landed.range,-raised.landed.z);
  assert.ok(raised.landed.range>1.8 && raised.landed.range<=raised.distance);
  near(raised.y,2.39);
  const narrowRock=run(surface({sampleHeight:(_x,z)=>z<-1.15 && z>-1.69?.51:0}),12);
  assert.ok(narrowRock.distance>2.9 && narrowRock.distance<3.3);
  for(const w of [shelf(.83),shelf(-2),surface({sampleWater:(_x,z)=>z<-1.15 && z>-1.3}),
    surface({ford:{blocks:(_a,_b,_x,z)=>z<-1.15}})]){
    const p=run(w,12);
    assert.ok(p.z>=-1.15 && p.z<-1.09);
  }
});

test('camera smooths step changes and a cancelled jump settles on the current ground',()=>{
  const w=surface(),p=walker(),eye=createWalkingEye();
  near(eye(p,1),0);
  p.y+=.27;
  const moved=eye(p,1/60);
  assert.ok(moved>0 && moved<.16);
  near(eye(p,1),.27);
  p.x+=800;p.y=19;
  near(eye(p,1/60),17.15);
  assert.ok(startJump(p,w));
  advancePilot(p,forward,.04,w);
  assert.ok(p.y>1.85);
  resetWalkMotion(p);
  near(p.y,1.85);
  assert.equal(p.jump,null);
  p.mode='flight';
  assert.ok(!startJump(p,w));
});

test('one weighted skin follows 21 mapped human joints including the ankles and toes',()=>{
  const model=createHiker();
  assert.ok(model.body.isSkinnedMesh);
  assert.equal(model.skeleton.bones.length,21);
  assert.equal(model.joints.leftFoot.parent,model.joints.leftLowerLeg);
  assert.equal(model.joints.rightToes.parent,model.joints.rightFoot);
  assert.equal(model.joints.leftHand.parent,model.joints.leftLowerArm);
  const {skinIndex,skinWeight,position}=model.body.geometry.attributes;
  assert.equal(position.count,skinWeight.count);
  let blended=0;
  for(let i=0;i<position.count;i++){
    let total=0;
    for(let j=0;j<4;j++){
      const weight=skinWeight.getComponent(i,j);
      assert.ok(weight>=0 && weight<=1);
      assert.ok(skinIndex.getComponent(i,j)<model.skeleton.bones.length);
      total+=weight;
    }
    if(skinWeight.getY(i)>0 && skinWeight.getX(i)>0)blended++;
    near(total,1);
  }
  assert.ok(blended>100);
  model.dispose();
});

test('treads sit on a cross slope, stay fixed through stance and alternate on real contact',()=>{
  const h=createHiker(), height=(x,z)=>.27*x-.155*z;
  const soles=['leftFoot','rightFoot'].map(key=>h.joints[key].getObjectByName('Boot sole'));
  const positions=()=>soles.map(sole=>sole.localToWorld(new Vector3(0,-.024,0)));
  h.update(0,0,{groundHeight:height});
  for(const foot of positions())near(foot.y,height(foot.x,foot.z));
  const impacts=[];
  let fixed=0,prev=positions();
  const dt=1/60;
  for(let i=1;i<181;i++){
    const distance=1.5*dt;
    h.group.position.z-=distance;
    h.group.position.y=height(0,h.group.position.z);
    const {landing}=h.update(dt,i*dt,{groundHeight:height,speed:1.5,moving:true,distance,slope:.155});
    if(landing){
      near(landing.y,height(landing.x,landing.z),.003);
      near(landing.roll,Math.atan(.27*Math.cos(Math.atan(.155))));
      impacts.push(landing.side);
    }
    const now=positions();
    if(now.some((pt,j)=>pt.distanceTo(prev[j])<.0001))fixed++;
    prev=now;
  }
  assert.ok(fixed>150,`${fixed} frames planted`);
  assert.ok(impacts.length>=6 && impacts.length<=8);
  for(let i=1;i<impacts.length;i++)assert.notEqual(impacts[i],impacts[i-1]);
  for(let i=0;i<30;i++)assert.equal(h.update(dt,3+i*dt,{groundHeight:height}).landing,null);
  h.dispose();
});

test('a jump tucks both feet above the terrain and produces only the landing impact',()=>{
  const h=createHiker(),w=surface(),p=walker();
  startJump(p,w);
  let impacts=0;
  for(let i=0;i<80;i++){
    const old=p.z;
    advancePilot(p,i<24 ? forward : {},1/60,w);
    h.group.position.set(p.x,p.y-1.85,p.z);
    const result=h.update(1/60,i/60,{moving:true,distance:Math.abs(p.z-old),groundHeight:w.sampleHeight,
      speed:p.actualSpeed,jump:p.jump,landed:p.landed});
    if(p.jump) {
      assert.equal(result.landing,null);
      assert.equal(result.motionState,'Jumping');
      if(i===20)for(const leg of [h.joints.leftFoot,h.joints.rightFoot]){
        const pt=leg.getObjectByName('Boot sole').localToWorld(new Vector3(0,-.024,0));
        assert.ok(pt.y>.74);
      }
    }
    if(result.landing?.impact){
      impacts++;
      near(result.landing.y,0);
    }
  }
  assert.equal(impacts,1);
  h.dispose();
});

test('recent grass pressure, prints and fragments stay bounded, fade, and respect reduced motion',()=>{
  const brush=createBrushContact(),p=walker(),scene=new Group(),steps=[];
  const w=surface({brush,livingSky:{wetness:.8}});
  const trail=createTrailContact(w,scene,{onStep:s=>steps.push(s)});
  const landing={x:0,y:0,z:0,pitch:0,roll:0,heading:0,side:1};
  for(let i=0;i<80;i++)trail.update(p,.001,{landing});
  assert.equal(steps.length,80);
  assert.equal(trail.diagnostics().prints,12);
  assert.equal(trail.diagnostics().fragments,36);
  assert.ok(brush.uniform.value.every(p=>p.w>0));
  const mesh=scene.getObjectByName('Trail contacts');
  assert.ok(mesh.visible && mesh.geometry.drawRange.count<=mesh.geometry.attributes.position.count);
  trail.update(p,2);
  assert.ok(brush.uniform.value.slice(1).every(p=>!p.w));
  assert.equal(trail.diagnostics().fragments,0);
  trail.update(p,.02,{landing,reduced:true});
  assert.equal(trail.diagnostics().fragments,0);
  assert.ok(brush.uniform.value.every(p=>!p.w));
  trail.update(p,12);
  assert.equal(trail.diagnostics().prints,0);
  assert.ok(!mesh.visible);
  trail.update(p,.05,{landing:{...landing,y:4}});
  assert.equal(steps.length,81);
  trail.update(p,.01,{walking:false});
  assert.equal(trail.diagnostics().steps,0);
  trail.dispose();
  assert.equal(scene.children.length,0);
});

test('every material selects three boot sounds, with independent weight, speed and panning',()=>{
  const slots=new Set();
  for(const surface of Object.keys(groundTypes)){
    for(let step=1;step<=3;step++){
      const boot={surface,step,side:-1};
      const cue=stepSound(boot);
      assert.ok(cue.offset>=0 && cue.offset+cue.duration<=15);
      assert.ok(!slots.has(cue.offset));
      slots.add(cue.offset);
      assert.equal(stepSound({...boot,side:1}).pan,-cue.pan);
      assert.ok(stepSound({...boot,running:true}).rate>cue.rate);
      assert.ok(stepSound({...boot,impact:true}).gain>cue.gain);
    }
  }
  assert.equal(slots.size,30);
});

test('late sound loading and muting cannot replay stale contacts',async()=>{
  const calls=[];
  const source={playbackRate:{},connect(){},disconnect(){},start(...args){calls.push(args);},
    stop(){this.onended();calls.push('stop');}};
  const ctx={currentTime:125,createBufferSource:()=>source,createGain:()=>({gain:{},connect(){},disconnect(){}})};
  const feet=createFootsteps(ctx,{},async file=>file);
  const boot={surface:'stream',step:2,side:1};
  feet.play(boot);
  await Promise.resolve();
  assert.equal(feet.count,0);
  feet.play(boot);
  assert.equal(source.buffer,'boots.mp3');
  feet.stop();
  feet.stop();
  assert.deepEqual(calls,[[125,14.5,.5],'stop']);
});

test('the lead knee rises over a low rock, the trailing toe clears it and weight transfers gradually',()=>{
  const sampleBase=(_x,z)=>-.02*z;
  function sampleHeight(x,z) {
    const d=-z-1.58;
    const slab=d<0 || d>=2.94 ? 0 : Math.min(.41,.27+.60*d,.19+.47*(2.94-d));
    return sampleBase(x,z)+slab;
  }
  for(const hz of [30,60]){
    const p=walker(),w=surface({sampleHeight,sampleBase,sampleCoverClass:()=>COVER.paramo});
    const h=createHiker(),pt=new Vector3(),dt=1/hz;
    let last=.875,up=0,down=0,peak=0,low=0;
    for(let i=0;i<6*hz&&p.distance<5.6;i++){
      const y=p.y,z=p.z;
      advancePilot(p,forward,dt,w);
      const distance=z-p.z;
      up=Math.max(up,p.stepHeight);
      down=Math.min(down,p.stepHeight);
      h.group.position.set(0,p.y-1.85,p.z);
      h.update(dt,i*dt,{moving:true,distance,speed:p.actualSpeed,groundHeight:sampleHeight,
        footing:footingAt(w,0,p.z),slope:distance?(p.y-y)/distance:0});
      const hip=h.joints.hips.getWorldPosition(pt).y;
      peak=Math.max(peak,Math.abs(hip-last)*hz);
      last=hip;
      for(const ankle of [h.joints.leftFoot,h.joints.rightFoot]){
        for(const heelOrToe of [.065,-.18]){
          ankle.localToWorld(pt.set(0,-.098,heelOrToe));
          low=Math.min(low,pt.y-sampleHeight(pt.x,pt.z));
        }
      }
    }
    assert.ok(p.distance>5.5 && up>.26 && down<-.18);
    assert.ok(peak<3.2,`abrupt weight transfer at ${hz} Hz, ${peak} m/s`);
    assert.ok(low>-.035,`boot submerged at ${hz} Hz, ${low} m`);
    h.dispose();
  }
});
