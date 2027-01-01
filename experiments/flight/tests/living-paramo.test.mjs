import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferAttribute,BufferGeometry,Float32BufferAttribute,PlaneGeometry,Group,Matrix4,MeshBasicMaterial,PerspectiveCamera,ShaderLib,Vector3} from '../vendor/three.module.js';
import {lakeDisturbances,gravityAt,gravityGLSL} from '../js/hydrology/surface.js';
import {matCoverAt,softwareBeds,matShelter} from '../js/illincocha/milfoil.js';
import {bedLace,bedUniforms,bedMotionGLSL,bendSprigs} from '../js/illincocha/water-motion.js';
import {marginMesh} from '../js/illincocha/waterline.js';
import {createFrogChorus,frogActivity} from '../js/frogs.js';
import {COVER} from '../js/scenery.js';
import {FLOW,weatherAt} from '../js/weather-field.js';
import {squallAt,refugeThreshold,leePocket,rideWater,shedWater,fieldPose} from '../js/avifauna/weather.js';
import {neutralPose,createBird} from '../js/birds.js';
import {grassStamp,SoftwareRenderer} from '../js/software-renderer.js';
import {closeTree,createLandscapePlants} from '../js/plant-art.js';
import {forestTree} from '../js/montane/trees.js';
import {woodPlan} from '../js/illincocha/wood.js';
import {createSoundFeed} from '../js/sound-captions.js';
import {lakeBearing,airAtEar,billContact,dripNoise} from '../js/sound.js';
import {fieldTime,windMap,airSample,crownAt,windAt,sweepSpeed,gustAt,windShelter} from '../js/landscape-weather.js';
import {bootWeight,createBrushContact} from '../js/brush-contact.js';
import {branchWeight,createBoughs,carryBird,forestFlex,landingLoad,releaseLoad} from '../js/llaviucu/bough-wind.js';
import {sponge,soak,dropPose,rimTips,createThroughfall} from '../js/llaviucu/throughfall.js';
import {createEncounters,fieldWings,rainShelter,shelterApproach,visitorFlight} from '../js/free-encounters.js';
import {paperLeaflets,paperIndex} from '../js/polylepis-shoots.js';
import {canopyTips,onLeaf,fallingBead} from '../js/canopy-rain.js';
import {makeButterflies} from '../js/butterflies.js';
import {resizeOpening,holdAim} from '../js/watch-framing.js';
import {makeSkimmer,fieldEncounters,reedFraming} from '../js/close-up/field.js';
import {courses,cue,hunter,moment,perch,returnTime,strike} from '../js/close-up/flight.mjs';
import {waterSprig,milfoil} from '../js/illincocha/shallows.js';
import {createViewBatches} from '../js/landscape-visibility.js';
import {includeHighGround} from '../js/terrain/daylight.js';
import {makeLakeMargin} from '../js/lake-margin.js';
import {createShoreReeds} from '../js/shore-reeds.js';
import {mireTurf} from '../js/hydrology/hummocks.js';
import {makeValleyPlant,floraAnchors,valleyFlora} from '../js/llaviucu/flora.js';

const near=(x,y,epsilon=1e-7)=>assert.ok(Math.abs(x-y)<epsilon,x+' differs from '+y);
function foothill(h=167){
  return {baseElevation:3000,width:5000,depth:5000,sampleHeight:()=>h,sampleWater:x=>x>2,
    sampleCoverClass:()=>COVER.shrubAndHerb,livingSky:{day:0}};
}
test('the existing frog voices trade places at dusk and in a break in the rain',()=>{
  const song=(species,air,light='living')=>frogActivity({species,x:0,z:0},light,air);
  near(song('pristimantis',null,'golden'),.65);
  near(song('gastrotheca',null,'mist'),.08);
  near(song('hyloxalus',null,'daylight'),.45);
  near(song('hyloxalus',{day:0}),0);
  near(song('hyloxalus',{day:1}),.45);
  near(song('gastrotheca',{day:0}),.85);
  near(song('gastrotheca',{day:1}),0);
  near(song('pristimantis',{day:1}),0);
  near(song('pristimantis',{day:1,rain:.19}),.68);
  near(song('pristimantis',{day:1,rain:0,wetness:1}),.71*.68);
  near(song('pristimantis',{day:0,rain:1}),0);
  near(song('pristimantis',{day:0,hail:.66}),0);
  const sky={front:'auto',hour:21,time:38,origin:{x:0,z:0}};
  near(song('pristimantis',sky),0);
  near(frogActivity({species:'pristimantis',x:6000*FLOW.x,z:6000*FLOW.z},'living',sky),1);
});
test('no mapped chorus above the banks’ elevation limits, including fixed lighting',()=>{
  const check=(h,atmosphere='living')=>{
    const chorus=createFrogChorus(foothill(h));
    chorus.update(.125,{listener:{x:0,y:h+1,z:0},atmosphere});
    return new Set(chorus.callers.map(c=>c.species));
  };
  assert.deepEqual(check(167),new Set(['pristimantis','gastrotheca','hyloxalus']));
  assert.deepEqual(check(330),new Set(['pristimantis','hyloxalus']));
  assert.deepEqual(check(630),new Set(['hyloxalus']));
  assert.deepEqual(check(983),new Set());
  assert.deepEqual(check(983,'sky'),new Set());
});
test('a two-minute chorus staggers the return from a shower, yields to footsteps and leaves no stale caller',()=>{
  const world=foothill(),chorus=createFrogChorus(world);
  const listener={x:0,y:169,z:0},away={x:200,z:200};
  const tick=(observer=away)=>chorus.update(.125,{listener,observer,atmosphere:'living'});
  world.livingSky.rain=1;
  for(let i=0;i<240;i++)assert.deepEqual(tick(),[]);
  world.livingSky.rain=0;
  assert.deepEqual(tick(),[]);
  const calls=new Map();
  for(let i=0;i<719;i++)for(const frog of tick()){
    if(!calls.has(frog))calls.set(frog,i);
    assert.ok(chorus.audible(frog));
  }
  assert.ok(calls.size>5);
  assert.ok(new Set(calls.values()).size>3);
  assert.deepEqual(new Set([...calls.keys()].map(c=>c.species)),new Set(['pristimantis','gastrotheca']));
  const target=[...calls.keys()].find(c=>c.species==='pristimantis');
  tick(target);
  assert.equal(chorus.audible(target),false);
  for(let i=0;i<90;i++)assert.ok(!tick().includes(target));
  assert.ok(Array.from({length:180},()=>tick()).flat().includes(target));
  listener.z+=500;
  tick();
  assert.equal(chorus.audible(target),false);
  listener.z=0;
  tick();
  assert.equal(chorus.audible(target),false);
  listener.y+=61;
  assert.deepEqual(tick(),[]);
  assert.equal(chorus.callers.length,0);
});

test('holding an hour still leaves a time of day and a local wind clock',()=>{
  const hour={clock:0,hour:10};
  assert.equal(fieldTime(3.75,hour),3.75);
  assert.equal(fieldTime(8.5,null),8.5);
  assert.equal(fieldTime(8.5,{...hour,replay:true,clock:5}),5);
  assert.equal(fieldTime(8.5,hour,0),0);
  assert.equal(fieldTime(8.5,hour,1.5),1.5);
  assert.equal(fieldTime(8.5,hour,1.5,true),0);
  assert.equal(hour.clock,0);
});

test('rock shoulders remember the signed gap above the hill without changing heights or contacts',()=>{
  const meta={nx:4,ny:4,cell:40},height=new Float32Array(16).fill(3800);
  const rock=new BufferGeometry();
  rock.setAttribute('position',new Float32BufferAttribute([-20,797,0, 0,800,0, 5,803,0, 20,821,0],3));
  const pose=rock.attributes.position.array.slice();
  const gap=new BufferAttribute(new Int8Array(4),1,true);
  rock.setAttribute('rockRise',gap);
  const sky=()=>({image:{data:new Uint8Array(32)}});
  const back=sky(),face=sky();
  const rises=includeHighGround(meta,height,3000,back,[rock]);
  for(const [i,d] of [-3,0,3,12].entries())near(12*gap.getX(i),d,.05);
  rock.deleteAttribute('rockRise');
  assert.deepEqual(includeHighGround(meta,height,3000,face,[rock]),rises);
  assert.deepEqual(face.image.data,back.image.data);
  assert.deepEqual(rock.attributes.position.array,pose);
  assert.ok(height.every(h=>h===3800));
});

test('decorative shingle leaves the rooted fringe clear across tile changes',()=>{
  const meta={lakes:[],cell:1,nx:101,ny:101};
  const settings={
    shoreEdges:[32,50,67,50,0],ground:()=>917,water:()=>true,
    rocks:{heightAt:(x,z,y)=>y},trail:()=>false,noise:()=>.72,
    hash:(x,z)=>.7+.2*Math.sin(23*x+75*z)
  };
  const bank=planting=>makeLakeMargin(meta,[917],null,{...settings,planting});
  const positions=(shore,x=0)=>{
    shore.update(new Vector3(x,919,0));
    const result=[],m=new Matrix4();
    for(let i=0;i<shore.gravel.count;i++){
      shore.gravel.getMatrixAt(i,m);
      result.push(m.elements.slice());
    }
    return result;
  };
  const open=bank(),stones=positions(open);
  // A shoot above the long axis of a large stone, clear of its centre.
  const pebble=stones.find(m=>Math.hypot(m[0],m[2])>.3);
  assert.ok(pebble);
  const root={x:pebble[12]+.65*pebble[0],y:917-.028,z:pebble[14]+.65*pebble[2],young:true};
  const fringe=bank({patchesNear:()=>[{}],reeds:()=>[],fringe:()=>[root]});
  const clear=positions(fringe);
  assert.ok(clear.length>stones.length*.85 && clear.length<stones.length);
  assert.ok(!clear.some(m=>m[12]===pebble[12] && m[14]===pebble[14]));
  assert.deepEqual(positions(fringe,18),clear);
  assert.deepEqual(positions(fringe,0),clear);
  const high=bank({patchesNear:()=>[{}],fringe:()=>[],reeds:()=>[{...root,y:919,young:false}]});
  assert.deepEqual(positions(high),stones);
  for(const shore of [open,fringe,high])shore.dispose();
});

test('reeds calm the downwind side of a stand and release it again after cutting or thinning',()=>{
  const margin=makeLakeMargin({lakes:[]},[],null,{ground:()=>801});
  const {uReedWindow:window,uReedShade:shade,uLakeWindow:lake}=margin.uniforms;
  lake.value.z=1;
  const eye=new Vector3(0,802,0);
  const stand=(height,x=.125,z=.125)=>{
    const pose=new Matrix4().makeScale(1,height,1).setPosition(x,801,z);
    return {count:1,instanceMatrix:{version:1,array:pose.elements}};
  };
  const tall=stand(1),short=stand(.35);
  function read(u,v=0){
    if(!window.value.z)return [0,0];
    const x=.125+u*FLOW.x-v*FLOW.z,z=.125+u*FLOW.z+v*FLOW.x;
    const i=Math.floor(128+4*(x-window.value.x)),j=Math.floor(128+4*(z-window.value.y));
    return Array.from(shade.value.image.data.subarray(2*(i+256*j),2*(i+256*j)+2));
  }
  margin.reeds(eye,tall);
  const once=shade.value.version;
  const wake=read(1.17);
  assert.ok(read(0)[0]>230 && wake[0]===0 && wake[1]>60);
  assert.deepEqual(read(-1.17),[0,0]);
  assert.deepEqual(read(1.17,1.4),[0,0]);
  margin.reeds(eye,tall);
  assert.equal(shade.value.version,once);
  eye.x=6.2;
  margin.reeds(eye,tall);
  assert.deepEqual(read(1.17),wake);
  margin.reeds(eye,tall,short);
  const overlap=read(.37)[1];
  short.count=0;
  margin.reeds(eye,tall,short);
  assert.ok(read(.37)[1]<overlap);
  tall.instanceMatrix.array[5]=.22;
  tall.instanceMatrix.version++;
  margin.reeds(eye,tall,short);
  assert.equal(read(1.17)[1],0);
  assert.ok(read(0)[0]<80);
  short.count=1;
  margin.reeds(eye,null,short);
  assert.ok(read(.43)[1]>0);
  margin.reeds(eye,null,short,0);
  assert.equal(window.value.z,0);
  margin.reeds(eye,null,short);
  assert.ok(read(.43)[1]>0);
  eye.y+=50;
  margin.reeds(eye,null,short);
  assert.equal(window.value.z,0);
  margin.dispose();
});

test('the near reflection uses the live root, bend, wave and ring uniforms without picking up a second plant',()=>{
  const parent=new Group(),quality={density:{shore:3},extra:true,share:{shore:1},budget:1,lod:1,reach:1};
  const views=createViewBatches(quality);
  const patch={x:0,y:5,z:-3};
  const layer=(depth,height)=>[{...patch,y:patch.y-depth,height,turn:.47,colour:.3,rank:1,width:.4,depth:.2}];
  const wind={value:17},pulse=lakeDisturbances(),lake={...pulse.uniforms,
    uReedShade:{value:1},uReedWindow:{value:1},uWaves:{value:1},uLakeEdge:{value:1},uLakeWindow:{value:1},
    uSky:{value:1},uSunStrength:{value:1}};
  const shore=createShoreReeds(parent,{patches:[patch],patchesNear:()=>[patch]},()=>layer(.075,.9),wind,
    undefined,undefined,{lake,views,qualityState:quality,fringe:()=>layer(.028,.31)});
  const camera=new PerspectiveCamera(50,1.4,.1,3000);
  camera.position.set(0,6,1);camera.lookAt(0,5,-3);camera.updateMatrixWorld();
  const step=quality=>{shore.update(camera.position,quality,1500);views.update(camera);};
  step('high');
  const reflections=parent.children.filter(m=>m.name.endsWith(' · reflection'));
  assert.equal(reflections.length,2);
  for(const mesh of reflections){
    const source=mesh.name.startsWith('Aquatic')?shore.youngMesh:shore.nearMesh;
    assert.equal(mesh.visible,true);
    assert.equal(mesh.count,1);
    assert.equal(mesh.geometry.attributes.position,source.geometry.attributes.position);
    const {uniforms,vertexShader}=mesh.material;
    assert.equal(uniforms.uReedTime,wind);
    for(const k of ['uWaves','uReedShade','uRings','uRingCount'])assert.equal(uniforms[k],lake[k]);
    assert.match(vertexShader,/surfaceRings\(wet\)/);
    assert.match(vertexShader,/bendForHiker\(transformed,/);
    assert.equal(mesh.material.depthWrite,false);
    mesh.raycast(null,null);
    const m=mesh.instanceMatrix.array;
    near(m[13]+uniforms.uDepth.value,5,1e-6);
    source.instanceMatrix.array[5]*=.22;source.instanceMatrix.needsUpdate=true;
    step('high');
    near(m[5],source.instanceMatrix.array[5]);
  }
  step('low');
  assert.ok(reflections.every(m=>!m.visible));
  step('high');
  assert.ok(reflections.every(m=>m.visible));
  camera.position.z=26;camera.updateMatrixWorld();
  step('high');
  assert.ok(reflections.every(m=>!m.visible));
});

test('wet shoots keep their fine edge from both sides and stay inside the checked root footprint',()=>{
  const {nearMesh,youngMesh}=createShoreReeds(new Group(),{patches:[]},()=>[],{value:1},
    undefined,undefined,{fringe:()=>[]});
  for(const [mesh,radius,budget] of [[youngMesh,.24,145],[nearMesh,.30,276]]){
    const {index,attributes:{position,normal}}=mesh.geometry;
    // A full wind lookup on every unshared triangle corner is costly
    // across a long stand. Keep hard edges between intersecting blades.
    assert.ok(position.count<=budget);
    assert.ok(index.count>position.count*2);
    const v=i=>new Vector3().fromBufferAttribute(position,i);
    for(let j=0;j<position.count;j++){
      const {x,y,z}=v(j);
      assert.ok(Math.hypot(x,z)<radius);
      assert.ok(y>=0 && y<=1.13);
    }
    for(let i=0;i<index.count;i+=3){
      const [a,b,c]=index.array.subarray(i,i+3);
      const face=v(b).sub(v(a)).cross(v(c).sub(v(a)));
      assert.ok(face.length()>1e-7);
      face.normalize();
      for(const j of [a,b,c]){
        const n=new Vector3().fromBufferAttribute(normal,j);
        near(n.length(),1,1e-5);
        assert.ok(n.dot(face)>0);
      }
    }
  }
});

test('the same gust travels across the three field sites and loses force in cover',()=>{
  for(const [x,z] of [[10085.8,4650.2],[2128,-2274],[1507,312]]) {
    let min=1,max=0;
    for(let t=0;t<40;t+=.25){
      const g=gustAt(x,z,t);
      min=Math.min(g,min);max=Math.max(g,max);
      for(const dt of [.25,1.5,4.2]){
        near(g,gustAt(x+dt*sweepSpeed*FLOW.x,z+dt*sweepSpeed*FLOW.z,t+dt));
      }
      const open=windAt(x,z,t),sheltered=windAt(x,z,t,1,.82,.42);
      for(const k of ['x','z'])near(sheltered[k],open[k]*(1-windShelter(.82))*.42);
    }
    assert.ok(max-min>.5);
  }
});

test('a lip upwind protects a lee without changing the cover map',()=>{
  const nx=17,ny=17,cell=40,h=new Float32Array(nx*ny),a=new Uint8Array(h.length*4);
  const target=nx*8+8;
  a[4*target+1]=203;
  const flat=windMap({nx,ny,cell},h,a);
  near(flat[target*2],204);
  h[target-1-nx]=45;
  const lee=windMap({nx,ny,cell},h,a);
  assert.equal(lee[2*target+1],203);
  assert.ok(lee[2*target]<.5*flat[2*target]);
  assert.ok(lee[2*(target-1-nx)]>flat[2*target]);
  assert.equal(lee[0],flat[0]);
  h.fill(0);h[target+nx+1]=45;
  near(windMap({nx,ny,cell},h,a)[target*2],204);
});

test('a heel leaves a longer impression along the bearing and lifts on a smooth curve',()=>{
  const b=createBrushContact();
  const walker={x:1.6,y:1.85,z:0,heading:0};
  b.update(walker,{x:0,y:0,z:0},.1);
  assert.ok(b.compression(0,0,.27)<b.compression(.27,0,0));
  near(b.compression(0,.8,.27),1);
  near(bootWeight(0),1);
  near(bootWeight(.12),1);
  assert.ok(bootWeight(.6)>bootWeight(.91));
  for(let i=0;i<30;i++)b.update(walker,null,.05);
  near(b.compression(0,0,.27),1);
  b.update(walker,{x:0,y:0,z:0,heading:Math.PI/2},.1);
  assert.ok(b.compression(0,0,.27)>b.compression(.27,0,0));
  b.clear();
  near(b.compression(0,0,0),1);
});

test('the exposed crown can flex without moving a root, a fruit or the frog seat',()=>{
  for(const id of ['miconia','piper','moss','uncinia','bromeliad']){
    const {geometry}=makeValleyPlant(id,155,2,false);
    const f=valleyFlora.find(p=>p.id===id);
    forestFlex(geometry,f);
    const {position,flexion}=geometry.attributes;
    let max=0;
    for(let i=0;i<position.count;i++){
      max=Math.max(max,flexion.getX(i));
      if(position.getY(i)<(id==='miconia'?4:0))near(flexion.getX(i),0);
      const berry=geometry.userData.ripe?.findIndex(({first,end})=>i>=first&&i<end);
      near(flexion.getY(i),berry>=0?4+berry:id==='moss'?2:f.kind==='epiphyte'?3:+(id==='miconia'));
    }
    assert.equal(max>0,!['piper','moss'].includes(id),id);
    geometry.dispose();
  }
  const {perches,fruit}=floraAnchors('miconia');
  for(const [i,p] of perches.entries()){
    if(fruit[i])near(branchWeight(p.distanceTo(fruit[i])),1);
    near(branchWeight(p.distanceTo(perches[(i+1)%perches.length])),0);
  }
});

test('bird, toes and berries ride one shift, which follows the launch and settles',()=>{
  const limbs=createBoughs({vegetation:{canopy:()=>.43,windExposure:()=>1.1}});
  const slot={x:40,y:3.24,z:7,bearingArm:true,rootX:38,rootZ:6};
  const bird={mode:'perch',heading:1.2,slot,act:'settle',sp:{length:.46},model:{group:new Group()}};
  const seat=new Vector3(slot.x,slot.y,slot.z);
  const {uPerches,uLoads,uOccupied}=limbs.uniforms;
  const rendered=bird.model.group.position;
  function tick(t,reduced=false){
    limbs.begin(t,reduced);
    const pose={};
    const shift=limbs.touch(bird,pose);
    limbs.finish();
    rendered.copy(seat);
    if(!reduced)carryBird(bird,shift);
    return pose;
  }
  near(landingLoad(0),0);
  assert.ok(landingLoad(.13)>1);
  near(landingLoad(1),1,.001);
  near(releaseLoad(0),1);
  assert.ok(releaseLoad(.17)<0);
  near(releaseLoad(.63),0);
  tick(1);
  assert.equal(uOccupied.value,1);
  const p=tick(1.06);
  assert.ok(p.tailPitch>0);
  bird.act='pluck';bird.actT=.87;
  const pluck=tick(2.4);
  near(pluck.bodyRoll,0);
  const at=new Vector3().copy(uPerches.value[0]),delta=new Vector3().copy(uLoads.value[0]);
  assert.ok(delta.y<-.03 && delta.length()<.1);
  near(at.distanceTo(seat),0);
  near(rendered.distanceTo(seat.clone().add(delta)),0);
  bird.mode='air';bird.slot=null;bird.path={u:0,end:'air'};
  tick(2.41);
  near(rendered.distanceTo(seat.clone().add(delta)),0);
  bird.path.u=.31;
  tick(2.58);
  near(rendered.distanceTo(seat),0);
  assert.ok(uLoads.value[0].y>0);
  tick(3.1);
  assert.equal(uOccupied.value,0);
  bird.mode='perch';bird.slot=slot;bird.path=null;
  tick(3.2);tick(3.3,true);
  assert.equal(uOccupied.value,0);
  near(rendered.distanceTo(seat),0);
});

test('rain drains first from the surface of a moss cushion, then from the deeper tissue',()=>{
  const rain={rainHere:.92,wetness:1},dry={rainHere:0,wetness:.66};
  const wet=sponge();
  for(let i=0;i<96;i++)soak(wet,rain,1/24);
  assert.ok(wet.x>.7 && wet.y>0 && wet.y<wet.x);
  for(let i=0;i<480;i++)soak(wet,dry,1/24);
  assert.ok(wet.x<.2 && wet.y>2*wet.x);
  assert.ok(dropPose(1).height>dropPose(.4).height);
  near(dropPose(1,.4).fall,.00581+.023*.4+.5*9.81*.4**2);
  const blank=sponge();
  for(let i=0;i<100;i++)soak(blank,dry,.1);
  near(blank.length(),0);
});

test('the lens reads the original paper-tree axes in all 108 tiles, across the half-tile seam',()=>{
  const atlas=paperIndex(),{width,height,data}=atlas.image;
  assert.equal(width,768);
  assert.equal(height,720);
  assert.ok(data.byteLength<2.2*1024*1024);
  let total=0,sampled=0,matched=0,split=0;
  const tiles=new Set();
  paperLeaflets((i,j,x,y,angle,span,breadth)=>{
    total++;
    if(total===1){
      near(x,104.2217678);
      near(y,174.4758329);
    }
    const matches=t=>{
      const a=x+t*Math.sin(angle)*span,b=y-t*Math.cos(angle)*span;
      if(a<5||a>195||b<5||b>195)return false;
      const pos=4*(Math.floor((j+b/200)*64)*width+Math.floor((i+a/200)*64));
      const page=j*24+i*2+Number(a>=100);
      for(let r=0;r<4;r++){
        const id=data[pos+r];
        if(!id)return false;
        const k=4*width*576+(page*256+id)*8;
        const rx=(data[k]+256*data[k+1])/128-64;
        const ry=(data[k+2]+256*data[k+3])/128-64;
        if(Math.abs(rx-x)>.004||Math.abs(ry-y)>.004||
           Math.abs(data[k+4]-(Math.sin(angle)*127+128))>.501||
           Math.abs(data[k+5]-(128-Math.cos(angle)*127))>.501)continue;
        near(data[k+6]/10,span,.051);
        near(data[k+7]/32,breadth,.016);
        return true;
      }
      return false;
    };
    const p=x+.67*Math.sin(angle)*span,q=y-.67*Math.cos(angle)*span;
    if(p<5||p>195||q<5||q>195)return;
    sampled++;
    if(matches(.67)){
      matched++;
      tiles.add(j*12+i);
      if((p-100)*(x-100)<0 && matches(.01))split++;
    }
  });
  assert.equal(total,23542);
  assert.equal(tiles.size,108);
  // The lowest leaves can be covered by at least four newer leaflets.
  assert.ok(matched/sampled>.9 && split>420);
  atlas.dispose();
});

test('canopy drops attach inside opaque sprays, share the actual corner motion and detach under gravity',()=>{
  const crown=new PlaneGeometry(.7,.5);
  crown.translate(0,.65,0);
  const inside=(u,v)=>u>.19 && u<.77 && v>.14 && v<.87;
  const points=canopyTips(crown,inside);
  assert.ok(points.length>=10);
  assert.deepEqual(canopyTips(crown,()=>false),[]);
  for(const tip of points){
    near(tip.weights.reduce((s,n)=>s+n),1);
    near(tip.h.reduce((s,h,i)=>s+h*tip.weights[i],0),tip.p.y);
    assert.ok(inside(.5+tip.p.x/.7,(tip.p.y-.4)/.5));
  }
  const root={x:3391,z:-2719,h:4.2},tip=points[0];
  const drop={tip,root,seed:.25,canopy:.4,relief:.84,anchor:new Vector3(3390,955,-2717),
    period:2.35,wait:1.5,start:new Vector3(),v:new Vector3()};
  const release=drop.wait-drop.period*drop.seed;
  const point=new Vector3(),expected=drop.anchor.clone();
  const size=fallingBead(drop,release-.01,1.13,point);
  assert.ok(size>.98 && size<1);
  for(let i=0;i<3;i++){
    const move=crownAt(root.x,root.z,tip.h[i],release-.01,1.13,drop.canopy,drop.relief,0);
    expected.x+=root.h*move.x*tip.weights[i];
    expected.z+=root.h*move.z*tip.weights[i];
  }
  near(point.distanceTo(expected),0);
  const contact=onLeaf(drop,release,1.13,new Vector3());
  fallingBead(drop,release,1.13,point);
  near(point.distanceTo(contact),0);
  fallingBead(drop,release+.32,1.13,point);
  const falling=point.clone();
  near(point.y,contact.y-4.905*.32**2);
  fallingBead(drop,release+.32,0,point);
  near(point.distanceTo(falling),0);
  crown.dispose();
});

test('the moss lens resolves staggered shoots while droplet contacts avoid the transparent margins',()=>{
  for(const seed of [155,526,2026])for(const detail of [2,3]){
    const {geometry:g}=makeValleyPlant('moss',seed,detail);
    const {position,uv}=g.attributes;
    let tips=0,bases=0,felt=0;
    const support=new Set();
    for(let i=0;i<position.count;i++){
      const u=uv.getX(i);
      if(u<=-8 && u>=-9){
        if(u===-8.5)tips++;
        else bases++;
      }
      if(u< -11.5){
        near(u+12.5,position.getX(i)-.48*position.getY(i),.000001);
        near(uv.getY(i),position.getZ(i)+.64*position.getY(i),.000001);
        felt++;
      }else if(u< -7.5 && Number.isInteger(u))continue;
      support.add([position.getX(i),position.getY(i),position.getZ(i)].join());
    }
    assert.ok(tips>2500 && bases===2*tips && felt>=570);
    assert.ok(g.index.count/3<=(detail===3?20000:6200));
    for(const p of rimTips(g))assert.ok(support.has(p.toArray().join()));
    g.dispose();
  }
});

test('drips begin at real moss vertices, survive a short clearing and stop on rewind or reduced motion',()=>{
  const {geometry}=makeValleyPlant('moss',155,2,false);
  const {position}=geometry.attributes,actual=new Set();
  for(let i=0;i<position.count;i++)actual.add([position.getX(i),position.getY(i),position.getZ(i)].join());
  for(const p of rimTips(geometry))assert.ok(actual.has(p.toArray().join()));
  assert.equal(rimTips(geometry),rimTips(geometry));
  const world={vegetationGroup:new Group(),sampleHeight:()=>180};
  const water=createThroughfall(world);
  const p={id:'moss',mesh:{geometry},x:9596,z:4624,distance:4,matrix:new Matrix4().makeTranslation(9596,182,4624)};
  const eye=new Vector3(9593,182,4626);
  water.select([p]);
  const tick=(t,rain,reduced=false)=>water.update(t,{rainHere:rain,wetness:rain},eye,true,reduced);
  tick(0,0);
  assert.equal(world.vegetationGroup.children.length,0);
  for(let i=1;i<=144;i++)tick(i/24,1);
  const {fallen,beads}=water.diagnostics();
  assert.ok(fallen>0 && beads>0);
  const mesh=world.vegetationGroup.children[0];
  assert.ok(mesh.visible && mesh.count===beads);
  const relative=new Matrix4();
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,relative);
    assert.ok(new Vector3().setFromMatrixPosition(relative).length()<6);
  }
  for(let i=145;i<=288;i++)tick(i/24,0);
  assert.ok(water.diagnostics().fallen>fallen);
  for(let i=289;i<=720;i++)tick(i/24,0);
  assert.equal(water.diagnostics().beads,0);
  tick(0,1,true);
  assert.ok(!mesh.visible);
  tick(0,0);
  assert.ok(!mesh.visible);
  mesh.material.dispose();mesh.geometry.dispose();geometry.dispose();
});

test('drops from a high fork keep falling after a turn, hit the fitted ground once and never replay',()=>{
  const {geometry}=makeValleyPlant('moss',155,1,false);
  const world={vegetationGroup:new Group(),sampleHeight:()=>180};
  const water=createThroughfall(world);
  const p={id:'moss',mesh:{geometry},x:9596,z:4624,distance:3,matrix:new Matrix4().makeTranslation(9596,183.5,4624)};
  const eye=new Vector3(9595,182,4626);
  const tick=(t,reduced=false)=>water.update(t,{rainHere:1,wetness:1},eye,true,reduced);
  water.select([p]);
  let frame=0;
  while(!water.diagnostics().fallen && frame<300)tick(frame++/60);
  const released=water.diagnostics().fallen;
  assert.ok(released>0);
  assert.equal(water.diagnostics().falling,released);
  water.select([]);
  for(let i=0;i<38;i++)tick(frame++/60);
  assert.equal(water.diagnostics().falling,released);
  assert.equal(water.impact,null);
  const contacts=[];
  for(let i=0;i<18;i++){
    tick(frame++/60);
    if(water.impact)contacts.push(water.impact);
  }
  assert.equal(water.diagnostics().landed,released);
  assert.equal(water.diagnostics().falling,0);
  assert.equal(water.diagnostics().beads,0);
  assert.ok(contacts.length>0 && contacts.length<=released);
  for(const hit of contacts){
    near(hit.y,180);
    assert.ok(hit.height>3 && hit.height<4);
    assert.ok(Math.hypot(hit.x-p.x,hit.z-p.z)<.4);
  }
  tick(frame++/60);
  assert.equal(water.impact,null);
  water.select([p]);
  while(!water.diagnostics().falling && frame<650)tick(frame++/60);
  assert.ok(water.diagnostics().falling>0);
  tick(frame++/60,true);
  assert.equal(water.diagnostics().falling,0);
  assert.equal(water.impact,null);
  for(const m of world.vegetationGroup.children){m.geometry.dispose();m.material.dispose();}
  geometry.dispose();
});

test('wet ground contacts carry similar energy on phone and desktop audio clocks',()=>{
  const levels=[22050,32000,44100,48000,96000].map(hz=>{
    const samples=new Float32Array(Math.ceil(hz*.046));
    let sum=0;
    for(let seed=0;seed<30;seed++){
      dripNoise(samples,hz,{height:1.9,seed:(seed+.3)/30});
      for(const x of samples){
        assert.ok(Math.abs(x)<.4);
        sum+=x*x;
      }
    }
    return Math.sqrt(sum/(30*samples.length));
  });
  assert.ok(Math.min(...levels)>.035 && Math.max(...levels)<.05);
  assert.ok(Math.max(...levels)<1.08*Math.min(...levels));
});

test('a nearby drip has a quiet short tail, no hard edit at either end and one ambient caption',()=>{
  for(const hz of [22050,44100,48000,96000]){
    const impulse=(height,seed=.23)=>{
      const samples=new Float32Array(Math.ceil(hz*.046));
      dripNoise(samples,hz,{height,seed});
      return samples;
    };
    const energy=s=>s.reduce((a,x)=>a+x*x,0);
    const tap=impulse(1.9);
    near(tap[0],0);near(tap.at(-1),0);
    assert.ok(tap.every(x=>Number.isFinite(x) && Math.abs(x)<.42));
    assert.ok(energy(tap.subarray(0,.01*hz))>45*energy(tap.subarray(.03*hz)));
    assert.ok(energy(tap)>.01);
    near(energy(impulse(.95))/energy(tap),.5);
    assert.notDeepEqual(impulse(1.9,.59),tap);
  }
  const feed=createSoundFeed(),source={x:0,y:0,z:-3};
  const event={kind:'ambient',id:'drip',source,duration:.5};
  const chip=feed.hear(event,18);
  assert.equal(chip.title,'Dripping water');
  assert.equal(chip.source,source);
  assert.equal(feed.hear(event,20),null);
});

test('watermilfoil attenuates the short chop primarily within and just behind the mat',()=>{
  near(matShelter(0,0),0);
  near(matShelter(1,1),1);
  assert.ok(matShelter(0,1)>0);
  assert.ok(matShelter(0,1)<matShelter(1,0));
  assert.ok(matShelter(1,0)<1);
  assert.ok(matCoverAt(2117,-2307)<.1);
  const cells=softwareBeds();
  for(let x=2075.25;x<=2160.25;x+=.5){
    for(let z=-2320.25;z< -2270;z+=.5){
      near(cells(x,z),matCoverAt(x,z),.002);
    }
  }
});

test('inspection sheet and moving sprig share the shore clock and the one ring buffer',()=>{
  const impact=lakeDisturbances(),motion={value:1};
  const lake={uMilfoilRow:{value:.3},uTime:{value:0},uWindGain:{value:.7},...impact.uniforms};
  const world={waterGroup:{children:[{material:{uniforms:lake}}]}};
  const controls=bedUniforms(lake,motion);
  const material=bendSprigs(new MeshBasicMaterial(),controls);
  const shader={...ShaderLib.basic,uniforms:{}};
  material.onBeforeCompile(shader);
  const sheet=marginMesh(world,new BufferGeometry(),controls);
  assert.ok(shader.vertexShader.includes(bedMotionGLSL));
  assert.ok(sheet.material.vertexShader.includes(bedMotionGLSL));
  for(const k of ['uBedTime','uBedMotion','uRingCount','uRings','uWindGain']){
    assert.equal(shader.uniforms[k],sheet.material.uniforms[k]);
  }
  assert.equal(shader.uniforms.uBedTime,lake.uTime);
  assert.equal(shader.uniforms.uBedMotion,motion);
  const eye=new Vector3(2117,986,-2307);
  impact.add(2116.5,-2307,984,.38);
  impact.update(.25,eye,false);
  assert.equal(controls.uRingCount.value,1);
  near(controls.uRings.value[0].z,.25);
  impact.update(0,eye,false);
  assert.equal(controls.uRingCount.value,0);
  material.dispose();sheet.material.dispose();sheet.geometry.dispose();
});

test('the canopy sample is linear in both directions and clamps at the edge',()=>{
  const cells=Uint8Array.from([0,30,100,90,120,0,220,60]);
  near(airSample(cells,2,2,.5,.25,0),80);
  near(airSample(cells,2,2,.5,.25,1),52.5);
  near(airSample(cells,2,2,1.1,5,0),220);
  near(airSample(cells,2,2,-1,-.4,1),30);
});

test('Polylepis perches use the crown’s height and lateral bend without using up a feeding fork',()=>{
  const world={vegetation:{windExposure:()=>.94,windCanopy:()=>.3},livingSky:{wind:{gain:1.12}}};
  const grove=createBoughs(world),slot={rootX:3044,rootZ:-2713,crownHeight:.87,height:4};
  const bird={mode:'perch',slot};
  grove.begin(10,false,{x:3050,z:-2713});
  const offset=grove.touch(bird,{});
  grove.finish();
  const w=crownAt(slot.rootX,slot.rootZ,slot.crownHeight,10,1.12,.3,.94,6);
  near(offset.x,w.x*4);near(offset.z,w.z*4);
  assert.ok(offset.length()>0);
  assert.equal(grove.uniforms.uOccupied.value,0);
  near(crownAt(2200,-1100,0,1,1,.1,1,12).x,0);
  near(crownAt(2200,-1100,1,1,1,.1,1,132).z,0);
});

test('the Gynoxys leaves can share a tree and move independently while the owl and bark hold still',()=>{
  const world={sampleWater:()=>false,sampleHeight:()=>980,sampleBase:()=>980};
  const {plan}=woodPlan(world);
  const tree=plan.find(t=>t.id==='tucshi');
  const grove=createBoughs(world);
  grove.begin(2,false);
  for(const slot of tree.seats.slice(0,2)){
    const bird={slot,heading:slot.heading,mode:'perch',act:'glean',sp:{length:.12}};
    const pose={};
    const shift=grove.touch(bird,pose);
    assert.ok(shift.y<0);
    assert.ok(slot.leaf.distanceTo(slot)<.145);
    near(pose.bodyRoll,0);
  }
  grove.finish();
  const {uPerches,uOccupied,uLoads}=grove.uniforms;
  assert.equal(uOccupied.value,2);
  near(uPerches.value[0].w,tree.x);near(uLoads.value[0].w,tree.z);
  assert.ok(new Vector3().copy(uPerches.value[0]).distanceTo(uPerches.value[1])>.32+.145);
  for(const {seats} of plan)for(const slot of seats){
    if(slot.bark||slot.feature==='lookout')assert.ok(!slot.bearingArm);
  }
});

test('a shoreline stays on the correct side as the listener turns, and a gust crosses both ears',()=>{
  const pos={x:0,z:0},north={x:0,z:-1},south={x:0,z:1};
  const world={sampleWater:(x,z)=>x>=4,windTime:0};
  const bank=lakeBearing(world,pos);
  assert.equal(bank.distance,6);
  assert.ok(bank.dx>.7);
  near(bank.dz,0);
  const wind=[];
  for(let i=0;i<280;i++){
    world.windTime=.1*i;
    const a=airAtEar(world,pos,north,bank,1);
    const b=airAtEar(world,pos,south,bank,1);
    near(a.lake,-b.lake);near(a.wind,-b.wind);near(a.pulse,b.pulse);
    assert.ok(a.lake>.4);
    wind.push(a.wind);
  }
  assert.ok(Math.max(...wind)>.12 && Math.min(...wind)<-.12);
  for(const wet of [true,false]){
    const pool=lakeBearing({sampleWater:()=>wet},pos);
    near(pool.dx,0);near(pool.dz,0);
    assert.equal(pool.distance,wet?0:Infinity);
  }
  world.vegetation={windExposure:()=>.47,canopy:()=>.8};
  const sheltered=airAtEar(world,pos,north,bank,1),above=airAtEar(world,pos,north,bank,0);
  assert.ok(sheltered.exposure<.7);
  near(above.lake,0);near(above.wind,0);near(above.pulse,0);near(above.exposure,1);
});

test('a duck makes one close sound on the same impact as the ring, with no replay on arrival',()=>{
  const bird={act:'dabble',actT:.11,aux:{}},state={};
  assert.equal(billContact(bird,state,4),false);
  bird.actT=.23;bird.aux.dip=true;
  assert.equal(billContact(bird,state,4),true);
  assert.equal(billContact(bird,state,4),false);
  assert.equal(billContact(bird,{},4),false);
  bird.aux={};billContact(bird,state,20);
  bird.aux.dip=true;
  assert.equal(billContact(bird,state,20),false);
  assert.equal(billContact(bird,state,3),false);
});

test('circling wings face along their path and drift less under cover, with no gust on reduced motion',()=>{
  const site={x:2858,z:-2448},world={vegetation:{windExposure:()=>1,windCanopy:()=>0}};
  const sheltered={vegetation:{windExposure:()=>.47,windCanopy:()=>.87}};
  for(let i=0;i<9;i++)for(let t=0;t<12;t+=.1){
    const calm=visitorFlight(world,site,i,t,0,true),next=visitorFlight(world,site,i,t+.001,0,true);
    const wind=visitorFlight(world,site,i,t,0,false),lee=visitorFlight(sheltered,site,i,t,0,false);
    const dx=next.x-calm.x,dz=next.z-calm.z;
    assert.ok((-Math.sin(calm.yaw)*dx-Math.cos(calm.yaw)*dz)/Math.hypot(dx,dz)>.999);
    const shift=p=>Math.hypot(p.x-calm.x,p.z-calm.z);
    assert.ok(shift(wind)<.42 && shift(lee)<.26*shift(wind));
    assert.equal(calm.drop,0);
    assert.ok(lee.drop<wind.drop);
  }
});

test('a shower leads each visitor to a different, upright, dry clump and retains the root when the view changes',()=>{
  const a=new Float32Array(16*6);
  const roots=[[.15,.38],[.18,.62],[.23,.11],[1.93,.42],[1.1,.63],[4.65,.81]];
  for(const [i,[x,h]] of roots.entries()){
    a[i*16+5]=h;
    a.set([x,11,0],i*16+12);
  }
  const taken=new Set(),p={x:0,y:12,z:0};
  const world={nearbyTussocks:{instanceMatrix:{array:a},count:6,visible:true},
    sampleWater:x=>x<.17,streams:{contains:x=>x<.19},onTrail:()=>true,sampleHeight:()=>11};
  const first=rainShelter(world,p,0,taken);
  near(first.x,1.1);near(first.y,11+.19*.63);
  near(rainShelter(world,p,1,taken).x,1.93);
  assert.deepEqual([...taken],[4,3]);
  assert.equal(rainShelter(world,p,2,taken),null);
  a.fill(0);
  near(first.x,1.1);near(first.y,11+.19*.63);
  world.nearbyTussocks=null;world.onTrail=x=>x<.5;
  const alternative=rainShelter(world,p,0,taken);
  assert.ok(alternative.x>=.5);
  near(alternative.y,11.085);
  world.sampleWater=()=>true;
  assert.equal(rainShelter(world,p,0,taken),null);
});

test('nine descents are staggered, reversible and settle before the group sleeps',()=>{
  const departures=new Set(),arrivals=new Set();
  for(let i=0;i<9;i++){
    let before=0;
    for(let j=0;j<=224;j++){
      const progress=shelterApproach(j/100,i);
      if(!before && progress)departures.add(j);
      if(before<1 && progress===1)arrivals.add(j);
      assert.ok(progress>=before && progress-before<.013);
      near(progress,shelterApproach(2.24-(224-j)/100,i));
      before=progress;
    }
    near(before,1);
  }
  assert.equal(departures.size,9);
  assert.equal(arrivals.size,9);
});

// The tip of a leg is the last ring of the grip morph. Take its
// centre after posing, then measure in the same world space as the glove.
function landingError(swarm){
  const [arm,leader]=swarm.children,body=leader.children[0].children[0];
  const grip=body.geometry.morphAttributes.position[2];
  const leather=arm.children[0].geometry.attributes.position;
  swarm.updateWorldMatrix(true,true);
  const tips=[],vertex=new Vector3();
  for(let i=4;i<grip.count;i++){
    if(!grip.getX(i)||i<grip.count-1&&grip.getX(i+1))continue;
    const p=new Vector3();
    for(let j=i-4;j<=i;j++)p.add(body.getVertexPosition(j,vertex));
    body.localToWorld(p.multiplyScalar(.2));
    let min=Infinity;
    for(let j=0;j<leather.count;j++){
      vertex.fromBufferAttribute(leather,j).applyMatrix4(arm.children[0].matrixWorld);
      min=Math.min(min,p.distanceToSquared(vertex));
    }
    tips.push(Math.sqrt(min));
  }
  assert.equal(tips.length,6);
  return Math.max(...tips);
}

function butterflyVisit(t){
  const previous=globalThis.document;
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),saved=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value),
  }});
  t.after(()=>{
    if(previous===undefined)delete globalThis.document;else globalThis.document=previous;
    if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage;
  });
  const element=()=>({style:{setProperty(){}},classList:{toggle(){}},querySelector:element,cloneNode:element,append(){}});
  const elements={};
  globalThis.document={getElementById:id=>elements[id]??=element(),createElement:element};
  const scene=new Group(),camera=new PerspectiveCamera(60,16/9,.05,1000);
  const sky={day:1,hour:10,cover:1};
  const world={livingSky:sky,baseElevation:3200,nearbyBoulders:()=>[],sampleHeight:()=>0,
    sampleBase:()=>0,sampleWater:()=>false,sampleWaterLevel:()=>null};
  const p=Object.assign(new Vector3(20,1.7,30),{mode:'walk',heading:0,pitch:.4});
  camera.position.copy(p);
  const input={enabled:true,wildlife:true,walk:0,still:true,first:true,visible:true};
  let chimes=0;
  const visit=createEncounters({scene,camera,world,reduced:false,chime:()=>chimes++});
  const cue=elements['butterfly-call'],swarm=scene.getObjectByName('Butterfly visitors');
  const count=()=>swarm.visible?swarm.children.slice(1).filter(b=>b.visible && b.scale.x>.02).length:0;
  function advance(steps,rate=24){for(let i=0;i<steps;i++)visit.frame(p,1/rate,input);}
  return {p,camera,input,sky,world,swarm,count,cue,visit,advance,saved,get chimes(){return chimes;}};
}

test('a rain break lets individual butterflies leave the grass as their clumps warm',t=>{
  const {sky,world,advance,count,input,swarm,cue}=butterflyVisit(t);
  sky.cover=.12;
  advance(60);
  assert.equal(count(),9);
  // Local rain can differ from cloud cover, even under the same sky.
  sky.rainHere=.62;
  advance(80);
  assert.equal(count(),0);
  sky.rainHere=.29;
  advance(100);
  assert.equal(count(),0);
  sky.rainHere=0;
  input.covered=true;input.photo=true;
  advance(320);
  assert.equal(count(),0);
  input.covered=false;input.photo=false;
  const returns=new Set(),seen=new Set();
  for(let i=0;i<240;i++){
    advance(1);
    for(const b of swarm.children.slice(1)){
      if(seen.has(b)||!swarm.visible||!b.visible||b.scale.x<.04)continue;
      seen.add(b);
      returns.add(i);
    }
    if(!cue.hidden)assert.ok(seen.has(swarm.children[1]));
  }
  assert.equal(count(),9);
  assert.ok(returns.size>=6);
  assert.ok(Math.max(...returns)-Math.min(...returns)>50);
  assert.equal(cue.hidden,false);
  sky.hailHere=.52;
  advance(60);assert.equal(count(),0);
  sky.hailHere=0;
  world.livingSky=null;
  advance(204);assert.equal(count(),9);
});

test('the last sheltered wing waits longer in shade, independent of frame rate',t=>{
  const {sky,world,p,advance,count,visit}=butterflyVisit(t);
  function last(shade,hz){
    visit.reset();
    world.vegetation={windCanopy:()=>shade};
    sky.cover=0;sky.rainHere=0;
    advance(hz,hz);
    assert.equal(count(),9);
    sky.rainHere=.85;
    advance(7*hz,hz);
    assert.equal(count(),0);
    sky.rainHere=0;
    let tick=0;
    for(;tick<12*hz && count()<9;tick++)advance(1,hz);
    assert.equal(count(),9);
    return tick/hz;
  }
  const warm=last(0,60),shaded=last(1,60);
  assert.ok(warm>3&&shaded-warm>1.5);
  near(last(0,12),warm,.089);
  near(last(1,30),shaded,.04);
  visit.reset();
  sky.rainHere=.82;advance(40);
  sky.rainHere=.24;advance(90);
  assert.equal(count(),0,'the rain must ease even if the first view was wet');
  assert.equal(visit.offer(p),false);
  sky.rainHere=0;advance(36);assert.equal(count(),9);
});

test('a shower keeps the hand and its release available while the other eight visitors shelter',t=>{
  const game=butterflyVisit(t);
  const {p,camera,input,sky,swarm,count,cue,visit,advance,saved}=game;
  advance(2);
  assert.equal(count(),0);
  assert.equal(visit.offer(p),false);
  sky.cover=0;
  advance(24);
  assert.equal(count(),9);
  assert.equal(visit.offer(p),true);
  advance(12);
  sky.cover=1;
  advance(68);
  assert.equal(count(),1);
  assert.equal(cue.hidden,false);
  assert.equal(game.chimes,1);
  assert.equal(visit.diagnostics().butterflies.phase,'rest');
  near(landingError(swarm),0,.000001);
  const leader=swarm.children[1];
  const opening=visit.cameraOptions();
  near(opening.zoom,3);
  near(opening.aimAt.distanceTo(leader.position),0);
  assert.notEqual(opening.aimAt,leader.position);
  camera.aspect=390/844;
  near(visit.cameraOptions().zoom,1);
  const lens={...opening,opening:{zoom:opening.zoom}};
  assert.equal(resizeOpening(lens,camera.aspect),true);
  near(lens.zoom,1);
  near(lens.detent,1);
  assert.equal(resizeOpening(lens,camera.aspect),false);
  near(lens.aimAt.distanceTo(leader.position),0);
  assert.equal(resizeOpening(lens,16/9),true);
  near(lens.zoom,3);
  holdAim(lens);
  lens.zoom=6;
  assert.equal(resizeOpening(lens,camera.aspect),false);
  near(lens.zoom,6);
  near(lens.opening.zoom,1);
  camera.aspect=16/9;
  camera.rotation.set(.43,-1.2,.17,'YXZ');
  input.cutting=true;
  advance(14);
  near(landingError(swarm),0,.000001);
  const settled=leader.position.clone();
  input.covered=true;input.photo=true;
  camera.rotation.set(.31,.52,0,'YXZ');
  advance(10);
  near(leader.position.distanceTo(settled),0);
  near(landingError(swarm),0,.000001);
  input.covered=input.photo=input.cutting=false;
  camera.rotation.set(.43,-1.2,.17,'YXZ');
  assert.equal(visit.offer(p),true);
  advance(40);
  assert.equal(visit.cameraOptions(),undefined);
  assert.equal(count(),0);
  assert.equal(cue.hidden,true);
  assert.equal(visit.offer(p),false);
  sky.cover=0;
  advance(8);
  assert.equal(cue.hidden,true);
  advance(50);
  assert.equal(count(),9);
  assert.equal(cue.hidden,false);
  assert.equal(game.chimes,1);
  assert.equal(visit.diagnostics().butterflies.found.length,1);
  assert.equal(saved.size,1);
  // The player can lower the hand before the butterfly has reached it.
  assert.ok(visit.offer(p));
  advance(7);
  assert.equal(visit.cameraOptions(),undefined);
  const inFlight=leader.position.clone(),size=leader.scale.x,turn=leader.quaternion.clone();
  assert.ok(visit.offer(p));
  advance(1);
  assert.ok(leader.position.distanceTo(inFlight)<.04);
  assert.ok(leader.quaternion.angleTo(turn)<.2);
  assert.ok(Math.abs(leader.scale.x-size)<.01);
  advance(40);
  assert.equal(game.chimes,1);
  sky.cover=.7;advance(38);
  const retreat=count();
  assert.ok(retreat>0 && retreat<9);
  const poses=swarm.children.slice(1).map(b=>b.position.clone());
  input.covered=true;input.photo=true;
  advance(24);
  assert.equal(count(),retreat);
  swarm.children.slice(1).forEach((b,i)=>near(b.position.distanceTo(poses[i]),0));
  input.covered=input.photo=false;
  sky.cover=.25;advance(42);
  assert.equal(count(),9);
  input.wildlife=false;advance(1);
  assert.equal(count(),0);
});

test('a wild skimmer crosses to the next live reed without teleporting or spending a catch',()=>{
  const A={x:0,y:917,z:0,seed:116},B={x:4,y:917,z:0,seed:328};
  const tall={...A,height:1.22,turn:2.87},short={...A,x:1.4,z:.16,height:1.08,turn:-1.42};
  const clip=new Set(),life=new Map();
  const scene=new Group();
  const world={
    sampleHeight:()=>917,sampleWater:()=>true,windTime:2.61,
    plantCuts:{revision:0,cutAt:p=>clip.has(p.x)?{scale:.22}:undefined},
    habitats:{site(kind,p){
      if(!life.has(p.x))life.set(p.x,{midges:4,visits:0});
      return life.get(p.x);
    }},
    shoreHabitat:{patchesNear:()=>[A,B]},
    shoreReedSites:p=>p===A?[tall,short]:[{...B,height:.89,turn:.1}]
  };
  const routes={etapa:[{id:'etapa-route-1',lines:[[[0,0],[2400,0]]]}]};
  const field=fieldEncounters(scene,world,routes);
  const eye=new Vector3(0,918.8,3);
  const step=(dt=1/24)=>field.frame(eye,dt,true,false);
  const cut=(...x)=>{
    clip.clear();
    for(const a of x)clip.add(a);
    world.plantCuts.revision++;
    step(0);
  };
  step();
  const [resident,neighbour]=field.targets.map(t=>t.objects[0]);
  const at=()=>resident.getWorldPosition(new Vector3());
  const perch=at();
  eye.x=5.3;
  step(0);
  assert.deepEqual(field.targets.map(t=>t.objects[0]===resident),[true,false]);
  near(at().distanceTo(perch),0);
  cut(0);
  near(at().distanceTo(perch),0);
  assert.match(field.targets[0].activity,/Returning/);
  let high=0;
  for(let i=0;i<25;i++){
    const last=at();
    step();
    high=Math.max(high,at().y);
    assert.ok(at().distanceTo(last)<.17);
  }
  assert.ok(high>perch.y+.045);
  assert.ok(Math.abs(at().x-short.x)<.078);
  assert.equal(life.get(short.x).visits,0);
  assert.equal(field.targets[1].objects[0],neighbour);
  const landed=at();
  cut(0,short.x);
  near(at().distanceTo(landed),0);
  assert.equal(field.targets.length,1);
  for(let i=0;i<20;i++)step();
  assert.equal(resident.visible,false);
  cut();
  for(let i=0;i<38;i++)step();
  assert.ok(resident.visible);
  near(at().distanceTo(perch),0,.001);
  assert.equal(life.get(0).visits,0);
  for(let i=0;i<118;i++)step();
  assert.equal(life.get(0).visits,1);
  assert.equal(life.get(short.x).visits,0);
});

test('a clear skimmer wing holds the focal plane and takes its light from the live sky',()=>{
  const wingLight={uWingSun:{value:new Vector3(.36,.8,.48).normalize()},uWingPower:{value:.96},
    uWingNight:{value:0},uWingMotion:{value:1}};
  for(const software of [false,true]){
    const fly=makeSkimmer(software,{wingLight}),panes=[];
    fly.group.traverse(m=>{if(m.isMesh&&m.material.isMeshBasicMaterial)panes.push(m);});
    assert.equal(panes.length,4);
    assert.equal(new Set(panes.map(m=>m.material)).size,1);
    for(const pane of panes){
      const net=pane.parent.children.find(o=>o.isLineSegments);
      assert.equal(Boolean(net),!software);
      if(!software){
        assert.ok(pane.renderOrder>net.renderOrder);
        assert.equal(net.material.depthWrite,false);
        assert.ok(net.geometry.attributes.position.array.every(Number.isFinite));
        assert.ok(pane.geometry.attributes.normal.array.every(Number.isFinite));
      }
    }
    const material=panes[0].material,shader={...ShaderLib.basic,uniforms:{}};
    assert.equal(material.depthWrite,true);
    assert.equal(material.transparent,!software);
    material.onBeforeCompile(shader);
    if(software){
      assert.equal(material.opacity,1);
      assert.equal(shader.vertexShader,ShaderLib.basic.vertexShader);
      continue;
    }
    assert.ok(material.opacity>0&&material.opacity<.14);
    for(const key of Object.keys(wingLight))assert.equal(shader.uniforms[key],wingLight[key]);
    assert.ok(shader.vertexShader.includes('uWingMotion')&&shader.fragmentShader.includes('diffuseColor.a*=vFilm'));
    assert.equal(material.map,null);
  }
});

test('the exposed wing pairs lift with their reed and open before the grip breaks',()=>{
  const world={windTime:0,livingSky:{wind:{gain:1.41}},vegetation:{windCanopy:()=>0,windExposure:()=>1.17}};
  for(const software of [false,true]){
    const rig=makeSkimmer(software,world),hinges=[];
    rig.setSite({x:2871,y:918,z:-2435,turn:1.5,base:916.87});
    rig.group.traverse(m=>{if(m.isMesh&&m.material.isMeshBasicMaterial)hinges.push(m.parent);});
    function pose(time,elapsed=-.45,reduced=false){
      world.windTime=time;
      rig.pose({...moment(1+elapsed,1,courses[0]),midgeVisible:true,conceal:0,emerge:1},
        {midges:3},null,1/24,reduced);
      const [front,rear,opposite,other]=hinges.map(h=>h.rotation.x);
      near(front,-opposite,1e-8);
      near(rear,-other,1e-8);
      return [Math.abs(front),Math.abs(rear)];
    }
    const quiet=pose(0,-.45,true);
    assert.deepEqual(quiet,pose(12,-.45,true));
    assert.ok(quiet[0]>Math.PI/2&&quiet[0]>quiet[1]);
    const rest=Array.from({length:90},(_,i)=>pose(i*.24)[0]);
    assert.ok(Math.max(...rest)-Math.min(...rest)>.1);
    const aiming=pose(1,-.45),ready=pose(1,-.02);
    assert.ok(aiming[0]>ready[0]+.08);
    near(pose(1,0)[0],pose(1,returnTime)[0],1e-7);
    near(pose(1,returnTime+.4)[0],aiming[0],1e-7);
  }
});

test('the skimmer grips the bending cut face while its eyes follow prey independently of the feet',()=>{
  const site={x:3202,y:918.26,z:-2107,base:917,turn:1.39};
  const world={windTime:0,livingSky:{wind:{gain:1.48},wetness:.34},
    vegetation:{windCanopy:()=>0,windExposure:()=>1.12}};
  const wing=makeSkimmer(false,world),plain=makeSkimmer(true,world);
  const parts=rig=>{
    const stalk=rig.root.getObjectByName('Reed perch').children[0];
    const head=rig.root.getObjectByName('Skimmer head');
    let feet;
    rig.group.traverse(m=>{if(m.morphTargetInfluences?.length===1)feet=m;});
    return {feet,stalk,head};
  };
  const {feet,stalk,head}=parts(wing);
  const v=new Vector3();
  const ring=(mesh,row)=>{
    const point=new Vector3(),p=mesh.geometry.attributes.position;
    const start=row<0?p.count+18*row:18*row;
    for(let i=0;i<18;i++)point.add(mesh.getVertexPosition(start+i,v).applyMatrix4(mesh.matrixWorld));
    return point.multiplyScalar(1/18);
  };
  const perched=moment(.2,.65,courses[0]);
  Object.assign(perched,{conceal:0,emerge:1,midgeVisible:true});
  const tick=(rig,state=perched,cut=null,dt=1/24,reduced=false)=>{
    rig.pose(state,{midges:3},cut,dt,reduced);
    rig.root.updateMatrixWorld(true);
    return rig.group.getWorldPosition(new Vector3());
  };
  wing.setSite(site);
  plain.setSite({...site,turn:-.61});
  let furthest=0,nearest=Infinity,footings=0;
  for(let sample=0;sample<120;sample++){
    world.windTime=sample*.15;
    const point=tick(wing);
    const foot=ring(stalk,0),top=ring(stalk,-4),lower=ring(stalk,-6);
    near(foot.distanceTo(new Vector3(site.x,site.base,site.z)),0,.000015);
    near(point.distanceTo(top),.000252,.00004);
    const vertical=top.clone().sub(lower).normalize();
    near(wing.group.localToWorld(v.set(0,1,0)).sub(point).distanceTo(vertical),0,.001);
    const span=point.distanceTo(wing.root.position);
    furthest=Math.max(furthest,span);
    nearest=Math.min(nearest,span);
    // A change of which bank we look from must not change the bending
    // direction, including in the triangle-only renderer.
    near(tick(plain).distanceTo(point),0,.000001);
    assert.ok(head.rotation.x>.14);
    if(sample%12)continue;
    const grip=new Set();
    for(let i=0;i<feet.geometry.attributes.position.count;i++){
      feet.getVertexPosition(i,v).applyMatrix4(feet.matrixWorld);
      const delta=v.clone().sub(top),axial=delta.dot(vertical);
      if(axial>.0003||axial<-.0025)continue;
      if(Math.abs(delta.addScaledVector(vertical,-axial).length()-.00256)>.00027)continue;
      wing.group.worldToLocal(v);
      grip.add(Math.round(v.x/.0022)+(v.z<0?-10:10));
    }
    assert.equal(grip.size,6);
    footings++;
  }
  assert.equal(footings,10);
  assert.ok(furthest>.036 && nearest<.016);
  // The wind can move the perch, never the point of interception.
  const contact=moment(.65+strike,.65,courses[0]);
  Object.assign(contact,{conceal:0,emerge:1,midgeVisible:true});
  const first=tick(wing,contact);
  world.windTime+=7;
  near(tick(wing,contact).distanceTo(first),0);
  near(wing.group.position.x,(contact.dragon.x-perch.x)*.00175);
  near(wing.group.position.y,(perch.y-contact.dragon.y)*.00175);
  near(head.rotation.x,0);
  const settled=tick(wing);
  const q=wing.group.quaternion.clone();
  near(tick(wing,perched,{scale:.22},0).distanceTo(settled),0);
  near(wing.group.quaternion.angleTo(q),0,.00001);
  tick(wing,perched,{scale:.22},1);
  assert.equal(wing.group.visible,false);
  near(tick(wing,perched,null,.05,true).distanceTo(wing.root.position),0);
  assert.ok(stalk.morphTargetInfluences.every(n=>n===0));
  near(head.rotation.x,0);
  near(head.rotation.z,0);
});

test('the opening reed camera keeps the perch, strike and banked return visible without tracking',()=>{
  const top={x:2870.64,y:918.08,z:-2434.95,turn:2.17};
  const pose={x:top.x+2.4*Math.sin(top.turn),y:918.85,z:top.z+2.4*Math.cos(top.turn)};
  const tip=new Vector3(top.x,top.y,top.z);
  for(const aspect of [16/9,1152/720,568/320,390/844,320/844]){
    const {zoom,aimAt}=reedFraming({top,pose},aspect);
    const start=reedFraming({top,pose},16/9),lens={...start,opening:{zoom:start.zoom}};
    resizeOpening(lens,aspect);
    assert.equal(lens.zoom,zoom);
    assert.deepEqual(lens.aimAt,aimAt);
    const fov=360/Math.PI*Math.atan(Math.tan(28*Math.PI/180)/zoom);
    const eye=new PerspectiveCamera(fov,aspect,.1,160);
    eye.position.copy(pose);
    eye.lookAt(new Vector3().copy(aimAt));
    eye.updateMatrixWorld(true);
    const fixed=tip.clone().project(eye);
    assert.ok(fixed.x<-.29 && fixed.x>-.82);
    for(const course of courses){
      for(let frame=0;frame<=84;frame++){
        const d=hunter(frame/24,course);
        const p=new Vector3((d.x-perch.x)*.00175,(perch.y-d.y)*.00175,.095*d.flying*Math.sin(frame/24*2.2));
        p.applyAxisAngle(new Vector3(0,1,0),top.turn).add(tip).project(eye);
        assert.ok(Math.abs(p.x)<.946 && Math.abs(p.y)<.84,[course.name,frame,aspect,p.x,p.y].join(' '));
      }
    }
  }
});

test('the midge has two moving wings and a stable intercept, with mesh sharing through the swarm',()=>{
  for(const software of [true,false]){
    const fly=makeSkimmer(software);
    fly.setSite({x:1,y:2,z:3,base:1,turn:.4});
    const swarm=fly.root.children.find(o=>o.children[0]?.name==='Emerging midge');
    const [target,other]=swarm.children;
    assert.equal(swarm.children.length,6);
    const [thorax,port,starboard]=target.children;
    assert.equal(target.children.length,3);
    for(const [i,o] of target.children.entries()){
      assert.equal(o.geometry,other.children[i].geometry);
      assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
    }
    thorax.geometry.computeBoundingBox();
    const box=thorax.geometry.boundingBox;
    assert.ok(box.max.x>11 && box.min.x< -11 && box.min.y< -6);
    const launch=(932-cue(courses[0]))/courses[0].speed;
    const pose=(time,reduced=false)=>{
      const state=moment(time,launch,courses[0]);
      Object.assign(state,{conceal:0,emerge:1,midgeVisible:true,captured:state.result?.caught});
      fly.pose(state,{midges:3},null,1/24,reduced);
      near(target.position.x,(state.prey.x-perch.x)*.00175);
      near(target.position.y,(perch.y-state.prey.y)*.00175);
      near(target.scale.y,.001);
      near(port.rotation.x,-starboard.rotation.x);
      return port.rotation.x;
    };
    assert.notEqual(pose(.1),pose(.18));
    near(pose(.1,true),pose(.18,true));
    near(pose(launch+strike+.13),.11);
    const membranes=[];
    fly.group.traverse(o=>{if(o.isMesh&&o.material.transparent)membranes.push(o);});
    assert.equal(membranes.length,software?0:4);
    for(const o of membranes){
      assert.ok(o.material.depthWrite);
      assert.ok(o.renderOrder>o.parent.children.find(b=>b.isLineSegments).renderOrder);
    }
  }
});

test('one scale tile follows the sky on the hand and on a flower without tinting the study sheets',()=>{
  const lighting=()=>({uWingSun:{value:new Vector3(.7,.6,-.1).normalize()},uWingMotion:{value:1},
    uWingPower:{value:1},uWingNight:{value:0}});
  const sky=lighting(),[lead,far]=makeButterflies(2,sky);
  const wing=visitor=>visitor.group.children.find(child=>child.geometry?.attributes.uv);
  const a=wing(lead),b=wing(far),flower=wing(makeButterflies(1,sky)[0]);
  const other=wing(makeButterflies(1,lighting())[0]),study=wing(makeButterflies(1)[0]);
  assert.equal(a.material,flower.material);
  assert.equal(a.material,b.material);
  assert.notEqual(a.material,other.material);
  assert.notEqual(a.material,study.material);
  assert.equal(a.material.map,study.material.map);
  const fresh=()=>({uniforms:{},vertexShader:ShaderLib.basic.vertexShader});
  const shader=fresh(),plain=fresh();
  a.material.onBeforeCompile(shader);
  study.material.onBeforeCompile(plain);
  assert.equal(plain.vertexShader,ShaderLib.basic.vertexShader);
  assert.ok(shader.vertexShader.indexOf('vColor.rgb*=')>shader.vertexShader.indexOf('#include <morphtarget_vertex>'));
  for(const [key,u] of Object.entries(sky))assert.equal(shader.uniforms[key],u);
  sky.uWingPower.value=.3;
  sky.uWingMotion.value=0;
  for(let pattern=0;pattern<4;pattern++){
    lead.fold(.42,pattern,true);
    far.fold(1.04,pattern,false);
    assert.equal(a.material,b.material);
    assert.equal(a.material.map,study.material.map);
  }
  near(shader.uniforms.uWingPower.value,.3);
  assert.equal(shader.uniforms.uWingMotion.value,0);
});

test('magnifying a frozen group resolves the companions without moving a wingbeat or borrowing the leader’s legs',()=>{
  const group=makeButterflies(3),[lead,first,second]=group;
  const camera=new PerspectiveCamera(60,16/9,.04,1500);
  const visible=b=>{
    const seen=[];
    b.group.traverseVisible(o=>{if(o.isMesh)seen.push(o);});
    return seen;
  };
  for(const [i,b] of group.entries()){
    b.group.position.set(.11*i,0,-4);
    b.stroke={angle:.87,index:1,close:i===0,onHand:i===0,flex:-.315,cup:.63};
    b.fold(.87,1,i===0);
  }
  const before=visible(first),axes=before.map(w=>w.quaternion.clone());
  const base=before[0].geometry;
  assert.equal(before.length,2);
  fieldWings(first,camera);
  assert.equal(visible(first).length,2);
  camera.zoom=12;camera.updateProjectionMatrix();
  for(const b of group)fieldWings(b,camera);
  const bodies=group.map(b=>visible(b).find(o=>!o.geometry.attributes.uv));
  assert.ok(bodies.every(v=>v));
  assert.equal(bodies[0].morphTargetInfluences[0],0);
  assert.equal(bodies[1].morphTargetInfluences[0],1);
  assert.notEqual(bodies[0].geometry,bodies[1].geometry);
  assert.equal(bodies[1].geometry,bodies[2].geometry);
  assert.notEqual(bodies[1],bodies[2]);
  assert.ok(before[0].geometry.index.count>base.index.count);
  for(const [i,wing] of before.entries()){
    assert.deepEqual(wing.morphTargetInfluences,[-.315,.63]);
    assert.ok(wing.quaternion.equals(axes[i]));
  }
  camera.zoom=1;camera.updateProjectionMatrix();
  fieldWings(first,camera);
  assert.equal(visible(first).length,2);
  assert.equal(before[0].geometry,base);
  assert.equal(visible(second).length,4);
  assert.equal(visible(lead).length,4);
});

test('peat crowns stay put while paired tips have individual flex and use the live wind',()=>{
  const wind={value:1,gain:{value:.9},motion:{value:1},wetness:{value:.82}};
  const {mesh}=mireTurf({plots:()=>null,parent:new Group(),light:m=>m,wind});
  const {geometry,material}=mesh,{shoot,position}=geometry.attributes;
  assert.equal(shoot.count,position.count);
  assert.ok(shoot.array.every((v,i)=>!v || i>1 && !shoot.getX(i-1) && !shoot.getX(i-2)));
  assert.ok(new Set(shoot.array).size>20);
  const shader={...ShaderLib.lambert,uniforms:{}};
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uGustTime,wind);
  assert.equal(shader.uniforms.uBogFilm,wind.wetness);
  assert.equal(shader.uniforms.uShootMotion,wind.motion);
  material.dispose();geometry.dispose();mesh.dispose();
});

test('a watermilfoil print reuses live models and restores the caller’s render target, even on failure',()=>{
  const shapes=[87,13].map(seed=>waterSprig(milfoil,seed));
  const original={photo:true},stone={image:{width:384,height:384}};
  let target=original,alpha=.72,clear=0x012345,fault=false;
  const renderer={
    autoClear:true,getRenderTarget:()=>target,setRenderTarget:t=>{target=t;},
    getClearColor:c=>c.setHex(clear),getClearAlpha:()=>alpha,
    setClearColor(c,a){clear=c.getHex?.()??c;alpha=a;},
    render(scene){
      assert.notEqual(target,original);
      assert.equal(target.texture.generateMipmaps,true);
      assert.equal(alpha,0);
      const models=scene.children.filter(m=>m.isInstancedMesh);
      assert.equal(scene.children[0].material.uniforms.mineral.value,stone);
      assert.deepEqual(models.map(m=>m.geometry),shapes);
      for(const m of models){
        assert.ok(m.count>12 && m.count<=m.instanceMatrix.count);
        assert.ok(m.instanceMatrix.array.every(Number.isFinite));
      }
      if(fault)throw Error('lost');
    }
  };
  const print=bedLace(renderer,shapes,stone);print.dispose();
  assert.equal(target,original);near(alpha,.72);assert.equal(clear,0x012345);
  fault=true;
  assert.throws(()=>bedLace(renderer,shapes,stone),/lost/);
  assert.equal(target,original);near(alpha,.72);assert.equal(clear,0x012345);
  for(const g of shapes)g.dispose();
});

test('rain reaches the animal at its own point on the front and cloud alone stays dry',()=>{
  const origin={x:2117,z:-2307},b={...origin,home:origin,mode:'perch'};
  const world={livingSky:weatherAt({hour:15,origin,time:34,eye:origin}),windTime:5};
  assert.ok(squallAt(world,b)>refugeThreshold(b));
  assert.equal(squallAt(world,{...b,x:b.x+3840*FLOW.x,z:b.z+3840*FLOW.z}),0);
  world.livingSky={cover:1,rain:0,hail:0};
  assert.equal(squallAt(world,b),0);
  world.livingSky.rain=.54;
  const open=squallAt(world,b);
  world.vegetation={windCanopy:()=>.87};
  assert.ok(squallAt(world,b)<open*.8);
  assert.ok(refugeThreshold({...b,mode:'water'})>refugeThreshold(b));
});

test('a squall leaves the pintails a reachable edge and skips an isolated pocket',()=>{
  const b={x:2117,z:-2307,heading:1.34,home:{x:2117,z:-2307,r:15,illincocha:'pintail'}};
  const at=leePocket(b,()=>true);
  assert.ok(at && Math.hypot(at.x-b.x,at.z-b.z)<=12.01);
  assert.ok(matCoverAt(at.x,at.z)>.22 && matCoverAt(at.x,at.z)<.87);
  assert.equal(leePocket(b,(x,z)=>Math.hypot(x-b.x,z-b.z)<3),undefined);
  assert.equal(leePocket({...b,...at},()=>true),undefined);
  const world={windTime:4},p=neutralPose();
  rideWater({...b,act:'swim',actT:1},p,world,5);
  assert.ok(Math.abs(p.bodyLift)>0 && Math.abs(p.bodyLift)<.011);
  assert.ok(Math.abs(p.bodyRoll)>0 && Math.abs(p.bodyRoll)<.059);
  for(const act of ['surface','dive','dabble','preen']){
    const q=neutralPose();
    rideWater({...b,act,actT:1},q,world,5);
    assert.deepEqual(q,neutralPose());
  }
});

test('the bill and near wing rise with the same curved crest that bends the stems',()=>{
  assert.ok(bedMotionGLSL.includes(gravityGLSL));
  const x=2118,z=-2307,world={};
  const level=(x,z,t,w=1)=>gravityAt(x*FLOW.x+z*FLOW.z,z*FLOW.x-x*FLOW.z,t,w);
  const half=.0005;
  let high=-1,low=1;
  for(let i=0;i<240;i++){
    const t=world.windTime=i/12,heading=i*.037;
    const s=Math.sin(heading),c=Math.cos(heading);
    const full=level(x,z,t);
    const slope=(dx,dz,w)=>(level(x+half*dx,z+half*dz,t,w).height-level(x-half*dx,z-half*dz,t,w).height)/(2*half);
    near(slope(FLOW.x,FLOW.z,1),full.along);
    near(slope(-FLOW.z,FLOW.x,1),full.across);
    high=Math.max(high,full.height);
    low=Math.min(low,full.height);
    const p=neutralPose(),base=neutralPose();
    rideWater({x,z,heading,act:'swim',actT:1,home:{}},p,world,6);
    // A swimmer averages out some of the higher frequency chop.
    const weight=.29+.78*gustAt(x,z,t);
    near(p.bodyLift-base.bodyLift,weight*level(x,z,t,.52).height);
    near(p.bodyPitch-base.bodyPitch,weight*slope(s,-c,.52));
    near(p.bodyRoll-base.bodyRoll,weight*slope(c,s,.52));
  }
  assert.ok(high>.007 && high<.0081 && low<-.007 && low>-.0081);
});

test('a long watch never accumulates a balance correction between frames',()=>{
  const bird={},base=neutralPose();
  for(let frame=0;frame<800;frame++){
    const pose=fieldPose(bird,base);
    near(pose.tailRoll,0);near(pose.shakeWing,0);near(pose.shakeHead,0);
    pose.tailRoll+=.07;pose.shakeWing=-.12;pose.shakeHead=.16;
  }
  assert.deepEqual(base,neutralPose());
  base.tailRoll=.174;
  near(fieldPose(bird,base).tailRoll,.174);
});

test('a perched hummingbird lifts, shakes head and tail together, opposes with the wings, then settles',()=>{
  const sample=age=>{const p=neutralPose();p.fold=1;shedWater(p,age,.035);return p;};
  const start=sample(.062);
  assert.ok(start.bodyLift>0);
  near(start.shakeWing,0);near(start.shakeHead,0);
  let cycles=0,last=0;
  for(let i=0;i<860;i++){
    const pose=sample(i/1000);
    assert.ok(pose.shakeHead*pose.shakeWing<=0);
    assert.ok(pose.tailRoll*pose.shakeHead>=0);
    if(pose.shakeHead>0 && last<=0)cycles++;
    last=pose.shakeHead;
    assert.ok(pose.fold>=.65 && pose.fold<=1);
  }
  assert.equal(cycles,4);
  const done=sample(1);
  near(done.bodyLift,0);near(done.shakeHead,0);near(done.shakeWing,0);near(done.fold,1);
});

test('a shaken drop leaves the actual head, falls independently and disappears in reduced motion',()=>{
  const world={vegetationGroup:new Group(),sampleHeight:()=>180};
  const water=createThroughfall(world),eye=new Vector3(11751,182,4568.2);
  const model=createBird('sword-billed-hummingbird');
  const bird={heading:0,actT:0,model,sp:model.profile};
  model.group.position.set(11748,182,4561);
  const tick=(time,reduced=false)=>water.update(time,{rainHere:0},eye,true,reduced);
  tick(0);
  tick(.17);
  bird.actT=.19;water.shedDrops(bird,.02);tick(.19);
  assert.equal(water.diagnostics().spray,2);
  const mesh=world.vegetationGroup.children[0],matrix=new Matrix4();
  const sample=()=>{mesh.getMatrixAt(0,matrix);return new Vector3().setFromMatrixPosition(matrix).add(eye);};
  const p=sample();
  assert.ok(p.distanceTo(model.group.position)<.16);
  model.group.position.x+=5;
  water.shedDrops(bird,0);
  tick(.19);
  near(p.distanceTo(sample()),0);
  tick(.39);
  const q=sample();
  assert.ok(q.y<p.y && Math.abs(q.x-p.x)<.23);
  assert.equal(water.diagnostics().spray,2);
  tick(.49);
  assert.equal(mesh.visible,false);
  bird.actT=.53;water.shedDrops(bird,.04);tick(.53);
  assert.ok(mesh.visible);
  tick(.54,true);
  assert.equal(water.diagnostics().spray,0);
  assert.equal(mesh.visible,false);
  mesh.material.dispose();mesh.geometry.dispose();
});

test('the Canvas walk spends the same pixels in either orientation and keeps fine blades',()=>{
  const canvas={
    domElement:{},clouds:{},context:{createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},
  };
  for(const [w,h] of [[390,844],[844,390],[568,320],[320,568]]){
    canvas.displayWidth=w;canvas.displayHeight=h;
    SoftwareRenderer.prototype.resizeBuffer.call(canvas,1);
    assert.equal(Math.max(canvas.height,canvas.width),Math.min(640,Math.max(h,w)));
    assert.ok(canvas.height*canvas.width<=640*420);
    assert.ok(Math.abs(canvas.width/canvas.height-w/h)<.005);
  }
  for(const kind of [0,1,2])for(const seed of [0,1,2]){
    const levels=grassStamp(kind,seed);
    assert.equal(levels,grassStamp(kind,seed));
    assert.deepEqual(levels.map(i=>i.size),[192,96,48,24,12,6]);
    let first;
    for(const {pixels,size} of levels){
      assert.equal(pixels.length,size*size);
      const coverage=pixels.reduce((sum,k)=>sum+(k>>8),0)/(size*size);
      first??=coverage;
      assert.ok(coverage>18&&coverage<128);
      assert.ok(Math.abs(first-coverage)<1.5);
      assert.ok(pixels.every(k=>k===0||((k&255)>0&&(k&255)<=5)));
    }
  }
});

test('near and far Canvas crowns keep the complete branch mesh outside their replacement sprays',()=>{
  for(const {id,kind} of valleyFlora){
    if(kind!=='tree')continue;
    for(const level of [0,1,2]){
      const {geometry}=makeValleyPlant(id,155,level,true);
      const {mask,tips,colours}=geometry.userData.sprays;
      assert.ok(tips.length>0,id);
      assert.equal(mask.length,geometry.attributes.position.count);
      assert.equal(colours.length,3);
      assert.ok(tips.every(t=>t.seed>=0&&t.seed<6&&t.w>0&&t.h>0&&Number.isFinite(t.reach)));
      let branches=0,sprays=0;
      const idx=geometry.index.array;
      for(let i=0;i<idx.length;i+=3){
        const a=mask[idx[i]];
        assert.equal(a,mask[idx[i+1]],id);
        assert.equal(a,mask[idx[i+2]],id);
        if(a)sprays++;else branches++;
      }
      assert.ok(branches>0&&sprays>=6*tips.length,id);
      geometry.dispose();
    }
  }
  assert.equal(makeValleyPlant('miconia',155,2,false).geometry.userData.sprays,undefined);
});

test('Canvas replaces the three cards at each tip of a cuttable tree, retaining the trunk and forks',()=>{
  const forms=[forestTree(0),forestTree(1)];
  for(const tree of forms){
    const full=closeTree(tree.model,true);
    assert.equal(full.userData.sprays,undefined);
    full.dispose();
    tree.parts.forEach(p=>p.dispose());
  }
  for(const geometry of [...createLandscapePlants(false).trees,...forms.map(f=>closeTree(f.model,false))]){
    const {tips,mask}=geometry.userData.sprays;
    assert.ok(tips.length>0&&tips.every(s=>s.p.isVector3&&s.reach>=0&&s.reach<=.05));
    const idx=geometry.index.array;
    let wood=0,faces=0;
    for(let i=0;i<idx.length;i+=3){
      const a=mask[idx[i]];
      assert.equal(a,mask[idx[i+1]]);
      assert.equal(a,mask[idx[i+2]]);
      if(a)faces++;else wood++;
    }
    assert.equal(faces,tips.length*6);
    assert.ok(wood>20);
    geometry.dispose();
  }
});

test('walking mammals share the nearest contact slots without taking an extra pass',()=>{
  const brush=createBrushContact(),eye=new Vector3(0,0,4);
  const fox={x:0,y:1,z:2,profile:{body:1.1,plan:'ground'},heading:0,speed:1};
  const deer={...fox,x:1,z:5};
  brush.animals([deer],eye,.23,false,[fox]);
  assert.ok(brush.compression(0,1,2)<.8);
  assert.ok(brush.compression(1,1,5)<.8);
  assert.equal(brush.herd.value.length,8);
  brush.animals([deer],eye,.1,true,[fox]);
  near(brush.compression(0,1,2),1);
});
