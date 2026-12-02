import * as THREE from '../vendor/three.module.js';

// Procedural characters share the world's metre scale. Their local forward is -Z.
// The condor origin is its torso; the hiker origin is the soles of its boots.
const TAU = Math.PI * 2;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const damp = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const X_AXIS = new THREE.Vector3(1, 0, 0);

function material(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: .82, metalness: 0, ...extra });
}
function mesh(parent, geometry, mat, name, position = [0, 0, 0], scale = null) {
  const object = new THREE.Mesh(geometry, mat);
  object.name = name;
  object.position.set(...position);
  if (scale) object.scale.set(...scale);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}
function lifecycle(group) {
  let disposed = false;
  const geometries = new Set(), materials = new Set();
  let triangles = 0, meshes = 0;
  group.traverse(object => {
    if (!object.isMesh) return;
    meshes++;
    geometries.add(object.geometry);
    for (const mat of Array.isArray(object.material) ? object.material : [object.material]) materials.add(mat);
    triangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3;
  });
  return {
    stats: { meshes, triangles, geometries: geometries.size, materials: materials.size },
    isDisposed: () => disposed,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const geometry of geometries) geometry.dispose();
      for (const mat of materials) mat.dispose();
      group.removeFromParent();
    },
  };
}

// A small lenticular feather, thick enough to read from either side. Five stations
// make a rounded shoulder, a gently curved vane, and a pointed free tip.
function featherGeometry(length, width, bend = .025) {
  const stations = [[0,.27], [.16,.79], [.48,1], [.79,.74], [1,.025]];
  const vertices = [], indices = [];
  for (let side = 0; side < 2; side++) {
    for (const [t, breadth] of stations) {
      const center = Math.sin(t * Math.PI) * bend;
      const y = Math.sin(t * Math.PI) * .014 + t * t * .028;
      for (let rib = 0; rib < 3; rib++) {
        const x = center + (rib - 1) * width * breadth * .5;
        vertices.push(x, y + (side ? -.006 : (rib === 1 ? .013 : .002)), length * t);
      }
    }
  }
  const rows = stations.length, layer = rows * 3;
  for (let row = 0; row < rows - 1; row++) for (let col = 0; col < 2; col++) {
    const a = row * 3 + col, b = a + 1, c = a + 3, d = c + 1;
    indices.push(a,c,b, b,c,d, layer+a,layer+b,layer+c, layer+b,layer+d,layer+c);
  }
  for (const col of [0,2]) for (let row = 0; row < rows - 1; row++) {
    const a = row * 3 + col, b = a + 3;
    if (col === 0) indices.push(a,layer+a,b, b,layer+a,layer+b);
    else indices.push(a,b,layer+a, b,layer+b,layer+a);
  }
  for (const row of [0, rows - 1]) for (let col = 0; col < 2; col++) {
    const a = row * 3 + col, b = a + 1;
    if (row === 0) indices.push(a,b,layer+a, b,layer+b,layer+a);
    else indices.push(a,layer+a,b, b,layer+a,layer+b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
function feather(parent, start, end, width, mat, name, bend = .025) {
  const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end), direction = b.sub(a);
  const object = mesh(parent, featherGeometry(direction.length(), width, bend), mat, name, start);
  object.quaternion.setFromUnitVectors(Z_AXIS, direction.normalize());
  object.userData.restQuaternion = object.quaternion.clone();
  return object;
}

// Cambered inner/outer wing surfaces. Geometry is mirrored in its vertices rather
// than by negative object scale, so CPU and WebGL normal directions agree.
function wingGeometry(stations, side) {
  const positions = [], indices = [], rows = stations.length;
  for (let layer = 0; layer < 2; layer++) for (const [x, leading, trailing, camber] of stations) {
    positions.push(side*x, layer ? -.008 : 0, leading);
    positions.push(side*x, layer ? -.014 : camber, (leading+trailing)*.5);
    positions.push(side*x, layer ? -.006 : .004, trailing);
  }
  const layer = rows * 3;
  const tri = (a,b,c) => side > 0 ? indices.push(a,b,c) : indices.push(a,c,b);
  for (let row = 0; row < rows-1; row++) for (let col = 0; col < 2; col++) {
    const a=row*3+col,b=a+1,c=a+3,d=c+1;
    tri(a,b,c);tri(b,d,c);tri(layer+a,layer+c,layer+b);tri(layer+b,layer+c,layer+d);
  }
  for(let row=0;row<rows-1;row++) for(const col of [0,2]) {
    const a=row*3+col,b=a+3;
    if(col===0){tri(a,b,layer+a);tri(b,layer+b,layer+a);}
    else{tri(a,layer+a,b);tri(b,layer+a,layer+b);}
  }
  for(const row of [0,rows-1]) for(let col=0;col<2;col++) {
    const a=row*3+col,b=a+1;
    if(row===0){tri(a,layer+a,b);tri(b,layer+a,layer+b);}
    else{tri(a,b,layer+a);tri(b,layer+b,layer+a);}
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return geometry;
}

export function createCondor() {
  const group=new THREE.Group();group.name='Andean condor';group.userData.character='condor';
  const rig=new THREE.Group();rig.name='Condor animated rig';group.add(rig);
  const plumage=material('#24282b'), coverts=material('#343b3e'), flightFeather=material('#1e2427');
  const featherEdge=material('#41494b'), white=material('#e6e0cb'), ivory=material('#c7b58f');
  const skin=material('#965e50'), beak=material('#a18c70'), eye=material('#11191c',{roughness:.28});
  const sphere=new THREE.SphereGeometry(1,12,8), smallSphere=new THREE.SphereGeometry(1,8,6);
  mesh(rig,sphere,plumage,'Deep feathered breast',[0,-.035,.025],[.18,.20,.38]);
  mesh(rig,sphere,coverts,'Scapular mantle',[0,.10,-.025],[.195,.135,.29]);
  mesh(rig,smallSphere,plumage,'Tapered rump',[0,-.015,.32],[.135,.11,.22]);

  const headRig=new THREE.Group();headRig.name='Head and neck';headRig.position.set(0,.04,-.32);rig.add(headRig);
  const neck=mesh(headRig,smallSphere,skin,'Bare neck',[0,.015,-.10],[.077,.085,.16]);
  neck.rotation.x=-.10;
  mesh(headRig,new THREE.TorusGeometry(.088,.032,5,16),white,'White neck ruff',[0,.015,-.005]);
  // Feather tips break up the collar's circular outline.
  for(let i=0;i<7;i++){
    const a=i/7*TAU;
    const tuft=mesh(headRig,smallSphere,white,'Ruff feather',[Math.cos(a)*.081,.015+Math.sin(a)*.081,.002],[.032,.035,.052]);
    tuft.rotation.z=a;
  }
  mesh(headRig,smallSphere,skin,'Condor head',[0,.035,-.245],[.078,.078,.115]);
  mesh(headRig,smallSphere,beak,'Hooked beak base',[0,.015,-.347],[.046,.044,.078]);
  const hookCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(0,.012,-.375),new THREE.Vector3(0,-.012,-.41),new THREE.Vector3(0,-.051,-.405)]);
  mesh(headRig,new THREE.TubeGeometry(hookCurve,5,.018,5,false),ivory,'Beak hook');
  for(const side of [-1,1]){
    mesh(headRig,smallSphere,eye,'Dark eye',[side*.071,.058,-.269],[.011,.013,.013]);
  }

  const tail=new THREE.Group();tail.name='Steering tail';tail.position.set(0,-.025,.30);rig.add(tail);
  for(let i=0;i<7;i++){
    const t=(i-3)/3;
    feather(tail,[t*.036,0,.035],[t*.19,-.018,.47-Math.abs(t)*.06],.086,i%2?flightFeather:coverts,'Tail feather',t*.014);
  }
  // Feet remain tucked close beneath the tail during flight.
  for(const side of [-1,1]){
    const foot=mesh(rig,smallSphere,skin,'Tucked foot',[side*.072,-.17,.25],[.029,.025,.075]);foot.rotation.x=.4;
  }

  const wings=[];
  for(const side of [-1,1]){
    const shoulder=new THREE.Group();shoulder.name=side<0?'Left shoulder':'Right shoulder';shoulder.position.set(side*.135,.065,-.10);rig.add(shoulder);
    mesh(shoulder,wingGeometry([[0,-.15,.29,.035],[.22,-.19,.35,.057],[.48,-.155,.37,.055],[.70,-.07,.29,.026]],side),plumage,'Broad inner wing');
    // The trailing secondaries form a scalloped wing edge.
    for(let i=0;i<7;i++){
      const x=.13+i*.082;
      feather(shoulder,[side*x,.013,.18],[side*(x+.018),.005,.40-i*.011],.092,i%2?coverts:flightFeather,'Secondary feather',side*.01);
    }
    // Adult-style pale upper-wing coverts, grouped as overlapping short feathers.
    for(let i=0;i<6;i++){
      const x=.20+i*.075;
      feather(shoulder,[side*x,.060,.015],[side*(x+.035),.037,.275-i*.002],.085,white,'Pale upper-wing covert',side*.005);
    }
    const elbow=new THREE.Group();elbow.name=side<0?'Left outer wing':'Right outer wing';elbow.position.set(side*.67,.006,.005);shoulder.add(elbow);
    mesh(elbow,wingGeometry([[0,-.085,.275,.035],[.24,-.065,.275,.035],[.44,-.025,.245,.025],[.54,.005,.17,.008]],side),coverts,'Outer wing');
    const fingers=[];
    const primaryShape=[
      [.40,-.045,.86,-.12,.077],
      [.46,.017,.90,.015,.084],
      [.49,.082,.88,.16,.091],
      [.48,.146,.82,.30,.095],
      [.44,.212,.75,.42,.096],
      [.38,.264,.65,.50,.092],
      [.30,.285,.54,.51,.085],
    ];
    for(let i=0;i<primaryShape.length;i++){
      const [bx,bz,tx,tz,width]=primaryShape[i];
      fingers.push(feather(elbow,[side*bx,.012,bz],[side*tx,.035+Math.sin(i)*.007,tz],width,i===0?featherEdge:flightFeather,'Splayed primary feather',side*.02));
    }
    wings.push({side,shoulder,elbow,fingers});
  }
  const life=lifecycle(group), flexQuaternion=new THREE.Quaternion();
  let phase=0,flightTime=0,flapBlend=0,previousCruising=false,amplitude=0;
  group.userData.motionState='Paused';group.userData.flapAmount=0;
  function update(dt, elapsed, state={}) {
    if(life.isDisposed())return {motionState:'Paused',flapAmount:0};
    dt=clamp(Number(dt)||0,0,.1);
    const cruising=!!state.cruising, reduced=!!state.reducedMotion;
    const climb=Number(state.climb)||0, pitch=clamp(Number(state.pitch)||0,-1.3,1.3), bank=clamp(Number(state.bank)||0,-.8,.8);
    if(cruising&&!previousCruising)flightTime=0;
    if(cruising)flightTime+=dt;
    previousCruising=cruising;
    const deliberate=!!state.flap||!!state.boost||climb>.1||pitch>.11;
    const periodic=cruising&&(flightTime%17<2.1);
    // Normal cruising is mostly soaring; a climb or an explicit flap uses wingbeats.
    const activeFlight=cruising||!!state.flap||Math.abs(climb)>.1;
    const wantsFlap=activeFlight&&(deliberate||(!reduced&&periodic));
    flapBlend=damp(flapBlend,wantsFlap?1:0,wantsFlap?5.5:2.6,dt);
    const frequency=state.boost?1.8:climb>.1||state.flap?1.55:1.32;
    phase+=dt*TAU*frequency;
    amplitude=damp(amplitude,reduced?.27:.62,4,dt);
    const flap=Math.sin(phase), fold=Math.max(0,Math.sin(phase+.35));
    const glideFlex=reduced?0:Math.sin((Number(elapsed)||0)*.86)*.012;
    for(const wing of wings){
      const {side,shoulder,elbow,fingers}=wing;
      shoulder.rotation.z=side*(.065+glideFlex+flapBlend*amplitude*flap)+bank*.052;
      shoulder.rotation.y=-side*(.012+flapBlend*.035*fold);
      shoulder.rotation.x=flapBlend*.035*Math.cos(phase);
      elbow.rotation.z=side*(.038+flapBlend*.13*Math.sin(phase-.45));
      elbow.rotation.y=-side*(.018+flapBlend*.17*fold);
      elbow.rotation.x=flapBlend*.075*Math.cos(phase-.3);
      for(let i=0;i<fingers.length;i++){
        const flex=(reduced?0:.010*Math.sin((Number(elapsed)||0)*1.7+i*.32))+flapBlend*.07*Math.sin(phase-.7-i*.10);
        fingers[i].quaternion.copy(fingers[i].userData.restQuaternion).multiply(flexQuaternion.setFromAxisAngle(X_AXIS,flex));
      }
    }
    rig.position.y=reduced?0:flapBlend*.022*Math.cos(phase);
    headRig.rotation.z=-bank*.12;headRig.rotation.x=-pitch*.08;
    tail.rotation.x=.025+pitch*.12+(reduced?0:flapBlend*.055*Math.sin(phase-.4));
    tail.rotation.y=-bank*.16;tail.rotation.z=bank*.13;
    const motionState=!activeFlight?'Paused':flapBlend>.35?'Flapping':'Soaring';
    group.userData.motionState=motionState;group.userData.flapAmount=flapBlend;
    return {motionState,flapAmount:flapBlend};
  }
  update(0,0,{});
  return {group,update,dispose:life.dispose,stats:{...life.stats,wingspanMetres:3.41}};
}

// A tapered, softly faceted jacket keeps the hiker readable at small screen sizes.
function jacketGeometry() {
  const rings=[[-.24,-.14,0],[-.245,-.15,.39],[-.18,-.125,.52]];
  const positions=[],indices=[];
  for(const [left,back,y] of rings){
    const right=-left,front=-back;
    positions.push(left,y,back,right,y,back,right,y,front,left,y,front);
  }
  for(let row=0;row<rings.length-1;row++)for(let i=0;i<4;i++){
    const a=row*4+i,b=row*4+(i+1)%4,c=a+4,d=b+4;indices.push(a,c,b,b,c,d);
  }
  indices.push(0,1,2,0,2,3,8,10,9,8,11,10);
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}

export function createHiker() {
  const group=new THREE.Group();group.name='Cajas hiker';group.userData.character='hiker';
  const hips=new THREE.Group();hips.name='Hiker hip rig';hips.position.y=.86;group.add(hips);
  const torso=new THREE.Group();torso.name='Hiker torso';torso.position.y=.095;hips.add(torso);
  const jacket=material('#346e69'), jacketDark=material('#27534f'), trousers=material('#726e59');
  const boots=material('#343b37'), sole=material('#222b27'), skin=material('#ba9274');
  const cap=material('#ddc69b'), pack=material('#b18d51'), strap=material('#40514b'), trim=material('#cdcdba');
  const sphere=new THREE.SphereGeometry(1,10,7), small=new THREE.SphereGeometry(1,8,6);
  mesh(hips,new THREE.BoxGeometry(.34,.17,.23),trousers,'Trouser waist',[0,.035,0]);
  mesh(torso,jacketGeometry(),jacket,'Trail jacket',[0,0,0]);
  const hem=mesh(torso,new THREE.BoxGeometry(.36,.055,.25),jacketDark,'Jacket hem',[0,.014,0]);
  mesh(torso,new THREE.BoxGeometry(.018,.38,.012),trim,'Jacket zipper',[0,.27,-.145]);
  mesh(torso,new THREE.CylinderGeometry(.064,.07,.09,8),skin,'Neck',[0,.555,0]);
  const head=mesh(torso,sphere,skin,'Hiker head',[0,.68,-.008],[.112,.135,.105]);
  mesh(torso,small,skin,'Nose',[0,.67,-.113],[.028,.025,.032]);
  for(const side of [-1,1])mesh(torso,small,skin,'Ear',[side*.109,.68,-.003],[.020,.034,.021]);
  const hat=mesh(torso,new THREE.SphereGeometry(1,10,5,0,TAU,0,Math.PI*.52),cap,'Trail cap',[0,.75,0],[.123,.075,.118]);
  mesh(torso,new THREE.BoxGeometry(.22,.018,.115),cap,'Cap brim',[0,.751,-.115]);
  // A rounded pack sits on +Z, the hiker's back, with two readable shoulder straps.
  mesh(torso,new THREE.BoxGeometry(.285,.38,.16),pack,'Backpack body',[0,.295,.20]);
  mesh(torso,sphere,pack,'Backpack lid',[0,.47,.20],[.15,.065,.085]);
  mesh(torso,new THREE.BoxGeometry(.19,.14,.035),jacketDark,'Backpack pocket',[0,.235,.293]);
  for(const side of [-1,1]){
    const shoulderStrap=mesh(torso,new THREE.BoxGeometry(.041,.42,.018),strap,'Pack shoulder strap',[side*.128,.31,-.151]);
    shoulderStrap.rotation.z=-side*.08;
  }
  mesh(torso,new THREE.BoxGeometry(.30,.035,.016),strap,'Chest strap',[0,.34,-.165]);
  const arms=[];
  for(const side of [-1,1]){
    const shoulder=new THREE.Group();shoulder.name=side<0?'Left arm':'Right arm';shoulder.position.set(side*.232,.43,0);torso.add(shoulder);
    const upper=mesh(shoulder,new THREE.CapsuleGeometry(.064,.17,3,7),jacket,'Upper sleeve',[0,-.13,0]);
    const elbow=new THREE.Group();elbow.position.y=-.255;elbow.name='Elbow';shoulder.add(elbow);
    mesh(elbow,new THREE.CapsuleGeometry(.052,.165,3,7),jacketDark,'Forearm sleeve',[0,-.12,0]);
    mesh(elbow,small,skin,'Hand',[0,-.267,-.003],[.044,.063,.045]);
    shoulder.rotation.z=side*.08;arms.push({side,shoulder,elbow});
  }
  const legs=[];
  const upperLength=.39,lowerLength=.40;
  for(const side of [-1,1]){
    const thigh=new THREE.Group();thigh.name=side<0?'Left leg':'Right leg';thigh.position.set(side*.105,0,0);hips.add(thigh);
    mesh(thigh,new THREE.CapsuleGeometry(.075,.24,3,7),trousers,'Trouser thigh',[0,-upperLength/2,0]);
    const knee=new THREE.Group();knee.position.y=-upperLength;knee.name='Knee';thigh.add(knee);
    mesh(knee,new THREE.CapsuleGeometry(.059,.28,3,7),trousers,'Trouser calf',[0,-lowerLength/2,0]);
    const ankle=new THREE.Group();ankle.position.y=-lowerLength;ankle.name='Ankle';knee.add(ankle);
    mesh(ankle,new THREE.BoxGeometry(.15,.048,.265),sole,'Boot sole',[0,-.074,-.057]);
    mesh(ankle,sphere,boots,'Hiking boot',[0,-.025,-.055],[.078,.073,.145]);
    mesh(ankle,new THREE.BoxGeometry(.09,.018,.065),trim,'Boot laces',[0,.03,-.095]);
    legs.push({side,thigh,knee,ankle,z:0,lift:0,startZ:0,startLift:0,y:0,toePitch:0});
  }
  const life=lifecycle(group);
  const soleDepth=.098;
  const legReach=upperLength+lowerLength-.005;
  let stridePhase=0, bodyMovement=0, gaitBlend=0, runBlend=0, strideSpeed=0, grade=0, wasMoving=false;

  function solveLeg(leg, z, y, anklePitch) {
    const reach=Math.hypot(z,y);
    const kneeAngle=-Math.acos(clamp((reach*reach-upperLength*upperLength-lowerLength*lowerLength)/(2*upperLength*lowerLength),-1,1));
    const upperAngle=Math.atan2(-z,-y)-Math.atan2(lowerLength*Math.sin(kneeAngle),upperLength+lowerLength*Math.cos(kneeAngle));
    leg.thigh.rotation.x=upperAngle;
    leg.knee.rotation.x=kneeAngle;
    leg.ankle.rotation.x=anklePitch-upperAngle-kneeAngle;
  }
  function update(dt,elapsed,state={}){
    if(life.isDisposed())return {motionState:'Standing',stridePhase};
    dt=clamp(Number(dt)||0,0,.1);
    const distance=Number.isFinite(state.distance)?Math.max(0,state.distance):null;
    const speed=Math.max(0,Number(state.speed)||((distance??0)/dt)||0);
    const travel=distance??speed*dt;
    const moving=!!state.moving&&travel>0&&dt>0;
    const reduced=!!state.reducedMotion;
    const gradeTarget=Number.isFinite(state.slope)?clamp(state.slope,-1.5,1.5):0;
    grade=dt>0?damp(grade,gradeTarget,20,dt):gradeTarget;
    const groundPitch=Math.atan(grade);
    const ankleHeight=soleDepth/Math.cos(groundPitch);
    bodyMovement=damp(bodyMovement,moving?1:0,10,dt);

    if(moving&&!wasMoving){
      gaitBlend=0;
      strideSpeed=speed;
      for(const leg of legs){
        leg.startZ=leg.z;
        leg.startLift=leg.lift;
      }
    }
    if(moving){
      gaitBlend=damp(gaitBlend,1,16,dt);
      strideSpeed=damp(strideSpeed,speed,10,dt);
    }
    const fastWalk=clamp((strideSpeed-2.25)/2.55,0,1);
    const runTarget=state.running?1:fastWalk*fastWalk*(3-2*fastWalk);
    runBlend=damp(runBlend,moving?runTarget:0,7,dt);
    const stance=.64-.21*runBlend;
    const cycleLength=(.80+clamp((strideSpeed-1)*.27,0,.52)+.96*runBlend)*Math.cos(groundPitch);
    // During stance, the boot travels back at the same rate the hiker moves forward.
    // The pace slider also allows travel beyond human running speed. Cap visual
    // cadence there so the gait stays readable while the game still travels at that pace.
    if(moving)stridePhase=(stridePhase+Math.min(travel/cycleLength,3.25*dt)*TAU)%TAU;
    wasMoving=moving;

    const swingHeight=(.102+.10*runBlend)*(reduced?.78:1);
    const bounce=(.012+.034*runBlend)*(reduced?.3:1);
    let hipHeight=.875-.065*runBlend-bounce*(1-Math.cos(stridePhase*2))*.5*bodyMovement;
    for(const leg of legs){
      if(moving){
        const step=(stridePhase/TAU+(leg.side<0?.5:0))%1;
        let z=cycleLength*(step-stance*.5), lift=0;
        leg.toePitch=0;
        if(step>stance){
          const swing=(step-stance)/(1-stance);
          const arc=Math.sin(Math.PI*swing);
          // The tangent at each end matches the planted foot. Lift and toe pitch
          // return to the terrain plane before the next contact.
          const ease=swing*swing*(3-2*swing);
          z=cycleLength*(stance*(.5-ease)+(1-stance)*swing*(1-swing)*(1-2*swing));
          lift=swingHeight*arc**1.45;
          leg.toePitch=.24*Math.cos(Math.PI*swing)*arc**1.45*gaitBlend;
        }
        leg.z=THREE.MathUtils.lerp(leg.startZ,z,gaitBlend);
        leg.lift=THREE.MathUtils.lerp(leg.startLift,lift,gaitBlend);
      }else{
        // Keep the boot positions as the last elevated foot lowers to the trail.
        leg.lift=damp(leg.lift,0,18,dt);
        leg.toePitch=damp(leg.toePitch,0,18,dt);
      }
      leg.y=ankleHeight-grade*leg.z+leg.lift;
      // Lower the hips when either boot is farther downhill than a straight leg can reach.
      hipHeight=Math.min(hipHeight,leg.y+Math.sqrt(legReach*legReach-leg.z*leg.z));
    }
    hips.position.y=hipHeight;
    const armScale=reduced?.46:1;
    const breathe=reduced?0:Math.sin((Number(elapsed)||0)*1.55)*.0025*(1-bodyMovement);
    torso.rotation.x=-groundPitch*.37-(.035+.19*runBlend)*bodyMovement;
    torso.rotation.y=armScale*.065*Math.sin(stridePhase)*bodyMovement;
    torso.rotation.z=armScale*.025*Math.cos(stridePhase)*bodyMovement;
    torso.position.y=.095+breathe;
    for(const leg of legs)solveLeg(leg,leg.z,leg.y-hipHeight,groundPitch+leg.toePitch);
    for(const arm of arms){
      const t=stridePhase+(arm.side<0?Math.PI:0);
      const counterSwing=-Math.cos(t-.24);
      arm.shoulder.rotation.x=counterSwing*(.35+runBlend*.24)*bodyMovement*armScale;
      arm.shoulder.rotation.z=arm.side*(.07+.035*runBlend*bodyMovement);
      arm.elbow.rotation.x=.12+(.12+.70*runBlend+.14*counterSwing)*bodyMovement*armScale;
    }
    const motionState=bodyMovement<.05?'Standing':runBlend>.5?'Running':'Walking';
    group.userData.motionState=motionState;group.userData.stridePhase=stridePhase;
    return {motionState,stridePhase};
  }
  update(0,0,{moving:false,speed:0});
  return {group,update,dispose:life.dispose,stats:{...life.stats,heightMetres:1.78}};
}
