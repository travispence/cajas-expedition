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
// range of sizes. The time coordinate is fish length in metres. Sample
// once on landing, including the exact wrist location under the cuff.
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

// Mirror one right-hand skeleton. The opposite wrist faces up under the
// belly and uses an independent pose. The forearm joint drives the cuff.
export function poseGrip(plan,material,pads,shade,makeSleeve,model=template){
  if(!model)return;
  const {length,native,side,scale,palm,solo}=plan;
  const role=native?'native':solo?'solo':side<0?'belly':'tail';
  const root=clone(model.scene);
  const hand=root.getObjectByProperty('isSkinnedMesh',true);
  const bones=Object.fromEntries(hand.skeleton.bones.map(b=>[b.name,b]));
  for(const {bone,property,curve} of model.clips[role]){
    bones[bone][property].fromArray(curve.evaluate(length));
  }
  const forearm=bones.Palm.quaternion.clone().multiply(bones.Forearm.quaternion);
  const axis=new Vector3(0,1,0).applyQuaternion(forearm);
  const across=new Vector3(1,0,0).applyQuaternion(forearm);
  const wrist=bones.Palm.position.clone().addScaledVector(axis,side<0 ? .002 : .009);
  root.add(makeSleeve(wrist,axis,across));
  root.scale.set(side*scale,scale,scale);
  root.position.set(palm.x,palm.y+palm.radius,0);
  root.updateMatrixWorld(true);
  hand.material=material;
  hand.frustumCulled=false;
  hand.geometry=hand.geometry.clone();
  const {position,color}=hand.geometry.attributes,point=new Vector3();
  for(let i=0;i<position.count;i++){
    hand.getVertexPosition(i,point).applyMatrix4(hand.matrixWorld);
    const occlusion=shade(point)*(.38+.62*MathUtils.smoothstep(position.getY(i),-.014,.017));
    color.setXYZ(i,color.getX(i)*occlusion,color.getY(i)*occlusion,color.getZ(i)*occlusion);
  }

  const hinges=[];
  for(const [i,name] of fingers.entries()){
    // The point halfway along the last pad casts the contact shadow.
    if(side>0 || i===0){
      const inset=[.0165,.0157,.017,.0166,.0145][i];
      point.set(0,inset,0).applyMatrix4(bones[name+'3'].matrixWorld);
      const radius=[.011,.0095,.010,.009,.008][i]*scale;
      pads.push(new Vector4(point.x,point.y,point.z,radius).multiplyScalar(1/length));
    }
    for(let j=0;j<3;j++){
      const bone=bones[name+(j+1)];
      const seated=bone.quaternion.clone();
      const relaxed=seated.clone();
      if(side>0 && i===4){
        // The tucked small finger clears the back of the fish.
        if(j===0){
          const away=new Vector3(-.13,.17,0).applyQuaternion(bones.Palm.quaternion.clone().invert());
          relaxed.premultiply(new Quaternion().setFromAxisAngle(away.normalize(),.21));
        }
      }else{
        const amount=i===0?[.11,.10,.14][j]:[.074,.17,.15][j]*(1.08-.039*i);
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
