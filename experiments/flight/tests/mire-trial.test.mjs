import test from 'node:test';
import assert from 'node:assert/strict';
import {mireTrial,wetlandFlight,appendMats} from '../js/hydrology/mire-trial.js';

const flat={ground:()=>870,water:()=>false,trail:()=>false,eligible:()=>true,noise:()=>.5};
test('flight starts are deterministic and agree with the three treatment areas',()=>{
  const trial=mireTrial(flat);
  assert.deepEqual(wetlandFlight('__proto__'),wetlandFlight('mamamag'));
  for(const [name,x,z] of [['mamamag',5720,2860],['togllacocha',-148,-217],['pools',1858,4271]]){
    const pose=wetlandFlight(name);
    assert.equal(pose.mode,'flight');
    assert.ok(trial.counts[name]>0);
    assert.ok(trial.at(x,z)>.75);
    const dx=x-pose.x,dz=z-pose.z;
    assert.ok((dx*Math.sin(pose.heading)-dz*Math.cos(pose.heading))/Math.hypot(dx,dz)>.90);
  }
  for(const [x,z] of [[0,3000],[5720,3200],[-100,-545],[1832,4430],[4000,-3000]]){
    assert.equal(trial.at(x,z),0);
  }
});
test('trial excludes water, trails, forest and steep ground',()=>{
  const field=mireTrial({...flat,water:x=>x>5000,trail:x=>x<0,eligible:(x,z)=>z<4200,ground:x=>x*.5});
  assert.ok(field.pixels.every(v=>v===0));
  const clipped=mireTrial({...flat,water:x=>x>5000,trail:x=>x<0,eligible:(x,z)=>z<4200});
  assert.equal(clipped.at(5720,2860),0);
  assert.equal(clipped.at(-148,-217),0);
  assert.equal(clipped.at(1858,4271),0);
  assert.ok(clipped.at(1862,4132)>.7);
});
test('the CPU sampler reads matching atlas texels with bilinear filtering',()=>{
  const field=mireTrial(flat);
  const {pixels,width}=field;
  for(const [site,x,z] of [[0,5720,2880],[1,-100,-225],[2,1870,4110]]){
    for(let j=0;j<width;j+=5)for(let i=0;i<width;i+=3){
      const p=((site*width+j)*width+i)*2;
      const expected=Math.min(1,(pixels[p]+.25*pixels[p+1])/255);
      assert.ok(Math.abs(field.at(x+(i+.5-width/2)*4,z+(j+.5-width/2)*4)-expected)<1e-6);
    }
  }
});

test('packing the three squares preserves the original shoreline rows',()=>{
  const field=mireTrial(flat);
  const width=581,rows=498,shore=new Uint8Array(4*width*(rows+field.width));
  const end=4*width*rows;
  shore.fill(87,0,end);
  appendMats(shore,width,rows,field);
  assert.ok(shore.subarray(0,end).every(v=>v===87));
  for(let y=0;y<field.height;y++)for(let x=0;x<field.width;x++){
    const src=(y*field.width+x)*2;
    const dest=end+4*((y%field.width)*width+Math.floor(y/field.width)*field.width+x);
    assert.equal(shore[dest],field.pixels[src]);
    assert.equal(shore[dest+1],field.pixels[src+1]);
  }
});
