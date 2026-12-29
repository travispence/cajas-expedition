import {test} from 'node:test';
import assert from 'node:assert/strict';
import {finderCrop,meterReading,createCameraMeter} from '../js/camera-meter.js';
import {visibleSubject} from '../js/photo-wildlife.js';

test('the two finder exposures use the exact shutter crop in a bottom-left-origin framebuffer',()=>{
  assert.deepEqual(finderCrop({width:1280,height:800},{x:.125,y:.15,width:.75,height:.65}),
    {x:160,y:160,width:960,height:520,w:240,h:130});
  const crop=finderCrop({width:401,height:899},{x:.07,y:.135,width:.79,height:.76});
  assert.deepEqual(crop,{x:28,y:94,width:317,height:684,w:111,h:240});
  assert.equal(finderCrop({width:401,height:899},{x:-.08,y:0,width:.97,height:1}),undefined);
  assert.equal(createCameraMeter({isSoftwareRenderer:true}),undefined);
});

test('delayed readings preserve the reference pixel threshold and projected bounds',()=>{
  const w=160,h=92,all=w*h*4;
  const subject={species:{id:'demo'}};
  const candidate={subject,area:{x:.42,y:.34,rx:.16,ry:.22}};
  for(const [size,delta,left] of [[2,255,56],[3,29,56],[7,11,56],[9,12,56],[14,166,85],[13,83,126]]){
    const bytes=new Uint8Array(2*all);
    for(let y=19;y<19+size;y++)for(let x=left;x<left+size;x++)bytes[all+4*(y*w+x)]=delta;
    const expected={};
    const ready=!!visibleSubject(bytes.slice(0,all),bytes.slice(all),w,h,candidate.area,expected);
    const result=meterReading(candidate,bytes,w,h);
    if(!expected.bounds)assert.equal(result,null);
    else {
      assert.equal(result.subject,subject);
      assert.equal(result.ready,ready);
      assert.equal(result.coverage,expected.coverage);
      assert.deepEqual(result.bounds,expected.bounds);
    }
  }
});
