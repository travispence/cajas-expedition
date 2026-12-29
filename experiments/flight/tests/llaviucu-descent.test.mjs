import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Scene,PerspectiveCamera} from '../vendor/three.module.js';
import {createWorld} from '../js/world.js';
import {createWildlife} from '../js/wildlife.js';
import {createLagoonWildlife} from '../js/lagoon-wildlife.js';
import {createPilot,advancePilot} from '../js/motion.js';
import {landing} from '../js/llaviucu/heritage.js';
import {valleyWalk} from '../js/llaviucu/trails.js';
import {waterAim} from '../js/llaviucu/birds.js';
import {valleyFlora} from '../js/llaviucu/flora-list.js';
import {createValleyForest} from '../js/llaviucu/forest.js';
import {visits,viewpoint,shoreStudy} from '../js/llaviucu/site.js';
import {createDescent, valleyPose} from '../js/llaviucu-descent.js';
import {followHike, trailSegment, distance} from '../js/expedition-route.js';
import {createAtlasProgress, ATLAS_KEY, GRID} from '../js/atlas-progress.js';
import {createFreeRoamSave} from '../js/free-roam-save.js';

const json=async name=>JSON.parse(await readFile(new URL('../data/'+name+'.json',import.meta.url)));
function storage() {
  const values=new Map();
  return {getItem:key=>values.get(key)??null, setItem:(key,value)=>values.set(key,value)};
}

test('the Llaviucu valley joins the original terrain and uses the same movement controller',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)));
  const [meta,routes]=await Promise.all([json('terrain'),json('routes')]);
  const world=await createWorld(new Scene(),{
    withPlantTextures:false, withFieldSites:true, withEastValley:true, withMappedReaches:true,
    trailData:routes, terrainTextureSize:4096,
  });
  t.after(()=>world.dispose());
  const shore=world.lakes.find(l=>l.sourceId===4690);
  await t.test('extends only east and keeps all earlier lake numbers, coordinates and the river',()=>{
    assert.deepEqual([world.meta.nx,world.meta.ny,world.width,world.depth,world.centerX],[581,498,23200,19880,1600]);
    assert.deepEqual([0,250,500,580].map(i=>world.gridToWorld(i,0).x),[-10000,0,10000,13200]);
    assert.equal(world.lakes.length,325);
    assert.equal(new Set(world.lakes.map(l=>l.sourceId)).size,world.lakes.length);
    for (const [i,lake] of meta.lakes.entries()) {
      const w=world.lakes[i];
      assert.equal(w.sourceId,lake.sourceId);
      assert.equal(w.worldX,lake.x*meta.cell-10000);
      assert.equal(w.worldZ,9940-lake.y*meta.cell);
    }
    assert.equal(shore.name,'Llaviucu');
    assert.ok(world.sampleWater(shore.worldX,shore.worldZ));
    const river=world.field.rivers.find(r=>r.name==='Río Llaviucu'&&r.line.at(-1)[0]>13000);
    assert.ok(river?.line.some(([x,z])=>world.sampleWater(x,z)&&Math.abs(x-shore.worldX)<100));
    const ruta=routes.etapa.find(r=>r.number===7);
    assert.equal(ruta.clipped,false);
    assert.deepEqual(ruta.lines[0].at(-1),[10475.04,4773.37]);
  });
  await t.test('all valley visits start on walkable ground and the camera reads the old hacienda',()=>{
    const camera=new PerspectiveCamera(65,1.6);
    for(const key of Object.keys(visits)){
      const pose=viewpoint(world,key);
      assert.equal(world.sampleWater(pose.x,pose.z),false,key);
      assert.ok(!world.streams?.contains(pose.x,pose.z),key);
      assert.equal(pose.y,world.sampleHeight(pose.x,pose.z)+1.85);
      camera.position.set(pose.x,pose.y-.22,pose.z);
      camera.rotation.set(pose.pitch,-pose.heading,0,'YXZ');
      if(key==='brewery' || key==='lake'){
        assert.equal(shoreStudy(world,camera,camera.position.clone()),key==='brewery'?'hacienda':'below-llaviucu');
      }
    }
    const p=createPilot();
    Object.assign(p,viewpoint(world,'brewery'));
    world.heritage.update(p);
    assert.equal(world.heritage.group.children.filter(m=>/hacienda \d+$/.test(m.name)).length,4);
    for(let n=0;n<260 && !p.walkingBlocked;n++)advancePilot(p,{forward:1},.05,world);
    assert.equal(p.walkBarrier,'hacienda');
    advancePilot(p,{forward:-1},.05,world);
    assert.ok(!p.walkingBlocked);
  });
  await t.test('walk along the fitted pier without moving the lake, stop at the end and return to land',()=>{
    const {x,z,dx,dz,span}=landing;
    const p=Object.assign(createPilot(),{mode:'walk',x:x-dx,z:z-dz,heading:Math.atan2(dx,-dz)});
    for(let n=0;n<180 && !p.walkingBlocked;n++)advancePilot(p,{forward:1},.05,world);
    assert.equal(p.walkBarrier,'water');
    assert.ok(Math.hypot(p.x-x,p.z-z)>span-.25);
    assert.ok(Math.abs(p.y-world.sampleWaterLevel(p.x,p.z)-.68-1.85)<1e-5);
    assert.ok(createFreeRoamSave(world,{storage:storage()}).record(p));
    for(let n=0;n<145 && (p.z-z)>-1;n++){
      advancePilot(p,{forward:-1},.05,world);
      assert.ok(!p.walkingBlocked,p.walkBarrier);
    }
    assert.ok(p.z<z-.5);
  });
  await t.test('the south shore trail crosses the rounded shoreline diagonal at ground level',()=>{
    const x=11546.570197,z=4926.569774;
    const h=world.sampleBase(x,z);
    assert.ok(!world.sampleWater(x,z));
    for(const offset of [-.004,.004])assert.ok(Math.abs(world.sampleBase(x+offset,z)-h)<.003);
  });
  await t.test('each botanical lead frames its own plant on the valley terrain in both renderers',()=>{
    const camera=new PerspectiveCamera(44,1.6,.025,500);
    const subjects=valleyFlora.filter(f=>f.kind!=='log');
    assert.equal(subjects.length,30);
    for(const forest of [world.valleyForest,createValleyForest(world,false)]){
      const landscape={valleyForest:forest,sampleHeight:(x,z)=>world.sampleHeight(x,z)};
      for(const {id,llaviucu} of subjects){
        const subject='plant:'+id;
        const pose=viewpoint(landscape,llaviucu,waterAim,{subject});
        camera.position.set(pose.x,pose.y-.22,pose.z);
        camera.rotation.set(pose.pitch,-pose.heading,0,'YXZ');
        camera.updateMatrixWorld();
        forest.update(camera.position,true,world.vegetation.current,camera);
        assert.ok([...forest.photoTargets(camera)].some(p=>p.species.id===subject),subject);
      }
      if(forest!==world.valleyForest)forest.group.removeFromParent();
    }
  });
  for(const key of ['uku','san-antonio'])await t.test(key+' pauses on the mapped tread, resumes and reaches the destination',()=>{
    const p=createPilot(),guide=createDescent(world,p,routes),hints=[];
    const walk=valleyWalk(world,routes,key,hint=>hints.push(hint));
    Object.assign(p,walk.start,{walkPace:12});
    guide.start('walk',walk);
    const length=key==='uku'?2063:2700;
    const expected=key==='uku'?['flock','twigs','nectar','brewery','ducks','litter']:
      ['litter','ducks','brewery','meadow','pasture','fruit','epiphyte'];
    assert.equal(Math.round(guide.status().remaining),length);
    assert.ok(guide.follow());
    assert.equal(guide.step(.05,{strafe:.3}),false);
    for(const stop of [...expected,undefined]){
      assert.ok(guide.follow(),stop);
      for(let i=0;i<2000 && guide.following;i++){
        assert.ok(guide.step(.05,{boost:true}));
        assert.ok(!p.walkingBlocked&&!p.edge,stop+' '+p.walkBarrier+' '+p.x+', '+p.z);
      }
      const status=guide.status();
      assert.ok(status.halt && !status.active);
      assert.equal(status.stop,stop);
      assert.equal(status.complete,!stop);
      assert.ok(status.offset<.05);
      assert.ok(!world.sampleWater(p.x,p.z));
      if(stop){
        const view=viewpoint(world,stop==='pasture'?'coati':stop,waterAim,{from:p});
        assert.ok(Math.cos(p.heading-view.heading)>.9998 && Math.abs(p.pitch-view.pitch)<.02,stop);
        if(stop==='brewery' || stop==='ducks'){
          const camera=new PerspectiveCamera(65,1.6);
          camera.position.set(p.x,p.y-.22,p.z);
          camera.rotation.set(p.pitch,-p.heading,0,'YXZ');
          assert.equal(shoreStudy(world,camera,camera.position.clone()),stop==='brewery'?'hacienda':'below-llaviucu');
        }
      }
    }
    assert.equal(hints.length,expected.length+1);
    assert.equal(guide.status().remaining,0);
    assert.ok(distance(p,walk.path.end)<.05);
    assert.ok(!guide.atShore && !guide.follow());
    assert.ok(Math.abs(p.distance-length)<1);
  });
  await t.test('the walk changes habitat and reaches dry land with collision checks enabled',()=>{
    const p=createPilot(), guide=createDescent(world,p,routes);
    Object.assign(p,valleyPose('walk',world,guide.trail),{walkPace:12});
    // A reclining Polylepis rooted off the trail used to pass through
    // the walking camera around 612 m, just before entering the forest.
    assert.ok(!world.perchesNear(8010.185,3941.293,.25).some(t=>t.kind==='tree'));
    const start=p.y;
    guide.start('walk');
    assert.equal(Math.round(guide.status().remaining),4832);
    assert.ok(guide.follow());
    assert.equal(guide.step(.04,{forward:1}),false);
    assert.ok(!guide.following && guide.follow());
    const stages=new Set();
    let finalSpeed=Infinity;
    for(let i=0;i<4000&&guide.following;i++){
      assert.ok(guide.step(.04,{boost:true}));
      assert.ok(!p.edge&&!p.walkingBlocked,p.walkBarrier);
      stages.add(guide.status().stage);
      if (p.actualSpeed>0) finalSpeed=p.actualSpeed;
      if(i===820){guide.pause();assert.ok(!guide.following && guide.follow());}
    }
    assert.deepEqual([...stages],['Páramo','Forest edge','Montane forest','Wet meadow','Laguna Llaviucu']);
    assert.ok(guide.status().complete&&guide.atShore&&distance(p,guide.trail.end)<.04);
    assert.ok(finalSpeed<1,'The last step should be slower than walking pace');
    assert.ok(!world.sampleWater(p.x,p.z));
    assert.ok(Math.abs(start-p.y-535)<2);
    const store=storage();
    assert.ok(createFreeRoamSave(world,{storage:store}).record(p));
    assert.equal(createFreeRoamSave(world,{storage:store}).initialPose.x,p.x);
    // Continue beyond the guide, round the end of the lake, then rejoin the south path.
    const [south,north]=routes.osm.find(r=>r.id==='llaviucu-loop').lines;
    assert.deepEqual(south.at(-1),north[0]);
    const loop=trailSegment([...south,...north.slice(1)]);
    const cursor={index:1,direction:1};
    Object.assign(p,loop.points[0],{y:world.sampleHeight(...south[0])+1.85});
    for(let i=0;i<2500&&cursor.index<loop.points.length;i++){
      followHike(p,.04,world,loop,cursor,true);
      assert.ok(!p.walkingBlocked&&!p.edge,p.walkBarrier);
    }
    assert.ok(distance(p,loop.end)<.04);
  });
  await t.test('flight crosses the old edge, clears the valley and pauses above the lake',()=>{
    for(const [speed,boost] of [[24,false],[120,true]]){
      const p=createPilot(), guide=createDescent(world,p,routes);
      Object.assign(p,valleyPose('flight',world,guide.trail),{speed,cruising:true});
      guide.start('flight');
      let min=Infinity;
      for(let i=0;i<7500&&p.cruising;i++){
        assert.ok(guide.step(.04,{boost}));
        min=Math.min(min,p.y-world.sampleHeight(p.x,p.z));
        assert.ok(!p.edge);
      }
      assert.ok(min>40 && guide.status().complete && !p.cruising);
      assert.ok(world.sampleWater(p.x,p.z) && Math.abs(p.x-shore.worldX)<120);
      guide.start('flight');
      assert.equal(guide.step(.04,{turn:.5}),false);
      assert.equal(guide.status(),null);
    }
  });
  await t.test('the south bank overlooks swimming and landing teals on fitted water',async()=>{
    const camera=new PerspectiveCamera(65,1.6);
    const viewer=valleyPose('lake',world,createDescent(world,createPilot(),routes).trail);
    camera.position.set(viewer.x,viewer.y,viewer.z);
    camera.rotation.set(viewer.pitch,-viewer.heading,0,'YXZ');
    const flock=createLagoonWildlife(new Scene(),camera,world);
    const duck=await flock.watchFlock('Llaviucu');
    assert.ok(duck);
    const states=new Set();
    for(let i=0;i<=600;i++){
      flock.update(.05,i*.05,viewer,true);
      const seen=flock.diagnostics();
      if (!i) {
        assert.equal(seen.lake,'Llaviucu');
        assert.ok(seen.drawn>=2);
        assert.ok([...flock.photoTargets()].some(bird=>bird.place==='Llaviucu'));
      }
      for (const bird of seen.flock) {
        states.add(bird.state);
        if (bird.state!=='swim') continue;
        assert.ok(world.sampleWater(bird.x,bird.z));
        assert.ok(Math.abs(bird.y-shore.worldY)<.05);
      }
    }
    assert.ok(states.has('landing') && states.has('swim'));
    flock.update(.05,31,{x:7456,y:682,z:4008},true);
    assert.equal(flock.diagnostics().lake,null);
  });
  await t.test('the jay pair belongs to a living tree beside Ruta 7, including during a hop',t=>{
    const pilot=createPilot(),descent=createDescent(world,pilot,routes);
    Object.assign(pilot,valleyPose('jay',world,descent.trail));
    descent.start(pilot.mode);
    assert.equal(descent.status().offset,0);
    assert.ok(Math.abs(descent.status().remaining-3745)<1);
    const {x,z,limbs}=world.jayTree;
    for(const preset of ['low','medium','high']){
      world.setQuality(preset);
      assert.equal(world.jayTree.limbs,limbs);
      assert.ok(world.perchesNear(x,z,.1).some(item=>item.kind==='tree'),preset);
    }
    const tree=world.perchesNear(x,z,.1).find(item=>item.kind==='tree');
    assert.equal(tree.treeName,'montane tree');
    assert.ok(distance(pilot,tree)<6);
    const seen=[],birds=createWildlife(new Scene(),world,{condors:false,onSighting:sp=>seen.push(sp.id)});
    t.after(()=>birds.dispose());
    const camera=new PerspectiveCamera(64,1.6,.08,500);
    const update=(at,dt=.05)=>{
      camera.position.copy(at);
      birds.update(dt,0,{camera,observer:at,reducedMotion:true});
    };
    update(valleyPose('walk',world,descent.trail));
    assert.equal(birds.jays.length,0);
    update(pilot);
    const [first,other]=birds.jays;
    assert.equal(birds.jays.length,2);
    assert.equal(first.flock[1],other);
    assert.equal(birds.find('turquoise-jay',pilot),first);
    assert.equal(birds.describe(first).species.latin,'Cyanolyca turcosa');
    assert.equal(seen.filter(id=>id==='turquoise-jay').length,1);
    assert.equal([...birds.visibleBirds()].filter(t=>t.kind==='turquoise-jay').length,2);
    assert.ok(first.model.group.position.equals(limbs[0].grips[0]));
    assert.ok(other.model.group.position.equals(limbs[1].grips[1]));
    birds.pin(first);
    assert.ok(birds.trigger(first,'hop'));
    for(let i=0;i<9;i++)update(pilot);
    assert.equal(first.mode,'air');
    assert.equal(other.mode,'perch');
    assert.ok(!birds.trigger(other,'hop'));
    const apex=first.y;
    birds.setTimeScale(0);
    update(pilot);
    assert.equal(first.y,apex);
    birds.setTimeScale(1);
    const cut=[['tree',x,tree.y-tree.height,z,0,.25]];
    world.plantCuts.restore(cut);
    update(pilot);
    assert.equal(world.jayTree,null);
    assert.equal(birds.jays.length,0);
    for(const bird of [first,other]){
      assert.ok(!birds.alive(bird));
      assert.equal(bird.model.group.parent,null);
      assert.ok(!birds.targets().includes(bird));
    }
    world.plantCuts.update(92);
    update(pilot);
    assert.equal(birds.jays.length,2);
    assert.ok(!birds.alive(first));
    world.setVegetation(false);update(pilot);
    assert.equal(birds.jays.length,0);
    world.setVegetation(true);update(pilot);
    assert.equal(birds.jays.length,2);
    birds.setEnabled(false);
    assert.equal(birds.jays.length,0);
    birds.setEnabled(true);update(pilot);
    update({...pilot,x:pilot.x+140});
    assert.equal(birds.jays.length,0);
    assert.ok(descent.follow() && descent.step(.05,{}));
  });
  await t.test('the upper jay notices a walker first, unless observations are quiet',t=>{
    const camera=new PerspectiveCamera(64,1.6,.08,500);
    const {trail}=createDescent(world,createPilot(),routes);
    const birds=createWildlife(new Scene(),world,{condors:false});
    t.after(()=>birds.dispose());
    const pass=(calm=false,reducedMotion=false,flying=false)=>{
      birds.setEnabled(false);birds.setEnabled(true);birds.setCalm(calm);
      const seen=new Set();
      for(let i=0;i<65;i++){
        const {x,z}=trail.at(1076+.165*i);
        const observer={x,y:world.sampleHeight(x,z)+1.55,z};
        camera.position.copy(observer);
        birds.update(.05,0,{camera,observer,reducedMotion,flying});
        for(const [index,b] of birds.jays.entries()){
          if(b.act==='notice' && b.glance.weight>.95){
            seen.add(index);
            const yaw=b.model.group.getObjectByName('Head').rotation.y;
            assert.ok(index?yaw<-.32:yaw>.55);
          }
        }
        // Pause during the second glance, before the bird looks away.
        if(seen.size===2)break;
      }
      return [...seen];
    };
    assert.deepEqual(pass(true),[]);
    assert.deepEqual(pass(false,true),[]);
    assert.deepEqual(pass(false,false,true),[]);
    assert.deepEqual(pass(),[1,0]);
    const lower=birds.jays[0],head=lower.model.group.getObjectByName('Head');
    const rotation=head.quaternion.clone();
    assert.equal(lower.act,'notice');
    birds.setTimeScale(0);
    birds.update(.1,0,{camera,observer:camera.position});
    assert.equal(lower.act,'notice');
    assert.ok(rotation.equals(head.quaternion));
    birds.setTimeScale(1);
    birds.setCalm(true);
    for(let i=0;i<9;i++)birds.update(.1,0,{camera,observer:camera.position});
    assert.equal(lower.glance,null);
  });
  await t.test('the guan crosses Ruta 7 between two living Arrayanes downhill from the jays',t=>{
    const pilot=createPilot(),descent=createDescent(world,pilot,routes);
    const {trail}=descent;
    Object.assign(pilot,valleyPose('guan',world,trail));
    descent.start('walk');
    assert.ok(descent.status().offset<.01 && Math.abs(descent.status().remaining-2981)<1);
    const jay=trail.nearest(valleyPose('jay',world,trail));
    assert.ok(Math.abs(trail.nearest(pilot).s-jay.s-764.4)<.01);
    const site=world.guanSite;
    const [a,b]=site.forks;
    const side=({x,z})=>{
      const p=trail.nearest({x,z}),q=trail.at(p.s+.1);
      return (q.x-p.x)*(z-p.z)-(q.z-p.z)*(x-p.x);
    };
    assert.ok(side(a.rest)<0 && side(b.rest)>0);
    assert.ok(distance(a.rest,b.rest)>9 && distance(a.rest,b.rest)<10);
    for(const quality of ['low','medium','high']){
      world.setQuality(quality);
      assert.equal(world.guanSite,site);
      for(const {x,z} of site.forks)assert.ok(world.perchesNear(x,z,.1).some(t=>t.treeName==='montane tree'));
    }
    const seen=[],birds=createWildlife(new Scene(),world,{condors:false,onSighting:sp=>seen.push(sp.id)});
    t.after(()=>birds.dispose());
    const camera=new PerspectiveCamera(64,1.6,.075,500);
    const step=(observer=pilot,reducedMotion=true,flying=false)=>{
      camera.position.copy(observer);
      birds.update(.05,0,{camera,observer,reducedMotion,flying});
    };
    const id='andean-guan';
    step();
    const guan=birds.find(id,pilot);
    assert.equal(birds.describe(guan).species.latin,'Penelope montagnii');
    assert.deepEqual(birds.trailResidents,[guan]);
    assert.equal(birds.jays.length,0);
    assert.equal(birds.nearest(20,pilot,t=>t.kind===id).bird,guan);
    assert.equal(seen.filter(k=>k===id).length,1);
    birds.pin(guan);
    assert.ok(birds.trigger(guan,'glide'));
    for(let i=0;i<19;i++)step();
    assert.equal(guan.mode,'air');
    const pose=guan.model.group.position.clone();
    birds.setTimeScale(0);
    step();
    assert.ok(guan.model.group.position.equals(pose));
    birds.setTimeScale(1);
    for(const {x,z} of [b,a]){
      const tree=world.perchesNear(x,z,.1).find(t=>t.kind==='tree');
      world.plantCuts.restore([['tree',x,tree.y-tree.height,z,0,.25]]);
      step();
      assert.equal(world.guanSite,null);
      assert.equal(birds.trailResidents.length,0);
      assert.ok(!birds.alive(guan));
      assert.equal(guan.model.group.parent,null);
      world.plantCuts.update(92);step();
      assert.equal(world.guanSite,site);
      assert.equal(birds.diagnostics().guan[0].berries,3);
    }
    world.setVegetation(false);step();
    assert.equal(birds.trailResidents.length,0);
    world.setVegetation(true);step();
    assert.equal(birds.trailResidents.length,1);

    // Walk through the same trees with different observation settings.
    function pass(calm,reduced,flying){
      birds.setEnabled(false);birds.setEnabled(true);birds.setCalm(calm);
      const crossing=[];
      for(let s=1841;s<1862;s+=.165){
        const {x,z}=trail.at(s);
        step({x,y:world.sampleHeight(x,z)+1.63,z},reduced,flying);
        if(birds.trailResidents[0]?.mode==='air')crossing.push(s);
      }
      return crossing;
    }
    assert.deepEqual(pass(true,false,false),[]);
    assert.deepEqual(pass(false,true,false),[]);
    assert.deepEqual(pass(false,false,true),[]);
    const crossing=pass(false,false,false);
    assert.ok(crossing.length>25 && crossing.at(-1)<trail.nearest(a.rest).s);
    assert.equal(birds.trailResidents[0].index,1);
    step({...trail.at(2020),y:pilot.y});
    assert.equal(birds.trailResidents.length,0);
    assert.ok(descent.follow() && descent.step(.05,{}));
  });
  await t.test('old atlas discoveries and nicknames survive the extra columns and a reload',()=>{
    const store=storage();
    const old=createAtlasProgress({meta,width:20000,depth:19880,lakes:world.lakes.slice(0,meta.lakes.length)},[],store);
    // Save just the original shoreline cells of the two formerly clipped lakes.
    const oldBits=new Uint8Array(GRID*GRID/8);
    for (const id of [4108,4796]) {
      const {cell}=old.water.find(p=>p.lake.sourceId===id);
      oldBits[cell>>3]|=1<<(cell&7);
    }
    const map=btoa(String.fromCharCode(...oldBits));
    store.setItem(ATLAS_KEY,JSON.stringify({map,visited:[],prints:[],nicknames:{4108:'West bank'}}));
    const atlas=createAtlasProgress(world,[],store);
    const at=(a,id)=>a.water.find(p=>p.lake.sourceId===id);
    assert.equal(at(atlas,4108).nickname,'West bank');
    assert.ok(at(atlas,4796).charted && !at(atlas,4690).charted);
    atlas.move({mode:'walk',x:shore.worldX,z:shore.worldZ},1);
    atlas.flush();
    const saved=JSON.parse(store.getItem(ATLAS_KEY));
    assert.equal(saved.map,map);
    assert.ok(saved.east);
    const reloaded=createAtlasProgress(world,[],store);
    assert.ok(at(reloaded,4690).charted);
    assert.equal(at(reloaded,4108).nickname,'West bank');
  });
});
