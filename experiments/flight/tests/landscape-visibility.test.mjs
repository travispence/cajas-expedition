import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import {SoftwareRenderer} from '../js/software-renderer.js';
import {scaleContactDetail} from '../js/llaviucu-boulders.js';
import {createRoutes} from '../js/routes.js';
import {createViewBatches,createRidgeCuller,surfaceVisibility} from '../js/landscape-visibility.js';

function prepare(options) {
  const cull=createViewBatches();
  const camera=new T.PerspectiveCamera(65,1,.1,2000);
  const geometry=new T.BoxGeometry(1,1,1);
  const source=new T.InstancedMesh(geometry,new T.MeshBasicMaterial(),4);
  geometry.setAttribute('plantKind',new T.InstancedBufferAttribute(new Float32Array([1,2,3,4]),1));
  [7,-9,-30,-110].forEach((z,i)=>{
    source.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,z));
    source.setColorAt(i,new T.Color(.25*i,.5,1));
  });
  const mesh=cull.add(source,options);
  new T.Group().add(mesh);
  const update=()=>{camera.updateMatrixWorld(); cull.update(camera);};
  update();
  return {source,camera,mesh,update};
}

test('turns, cut slots, colour and changing ranges reach the display without moving game objects',()=>{
  const end={value:70},start={value:15};
  const {mesh,source,camera,update}=prepare({end,start});
  assert.equal(mesh.count,1);
  assert.equal(mesh.instanceMatrix.array[14],-30);
  assert.equal(mesh.geometry.attributes.plantKind.getX(0),3);
  assert.equal(mesh.instanceColor.getX(0),.5);
  const version=mesh.instanceMatrix.version;
  update();
  assert.equal(mesh.instanceMatrix.version,version);
  end.value=140;
  update();
  assert.equal(mesh.count,2);
  source.setMatrixAt(2,new T.Matrix4().makeTranslation(0,0,27));
  source.instanceMatrix.needsUpdate=true;
  update();
  assert.equal(mesh.count,1);
  assert.equal(mesh.geometry.attributes.plantKind.getX(0),4);
  source.setColorAt(3,new T.Color(1,.5,0));
  source.instanceColor.needsUpdate=true;
  update();
  assert.equal(mesh.instanceColor.getX(0),1);
  camera.rotation.y=Math.PI;
  update();
  assert.equal(mesh.count,1);
  assert.equal(mesh.instanceMatrix.array[14],27);
  start.value=0;
  update();
  assert.equal(mesh.count,2);
  assert.equal(mesh.instanceMatrix.array[14],7);
  assert.equal(source.count,4);
  assert.equal(source.instanceMatrix.array[30],-9);
  assert.deepEqual([...source.geometry.attributes.plantKind.array],[1,2,3,4]);
});

test('Canvas skips subpixel faces before projection but keeps the same face when the lens resolves it',()=>{
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};
  const renderer=new SoftwareRenderer({getContext:()=>ctx,style:{}});
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(90,1,.1,1500);
  const summitGroup=new T.Group(), geometry=new T.BufferGeometry();
  // A one-metre triangle at 500 m straddles the centre sample at both sizes.
  geometry.setAttribute('position',new T.Float32BufferAttribute([-.5,-.5,-500,.5,-.5,-500,0,.5,-500],3));
  geometry.setIndex([0,1,2]);
  const summit=new T.Mesh(geometry);
  summitGroup.add(summit);
  renderer.setWorld({meta:{nx:1,ny:1,cell:40},summitGroup,waterGroup:new T.Group(),
    windTime:0,sampleHeight:()=>-500,rockSmash:{},digging:{},plantCuts:{}});
  function draw(size,zoom){
    camera.zoom=zoom;
    camera.updateProjectionMatrix();
    renderer.setSize(size,size);
    renderer.render(scene,camera,true);
    return renderer.depth[(size*size-1)/2];
  }
  assert.equal(draw(65,1),0);
  assert.ok(renderer.projectedAt.every(frame=>frame!==renderer.frame));
  assert.ok(draw(65,5)>0);
  assert.equal(draw(65,1),0);
  assert.ok(draw(325,1)>0);
  camera.position.z=-499;
  assert.ok(draw(65,1)>0);
  renderer.dispose();
  geometry.dispose();
  summit.material.dispose();
});

test('changing only the clipping range refreshes the visible instances',()=>{
  const {camera,mesh,update}=prepare({});
  assert.equal(mesh.count,3);
  camera.far=25;
  camera.updateProjectionMatrix();
  update();
  assert.equal(mesh.count,1);
  camera.far=2000;
  camera.updateProjectionMatrix();
  update();
  assert.equal(mesh.count,3);
});

test('casters behind the walker are still available, with only nearby tree geometry in the shadow pass',()=>{
  const focus={value:new T.Vector3()};
  const {mesh,update}=prepare({focus});
  assert.equal(mesh.count,3);
  mesh.castShadow=true;
  update();
  assert.equal(mesh.count,4);
  mesh.onBeforeShadow();
  assert.equal(mesh.count,2);
  assert.equal(mesh.instanceMatrix.array[14],7);
  mesh.onAfterShadow();
  assert.equal(mesh.count,4);
  focus.value.z=-30;
  update();
  mesh.onBeforeShadow();
  assert.equal(mesh.count,1);
  assert.equal(mesh.instanceMatrix.array[14],-30);
  mesh.onAfterShadow();
  assert.equal(mesh.count,3);
});

test('lake and trail tiles retain whole triangles, including corners across a boundary',()=>{
  const surface=new T.BufferGeometry();
  surface.setAttribute('position',new T.Float32BufferAttribute([
    0,0,0, 10,0,10, 10,0,0,
    808,0,0, 808,0,20, 790,0,20,
    1602,0,0, 1606,0,6, 1604,0,5,
  ],3));
  const update=surfaceVisibility(surface,200);
  const eye=new T.Vector3(597,0,20);
  const visible=()=>true, indices=()=>[...surface.index.array.slice(0,surface.drawRange.count)];
  update(eye,visible);
  assert.deepEqual(indices(),[3,4,5],'the near corner is in range');
  const version=surface.index.version;
  update(eye,visible);
  assert.equal(surface.index.version,version);
  update(eye,()=>false);
  assert.deepEqual(indices(),[]);
  update(eye.set(1600,0,0),visible);
  assert.deepEqual(indices(),[6,7,8]);
  update(eye.set(15,0,0),visible);
  assert.deepEqual(indices(),[0,1,2]);
});

test('field camera zoom restores the entire lichen and grass meshes on stable roots',()=>{
  const renderer={getRenderTarget:()=>null,getDrawingBufferSize:size=>size.set(1120,720)};
  const camera=new T.PerspectiveCamera(65,1,.1,100);
  camera.position.z=10;
  for(const lichen of [false,true]){
    const count=lichen?13*18*30:12*6*9;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(3*count),3));
    const mesh=lichen ? new T.InstancedMesh(geometry,new T.MeshBasicMaterial(),2) : new T.Mesh(geometry);
    scaleContactDetail(mesh,lichen);
    assert.equal(new Set(mesh.geometry.index.array).size,count);
    if(lichen)assert.equal(geometry.index,null,'neighbouring hosts keep independent draw ranges');
    const draw=fov=>{
      camera.fov=fov;
      camera.updateProjectionMatrix();
      mesh.onBeforeRender(renderer,null,camera,mesh.geometry);
      return mesh.geometry.drawRange.count;
    };
    const far=draw(65);
    assert.ok(far<count/2);
    assert.equal(far%(lichen?30:9),0);
    assert.equal(draw(6),count);
    assert.equal(draw(65),far);
    const rootSize=lichen?18*30:6*9;
    for(let i=0;i<count;i+=rootSize)assert.ok(mesh.geometry.index.array.slice(0,far).includes(i));
  }
});

test('Canvas retains the selected trail sources without doubling the shared segments',()=>{
  const meta={nx:5,ny:5,cell:40,bounds:[0,0,1,1]};
  const shared=[[0,0],[10,10]],extra=[[10,10],[20,10]];
  const osm={lines:[shared],width:1.4},etapa={lines:[shared,extra],extraLines:[extra],width:1.8};
  const routes=createRoutes({meta},{grid:[5,5,40,0,0,1,1],osm:[],network:[osm],etapa:[etapa]},false);
  const lines=(osm,etapa)=>routes.configure({osm,etapa}).flatMap(group=>group.lines);
  assert.deepEqual(lines(true,true),[shared,extra]);
  assert.deepEqual(lines(true,false),[shared]);
  assert.deepEqual(lines(false,true),[shared,extra]);
  assert.deepEqual(lines(false,false),[]);
});

test('a continuous ridge hides only whole, lower boxes, across either grid axis',()=>{
  const meta={nx:41,ny:31,cell:40};
  function ridge(axis,withGap=false,water=false){
    const grid=new T.PlaneGeometry(1600,1200,40,30).rotateX(-Math.PI/2);
    const points=grid.attributes.position;
    const mask=new Uint8Array(41*31);
    for(let i=0;i<points.count;i++){
      const across=axis==='x'?points.getZ(i):points.getX(i);
      const along=axis==='x'?points.getX(i):points.getZ(i);
      const pass=Math.abs(across)<4;
      if(Math.abs(along)<121 && !(pass&&withGap))points.setY(i,160);
      if(water && pass)mask[i]=1;
    }
    const result=createRidgeCuller(meta,mask);
    result.includeTerrain(grid);
    grid.dispose();
    return result;
  }
  for(const axis of ['x','z']){
    const land=ridge(axis);
    for(const sign of [-1,1]){
      const eye=new T.Vector3(0,10,0),center=new T.Vector3(0,40,0);
      eye[axis]=sign*420;
      center[axis]=-sign*430;
      const box=new T.Box3().setFromCenterAndSize(center,new T.Vector3(110,35,110));
      assert.ok(land.hidden(eye,box));
      assert.equal(ridge(axis,true).hidden(eye,box),false,'a gap cuts the view cone');
      assert.equal(ridge(axis,false,true).hidden(eye,box),false,'water never closes a gap');
      assert.equal(land.hidden(eye,box.clone().expandByPoint(new T.Vector3(0,650,0))),false,'a visible summit survives');
      assert.equal(land.hidden(eye.clone().setY(540),box),false,'the camera can fly above it');
      assert.equal(land.hidden(eye,box.clone().expandByPoint(eye)),false,'the containing tile is safe');
    }
  }
});
