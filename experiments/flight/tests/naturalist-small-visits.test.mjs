import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,PerspectiveCamera} from '../vendor/three.module.js';
import {makeValleyAnimal} from '../js/llaviucu/fauna-models.js';
import {createValleyFauna} from '../js/llaviucu/fauna.js';
import {visits} from '../js/llaviucu/site.js';

test('a searching bat clears the raised meadow spray within the dusk finder',()=>{
  // Measured 6× finder at 920 × 575. Heights use the station floor as
  // origin, and the flower spray is relative to the accessible low head.
  const {look,hour}=visits.bat;
  const low=new Vector3(look[0],.719923,look[1]);
  const spray=low.clone().add(new Vector3(.098971,.1961,-.281852));
  const camera=new PerspectiveCamera(10.12844,1.6,.01,5);
  camera.position.copy(low).add(new Vector3(0,.922077,1.2));
  camera.quaternion.set(-.18975583,0,0,.98183131);
  camera.updateMatrixWorld(true);
  const flowers=[low,null,null,null,null,spray];
  const forest={prepare:()=>({meadow:[{id:'baccharis',flowers}]})};
  const world={sampleHeight:()=>0,vegetationEnabled:true};
  const actors=createValleyFauna(world,{forest});
  const p=new Vector3();
  let limit=0,closest=1,hand=1;
  for(let i=0;i<570;i++){
    actors.update(camera.position,1/60,hour);
    const [{animal}]=actors.photoTargets();
    const root=animal.model.group;
    root.updateMatrixWorld(true);
    root.traverseVisible(o=>{
      if(!o.isMesh)return;
      for(let j=0;j<o.geometry.attributes.position.count;j++){
        o.getVertexPosition(j,p).applyMatrix4(o.matrixWorld);
        closest=Math.min(closest,p.distanceTo(spray));
        if(o.morphTargetInfluences?.length===3&&Math.hypot(p.x-spray.x,p.z-spray.z)<.065)
          hand=Math.min(hand,p.y-spray.y);
        p.project(camera);
        limit=Math.max(limit,Math.abs(p.x),Math.abs(p.y));
      }
    });
  }
  assert.ok(closest>.047&&closest<.08&&hand>.044,'inspect the raised head without touching it');
  assert.ok(limit<1,'keep the whole hover in the 6× finder');
  actors.update(camera.position,0,hour,false);
  // Leave and re-enter, then hide and restore the plant at the closest pass.
  actors.update(new Vector3(),0,hour);
  let last;
  for(let i=0;i<320;i++){
    world.vegetationEnabled=i<178||i>=209;
    actors.update(camera.position,1/60,hour);
    const [{center}]=actors.photoTargets();
    if(last)assert.ok(center.distanceTo(last)<.011);
    last=center;
  }
  actors.dispose();
});

test('veins and transparent films share one distal flexion and moving normals',()=>{
  const bee=makeValleyAnimal('red-bumblebee',117);
  const films=[];
  bee.group.traverse(mesh=>{if(mesh.material?.transparent)films.push(mesh);});
  assert.equal(films.length,2);
  const values=[];
  for(let i=0;i<32;i++){
    bee.animate(i/60,'In flight');
    values.push(films[0].morphTargetInfluences[0]);
    for(const m of films)assert.equal(m.morphTargetInfluences[0],m.parent.morphTargetInfluences[0]);
  }
  assert.ok(Math.min(...values)<-.9&&Math.max(...values)>.9);
  for(const film of films)for(const mesh of [film,film.parent]){
    const g=mesh.geometry;
    const normal=g.morphAttributes.normal[0];
    assert.equal(normal.count,g.attributes.normal.count);
    assert.ok(normal.array.every(Number.isFinite));
    assert.ok(normal.array.some(x=>Math.abs(x)>.1));
    const shape=g.morphAttributes.position[0];
    for(let i=0;i<shape.count;i++)if(g.attributes.position.getX(i)>-.3)
      assert.ok(Math.abs(shape.getY(i))<.03);
  }
  bee.dispose();
});

test('the Piper frog braces with its upper arms without displacing a finger',()=>{
  const model=makeValleyAnimal('zurucucho-frog',607);
  const [limbs]=model.group.children,g=limbs.geometry;
  const p=new Vector3(),v=new Vector3();
  let lift=0,fixed=0;
  model.animate(5.59,'Watching',0,0);
  for(let i=0;i<g.attributes.position.count;i++){
    p.fromBufferAttribute(g.attributes.position,i);
    const displacement=limbs.getVertexPosition(i,v).distanceTo(p);
    if(p.y<5||Math.abs(p.z)>17||p.x<1){fixed++;assert.equal(displacement,0);}
    else lift=Math.max(lift,displacement);
  }
  assert.ok(lift>.6&&lift<3);
  assert.ok(fixed>g.attributes.position.count*.84);
  model.dispose();
});

test('the worker folds the six feet behind the loaded tibiae and extends them before landing',()=>{
  const bee=makeValleyAnimal('red-bumblebee');
  const feet=bee.group.children[0].children.filter(m=>m.position.y< -1);
  assert.equal(feet.length,2);
  for(const foot of feet){
    const v=new Vector3();
    const tip=id=>{
      const p=new Vector3();
      for(let i=0;i<6;i++)p.add(foot.getVertexPosition(i+id,v));
      return p.divideScalar(6);
    };
    for(const start of [42,235,316]){
      bee.animate(3,'Visiting flowers');
      const rest=tip(start);
      bee.animate(6.4,'In flight');
      const folded=tip(start);
      assert.ok(folded.x<rest.x-1.5&&folded.y>rest.y+.35);
      bee.animate(9,'Visiting flowers');
      assert.ok(tip(start).equals(rest));
    }
  }
  bee.dispose();
});

test('a butterfly bows over one fixed probe and changes wing curvature without detaching',async()=>{
  const {makeButterflies}=await import('../js/butterflies.js');
  const [visitor]=makeButterflies(1);
  const [frame,left,right]=visitor.group.children,body=frame.children[0],probe=body.children[0];
  const v=new Vector3(),centroid=()=>{
    const p=new Vector3(),n=probe.geometry.attributes.position.count;
    for(let i=n-5;i<n;i++)p.add(probe.localToWorld(probe.getVertexPosition(i,v)));
    return p.divideScalar(5);
  };
  visitor.fold(.5,0,true,1,0,1,-1,0);
  const start=centroid();
  const g=left.geometry,p=g.attributes.position;
  let variation=0;
  visitor.fold(.5,0,true,1,0,1,1,.41);
  assert.ok(centroid().distanceTo(start)<1e-8);
  assert.ok(body.morphTargetInfluences[1]>1.3);
  assert.equal(left.geometry,right.geometry);
  for(let i=0;i<p.count;i++){
    const delta=left.getVertexPosition(i,v).y-p.getY(i);
    if(p.getX(i)<.009)assert.equal(delta,0);
    variation=Math.max(variation,delta);
  }
  assert.ok(variation>.004&&variation<.01);
  visitor.fold(.3,1,false);
  assert.ok(left.getVertexPosition(4,v).toArray().every(Number.isFinite));
  visitor.fold(.24,1,true,0,1,0,-.7);
  assert.equal(right.morphTargetInfluences[0],-.7);
});

test('the leading margins converge without crossing outside the thorax',async()=>{
  const {makeButterflies,patterns}=await import('../js/butterflies.js');
  const [visitor]=makeButterflies(1);
  const right=visitor.group.children[2],v=new Vector3();
  for(let j=0;j<patterns.length;j++){
    let approach=Infinity;
    for(let step=0;step<=24;step++){
      const t=Math.PI*step/24,stroke=Math.sin(t),cup=stroke**4;
      visitor.fold(.42+.90*stroke+.076*cup,j,true,0,1,0,-Math.cos(t),0,cup);
      right.updateMatrix();
      const p=right.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        if(p.getX(i)<.008)continue;
        right.getVertexPosition(i,v).applyMatrix4(right.matrix);
        assert.ok(v.x>0);
        if(v.z<-.046&&v.y>.061)approach=Math.min(approach,v.x);
      }
    }
    assert.ok(approach<.006);
  }
});

test('a complete meadow circuit fits the fixed 24× camera from the landing point',async()=>{
  const {plantLookouts}=await import('../js/llaviucu/forest-plan.js');
  const world={sampleBase:()=>0,sampleHeight:()=>0,onTrail:()=>false,
    sampleWater:()=>false,sampleCoverClass:()=>0};
  const patch=plantLookouts(world,{meadow:visits.meadow});
  const camera=new PerspectiveCamera(2.53831,1.6,.01,5);
  camera.position.copy(patch.meadow[0].flowers[0]).add(new Vector3(0,.922077,1.2));
  camera.quaternion.set(-.31624724,0,0,.94867681);
  camera.updateMatrixWorld(true);
  const actors=createValleyFauna(world,{forest:{prepare:()=>patch}});
  const v=new Vector3();
  let limit=0;
  for(let i=0;i<270;i++){
    actors.update(camera.position,1/30,visits.meadow.hour);
    const [{animal}]=actors.photoTargets();
    const g=animal.model.group;
    g.updateMatrixWorld(true);
    g.traverseVisible(o=>{
      if(!o.isMesh)return;
      for(let j=0;j<o.geometry.attributes.position.count;j++){
        o.getVertexPosition(j,v).applyMatrix4(o.matrixWorld).project(camera);
        limit=Math.max(limit,Math.abs(v.x),Math.abs(v.y));
      }
    });
  }
  assert.ok(limit>.88&&limit<1);
  actors.dispose();
});

test('all 18 discs rest on the triangulated observation leaf, including the steep outer edge',async()=>{
  const {lowPlant}=await import('../js/llaviucu/flora-floor.js');
  const {Ray}=await import('../vendor/three.module.js');
  const points=[],faces=[],origin=new Vector3();
  // Keep the real surface tessellation, omitting the stems and other blades.
  lowPlant({
    branch(){},twig(){},blade(){},
    vertex(v){return points.push(v)-1;},
    // Sweeps may emit a face before the next vertex in the ring.
    // Resolve indices after all geometry is generated.
    quad(a,b,c,d){faces.push([a,b,c],[a,c,d]);},
  },{id:'piper'},{perches:[origin]},()=>.5,3);
  const surfaces=faces.map(triangle=>triangle.map(i=>points[i]));
  const p=new Vector3(),q=new Vector3(),ray=new Ray(new Vector3(),new Vector3(0,-1,0));
  for(const seed of [1,607]){
    const frog=makeValleyAnimal('zurucucho-frog',seed);
    frog.onLeaf(origin,0);
    frog.animate(5.2,'Watching',0,0);
    const foot=frog.group.children[0],n=foot.geometry.attributes.position.count/2;
    // Each side ends with nine digits, each eight rings of six points.
    // Check both wide sections of the disc for the lowest edge.
    for(const end of [n,n*2])for(let j=0;j<9;j++){
      const begin=end-48*(j+1)+30;
      let gap=Infinity;
      for(let i=begin;i<begin+12;i++){
        foot.localToWorld(foot.getVertexPosition(i,p));
        ray.origin.copy(p);ray.origin.y=.1;
        for(const tri of surfaces)if(ray.intersectTriangle(...tri,false,q)){
          gap=Math.min(gap,p.y-q.y);
          break;
        }
      }
      assert.ok(Math.abs(gap)<.00005);
    }
    frog.dispose();
  }
});

test('bat coat grain is seeded and the wing keeps opaque fingers inside a thin margin',()=>{
  const model=makeValleyAnimal('tailless-bat',8),same=makeValleyAnimal('tailless-bat',8);
  const trunk=model.group.children[0],map=trunk.material.map;
  assert.deepEqual(map.image.data,same.group.children[0].material.map.image.data);
  const wings=trunk.children.filter(m=>m.material.transparent);
  assert.equal(wings.length,2);
  assert.equal(wings[0].material,wings[1].material);
  for(const m of [trunk,trunk.children[0]]){
    assert.equal(m.geometry.attributes.position.count,m.geometry.attributes.uv.count);
    assert.ok(m.geometry.attributes.uv.array.every(Number.isFinite));
  }
  for(const w of wings){
    const c=w.geometry.attributes.color;
    let thin=0,solid=0;
    for(let i=0;i<c.count;i++){
      const a=c.getW(i);
      assert.ok(a>.5&&a<=1);
      if(a<.84)thin++;
      if(a===1)solid++;
    }
    assert.ok(thin>12&&solid>c.count*.5);
  }
  let released=0;
  for(const item of [map,wings[0].material])item.addEventListener('dispose',()=>released++);
  model.dispose();same.dispose();
  assert.equal(released,2);
});

test('the bat mantle follows the head without a hard neck band at full pitch',async()=>{
  const {Quaternion}=await import('../vendor/three.module.js');
  const model=makeValleyAnimal('tailless-bat',18);
  const body=model.group.children[0],face=body.children[0];
  const v=new Vector3(),q=new Vector3(),inv=new Quaternion();
  // The last visible trunk station overlaps the first two exposed skull
  // stations. Compare 14 corresponding meridians in the turning head frame.
  for(let i=0;i<14;i++){
    v.fromBufferAttribute(body.geometry.attributes.normal,9*14+i);
    q.fromBufferAttribute(face.geometry.attributes.normal,14+i);
    assert.ok(v.distanceTo(q)<1e-5);
  }
  for(let i=0;i<130;i++){
    model.animate(2.5+i/120,'Hovering',1);
    inv.copy(face.quaternion).invert();
    for(let j=0;j<14;j++){
      body.getVertexPosition(9*14+j,v).sub(face.position).applyQuaternion(inv);
      const mix=(v.x-1)/3,a=j*Math.PI/7;
      q.set(v.x,.97+mix*.06+(11.14-.13*mix)*Math.cos(a),(10.59-.35*mix)*Math.sin(a));
      assert.ok(v.distanceTo(q)<.055);
    }
  }
  model.dispose();
});
