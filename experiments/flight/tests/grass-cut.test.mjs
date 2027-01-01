import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {createToolSwing} from '../js/grass-cut.js';
import {createPlantCuts,primaryCut,reach} from '../js/plant-cuts.js';
import {PLANT,createGrassBlades,fillTussocks,tuftSprays} from '../js/plant-art.js';
import {reedObservation} from '../js/close-up/field.js';

function groundCuts(tiles,meshes){
  return createPlantCuts({tiles,groundLayers:()=>meshes().map(mesh=>[mesh,'grass'])});
}

const origin={x:0,y:100,z:0,heading:0};
function batch(sites) {
  const geometry=new THREE.BufferGeometry();
  const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial(),sites.length);
  function populate(list) {
    const kinds=new Float32Array(list.length);
    list.forEach(([x,z,kind=PLANT.green,height=1,y=100],i)=>{
      kinds[i]=kind;
      mesh.setMatrixAt(i,new THREE.Matrix4().makeScale(1,height,1).setPosition(x,y,z));
    });
    geometry.setAttribute('plantKind',new THREE.InstancedBufferAttribute(kinds,1));
    mesh.instanceMatrix.needsUpdate=true;
  }
  populate(sites);
  return {mesh,populate,height:i=>mesh.instanceMatrix.array[i*16+5]};
}

test('the five hillside habits project both faces of one rooted tussock inside their atlas cells',()=>{
  const forms=[[false,0],[true,0],[false,1],[true,2],[false,3]];
  const crowns=new Set();
  const arch=new THREE.QuadraticBezierCurve3(),p=new THREE.Vector3();
  for(const [green,habit] of forms){
    const blades=tuftSprays(green,habit);
    assert.deepEqual(blades,tuftSprays(green,habit),'same stem in both projections');
    const young=blades.filter(b=>!b.old&&!b.head),old=blades.filter(b=>b.old);
    assert.ok(old.length>40&&old.every(b=>b.tip.y<.16));
    const dry=young.filter(b=>b.dry).length/young.length;
    assert.ok(green?dry<.34:dry>.5);
    assert.equal(blades.filter(b=>b.head).length,habit===3?4:0);
    let top=0;
    for(const {base,bend,tip,width} of blades){
      assert.ok(base.y>=0&&base.y<.03&&Math.hypot(base.x,base.z)<.21);
      arch.v0=base;arch.v1=bend;arch.v2=tip;
      for(let k=0;k<=32;k++){
        arch.getPoint(k/32,p);
        const y=247-p.y*217;
        assert.ok(y>10&&y<250);
        const crop=38*(1-y/256);
        assert.ok(128-148*Math.max(Math.abs(p.x),Math.abs(p.z))-width-crop>10);
        top=Math.max(top,p.y);
      }
    }
    crowns.add(Math.round(top*100));
  }
  assert.equal(crowns.size,5);
});

test('the four upright grass profiles preserve stone colour, separated tips and clear seams',async()=>{
  const {packGrassProfiles}=await import('../js/vegetation/hillside.js');
  const side=384,rowSize=side*side/4;
  const rgb=Uint8Array.from({length:4*side**2},(_,i)=>(i*17)%253);
  const packed=packGrassProfiles(rgb.slice(),side,tuftSprays);
  assert.ok(packed.every((n,i)=>i%4===3 || n===rgb[i]),'stone, lake and stream keep their RGB channels');
  assert.deepEqual(packed,packGrassProfiles(rgb.slice(),side,tuftSprays));
  const alpha=packed.filter((_,i)=>i%4===3);
  const profiles=[];
  for(let i=0;i<4;i++){
    const band=alpha.subarray(i*rowSize,(i+1)*rowSize);
    assert.ok(band.subarray(0,side*4).every(n=>n===0));
    assert.ok(band.subarray(-2*side).every(n=>n===0));
    const tips=band.subarray(rowSize/4,3*rowSize/8);
    const crown=band.subarray(5*rowSize/8,3*rowSize/4);
    assert.ok(crown.filter(n=>n>75).length>crown.length*.4);
    assert.ok(tips.some(n=>n>90) && tips.filter(n=>n===0).length>tips.length*.5);
    for(const other of profiles)assert.notDeepEqual(other,band);
    profiles.push(band);
  }
});

test('close tussocks follow the cut and regrowth of their original plants at a sloping bank',()=>{
  const field=batch([[0,-1.6],[5,-2,PLANT.shrub],[0,-18,PLANT.straw]]);
  const shore=batch([[2,-3,PLANT.straw,1.2,101]]);
  shore.mesh.setColorAt(0,new THREE.Color(.6,.7,.5));
  const {geometry,material,blades}=createGrassBlades({value:0},{value:new THREE.Vector4()},'tussock');
  // Short and drooping blades have four and five sections. A fold
  // doubles the strip. The four seed stems keep their three sections.
  const ends=geometry.userData.bladeEnds,counts=new Map();
  assert.equal(ends.length,blades+1);
  let start=0;
  for(let i=0;i<blades;i++){
    const faces=(ends[i+1]-ends[i])/3,fold=i%9===2;
    const steps=(faces/(fold?2:1)+1)/2;
    if(i%23===7)assert.equal(steps,3);
    else assert.ok(steps===4||steps===5);
    counts.set(steps,(counts.get(steps)??0)+1);
    // No quality prefix can terminate inside a leaf or share a
    // moving vertex with the next stem.
    const ids=geometry.index.array.subarray(ends[i],ends[i+1]);
    assert.equal(Math.min(...ids),start);
    start+=steps*(fold?3:2)+1;
    assert.equal(Math.max(...ids),start-1);
  }
  assert.deepEqual(Object.fromEntries(counts),{3:4,4:32,5:63});
  assert.equal(start,geometry.attributes.position.count);
  assert.equal(geometry.index.count,ends.at(-1));
  const close=new THREE.InstancedMesh(geometry,material,4);
  field.mesh.frustumCulled=false;
  field.mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(1000,100,1000),100);
  const preview=()=>fillTussocks(close,[field.mesh,shore.mesh],origin);
  const cuts=groundCuts([],()=>[field.mesh]);
  preview();
  assert.equal(close.count,2);
  assert.equal(close.instanceMatrix.array[29],101);
  assert.ok(Math.abs(close.instanceColor.getY(1)-.7)<1e-5);
  assert.equal(cuts.swing(origin,true).length,1);
  preview();
  assert.equal(close.instanceMatrix.array[5],field.height(0));
  assert.ok(close.instanceMatrix.array[5]<.5);
  cuts.update(70);
  shore.mesh.visible=false;
  preview();
  assert.equal(close.count,1);
  assert.equal(close.instanceMatrix.array[5],1);
  assert.equal(cuts.stats().swings,1);
  fillTussocks(close,[field.mesh],{x:0,y:200,z:-18});
  assert.equal(close.visible,false);
  fillTussocks(close,[field.mesh],{x:0,y:100,z:-18});
  assert.equal(close.visible,true);
  assert.equal(close.count,1);
  assert.equal(close.instanceMatrix.array[14],-18);
});

test('the ground footprint changes on a cut, digging and regrowth but stays cached at rest',()=>{
  const field=batch([[0,-1.6]]);
  const cuts=groundCuts([],()=>[field.mesh]);
  const original=cuts.footprintRevision;
  cuts.swing(origin,true);
  const cut=cuts.footprintRevision;
  assert.ok(cut>original);
  cuts.update(12);
  assert.equal(cuts.footprintRevision,cut);
  cuts.clearGrass({x:0,z:-1.6,y:100});
  const dug=cuts.footprintRevision;
  assert.ok(dug>cut);
  cuts.update(46);
  assert.ok(cuts.footprintRevision>dug);
  const growing=cuts.footprintRevision;
  cuts.update(8);
  assert.ok(cuts.footprintRevision>growing);
  assert.equal(cuts.at(0,-1.6),undefined);
});

test('digging lifts just the turf on a patch, without using a swing, chopping shrubs or earning another cut',()=>{
  const field=batch([[0,-1.6],[.24,-1.55,PLANT.shrub],[0,-.62],[.2,-1.7,PLANT.puya]]);
  const cuts=groundCuts([],()=>[field.mesh]);
  cuts.clearGrass({x:0,z:-1.6,y:100});
  assert.equal(cuts.stats().swings,0);
  assert.ok(field.height(0)<.04);
  for(let i=1;i<4;i++)assert.equal(field.height(i),1);
  assert.equal(cuts.swing(origin,true).length,2);
  cuts.update(35);
  cuts.clearGrass({x:0,z:-.62,y:100});
  cuts.update(16);
  assert.equal(field.height(0),1);
  assert.ok(field.height(2)<.04,'digging through cut grass keeps it out of the patch');
  cuts.update(35);
  assert.equal(field.height(2),1);
});

test('a swing cuts grass and shrubs in reach but spares puya, cushions and plants behind the hiker',()=>{
  const field=batch([[0,-1],[-1,-1,PLANT.straw],[0,1],[2,0],[0,-reach-.01],[0,-1.1,PLANT.puya],
    [0,-1.2,PLANT.cushion],[0,-1.3,PLANT.shrub],[0,-1.4,PLANT.green,1,102]]);
  const cuts=groundCuts([],()=>[field.mesh]);
  const hits=cuts.swing(origin);
  assert.equal(hits.length,3);
  assert.equal(primaryCut(hits).kind,'bush');
  cuts.update(.3);
  for(let i=0;i<field.mesh.count;i++)assert.equal(field.height(i),i<2?Math.fround(.17):i===7?Math.fround(.14):1);
  assert.equal(cuts.swing(origin).length,0);
  assert.equal(cuts.swing({...origin,heading:Math.PI/2}).length,1);
  cuts.update(.3);
  assert.equal(field.height(3),Math.fround(.17));
  assert.equal(field.height(2),1);
});

test('root height follows a reordered buffer, regrows smoothly and can be cut again',()=>{
  const near=[0,-1,PLANT.straw,1.4], far=[-6,3,PLANT.straw,2];
  const field=batch([near,far]);
  const cuts=groundCuts([],()=>[field.mesh]);
  cuts.swing(origin);
  cuts.update(.3);
  const short=field.height(0);
  field.populate([far,near]);
  cuts.update(1);
  assert.equal(field.height(0),2);
  assert.equal(field.height(1),short);
  cuts.update(45);
  assert.ok(field.height(1)>short && field.height(1)<1.4);
  cuts.update(4);
  assert.equal(field.height(1),Math.fround(1.4));
  assert.equal(cuts.stats().shortened,0);
  assert.equal(cuts.swing(origin).length,1);
});

test('Canvas and shore tiles cut the same plants and spare rosettes',()=>{
  const sites=[PLANT.green,PLANT.puya].map((kind,i)=>Object.freeze({x:i,y:100,z:-1,kind}));
  const shore=batch(sites.map(s=>[s.x,s.z,s.kind]));
  const cuts=groundCuts([{x:48,z:-48,sites},{x:48,z:-48,mesh:shore.mesh}],()=>[]);
  assert.equal(cuts.swing(origin).length,1);
  cuts.update(.3);
  assert.equal(shore.height(0),Math.fround(cuts.cutAt(sites[0]).scale));
  assert.equal(shore.height(1),1);
  assert.equal(cuts.cutAt(sites[1]),undefined);
  cuts.update(51);
  assert.equal(shore.height(0),1);
  assert.equal(cuts.cutAt(sites[0]),undefined);
});

test('reduced motion skips the blade and debris while respecting recovery time',()=>{
  const parent=new THREE.Group(), sweep=createToolSwing(parent);
  sweep.start(origin,[origin],true);
  assert.equal(parent.children[0].visible,false);
  assert.equal(sweep.ready,false);
  for(let i=0;i<5;i++)sweep.frame(.1);
  assert.equal(sweep.ready,true);
});

test('grass drops from right to left with the blade, or instantly for reduced motion',()=>{
  const field=batch([[1,-1],[0,-1],[-1,-1]]);
  const cuts=groundCuts([],()=>[field.mesh]);
  cuts.swing(origin);
  cuts.update(.1);
  assert.ok(field.height(0)<.2);
  assert.equal(field.height(1),1);
  assert.equal(field.height(2),1);
  cuts.update(.05);
  assert.ok(field.height(1)<.2);
  assert.equal(field.height(2),1);
  cuts.update(.15);
  assert.ok(field.height(2)<.2);
  cuts.update(51);
  cuts.swing(origin,true);
  for(let i=0;i<3;i++)assert.ok(field.height(i)<.2);
});

test('artwork switches retain cuts, coalesce hidden uploads and restore rotated clumps exactly',()=>{
  const native=batch([[0,-1]]), art=batch([[0,-1,PLANT.green,2]]);
  const matrix=new THREE.Matrix4().makeRotationY(.77).scale(new THREE.Vector3(.84,1.35,.87)).setPosition(0,100,-1);
  native.mesh.setMatrixAt(0,matrix);
  const original=native.mesh.instanceMatrix.array.slice();
  let current=native;
  const cuts=groundCuts([],()=>[current.mesh]);
  cuts.swing(origin,true);
  current=art;
  cuts.update(.05);
  assert.ok(art.height(0)<.4);
  assert.ok(native.height(0)<.3);
  assert.deepEqual(native.mesh.instanceMatrix.array.slice(12),original.slice(12));
  for(let i=0;i<510;i++)cuts.update(.1);
  assert.deepEqual(native.mesh.instanceMatrix.array,original);
  assert.equal(art.height(0),2);
  assert.equal(native.mesh.instanceMatrix.updateRanges.length,1);
});

test('reeds, bushes and grass cut once, remember their roots and regrow on separate schedules',()=>{
  const reed={x:.6,y:99.92,z:-1}, bush={x:0,y:100,z:-1.4};
  const grass=batch([[-.4,-1]]);
  const near=batch([[.6,-1,PLANT.green,1.2]]), far=batch([[.6,-1,PLANT.green,1.4]]);
  const cuts=createPlantCuts({
    groundLayers:()=>[[grass.mesh,'grass']],
    otherLayers:active=>active.reed?[near.mesh]:[],
    visitNearby(p,visit){visit(bush,'bush');visit(reed,'reed',[far.mesh]);},
  });
  const hits=cuts.swing(origin,true);
  assert.equal(hits.length,3);
  assert.equal(primaryCut(hits).kind,'reed');
  assert.ok(near.height(0)<.3 && far.height(0)<.32);
  assert.equal(cuts.swing(origin,true).length,0);
  cuts.update(36);
  assert.ok(near.height(0)>.3 && near.height(0)<1.2);
  cuts.update(4);
  assert.equal(near.height(0),Math.fround(1.2));
  assert.equal(far.height(0),Math.fround(1.4));
  assert.equal(cuts.cutAt(reed),undefined);
  assert.equal(cuts.cutAt(bush).scale,.14);
  assert.equal(cuts.swing(origin,true).length,1);
  cuts.update(19);
  assert.ok(cuts.cutAt(bush).scale>.9);
  assert.equal(grass.height(0),1);
  cuts.update(1);
  assert.equal(cuts.cutAt(bush),undefined);
});

test('tree chops focus one trunk, pivot wood and leaves together, leave a stump, then fully restore',()=>{
  const tree={x:0,y:100,z:-2,height:5.2};
  const other={x:.9,y:100,z:-1.8,height:8};
  const stand=[[0,-2,PLANT.green,5.2],[.9,-1.8,PLANT.green,8]];
  const wood=batch(stand), leaves=batch(stand), distant=batch(stand);
  const original=wood.mesh.instanceMatrix.array.slice();
  const cuts=createPlantCuts({
    visitNearby(p,visit){visit(other,'tree');visit(tree,'tree',[distant.mesh]);},
    otherLayers:()=>[wood.mesh,leaves.mesh],
  });
  for(let i=1;i<=3;i++){
    const [hit]=cuts.swing(origin);
    assert.equal(hit.chops,i);
    assert.equal(hit.required,3);
    assert.equal(hit.felled,i===3);
    assert.equal(cuts.cutAt(other),undefined);
    cuts.update(.5);
    assert.ok(wood.height(0)<Math.fround(5.2));
    assert.deepEqual(wood.mesh.instanceMatrix.array,leaves.mesh.instanceMatrix.array);
  }
  cuts.update(.5);
  assert.ok(wood.mesh.instanceMatrix.array[6]<-4);
  assert.equal(cuts.stumps.children.length,1);
  assert.equal(cuts.stumps.children[0].visible,true);
  cuts.update(1);
  assert.equal(wood.height(0),0);
  assert.equal(distant.height(0),0);
  wood.populate([stand[1],stand[0]]);
  cuts.update(.1);
  assert.equal(wood.height(1),0);
  assert.equal(wood.height(0),8);
  cuts.update(80);
  assert.ok(wood.height(1)>1 && wood.height(1)<5);
  assert.ok(cuts.cutAt(tree).felled);
  cuts.update(9);
  assert.equal(cuts.stumps.children.length,0);
  assert.deepEqual(leaves.mesh.instanceMatrix.array,original);
  assert.deepEqual(distant.mesh.instanceMatrix.array,original);
  assert.equal(cuts.swing(origin)[0].chops,1);
});

test('a missed tree heals, smaller trees take two blows and reduced motion skips the fall',()=>{
  const tree={x:0,y:100,z:-2,height:3};
  const cuts=createPlantCuts({visitNearby(p,visit){visit(tree,'tree');}});
  assert.equal(cuts.swing({...origin,heading:Math.PI}).length,0);
  assert.equal(cuts.swing(origin)[0].chops,1);
  cuts.update(16);
  assert.equal(cuts.at(0,-2),undefined);
  assert.equal(cuts.swing(origin,true)[0].chops,1);
  const [felled]=cuts.swing(origin,true);
  assert.equal(felled.felled,true);
  assert.equal(felled.tilt,0);
  assert.equal(felled.scale,0);
  assert.equal(cuts.swing(origin,true).length,0);
  cuts.update(90);
  assert.equal(cuts.swing(origin,true)[0].chops,1);
});

test('a trunk at the side leaves the sickle free and a tall tree takes four aimed blows',()=>{
  const tree={x:1.55,y:100,z:-1,height:8};
  const bush={x:0,y:100,z:-1.2};
  const cuts=createPlantCuts({visitNearby(p,visit){visit(tree,'tree');visit(bush,'bush');}});
  assert.equal(cuts.treeAhead(origin),false);
  assert.equal(cuts.swing(origin,true)[0].kind,'bush');
  const facing={...origin,heading:Math.atan2(tree.x,-tree.z)};
  for(let i=1;i<=4;i++){
    assert.equal(cuts.treeAhead(facing),true);
    const [hit]=cuts.swing(facing,true);
    assert.equal(hit.required,4);
    assert.equal(hit.felled,i===4);
    cuts.update(.6);
  }
  assert.equal(cuts.treeAhead(facing),false);
  assert.equal(cuts.swing(facing,true).length,0);
  cuts.update(90);
  assert.equal(cuts.treeAhead(facing),true);
});

test('a dragonfly selects a standing reed until the taller stem grows back',()=>{
  const clumps=[{x:0,y:100,z:-1,height:1.5},{x:0,y:100,z:1,height:1}];
  const plantCuts=createPlantCuts({visitNearby(p,visit){for(const site of clumps)visit(site,'reed');}});
  const world={plantCuts,sampleHeight:()=>100,sampleWater:()=>false,
    shoreHabitat:{patchesNear:()=>[origin]},shoreReedSites:()=>clumps};
  const target=()=>reedObservation(world,origin)?.top.z;
  assert.equal(target(),-1);
  plantCuts.swing(origin,true);
  assert.equal(target(),1);
  plantCuts.swing({...origin,heading:Math.PI},true);
  assert.equal(target(),undefined);
  plantCuts.update(40);
  assert.equal(target(),-1);
});

test('a hummingbird leaves a clipped flowering bush, then the same shrub recovers',async()=>{
  const {createWildlife}=await import('../js/wildlife.js');
  const {world}=await import('../js/bird-valley.js');
  const cuts=createPlantCuts();
  const habitat={...world,plantCuts:cuts,perchesNear:()=>[]};
  const wildlife=createWildlife(new THREE.Scene(),habitat,{autoPopulate:false,condors:false});
  wildlife.setCalm(true);
  const [bird]=wildlife.spawnGroup('metaltail',-60,10,{r:7});
  const bush=bird.home.shrubs.find(s=>s.perch===bird.perch);
  const {x,y,z}=bush.mesh.position;
  const before=bush.mesh.scale.clone();
  const pose={x,y,z:z+1,heading:0};
  assert.ok(cuts.swing(pose,true,wildlife.visitShrubs).length);
  const ctx={observer:pose,camera:{position:new THREE.Vector3(x,y+1,z+1)}};
  wildlife.update(.05,.05,ctx);
  assert.notEqual(bird.mode,'perch');
  assert.ok(bush.mesh.scale.y<before.y*.2);
  cuts.update(60);
  wildlife.update(.05,.1,ctx);
  assert.deepEqual(bush.mesh.scale,before);
  wildlife.dispose();
});
