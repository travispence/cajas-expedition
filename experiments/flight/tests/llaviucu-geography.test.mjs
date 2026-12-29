import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {brewery,nearTrail,pier,valleyBounds,valleyHabitat} from '../js/llaviucu/geography.js';

const read=name=>JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url)));
const {original:[nx,ny,cell],lakes,ways}=read('east/valley');
const lake=lakes.find(l=>l.sourceId===4690);
const grid=([x,y])=>[(x-(nx-1)/2)*cell,((ny-1)/2-y)*cell];
const ruta=read('routes').etapa.find(r=>r.number===7).lines[0];
const length=([a,b],[c,d])=>Math.hypot(c-a,d-b);

test('Llaviucu stays on the original grid as the world extends east',()=>{
  const [x,z]=grid([lake.x,lake.y]);
  assert.ok(Math.abs(x-11542.08)<.01 && Math.abs(z-4735.84)<.01);
  assert.equal(lake.name,'Llaviucu');
  assert.equal(valleyHabitat(x,z),'excluded');
  assert.equal(valleyHabitat(x,4507),'forest');
  assert.equal(valleyHabitat(11444,4608),'bank');
  assert.equal(valleyHabitat(10624,4804),'bank');
  assert.equal(valleyHabitat(8880,4274),'bank');
  assert.equal(valleyHabitat(10710,4864),'recovery');
  assert.equal(valleyHabitat(9596,4624),'edge');
  assert.equal(valleyHabitat(9248,4502),'forest');
  for(const pair of [[0,0],[valleyBounds.west-1,z],[x,valleyBounds.south],[NaN,z],[x,Infinity]]){
    assert.equal(valleyHabitat(...pair),'excluded');
  }
});

test('the planting corridor follows Ruta 7 and both lake paths without bridging trail bends',()=>{
  const lines=[ruta,...Object.values(ways)];
  for(const points of lines)for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[tx,tz]=points[i];
    if(x<valleyBounds.west)continue;
    assert.ok(nearTrail(x,z)<1.6,`point ${x},${z}`);
    assert.ok(nearTrail((x+tx)/2,(z+tz)/2)<1.6,`segment ${x},${z}`);
  }
  assert.equal(nearTrail(11542,4736),Infinity);
  assert.equal(nearTrail(10624,4804),Infinity);
  assert.equal(nearTrail(0,0),Infinity);
  // ETAPA's 2.7 km description projected onto the game's own trail network.
  const path=[...ruta,...ways[32888172],...ways[390506342],...ways[390517064],...ways[47650315]].reverse();
  let remaining=2700;
  for(let i=1;i<path.length;i++){
    const d=length(path[i-1],path[i]);
    if(remaining>d){remaining-=d;continue;}
    const end=path[i-1].map((a,j)=>a+(path[i][j]-a)*remaining/d);
    assert.ok(length(end,[9430.64,4553.27])<1);
    return;
  }
  assert.fail('Missing San Antonio approach');
});

test('hacienda walls remain outside the planting belt and the mapped pier retains its shore offset',()=>{
  assert.deepEqual(brewery.map(b=>b.id),[617493316,617493317,617493318,617493319]);
  assert.deepEqual(brewery.map(b=>b.levels),[1,2,null,null]);
  for(const {outline} of brewery){
    assert.notDeepEqual(outline.at(-1),outline[0]);
    for(const [x,z] of outline){
      assert.equal(valleyHabitat(x,z),'excluded');
      assert.ok(nearTrail(x,z)>1);
    }
  }
  const point=pier[1],ring=lake.outline.map(grid);
  const distance=Math.min(...ring.map(([x,z],i)=>{
    const [a,b]=ring[(i+1)%ring.length];
    const dx=a-x,dz=b-z;
    const t=Math.max(0,Math.min(1,((point[0]-x)*dx+(point[1]-z)*dz)/(dx*dx+dz*dz||1)));
    return length(point,[x+dx*t,z+dz*t]);
  }));
  assert.ok(Math.abs(distance-22.16)<.1);
});
