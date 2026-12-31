import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Euler,Matrix4,PerspectiveCamera,Quaternion,Scene,Vector3} from '../vendor/three.module.js';
import {GLTFLoader} from '../vendor/addons/loaders/GLTFLoader.js';
import {bodySections,holdFov,holdPitch,makeCradle,makeTackleHands} from '../js/fishing/pool/cradle.js';
import {sceneAtBank} from '../js/fishing/pool/scene.js';
import {Angling} from '../js/fishing/pool/game.js';
import {conditions} from '../js/wilderness/angler.js';
import {prepareGrip} from '../js/fishing/pool/grip.js';

const rig=readFile(new URL('../data/fishing/angler-hand.glb',import.meta.url))
  .then(bytes=>new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),''))
  .then(prepareGrip);
const pose=(length,kind=length<20?'catfish':'rainbow')=>({kind,length,phase:'landed',lift:1,time:1.6});

// Take a point in the hand back through the fish's YXZ rotation and
// belly bow. Measure perpendicular distance to the nearest of 24 faces.
const inverse=new Quaternion().setFromEuler(new Euler(-.022,-Math.PI/2,-.12,'YXZ')).invert();
function distance(p,length,native){
  const {x,y,z}=p.applyQuaternion(inverse),s=.39-z/length;
  if(s<0 || s>.828)return Infinity;
  const table=bodySections(native);
  const j=table.findIndex(row=>row[0]>s);
  const [a,r1,h1]=table[j-1],[b,r2,h2]=table[j];
  const t=(s-a)/(b-a),width=length*(r1+t*(r2-r1)),height=length*(h1+t*(h2-h1));
  const u=x/width,v=(y+.123*z*z/length)/height,step=Math.PI/12;
  const angle=step*(Math.floor(Math.atan2(v,u)/step)+.5);
  const c=Math.cos(angle),d=Math.sin(angle);
  return (u*c+v*d-Math.cos(step/2))/Math.hypot(c/width,d/height);
}

function contact(root,distanceToSurface){
  root.updateMatrixWorld(true);
  const hand=root.getObjectByProperty('isSkinnedMesh',true);
  const {position,skinIndex,detail}=hand.geometry.attributes;
  const digits=['Thumb3','Index3','Middle3','Ring3','Little3'];
  const ids=hand.skeleton.bones.map(b=>digits.indexOf(b.name));
  const pad=digits.map(()=>Infinity),p=new Vector3();
  let skin=Infinity,palm=Infinity,underneath=0;
  for(let j=0;j<position.count;j++){
    hand.getVertexPosition(j,p).applyMatrix4(hand.matrixWorld);
    const below=p.y<0,part=detail.getW(j),id=ids[skinIndex.getX(j)];
    const gap=distanceToSurface(p);
    skin=Math.min(skin,gap);
    if(part===0)palm=Math.min(palm,gap);
    if(id>=0 && part===1)pad[id]=Math.min(pad[id],gap);
    if(below && id!==0 && gap<.002)underneath++;
  }
  return {skin,palm,pad,underneath};
}

test('a broad palm and wrist support the fish without stretching the model',async()=>{
  const mesh=(await rig).scene.getObjectByProperty('isSkinnedMesh',true);
  const {position,detail}=mesh.geometry.attributes;
  // Measure bind geometry in metres. Guard both width and thickness,
  // since a wrist can look fine face on but disappear side on.
  function section(y){
    const x=[],z=[];
    for(let i=0;i<position.count;i++){
      if(Math.abs(position.getY(i)-y)>.005 || detail.getW(i)!==0)continue;
      x.push(position.getX(i));
      z.push(position.getZ(i));
    }
    return [Math.max(...x)-Math.min(...x),Math.max(...z)-Math.min(...z)];
  }
  const [wrist,depth]=section(0),[palm]=section(.075);
  assert.ok(wrist>.067 && wrist<.08 && depth>.047 && depth<.061);
  assert.ok(palm>.093 && palm<.114 && wrist/palm>.64);
});

test('each hold seats the thumb against the flank and supports the belly from below',async()=>{
  const cradle=makeCradle(await rig);
  for(const cm of [14,16.5,19,22,24,28.5,34,34.5,35,38.5,44.5,47,54,59,65,67]){
    const s=pose(cm),group=cradle.update(s,1.8,1.6,false);
    const names=cm<20?['Left hand']:cm<34.5?['Right hand']:['Left hand','Right hand'];
    assert.deepEqual(group.children.map(hand=>hand.name),names);
    assert.equal(group.userData.pads.length,6);
    for(const hand of group.children){
      const at=cm+' cm '+hand.name;
      const {pad,skin,palm,underneath}=contact(hand,p=>distance(p,cm/100,cm<20));
      const wrist=hand.getObjectByName('Palm').position;
      assert.ok(wrist.y<0 && wrist.z>0,at+' wrist on the angler side');
      assert.ok(Math.abs(hand.scale.x)===hand.scale.y && hand.scale.y===hand.scale.z);
      assert.ok(skin>-.002,at+' intrusion '+1000*skin+' mm');
      assert.ok(Math.abs(pad[0])<.001,at+' thumb contact '+1000*pad[0]+' mm');
      // Spread the weight across the palm and base of the fingers.
      // A relaxed fingertip on the far side need not touch the fish.
      assert.ok(palm<.003 && underneath>20,at+' unsupported belly');
    }
  }
  cradle.dispose();
});

test('the exact fish can be fitted offscreen and raised without recreating the meshes',async()=>{
  const cradle=makeCradle(await rig);
  const length=.3456;
  assert.ok(cradle.fit('brown',length));
  const {group}=cradle;
  assert.equal(group.visible,false);
  const hands=group.children.slice();
  assert.equal(hands.length,2);
  assert.equal(cradle.fit('brown',length),false);
  const fight={...pose(35,'brown'),phase:'fight',lift:0};
  cradle.update(fight,1.8,1.55,false,length);
  assert.equal(group.visible,false);
  const landed=pose(35,'brown');
  cradle.update(landed,1.8,1.55,false,length);
  assert.equal(group.visible,true);
  hands.forEach((h,i)=>assert.equal(h,group.children[i]));
  cradle.update({...fight,phase:'aim'},1.8,1.55,false);
  assert.equal(group.visible,false);
  assert.ok(cradle.fit('brown',length));
  cradle.dispose();
});

test('a seated grip follows the forearm without folding the wrist sideways',async()=>{
  const cradle=makeCradle(await rig);
  const straight=new Vector3(0,-1,0);
  for(const cm of [14,19,22,24,28,32.5,34,35,39,49.5,54,60,65,67]){
    const group=cradle.update(pose(cm),1.8,1.6,false);
    for(const hand of group.children){
      // Both bones face down their local +Y. With a straight wrist the
      // forearm points back along the palm towards the elbow.
      const arm=hand.getObjectByName('Forearm');
      assert.equal(arm.parent.name,'Palm');
      const axis=new Vector3(0,1,0).applyQuaternion(arm.quaternion);
      const angle=axis.angleTo(straight)*180/Math.PI;
      assert.ok(angle<40,`${cm} cm ${hand.name} wrist folded ${angle.toFixed(1)} degrees`);
    }
  }
  cradle.dispose();
});

test('the release keeps its starting pose, then relaxes the fingers without detaching either sleeve',async()=>{
  const cradle=makeCradle(await rig);
  for(const length of [14,31,35,54,65]){
    const s=pose(length,length===14?'catfish':'brown');
    const group=cradle.update(s,1.8,1.5,false);
    const hands=group.children.slice(),pos=group.position.clone(),q=group.quaternion.clone();
    const wrists=hands.map(h=>h.getObjectByName('Palm').position.clone());
    const elbows=hands.map(h=>h.getObjectByName('Sleeve').matrix.clone());
    Object.assign(s,{phase:'release',holdTime:s.time,time:0});
    cradle.update(s,1.8,1.5,false);
    assert.deepEqual(group.position,pos);
    assert.ok(group.quaternion.equals(q));
    for(const lift of [.68,.37]){
      s.lift=lift;
      cradle.update(s,1.8,1.5,false);
      hands.forEach((h,i)=>{
        assert.equal(h,group.children[i]);
        const {pad:gaps}=contact(h,p=>distance(p,length/100,length===14));
        assert.ok(gaps.every(gap=>gap>0),length+' cm, open grip '+gaps);
        assert.deepEqual(h.getObjectByName('Palm').position,wrists[i]);
        assert.deepEqual(h.getObjectByName('Sleeve').matrix,elbows[i]);
      });
    }
    cradle.update(s,1.8,1.5,true);
    assert.equal(group.userData.open,0);
  }
  cradle.dispose();
});

test('the held fish fits portrait and ultrawide without placing it out in the lake',async()=>{
  const cradle=makeCradle(await rig);
  for(const cm of [14,29,35,65]){
    for(const aspect of [390/844,1,16/9,21/9]){
      const group=cradle.update(pose(cm),1.8,aspect,true);
      const camera=new PerspectiveCamera(holdFov(aspect),aspect,.075,10);
      camera.position.y=1.8;
      camera.rotation.x=-holdPitch;
      camera.updateMatrixWorld();
      group.updateMatrixWorld();
      assert.ok(group.position.distanceTo(camera.position)<1);
      for(const t of [-.39,.61]){
        const pt=new Vector3(t*cm/100,0,0).applyMatrix4(group.matrixWorld).project(camera);
        assert.ok(Math.abs(pt.x)<.95 && Math.abs(pt.y)<.55);
      }
    }
  }
  cradle.dispose();
});

test('the cork stays seated through a cast and the winding hand closes on the knob',async()=>{
  const hands=makeTackleHands(await rig);
  for(const flex of [0,.5,1,1.5,2]){
    hands.cork.flex(flex);
    const {pad,palm,skin}=contact(hands.cork.root,({x,y,z})=>
      Math.hypot(x,z)-.0115-.001*Math.max(0,Math.min(1,(y-.05)/.24)));
    assert.ok(skin>-.0016 && palm<.001);
    assert.ok(pad[0]<.001 && pad[3]<.001 && pad[4]<.001);
    if(flex<=1)assert.ok(pad.every(d=>d<.0015));
    if(flex===2)assert.ok(pad[1]>.006,'index finger lets the line go');
    hands.reel.flex(flex);
    const knob=contact(hands.reel.root,({x,y,z})=>Math.hypot(Math.max(0,Math.abs(x)-.009),y,z)-.0073);
    assert.ok(knob.skin>-.001);
    if(flex<=1)assert.ok(knob.pad[0]<.001 && knob.pad[1]<.001);
    if(flex===2)assert.ok(knob.pad[0]>.003 && knob.pad[1]>.01);
  }
});

async function tackleStage(){
  const bank={point:(d,x)=>({x,y:917,z:-d}),mid:6.5,eye:918.8,level:917,spread:6.5*.36,heading:0};
  const lake={sourceId:4554,outline:[[-25,5.5],[25,-5.5],[25,90],[-25,90]],worldY:917};
  const world={sampleWaterLevel:(x,z)=>z<-.05-x*.22?917:undefined,sampleHeight:()=>917,
    lakes:[lake],meta:{nx:1,ny:1,cell:1}};
  const game=new Angling({world,bank,angler:conditions('Near Toreadora',0,{hour:6.4}),seed:9});
  const scene=new Scene();
  const camera=new PerspectiveCamera(56,1.6,.075,10);
  camera.position.y=bank.eye;
  camera.rotation.x=-.22;
  camera.updateMatrixWorld();
  const stage=sceneAtBank({scene,game,camera,software:false,rig:await rig});
  const rod=game.rod,knob=rod.handle.children[1],winding=rod.root.getObjectByName('Reel grip');
  const update=()=>{
    game.pose();
    stage.update(1.6);
    scene.updateMatrixWorld(true);
  };
  return {rod,knob,winding,update,stage,game,scene,camera};
}

test('the winding hand follows the knob through a turn, then stops when the drag pays out',async()=>{
  const {rod,knob,winding,update,stage,game,scene}=await tackleStage();
  update();
  assert.equal(winding.visible,false);
  game.state.phase='wait';
  // Check the actual capsule during approach as well as the seated
  // pose. In the knob's frame the spindle runs along local Y.
  for(let i=0;i<18;i++){
    game.school.time+=1/50;
    update();
    const toKnob=new Matrix4().copy(knob.matrixWorld).invert();
    const {skin}=contact(winding,p=>{
      p.applyMatrix4(toKnob);
      return Math.hypot(p.x,Math.max(0,Math.abs(p.y)-.0079),p.z)-.0064;
    });
    assert.ok(skin>-.001,'thumb crossed the knob by '+(-1000*skin)+' mm');
  }
  assert.ok(winding.visible);
  const wrist=winding.getObjectByName('Palm');
  const rest=wrist.getWorldPosition(new Vector3());
  const axis=new Vector3(0,1,0).transformDirection(wrist.matrixWorld);
  const spool=rod.root.getObjectByName('Spool');
  for(let j=1;j<=12;j++){
    game.gear.turns=j*7/12;
    update();
    const offset=knob.getWorldPosition(new Vector3());
    assert.ok(winding.worldToLocal(offset).length()<1e-6);
    assert.ok(new Vector3(0,1,0).transformDirection(wrist.matrixWorld).dot(axis)>.95);
    if(j===6)assert.ok(wrist.getWorldPosition(new Vector3()).distanceTo(rest)>.05);
  }
  assert.ok(wrist.getWorldPosition(new Vector3()).distanceTo(rest)<1e-5);
  const crank=rod.crankAngle;
  game.gear.turns-=.23;
  update();
  assert.equal(rod.crankAngle,crank);
  assert.ok(Math.abs(spool.rotation.x)>1);
  game.reduced=true;
  game.gear.turns+=.37;
  update();
  assert.equal(rod.crankAngle,crank);
  stage.dispose();
  assert.equal(scene.children.length,0);
});

test('surface spray clears the bent sleeve without blanking open water',async()=>{
  const {stage,game,update,camera,winding}=await tackleStage();
  game.state.phase='wait';
  game.school.time+=1;
  update();
  const mask=[];
  const ctx={save(){},restore(){},beginPath(){},moveTo(){},fill(){},arc(x,y,r){mask.push({x,y,r});}};
  assert.ok(stage.paintRod(ctx,960,600));
  const covered=(x,y)=>mask.some(dot=>Math.hypot(x-dot.x,y-dot.y)<=dot.r);
  assert.ok(!covered(480,220));
  // Sample the actual projected cloth, including the far end which
  // curves away from the straight forearm bone.
  const sleeve=winding.getObjectByName('Sleeve');
  const p=new Vector3(),vertices=sleeve.geometry.attributes.position;
  let inFrame=0,hidden=0;
  for(let i=0;i<vertices.count;i+=7){
    p.fromBufferAttribute(vertices,i).applyMatrix4(sleeve.matrixWorld).project(camera);
    if(Math.abs(p.x)>1 || Math.abs(p.y)>1 || Math.abs(p.z)>1)continue;
    inFrame++;
    if(covered((1+p.x)*480,(1-p.y)*300))hidden++;
  }
  assert.ok(inFrame>0 && hidden/inFrame>.95);
  stage.dispose();
});

test('the rod lowers before the lift and returns on the next cast, respecting reduced motion',async()=>{
  const {rod,stage,game,update}=await tackleStage();
  const {root}=rod,s=game.state;
  update();
  const start=game.gear.tip.clone();
  const high=root.getWorldPosition(new Vector3()).y;
  Object.assign(s,pose(42),{time:.08,lift:.08/.54});
  update();
  assert.ok(root.visible && root.getWorldPosition(new Vector3()).y<high-.12);
  Object.assign(s,{time:.25,lift:.25/.54});
  update();
  assert.ok(!root.visible);
  Object.assign(s,{phase:'release',lift:0});
  update();
  assert.ok(!root.visible);
  Object.assign(s,{phase:'aim',time:0});
  update();
  assert.ok(root.visible && game.gear.tip.distanceTo(start)<1e-6);
  game.reduced=true;
  Object.assign(s,pose(42),{time:0});
  update();
  assert.ok(!root.visible);
  stage.dispose();
});
