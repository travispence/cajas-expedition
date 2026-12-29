// The bundled Quaternius llama (CC0) contributes the armature, gait clips,
// placement and semantic attachments. Retime the clips on the path,
// overlay weight transfer and sample the moving joints for both skin and
// fleece. All sections are in cm in the shared forward-X frame.
import {Euler,Matrix4,Quaternion,Vector3} from '../../vendor/three.module.js';
import {rig,sides} from '../llaviucu/fauna-shapes.js';
import {mix,smooth,stream,refreshNormals,surface,tau} from '../llaviucu/mammal-surface.js';
import {growCoat} from '../llaviucu/mammal-coat.js';
import {eyesOf} from '../llaviucu/mammal-face.js';

const V=()=>new Vector3();
const axis=new Vector3(1,0,0);
const sectors=22;
const cream=0xe2d2b9,soot=0x342822;

// A ring is a blend of two landmarks, an offset, and two radii. Transport
// the cross-sections along the curve joining the control points. The
// transverse axis stays in the plane of the shoulders to avoid twist.
function strand(m,n,rows){
  const rings=rows.map(([a,b,t,dx,dy,h,w,ink],j)=>{
    const start=m.ring(n,(up,side,i)=>{
      const c=typeof ink==='function'?ink(up,side):ink;
      m.point(0,0,0,c);
    },j===0);
    return {a,b,t,dx,dy,h,w,start,c:V()};
  });
  m.cap(rings[0].start,n,false);
  m.cap(rings.at(-1).start,n,true);
  const along=V(),up=V(),side=V();
  return pos=>{
    for(const {a,b,t,dx,dy,c} of rings){
      c.lerpVectors(a,b,t);
      c.x+=dx;c.y+=dy;
    }
    for(let j=0;j<rings.length;j++){
      const {c,h,w,start}=rings[j];
      along.subVectors(rings[Math.min(j+1,rings.length-1)].c,rings[Math.max(j-1,0)].c).normalize();
      up.set(-along.y,along.x,0).normalize();
      side.crossVectors(along,up);
      for(let i=0;i<n;i++){
        const a=h*Math.cos(tau*i/n),b=w*Math.sin(tau*i/n);
        pos.setXYZ(start+i,c.x+up.x*a+side.x*b,c.y+up.y*a+side.y*b,c.z+side.z*b);
      }
    }
  };
}

function fleece(m,points,p){
  const {Back:A,Hips:B,Torso:C,Shoulders:D,Neck:E,Head:F}=points;
  const body=h=>mix(p.side,p.low,smooth(h,-.36,-1));
  const top=h=>mix(p.side,p.cheek,smooth(h,.31,1)*.54);
  const count=sectors;
  const step=strand(m,count,[
    [A,B,0,-2,-5,5,6,body],[A,B,.08,-1,-6,15,15,body],
    [A,B,.32,0,-8,22,19,body],[A,B,.61,0,-10,26,22,body],
    [A,B,1,0,-13,27,23.2,body],[B,C,.33,0,-14,26.5,22,body],
    [B,C,.68,0,-15,25.7,21.5,body],[B,C,1,0,-16.6,26.4,22,body],
    [C,D,.28,0,-18.3,27.6,22.3,body],[C,D,.52,0,-19.1,28.8,22.5,body],
    [C,D,.77,0,-18.1,28,22,body],[C,D,.88,0,-10,23,20,body],
    [D,E,.045,0,-2,17.8,17,top],[D,E,.26,0,0,15.2,15.1,top],
    [D,E,.64,0,0,13.7,13,top],[D,E,1,0,0,12,11.5,top],
    [E,F,.26,0,0,11.1,10.5,top],[E,F,.52,0,0,10.6,10.2,top],
    [E,F,.74,0,0,10.5,9.8,top],[E,F,.89,0,0,9.1,8.8,top],
    [E,F,1,0,0,6.9,6.2,top],
  ]);
  // A normal to the neck curve reverses direction at the shoulder as
  // the animal bends. Guide the outer and inner edge independently so
  // the fleece covers the folded throat through that turn.
  const from=V(),to=V(),tangent=V(),back=V(),chest=V();
  function boundary(pos,t,side,dst){
    from.fromBufferAttribute(pos,8*count+side);
    to.fromBufferAttribute(pos,15*count+side);
    tangent.subVectors(F,E).normalize();
    const reach=from.distanceTo(to)*.36;
    const f=1-t;
    dst.lerpVectors(from,to,t*t*(3-2*t));
    dst.x+=3*t*f*f*reach;
    dst.addScaledVector(tangent,-3*t*t*f*reach);
  }
  return pos=>{
    step(pos);
    for(let j=9;j<15;j++){
      const t=(j-8)/7;
      boundary(pos,t,0,back);
      boundary(pos,t,count/2,chest);
      for(let i=0;i<count;i++){
        const h=.5+.5*Math.cos(i*tau/count);
        pos.setXY(j*count+i,back.x*h+chest.x*(1-h),back.y*h+chest.y*(1-h));
      }
    }
  };
}

// Locks hang under gravity. Each root lies in a rest triangle of the
// animated fleece. The tuft inherits its three vertices' movement, with
// a small trailing tip, rather than remaining vertical in bone space.
// These are part of the opaque mantle, omitted from its instanced fur.
function locks(m,p,seed){
  const random=stream(seed^0x328fba34),roots=[],count=sectors;
  for(const side of sides)for(let i=0;i<260;i++){
    const r=random()**1.18*16.8+.8;
    const row=Math.floor(r),j=2+Math.floor(8.91*random());
    const ring=(row*count)+(side>0?j:count-j);
    const a=ring,b=ring+side,c=ring+count;
    const u=(1-(r-row))*random(),v=r-row;
    const base=m.pos.length/3;
    const tuft=3.6+8.2*random()+(row<10&&j>6?3.35:0);
    const spread=1.9+3.1*random();
    const fall=tuft*(row>13?.57:1);
    const width=.19+.89*random();
    const angle=-.26+.65*random();
    const ink=mix(row>12?p.cheek:p.side,p.low,.61*random());
    const muted=mix(ink,soot,random()*.23);
    const light=mix(ink,cream,.18*random());
    for(const paint of [muted,muted,ink,light,light])m.point(0,0,0,paint);
    for(const ix of side>0?[0,2,1,2,3,1,2,4,3]:[0,1,2,2,1,3,2,3,4])m.indices.push(base+ix);
    roots.push({a,b,c,u,v,side,base,spread,fall,width,angle});
  }
  const centre=V(),edge=V();
  return (pos,t)=>{
    const swing=.011*Math.sin(3.4*t);
    for(const {a,b,c,u,v,side,base,spread,fall,width,angle} of roots){
      centre.fromBufferAttribute(pos,a).multiplyScalar(1-u-v)
        .addScaledVector(edge.fromBufferAttribute(pos,b),u)
        .addScaledVector(edge.fromBufferAttribute(pos,c),v);
      const {x,y,z}=centre,d=spread*side,lean=(angle+swing)*fall;
      pos.setXYZ(base,x-width,y,z-d*.15);
      pos.setXYZ(base+1,x+width,y,z-d*.15);
      pos.setXYZ(base+2,x-.53*width-.33*lean,y-.51*fall,z+.83*d);
      pos.setXYZ(base+3,x+.66*width-.33*lean,y-.54*fall,z+.93*d);
      pos.setXYZ(base+4,x-lean,y-fall,z+d);
    }
  };
}

// Soften the crown and give the rim of each ear short, pale guard
// hairs. Comb the fringe out from the forehead toward the brows.
function forehead(part,p,random){
  for(let j=0;j<72;j++){
    const x=1.5+8.6*random(),z=(random()-.5)*14;
    const y=11.1-.21*(x-2)-.064*z*z;
    const bend=.65+random()*2.3;
    const dx=.7+random()*3.67;
    const dz=(random()-.41)*4.21;
    const width=.18+.27*random();
    const shade=mix(p.cheek,p.muzzle,.36*random());
    part.sheet(3,1,(t,u)=>{
      const rise=bend*Math.sin(2.82*t);
      return [x+dx*t,y-1.22+rise-.18*dx*t,z+t*dz+width*(1.01-t)*(u-.5),
        mix(shade,p.side,.55*t)];
    });
  }
}

// Llamas walk in lateral couplets. At 1.13 m/s the cycle here covers
// 1.18 m and the forefoot follows its own side's hind foot by 10% of a
// cycle. Shorten the steps at grazing speed. Use actual travel at turns
// and the requested gait in the stationary inspection turntable.
function pathPhase(object,toLocal){
  const path={phase:.23,still:1,lean:0,toLocal};
  const prior=V();
  let heading,cycle=0;
  path.advance=(speed,dt)=>{
    const yaw=object.rotation.y,c=Math.cos(yaw),s=Math.sin(yaw);
    const turn=heading===undefined?0:Math.atan2(Math.sin(yaw-heading),Math.cos(yaw-heading));
    const dx=object.position.x-prior.x,dz=object.position.z-prior.z;
    prior.copy(object.position);
    const d=heading===undefined?0:Math.hypot(dx,dz,.35*turn);
    heading=yaw;
    const track=d>.000001&&d<.49;
    const pace=track&&dt>0?Math.min(1.74,d/dt):speed;
    const stride=Math.min(1.31,.43+.66*pace);
    // On a tight bend shorten the step. Otherwise an outside foot
    // has to skid around a much longer arc than the body travels.
    const turns=Math.min(1.85*dt,Math.abs(turn)/.79);
    const progress=track?Math.max(d/stride,turns):speed*dt/stride;
    path.carry=track&&d<stride*.39;
    path.stopping=!track&&d<.000001&&speed<.001;
    path.dt=dt;
    path.still=path.carry?0:Math.min(1,path.still+dt);
    path.weight=smooth(pace,.02,.31);
    const centimetres=track?d*100/progress:stride*100;
    path.slow=1-smooth(pace,.42,.65);
    path.lag=.15-.06*smooth(pace,.32,1.4);
    path.duty=.69-.086*smooth(pace,.31,1.53);
    path.travel=track?(-s*dx-c*dz)*centimetres/d:centimetres;
    path.lateral=track?(c*dx-s*dz)*centimetres/d:0;
    path.yaw=track?turn/progress:0;
    cycle=(cycle+progress)%1;
    path.phase=(cycle+.23)%1;
    return cycle;
  };
  return path;
}

function limb(m,points,p,side,front,upper,floor,path,group,feet){
  const key=front?'Front':'Back',s=side===1?'R':'L';
  const a=points[key+'UpLeg'+s],c=points[key+'Foot'+s];
  const proximal=V(),knee=V(),pad=V(),u=V(),v=V();
  const start=m.indices.length;
  const limb=strand(m,10,[
    [proximal,knee,0,0,14,7,5,p.side],[proximal,knee,0,0,6,front?11:14.5,8.7,p.side],
    [proximal,knee,.16,0,0,front?10.1:14,9.1,p.side],[proximal,knee,.46,0,0,front?8.1:10.6,7.5,p.side],
    [proximal,knee,.72,0,0,front?6.1:7.1,5.8,p.low],[proximal,knee,.9,0,0,5,4.1,p.low],
    [proximal,knee,1,0,0,4.49,3.9,p.low],[knee,pad,.12,0,0,3.36,3.35,p.low],
    [knee,pad,.53,0,0,2.69,2.66,p.low],[knee,pad,.81,-1,0,3,3.1,p.low],
    [knee,pad,.88,-1,0,3.5,3.12,p.low],[knee,pad,.98,0,0,2.57,3,p.low],
    [knee,pad,1,.7,-.43,2.23,2.23,p.low],
  ]);
  upper.push(...m.indices.slice(start,start+10*6*8));
  const digits=sides.map(i=>{
    const base=V(),toe=V();
    const pad=strand(m,8,[
      [base,toe,0,-2,0,2.2,1.53,soot],[base,toe,.26,0,0,2.59,1.92,p.low],
      [base,toe,.69,0,-.52,2.1,1.8,p.low],[base,toe,.85,0,-.72,1.76,1.53,soot],
      [base,toe,1,0,-1,.99,1.09,soot],
    ]);
    return {base,toe,i,pad};
  });
  const plant=V(),last=V(),rest=c.clone(),mark=V();
  feet[front?(side>0?1:0):(side>0?3:2)]=mark;
  let previous,progress,walking=false,settle=0,rise=0,landing=0;
  const anchor=V();
  return pos=>{
    const {weight,phase,lag,duty,travel,lateral,yaw,lean}=path;
    const uStep=(phase+1-(front?lag:0)-(side===1?.5:0))%1;
    const swing=Math.max(0,(uStep-duty)/(1-duty));
    const advance=smooth(swing,.064,.936);
    // In the field aim directly at the *next* planted position, then
    // ease toward it through swing. Easing the target as well as the
    // foot would force a second acceleration just before touchdown.
    const stride=weight*(.5*duty-uStep+(path.carry&&swing>0?1:advance));
    const lift=Math.max(0,Math.sin(Math.PI*swing))**1.64*weight;
    // One forefoot braces, the other steps back to bring the brisket down.
    const shift=Math.min(lean,smooth(path.still,.43,.89));
    const brace=front?(side===1?smooth(shift,.05,.46):smooth(shift,.49,.92)):0;
    const centre=rest.x-(front?3.1:3.6)*weight+brace*(side===1?-12:8);
    const track=rest.z*(.82+.095*smooth(Math.abs(yaw),.72,1.1))+side*brace*1.8;
    // Predict the mid-stance position along the arc. Integrate
    // translation in the same turning frame as the body.
    const arc=yaw*stride,cs=Math.cos(arc),sn=Math.sin(arc);
    const along=Math.abs(arc)<1e-5?1:sn/arc;
    const across=Math.abs(arc)<1e-5?0:(1-cs)/arc;
    pad.set(centre*cs+track*sn+stride*(travel*along+lateral*across),0,
      track*cs-centre*sn+stride*(lateral*along-travel*across));
    if(path.carry&&previous!==undefined){
      last.copy(plant).applyMatrix4(path.toLocal);
      const crossing=uStep<previous;
      const t=crossing?1:Math.max(0,Math.min(1,(advance-progress)/Math.max(.0001,1-progress)));
      pad.lerp(last,1-t);
      pad.x=Math.max(centre-43,Math.min(centre+43,pad.x));
      pad.z=side*Math.max(3.25,Math.min(35,pad.z*side));
    }
    // At a stop the last stance can still be wide. Finish one side
    // first, followed by its partner. Never snap four pads to rest.
    if(walking&&path.stopping){
      anchor.copy(plant);
      landing=rise;
      const first=(phase+1-lag-(side===1?.5:0))%1>=.5;
      settle=first?.25:.49;
    }
    walking=path.carry;
    if(!path.stopping)settle=0;
    rise=(front?9.4:8.3)*lift+4.3*Math.sin(Math.PI*brace)**2;
    if(settle>0){
      settle-=path.dt;
      last.copy(anchor).applyMatrix4(path.toLocal);
      const blend=smooth(settle,.24,0);
      const reach=Math.min(1,Math.hypot(last.x-pad.x,last.z-pad.z)/9);
      pad.lerp(last,1-blend);
      rise=landing+(rise-landing)*blend+reach*5.1*Math.sin(Math.PI*blend);
    }
    previous=uStep;progress=advance;
    const level=floor(pad);
    pad.y=level;
    plant.copy(pad).applyMatrix4(group.matrixWorld);
    mark.copy(pad);mark.y+=rise;
    mark.applyMatrix4(group.matrixWorld);
    pad.y+=3.96+rise;
    proximal.copy(a);proximal.z*=.69;
    knee.lerpVectors(proximal,pad,.495);
    knee.x+=(front?4.63+(side>0?8.1:2.8)*lean:-8.1)+(front?6.3:-5.1)*lift;
    knee.y+=front?3.4*lean:3.3;
    limb(pos);
    u.copy(pad);u.y-=1.3;
    v.copy(u);v.x+=7-lift*1.39;v.y+=floor(v)-level-lift*3.34;
    last.copy(u);last.z+=2;
    const tilt=(floor(last)-level)*.5;
    for(const digit of digits){
      digit.base.copy(u);digit.base.z+=digit.i*1.28;
      digit.toe.copy(v);digit.toe.z+=digit.i*1.86;
      digit.base.y+=digit.i*1.28*tilt;
      digit.toe.y+=digit.i*1.86*tilt;
      digit.pad(pos);
    }
  };
}

// Register the oral crease with two cut rails and a recessed third
// rail. The upper lip ends in two separately weighted lobes. Transfer
// the bite to the chin without moving the bridge, cheek or eye.
function muzzle(detail,p){
  const m=surface(detail.mesh,detail.mesh.material,'Llama face');
  const sections=[[-9,0,4,4],[-7,0,8,7],[-3,0,10.9,9],[2,.1,11.3,9.9],
    [7,.15,10.65,9.6],[10,.06,9.55,9.1],[14,-.21,8.1,7.5],[18,-.2,7.1,6.2],
    [22,0,6.61,5.78],[25,0,6.26,5.52],[27,.02,6.23,5.47],[29,.05,5.99,5.21],
    [30.8,.04,5.32,4.67],[32,.1,4.35,4.13],[32.85,.17,3.21,3.42],
    [33.16,-.19,2.41,2.74]];
  const n=26,weights=[];
  for(const [j,[x,y,h,w]] of sections.entries()){
    const span=smooth(x,22,26),nose=smooth(x,27,33);
    const start=m.ring(n,(u,d,i)=>{
      const line=-2.33+.033*(x-22.5)+.31*smooth(x,29.3,32.8);
      const rail=Math.min(i,n-i);
      const seam=Math.acos((line-y)/h),gap=Math.min(.19,.184/h);
      const angle=rail<=7?(seam-gap)*rail/7:rail===8?seam:
        seam+gap+(Math.PI-seam-gap)*(rail-9)/4;
      const a=rail*Math.PI/13+(angle-rail*Math.PI/13)*span;
      const v=Math.cos(a),side=Math.sign(d),cut=rail===8?span:0;
      const dy=y+h*v,dz=Math.sin(a)*(1-.085*cut)*w;
      const pad=smooth(dy,3,.25)*smooth(dy,line-.05,line+.45)*nose;
      const groove=smooth(dz,1.5,0)*pad;
      const shade=Math.exp(-(((x-8)/5.5)**2+((v-.18)/.39)**2));
      const fur=mix(p.cheek,p.muzzle,smooth(x,7,24));
      const ink=mix(fur,soot,.83*shade);
      const chin=nose*smooth(line-dy,-.2,1.53);
      const dim=mix(ink,0x211b1a,Math.max(cut,.75*groove,.57*nose,.47*chin));
      m.point(x+.48*pad-.92*groove-.25*cut-.44*chin,dy,dz*side,dim);
      const jaw=smooth(x,10,29)*(span*(rail===8?.56:rail>8?1:0)+(1-span)*smooth(dy,-1.2,-4.4));
      weights.push([jaw,pad*side]);
    },j===0);
    if(!j)m.cap(start,n,false);
  }
  m.cap(m.pos.length/3-n,n,true);
  const mesh=m.bake(),g=mesh.geometry;
  const pos=g.attributes.position,rest=pos.array.slice();
  let active=false;
  return {
    mesh,
    chew(open,roll,reach){
      if(!active&&!open)return;
      active=!!open;
      for(let i=0;i<weights.length;i++){
        const [jaw,lip]=weights[i];
        pos.setXYZ(i,rest[i*3]-.41*jaw*open+.31*lip*reach,
          rest[i*3+1]-1.06*jaw*open+.18*lip*roll,rest[i*3+2]+.82*jaw*roll+.28*lip*open);
      }
      pos.needsUpdate=true;
      refreshNormals(g);
    },
  };
}

function cranium(part,root,p,seed){
  const detail=part(root),jaw=muzzle(detail,p);
  const eyes=eyesOf(detail.mesh,'llama',p,()=>9.64,detail);
  const random=stream(seed^0x632aa3d);
  forehead(detail,p,random);
  const ears=[];
  for(const s of sides){
    const ear=part(detail.mesh,-.35,7.7,s*5.33);
    const rows=[[-1.2,.12,soot],[-1.06,.77,p.side],[.4,.99,p.cheek],
      [1.15,1,cream],[1,.81,0xae8872],[.12,.58,0x7f5c4e],[-.61,.28,soot]];
    ear.shell(rows.length,16,(j,t)=>{
      const [x,r,tint]=rows[j],h=Math.cos(t)*r,f=.48+.58*h;
      const width=3.55*(1-.48*h);
      return [x-4.1*f+1.57*f*f,17.8*f,width*r*Math.sin(t)+s*3.74*Math.sin(f*3.16),h>.66?soot:tint];
    });
    for(let i=0;i<55;i++){
      const f=.04+.88*random(),d=(random()<.5?-1:1);
      const x=1-4.1*f+1.57*f*f,y=17.8*f;
      const w=3.55*(1.4-.82*f)*Math.sin(Math.PI*f)**.58;
      const z=d*w*.79+s*3.74*Math.sin(f*3.16);
      const reach=.83+2.6*random();
      ear.triangle([x-.84,y,z],[x-.56,y+.13,z+d*.2],
        [x+.44*reach,y+reach,z-.71*d*reach],i%3?p.cheek:cream);
    }
    ears.push({mesh:ear.mesh,s});
    // Shallow curved nostril. The trailing tip tucks into the cheek.
    detail.sweep([[29.2,2.8,s*4.41,.08,.09,0x584840],[29.96,2.51,s*4.63,.32,.31,soot],
      [30.82,2.54,s*4.24,.74,.6,0x1b1514],[31.75,2.32,s*3.62,.96,.84,0x181414],
      [32.47,1.68,s*2.98,.73,.63,0x1e1614],[32.99,1.21,s*2.22,.39,.35,soot],
      [33.03,.83,s*1.14,.17,.21,0x382d2a]],10);
    for(let i=0;i<21;i++){
      const f=(i+.47*random())/21;
      const x=6.64+3.84*f,y=2.97+.91*Math.sin(f*Math.PI),z=10.28-1.36*f-.17*Math.cos(2*f*Math.PI);
      const reach=.58+.93*random();
      detail.triangle([x,y,s*(z-.29)],[x+.14,y+.085,s*(z-.26)],
        [x-.47*reach,y+.17*reach,s*(z+reach)],i%5?soot:0x635247);
    }
    for(let i=0;i<27;i++){
      const f=random(),x=25.8+4.9*f,y=-1.8+2.79*random();
      const z=5.54-.95*f,reach=1.27+2*random();
      detail.triangle([x,y,s*(z-.34)],[x+.03,y+.064,s*(z-.34)],
        [x+.3*reach,y-.45*reach,s*(z+reach)],i%3?p.muzzle:p.cheek);
    }
  }
  const hair=growCoat(jaw.mesh,p,'llama',seed,'cheeks');
  // Give the short face a longer, forward-swept forelock. Fade
  // before it reaches the orbit and the short hair on the bridge.
  const {position,normal,aCoat,aComb}=jaw.mesh.geometry.attributes;
  const n=V(),comb=V();
  for(let i=0;i<position.count;i++){
    const h=smooth(position.getY(i),5.46,10.4)*smooth(position.getX(i),16,6);
    if(!h)continue;
    const length=.019+.021*random();
    aCoat.setZ(i,aCoat.getZ(i)+h*length);
    n.fromBufferAttribute(normal,i);
    comb.set(.71,-.47,random()-.5);
    comb.addScaledVector(n,-comb.dot(n)).normalize();
    aComb.setXYZ(i,comb.x,comb.y,comb.z);
  }
  const gaze=V();
  return {
    move(t,head,mouth,lean){
      detail.mesh.position.copy(head);
      gaze.subVectors(mouth,head).normalize();
      detail.mesh.quaternion.setFromUnitVectors(axis,gaze);
      for(const {mesh,s} of ears){
        const turn=Math.max(0,Math.sin(t*2.71+s))**9;
        mesh.rotation.set(.25*s,-s*(.41+.57*turn),.17+.11*Math.sin(t*1.79+s),'ZXY');
      }
      const chew=10.1*t+.43*Math.sin(t*2.03);
      const open=lean*(.5+.5*Math.sin(chew));
      jaw.chew(open,lean*Math.cos(chew),lean*Math.sin(7.45*t));
      eyes.update(t);hair.update(t);hair.gape(open);
    },
    dispose(){eyes.dispose();hair.dispose();},
  };
}

// Smooth each bone separately when a graze is interrupted by an alert.
// A single action weight would jump straight from folded to fully upright.
function posture(bones){
  const rotation=new Quaternion(),angles=new Euler();
  const hinges=['Shoulders','Neck','Head'].map(name=>({
    bone:bones[name],name,direction:new Vector3(),velocity:new Vector3(),
  }));
  const target=V(),slope=V();
  return function apply(pose,dt,t){
    const rate=pose?.Shoulders?5.15:6.2,decay=Math.exp(-dt*rate);
    for(const {name,bone,direction:q,velocity:v} of hinges){
      if(pose?.[name])target.fromArray(pose[name]);else target.setScalar(0);
      if(name==='Head'&&pose?.Shoulders){
        target.x+=.046*Math.sin(4.3*t);
        target.z+=.14*Math.sin(1.67*t)+.045*Math.sin(3.7*t);
      }
      q.sub(target);
      slope.copy(v).addScaledVector(q,rate);
      q.addScaledVector(slope,dt).multiplyScalar(decay).add(target);
      v.addScaledVector(slope,-dt*rate).multiplyScalar(decay);
      bone.quaternion.multiply(rotation.setFromEuler(angles.set(q.x,q.y,q.z)));
    }
    return smooth(-hinges[0].direction.x,.71,1.95);
  };
}

export function llamaSkin(object,bones,offset,seed,ground){
  const {group,part,finish}=rig('Llama fleece',.01);
  group.rotation.y=Math.PI/2;
  object.add(group);
  const random=stream(Math.imul(seed,673947)^0x6e1cb8);
  const colour=random(),light=colour>.35,pied=light&&colour<.59;
  const p={side:light?0xd6c7ac:0x936446,low:light?0xbeae96:0xb19778,
    cheek:light?cream:0x8d6954,muzzle:light?0xb9a78e:0x5a4840,head:[37,65],eye:[7.9,2.04,2.54],
    shoulder:[42,96],body:[[-60],[86]],extent:245};
  // A dark rump under an uneven light blanket and an asymmetric face
  // patch. Distance from the patch boundary is evaluated in bind space.
  if(pied){
    const centre=-36+9*random();
    p.patch=0x72462e;
    p.marking=(role,x,y,z)=>{
      if(role==='cheeks')return Math.hypot(x-4,y-2.3,z>0?z-7:z+4)-(z>0?8.7:4.4);
      const rump=Math.hypot((x-centre)*1.13,y-86,z*.46)-24;
      const chest=Math.hypot(x-37,(y-79)*.74,(z+11)*.74)-19;
      return Math.min(rump,chest)+1.9*Math.sin(y*.25+x*.4)+2*Math.cos(z*.24);
    };
  }
  const points=Object.fromEntries(Object.keys(bones).map(key=>[key,V()]));
  const toLocal=new Matrix4(),mouth=V();
  function read(){
    object.updateWorldMatrix(true,true);
    toLocal.copy(group.matrixWorld).invert();
    for(const name in points)points[name].setFromMatrixPosition(bones[name].matrixWorld).applyMatrix4(toLocal);
    mouth.fromArray(offset).applyMatrix4(bones.Head.matrixWorld).applyMatrix4(toLocal);
  }
  const surfacePoint=V();
  function floor(point){
    if(!ground)return 0;
    const transform=group.matrixWorld,vertical=Math.max(.007,transform.elements[5]);
    surfacePoint.set(point.x,0,point.z).applyMatrix4(transform);
    const {x,y,z}=surfacePoint;
    let height=(ground(x,z)-y)/vertical;
    // Pitch and roll carry a lifted foot horizontally. On a steep
    // bank refine the intersection after that first projection.
    if(Math.abs(height)>1.1&&vertical<.00993){
      surfacePoint.set(point.x,height,point.z).applyMatrix4(transform);
      height=(ground(surfacePoint.x,surfacePoint.z)-y)/vertical;
    }
    return Math.max(-17,Math.min(17,height));
  }
  read();
  const feet=[],path=pathPhase(object,toLocal);
  // The graze begins as a pose and follows the local terrain.
  // Start the reach by settling the chest, then let the actual sample
  // under the muzzle control the final part. Move the bone itself so
  // the game's head / mouth markers stay on the visible skin.
  const shoulder=bones.Shoulders,start=shoulder.position.clone(),shift=V();
  // The bundled slow clip has a stationary pelvis. Transfer weight
  // toward the supporting flank while the contralateral pair is up.
  // In the Quaternius root frame +X is left and +Y is up.
  const body=bones.Body,sample=body.position.clone(),atRest=sample.x;
  function transferWeight(){
    // The mixer can skip unchanged channels between frames.
    // Preserve its most recent sample separately from the posed joint.
    sample.copy(body.position);start.copy(shoulder.position);
    const {weight,slow,phase,duty,lag}=path;
    const beat=tau*(phase-(duty+lag)*.5);
    const centre=atRest+.115*Math.cos(beat);
    body.position.x+=(centre-body.position.x)*weight*.84;
    body.position.y+=.037*weight*slow*Math.cos(beat*2);
  }
  function feed(t){
    const {lean}=path;
    if(!lean)return;
    const pull=Math.max(0,Math.sin(t*3.51))**3;
    const level=floor(mouth)+3.7+pull*5.4;
    const settle=Math.min(0,Math.max(-22,level-mouth.y));
    const fall=lean*(-16+(settle+16)*smooth(lean,.83,1));
    shift.copy(points.Shoulders);
    shift.x+=lean*4;
    shift.y+=fall;
    shoulder.position.copy(shoulder.parent.worldToLocal(shift.applyMatrix4(group.matrixWorld)));
    read();
    points.Torso.y+=fall*.32;
    points.FrontUpLegL.y+=fall*.51;
    points.FrontUpLegR.y+=fall*.51;
  }
  const head=cranium(part,group,p,seed),legMesh=surface(group,null,'Llama legs'),upper=[];
  const spine=surface(group,null,'Llama neck and torso');
  const move=fleece(spine,points,p),legs=[];
  for(const s of sides)for(const front of [true,false])legs.push(limb(legMesh,points,p,s,front,upper,floor,path,group,feet));
  const {Back:A}=points;
  const tail=strand(spine,11,[
    [A,A,0,6,11,3.8,3.8,p.side],[A,A,0,0,9,5.6,5,p.side],
    [A,A,0,-5,1,6.6,5.4,p.side],[A,A,0,-6.6,-8,5,4.1,p.low],
    [A,A,0,-7,-14,1.62,2.4,p.low],
  ]);
  const undercoat=spine.indices.slice(),drape=locks(spine,p,seed);
  const mantle=spine.bake(),limbs=legMesh.bake();
  function pose(t){
    read();feed(t);
    const back=mantle.geometry.attributes.position;
    move(back);tail(back);drape(back,t);
    for(const solve of legs)solve(limbs.geometry.attributes.position);
    for(const {geometry:g} of [mantle,limbs]){
      g.attributes.position.needsUpdate=true;
      refreshNormals(g);
      g.boundingSphere.radius=p.extent;
    }
    head.move(t,points.Head,mouth,path.lean);
  }
  let time=random()*4;
  path.advance(0,0);
  pose(time);
  const hair=growCoat(mantle,p,'llama',seed,'fleece',undercoat);
  // Stagger the fleece edge over the ribs and the bib. Leave the
  // upper back smooth and the swinging locks out of the shell index.
  const wool=mantle.geometry.attributes;
  for(let i=0;i<sectors*19;i++){
    const depth=smooth(wool.normal.getY(i),.54,-.74);
    const wave=.63+.24*Math.sin(i*1.739)+.125*Math.cos(i*.28);
    wool.aCoat.setZ(i,wool.aCoat.getZ(i)+.037*wave*depth);
  }
  const legHair=growCoat(limbs,p,'llama',seed,'legs',upper);
  const skin=finish(),bend=posture(bones);
  return {
    group,advance:path.advance,
    feet(list){for(const foot of feet)list.push(foot.clone());return list;},
    reset(){shoulder.position.copy(start);body.position.copy(sample);},
    applyPose(pose,dt){transferWeight();path.lean=bend(pose,dt,time);},
    update(dt){time+=dt;pose(time);hair.update(time);legHair.update(time);},
    dispose(){hair.dispose();legHair.dispose();head.dispose();skin.dispose();},
  };
}
