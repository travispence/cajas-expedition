// Climbing the study snag. Units are fractions of bird length, with the
// bird facing local -Z. The bark is at zero before translating by reach.
import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from '../../vendor/three.module.js';

const V=(x,y,z)=>new Vector3(x,y,z);
function indexed(xyz,index,rgb){
  const g=new BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position',new Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new Float32BufferAttribute(rgb,3));
  g.computeVertexNormals();
  return g;
}

// The ordinary perch foot remains available in flight. Only a bird
// actually working a trunk needs this shape and its two flexions.
export function climbingFoot(sp,side){
  const L=sp.length,heavy=sp.guide===66;
  const plane=sp.barkReach/L;
  const xyz=[],index=[],rgb=[],flex=[],lift=[],claws=[];
  const feather=sp.bodyColor(.54,-.74,.21).multiplyScalar(.7);
  const bars=new Color(sp.spots);
  const scute=new Color(sp.legColor).multiplyScalar(1.87), nail=new Color(0x272625);
  function tube(points,n=6){
    let axis=V(1,0,0);
    for(const [j,[x,y,z,r,base,power=0,hold=0,shade=1]] of points.entries()){
      const at=V(x,y,z);
      const tangent=V(...(points[j+1]??points[j])).sub(V(...(points[j-1]??points[j]))).normalize();
      const around=tangent.clone().cross(axis).normalize();
      axis=around.clone().cross(tangent).normalize();
      const start=xyz.length/3;
      for(let i=0;i<n;i++){
        const a=i*2*Math.PI/n;
        const p=at.clone().addScaledVector(axis,r*Math.cos(a)).addScaledVector(around,r*Math.sin(a));
        xyz.push(side*p.x*L,p.y*L,(p.z-plane)*L);
        const light=(.97+.23*Math.cos(a)+.12*Math.sin(a))*shade;
        rgb.push(base.r*light,base.g*light,base.b*light);
        flex.push(side*power*.002*L,-power*.006*L,-power*.012*L);
        lift.push(-side*hold*.006*L,hold*.017*L,hold*.034*L);
        if(!j)continue;
        const k=start+i,m=start+(i+1)%n;
        if(side===1)index.push(k-n,m-n,k,m-n,m,k);
        else index.push(k-n,k,m-n,m-n,k,m);
      }
    }
  }
  // Stagger the two grips. In Campephilus the broad stance puts more
  // of the lower leg against the trunk and the hallux is substantial.
  const x=heavy?.069:.059, h=.198+side*.016;
  const knee=heavy?.109:sp.guide===65?.102:.115;
  const ankle=heavy?.032:.037;
  tube([[.038,h+.023,knee+.056,.037,feather,1],
        [.048,h+.002,knee+.021,.042,feather,1],
        [.054,h-.009,knee,.035,feather,.92],
        [.058,h-.013,knee-.017,.029,bars,.81,.09,.98],
        [.059,h-.021,knee-.024,.027,feather,.74,.12,.96],
        [.059,h-.026,knee-.034,.022,feather,.62,.18,.82],
        [.059,h-.029,knee-.037,.017,bars,.6,.22,.94],
        [.059,h-.031,knee-.04,.01,scute,.57,.25,.71],
        [x,h-.044,ankle+.014,.0083,scute,.46,.55,1.07],
        [x,h-.049,ankle+.008,.0092,scute,.44,.59,.82],
        [x,h-.049,ankle,.0116,scute,.41,.64,1.26],
        [x,h-.043,ankle-.006,.0091,scute,.34,.68,.93],
        [x,h-.039,ankle-.008,.0084,scute,.29,.72,1.36],
        [x,h-.036,ankle-.011,.0077,scute,.25,.77,.69],
        [x,h-.029,ankle*.59,.0081,scute,.19,.83,1.29],
        [x,h-.023,ankle*.51,.0078,scute,.15,.89,.71],
        [x,h-.012,.014,.0087,scute,.09,.95,1.22],
        [x,h,.011,.0117,scute,0,1],
        [x,h+.004,.01,.0078,scute,0,1]],6);
  // II and III pull upwards, IV swings sideways on a vertical trunk.
  // The inner hind toe is short and partly tucked behind the tarsus.
  const digits=[[-.028,.058], [.015,.073], [heavy?.042:.052,-.007],
    heavy?[.025,-.058]:[-.012,-.037]];
  for(const [k,[dx,dy]] of digits.entries()){
    const r=heavy?.00674:.00602;
    const rows=[[0,.01,1.23,1.26],[.2,.0085,1.07,1.08],[.36,.0068,.94,.71],
      [.52,.0066,.97,1.31],[.65,.0073,.81,.88],[.74,.0084,.78,1.29],
      [.80,.0092,.63,.82],[.90,.0084,.52,1.68],[.965,.0051,.31,1.62],[1,0,.05,1.75]];
    const pts=rows.map(([u,z,scale,shade],j)=>{
      const sway=.006*Math.sin(u*Math.PI);
      return [x+u*dx+sway*(k?1:-1),h+dy*u+sway*(k===2?1:0),
        z,r*scale,j>5?nail:scute,0,1,shade];
    });
    const sides=k<2?5:4;
    tube(pts,sides);
    claws.push(xyz.length/3-sides);
  }
  const g=indexed(xyz,index,rgb);
  g.morphTargetsRelative=true;
  g.morphAttributes.position=[flex,lift].map(a=>new Float32BufferAttribute(a,3));
  g.userData.claws=claws;
  return g;
}

export function holdBark(leg,geo,p){
  const {toes,hip,side,base}=leg, {sp}=geo;
  if(p.cling>.8){
    if(toes.geometry===geo.leg){
      const pair=geo.barkFeet??=[climbingFoot(sp,-1),climbingFoot(sp,1)];
      toes.geometry=pair[side>0?1:0];
      toes.updateMorphTargets();
      hip.position.set(0,0,0);hip.rotation.set(0,0,0);
      hip.scale.setScalar(1);
    }
    hip.position.y=(p.hitch??0)*sp.length;
    toes.morphTargetInfluences[1]=p.release??0;
    toes.morphTargetInfluences[0]=Math.max(0,Math.min(1,(1.69-p.bodyPitch)/.22));
    return true;
  }
  if(toes.geometry!==geo.leg){
    toes.geometry=geo.leg;toes.updateMorphTargets();
    hip.position.copy(base);
  }
  return false;
}

// On a vertical surface the legs fold under a sloping body. Set the
// head joint in the fixed plane of the trunk, then express it in torso
// coordinates. This lets the neck extend without swinging the entire
// animal around its centre. The original reach still locates the tip.
export function brace(body,head,sp,p){
  const k=p.cling;
  if(!k){body.position.z=0;return;}
  const L=sp.length;
  const force=Math.max(0,Math.min(1,(1.69-p.bodyPitch)/.22));
  const small=sp.guide===65,heavy=sp.guide===66;
  const spring=p.release??0;
  body.position.y+=L*((p.hitch??0)-.01*spring);
  const step=(heavy?.062:small?.029:.045)*L;
  body.position.z=-k*(step+L*(.006*force-.006*spring));
  const pitch=(heavy?1.914:small?1.823:1.848)-.085*force+.051*spring;
  const delta=(pitch-p.bodyPitch)*k;
  body.rotation.x+=delta;
  head.rotation.x-=delta;
  const {beak,head:h}=sp;
  const reach=h.forward+h.r*.95+Math.cos(.04)*beak.length;
  const y=L*((small?.261:.232)+.007*(1-force));
  const z=reach-sp.barkReach+(1-force)*(heavy?.072:small?.047:.059)*L-body.position.z;
  const a=Math.cos(body.rotation.x),b=Math.sin(body.rotation.x);
  head.position.y+=k*(a*y+b*z-head.position.y);
  head.position.z+=k*(-b*y+a*z-head.position.z);
}

// Ten overlapping rectrices. The two strong central shafts are longest.
// Their tips set the support angle. Shorter outer feathers splay either
// side of them and finish slightly above the loaded pair.
export function propFeathers(sp){
  const xyz=[],index=[],rgb=[];
  const {root,tip,length,curve}=sp.tail;
  const central=length*(1+curve*.5);
  for(let pair=4;pair>=0;pair--)for(const side of [-1,1]){
    const s=pair/4;
    for(const [j,u] of [0,.41,.78,.925,1].entries()){
      const w=(1-u)*root+u*tip;
      const x=w*(pair+.5)*.094;
      const width=w*(.076-.019*u**3-.046*u**15);
      const end=central*(1-.257*s**1.62);
      for(const [i,a] of [-1,-.14,.115,1].entries()){
        const k=xyz.length/3;
        const shaft=i===1||i===2;
        const rise=(shaft?.014:-.03)*(1-u**8);
        const y=length*(-.12*u+(.061+.076*u*u)*s+.047*Math.sin(Math.PI*u)+rise);
        xyz.push(side*(x+width*a),y,u*end);
        const pigment=sp.tailColor(u,.5+.5*s);
        pigment.multiplyScalar((shaft?1.59:i===0?.58:1.06)*(.72+.403*u));
        if(sp.guide===65 && pair>=3&&j===2)pigment.lerp(new Color(0x82664a),.35);
        rgb.push(pigment.r,pigment.g,pigment.b);
        if(i&&j)index.push(k-5,k-1,k,k-5,k,k-4);
      }
    }
  }
  return indexed(xyz,index,rgb);
}

// A broad, faceted chisel with a darker lower edge. Follow the measured
// contact at the centre of the nail, including the .04-radian rake.
export function chisel({sp,beakGeometry,headParts,at,sphere,solid}){
  const {head,beak}=sp;
  const baseY=head.up-.12*head.r,baseZ=-head.forward-.95*head.r;
  const L=beak.length*Math.cos(.04),r=beak.r;
  const xyz=[],index=[],rgb=[];
  const rings=[[-.25,1.13,1.17],[.002,.99,1],[.31,.762,.788],[.81,.419,.43],[.975,.237,.127],[1,.192,.042]];
  const section=[[0,1],[.69,.72],[1,.093],[.96,.011],[.938,-.085],[.68,-.48],[0,-.71]];
  section.push(...section.slice(1,-1).reverse().map(([x,y])=>[-x,y]));
  for(const [j,[u,w,h]] of rings.entries()){
    for(const [i,[x,y]] of section.entries()){
      const z=-L*u;
      xyz.push(r*x*w,r*y*h-z*Math.tan(.04),z);
      const c=new Color(beak.color);
      const light=y===.011?.16:y===-.085?.36:y<0?.72:.87+.48*y;
      c.multiplyScalar(light*(.95+.09*Math.sin(7*u)));
      rgb.push(c.r,c.g,c.b);
      if(!j)continue;
      const n=section.length,k=n*j+i,b=j*n+(i+1)%n;
      index.push(k-n,k,b,b,b-n,k-n);
    }
  }
  const g=indexed(xyz,index,rgb);
  const p=headParts.findIndex(part=>part.geometry===beakGeometry);
  headParts[p]={geometry:g,matrix:at(0,baseY,baseZ),paint:(x,y,z,i)=>new Color().fromArray(rgb,3*i)};
  beakGeometry.dispose();
  for(const side of [-1,1]){
    headParts.push({geometry:sphere(6,4),
      matrix:at(side*r*.755,baseY+.395*r,baseZ-.139*L,r*.085,r*.122,L*.073,-.18,.06*side,-.2*side),
      paint:solid(0x2b292b)});
  }
}

// The white stripe on a Powerful Woodpecker runs all the way from
// the chisel to the rump. Keep it in the same skin as the cheek so
// it can turn with the head without breaking at either attachment.
export function backStripes({body}){
  const {color,tract}=body.attributes;
  const variation=body.morphAttributes.color[0];
  const pale=new Color(0xf7f2d7);
  const path=[0,0,.12,.78,1.6,2.14,2.57,2.84,3.15,3.52,3.94,4.24,4.56,4.79];
  for(const [j,centre] of path.entries())for(let i=0;i<=24;i++){
    const k=25*j+i,d=Math.min(i,24-i);
    const fade=j===0?1:Math.min(1,Math.max(0,1.276-Math.abs(centre-d)));
    if(!fade)continue;
    const c=new Color().fromBufferAttribute(color,k).lerp(pale,fade**1.72);
    color.setXYZ(k,c.r,c.g,c.b);
    variation.setXYZ(k,c.r*.057,c.g*.009,-.086*c.b);
    tract.setW(k,0);
  }
}

// The hindcrown trails into several tapered vanes. The bases overlap
// the skull and each other, the narrower tips separate on the way out.
export function crest({headParts,sp,at,sphere,solid},pigment){
  const {up,r,forward}=sp.head;
  const core=sphere(8,5),p=core.attributes.position;
  for(let i=0;i<p.count;i++){
    const z=p.getZ(i), taper=1-.67*z;
    p.setXY(i,p.getX(i)*taper,p.getY(i)*taper);
  }
  core.computeVertexNormals();
  headParts.push({geometry:core,matrix:at(0,up+r*.65,-forward+r*.614,.57*r,.328*r,r*.922,-.469),paint:solid(pigment)});
  const xyz=[],index=[],rgb=[];
  for(let i=-4;i<=4;i++){
    const a=i/4,d=Math.abs(a),reach=1.516-.441*d+.034*Math.cos(i*5.1);
    for(const [j,t] of [0,.29,.67,.90,1].entries()){
      const depth=1-t,loft=.876+.35*t-.367*d;
      for(const [k,u] of [-1,0,1].entries()){
        const w=(.103+.128*depth)*(1-.81*t**9);
        const x=a*(.542-.246*t)+w*u;
        const y=loft-.41*x*x-.11*Math.abs(u)*depth-.031*t**4;
        const color=new Color(pigment).multiplyScalar((1.09-.42*d+.18*t)*(u===0?1.17:.82));
        const n=xyz.length/3;
        xyz.push(x,y,reach*t-.35*depth);
        rgb.push(color.r,color.g,color.b);
        if(j&&k)index.push(n-4,n-1,n,n-4,n,n-3);
      }
    }
  }
  const g=indexed(xyz,index,rgb);
  headParts.push({geometry:g,matrix:at(0,up,-forward,r,r,r),
    paint:(x,y,z,i)=>new Color().fromArray(rgb,3*i)});
}

function ease(t,a,b){
  const u=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return u*u*(3-2*u);
}
const pulse=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));
const bouts={
  64:[.333,.622,1.583,2.27,2.511],
  65:[.333,.785,1.583,2.16],
  66:[.333,.542,1.583,1.828],
};

// Probe bouts with pauses to inspect the bark. A small bird spends more
// of the bout with its bill in the crevice. The heavier bird strikes in
// pairs. Durations are illustrative and lengthened to read at 24 fps.
// 'hitch' is a rise along the trunk, expressed in body lengths.
export function barkSearch(sp,t,probing=true,reduced=false,canRise=true){
  const small=sp.guide===65, heavy=sp.guide===66;
  let thrust=0,blink=0,hitch=0,release=0;
  let yaw,elevation;
  if(!probing){
    const turn=pulse(t,.09,.27,.78,.98)-pulse(t,1.17,1.38,2.18,2.32);
    yaw=turn*(reduced?.14:small?.61:.49);
    elevation=.096+(reduced?0:.116*turn+.091*pulse(t,.51,.61,.693,.819));
  }else if(reduced){
    thrust=pulse(t,.061,.298,.477,.741);
    yaw=0;elevation=.058*(1-thrust);
  }else{
    for(const time of bouts[sp.guide]){
      const u=t-time, end=small?.139:heavy?.027:.051;
      const drive=pulse(u,small?-.162:-.112,-.027,end,end+(small?.132:.101));
      thrust=Math.max(thrust,drive);
      blink=Math.max(blink,pulse(u,-.061,-.027,.003,.062));
    }
    const up=pulse(t,.96,1.14,1.281,1.419);
    yaw=.17*pulse(t,.921,1.036,1.217,1.375)-.298*pulse(t,2.661,2.796,2.898,3.081);
    elevation=.185*up+.102*pulse(t,1.995,2.127,2.28,2.52);
    if(canRise){
      // Lean in before the push. Both feet come forward together,
      // followed by the load on the central pair of tail feathers.
      thrust=Math.max(thrust,.46*pulse(t,1.022,1.14,1.159,1.298));
      hitch=(small?.119:heavy?.078:.094)*ease(t,1.177,1.314);
      release=pulse(t,1.171,1.236,1.247,1.323);
    }
    yaw*=1-thrust;
    elevation*=1-thrust;
  }
  const pitch=1.69-.22*thrust;
  return {cling:1,bodyPitch:pitch,headPitch:-pitch*.45+elevation,headYaw:yaw,
    tailPitch:pitch-2.41,fold:1,legTuck:0,crouch:0,hitch,release,blink};
}

// Keep the new foothold through the next pause or interruption, without
// relocating the observation, photo target or take-off coordinate.
export function workSnag(b,tp,reduced){
  const start=b.aux.startHitch??=b.hitch??0;
  const canRise=b.dur>=1.42 && start<.12;
  Object.assign(tp,barkSearch(b.sp,b.actT,b.act==='peck',reduced,canRise));
  tp.hitch+=start;
  b.hitch=tp.hitch;
}

// Lighter, broken marks run up the throat above the black belly bars.
export function speckledThroat({body}){
  const {tract}=body.attributes;
  for(let j=11;j<=14;j++)for(let i=8;i<=16;i++){
    const k=25*j+i;
    const weight=.74-.135*(j-11)+.091*Math.sin(7*i+4*j);
    tract.setW(k,weight*(1-((i-12)*.24)**2));
  }
}
