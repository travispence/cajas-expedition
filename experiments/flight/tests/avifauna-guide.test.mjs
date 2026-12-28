import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {birdGuide,birdById,birdZones,fitsRange,regionAt,habitats} from '../js/avifauna/guide.js';
import {matchingEntries,entryLabel,rangeHint} from '../js/avifauna/index-entries.js';
import {studySites} from '../js/avifauna/study-sites.js';
import {mergeRecordings,notebookRecordings} from '../js/avifauna/recordings.js';
import {SPECIES,GUIDE_IDS,ORIGINAL_BIRDS,createFloweringShrub} from '../js/birds.js';
import {createNectarPlant} from '../js/avifauna/nectar.js';
import {createThicket} from '../js/avifauna/thickets.js';
import {fieldSubjects,viewfinderCandidates} from '../js/photo-wildlife.js';
import {Group,PerspectiveCamera,Vector3} from '../vendor/three.module.js';
import {notebookPlant} from '../botanical/plants.js';

test('the printed order, observation identities, models and habitat sets agree',()=>{
  assert.equal(birdGuide.length,145);
  assert.equal(birdById.size,145);
  assert.equal(new Set(birdGuide.map(b=>b.latin)).size,145);
  assert.equal(Object.keys(SPECIES).length-ORIGINAL_BIRDS.length,134);
  assert.equal(birdGuide.reduce((n,b)=>n+(SPECIES[b.id]?.variants?.length||1),0),177);
  const openings=new Set();
  for (const [i,b] of birdGuide.entries()) {
    assert.equal(b.number,i+1);
    assert.equal(b.id,GUIDE_IDS[i+1]);
    assert.equal(b.habitat,habitats[b.zone]);
    assert.ok(b.name && b.latin && b.local && b.notes && b.length>0 && b.min<b.max,b.id);
    assert.match(b.book,/ETAPA 2012/);
    assert.match(entryLabel(b),/^Nº [0-9]{3}$/);
    if (['turquoise-jay','andean-guan','condor'].includes(b.id)) {
      assert.equal(studySites[b.number],undefined);
      continue;
    }
    assert.ok(birdZones[b.zone].includes(b));
    const cells=studySites[b.number];
    assert.equal(new Set(cells.map(String)).size,3,b.id);
    assert.ok(!openings.has(String(cells[0])),b.id);
    openings.add(String(cells[0]));
  }
  assert.equal(openings.size,142);
  assert.deepEqual(birdGuide.filter(b=>b.adjusted).map(b=>b.number),[5,28,48,62,101,103,104,120]);
});

test('a suitable slope still needs the right elevation, season and light',()=>{
  const east={x:10940,z:4860,elevation:3150,forest:true};
  east.region=regionAt(east.x,east.z);
  assert.equal(east.region,'Llaviucu');
  assert.equal(regionAt(2890,-2260),'Toreadora');
  const night=birdById.get('night-heron');
  assert.equal(fitsRange(night,east,{dusk:true}),true);
  assert.equal(fitsRange(night,east,{dusk:false}),false);
  assert.equal(fitsRange(night,{...east,region:''},{dusk:true}),false);
  assert.equal(fitsRange(night,{...east,elevation:3700},{dusk:true}),false);
  const migrant=birdById.get('bairds-sandpiper');
  const site={...east,elevation:migrant.max};
  assert.equal(fitsRange(migrant,site,{month:9}),true);
  assert.equal(fitsRange(migrant,site,{month:5}),false);
  assert.match(rangeHint(migrant),/Sep, Oct, Nov/);
  const western=birdGuide.find(b=>b.sector==='west' && b.zone!=='flowers' && !b.nocturnal);
  assert.equal(fitsRange(western,{...east,elevation:western.max},{}),false);
  assert.equal(fitsRange(western,{...east,x:-10,elevation:western.max},{}),true);
});

test('the guide searches Spanish, scientific aliases, site names and personal notes without adding records',()=>{
  const pages=new Map();
  const results=(query,params={})=>matchingEntries({pages,query,...params}).map(b=>b.id);
  assert.deepEqual(results('tucan'),['mountain-toucan']);
  assert.deepEqual(results('Andigena hypoglauca'),['mountain-toucan']);
  assert.deepEqual(results('Cinclodes fuscus'),['cinclodes']);
  assert.ok(results('Llaviucu',{zone:'forest'}).includes('turquoise-jay'));
  assert.ok(!results('Llaviucu',{zone:'water'}).includes('turquoise-jay'));
  assert.equal(pages.size,0);
  const first={takenAt:1,place:'Toreadora'};
  pages.set('cinclodes',{id:'cinclodes',first,featured:first,note:'Al lado del mirador'});
  pages.set('plant:forest-fern',{id:'plant:forest-fern',name:'Forest fern',first,featured:first,last:{takenAt:2}});
  assert.deepEqual(results('mirador'),['cinclodes']);
  assert.deepEqual(results('cinclodes fuscus',{missing:true}),[]);
  assert.equal(results('',{missing:true}).length,144);
  assert.deepEqual(results('',{mine:true}),['plant:forest-fern','cinclodes']);
});

test('every unique file has a playable notebook option with a credit, including every species',async()=>{
  const base=new URL('../data/audio/',import.meta.url);
  const read=async f=>JSON.parse(await readFile(new URL(f,base),'utf8'));
  const m=mergeRecordings(await read('manifest.json'),await read('avifauna/catalog.json'));
  const files=new Set();
  for (const b of birdGuide) {
    const list=notebookRecordings(m,b.id,base);
    assert.ok(list.length,b.id);
    assert.equal(list.length,new Set(Object.values(m.birds[b.id]).flat().map(c=>c.file)).size);
    for (const c of list) {
      assert.ok(c.credit.page && c.credit.author && c.credit.license && c.title);
      assert.match(c.credit.licenseUrl,/^https:\/\/creativecommons\.org\/licenses\//);
      assert.ok(c.credit.edits);
      assert.ok(!files.has(c.url));
      files.add(c.url);
    }
  }
  assert.equal(files.size,330);
  assert.deepEqual(notebookRecordings(null,'teal',base),[]);
});

test('portrait focus keeps companions at the perch and excludes blurred background plants',()=>{
  const camera=new PerspectiveCamera(50,1,.05,300);
  camera.position.set(4,1,0);camera.lookAt(0,1,0);camera.updateMatrixWorld();
  const nearby=[0,-.4,-12,3].map(x=>({center:new Vector3(x,1,0)}));
  const options={camera,nearby,lagoon:{photoTargets:()=>[]}};
  assert.deepEqual([...fieldSubjects(options)],nearby);
  assert.deepEqual([...fieldSubjects({...options,focus:4})],nearby.slice(0,2));
});

test('a habitat shrub is a visible photographic subject and uses the existing page when available',()=>{
  const group=new Group(),camera=new PerspectiveCamera(50,1,.05,300);
  camera.position.set(0,1,4);camera.updateMatrixWorld();
  const opts={lagoon:{photoTargets:()=>[]},camera,wildlife:{enabled:true,targets:()=>[],group}};
  const plants=[createFloweringShrub(),...[3150,3550,3890].map(elevation=>createThicket(3,{elevation}))];
  for(const elevation of [3150,3890])for(let i=1;i<6;i++)plants.push(createNectarPlant(i,{elevation}));
  for(const {mesh} of plants) group.add(mesh);
  const subjects=[...fieldSubjects(opts)],ids=new Set(subjects.map(s=>s.species.id));
  assert.equal(ids.size,8);
  for(const id of ['plant:chuquiraga-shrub','plant:oreocallis-racemes','plant:brachyotum-bells']) assert.ok(ids.has(id));
  for(const {species,origin} of subjects) {
    assert.equal(origin,'Field');
    assert.equal(species.notes,notebookPlant(species.id).mark);
  }
  const bird={animal:{},species:{id:'teal'},center:new Vector3(0,1,0),radius:.3};
  const frame={x:0,y:0,width:1,height:1};
  assert.equal(viewfinderCandidates([...subjects,bird],camera,frame,bird.animal)[0].subject,bird);
  for (const m of group.children) m.visible=false;
  assert.equal([...fieldSubjects(opts)].length,0);
});
