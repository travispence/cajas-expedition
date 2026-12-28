import test from 'node:test';
import assert from 'node:assert/strict';
import {mireRows} from '../js/hydrology/mire-rows.js';
import {mireRegion} from '../js/hydrology/mire-region.js';
import {mireTrial,appendMats,wetlandFlight} from '../js/hydrology/mire-trial.js';

const flat={ground:()=>900,water:()=>false,trail:()=>false,eligible:()=>true,noise:()=>.5};
const region=mireTrial(flat,mireRows);

test('regional runs are ordered, bounded and reach each quadrant including the eastern extension',()=>{
  let prev=-1,cells=0,east=0;
  for(const row of mireRows){
    assert.ok(row[0]>prev&&row[0]<1988);
    prev=row[0];
    assert.equal(row.length%2,1);
    let end=-1;
    for(let i=1;i<row.length;i+=2){
      assert.ok(row[i]>end&&row[i]<row[i+1]&&row[i+1]<=2320);
      end=row[i+1];
      cells+=end-row[i];
      if(end>2000)east++;
    }
  }
  assert.equal(cells,66398);
  assert.ok(east>0);
  assert.ok(Object.values(region.counts.region).every(n=>n>0));
  for(const name of ['north','east','west','south','valley']){
    const pose=wetlandFlight(name);
    assert.notDeepEqual(pose,wetlandFlight('mamamag'));
    assert.ok(Math.abs(pose.x-1600)<11600 && Math.abs(pose.z)<9940);
  }
});

test('the three hand-shaped sites keep the original field and packed texels',()=>{
  const pilot=mireTrial(flat);
  assert.deepEqual(region.pixels,pilot.pixels);
  for(const [cx,cz] of [[5720,2880],[-100,-225],[1870,4110]]){
    for(let dz=-317;dz<320;dz+=11)for(let dx=-317;dx<320;dx+=11){
      assert.equal(region.at(cx+dx,cz+dz),pilot.at(cx+dx,cz+dz));
    }
  }
  const width=581,height=498,rows=height+region.atlasRows(width);
  assert.ok(rows<=2048);
  const atlas=new Uint8Array(width*rows*4);
  const before=new Uint8Array(width*pilot.width*4);
  appendMats(before,width,0,pilot);
  appendMats(atlas,width,height,region);
  assert.deepEqual(atlas.subarray(-before.length),before);
  assert.ok(!atlas.subarray(0,height*width*4).some(Boolean));
});

test('the four tiles at a corner share their neighbours, including dry borders',()=>{
  const field=mireRegion([[9,9,11],[10,9,11]],flat,()=>false);
  const width=581,top=498;
  const atlas=new Uint8Array(width*(top+field.height(width))*4);
  field.pack(atlas,width,top);
  for(const dx of [-6,-3,-.01,0,.01,3,6,14,15,16])for(const dz of [-6,-2,0,3,6,14,15,16]){
    const x=100+dx,z=100+dz;
    const a=Math.floor(x/100),b=Math.floor(z/100);
    const key=4*((top+b)*width+a);
    const u=(atlas[key]-1)*12+.5+(x-a*100)/10;
    const v=top+199+atlas[key+1]*12+.5+(z-b*100)/10;
    const i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j;
    const sample=(x,y)=>{
      const p=4*(y*width+x);
      return (atlas[p]+.25*atlas[p+1])/255;
    };
    const gpu=(1-t)*((1-s)*sample(i,j)+s*sample(i+1,j))+t*((1-s)*sample(i,j+1)+s*sample(i+1,j+1));
    const cpu=field.at(-10000+x,-9940+z);
    assert.ok(Math.abs(gpu-cpu)<1e-8);
    if(Math.abs(dx)<5&&Math.abs(dz)<5)assert.ok(cpu>.8);
    if(dx>=15||dz>=15)assert.ok(cpu<1e-8);
  }
});

test('regional ground filters protect lake, path, forest, steep and reserved cells',()=>{
  const field=mireRegion([[0,0,10]],{...flat,water:x=>x<-9990,trail:x=>x===-9985,
    eligible:x=>x!==-9975,ground:x=>x>-9960&&x<-9950?x:0},x=>x===-9965);
  for(const x of [-9995,-9985,-9975,-9965,-9955])assert.ok(field.at(x,-9935)<1e-8);
  assert.ok(field.at(-9915,-9935)>.8);
});
