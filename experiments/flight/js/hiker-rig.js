import * as THREE from '../vendor/three.module.js';

// Original Cajas trail hiker. Joint roles are separate from the historical
// scene names used by tools and sightlines. Metres, +Y up, -Z forward.
export const upperLength=.39, lowerLength=.40, halfStance=.099;
export const upperArmLength=.286, forearmLength=.315;
const sea='#26736f', shadow='#18494c', jade='#39847b', bark='#343736';
const cord='#dfbc72', ink='#193136', clay='#ae6138', honey='#d89137';
const hide='#854b31', stone='#616054', dust='#767260', skin='#ab6847';
const cap='#cda35f', wool='#283d3e', light='#e1d7b7';

export function createHikerRig(group) {
  const joints={}, bones=[];
  function joint(parent,role,name,x,y,z) {
    const b=new THREE.Bone();
    b.name=name;
    b.userData.humanoid=role;
    b.position.set(x,y,z);
    parent.add(b);
    bones.push(b);
    joints[role]=b;
    return b;
  }
  const hips=joint(group,'hips','Hiker hip rig',0,.86,0);
  const torso=joint(hips,'spine','Hiker torso',0,.095,0);
  const chest=joint(torso,'chest','Chest',0,.25,0);
  const neckRig=joint(chest,'neck','Hiker neck',0,.305,0);
  const head=joint(neckRig,'head','Hiker head',0,.112,-.008);
  const arms=[],legs=[];
  for(const side of [-1,1]){
    const prefix=side<0?'left':'right', label=side<0?'Left':'Right';
    const collar=joint(chest,prefix+'Shoulder',label+' clavicle',side*.087,.18,0);
    const shoulder=joint(collar,prefix+'UpperArm',label+' arm',side*.128,0,0);
    const elbow=joint(shoulder,prefix+'LowerArm','Elbow',0,-upperArmLength,0);
    const hand=joint(elbow,prefix+'Hand','Hand',0,-forearmLength,0);
    arms.push({side,collar,shoulder,elbow,hand});
    const thigh=joint(hips,prefix+'UpperLeg',label+' leg',side*halfStance,0,0);
    const knee=joint(thigh,prefix+'LowerLeg','Knee',0,-upperLength,0);
    const ankle=joint(knee,prefix+'Foot','Ankle',0,-lowerLength,0);
    const boot=joint(ankle,prefix+'Toes','Hiking boot',0,-.037,-.101);
    const sole=new THREE.Object3D();
    sole.name='Boot sole';
    sole.position.set(0,-.074,-.057);
    ankle.add(sole);
    legs.push({side,thigh,knee,ankle,boot,sole,x:side*halfStance,z:0,y:0,lift:0,yaw:0,toePitch:0,
      startX:side*halfStance,startZ:0,startLift:0,startYaw:0,turnZ:0});
  }

  group.updateMatrixWorld(true);
  const shape=tailor(bones);
  jacket(shape,hips,torso,chest);
  backpack(shape,chest);
  face(shape,neckRig,head);
  for(const arm of arms) sleeve(shape,arm);
  for(const leg of legs) trousers(shape,leg);
  const body=shape.finish();
  group.add(body);
  const skeleton=new THREE.Skeleton(bones);
  body.bind(skeleton);
  // The folded and extended poses all fit this sphere. Avoid rescanning
  // skinned vertices when a player switches to the follow camera.
  body.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1,0),1.44);
  return {hips,torso,chest,neckRig,head,arms,legs,body,skeleton,joints};
}

// Cross sections are measured relative to a joint in the rest pose. Each
// ring has a height, two radii, a centre offset and an optional blend to
// the next bone. Sewing the rings into a single skin avoids joint gaps.
function tailor(bones) {
  const positions=[],colors=[],index=[],indices=[],weights=[];
  const color=new THREE.Color(), center=new THREE.Vector3();
  function shape(bone,tint,sections,next=bone,sides=10,exponent=.86) {
    const base=positions.length/3;
    const i=bones.indexOf(bone), j=bones.indexOf(next);
    center.setFromMatrixPosition(bone.matrixWorld);
    const curve=x=>Math.sign(x)*Math.abs(x)**exponent;
    for(let row=0;row<sections.length;row++){
      const [y,rx,rz,z=0,x=0,blend=0,shade=tint]=sections[row];
      color.set(shade);
      for(let k=0;k<sides;k++){
        const phi=k*2*Math.PI/sides;
        const offsetZ=z-rz*curve(Math.cos(phi));
        const weight=typeof blend==='function' ? blend(offsetZ) : blend;
        positions.push(center.x+x+rx*curve(Math.sin(phi)),center.y+y,center.z+offsetZ);
        colors.push(color.r,color.g,color.b);
        indices.push(i,j,0,0);
        weights.push(1-weight,weight,0,0);
        if(row){
          const prev=base+(row-1)*sides;
          const a=prev+k,b=prev+(k+1)%sides;
          index.push(a,a+sides,b,b,a+sides,b+sides);
        }
      }
    }
    const top=base+(sections.length-1)*sides;
    for(let k=1;k<sides-1;k++) index.push(base,base+k,base+k+1,top,top+k+1,top+k);
  }
  function tab(bone,tint,x,y,z,w,h,d,dx=0,dz=0) {
    shape(bone,tint,[[y-h/2,w/2,d/2,z-dz/2,x-dx/2],[y+h/2,w/2,d/2,z+dz/2,x+dx/2]],bone,8,.24);
  }
  function oval(bone,tint,x,y,z,w,h,d,segments=8) {
    shape(bone,tint,[-.96,-.62,0,.62,.96].map(f=>{
      const r=Math.sqrt(1-f*f);
      return [y+h*f,w*r,d*r,z,x];
    }),bone,segments,1);
  }
  function finish(){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));
    geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const skin=new THREE.SkinnedMesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9}));
    skin.name='Páramo trail hiker';
    skin.castShadow=skin.receiveShadow=true;
    return skin;
  }
  return {shape,tab,oval,finish};
}

function jacket({shape,tab},hips,spine,chest) {
  shape(hips,stone,[[-.088,.143,.084,.012],[-.035,.186,.119,.013],[.038,.187,.121],[.075,.154,.1]]);
  shape(spine,sea,[
    [-.055,.179,.124,.003,0,0,shadow],[-.024,.184,.129,0,0,0,shadow],
    [-.014,.192,.138,0],[.022,.186,.132],[.088,.171,.123],
    [.169,.163,.112,0,0,.28],[.248,.182,.127,-.004,0,.61],
    [.359,.202,.139,-.008,0,1],[.411,.212,.138,-.008,0,1],
    [.418,.216,.14,-.008,0,1,jade],[.466,.204,.119,0,0,1,jade],
    [.51,.117,.104,.006,0,1,shadow],[.514,.069,.058,0,0,1,shadow]
  ],chest,14);
  // Storm collar, folded hood, half zip and fabric pull.
  shape(chest,shadow,[[.202,.116,.117],[.274,.105,.107],[.315,.1,.093],[.316,.074,.07]]);
  shape(chest,jade,[[.157,.122,.041,.106],[.228,.156,.082,.124],[.274,.115,.077,.12]]);
  tab(chest,ink,0,.154,-.142,.014,.137,.01,0,.008);
  tab(chest,cord,0,.206,-.142,.016,.044,.013);
  shape(spine,wool,[[.028,.191,.137],[.035,.195,.141],[.074,.191,.138],[.08,.185,.134]],spine,14);
  tab(spine,ink,0,.054,-.138,.068,.041,.014);
  tab(spine,'#8a9c91',0,.054,-.148,.047,.025,.008);
  for(const s of [-1,1]){
    tab(chest,wool,s*.139,.132,-.111,.048,.212,.035,s*.014,.006);
    tab(chest,wool,s*.137,.223,.002,.051,.074,.233);
    tab(chest,'#afbdac',s*.14,.153,-.132,.036,.014,.007);
    tab(chest,ink,s*.124,.031,-.111,.029,.092,.025,s*.022,-.006);
    tab(spine,shadow,s*.118,.133,-.079,.018,.093,.048,s*.038,.026);
  }
  tab(chest,wool,0,.106,-.145,.285,.019,.022);
  tab(chest,clay,.031,.107,-.159,.036,.023,.012);
}

function backpack({shape,tab},b) {
  // Rolled lid, base reinforcement, bellows pocket and two compression straps.
  shape(b,honey,[
    [-.215,.119,.061,.181,0,0,bark],[-.184,.146,.093,.193,0,0,hide],
    [-.15,.152,.097,.194,0,0,hide],[-.14,.149,.099,.195],
    [.068,.157,.105,.20],[.159,.147,.094,.194],[.177,.142,.082,.193],
    [.22,.154,.081,.203],[.231,.134,.066,.201],
  ],b,12,.56);
  shape(b,'#d4a657',[[.117,.155,.11,.2],[.153,.166,.118,.201],[.212,.156,.107,.198],[.235,.133,.082,.196]],b,12,.61);
  shape(b,'#b86c2c',[[-.156,.096,.022,.286],[-.128,.112,.036,.29],[.023,.106,.029,.293],[.036,.098,.019,.297]],b,10,.45);
  tab(b,hide,0,.116,.31,.256,.011,.018);
  tab(b,wool,0,-.031,.327,.061,.044,.008);
  tab(b,light,0,-.029,.334,.025,.019,.006,.015);
  for(const s of [-1,1]){
    tab(b,wool,s*.093,.127,.31,.022,.188,.021,0,-.005);
    tab(b,wool,s*.093,.228,.216,.023,.018,.166);
    tab(b,ink,s*.093,.087,.329,.038,.044,.011);
    tab(b,'#b5b0a0',s*.093,.09,.337,.023,.014,.007);
    shape(b,shadow,[[-.157,.026,.042,.198,s*.143],[-.088,.042,.051,.197,s*.153],[-.015,.039,.048,.195,s*.154]],b,8);
    tab(b,hide,s*.102,-.081,.305,.018,.126,.018);
  }
  shape(b,'#749f9d',[[-.075,.032,.035,.193,.16],[.041,.037,.038,.193,.16],[.057,.024,.023,.193,.16]],b,8);
  tab(b,wool,.16,.068,.193,.056,.021,.054);
  tab(b,clay,-.152,.041,.203,.03,.156,.034,-.006);
}

function face({shape,tab,oval},neck,h) {
  shape(neck,skin,[[-.06,.061,.065,0],[.087,.063,.069,-.006]]);
  shape(h,skin,[
    [-.103,.04,.052,-.047],[-.089,.065,.078,-.031],[-.048,.086,.096,-.018],
    [-.002,.096,.107,-.009],[.041,.09,.109,-.006],[.098,.083,.091,.009],[.118,.061,.072,.015]
  ],h,12);
  const hair='#3a2822';
  shape(h,hair,[[-.07,.058,.042,.059],[-.042,.083,.063,.051],[.014,.101,.075,.038],[.091,.098,.098,.013]],h,12);
  for(const s of [-1,1]){
    oval(h,skin,s*.092,-.015,0,.017,.031,.018,6);
    tab(h,hair,s*.087,.022,-.037,.014,.05,.03);
    // Smoke lenses and their arms tuck under the brim.
    oval(h,ink,s*.043,.01,-.103,.043,.027,.017);
    tab(h,'#658e8b',s*.047,.017,-.118,.042,.006,.004,s*.008);
    tab(h,wool,s*.088,.018,-.05,.009,.011,.115);
  }
  tab(h,bark,0,.017,-.114,.039,.009,.006);
  shape(h,'#b77150',[[-.042,.012,.012,-.115],[-.031,.021,.018,-.12],[.018,.01,.01,-.101]],h,6);
  tab(h,'#6c3729',0,-.065,-.112,.041,.005,.005);
  shape(h,cap,[[.043,.108,.122,0,0,0,hide],[.057,.113,.125],[.099,.11,.116,.006],[.131,.077,.082,.011],[.142,.032,.036,.008]],h,14);
  shape(h,cap,[[.038,.104,.084,-.113],[.046,.109,.089,-.11],[.058,.107,.081,-.101]],h,12);
  tab(h,hide,0,.066,.123,.097,.025,.011);
  tab(h,shadow,0,.085,-.118,.048,.035,.011);
}

function sleeve({shape,tab,oval},{shoulder:b,elbow,hand,side:s}) {
  shape(b,sea,[
    [-.552,.047,.051,0,0,1,shadow],[-.506,.053,.055,0,0,1,shadow],[-.484,.056,.061,0,0,1],
    [-.372,.064,.068,0,0,1],[-.303,.064,.075,.006,0,.77,shadow],
    [-.279,.064,.073,.007,0,.42,shadow],[-.248,.068,.078,0,0,.05],
    [-.141,.073,.078,0,-s*.004],[-.048,.079,.091,0,-s*.012,0,jade],
    [.021,.077,.079,0,-s*.018,0,jade],[.048,.05,.053,0,-s*.026,0,jade],
  ],elbow,10);
  tab(b,light,s*.067,-.099,0,.008,.034,.049);
  oval(hand,wool,0,0,0,.043,.081,.049);
  oval(hand,shadow,-s*.029,.009,-.033,.021,.043,.029,6);
  tab(elbow,ink,0,-.245,0,.105,.028,.108);
}

function trousers({shape,tab},{side:s,thigh:b,knee,ankle,boot}) {
  shape(b,stone,[
    [-.782,.061,.065,0,0,1,wool],[-.689,.063,.069,.003,0,1,wool],
    [-.596,.075,.084,.009,0,1,wool],[-.578,.077,.085,.009,0,1,shadow],
    [-.572,.069,.079,.009,0,1],[-.538,.071,.083,.009,0,1],[-.471,.064,.078,.002,0,1],
    [-.438,.066,.076,-.006,0,.96,bark],[-.397,.071,.084,-.007,0,.58,bark],
    [-.361,.076,.083,-.008,0,.16,bark],[-.31,.077,.093,0,0,0,dust],
    [-.162,.088,.102,.005],[-.075,.092,.109,.008],[.01,.083,.1,.008]
  ],knee,10);
  tab(b,'#5c5a4e',s*.084,-.163,0,.016,.124,.125);
  tab(b,dust,s*.091,-.113,-.002,.015,.035,.132);
  // Flex the front of the boot at push-off. The heel stays rigid.
  const toe=z=>THREE.MathUtils.smoothstep(-z,.063,.143);
  shape(ankle,'#282827',[
    [-.061,.066,.135,-.057,0,toe],[-.036,.077,.14,-.056,0,toe,hide],
    [-.001,.07,.119,-.032],[.047,.066,.074,.001],[.083,.069,.069,0,0,0,bark]
  ],boot,10,.65);
  shape(ankle,'#2c2724',[[-.098,.074,.135,-.057,0,toe],[-.084,.077,.145,-.059,0,toe],[-.059,.076,.144,-.058,0,toe,'#46352d']],boot,10,.54);
  tab(ankle,cord,0,.005,-.121,.074,.012,.028);
  tab(ankle,cord,0,.025,-.098,.078,.012,.026);
}
