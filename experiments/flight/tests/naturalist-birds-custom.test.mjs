import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3, Vector3} from '../vendor/three.module.js';
import {createCondor} from '../js/characters.js';
import {createJay} from '../js/montane/jay.js';
import {neutralPose} from '../js/birds.js';

function point(mesh, i) {
  return mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld);
}

test('condor primaries tuck into each flank and wake anchors follow the actual tips',()=>{
  const condor=createCondor();
  const side=condor.group.getObjectByName('Right shoulder');
  const primaries=[];
  side.traverse(mesh=>{if(mesh.name==='Splayed primary feather')primaries.push(mesh)});
  assert.equal(primaries.length,7);
  const initial=condor.wingtips.map(({tip})=>tip);
  for(const phase of ['touchdown','prepare']){
    let last;
    for(let i=0;i<=32;i++){
      condor.update(1/60,0,{phase,phaseProgress:i/32,reducedMotion:true});
      condor.group.updateMatrixWorld(true);
      const tips=condor.wingtips.map(({feather,tip,index},j)=>{
        assert.ok(tip===initial[j]);
        const p=feather.localToWorld(tip.clone());
        assert.ok(p.distanceTo(point(feather,index))<1e-6);
        return p;
      });
      const span=tips[0].distanceTo(tips[1]);
      if(i)assert.ok((phase==='touchdown'?last-span:span-last)>-1e-6);
      last=span;
    }
  }
  condor.update(0,0,{phase:'perched',reducedMotion:true});
  condor.group.updateMatrixWorld(true);
  const box=new Box3().setFromObject(side,true);
  assert.ok(box.max.x<.28&&box.max.y<.28,'upper wing projects beyond the shoulder');
  for(const feather of primaries){
    const bounds=new Box3().setFromObject(feather,true);
    assert.ok(bounds.min.x>.01&&bounds.max.x<.21,'primary crossed the midline or protrudes');
  }
  condor.dispose();
});

test('the jay study exposes the same moving wrist seams at each detail level',()=>{
  for(const detail of ['close','branch','distant']){
    const {bird}=createJay(detail);
    bird.apply({...neutralPose(),fold:0,flapAmp:.31,wingPhase:.70});
    bird.group.updateMatrixWorld(true);
    for(const side of ['Left wing','Right wing']){
      const wing=bird.group.getObjectByName(side);
      const arm=wing.getObjectByName('Inner wing'),hand=wing.getObjectByName('Outer wing');
      assert.ok(arm.isSkinnedMesh);
      for(let i=0;i<5;i++)assert.ok(point(arm,35+i).distanceTo(point(hand,i))<.00001);
    }
  }
});

test('the leading mantle leaves no strip of sky over the gliding arm in a rear view',()=>{
  const condor=createCondor();
  condor.update(0,0,{phase:'glide',reducedMotion:true});
  condor.group.updateMatrixWorld(true);
  // Intersect the projected triangles with vertical scan lines. The former
  // flat mantle left a strip of daylight along nearly the entire arm.
  const arm=condor.group.getObjectByName('Right shoulder'), triangles=[];
  for(const mesh of arm.children.filter(child=>child.isMesh)){
    const {index,attributes}=mesh.geometry;
    const vertices=Array.from({length:attributes.position.count},(_,i)=>{
      const p=point(mesh,i);
      return {x:p.x,y:p.y*Math.cos(.22)-p.z*Math.sin(.22)};
    });
    for(let i=0;i<index.count;i+=3){
      triangles.push([vertices[index.getX(i)],vertices[index.getX(i+1)],vertices[index.getX(i+2)]]);
    }
  }
  for(let x=.26;x<.75;x+=.02){
    const spans=[];
    for(const [a,b,c] of triangles){
      const hits=[];
      for(const [s,t] of [[a,b],[b,c],[c,a]]){
        if((s.x<x)!==(t.x<x))hits.push(s.y+(t.y-s.y)*(x-s.x)/(t.x-s.x));
      }
      if(hits.length)spans.push([Math.min(...hits),Math.max(...hits)]);
    }
    assert.ok(spans.length);
    spans.sort((a,b)=>a[0]-b[0]);
    let top=spans[0][0];
    for(const [lo,hi] of spans){
      assert.ok(lo-top<.003,'disconnected upper wing at x='+x);
      top=Math.max(top,hi);
    }
  }
  condor.dispose();
});
