import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group,PerspectiveCamera,Scene,Vector3} from '../vendor/three.module.js';
import {birdById,birdGuide,regionAt} from '../js/avifauna/guide.js';
import {barkPose} from '../js/avifauna/forest.js';
import {matchingEntries} from '../js/avifauna/index-entries.js';
import {localWatchSite,valleyAt} from '../js/avifauna/journal.js';
import {animals,plants} from '../js/nature-guide.js';
import {bodyLength,bodyPlan,paddleStroke} from '../js/illincocha/amphipod.js';
import {macroState,gripShade} from '../js/illincocha/macro-scene.js';

import {readFileSync} from 'node:fs';
import {createBird,neutralPose} from '../js/birds.js';
import {observedBehaviors} from '../js/photo-wildlife.js';
import {createWildlife} from '../js/wildlife.js';
import {birdStops,insideWood,lakeId,nextLocalFind,photoNote,randomSequence,stops,viewpoint,woodland} from '../js/illincocha/site.js';
import {createIllincocha} from '../js/illincocha/habitat.js';
import {woodPlan} from '../js/illincocha/wood.js';
import {matCoverAt,softwareBeds} from '../js/illincocha/milfoil.js';
import {chooseCrossing,crossingHeight,landingRun,launchStroke} from '../js/illincocha/pintail-flight.js';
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

test('the two moving fronds hold their own shadows and yield on an irregular circuit',()=>{
  const visits=[],bounds=[0,0];
  let prior;
  for(let n=0;n<=240*30;n++){
    const p=macroState(n/30),k=Number(p.phase>=8);
    const a=gripShade(p,p.seats[k]),other=gripShade(p,p.seats[1-k]);
    assert.ok(a>=0&&a<=1&&other>=0&&other<=1);
    assert.ok(a*other<.000001);
    if(p.swim===0){
      assert.ok(a>.99999);
      assert.ok(Math.abs(p.x-2.32*Math.sin(p.angle)-p.seats[k].x)<1e-6);
      assert.ok(Math.abs(p.y+2.32*Math.cos(p.angle)-p.seats[k].y)<1e-6);
      bounds[k]++;
    }
    if(prior){
      assert.ok(Math.hypot(p.x-prior.x,p.y-prior.y)<.43);
      assert.ok(Math.abs(p.turn-prior.turn)<.21);
      assert.ok(Math.abs(a+other-prior.shadow)<.27);
      if(p.swim>0&&prior.swim===0)visits.push(n);
    }
    prior={...p,shadow:a+other};
  }
  assert.ok(bounds.every(n=>n>1200));
  assert.ok(new Set(visits.slice(1).map((n,i)=>n-visits[i])).size>10);
  assert.deepEqual(macroState(91.73),macroState(91.73));
});

test('the rear paddle leads the middle and front through a coordinated stroke',()=>{
  const start=[0,0,0],rest=[],swimming=[];
  for(let n=0;n<200;n++)for(let j=0;j<3;j++){
    const t=n/200,{angle,drive}=paddleStroke(t,j,0);
    assert.ok(drive>=0&&drive<=1);
    if(n>12&&!start[j]&&drive<.5)start[j]=n;
    rest.push(angle);
    swimming.push(paddleStroke(t,j,1).angle);
  }
  assert.ok(start[0]>start[1]&&start[1]>start[2]&&start[2]>0);
  assert.ok(Math.max(...rest)-Math.min(...rest)>.8);
  assert.ok(Math.max(...swimming)-Math.min(...swimming)>1.3);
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

test('a water launch rows forward then aft and keeps the first downstroke above the surface',()=>{
  const model=createBird('yellow-billed-pintail'),sp=model.profile;
  const sy=-model.restBodyY+sp.body[1]*(sp.float??.3);
  const b={sp,aux:{},path:{crossing:{},sy},dur:1,actT:0};
  const tip=model.group.getObjectByName('Right wing').getObjectByName('Outer wing');
  const p=new Vector3();
  function frame(t,lift=0){
    b.actT=t<0?1+t:t;
    b.aux.crossing=t<0;
    b.y=sy+lift;
    const pose=neutralPose();
    pose.wingPhase=Math.PI/2+(t-.088)*2*Math.PI*sp.wingbeat*1.25;
    launchStroke(b,pose,false);
    assert.ok(pose.paddle && pose.pairedStroke);
    model.group.position.y=b.y;
    model.apply(pose);
    model.group.updateMatrixWorld(true);
    let low=Infinity,x=0,aft=0;
    for(let i=0;i<tip.geometry.attributes.position.count;i++){
      tip.getVertexPosition(i,p).applyMatrix4(tip.matrixWorld);
      low=Math.min(low,p.y);
      if(p.x>x){x=p.x;aft=p.z;}
    }
    const webs=model.group.children.filter(c=>c.name==='Leg');
    assert.equal(webs.length,2);
    return {low,x,aft,feet:webs.map(hip=>new Box3().setFromObject(hip,true))};
  }
  const drawn=frame(-.13),kick=frame(0);
  assert.ok(drawn.aft<-.056 && drawn.low>.02);
  for(let i=0;i<2;i++){
    const a=drawn.feet[i],b=kick.feet[i];
    assert.ok(a.min.z<-.065 && b.max.z>.08,'both webs pass the vertical');
    assert.ok(a.min.y<0 && b.min.y<0,'push against the water');
    assert.ok(b.max.z-a.min.z>.16,'sweep exceeds forward travel during the push');
  }
  assert.ok(kick.aft>0 && kick.low<-.015 && kick.low>-.075 && kick.x>.31);
  // Use the slow starting speed for the whole first beat. A faster
  // approach clears the water earlier. Include between-frame minima.
  for(const distance of [14,25,34,47])for(let i=45;i<=210;i+=2){
    const t=i/1000,u=t*sp.speed*.24/(distance*1.09);
    const lift=crossingHeight(u,Math.min(3.6,.8+distance*.089));
    const {low}=frame(t,lift);
    assert.ok(low>.005,'wing clearance '+low+' at '+distance+' m, '+i+' ms');
  }
});

test('a quiet pair crosses the lagoon in sequence, feet contact first and sliding slows the bird',t=>{
  t.mock.method(Math,'random',randomSequence(447));
  const w=valley(true),camera=new PerspectiveCamera(64,1.6,.08,500);
  const observer=viewpoint(w,'shore');
  camera.position.copy(observer);
  const kicks=[];
  w.disturbances={trail(){},add(x,z,height,power){
    assert.equal(w.sampleWaterLevel(x,z),height);
    if(power>.7)kicks.push(power);
  }};
  const wildlife=createWildlife(new Scene(),w,{condors:false,software:true});
  t.after(()=>wildlife.dispose());
  const arrivals=[],maxAir=new Map(),last=new Map();
  const point=new Vector3();
  for(let i=1;i<=120*24;i++){
    wildlife.update(1/24,i/24,{observer,camera,atmosphere:'living'});
    const pair=[...wildlife.birds].filter(b=>b.home.illincocha&&b.kind==='yellow-billed-pintail');
    assert.equal(pair.length,2);
    assert.ok(pair.filter(b=>b.path?.crossing).length<=1);
    const [lead,mate]=pair;
    if(lead.mode==='water'&&mate.mode==='water'){
      assert.ok(Math.hypot(lead.x-mate.x,lead.z-mate.z)>.53,'the pair has room to turn and feed');
    }
    for(const b of pair){
      assert.equal(w.sampleWaterLevel(b.x,b.z),b.wy);
      if(b.path?.crossing){
        const rise=b.y+b.model.restBodyY-b.wy;
        maxAir.set(b,Math.max(maxAir.get(b)??0,rise));
      }
      if(!b.aux.slide)continue;
      const {tx,tz}=b.aux.slide;
      if(b.actT===0){
        assert.ok(maxAir.get(b)>1.8);
        maxAir.delete(b);
        assert.ok(matCoverAt(tx,tz)<.25);
        assert.ok(b.pose.paddle&&b.pose.pairedStroke);
        assert.equal(wildlife.trigger(b,'dabble'),false);
        b.model.group.updateMatrixWorld(true);
        const hips=b.model.group.children.filter(c=>c.name==='Leg');
        assert.equal(hips.length,2);
        for(const hip of hips){
          const mesh=hip.children[0];
          let low=Infinity;
          for(let j=0;j<mesh.geometry.attributes.position.count;j++){
            mesh.getVertexPosition(j,point).applyMatrix4(mesh.matrixWorld);
            low=Math.min(low,point.y-b.wy);
          }
          assert.ok(Math.abs(low)<.01,'web at waterline '+low);
        }
        const fan=b.model.group.getObjectByName('Tail').children[0];
        let feather=Infinity;
        for(let j=0;j<fan.geometry.attributes.position.count;j++){
          fan.getVertexPosition(j,point).applyMatrix4(fan.matrixWorld);
          feather=Math.min(feather,point.y-b.wy);
        }
        assert.ok(feather>.012,'braking tail above webs '+feather);
        arrivals.push([b.home.illincocha,b.home.lane]);
        last.set(b,{travel:0,step:Infinity});
      }else{
        const prev=last.get(b),travel=Math.hypot(b.x-tx,b.z-tz);
        const step=travel-prev.travel;
        assert.ok(step>0&&step<prev.step);
        assert.ok(b.y+b.model.restBodyY-b.wy>-.008,'keep the head above water');
        last.set(b,{travel,step});
      }
    }
  }
  assert.deepEqual(arrivals.slice(0,4),[['pintail',1],['companion',1],['pintail',0],['companion',0]]);
  assert.deepEqual(kicks.slice(0,3),[.96,1,.82]);
});

test('a pintail skids along the tangent of an alarm flight only on the same patch of open water',()=>{
  const world={sampleWaterLevel:()=>43.5},b={kind:'yellow-billed-pintail',home:{},wy:43.5,x:9,z:-3};
  const x=17,z=-10,curve=-.3;
  const p=landingRun(b,world,x,z,curve);
  const dx=x-b.x,dz=z-b.z,vx=dx+Math.PI*curve*dz,vz=dz-Math.PI*curve*dx;
  assert.ok(Math.abs(p.runX*vz-p.runZ*vx)<1e-9);
  assert.ok(p.runX*vx+p.runZ*vz>0);
  assert.ok(Math.abs(Math.hypot(p.runX,p.runZ)-1.24)<1e-9);
  const check=f=>landingRun(b,{sampleWaterLevel:f},x,z,curve);
  assert.equal(check((a,c)=>c>z+.45?undefined:43.5),undefined,'wing close to the bank');
  assert.equal(check((a,c)=>a>x+.9?44:43.5),undefined,'separate level');
  assert.equal(landingRun({...b,kind:'gull'},world,x,z,curve),undefined);
  b.flock=[b,{x:x+1.9,z}];
  assert.equal(landingRun(b,world,x,z,curve),undefined);
});

test('Take flight starts at once and keeps the home of a startled pintail',t=>{
  t.mock.method(Math,'random',randomSequence(447));
  const w=valley(true),camera=new PerspectiveCamera(64,1.6,.08,500);
  const observer=viewpoint(w,'shore');
  camera.position.copy(observer);
  const kicks=[];
  w.disturbances={trail(){},add(x,z,h,p){kicks.push([x,z,h,p]);}};
  const wildlife=createWildlife(new Scene(),w,{condors:false,software:true});
  t.after(()=>wildlife.dispose());
  let i=0;
  const next=()=>wildlife.update(1/24,++i/24,{observer,camera,atmosphere:'living'});
  next();
  const bird=[...wildlife.birds].find(b=>b.home.illincocha==='pintail');
  const {x,z,r}=bird.home;
  assert.equal(wildlife.trigger(bird,'flush'),true);
  assert.equal(bird.mode,'air');
  assert.equal(bird.fleeing,true);
  assert.equal(bird.path.crossing,undefined);
  const run=bird.path.run;
  assert.ok(run);
  assert.ok(kicks.some(([a,c,h,p])=>a===bird.x&&c===bird.z&&h===983&&p===.96));
  while(i<480 && bird.mode==='air')next();
  assert.equal(bird.mode,'water');
  assert.equal(bird.act,'settle');
  assert.equal(bird.aux.slide,run);
  assert.equal(bird.pose.ski,1);
  for(let j=0;j<12;j++)next();
  assert.ok(Math.hypot(bird.x-run.tx,bird.z-run.tz)>1);
  assert.equal(bird.home.x,x);
  assert.equal(bird.home.z,z);
  assert.equal(bird.home.r,r);
  assert.equal(bird.home.lane,undefined);
  assert.equal(w.sampleWaterLevel(bird.x,bird.z),bird.wy);
});

test('a pintail cannot launch across a spit or a water-level break, into the observer, or during a command',()=>{
  const w=valley(true),b={x:2117,z:-2307,wy:983,sp:{flush:24},mode:'water',act:'swim',aux:{},calm:27,
    airSeed:0,home:{illincocha:'pintail',moveAt:0}};
  const eye=viewpoint(w,'shore');
  const candidate=(world=w,observer=eye)=>{delete b.home.tryAfter;return chooseCrossing(b,world,observer,100);};
  assert.ok(candidate());
  assert.equal(candidate({...w,sampleWater:(x,z)=>Math.abs(x-2129)>2&&w.sampleWater(x,z)}),undefined);
  assert.equal(candidate({...w,sampleWaterLevel:(x,z)=>x>2131?984:w.sampleWaterLevel(x,z)}),undefined);
  assert.equal(candidate(w,{x:2141,z:-2304}),undefined);
  assert.equal(candidate({...w,livingSky:{hour:23}}),undefined);
  assert.equal(candidate({...w,livingSky:{hour:10,cover:.92}}),undefined);
  b.directedUntil=98;
  assert.equal(candidate(),undefined);
  delete b.directedUntil;
  b.act='dabble';
  assert.equal(candidate(),undefined);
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
