import test from 'node:test';
import assert from 'node:assert/strict';
import {groveFlight,plantGroves} from '../js/vegetation/groves.js';
import {groveRows} from '../js/vegetation/grove-rows.js';

const cells=new Set();
const id=(x,z)=>Math.floor(z/10)*10000+Math.floor(x/10);
const supported=(x,z)=>cells.has(id(x,z));

function indexSurvey(){
  let last=-Infinity;
  for(const row of groveRows){
    const z=row[0];
    assert.ok(z>last && z>=-9940 && z<9940 && z%10===0);
    last=z;
    assert.equal(row.length%2,1);
    for(let i=1;i<row.length;i+=2){
      assert.ok(row[i]>=-10000 && row[i+1]<=13200 && row[i]<row[i+1]);
      assert.ok(i===1 || row[i-1]<row[i]);
      for(let x=row[i];x<row[i+1];x+=10)cells.add(id(x,z));
    }
  }
}
indexSurvey();

test('supported cells span the game grid and retain whole stands',()=>{
  assert.equal(cells.size,83679);
  const remaining=new Set(cells);
  let patches=0;
  for(const start of remaining){
    const patch=new Set([start]);
    remaining.delete(start);
    for(const k of patch)for(const neighbor of [k+1,k-1,k+10000,k-10000]){
      if(remaining.delete(neighbor))patch.add(neighbor);
    }
    assert.ok(patch.size>=9);
    patches++;
  }
  assert.equal(patches,626);
  assert.ok(supported(3264.6,-2842.4) && supported(3253.5,-2831.3));
  assert.ok(supported(1708,7606.9));
  assert.ok(!supported(3609.3,-3141.1) && !supported(9291,-2411.1));
});

test('every initial course crosses a supported stand',()=>{
  for(const site of ['unidas','barrancos','hunanchi','south','east','north']){
    const p=groveFlight(site);
    assert.equal(p.mode,'flight');
    const samples=Array.from({length:90},(_,i)=>supported(p.x+10*i*Math.sin(p.heading),p.z-10*i*Math.cos(p.heading)));
    assert.ok(samples.filter(Boolean).length>=5,site);
  }
  assert.deepEqual(groveFlight('constructor'),groveFlight('unidas'));
});

test('planting uses only supported dry ground and respects existing companions',async()=>{
  const pair=[{x:3253,z:-2831},{x:3254,z:-2832}];
  async function run(){
    const added=[];
    const {stats,occupied}=await plantGroves({tiles:new Map([['old',{trees:pair}]]),
      hash:(x,z)=>Math.abs(Math.sin(x*71+z*37))%1,noise:()=>.5,
      ground:(x,z)=>x>3000 && x<3600 && z< -2700 && z> -3300?765:undefined,
      add:t=>added.push(t)});
    assert.equal(stats.cells,cells.size);
    assert.equal(stats.trees,added.length);
    assert.ok(added.length>500);
    assert.ok(pair.every(p=>!occupied(p.x,p.z)));
    for(const t of added){
      assert.ok(supported(t.x,t.z) && occupied(t.x,t.z));
      assert.ok(t.x>3000 && t.x<3600 && t.z< -2700 && t.z> -3300);
      assert.equal(t.y,765);
    }
    return added;
  }
  assert.deepEqual(await run(),await run());
});
