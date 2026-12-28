import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import {skyExposure,includeHighGround,terrainLightAtlas} from '../js/terrain/daylight.js';
import {terrainWindow} from '../js/terrain/detail.js';
import {studyRidges,ridgePatches,distantFaces} from '../js/terrain/fractured-ridges.js';
import {createPlantLead,habitatCells} from '../js/vegetation/cells.js';
import {mountainLight,landscapeLight} from '../js/alpine-light.js';
import {crownRange,crownLimits,crownCount,ledgeVisibility,createViewBatches} from '../js/landscape-visibility.js';
import {canopyMask} from '../js/software-renderer.js';
import {meadowShade} from '../js/vegetation/root-shade.js';
import {mireTurf} from '../js/hydrology/hummocks.js';
import {uprightRoot} from '../js/vegetation/buffers.js';
import {createGroundLayers} from '../js/vegetation/ground.js';
import {createPlantQuality} from '../js/vegetation/quality.js';

test('a brief dip at speed has bounded work and the lens and landing restore the exact same rooted disk',()=>{
  const q=createPlantQuality(),parent=new T.Group(),eye=new T.Vector3();
  q.apply({profile:'high'});
  let speed=280,grid;
  const bands=createGroundLayers({quality:q.current,parent,painted:[],light(){},views:createViewBatches(q.current),
    sunTint:new T.MeshBasicMaterial(),lead:{reading:()=>({speed}),warm(){}},
    plots(name){
      if(name!=='Hummocks')return {visit(){},clear(){}};
      return grid=habitatCells({name,spacing:4,side:2,limit:1360,sample:(x,z)=>({
        x:x*4,y:0,z:z*4,rank:0,size:1,sin:0,cos:1,r:1,g:1,b:1,h:.6
      })});
    }});
  function show(height,projection=1.5){
    bands.update(eye.set(7,height,0),height,true,projection);
    const b=bands.draws.stand.buffer;
    return b.instanceMatrix.array.slice(0,b.count*16);
  }
  show(88);
  const incoming=show(60);
  assert.equal(grid.stats().built,72);
  assert.ok(incoming.length>0);
  const crossing=show(48);
  assert.equal(grid.stats().built,144);
  assert.ok(crossing.length>incoming.length);
  const full=show(60,4);
  assert.ok(full.length>incoming.length);
  for(const end of ['walk','stop']){
    grid.clear();
    bands.update(eye.set(320,93,0),93,true,1.5);
    bands.update(eye.set(320,32,0),32,true,1.5);
    show(80);
    assert.ok(show(60).length<full.length);
    if(end==='stop')speed=0;
    assert.deepEqual(show(end==='walk'?2:60),full);
  }
});

test('streamed roots restore the exact transform even in a previously tilted slot',()=>{
  const p=new T.Vector3(-1744.603,1155.028,2912.576),up=new T.Vector3(0,1,0);
  const data=new Float32Array(48).fill(8);
  for(let i=0;i<300;i++){
    const turn=i*.143,width=.17+i/100,height=2.3-i/210;
    uprightRoot(data,1,p.x,p.y,p.z,turn,width,height);
    const q=new T.Quaternion().setFromAxisAngle(up,turn);
    const expected=new T.Matrix4().compose(p,q,new T.Vector3(width,height,width));
    for(let j=0;j<16;j++)assert.ok(data[16+j]===Math.fround(expected.elements[j]));
  }
  assert.ok(data.slice(0,16).every(x=>x===8) && data.slice(32).every(x=>x===8));
});

test('peat contacts invalidate shade on entry, movement and exit, never across empty ground',()=>{
  let wet=false;
  const turf=mireTurf({parent:new T.Group(),quality:{share:{shore:1},lod:1},light:m=>m,
    plots:()=>({visit(x,z,r,accept){
      if(wet)accept({x,z,y:0,angle:.4,radius:.8,dx:.04,dz:-.06,h:.22,shade:.53,order:.1});
    }})});
  const visit=(x,height=1)=>turf.update(new T.Vector3(x,height,0),height);
  assert.equal(visit(0),false);
  assert.equal(visit(8),false);
  wet=true;
  assert.equal(visit(16),true);
  assert.equal(visit(17),false);
  assert.equal(visit(21),true);
  let shadows=0;
  turf.roots(()=>shadows++);
  assert.equal(shadows,1);
  wet=false;
  assert.equal(visit(26),true);
  assert.equal(visit(30),false);
  wet=true;
  assert.equal(visit(36),true);
  assert.equal(visit(36,200),true);
  assert.equal(visit(37,200),false);
  turf.mesh.geometry.dispose();turf.mesh.material.dispose();turf.mesh.dispose();
});

test('sky shelter distinguishes a cirque from an open shoulder without inventing a ridge on an incline',()=>{
  const meta={nx:49,ny:49,cell:40};
  function read(z){
    const field=skyExposure(meta,Float32Array.from({length:49**2},(_,i)=>3700+z(i%49-24,Math.floor(i/49)-24)));
    const centre=2*(24*49+24);
    return [...field.slice(centre,centre+2)];
  }
  assert.deepEqual(read(()=>0),[0,128]);
  assert.equal(read((x,y)=>3*x+9*y)[1],128);
  const bowl=read((x,y)=>18*Math.hypot(x,y)),peak=read((x,y)=>-18*Math.hypot(x,y));
  assert.ok(bowl[0]>130 && bowl[1]<64);
  assert.ok(peak[0]===0 && peak[1]>192);
});

test('the illumination map respects the asymmetric eastern extension and never overwrites habitat',()=>{
  const meta={nx:12,ny:8,cell:40,originX:3};
  const height=new Float32Array(96).fill(3660),habitat=Uint8Array.from({length:384},(_,i)=>i%255);
  const matrix=new T.Matrix4().makeScale(44,31,24).setPosition(0,660,60);
  for(const scale of [1,2]){
    const {data,width,height:h}=terrainLightAtlas(meta,height,habitat,[{instances:matrix.elements}],
      [{trees:[{x:200,z:-60,h:9}]}],scale);
    assert.equal(data.length,width*h*4);
    for(let j=0;j<8;j++)assert.deepEqual(data.slice(j*width*4,(j*width+12)*4),habitat.slice(j*48,j*48+48));
    function cell(x,y,c){return data[((8+y*scale)*width+x*scale)*4+c];}
    assert.ok(cell(3,2,2)>120);
    assert.ok(cell(8,5,3)>0);
    assert.equal(cell(8,5,2),0);
    assert.equal(cell(3,2,3),0);
  }
});

test('a fast approach prepares the next bank without moving the drawn window, and turns and jumps recover immediately',()=>{
  const world={width:800,depth:800,meta:{nx:21,ny:21,cell:40},sampleBase:()=>0};
  const field={layers:1},visible=new Set(),calls=[];
  const update=terrainWindow(world,field,id=>{calls.push(id);return field.layers;},
    (id,version)=>{assert.equal(version,field.layers);visible.add(id);return ()=>visible.delete(id);});
  const camera={position:new T.Vector3(18,17,-20)},east={vx:200,vz:0,speed:200};
  update(camera);
  assert.equal(visible.size,49);
  const first=[...visible];
  calls.length=0;
  for(let n=0;n<15;n++)update(camera,east);
  assert.deepEqual([...visible],first);
  assert.equal(calls.length,14);
  calls.length=0;
  camera.position.x+=40;
  update(camera);
  assert.equal(calls.length,0);
  assert.equal(visible.size,49);
  assert.ok(visible.has(14+10*21));
  camera.position.set(-393,15,396);
  update(camera);
  assert.equal(visible.size,16);
  assert.ok(visible.has(0));
  camera.position.set(18,17,-20);
  update(camera,east);
  field.layers=2;
  update(camera,{vx:0,vz:200,speed:200});
  assert.equal(visible.size,49);
  camera.position.y=300;
  update(camera);
  assert.equal(visible.size,0);
  camera.position.y=2;
  update(camera);
  assert.equal(visible.size,49);
});

test('the vegetation lead follows motion, bounds work per frame and resets on map travel',()=>{
  const lead=createPlantLead(),eye={x:0,z:0},offset={};
  const grid=habitatCells({name:'approach',spacing:1.5,side:12,limit:16,sample:()=>null});
  for(let i=0;i<20;i++){eye.z-=15;lead.update(eye,1/30);}
  lead.project(.38,26,offset);
  assert.ok(Math.abs(offset.z+26)<.001);
  lead.warm(grid,300,3,42);
  assert.equal(grid.stats().prefetched,6);
  eye.x=1600;
  lead.update(eye,1/60);
  lead.warm(grid,300,3,42);
  assert.equal(lead.project(.38,26,offset).z,0);
  assert.equal(grid.stats().prefetched,9);
});

test('visual peaks raise the reflected and lit skyline without moving a surveyed sample',()=>{
  const meta={nx:9,ny:7,cell:40,originX:2};
  const height=Float32Array.from({length:63},(_,i)=>3800+30*(i%9));
  const original=height.slice();
  const {uMassif}=mountainLight(meta,height,3000);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([
    -20,845,0,   // exactly on the tilted plane
    0,885,0,     // 25 m above it
    0,875,0,     // the lower, overlapping face
    120,920,40,  // below the surface
    6000,1200,0, // outside the survey
  ],3));
  const rises=includeHighGround(meta,height,3000,uMassif.value,[g]);
  const {data}=uMassif.value.image;
  assert.deepEqual(height,original);
  for(let i=0;i<height.length;i++){
    assert.equal(rises[i],i===29?25:0);
    assert.equal((data[2*i]*256+data[2*i+1])/8,height[i]+rises[i]);
  }
  g.dispose();uMassif.value.dispose();
});

test('card counts never truncate a partly visible crown and a long lens restores the original slots',()=>{
  const limits=crownLimits(537);
  const normal=crownRange(2000,1.5,720),zoom=crownRange(2000,8,720);
  assert.equal(normal,2000);
  assert.equal(crownCount(limits,537,2010,normal),537);
  assert.ok(crownCount(limits,537,8500,normal)<70);
  assert.equal(crownCount(limits,537,8500,zoom),537);
  for(const active of [0,1,207,537]){
    for(let d=2000;d<38000;d+=81){
      const drawn=crownCount(limits,active,d,normal);
      assert.ok(drawn<=active);
      if(drawn<active)assert.ok(limits[drawn]*normal<d);
    }
  }
});

test('occluded ledges share a conservative bound across shapes and reappear from a higher lens',()=>{
  const batches=createViewBatches(), tested=[];
  const sample=ledgeVisibility((eye,box)=>{
    tested.push(box.clone());
    return eye.y<40 && box.min.x<100;
  },6);
  const matrix=new T.Matrix4();
  function rocks(xs){
    const source=new T.InstancedMesh(new T.BoxGeometry(2,2,2),new T.MeshBasicMaterial(),xs.length);
    for(const [i,x] of xs.entries())source.setMatrixAt(i,matrix.makeScale(3,10,4).setPosition(x,0,-600));
    return batches.add(source,{travel:6,visibleFrom:sample(source)});
  }
  const cliffs=rocks([12,22,180]),toes=rocks([67]);
  const camera=new T.PerspectiveCamera(70,1,1,5000);
  camera.updateMatrixWorld();
  batches.update(camera);
  assert.equal(tested.length,2);
  assert.deepEqual(tested[0].min.toArray(),[3,-18,-610]);
  assert.deepEqual(tested[0].max.toArray(),[76,16,-590]);
  assert.equal(cliffs.count,1);
  assert.equal(toes.count,0);
  assert.equal(cliffs.instanceMatrix.array[12],180);
  camera.position.y=50;
  camera.updateMatrixWorld();
  batches.update(camera);
  assert.equal(tested.length,4);
  assert.equal(cliffs.count,3);
  assert.equal(toes.count,1);
});

test('a meadow refresh preserves tree, root and boulder shade channels',()=>{
  const size=48,rgba=new Uint8Array(size*size*4).fill(103);
  const paint=meadowShade(rgba,size,15);
  const grass={instanceMatrix:{array:new T.Matrix4().elements},count:1};
  paint(grass,{x:0,z:0});
  assert.ok(rgba.some((v,i)=>i%4===1 && v>0));
  assert.ok(rgba.every((v,i)=>i%4===1 || v===103));
  grass.count=0;
  paint(grass,{x:0,z:0});
  assert.ok(rgba.every((v,i)=>v===(i%4===1?0:103)));
});

test('a Canvas shadow uses living trees, follows a cut and returns on regrowth',()=>{
  let width=1,visits=0;
  const world={vegetationEnabled:true,plantCuts:{footprintRevision:0,at:()=>({width})},
    wildFlora:{cell:1,visitPlants(x,z,r,add){visits++;add({x:0,z:0,height:6},'tree');add({x:12,z:0,height:2},'bush');}}};
  const tile={x:0,z:0},center=128*256+128;
  assert.equal(canopyMask(tile,world)[center],255);
  assert.equal(canopyMask(tile,world)[center+48],0);
  assert.equal(visits,1);
  width=0;world.plantCuts.footprintRevision++;
  assert.equal(canopyMask(tile,world),null);
  width=1;world.plantCuts.footprintRevision++;
  tile.x=8;
  assert.equal(canopyMask(tile,world)[center-32],255);
  world.vegetationEnabled=false;
  assert.equal(canopyMask(tile,world),null);
});

test('canopy lighting binds the live map only to plants and paths, never to its own rock casters',()=>{
  const alpine=mountainLight({nx:2,ny:2,cell:40},[0,0,0,0],0);
  Object.assign(alpine,{uUnderstory:{value:new T.DataTexture()},uUnderstoryActive:{value:1},
    uUnderstoryOrigin:{value:new T.Vector2()},uUnderstoryScale:{value:1/216}});
  const pass=landscapeLight({alpine,noiseGLSL:'',sun:{value:new T.Vector3(1,1,0)},
    strength:{value:1},time:{value:0}});
  for(const options of [{tips:true},{ground:true},{stone:true}]){
    const m=pass.light(new T.MeshLambertMaterial(),options);
    const shader={...T.ShaderLib.lambert,uniforms:{}};
    m.onBeforeCompile(shader,null);
    assert.equal(shader.uniforms.uUnderstory,options.stone?undefined:alpine.uUnderstory);
    assert.equal(shader.vertexShader.includes('texture2D(uUnderstory,'),!options.stone);
    assert.ok(!shader.fragmentShader.includes('texture2D(uUnderstory,'));
    m.dispose();
  }
  pass.dispose();alpine.uMassif.value.dispose();alpine.uUnderstory.value.dispose();
});

test('the last detailed ridge and first distant ridge have identical triangles, normals and weathering',()=>{
  for(const regional of [true,false]){
    const patch=ridgePatches({...studyRidges.togllacocha,regional},()=>982,()=>1)[0];
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(patch.positions,3));
    g.setAttribute('weathering',new T.BufferAttribute(patch.tones,3));
    g.setIndex(new T.BufferAttribute(patch.indices,1));
    g.computeVertexNormals();
    const far=distantFaces(g,patch);
    const {ridgeTarget:t,ridgeNormal:n,ridgeTone:w}=g.attributes;
    const point=(a,i)=>[a.getX(i),a.getY(i),a.getZ(i)].join(',');
    const collapsed=new Map();
    for(const i of far)collapsed.set(point(g.attributes.position,i),i);
    const projected=Array.from({length:t.count},(_,i)=>{
      const id=collapsed.get(point(t,i));
      assert.ok(Number.isInteger(id));
      assert.equal(point(n,id),point(n,i));
      assert.equal(point(w,id),point(w,i));
      return id;
    });
    const triangles=[];
    for(let i=0;i<patch.indices.length;i+=3){
      const a=projected[patch.indices[i]],b=projected[patch.indices[i+1]],c=projected[patch.indices[i+2]];
      if(a!==b && a!==c && b!==c)triangles.push(a,b,c);
    }
    assert.deepEqual(new Uint16Array(triangles),far);
    g.dispose();
  }
});
