import {BufferAttribute,Quaternion,Vector3,Vector4,MathUtils} from '../../../vendor/three.module.js';
import {clone} from '../../../vendor/addons/utils/SkeletonUtils.js';

// Only request the hand on entering the rod view. The player can cast
// immediately. Pick the mesh once per catch, even on a slow connection.
let request,template;
export function preloadGrip(){
  if(typeof document==='undefined')return;
  request??=import('../../../vendor/addons/loaders/GLTFLoader.js').then(async({GLTFLoader})=>{
    const url=new URL('../../../data/fishing/angler-hand.glb',import.meta.url);
    template=prepareGrip(await new GLTFLoader().loadAsync(url.href));
  }).catch(()=>{request=null;}); // Keep the local mesh if the model is unavailable.
  return request;
}

const fingers=['Thumb','Index','Middle','Ring','Little'];

// Each Blender action contains local joint rotations for a continuous
// range of sizes. For a catch, sample once at the fish length in metres.
// The two tackle actions use 0–0.2 s for pressure and release.
export function prepareGrip({scene,animations}){
  const clips={};
  for(const clip of animations){
    clips[clip.name]=clip.tracks.map(track=>{
      const [bone,property]=track.name.split('.');
      return {bone,property,curve:track.createInterpolant()};
    });
  }
  const mesh=scene.getObjectByProperty('isSkinnedMesh',true);
  const {uv,uv1}=mesh.geometry.attributes;
  const detail=new BufferAttribute(new Float32Array(uv.count*4),4);
  for(let i=0;i<uv.count;i++)detail.setXYZW(i,uv.getX(i),uv.getY(i),uv1.getX(i),uv1.getY(i));
  mesh.geometry.setAttribute('detail',detail);
  mesh.geometry.deleteAttribute('uv');
  mesh.geometry.deleteAttribute('uv1');
  return {scene,clips};
}

// One right hand in metres, mirrored for the other side. Keep the
// template immutable so a newly fitted catch can never move the rod.
function fitHand(model,role,time,side,scale,offset,material,shade,makeSleeve,contacts,cover){
  const root=clone(model.scene);
  const hand=root.getObjectByProperty('isSkinnedMesh',true);
  const bones=Object.fromEntries(hand.skeleton.bones.map(b=>[b.name,b]));
  const tracks=model.clips[role];
  function sample(at){
    for(const {bone,property,curve} of tracks)bones[bone][property].fromArray(curve.evaluate(at));
  }
  sample(time);
  const forearm=bones.Palm.quaternion.clone().multiply(bones.Forearm.quaternion);
  const axis=new Vector3(0,1,0).applyQuaternion(forearm);
  const across=new Vector3(1,0,0).applyQuaternion(forearm);
  const wrist=bones.Palm.position.clone().addScaledVector(axis,-.002);
  root.add(makeSleeve(wrist,axis,across,cover));
  root.scale.set(side*scale,scale,scale);
  // Turn the right wrist under the cork. Its cylindrical resting
  // surface is unchanged, and the contact shading follows the turn.
  if(role==='cork')root.rotation.y=.49;
  if(offset)root.position.copy(offset);
  root.updateMatrixWorld(true);
  hand.material=material;
  hand.frustumCulled=false;
  hand.geometry=hand.geometry.clone();
  const {position,color}=hand.geometry.attributes,point=new Vector3();
  for(let i=0;i<position.count;i++){
    hand.getVertexPosition(i,point).applyMatrix4(hand.matrixWorld);
    if(contacts && i%5===0)contacts.push(point.x,point.y,point.z);
    const occlusion=shade(point)*(.36+.64*MathUtils.smoothstep(position.getY(i),-.01,.022));
    color.setXYZ(i,color.getX(i)*occlusion,color.getY(i)*occlusion,color.getZ(i)*occlusion);
  }
  return {root,bones,hand,sample};
}

// Frames 0, 10 and 20 hold the grip under load, relaxed and open.
// Only the fingers move. The wrists and cuffs stay registered to the
// cork and knob, even at a standstill or after a change of input.
export function tackleGrip(role,material,makeSleeve,contacts,model=template){
  if(!model?.clips.cork || !model.clips.reel)return;
  const rod=role==='cork';
  const shade=({x,y,z})=>{
    const gap=rod ? Math.hypot(x,z)-.012 : Math.hypot(Math.max(0,Math.abs(x)-.009),y,z)-.0073;
    return .43+.57*MathUtils.smoothstep(gap,-.001,.017);
  };
  const cover=[];
  const {root,hand,bones,sample}=fitHand(model,role,0,rod?1:-1,1,null,material,shade,makeSleeve,contacts,cover);
  root.name=rod?'Rod grip':'Reel grip';
  // Small spheres under the skin and cuff hide distant water marks.
  // Their centres never move relative to the handle during a turn.
  for(const [name,y,r] of [
    ['Palm',0,.038],['Palm',.042,.045],['Index1',0,.028],['Little1',0,.023],
    ['Middle2',.007,.035],['Thumb3',.007,.017]
  ]){
    const p=new Vector3(0,y,0).applyMatrix4(bones[name].matrixWorld);
    cover.push({p:root.worldToLocal(p),r});
  }
  let previous=0;
  return {root,cover,flex(amount){
    if(previous===amount)return;
    previous=amount;
    hand.userData.flex=amount;
    sample(amount*.1);
  }};
}

export function poseGrip(plan,material,pads,shade,makeSleeve,model=template){
  if(!model)return;
  const {length,native,side,scale,palm,solo}=plan;
  const role=native?'native':solo?'solo':side<0?'belly':'tail';
  const offset=new Vector3(palm.x,palm.y+palm.radius,0);
  const {root,bones}=fitHand(model,role,length,side,scale,offset,material,shade,makeSleeve);
  const hinges=[],point=new Vector3();
  // Swing the thumb toward the angler in the plane of the water.
  // Convert to the palm's frame so mirrored hands roll away together.
  const liftAxis=new Vector3(.36,1,0).normalize()
    .applyQuaternion(bones.Palm.quaternion.clone().invert());
  for(const [i,name] of fingers.entries()){
    // The point halfway along the last pad casts the contact shadow.
    if(solo || native || i===0 || i===2 || i===3){
      const inset=[.0165,.0157,.017,.0166,.0145][i];
      point.set(0,inset,0).applyMatrix4(bones[name+'3'].matrixWorld);
      const radius=[.011,.0095,.010,.009,.008][i]*scale;
      pads.push(new Vector4(point.x,point.y,point.z,radius).multiplyScalar(1/length));
    }
    for(let j=0;j<3;j++){
      const bone=bones[name+(j+1)];
      const seated=bone.quaternion.clone();
      const relaxed=seated.clone();
      if(i===0 && j===0){
        relaxed.premultiply(new Quaternion().setFromAxisAngle(liftAxis,.205));
      }else{
        const amount=i===0?(j===1?.085:.048):[.067,.14,.12][j]*(1.08-.039*i);
        relaxed.multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-amount));
      }
      hinges.push({bone,seated,relaxed,lead:[.72,.12,-.22,-.26,-.13][i]});
    }
  }
  return {root,flex(open){
    // Let the thumb lift first. The fingers supporting the belly stay
    // cupped a moment longer. Both endpoints still exactly match.
    for(const {bone,seated,relaxed,lead} of hinges){
      bone.quaternion.slerpQuaternions(seated,relaxed,open+lead*open*(1-open));
    }
  }};
}
