import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group,PerspectiveCamera,Scene,Vector3} from '../vendor/three.module.js';
import {birdById,birdGuide,regionAt} from '../js/avifauna/guide.js';
import {barkPose} from '../js/avifauna/forest.js';
import {matchingEntries} from '../js/avifauna/index-entries.js';
import {localWatchSite,valleyAt} from '../js/avifauna/journal.js';
import {animals,plants} from '../js/nature-guide.js';
import {bodyLength,bodyPlan} from '../js/illincocha/amphipod.js';
import {macroState} from '../js/illincocha/macro-scene.js';

import {readFileSync} from 'node:fs';
import {createBird,neutralPose} from '../js/birds.js';
import {observedBehaviors} from '../js/photo-wildlife.js';
import {createWildlife} from '../js/wildlife.js';
import {birdStops,insideWood,lakeId,nextLocalFind,photoNote,randomSequence,stops,viewpoint,woodland} from '../js/illincocha/site.js';
import {createIllincocha} from '../js/illincocha/habitat.js';
import {woodPlan} from '../js/illincocha/wood.js';
import {matCoverAt,softwareBeds} from '../js/illincocha/milfoil.js';
import {dabbleChance,reachUnderLeaf} from '../js/illincocha/residents.js';

// A gently sloping bank. Real lake fit and landings are checked in the player.
function valley(software=false){
  const sampleWater=(x,z)=>((x-2111)/91)**2+((z+2346)/75)**2<1;
  const base=(x,z)=>983+Math.max(0,z+2270)*.036;
  const world={
    width:20000,depth:20000,centerX:0,baseElevation:3000,
    lakes:[{}, {sourceId:lakeId,index:1,worldY:983,name:'Izhincocha'}],
    sampleHeight:base,sampleBase:base,sampleWater,
    sampleWaterLevel:(x,z)=>sampleWater(x,z)?983:undefined,
    perchesNear:()=>[],onTrail:()=>false,sampleCoverClass:()=>0,
    vegetationGroup:new Group(),vegetationEnabled:true,
    vegetation:{current:{share:{wood:1,shrub:1,shore:1},lod:1,version:0}},
    lightPlants:m=>m,
  };
  world.illincocha=createIllincocha(world,software);
  return world;
}
const ids=Object.keys(birdStops).sort();
const daytime=ids.filter(id=>id!=='paramo-horned-owl');
const plantIds=['plant:myriophyllum-quitense','plant:quishuar','plant:ranunculus-limoselloides'];

test('an alias finds the same lake, its real field recording and all six ETAPA birds',()=>{
  const w=valley();
  assert.equal(lakeId,4555);
  const bank=JSON.parse(readFileSync(new URL('../data/audio/avifauna/catalog.json',import.meta.url)));
  const credit=bank.credits.find(c=>c.id===bank.birds[3].call[0].source);
  assert.match(credit.where,/Laguna Illincocha/);
  assert.equal(credit.id,'XC237960');
  assert.match(credit.license,/^CC BY/);
  const owl=bank.credits.find(c=>c.id===bank.birds[32].call[0].source);
  assert.equal(owl.id,'XC364160');
  assert.match(owl.where,/Cajas NP/);
  assert.match(owl.license,/^CC BY/);
  const sounds=JSON.parse(readFileSync(new URL('../data/audio/manifest.json',import.meta.url)));
  const call=sounds.credits.find(c=>c.id===sounds.birds.lapwing.call[0].source);
  assert.match(call.where,/Laguna Illincocha/);
  assert.equal(call.id,'XC239200');
  assert.equal(createIllincocha({lakes:[{name:'Izhincocha'}]}),undefined);
  assert.equal(w.illincocha.row,.75);
  assert.equal(regionAt(2111,-2346),'Illincocha');
  assert.equal(regionAt(2890,-2260),'Toreadora');
  assert.deepEqual(birdGuide.filter(b=>b.sites.includes('Illincocha')).map(b=>b.id).sort(),
    daytime.filter(id=>id!=='yellow-billed-pintail' && id!=='lapwing'));
  for(const query of ['Illincocha','izhincocha']){
    const options={pages:new Map(),hearings:new Map(),personal:true,query};
    assert.deepEqual(matchingEntries(options).map(b=>b.id).sort(),ids);
    assert.deepEqual(matchingEntries({...options,personal:false}).map(b=>b.id).sort(),ids);
    assert.deepEqual(matchingEntries({...options,group:plants}).map(b=>b.id).sort(),plantIds);
    assert.deepEqual(matchingEntries({...options,group:animals}).map(b=>b.id),['hyalella-cajasi']);
    assert.ok(!matchingEntries({...options,query:'Xenodacnis petersi'}).length);
  }
  for(const id of ids){
    const b=birdById.get(id),{x,z}=stops[birdStops[id]];
    assert.deepEqual(localWatchSite(w,b),{x,z});
    assert.equal(valleyAt({x,z},w).title,'Laguna Illincocha');
  }
  const {x,z}=stops.shore;
  assert.ok(plants.filter(p=>p.illincocha==='shore').every(p=>localWatchSite(w,p).x===x));
  assert.equal(viewpoint(w,'ridge').mode,'flight');
  assert.deepEqual(viewpoint(w,'constructor'),viewpoint(w,'leaves'));
  for(const key of Object.keys(stops)){
    const p=viewpoint(w,key);
    assert.ok(Number.isFinite(p.heading+p.pitch+p.y));
    assert.equal(regionAt(p.x,p.z),'Illincocha');
    if(key!=='ridge')assert.equal(p.mode,'walk');
  }
});

test('field research follows the location of each print, including historic and unmapped shots',()=>{
  for(const id of [...ids,...plantIds,'plant:polylepis-3d','plant:gynoxys-corymbs','plant:chuquiraga-shrub','hyalella-cajasi']){
    const [text,label,url]=photoNote(id,stops.leaves);
    assert.ok(text && label && new URL(url).protocol==='https:');
    assert.equal(photoNote(id,{x:3000,z:-2260}),undefined);
    assert.equal(photoNote(id),undefined);
  }
  assert.equal(photoNote('rabbit',stops.leaves),undefined);
  assert.match(photoNote('plant:gynoxys-corymbs',stops.leaves)[0],/326/);
});

test('local clues keep neighbours together and stop at the edge of the lake',()=>{
  const calls=new Map([['yellow-billed-pintail',{}]]);
  const pages=new Map([['streaked-dacnis',{}],['hyalella-cajasi',{}]]);
  assert.equal(nextLocalFind(stops.leaves,pages,calls,'streaked-dacnis'),'blue-mantled-thornbill');
  assert.equal(nextLocalFind(stops.shore,pages,calls,'hyalella-cajasi'),'plant:myriophyllum-quitense');
  assert.equal(nextLocalFind(stops.shore,pages,calls),'yellow-billed-pintail');
  assert.equal(nextLocalFind({x:2890,z:-2260},pages,calls),undefined);
  for(const id of [...ids,...plantIds])pages.set(id,{});
  assert.equal(nextLocalFind(stops.leaves,pages,calls),undefined);
});

test('a magnified amphipod keeps its dorsal length and reaches both moving fronds',()=>{
  assert.ok(bodyLength>6 && bodyLength<=9);
  let last;
  const actions=new Set();
  for(let i=0;i<=16*60;i++){
    const t=i/60,p=macroState(t),{joints}=bodyPlan(t*8,p.swim);
    const length=joints.slice(1).reduce((sum,[x,y],n)=>sum+Math.hypot(x-joints[n][0],y-joints[n][1]),0);
    assert.ok(Math.abs(length-bodyLength)<1e-8);
    if(last)assert.ok(Math.hypot(p.x-last.x,p.y-last.y)<.23);
    if(!p.swim){
      const leaf=p.seats[p.phase<8?0:1];
      assert.ok(Math.abs(p.x-2.32*Math.sin(p.angle)-leaf.x)<1e-6);
      assert.ok(Math.abs(p.y+2.32*Math.cos(p.angle)-leaf.y)<1e-6);
    }
    actions.add(p.action);last=p;
  }
  assert.equal(actions.size,3);
});

test('the published plot count and sample mean set the scale of the southern grove',()=>{
  const w=valley(),{plants,plan}=woodPlan(w);
  const area=.5*Math.abs(woodland.reduce((a,[x,z],i)=>{
    const [u,v]=woodland[(i+1)%woodland.length];
    return a+x*v-z*u;
  },0));
  assert.ok(Math.abs(area/10000-1.25)<.01);
  const tucshi=plants.filter(t=>t.type==='gynoxys');
  assert.equal(tucshi.length+plan.filter(t=>t.type==='gynoxys').length,326);
  assert.ok(Math.abs(tucshi.reduce((s,p)=>s+p.h,0)/tucshi.length-3.9)<1e-6);
  assert.ok(plants.every(t=>insideWood(t.x,t.z) && !w.sampleWater(t.x,t.z)));
  assert.deepEqual(woodPlan(w).plants,plants);
  for(const t of plan){
    assert.ok(t.seats.every(s=>s.height>0 && !s.taken));
    if(t.type==='gynoxys')assert.ok(t.seats.filter(s=>s.leaf).every(s=>s.height>=1 && s.height<=3));
  }
});

for(const software of [false,true])test((software?'Canvas':'WebGL')+' only prepares a nearby grove and offers the same field subjects',()=>{
  const w=valley(software),h=w.illincocha,q=w.vegetation.current;
  const at=(p,enabled=true)=>{
    const position=new Vector3(p.x,p.y,p.z);
    h.update(position,enabled,q);
    return [...h.photoTargets({position})].map(t=>t.species.id);
  };
  const far={x:0,y:987,z:0};
  assert.deepEqual(at(far),[]);
  assert.equal(h.stats,undefined);
  const shore=viewpoint(w,'shore'),leaves=viewpoint(w,'leaves');
  const targets=at(shore);
  for(const id of [plantIds[0],plantIds[2]])assert.ok(targets.includes(id));
  assert.ok(at(leaves).includes('plant:quishuar'));
  assert.equal(h.stats.tucshi,326);
  assert.equal(h.stats.flowerShrubs,8);
  assert.equal(h.stats.quishuar,29);
  assert.ok(h.stats.waterPatches>100);
  assert.equal(h.diagnostics().instances>0,!software);
  for(const s of h.prepare().shrubs){
    assert.ok(s.flowers.length>=7);
    assert.ok(s.perch.y>s.y+1);
  }
  for(const m of h.group.children){
    assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(Number.isFinite(m.geometry.boundingSphere.radius));
  }
  q.share.shore=0;q.version++;
  assert.ok(!at(shore).includes(plantIds[0]));
  assert.deepEqual(at(leaves,false),[]);
  assert.deepEqual(at(far),[]);
  assert.equal(h.diagnostics().active,false);
});

test('dabbling responds to the edges of the same irregular milfoil beds in both renderers',()=>{
  const cache=softwareBeds(),lane={x:2117,z:-2307};
  let margin;
  assert.equal(matCoverAt(lane.x,lane.z),0);
  for(let x=2050.25;x<2180;x+=1.5)for(let z=-2410.25;z<-2260;z+=1.5){
    const c=matCoverAt(x,z);
    assert.ok(Math.abs(c-cache(x,z))<.002);
    if(Math.abs(c-.5)<.03)margin={x,z};
  }
  assert.ok(margin && dabbleChance(margin)>dabbleChance(lane));
  assert.deepEqual(observedBehaviors({animal:{mode:'water'},activity:'upending to feed'}),['Swimming','Feeding']);
});

test('the posed bills reach the leaf and bark, with conebill toes against the wood',()=>{
  const {trees}=valley().illincocha.prepare();
  const seat=trees.tucshi.seats[0],pose={};
  reachUnderLeaf(pose,Math.PI/10.8,2);
  const bird=createBird('streaked-dacnis');
  bird.apply({...neutralPose(),...pose});
  bird.group.position.copy(seat);
  bird.group.rotation.y=-seat.heading;
  bird.group.updateMatrixWorld();
  const head=bird.group.getObjectByName('Head').children[0],pos=head.geometry.attributes.position;
  let tip=0;
  for(let i=1;i<pos.count;i++)if(pos.getZ(i)<pos.getZ(tip))tip=i;
  const bill=new Vector3().fromBufferAttribute(pos,tip).applyMatrix4(head.matrixWorld);
  assert.ok(bill.distanceTo(seat.leaf)<.002);
  const conebill=createBird('giant-conebill'),plane=-.036;
  for(const probing of [true,false]){
    conebill.apply({...neutralPose(),...barkPose(0,probing)});
    conebill.group.updateMatrixWorld();
    const front=name=>new Box3().setFromObject(conebill.group.getObjectByName(name),true).min.z;
    assert.ok(Math.abs(front('Leg')-plane)<.001);
    assert.ok(front('Tail')>plane);
    assert.equal(Math.abs(front('Head')-plane)<.001,probing);
  }
});

test('a real population shares twigs, feeds, shelters and releases its slots when the observer leaves',t=>{
  t.mock.method(Math,'random',randomSequence(447));
  const w=valley(true),camera=new PerspectiveCamera(64,1.6,.08,500);
  const wakes=new Set();
  w.disturbances={
    trail(b,x,z,h){assert.equal(h,983);assert.ok(w.sampleWater(x,z));wakes.add(b.kind);},
    add(x,z,h,power){assert.equal(h,983);assert.ok(power>0);wakes.add('dip');},
  };
  const wildlife=createWildlife(new Scene(),w,{condors:false,software:true});
  t.after(()=>wildlife.dispose());
  let observer=viewpoint(w,'leaves'),elapsed=0;
  const step=()=>{
    camera.position.copy(observer);
    wildlife.update(.1,elapsed+=.1,{observer,camera,atmosphere:'living'});
    assert.ok(wildlife.birds.size<=18);
    return [...wildlife.birds].filter(b=>b.home.illincocha);
  };
  const initial=step();
  assert.equal(initial.length,11);
  assert.deepEqual([...new Set(initial.map(b=>b.kind))].sort(),daytime);
  assert.equal(wildlife.placed.length,0);
  const actions=new Set(),occupied=new Set();
  for(let i=0;i<1100;i++){
    for(const b of step()){
      assert.ok(Number.isFinite(b.x+b.y+b.z));
      if(b.slot){
        assert.equal(b.slot.taken,b);
        occupied.add(b.slot);
      }
      if(b.act==='glean')assert.ok(b.slot.leaf);
      actions.add(b.kind+' '+b.act);
      if(b.mode==='hover' && b.target?.leaf)actions.add('hover under leaf');
    }
  }
  for(const act of ['streaked-dacnis glean','giant-conebill peck','yellow-billed-pintail dabble',
    'hover under leaf','ecuadorian-hillstar hover','mouse-colored-thistletail fly'])assert.ok(actions.has(act),act);
  assert.equal(wakes.size,0);
  observer=viewpoint(w,'shore');
  for(let i=0;i<1100 && wakes.size<2;i++)step();
  assert.deepEqual(wakes,new Set(['yellow-billed-pintail','dip']));
  observer=viewpoint(w,'leaves');
  w.livingSky={cover:.95,hour:14};
  for(let i=0;i<45;i++)step();
  assert.ok(step().some(b=>b.act==='shelter'));
  w.livingSky=null;
  w.vegetationEnabled=false;
  for(let i=0;i<6;i++)step();
  assert.deepEqual(new Set(step().map(b=>b.kind)),new Set(['lapwing','yellow-billed-pintail']));
  w.vegetationEnabled=true;
  for(let i=0;i<6;i++)step();
  assert.equal(step().length,11);
  observer=viewpoint(w,'dusk');
  w.livingSky={hour:17.95};
  const evening=step();
  assert.deepEqual([...new Set(evening.map(b=>b.kind))].sort(),ids);
  const owl=evening.find(b=>b.kind==='paramo-horned-owl');
  assert.equal(owl.slot.feature,'lookout');
  assert.equal(owl.slot.taken,owl);
  const perch=owl.slot;
  w.livingSky.hour=22;
  for(let i=0;i<6;i++)step();
  assert.deepEqual(new Set(step().map(b=>b.kind)),new Set(['lapwing','yellow-billed-pintail','paramo-horned-owl']));
  w.livingSky.hour=9;
  for(let i=0;i<6;i++)step();
  assert.equal(step().length,11);
  assert.equal(perch.taken,null);
  observer={x:0,y:985,z:0};
  for(let i=0;i<6;i++)step();
  assert.equal(step().length,0);
  assert.ok([...occupied].every(s=>!s.taken));
});
