import test from 'node:test';
import assert from 'node:assert/strict';
import {DoubleSide,PerspectiveCamera,Raycaster,Vector3} from '../vendor/three.module.js';
import {makeMammal} from '../js/llaviucu/fauna-mammals.js';
import {portraitOf,setAnimalTier} from '../js/fauna/mammal-detail.js';
import {createValleyFauna} from '../js/llaviucu/fauna.js';
import {visits} from '../js/llaviucu/site.js';

const ids=['mountain-paca','mountain-coati','brocket','culpeo'];

function pads(m,height){
  const mesh=m.group.getObjectByName('Limbs');
  const pos=mesh.geometry.attributes.position;
  const p=new Vector3();
  const pads=[Infinity,Infinity,Infinity,Infinity];
  m.group.updateMatrixWorld(true);
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i);
    const j=(p.x>0?2:0)+(p.z>0?1:0);
    p.applyMatrix4(mesh.matrixWorld);
    pads[j]=Math.min(pads[j],p.y-height(p.x,p.z));
  }
  return pads;
}

test('four feet bear weight through breathing, looking and a fore-aft grade with crossfall',()=>{
  const heading=.68,slope=.13,roughness=.073;
  for(const id of ids){
    const m=makeMammal(id,47);
    m.group.position.set(10711,158.5,4854);
    m.group.rotation.set(0,heading,slope,'YXZ');
    const sampleHeight=(x,z)=>{
      const u=x-10711,v=z-4854,c=Math.cos(heading),s=Math.sin(heading);
      return 158.5+Math.tan(slope)*(u*c-v*s)+roughness*(u*s+v*c);
    };
    for(let i=0;i<16;i++){
      m.animate(i*.22,'Listening',0,i%3===0?1:0,{sampleHeight});
      const heights=pads(m,sampleHeight);
      // The solver honours the plane at the pad centre. The outside edge
      // of each sole may be a few millimetres into the soft cross slope.
      assert.ok(heights.every(h=>Math.abs(h)<.004),id+' '+heights.join(' '));
    }
    m.dispose();
  }
});

test('ordinary walk has overlapping support, distinct swing and no toe below the floor',()=>{
  for(const id of ids){
    const m=makeMammal(id);
    const high=[0,0,0,0];
    for(let i=0;i<40;i++){
      m.animate(i*.024,'Walking',Math.PI*2*i/40);
      const y=pads(m,()=>0);
      assert.ok(y.every(v=>v>-.0005),id+' '+y.join(' '));
      assert.ok(y.filter(v=>v<.001).length>=2,id+' '+y.join(' '));
      y.forEach((v,j)=>{high[j]=Math.max(high[j],v);});
    }
    assert.ok(high.every(h=>h>.012),id+' '+high.join(' '));
    m.dispose();
  }
});

test('the mantle moves while fibre coordinates and a repeatable, individual paca pattern remain fixed',()=>{
  const measures=seed=>{
    const m=makeMammal('mountain-paca',seed);
    const mantle=m.group.getObjectByName('Mantle'),g=mantle.geometry;
    const {position,aBind}=g.attributes,rest=aBind.array.slice();
    const coat=mantle.material.uniforms.uFleck.value;
    const fur=mantle.getObjectByName('Mantle fur');
    assert.equal(fur.material.uniforms.uFleck.value,coat);
    assert.equal(fur.geometry.attributes.position,position);
    const before=position.array.slice();
    m.animate(.43,'Eating fruit');
    assert.notDeepEqual(before,position.array);
    assert.deepEqual(rest,aBind.array);
    let freed=0;
    for(const o of [coat,fur,fur.material,mantle.material])o.addEventListener('dispose',()=>freed++);
    m.dispose();
    assert.equal(freed,4);
    return coat.image.data;
  };
  assert.deepEqual(measures(7),measures(7));
  assert.notDeepEqual(measures(7),measures(26));
});

test('real-path turns drive the inner and outer legs even when the centre holds still',()=>{
  const world={sampleHeight:()=>0,sampleWater:()=>false,vegetationEnabled:false};
  const v=createValleyFauna(world);
  for(const key of ['pasture','coati','log','paca']){
    const {x,z,hour}=visits[key];
    const focus={x,y:1.63,z};
    v.update(focus,9.8,hour);
    const [{animal,center}]=v.photoTargets();
    const prior=animal.phase;
    for(let i=0;i<26;i++)v.update(focus,1/30,hour);
    const [after]=v.photoTargets();
    assert.ok(center.distanceTo(after.center)<1e-6);
    assert.ok(animal.phase-prior>1);
    assert.ok(Math.abs(animal.drive.yaw)>.25);
    v.update(focus,.01,hour,false);
  }
  v.dispose();
});

test('a narrow field of view recovers one subject without changing the study or herd policy',()=>{
  const lens=new PerspectiveCamera(56,1,.02,400);
  const animal=x=>({speciesId:'deer',x,y:-.65,z:-24,profile:{body:1.5},visual:{animal:{}}});
  const a=animal(.03),b=animal(1.25),actors=[b,a];
  assert.equal(portraitOf(actors,lens,false,null),null);
  lens.fov=5;lens.updateProjectionMatrix();
  assert.equal(portraitOf(actors,lens,false,null),a);
  assert.equal(portraitOf(actors,lens,true,null),null);
  assert.equal(portraitOf(actors,lens,false,b),null);
  const render={shellGeometry:{},uniforms:{uShells:{},uPaintEyes:{}},eyes:[{},{}]};
  const actor={render,stats:{triangles:146888},setQuality(tier){this.quality=tier;}};
  setAnimalTier(actor,'crowd',350000);
  assert.equal(render.shellGeometry.instanceCount,2);
  setAnimalTier(actor,'crowd',50000);
  assert.equal(actor.quality,'crowd');
  assert.ok(render.eyes.every(e=>e.visible));
  assert.equal(render.uniforms.uPaintEyes.value,0);
});

test('walking paca keeps a low nose, with rigid eyes and ears carried by its skull',()=>{
  const m=makeMammal('mountain-paca',12);
  const skull=m.group.getObjectByName('Skull'),tip=new Vector3();
  const height=()=>{
    m.group.updateMatrixWorld(true);
    return tip.set(12.04,-.44,0).applyMatrix4(skull.matrixWorld).y;
  };
  m.animate(0,'Listening');
  const alert=height();
  assert.ok(alert>.11);
  for(let i=0;i<40;i++){
    m.animate(i/24,'Walking',i*.25);
    const y=height();
    assert.ok(y>.012&&y<.067,'nose at '+y);
  }
  assert.equal(skull.children.length,4);
  m.dispose();
});

test('deformed indexed meshes have the same normals as a full Three rebuild',()=>{
  for(const id of ids){
    const m=makeMammal(id,23);
    m.animate(1.69,'Walking',2.17);
    for(const key of ['Mantle','Limbs','Brush']){
      const mesh=m.group.getObjectByName(key);
      if(!mesh)continue;
      const g=mesh.geometry;
      const actual=g.attributes.normal.array.slice();
      g.computeVertexNormals();
      assert.deepEqual(actual,g.attributes.normal.array,key);
    }
    m.dispose();
  }
});

test('a planted toe stays over the same patch during most of a curved stance',()=>{
  const world={sampleHeight:()=>0,sampleWater:()=>false,vegetationEnabled:false};
  const v=createValleyFauna(world),p=new Vector3();
  for(const key of ['pasture','coati','log','paca']){
    const {x,z,hour}=visits[key],focus={x,y:1.63,z};
    v.update(focus,9.6,hour);
    const [{animal:a}]=v.photoTargets();
    const mesh=a.model.group.getObjectByName('Limbs'),pos=mesh.geometry.attributes.position;
    // One low vertex per foot, fixed throughout the turn. Sample only
    // consecutive contacts; swing and the last millimetres of a roll are
    // free to move.
    const toes=Array.from({length:4},()=>({i:-1,low:Infinity,ground:false,prev:new Vector3()}));
    for(let i=0;i<pos.count;i++){
      const toe=toes[2*(pos.getX(i)>0)+(pos.getZ(i)>0)];
      if(pos.getY(i)<toe.low){toe.i=i;toe.low=pos.getY(i);}
    }
    let planted=0,slow=0;
    for(let index=0;index<64;index++){
      v.update(focus,1/32,hour);
      a.model.group.updateMatrixWorld(true);
      for(const toe of toes){
        p.fromBufferAttribute(pos,toe.i).applyMatrix4(mesh.matrixWorld);
        const ground=p.y<.00015;
        if(ground&&toe.ground){
          planted++;
          if(p.distanceTo(toe.prev)<.0004)slow++;
        }
        toe.ground=ground;toe.prev.copy(p);
      }
    }
    assert.ok(planted>90,key+' contacts '+planted);
    assert.ok(slow/planted>.85,key+' held '+slow+'/'+planted);
  }
  v.dispose();
});

test('the white-tailed deer has upper eyelids on the dorsal side on both flanks',async()=>{
  const {HEAD_O,HY,HZ}=await import('../vendor/procedural-animals/src/species/deer/rig.js');
  const {EYE}=await import('../vendor/procedural-animals/src/species/deer/sculpt.js');
  const {eyeFrameOf}=await import('../vendor/procedural-animals/src/core/sdf/eyeSocket.js');
  for(const side of [-1,1]){
    const {x,y}=eyeFrameOf(EYE,HEAD_O,side);
    const dot=(a,b)=>a.reduce((sum,n,i)=>sum+n*b[i],0);
    assert.ok(dot(y,HY)>.95,'upper lid points toward forehead');
    assert.ok(dot(x,HZ)*side<-.91,'inner eye corner faces the nose');
  }
});

test('the real feeding arc nudges only flexible tips and leaves the same patch after a scan',async()=>{
  const {feedingPatch}=await import('../js/llaviucu/mammal-forage.js');
  const world={sampleHeight:(x,z)=>160+.075*(x-9134)-.058*(z-4500),sampleWater:()=>false};
  for(const key of ['log','paca','coati','pasture']){
    const {x,z,hour}=visits[key],focus={x,y:world.sampleHeight(x,z)+1.63,z};
    const patch=feedingPatch(world,visits[key],key==='log'||key==='paca');
    const [dry,tips]=patch.group.children;
    const initial=dry.geometry.attributes.position.array.slice();
    const points=tips.geometry.attributes.position.array,rest=points.slice();
    const v=createValleyFauna({...world,vegetationEnabled:false});
    let largest=0;
    for(let i=0;i<51;i++){
      v.update(focus,.075,hour);
      const [{animal}]=v.photoTargets();
      patch.brush(animal.model);
      for(let j=0;j<points.length;j++){
        largest=Math.max(largest,Math.abs(rest[j]-points[j]));
        if(j%3===1&&rest[j]-.075*rest[j-1]+.058*rest[j+1]<-.0003)assert.equal(points[j],rest[j]);
      }
    }
    // On the paca, the low cheek and shoulder can lay over a whole
    // 14 cm sprig. The others only disturb the tips with the snout.
    const limit=key==='paca'?.16:.025;
    assert.ok(largest>.001&&largest<limit,key+' tip movement '+largest);
    assert.deepEqual(dry.geometry.attributes.position.array,initial);
    patch.brush({muzzle:pos=>pos.set(x,focus.y,z)});
    assert.deepEqual(points,rest);
    patch.dispose();v.dispose();
  }
});

test('the paca cheek clears the flexible tips while feeding and pivoting',()=>{
  const {x,z,hour}=visits.paca,focus={x,y:1.63,z};
  const v=createValleyFauna({sampleHeight:()=>0,sampleWater:()=>false,vegetationEnabled:true});
  const cast=new Raycaster(new Vector3(),new Vector3(.0102,1,.013).normalize(),0,2);
  v.update(focus,0,hour);
  const [,tips]=v.group.getObjectByName('Llaviucu · Leaf litter').children;
  const pos=tips.geometry.attributes.position;
  const mesh=v.group.getObjectByName('Mantle');
  mesh.material.side=DoubleSide;
  let frame=0;
  for(const t of [1,4.5,11]){
    while(frame<Math.round(t*20)){v.update(focus,.05,hour);frame++;}
    v.group.updateMatrixWorld(true);
    // A vertical ray from below a closed mantle must enter and leave it.
    // Inside, there is only one crossing.
    for(let j=0;j<pos.count;j+=5){
      cast.ray.origin.fromBufferAttribute(pos,j).applyMatrix4(tips.matrixWorld);
      assert.equal(cast.intersectObject(mesh,false).length%2,0,t+' s tip '+j);
    }
  }
  v.dispose();
});

test('a tight culpeo face remains in the frame when the rib cage is outside it',async()=>{
  const {photoRegion}=await import('../js/photo-wildlife.js');
  const {x,z,hour}=visits.pasture;
  const v=createValleyFauna({sampleHeight:()=>0,sampleWater:()=>false,vegetationEnabled:false});
  const camera=new PerspectiveCamera(2*Math.atan(Math.tan(28*Math.PI/180)/24)*180/Math.PI,1.6,.02,500);
  camera.position.set(x,1.63,z);
  v.update(camera.position,.84,hour);
  const [subject]=v.photoTargets();
  const anchor=subject.animal.model.portrait(new Vector3());
  camera.lookAt(anchor);camera.updateMatrixWorld(true);
  const frame={x:0,y:0,width:1,height:1};
  assert.equal(photoRegion(subject,camera,frame),null);
  const [tight]=v.photoTargets(camera);
  assert.ok(tight.head.distanceTo(anchor)<.0001);
  assert.ok(photoRegion(tight,camera,frame));
  assert.deepEqual(v.photoTargets().next().value.center,subject.center);
  camera.fov=56;
  camera.updateProjectionMatrix();
  assert.deepEqual(v.photoTargets(camera).next().value.center,subject.center);
  v.dispose();
});

test('a retreat clears the substrate briefly after the paired contacts',()=>{
  for(const id of ids){
    const m=makeMammal(id,47);
    let flight=0;
    for(let i=0;i<64;i++){
      m.animate(.37*i/64,'Retreating',i*Math.PI/32);
      const low=Math.min(...pads(m,()=>0));
      assert.ok(low>-.0005,id+' paw below floor');
      if(low>.001){
        assert.ok(i/64>.65,id+' early suspension');
        flight++;
      }
    }
    assert.ok(flight>1&&flight<17,id+' airborne '+flight+'/64');
    m.dispose();
  }
});

test('brocket and paca chew between feeding dips while the upper snout stays on the skull',()=>{
  for(const key of ['log','paca']){
    const {x,z,hour}=visits[key],origin={x,y:1.63,z};
    const v=createValleyFauna({sampleHeight:()=>0,sampleWater:()=>false,vegetationEnabled:false});
    v.update(origin,0,hour);
    const [{animal}]=v.photoTargets();
    const body=animal.model.group.getObjectByName('Mantle');
    const skull=animal.model.group.getObjectByName('Skull');
    const {position,aBind}=body.geometry.attributes;
    const tip=aBind.count-44;
    const at=i=>skull.worldToLocal(new Vector3().fromBufferAttribute(position,i).applyMatrix4(body.matrixWorld));
    const snout=[],jaw=[],nose=new Vector3(),height=[];
    for(let i=1;i<=120;i++){
      v.update(origin,1/60,hour);
      animal.model.group.updateMatrixWorld(true);
      height.push(animal.model.muzzle(nose).y);
      if(i>=45&&i<=65){
        snout.push(at(tip).y);
        jaw.push(at(tip+11).y);
      }
    }
    const range=a=>Math.max(...a)-Math.min(...a);
    assert.ok(range(snout)<.001,key+' upper snout');
    assert.ok(range(jaw)>.074,key+' lower jaw');
    assert.ok(height[58]-height[110]>.06,key+' lifted bite');
    v.dispose();
  }
});

test('the raised feeding pose comes back down within 23 mm of a feeding surface',()=>{
  const nose=new Vector3(),point=new Vector3();
  for(const key of ['log','paca']){
    const {x,z,hour,look}=visits[key],focus={x,y:161,z};
    const sampleHeight=(x,z)=>160+.127*(x-look[0])-.071*(z-look[1]);
    const fauna=createValleyFauna({sampleHeight,sampleWater:()=>false,vegetationEnabled:true});
    fauna.update(focus,0,hour);
    const [{animal}]=fauna.photoTargets();
    const patch=fauna.group.getObjectByName('Llaviucu · Leaf litter');
    const [,shoots,...fruit]=patch.children;
    const food=key==='log'?[shoots]:fruit;
    let close=Infinity;
    for(let i=1;i<=115;i++){
      fauna.update(focus,1/30,hour);
      animal.model.muzzle(nose);
      const above=nose.y-sampleHeight(nose.x,nose.z);
      if(i===24)assert.ok(above>.1,'head lifted');
      if(above>(key==='log'?.16:.06))continue;
      for(const mesh of food){
        const points=mesh.geometry.attributes.position;
        mesh.updateWorldMatrix(true,false);
        for(let j=0;j<points.count;j++){
          point.fromBufferAttribute(points,j).applyMatrix4(mesh.matrixWorld);
          // Ignore the base of the shoots and the underside of fallen fruit.
          if(point.y-sampleHeight(point.x,point.z)<(key==='log'?.08:.017))continue;
          close=Math.min(close,point.distanceToSquared(nose));
        }
      }
    }
    assert.ok(Math.sqrt(close)<.023,key+' approach in m '+Math.sqrt(close));
    fauna.dispose();
  }
});
