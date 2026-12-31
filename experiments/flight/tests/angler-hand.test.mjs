import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Euler,PerspectiveCamera,Quaternion,Vector3} from '../vendor/three.module.js';
import {GLTFLoader} from '../vendor/addons/loaders/GLTFLoader.js';
import {bodySections,holdFov,holdPitch,makeCradle} from '../js/fishing/pool/cradle.js';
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

function padGaps(root,length,native){
  root.updateMatrixWorld(true);
  const hand=root.getObjectByProperty('isSkinnedMesh',true);
  const {position,skinIndex,detail}=hand.geometry.attributes;
  const digits=['Thumb3','Index3','Middle3','Ring3','Little3'];
  const ids=hand.skeleton.bones.map(b=>digits.indexOf(b.name));
  const pad=digits.map(()=>Infinity),p=new Vector3();
  for(let j=0;j<position.count;j++){
    const id=ids[skinIndex.getX(j)];
    if(id<0 || detail.getW(j)!==1)continue;
    hand.getVertexPosition(j,p).applyMatrix4(hand.matrixWorld);
    pad[id]=Math.min(pad[id],distance(p,length,native));
  }
  return pad;
}

test('the loaded hand rig keeps each pad seated across the four size-dependent grips',async()=>{
  const cradle=makeCradle(await rig);
  for(const cm of [14,16.5,19,24,28.5,34,35,38.5,47,54,59,65]){
    const s=pose(cm),group=cradle.update(s,1.8,1.6,false);
    const names=cm<20?['Left hand']:cm<35?['Right hand']:['Left hand','Right hand'];
    assert.deepEqual(group.children.map(hand=>hand.name),names);
    assert.equal(group.userData.pads.length,6);
    for(const hand of group.children){
      const gaps=padGaps(hand,cm/100,cm<20);
      for(const gap of gaps)assert.ok(gap>-.002 && gap<.001,cm+' cm '+hand.name+' at '+1000*gap+' mm');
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
        const gaps=padGaps(h,length/100,length===14);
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
