import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from '../vendor/three.module.js';
import {floraAnchors,makeValleyPlant} from '../js/llaviucu/flora.js';
import {panicle} from '../js/llaviucu/arbor-fruit.js';

// Follow pedicels into the fruit, measuring from their ends to the basal
// pole of each berry. This catches a shifted organ even when the exported
// anchor and the tree's outer bounds are unchanged.
function fruitAt(f,base,phase,d){
  let last,axis;
  const berries=[];
  const record=(p,r)=>{berries.push([p,r]);last=null;};
  panicle({
    branch(points){axis=points;last=points.at(-1);},
    twig(a,p){last=p;},
    bud(p,r){record(p,r);},
    vertex(p){if(last)record(last,last.distanceTo(p));return 0;},
    quad(){},face(){},
  },f,base,Math.sign(f.x),phase,d);
  assert.ok(axis[0].equals(base)&&axis.at(-1).equals(f));
  assert.ok(berries[0][0].equals(f));
  assert.ok(Math.abs(berries[0][1]-.0059)<1e-9);
  return berries;
}

test('the two ripe berries stay accessible when the Miconia panicles turn',()=>{
  const {fruit}=floraAnchors('miconia');
  assert.deepEqual(fruit.map(f=>f.toArray().map(v=>Math.round(v*1000))),[[1470,2770,690],[-1350,3285,450]]);
  for(let i=0;i<2;i++)for(let degree=0;degree<360;degree++){
    const phase=degree*Math.PI/180;
    const f=fruit[i],base=i?new Vector3(-1.36,3.221,.45):new Vector3(1.532,2.65,.665);
    const distant=fruitAt(f,base,phase,1);
    const inspection=fruitAt(f,base,phase,3);
    assert.ok(distant.length<inspection.length);
    const walking=fruitAt(f,base,phase,2);
    assert.equal(inspection.length,walking.length);
    for(const [j,[p,r]] of inspection.entries()){
      assert.ok(p.equals(walking[j][0]));
      if(j)assert.ok(p.y+r<f.y,'neighbour crowds the bill at '+degree+'°');
      for(let k=0;k<j;k++){
        const [q,s]=inspection[k];
        assert.ok(p.distanceTo(q)>=r+s-.00025,'berries '+k+', '+j+' overlap at '+degree+'°, panicle '+i);
      }
    }
  }
});

test('only inspected Miconia blades request the filtered three-nerve surface',()=>{
  for(const seed of [155,526,897])for(const d of [1,2,3]){
    const {geometry:g}=makeValleyPlant('miconia',seed,d);
    const {uv,normal}=g.attributes;
    const ribs=[0,0,0];
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i),t=uv.getY(i);
      if(u< -5||u> -4)continue;
      assert.ok(t>=0&&t<=1);
      if(t===0||t===1)continue;
      for(const [k,r] of [-4.78,-4.5,-4.22].entries()){
        if(Math.abs(u-r)<.0001&&normal.getY(i)>0)ribs[k]++;
      }
    }
    assert.ok(d===3?ribs.every(n=>n>100):ribs.every(n=>n===0));
    g.dispose();
  }
});
