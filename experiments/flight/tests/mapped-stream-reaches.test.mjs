import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {mappedStreamReaches,colesSurcuCourse,courseForWalk,rioCajasCourse,soldadosCourse,streamWalkViews} from '../js/mapped-stream-reaches.js';

const sites=JSON.parse(await readFile(new URL('../data/field/sites.json',import.meta.url)));
const ground=(x,z)=>z<0 ? 700-.16*z : 900+.0002*x;
const reaches=mappedStreamReaches(sites.drainage.lines,ground);

test('Free Explore fits the same stream patches and views as the separate drainage walks',()=>{
  const lines=sites.drainage.lines;
  const slope=(x,z)=>z>8550 && x>6900 ? z*.15 : -x*.01-z*.25;
  const free=mappedStreamReaches(lines,slope,'all');
  const keys=new Set();
  for(const course of ['soldados','rio-cajas','coles-surcu']){
    const single=mappedStreamReaches(lines,slope,course);
    for(const [key,reach] of single){
      keys.add(key);
      assert.deepEqual(free.get(key)?.view,reach.view);
    }
    for(const [name,view] of Object.entries(streamWalkViews(single))){
      assert.deepEqual(streamWalkViews(free)[name],view);
    }
  }
  assert.deepEqual(new Set(free.keys()),keys);
  assert.equal(new Set([...free.values()].map(r=>r.courseName).filter(Boolean)).size,3);
});

test('both walks stay on their prepared courses and tie back to the source terrain',()=>{
  assert.equal(reaches.size,2);
  for(const reach of reaches.values()) {
    for(const s of [0,2,8,17,28,32]) {
      const [x,z]=reach.at(s);
      const hit=reach.project(x,z);
      assert(Math.abs(s-hit.station)<1e-6);
      assert(Math.abs(hit.cross)<1e-6);
    }
    for(const s of [0,32]) {
      const original=ground(...reach.at(s));
      assert.equal(reach.terrain(s,0,original),original);
      assert(Math.abs(reach.level(s)-original-(reach.stairs ? .085 : .035))<1e-8);
    }
    let last=Infinity;
    for(let s=0;s<=32;s+=.25) {
      assert(reach.level(s)<=last);
      last=reach.level(s);
      assert.equal(reach.terrain(s,10,1215),1215);
    }
  }
});

test('the staircase has four distinct spill crests and the meadow exposes an inside shelf',()=>{
  const stairs=reaches.get(235),meadow=reaches.get(14);
  for(const s of [6,12,18,22]) {
    assert(stairs.foam(s)>.5);
    assert(stairs.foam(s-1.45)<.15);
  }
  // The first and third lips spill from opposite sides of the bed.
  assert(stairs.surface(6,-1)>stairs.surface(6,1));
  assert(stairs.surface(18,-1)<stairs.surface(18,1));
  const s=16,w=meadow.width(s),surface=meadow.level(s);
  assert(meadow.terrain(s,.83*w,surface)>surface+.04);
  assert(meadow.terrain(s,-.83*w,surface)<surface-.08);
  assert(meadow.foam(s)<.03);
});

test('the Soldados trial enters the receiver at its mapped interior junction and stops at the map edge',()=>{
  const [head,receiver]=soldadosCourse;
  const {lines,outlets}=sites.drainage;
  assert.equal(outlets[head.index].target,receiver.index);
  assert.equal(outlets[receiver.index].type,'boundary');
  let station=0,gap=Infinity;
  const line=lines[receiver.index];
  for(let i=1;i<line.length;i++) {
    station+=Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]);
    if(Math.abs(station-receiver.entry)<.02)gap=Math.hypot(line[i][0]-head.end[0],line[i][1]-head.end[1]);
  }
  assert(gap<.02);
  assert(Math.abs(head.bands.at(-1)[1]+station-receiver.entry-732.47)<.04);
  assert.equal(head.bands[0][2],'meadow');
  assert(head.bands[0][5]>4);
  const models=mappedStreamReaches(lines,(x,z)=>-z*.1,true);
  const patches=[...models.values()].filter(r=>r.course);
  const views=streamWalkViews(models);
  for(const key of ['soldados-headwater','soldados-cascades','soldados-junction'])assert(views[key]?.bank);
  for(const patch of patches) {
    const leg=soldadosCourse.find(p=>p.index===patch.index);
    const band=leg.bands.find(([lo,hi])=>patch.start>=lo-.001 && patch.start+patch.length<=hi+.001);
    assert.equal(band[2],patch.stairs?'cascade':'meadow');
    assert(patch.start>=leg.entry+7-.001);
    assert(patch.level(0)>=patch.level(patch.length));
  }
});

test('Río Cajas faces downstream from the upper steps through the first meadow of reach 16',()=>{
  const [course]=rioCajasCourse, line=sites.drainage.lines[course.index];
  const atlasBands=course.bands;
  assert.deepEqual(line[0],course.anchor);
  assert.equal(atlasBands[0][2],'cascade');
  assert.deepEqual(atlasBands.slice(-4).map(b=>b[2]),['run','run','run','meadow']);
  assert.equal(atlasBands.at(-1)[1],603.29);
  const models=mappedStreamReaches(sites.drainage.lines,(x,z)=>-x*.01-z*.25,'rio-cajas');
  const patches=[...models.values()].filter(p=>p.course);
  assert(patches.length>2 && patches.every(p=>p.course===course));
  assert(patches.every(p=>atlasBands.some(([lo,hi,kind])=>kind===(p.stairs?'cascade':'meadow')
    && lo<=p.start+.001 && hi>=p.start+p.length-.001)));
  const views=streamWalkViews(models);
  for(const key of ['rio-cajas-cascades','rio-cajas-transition','rio-cajas-meadow']) {
    const view=views[key];
    const patch=patches.find(p=>Math.hypot(...p.at(2,5.4).map((v,i)=>v-view.bank[i]))<.01);
    assert(patch && patch.project(...view.example).station>patch.project(...view.bank).station);
  }
  assert(!('soldados-junction' in views));
});

test('Coles Surcu follows a shared park junction from a cascade band to a meadow band',async()=>{
  const [head,receiver]=colesSurcuCourse,{outlets,lines}=sites.drainage;
  assert.equal(outlets[head.index].target,receiver.index);
  const line=lines[receiver.index],vertex=line.findIndex(([x,z])=>x===head.end[0] && z===head.end[1]);
  assert(vertex>0);
  let distance=0;
  for(let i=1;i<=vertex;i++)distance+=Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]);
  assert(Math.abs(distance-receiver.entry)<.01);
  assert.equal(head.bands[0][2],'cascade');
  assert.equal(receiver.bands.at(-1)[2],'meadow');
  const atlas=JSON.parse(await readFile(new URL('../../../docs/waterways/atlas.json',import.meta.url)));
  for(const leg of colesSurcuCourse) {
    const r=atlas.records.find(r=>r.id==='g'+leg.index);
    assert.equal(r.parkM,r.length);
  }
  const models=mappedStreamReaches(lines,(x,z)=>z*.15,'coles-surcu');
  const views=streamWalkViews(models);
  for(const suffix of ['cascades','transition','meadow']){
    const key='coles-surcu-'+suffix;
    assert.equal(courseForWalk(key),'coles-surcu');
    assert(views[key]?.bank);
  }
  assert(!views['rio-cajas-cascades'] && !views['soldados-junction']);
});
