// Pristimantis w-nigrum. Local lengths in millimetres, +X forward.
// Follow the Cajas guide plates on printed pp. 90 and 92. This is an
// interpretation of the pictured animal rather than a scanned specimen.
import {rig,sides} from './fauna-shapes.js';
import {MeshBasicMaterial,BufferGeometry,Mesh,DoubleSide,DataTexture,Float32BufferAttribute,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping} from '../../vendor/three.module.js';

const bell=x=>Math.exp(-x*x);

// Rump to snout, one surface with no neck seam. Each station gives x,
// flank height, height above and below it, and the half-width.
const back=[
  [-26,7.2,.9,1,1.5],[-25,7.8,3.1,2.5,4],[-23,8.8,4.8,4,6.7],
  [-20,9,7,5,8.4],[-16,9.3,8.2,7,10.1],[-12,9.6,8.9,7.7,11.7],
  [-7,10,9.5,8.8,13],[-3,10.8,9.2,9.1,13.3],[1,11.5,8.6,8.9,13],
  [4,12,8.4,8.2,12.6],[6,12.6,8,7.6,12.4],[8,13,7.8,7.4,12.9],
  [10,13.6,7.3,7.3,13.1],[12,14.1,6.8,6.9,13],[14,14.6,6.1,6.4,12.5],
  [16,15,5.4,5.9,11.7],[18,15.2,4.8,5.4,10.5],[20,15.4,4.1,4.6,9.2],
  [22,15.6,3.6,3.8,7.3],[24,15.7,3,2.9,5.2],[25.8,15.8,2.3,2.2,3.2],
  [26.8,15.8,1.3,1.3,1.8],[27.2,15.8,.42,.45,.6],
];

function skinPoint(j,a,phase,morph){
  const [x,y,h,b,w]=back[j];
  const u=Math.cos(a),v=Math.sin(a);
  const socket=bell((x-14)/4.8)*bell((Math.abs(v)-.72)/.30)*Math.max(0,u)**.5;
  const rise=u*(u>0?h:b)+socket*5.7;
  const shoulder=2.82*bell((x-3.5)/4.6)*bell((rise+2.7)/4.7);
  const z=v*(w+shoulder);
  // A canthal stripe passes through the eye. Keep a fine pale upper
  // lip between this and the darker line at the closed jaws.
  const stripe=x>2&&x<25&&Math.abs(rise-(x>15?1.89:.18*(x-2)+1.35))<.86;
  const wave=x-2.45*Math.sin(Math.abs(z)*.58+phase)-.72*Math.sin(z*.55);
  const bar=bell((wave+16)/1.89)+bell((wave+6.5)/1.8)+bell((wave-3)/1.44);
  const speck=Math.sin(1.7*j+phase+8.56*a);
  let tone=u<-.1?0xead29b:u<.26?0xefd19c:0xb68853;
  if(x>5&&Math.abs(rise)<.28)tone=0x5d392b;
  else if(stripe)tone=0x43271f;
  else if(shoulder>.32&&x<8)tone=0xd9af7b;
  else if(u>.33&&bar>.55&&x<9)tone=morph===1?0x5e3d2a:0x805030;
  else if(u>.06&&speck>.82)tone=0x996337;
  // A fine pale line above the eye continues along the sides on some
  // individuals. It is a pigment boundary, not a raised skin fold.
  if(morph===1&&x<11&&Math.abs(u-.59)<.07)tone=0xf8e3b0;
  else if(morph===2&&!stripe&&u>.31&&bar<.36)tone=speck<0?0x8d7744:0x9d8254;
  if(u>.34&&x>10&&x<16&&Math.abs(z)<5&&rise>5.3)tone=0x87623e;
  return [x,y+rise,z,tone];
}

// The iris faces partly forward and up. The pupil shares its corneal
// surface, so there is no floating black disc at grazing angles.
function eye(head,s,phase){
  const at=(x,y,d)=>[14.6+.91*x-.08*y+.4*d,18.86+.98*y+.18*d,s*(10.1-.41*x-.16*y+.90*d)];
  const rings=[
    [5.26,4.45,-2.62,0x976740],[4.24,3.68,-.47,0xaa7944],[3.62,3.12,1.37,0x271c14],
    [3.44,2.73,1.75,0x322111],[3.26,2.52,1.91,0x9b6b2a],[3.09,2.31,2.27,0xedc067],
    [2.96,1.72,2.74,0x9b733f],[2.8,1.43,2.85,0x170e0d],[1.52,.81,3.07,0x0d1016],
  ];
  head.shell(rings.length,20,(k,a,i)=>{
    const [w,h,d,tone]=rings[k];
    const drift=Math.cos(a*6+phase)+.8*Math.sin(a*9-.4);
    const hue=k>3&&k<7?
      drift>.95?0x744229:drift<-.81?0xf1da9d:tone:
      k<2&&Math.sin(a)<-.1?0x533324:tone;
    const lid=Math.max(0,Math.sin(a));
    return [...at(w*Math.cos(a),h*Math.sin(a)-(k<3?.24:0),d+(k===1?1.7:k===2?.55:0)*lid),hue];
  });
  head.oval(...at(.77,.97,2.93),.66,.35,.28,0xfffae6,.23,7,4);
  head.oval(...at(.05,1.36,2.86),.21,.17,.14,0xf7ffd9,0,5,3);
  // Seat the ear in the actual cheek. Sample the two adjacent flank
  // rings at the drum's meridian and tuck the outer lip into the skin.
  const rim=[[1.11,-.18,0x75402f],[1,.11,0xb68151],[.86,.19,0xbc824c],
    [.75,.13,0x69402b],[.55,.075,0x794b34],[.17,.065,0x5f382a]];
  head.shell(rim.length,14,(i,a)=>{
    const [r,d,tone]=rim[i];
    const x=8.08+1.08*r*Math.cos(a);
    const m=1.264-r*.155*Math.sin(a);
    const j=x<8?10:11,u=(x-back[j][0])/2;
    const [,y0,z0]=skinPoint(j,m,phase,0),[,y1,z1]=skinPoint(j+1,m,phase,0);
    return [x,y0+(y1-y0)*u,s*(z0+(z1-z0)*u+d),tone];
  });
}

// Transform the contact plane into this animal's local frame. The
// oblique midrib keeps the wide stance inside the 50 mm blade.
import {bearing,skew,fold,reach,basal,length} from './piper-seat.js';
const angle=.58,ca=Math.cos(angle+skew),sa=Math.sin(angle+skew);
const setback=10.5,ad=setback*Math.cos(skew),sd=setback*Math.sin(skew),rise=3.18;
const blade=(along,across)=>fold(along-ad,across+sd)-rise;
const support=(x,z)=>blade(x*ca+z*sa,z*ca-x*sa);
const base=(x,z)=>.24*(Math.abs(z)-17)-.00087*x*x;

// A shallow, conforming contact shade only appears on the actual leaf.
// Its centre row follows the crease. Both sides rise with the lamina.
function shadow(group,pads){
  const geometry=new BufferGeometry(),points=[],colors=[],indices=[];
  for(let i=0;i<=12;i++)for(let j=0;j<=8;j++){
    const along=(i-6)*6.4;
    const edge=reach((along-ad+basal)/length)*.987;
    const across=-sd+(j-4)*edge/4;
    const x=along*ca-across*sa,z=along*sa+across*ca;
    const core=bell((x+3)/22)*bell(z/13);
    const hip=bell((x+13)/12)*bell((Math.abs(z)-17)/8);
    const wrist=bell((x-15)/11)*bell((Math.abs(z)-20)/8);
    points.push(x,blade(along,across)+.43,z);
    colors.push(.001,.002,.001,.54*core+.49*hip+.47*wrist);
    const k=i*9+j;
    if(i&&j)indices.push(k-10,k-1,k,k-10,k,k-9);
  }
  // Each flattened disc presses on a different slope. Use those exact
  // contact positions for the denser shade under the tips.
  for(const [x,z] of pads){
    const k=points.length/3;
    points.push(x,support(x,z)+.12,z);
    colors.push(.001,.002,.001,.74);
    for(let i=0;i<6;i++){
      const a=Math.PI*i/3,u=x+1.91*Math.cos(a),v=z+1.74*Math.sin(a);
      points.push(u,support(u,v)+.12,v);
      colors.push(.001,.002,.001,0);
      indices.push(k,k+1+i,k+1+(i+1)%6);
    }
  }
  geometry.setAttribute('position',new Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material=new MeshBasicMaterial({vertexColors:true,side:DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true});
  geometry.addEventListener('dispose',()=>material.dispose());
  const shade=new Mesh(geometry,material);
  shade.name='Piper contact';shade.raycast=()=>{};
  group.add(shade);
}

// The haunch folds forward. Its shin doubles back past the hip and
// narrows through the ankle. Transverse markings belong to the skin.
function limbs(tube,morph){
  const tan=[0xbe8d59,0xb6836a,0x9d8051][morph],light=0xd9af7b,crease=0x825339,bar=0x815233;
  tube([
    [-23,9.3,5,1.2,2,crease],[-21,10,7.5,3.4,3.5,tan],[-18,10,10.8,5.1,4.4,bar],
    [-15,9.8,13.4,5.9,4.7,tan],[-10,9.8,15,6.4,5,tan],[-6,9.6,16.3,5.7,4.3,bar],
    [-4,9.2,17.1,4.8,4.1,tan],[-1.5,8.9,17.8,3.8,3.8,tan],[.5,8,18,2.7,2.8,light],
    [1.5,7,18.4,1.45,1.55,crease],
  ],12);
  tube([
    [-26.9,4.2,19.6,.17,.18,tan],[-26.3,4.1,19.7,1.56,1.28,tan],[-24.5,4.1,20,2.5,2.1,tan],[-21,4.7,20.6,2.9,2.3,bar],
    [-18,5,20.9,3.4,2.7,tan],[-14,5.4,21,3.8,3.2,tan],[-12.5,5.7,21.1,4.3,3.4,bar],
    [-10,6.2,21.4,4.6,3.5,tan],[-5,6.8,21.2,4.5,3.4,tan],[-3.1,7,20.8,4.1,3.3,bar],
    [-1.3,7.1,20,3.6,3.1,tan],[.3,7,19.6,2.4,2.7,tan],[1.6,6.6,18.8,.9,1.2,light],
  ],10);
  tube([
    [-25.3,4,19.7,1.46,1.35,bar],[-23,2.5,20.8,1.73,1.56,tan],
    [-19,2.2,21.8,1.61,1.7,tan],[-16,2.4,22.4,1.36,1.62,bar],
    [-11,2.4,22.5,1.23,1.51,tan],[-7.8,2.2,22.6,.81,1.77,light],
  ]);
  // Shoulder, flexed elbow and forearm carried through a single loft.
  tube([
    [5.4,11.7,7.8,1.64,1.61,crease],[5.1,11.5,9,2.79,2.62,tan],
    [4.77,10.69,10.5,3.45,3.28,light],[4.11,9.95,12.4,3.43,3.11,light],
    [3.56,9.41,13.73,3.39,3.03,light],[3.1,8.64,14.9,3.27,2.9,tan],
    [2.62,7.24,16.5,3.07,2.7,bar],
    [3.5,5.3,18.15,2.7,2.92,crease],[5.7,4.5,18.83,2.93,2.87,tan],
    [8.7,4,19.66,2.8,2.71,tan],[10.83,3.64,20,2.48,2.24,bar],
    [13.6,2.73,20.4,1.74,1.62,tan],[15.2,2.42,20.6,1.36,1.7,light],
    [16.22,1.98,20.66,.87,1.76,tan],[16.91,1.78,20.7,.68,1.42,tan],
    [17.4,1.63,20.73,.24,.8,light],
  ],11);
}

// Four fingers and five free toes. The first finger reaches past the
// second. Hind IV is the longest and V just longer than III. The thin
// shafts widen into flattened gripping discs on the sloped Piper leaf.
function digits(tube,s,phase,front,pads){
  const fingers=front?
    [[-.92,8.4],[-.27,7.68],[.28,10.88],[.88,9.04]]:
    [[-.82,5.55],[-.16,7.78],[.28,9.52],[.79,12.3],[1.64,9.9]];
  const x=front?15.6:-8.5,z=front?20.6:22.55;
  for(const [i,[angle,reach]] of fingers.entries()){
    const a=angle+.06*Math.sin(i*3+phase+s),bend=.9*Math.sin(i*4+phase+s);
    const rows=[
      [0,.65,.75,1.24,0xbf8d55],[.28,.54,.59,.83,0xbe8b58],
      [.51,.48,.56,.93,0x915d42],[.69,.41,.43,.61,0xc99e70],
      [.83,.39,.44,.57,0xd4b689],[.92,.44,.89,.46,0xe0c499],
      [1,.34,.82,.42,0xe8cf9e],[1.042,.21,.41,.39,0xd4b083],
    ].map(([t,h,w,lift,color])=>{
      const offset=bend*Math.sin(Math.PI*t);
      const u=x+reach*t*Math.cos(a)-offset*Math.sin(a);
      const v=z+reach*t*Math.sin(a)+offset*Math.cos(a)+.72*(i-1.5)*(1-t);
      const leaf=.24*(v-17)-.00087*u*u;
      return [u,lift+leaf,v,h,w,color];
    });
    const [u,,v]=rows.at(-2);
    pads.push([u,s*v]);
    tube(rows,6,true);
  }
}

// Pigment breakup at scales smaller than the underlying triangles. One
// little linear-light map modulates (rather than replaces) the markings
// in the vertex colours. No DOM or network dependency in either renderer.
function stipple(seed,skin,legs,legUV){
  const side=256,data=new Uint8Array(side*side*4);
  let state=seed^0x43927aac;
  const roll=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<data.length;i+=4){
    const grit=202+51*roll();
    data[i]=grit;data[i+1]=grit;data[i+2]=grit;data[i+3]=255;
  }
  // Randomly torn margins and groups of satellite flecks. Pigment
  // follows the skin as the animal moves.
  function dot(x,y,r,ink){
    const R=Math.ceil(r*1.2);
    for(let j=-R;j<=R;j++)for(let k=-R;k<=R;k++){
      const a=Math.min(1,Math.max(0,r+.56-Math.hypot(k,j)*(.79+.39*roll())));
      if(!a)continue;
      const i=4*((Math.floor(x+k)&255)+side*(Math.floor(y+j)&255));
      for(let c=0;c<3;c++)data[i+c]=data[i+c]*(1-a)+a*ink[c];
    }
  }
  for(let i=0;i<525;i++){
    const u=side*roll(),v=side*roll();
    const r=.6+2.7*roll()**3;
    const value=26+126*roll();
    const ink=[value+11,value,value-7];
    dot(u+.73,v+.84,r+.44,[255,250,219]);
    dot(u,v,r,ink);
    if(i%3===0)dot(u+r*1.8,v-r*.87,r*.48,ink);
  }
  // Reserve an unpatterned strip for the eye and the smooth underbelly.
  data.fill(255,0,side*4*10);
  const map=new DataTexture(data,side,side);
  map.wrapS=map.wrapT=RepeatWrapping;
  map.magFilter=LinearFilter;map.minFilter=LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  const p=skin.geometry.attributes.position,uv=[];
  for(let i=0;i<p.count;i++){
    if(i>=back.length*40){uv.push(.5,.02);continue;}
    const a=(i%40)*Math.PI/20;
    // Unfold from the spine to each flank. Give the two sides different
    // sampling positions but keep the dorsal boundary continuous.
    uv.push(p.getX(i)/34+p.getZ(i)*.019,Math.max(.02,.93-1.3*Math.acos(Math.cos(a))/Math.PI));
  }
  skin.geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  legs.geometry.setAttribute('uv',new Float32BufferAttribute(legUV,2));
  skin.material.map=map;
  skin.material.color.setRGB(.95,1.07,1.17);
  skin.material.addEventListener('dispose',()=>map.dispose());
}

// Precompute the head lift, turn and throat pulse as relative shapes.
// Feet never move relative to the host leaf. getVertexPosition reads
// these same deltas for the software renderer and camera picking.
function deform(part,arm){
  const g=part.geometry,p=g.attributes.position;
  const breath=[],lift=[],turn=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const front=Math.min(1,Math.max(0,(x+5)/12));
    // The upper arm follows the pectoral girdle. Weight goes to zero
    // before the elbow. Hindquarters and every digit stay on the blade.
    const shoulder=arm?Math.max(0,Math.min(1,(17-Math.abs(z))*.17,(y-6)*.21,(x-1)*.39)):1;
    const w=front*front*(3-2*front)*shoulder;
    const throat=bell((x-12)/8)*bell((y-6)/4.4)*bell(z/9);
    const lungs=bell((x+6)/10)*bell((y-10)/7);
    breath.push(0,(-2.05*throat+.2*lungs)*shoulder,z*(.053*throat+.024*lungs)*shoulder);
    lift.push(-.124*(y-12)*w,.124*(x+2)*w,0);
    turn.push(.151*z*w,0,-.151*(x+1)*w);
  }
  g.morphTargetsRelative=true;
  g.morphAttributes.position=[breath,lift,turn].map((array,i)=>{
    const target=new Float32BufferAttribute(array,3);
    target.name=['Breath','Look up','Turn'][i];
    return target;
  });
  part.updateMorphTargets();g.computeBoundingSphere();
}

function articulation(mesh,legs,phase){
  deform(mesh,false);deform(legs,true);
  return (t,activity,step,rest,world,pose)=>{
    const alert=rest===undefined?Number(activity==='Watching'):1-rest;
    const beat=7.2*t+.78*Math.sin(t*2.46+phase);
    const seek=Math.sin(1.61*t+phase+.24*Math.sin(t*3.07));
    const scan=Math.tanh(4.13*seek);
    const still=pose?.still??0,look=pose?.look??0;
    // Small, repeated throat movements with an occasional deeper pulse.
    // After a footfall, settle first and then lift and orient the head.
    const deep=(.5+.5*Math.sin(t*1.13+.84*Math.sin(.57*t+phase)))**10;
    const m=mesh.morphTargetInfluences;
    m[0]=(.5+.5*Math.sin(beat))**2*(.52+.48*deep)*(1-alert*(.69-.32*scan*scan))*(1-.84*still);
    m[1]=(alert*(.81+.13*scan*scan)+.061*Math.sin(beat-.42))*(1-still)-.24*still;
    const gaze=.078*seek+(.095+.78*alert)*scan;
    m[2]=(gaze*(1-look)+.91*(pose?.bearing??0)*look)*(1-still);
    for(let i=0;i<3;i++)legs.morphTargetInfluences[i]=m[i];
  };
}

export function frog(seed=1){
  const {part,finish}=rig('zurucucho-frog',.001);
  const body=part();
  const head=part();
  const phase=.15+Math.sin(seed*12.7)*.62;
  const morph=((Math.imul(seed,0x4a3b2c1d)>>>0)+1)%3;
  head.shell(back.length,40,(j,a)=>skinPoint(j,a,phase,morph));
  const legUV=[],pads=[];
  for(const s of sides){
    eye(head,s,phase);
    head.oval(23,17.5,5.1*s,.68,.41,.6,0x382018,0,6,4);
    const tube=(rows,n=9,digit=false)=>{
      let u=legUV.length*.0007;
      rows.forEach(([x,y,z,h,w],j)=>{
        if(j)u+=Math.hypot(x-rows[j-1][0],y-rows[j-1][1],z-rows[j-1][2])/31;
        for(let i=0;i<n;i++){
          const a=i*2*Math.PI/n;
          legUV.push(u+.08*Math.sin(a)*s,.83-.14*h*Math.acos(Math.cos(a))/Math.PI);
        }
      });
      body.sweep(rows.map(([x,y,z,h,w,c])=>{
        // Even on the steep outer flank the whole digit follows the
        // blade. Only the more proximal limb can blend out of contact.
        const conform=digit?1:Math.max(0,Math.min(1,(9-y)/6));
        return [x,y+(support(x,s*z)-base(x,z))*conform,s*z,h,w,c];
      }),n);
    };
    limbs(tube,morph);
    digits(tube,s,phase,true,pads);
    digits(tube,s,phase,false,pads);
  }
  const rigged=finish();
  stipple(seed,head.mesh,body.mesh,legUV);
  rigged.animate=articulation(head.mesh,body.mesh,phase);
  let attached=false;
  rigged.onLeaf=(p,turn)=>{
    const {group}=rigged;
    if(!attached){shadow(group,pads);attached=true;}
    group.position.copy(p);
    group.position.y+=rise*.001;
    const heading=turn-bearing;
    group.rotation.y=heading+angle;
    group.position.x-=setback*.001*Math.cos(heading);
    group.position.z+=setback*.001*Math.sin(heading);
  };
  return rigged;
}
