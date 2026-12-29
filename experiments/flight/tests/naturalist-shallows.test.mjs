import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,PerspectiveCamera,Triangle,Vector3} from '../vendor/three.module.js';
import {buttercup,milfoil,waterSprig} from '../js/illincocha/shallows.js';
import {createIllincocha} from '../js/illincocha/habitat.js';
import {lakeId} from '../js/illincocha/site.js';
import {waterline} from '../js/illincocha/waterline.js';

const data=(g)=>g.userData.organs;
const seeds=[13,25,87,155,526];
for(const type of [buttercup,milfoil]){
  test(type+' preserves its attachment frames under observation',()=>{
    for(const seed of seeds){
      const walk=waterSprig(type,seed);
      const far=waterSprig(type,seed,true);
      const lens=waterSprig(type,seed,false,true);
      const again=waterSprig(type,seed,false,true);
      assert.deepEqual(data(walk),data(lens));
      assert.deepEqual(lens.attributes.position.array,again.attributes.position.array);
      assert.deepEqual(lens.index.array,again.index.array);
      assert.deepEqual(lens.attributes.color.array,again.attributes.color.array);
      for(const key of Object.keys(data(far))){
        const near=data(lens)[key];
        for(const q of data(far)[key])assert.ok(near.some(v=>q.equals(v)));
      }
      assert.ok(walk.boundingSphere.center.distanceTo(lens.boundingSphere.center)<.003);
      assert.ok(Math.abs(walk.boundingSphere.radius-lens.boundingSphere.radius)<.003);
      const triangle=new Triangle(),v=new Vector3();
      for(const [shape,max] of [[far,740],[walk,3200],[lens,46000]]){
        const {position,normal,color,uv}=shape.attributes;
        for(const a of [position,normal,color,uv]){
          assert.equal(a.count,position.count);
          assert.ok(a.array.every(Number.isFinite));
        }
        assert.ok(shape.index.array instanceof Uint16Array);
        assert.ok(shape.index.array.every(i=>i<position.count));
        assert.ok(shape.index.count/3<=max);
        for(let j=0;j<uv.count;j++){
          assert.ok(uv.getX(j)<0);
          assert.ok(v.fromBufferAttribute(normal,j).lengthSq()>.98);
        }
        const idx=shape.index.array;
        for(let k=0;k<idx.length;k+=3){
          triangle.setFromAttributeAndIndices(position,idx[k],idx[k+1],idx[k+2]);
          assert.ok(triangle.getArea()>1e-16);
        }
        shape.computeBoundingBox();
        const box=shape.boundingBox;
        assert.ok(box.min.y<-.004&&box.max.y>.012);
        assert.ok(Math.max(...box.max.toArray(),...box.min.toArray().map(Math.abs))*1.27<.43);
      }
    }
  });
}

test('the standing surface separates floating leaves and flowers from the submerged fronds',()=>{
  for(const seed of seeds){
    const mil=data(waterSprig(milfoil,seed,false,true));
    const ran=data(waterSprig(buttercup,seed,false,true));
    assert.ok(mil.Whorl.length>=12);
    assert.ok(mil.Frond.every(p=>p.y<-.003));
    assert.ok(mil.Whorl.every(p=>p.y>.008));
    assert.ok(ran.Flower.length>=5);
    assert.ok(ran.Flower.every(p=>p.y>.010&&p.y<.030));
    assert.ok(ran.Leaf.length>=60);
    assert.ok(ran.Leaf.every(p=>p.y>.0002&&p.y<.0013));
  }
});

test('the interface follows true plant tissue without changing leaf geometry',()=>{
  for(const type of [buttercup,milfoil])for(const seed of seeds){
    const margin=waterline();
    const shore=waterSprig(type,seed),plain=waterSprig(type,seed,false,true);
    const lens=waterSprig(type,seed,false,true,margin);
    for(const key of Object.keys(plain.attributes)){
      assert.deepEqual(lens.attributes[key].array,plain.attributes[key].array);
    }
    assert.deepEqual(lens.index.array,plain.index.array);
    const film=margin.geometry(lens,shore);
    const {position,shore:tag}=film.attributes;
    assert.equal(tag.count,position.count);
    assert.ok(tag.array.every(Number.isFinite)&&position.array.every(Number.isFinite));
    assert.ok(film.index.array instanceof Uint16Array);
    assert.ok(film.index.array.every(i=>i<position.count));
    assert.ok(film.index.count/3<7900);
    assert.ok(film.index.count/3+lens.index.count/3<46000);
    const centres=[];
    let reflected=0,submerged=0;
    for(let i=0;i<position.count;i++){
      const kind=tag.getY(i),height=position.getY(i);
      if(kind===-1&&height<-.0002)submerged++;
      if(kind===-2&&height>.012)reflected++;
      if(kind>=0)assert.equal(height,0);
      if(kind>1&&kind<2&&tag.getX(i)===0)centres.push(new Vector3().fromBufferAttribute(position,i));
    }
    assert.ok(submerged>50&&reflected>10);
    if(type===buttercup)for(const leaf of data(lens).Leaf){
      // Centres of contact sit directly below the floating blades.
      const centre=leaf.clone().setY(0);
      assert.ok(centres.some(p=>p.distanceTo(centre)<.00016));
    }
    for(const g of [shore,plain,lens,film])g.dispose();
  }
});

test('one patch follows the camera and releases its geometry on shutdown',()=>{
  const water=(x,z)=>((x-2111)/91)**2+((z+2346)/75)**2<1;
  const terrain=(x,z)=>983+Math.max(0,z+2270)*.036;
  const uniforms={uMilfoilRow:{value:.5},uTime:{value:0},uSunStrength:{value:1.2},uWaves:{value:null}};
  const world={
    lakes:[{sourceId:lakeId,index:0,worldY:983}],sampleHeight:terrain,sampleBase:terrain,
    sampleWater:water,sampleWaterLevel:(x,z)=>water(x,z)?983:undefined,
    vegetationEnabled:true,vegetationGroup:new Group(),onTrail:()=>false,lightPlants:m=>m,
    waterGroup:{children:[{material:{}},{material:{uniforms}}]},
  };
  const lake=createIllincocha(world,false);
  const quality={share:{wood:1,shrub:1,shore:1},version:0,lod:1};
  const camera=new PerspectiveCamera(60,1.6,.05,200);
  camera.position.set(2115,984.63,-2269);
  function view(fov,site){
    camera.fov=fov;
    if(site)camera.lookAt(site.mesh.position);
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    lake.update(camera.position,true,quality,camera);
    return [...lake.photoTargets(camera)].filter(x=>[buttercup,milfoil].some(k=>x.species.id==='plant:'+k))
      .map(x=>({mesh:x.objects[0],g:x.objects[0].geometry,center:x.center,radius:x.radius,id:x.species.id}));
  }
  const subjects=view(60);
  assert.ok(subjects.length>=6);
  const first=subjects.find(x=>x.id==='plant:'+buttercup),second=subjects.find(x=>x.id==='plant:'+milfoil);
  const inspect=site=>{
    const query=view(5,site);
    const change=query.filter((q,i)=>q.g!==subjects[i].g);
    assert.equal(change.length,1);
    const [q]=change;
    assert.equal(q.mesh,site.mesh);
    assert.deepEqual(q.center,site.center);
    assert.equal(q.radius,site.radius);
    assert.deepEqual(data(q.g),data(site.g));
    assert.ok(q.g.index.count>site.g.index.count*4);
    return q.g;
  };
  const films=()=>lake.group.children.filter(m=>m.geometry?.attributes.shore);
  assert.equal(films().length,0);
  const a=inspect(first);
  const [film]=films(),contact=film.geometry;
  assert.equal(film.material.transparent,true);
  assert.equal(film.material.depthWrite,false);
  for(const key of ['uTime','uSunStrength','uWaves'])assert.equal(film.material.uniforms[key],uniforms[key]);
  assert.deepEqual(film.matrix,first.mesh.matrix);
  const b=inspect(second),other=film.geometry;
  assert.notEqual(other,contact);
  assert.deepEqual(film.matrix,second.mesh.matrix);
  assert.equal(first.mesh.geometry,first.g);
  assert.equal(inspect(first),a);
  assert.equal(film.geometry,contact);
  assert.deepEqual(films(),[film]);
  lake.update(camera.position,false,quality,camera);
  assert.equal(film.visible,false);
  assert.equal(first.mesh.geometry,first.g);
  assert.equal(inspect(first),a);
  assert.deepEqual(view(60).map(q=>q.g.id),subjects.map(q=>q.g.id));
  assert.equal(film.visible,false);
  quality.extra=false;
  assert.deepEqual(view(4).map(q=>q.g.id),subjects.map(q=>q.g.id));
  quality.extra=true;
  quality.simple=true;
  assert.deepEqual(view(4).map(q=>q.g.id),subjects.map(q=>q.g.id));
  quality.simple=false;
  quality.share.shore=0;quality.version++;
  assert.deepEqual(view(4),[]);
  quality.share.shore=1;quality.version++;
  let count=0;
  for(const shape of [a,b,contact,other,film.material])shape.addEventListener('dispose',()=>count++);
  inspect(second);
  lake.dispose();
  assert.equal(films().length,0);
  assert.equal(second.mesh.geometry,second.g);
  assert.equal(count,5);
  lake.dispose();
  assert.equal(count,5);
});
