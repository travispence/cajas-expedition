import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Line3,PerspectiveCamera,Ray,ShaderLib,Texture,Triangle,Vector3} from '../vendor/three.module.js';
import {floraAnchors,makeValleyPlant,valleyFlora} from '../js/llaviucu/flora.js';
import {canopy,focalTree,woodPlan} from '../js/illincocha/wood.js';
import {onStem,scaffold} from '../js/llaviucu/arbor-growth.js';
import {createValleyForest,forestMaterial,wrapBark} from '../js/llaviucu/forest.js';
import {mountainBark} from '../js/foliar-material.js';
import {stops,viewpoint} from '../js/llaviucu/site.js';
import {createPlantQuality} from '../js/vegetation/quality.js';
import {forestTree,infillSprays} from '../js/montane/trees.js';
import {closeTree} from '../js/plant-art.js';

const trees=valleyFlora.filter(p=>p.kind==='tree');
const seeds=[155,526,897,1268,3869,7641,19007,82094];

test('tagged valley sleeves share normals at every repeated texture seam',()=>{
  for(const [id,band] of [['myrcianthes',64],['ocotea',128],['weinmannia',192]]){
    const {geometry}=makeValleyPlant(id,155,3);
    wrapBark(geometry);
    const {position,normal,uv}=geometry.attributes;
    const ends=new Map();
    let seams=0;
    for(let k=0;k<uv.count;k++){
      const y=uv.getY(k);
      if(y<56||y>=248)continue;
      assert.equal(Math.floor((y+8)/64)*64,band);
      if(uv.getX(k)!==.5&&uv.getX(k)!==1.5)continue;
      const p=new Vector3().fromBufferAttribute(position,k);
      const key=p.toArray().map(x=>Math.round(x*1e5)).join(',');
      const mate=ends.get(key);
      if(mate===undefined){
        ends.set(key,k);
        continue;
      }
      assert.equal(Math.abs(uv.getX(k)-uv.getX(mate)),1);
      assert.ok(new Vector3().fromBufferAttribute(normal,k).equals(new Vector3().fromBufferAttribute(normal,mate)));
      seams++;
      ends.delete(key);
    }
    assert.equal(ends.size,0,id);
    assert.ok(seams>100,id);
    geometry.dispose();
  }
});

test('the optional bark sheet leaves an independent repeat-map fallback',()=>{
  const atlas=new Texture(),base={bark:new Texture(),moss:new Texture()},grain=new Texture();
  const keys=new Set();
  for(const map of [grain,null]){
    const world={lightPlants:m=>m,barkMaps:{...base,grain:map}};
    const paint=forestMaterial(world,atlas);
    keys.add(paint.customProgramCacheKey());
    const shader={...ShaderLib.basic,uniforms:{}};
    paint.onBeforeCompile(shader);
    assert.equal(shader.fragmentShader.includes('sampler2D valleyGrain'),!!map);
    assert.equal(shader.uniforms.valleyBark.value,base.bark);
    assert.equal(shader.uniforms.valleyMoss.value,base.moss);
    const timber={...ShaderLib.basic,uniforms:{}};
    const branch=mountainBark(timber,map);
    assert.equal(branch.includes('vMapUv.y>56.'),!!map);
    assert.equal(timber.uniforms.valleyGrain?.value,map??undefined);
    paint.dispose();
  }
  assert.equal(keys.size,2);
  for(const map of [atlas,base.bark,base.moss,grain])map.dispose();
});

test('each montane infill shoot meets a simplified branch without moving the wood',()=>{
  for(const habit of [0,1]){
    const tree=forestTree(habit,true);
    const g=closeTree(tree.model,true),prior=g.clone();
    infillSprays(g,tree,habit);
    const {position,uv}=g.attributes;
    const point=k=>new Vector3().fromBufferAttribute(position,k);
    assert.deepEqual(g.index.array,prior.index.array);
    let shoots=0;
    for(let k=0;k<position.count;k++){
      if(prior.attributes.uv.getX(k)>=.125){
        assert.deepEqual(point(k),new Vector3().fromBufferAttribute(prior.attributes.position,k));
        assert.equal(uv.getX(k),prior.attributes.uv.getX(k));
        continue;
      }
      for(let i=0;i<4;i++)assert.ok(uv.getX(k+i)<0);
      const base=point(k).lerp(point(k+1),.5).lerp(point(k+3).lerp(point(k+2),.5),26/448);
      assert.ok(base.distanceTo(tree.infillTips[Math.floor(shoots/3)])<1e-6);
      assert.ok(tree.model.stems.some(([a,b])=>
        new Line3(a,b).closestPointToPoint(base,true,new Vector3()).distanceTo(base)<1e-6));
      shoots++;
      k+=3;
    }
    assert.equal(shoots,78*3);
    for(const shape of [prior,g,...tree.parts])shape.dispose();
  }
});

test('the montane shoot sheet preserves field geometry costs, perches and montane epiphytes',()=>{
  for(const habit of [0,1]){
    const original=forestTree(habit),sprayed=forestTree(habit,true);
    assert.deepEqual(sprayed.model,original.model);
    for(const i of [0,1,2]){
      const a=original.parts[i],b=sprayed.parts[i];
      assert.equal(a.index.count,b.index.count);
      assert.equal(a.attributes.position.count,b.attributes.position.count);
      if(i===0){
        assert.deepEqual(a.attributes.position.array,b.attributes.position.array);
        const prior=a.attributes.uv,after=b.attributes.uv;
        for(let k=0;k<prior.count;k++){
          assert.equal(after.getX(k),prior.getX(k));
          const band=habit===1?64:192;
          assert.ok(Math.abs(after.getY(k)-band-prior.getY(k))<.00001);
        }
      }else if(i===1){
        const {uv}=b.attributes;
        const row=habit===1?.75:0;
        for(let k=0;k<uv.count;k+=4){
          assert.equal(uv.getY(k),row);
          assert.ok([.5,.75].includes(uv.getX(k)));
          assert.equal(uv.getX(k+2)-uv.getX(k),.25);
          assert.equal(uv.getY(k+2)-uv.getY(k),.25);
        }
        assert.ok(Math.abs(b.boundingBox.max.y-1)<.025);
      }else{
        assert.deepEqual(a.attributes.position.array,b.attributes.position.array);
      }
      a.dispose();b.dispose();
    }
  }
});

test('the eight botanical forms start on real terminal wood at both scales',()=>{
  const kinds=['miconia','myrcianthes','cornus','vallea','hedyosmum','ocotea','prumnopitys','weinmannia'];
  const p=new Vector3(),q=new Vector3(),sample=new Vector3();
  for(const tree of trees)for(const seed of [155,897,1268,7641]){
    let state=seed;
    const frame=scaffold(tree,()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296));
    const shoots=frame.axes.flatMap(a=>a.twig).concat(frame.arms.flatMap(a=>a.growth));
    for(const d of [1,2,3]){
      const n=d===1?3:14;
      const {geometry}=makeValleyPlant(tree.id,seed,d);
      const {uv,position}=geometry.attributes;
      const panels=[];
      for(let k=0;k<uv.count;k++){
        const u=uv.getX(k);
        if(u<4)continue;
        const tile=4*(3-Math.round(4*uv.getY(k)))+Math.round((u-4)*4);
        assert.equal(Math.floor(tile/2),kinds.indexOf(tree.id));
        panels.push(k);
        k+=3;
      }
      const body=panels.slice(-shoots.length*n);
      assert.equal(body.length,shoots.length*n);
      for(const [i,k] of body.entries()){
        const {base,elbow,tip}=shoots[Math.floor(i/n)];
        const line=new Line3(d===1?base:elbow??base,d===1?base:tip);
        p.fromBufferAttribute(position,k).lerp(q.fromBufferAttribute(position,k+1),.5);
        q.fromBufferAttribute(position,k+2).lerp(sample.fromBufferAttribute(position,k+3),.5);
        p.lerp(q,26/448);
        const contact=d===1?base:line.closestPointToPoint(p,true,sample);
        assert.ok(p.distanceTo(contact)<.00001,tree.id+' '+seed+' '+d+' '+k);
      }
      geometry.dispose();
    }
  }
});

test('inspection follows the nectar feeding gap past a competing shrub',()=>{
  const w={
    sampleBase:()=>160,sampleHeight:()=>160,sampleWater:()=>false,
    sampleCoverClass:()=>1,onTrail:()=>false,vegetationGroup:new Group(),
    lightPlants:m=>m,
  };
  const forest=w.valleyForest=createValleyForest(w,false);
  const {nectar}=forest.prepare();
  const pose=viewpoint(w,'nectar');
  const camera=new PerspectiveCamera(2.53831,1.6,.01,150);
  camera.position.set(stops.nectar.x,pose.y-.22,stops.nectar.z);
  const focus=nectar[0].perches[0].clone().lerp(nectar[0].flowers[0],.5);
  focus.y-=.015;
  camera.lookAt(focus);
  const ray=camera.getWorldDirection(new Vector3());
  const lateral=ray.clone().cross(camera.up).normalize();
  const shrub=nectar.find(p=>p.form.kind==='shrub');
  // Move a background flower just off the reticle in this fixture.
  const location=camera.position.clone().addScaledVector(ray,14).addScaledVector(lateral,.062);
  location.sub(shrub.flowers[0]).add(new Vector3(shrub.x,shrub.y,shrub.z));
  Object.assign(shrub,{x:location.x,y:location.y,z:location.z});
  shrub.matrix.setPosition(location);
  const quality=createPlantQuality().current;
  quality.extra=false;
  for(const zoom of [24,12,6]){
    camera.fov=2.53831*24/zoom;
    camera.updateProjectionMatrix();
    forest.update(camera.position,true,quality,camera);
    const {inspection}=forest.diagnostics();
    assert.ok(inspection.includes('passiflora'),inspection.join(' + '));
    assert.ok(inspection.length<=2);
  }
});

test('the lens follows a foreground bole across a distant set of bird perches',()=>{
  const world={
    sampleBase:()=>160,sampleHeight:()=>160,sampleWater:()=>false,
    sampleCoverClass:()=>1,onTrail:()=>false,vegetationGroup:new Group(),
    lightPlants:m=>m,
  };
  const forest=world.valleyForest=createValleyForest(world,false);
  const layout=forest.prepare(),quality=createPlantQuality().current;
  quality.extra=false;
  for(const site of ['flock','shade']){
    const [front,back]=layout[site];
    const camera=new PerspectiveCamera(20,1.6,.01,150);
    let state=155;
    const form=scaffold(front.form,()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296),true);
    const focus=onStem(form.axes[0],1.49).applyMatrix4(front.matrix);
    camera.position.copy(focus).add(new Vector3(-.81,.23,2.47));
    camera.lookAt(focus);
    const ray=camera.getWorldDirection(new Vector3());
    const perch=floraAnchors(back.id).perches[0].clone().applyMatrix4(back.matrix);
    const offset=camera.position.clone().addScaledVector(ray,11).add(new Vector3(0,.093,0)).sub(perch);
    back.x+=offset.x;back.y+=offset.y;back.z+=offset.z;
    back.matrix.setPosition(back.x,back.y,back.z);
    for(const fov of [20,8,2.5]){
      camera.fov=fov;camera.updateProjectionMatrix();
      forest.update(camera.position,true,quality,camera);
      const {inspection}=forest.diagnostics();
      assert.ok(inspection.includes(front.id),site+' '+fov+' '+inspection.join(' / '));
      assert.ok(!inspection.includes(back.id));
      assert.ok(inspection.length<=2);
    }
  }
});

test('slow scans follow the orchid and tank to the leaves past a background flower',()=>{
  const world={
    sampleBase:()=>160,sampleHeight:()=>160,sampleWater:()=>false,
    sampleCoverClass:()=>1,onTrail:()=>false,vegetationGroup:new Group(),
    lightPlants:m=>m,
  };
  const forest=world.valleyForest=createValleyForest(world,false);
  const layout=forest.prepare(),quality=createPlantQuality().current;
  quality.extra=false;
  const camera=new PerspectiveCamera(5.074132,1.6,.01,150);
  const garden=Object.fromEntries(layout.epiphyte.map(p=>[p.id,p]));
  const behind=layout.meadow.find(p=>p.id==='orthrosanthus-fan');
  // Local pose of the observed 12× failure. Keep the same angle down
  // to this fork even though the fixture uses level ground.
  const orchid=garden.orchid;
  camera.position.set(orchid.x-3.1,orchid.y+2.129919571,orchid.z+1.9);
  const step=(id,aim,zoom)=>{
    camera.fov=360/Math.PI*Math.atan(Math.tan(28*Math.PI/180)/zoom);
    camera.lookAt(aim);
    camera.updateProjectionMatrix();
    forest.update(camera.position,true,quality,camera);
    const {inspection}=forest.diagnostics();
    assert.deepEqual(inspection.slice().sort(),['myrcianthes',id].sort(),id+' '+zoom+'× '+inspection);
  };
  for(const id of ['orchid','bromeliad']){
    const plant=garden[id],root=new Vector3(0,.125,0).applyMatrix4(plant.matrix);
    const flower=plant.flowers[0],low=new Vector3(0,.053,0).applyMatrix4(plant.matrix);
    const center=floraAnchors(behind.id).flowers[0].clone().applyMatrix4(behind.matrix);
    const offset=camera.position.clone().lerp(root,2.41).sub(center);
    behind.x+=offset.x;behind.y+=offset.y;behind.z+=offset.z;
    behind.matrix.setPosition(behind.x,behind.y,behind.z);
    for(const zoom of [3,4,6,8,10,12])step(id,flower,zoom);
    for(let i=1;i<=16;i++)step(id,flower.clone().lerp(root,i/16),12);
    for(let zoom=13;zoom<=24;zoom++)step(id,root,zoom);
    for(let i=1;i<=5;i++)step(id,root.clone().lerp(low,i/5),24);
  }
  // The entire sweep from cushion to living bulb moves less than
  // the ordinary walking deadband. Check both directions at 24×.
  const cushion=forest.guidePlant('epiphyte','plant:moss').aim;
  const neck=new Vector3(0,.061,0).applyMatrix4(orchid.matrix);
  step('moss',cushion,24);
  for(const target of [neck,cushion]){
    const from=target===neck?cushion:neck;
    for(let i=1;i<8;i++){
      camera.lookAt(from.clone().lerp(target,i/8));
      forest.update(camera.position,true,quality,camera);
    }
    step(target===neck?'orchid':'moss',target,24);
  }
  for(const id of ['moss','orchid','lichen','bromeliad']){
    const {aim}=forest.guidePlant('epiphyte','plant:'+id);
    step(id,aim,24);
  }
});

function check(g,label,budget){
  assert.ok(g.index.count>0&&g.index.count/3<=budget,label+' '+g.index.count/3+' triangles');
  const n=g.attributes.position.count;
  assert.ok(g.index.array.every(i=>i<n),label);
  for(const key of ['position','color','uv','normal']){
    const a=g.attributes[key];
    assert.ok(a.count===n&&a.array.every(Number.isFinite),label+' '+key);
  }
}

function faces(g,callback){
  const t=new Triangle(),p=g.attributes.position,idx=g.index.array;
  for(let j=0;j<idx.length;j+=3){
    t.a.fromBufferAttribute(p,idx[j]);
    t.b.fromBufferAttribute(p,idx[j+1]);
    t.c.fromBufferAttribute(p,idx[j+2]);
    callback(t,idx[j],idx[j+1],idx[j+2]);
  }
}

test('valley inspection forms fit the shared cache and keep all seats and forks',t=>{
  const maxima=[0,0,0,0];
  let gap=0;
  for(const {id} of trees)for(const seed of seeds)for(const d of [1,2,3]){
    const {geometry:g,...actual}=makeValleyPlant(id,seed,d);
    const label=[id,seed,d].join(' ');
    check(g,label,[100,1000,6000,25000][d]);
    maxima[d]=Math.max(maxima[d],g.index.count/3);
    const anchors=floraAnchors(id);
    assert.deepEqual(actual,anchors);
    const points=Object.values(anchors).flat();
    const nearest=points.map(()=>Infinity),q=new Vector3();
    faces(g,face=>{
      for(let k=0;k<points.length;k++){
        const p=points[k];
        if(nearest[k]<.0001)continue;
        if(Math.min(face.a.y,face.b.y,face.c.y)>p.y+.03||
           Math.max(face.a.y,face.b.y,face.c.y)<p.y-.03)continue;
        nearest[k]=Math.min(nearest[k],p.distanceTo(face.closestPointToPoint(p,q)));
      }
    });
    gap=Math.max(gap,...nearest);
    assert.ok(nearest.every(dist=>dist<.016),label+' '+nearest);
    g.dispose();
  }
  t.diagnostic('L1–3 maxima '+maxima.slice(1).join(', ')+' triangles. Widest centre to surface gap '+(gap*1000).toFixed(2)+' mm.');
});

test('crown tips survive the change of detail, including unknown seeds',()=>{
  for(const tree of trees)for(const seed of [155,7641]){
    let state=seed;
    const frame=scaffold(tree,()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296));
    const key=v=>[v.x,v.y,v.z].map(Math.fround).join(',');
    const ends=frame.arms.map(arm=>key(arm.end));
    for(const d of [1,2,3]){
      const {geometry:g}=makeValleyPlant(tree.id,seed,d);
      const p=g.attributes.position,uv=g.attributes.uv,v=new Vector3(),tips=new Set();
      // Average the whole ring once, excluding the repeated UV seam.
      // The tall trees carry continuous bark at all three distances.
      const tall=tree.id==='ocotea'||tree.id==='weinmannia';
      const sleeve=tall||d===3&&['myrcianthes','miconia'].includes(tree.id);
      const rings=tall?[0,3,5,8][d]:sleeve?8:d===1?3:6;
      for(let i=0;i<p.count;i++){
        const u=uv.getX(i);
        if(sleeve?u!==.5||uv.getY(i)<56:u<.125||u>.129)continue;
        if(i+rings>p.count)continue;
        v.set(0,0,0);
        const q=new Vector3();
        for(let j=0;j<rings;j++)v.add(q.fromBufferAttribute(p,i+j));
        v.divideScalar(rings);
        ends.forEach((k,j)=>{if(v.distanceTo(frame.arms[j].end)<.00001)tips.add(k);});
      }
      assert.equal(tips.size,ends.length,tree.id+' '+d);
      g.dispose();
    }
  }
});

test('the arrayán host leaves a window from the epiphyte stop at all active distances',()=>{
  // Observer and four journal subjects, in the host tree's local metres.
  // Count solid and cutout geometry alike. The tip must still be accessible
  // when a grazing cutout happens to become fully opaque.
  const eye=new Vector3(-3.84,3.83,1.52);
  const targets={
    orchid:[-.28,1.94,.42],tank:[.51,2.67,.31],lichen:[.33,2.67,-.47],moss:[-.42,1.66,.29],
  };
  for(const d of [1,2,3]){
    const {geometry:g}=makeValleyPlant('myrcianthes',155,d);
    for(const [name,xyz] of Object.entries(targets)){
      const target=new Vector3(...xyz);
      const ray=new Ray(eye,target.clone().sub(eye).normalize());
      const q=new Vector3(),limit=eye.distanceTo(target)-.075;
      faces(g,f=>{
        if(ray.intersectTriangle(f.a,f.b,f.c,false,q))assert.ok(q.distanceTo(eye)>limit,name+' '+d);
      });
    }
    g.dispose();
  }
});

test('Illincocha keeps the same coarse crown centres across its 26 m transition',()=>{
  for(const [id,seed] of [['gynoxys',15],['gynoxys',61],['gynoxys',127],['quishuar',57]]){
    const signatures=[false,true].map(near=>{
      const g=canopy(id,seed,near);
      check(g,id,near?950:160);
      const points=[];
      const {uv,position}=g.attributes;
      for(let i=0;i<uv.count;i++){
        const u=uv.getX(i);
        // The full native crown stamp has a narrower gutter than the
        // additional small sprays. Every one of its corners must survive.
        if(u>=0&&(u<.002||u>.123&&u<.125)){
          points.push(position.getX(i),position.getY(i),position.getZ(i));
        }
      }
      g.dispose();
      return points;
    });
    assert.ok(signatures[0].length>100,id);
    assert.deepEqual(signatures[0],signatures[1],id+' '+seed);
  }
});

test('Illincocha leaves and conebill bark still meet the feeding targets on a slope',()=>{
  const height=(x,z)=>.15*x-.04*z;
  const {plan}=woodPlan({sampleHeight:height,sampleBase:height,sampleWater:()=>false});
  for(const t of plan)for(const canvas of [false,true]){
    const g=focalTree(t,canvas);
    check(g,t.id,canvas?3500:23000);
    for(const seat of t.seats){
      if(!seat.leaf&&!seat.bark)continue;
      const point=new Vector3().copy(seat.leaf??seat).sub(t.origin);
      if(seat.bark)point.x=.036;
      const q=new Vector3();
      let distance=Infinity;
      faces(g,f=>{distance=Math.min(distance,point.distanceTo(f.closestPointToPoint(point,q)));});
      assert.ok(distance<.002,t.id+' '+distance.toFixed(5)+' m');
    }
    g.dispose();
  }
});
