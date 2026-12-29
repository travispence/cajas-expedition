import * as THREE from '../vendor/three.module.js';
import {alignBoot, clearJump, landingPoint} from './boot-contact.js';
import {createHikerRig, upperLength, lowerLength, halfStance, upperArmLength, forearmLength} from './hiker-rig.js';

// Procedural characters share the world's metre scale. Their local forward is -Z.
// The condor origin is its torso; the hiker origin is the soles of its boots.
const TAU = Math.PI * 2;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const damp = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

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

// A small lenticular feather, thick enough to read from either side. Six stations
// make a rounded shoulder, a gently curved vane, and a pointed free tip.
function featherGeometry(length, width, bend = .025) {
  const stations = [[0,.27], [.16,.79], [.48,1], [.79,.88], [.95,.55], [1,.06]];
  const vertices = [], indices = [], shades = [];
  for (let side = 0; side < 2; side++) {
    for (const [t, breadth] of stations) {
      const center = Math.sin(t * Math.PI) * bend;
      const y = Math.sin(t * Math.PI) * .014 + t * t * .028;
      for (let rib = 0; rib < 3; rib++) {
        const x = center + (rib - 1) * width * breadth * .5;
        const shade=(side ? .72 : [ .67,1.42,.93 ][rib])*(.74+.42*t);
        shades.push(shade*.94,shade,shade*1.04);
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
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
function feather(parent, start, end, width, mat, name, bend = .025) {
  const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end), direction = b.sub(a);
  const object = mesh(parent, featherGeometry(direction.length(), width, bend), mat, name, start);
  object.userData.shaft=direction.length();
  object.quaternion.setFromUnitVectors(Z_AXIS, direction.normalize());
  object.userData.restQuaternion = object.quaternion.clone();
  return object;
}

// Bake overlapping rows into a single draw per joint. The long primaries
// stay separate so that each tip can flex and fold against the bird.
function featherRow(parent, name, mat, count, shape, fit) {
  const positions=[], colors=[], indices=[];
  const point=new THREE.Vector3(), rotation=new THREE.Quaternion();
  for(let i=0;i<count;i++){
    const [root,tip,width,bend]=shape(i);
    const start=new THREE.Vector3(...root), axis=new THREE.Vector3(...tip).sub(start);
    const vane=featherGeometry(axis.length(),width,bend);
    rotation.setFromUnitVectors(Z_AXIS,axis.normalize());
    const offset=positions.length/3, {position,color}=vane.attributes;
    for(let j=0;j<position.count;j++){
      point.fromBufferAttribute(position,j).applyQuaternion(rotation).add(start);
      if(fit) fit(point);
      point.toArray(positions,positions.length);
      point.fromBufferAttribute(color,j).multiplyScalar(1-.12*(i%2)).toArray(colors,colors.length);
    }
    for(const index of vane.index.array) indices.push(index+offset);
    vane.dispose();
  }
  const row=new THREE.BufferGeometry();
  row.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  row.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  row.setIndex(indices);
  row.computeVertexNormals();
  mesh(parent,row,mat,name);
}

// Set the dorsal rows on the camber of their own wing segment. Without
// this the tips stand clear of the wing in the rear gliding view.
function upperRow(stations, clearance) {
  return p=>{
    const x=Math.abs(p.x);
    let i=1;
    while(i<stations.length-1&&x>stations[i][0])i++;
    const a=stations[i-1],b=stations[i];
    const t=clamp((x-a[0])/(b[0]-a[0]),0,1);
    const front=mix(a[1],b[1],t),rear=mix(a[2],b[2],t);
    const u=clamp((p.z-front)/(rear-front),0,1);
    const arc=2*Math.min(u,1-u)*mix(a[3],b[3],t);
    p.y=arc+.004*u+clearance+.27*p.y;
  };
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

// On terrain, set the torso origin this far above the contact point and keep
// the group's pitch and bank level. The animated rig carries the crouch and settle.
export const CONDOR_PERCH_OFFSET = .46;

const GLIDE = {
  elevation:.07, sweep:.02, chord:0, elbowElevation:.04, elbowSweep:.025, elbowChord:0,
  bodyPitch:0, bodyY:0, headPitch:0, headY:0, tailPitch:.025, fan:0, feet:0, fold:0,
};
const SOAR = { ...GLIDE, elevation:.125, elbowElevation:.095, fan:.36 };
const DIVE = { ...GLIDE, elevation:.005, sweep:.34, elbowSweep:.42, headPitch:.10, tailPitch:.02, fan:-.62 };
const APPROACH = { ...GLIDE, elevation:.17, chord:.11, elbowElevation:.08, headPitch:.11, tailPitch:.15, fan:.64, feet:.48 };
const FLARE = {
  ...APPROACH, elevation:.39, sweep:-.08, chord:.24, elbowElevation:.155, elbowSweep:.12,
  bodyPitch:.26, headPitch:-.21, tailPitch:.35, fan:1, feet:1,
};
const PERCH = {
  ...GLIDE, elevation:0, sweep:0, elbowElevation:0, elbowSweep:0,
  bodyPitch:.41, headPitch:-.33, headY:.022, tailPitch:.28, fan:-1, feet:1, fold:1,
};
const PREPARE = { ...FLARE, elevation:.50, sweep:.025, bodyPitch:.12, bodyY:-.047, headPitch:-.10, tailPitch:.20 };
const mix = THREE.MathUtils.lerp;
const ease = THREE.MathUtils.smoothstep;

// Cross sections along the condor's axis, in millimetres. Columns are
// back, centre height, half-width, half-height and the dorsal pigment.
function condorContour(rows,n=24,ruffle=0) {
  const colors=[],points=[],indices=[],tone=new THREE.Color();
  for(const [j,[z,y,w,h,ink]] of rows.entries())for(let i=0;i<n;i++){
    const a=TAU*i/n, x=Math.cos(a), top=Math.sin(a);
    const vane=ruffle*Math.sin(11*a+.64*j);
    points.push(.001*x*(w+vane),.001*(y+top*(h+vane)),.001*z);
    tone.set(ink).multiplyScalar(.935+.185*top+.043*Math.cos(j+i*4));
    tone.toArray(colors,colors.length);
    if(j){
      const k=j*n+i,l=j*n+(i+1)%n;
      indices.push(k-n,l-n,k,l-n,l,k);
    }
  }
  for(let i=1;i<n-1;i++)indices.push(0,i+1,i);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Two staggered rows of narrow white tips follow the continuous down
// under the collar. The nape is fuller than the throat.
function condorRuff() {
  const points=[],colors=[],indices=[];
  for(let row=0;row<2;row++)for(let feather=0;feather<23;feather++){
    const base=(feather+.5*row)*TAU/23;
    const root=points.length/3;
    const offset=.008*Math.sin(feather*7.3+row*.6);
    for(let j=0;j<=4;j++)for(let k=-1;k<=1;k++){
      const u=j*.25;
      const a=base+.215*k*(1-.55*u**4)+.092*u;
      const y=Math.sin(a),x=Math.cos(a);
      const r=.119+.035*u+.004*Math.sin(Math.PI*u)+offset*u+
        .007*row+.006*(1-Math.abs(k))+.014*y;
      const z=.046-.109*u+.041*row+.026*y+1.45*offset+.013*u*Math.abs(k);
      points.push(r*x,r*y,z);
      const gain=.58+.42*u+.065*Math.sin(feather)-.08*Math.abs(k);
      colors.push(gain,gain,gain);
      if(j&&k>-1){
        const m=root+3*j+k+1;
        indices.push(m-4,m-1,m,m-4,m,m-3);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// The resting condor carries the ivory bar diagonally along the flank.
// Fit each flight feather to the same curved envelope, retaining the
// original shoulder, wrist and independently flexing outermost fingers.
// At full tuck the joint frames are neutral. The rest target is expressed
// in each mesh's local coordinates so the very same vanes unfurl on launch.
function closeCondorWing(shoulder, side, fingers) {
  const folded=[];
  const p=new THREE.Vector3(), local=new THREE.Matrix4();
  shoulder.updateWorldMatrix(true,true);
  shoulder.traverse(m=>{
    if(!m.isMesh)return;
    const g=m.geometry, target=g.attributes.position.clone();
    const finger=fingers.indexOf(m);
    local.copy(m.matrixWorld).invert();
    for(let i=0;i<target.count;i++){
      p.fromBufferAttribute(g.attributes.position,i);
      if(finger>=0){
        // Stack the primaries lengthwise over the short fan. Their
        // root sockets have different angles and heights in free flight.
        const t=p.z/m.userData.shaft;
        const edge=finger/6;
        const y=.049-.102*edge-.055*t-side*p.x*.502;
        const z=.122+.043*edge+t*(.339-.125*edge);
        const x=.175-.126*t+.26*p.y-.012*edge-.015*edge*edge;
        p.set(side*x,y,z).applyMatrix4(local);
        target.setXYZ(i,p.x,p.y,p.z);
        continue;
      }
      p.applyMatrix4(m.matrixWorld);
      const u=clamp((side*p.x-.135)/1.57,0,1);
      const v=clamp((p.z+.289)/.672,0,1);
      const relief=p.y-.065;
      const z=-.221+.627*u+.114*v;
      const chord=.15+.85*Math.sqrt(Math.max(0,1-((u-.34)/.72)**2));
      const y=.088+.291*(v-.51)*chord-.142*u;
      const breadth=.207-.091*ease(z,.03,.541);
      const root=.66+.34*ease(u,0,.144);
      const x=(breadth*Math.sqrt(Math.max(.045,1-((y-.006)/.231)**2))+.39*relief)*root;
      p.set(side*x,y,z).applyMatrix4(local);
      target.setXYZ(i,p.x,p.y,p.z);
    }
    const temp=new THREE.BufferGeometry();
    temp.setAttribute('position',target);
    temp.setIndex(g.index);
    temp.computeVertexNormals();
    g.morphAttributes.position=[target];
    g.morphAttributes.normal=[temp.attributes.normal];
    m.updateMorphTargets();
    folded.push(m);
  });
  return folded;
}

export function createCondor() {
  const group=new THREE.Group();group.name='Andean condor';group.userData.character='condor';
  const rig=new THREE.Group();rig.name='Condor animated rig';group.add(rig);
  const plumage=material('#20222b'), coverts=material('#303745');
  const vane=color=>material(color,{vertexColors:true,roughness:.61});
  const flightFeather=vane('#222731'), slate=vane('#384354'), pearl=vane('#eee5cf');
  const featherEdge=vane('#414958'), white=material('#e6e0cb');
  const bareLeg=material('#746768'), eye=material('#11191c',{roughness:.28});
  const smallSphere=new THREE.SphereGeometry(1,8,6);
  const lacquer=material(0xffffff,{vertexColors:true,roughness:.78});
  mesh(rig,condorContour([
    [-348,42,62,77,0x1f2028],[-317,11,107,134,0x232532],
    [-245,-6,156,185,0x292c36],[-173,-5,181,218,0x292e3a],
    [-72,-8,199,232,0x292b37],[33,-13,196,226,0x222633],
    [127,-16,177,199,0x22242f],[211,-19,151,155,0x252a36],
    [292,-24,127,103,0x252932],[366,-19,105,59,0x242632],
    [401,-17,77,25,0x2e3442],[414,-17,0,0,0x2b3140],
  ],32,1.2),lacquer,'Deep feathered breast');
  featherRow(rig,'Mantle feathers',slate,7,i=>{
    const t=(i-3)/3;
    return [[t*.128,.219-t*t*.054,-.075],[t*.105,.025-t*t*.04,.376-.07*t*t],.084,t*.015];
  });
  const headRig=new THREE.Group();headRig.name='Head and neck';headRig.position.set(0,.04,-.32);rig.add(headRig);
  // Adult female. The crown is continuous with the bare neck. Slight
  // folds sit behind a darker cheek and the arch of the orbit.
  mesh(headRig,condorContour([
    [-92,-5,31,38,0x51484a],[-71,2,55,59,0x674d4c],
    [-50,6,67,69,0x7c5754],[-23,6,76,75,0x846158],
    [4,2,78,78,0x886357],[38,-5,75,78,0x745455],
    [67,-18,71,76,0x714f50],[79,-23,75,77,0x896159],
    [85,-25,72,74,0x704849],[96,-27,75,81,0x895955],
    [115,-29,76,86,0x956253],[123,-32,76,85,0x784844],
    [134,-36,78,94,0x8e574e],[157,-35,81,97,0x94574d],
    [177,-34,90,101,0x89534b],[209,-29,106,119,0x684649],
    [270,-23,99,116,0x412d38],
  ],24,.55),lacquer,'Condor head',[0,.042,-.239]);
  mesh(headRig,condorContour([
    [-72,0,94,109,0xb7b1a6],[-58,1,133,128,0xece9d7],
    [-29,4,143,151,0xdbd9cb],[0,5,158,161,0xf1ead7],
    [28,2,145,152,0xd4d3c9],[66,-3,125,130,0x9d9f9c],
  ],48,3),lacquer,'White neck ruff',[0,.007,-.006]);
  mesh(headRig,condorRuff(),pearl,'Ruff feathers',[0,.006,-.005]);
  // A long dusky cere runs into a pale keratin cap. The shorter
  // mandible sits just below the dark cutting edge of the upper jaw.
  mesh(headRig,condorContour([
    [-407,-38,1,2,0xa48560],[-408,-29,6,10,0xcdb98e],
    [-403,-10,13,18,0xead9b0],[-396,4,18,20,0xeee0b5],
    [-383,18,25,23,0xe6d3ac],[-367,25,30,24,0xdac7a0],
    [-359,26,32,24,0xa69782],[-348,29,35,24,0x60514e],
    [-322,33,41,27,0x574742],[-306,35,44,29,0x463c3b],
    [-283,35,39,26,0x534243],
  ],18),lacquer,'Beak hook');
  mesh(headRig,condorContour([
    [-390,-7,8,3,0xaf976c],[-378,-8,18,7,0xc8ae82],
    [-353,-7,28,12,0x8f7e67],[-342,-7,32,14,0x4c3b39],
    [-303,-8,41,19,0x403335],[-281,-12,47,21,0x5e4541],
  ],16),lacquer,'Hooked beak base');
  for(const side of [-1,1]){
    const orbit=mesh(headRig,condorContour([
      [-11,0,2,2,0x181a1c],[-10,0,6,6,0x17171b],
      [-9,0,7,7,0xb7492d],[-7,0,10,10,0xa53b28],
      [-6,0,11,11,0x361e1d],[-7,0,13,12,0x633e37],
      [-6,0,16,14,0x785248],[1,0,20,18,0x473236],
    ],18),lacquer,'Dark eye',[side*.075,.058,-.257]);
    orbit.rotation.y=-side*1.34;
    mesh(headRig,smallSphere,white,'Eye reflection',[side*.085,.062,-.258],[.0012,.0016,.0016]);
    const nare=mesh(headRig,smallSphere,eye,'Nostril',[side*.038,.035,-.332],[.002,.0048,.0104]);
    nare.rotation.y=side*.29;
  }

  const tail=new THREE.Group();tail.name='Steering tail';tail.position.set(0,-.025,.238);rig.add(tail);
  const tailFeathers=[];
  for(let i=0;i<12;i++){
    const t=(i-5.5)/5.5;
    tailFeathers.push(feather(tail,[t*.057,-.014*t*t,.007],[t*.19,-.037*t*t,.307-t*t*.032],.066,i%2?flightFeather:slate,'Tail feather',t*.014));
  }
  // The legs follow the torso, while the feet can stay on the ground as it settles.
  const legs=[];
  for(const side of [-1,1]){
    const thigh=mesh(group,smallSphere,plumage,'Feathered thigh');
    const tarsus=mesh(group,smallSphere,bareLeg,'Condor tarsus');
    const foot=new THREE.Group();foot.name=side<0?'Left condor foot':'Right condor foot';group.add(foot);
    mesh(foot,smallSphere,bareLeg,'Foot pad',[0,.003,0],[.034,.017,.035]);
    // Long middle toe and a shortened hallux. Thin, gently curved nails
    // belong to each toe instead of sitting on it as separate black beads.
    for(const toe of [-1,0,1]){
      const length=toe===0?1:.82;
      const claw=mesh(foot,condorContour([
        [-104,-13,.4,.5,0x241d1b],[-98,-9,3,4,0x29262a],
        [-88,-5,4,6,0x362d2c],[-81,-3,6,7,0x302722],
        [-79,-3,7,8,0x867372],[-67,-3,9,10,0x96807e],
        [-57,-4,8,8,0x685453],[-42,-2,9,10,0x8c7774],
        [-29,0,8,10,0x705d5a],[-19,1,11,12,0x95817a],[0,3,12,10,0x776465],
      ],8),lacquer,'Condor toe',[toe*.015,0,-.006],[1,1,length]);
      claw.rotation.y=-toe*.34;
    }
    mesh(foot,smallSphere,bareLeg,'Rear toe',[0,0,.032],[.011,.011,.031]);
    legs.push({side,thigh,tarsus,foot});
  }

  const wings=[];
  for(const side of [-1,1]){
    const shoulder=new THREE.Group();shoulder.name=side<0?'Left shoulder':'Right shoulder';shoulder.position.set(side*.135,.065,-.10);rig.add(shoulder);
    shoulder.rotation.order='YXZ';
    const arm=[[0,-.15,.29,.035],[.22,-.19,.35,.057],[.48,-.155,.37,.055],[.70,-.07,.29,.026]];
    mesh(shoulder,wingGeometry(arm,side),plumage,'Broad inner wing');
    featherRow(shoulder,'Secondary feathers',flightFeather,10,i=>{
      const x=.075+i*.063;
      return [[side*x,.022,.09],[side*(x+.042),.008,.475-i*.009],.105,side*.013];
    });
    featherRow(shoulder,'Pale upper-wing coverts',pearl,9,i=>{
      const x=.123+i*.062;
      const arc=Math.sin(i*.39);
      return [[side*x,.031,-.049+.03*arc],[side*(x+.063),.044,.31-i*.008+.054*arc],.118,side*.009];
    },upperRow(arm,.003));
    featherRow(shoulder,'Leading mantle',slate,9,i=>{
      const x=.078+i*.069;
      return [[side*x,.019,-.146+.009*i],[side*(x+.04),.076,.076-.031*Math.sin(.45*i)],.129,side*.009];
    },upperRow(arm,.006));
    const elbow=new THREE.Group();elbow.name=side<0?'Left outer wing':'Right outer wing';elbow.position.set(side*.67,.006,.005);shoulder.add(elbow);
    elbow.rotation.order='YXZ';
    const hand=[[0,-.085,.275,.035],[.24,-.065,.275,.035],[.44,-.025,.245,.025],[.54,.005,.17,.008]];
    mesh(elbow,wingGeometry(hand,side),coverts,'Outer wing');
    featherRow(elbow,'Wrist feathers',slate,7,i=>{
      const x=.014+i*.055;
      return [[side*x,.031,.017],[side*(x+.09),.009,.397+i*.013],.116,side*.016];
    });
    featherRow(elbow,'Ivory wrist bar',pearl,5,i=>{
      const x=.009+i*.051;
      return [[side*x,.022,-.026],[side*(x+.061),.049,.254-i*.033],.108,side*.012];
    },upperRow(hand,.011));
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
      fingers.push(feather(elbow,[side*bx,.012,bz],[side*tx,.035+Math.sin(i)*.007,tz],width*1.27,i===0?featherEdge:flightFeather,'Splayed primary feather',side*.02));
    }
    wings.push({side,shoulder,elbow,fingers,folded:closeCondorWing(shoulder,side,fingers)});
  }
  const wingtips=wings.map(({fingers})=>{
    const feather=fingers[1], points=feather.geometry.attributes.position;
    let tip=0;
    for(let i=1;i<points.count;i++)if(points.getZ(i)>points.getZ(tip))tip=i;
    return {feather,index:tip,tip:new THREE.Vector3()};
  });
  const life=lifecycle(group);
  const flexQuaternion=new THREE.Quaternion(), fanQuaternion=new THREE.Quaternion();
  const hip=new THREE.Vector3(), hock=new THREE.Vector3(), shin=new THREE.Vector3(), span=new THREE.Vector3();
  const pose={ ...GLIDE }, recoveryStart={ ...GLIDE };
  let wingbeat=0,flightTime=0,flapBlend=0,headYaw=0,previousCruising=false,previousPhase;

  function poseLegBone(bone, from, to, radius) {
    span.subVectors(to,from);
    const length=span.length();
    bone.position.copy(from).lerp(to,.5);
    bone.quaternion.setFromUnitVectors(Y_AXIS,span.divideScalar(length));
    bone.scale.set(radius,length*.5+radius*.30,radius*.76);
  }
  function mixPose(from,to=from,weight=0) {
    for (const joint in pose) pose[joint]=mix(from[joint],to[joint],weight);
  }
  function update(dt, elapsed, state={}) {
    if(life.isDisposed())return {motionState:'Paused',flapAmount:0};
    dt=clamp(Number(dt)||0,0,.1);
    elapsed=Number(elapsed)||0;
    const cruising=!!state.cruising, reduced=!!state.reducedMotion;
    const climb=Number(state.climb)||0, pitch=clamp(Number(state.pitch)||0,-1.3,1.3), bank=clamp(Number(state.bank)||0,-.8,.8);
    const phase=state.phase==='unfold'?'prepare':state.phase==='settle'?'perched':state.phase;
    const progress=clamp(Number(state.phaseProgress)||0,0,1);
    const grounded=phase==='perched'||phase==='prepare'||phase==='touchdown';
    const launching=phase==='launch';
    const landing=phase==='approach'||phase==='flare';
    const recovering=phase==='recover';
    if(recovering&&previousPhase!=='recover')Object.assign(recoveryStart,pose);
    previousPhase=phase;
    if(cruising&&!previousCruising)flightTime=0;
    if(cruising)flightTime+=dt;
    previousCruising=cruising;
    const activeFlight=cruising||!!state.flap||Math.abs(climb)>.1||phase==='soar'||phase==='glide'||phase==='dive'||phase==='flap'||phase==='guide'||phase==='bank';
    const air=state.air;
    const deliberate=!!state.flap||!!state.boost||!air&&(climb>.1||pitch>.11);
    const periodic=!phase&&cruising&&flightTime%17<2.1;
    const freeFlight=!grounded&&!launching&&!landing&&!recovering&&phase!=='dive';
    const wantsFlap=freeFlight&&!air?.roll&&(phase==='flap'||(activeFlight&&(deliberate||(!reduced&&periodic))));
    flapBlend=freeFlight?damp(flapBlend,wantsFlap?1:0,wantsFlap?6:3.6,dt):0;
    const frequency=state.boost?1.8:climb>.1||state.flap?1.55:1.32;
    wingbeat=(wingbeat+dt*TAU*frequency)%TAU;

    // Each handoff's terminal pose is also the starting pose of the next phase.
    switch(phase){
      case 'perched': mixPose(PERCH); break;
      case 'prepare':
        mixPose(PERCH,PREPARE,ease(progress,.1,1));
        break;
      case 'launch': {
        const release=ease(progress,0,.84);
        mixPose(PREPARE,GLIDE,release);
        pose.elevation=GLIDE.elevation+(PREPARE.elevation-GLIDE.elevation)*Math.cos(TAU*3*progress)*(1-release);
        if(reduced)pose.elevation=mix(pose.elevation,mix(PREPARE.elevation,GLIDE.elevation,release),.78);
        pose.feet=1-ease(progress,.08,.56);
        pose.bodyY+=(reduced?.028:.065)*Math.sin(Math.PI*release);
        break;
      }
      case 'approach':
        mixPose(GLIDE,APPROACH,ease(progress,0,1));
        pose.feet=APPROACH.feet*ease(progress,.55,1);
        break;
      case 'flare': mixPose(APPROACH,FLARE,ease(progress,0,1)); break;
      case 'touchdown':
        mixPose(FLARE,PERCH,ease(progress,.12,1));
        pose.bodyY-=.044*Math.sin(Math.PI*ease(progress,0,.71));
        break;
      case 'recover': mixPose(recoveryStart,GLIDE,ease(progress,0,1)); break;
      case 'swoop': {
        // Sweep in on the descent and open the wings again to skim.
        // Keep both feet down until the fish leaves them on the climb.
        mixPose(GLIDE,DIVE,progress);
        const reach=clamp(Number(state.reach)||0,0,1);
        mixPose(pose,FLARE,reach*.74);
        pose.feet=reach;
        pose.tailPitch-=.78*reach;
        pose.headPitch-=.13*(1-progress);
        break;
      }
      case 'dive': mixPose(DIVE); break;
      case 'soar': mixPose(SOAR); break;
      default: mixPose(GLIDE);
    }

    // Continuous wrist and tail trim. A climb under load is visibly
    // different from a powered flap or a tucked, accelerating descent.
    const loading=air?.wingLoad||0, pull=air?.pull||0;
    const pressure=(air?.pressure||0)*(reduced ? .26 : 1);
    if(air && (cruising || air.roll)){
      const rolling=air.roll?.tuck??0;
      mixPose(GLIDE,SOAR,Math.max(0,loading));
      mixPose(pose,DIVE,Math.max(rolling,air.tuck||0));
      pose.sweep+=.17*rolling;
      pose.elbowSweep+=.35*rolling;
      pose.elevation+=.16*pull-.09*rolling;
      pose.elbowElevation+=.07*loading;
      pose.chord+=.09*pull;
      pose.bodyPitch+=.11*pull;
      pose.tailPitch+=.24*pull+.04*loading;
      pose.fan=clamp(pose.fan+.58*pull+.48*Math.abs(bank)-.24*rolling,-1,1);
    }
    const amplitude=reduced?.23:.59;
    const flap=Math.sin(wingbeat), upstroke=Math.max(0,Math.sin(wingbeat+.35));
    const steer=grounded?0:bank;
    const wingFlex=reduced||!freeFlight?0:Math.sin(elapsed*.86)*.012;
    const tuck=pose.fold;
    for(const {side,shoulder,elbow,fingers,folded} of wings){
      for(const vane of folded)vane.morphTargetInfluences[0]=tuck;
      shoulder.rotation.z=side*(pose.elevation+wingFlex+flapBlend*amplitude*flap)+steer*.15+.085*pressure;
      shoulder.rotation.y=-side*(pose.sweep+flapBlend*.05*upstroke);
      shoulder.rotation.x=pose.chord+flapBlend*.045*Math.cos(wingbeat);
      elbow.rotation.z=side*(pose.elbowElevation+flapBlend*.17*Math.sin(wingbeat-.45))-steer*.064+.115*pressure;
      elbow.rotation.y=-side*(pose.elbowSweep+flapBlend*.19*upstroke)+steer*.085;
      elbow.rotation.x=pose.elbowChord+flapBlend*.075*Math.cos(wingbeat-.3);
      for(let i=0;i<fingers.length;i++){
        const ripple=reduced?0:.010*Math.sin(elapsed*1.7+i*.32)+
          (air?.turbulence||0)*.046*Math.sin(elapsed*8.1-i*.67+side);
        const flex=(freeFlight?ripple:0)+flapBlend*.07*Math.sin(wingbeat-.7-i*.10)
          -(.095*loading+.048*pressure*side)*(1-.076*i);
        const spread=side*(3-i)*.045*pose.fan*(1-tuck);
        const finger=fingers[i];
        finger.quaternion.copy(finger.userData.restQuaternion)
          .premultiply(fanQuaternion.setFromAxisAngle(Y_AXIS,spread))
          .multiply(flexQuaternion.setFromAxisAngle(X_AXIS,flex));
      }
    }
    // The trail and inspector hold references to these two vectors.
    // Keep them on the actual moving tips through a landing or launch.
    for(const {feather,index,tip} of wingtips)feather.getVertexPosition(index,tip);
    rig.rotation.x=pose.bodyPitch;
    rig.position.y=pose.bodyY+(reduced?0:flapBlend*.022*Math.cos(wingbeat));
    // Draw the neck back over the shoulders to rest on the ledge.
    headRig.position.y=.04+pose.headY+.026*tuck;
    headRig.position.z=-.32+.037*tuck;
    headRig.rotation.z=-steer*(air?.55:.12);
    headRig.rotation.x=pose.headPitch-.217*tuck-(grounded?0:pitch*.08);
    const gaze=phase==='perched'&&!reduced?.14*Math.sin(elapsed*.83):-steer*.11;
    headYaw=damp(headYaw,gaze,7,dt);
    headRig.rotation.y=headYaw;
    tail.rotation.x=pose.tailPitch+(grounded?0:pitch*.12)+(reduced?0:flapBlend*.055*Math.sin(wingbeat-.4));
    tail.rotation.y=-steer*.19;
    tail.rotation.z=steer*.13;
    for(let i=0;i<tailFeathers.length;i++){
      const feather=tailFeathers[i];
      feather.quaternion.copy(feather.userData.restQuaternion)
        .premultiply(fanQuaternion.setFromAxisAngle(Y_AXIS,(i-5.5)*.053*pose.fan));
    }

    for(const {side,thigh,tarsus,foot} of legs){
      const extension=pose.feet;
      foot.position.set(side*mix(.069,.10,extension),mix(-.188,-CONDOR_PERCH_OFFSET+.014,extension),mix(.23,.077,extension));
      foot.rotation.x=mix(.68,0,extension);
      hip.set(side*.096,-.119,.13).applyQuaternion(rig.quaternion).add(rig.position);
      shin.copy(foot.position);shin.y+=.018;
      hock.copy(hip).lerp(shin,.46);hock.z+=.048*extension;
      poseLegBone(thigh,hip,hock,.046);
      poseLegBone(tarsus,hock,shin,.018);
    }
    let motionState=!activeFlight?'Paused':flapBlend>.35?'Flapping':'Soaring';
    if(phase==='dive')motionState='Diving';
    if(air?.roll)motionState='Barrel roll';
    if(phase==='swoop')motionState=progress>.1?'Swooping':'Soaring';
    if(phase==='approach')motionState='Approaching';
    if(phase==='flare')motionState='Flaring';
    if(phase==='touchdown')motionState='Touchdown';
    if(phase==='perched')motionState='Perched';
    if(phase==='prepare')motionState='Preparing';
    if(launching)motionState='Launching';
    if(recovering)motionState='Recovering';
    const flapAmount=launching?(1-ease(progress,.68,1))*(reduced?.35:1):flapBlend;
    group.userData.motionState=motionState;group.userData.flapAmount=flapAmount;
    return {motionState,flapAmount};
  }
  update(0,0,{});
  return {group,update,wingtips,dispose:life.dispose,stats:{...life.stats,wingspanMetres:3.41}};
}

export function createHiker() {
  const group=new THREE.Group();group.name='Cajas hiker';group.userData.character='hiker';
  const {hips,torso,chest,neckRig,head,arms,legs,body,skeleton,joints}=createHikerRig(group);
  const trim=material('#cdcdba');
  // Compact camera: the lens faces forward and the rear screen faces the hiker.
  const fieldCamera=new THREE.Group();fieldCamera.name='Handheld field camera';torso.add(fieldCamera);
  const cameraShell=material('#2a3437'), cameraGlass=material('#354d53',{roughness:.25,metalness:.16});
  mesh(fieldCamera,new THREE.BoxGeometry(.170,.101,.056),cameraShell,'Camera body');
  mesh(fieldCamera,new THREE.BoxGeometry(.127,.022,.054),trim,'Camera top',[0,.049,0]);
  mesh(fieldCamera,new THREE.BoxGeometry(.102,.059,.006),cameraGlass,'Rear display',[-.017,-.006,.029]);
  const lens=mesh(fieldCamera,new THREE.CylinderGeometry(.036,.039,.031,12),cameraShell,'Camera lens',[-.024,-.004,-.037]);
  lens.rotation.x=Math.PI*.5;
  const glass=mesh(fieldCamera,new THREE.CylinderGeometry(.027,.028,.006,12),cameraGlass,'Lens glass',[-.024,-.004,-.055]);
  glass.rotation.x=Math.PI*.5;
  fieldCamera.visible=false;

  const life=lifecycle(group);
  const soleDepth=.098;
  const legReach=upperLength+lowerLength-.005;
  let stridePhase=0, bodyMovement=0, gaitBlend=0, runBlend=0, strideSpeed=0, grade=0, uphill=0, wasMoving=false;

  const anklePose=new THREE.Quaternion(), ankleAngles=new THREE.Euler(0,0,0,'YXZ');
  let gazeYaw=0, gazePitch=0, lastLookYaw=0, turnWait=0, pivot=null;
  const footPoint=new THREE.Vector3();
  let jumpLead=1,airborne=false,settling=0,previousHips;

  const armDown=new THREE.Vector3(0,-1,0), armReach=new THREE.Vector3(), bend=new THREE.Vector3();
  const elbowAt=new THREE.Vector3(), grip=new THREE.Vector3();
  const upperTurn=new THREE.Quaternion(), forearmTurn=new THREE.Quaternion(), invUpperTurn=new THREE.Quaternion();
  const lowerCameraDuration=1.02;
  let cameraLowering=-1;
  function lowerFieldCamera() { cameraLowering=0; }
  function cancelCameraLowering() { cameraLowering=-1;fieldCamera.visible=false; }
  // A new starting point has no stance, impact or gaze to inherit. Keep
  // this separate from a zero-time redraw (e.g. changing the camera).
  function resetPose() {
    stridePhase=bodyMovement=gaitBlend=runBlend=strideSpeed=grade=uphill=0;
    gazeYaw=gazePitch=lastLookYaw=turnWait=settling=0;
    wasMoving=airborne=false;
    previousHips=undefined;
    pivot=null;
    cancelCameraLowering();
    for(const leg of legs){
      leg.pinned=false;
      leg.swing=leg.floor=null;
      leg.inset=0;
      leg.x=leg.side*halfStance;
      leg.z=leg.lift=leg.yaw=leg.toePitch=0;
    }
  }
  function armToGrip(arm, weight, target) {
    // Aim each arm at the same rigid prop with the elbows bent down and out.
    if(target)grip.copy(target);
    else grip.set(arm.side*.092,-.023,.005).applyQuaternion(fieldCamera.quaternion).add(fieldCamera.position);
    // Convert the tool target into the clavicle's frame before the two-bone solve.
    arm.collar.worldToLocal(torso.localToWorld(grip));
    armReach.subVectors(grip,arm.shoulder.position);
    const length=clamp(armReach.length(),.02,upperArmLength+forearmLength-.001);
    armReach.normalize();
    bend.set(arm.side*.85,-1,.34).addScaledVector(armReach,-bend.dot(armReach)).normalize();
    const along=(upperArmLength**2-forearmLength**2+length**2)/(2*length);
    elbowAt.copy(armReach).multiplyScalar(along).addScaledVector(bend,Math.sqrt(upperArmLength**2-along**2));
    upperTurn.setFromUnitVectors(armDown,bend.copy(elbowAt).normalize());
    forearmTurn.setFromUnitVectors(armDown,bend.copy(armReach).multiplyScalar(length).sub(elbowAt).normalize());
    forearmTurn.premultiply(invUpperTurn.copy(upperTurn).invert());
    arm.shoulder.quaternion.slerp(upperTurn,weight);
    arm.elbow.quaternion.slerp(forearmTurn,weight);
  }
  function poseLowering(progress) {
    const lower=ease(progress,.10,.67), stow=ease(progress,.69,.84);
    fieldCamera.position.set(mix(mix(.275,.335,lower),.169,stow),mix(mix(.58,.24,lower),.158,stow),mix(-.207,-.125,stow));
    fieldCamera.rotation.set(-.41*lower,-.12-.27*lower,.055-.27*lower,'YXZ');
    fieldCamera.visible=progress<.84;
    const follow=1-ease(progress,.76,1);
    torso.rotation.y-=.15*follow;
    neckRig.rotation.x-=.29*Math.sin(Math.PI*clamp(progress/.85,0,1));
    for(const arm of arms)armToGrip(arm,arm.side<0?1-ease(progress,.42,.68):1-ease(progress,.84,1));
  }

  function solveLeg(leg, y, anklePitch) {
    const dx=leg.x-leg.side*halfStance-hips.position.x;
    const down=-Math.hypot(y,dx), z=leg.z;
    const reach=Math.hypot(z,down);
    const kneeAngle=-Math.acos(clamp((reach*reach-upperLength*upperLength-lowerLength*lowerLength)/(2*upperLength*lowerLength),-1,1));
    const upperAngle=Math.atan2(-z,-down)-Math.atan2(lowerLength*Math.sin(kneeAngle),upperLength+lowerLength*Math.cos(kneeAngle));
    leg.thigh.rotation.set(upperAngle,0,Math.atan2(dx,-y),'ZXY');
    leg.knee.rotation.x=kneeAngle;
    anklePose.setFromEuler(ankleAngles.set(anklePitch,leg.yaw,leg.roll));
    leg.ankle.quaternion.copy(leg.thigh.quaternion).multiply(leg.knee.quaternion).invert().multiply(anklePose);
  }
  function gentleFooting(sampleHeight) {
    if (!sampleHeight) return true;
    const {x,y,z}=group.position;
    return Math.max(Math.abs(sampleHeight(x-.35,z)-y),Math.abs(sampleHeight(x+.35,z)-y),
      Math.abs(sampleHeight(x,z-.35)-y),Math.abs(sampleHeight(x,z+.35)-y)) < .20;
  }
  function startPivot(lookYaw,settle=false) {
    const lead=Math.sign(lookYaw)||1;
    const angle=settle ? -clamp(lookYaw,-.82,.82) : -lead*Math.min(Math.abs(lookYaw)-.18,.82);
    pivot={angle,progress:0,rotation:0,lead};
    for(const leg of legs){
      leg.startX=leg.x;leg.startZ=leg.z;leg.startYaw=leg.yaw;
      leg.turnZ=settle ? leg.side*.036 : leg.z*.58;
    }
  }
  function stepPivot(dt) {
    const {angle,lead,rotation}=pivot;
    const progress=pivot.progress=Math.min(1,pivot.progress+dt/.72);
    const bodyAngle=pivot.rotation=angle*ease(progress,0,1);
    const c=Math.cos(bodyAngle), s=Math.sin(bodyAngle), tc=Math.cos(angle), ts=Math.sin(angle);
    const delta=bodyAngle-rotation;
    // Each foot has its own contact coordinates in the frame where the turn began.
    // Rotate those back into the moving hips frame while the other foot steps.
    for(const leg of legs){
      const first=leg.side===lead;
      const step=clamp(first?progress/.46:(progress-.52)/.48,0,1);
      const planted=ease(step,0,1), x=leg.side*halfStance;
      const turnX=mix(leg.startX,tc*x+ts*leg.turnZ,planted);
      const turnZ=mix(leg.startZ,-ts*x+tc*leg.turnZ,planted);
      leg.x=c*turnX-s*turnZ;
      leg.z=s*turnX+c*turnZ;
      leg.yaw=mix(leg.startYaw,angle,planted)-bodyAngle;
      leg.lift=.059*Math.sin(Math.PI*step)**1.6;
      leg.toePitch=0;
    }
    group.rotation.y+=delta;
    if(progress===1)pivot=null;
    return -delta;
  }
  function update(dt,elapsed,state={}){
    if(life.isDisposed())return {motionState:'Standing',stridePhase,facingDelta:0};
    dt=clamp(Number(dt)||0,0,.1);
    const distance=Number.isFinite(state.distance)?Math.max(0,state.distance):null;
    const speed=Math.max(0,Number(state.speed)||((distance??0)/dt)||0);
    const travel=distance??speed*dt;
    const jump=state.jump;
    if(jump && !airborne)jumpLead=legs[0].z<legs[1].z ? -1 : 1;
    airborne=!!jump;
    if(state.landed)settling=.23;
    if(jump || dt===0)settling=0;
    const compression=settling>0 ? Math.sin(Math.PI*(1-settling/.23)**.72) : 0;
    settling=Math.max(0,settling-dt);
    const tuck=jump ? ease(jump.time,0,.19)*ease(jump.velocity,-3.75,-.65) : 0;
    const moving=!jump&&!state.landed&&!!state.moving&&travel>0&&dt>0;
    const reduced=!!state.reducedMotion;
    const gradeTarget=!jump&&!state.landed&&Number.isFinite(state.slope)?clamp(state.slope,-1.5,1.5):0;
    grade=dt>0?damp(grade,gradeTarget,20,dt):gradeTarget;
    const groundPitch=Math.atan(grade);
    const ankleHeight=soleDepth/Math.cos(groundPitch);
    bodyMovement=damp(bodyMovement,moving?1:0,10,dt);
    if(cameraLowering>=0){
      if(reduced||moving||state.aiming||!state.canLowerCamera||cameraLowering>=lowerCameraDuration)cancelCameraLowering();
      else cameraLowering+=dt;
    }
    const lowering=cameraLowering>=0;
    const observing=!jump&&!moving&&!lowering&&Number.isFinite(state.lookYaw);
    const lookYaw=observing?state.lookYaw:0;
    const lookPitch=observing&&Number.isFinite(state.lookPitch)?state.lookPitch:0;
    if(!observing||reduced)pivot=null;
    // At a guided lookout, finish the stride and face the view. A manual
    // pause elsewhere keeps both boots planted where the player stopped.
    else if(state.atLookout && wasMoving && !state.aiming && gentleFooting(state.groundHeight))
      startPivot(lookYaw,true);
    const steady=observing&&!state.aiming&&!reduced&&!pivot&&bodyMovement<.08&&
      Math.abs(lookYaw)>1.02&&Math.abs(lookYaw-lastLookYaw)<dt*.90+.01;
    turnWait=steady?turnWait+dt:0;
    if(turnWait>.34){
      if(gentleFooting(state.groundHeight))startPivot(lookYaw);
      turnWait=0;
    }
    const turning=Boolean(pivot);
    const facingDelta=turning?stepPivot(dt):0;
    const relativeYaw=lookYaw-facingDelta;
    lastLookYaw=relativeYaw;
    const easeGaze=reduced?.65:1;
    gazeYaw=damp(gazeYaw,clamp(relativeYaw,-1.15,1.15)*easeGaze,10,dt);
    gazePitch=damp(gazePitch,clamp(lookPitch,-.39,.34)*easeGaze,10,dt);

    if(moving&&!wasMoving){
      gaitBlend=0;
      strideSpeed=speed;
      for(const leg of legs){
        leg.startX=leg.x;
        leg.startZ=leg.z;
        leg.startLift=leg.lift;
        leg.startYaw=leg.yaw;
      }
    }
    if(moving){
      gaitBlend=damp(gaitBlend,1,16,dt);
      strideSpeed=damp(strideSpeed,speed,10,dt);
    }
    const fastWalk=clamp((strideSpeed-2.25)/2.55,0,1);
    const runTarget=state.running?1:fastWalk*fastWalk*(3-2*fastWalk);
    runBlend=damp(runBlend,moving?runTarget:0,7,dt);
    const stance=.59-.16*runBlend;
    const footing=state.footing;
    // At trail pace a full left/right cycle covers about 1.34 metres.
    // Reduce the horizontal reach uphill, on loose ground and in water.
    const cycleLength=(.99+clamp((strideSpeed-.8)*.41,0,.49)+.80*runBlend)*Math.cos(groundPitch)*(footing?.stride ?? 1);
    // During stance, the boot travels back at the same rate the hiker moves forward.
    // The pace slider also allows travel beyond human running speed. Cap visual
    // cadence there so the gait stays readable while the game still travels at that pace.
    const advance=moving ? Math.min(travel/cycleLength,3.25*dt) : 0;
    const nextPhase=stridePhase+advance*TAU;
    const crossed=Math.floor(nextPhase/Math.PI)>Math.floor(stridePhase/Math.PI);
    stridePhase=nextPhase%TAU;
    let landed=null;
    wasMoving=moving;

    const swingHeight=(.102+.10*runBlend+(footing?.clearance ?? 0))*(reduced?.78:1);
    // Shift the pelvis over the supporting leg. Keep the ankle targets
    // fixed by including this offset in both the reach limit and IK solve.
    hips.position.x=.023*Math.sin(stridePhase)*bodyMovement*(reduced?.24:1);
    // The pelvis is lowest as weight passes between boots and highest
    // over the supporting leg. Base that trough on the actual reach of
    // the legs, so the knee solver doesn't introduce a second bounce.
    const span=cycleLength*stance*.5;
    // A sustained slope moves the stance slightly uphill. A single
    // abrupt step should not yank the planted foot in that direction.
    uphill=damp(uphill,moving ? clamp(grade*.19,-.11,.11) : 0,3.8,dt);
    const downhillSpan=span-Math.abs(uphill);
    const extension=Math.sqrt(legReach**2-downhillSpan**2);
    const lowest=Math.max(.66,ankleHeight+extension-Math.abs(grade)*downhillSpan-.02*runBlend);
    const transfer=Math.sin(stridePhase-Math.PI*(stance-.5))**2;
    const bounce=(.058+.014*runBlend)*(reduced?.4:1);
    let hipHeight=mix(.875,Math.min(.87,lowest+bounce*transfer),bodyMovement);
    for(const leg of legs){
      const step=(stridePhase/TAU+(leg.side<0?.5:0))%1;
      const swing=moving && step>stance ? (step-stance)/(1-stance) : 0;
      if(jump){
        const lead=leg.side===jumpLead;
        const blend=-Math.expm1(-dt*23);
        leg.x=mix(leg.x,leg.side*halfStance*1.14,blend);
        leg.z=mix(leg.z,(lead ? -.082 : .082)+(lead ? -.14 : .19)*tuck,blend);
        leg.lift=mix(leg.lift,(lead ? .26 : .18)*tuck,blend);
        leg.yaw=mix(leg.yaw,0,blend);
        leg.toePitch=(lead ? -.095 : -.48)*tuck;
        if(state.groundHeight)clearJump(leg,group,state.groundHeight);
      }else if(state.landed){
        leg.lift=leg.toePitch=0;
        leg.z=leg.side===jumpLead ? -.09 : .09;
        if(leg.side===jumpLead)landed=leg;
      }else if(moving){
        if(crossed && step<.5) landed=leg;
        let z=cycleLength*(step-stance*.5), lift=0;
        leg.toePitch=0;
        if(swing){
          const arc=Math.sin(Math.PI*swing);
          // The tangent at each end matches the planted foot. Lift and toe pitch
          // return to the terrain plane before the next contact.
          const ease=swing*swing*(3-2*swing);
          z=cycleLength*(stance*(.5-ease)+(1-stance)*swing*(1-swing)*(1-2*swing));
          lift=swingHeight*arc**1.45;
          leg.toePitch=.24*Math.cos(Math.PI*swing)*arc**1.45*gaitBlend;
        }
        leg.x=mix(leg.startX,leg.side*halfStance,gaitBlend);
        leg.z=mix(leg.startZ,z-uphill,gaitBlend);
        leg.lift=mix(leg.startLift,lift,gaitBlend);
        leg.yaw=mix(leg.startYaw,0,gaitBlend);
      }else if(!turning){
        // Keep the boot positions as the last elevated foot lowers to the trail.
        leg.lift=damp(leg.lift,0,18,dt);
        leg.toePitch=damp(leg.toePitch,0,18,dt);
      }
      if(state.groundHeight && !jump){
        const plant=moving && step<=stance && gaitBlend>.78 && travel<=cycleLength*3.26*dt;
        alignBoot(leg,group,state.groundHeight,plant,grade,swing,cycleLength*(1-step+stance*.5)+uphill);
      }else{
        leg.pinned=false;
        leg.swing=leg.floor=null;
        leg.inset=0;
        leg.groundPitch=groundPitch;
        leg.roll=0;
        leg.y=ankleHeight-grade*leg.z+leg.lift;
      }
      // Lower the hips when either boot is farther downhill than a straight leg can reach.
      const reachSquared=leg.z**2+(leg.x-leg.side*halfStance-hips.position.x)**2;
      hipHeight=Math.min(hipHeight,leg.y+Math.sqrt(Math.max(0,legReach*legReach-reachSquared)));
      // Bend the supporting knee before the lead boot lands below it.
      if(leg.arcFloor!=null && leg.swing?.rise<-.16)
        hipHeight=Math.min(hipHeight,leg.arcFloor+.86-group.position.y);
    }
    // Let the knees absorb abrupt changes in support. Limit the vertical
    // transfer in world space, independently of the collision capsule.
    if(previousHips!==undefined && !jump && !state.landed && state.groundHeight && dt>0){
      const last=previousHips-group.position.y;
      const change=dt*1.8+travel*.56;
      if(Math.abs(last-hipHeight)<.64)hipHeight=clamp(hipHeight,last-change,last+change);
    }
    previousHips=hipHeight+group.position.y;
    hips.position.y=hipHeight-(turning?.010:0)-compression*(reduced?.045:.105);
    const armScale=reduced?.46:1;
    const breathe=reduced?0:Math.sin((Number(elapsed)||0)*1.55)*.0025*(1-bodyMovement);
    torso.rotation.x=-groundPitch*.37-(.035+.19*runBlend)*bodyMovement-.17*tuck-.16*compression;
    torso.rotation.y=armScale*.065*Math.sin(stridePhase)*bodyMovement-gazeYaw*.27;
    torso.rotation.z=armScale*.025*Math.cos(stridePhase)*bodyMovement;
    torso.position.y=.095+breathe;
    chest.rotation.set(-.012*runBlend,.048*Math.sin(stridePhase)*bodyMovement*armScale,-.012*Math.cos(stridePhase)*bodyMovement);
    chest.rotation.y-=gazeYaw*.1;
    neckRig.rotation.y=-gazeYaw*.61;
    neckRig.rotation.x=gazePitch*.75;
    for(const leg of legs){
      solveLeg(leg,leg.y-hips.position.y,leg.groundPitch+leg.toePitch);
      leg.boot.rotation.x=Math.max(0,leg.toePitch)*.42;
    }
    for(const arm of arms){
      const t=stridePhase+(arm.side<0?Math.PI:0);
      const counterSwing=-Math.cos(t-.24);
      arm.collar.rotation.y=arm.side*counterSwing*.14*bodyMovement*armScale;
      arm.hand.rotation.x=.07*counterSwing*bodyMovement;
      arm.shoulder.rotation.set(-.056+counterSwing*(.35+runBlend*.24)*bodyMovement*armScale,0,arm.side*(.099+.035*runBlend*bodyMovement));
      arm.shoulder.rotation.x+=tuck*(arm.side===jumpLead ? -.53 : .64)*armScale;
      arm.shoulder.rotation.z+=arm.side*(tuck*.42+compression*.15)*armScale;
      arm.elbow.rotation.set(.12+.61*tuck+(.12+.70*runBlend+.14*counterSwing)*bodyMovement*armScale,0,0);
    }
    if(lowering)poseLowering(clamp(cameraLowering/lowerCameraDuration,0,1));
    let motionState=bodyMovement<.05?'Standing':runBlend>.5?'Running':'Walking';
    if(jump)motionState='Jumping';
    else if(state.landed || compression>.52)motionState='Landing';
    else if(lowering)motionState='Lowering camera';
    else if(turning)motionState='Turning';
    else if(observing&&(Math.abs(gazeYaw)>.13||Math.abs(gazePitch)>.13))motionState='Observing';
    group.userData.motionState=motionState;group.userData.stridePhase=stridePhase;
    const landing=landed ? landingPoint(landed,group,footPoint,state.groundHeight) : null;
    if(landing && state.landed)landing.impact=true;
    return {motionState,stridePhase,facingDelta,landing};
  }
  update(0,0,{moving:false,speed:0});
  const sightline=[head,hips,...legs.map(leg=>leg.boot)];
  // Applied after the walking pose, so a visitor rides the actual wrist
  // through breathing, head turns and inclines in the follow camera.
  function offerHand(amount,tip){
    const {shoulder,elbow,hand}=arms[1];
    shoulder.rotation.x+=(1.35-shoulder.rotation.x)*amount;
    shoulder.rotation.z+=(1.02-shoulder.rotation.z)*amount;
    elbow.rotation.x+=(1.07-elbow.rotation.x)*amount;
    return hand.getWorldPosition(tip).addScaledVector(Y_AXIS,.065);
  }
  function cutPose(amount,swing,tip,tool='sickle'){
    const {shoulder,elbow,hand}=arms[1];
    if(tool==='hammer'){
      torso.rotation.y+=amount*(swing-.68)*.62;
      torso.rotation.x-=amount*(.1+.39*swing);
      shoulder.rotation.x+=amount*(1.99-.67*swing-shoulder.rotation.x);
      shoulder.rotation.z+=amount*(.42-.68*swing-shoulder.rotation.z);
      elbow.rotation.x+=amount*(.86-.74*swing-elbow.rotation.x);
      arms[0].shoulder.rotation.z-=amount*(.38+.32*swing);
      return hand.getWorldPosition(tip);
    }
    const chop=tool==='axe';
    torso.rotation.y+=amount*(swing-.45)*1.32;
    torso.rotation.x-=amount*.17;
    shoulder.rotation.x+=amount*((chop?1.51-.38*swing:.35+.63*swing)-shoulder.rotation.x);
    shoulder.rotation.z+=amount*((chop?.72-1.02*swing:1.06-1.7*swing)-shoulder.rotation.z);
    elbow.rotation.x+=amount*((chop?.88-.71*swing:.26+.42*swing)-elbow.rotation.x);
    arms[0].shoulder.rotation.z-=amount*.48;
    return hand.getWorldPosition(tip);
  }
  const spadeGrip=new THREE.Vector3();
  function digPose(weight,press,handle,tip){
    torso.rotation.x-=weight*(.13+.59*press);
    torso.rotation.y+=weight*(.16-.26*press);
    neckRig.rotation.x-=weight*.31;
    armToGrip(arms[1],weight,spadeGrip.set(.053,.48-.31*press,-.22));
    arms[1].hand.getWorldPosition(handle);
    // The other hand slides down the shaft as the hiker levers the sod up.
    spadeGrip.lerpVectors(handle,tip,.2+.045*press);
    armToGrip(arms[0],weight,torso.worldToLocal(spadeGrip));
  }
  function skippingPose(amount,swing,tip){
    const {shoulder,elbow,hand}=arms[1];
    torso.rotation.y+=amount*(swing-.53)*.86;
    torso.rotation.z-=amount*.09;
    shoulder.rotation.x+=amount*(-.64+2.03*swing-shoulder.rotation.x);
    shoulder.rotation.z+=amount*(1.17-1.52*swing-shoulder.rotation.z);
    elbow.rotation.x+=amount*(1.15-.91*swing-elbow.rotation.x);
    arms[0].shoulder.rotation.x+=amount*(.9-1.52*swing);
    return hand.getWorldPosition(tip).addScaledVector(Y_AXIS,.045);
  }
  return {group,body,skeleton,joints,update,resetPose,sightline,offerHand,cutPose,digPose,skippingPose,lowerFieldCamera,cancelCameraLowering,
    dispose(){if(!life.isDisposed()) skeleton.dispose();life.dispose();},stats:{...life.stats,heightMetres:1.78}};
}
