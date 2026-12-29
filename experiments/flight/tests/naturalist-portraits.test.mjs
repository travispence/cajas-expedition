import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera,Vector3,Matrix4} from '../vendor/three.module.js';
import {createBird,SPECIES,neutralPose} from '../js/birds.js';
import {world} from '../js/bird-valley.js';
import {createWildlife} from '../js/wildlife.js';
import {hornBill,facePatch} from '../js/avifauna/anatomy.js';
import {createJay} from '../js/montane/jay.js';
import {createGuan} from '../js/montane/guan.js';

const face=bird=>bird.group.getObjectByName('Head').children.find(p=>p.name==='Head');
const beakReach=g=>{
  const a=g.attributes.position;
  let z=Infinity;
  for(let i=0;i<a.count;i++)z=Math.min(z,a.getZ(i));
  return -z;
};

test('the moving head gains resolution and both scales retain the same bill reach, joint and morph channels',t=>{
  let count=0,max=0,added=0;
  for(const [id,sp] of Object.entries(SPECIES)){
    for(let v=0;v<(sp.variants?.length||1);v++){
      const bird=createBird(id,v),mesh=face(bird),small=mesh.geometry;
      const pose={...neutralPose(),bodyPitch:sp.stance,headPitch:-.47,blink:.71};
      bird.apply(pose);bird.group.updateMatrixWorld();
      const matrix=mesh.matrixWorld.clone(),morph=mesh.morphTargetInfluences?.slice();
      if(!bird.portrait(true))continue;
      const g=mesh.geometry;
      max=Math.max(max,g.index.count/3);
      assert.notEqual(small,g,id);
      assert.ok(g.index.count>=small.index.count,id);
      assert.ok(Math.abs(beakReach(g)-beakReach(small))<.000002,id);
      assert.equal(g.morphTargetsRelative,small.morphTargetsRelative,id);
      assert.equal(g.morphAttributes.position?.length,small.morphAttributes.position?.length,id);
      for(const a of [...Object.values(g.attributes),...g.morphAttributes.position??[]]){
        assert.equal(a.count,g.attributes.position.count,id);
        assert.ok(a.array.every(Number.isFinite),id);
      }
      assert.ok(g.index.array.every(i=>i<g.attributes.position.count),id);
      bird.apply(pose);bird.group.updateMatrixWorld();
      assert.deepEqual(mesh.morphTargetInfluences,morph,id);
      assert.ok(mesh.matrixWorld.equals(matrix),id);
      const twin=createBird(id,v);
      assert.equal(face(twin).geometry,small);
      twin.portrait(true);assert.equal(face(twin).geometry,g);
      assert.equal(bird.portrait(false),false);
      assert.equal(mesh.geometry,small);
      assert.equal(face(twin).geometry,g);
      added+=(g.index.count-small.index.count)/3;
      count++;
    }
  }
  t.diagnostic(count+' portraits · mean '+Math.round(added/count)+' added triangles · largest head '+max);
  assert.ok(count>132);
});

test('the detailed portrait follows projected size without oscillating between scales or lifting off a perch',t=>{
  const site={...world,sampleHeight:()=>0,sampleWater:()=>false,
    perchesNear:()=>[{x:0,z:0,kind:'tree',height:3,id:'tip',treeName:'montane tree',
      points:[{x:-1,y:3,z:0}]}]};
  const life=createWildlife(new Scene(),site,{autoPopulate:false,condors:false});
  t.after(()=>life.dispose());
  const [b]=life.spawnGroup('bar-bellied-woodpecker',0,0,{rng:()=>.67,r:.12,cell:{props:[],birds:[]}});
  const camera=new PerspectiveCamera(36,1.53,.055,320);
  const height=800,position=new Vector3(b.x,b.y,b.z),start=face(b.model).geometry;
  life.pin(b);life.setCalm(true);
  function change(radius){
    const distance=height*.5*b.sp.head.r*camera.projectionMatrix.elements[5]/radius;
    camera.position.copy(position);camera.position.z+=distance;
    camera.lookAt(position);camera.updateMatrixWorld();
    life.update(0,0,{observer:{x:8,y:3,z:-1},camera,height,atmosphere:'golden'});
    assert.ok(b.visible&&position.distanceTo(b.model.group.position)<1e-5);
    return face(b.model).geometry;
  }
  assert.equal(change(19),start);
  const high=change(25);
  assert.notEqual(high,start);
  assert.equal(change(19),high);
  assert.equal(change(15),start);
  assert.equal(change(260),high);
});


test('a portrait bill arches over the cone, keeps its point and is rooted inside the face',()=>{
  for(const [length,r] of [[.017,.0095],[.030,.0083],[.007,.0055],[.014,.0028]]){
    const g=hornBill({length,r,color:0xe8c340}),p=g.attributes.position;
    let tip=0,root=0,wide=0,crown=0;
    for(let i=0;i<p.count;i++){
      tip=Math.max(tip,-p.getZ(i));root=Math.max(root,p.getZ(i));wide=Math.max(wide,Math.abs(p.getX(i)));
      if(Math.abs(-p.getZ(i)-.42*length)<1e-7)crown=Math.max(crown,p.getY(i));
    }
    assert.ok(Math.abs(tip-length)<1e-7);
    assert.ok(Math.abs(root-.34*r)<1e-7);
    assert.ok(wide<=r);
    // Halfway along, a straight cone would already have lost .42 of its depth.
    assert.ok(crown>.58*r,`${crown/r}`);
    assert.equal(g.userData.ink.length,p.count);
    assert.ok([...p.array,...g.attributes.normal.array].every(Number.isFinite));
  }
});

test('coloured patches lie on the cheek at both scales, mirrored and facing outward',()=>{
  const sp=SPECIES['cinereous-conebill'],at=()=>null;
  for(const portrait of [false,true]){
    const [left,right]=[-1,1].map(side=>facePatch({sp,at,portrait},side,[.521,-.21,.083,.524,.08],0xffffff).geometry);
    const a=left.attributes,b=right.attributes;
    for(let i=0;i<a.position.count;i++){
      assert.ok(Math.abs(a.position.getX(i)+b.position.getX(i))<1e-6);
      assert.ok(b.position.getX(i)>.3&&b.position.getX(i)<.9);
      assert.ok(b.normal.getX(i)>.3&&a.normal.getX(i)<-.3);
    }
  }
});

test('owl portraits keep both facial discs on their own side of the bill and close to the skull',()=>{
  for(const id of ['andean-pygmy-owl','white-throated-screech-owl','paramo-horned-owl','rufous-banded-owl']){
    const bird=createBird(id),mesh=face(bird);
    assert.equal(bird.portrait(true),true,id);
    const g=mesh.geometry,p=g.attributes.position,{r,up,forward}=bird.profile.head;
    let left=0,right=0,width=0;
    for(let i=0;i<p.count;i++){
      const y=(p.getY(i)-up)/r;
      if(Math.abs(y-.065)>.4)continue;
      width=Math.max(width,Math.abs(p.getX(i))/r);
      p.getX(i)<0?left++:right++;
    }
    // The old plates reached 1.1 head radii to either side.
    assert.ok(width<1.045,id+' '+width);
    assert.ok(Math.abs(left-right)<.06*(left+right),id);
    assert.ok(g.index.count/3<10000,id);
  }
});

test('a joint keeps its face attached at GPU precision twelve kilometres from the origin',()=>{
  // Follow the vertex shader with every uniform rounded to 32 bits.
  const single=m=>new Matrix4().fromArray(new Float32Array(m.elements));
  const birds=[createBird('cinereous-conebill').group,createBird('sword-billed-hummingbird').group,createJay().bird.group,createGuan().group];
  for(const [n,group] of birds.entries()){
    group.position.set(12007.31,3260.7,2266.43);group.rotation.set(.1,2.17+n,.05);
    const head=group.getObjectByName('Head');if(head)head.rotation.y+=.37;
    group.updateMatrixWorld(true);
    let skins=0;
    group.traverse(mesh=>{
      if(!mesh.isSkinnedMesh)return;
      skins++;mesh.skeleton.update();
      const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
      const bind=single(mesh.bindMatrix),back=single(mesh.bindMatrixInverse),bones=mesh.skeleton.bones
        .map((_,i)=>new Matrix4().fromArray(mesh.skeleton.boneMatrices,i*16));
      const frame=mesh.matrixWorld.clone().invert(),p=new Vector3(),sum=new Vector3(),exact=new Vector3(),part=new Vector3();
      for(let i=0;i<position.count;i+=3){
        sum.set(0,0,0);exact.set(0,0,0);p.fromBufferAttribute(position,i);
        for(let k=0;k<4;k++){
          const w=skinWeight.getComponent(i,k),b=skinIndex.getComponent(i,k);if(!w)continue;
          sum.addScaledVector(part.copy(p).applyMatrix4(bind).applyMatrix4(bones[b]),w);
          part.copy(p).applyMatrix4(mesh.skeleton.boneInverses[b]).applyMatrix4(mesh.skeleton.bones[b].matrixWorld).applyMatrix4(frame);
          exact.addScaledVector(part,w);
        }
        assert.ok(sum.applyMatrix4(back).distanceTo(exact)<1e-6,'bird '+n);
        // Ray casts and exports use the CPU route. It has to agree.
        assert.ok(mesh.applyBoneTransform(i,p).distanceTo(exact)<1e-6,'bird '+n);
      }
    });
    assert.ok(skins>0);
  }
});

test('a close view divides the head skin on its own surface, keeps every joint and gives the plain skin back',t=>{
  const skin=bird=>{
    let found;
    bird.group.traverse(o=>{if(o.isMesh&&o.geometry.userData?.toFace)found??=o;});
    return found;
  };
  let seen=0,max=0;
  for(const [id,sp] of Object.entries(SPECIES)){
    const bird=createBird(id),mesh=skin(bird);
    if(!mesh)continue;
    const plain=mesh.geometry,old=plain.attributes;
    if(!bird.portrait(true))continue;
    const fine=mesh.geometry,now=fine.attributes;
    assert.notEqual(fine,plain,id);
    seen++;max=Math.max(max,fine.index.count/3);
    assert.deepEqual(Object.keys(now).sort(),Object.keys(old).sort(),id);
    for(const a of [...Object.values(now),...Object.values(fine.morphAttributes).flat()]){
      assert.equal(a.count,now.position.count,id);
      assert.ok(a.array.every(Number.isFinite),id);
    }
    assert.ok(fine.index.array.every(i=>i<now.position.count),id);
    // The body behind the neck is untouched.
    for(let i=0;i<8*25*3;i++)assert.equal(now.position.array[i],old.position.array[i],id);
    // Every division lies on the plain surface, so no silhouette moves.
    plain.computeBoundingBox();fine.computeBoundingBox();
    for(const end of ['min','max'])assert.ok(plain.boundingBox[end].distanceTo(fine.boundingBox[end])<1e-6,id);
    // An edge used once would be a crack. Compare welded positions.
    const open=g=>{
      const p=g.attributes.position,key=i=>[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1e6)).join();
      const names=Array.from({length:p.count},(_,i)=>key(i)),uses=new Map();
      for(let i=0;i<g.index.count;i+=3){
        const f=[0,1,2].map(k=>names[g.index.getX(i+k)]);
        if(new Set(f).size<3)continue;
        for(let k=0;k<3;k++){const e=[f[k],f[(k+1)%3]].sort().join('|');uses.set(e,(uses.get(e)??0)+1);}
      }
      return [...uses.values()].filter(n=>n===1).length;
    };
    if(seen%12===1)assert.ok(open(fine)<=3*open(plain),`${id} ${open(fine)} ${open(plain)}`);
    const twin=createBird(id);twin.portrait(true);
    assert.equal(skin(twin).geometry,fine,id);
    bird.portrait(false);
    assert.equal(mesh.geometry,plain,id);
  }
  assert.ok(seen>100);
  assert.ok(max<9500);
  t.diagnostic(`${seen} skins, ${max} triangles at most`);
});

test('no close skin glows brighter than its own pigments where a corner lies on a colour boundary',()=>{
  let seen=0;
  for(const [id,sp] of Object.entries(SPECIES))for(let v=0;v<(sp.variants?.length||1);v++){
    const bird=createBird(id,v),own=bird.profile;
    let mesh;
    bird.group.traverse(o=>{if(o.isMesh&&o.geometry.userData?.toFace)mesh??=o;});
    if(!mesh)continue;
    const top=[0,0,0],seat=c=>[c.r,c.g,c.b].forEach((q,k)=>{top[k]=Math.max(top[k],q);});
    const plain=mesh.geometry.attributes.color;
    for(let i=0;i<plain.count;i++)[plain.getX(i),plain.getY(i),plain.getZ(i)].forEach((q,k)=>{top[k]=Math.max(top[k],q);});
    for(let a=0;a<48;a++)for(let b=-12;b<=12;b++){
      const y=b/12,w=Math.sqrt(1-y*y);
      seat(own.headColor(w*Math.sin(a*Math.PI/24),y,w*Math.cos(a*Math.PI/24)*1.08));
    }
    if(!bird.portrait(true))continue;
    const fine=mesh.geometry.attributes.color;
    seen++;
    for(let i=8*25;i<fine.count;i++)[fine.getX(i),fine.getY(i),fine.getZ(i)].forEach((q,k)=>
      assert.ok(q<=top[k]+.035,`${id} ${v} channel ${k} ${q} above ${top[k]}`));
  }
  assert.ok(seen>130);
});
