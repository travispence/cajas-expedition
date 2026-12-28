// Validate the entire study roster against actual terrain and vegetation.
// Run with --software for the smaller Canvas population and no grove infill.
// Add --explore for a fresh ordinary visit to every atlas habitat.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Scene,Vector3} from './vendor/three.module.js';
import {createWorld} from './js/world.js';
import {createWildlife} from './js/wildlife.js';
import {createLagoonWildlife} from './js/lagoon-wildlife.js';
import {birdGuide,fitsRange,regionAt} from './js/avifauna/guide.js';
import {studySites} from './js/avifauna/study-sites.js';
import {localWatchSite} from './js/avifauna/journal.js';
import {fieldSubjects,photoRegion} from './js/photo-wildlife.js';

const software=process.argv.includes('--software');
const explore=process.argv.includes('--explore');
const scene=new Scene(),camera=new PerspectiveCamera(53,1.5,.05,30000);
globalThis.fetch=async url=>new Response(await readFile(url));
let seed=53;
Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const world=await createWorld(scene,{
  trailData:JSON.parse(await readFile(new URL('./data/routes.json',import.meta.url))),
  withFieldSites:true,withEastValley:true,withMappedReaches:true,withWildFlora:true,
  withConnectedStream:explore && !software?'all':false,osohuaycuPilot:explore && !software,
  withGroves:!software,withPlantTextures:false,withTerrainMesh:false,rockDensity:'off',
});
const lagoon=createLagoonWildlife(scene,camera,world,{software});
const climate=Object.create(world,{livingSky:{value:{cover:0}}});
const birds=createWildlife(scene,climate,{condors:false,software,lagoonAt:lagoon.lagoonAt,month:12});
const observer={x:2500,z:-2300,y:world.sampleHeight(2500,-2300)+1.85};
const seen=new Set(), failed=[], zones={}, tally={};
let checked=0,sheltered=0;
try {
  for (const entry of birdGuide) {
    let study;
    try {
      const {id,zone,number,nocturnal}=entry;
      const atmosphere=nocturnal?'golden':'daylight';
      if (studySites[number]) {
        for (const cell of studySites[number]) {
          const patches=birds.studyPatches(...cell)[zone];
          assert.ok(patches.some(p=>fitsRange(entry,p,{dusk:nocturnal,month:entry.months?.[0]??12})),
            'Out of range in cell '+cell);
          checked++;
        }
      }
      study=birds.prepareStudy(id);
      assert.ok(study,'Could not start guided watch');
      const b=study.target;
      assert.equal(b.kind,id);
      if(b.home) {
        const {x,z}=b.home;
        const point={x,z,elevation:world.baseElevation+(world.sampleWaterLevel(x,z)??world.sampleHeight(x,z)),region:regionAt(x,z)};
        assert.ok(point.elevation>=entry.min && point.elevation<=entry.max,'Elevation outside configured range');
        assert.ok(entry.months?.includes(study.month)??true);
        if(entry.sites.some(s=>s.includes('Llaviucu') || s.includes('Toreadora')) &&
          !(point.region && entry.sites.some(s=>s.includes(point.region)))) console.log('Alternate region',id,point);
      }
      const view=birds.viewing(b);
      birds.pin(b);
      if (id==='gull') {
        assert.equal(b.mode,'water');
        assert.ok(b.pose.hideLegs);
      }
      if (id==='turquoise-jay'||id==='andean-guan') {
        const elevation=world.baseElevation+world.sampleHeight(b.x,b.z);
        assert.ok(elevation>=entry.min && elevation<=entry.max,'Trail habitat outside range');
      }
      const state=b.slot?.treeName??b.slot?.kind??b.mode;
      tally[state]=(tally[state]??0)+1;
      for (let j=0;j<30;j++) {
        climate.livingSky.cover=b.slot?.bark && j<16 ? .87 : 0;
        const anchor=new Vector3(b.x,b.y+view.height,b.z);
        camera.position.copy(anchor).add(new Vector3(view.camera,.24*view.camera,.25*view.camera));
        camera.lookAt(anchor); camera.updateMatrixWorld();
        birds.update(1/30,j/30,{observer,camera,atmosphere,height:800});
        assert.ok(birds.alive(b) && [b.x,b.y,b.z,b.heading].every(Number.isFinite),'Lost the guided subject');
        if (b.slot?.bark && j===15) {
          assert.equal(b.act,'shelter');
          assert.equal(b.tp.cling,1,'Keep feet and tail braced in rain');
          sheltered++;
        }
        if (b.slot?.bark && j===29) assert.notEqual(b.act,'shelter','Resume activity after rain');
        if (j===0) {
          const subject=[...fieldSubjects({lagoon,wildlife:birds,camera})].find(s=>s.animal===b);
          assert.ok(subject,'Live subject missing from field photo candidates');
          assert.equal(subject.species.id,id);
          const area=photoRegion(subject,camera,{x:0,y:0,width:1,height:1});
          assert.ok(area && Number.isFinite(area.rx) && area.rx>.025,'Outside a photograph');
        }
      }
      seen.add(id); zones[zone]=(zones[zone]??0)+1;
    } catch(error) { failed.push(entry.id); console.error(entry.id,error.stack); }
    finally {climate.livingSky.cover=0;birds.pin(null);study?.remove?.();}
  }
  console.log('Guided watches:',seen.size,'of',birdGuide.length,'with',checked,'validated cells',zones,tally);
  assert.deepEqual(failed,[]);
  assert.equal(seen.size,145);
  assert.equal(checked,426);
  assert.ok(sheltered>0,'No bark perches tested in rain');
  assert.ok([...birds.birds].every(b=>b.source!=='study'),'Leftover guided birds');
  assert.ok(birds.birds.size<=(software?18:60),'Exceeded active bird limit');
  // Visit each site without prepareStudy, find or the placement tool.
  // The condor moves with the thermals and has no fixed atlas marker.
  const homes=new Set(Object.values(studySites).map(([cell])=>cell.join(',')));
  assert.equal(homes.size,142);
  const visits=explore ? birdGuide : [40,66,100].map(n=>birdGuide[n-1]);
  const absent=[];
  for (const entry of visits) {
    const {id,months,nocturnal}=entry;
    const point=id==='condor'?{x:2890,z:-2260}:localWatchSite(world,entry);
    assert.ok(point,'No habitat suggestion for '+id);
    const {x,z}=point;
    const local=createWildlife(scene,world,{software,lagoonAt:lagoon.lagoonAt,month:months?.[0]??12});
    try {
      camera.position.set(x,(world.sampleWaterLevel(x,z)??world.sampleHeight(x,z))+1.85,z);
      local.update(0,0,{observer:camera.position,camera,atmosphere:nocturnal?'golden':'daylight',height:800});
      const resident=local.targets(camera.position).find(t=>t.kind===id &&
        t.source!=='study' && t.source!=='lab' && (t.isSoarer || Math.hypot(t.x-x,t.z-z)<180));
      if (!resident) absent.push(id);
      assert.ok(local.birds.size<=(software?18:60));
      assert.equal(local.diagnostics().condors.length,1);
      if (entry.number%25===0 && explore) console.log('Checked ordinary visits through',entry.number);
    } finally {local.dispose();}
  }
  console.log('Found during free exploration:',visits.length-absent.length,'of',visits.length);
  assert.deepEqual(absent,[]);
} finally { birds.dispose(); world.dispose(); }
