import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Color, Scene, Vector3 } from '../vendor/three.module.js';
import { SPECIES, createBird, neutralPose } from '../js/birds.js';
import { createWildlife } from '../js/wildlife.js';
import { world, POND } from '../js/bird-valley.js';
import profiles from '../js/avifauna/water.js';
import { birdById, fitsRange, regionAt } from '../js/avifauna/guide.js';

const birds = profiles(SPECIES);

function bounds(bird) {
  bird.group.updateMatrixWorld(true);
  const box = new Box3();
  bird.group.traverseVisible(part => {
    if (part.isMesh) box.expandByObject(part,true);
  });
  return box;
}

function mesh(bird, name) {
  return bird.group.getObjectByName(name).children[0].geometry;
}

test('lake, shore and stream species keep their ETAPA identities and seasonal limits', () => {
  assert.deepEqual(Object.values(birds).map(sp => sp.guide), [3,4,5,18,19,20,21,92,108]);
  for (const [id, sp] of Object.entries(birds)) {
    assert.equal(SPECIES[id].latin, sp.latin);
    assert.equal(SPECIES[id].guide, sp.guide);
    assert.ok(sp.name && sp.local && sp.notes, id);
  }
  assert.deepEqual(birds['spotted-sandpiper'].months, [12,1,2,3,4]);
  assert.deepEqual(birds['bairds-sandpiper'].months, [9,10,11]);
  assert.equal(birds['night-heron'].nocturnal,true);
  for (const id of ['black-phoebe','white-capped-dipper']) assert.equal(birds[id].zone,'stream');
  assert.equal(birds['yellow-billed-pintail'].dabbles,true);
  assert.equal(birds['andean-duck'].dabbles,false);
  for (const id of ['andean-duck','andean-coot']) assert.equal(birds[id].dives,true);
});

test('the Llaviucu night-heron exception is limited to the valley and dusk', () => {
  const lake={x:11411.7,z:4914.9,elevation:3146,region:regionAt(11411.7,4914.9)};
  const evening={dusk:true,month:12};
  const visitor=birdById.get('night-heron');
  assert.ok(fitsRange(visitor,lake,evening));
  assert.ok(!fitsRange(visitor,lake,{...evening,dusk:false}));
  assert.ok(!fitsRange(visitor,{...lake,region:''},evening));
  assert.ok(!fitsRange(visitor,{...lake,elevation:3800},evening));
  const spotted=birdById.get('spotted-sandpiper'), bairds=birdById.get('bairds-sandpiper');
  assert.ok(fitsRange(spotted,lake,evening));
  assert.ok(!fitsRange(spotted,{...lake,elevation:3800},evening));
  assert.ok(!fitsRange(bairds,lake,evening));
  assert.ok(fitsRange(bairds,{...lake,elevation:3800},{month:10,dusk:false}));
});

test('water, shoreline and running-water encounters choose distinct sites and actions', () => {
  const valley={...world,streams:{contains:(x,z)=>Math.abs(z-32)<1.5}};
  const wildlife=createWildlife(new Scene(),valley,{autoPopulate:false,condors:false});
  try {
    const cell={props:[],birds:[]};
    const spawn=(id,x,z)=>wildlife.spawnGroup(id,x,z,{rng:()=>.09,cell});
    for (const [index,id] of ['andean-coot','andean-duck','yellow-billed-pintail'].entries()) {
      assert.equal(spawn(id,-34,-2).length,0);
      const [bird]=spawn(id,POND.x+(index-1)*5,POND.z);
      assert.equal(bird.mode,'water');
      assert.ok(wildlife.trigger(bird,id==='yellow-billed-pintail'?'dabble':'dive'));
    }
    assert.equal(spawn('spotted-sandpiper',-12,-8).length,0);
    assert.ok(spawn('spotted-sandpiper',30,14).length);
    assert.deepEqual(cell.props.map(m=>m.name),['Bank shingle']);
    assert.equal(spawn('white-capped-dipper',30,14).length,0);
    const [dipper]=spawn('white-capped-dipper',-10,34);
    assert.equal(dipper.mode,'perch');
    assert.equal(dipper.slot.treeName,'stream boulder');
    assert.ok(dipper.z<dipper.slot.rootZ,'the perch overhangs the stream side of the rock');
    assert.deepEqual(cell.props.map(m=>m.name),['Bank shingle','Stream bank boulder']);
    const initialProps=cell.props.slice();
    const [phoebe]=spawn('black-phoebe',-16,34);
    assert.equal(phoebe.slot.kind,'rock');
    assert.equal(phoebe.slot.id,'rock:0');
    assert.deepEqual(cell.props,initialProps,'use the natural boulder when it is within reach');
  } finally {
    wildlife.dispose();
  }
});

test('all 12 plumages have correctly scaled, finite, reusable rig geometry', () => {
  let count=0;
  for (const [id,sp] of Object.entries(birds)) for (let v=0; v<(sp.variants?.length ?? 1); v++) {
    const bird=createBird(id,v);
    count++;
    const box=bounds(bird);
    const length=box.max.z-box.min.z;
    assert.ok(Math.abs(length-sp.length)<.003, id+' bill-to-tail length '+length);
    assert.ok(Math.abs(box.min.y)<.001,id+' foot contact');
    assert.equal(mesh(bird,'Head'),mesh(createBird(id,v),'Head'));
    let triangles=0;
    bird.group.traverse(node => {
      if (!node.isMesh) return;
      const {geometry:g}=node;
      triangles+=g.index.count/3;
      for (const field of ['position','color','normal']) assert.ok(g.attributes[field].array.every(Number.isFinite),id+' '+field);
    });
    assert.ok(triangles<5000, id+' triangles '+triangles);
    const folded=bird.group.getObjectByName('Folded wings');
    assert.equal(folded.visible,true);
    bird.apply({...neutralPose(),fold:0,legTuck:1,headYaw:.25});
    assert.equal(folded.visible,false);
    assert.ok(bounds(bird).getSize(new Vector3()).x > sp.halfSpan*1.9,id+' extended wings');
    if (sp.swimmer) {
      bird.apply({...neutralPose(),bodyPitch:sp.stance,hideLegs:1});
      bird.group.position.y=sp.body[1]*sp.float-bird.restBodyY;
      const floating=bounds(bird);
      assert.ok(floating.min.y<0 && floating.max.y>0,id+' waterline');
      const head=new Box3().setFromObject(bird.group.getObjectByName('Head'), true);
      assert.ok(head.max.y > sp.body[1],id+' head above surface');
    }
  }
  assert.equal(count,12);
});

test('identification cues are baked into the model seen by the field camera', () => {
  const shields = new Set();
  for (let i=0; i<3; i++) {
    const coot=createBird('andean-coot',i);
    shields.add(coot.profile.shield);
    const color=new Color(coot.profile.shield);
    const shield=mesh(coot,'Head').attributes.color;
    let matches=0;
    for (let k=0;k<shield.count;k++) if (new Color().fromBufferAttribute(shield,k).getHex()===color.getHex()) matches++;
    assert.ok(matches>20,'coot shield '+i);
    assert.ok(mesh(coot,'Leg').attributes.position.count > mesh(createBird('andean-duck'),'Leg').attributes.position.count);
  }
  assert.equal(shields.size,3);
  const drake=createBird('andean-duck'),hen=createBird('andean-duck',1);
  assert.notEqual(drake.profile.beak.color,hen.profile.beak.color);
  assert.ok(drake.group.getObjectByName('Tail').rotation.x < -.9,'stiff tail');
  const bairds=createBird('bairds-sandpiper');
  const partBox=name=>new Box3().setFromObject(bairds.group.getObjectByName(name),true);
  assert.ok(partBox('Folded wings').max.z > partBox('Tail').max.z+.01,'primaries overhang tail');
});

test('the primary feather fan stays attached to the wrist through flapping and folding', () => {
  const point=new Vector3();
  for (const id of Object.keys(birds)) {
    const bird = createBird(id);
    for (const fold of [0,.45,.78]) for (const wingPhase of [0,1.5,3.7,5.3]) {
      bird.apply({...neutralPose(),fold,wingPhase,flapAmp:.8});
      bird.group.updateMatrixWorld(true);
      for (const name of ['Left wing','Right wing']) {
        const wing=bird.group.getObjectByName(name);
        const inner=wing.getObjectByName('Inner wing'),outer=wing.getObjectByName('Outer wing');
        const surface=mesh=>mesh.geometry.attributes.position;
        const joint=surface(inner).count-5;
        for (let j=0;j<5;j++) {
          point.fromBufferAttribute(surface(inner),joint+j).applyMatrix4(inner.matrixWorld);
          const seam=new Vector3().fromBufferAttribute(surface(outer),6*j).applyMatrix4(outer.matrixWorld);
          assert.ok(point.distanceTo(seam)<1e-6,id+' '+name+' wrist '+j);
        }
      }
    }
  }
});
