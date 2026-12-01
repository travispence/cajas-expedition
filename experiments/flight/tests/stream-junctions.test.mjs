import assert from 'node:assert/strict';
import test from 'node:test';
import {makeStreams} from '../js/field-landscape.js';

test('a tributary meets a level cross-section with one visible sheet at the mouth',()=>{
  const river={name:'Río',line:[[-9,0],[0,0],[9,0]]};
  const tributary={name:'Quebrada',line:[[0,8],[0,0]]};
  const field={rivers:[tributary,river],channels:[],drainage:{outlets:[{type:'stream',target:1},{}]}};
  const streams=makeStreams(field,(x,z)=>z/4,()=>false,()=>.5,{},'');
  const {attributes,index}=streams.mesh.geometry,p=attributes.position;
  for(let i=0;i<streams.sections*5;i+=5) {
    assert.equal(p.getY(i),p.getY(i+1));
    assert.equal(p.getY(i+1),p.getY(i+2));
  }
  function heightsAt(x,z) {
    const hits=[];
    for(let i=0;i<index.count;i+=3) {
      const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)];
      const sides=ids.map((a,k)=>{
        const b=ids[(k+1)%3];
        return (p.getX(b)-p.getX(a))*(z-p.getZ(a))-(p.getZ(b)-p.getZ(a))*(x-p.getX(a));
      });
      if(sides.every(d=>d>0)||sides.every(d=>d<0)) {
        const sum=sides.reduce((a,b)=>a+b);
        hits.push(ids.reduce((h,id,k)=>h+p.getY(id)*sides[(k+1)%3]/sum,0));
      }
    }
    return hits;
  }
  // Cross the boundary from the receiving sheet into the tributary. Each
  // point has one owner and the elevation changes continuously at the seam.
  let previous;
  for(let j=0;j<175;j++) {
    const z=-.303+j*.01;
    const hits=heightsAt(.213,z);
    assert.equal(hits.length,1,`coverage at z=${z}`);
    if(previous!==undefined)assert(Math.abs(hits[0]-previous)<.015,`step at z=${z}`);
    previous=hits[0];
  }
});

test('a steep bend rounds into and out of its mapped turning point',()=>{
  const line=[[-12,0],[0,0],[0,12]];
  const field={rivers:[{name:'Río',line}],channels:[],drainage:{outlets:[{}]}};
  const make=ground=>makeStreams(field,ground,()=>false,()=>.5,{},'');
  const streams=make((x,z)=>-.2*(x+z));
  const position=streams.mesh.geometry.attributes.position;
  const centers=Array.from({length:streams.sections},(_,i)=>[position.getX(i*5+1),position.getZ(i*5+1)]);
  const corner=centers.findIndex(([x,z])=>x===0 && z===0);
  const before=centers[corner-1],after=centers[corner+1];
  assert.deepEqual(centers[0],line[0]);
  assert.deepEqual(centers.at(-1),line.at(-1));
  assert(before[1]<0 && after[0]>0,'the intermediate banks follow the curved approach and exit');
  assert(before[1]>-1 && after[0]<1,'rounding stays close to the surveyed legs');
  assert.equal(make(()=>0).sections,3,'gentle meadow geometry stays at its original resolution');
});
