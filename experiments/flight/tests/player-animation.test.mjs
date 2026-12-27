import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONDOR_PERCH_OFFSET, createCondor, createHiker } from '../js/characters.js';
import { Box3, Quaternion, Vector3 } from '../vendor/three.module.js';

const dt = 1 / 60;
const bootPoint = new Vector3(0, -.024, 0);
const ankles = model => ['Left leg', 'Right leg'].map(name => model.group.getObjectByName(name).getObjectByName('Ankle'));
const soles = model => ankles(model).map(ankle => ankle.getObjectByName('Boot sole').localToWorld(bootPoint.clone()));

function takeSteps(model, speed, slope, running, count, distance = speed * dt) {
  const positions = [];
  for (let frame = 0; frame < count; frame++) {
    model.group.position.y += distance * slope;
    model.group.position.z -= distance;
    model.update(dt, frame * dt, { moving: true, speed, distance, slope, running });
    positions.push(soles(model));
  }
  return positions;
}

function assertContacts(positions, slope, minimum, maxSwing) {
  let contacts = 0;
  let peak = 0;
  const minClearance = -.002;
  for (let frame = 1; frame < positions.length; frame++) {
    positions[frame].forEach((foot, side) => {
      const prev = positions[frame - 1][side];
      const height = foot.y + slope * foot.z;
      assert.ok(height >= minClearance, `boot below trail by ${-height} m`);
      peak = Math.max(peak, height);
      if (Math.abs(height) < .001 && Math.abs(prev.y + slope * prev.z) < .001) {
        contacts++;
        assert.ok(foot.distanceTo(prev) < .003, `planted boot slid ${foot.distanceTo(prev)} m`);
      }
    });
  }
  assert.ok(contacts > minimum, `only ${contacts} grounded frames`);
  assert.ok(peak > .06 && peak < maxSwing, `swing clearance was ${peak} m`);
}

test('hiker plants the sole on level, uphill and downhill steps', () => {
  for (const slope of [0, .55, -.55, 1.45, -1.45]) {
    const hiker = createHiker();
    // Give the gait and grade a second to settle before measuring contact.
    const positions = takeSteps(hiker, 1.65, slope, false, 180).slice(60);
    assertContacts(positions, slope, 85, .25);
    hiker.dispose();
  }
});

test('hiker uses measured distance and articulates a faster gait', () => {
  const hiker = createHiker();
  // Simulated travel differs from wall time, so speed * dt would slide the foot.
  const positions = takeSteps(hiker, 7.20, 0, true, 180, 5.75 * dt).slice(60);
  assertContacts(positions, 0, 65, .25);
  assert.equal(hiker.group.userData.motionState, 'Running');
  const shoulder = hiker.group.getObjectByName('Left arm');
  assert.ok(shoulder.getObjectByName('Elbow').rotation.x > .6);
  hiker.dispose();
});

test('hiker settles into idle and keeps a readable cadence at the pace slider maximum', () => {
  const hiker = createHiker();
  takeSteps(hiker, 49.5, .55, true, 90);
  const phase = hiker.group.userData.stridePhase;
  const next = hiker.update(dt, 1.52, { moving: true, speed: 49.5, slope: .55, running: true });
  const advance = (next.stridePhase - phase + Math.PI * 2) % (Math.PI * 2);
  assert.ok(advance > .25 && advance < .36);
  for (let frame = 0; frame < 90; frame++) hiker.update(dt, frame * dt, { moving: false, slope: .55 });
  assert.equal(hiker.group.userData.motionState, 'Standing');
  assert.equal(hiker.group.userData.stridePhase, next.stridePhase);
  const ground = hiker.group.position.y + .55 * hiker.group.position.z;
  for (const foot of soles(hiker)) assert.ok(Math.abs(foot.y + .55 * foot.z - ground) < .001);
  hiker.dispose();
});

test('a stationary hiker looks with the neck and shoulders while both boots stay planted', () => {
  const hiker = createHiker();
  const before = soles(hiker);
  for (let frame = 0; frame < 36; frame++) hiker.update(dt, frame * dt, { lookYaw: .57, lookPitch: -.28 });
  assert.equal(hiker.group.userData.motionState, 'Observing');
  assert.equal(hiker.group.rotation.y, 0);
  assert.ok(hiker.group.getObjectByName('Hiker torso').rotation.y < -.12);
  const neck = hiker.group.getObjectByName('Hiker neck');
  assert.ok(neck.rotation.y < -.28 && neck.rotation.x < -.16);
  soles(hiker).forEach((foot, side) => assert.ok(foot.distanceTo(before[side]) < .0001));
  hiker.dispose();
});

test('a sustained look takes two steps with one boot planted and the player origin fixed', () => {
  for (const [target, slope] of [[1.45, .18], [-1.45, 0]]) {
    const hiker = createHiker();
    const poses=[];
    let turningFrames=0;
    for (let frame=0; frame<100; frame++) {
      const motion = hiker.update(dt,frame*dt,{lookYaw:target+hiker.group.rotation.y,groundHeight:(_x,z)=>-slope*z});
      if (motion.motionState !== 'Turning') continue;
      turningFrames++;
      const points=soles(hiker);
      const orientations=ankles(hiker).map(ankle=>ankle.getWorldQuaternion(new Quaternion()));
      poses.push({points,orientations});
      const heights=points.map(foot=>foot.y+slope*foot.z);
      assert.ok(Math.min(...heights) > -.003);
      assert.ok(heights.some(height=>Math.abs(height)<.003),'both boots lifted together');
      assert.deepEqual(hiker.group.position.toArray(),[0,0,0]);
    }
    assert.ok(turningFrames>=42&&turningFrames<=45);
    assert.ok(Math.abs(hiker.group.rotation.y+Math.sign(target)*.82)<.001);
    for (let frame=1; frame<poses.length; frame++) {
      const {points,orientations}=poses[frame], prev=poses[frame-1];
      points.forEach((point,i)=>{
        if (Math.abs(point.y+slope*point.z)>.001||Math.abs(prev.points[i].y+slope*prev.points[i].z)>.001) return;
        assert.ok(point.distanceTo(prev.points[i])<.002,'support boot slid');
        assert.ok(orientations[i].angleTo(prev.orientations[i])<.035,'support boot swivelled');
      });
    }
    hiker.dispose();
  }
});

test('reduced motion and steep footing keep a large look above planted boots', () => {
  for (const context of [{reducedMotion:true},{groundHeight:(_x,z)=>-z}]) {
    const hiker = createHiker();
    for (let frame=0; frame<90; frame++) hiker.update(dt,frame*dt,{lookYaw:1.45,...context});
    assert.equal(hiker.group.userData.motionState,'Observing');
    assert.equal(hiker.group.rotation.y,0);
    for (const foot of soles(hiker)) {
      const floor=context.groundHeight?.(foot.x,foot.z) ?? 0;
      assert.ok(Math.abs(foot.y-floor)<.001);
    }
    hiker.dispose();
  }
});

test('an interrupted turn lowers the lifted boot and leaves the hiker facing in place', () => {
  const hiker = createHiker();
  for (let frame=0; frame<32; frame++) hiker.update(dt,frame*dt,{lookYaw:1.45+hiker.group.rotation.y});
  const facing=hiker.group.rotation.y;
  assert.equal(hiker.group.userData.motionState,'Turning');
  for (let frame=0; frame<45; frame++) hiker.update(dt,frame*dt,{});
  assert.equal(hiker.group.userData.motionState,'Standing');
  assert.equal(hiker.group.rotation.y,facing);
  for (const foot of soles(hiker)) assert.ok(Math.abs(foot.y)<.001);
  hiker.dispose();
});

test('lowering a field camera keeps the prop in the hands and returns to the same idle stance', () => {
  const hiker = createHiker();
  const prop = hiker.group.getObjectByName('Handheld field camera');
  const shoulders = ['Left arm', 'Right arm'].map(name => hiker.group.getObjectByName(name));
  const startShoulders = shoulders.map(arm => arm.quaternion.clone());
  const startFeet = soles(hiker);
  assert.equal(prop.visible, false);
  hiker.lowerFieldCamera();
  for (let frame=0;frame<12;frame++) {
    assert.equal(hiker.update(dt,frame*dt,{canLowerCamera:true}).motionState,'Lowering camera');
    assert.equal(prop.visible,true);
    shoulders.forEach((arm,i)=>{
      const grip=prop.localToWorld(new Vector3(i===0?-.092:.092,-.023,.005));
      const hand=arm.getObjectByName('Hand').getWorldPosition(new Vector3());
      assert.ok(grip.distanceTo(hand)<.004,`hand ${i} missed the prop at frame ${frame}`);
    });
  }
  const raised = prop.position.y;
  for (let frame=12;frame<40;frame++) hiker.update(dt,frame*dt,{canLowerCamera:true});
  assert.equal(prop.visible,true);
  assert.ok(raised-prop.position.y>.21);
  for (let frame=40;frame<75;frame++) hiker.update(dt,frame*dt,{canLowerCamera:true});
  assert.equal(prop.visible,false);
  assert.equal(hiker.group.userData.motionState,'Standing');
  shoulders.forEach((arm,i)=>assert.ok(arm.quaternion.angleTo(startShoulders[i])<.0001));
  soles(hiker).forEach((foot,i)=>assert.ok(foot.distanceTo(startFeet[i])<.0001));
  hiker.dispose();
});

test('camera lowering cancels for movement, reopened viewfinder, overlays, and reduced motion', () => {
  for (const interruptedBy of [{moving:true,speed:1}, {aiming:true}, {canLowerCamera:false}, {reducedMotion:true}]) {
    const hiker = createHiker();
    const prop = hiker.group.getObjectByName('Handheld field camera');
    hiker.lowerFieldCamera();
    hiker.update(dt,0,{canLowerCamera:true});
    assert.equal(prop.visible,true);
    hiker.update(dt,dt,{canLowerCamera:true,...interruptedBy});
    assert.equal(prop.visible,false);
    hiker.update(dt,dt*2,{canLowerCamera:true});
    assert.equal(prop.visible,false);
    hiker.lowerFieldCamera();
    hiker.update(dt,dt*3,{canLowerCamera:true});
    assert.equal(prop.visible,true);
    hiker.cancelCameraLowering();
    assert.equal(prop.visible,false);
    hiker.dispose();
  }
});

const phases = ['perched', 'prepare', 'launch', 'glide', 'approach', 'flare', 'touchdown', 'perched'];
const condorRig = condor => condor.group.getObjectByName('Condor animated rig');
const condorBounds = condor => new Box3().setFromObject(condorRig(condor), true);
const condorFeet = condor => ['Left condor foot', 'Right condor foot'].map(name => condor.group.getObjectByName(name));
const footPad = foot => foot.getObjectByName('Foot pad').localToWorld(new Vector3(0, -1, 0));
const shoulder = condor => condor.group.getObjectByName('Right shoulder');

function poseCondor(condor, phase, phaseProgress, extra = {}) {
  condor.update(dt, 0, { phase, phaseProgress, reducedMotion: true, ...extra });
}

test('condor grounds both feet and folds its wings clear of the surface', () => {
  const condor = createCondor();
  condor.group.position.y = CONDOR_PERCH_OFFSET;
  for (const phase of ['prepare', 'touchdown', 'perched']) {
    for (let frame = 0; frame <= 20; frame++) {
      poseCondor(condor, phase, frame / 20);
      for (const foot of condorFeet(condor)) assert.ok(Math.abs(footPad(foot).y) < .001);
      assert.ok(condorBounds(condor).min.y > -.003, `${phase} crossed the ground at ${frame / 20}`);
    }
  }
  const folded = condorBounds(condor).getSize(new Vector3()).x;
  poseCondor(condor, 'glide', 1);
  const spread = condorBounds(condor).getSize(new Vector3()).x;
  assert.ok(folded < 1, `folded span was ${folded}`);
  assert.ok(spread > 3.3 && spread < 3.55);
  for (const foot of condorFeet(condor)) assert.ok(footPad(foot).y > .24);
  condor.dispose();
});

test('condor handoff poses meet continuously', () => {
  const condor = createCondor();
  const wing = shoulder(condor);
  for (let i = 1; i < phases.length; i++) {
    poseCondor(condor, phases[i - 1], 1);
    const rotation = wing.quaternion.clone();
    const feet = condorFeet(condor).map(footPad);
    poseCondor(condor, phases[i], 0);
    assert.ok(wing.quaternion.angleTo(rotation) < .0001, `${phases[i - 1]} → ${phases[i]}`);
    condorFeet(condor).forEach((foot, side) => assert.ok(footPad(foot).distanceTo(feet[side]) < .001));
  }
  condor.dispose();
});

test('condor banks asymmetrically and reduced motion keeps the launch and glide poses', () => {
  const normal = createCondor(), reduced = createCondor();
  poseCondor(normal, 'soar', 1, { bank: .5 });
  const leftWing = normal.group.getObjectByName('Left shoulder');
  assert.ok(shoulder(normal).rotation.z + leftWing.rotation.z > .1);
  poseCondor(normal, 'dive', 1);
  assert.ok(Math.abs(shoulder(normal).rotation.y) > .25);
  let normalLow = Infinity, reducedLow = Infinity;
  for (let frame = 0; frame <= 90; frame++) {
    const progress = frame / 90;
    poseCondor(normal, 'launch', progress, { reducedMotion: false });
    poseCondor(reduced, 'launch', progress);
    normalLow = Math.min(normalLow, shoulder(normal).rotation.z);
    reducedLow = Math.min(reducedLow, shoulder(reduced).rotation.z);
  }
  assert.ok(normalLow < -.2 && reducedLow > -.06);
  assert.ok(shoulder(normal).quaternion.angleTo(shoulder(reduced).quaternion) < .0001);
  assert.equal(reduced.group.userData.motionState, 'Launching');
  normal.dispose();
  reduced.dispose();
});


test('condor eases from an interrupted landing back into flight', () => {
  const condor = createCondor();
  poseCondor(condor, 'flare', .73);
  const wing = shoulder(condor);
  const before = wing.quaternion.clone();
  poseCondor(condor, 'recover', 0);
  assert.ok(wing.quaternion.angleTo(before) < .0001);
  poseCondor(condor, 'recover', 1);
  const recovered = wing.quaternion.clone();
  poseCondor(condor, 'glide', 0);
  assert.ok(wing.quaternion.angleTo(recovered) < .0001);
  condor.dispose();
});

test('reaching a guided lookout takes two small steps into a relaxed stance', () => {
  for (const target of [-.5,0,.4]) {
    const hiker=createHiker();
    takeSteps(hiker,4.125,0,true,25);
    const root=hiker.group.position.clone();
    let turning=0;
    for(let frame=0;frame<72;frame++) {
      const pose=hiker.update(dt,frame*dt,{
        atLookout:true,lookYaw:target+hiker.group.rotation.y,groundHeight:()=>0
      });
      if (pose.motionState==='Turning') turning++;
      const heights=soles(hiker).map(p=>p.y);
      assert.ok(Math.min(...heights)>-.003 && heights.some(y=>Math.abs(y)<.003));
      assert.ok(hiker.group.position.equals(root));
    }
    assert.ok(turning>=42 && turning<=45);
    assert.ok(Math.abs(hiker.group.rotation.y+target)<.001);
    const [left,right]=soles(hiker);
    assert.ok(left.distanceTo(right)<.36);
    hiker.dispose();
  }
});
