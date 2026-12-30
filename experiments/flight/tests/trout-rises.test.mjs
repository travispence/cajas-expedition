import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {conditions} from '../js/wilderness/angler.js';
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
const visit=(seed=1,site=world)=>new Angling({bank,world:site,seed,angler:dawn()});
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
  until(g,'miss');
  assert.equal(s.reason,'late');
  assert.equal(f.state,'flee');
  g.press();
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

test('the launcher contains the outing modules and the River Morning notice',async()=>{
  const files=JSON.parse(await readFile(new URL('../../../files.json',import.meta.url),'utf8'));
  const base='/experiments/flight/';
  for(const name of ['session','scene','game','habitat','trout','view'])
    assert.ok(files.includes(base+'js/fishing/pool/'+name+'.js'),name);
  for(const name of ['lake-bed','lake-survey'])
    assert.ok(files.includes(base+'js/'+name+'.js'),name);
  for(const name of ['school.js','habitat.js','line.js','tackle.js','rod.js','LICENSE.txt'])
    assert.ok(files.includes(base+'vendor/river-morning/'+name),name);
});
