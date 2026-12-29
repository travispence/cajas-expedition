import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshStandardMaterial,Triangle,Vector3} from '../vendor/three.module.js';
import {loadPlantGeometry} from '../js/plant-geometry.js';
import {attachOpticalGrain,opticalBark,opticalTreeIds,opticalTreeURL} from '../js/optical-trees.js';

test('tree grain chains lighting and wind without staining a subsequent flower',()=>{
  const m=new MeshStandardMaterial();
  m.customProgramCacheKey=()=>'wind';
  m.onBeforeCompile=shader=>{shader.uniforms.uWind={value:7};};
  assert.equal(opticalBark(m,null),m);
  assert.equal(m.customProgramCacheKey(),'wind');
  const maps={bark:{},moss:{}};
  opticalBark(m,maps);
  assert.deepEqual(m.defaultAttributeValues.paperAxis,[0,0,0]);
  assert.match(m.customProgramCacheKey(),/^wind-.+/);
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'};
  m.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uWind.value,7);
  assert.equal(shader.uniforms.uYoungBark.value,maps.bark);
  assert.equal(shader.uniforms.uYoungMoss.value,maps.moss);
  assert.match(shader.vertexShader,/vPaperAxis=paperAxis/);
  assert.match(shader.fragmentShader,/vPaperAxis\.z>\.01/);
  m.dispose();
});

// Mirror the wild flora's untransformed flower landing candidates. A
// canonical corymb may turn or bend, but nectar must remain accessible.
function feedingPoints(g,side){
  const {position:p,color:c}=g.attributes;
  const rank=[];
  for(let i=0;i<p.count;i++){
    const height=p.getY(i)/g.boundingBox.max.y;
    if(height<.48)continue;
    const r=c.getX(i),green=c.getY(i),b=c.getZ(i);
    rank.push([i,height+Math.min(1.4,2.5*Math.max(b-green,r-green,.5*Math.min(r,green,b)))]);
  }
  const points=[];
  for(const [i] of rank.sort((a,b)=>b[1]-a[1])){
    const p0=new Vector3().fromBufferAttribute(p,i);
    if(points.every(q=>q.distanceTo(p0)>.115*side))points.push(p0);
    if(points.length===3)break;
  }
  return points;
}

function distance(point,g){
  const t=new Triangle(),q=new Vector3(),idx=g.index.array;
  let d=Infinity;
  for(let k=0;k<idx.length;k+=3){
    t.setFromAttributeAndIndices(g.attributes.position,idx[k],idx[k+1],idx[k+2]);
    d=Math.min(d,t.closestPointToPoint(point,q).distanceTo(point));
  }
  return d;
}

test('the botanical tree bakes fit the canonical stations and keep Gynoxys feeding points',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(new URL(url))));
  const {forms}=JSON.parse(await readFile(new URL('../data/flora/forms.json',import.meta.url)));
  const manifest=JSON.parse(await readFile(new URL('../../../files.json',import.meta.url)));
  assert.equal(opticalTreeURL('gynoxys'),null);
  assert.equal(opticalTreeURL('polylepis-3d','0'),null);
  assert.equal(opticalTreeURL('polylepis-3d',2),null);
  const gaps=[];
  for(const id of opticalTreeIds)for(const variant of [0,1]){
    const form=forms.find(f=>f.id===id&&f.variant===variant);
    const file=new URL(opticalTreeURL(id,variant));
    assert.ok(manifest.includes('/experiments/flight/data/flora/optical/'+id+'-'+variant+'.glb'));
    const data=await readFile(file);
    const {extras}=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12))).meshes[0];
    assert.equal(extras.seed,form.seed);
    assert.equal(extras.variant,variant);
    assert.equal(extras.units,'metres');
    const source=variant?'../data/flora/'+id+'.glb':'../../../examples/plants/'+id+'/model.glb';
    const body=await loadPlantGeometry(new URL(source,import.meta.url));
    const g=await loadPlantGeometry(file);
    g.computeVertexNormals();
    attachOpticalGrain(g,file);
    const shrub=id==='gynoxys-corymbs';
    assert.ok(g.index.count/3>form.triangles&&g.index.count/3<=(shrub?72000:114000));
    assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
    assert.ok(g.attributes.color.normalized);
    for(const a of Object.values(g.attributes)){
      assert.equal(a.count,g.attributes.position.count);
      assert.ok(a.array.every(Number.isFinite));
    }
    const {paperAxis,normal,position}=g.attributes;
    if(shrub)assert.equal(paperAxis,undefined);
    else{
      let next=0;
      for(const [start,cols,rows,,,wraps,,kind] of extras.woodRuns){
        assert.ok(start>=next);
        next=start+cols*rows;
        assert.ok(next<=position.count);
        assert.ok(Math.abs(paperAxis.getZ(start)-kind)<1e-6);
        if(kind<=0||kind>=1.5)continue;
        assert.ok(Number.isInteger(wraps));
        for(let j=0;j<rows;j++){
          const a=start+j*cols,b=a+cols-1;
          for(const field of [position,normal]){
            const left=new Vector3().fromBufferAttribute(field,a);
            const right=new Vector3().fromBufferAttribute(field,b);
            assert.ok(left.distanceTo(right)<1e-6);
          }
        }
      }
      assert.ok(paperAxis.array.some((v,i)=>i%3===2&&v===0),'leaves must be untextured');
    }
    for(const corner of ['min','max']){
      const delta=g.boundingBox[corner].distanceTo(body.boundingBox[corner]);
      // A short lateral on a crown is allowed beyond a former tuft.
      assert.ok(delta<(shrub?.007:.134),id+' '+variant+' '+corner+' '+delta);
    }
    if(shrub)for(const point of feedingPoints(body,form.side))gaps.push(distance(point,g));
    g.dispose();
    body.dispose();
  }
  assert.equal(gaps.length,6);
  t.diagnostic('Gynoxys gaps (mm) '+gaps.map(x=>(1000*x).toFixed(2)).join(', '));
  assert.ok(gaps.every(d=>d<.003));
});
