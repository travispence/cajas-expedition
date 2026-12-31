import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {conditions} from '../js/wilderness/angler.js';
import {fishingBank} from '../js/fishing/bank.js';
import {NearbyTrout,leadRise} from '../js/fishing/pool/shoal.js';
import {PerspectiveCamera,Scene,Vector3} from '../vendor/three.module.js';
import {sceneAtBank} from '../js/fishing/pool/scene.js';
import {followRod,rodFraming} from '../js/fishing/pool/session.js';
import {lineCue,cuePosition} from '../js/fishing/pool/feedback.js';
import {bodySections,makeCradle,makeRodGrip,gripPlan} from '../js/fishing/pool/cradle.js';
import {Angling} from '../js/fishing/pool/game.js';
import {LakePool} from '../js/fishing/pool/habitat.js';
import {modeledDepth} from '../js/lake-bed.js';
import {survey} from '../js/lake-survey.js';
import {step} from '../vendor/river-morning/tackle.js';

// A sloping bank in the local coordinate convention, with the same
// surface level and tackle position as the Toreadora starting cast.
const bank={point:(d,x)=>({x,y:917,z:-d}),mid:6.5,eye:918.8,level:917,spread:6.5*.36};
const lake={sourceId:4554,outline:[[-25,5.5],[25,-5.5],[25,90],[-25,90]],worldY:917};
const world={sampleWaterLevel:(x,z)=>z<-.05-x*.22?917:undefined,sampleHeight:()=>917,
  lakes:[lake],meta:{nx:1,ny:1,cell:1}};
const dawn=()=>conditions('Near Toreadora',0,{hour:6.4,wind:{x:-1,z:0,speed:5.7}});
// Most of these scenarios deliberately fish the visible rainbow trout.
function visit(seed=1,site=world){
  const g=new Angling({bank,world:site,seed,angler:dawn()});
  assert.ok(g.targetTrout(g.school.fish[0]));
  return g;
}
function until(g,phase,seconds=12,dt=1/30){
  for(let j=0;j<seconds/dt && g.state.phase!==phase;j++)g.advance(dt);
  assert.equal(g.state.phase,phase,g.state.reason||'did not reach '+phase);
}

test('every lake profile uses a unique workbook code and stays inside its measured range',()=>{
  const rows=Object.values(survey);
  assert.equal(rows.length,112);
  assert.equal(new Set(rows.map(r=>r[0])).size,rows.length);
  assert.ok(!rows.some(row=>row[0]==='CJ-089'));
  for(const [code,area,volume,max,radius,exponent] of rows){
    const profile={max,radius,exponent};
    assert.ok(radius>0 && exponent>0 && volume/area<max && volume/area>0,code);
    assert.equal(modeledDepth(profile,0),0);
    assert.ok(modeledDepth(profile,radius/3)<modeledDepth(profile,radius*.8),code);
    assert.equal(modeledDepth(profile,radius+1),max);
  }
});

test('one position has the same estimate from a kayak and a bank, and island shores matter',()=>{
  const pool=new LakePool(bank,world,dawn(),1);
  assert.equal(pool.lake,lake);
  assert.equal(pool.profile.code,'CJ-003');
  assert.equal(pool.profile.max,29.2353);
  assert.ok(Math.abs(pool.profile.mean-11.3113)<.001);
  const paddle={...bank,point:(d,x)=>bank.point(d+3,x)};
  const boat=new LakePool(paddle,world,dawn(),1);
  const island={...lake,islands:[[[.2,8],[2,8],[2,10],[.2,10]]]};
  const cove=new LakePool(bank,{...world,lakes:[island]},dawn(),1);
  const straight=pool.depthAt(0,-8,pool.depths);
  assert.equal(boat.depthAt(0,-5,boat.depths),straight);
  assert.ok(cove.depthAt(0,-8,cove.depths)<straight/4);
  assert.ok(pool.depthAt(0,-10,pool.depths)>pool.depthAt(0,-5,pool.depths));
  assert.equal(new LakePool(bank,{...world,lakes:[{...lake,sourceId:-1}]},dawn(),1).profile,null);
  assert.equal(new LakePool(bank,{...world,lakes:[{...lake,worldY:919}]},dawn(),1).profile,null);
});

test('the shallowest shelves support a school without changing the estimated depth',()=>{
  const shallow={...world,lakes:[{...lake,sourceId:4122}]};
  const g=visit(7,shallow),p=g.pool;
  assert.equal(p.profile.code,'CJ-081');
  assert.equal(p.profile.max,.25);
  assert.ok(p.depthAt(0,-6,p.depths)<.25);
  assert.ok(p.depthAt(0,-6)>.37);
  // Force the last-resort cruise target during placement. A shelf hemmed
  // in by rocks still has to put the first target under the surface.
  const f=g.school.fish[1];
  p.rocks=[{x:f.home.x,z:f.home.z,r:5,topY:1}];
  delete f.home.y;
  g.school.placeAtHome(f);
  assert.deepEqual(f.tgt,f.pos);
  p.rocks=[];
  for(let i=0;i<90;i++)g.advance(1/30);
  for(const trout of g.school.fish){
    assert.ok([...trout.pos,...trout.vel,...trout.tgt].every(Number.isFinite));
    assert.ok(p.depthAt(trout.pos.x,trout.pos.z)>0);
  }
  g.press(true);
  until(g,'bite');
});

test('trout follow different contours and cannot spawn or be cast to across a dry spit',()=>{
  const p=visit().pool, other=visit(1,{...world,lakes:[{...lake,sourceId:2836}]}).pool;
  // The same shore has a steeper modeled bed with the second profile.
  const a=p.stations[3],b=other.stations[3];
  assert.equal(a.kind,'brown');
  assert.ok(b.z>a.z);
  const split=visit(1,{...world,sampleHeight:(x,z)=>Math.abs(z+8.7)<.25?918:917}).pool;
  assert.ok(split.depthAt(0,-10,split.depths)>0);
  assert.equal(split.depthAt(0,-10),0);
  assert.ok(split.target(0,-10).z>-8.45);
  assert.ok(split.stations.every(h=>h.z>-8.45 && split.depthAt(h.x,h.z)>0));
});

test('visits reflect basin size and depth without treating a survey as a fish count',()=>{
  function school(sourceId,area,seed=9,hour=6.4){
    const water={...world,lakes:[{...lake,sourceId,area}]};
    const a=conditions('Lake',0,{hour});
    return new LakePool(bank,water,a,seed).stations;
  }
  const small=school(4122,19064),large=school(4554,179582);
  assert.ok(small.length<large.length);
  assert.ok(Math.max(...small.map(f=>f.length))<.45);
  assert.ok(large.some(f=>f.length>=.5));
  assert.notDeepEqual(school(991,4900),school(992,4900),'distinct unsurveyed basins');
  assert.deepEqual(school(991,4900),school(991,4900));
  assert.notDeepEqual(school(991,4900).map(f=>f.x),school(991,4900,15).map(f=>f.x));
  const distance=fish=>fish.reduce((d,f)=>d-f.z,0)/fish.length;
  assert.ok(distance(school(4554,179582,9,13))>distance(large),'the dawn school comes inshore');
  const species=new Set(),sizes=new Set();
  for(const id of Object.keys(survey).map(Number)){
    const fish=school(id,survey[id][1]);
    sizes.add(fish.length);
    species.add(fish.map(f=>f.kind).sort().join(' '));
    assert.ok(fish.length>=3 && fish.length<=5);
    assert.equal(fish.some(f=>f.kind==='catfish'),id===4690);
    assert.ok(fish.some(f=>!f.holds),'every bank has a free cruiser');
    for(const [i,f] of fish.entries()){
      assert.ok(f.length>=.14 && f.length<=.65);
      for(const other of fish.slice(0,i))
        assert.ok(Math.hypot(f.x-other.x,f.z-other.z)>.6,'give fish room to turn at '+id);
    }
  }
  assert.equal(sizes.size,3);
  assert.ok(species.size>=6);
});

test('a leap toward the edge comes back down in water',()=>{
  const g=visit(),school=g.school,f=school.fish[2];
  f.pos.set(0,-.16,-g.pool.far+.1);
  f.yaw=Math.PI;
  f.vel.set(0,0,-1.4);
  school.startJump(f,3.4);
  let above=false;
  for(let i=0;i<240;i++){
    school.update(step);
    above ||= f.pos.y>.1;
    assert.ok(g.pool.depthAt(f.pos.x,f.pos.z)>0);
  }
  assert.ok(above && f.pos.y<0);
  assert.ok(school.outbox.some(e=>e.kind==='entry'));
});

test('casts land on the mark, clear rocks, and stay on water at different refresh rates',()=>{
  const site={...world,sampleHeight:(x,z)=>Math.hypot(x+1,z+7)<.6?918:917};
  for(const rate of [15,30,60,144]) {
    const g=visit(5,site);
    g.aimAt(-1,-7);
    const {x,z}=g.aim;
    assert.ok(Math.hypot(x+1,z+7)>.6);
    assert.ok(g.pool.depthAt(x,z)>0);
    g.press();
    for(let i=0;i<rate;i++)g.advance(1/rate);
    g.release();
    until(g,'wait',3,1/rate);
    assert.ok(Math.hypot(g.gear.float.x-x,g.gear.float.z-z)<.02);
    const rope=g.gear.rope;
    assert.ok(Math.abs(rope.x[0]-g.gear.tip.x)<1e-5);
    assert.ok(Math.abs(rope.endZ()-g.gear.float.z)<1e-5);
    assert.ok(rope.y.every(Number.isFinite));
  }
});

test('a held cast can drop short, land on the mark or carry past it without moving the aim',()=>{
  for(const rate of [15,60,144]){
    const cast=seconds=>{
      const g=visit(3);
      g.aimAt(0,-8);
      g.press();
      for(let i=0;i<Math.round(rate*seconds);i++)g.advance(1/rate);
      g.release();
      until(g,'wait',3,1/rate);
      assert.ok(g.pool.depthAt(g.gear.float.x,g.gear.float.z)>0);
      assert.deepEqual(g.aim,{x:0,z:-8});
      return -g.gear.float.z;
    };
    assert.ok(cast(.43)<7,'releasing early should fish the near side');
    assert.ok(Math.abs(cast(1)-8)<.02,'time the release for the mark');
    assert.ok(cast(1.72)>9,'late release should carry across the mark');
    assert.ok(Math.abs(cast(.12)-8)<.02,'keep a simple tap for a quick cast');
  }
});

test('a soft dry fly draws the targeted wary brown without a second tug',()=>{
  const g=visit(4),s=g.state;
  assert.ok(g.targetTrout(g.school.fish[1]));
  const id=s.targetId;
  g.press();
  for(let i=0;i<26;i++)g.advance(1/30);
  assert.equal(s.cast.quality,'soft');
  assert.equal(s.casts,0);
  assert.equal(g.school.lure,null);
  g.release();
  until(g,'wait');
  assert.equal(s.precise,true);
  until(g,'bite',7);
  assert.equal(s.fishId,id);
  assert.equal(s.level,'Trophy');
});

test('open water allows a thirty metre cast while a dry spit still blocks the return path',()=>{
  const g=visit(42);
  g.aimAt(5,-30);
  assert.ok(-g.aim.z>=29.9,'open water in front of the bank');
  g.press(true);
  until(g,'wait',5);
  assert.ok(-g.gear.float.z>25,'the line should carry out into the lake');
  const split=visit(42,{...world,sampleWaterLevel:(x,z)=>z<-1 && (z>-12 || z<-13)?917:undefined});
  split.aimAt(5,-30);
  assert.ok(-split.aim.z<12,'land cuts off the far side of the lake');
});

test('an open water power cast carries with a tailwind and a spinner cuts across a gust',()=>{
  const launch=(x,z,lure)=>{
    const angler=conditions('Toreadora',0,{hour:8,wind:{x,z,speed:6}});
    const g=new Angling({world,bank,angler,seed:2});
    if(lure)g.secondary();
    g.aimAt(0,-6);
    g.press();
    for(let i=0;i<54;i++)g.advance(1/30);
    const preview=g.state.cast;
    g.release();
    until(g,'wait',5);
    const p=g.gear.float;
    assert.ok(Math.hypot(p.x-preview.x,p.z-preview.z)<.05,'the preview follows the flight');
    return {x:p.x,range:-p.z};
  };
  const calm=launch(0,0,0),tail=launch(0,-1,0),head=launch(0,1,0);
  assert.ok(calm.range>24 && calm.range<40,'full load reaches beyond a close sight cast');
  assert.ok(tail.range>calm.range+1 && head.range<calm.range-1);
  const fly=launch(1,0,0),metal=launch(1,0,1),left=launch(-1,0,0);
  assert.ok(fly.x>1 && left.x<-1);
  assert.ok(metal.range>fly.range+4 && metal.x<fly.x);
});

test('the rod opens over deeper water until a feeding rise or a deliberate sight cast',()=>{
  const g=new Angling({world,bank,angler:dawn(),seed:12});
  assert.equal(g.state.targetId,-1);
  assert.ok(-g.aim.z>=16,'the first cast should offer more than the near shelf');
  g.press(true);
  until(g,'wait',4);
  assert.ok(-g.gear.float.z>=16);
});

test('an offshore fly waits through quiet water and a trout swims out when feeding resumes',()=>{
  const angler=conditions('Toreadora',0,{hour:22,rainHere:.93,hailHere:.6});
  const g=new Angling({world,bank,angler,seed:5});
  const tags=g.school.fish.slice();
  g.press(true);
  until(g,'wait',5);
  for(let i=0;i<450;i++)g.advance(1/15);
  assert.equal(g.state.phase,'wait');
  assert.equal(g.state.activity,'quiet');
  assert.equal(g.state.follower,-1);
  Object.assign(angler,conditions('Toreadora',0,{hour:6.6}));
  for(let i=0;i<20;i++)g.advance(.1);
  assert.equal(g.state.activity,'feeding');
  assert.equal(g.state.phase,'wait','a change in conditions must not create an instant bite');
  until(g,'bite',45,.05);
  const f=g.school.fish[g.state.fishId];
  assert.equal(tags[f.id],f);
  assert.ok(g.state.checks>0 && g.school.time>36);
  assert.ok(Math.hypot(g.gear.float.x-f.pos.x,g.gear.float.z-f.pos.z)<.6);
  assert.ok(-f.pos.z>15);
});

test('a power cast cannot fish through a headland or land in a disconnected bay',()=>{
  for(const ridge of [0,9]){
    const site={...world,sampleWaterLevel:(x,z)=>z<-1 && (z>-19 || z<-21)?917:undefined,
      sampleHeight:(x,z)=>917+(z<=-19 && z>=-21?ridge:0)};
    const g=new Angling({world:site,bank,angler:dawn(),seed:12});
    g.press();
    for(let i=0;i<55;i++)g.advance(1/30);
    assert.equal(g.state.cast.blocked,true);
    g.release();
    until(g,'miss',5);
    assert.equal(g.state.reason,'bank');
    assert.equal(g.school.lure,null);
    assert.equal(g.state.checks,0);
    until(g,'aim',3);
    g.press(true);until(g,'wait',4);
    assert.ok(-g.gear.float.z<19);
  }
});

test('the lake changes while fishing without resetting tackle, catches or a flying lure',()=>{
  const angler=dawn(),g=new Angling({world,bank,angler,seed:17});
  g.secondary();angler.count=3;
  g.press(true);
  const shot=g.state.cast;
  g.weather({hour:13,hailHere:.5,wind:{x:1,z:0,speed:9}});
  until(g,'wait',4);
  assert.equal(g.state.activity,'quiet');
  assert.equal(angler.lure,1);
  assert.equal(angler.count,3);
  assert.equal(angler.crosswind,9);
  assert.equal(angler.light,'day');
  assert.ok(Math.abs(shot.x-g.gear.float.x)<.04);
  for(let i=0;i<125;i++)g.advance(.1);
  assert.equal(g.state.checks,0);
  assert.ok(g.school.fish.every(f=>f.roseAt<0));
  g.weather({hour:17.8});
  g.advance(.1);
  assert.equal(g.state.activity,'feeding');
  assert.equal(g.state.checks,0);
});

test('a missed strike leaves the line drifting for another feeding pass without recasting',()=>{
  const g=new Angling({world,bank,angler:dawn(),seed:5});
  g.press(true);until(g,'bite',40,.05);
  const first=g.state.fishId;
  for(let i=0;i<28;i++)g.advance(.1);
  assert.equal(g.state.phase,'wait');
  assert.equal(g.state.fishId,-1);
  assert.equal(g.state.casts,1);
  assert.ok(g.state.feedback.length);
  assert.ok(g.school.fish[first].spookedUntil>g.school.time);
  until(g,'bite',45,.05);
  assert.equal(g.state.casts,1);
  assert.ok(g.state.checks>=2);
  assert.ok(g.state.distance>14);
});

test('every lure can get a bite left alone and grass still unlocks the hand tied fly',()=>{
  for(const grass of [false,true]){
    const angler=conditions('Toreadora',0,{hour:6.6},grass);
    const g=new Angling({world,bank,angler,seed:8});
    const order=grass?[2,0,1,3]:[0,1,3];
    for(const lure of order){
      assert.equal(angler.lure,lure);
      g.secondary();
    }
    assert.equal(angler.lure,order[0]);
  }
  for(const lure of [0,1,2,3]){
    const angler=conditions('Toreadora',0,{hour:6.6},true);
    const g=new Angling({world,bank,angler,seed:11});
    while(angler.lure!==lure)g.secondary();
    g.press(true);
    until(g,'wait',4,.05);
    for(let i=0;i<20;i++)g.advance(.1);
    assert.equal(g.state.checks,0);
    assert.equal(g.state.phase,'wait');
    until(g,'bite',50,.05);
    assert.ok(g.state.checks>0);
    assert.ok(g.state.distance>15);
  }
});

test('feeding odds follow the lake window, lure, depth, light and presentation',()=>{
  const g=new Angling({world,bank,angler:dawn(),seed:7});
  const chance=(lure,depth,moving=false)=>{
    g.state.angler.lure=lure;
    return g.chance(depth,moving);
  };
  g.advance(.1);
  assert.ok(chance(0,.6)>chance(1,.6));
  assert.ok(chance(2,.6)>chance(2,8));
  g.weather({hour:13,wind:{x:1,z:0,speed:12}});
  g.advance(.1);
  assert.ok(chance(3,6)>chance(0,6));
  assert.ok(chance(1,6,true)>chance(1,6));
  assert.ok(chance(1,6)>chance(0,6));
  g.weather({hour:13,hailHere:.7});
  g.advance(.1);
  for(const lure of [0,1,2,3])assert.equal(chance(lure,1,true),0);
});

test('Llaviucu has a bottom dwelling preñadilla that never rises for a dry fly',()=>{
  const ls={...world,lakes:[{...lake,sourceId:4690,name:'Llaviucu'}]};
  const g=new Angling({world:ls,bank,angler:dawn(),seed:17});
  assert.equal(g.pool.profile.code,'CJ-001');
  const cat=g.school.fish.find(f=>f.sp.id==='catfish');
  assert.ok(cat);
  assert.ok(cat.length<.24 && cat.pos.y<-.28);
  assert.equal(g.targetTrout(cat),false);
  for(let i=0;i<360;i++){
    g.advance(.1);
    assert.ok(!['rise','jump'].includes(cat.state));
  }
  assert.ok(!visit(7).school.fish.some(f=>f.sp.id==='catfish'));
});

test('the nymph reaches the bottom cue in shallow water but hangs above a deep bed',()=>{
  const ls={...world,lakes:[{...lake,sourceId:4690,name:'Llaviucu'}]};
  for(const [distance,position] of [[5,'bottom'],[18,'suspended']]){
    const g=new Angling({world:ls,bank,angler:conditions('Llaviucu',0,{hour:9}),seed:7});
    g.secondary();g.secondary();
    g.aimAt(0,-distance);
    g.press(true);
    until(g,'wait');
    assert.equal(g.state.nymph,'sinking');
    for(let i=0;i<22;i++)g.advance(.1);
    assert.equal(g.state.nymph,distance===5?'bottom':'sinking');
    for(let i=0;i<20;i++)g.advance(.1);
    assert.equal(g.state.nymph,position);
    g.secondary();
    until(g,'aim');
    assert.equal(g.state.nymph,null);
  }
});

test('a sinking nymph can bring up a rare Llaviucu catfish and return it to its rocks',()=>{
  const ls={...world,lakes:[{...lake,sourceId:4690,name:'Llaviucu'}]};
  let cat=0,trout=0;
  for(let seed=1;seed<=10;seed++){
    const g=new Angling({world:ls,bank,angler:dawn(),seed});
    const f=g.school.fish.find(f=>f.sp.bottom);
    g.secondary();g.secondary();
    g.aimAt(f.pos.x+.7,f.pos.z);
    g.press(true);
    until(g,'bite',36,.05);
    if(g.state.fishId!==f.id){trout++;continue;}
    assert.equal(g.state.level,'Native');
    g.press();
    until(g,'landed',12,.05);
    assert.equal(g.state.kind,'catfish');
    assert.ok(g.state.catches[0].range>3);
    g.press();
    until(g,'aim');
    assert.ok(f.state!=='held');
    cat++;
  }
  assert.ok(cat>0 && cat<trout,cat+' catfish and '+trout+' trout');
});

test('changing rod angle and bearing during the draw alters a full flight and the visible prediction',()=>{
  function throwLine(x,z){
    const g=new Angling({world,bank,angler:conditions('Toreadora',0,{hour:12}),seed:88});
    g.press();
    for(let i=0;i<67;i++)g.advance(1/30);
    for(let i=0;i<17;i++){
      g.adjustCast(x,z,1/30);
      g.advance(1/30);
    }
    const aim=g.state.cast;
    assert.equal(aim.progress,1);
    const apex=Math.max(...g.shot.path.map(p=>p.y));
    g.release();
    until(g,'wait',5,.05);
    assert.ok(Math.hypot(g.gear.float.x-aim.x,g.gear.float.z-aim.z)<.05);
    return {...aim,apex};
  }
  const low=throwLine(0,1),high=throwLine(0,-1),side=throwLine(-1,0);
  assert.ok(high.apex>low.apex+3);
  assert.ok(high.flight>low.flight+.45);
  assert.ok(high.loft>low.loft+12);
  assert.ok(side.x<-6);
  assert.ok(low.range>=16);
});

test('a distant fish keeps changing direction and gives line back when turned',()=>{
  const g=new Angling({world,bank,angler:dawn(),seed:7}),s=g.state;
  g.secondary();
  g.press();
  for(let i=0;i<24;i++)g.advance(.1);
  g.release();
  until(g,'bite',68,.05);
  assert.ok(s.distance>35);
  g.press();
  let longest=0,steady=0,eased=0;
  for(let i=0;i<800 && s.phase==='fight';i++){
    if(s.ease){g.release();eased++;}
    else g.press();
    g.steer(s.warning==='reeds'?-1:s.counter);
    g.advance(.05);
    steady=(s.ease || s.counter)?0:steady+.05;
    longest=Math.max(longest,steady);
  }
  assert.equal(s.phase,'landed');
  assert.ok(s.turns>=2 && eased>0);
  assert.ok(longest<8,'too long waiting on the reel: '+longest.toFixed(2)+' seconds');
});

test('the line settles after a long cast without a high loop or a folded segment',()=>{
  const g=new Angling({world,bank,angler:dawn(),seed:19});
  g.press();
  for(let i=0;i<23;i++)g.advance(.1);
  g.release();until(g,'wait',5);
  for(let i=0;i<30;i++)g.advance(1/30);
  const line=g.gear.rope;
  assert.ok(Math.max(...line.y)<g.gear.tip.y+.28,'loop above the rod');
  for(let i=2;i<line.n;i++){
    assert.ok(line.z[i]<line.z[i-1],'line doubles back');
    const bend=Math.abs(line.y[i]-2*line.y[i-1]+line.y[i-2]);
    assert.ok(bend<.24,'kink at '+i+': '+bend);
  }
});

test('an easy fish gives time to ease off, then a turn winds line at a faster rate',()=>{
  const g=new Angling({world,bank,angler:dawn(),seed:9}),s=g.state;
  g.press(true);until(g,'bite',40,.05);
  assert.equal(s.level,'Easy');
  g.press();
  for(let i=0;i<90 && !s.ease;i++)g.advance(1/30);
  assert.equal(s.ease,true);
  assert.equal(s.phase,'fight');
  for(let i=0;i<43;i++)g.advance(1/30);
  assert.equal(s.phase,'fight','a gentle introduction to tension');
  let progress=false,quick=false,won=0;
  for(let i=0;i<540 && s.phase==='fight';i++){
    g.steer(s.counter);
    if(s.ease)g.release();else g.press();
    g.advance(1/30);
    if(s.pressure>0)progress=true;
    won=Math.max(won,s.gain);
    if(s.turns && s.recovery>0 && s.reelRate>1)quick=true;
  }
  assert.ok(progress && quick);
  assert.ok(won>.6,'steering should buy a measurable stretch of line');
  assert.equal(s.phase,'landed');
});

test('the first trophy run gives a full second to respond to the warning, but a locked reel still snaps',()=>{
  const g=new Angling({world,bank,angler:dawn(),seed:24}),s=g.state;
  g.aimAt(0,-18);
  g.press();g.release();
  until(g,'bite',35);
  assert.equal(s.level,'Trophy');
  for(let i=0;i<31;i++)g.advance(1/30);
  g.press();
  for(let i=0;i<32 && !s.ease;i++)g.advance(1/30);
  assert.ok(s.ease);
  for(let i=0;i<32;i++)g.advance(1/30);
  assert.equal(s.phase,'fight','leave time to change from strike to release');
  until(g,'miss',10);
  assert.equal(s.reason,'snap');
});

test('line strain increases gradually across small changes in trigger pressure',()=>{
  function strain(power){
    const g=new Angling({world,bank,angler:dawn(),seed:24});
    g.press(true);until(g,'bite',35);
    for(let i=0;i<31;i++)g.advance(1/30);
    g.press();g.reelPower(power);
    for(let i=0;i<43;i++)g.advance(1/30);
    assert.equal(g.state.phase,'fight');
    assert.ok(g.state.paid>0);
    return g.gear.strain;
  }
  const a=strain(.56),b=strain(.57);
  assert.ok(a>0 && b>a && b-a<.04,'strain varies smoothly with pressure');
  assert.ok(strain(.35)<a && strain(.72)>b);
});

test('feathering the reel trades speed for less load and releasing stops winding immediately',()=>{
  function wind(power){
    const g=new Angling({world,bank,angler:dawn(),seed:9}),s=g.state;
    g.press(true);until(g,'bite',40,.05);
    g.press();g.reelPower(power);
    for(let i=0;i<8;i++)g.advance(1/30);
    const tension=s.tension,drive=s.drive,turns=g.gear.turns;
    assert.ok(s.pull>0 && s.wound>0 && s.paid>=0);
    assert.ok(drive>0 && drive<=power);
    g.release();g.advance(1/30);
    assert.equal(s.drive,0);
    assert.ok(s.reelRate<=0);
    g.press();g.advance(.1);
    assert.ok(s.drive>.5,'a digital press starts with a fresh grip');
    g.pause(true);
    assert.equal(s.drive,0);
    return {tension,turns};
  }
  const gentle=wind(.35), hard=wind(1);
  assert.ok(gentle.tension<hard.tension-.10);
  assert.ok(gentle.turns<hard.turns);
});

test('a strong headwind shows a reachable landing instead of awarding an impossible soft cast',()=>{
  const g=new Angling({world,bank,angler:conditions('Toreadora',0,{hour:14,wind:{x:0,z:1,speed:12}}),seed:14});
  g.aimAt(0,-39);
  g.advance(.1);
  assert.ok(g.state.limit && g.state.limit.range<32);
  const range=g.state.limit.range;
  g.press();
  for(let i=0;i<12;i++)g.advance(.1);
  const cast=g.state.cast;
  assert.equal(cast.quality,'limited');
  g.release();
  until(g,'wait',5);
  assert.ok(Math.abs(g.state.distance-cast.range)<.05);
  assert.ok(Math.abs(g.state.distance-range)<2);
  g.secondary();until(g,'aim');
  g.secondary();g.advance(.1);
  assert.ok(!g.state.limit || g.state.limit.range>range+4);
});

test('moving to a fresh bank keeps the feeding window of the same lake',()=>{
  const a=conditions('Toreadora',0,{hour:12,lakeTime:40});
  const b=conditions('Toreadora',1.1,{hour:12,lakeTime:40});
  const g=new Angling({world,bank,angler:a,seed:19});
  const h=new Angling({world,bank,angler:b,seed:1});
  g.school.time=24;
  g.advance(.05);
  h.advance(.05);
  assert.equal(h.state.activity,'quiet');
  assert.equal(h.state.activity,g.state.activity);
  h.secondary();
  h.advance(.05);
  assert.equal(h.state.activity,'quiet');
  h.weather({hour:12,lakeTime:54});h.advance(.05);
  assert.equal(h.state.activity,'steady');
});

test('an approaching fish taps the float once before the full strike',()=>{
  const g=new Angling({world,bank,angler:dawn(),seed:4}),s=g.state;
  g.press(true);
  until(g,'wait',4,.05);
  for(let i=0;i<700 && s.phase==='wait' && !s.nibble;i++)g.advance(.05);
  assert.equal(s.phase,'wait','the float should twitch before a take');
  const follower=g.school.fish[s.follower];
  assert.ok(s.nibble>0 && follower?.state==='inspect');
  assert.ok(follower.pos.distanceTo(g.gear.float)<1.25);
  assert.equal(s.fishId,-1);
  until(g,'bite',4,.05);
  assert.equal(s.nibble,0);
  assert.equal(s.fishId,follower.id);
  assert.equal(g.events.filter(e=>e.kind==='nibble').length,1);
  assert.ok(s.window>1.5);
});

test('a long spinner still gets a feeding pass within half a minute in good water',()=>{
  // Distant followers need to travel the whole way. Leave time for
  // two feeding passes and a final inspection, without twitching.
  const g=new Angling({world,bank,angler:conditions('Toreadora',0,{hour:6.4}),seed:1});
  g.secondary();
  g.press();
  for(let i=0;i<22;i++)g.advance(.1);
  g.release();
  until(g,'wait',5,.05);
  const s=g.state;
  assert.ok(s.distance>40);
  until(g,'bite',30,.05);
  assert.ok(s.checks>=2 && s.distance>40);
  assert.equal(s.activity,'feeding');
});

test('opening the rod samples only the water needed for the school and cast',()=>{
  let samples=0;
  const site={...world,sampleWaterLevel:(x,z)=>{samples++;return world.sampleWaterLevel(x,z);}};
  const g=new Angling({world:site,bank,angler:dawn(),seed:9});
  assert.ok(-g.aim.z>17);
  assert.ok(samples<6000,'sampled '+samples+' locations on entry');
  const opening=samples;
  g.aimAt(1.2,-33);
  assert.ok(g.pool.openLine(g.aim.x,g.aim.z));
  const depth=g.pool.depthAt(g.aim.x,g.aim.z,g.pool.depths);
  assert.ok(depth>0);
  assert.ok(samples-opening<500,'explored the entire lake to place a mark');
  const first=samples;
  for(let i=0;i<10;i++)g.aimAt(1.2,-33);
  assert.equal(samples,first,'same shore and bed should be reused');
});

test('a stand between grid rows keeps a clear path from the shelf to open water',()=>{
  const shore={...bank,mid:7.45,spread:7.45*.36};
  const g=new Angling({world,bank:shore,angler:dawn(),seed:3});
  assert.ok(-g.aim.z>17);
  assert.ok(g.pool.openLine(0,-35));
  g.press();
  for(let i=0;i<20;i++)g.advance(.1);
  assert.equal(g.state.cast.blocked,false);
  g.release();
  until(g,'wait',4,.05);
  assert.ok(g.state.distance>30);
});

test('a crosswind can carry a fly beyond the aiming arc without hitting a false bank',()=>{
  const open={...world,sampleWaterLevel:()=>917};
  const windy=conditions('Luspa',0,{hour:9,wind:{x:.8,z:.6,speed:10}});
  const g=new Angling({world:open,bank,angler:windy,seed:2});
  g.press();
  for(let i=0;i<24;i++){
    g.adjustCast(1,-1,.1);
    g.advance(.1);
  }
  const {x,z,blocked}=g.state.cast;
  assert.ok(x>-.9*z && z<-10);
  assert.equal(blocked,false,'the wind carried the fly past the edge of the aim control');
  g.release();
  until(g,'wait',5,.05);
  assert.ok(Math.hypot(x-g.gear.float.x,z-g.gear.float.z)<.05);
});

test('a line under load straightens at the strike and follows a change of rod side',()=>{
  const {gear}=visit(1),r=gear.rope;
  gear.tip.set(.9,2,-2.6);
  gear.float.set(0,0,-18);
  r.reset(.9,2,-2.6,0,.02,-18);
  r.rest=16;
  for(let i=0;i<90;i++)gear.line();
  gear.hook();
  gear.tension=1;
  for(let k=0;k<24;k++){
    gear.tip.x=.9-k*.08;
    gear.line();
    if(k<8)continue;
    // A loaded line should converge within a few frames even though
    // slack waves take longer to travel down a long floating line.
    for(let j=1;j<r.n-1;j++){
      const t=j/(r.n-1);
      const error=Math.hypot(r.x[j]-gear.tip.x*(1-t),r.y[j]-2*(1-t)-.02*t,r.z[j]+2.6*(1-t)+18*t);
      assert.ok(error<.12,'line still bows '+error.toFixed(2)+' m during a run');
    }
  }
});

test('a fixed reduced-motion view shows the full spinner arc and near water above the controls',()=>{
  const g=new Angling({world,bank,angler:conditions('Toreadora',0,{hour:10}),seed:4,reduced:true});
  g.secondary();
  g.press();
  for(let i=0;i<22;i++)g.advance(.1);
  assert.ok(g.state.cast.range>40);
  for(const [width,height,margin] of [[568,320,110],[390,844,204],[1100,740,135]]){
    const {pitch,wide}=rodFraming(g.pool,width,height,width/height,true);
    const project=p=>height*.5*(1-Math.tan(pitch+Math.atan2(p.y-g.pool.height,-p.z))/Math.tan(wide*Math.PI/360));
    const apex=Math.min(...g.shot.path.map(project));
    assert.ok(apex>6,'flight clipped at '+width+' px, apex '+apex.toFixed(1));
    assert.ok(project({y:0,z:-g.pool.near-1})<=height-margin+.01);
    assert.ok(project(g.shot.path.at(-1))>102,'leave room over the float for the strike cue');
  }
});

test('raising the rod by hand keeps a high cast visible in reduced motion',()=>{
  const g=new Angling({world,bank,angler:conditions('Toreadora',0,{hour:10}),seed:8,reduced:true});
  g.secondary();
  g.press();
  const frame=()=>rodFraming(g.pool,568,320,568/320,true,g.state.cast);
  const origin=frame();
  for(let i=0;i<21;i++)g.advance(.1);
  assert.deepEqual(frame(),origin,'loading alone should not move the camera');
  g.adjustCast(0,-1,.7);
  g.advance(.05);
  const {wide,pitch}=frame();
  assert.equal(wide,origin.wide);
  const ys=g.shot.path.map(p=>160*(1-Math.tan(pitch+Math.atan2(p.y-g.pool.height,-p.z))/Math.tan(wide*Math.PI/360)));
  assert.ok(Math.min(...ys)>6,'raised arc should stay below the top edge');
  assert.ok(ys.at(-1)<210,'keep the landing mark above the controls');
});

test('line guidance gives a hard run priority but keeps the way out of cover visible',()=>{
  const s={phase:'fight',distance:22,held:true,ease:true,pressure:.37,counter:1,warning:'reeds'};
  const red=lineCue(s,'RT',false);
  assert.equal(red.side,-1);
  assert.equal(red.urgent,true);
  assert.match(red.label,/Release RT/);
  assert.match(lineCue(s,'',true).label,/Tap Stop/);
  s.held=false;
  assert.match(lineCue(s,'Space',false).label,/left/i);
  s.warning='';s.counter=0;s.ease=false;s.recovery=1.1;
  assert.equal(lineCue(s,'R2',false).tone,'turn');
  assert.match(lineCue(s,'R2',false).label,/R2/);
  s.held=true;s.gain=.21;s.recovery=1.41;
  assert.equal(lineCue(s,'R2',false).label,'Fish turned');
  s.gain=1.74;s.recovery=1.1;
  assert.equal(lineCue(s,'R2',false).label,'Gained 1.7 m');
  s.held=false;s.recovery=0;s.counter=1;s.tension=.09;
  const slack=lineCue(s,'Space',false);
  assert.equal(slack.side,1);
  assert.match(slack.label,/Reel/,'a rod without load needs line before it can turn a fish');
  s.phase='bite';s.time=.5;s.window=2;
  assert.equal(lineCue(s,'ZR',true).remaining,.75);
  assert.match(lineCue(s,'ZR',true).label,/ZR/);
  const above=cuePosition(1120,700,560,240,140,54);
  assert.ok(above.x+70<560,'a vertical rod and line should not cross the readout');
  // A far fish passing through the centre of a wide phone must not
  // throw the instrument across the screen or hide the strike.
  let previous;
  for(let i=0;i<=90;i++){
    const p=cuePosition(568,320,239+i,84+i,140,50);
    assert.ok(Math.abs(p.x-(239+i))>=80 || 84+i-p.y>=35);
    if(previous)assert.ok(Math.hypot(p.x-previous.x,p.y-previous.y)<5);
    previous=p;
  }
  for(const [w,h] of [[390,844],[568,320],[1190,760],[667,375]]){
    for(const x of [5,w/2,w-5])for(const y of [h*.3,h*.48,h*.7]){
      const p=cuePosition(w,h,x,y,140,50);
      assert.ok(p.x-70>0 && p.x+70<w);
      assert.ok(p.y-25>48 && p.y+25<h-74);
      assert.ok(Math.abs(p.x-x)>=80 || Math.abs(p.y-y)>=35);
    }
  }
});

// Walk the connected mesh beyond the last joint. A single group per
// fingertip lets the test see actual gaps, even after smoothing.
function pads(geo){
  const {detail,position}=geo.attributes;
  const neighbors=new Map();
  for(let i=0;i<detail.count;i++)
    if(detail.getW(i)===1 && detail.getY(i)>=2)neighbors.set(i,[]);
  const index=geo.index.array;
  for(let i=0;i<index.length;i+=3){
    for(let k=0;k<3;k++){
      const a=index[i+k],b=index[i+(k+1)%3];
      if(neighbors.has(a)&&neighbors.has(b)){
        neighbors.get(a).push(b);neighbors.get(b).push(a);
      }
    }
  }
  const result=[];
  while(neighbors.size){
    const ids=new Set([neighbors.keys().next().value]);
    const points=[];
    for(const i of ids){
      for(const j of neighbors.get(i))ids.add(j);
      neighbors.delete(i);
      points.push(new Vector3().fromBufferAttribute(position,i));
    }
    result.push(points);
  }
  return result;
}
function atFlank(length,bottom,{x,y,z}){
  const sections=bodySections(bottom),s=x/length+.39;
  let j=1;
  while(j<sections.length-1 && sections[j][0]<s)j++;
  const [a,w1,h1]=sections[j-1],[b,w2,h2]=sections[j];
  const t=Math.max(0,Math.min(1,(s-a)/(b-a)));
  const w=length*(w1+t*(w2-w1)),h=length*(h1+t*(h2-h1));
  const dy=y+x*(.022+.123*x/length);
  return (Math.hypot((.993*z-.12*dy)/w,(.993*dy+.12*z)/h)-1)*w;
}

test('the rod hand wraps all five pads around the cork',()=>{
  const grip=makeRodGrip(),tips=pads(grip.geometry);
  assert.equal(tips.length,5);
  for(const points of tips){
    const radius=Math.min(...points.map(p=>Math.hypot(p.x,p.z)));
    assert.ok(radius>.009 && radius<.014,'each pad rests on the 12 mm cork');
    assert.ok(points.every(p=>p.y>.07 && p.y<.25));
  }
  grip.geometry.dispose();
  grip.material.dispose();
});

test('the rod hand closes under load, relaxes on slack and holds still in reduced motion',()=>{
  const game=new Angling({world,bank:{...bank,heading:0},angler:dawn(),seed:9});
  const stage=sceneAtBank({scene:new Scene(),game,software:false});
  const hand=game.rod.root.getObjectByName('Rod grip');
  const opening=()=>{
    stage.update(1.6);
    return hand.morphTargetInfluences[0];
  };
  const resting=opening();
  assert.ok(resting>0);
  game.press();
  game.advance(.12);
  const partway=opening();
  assert.ok(partway>0 && partway<resting);
  for(let i=0;i<4;i++)game.advance(.1);
  assert.equal(opening(),0);
  game.release(true);
  assert.equal(opening(),resting);
  game.press(true);
  until(game,'bite',40,.05);
  game.press();
  game.reelPower(.45);
  game.advance(.1);
  const winding=opening();
  assert.ok(winding>0 && winding<resting);
  game.release();
  game.advance(1/30);
  assert.equal(opening(),resting);
  game.reduced=true;
  assert.equal(opening(),0);
  stage.dispose();
});

test('the offline grip cradles the curved flank at each pad and stays still in reduced motion',()=>{
  const cradle=makeCradle();
  for(const [kind,length] of [['catfish',14],['catfish',19],['rainbow',24],['rainbow',27],['rainbow',34],['brown',35],['rainbow',42],['brown',65]]){
    const s={kind,length,phase:'landed',lift:1,time:.45};
    const plan=gripPlan(length/100,kind==='catfish');
    assert.deepEqual(plan.map(p=>p.side),kind==='catfish'?[-1]:length<35?[1]:[-1,1]);
    for(const {palm,fingers} of plan){
      assert.ok(palm.y<0 && palm.width>0);
      assert.equal(fingers.length,4);
      assert.ok(fingers.every(p=>p.tip>p.y && p.radius>0));
    }
    const group=cradle.update(s,1.8,1.6,true);
    assert.equal(group.children.length,plan.length);
    const first=group.position.clone();
    for(const m of group.children){
      assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite));
      assert.ok(m.geometry.boundingSphere.radius<.7);
      const tips=pads(m.geometry);
      assert.equal(tips.length,5);
      for(const points of tips){
        const gap=Math.min(...points.map(p=>atFlank(length/100,kind==='catfish',p)));
        assert.ok(gap>-.003 && gap<.001,'pad against '+length+' cm '+kind+' at '+1000*gap+' mm');
      }
    }
    const cached=group.children[0].geometry;
    s.time=2;
    assert.deepEqual(cradle.update(s,1.8,1.6,true).position,first);
    assert.equal(group.children[0].geometry,cached);
    assert.ok(group.children.every(m=>m.morphTargetInfluences[0]===0));
  }
});

test('the fingers ease open on release without moving the cuffs or remaking the hands',()=>{
  const cradle=makeCradle();
  const s={kind:'rainbow',length:43,phase:'landed',lift:1,time:1};
  const group=cradle.update(s,1.8,1.6,false,.427);
  const hands=group.children.slice();
  assert.ok(hands.every(m=>m.morphTargetInfluences[0]===0));
  for(const {geometry} of hands){
    const {detail}=geometry.attributes,flex=geometry.morphAttributes.position[0];
    let reach=0;
    for(let i=0;i<flex.count;i++){
      const distance=new Vector3().fromBufferAttribute(flex,i).length();
      if(detail.getW(i)===3)assert.equal(distance,0,'fixed cuff');
      if(detail.getW(i)===2)reach=Math.max(reach,distance);
    }
    assert.ok(reach>.008 && reach<.04,'an opening grip');
  }
  s.phase='release';
  for(const lift of [.8,.6,.4]){
    s.lift=lift;
    const before=hands[0].morphTargetInfluences[0];
    cradle.update(s,1.8,.45,false,.427);
    for(const [i,hand] of hands.entries()){
      assert.equal(group.children[i],hand);
      assert.ok(hand.morphTargetInfluences[0]>before);
    }
  }
  cradle.update(s,1.8,.45,true,.427);
  assert.ok(hands.every(m=>m.morphTargetInfluences[0]===0));
  s.lift=0;
  assert.equal(cradle.update(s,1.8,.45,false,.427).visible,false);
});

function portraitFight(seed,close) {
  const g=new Angling({world,bank:{...bank,heading:0},angler:dawn(),seed}),s=g.state;
  if(close)assert.ok(g.targetTrout(g.school.fish[0]));
  const scene=new Scene(),stage=sceneAtBank({scene,game:g,software:false});
  const aspect=390/844,dt=1/30;
  const {wide,pitch}=rodFraming(g.pool,390,844,aspect,false);
  const camera=new PerspectiveCamera(wide,aspect,.075,200);
  camera.position.y=g.pool.height;
  const view=aspect*Math.tan(wide*Math.PI/360);
  g.press(true);until(g,'bite',45,dt);g.press();
  const {float,tip}=g.gear;
  function rest(){
    const yaw=Math.atan2(float.x,-float.z),limit=Math.atan(.26);
    return yaw-Math.max(-limit,Math.min(limit,yaw));
  }
  let pan=rest(),tilt=0,right=false,left=false;
  for(let i=0;i<900 && s.phase==='fight';i++){
    if(s.ease)g.release();else g.press();
    // A thumb changes direction every few frames. In open water,
    // deliberately sweep the stick both ways before following the fish.
    if(!close)g.steer(i<21?1:i<42?-1:s.counter);
    else if(i%5===0)g.steer(s.warning==='reeds'?-1:s.counter);
    g.advance(dt);
    if(s.phase!=='fight')break;
    left ||= s.steer<-.8;right ||= s.steer>.8;
    const before=pan;
    pan=followRod(pan,rest(),float,tip,view,dt);
    assert.ok(Math.abs(pan-before)<.066,'no abrupt camera jump');
    const dip=Math.max(0,Math.atan2(g.pool.height,-float.z)-Math.atan2(g.pool.height,bank.mid-1.9)-.016);
    tilt+=(dip-tilt)*(1-Math.exp(-7*dt));
    camera.rotation.set(-pitch-tilt,-pan,0,'YXZ');
    camera.updateMatrixWorld();
    stage.update(aspect,pan);
    assert.ok(Math.abs(float.clone().project(camera).x)<.95,'the fish stays in frame');
    const end=scene.children[0].worldToLocal(g.rod.getTip(new Vector3()));
    assert.ok(end.distanceTo(tip)<1e-6,'guide mismatch at frame '+i+' by '+end.distanceTo(tip));
    assert.ok(Math.abs(end.project(camera).x)<.95,'the rod tip stays in frame');
  }
  stage.dispose();
  return {left,right,turns:s.turns};
}

test('portrait framing keeps the fish in view and a fighting rod threaded through reversals',()=>{
  const {left,right}=portraitFight(2,false);
  assert.ok(left && right);
});

test('a close sight cast leaves room to pull across the screen on a phone',()=>{
  assert.ok(portraitFight(4,true).turns>0);
});

test('a portrait grip stays on screen without shifting the launch guide or splash',()=>{
  const levelBank={...bank,heading:0};
  const g=new Angling({world,bank:levelBank,angler:dawn(),seed:4});
  const scene=new Scene(),stage=sceneAtBank({scene,game:g,software:false});
  const local=obj=>scene.children[0].worldToLocal(obj.getWorldPosition(new Vector3()));
  const reel=g.rod.root.getObjectByName('Rod_Reel');
  g.press();
  for(let i=0;i<22;i++){
    g.advance(.1);
    stage.update(390/844);
    const p=local(reel);
    assert.ok(Math.abs(p.x)<-p.z*.32,'reel outside portrait frame');
    const tip=scene.children[0].worldToLocal(g.rod.getTip(new Vector3()));
    assert.ok(tip.distanceTo(g.gear.tip)<1e-6,'line must stay threaded');
  }
  const {x,z}=g.state.cast;
  stage.update(1.7);
  assert.ok(local(reel).x>.2,'restore the ordinary wide screen grip');
  g.release();
  until(g,'wait',5,.05);
  assert.ok(Math.hypot(x-g.gear.float.x,z-g.gear.float.z)<.05);
  stage.dispose();
});

test('pointing at a fish leads a real trout, keeps free aim and never replaces the school',()=>{
  const g=visit(6),s=g.state;
  const originals=g.school.fish.slice();
  for(const [id,tier,small,large] of [[0,'Easy',30,39],[2,'Sport',40,49],[1,'Trophy',50,65]]){
    assert.ok(g.targetTrout(originals[id]));
    const f=originals[s.targetId];
    assert.equal(s.level,tier);
    assert.ok(f.length*100>=small-.01 && f.length*100<=large+.01);
    assert.ok(g.pool.depthAt(g.aim.x,g.aim.z)>0);
    const gap=Math.hypot(g.aim.x-f.pos.x,g.aim.z-f.pos.z);
    assert.ok(gap>.55 && gap<1.4);
    assert.equal(g.school.fish[f.id],f);
  }
  g.aimAt(-1,-7);
  assert.equal(s.targetId,-1);
  g.advance(.15);
  assert.deepEqual(g.aim,{x:-1,z:-7});
  g.press();
  assert.equal(g.targetTrout(originals[1]),false);
  assert.equal(s.phase,'load');
  assert.deepEqual(g.aim,{x:-1,z:-7});
});

test('waiting to cast at a cruising fish keeps the chosen trout in reach without spooking it',()=>{
  for(const seed of [3,6,10,26]){
    const g=visit(seed),s=g.state;
    assert.ok(g.targetTrout(g.school.fish[1]));
    const big=s.targetId;
    assert.equal(s.level,'Trophy');
    for(let i=0;i<120;i++)g.advance(1/30);
    g.press();g.advance(.12);g.release();
    until(g,'wait');
    assert.ok(g.school.fish[big].spookedUntil<g.school.time);
    for(let i=0;i<12;i++)g.advance(1/30);
    g.press();g.release();
    until(g,'bite',8);
    assert.equal(s.fishId,big);
  }
});

test('a fish surfacing as the line unrolls gets the first chance at its own fly',()=>{
  for(const seed of [3,29,30,32]){
    const site={...bank,originX:0,originZ:0,heading:0};
    const angler=conditions('Near Toreadora',0,{hour:9,wind:{x:(seed-1)%3-1,z:0,speed:4}});
    const school=new NearbyTrout(world).settle(site,angler,{seed});
    // Schedule a real sip during this flight. Which free swimmer gets
    // the first natural rise now varies with the local population.
    school.nextRise=Infinity;
    const g=new Angling({world,bank:site,angler,school});
    assert.ok(g.targetTrout(g.school.fish[0]));
    const t=.25+((seed-1)*5)%15*.16;
    for(let i=0;i<t/.05;i++)g.advance(.05);
    const id=g.state.targetId;
    assert.equal(g.state.level,'Easy');
    g.press();
    for(let i=0;i<3;i++)g.advance(.05);
    g.release();
    school.startRise(school.fish[id]);
    until(g,'wait',2,.05);
    assert.equal(school.fish[id].state,'rise');
    for(let j=0;j<40 && g.state.follower===-1;j++)g.advance(.05);
    assert.equal(g.state.follower,id,'first follower at cast '+seed);
    until(g,'bite',6,.05);
    assert.equal(g.state.fishId,id,'selected trout at cast '+seed);
  }
});

test('a first catch leaves time to read the strike cue and returns to open water after release',()=>{
  const g=visit(8),s=g.state;
  g.press(true);
  until(g,'bite');
  for(let i=0;i<20;i++)g.advance(.1);
  assert.equal(s.phase,'bite');
  g.press();
  until(g,'landed',9);
  assert.equal(s.level,'Easy');
  assert.equal(s.angler.count,1);
  const first=s.fishId;
  g.press();
  until(g,'aim');
  assert.equal(s.level,null);
  assert.equal(s.targetId,-1);
  assert.ok(-g.aim.z>=16);
  assert.equal(s.catches[0].id,first);
});

test('letting go partway through the lift opens the fingers from the current grip',()=>{
  const g=visit(8),s=g.state,cradle=makeCradle();
  g.press(true);
  until(g,'bite');
  g.press();
  until(g,'landed',9);
  g.advance(.21);
  assert.ok(s.lift>0 && s.lift<1);
  const show=()=>cradle.update(s,1.8,1.6,false).userData.open;
  const before=show();
  g.press();
  assert.equal(s.phase,'release');
  assert.equal(show(),before);
  g.advance(.1);
  assert.ok(show()>before);
  g.advance(.13);
  assert.equal(cradle.update(s,1.8,1.6,false).visible,false);
  cradle.dispose();
});

test('a wary brown hangs back for a short pull, then takes the fly on the pause',()=>{
  for(const seed of [1,3,4,8,12]){
    const g=visit(seed),s=g.state;
    assert.ok(g.targetTrout(g.school.fish[1]));
    const big=s.targetId;
    g.press(true);
    until(g,'wait');
    for(let i=0;i<53;i++)g.advance(1/30);
    assert.equal(s.phase,'wait');
    assert.equal(s.follower,big);
    g.press();g.release();
    until(g,'bite',5);
    assert.equal(s.fishId,big);
    assert.ok(s.window>=1.5 && s.window<1.9);
  }
});

test('tap mode twitches once, pauses for a take and toggles the reel only during a fight',()=>{
  const g=visit(3),s=g.state;
  assert.ok(g.targetTrout(g.school.fish[1]));
  g.press(true);
  until(g,'wait');
  for(let i=0;i<30;i++)g.advance(1/30);
  assert.equal(s.follower,s.targetId);
  const before=g.gear.float.z;
  g.press(true);
  for(let i=0;i<10;i++)g.advance(1/30);
  assert.ok(g.gear.float.z>before+.06);
  assert.equal(s.held,false);
  until(g,'bite',6);
  assert.equal(s.fishId,s.targetId);
  g.press(true);
  assert.equal(s.phase,'fight');
  assert.equal(s.held,true);
  g.press(true);
  assert.equal(s.held,false);
});

test('one continuous school follows the lure, pause freezes a bite, a miss leaves the fish in the lake',()=>{
  const g=visit(),s=g.state;
  g.press();g.pause(true);g.release();g.pause(false);
  assert.equal(s.casts,0);
  g.press(true);
  until(g,'wait');
  g.advance(.1);
  assert.equal(s.follower,0);
  until(g,'bite');
  const f=g.school.fish[s.fishId];
  assert.equal(f.state,'bite');
  assert.ok(g.school.mouthNow(f).distanceTo(g.gear.float)<.3);
  g.pause(true);
  const t=g.school.time,p=f.pos.clone();
  for(let i=0;i<80;i++)g.advance(.1);
  assert.equal(g.school.time,t);
  assert.deepEqual(f.pos,p);
  g.pause(false);
  until(g,'wait');
  assert.match(s.feedback,/Missed/);
  assert.equal(f.state,'flee');
  g.secondary();until(g,'aim');
  assert.equal(s.phase,'aim');
  assert.equal(g.school.fish[0],f);
  assert.ok(f.spookedUntil>g.school.time);
  assert.equal(s.angler.count,0);
});

test('splashing onto a trout spooks it, a pull moves the lure, and retrieving is immediate',()=>{
  const g=visit(11),s=g.state;
  const f=g.school.fish[0];
  g.aimAt(f.pos.x,f.pos.z);
  g.press(true);
  until(g,'wait',2,step);
  assert.equal(f.state,'flee');
  assert.ok(!s.precise);
  assert.match(s.feedback,/bolted/);
  const z=g.gear.float.z;
  g.press();g.release();g.advance(.15);
  assert.ok(g.gear.float.z>z+.07);
  g.secondary();
  assert.equal(g.school.lure,null);
  until(g,'aim',.5);
  assert.equal(s.casts,1);
  assert.equal(s.catches.length,0);
});

function spinner({steer=true,hold=false,site=world,seed=1}={}){
  const g=visit(seed,site),s=g.state;
  g.secondary();
  g.aimAt(1.05,-6.12);
  g.press(true);
  until(g,'wait');
  for(let i=0;i<11;i++)g.advance(1/30);
  g.press();g.release();
  until(g,'bite');
  g.press();
  const id=s.fishId;
  let warned=false,bend=0;
  for(let k=0;k<630 && s.phase==='fight';k++){
    if(!hold && s.ease)g.release();else g.press();
    if(steer)g.steer(s.warning==='reeds'?-1:s.counter);
    warned ||= s.warning==='reeds';
    g.advance(1/30);
    bend=Math.max(bend,g.gear.bend);
  }
  return {s,id,warned,bend};
}

test('steering against a brown at cover changes the outcome of the same presentation',()=>{
  const straight=spinner({steer:false});
  assert.equal(straight.s.reason,'reeds');
  assert.ok(straight.warned);
  const turned=spinner();
  assert.equal(turned.id,straight.id);
  assert.equal(turned.s.kind,'brown');
  assert.ok(turned.s.turns>0 && turned.bend>.3);
  assert.equal(turned.s.phase,'landed');
});

test('trophy trout fight their way off the bank before they can be landed',()=>{
  const g=visit(1),s=g.state;
  assert.ok(g.targetTrout(g.school.fish[1]));
  g.press(true);
  until(g,'wait');
  g.advance(.15);g.advance(.15);
  g.press();g.release();
  until(g,'bite');
  assert.equal(s.level,'Trophy');
  g.press();
  let runs=0,last='',letGo=false,seconds=0,atDash,largestPayout=0;
  const start=g.gear.rope.rest;
  while(s.phase==='fight' && seconds<24){
    if(s.run==='run' && last!==s.run)runs++;
    last=s.run;
    if(s.ease){g.release();letGo=true;}else g.press();
    g.steer(s.warning==='reeds'?-1:s.counter);
    const before=g.gear.rope.rest;
    g.advance(1/30);
    if(g.finalRun && atDash==null)atDash=s.paid;
    largestPayout=Math.max(largestPayout,g.gear.rope.rest-before);
    seconds+=1/30;
  }
  assert.equal(s.phase,'landed');
  assert.ok(s.length>=50 && s.length<=65);
  assert.ok(runs>=2 && s.turns>0);
  assert.ok(letGo && seconds>6,'a heavy fish needs more than one pull on the reel');
  assert.ok(s.stamina<.4,'a fresh trophy trout can still take line');
  assert.ok(s.paid-atDash>.25,'the last run should turn the drag and the reel');
  assert.ok(largestPayout<.16,'no teleporting the spool');
  assert.ok(Math.abs(start+s.paid-s.wound-g.gear.rope.rest)<.001,'the line counter must track the spool');
});

test('freezing the reel on or off can lose fish even on a clear lake',()=>{
  const open={...world,lakes:[{...lake,outline:[[-25,-28],[25,-28],[25,90],[-25,90]]}]};
  const forced=spinner({steer:false,hold:true,site:open});
  assert.equal(forced.s.reason,'snap');
  const g=visit(5,open);
  g.press(true);until(g,'bite');
  g.press();g.release();
  until(g,'miss',20);
  assert.equal(g.state.reason,'slack');
});

function watching(seed,afloat=false,reduced=false){
  const observer={mode:'walk',x:0,z:afloat?-35:0,heading:0,level:917,y:918.85};
  const wakes=[];
  const local={...world,sampleWater:()=>false,disturbances:{add:(...args)=>wakes.push(args)}};
  const site=fishingBank(local,observer,afloat);
  const life=new NearbyTrout(local,reduced);
  const school=life.settle(site,dawn(),{seed});
  return {life,school,site,observer,wakes};
}

test('a quiet observer sees swimming and real surface sips from the bank and in deep water',()=>{
  for(const boat of [false,true]){
    const {life,school,site,observer,wakes}=watching(23,boat,true);
    const start=school.fish.map(f=>f.pos.clone());
    if(boat)assert.ok(school.habitat.depthAt(0,-8,school.habitat.depths)>2);
    for(let i=0;i<30*65;i++){
      const last=wakes.length;
      life.watch(1/30,observer);
      if(wakes.length===last)continue;
      const {ring}=life;
      assert.equal(ring.kind,'rise','reduced motion suppresses jumps');
      const f=school.fish.find(o=>o.tag===ring.tag);
      assert.ok(school.mouthNow(f).y>-.06,'a rise must come from a trout at the surface');
      const p=site.point(-f.pos.z,f.pos.x);
      assert.ok(Math.hypot(ring.x-p.x,ring.z-p.z)<.34);
      assert.deepEqual(wakes.at(-1),[ring.x,ring.z,site.level,ring.power]);
      assert.equal(f.roseAt,ring.at);
      assert.equal(school.lure,null);
    }
    assert.ok(wakes.length>=3 && wakes.length<=11);
    assert.ok(school.fish.some((f,i)=>f.pos.distanceTo(start[i])>1));
    const time=school.time;
    life.watch(0,observer);
    assert.equal(school.time,time);
  }
});

test('a turn and a short paddle preserve position, heading, fright, and a leap in progress',()=>{
  const {life,school,site,observer}=watching(4,true);
  life.watch(.4,observer);
  const f=school.fish[2],p=site.point(-f.pos.z,f.pos.x),heading=f.yaw-site.heading;
  life.splash(p.x,p.z,.4);
  assert.equal(f.state,'startle');
  const jumping=school.fish[0];
  school.startJump(jumping,2.7);
  const direction=jumping.tgt.length();
  observer.x+=.32;observer.z-=.64;observer.heading=.18;
  assert.equal(life.needsBank(observer),false);
  assert.deepEqual(site.point(-f.pos.z,f.pos.x),p,'the bank must not follow the boat');
  const other=fishingBank(world,observer,true);
  const next=life.settle(other,dawn(),{seed:14});
  const now=other.point(-f.pos.z,f.pos.x);
  assert.equal(next.fish[f.id],f);
  assert.equal(f.state,'startle');
  assert.ok(Math.hypot(now.x-p.x,now.z-p.z)<1e-6);
  assert.ok(Math.abs(Math.sin(f.yaw-other.heading-heading))<1e-6);
  assert.ok(Math.abs(jumping.tgt.length()-direction)<1e-6);
  assert.equal(next.time,school.time);
  observer.z-=30;
  assert.ok(life.needsBank(observer));
  const distant=life.settle(fishingBank(world,observer,true),dawn(),{seed:22});
  assert.ok(distant.fish.every(o=>!next.fish.includes(o)));
  assert.equal(life.ring,null);
});

test('a rise near the side of the pool can be led until a splash scatters the fish',()=>{
  const {life,school,site}=watching(12);
  const f=school.fish[4];
  f.pos.set(4.09,-.11,-8.61);
  f.yaw=.86;
  f.roseAt=school.time;
  const p=leadRise(school);
  assert.equal(p.id,f.id);
  assert.ok(school.habitat.clear(p.x,p.z,.26));
  assert.ok(Math.hypot(p.x-f.pos.x,p.z-f.pos.z)>.56);
  assert.ok(Math.abs(p.x)>-p.z*.44);
  const impact=site.point(-f.pos.z,f.pos.x+.15);
  life.splash(impact.x,impact.z,.4);
  assert.equal(f.state,'startle');
  assert.equal(leadRise(school),null);
  // The nearest cast is a few centimetres beyond a fish facing shore.
  // A sideways presentation is still safe and keeps the fly in water.
  const close=school.fish[0];
  close.pos.set(-1.49,-.09,-school.habitat.near-.96+.00001);
  close.roseAt=school.time;
  close.yaw=0;
  const side=leadRise(school);
  assert.equal(side.id,close.id);
  assert.ok(Math.abs(side.x-close.pos.x)>.56);
  assert.ok(school.habitat.clear(side.x,side.z,.26));
});

test('a timely cast leads the rising trout and putting away the rod leaves it free',()=>{
  for(const [seed,leave] of [[1,'bite'],[5,'hooked'],[9,'held']]){
    const {life,school,observer,site}=watching(seed);
    for(let i=0;i<210 && !life.ring;i++)life.watch(1/30,observer);
    const trout=school.fish.find(f=>f.tag===life.ring.tag);
    const goal=leadRise(school);
    assert.equal(goal.id,trout.id);
    const g=new Angling({bank:site,world,angler:dawn(),school:life.settle(site,dawn())});
    assert.equal(g.school,school);
    assert.equal(g.state.rise,trout.id);
    assert.ok(Math.hypot(g.aim.x-trout.pos.x,g.aim.z-trout.pos.z)>.5);
    g.press(true);until(g,'bite');
    assert.equal(g.state.fishId,trout.id);
    if(leave!=='bite')g.press();
    if(leave==='held')school.land(trout.id);
    assert.equal(trout.state,leave);
    life.putAway();
    life.watch(.2,observer);
    assert.ok(!['held','bite','hooked'].includes(trout.state));
    assert.equal(leadRise(school),null);
    assert.equal(school.onBite,null);
    assert.equal(school.onLoose,null);
    assert.equal(school.lure,null);
    assert.equal(school.scouting,true);
  }
});

test('the launcher contains the outing modules and the River Morning notice',async()=>{
  const files=JSON.parse(await readFile(new URL('../../../files.json',import.meta.url),'utf8'));
  const base='/experiments/flight/';
  for(const name of ['session','shoal','scene','game','habitat','trout','view','feedback','cradle','grip'])
    assert.ok(files.includes(base+'js/fishing/pool/'+name+'.js'),name);
  assert.ok(files.includes(base+'data/fishing/angler-hand.glb'));
  for(const name of ['lake-bed','lake-survey'])
    assert.ok(files.includes(base+'js/'+name+'.js'),name);
  for(const name of ['school.js','habitat.js','line.js','tackle.js','rod.js','LICENSE.txt'])
    assert.ok(files.includes(base+'vendor/river-morning/'+name),name);
});
