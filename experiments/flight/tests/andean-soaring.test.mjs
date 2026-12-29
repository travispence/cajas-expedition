import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import {createPilot,advancePilot,wrapAngle} from '../js/motion.js';
import {resetFlightDynamics} from '../js/flight-dynamics.js';
import {beginRoll,rollPose} from '../js/condor-roll.js';
import {createFollowCamera} from '../js/follow-camera.js';
import {createCondorHandoff,GLIDE_APPROACH_HEIGHT} from '../js/condor-handoff.js';
import {makeThermals,thermalSection,thermalLift,wingPressure,scoutStep,nextThermal} from '../js/mountain-air.js';
import {lakeCourse,glideDeficit,createFlightNavigation} from '../js/flight-navigation.js';
import {planCrossing} from '../js/wind-flock.js';
import {terrainWindow} from '../js/terrain/detail.js';
import {createPlantLead} from '../js/vegetation/cells.js';
import {createViewBatches} from '../js/landscape-visibility.js';

const level={width:20000,depth:20000,baseElevation:3000,sampleHeight:()=>0,sampleBase:()=>0,sampleWater:()=>false};
const free={thermalLift:0};
function bird(values={},airspeed=24){
  const p=Object.assign(createPilot(),{mode:'flight',cruising:true,x:0,y:240,z:0,heading:0,pitch:0,bank:0,speed:24},values);
  resetFlightDynamics(p,{airspeed});
  return p;
}
function near(actual,expected,epsilon=1e-7){
  assert.ok(Math.abs(actual-expected)<epsilon,`${actual} should be within ${epsilon} of ${expected}`);
}

test('the wing, scout and pilot feel one bent, weather-dependent thermal',()=>{
  const source={x:25,z:80,radius:150,y:150,top:1250,aspect:.9};
  const bright={wind:{x:1,z:0,speed:10},angle:.34,cover:.1,wetness:.08,convection:1};
  const dark={...bright,cover:.98,wetness:.96,angle:2.8,convection:.09};
  const warm=thermalSection(source,500,bright),cold=thermalSection(source,500,dark);
  assert.ok(warm.x>source.x && warm.z===source.z && cold.x>warm.x);
  assert.ok(cold.top<warm.top && cold.heat<warm.heat);
  const pilot=bird({x:warm.x-72,y:500,z:warm.z});
  assert.ok(wingPressure(warm,pilot)>0);
  assert.ok(wingPressure(warm,{...pilot,heading:Math.PI})<0);
  assert.equal(thermalLift(warm,{...pilot,y:warm.top}),0);
  const scout={...pilot,dir:1,t:0,heading:Math.PI/2};
  for(let i=0;i<300;i++)scoutStep(scout,source,bright,.04,level.sampleHeight);
  const core=thermalSection(source,scout.y,bright);
  assert.equal(scout.mode,'soar');
  assert.ok(Math.hypot(scout.x-core.x,scout.z-core.z)<core.radius*.46);
  assert.ok(scout.y>pilot.y+48 && Math.abs(scout.bank)>.16);
  const before=scout.y;
  for(let i=0;i<100;i++)scoutStep(scout,source,dark,.04,level.sampleHeight);
  assert.ok(scout.y<before);
  assert.equal(nextThermal([source],{...pilot,y:source.top+30},bright),null);
});

test('either sustained bank can climb past the 5,000 m stamp without flapping, then leave',()=>{
  const world={...level,sampleBase:()=>800,sampleHeight:()=>800};
  const column=makeThermals(world)[0];
  for(const side of [-1,1]){
    const p=bird({x:-1800,y:1070,z:-60,heading:140*Math.PI/180,speed:120});
    p.flight.lessonTrim=24;
    function step(turn,boost=false){
      const section=thermalSection(column,p.y);
      advancePilot(p,{column:section,turn,boost,thermalLift:thermalLift(section,p)},.04,world);
    }
    for(let i=0;i<4100;i++)step(i>=117?side:0);
    assert.ok(p.y>2000 && p.y<column.top);
    assert.ok(p.flight.thermalGain>850 && p.flight.circling>.98);
    assert.equal(p.flight.flapAmount,0);
    const heading=p.heading;
    for(let i=0;i<165;i++)step(0,true);
    assert.ok(p.flight.circling<.001 && p.flight.thermalLift<1);
    assert.ok(Math.abs(wrapAngle(p.heading-heading))<.26);
    assert.equal(p.speed,120);
  }
});

test('a tucked dive builds speed and a pull-out spends that reserve with loaded wings',()=>{
  const p=bird({y:470});
  for(let i=0;i<88;i++)advancePilot(p,{...free,pitch:i<30?-1:0},.04,level);
  const speed=p.flight.airspeed;
  assert.equal(p.flight.phase,'dive');
  assert.ok(p.flight.tuck>.85 && speed>33 && p.flight.climbReserve>20);
  let peak=0,pull=false,low=p.y;
  for(let i=0;i<90;i++){
    advancePilot(p,{...free,pitch:i<52?1:0},.04,level);
    low=Math.min(low,p.y);
    peak=Math.max(peak,p.flight.pull);
    pull ||= p.flight.phase==='pull-out';
  }
  assert.ok(pull && peak>.6 && p.y>low+12);
  assert.ok(p.flight.airspeed<speed-5 && p.flight.tuck<.01);
});

test('crosswind drifts free flight and windward lift reverses in the lee without steering a guided route',()=>{
  const winds=[-1,1].map(x=>({wind:{x,z:0,speed:15,gust:.57},convection:1}));
  const p=winds.map(()=>bird({y:100}));
  const guided=bird({y:100});
  for(let i=0;i<80;i++){
    for(const [index,sky] of winds.entries()){
      const world={...level,livingSky:sky,sampleBase:x=>.32*x,sampleHeight:x=>.32*x};
      advancePilot(p[index],free,.04,world);
    }
    advancePilot(guided,{},.04,{...level,livingSky:winds[1]});
  }
  assert.ok(p[0].x<-8 && p[1].x>8);
  assert.ok(p[0].flight.ridgeLift<-1 && p[1].flight.ridgeLift>1 && p[1].y>p[0].y);
  near(guided.x,0);
});

test('the forward probe trades boost for an uninterrupted climb over a high ledge',()=>{
  const height=(x,z)=>z<-540?175:0;
  const world={...level,sampleHeight:height,sampleBase:height};
  const p=bird({y:28,speed:120},401);
  let peak=0;
  for(let i=0;i<210;i++){
    const old=p.z;
    advancePilot(p,{...free,boost:true},.04,world);
    peak=Math.max(p.flight.approachBrake,peak);
    assert.ok(p.z<old && p.y>=height(p.x,p.z)+3);
    assert.ok(p.flight.verticalSpeed<=55.001);
  }
  assert.ok(peak>.15 && p.z<-1300 && p.flight.airspeed>300 && p.flight.approachBrake<.01);
});

test('barrels are actual mirrored corkscrews, finish on heading and give back control at different frame rates',()=>{
  for(const side of [-1,1])for(const speed of [14,24,112,420]){
    const heading=3.07,p=bird({heading,bank:-side*.27},speed);
    assert.equal(beginRoll(p,level,side),null);
    const r=p.flight.roll;
    const high=rollPose(r,.5);
    near(high.angle,-side*Math.PI);
    near(high.y,p.y+r.radius*2);
    near(high.across,0);
    assert.ok(side*rollPose(r,.25).across<0 && side*rollPose(r,.75).across>0);
    near(high.speed**2+2*9.8*high.up,(speed-1.15)**2);
    assert.ok(high.speed<speed);
    assert.equal(beginRoll(p,level,-side),'rolling');
    const ghost=structuredClone(r);
    planCrossing(level,p,1,0);
    assert.deepEqual(r,ghost);
    const follow=createFollowCamera();
    const dt=side===1 ? .05 : .01;
    let top=0;
    for(let i=0;i<300 && p.flight.roll;i++){
      advancePilot(p,{...free,pitch:1,turn:-side},Math.min(dt,r.duration-r.seconds),level);
      top=Math.max(top,p.y);
      const {position,target}=follow(p,level,dt,{steady:true});
      const view=target.clone().sub(position);
      near(wrapAngle(Math.atan2(view.x,-view.z)-heading),0,.06);
      assert.ok(p.flight.groundSpeed>5);
    }
    assert.equal(p.flight.roll,null);
    assert.ok(top>239+2*r.radius);
    near(p.x,r.run*r.fx);near(p.z,r.run*r.fz);near(p.y,240);
    near(p.bank,0);near(p.heading,heading);near(p.flight.airspeed,speed-2.3);
    advancePilot(p,{...free,turn:-side},.04,level);
    assert.ok(Math.sign(wrapAngle(p.heading-heading))===-side);
  }
});

test('pause holds the roll exactly, and water, a changed ridge, boundaries and low energy protect the path',()=>{
  const p=bird();
  assert.equal(beginRoll(p,level),null);
  const r=p.flight.roll;
  assert.equal(r.side,1);
  advancePilot(p,free,.04,level);
  p.cruising=false;
  const current=[r.seconds,p.x,p.z,p.y,p.heading];
  for(let i=0;i<90;i++)advancePilot(p,{...free,turn:1},.04,level);
  assert.deepEqual([r.seconds,p.x,p.z,p.y,p.heading],current);
  p.cruising=true;
  advancePilot(p,free,.04,level);
  assert.ok(r.seconds>current[0]);
  advancePilot(p,free,.04,{...level,sampleWaterLevel:()=>235});
  assert.equal(p.flight.roll,null);
  assert.ok(p.y>=238);
  assert.equal(beginRoll(bird({cruising:false}),level),'paused');
  assert.equal(beginRoll(bird({},11),level),'slow');
  assert.equal(beginRoll(bird({y:7999}),level),'ceiling');
  assert.equal(beginRoll(bird({z:-9918}),level),'edge');
  assert.equal(beginRoll(bird({bank:.36}),{...level,sampleHeight:(x,z)=>z<-13 && z>-15?240:0}),'clearance');
  assert.equal(beginRoll(bird(),{...level,sampleWaterLevel:()=>232}),'clearance');
  const spire=(x,z)=>x>1.2 && x<2 && z> -3 ? 239 : 0;
  assert.equal(beginRoll(bird(),{...level,sampleHeight:spire}),'clearance');
  const left=bird({bank:.31});
  assert.equal(beginRoll(left,level),null);
  assert.equal(left.flight.roll.side,-1);
});

test('lake course stays on one name, yields to the atlas and accounts for intervening terrain',()=>{
  const lakes=[{worldX:0,worldZ:20,name:'Behind'},{worldX:0,worldZ:-65,name:'Ahead'},
    {worldX:0,worldZ:-400,name:'Beyond'},{worldX:0,worldZ:-5,name:''}];
  const visited=new Set(),p=bird({y:100});
  const world={...level,lakes,sampleBase:(x,z)=>z<-138 && z>-240?180:0};
  assert.equal(lakeCourse(lakes,p,visited).name,'Ahead');
  const nav=createFlightNavigation(world,visited);
  nav.toggle();nav.update(p,.04,null);
  p.heading=Math.PI;
  nav.update(p,1,null);
  assert.equal(nav.goal.name,'Ahead');
  const pin={x:0,z:-400,name:'Lookout'};
  nav.update(p,.04,pin);
  assert.equal(nav.goal,pin);
  assert.ok(nav.climb>=100 && nav.isPinned);
  assert.equal(glideDeficit(world,p,p),0);
  visited.add('Ahead');
  nav.update(p,.04,null);
  assert.equal(nav.goal.name,'Behind');
  assert.equal(nav.count,1);
  nav.update(p,.04,{name:'Uncharted name',lake:lakes[0],x:0,z:20});
  assert.equal(nav.name,'Mystery lake');
  const points=[];
  const ctx={canvas:{width:560,height:400},save(){},restore(){},beginPath(){},setLineDash(){},
    arc(){},moveTo(){},lineTo(x,y){points.push([x,y]);},stroke(){}};
  nav.toggle();
  for(let i=0;i<600;i++){
    p.x=i*50;
    nav.update(p,.05);
  }
  assert.equal(nav.samples,512,'the transient path is bounded even on a long tour');
  nav.draw(ctx,p);
  assert.equal(points.length,513);
  assert.ok(points[0][0]<points[1][0] && points[0][1]===200,'oldest end of the trace draws first');
  nav.reset();
  assert.equal(nav.samples,0);
  assert.equal(nav.goal,null);
  assert.equal(visited.size,1);
});

test('a long landing is opt-in, stays clear, permits cancellation and cannot choose open water',()=>{
  const p=bird({y:232});
  const h=createCondorHandoff({resetFlightDynamics});
  assert.equal(h.startLanding(p,level).reason,'descend');
  assert.ok(h.startLanding(p,level,{allowGlide:true}).ok);
  assert.equal(h.phase,'guide');
  for(let i=0;i<25;i++)h.update(p,level,.04);
  assert.ok(h.cancel(p,level).ok);
  for(let i=0;i<50 && h.phase;i++)h.update(p,level,.04);
  assert.equal(h.phase,null);
  const perch=bird({y:GLIDE_APPROACH_HEIGHT});
  assert.ok(h.startLanding(perch,level,{allowGlide:true}).ok);
  const site=h.site,phases=new Set();
  for(let i=0;i<550 && h.phase!=='perched';i++){
    phases.add(h.phase);
    h.update(perch,level,.04);
    assert.ok(perch.y>=0 && perch.actualSpeed<72);
  }
  assert.deepEqual([...phases],['guide','approach','flare']);
  near(perch.z,site.z);near(perch.x,site.x);
  assert.equal(h.phase,'perched');
  const deny=createCondorHandoff();
  assert.equal(deny.startLanding(bird({y:286}),level,{allowGlide:true}).reason,'descend');
  assert.equal(deny.startLanding(bird(),{...level,sampleWater:()=>true},{allowGlide:true}).reason,'no-site');
});

test('curved stream prediction leads the next source cell, drops history on teleport and never moves the eye',()=>{
  const lead=createPlantLead(),eye={x:0,y:300,z:0},out={};
  lead.update(eye,.02);
  for(let i=1;i<=22;i++){
    eye.x+=1.94*Math.cos(i*.018);eye.z+=1.94*Math.sin(i*.018);eye.y-=.7;
    lead.update(eye,.02);
  }
  const now=lead.reading();
  assert.ok(now.speed>90 && now.turn>.6 && now.vy<-32);
  lead.project(.5,80,out);
  assert.ok(out.z>now.vz*.5);
  const old={...eye};
  assert.ok(lead.nextWindow(32,0,32,out));
  assert.equal(out.x,64);
  assert.deepEqual(eye,old);
  lead.update({x:5000,y:0,z:0},.04);
  assert.equal(lead.reading().speed,0);
  assert.equal(lead.nextWindow(32,0,32,out),false);
});

test('a descending forecast only prepares CPU data, then activates exactly one bounded patch window',()=>{
  const world={...level,width:3200,depth:3200,meta:{nx:33,ny:33,cell:100}};
  const field={layers:1};
  const visible=new Map();
  const update=terrainWindow(world,field,id=>({id,rev:field.layers}),(id,patch)=>{
    assert.equal(patch.rev,field.layers);
    visible.set(id,patch);
    return ()=>visible.delete(id);
  });
  const camera={position:{x:0,y:206,z:0}},dive={speed:240,vx:240,vz:0,vy:-55,turn:0};
  for(let i=0;i<9;i++)update(camera,dive);
  assert.equal(visible.size,0);
  assert.ok(update.stats().ready>0 && update.stats().ready<=18);
  camera.position={x:120,y:178,z:0};
  update(camera,dive);
  assert.equal(visible.size,49);
  assert.ok(update.stats().used>0);
  field.layers++;
  update(camera,dive);
  assert.equal(visible.size,49);
  camera.position.y=490;
  update(camera,dive);
  assert.equal(visible.size+update.stats().ready,0);
});

test('a diagonal boost prepares the entering strip before farther cells, including the trailing corner',()=>{
  const world={...level,width:3200,depth:3200,meta:{nx:81,ny:81,cell:40}};
  const fitted=[],active=new Set();
  const update=terrainWindow(world,{layers:1},id=>{fitted.push(id);return true;},id=>{
    active.add(id);
    return ()=>active.delete(id);
  });
  const camera={position:{x:35,y:25,z:-5}};
  const velocity={speed:300,vx:300/Math.SQRT2,vz:-300/Math.SQRT2};
  update(camera);
  fitted.length=0;
  for(let i=0;i<4;i++)update(camera,velocity);
  assert.equal(fitted.length,8);
  assert.deepEqual(new Set(fitted.slice(0,7)),new Set(Array.from({length:7},(_,i)=>44+81*(37+i))));
  assert.ok(!active.has(44+81*37));
  camera.position.x+=8;
  camera.position.z-=8;
  update(camera,velocity);
  assert.equal(update.stats().used,7);
  assert.equal(update.stats().misses,49);
  assert.equal(active.size,49);
  assert.ok(active.has(44+81*37));
});

test('small lens changes reuse padded roots until combined bank and lens motion reach the margin',()=>{
  const views=createViewBatches(),camera=new T.PerspectiveCamera(60,1,.1,500);
  const source=new T.InstancedMesh(new T.BoxGeometry(.1,.1,.1),new T.MeshBasicMaterial(),2);
  source.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,-100));
  source.setMatrixAt(1,new T.Matrix4().makeTranslation(65,0,-100));
  let checks=0;
  const mesh=views.add(source,{travel:.35,visibleFrom(){checks++;return true;}});
  function update(fov,turn){
    camera.fov=fov;camera.rotation.y=-turn*Math.PI/180;
    camera.updateProjectionMatrix();camera.updateMatrixWorld();views.update(camera);
  }
  update(60,0);
  const first=checks;
  assert.equal(mesh.count,1);
  update(60.6,.15);
  assert.equal(checks,first);
  update(62.5,1.4);
  assert.ok(checks>first);
  assert.equal(mesh.count,2);
  update(22,0);
  assert.equal(mesh.count,1);
  update(60,0);
  const before=checks;
  camera.far=40;
  update(60,0);
  assert.equal(mesh.count,0);
  assert.equal(checks,before);
});
