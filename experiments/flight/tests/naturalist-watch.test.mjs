import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from '../vendor/three.module.js';
import {createBird,neutralPose} from '../js/birds.js';
import {barkSearch} from '../js/avifauna/climbing.js';
import {chooseCrop,holdAim} from '../js/watch-framing.js';
import {fieldSubjects,photoRegion} from '../js/photo-wildlife.js';

const names=['crimson-woodpecker','bar-bellied-woodpecker','powerful-woodpecker'];
const frame={x:.1,y:.08,width:.8,height:.84};
function setup(id,angle){
  const model=createBird(id),sp=model.profile;
  model.group.position.set(11312.43,773.5,5387.938);
  model.apply({...neutralPose(),...barkSearch(sp,.088,false)});
  model.group.updateMatrixWorld();
  const center=model.group.position.clone();
  const target={model,sp,slot:{bark:true},mode:'perch',x:center.x,y:center.y,z:center.z};
  center.y+=model.restBodyY;
  const d=Math.min(4.5,Math.max(.7,sp.length*4.6,sp.halfSpan*3.2));
  const camera=new PerspectiveCamera(20.1,1.53,.055,320);
  camera.position.set(-Math.sin(angle)*d,d*.36,Math.cos(angle)*d).add(center);
  camera.lookAt(center);camera.updateMatrixWorld();
  const direction=camera.getWorldDirection(new Vector3());
  const opening={heading:Math.atan2(direction.x,-direction.z),pitch:Math.asin(direction.y),zoom:3};
  const view={...opening,opening,trackedAnimal:target,track:()=>center,studyId:id};
  function zoom(value){
    chooseCrop(view,camera,value);
    view.zoom=value;
    camera.rotation.set(view.pitch,-view.heading,0,'YXZ');
    camera.fov=Math.atan(Math.tan(28*Math.PI/180)/(value*frame.height))*360/Math.PI;
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  const wildlife={enabled:true,targets:()=>[target],describe:()=>({species:{id},activity:'clinging to a tree'})};
  const options={camera,wildlife,lagoon:{photoTargets:()=>[]}};
  const subject=()=>[...fieldSubjects(options)][0];
  return {view,camera,model,sp,target,center,subject,zoom};
}

test('the face of every clinging woodpecker can nominate a crop when the breast leaves the image',()=>{
  for(const id of names){
    const {view,camera,model,sp,center,subject,zoom}=setup(id,id===names[0]?-1.52:1.02);
    const where=camera.position.clone();
    assert.ok(subject().center.equals(center));
    zoom(6);zoom(12);zoom(24);
    assert.ok(view.closeCrop,id);
    assert.ok(where.equals(camera.position));
    assert.equal(photoRegion({radius:sp.length,center},camera,frame),null);
    const s=subject(),area=photoRegion(s,camera,frame);
    assert.ok(area&&Math.abs(area.x-.5)<.32&&Math.abs(area.y-.5)<.32,id);
    assert.equal(s.objects[0],model.group);
    const held=camera.quaternion.clone();
    model.apply({...neutralPose(),...barkSearch(sp,.333)});
    model.group.updateMatrixWorld();
    zoom(36);
    assert.ok(held.angleTo(camera.quaternion)<1e-6);
    zoom(3);
    assert.equal(view.pitch,view.opening.pitch);
    assert.ok(Math.abs(view.heading-view.opening.heading)<1e-9);
    model.group.visible=false;
    assert.equal(subject(),undefined);
  }
});

test('manual composition, open exploration and a departed subject retain the original aim',()=>{
  for(const choice of ['pan','free','flight','offscreen']){
    const {view,target,zoom}=setup(names[0],-1.52);
    if(choice==='pan'){zoom(6);holdAim(view);view.pitch=-.47;view.heading=.82;}
    if(choice==='free')delete view.studyId;
    if(choice==='flight')target.mode='air';
    if(choice==='offscreen')target.model.group.position.x+=15;
    const {pitch,heading}=view;
    zoom(24);
    assert.equal(view.pitch,pitch);assert.equal(view.heading,heading);
    assert.ok(!view.closeCrop);
  }
});

