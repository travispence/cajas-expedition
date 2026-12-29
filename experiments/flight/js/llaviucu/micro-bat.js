// Anoura geoffroyi, local millimetres.
import {wingFlex} from './micro-wings.js';
import {rig,sides} from './fauna-shapes.js';
import {DataTexture,Float32BufferAttribute,LinearFilter,LinearMipmapLinearFilter,Vector3}
  from '../../vendor/three.module.js';

function membrane(wing,s){
  const opacity=[];
  const skin=0x8a7268,bone=0x635452;
  const shoulder=[8,1,8],elbow=[-9,4,35],wrist=[20,8,68],ankle=[-31,-3,14];
  // The index follows the upper edge beside digit III. IV and V divide
  // the hand into cambered webs. V terminates level with the flank.
  const rays=[
    [wrist,[23,8,96],[20,6,112],[14,4,131],[2,-.6,152]],
    [wrist,[12,6,89],[6,4,105],[-7,1,127],[2,-.6,152]],
    [wrist,[1,5,84],[-12,3,94],[-24,1,108],[-32,-1.6,119]],
    [wrist,[-3,5,73],[-15,3,76],[-27,1,77],[-40,-1,76]],
    [wrist,[10,5,51],elbow,[-22,.5,24],ankle],
  ];
  const pos=p=>[p[0],p[1],p[2]*s];
  const blend=(a,b,t)=>a.map((x,i)=>x+t*(b[i]-x));
  function rib(line,radii,n=5){
    wing.sweep(line.map((p,i)=>[...pos(p),radii[i],radii[i],i===1?skin:bone]),n);
  }
  rib([shoulder,[-2,3,21],elbow,[3,6,51],wrist],[4.4,3.27,2.4,1.84,1.45],8);
  rib([wrist,[27,9,67],[30,8,65],[28,6,63]],[1.38,.98,.57,.19],6);
  rib([[-18,1,6],[-23,1,14],ankle,[-33,-4,14]],[3.52,2.23,1.49,1.45],7);
  for(let i=0;i<5;i++)rib([[-33,-4,14],[-36,-5,11.7+i],[-36.5,-7,11.34+i]],[.67,.5,.18],4);
  function panel(a,b,scallop,depth){
    // Across the free edge the membrane thins until the narrow
    // marginal fold. Both stay lit by the scene like the rest of the
    // web. Keep the outer phalanges darker where they support it.
    const rows=scallop?[0,1,2,3,3.74,3.91,3.975,4]:[0,1,2,3,4];
    const first=wing.vertexCount;
    wing.sheet(rows.length-1,7,(_,v,j,k)=>{
      const t=rows[j],u=t*.25,h=Math.min(3,Math.floor(t));
      const p=blend(blend(a[h],a[h+1],t-h),blend(b[h],b[h+1],t-h),v);
      const sink=Math.sin(v*Math.PI);
      opacity[first+j*8+k]=1-sink*(scallop&&t>=3.74?[.12,.26,.39,.18][j-4]:.048);
      p[0]+=scallop*sink*u**5;
      p[1]+=(depth+.29*Math.sin(7*v+t*1.36))*sink*u**.64;
      const shade=k===0||k===7?0x5e4e55:scallop&&t>=3.91?
        (t===4?0x735651:j===6?0xd9af96:0xc89882):
        k===1?0x786568:k===6?0x886e67:t>=3.74?0x957e78:0x906e6a;
      return [...pos(p),shade];
    });
  }
  for(let i=0;i<4;i++){
    rib(rays[i],[1.48,1.16,.97,.72,.35]);
    panel(rays[i],rays[i+1],i===0?0:i===3?6.8:4.35,i===3?3.7:2.3);
  }
  panel([wrist,[18,7,56],[16,6,43],[14,4,26],shoulder],rays[4],0,2.7);
  // The proximal membrane is tied to the rear leg. A small crescent
  // behind it leaves the short, tailless rump visible.
  panel([[0,1,7],[-7,1,9],[-14,0,9],[-23,-1,7],[-28,-2,3]],
    [elbow,[-15,2,30],[-19,1,25],[-24,0,21],ankle],0,2.3);
  return opacity;
}

// Separate the wrist excursion from the lag and narrowing of the hand.
// All fingers, webs and skin share the same continuous weights. The
// shoulder and hind foot are fixed in the trunk's coordinate system.
function stroke(mesh,s,opacity){
  const g=mesh.geometry,p=g.attributes.position;
  const rgb=g.attributes.color,rgba=[];
  const lift=[],retract=[],trail=[];
  for(let i=0;i<p.count;i++){
    const z=s*p.getZ(i),x=p.getX(i),y=p.getY(i);
    rgba.push(rgb.getX(i),rgb.getY(i),rgb.getZ(i),opacity[i]??1);
    const span=Math.max(0,z-14);
    const hand=Math.max(0,(z-63)/88),arm=Math.min(1,span/48);
    const heel=Math.max(0,Math.min(1,(x+33)/10));
    const force=span*(.74+.11*arm)*(.79+.21*heel);
    lift.push(.08*force,force,-s*.65*y*arm);
    trail.push(-19*hand,hand**1.5*29+arm*(x+7)*.38,-4*hand*s);
    retract.push(-arm*6,-4*hand,-s*span*.32);
  }
  g.setAttribute('color',new Float32BufferAttribute(rgba,4));
  wingFlex(mesh,[lift,trail,retract]);
}

// Short, overlapping fibres follow the long axis of each loft. Thread
// direction drifts in patches. The finest strokes vanish into a mipmap
// at walking distance. Reserve a white strip for eyes and bare skin.
function nap(seed){
  const width=512,height=256,data=new Uint8Array(width*height*4);
  const roll=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  data.fill(255);
  for(let i=0;i<19200;i++){
    const x=roll()*width,y=roll()*height;
    const length=2+roll()*7,value=88+225*roll();
    const density=Math.max(0,Math.min(.77,(.952-x/width)*5.7));
    const tilt=.09*Math.sin(y*.15+x*.07)+.17*(roll()-.5);
    for(let k=0;k<length;k++){
      const v=(y+tilt*k+height)%height;
      const strength=density*4*(k/length)*(1-k/length);
      for(let j=0;j<2;j++){
        const a=strength*(1-Math.abs(v-Math.floor(v)-j));
        const n=4*((Math.floor(x-k)&511)+width*((Math.floor(v)+j)&255));
        const tone=Math.min(255,data[n]*(1-a)+value*a);
        data[n]=data[n+1]=data[n+2]=tone;
      }
    }
  }
  data.fill(255,0,width*4*10);
  const texture=new DataTexture(data,width,height);
  texture.magFilter=LinearFilter;
  texture.generateMipmaps=true;texture.minFilter=LinearMipmapLinearFilter;
  texture.needsUpdate=true;
  return texture;
}

// At dusk an isolated triangular tuft can shade like a black thorn.
// Blend each root towards the surrounding coat, retaining more of the
// individual hair direction at the tip and along the silhouette.
function comb(mesh,first,count,muzzle){
  const {position,normal}=mesh.geometry.attributes;
  const base=new Vector3(),n=new Vector3(),uv=[];
  for(let i=0;i<position.count;i++){
    if(i>=first){uv.push(.5,.012);continue;}
    const arc=Math.acos(Math.cos(2*Math.PI*i/14));
    uv.push((position.getX(i)+.19*position.getZ(i)+(muzzle?48:34))/74,
      .06+.92*arc/Math.PI);
  }
  mesh.geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  for(let i=first;i<first+3*count;i++){
    if((i-first)%3===1){
      n.fromBufferAttribute(position,i).lerp(base.fromBufferAttribute(position,i-1),.76);
      position.setXYZ(i,n.x,n.y,n.z);
    }
    base.set(muzzle?.45*Math.max(0,position.getX(i)-5):0,
      position.getY(i)-.81,position.getZ(i)).normalize();
    n.fromBufferAttribute(normal,i);
    if(base.dot(n)<0)base.negate();
    n.lerp(base,(i-first)%3===2?.42:.8).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
  }
}

// Skip the buried end caps when shading the two meeting stations.
// Otherwise their opposite slopes print a dark band across the neck.
function blendNape(body,head){
  const back=body.geometry.attributes.normal,brow=head.geometry.attributes.normal;
  const n=new Vector3(),m=new Vector3();
  for(let i=0;i<14;i++){
    n.fromBufferAttribute(back,8*14+i).add(m.fromBufferAttribute(brow,2*14+i)).normalize();
    back.setXYZ(9*14+i,n.x,n.y,n.z);
    brow.setXYZ(14+i,n.x,n.y,n.z);
  }
}

// The mantle follows the head hinge over the last 16 mm of the back.
// Resolve pitch and yaw into relative shape components about the neck,
// with a cross term for lateral movement of the lowered head.
function mantleTurn(mesh){
  const g=mesh.geometry;
  g.morphTargetsRelative=true;
  for(const key of ['position','normal']){
    const p=g.attributes[key],shapes=[[],[],[],[],[]];
    for(let i=0;i<p.count;i++){
      const f=Math.max(0,Math.min(1,(g.attributes.position.getX(i)+2)/16));
      const w=f*f*(3-2*f);
      const x=(p.getX(i)-(key==='position'?14:0))*w,y=p.getY(i)*w,z=p.getZ(i)*w;
      shapes[0].push(-y,x,0);shapes[1].push(x,y,0);
      shapes[2].push(z,0,-x);shapes[3].push(x,0,z);shapes[4].push(0,0,y);
    }
    g.morphAttributes[key]=shapes.map(row=>new Float32BufferAttribute(row,3));
  }
  mesh.updateMorphTargets();g.computeBoundingSphere();
  return ({y,z})=>{
    const m=mesh.morphTargetInfluences;
    m[0]=Math.sin(z);m[1]=Math.cos(z)-1;
    m[2]=Math.sin(y);m[3]=Math.cos(y)-1;m[4]=m[0]*m[2];
  };
}

export function bat(seed,coat){
  const {part,finish}=rig('tailless-bat',.001);
  const body=part(),wings=[];
  const skin=0x423236;
  const dark=[0x968674,0x9c8d78,0x766b5e,0xac9983],pale=[0xb5a695,0x9b8976,0x826e60];
  const colour=(x,c)=>c>.06?dark:pale;
  const trunk=[[-29,-.8,2.25,2.9],[-26,-.3,5.7,5.3],[-21,.17,8.3,7.51],[-13,1,9.98,9.26],
    [-6,1.26,11.24,10.7],[4,.73,11.43,11.94],[8,.82,11.44,11.44],[11,.9,11.27,10.97],
    [13.6,.94,11.18,10.76],[15.35,.98,11.09,10.54],[17,1,9.76,9.27]];
  body.loft(trunk,(k,f)=>colour(k,f)[k>=7?1:0],14);
  const mantle=body.vertexCount;
  coat(body,trunk,920,seed,colour,1.68);
  const face=part(body.mesh,14,0,0);
  const head=[[-4,.39,8.31,9],[1,.97,11.14,10.59],[4,1.03,11.01,10.24],[8,.76,10.01,9.26],
    [11,.08,7.7,8.31],[14,-.69,6.3,7.31],[17,-.69,4.63,5.28],[21,-.88,3.67,4.38],
    [23,-.82,3.32,3.86],[24,-1.09,2.51,3.11]];
  face.loft(head,(k,f)=>k<6?colour(k,f)[1]:f<0?0xb59d8a:0x9c7967,14);
  const brow=face.vertexCount;
  coat(face,head.slice(0,7),710,seed+193,colour,.97);
  face.loft([[16,-4.02,1.62,3.35],[21,-4.19,1.5,3.65],[24.2,-4.44,.93,2.36],[25.8,-4.28,.48,1.47]],
    (k,c)=>c>.32?0x241a1d:k===3?0xcb9d8a:0x976960,8);
  face.sweep([[23,1,0,1.4,3.2,skin],[24,2.48,0,.98,2.49,0x51363b],
    [23.4,4.11,0,.54,1.24,0x493134],[22.36,5.4,0,.29,.24,0x7d534f]],7,[1,0,0]);
  for(let j=0;j<12;j++){
    const x=14+9.88*(j/11),y=-4.21+.2*Math.sin(.6*j);
    for(const s of sides){
      const p=[x,y,s*(5.91-.29*j)];
      face.triangle(p,[x+.26,y+.07,p[2]+s*.12],
        [x+4.26+3*Math.cos(j*2.34),y+3.6*Math.sin(j*4.9),(p[2]+s*(4.2+2.63*Math.cos(j*2.5)))],0xb19d8c);
    }
  }
  for(const s of sides){
    face.eye(12.5,1.01,7.51*s,2.23,0x563329,s);
    face.oval(24.06,.57,s*1.46,1.04,1.11,1.48,0x845c50,.46,6,4);
    face.oval(24.87,.79,s*1.57,.45,.64,.71,0x191619,.36,6,4);
    // Concave pinna, rolled exterior rim and tragus.
    const rings=[[-2.34,.31,0x4b3833],[-1.49,.81,skin],[.24,1,0x30252a],
      [1.09,.93,0xc3a688],[.46,.77,0xab7d64],[-.32,.5,0x80544e],[-1.21,.33,0x38242a]];
    face.shell(rings.length,12,(j,a)=>{
      const [depth,r,tone]=rings[j],u=Math.cos(a)*r,v=Math.sin(a)*r;
      const w=v*(4.8-1.26*u);
      return [4.1+depth-2.82*u-.59*w,9.11+7.76*u,s*(8.37+.83*w+3.37*u),tone];
    });
    for(let i=0;i<48;i++){
      const a=2.4*i,r=.23+.24*Math.sin(i*6.17);
      const y=7.2+3.94*r*Math.sin(a),z=(8.43+2.7*r*Math.cos(a))*s;
      face.triangle([5,y,z],[5.36,y,z+s*.38],[6.2,y+2+.85*Math.cos(i*1.71),z+s*.67],
        i%2?0x896a55:0xb69474);
    }
    face.sweep([[5,4,8*s,1.5,1.61,skin],[6.2,7,9*s,1.12,1.23,0x98564f],
      [5.9,10.1,9.36*s,.38,.38,0x704544]],5,[1,0,0]);
    const wing=part(body.mesh);
    wings.push([wing.mesh,s,membrane(wing,s)]);
  }
  const model=finish();
  comb(body.mesh,mantle,920,false);
  comb(face.mesh,brow,710,true);
  blendNape(body.mesh,face.mesh);
  const turn=mantleTurn(body.mesh);
  // Allow the cool component of dusk to reach the near side of the
  // face. Warm direct sunlight already carries the red membrane pigment.
  const material=body.mesh.material;
  material.color.setRGB(1.12,1.19,1.32);
  const veil=material.clone();
  veil.transparent=true;veil.forceSinglePass=true;
  for(const [mesh,s,opacity] of wings){
    mesh.material=veil;
    stroke(mesh,s,opacity);
  }
  const fur=nap(seed);
  material.map=fur;
  material.addEventListener('dispose',()=>{fur.dispose();veil.dispose();});
  model.animate=(t,activity,approach=0,effort)=>{
    const hover=effort??Number(activity==='Hovering');
    face.mesh.rotation.z=-.08+hover*(-.24+.116*Math.sin(t*7.7))-.11*approach;
    face.mesh.rotation.y=.09*hover*Math.sin(t*4.2+.27*Math.cos(t*6))-.1*approach;
    turn(face.mesh.rotation);
    const beat=46*t+2*Math.sin(2.8*t);
    const wrist=-(.81-.183*hover)*Math.sin(beat);
    body.mesh.position.y=-6.8*wrist;
    for(const [wing] of wings){
      const movement=wing.morphTargetInfluences;
      movement[0]=wrist;
      movement[1]=Math.cos(beat);
      movement[2]=wrist*wrist*(1+.88*hover)+.13*(1-Math.cos(beat));
    }
  };
  return model;
}
