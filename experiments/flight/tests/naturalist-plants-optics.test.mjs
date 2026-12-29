import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Triangle,Vector3} from '../vendor/three.module.js';
import {loadPlantGeometry} from '../js/plant-geometry.js';
import {opticalFlowerIds,opticalFlowerURL} from '../js/optical-flowers.js';

import {opticalMontaneIds,opticalMontaneURL} from '../js/optical-montane.js';
import {forestPlant,forestPlants,montaneNectar} from '../js/montane/plants.js';
import {montaneSurfaces} from '../js/montane/botany-optics.js';

// Repeat the current wild-flora petal ranking in model space, independent
// of the active camera, terrain transform, plant instance and weather.
function contacts(geometry,side){
  const {position:p,color:c}=geometry.attributes;
  const ranking=[];
  for(let i=0;i<p.count;i++){
    const h=p.getY(i)/geometry.boundingBox.max.y;
    if(h<.48)continue;
    const r=c.getX(i),g=c.getY(i),b=c.getZ(i);
    ranking.push([h+Math.min(1.4,2.5*Math.max(b-g,r-g,.5*Math.min(r,g,b))),i]);
  }
  const points=[];
  for(const [,i] of ranking.sort((a,b)=>b[0]-a[0])){
    const at=new Vector3().fromBufferAttribute(p,i);
    if(points.every(pt=>pt.distanceTo(at)>.115*side))points.push(at);
    if(points.length===3)break;
  }
  return points;
}

function gap(geometry,point){
  const {position}=geometry.attributes;
  const tri=new Triangle(),hit=new Vector3();
  let min=Infinity;
  const index=geometry.index.array;
  for(let i=0;i<index.length;i+=3){
    tri.setFromAttributeAndIndices(position,index[i],index[i+1],index[i+2]);
    const d=tri.closestPointToPoint(point,hit).distanceTo(point);
    if(d<min)min=d;
  }
  return min;
}

test('an optical URL exists only for deliberately paired species and integer variant IDs',()=>{
  assert.equal(new Set(opticalFlowerIds).size,15);
  assert.equal(opticalFlowerURL('../unknown'),null);
  assert.equal(opticalFlowerURL('puya-clava-herculis'),null);
  for(const variant of [2,-1,'1',NaN,{}])assert.equal(opticalFlowerURL(opticalFlowerIds[0],variant),null);
});

test('local optical variants cover the montane list exactly',()=>{
  assert.deepEqual(opticalMontaneIds,forestPlants.map(p=>p.id));
  for(const id of opticalMontaneIds){
    assert.equal(opticalFlowerURL(id),null);
    for(const n of [-1,2,'0',null])assert.equal(opticalMontaneURL(id,n),null);
  }
  assert.equal(opticalMontaneURL('plantago-rigida'),null);
});

for(const local of [false,true])test((local?'montane':'trail')+' optical pairs preserve variants, roots and contacts',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(new URL(url))));
  const {forms}=JSON.parse(await readFile(new URL('../data/flora/forms.json',import.meta.url)));
  let maxContact=0,maxCorner=0,totalBytes=0,n=0;
  for(const id of local?opticalMontaneIds:opticalFlowerIds)for(const variant of [0,1]){
    const form=forms.find(f=>f.id===id&&f.variant===variant);
    const primaryURL=new URL(local?'../data/flora/'+form.file:variant?'../data/flora/'+id+'.glb':'../../../examples/plants/'+id+'/model.glb',import.meta.url);
    const url=(local?opticalMontaneURL:opticalFlowerURL)(id,variant),label=id+'-'+variant;
    const raw=await readFile(new URL(url));
    const meta=JSON.parse(raw.toString('utf8',20,20+raw.readUInt32LE(12))).meshes[0].extras;
    assert.equal(meta.seed,local?1738+variant*731:form.seed);
    assert.equal(meta.variant,variant);
    assert.equal(meta.opticalVersion,1);
    if(!local)assert.ok(meta.organs>0);
    const original=await loadPlantGeometry(primaryURL);
    const detail=await loadPlantGeometry(url);
    const {position,color}=detail.attributes;
    if(local){
      const source=forestPlant(id,variant,montaneSurfaces);
      assert.deepStrictEqual(position.array,source.attributes.position.array);
      assert.deepStrictEqual(detail.index.array,source.index.array);
      source.dispose();
    }
    assert.ok(position.array.every(Number.isFinite));
    assert.equal(position.count,color.count);
    assert.ok(detail.index.array.every(i=>i<position.count));
    assert.ok(detail.index.count>original.index.count);
    // Only one flowering subject receives its inspection mesh. Even a
    // densely branched Valeriana retains 16-bit indices at the 24× tier.
    // The two anther ranks and three-lobed Vallea petals use the same
    // observation budget as the trail flowers. Walking bakes are fixed.
    const maxFaces=local&&id!=='vallea'?42000:68000;
    assert.ok(detail.index.count<=3*maxFaces,label+' triangles '+detail.index.count/3);
    assert.ok(position.count<=65535,label+' vertices '+position.count);
    const oldBox=original.boundingBox,box=detail.boundingBox;
    const delta=Math.max(oldBox.min.distanceTo(box.min),oldBox.max.distanceTo(box.max));
    // A crozier is a framing target, never a nectar site.
    const samples=id==='forest-fern'?[new Vector3(.048*Math.sin(.7),.68,.048*Math.cos(.7))]:contacts(original,form.side);
    const gaps=samples.map(point=>gap(detail,point));
    assert.ok(gaps.length>0&&gaps.every(d=>d<.003),label+' visitor gaps '+gaps.join(', '));
    assert.ok(delta<.006,label+' bounds drift '+delta);
    assert.ok(Math.abs(oldBox.min.y-box.min.y)<.003,label+' ground drift');
    maxContact=Math.max(maxContact,...gaps);
    maxCorner=Math.max(maxCorner,delta);
    totalBytes+=raw.length;
    n+=gaps.length;
    original.dispose();
    detail.dispose();
  }
  t.diagnostic(n+' contacts, greatest gap '+(1000*maxContact).toFixed(2)+' mm, max bound shift '+
    (1000*maxCorner).toFixed(2)+' mm, '+totalBytes+' bytes');
});

// Capture only each species' structural wood or frond axes. An extra
// random draw while shaping an organ will displace the remaining axes.
test('montane backbone is independent of optical tissue even on unbaked seed variants',()=>{
  const colours=new Set([
    0x674431,0x87523b,0xa04f3b,0x843d34, // Vallea twigs, petioles and floral stalks
    0x695037,0x592853,                  // sage shoots
    0x92ad4f,                           // fern rachis
    0x664731,0x724233,0xbe925c,0x9c5552 // Barnadesia limbs, paired spines and peduncles
  ]);
  function frames(id,n,detail){
    const anchors=[];
    const mesh=forestPlant(id,n,(m,id,variant)=>{
      if(detail)montaneSurfaces(m,id,variant);
      const stem=m.stem;
      m.stem=(...args)=>{
        if(colours.has(args[4]))anchors.push(args.slice(0,5));
        return stem(...args);
      };
    });
    mesh.dispose();
    return anchors;
  }
  for(const id of opticalMontaneIds)for(const n of [0,1,49]){
    const original=frames(id,n,false);
    assert.ok(original.length>100);
    assert.deepStrictEqual(frames(id,n,true),original,id+'-'+n);
  }
});

test('pinna attachments lie on the corresponding rachis and retain each original tip',()=>{
  for(const variant of [0,1,49]){
    const axis=[],tip=[];
    const g=forestPlant('forest-fern',variant,(m,id,variant)=>{
      montaneSurfaces(m,id,variant);
      const pinna=m.pinna,point=m.point;
      let vertices;
      m.point=(p,...args)=>{
        if(vertices)vertices.push(p);
        return point(p,...args);
      };
      m.pinna=(...args)=>{
        const [base,,b,size,t,,,,next]=args;
        vertices=[];
        pinna(...args);
        const root=vertices[0],edge=next.clone().sub(base);
        const u=root.clone().sub(base).dot(edge)/edge.lengthSq();
        assert.ok(u>=0&&u<=1);
        axis.push(base.clone().lerp(next,u).distanceTo(root));
        const end=base.clone().add(new Vector3(Math.sin(b)*size,(.49-t)*size*.68,Math.cos(b)*size));
        tip.push(Math.min(...vertices.map(p=>p.distanceToSquared(end))));
        vertices=null;
      };
    });
    assert.equal(axis.length,12*14*2);
    assert.ok(Math.max(...axis)<1e-12);
    assert.ok(Math.max(...tip)<1e-24);
    g.dispose();
  }
});

test('nectar openings follow the producing stalk and exclude immature sage buds',()=>{
  for(const id of ['salvia','vallea'])for(const variant of [0,1]){
    const visited=montaneNectar(id,variant),points=[];
    const g=forestPlant(id,variant,(m,id,n)=>{
      montaneSurfaces(m,id,n);
      const bell=m.bell,sage=m.sageFlower;
      if(bell)m.bell=(_,p,a,len)=>{
        points.push(p.clone().add(new Vector3(.012*Math.sin(a),-.032-len,.012*Math.cos(a))));
        bell(m,p,a,len);
      };
      if(sage)m.sageFlower=(p,a,lip,k)=>{
        if(k<5)points.push(lip.clone().add(new Vector3(.021*Math.sin(a),.008,.021*Math.cos(a))));
        sage(p,a,lip,k);
      };
    });
    assert.equal(points.length,visited.length);
    if(id==='salvia')assert.equal(visited.length,140);
    for(const [i,{mouth,axis}] of visited.entries()){
      assert.ok(Math.abs(axis.length()-1)<1e-8);
      assert.ok(mouth.distanceTo(points[i])<1e-8);
      if(id==='vallea')assert.equal(axis.y,-1);
    }
    g.dispose();
  }
  assert.deepEqual(montaneNectar('forest-fern'),[]);
});
