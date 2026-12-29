// Shared by the Llaviucu field walk and the pair along Ruta 7.
import * as T from '../../vendor/three.module.js';
import {feather,featherMaterial} from './plumage.js';
import {createBird} from '../birds.js';
import {NearSkin} from '../avifauna/anatomy.js';
import {plantMesh,randomStream,v} from './mesh.js';

const tint=(hex,gain=1)=>new T.Color(hex).multiplyScalar(gain);
export const jayProfile={
  name:'Turquoise Jay',local:'Urraca turquesa',latin:'Cyanolyca turcosa',
  visible:38,openRemiges:true,closeUp:[1.8,6],length:.32,halfSpan:.198,body:[.043,.046,.078],legHeight:.04,legWidth:.0036,
  head:{r:.034,up:.023,forward:.018,neck:.027},
  beak:{length:.032,r:.0103,color:'#171c22'},
  wing:{rootChord:.088,tipChord:.068,sweep:.034,round:.86,inner:.47,camber:.011},
  tail:{length:.099,root:.034,tip:.054,curve:.14},
  eye:'#100f0e',legColor:'#393438',
  bodyColor(x,y,z){
    const blue=y>.32?0x158ca0:y<-.35?0x398295:0x188a9b;
    return tint(blue,.83+.17*y+.17*(1-z)+.075*Math.sin(x*19+z*53));
  },
  headColor(x,y,z){
    if((z<-.57 && y>-.21 && y<.58) || (Math.abs(x)>.36 && y<.43 && y>-.17+Math.min(0,-z*.47)))return tint(0x101d27);
    return tint(y>.34?0x89daec:0x77cddd,.94+.13*y);
  },
  wingColor(u,w){
    const sky=smooth(w+.27*u,.22,.96);
    return tint(0x16879f,(1.08-.26*u)*(1-.065*Math.cos(27*u+2*w)))
      .lerp(tint(0x104d6f,1-.17*u),.73*sky+.27*smooth(u,.32,.92));
  },
  tailColor(u,w){return tint(0x104159,1.04-.38*u+.21*Math.cos(w*31));},
};

// Section profiles in the perched pose, in millimetres above the body pivot.
// Each row gives height, breast, back and half-width. The neck has no seam
// when the jay looks over its shoulder.
const pitch=.342;
const sections=[
  [-46.5,1,1,0],[-44,-24,29,14],[-38,-43,55,25],[-31,-54,75,32],
  [-24,-63,86,37],[-17,-69,90,40],[-6,-76,86,43],[6,-80,72,43],
  [17,-82,55,42],[29,-82,35,39],[40,-83,14,36],[48,-85,-1,34],
  [58,-91,-12,33],[69,-98,-15,34],[80,-98,-16,34],[91,-92,-22,31],
  [101,-80,-32,23.5],[106,-68,-42,13],[107.6,-55,-55,0],
];
// Only the sampling changes. Every level uses the same cross sections,
// head pivot, toe positions and absolute scan time.
const detail={
  close:{sides:112,rings:6,bill:[16,18],wing:[11,4],rows:[0,1,2,3,4],toe:5,tail:6,eye:12},
  branch:{sides:36,rings:2,bill:[7,10],wing:[6,2],rows:[0,2,4],toe:2,tail:4,eye:8},
  distant:{sides:24,rings:1,bill:[4,8],wing:[5,2],rows:[4],toe:1,tail:3,eye:6},
};
const lerp=T.MathUtils.lerp,smooth=T.MathUtils.smoothstep;
const toBody=new T.Matrix4().makeRotationX(-pitch);
const local=(x,y,z)=>v(x,y,z).multiplyScalar(.001).applyMatrix4(toBody);
function contour(j,t){
  const a=sections[Math.max(0,j-1)],b=sections[j],c=sections[j+1],d=sections[Math.min(j+2,sections.length-1)];
  return b.map((q,k)=>q+.5*t*(c[k]-a[k]+t*(2*a[k]-5*q+4*c[k]-d[k]+t*(3*(q-c[k])+d[k]-a[k]))));
}
// The eye stripe and narrow collar would break into patches if painted
// solely on the distant mesh's vertices. Share one small mirrored pattern.
let faceMap;
function facePattern(){
  if(faceMap)return faceMap;
  const size=256,data=new Uint8Array(size*size*4),roll=randomStream(491);
  data.fill(255);
  for(let x=0;x<size;x++){
    const u=1-2*(x+.5)/size;
    if(u<-.39)continue;
    const mask=12.8*Math.sqrt((u+.39)*(1.35-u));
    for(let y=0;y<size;y++){
      const band=(y+.5)*67/size-20+.61*(roll()-.5)+.16*Math.sin(x*1.6);
      const bib=u>-.29?3.7-Math.abs(band+9-21*(1-u)):-1;
      const bill=Math.min(35*(u-.81),band-9,37-band);
      const a=smooth(Math.max(mask-Math.abs(band-23-4*u),bib,bill),-.58,.58);
      const i=(y*size+x)*4;
      data[i]=255-a*201;data[i+1]=255-a*212;data[i+2]=255-a*199;
    }
  }
  faceMap=new T.DataTexture(data,size,size);
  faceMap.colorSpace=T.SRGBColorSpace;
  faceMap.minFilter=T.LinearMipmapLinearFilter;faceMap.magFilter=T.LinearFilter;
  faceMap.generateMipmaps=true;faceMap.needsUpdate=true;
  return faceMap;
}
function mantle(body,head,{sides,rings}){
  const m=plantMesh(),roll=randomStream(910);
  const weights=[],joints=[],uv=[];
  const base=new T.Matrix4().makeRotationX(-pitch*.55).setPosition(head.position);
  const toFace=base.clone().invert();
  const steps=(sections.length-1)*rings;
  for(let j=0;j<=steps;j++){
    const k=Math.min(Math.floor(j/rings),sections.length-2);
    const [y,front,back,r]=contour(k,j/rings-k);
    for(let i=0;i<sides;i++){
      const a=2*Math.PI*i/sides,u=Math.cos(a),s=Math.sin(a),grain=roll();
      const z=lerp(back,front,.5+.5*u);
      const taper=1-.47*smooth(z,10,93);
      const p=local(r*s*taper,y,z);
      const f=p.clone().applyMatrix4(toFace).multiplyScalar(1000);
      uv.push(.5-.5*u,T.MathUtils.clamp((f.y+20)/67,0,1));
      const shade=.77+.23*grain+.06*u+.05*Math.cos(19*a-y*.66);
      const pigment=tint(0x167f98).lerp(tint(0x20a6b8),.72*smooth(y,-34,39)+.18*u)
        .lerp(tint(0x67cbd9),smooth(f.y,-19,14)).lerp(tint(0x93deed),smooth(f.y,20,41))
        .lerp(tint(0xe1f1f0),smooth(f.y,30,46)*smooth(u,.23,.93));
      const n=m.point(p,pigment,shade);
      const h=smooth(y-.25*Math.max(0,z+46),14,61);
      weights.push(1-h,h,0,0);joints.push(0,h>0?1:0,0,0);
      if(j>0){
        const next=i===sides-1?n+1-sides:n+1;
        m.quad(n-sides,n,next,next-sides);
      }
    }
  }
  const g=m.finish('Crown, throat and breast');
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  const material=featherMaterial();
  material.map=facePattern();
  // The existing body and head pivots also serve as the skin joints. The
  // bill and eyes stay rigid, and the breast follows the body independently.
  const plumage=new NearSkin(g,material,[body,head],[new T.Matrix4(),toFace]);
  plumage.name='Mantle';
  body.remove(body.children[0]);
  body.add(plumage);
}
function bill([steps,sides],lower=false){
  const m=plantMesh(),half=sides/2,ring=half+1;
  // Both halves close along the same curved seam. The dark face across
  // each half is visible when the mandible drops during a whistle.
  for(let j=0;j<=steps;j++){
    const t=j/steps;
    for(let i=0;i<ring;i++){
      const a=Math.PI*(i/half+(lower?1:0));
      const depth=(1-t**1.42)*(.83+.17*Math.cos(3*t));
      const k=m.point(v(10.5*Math.cos(a)*depth,-5.4*t**3+Math.sin(a)*depth*9.7,-41*t)
        .multiplyScalar(.001),i===0||i===half?0x0b0d13:0x273440,1+.36*Math.sin(a));
      if(j>0){
        const n=i===half?k-half:k+1;
        m.quad(k-ring,k,n,n-ring);
      }
    }
  }
  return m.finish(lower?'Mandible':'Culmen');
}

// A curved fan of primaries and shorter coverts resting on the flanks.
// Sample the same sections as the breast so each vane follows its surface.
function foldedWing(m,side,roll,level){
  const [length,width]=level.wing;
  function flank(y,z){
    if(y<=sections[0][0] || y>=sections.at(-1)[0])return 0;
    let j=0;
    while(j<sections.length-2&&sections[j+1][0]<y)j++;
    const t=T.MathUtils.inverseLerp(sections[j][0],sections[j+1][0],y);
    const [,front,back,r]=contour(j,t);
    const u=(2*z-front-back)/(back-front);
    return r*(1-.47*smooth(z,10,93))*Math.sqrt(Math.max(0,1-u*u));
  }
  for(const row of level.rows){
    const n=level===detail.close?(row===0?9:11):7;
    for(let i=0;i<n;i++){
      const u=(i+.5)/n,offset=u-.5;
      const start=-49+(level===detail.distant?0:row*14)+84*offset*offset+
        (12-2*row)*offset+roll()*4;
      const tip=row===4?111-18*u-19*offset*offset:
        7+row*17+8*Math.sin(u*3)+offset*5+roll()*5;
      const hue=level===detail.distant?0x136f89:[0x168c9f,0x12859c,0x117994,0x116989,0x115575][row];
      const gain=.93+.19*roll();
      for(let k=0;k<=length;k++){
        const t=k/length,z=lerp(start,tip,t);
        const chord=1-.72*smooth(z,27,119);
        const y=8-z*.36+offset*51*chord+5*Math.sin(t*Math.PI)+row*.41;
        const half=(42/n)*chord*(.29+.71*Math.sin(Math.PI*t**1.5)**.44);
        for(let col=0;col<=width;col++){
          const q=col*2/width-1,dy=q*half;
          const f=flank(y+dy,z);
          const rear=lerp(25,9,smooth(z,42,115))*(1-.2*offset);
          const edge=Math.max(f,rear*smooth(z,-24,39));
          const rise=(2.4+.91*(4-row)+1.13*Math.sin(Math.PI*t)+.86*(1-q*q))
            *smooth(t,0,.51)-2.6*(1-t);
          const x=edge+rise+dy*.14;
          const shade=(.79+.21*t+.12*u)*(1-.119*Math.abs(q)+(q===0 ? .093:0));
          const p=m.point(local(side*x,y+dy,z+.35*dy),hue,gain*shade);
          if(k&&col)m.quad(p-width-2,p-1,p,p-width-1);
        }
      }
    }
  }
}
function plumage(bird,level,gripRadius){
  const body=plantMesh(),tail=plantMesh(),roll=randomStream(813);
  const material=featherMaterial();
  bird.group.traverse(m=>{if(m.isMesh)m.material=material;});
  const head=bird.group.getObjectByName('Head');
  const upper=head.children[0],jaw=new T.Mesh(bill(level.bill,true),material);
  upper.geometry=bill(level.bill);
  upper.name='Culmen';jaw.name='Mandible';
  upper.position.set(0,.0182,-.044);
  jaw.position.copy(upper.position);
  head.add(jaw);
  mantle(bird.group.getObjectByName('Body'),head,level);
  const eyes=[];
  const iris=new T.MeshStandardMaterial({color:0x21150d,roughness:.26});
  const pupil=new T.MeshStandardMaterial({color:0x060609,roughness:.14});
  const catchlight=new T.MeshBasicMaterial({color:0xfff5e2});
  // Bent tarsi and curved toes wrap the branch in the close-up. Both hips
  // keep the shared rig's original transform and foothold.
  for(const hip of bird.group.children.filter(g=>g.name==='Leg')){
    const foot=plantMesh();
    const side=Math.sign(hip.position.x),ankle=v(0,-.013,.012);
    const pad=v(side*.001,-.038,side*(gripRadius ? .0015 : .006));
    const faces=level===detail.close?7:4;
    foot.stem(v(0,.012,-.001),ankle,.006,.0039,0x364851,faces);
    foot.stem(ankle,pad,.0034,.0026,0x342f32,faces);
    for(const a of [-.6,0,.6,Math.PI]){
      let p=pad;
      const reach=a===0?.025:.019;
      for(let i=1;i<=level.toe;i++){
        const t=i/level.toe;
        // Keep the pad and each toe on the cylindrical top of the bough.
        // The last, dark segment hooks just below the bark.
        const dz=-Math.cos(a)*reach*t;
        const drop=gripRadius ? gripRadius-Math.sqrt(gripRadius**2-(pad.z+dz)**2)
          +.0016*t+.0027*t**5 : .002*t+.004*t**3;
        const q=pad.clone().add(v(Math.sin(a)*reach*t,-drop,dz));
        foot.stem(p,q,.0022-.0012*t,t===1?.0003:.0017,t===1?0x1e2126:0x534541,level===detail.close?5:3);
        p=q;
      }
    }
    hip.children[0].geometry=foot.finish('Gripping toes');
  }
  const up=v(0,1,0);
  for(const side of [-1,1]){
    foldedWing(body,side,roll,level);
    for(const [radius,mat,x,y,z] of [[.0051,iris,.031,.027,-.028],[.0036,pupil,.0328,.027,-.028],
        [.00094,catchlight,.0359,.029,-.029]]){
      if(level!==detail.close && mat===pupil || level===detail.distant && mat===catchlight)continue;
      const eye=new T.Mesh(new T.SphereGeometry(radius,level.eye,Math.round(level.eye*.67)),mat);
      eye.position.set(side*x,y,z);head.add(eye);eyes.push(eye);
    }
  }
  // Six overlapping pairs make a gently graduated, blue-black fan.
  // The tip spacing remains tighter than the combined vane widths.
  for(let i=5;i>=0;i--)for(const sign of [-1,1]){
    const edge=(i+.5)/5.5;
    feather(tail,v(.014*sign*edge,.001-.002*edge,0),
      v(.026*sign*edge,-.008-.008*edge**2,.127-.016*edge**2),.0054,
      v(1,-.58*sign*edge,0).normalize(),up,0x11536f,.86+.21*roll(),level.tail);
  }
  const trunk=bird.group.getObjectByName('Body');
  for(const side of ['Left wing','Right wing'])trunk.getObjectByName(side).visible=false;
  trunk.getObjectByName('Tail').children[0].geometry=tail.finish('Tail feathers');
  const wings=new T.Mesh(body.finish('Folded wings'),material);
  wings.name='Folded wings';
  trunk.add(wings);
  return {eyes,jaw};
}
export function createJay(resolution='close',gripRadius){
  const bird=createBird('turquoise-jay',0,jayProfile);
  const {eyes,jaw}=plumage(bird,detail[resolution],gripRadius);
  const legs=bird.group.children.filter(g=>g.name==='Leg');
  bird.group.traverse(mesh=>{if(mesh.isMesh)mesh.castShadow=mesh.receiveShadow=true;});
  function scan(time,motion={}){
    const p=bird.pose;
    const tilt=.5+.5*Math.sin(time*1.21);
    p.crouch=motion.crouch??0;
    p.legTuck=motion.tuck??0;
    p.bodyRoll=motion.roll??0;
    p.bodyPitch=pitch+.021*Math.sin(time*2.2)+(motion.tip??0);
    p.headYaw=-.08-.57*Math.tanh(3.9*Math.sin(time*1.05+.93))+(motion.look??0);
    p.headPitch=.08-.18*tilt+.09*Math.cos(time*2.03);
    if(motion.glance){
      const {yaw,pitch,weight}=motion.glance;
      p.headYaw=lerp(p.headYaw,yaw,weight);
      p.headPitch=lerp(p.headPitch,pitch,weight);
    }
    p.tailPitch=.064+.035*Math.sin(time*1.68)+(motion.tail??0);
    bird.apply(p);
    jaw.rotation.x=-.325*(motion.call??0);
    const blink=Math.abs((time+.22*Math.sin(time*.77))%4.7-3.8);
    const open=smooth(blink,0,.081);
    for(const eye of eyes){
      eye.scale.y=.06+.94*open;
      // The catchlight follows the iris under the closing lid.
      if(eye.material.isMeshBasicMaterial)eye.position.y=.027+.002*open;
    }
    // The stock ground bird shortens its leg as it bends. Leave these
    // toes fixed on the grip until both legs tuck for the airborne phase.
    if(p.crouch)for(const hip of legs){
      hip.position.y=jayProfile.legHeight;
      hip.scale.y=1;
    }
  }
  scan(0);
  return {bird,scan};
}

// The Canvas renderer consumes vertex colours. Sample the same painted
// face map once on its lightweight mesh so it keeps the mask and collar.
function bakeMask(bird){
  const mantle=bird.group.getObjectByName('Mantle');
  const {uv,color}=mantle.geometry.attributes;
  const {width,height,data}=mantle.material.map.image;
  const ink=new T.Color();
  for(let i=0;i<uv.count;i++){
    const x=Math.round(uv.getX(i)*(width-1)),y=Math.round(uv.getY(i)*(height-1));
    const j=4*(x+y*width);
    ink.setRGB(data[j]/255,data[j+1]/255,data[j+2]/255,T.SRGBColorSpace);
    color.setXYZ(i,ink.r*color.getX(i),ink.g*color.getY(i),ink.b*color.getZ(i));
  }
  mantle.material.map=null;
}

// Use projected length, including the lens and viewport height.
export function perchedJay(gripRadius,software=false){
  const group=new T.Group(),levels=new Map();
  group.name='Llaviucu perch';
  let active;
  function update(seconds,distance,fov,height,motion){
    const pixels=height*jayProfile.length/(2*Math.max(distance,.01)*Math.tan(fov*Math.PI/360));
    const key=software?'distant':pixels>=180?'close':pixels>=56?'branch':'distant';
    if(!levels.has(key)){
      const model=createJay(key,gripRadius);
      if(software)bakeMask(model.bird);
      levels.set(key,model);
    }
    const view=levels.get(key);
    if(active!==view){
      group.clear();
      group.add(view.bird.group);
      active=view;
    }
    view.scan(seconds,motion);
    return key;
  }
  function dispose(){
    // The hidden flight wings and shared face map belong to the rig cache.
    const owned=new Set();
    for(const {bird} of levels.values())bird.group.traverseVisible(m=>{
      if(m.isSkinnedMesh)m.skeleton.dispose();
      if(m.isMesh){owned.add(m.geometry);owned.add(m.material);}
    });
    for(const resource of owned)resource.dispose();
    group.clear();
    levels.clear();
    active=null;
  }
  return {group,update,dispose,restBodyY:jayProfile.legHeight+jayProfile.body[1]*.82};
}
