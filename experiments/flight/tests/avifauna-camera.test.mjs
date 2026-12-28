import test from 'node:test';
import assert from 'node:assert/strict';
import {DataUtils,PerspectiveCamera,Vector3} from '../vendor/three.module.js';
import {createBird,disposeBirdAssets,SPECIES} from '../js/birds.js';
import {inspectFrame,viewfinderCandidates} from '../js/photo-wildlife.js';

test('only bodies and folded coverts use the shared, neutral feather map',()=>{
  let map;
  for (const id of Object.keys(SPECIES)) {
    const {group}=createBird(id);
    group.traverse(mesh=>{
      if (!mesh.isMesh) return;
      if (mesh.name!=='Body' && !mesh.name.startsWith('Folded wing')) {
        assert.equal(mesh.material.map,null,id+' '+mesh.name);
        return;
      }
      map??=mesh.material.map;
      assert.equal(mesh.material.map,map);
      const {uv,position}=mesh.geometry.attributes;
      assert.equal(uv.count,position.count);
      assert.ok(uv.array.every(Number.isFinite));
    });
  }
  const {data,width,height}=map.image;
  assert.ok(map.generateMipmaps && width*height<=256*256);
  let sum=0,low=1,high=1;
  for(let i=0;i<data.length;i+=4) {
    const l=DataUtils.fromHalfFloat(data[i]);
    sum+=l;low=Math.min(low,l);high=Math.max(high,l);
  }
  assert.ok(low<.9 && high>1.1);
  assert.ok(Math.abs(sum/(width*height)-1)<.01);
  let disposed=0;
  map.addEventListener('dispose',()=>disposed++);
  disposeBirdAssets();
  assert.equal(disposed,1);
});

test('a leaf across the head affects the guided starting angle, never the shutter rule',()=>{
  const camera=new PerspectiveCamera(90,1,.05,40);
  const frame={x:0,y:0,width:1,height:1}, source={width:64,height:64};
  const model={visible:true};
  const subject={species:{id:'test-bird'},objects:[model],center:new Vector3(0,0,-2),radius:1.15};
  const head={center:new Vector3(0,.5,-2),radius:.3};
  const candidates=viewfinderCandidates([subject],camera,frame);
  const previous=globalThis.document;
  let leaf=false,hidden=false,draws=0;
  const context={
    drawImage(){},
    getImageData(){
      const data=new Uint8ClampedArray(64*64*4);
      if (model.visible && !hidden) {
        for(let y=18;y<47;y++) for(let x=20;x<44;x++) {
          if(y>=30 || !leaf) data[(y*64+x)*4]=130;
        }
      }
      return {data};
    },
  };
  globalThis.document={createElement:()=>({getContext:()=>context})};
  try {
    const probe=(guided=true)=>inspectFrame({camera,frame,source,candidates,head:guided?head:undefined,redraw:()=>draws++});
    assert.equal(probe().clearHead,true);
    assert.equal(draws,2);
    leaf=true;
    assert.equal(probe().clearHead,false);
    assert.equal(probe(false).ready,true);
    hidden=true;
    assert.equal(probe(),null);
    assert.equal(model.visible,true);
  } finally {globalThis.document=previous;}
});
