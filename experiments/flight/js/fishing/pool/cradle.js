import * as T from '../../../vendor/three.module.js';
import {drawFish} from '../fish.js';
import {poseGrip,tackleGrip} from './grip.js';

// Stations along the painted fish. At each fraction of the full length
// the same half width and belly radius shape the mesh and locate the palms.
const native=[
    [0,.015,.014], [.036,.066,.054], [.115,.092,.076],
    [.19,.096,.083], [.29,.081,.084], [.4,.069,.078],
    [.52,.054,.062], [.63,.039,.051], [.73,.026,.039],
    [.808,.014,.025], [.835,.002,.012],
  ];
const trout=[
    [0,.005,.009], [.031,.026,.032], [.09,.041,.061],
    [.15,.048,.082], [.25,.058,.101], [.35,.061,.105],
    [.46,.056,.097], [.56,.049,.079], [.67,.035,.052],
    [.75,.023,.036], [.806,.012,.029], [.835,.002,.014],
  ];
export const bodySections=bottom=>bottom?native:trout;

function contact(length,native,x){
  const stations=bodySections(native), s=.39+x/length;
  let j=1;
  while(j<stations.length-1 && stations[j][0]<s)j++;
  const [a,u,v]=stations[j-1], [b,w,h]=stations[j];
  const f=T.MathUtils.clamp((s-a)/(b-a),0,1);
  const width=length*(u+(w-u)*f), radius=length*(v+(h-v)*f);
  // Follow the slight bow of the resting flank from gill to tail.
  const centre=-x*(.022+.123*x/length);
  return {x,y:centre-radius,width,radius};
}

// A small trout fits in the right hand, crosswise. As its girth
// increases the left hand takes the belly and the right slides out to
// support the narrower tail. Coordinates are metres along the fish.
export function gripPlan(length,native){
  const scale=T.MathUtils.clamp(length/.29,.93,1);
  const spread=T.MathUtils.smoothstep(length,.35,.59);
  const solo=!native && length<.345;
  const places=native?[.45]:solo?[.437]:[.336+.012*spread,.647+.022*spread];
  return places.map((t,i)=>{
    const side=solo||i?1:-1;
    const palm=contact(length,native,(t-.39)*length);
    const offsets=side>0?[-31,-10,10,29]:native?[-27,-3,21,43]:[-31,-10,11,32];
    const fingers=offsets.map((offset,j)=>{
      const p=contact(length,native,palm.x+offset*.001*scale);
      const radius=[.0103,.0108,.01,.0088][j]*scale;
      const reach=[.041,.05,.044,.027][j]*scale;
      const rise=native?[.039,.048,.039,.021][j]*scale:side<0?Math.min(p.radius*1.19,reach):
        Math.min(p.radius*[.49,1.12,.68,.15][j],[.018,.035,.024,.003][j]*scale);
      return {...p,radius,tip:p.y+rise};
    });
    return {side,scale,palm,fingers,native,length,solo};
  });
}

const V=(x,y,z)=>new T.Vector3(x,y,z);
const skin=0xc98f78,blush=0xc88170,edgeTone=0x99574d,lit=0xd59982;

// A single quad cage runs from the wrist to the tips. One Catmull-Clark
// pass rounds the finger webs and the thumb saddle. Nails and jacket
// go in the same buffer for a single draw per hand.
function sculpture(side,origin=V(0,0,0),scale=1,animate=true){
  const opening=animate?[]:null;
  const p=[],rgb=[],surface=[],faces=[],color=new T.Color();
  function point(v,tint,ao=1,u=0,t=0,bend=0,part=0){
    color.setHex(tint).multiplyScalar(ao).toArray(rgb,rgb.length);
    surface.push(u,t,bend,part);
    if(opening)opening.push(0,0,0);
    return p.push(v)-1;
  }
  function join(a,b,from=0,to=a.length){
    if(a.length===12 && b.length===8){
      // Reduce twelve edges on the web to eight around the thumb.
      for(const half of [0,1]){
        let j=6*half,k=4*half;
        for(let q=0;q<5;q++){
          if(q===2){
            faces.push(a[j],a[j+1],a[j+2],b[k]);
            j+=2;
          }else{
            faces.push(a[j],a[(j+1)%12],b[(k+1)%8],b[k]);
            j++;k++;
          }
        }
      }
      return;
    }
    for(let k=from;k<to;k++){
      const j=k%a.length,l=(j+1)%a.length;
      faces.push(a[j],a[l],b[l],b[j]);
    }
  }
  function close([a,b,c,d,e,f,g,h]){
    faces.push(a,b,c,d,d,e,f,g,d,g,h,a);
  }
  function finish(){
    // One new point per edge and face. Share the edge even where a
    // knuckle branches off from the palm.
    const verts=p.length,quads=faces.length/4;
    const edges=new Map(),edgeAt=new Uint16Array(faces.length);
    let count=verts+quads;
    const index=new Uint16Array(faces.length*6);
    for(let j=0;j<faces.length;j+=4){
      for(let i=0;i<4;i++){
        const a=faces[j+i],b=faces[j+(i+1)%4],key=Math.min(a,b)*verts+Math.max(a,b);
        if(!edges.has(key))edges.set(key,count++);
        edgeAt[j+i]=edges.get(key);
      }
      for(let i=0;i<4;i++){
        const k=(j+i)*6,a=faces[j+i],b=edgeAt[j+i],d=edgeAt[j+(i+3)%4];
        const mid=verts+j/4;
        index[k]=index[k+3]=a;
        index[k+1]=side>0?b:d;
        index[k+2]=index[k+4]=mid;
        index[k+5]=side>0?d:b;
      }
    }
    const pos=new Float32Array(count*3),colors=new Float32Array(count*3),detail=new Float32Array(count*4);
    const flex=opening?new Float32Array(count*3):null;
    if(flex)flex.set(opening);
    const sum=new Float32Array(verts*3),valence=new Uint8Array(count);
    for(let i=0;i<verts;i++)p[i].multiplyScalar(scale*.001).add(origin).toArray(pos,i*3);
    colors.set(rgb);
    detail.set(surface);
    for(let j=0;j<faces.length;j+=4){
      const mid=verts+j/4;
      for(let k=0;k<4;k++){
        const v=faces[j+k];
        for(let i=0;i<3;i++){
          pos[mid*3+i]+=pos[v*3+i]*.25;
          colors[mid*3+i]+=colors[v*3+i]*.25;
          if(flex)flex[mid*3+i]+=flex[v*3+i]*.25;
        }
        for(let i=0;i<4;i++)detail[mid*4+i]+=detail[v*4+i]*.25;
      }
      for(let k=0;k<4;k++){
        const a=faces[j+k],b=faces[j+(k+1)%4],e=edgeAt[j+k];
        for(let i=0;i<3;i++){
          const first=a*3+i,last=b*3+i,centre=pos[mid*3+i];
          sum[first]+=centre+pos[last];
          pos[e*3+i]=valence[e]?(pos[e*3+i]+centre)*.25:pos[first]+pos[last]+centre;
          colors[e*3+i]=(colors[first]+colors[last])*.5;
          if(flex)flex[e*3+i]=(flex[first]+flex[last])*.5;
        }
        for(let i=0;i<4;i++)detail[e*4+i]=(detail[a*4+i]+detail[b*4+i])*.5;
        valence[a]++;
        valence[e]++;
      }
    }
    for(let j=0;j<faces.length;j++){
      const e=edgeAt[j];
      if(valence[e]===1){
        const a=faces[j],b=faces[(j&~3)+(j+1)%4];
        for(let i=0;i<3;i++)pos[e*3+i]=(pos[a*3+i]+pos[b*3+i])*.5;
      }
    }
    for(let j=0;j<verts;j++){
      const n=valence[j];
      if(n>2)for(let k=j*3;k<j*3+3;k++)pos[k]=pos[k]*(1-2/n)+sum[k]/(n*n);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(pos,3));
    geo.setAttribute('color',new T.BufferAttribute(colors,3));
    geo.setAttribute('detail',new T.BufferAttribute(detail,4));
    geo.setIndex(new T.BufferAttribute(index,1));
    geo.computeVertexNormals();
    if(flex){
      // A single stored open pose. Interpolate both the displacement
      // and the normals without rebuilding the skin during a release.
      const open=new T.BufferGeometry(),moved=pos.slice();
      for(let j=0;j<moved.length;j++){
        flex[j]*=.001*scale;
        moved[j]+=flex[j];
      }
      open.setAttribute('position',new T.BufferAttribute(moved,3));
      open.setIndex(geo.index);
      open.computeVertexNormals();
      const delta=open.attributes.normal.array;
      for(let i=0;i<delta.length;i++)delta[i]-=geo.attributes.normal.array[i];
      geo.morphTargetsRelative=true;
      geo.morphAttributes.position=[new T.BufferAttribute(flex,3)];
      geo.morphAttributes.normal=[open.attributes.normal];
    }
    geo.computeBoundingSphere();
    return geo;
  }
  return {p,point,join,finish,side,close,surface,rgb,opening};
}

// Palm sections run from the forearm to the knuckles. Each has a centre,
// an offset toward the little finger, and an offset to the back of the
// hand. The sloping arch leaves a hollow in the upturned palm.
function hand(cage,rows){
  const {p,point,join}=cage;
  const palm=rows.map(([centre,across,back,tint=skin],j)=>{
    const ring=[];
    for(let k=0;k<20;k++){
      let u=k===19?-1:k===9?1:T.MathUtils.clamp(((k<9?k:18-k)-4)*.25,-.926,.926);
      if(cage.seam && j>=2 && j<=5 && k>=14 && k<=18)u=[.1,-.085,-.27,-.54,-.81][k-14];
      const rim=Math.sqrt(Math.max(0,1-Math.pow(u,4)));
      const web=j===rows.length-1 && k%2===0 && Math.abs(u)<.9;
      const ridge=web?.8:j===rows.length-1 && k%2===1?1.05:1;
      const pad=j>1 && j<7 && k>=10?(.13*Math.cos(4.5*u)+.05*u)*Math.sin((j-1)*.53):0;
      const v=rim*(k<9?ridge:-1+pad);
      const a=V(...centre).addScaledVector(V(...across),u).addScaledVector(V(...back),v);
      if(web)a.addScaledVector(V(...rows[j-1][0]).sub(V(...centre)),.18);
      if(cage.seam && k>=10){
        // The thenar and little-finger pads rise on either side of
        // the central hollow. Taper both pads into the wrist.
        const pads=[0,0,.09,.43,.93,1,.67,.18][j];
        const radial=Math.exp(-6*(u+.41)**2),ulnar=Math.exp(-7*(u-.63)**2);
        a.addScaledVector(V(...back),-pads*(.43*radial+.2*ulnar));
        if(cage.side<0){
          a.y+=6*pads*radial;
          a.x-=4*ulnar*pads;
        }
      }else if(cage.side<0 && k>=10){
        const pad=j===4?1:j===3||j===5?.56:0;
        if(k>=14){
          a.x+=5*pad;
          a.z+=6*pad;
          a.y+=2*pad;
        }
        if(k<14)a.x+=6*pad;
      }
      ring.push(point(a,k>9 && j===5?blush:tint,k>=10 && j>4?.72:1,u,j,v));
    }
    return ring;
  });
  const flank=cage.seam?3:2;
  for(let j=1;j<palm.length;j++){
    const slot=j>2 && j<=2+flank;
    join(palm[j-1],palm[j],slot?19:0,slot?39-flank:20);
  }
  // Use a wider thumb saddle when holding a catch. The rod grip has
  // less abduction, so it only needs eight edges around the thumb.
  const [,,a,b,c,d]=palm;
  const thumb=cage.seam?
    [a[16],a[17],a[18],a[19],b[19],c[19],d[19],d[18],d[17],d[16],c[16],b[16]]:
    [a[17],a[18],a[19],b[19],c[19],c[18],c[17],b[17]];
  const last=palm.at(-1);
  const webs=[last[19]];
  for(let i=2;i<=6;i+=2)
    webs.push(point(p[last[i]].clone().lerp(p[last[18-i]],.5),edgeTone,.64,i/4-1,rows.length-1,0));
  webs.push(last[9]);
  const roots=[0,2,4,6].map((j,i)=>[last[j],last[j+1],last[j+2],webs[i+1],
    last[16-j],last[17-j],last[18-j],webs[i]]);
  return {thumb,roots};
}

// Primary joint, last joint and end of the pad. Keep the broader
// knuckles, narrow shafts and flattened tip even on a tight bend.
function digit(cage,root,pip,dip,end,r,dorsal,thumb=false){
  const {p,point,join,side}=cage;
  const begin=p.length,start=V();
  root.forEach(i=>start.add(p[i]));
  const n=root.length;
  start.multiplyScalar(1/n);
  const a=V(...pip),b=V(...dip),c=V(...end);
  const first=a.clone().sub(start).normalize(),middle=b.clone().sub(a).normalize(),last=c.clone().sub(b).normalize();
  const tipAcross=last.clone().cross(V(...dorsal)).normalize().multiplyScalar(side);
  const knuckle=first.clone().add(middle).normalize();
  if(thumb){
    // Roll the metacarpal out of the palm before turning the nail.
    const w=tipAcross.clone().projectOnPlane(knuckle).normalize();
    const d=w.clone().cross(knuckle).multiplyScalar(side);
    let best=-Infinity,shift=0;
    for(let i=0;i<n;i++){
      let score=0;
      for(let j=0;j<n;j++){
        const v=p[root[(j+i)%n]].clone().sub(start),ang=j*2*Math.PI/n-Math.PI/4;
        score+=v.dot(w)*Math.sin(ang)+v.dot(d)*Math.cos(ang);
      }
      if(score>best){shift=i;best=score;}
    }
    root=root.slice(shift).concat(root.slice(0,shift));
    // Fair the rim into the knuckle without folding the web back on
    // itself when the thumb turns across a shallow palm.
    const base=cage.seam?start.clone().lerp(a,.12):a.clone().addScaledVector(knuckle,-18);
    for(const [i,id] of root.entries()){
      const angle=i*2*Math.PI/n-Math.PI/4;
      const saddle=base.clone().addScaledVector(w,1.52*r*Math.sin(angle))
                             .addScaledVector(d,1.48*r*Math.cos(angle));
      p[id].lerp(saddle,cage.seam?.36:.5);
    }
  }
  const across=n===12?tipAcross.clone().projectOnPlane(first).normalize():
    p[root[3]].clone().sub(p[root[7]]).normalize();
  let prev=root;
  function section(centre,direction,t,w,h,tint,along,ao=1){
    const width=across.clone().lerp(tipAcross,t).projectOnPlane(direction).normalize();
    const back=width.clone().cross(direction).multiplyScalar(side);
    const ring=[];
    for(let i=0;i<8;i++){
      const ang=(i-1)*Math.PI/4,u=Math.sin(ang),v=Math.cos(ang);
      const x=centre.clone().addScaledVector(width,u*w*r).addScaledVector(back,v*h*r);
      ring.push(point(x,tint,ao*(.87+.13*v),u,along,v,1));
    }
    join(prev,ring);
    prev=ring;
  }
  const between=(u,v,t)=>u.clone().lerp(v,t);
  if(thumb){
    if(cage.seam){
      const mound=between(start,a,.55);
      section(mound,first.clone().lerp(knuckle,.44).normalize(),.68,1.42,1.31,skin,.55);
    }
    section(a,knuckle,1,1.22,1.19,skin,1);
  }else{
    section(between(start,a,.31),first,.27,.98,1.1,skin,0.31,.9);
    section(between(start,a,.69),first,.47,.99,1.04,lit,0.69);
    section(between(start,a,.90),first.clone().lerp(knuckle,.55).normalize(),.61,1.05,1.05,skin,.90);
    section(a,knuckle,.72,1.08,1.1,blush,1);
  }
  section(between(a,b,.19),middle.clone().lerp(knuckle,.4).normalize(),.83,thumb?1.13:1,thumb?1.16:1,skin,1.19);
  section(between(a,b,.6),middle,.91,.93,.96,lit,1.6);
  section(between(a,b,.87),middle.clone().lerp(last,.22).normalize(),1,.99,1,skin,1.87);
  section(b,middle.clone().add(last).normalize(),1,1.01,.98,blush,2,.91);
  section(between(b,c,.13),last,1,.94,.94,lit,2.13);
  section(between(b,c,.18),last,1,.92,.91,blush,2.18,.93);
  section(between(b,c,.28),last,1,.86,.85,skin,2.28);
  section(between(b,c,.56),last,1,.88,.81,lit,2.56);
  section(between(b,c,.81),last,1,.79,.69,blush,2.81);
  section(between(b,c,.97),last,1,.52,.43,lit,2.97);
  section(c,last,1,.22,.19,blush,3);
  cage.close(prev);

  const padEnd=p.length;
  // Short arched nail, a recessed cuticle and a narrow pale free edge.
  const up=tipAcross.clone().cross(last).multiplyScalar(side);
  let band;
  for(const [u,w,h,tint] of [
    [.20,.19,.76,edgeTone],[.26,.48,.82,0xcd816a],[.32,.55,.83,0xe29580],
    [.46,.61,.824,0xe19b8a],[.72,.621,.78,0xe6a590],[.8,.57,.742,0xe9af98],
    [.847,.48,.682,0xf2d2bb],[.88,.39,.54,0xb86b58]
  ]){
    const row=[];
    for(let k=-3;k<=3;k++){
      const x=k/3;
      const t=u+(.55-u)*.19*x*x;
      const q=between(b,c,t).addScaledVector(tipAcross,x*w*r)
        .addScaledVector(up,r*(h-.22*x*x-(Math.abs(k)===3?.10:0)));
      row.push(point(q,tint,1-.18*x*x,x,u,1,2));
    }
    if(band)join(band,row,0,6);
    band=row;
  }
  cage.settle?.(begin,padEnd,thumb?-side:side,r);
  // Uncurl about the actual joints, taking the nail with the last bone.
  // The web remains attached and the wrist stays inside its cuff.
  if(cage.opening){
    const swivel=(v,pivot,axis,angle)=>v.sub(pivot).applyAxisAngle(axis,angle*side).add(pivot);
    const hinge=thumb?tipAcross:across.clone().lerp(tipAcross,.65).normalize();
    const roll=thumb && side<0?V(0,0,1):null;
    for(let j=begin;j<p.length;j++){
      const t=j>=padEnd?3:cage.surface[4*j+1],v=p[j].clone();
      swivel(v,b,tipAcross,.17*T.MathUtils.smoothstep(t,1.72,2.28));
      swivel(v,a,hinge,.20*T.MathUtils.smoothstep(t,.68,1.36));
      swivel(v,start,thumb?tipAcross:across,thumb?.12:.068);
      if(roll)swivel(v,start,roll,.24);
      v.sub(p[j]).toArray(cage.opening,3*j);
    }
  }
}

function sleeve(cage,base,axis,fitted=false){
  const {point,join,side}=cage;
  const along=V(...axis).normalize(),across=V(1,0,0).projectOnPlane(along).normalize();
  const up=across.clone().cross(along).multiplyScalar(side);
  let prev;
  for(const [dist,r,col] of [
    [720,104,0x102e31],[257,74,0x1b504b],[187,68,0x235d55],[174,64,0x23584d],
    [164,64,0x245d54],[151,61,0x2c665a],[137,56,0x214c45],[129,57,0x286156],
    [123,59,0x377469],[114,56,0x215349],[107,60,0x306459],[99,58,0x326c60],[91,54,0x18443f],[88,48,0x122c2d],
    [84,47,0x204e43],[82,47,0xbc9959],[80,47,0x235049],[63,45,0x2e5b54],
    [58,45,0x1d3b38],[56,44,0x102e2c],[54,40,0x152c2b],[55,30,0x091e1f],
    [57,13,0x0c1718]
  ]){
    const ring=[];
    for(let k=0;k<20;k++){
      const a=k*Math.PI/10,u=Math.cos(a),v=Math.sin(a);
      const tuck=.74*Math.sin(3*a+dist*.04)+.76*Math.sin(6*a-dist*.08)+.44*Math.sin(9*a+dist*.025);
      const crease=dist>92?Math.cos(2*a+.09*dist)*Math.sin(5*a-.063*dist):0;
      const fold=dist>90?1+tuck*.047+.051*crease:1;
      const fit=fitted ? .96+.04*T.MathUtils.smoothstep(dist,55,89) : 1;
      const q=V(...base).addScaledVector(along,dist-(fitted?51:44)+(dist>90?5:1.5)*tuck+(dist>91?8*side*v:0))
        .addScaledVector(across,r*fit*fold*u).addScaledVector(up,r*.81*fit*fold*v);
      ring.push(point(q,col,dist<81&&k%2===0?.83:1,u,v,dist,3));
    }
    if(prev)join(prev,ring);
    prev=ring;
  }
}

// Both wrists share the same cloth pattern. Subdivide the folds only
// once, then orient the opening along the forearm and ease the elbow
// back towards the camera. Each catch owns its bent copy.
let pattern;
function fitSleeve(wrist,axis,width,tackle,cover){
  if(!pattern){
    const cage=sculpture(1,V(),1,false);
    sleeve(cage,[0,0,0],[0,1,0],true);
    pattern=cage.finish();
  }
  const geo=pattern.clone();
  const frame=new T.Matrix4().makeBasis(width,axis,V().crossVectors(width,axis)).setPosition(wrist);
  function bend(p,mm){
    p.applyMatrix4(frame);
    const d=Math.max(0,mm-146)*.001;
    // In the angler's view +Z is toward the camera. On the rod +Y
    // points down the blank and +Z is the top of the cork.
    if(tackle){
      p.y-=.28*d;
      p.z-=(tackle==='cork'?.58:.43)*d*T.MathUtils.smoothstep(d,0,.17);
    }else p.z+=.44*d;
    return p;
  }
  // Continue the water mask past the cuff along the bent cloth.
  // The fitted pattern starts 51 mm up the sleeve.
  if(cover){
    for(let mm=55;mm<=720;mm+=mm<225?34:51){
      const r=mm<89?.045:mm<150?.055:Math.min(.094,.05+mm*.00009);
      cover.push({p:bend(V(0,(mm-51)*.001,0),mm),r});
    }
  }
  const {position,detail}=geo.attributes,p=V();
  for(let i=0;i<position.count;i++){
    bend(p.fromBufferAttribute(position,i),detail.getZ(i));
    position.setXYZ(i,p.x,p.y,p.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function model({side,palm,scale,fingers,native,length,solo},animate=true,pads){
  const cage=sculpture(side,V(palm.x,palm.y,0),scale,animate);
  const mm=1000/scale,depth=palm.width*mm;
  // Find the closest part of each curved pad to the rolled elliptical
  // body, then close any gap through the joints. The nail moves with it.
  const {p,surface,rgb}=cage;
  cage.seam=true;
  cage.settle=(begin,end,sign,r)=>{
    // Approach along the contact normal. The right thumb crosses over
    // the back so it settles from above instead of through the fish.
    const over=side>0 && sign<0;
    const vy=over?.84:0,vz=over?.543:sign;
    let gap=15;
    for(let j=begin;j<end;j++){
      if(surface[4*j+1]<1.82)continue;
      const {x,y,z}=p[j];
      const h=contact(length*mm,native,x+palm.x*mm);
      const dy=y+palm.y*mm-h.y-h.radius;
      const a=(.99281*z-.11971*dy)/h.width,b=(.11971*z+.99281*dy)/h.radius;
      const u=(.99281*vz-.11971*vy)/h.width,v=(.11971*vz+.99281*vy)/h.radius;
      const aa=u*u+v*v,bb=u*a+v*b,det=bb*bb-aa*(a*a+b*b-1);
      if(det>0)gap=Math.min(gap,(bb-Math.sqrt(det))/aa);
    }
    for(let j=begin;j<p.length;j++){
      const flex=surface[4*j+3]===2?1:T.MathUtils.smoothstep(surface[4*j+1],.27,2.01);
      const shift=Math.max(-16,gap+1.55)*flex;
      p[j].z-=vz*shift;
      p[j].y-=vy*shift;
    }
    if(pads && (side>0 || sign>0)){
      // Centre of the visible pad, in the same length units as the
      // trout's vertices, used to cast a soft shadow onto its scales.
      const centre=V();
      for(let j=end-32;j<end-24;j++)centre.add(p[j]);
      centre.multiplyScalar(.125/mm).add(V(palm.x,palm.y,0));
      pads.push(new T.Vector4(centre.x,centre.y,centre.z,r/mm).multiplyScalar(1/length));
    }
  };
  if(side<0){
    const arm=[-.72,-.51,.89],wrist=[-51,-32,78];
    sleeve(cage,wrist,arm);
    const {roots,thumb}=hand(cage,[
      [[-83,-54,116],[26,-20,3],[-5,-11,-21],edgeTone],
      [[-65,-42,94],[25,-17,6],[-5,-12,-18],edgeTone],
      [wrist,[23,-17,7],[-5,-17,-17]],
      [[-37,-26,61],[29,-14,7],[-6,-19,-15],blush],
      [[-25,-23,45],[35,-12,5],[-4,-20,-13],lit],
      [[-14,-18,30],[39,-10,3],[-2,-18,-9]],
      [[-4,native?-18:-12,14],[43,-5,1],[-1,-16,-5],lit],
      [[0,native?-15:-11,native?-8:-4],[42,native?5:-1,0],[0,-13,-5],blush],
    ]);
    const h=native?6:Math.min(39,palm.radius*.74*mm);
    digit(cage,thumb,[-50,h*.27,depth+(native?51:30)],[-30,h*.76,depth+(native?28:15)],
      [native?-2:-8,h+1,depth+8],14.2,[-.26,.52,1],true);
    for(const [i,f] of fingers.entries()){
      const a=(f.x-palm.x)*mm,y=(f.y-palm.y)*mm,z=-f.width*mm-7,top=(f.tip-palm.y)*mm;
      const joint=native?Math.min(top-15,y+palm.radius*1.25*mm):top-18;
      digit(cage,roots[i],[a-3,y+(native?-7:1),native?z-3:z],[a-3,joint,z-5],
        [a,top,z+(native?15:0)],f.radius*mm,[.14,native?-.24:.25,-1]);
    }
  }else{
    // The right wrist comes in from the side. The base of the thumb is
    // high on the far side of the fish, opposite the cupped fingers.
    const h=palm.radius*mm;
    const down=solo?12:-42;
    const wrist=[99,h+down,-depth-51];
    sleeve(cage,wrist,solo?[.93,-.33,-.1]:[.73,-.91,.02]);
    const {roots,thumb}=hand(cage,[
      [[142,h+down-(solo?14:49),-depth-44],[solo?-9:-25,-23,2],[1,-3,-24],edgeTone],
      [[119,h+down-(solo?6:20),-depth-46],[solo?-7:-22,-22,3],[0,-3,-21],edgeTone],
      [wrist,[solo?-6:-21,-24,2],[-2,-1,-20]],
      [[84,h+down*.64,-depth-45],[solo?3:-11,-30,3],[-4,1,-22],lit],
      [[62,h+down*.34,-depth-39],[solo?12:2,-39,4],[-8,0,-21]],
      [[42,h-10,-depth-32],[15,-36,3],[-10,0,-18],blush],
      [[25,h-13,-depth-23],[28,-24,-2],[-6,-6,-16]],
      [[8,h*.29,-depth-17],[37,-8,-4],[-3,-9,-11],skin],
    ]);
    const arch=h*2;
    digit(cage,thumb,[30,arch+2,-depth+7],[-1,arch+7,depth*.63],
      [-29,arch+(solo?4:-2),depth+6],14,[-.18,solo?.97:.71,.78],true);
    for(const [i,f] of fingers.entries()){
      const x=(f.x-palm.x)*mm,y=(f.y-palm.y)*mm,z=f.width*mm,top=(f.tip-palm.y)*mm;
      digit(cage,roots[i],[x+5+i*2,y-[16,13,12,10][i],-10-i*.9],
        [x+[9,8,3,5][i],y+[-4,3,-1,-9][i],z+7],
        [x+[4,1,0,-3][i],top,z+4],f.radius*mm*1.06,[(i-1.5)*.27,-.24,1]);
    }
  }
  // Darken creases tucked under the belly and near the cuff once, at
  // fit time. Distances are in millimetres, independent of fish size.
  for(let i=0;i<p.length;i++){
    if(surface[4*i+3]===3)continue;
    const {x,y,z}=p[i];
    const h=contact(length*mm,native,x+palm.x*mm);
    const dy=y+palm.y*mm-h.y-h.radius;
    const a=.99281*z-.11971*dy,b=.11971*z+.99281*dy;
    const radius=Math.hypot(a/h.width,b/h.radius);
    const gap=(radius-1)*Math.hypot(a,b)/Math.max(radius,.01);
    const shadow=.3+.7*T.MathUtils.smoothstep(gap,-3,21);
    const wrist=surface[i*4+3]===0?.42+.58*T.MathUtils.smoothstep(surface[4*i+1],1.6,2.7):1;
    const ao=shadow*wrist;
    rgb[3*i]*=ao;
    rgb[3*i+1]*=ao*(1-.16*(1-shadow));
    rgb[3*i+2]*=ao*(1-.22*(1-shadow));
  }
  return cage.finish();
}

// Use the lake's existing sun and sky. The coordinates travel with the
// skin: palm across / along, finger across / joint, nail bed, and sleeve
// angle / distance. Fade the fine marks before they become sub-pixel.
function handMaterial(){
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.62});
  mat.onBeforeCompile=shader=>{
    const varying='varying vec4 vHand; varying vec3 vSkinPoint;\n';
    shader.vertexShader='attribute vec4 detail;\n'+varying+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vHand=detail; vSkinPoint=position;');
    shader.fragmentShader=varying+`
      float blur;
      float crease(float d,float width){
        return (1.-smoothstep(width*.12,width+blur,abs(d)))*width/(width+.45*blur);
      }
      float mottle(vec2 p){
        vec2 st=fract(p);
        st=st*st*(3.-2.*st);
        vec2 f=floor(p);
        float i=dot(f,vec2(1.,131.));
        vec4 dots=fract((vec4(i)+vec4(0.,1.,131.,132.))*.1031);
        dots*=dots+33.33;
        dots=fract(dots*(dots+.3));
        return mix(mix(dots.x,dots.y,st.x),mix(dots.z,dots.w,st.x),st.y);
      }
      float fibre(float a){
        return cos(a)*(1.-smoothstep(1.,3.4,fwidth(a)));
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float u=vHand.x, t=vHand.y, v=vHand.z, piece=vHand.w;
      // Take derivatives before the skin and fabric branches diverge.
      vec4 footprint=fwidth(vHand);
      blur=min(.21,.45*(footprint.y+.28*footprint.x));
      float rolloff=1.-smoothstep(.55,1.75,fwidth(vSkinPoint.x)*1000.);
      float exposure=clamp(.5+.7*v,0.,1.);
      float moisture=0.;
      float sheen=0.;
      float palm=(1.-smoothstep(.0,.83,piece))*smoothstep(.08,.79,-v)*smoothstep(1.1,2.6,t);
      if(piece>2.5){
        // Turned knit, gold piping, and a felled seam along the shell.
        float a=atan(t,u);
        blur=min(.08,.31*(footprint.x+footprint.y));
        float rib=(1.-smoothstep(78.,84.,v))*smoothstep(55.,59.,v);
        diffuseColor.rgb*=1.+rib*(.20*fibre(54.*a)+.04*fibre(108.*a));
        float strip=crease(v-82.,1.85);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.61,.385,.133),strip*.78);
        float edge=mod(a+1.17,3.14159265)-1.57;
        float shell=smoothstep(85.,92.,v);
        diffuseColor.rgb*=1.+shell*(.23*crease(edge+.05,.03)-.54*crease(edge,.04)
           +.36*crease(edge-.05,.02)*(.5+.5*fibre(v*1.13)));
      }else{
        float marks=0.;
        if(piece<.12){
          float inward=smoothstep(.18,.89,-v);
          float crown=exp(-3.7*(u+.54)*(u+.54)-.85*(t-3.84)*(t-3.84));
          float heel=exp(-6.*(u-.56)*(u-.56)-.74*(t-3.45)*(t-3.45));
          float hollow=exp(-4.8*(u-.02)*(u-.02)-1.75*(t-4.43)*(t-4.43));
          diffuseColor.rgb*=vec3(1.)+palm*(1.-smoothstep(.0,.12,piece))*(vec3(.10,-.065,-.065)*(crown+heel)
            -vec3(.088,.11,.14)*hollow);
          float palmLine=t-5.24-.21*u+.49*u*u+.066*sin(6.2*u+.8);
          float base=t-2.42-.27*u*u+.19*u;
          float pad=u+.04+.102*(t-3.85)*(t-3.85);
          marks=inward*(.23*crease(palmLine,.045)*smoothstep(-.65,.41,u)
            +.18*crease(palmLine-.42+.21*u,.044)*(1.-smoothstep(-.04,.64,u))
            +.34*crease(pad,.028)*smoothstep(2.32,3.3,t)*(1.-smoothstep(4.25,5.36,t))
            +.29*crease(base,.061)+.16*crease(base+.24+.085*u,.035)
            +.18*crease(base+.48+.11*u+.035*sin(7.2*u),.049)*(1.-smoothstep(.2,.79,abs(u-.13)))
            +.10*crease(base+.74+.07*u,.061)*smoothstep(-.3,.42,u)
            +.12*crease(pad-.093+.035*sin(t*9.),.019)*smoothstep(2.8,3.8,t)*(1.-smoothstep(4.,4.5,t))
            +.11*crease(t-3.6+.49*u+.11*sin(5.*u),.045)
            +.17*crease(t-4.71+.71*u-.13*sin(4.6*u),.044)*(1.-smoothstep(.22,.78,abs(u-.1)))
            +.12*crease(t-4.92+.47*u+.16*cos(4.1*u),.035)*smoothstep(-.12,.51,u)
            +.09*crease(u-.245+.19*sin(t*2.1),.024)*smoothstep(3.1,4.,t)*(1.-smoothstep(4.55,5.4,t)));
          marks+=exposure*.09*crease(t-5.4-.12*cos(12.57*u),.1);
          marks*=1.-smoothstep(.0,.12,piece);
        }else if(piece>.93&&piece<1.1){
          float fold=t-.131*u*u-.044*u-.016*sin(u*9.+t*2.);
          float joint=min(abs(fold-1.02),abs(fold-2.06));
          marks=.28*crease(joint,.04)+.16*crease(joint-.12+.043*u,.029);
          marks+=.09*crease(joint-.183+.063*u,.021);
          marks*=max(0.,(1.-.66*u*u)*(.91-.25*v));
          // Warmth at the pads, especially at the outer edge of a bent joint.
          diffuseColor.rgb*=mix(vec3(1.),vec3(1.07,.87,.90),smoothstep(1.8,2.8,t)*(.48+.4*exposure));
        }
        diffuseColor.rgb*=vec3(1.)-vec3(.72,.95,1.)*marks;
        // Broken highlights over the knuckles and a broad reflection
        // on each nail. The highlight rotates as the wrist rolls.
        vec3 mm=vSkinPoint*1000.;
        vec2 p=vec2(mm.x+.54*mm.z,mm.y+.73*mm.z);
        float fleck=mottle(p*.33);
        float grain=(mottle(p*1.16)-.5)*rolloff;
        diffuseColor.rgb*=1.+.131*grain+.067*(fleck-.5);
        // Wet fingertips catch more light than the wrist inside the cuff.
        float wet=mix(.28,1.,smoothstep(.35,1.,piece));
        moisture=piece>1.5?.86:.23+wet*(.41*fleck+.16*grain);
        sheen=piece>1.5?.74:wet*smoothstep(.65,.96,fleck+.69*grain)*(.45+.46*exposure);
      }
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=piece>2.5?.88:.75-.51*moisture;
    `).replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      if(piece<2.5){
        // The fish and the curled fingers shade the hollow of the palm.
        reflectedLight.directDiffuse*=1.-.32*palm;
        reflectedLight.directSpecular*=1.-.63*palm;
        float rim=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),3.);
        float sky=pow(max(0.,dot(normal,vec3(-.24,.61,.755))),22.);
        totalEmissiveRadiance+=vec3(.168,.15,.136)*diffuseColor.rgb;
        totalEmissiveRadiance+=vec3(.08,.081,.084)*moisture*(.8*rim+sky);
        totalEmissiveRadiance+=vec3(.158,.173,.184)*sheen*(.35*rim+sky*sky);
      }
    `);
  };
  return mat;
}

// In rod space +Y runs up the blank. The fingers come from below
// the cork. The thumb runs along its top, pointing at the first guide.
export function makeRodGrip(){
  const cage=sculpture(1);
  const wrist=[68,82,12];
  sleeve(cage,wrist,[.62,-.65,-.44]);
  const {thumb,roots}=hand(cage,[
    [[108,40,-16],[8,-16,-27],[18,14,-2],edgeTone],
    [[87,62,-1],[7,-17,-24],[16,12,-2],edgeTone],
    [wrist,[7,-17,-24],[15,10,-2]],
    [[53,104,15],[8,-24,-24],[17,11,-4],lit],
    [[36,124,13],[4,-32,-21],[21,7,-4]],
    [[28,142,4],[0,-39,-14],[17,3,-8]],
    [[22,152,-13],[-4,-42,-9],[12,1,-10],blush]
  ]);
  digit(cage,thumb,[20,157,30],[3,188,24],[-7,216,19],13.8,[-.96,-.12,1],true);
  for(const [i,root] of roots.entries()){
    const y=[187,163,142,122][i],r=[10.2,10.4,9.8,8.6][i];
    digit(cage,root,[-6,y+4-i*1.2,-25+i*.8],[-23.6+i*.52,y,-6-i],
      [[-13,-12,-14,-16][i],y-8+i*3,[19,19,16,11][i]],r,[-.9,.04-i*.1,.45]);
  }
  for(let j=0;j<cage.p.length;j++){
    const {x,z}=cage.p[j];
    const ao=.51+.49*T.MathUtils.smoothstep(Math.hypot(x,z),12,29);
    for(let k=3*j;k<3*j+3;k++)cage.rgb[k]*=ao;
  }
  const grip=new T.Mesh(cage.finish(),handMaterial());
  grip.name='Rod grip';
  return grip;
}

// Frame the whole fish against the water. Widen the vertical field on a
// phone so the same arms can reach a large trout in portrait.
export const holdPitch=.426;
export function holdFov(aspect){
  return 2*Math.atan(T.MathUtils.clamp(.411/aspect,Math.tan(43*Math.PI/360),1))*180/Math.PI;
}
function frameHold(group,length,native,height,aspect,lift=1,time=0){
  const span=Math.min(.52,aspect*Math.tan(holdFov(aspect)*Math.PI/360));
  const distance=Math.max(native?.373:.407,length*.6/span);
  const lowering=(1-lift)**2;
  const breath=Math.sin(time*2.28)*lift;
  const angle=holdPitch-.035;
  group.position.set(-length*.11,height-(Math.sin(angle)+.96*lowering)*distance+breath*.003,
    -distance*(Math.cos(angle)+.22*lowering));
  const turn=Math.sin(time*1.25)*.026*lift;
  const solo=length<.345;
  const angleX=native?.09:solo?-.016:-.084;
  const angleZ=native?-.024:solo?-.122:-.058;
  group.rotation.set(angleX+breath*.018,-.115+turn,angleZ-.013*Math.sin(time*1.74)*lift,'YXZ');
}

function sleeveFor(material,tackle){
  return (wrist,axis,width,cover)=>{
    const mesh=new T.Mesh(fitSleeve(wrist,axis,width,tackle,cover),material);
    mesh.name='Sleeve';
    return mesh;
  };
}

export function makeTackleHands(rig){
  const fabric=handMaterial(),contacts=[];
  const cork=tackleGrip('cork',fabric,sleeveFor(fabric,'cork'),contacts,rig);
  if(!cork){
    fabric.dispose();
    return;
  }
  const reel=tackleGrip('reel',fabric,sleeveFor(fabric,'reel'),null,rig);
  return {cork,reel,contacts};
}

function support(plan,material,pads,rig,animate=true){
  const {length,native}=plan;
  const shade=({x,y,z})=>{
    const h=contact(length,native,x);
    const dy=y-h.y-h.radius;
    const gap=(Math.hypot((.99281*z-.11971*dy)/h.width,(.11971*z+.99281*dy)/h.radius)-1)*h.width;
    return .29+.71*T.MathUtils.smoothstep(gap,-.004,.022);
  };
  const posed=poseGrip(plan,material,pads,shade,sleeveFor(material),rig);
  if(posed)return posed;
  const root=new T.Mesh(model(plan,animate,pads),material);
  return {root,flex(open){root.morphTargetInfluences[0]=open;}};
}

function freeSupport(group){
  group.traverse(child=>{
    child.skeleton?.dispose();
    child.geometry?.dispose();
  });
  group.clear();
}

export function makeCradle(rig){
  const group=new T.Group();
  const supports=group.userData.supports=new T.Vector3();
  group.name='Catch and release';
  group.visible=false;
  let key,hands;
  const fabric=handMaterial();
  // Fit once when the fish approaches the lure. A catch can still be
  // raised directly if the browser did not have time to prepare it.
  function fit(kind,length){
    const id=kind+length;
    if(id===key)return false;
    freeSupport(group);
    const plans=gripPlan(length,kind==='catfish');
    const pads=group.userData.pads=[];
    supports.set(.39+plans[0].palm.x/length,.39+plans.at(-1).palm.x/length,plans[0].scale/length);
    hands=plans.map(plan=>{
      const hand=support(plan,fabric,pads,rig);
      hand.root.name=plan.side<0?'Left hand':'Right hand';
      group.add(hand.root);
      return hand;
    });
    while(pads.length<6)pads.push(new T.Vector4(3,3,3,0));
    group.userData.open=undefined;
    key=id;
    return true;
  }
  function update(s,height,aspect,reduced,actual){
    const held=s.phase==='landed' || s.lift>0;
    // A late download may replace the fallback on the next catch,
    // including a recapture of the very same fish.
    if(group.visible && !held)key=undefined;
    group.visible=held;
    if(!held)return group;
    const native=s.kind==='catfish',length=actual||s.length/100;
    fit(s.kind,length);
    // Carry the hold clock across the phase transition. Starting a new
    // breath as the player lets go makes the whole catch jump sideways.
    const time=(s.holdTime||0)+s.time;
    const lift=.26*(1-T.MathUtils.smoothstep(time,.12,.57));
    // A quick release may start before the arms reach full height.
    const ease=s.phase==='release'?T.MathUtils.smoothstep(1-s.lift/(s.releaseLift||1),0,.63):0;
    const open=reduced?0:lift+ease*(1-lift);
    if(open!==group.userData.open){
      for(const hand of hands)hand.flex(open);
      group.userData.open=open;
    }
    frameHold(group,length,native,height,aspect,s.lift,reduced?0:time);
    return group;
  }
  function dispose(){
    freeSupport(group);
    fabric.dispose();
  }
  return {group,update,fit,dispose};
}

// The Canvas guide-fish is flat, but the hands still have to pass both
// behind and in front of it. Shade the same mesh into the cached catch
// picture once, with reciprocal depth for the guide and both hands.
export function paintCradle(width,height,kind,cm){
  const art=document.createElement('canvas');
  art.width=width;art.height=height;
  const ctx=art.getContext('2d',{willReadFrequently:true});
  const native=kind==='catfish',length=cm/100;
  const aspect=width/height,pose=new T.Group(),pads=[];
  const fabric=handMaterial();
  for(const plan of gripPlan(length,native))pose.add(support(plan,fabric,pads,undefined,false).root);
  frameHold(pose,length,native,0,aspect);
  const lens=new T.PerspectiveCamera(holdFov(aspect),aspect,.075,4);
  lens.rotation.x=-holdPitch;
  lens.updateMatrixWorld();
  pose.updateMatrixWorld(true);
  const focal=height*lens.projectionMatrix.elements[5]*.5;
  const view=new T.Matrix4().multiplyMatrices(lens.matrixWorldInverse,pose.matrixWorld);
  // The painted profile represents the near flank, a little in front of
  // the centre line. Let it cover the heel of the hand below the fish.
  const plane=new T.Plane(V(0,0,1),-.016*length).applyMatrix4(view);
  function project(x,y,z){
    const p=V(x,y,z).applyMatrix4(view);
    return {x:width/2-p.x*focal/p.z,y:height/2+p.y*focal/p.z,step:-focal/p.z};
  }
  const nose=project(-.39*length,-.009*length,0),tail=project(.61*length,-.059*length,0);
  const dx=tail.x-nose.x,dy=tail.y-nose.y;
  drawFish(ctx,kind,(nose.x+tail.x)/2,(nose.y+tail.y)/2-length*focal*.021/plane.constant,
    Math.hypot(dx,dy),0,Math.atan2(dy,dx),1,pose.children.length);
  ctx.globalCompositeOperation='source-atop';
  for(const p of pads){
    if(p.z<0)continue; // A curled pinky on the far side casts no shadow here.
    const {x,y,step}=project(p.x*length,p.y*length,p.z*length);
    const shadow=ctx.createRadialGradient(x,y,0,x,y,step*p.w*length*1.73);
    shadow.addColorStop(0,'#35190d85');
    shadow.addColorStop(1,'#35190d00');
    ctx.fillStyle=shadow;
    ctx.fillRect(0,0,width,height);
  }
  const image=ctx.getImageData(0,0,width,height);
  softwareMesh(image)(pose,lens,plane);
  freeSupport(pose);
  fabric.dispose();
  ctx.putImageData(image,0,0);
  return art;
}

// The catch and the moving tackle use the same CPU depth buffer. A
// negative scale mirrors the left hand and reverses triangle winding.
// Keep immutable geometry for WebGL and for future poses of this hand.
function softwareMesh(image){
  const {width,height,data:rgba}=image;
  const depth=new Float32Array(width*height);
  const cache=new WeakMap();
  const point=V(),normalAt=V(),tint=new T.Color(),view=new T.Matrix4();
  const sun=V(-.5,.78,.38).normalize(),localSun=V(),inverted=new T.Matrix4();
  return function draw(pose,lens,plane){
    depth.fill(0);
    if(!plane)rgba.fill(0);
    const focal=height*lens.projectionMatrix.elements[5]*.5;
    pose.traverseVisible(mesh=>{
      if(!mesh.isMesh)return;
      let entry=cache.get(mesh);
      if(!entry){
        const geo=mesh.isSkinnedMesh?mesh.geometry.clone():mesh.geometry;
        entry={geo,screen:new Float32Array(geo.attributes.position.count*6)};
        cache.set(mesh,entry);
      }
      const {geo,screen}=entry;
      const {position,normal,color,detail}=geo.attributes,indices=geo.index.array;
      // Only re-skin when the fingers move. Winding and casting are
      // rigid transforms of the fitted hand and its matching cuff.
      const flex=Math.round((mesh.userData.flex||0)*8);
      const moving=mesh.isSkinnedMesh && flex!==entry.flex;
      if(moving){
        for(let i=0;i<position.count;i++){
          mesh.getVertexPosition(i,point);
          position.setXYZ(i,point.x,point.y,point.z);
        }
        geo.computeVertexNormals();
        entry.flex=flex;
      }
      const winding=Math.sign(mesh.matrixWorld.determinant());
      view.multiplyMatrices(lens.matrixWorldInverse,mesh.matrixWorld);
      // Reuse the colours for small turns (including breathing).
      localSun.copy(sun).transformDirection(inverted.copy(mesh.matrixWorld).invert());
      const relight=moving || !entry.sun || localSun.dot(entry.sun)<.994;
      if(relight)(entry.sun??=V()).copy(localSun);
      const matrix=view.elements,vertices=position.array;
      for(let j=0;j<position.count;j++){
        const i=j*6,x=vertices[3*j],y=vertices[3*j+1],z=vertices[3*j+2];
        const inv=1/Math.max(.05,-(matrix[2]*x+matrix[6]*y+matrix[10]*z+matrix[14]));
        screen[i]=width/2+(matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12])*focal*inv;
        screen[i+1]=height/2-(matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13])*focal*inv;
        screen[i+2]=inv;
        if(!relight)continue;
        const {x:nx,y:ny,z:nz}=normalAt.fromBufferAttribute(normal,j).transformDirection(mesh.matrixWorld);
        const cloth=detail && detail.getW(j)>2.5;
        const light=.36+.79*Math.max(0,-.5*nx+.78*ny+.38*nz);
        const shine=(cloth?.026:.115)*Math.max(0,-.27*nx+.55*ny+.79*nz)**24;
        if(color)tint.fromBufferAttribute(color,j).multiply(mesh.material.color);
        else tint.copy(mesh.material.color);
        tint.multiplyScalar(light).addScalar(shine).convertLinearToSRGB().multiplyScalar(255).toArray(screen,i+3);
      }
      triangles(screen,indices,winding,plane,focal);
    });
  };
  function triangles(screen,indices,winding,plane,focal){
    const n=plane?.normal;
    for(let j=0;j<indices.length;j+=3){
      const a=indices[j]*6,b=indices[j+1]*6,d=indices[j+2]*6;
      const x=screen[a],y=screen[a+1];
      const bx=screen[b]-x,by=screen[b+1]-y,dx=screen[d]-x,dy=screen[d+1]-y;
      const area=bx*dy-dx*by;
      if(winding*area>=-1e-6)continue;
      const x0=Math.max(0,Math.ceil(x+Math.min(0,bx,dx))),x1=Math.min(width-1,x+Math.max(0,bx,dx));
      const y0=Math.max(0,Math.ceil(y+Math.min(0,by,dy))),y1=Math.min(height-1,y+Math.max(0,by,dy));
      if(x0>x1 || y0>y1)continue;
      for(let v=y0;v<=y1;v++)for(let u=x0;u<=x1;u++){
        const beta=((u-x)*dy-(v-y)*dx)/area,gamma=((v-y)*bx-(u-x)*by)/area;
        const alpha=1-beta-gamma;
        if(beta<0||gamma<0||alpha<0)continue;
        const k=v*width+u,z=alpha*screen[a+2]+beta*screen[b+2]+gamma*screen[d+2];
        if(z<=depth[k])continue;
        if(plane && !depth[k] && rgba[k*4+3]>90 && z<(n.z-((u-width/2)*n.x+(height/2-v)*n.y)/focal)/plane.constant)continue;
        depth[k]=z;
        for(let p=0;p<3;p++)rgba[k*4+p]=alpha*screen[a+3+p]+beta*screen[b+3+p]+gamma*screen[d+3+p];
        rgba[k*4+3]=255;
      }
    }
  }
}

// One bounded surface for the Canvas rod, including the turning knob.
// Frame and project the real guides so the fly leaves the same tip.
export function tacklePainter(root,lens){
  const art=document.createElement('canvas'),ctx=art.getContext('2d');
  const leader=root.getObjectByProperty('isLine',true),p=V();
  let image,draw;
  return (c,w,h)=>{
    const scale=Math.min(1.35,Math.sqrt(385000/(w*h)));
    const width=Math.round(w*scale),height=Math.round(h*scale);
    if(!image || art.width!==width || art.height!==height){
      art.width=width;art.height=height;
      image=ctx.createImageData(width,height);
      draw=softwareMesh(image);
    }
    // SkinnedMesh refreshes the inverse bind transform in updateMatrixWorld.
    root.parent.updateWorldMatrix(true,false);
    root.updateMatrixWorld(true);
    draw(root,lens);
    ctx.putImageData(image,0,0);
    c.save();
    c.beginPath();
    const line=leader.geometry.attributes.position;
    for(let i=0;i<line.count;i++){
      p.fromBufferAttribute(line,i).applyMatrix4(leader.matrixWorld).project(lens);
      c.lineTo((1+p.x)*w/2,(1-p.y)*h/2);
    }
    c.strokeStyle='#f5dba2bf';
    c.lineWidth=.9;
    c.stroke();
    c.drawImage(art,0,0,w,h);
    c.restore();
  };
}
