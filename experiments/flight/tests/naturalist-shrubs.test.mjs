import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh,MeshBasicMaterial,DoubleSide,PerspectiveCamera,Raycaster,Vector3} from '../vendor/three.module.js';
import {sprig,frame,offset,radial} from '../js/avifauna/shrub-shoots.js';
import {blossom} from '../js/avifauna/shrub-flowers.js';
import {createNectarPlant,growthForm} from '../js/avifauna/nectar.js';
import {fieldSubjects,photoRegion} from '../js/photo-wildlife.js';
import {createThicket} from '../js/avifauna/thickets.js';
import {disposeShrubLens,observeShrubs,shrubLevel} from '../js/avifauna/shrub-lens.js';

const up=new Vector3(0,1,0),down=up.clone().negate();
const sites=[3140,3550,3890].map(elevation=>({elevation,scrub:true}));
function geometry(mesh){
  const g=mesh.geometry;
  assert.ok(g.attributes.lamina?.normalized);
  assert.equal(g.attributes.lamina.count,g.attributes.position.count);
  // Only one microscope shrub. The densest Miconia spends extra
  // triangles on the rolled undersides which cross the bird's feet.
  const maximum=mesh.userData.plantId==='miconia-salicifolia'?137000:mesh.userData.plantId==='hesperomeles-obtusifolia'?120000:110000;
  assert.ok(g.index.count/3<maximum,mesh.name+' '+g.index.count/3);
  for(const a of Object.values(g.attributes))
    assert.ok(a.array.every(Number.isFinite),mesh.name+' '+a.name);
  assert.ok(g.index.array.every(k=>k<g.attributes.position.count));
  assert.equal(mesh.children.length,0);
  assert.ok(!Array.isArray(mesh.material));
}

// SHRUB_FORMS=8 also exercises the complete set of near-field shoot
// habits. Several of them share a single distant mesh and flower map.
test('near and microscope growth forms preserve all eight templates and four approaches',()=>{
  const exhaustive=process.env.SHRUB_FORMS==='8';
  const templates=new Set(),seen=new Set();
  for(const site of [sites[0],sites[2]])for(let i=1;i<=(exhaustive?256:25);i++){
    const base=createNectarPlant(i,site);
    templates.add(base.mesh.geometry);
    const id=base.mesh.userData.plantId+'-'+(i&1)+'-'+(exhaustive?growthForm(i):'');
    if(seen.has(id))continue;
    seen.add(id);
    for(const level of [1,2]){
      const {mesh,flowers,perch,axes}=createNectarPlant(i,site,level);
      assert.deepEqual(axes,base.axes);
      assert.deepEqual(perch,base.perch);
      assert.deepEqual(flowers,base.flowers);
      geometry(mesh);
      assert.equal(mesh.geometry,createNectarPlant(i,site,level).mesh.geometry);
      assert.equal(mesh.userData.plantId,base.mesh.userData.plantId);
      const v=new Vector3();
      const pos=mesh.geometry.attributes.position;
      let foot=false;
      for(let j=0;j<pos.count;j++){
        v.fromBufferAttribute(pos,j);
        if(v.distanceTo(perch)<.00001)foot=true;
        if(v.y>perch.y+.001)assert.ok(v.distanceTo(perch)>.07,mesh.name+' obstructed perch');
      }
      assert.ok(foot,'No twig contact');
      for(const [j,flower] of flowers.entries()){
        const out=new Vector3(flower.x,0,flower.z).normalize();
        out.y=-.45;
        const directions=[-.5,0,.5].map(yaw=>out.clone().normalize().applyAxisAngle(up,yaw));
        for(const direction of [...directions,axes[j]]){
          const ray=new Raycaster(flower,direction,.0006,.135);
          const [hit]=ray.intersectObject(mesh);
          assert.ok(!hit,mesh.name+' blocked at '+(1000*hit?.distance)+' mm');
        }
      }
    }
  }
  assert.equal(templates.size,8);
  assert.equal(seen.size,exhaustive?64:8);
});

test('returning from a flower rim never weaves a membrane across the throat',()=>{
  const mat=new MeshBasicMaterial({side:DoubleSide});
  // The old approach rays ended in front of the corolla. Cast another
  // ring just inside the filaments, going inward around the style.
  for(const level of [1,2])for(const key of ['fuchsia','ribes','brachyotum']){
    const angle=1.32,flowers=[],m=sprig(level,157);
    blossom[key](m,new Vector3(),angle,flowers);
    const mesh=new Mesh(m.finish(),mat);
    const bell=key==='brachyotum',long=key==='fuchsia';
    const axis=radial(angle,long?-.61:bell?-.65:-.55);
    if(bell)axis.addScaledVector(radial(angle+Math.PI/2),-.15);
    axis.normalize();
    const around=frame(axis);
    const lip=offset(flowers[0],axis,long?-.011:0);
    const spokes=process.env.SHRUB_FORMS==='8'?180:24;
    for(let i=0;i<spokes;i++){
      const origin=offset(lip,around(2*i*Math.PI/spokes),long?.00158:.0008).addScaledVector(axis,.00023);
      const ray=new Raycaster(origin,axis.clone().negate(),0,.024);
      const [hit]=ray.intersectObject(mesh);
      assert.ok(hit&&hit.distance>(long?.011:.0035),key+' at level '+level+' has no open tube');
    }
    mesh.geometry.dispose();
  }
  mat.dispose();
});

test('each detailed lookout holds both feet, keeps the skyline clear and supplies a visible organ',()=>{
  for(const site of sites)for(let seed=0;seed<3;seed++)for(const level of [1,2]){
    const base=createThicket(seed,site);
    const {mesh,perch}=createThicket(seed,site,level);
    assert.deepEqual(perch,base.perch);
    geometry(mesh);
    const points=Object.values(mesh.geometry.userData.organs).flat();
    assert.ok(points.length);
    for(const tip of points)assert.ok(mesh.geometry.boundingSphere.containsPoint(tip));
    mesh.position.set(10394,167,4733);
    mesh.updateMatrixWorld();
    for(const x of [-.024,0,.024]){
      const feet=mesh.localToWorld(perch.clone().add(new Vector3(x,0,0)));
      const [hit]=new Raycaster(feet.clone().addScaledVector(up,.3),down).intersectObject(mesh);
      assert.ok(hit&&hit.point.distanceTo(feet)<.0005,mesh.name+' missed the twig');
    }
    const eye=mesh.localToWorld(perch.clone().addScaledVector(up,.06));
    for(let i=0;i<12;i++){
      const dir=new Vector3(Math.cos(i*Math.PI/6),0,Math.sin(i*Math.PI/6));
      assert.equal(new Raycaster(eye,dir).intersectObject(mesh).length,0,mesh.name);
    }
  }
});

test('camera keeps a bounded set near the centre, recovers off-axis flowers and leaves hidden plants alone',()=>{
  const camera=new PerspectiveCamera(58,1.6,.05,200);
  const group=new Group(),owned=[];
  for(let i=0;i<12;i++){
    const q=createNectarPlant(i+1,{elevation:3250,bill:.035});
    q.mesh.position.set((i-4)*.64,0,-4.7-i*.3);
    group.add(q.mesh);
    owned.push({...q,original:q.mesh.geometry});
  }
  camera.position.y=.85;
  observeShrubs(group,camera);
  assert.equal(owned.filter(p=>p.mesh.geometry!==p.original).length,4);
  const {mesh,flowers,original}=owned[4];
  const aim=mesh.localToWorld(flowers[0].clone());
  camera.lookAt(aim);camera.fov=2.3;camera.updateProjectionMatrix();
  observeShrubs(group,camera,.8);
  assert.equal(mesh.geometry,createNectarPlant(5,{elevation:3250,bill:.035},2).mesh.geometry);
  mesh.visible=false;
  observeShrubs(group,camera);
  assert.equal(mesh.geometry,original);
  camera.lookAt(0,0,10);
  observeShrubs(group,camera);
  assert.ok(owned.every(q=>q.mesh.geometry===q.original));
  shrubLevel(mesh,1);
  const near=mesh.geometry;
  shrubLevel(mesh,0);
  disposeShrubLens();
  shrubLevel(mesh,1);
  assert.notEqual(mesh.geometry,near);
});


test('tight crops of a real flower or berry remain eligible for the same shutter visibility check',()=>{
  const frame={x:.16,y:.08,width:.68,height:.84};
  const camera=new PerspectiveCamera(2.5,1.6,.055,200);
  const group=new Group(),wildlife={enabled:true,group,targets:()=>[]};
  const options={camera,wildlife,lagoon:{photoTargets:()=>[]}};
  for(const factory of [createThicket,createNectarPlant])for(const site of sites){
    const {mesh}=factory(11,site,2);
    mesh.position.set(2,17,81);
    group.add(mesh);mesh.updateMatrixWorld(true);
    const organ=Object.values(mesh.geometry.userData.organs).flat()[0];
    const target=mesh.localToWorld(organ.clone());
    const original=mesh.localToWorld(mesh.geometry.boundingSphere.center.clone());
    camera.position.copy(target).add(new Vector3(.2,.12,1.32));
    camera.lookAt(target);camera.updateMatrixWorld();
    const [plant]=fieldSubjects({...options,focus:target.distanceTo(camera.position)});
    assert.ok(plant.center.distanceTo(target)<1e-6);
    const area=photoRegion(plant,camera,frame);
    assert.ok(Math.abs(area.y-.5)<1e-6);
    assert.equal(plant.objects[0],mesh);
    assert.equal(plant.species.id,'plant:'+mesh.userData.plantId);
    camera.lookAt(original);camera.updateMatrixWorld();
    assert.ok([...fieldSubjects(options)][0].center.distanceTo(original)<1e-7);
    camera.lookAt(camera.position.clone().add(new Vector3(0,0,1)));
    camera.updateMatrixWorld();
    assert.equal(photoRegion([...fieldSubjects(options)][0],camera,frame),null);
    mesh.visible=false;
    assert.equal([...fieldSubjects(options)].length,0);
    group.remove(mesh);
  }
});

