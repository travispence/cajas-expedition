// Andean Guan · Penelope montagnii. Local axes match the Expedition birds:
// +Y is up, -Z is forward, and the origin is the top of the supporting limb.
import * as T from '../../vendor/three.module.js';
import {plantMesh,randomStream,tau,v} from './mesh.js';
import {featherMaterial} from './plumage.js';
import {gripRadius} from './guan-perch.js';
import {NearSkin} from '../avifauna/anatomy.js';

export const guanProfile={name:'Andean Guan',local:'Pava andina',latin:'Penelope montagnii',
  length:.56,halfSpan:.387,visible:39,
  // Around the skull pivot, for framing the face.
  head:{r:.031,up:0,forward:0},beak:{length:.044},closeUp:[1.5,5.6]};
export const guanHeight=.153;
const {lerp,smoothstep:smooth,clamp}=T.MathUtils;
const mm=(x,y,z)=>v(x*.001,y*.001,z*.001);
const up=v(0,1,0),across=v(1,0,0);
const headCenter=mm(0,157,-144),neckCenter=mm(0,63,-94);
const bite=mm(0,-20,-71);
const detail={
  close:{sides:88,rings:5,eye:16,bill:16,wing:9,rows:5,vanes:10,toes:5},
  branch:{sides:22,rings:2,eye:6,bill:7,wing:5,rows:3,vanes:4,toes:3},
  distant:{sides:14,rings:1,eye:4,bill:4,wing:3,rows:1,vanes:3,toes:1},
};

function part(parent,name,geo,material){
  const mesh=new T.Mesh(geo,material);
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}
function pivot(parent,name,position=v()){
  const g=new T.Group();
  g.name=name;g.position.copy(position);parent.add(g);
  return g;
}

// Millimetre sections from the rump, through the breast and curved neck,
// to the base of the bill. Last column tilts a ring as the neck rises.
const sections=[
  [167,-40,1,1,.28],[151,-37,30,31,.28],[119,-28,53,56,.27],
  [74,-18,68,69,.24],[30,-11,75,78,.18],[-11,-5,75,81,.21],
  [-43,5,69,76,.42],[-66,20,59,66,.74],[-83,41,46,52,1.03],
  [-95,66,35,40,1.22],[-103,92,30,33,1.28],[-110,115,27,30,1.32],
  [-115,135,27,30,1.12],[-126,151,29,30,.64],[-142,158,31,29,.20],
  [-157,159,29,26,.03],[-170,157,24,20,-.13],[-181,154,15,13,-.18],[-188,151,3,3,-.19],
];
function section(at){
  const j=Math.min(sections.length-2,Math.floor(at)),t=at-j;
  const a=sections[Math.max(0,j-1)],b=sections[j],c=sections[j+1],d=sections[Math.min(j+2,sections.length-1)];
  return b.map((q,k)=>q+.5*t*(c[k]-a[k]+t*(2*a[k]-5*q+4*c[k]-d[k]+t*(3*(q-c[k])+d[k]-a[k]))));
}

// A small original feather atlas. The pale edges narrow into short shafts
// on the throat, become ash grey on the crown and fade into the mantle.
let markings;
function featherMap(){
  if(markings)return markings;
  const width=512,height=512,pixels=new Uint8Array(width*height*4),roll=randomStream(41786);
  const rows=24;
  for(let y=0;y<height;y++){
    const t=y/height;
    const columnCount=t<.44?28:t<.58?22:18;
    for(let x=0;x<width;x++){
      const u=x/width,angle=tau*u;
      const row=t*rows+.27*Math.sin(angle*3+t*14)+.17*Math.cos(angle*6-t*10);
      const r=row+.12*Math.sin(angle*13+row*.8)+.084*(roll()-.5);
      const k=Math.floor(r),z=r-k;
      const f=u*columnCount+.51*k+.28*Math.cos(3*angle-k*.48)+.051*(roll()-.5);
      const d=Math.abs(f-Math.floor(f)-.5)*2;
      const q=Math.sin(127*Math.floor(f)+61*k)*.5+.5;
      const rim=smooth(z,.015,.44)*(1-smooth(z,.78,1));
      const stripe=smooth(d,.76-.13*q,.97)*rim*(.05+.20*q);
      const shaft=(1-smooth(d,.02,.12+.19*(1-z)))*rim*(.28+.68*q*q);
      const speckle=smooth(t,.27,.44)*(1-.34*smooth(t,.65,.79))*(1-smooth(t,.92,1))*
        (.32+.68*smooth(-Math.cos(angle),-.82,.52));
      const ink=(.55+.45*q)*(stripe+shaft)*speckle;
      const grain=.76+.27*roll()+.16*q-.15*d+.11*z;
      const i=(y*width+x)*4;
      pixels[i]=Math.min(255,158*grain);
      pixels[i+1]=Math.min(255,241*ink);
      pixels[i+3]=255;
    }
  }
  const map=new T.DataTexture(pixels,width,height);
  map.wrapS=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return markings=map;
}

function mantle(body,neck,head,level,software){
  const mesh=plantMesh(),uv=[],joints=[],weights=[],roll=randomStream(8591);
  const {sides,rings}=level;
  const n=(sections.length-1)*rings;
  const rump=new T.Color(0x75452d),back=new T.Color(0x5e4535),breast=new T.Color(0x574332),
    throat=new T.Color(0x413b36),crown=new T.Color(0x685f54),buff=new T.Color(0xd7d1b4);
  for(let j=0;j<=n;j++){
    const t=j/rings;
    const [z,y,w,h,a]=section(t),c=Math.cos(a),s=Math.sin(a);
    for(let i=0;i<=sides;i++){
      const u=i/sides,angle=tau*u,bend=Math.cos(angle),x=Math.sin(angle);
      const py=y+h*bend*c,pz=z+h*bend*s;
      const p=mm(w*x,py,pz);
      const tone=back.clone().lerp(breast,smooth(-bend,-.4,.91))
        .lerp(rump,1-smooth(t,1.4,4)).lerp(throat,smooth(t,5,9.6))
        .lerp(crown,smooth(t,10,15)*(.58+.36*bend));
      const shade=.72+.17*bend+.14*roll()+.14*smooth(t,10,14);
      const crest=smooth(t,6.2,10)*(1-smooth(t,14,17));
      if(software){
        if(crest && (i+j*3)%4===0)tone.lerp(buff,.24*crest);
      }else{
        // Keep feather edges in bind space, including as the neck stretches.
        tone.lerp(buff,crest*.046);
        tone.multiplyScalar(1.42);
      }
      const k=mesh.point(p,tone,shade);
      uv.push(u,j/n);
      const shoulder=smooth(t,6.7,10.45),face=smooth(t,10.3,13.5);
      joints.push(0,1,2,0);weights.push(1-shoulder,shoulder*(1-face),shoulder*face,0);
      if(i&&j)mesh.quad(k-sides-2,k-sides-1,k,k-1);
    }
  }
  const g=mesh.finish('Guan mantle');
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  const material=featherMaterial();
  if(!software){
    material.map=featherMap();
    // Pale edges sit on top of the dark ground colour. Multiplication
    // alone would lose them under the trees.
    const fibre=material.onBeforeCompile;
    material.onBeforeCompile=shader=>{
      fibre(shader);
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <map_fragment>',`vec2 coat=texture2D(map,vMapUv).rg;
          diffuseColor.rgb*=coat.r;`)
        .replace('#include <color_fragment>',`#include <color_fragment>
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.53,.496,.416),coat.g);`);
    };
  }
  const inverse=p=>new T.Matrix4().makeTranslation(-p.x,-p.y,-p.z);
  const skin=new NearSkin(g,material,[body,neck,head],[new T.Matrix4(),inverse(neckCenter),inverse(headCenter)]);
  skin.name='Mantle';skin.castShadow=skin.receiveShadow=true;
  body.add(skin);
}

// A point on the resting head skin, in the frame of the skull pivot.
function skinAt(t,angle,lift=0){
  const [z,y,w,h,a]=section(t),c=Math.cos(a),s=Math.sin(a);
  const x=Math.sin(angle),bend=Math.cos(angle);
  const out=v(x/w,bend/h*c,bend/h*s).normalize();
  return mm(w*x,y+h*bend*c,z+h*bend*s).sub(headCenter).addScaledVector(out,lift);
}
// One small feather lying along the skin from section t towards the neck.
// Its edges stay seated and only the tip lifts, so it never reads as a spike.
function faceFeather(m,level,t,angle,reach,turn,width,root,tip,pale,loft=.00042){
  const steps=level===detail.close?3:2,base=new T.Color(root),frost=new T.Color(tip);
  let last;
  for(let i=0;i<=steps;i++){
    const f=i/steps,at=t-reach*f,a=angle+turn*f;
    const mid=skinAt(at,a,.00016+loft*f*f);
    const colour=base.clone().lerp(frost,pale*smooth(f,.12,.85));
    const shade=.80+.12*f;
    if(i===steps){
      const end=m.point(mid,colour,shade);
      m.idx.push(last,end,last+1,last+1,end,last+2);
      return;
    }
    const [,,w,h]=section(at);
    const half=width*(.46+.60*Math.sin(Math.PI*(.12+.84*f)));
    const da=half*1000/Math.hypot(w*Math.cos(a),h*Math.sin(a));
    const edge=[-1,1].map(k=>skinAt(at,a+k*da,.00003+loft*.72*f*f));
    const k=m.point(edge[0],colour,shade*.93);
    m.point(mid,colour,shade*(1.02+.10*f));
    m.point(edge[1],colour,shade);
    if(last!==undefined){m.quad(last,k,k+1,last+1);m.quad(last+1,k+1,k+2,last+2);}
    last=k;
  }
}

// A gently hooked upper bill, independent mandible and small bare throat.
function face(head,level,material){
  const {bill,eye}=level;
  function jaw(lower){
    const m=plantMesh(),sign=lower?-1:1;
    const sides=level===detail.close?12:5;
    for(let j=0;j<=bill;j++){
      const t=j/bill;
      const seam=-6+1.6*Math.sin(t*Math.PI)-5*t*t;
      const z=-29-(lower?39:44)*t;
      const r=(1-.98*t**1.52)*(1-.12*Math.sin(Math.PI*t));
      for(let i=0;i<=sides;i++){
        const a=i*Math.PI/sides;
        const x=(lower?10.2:11.3)*r*Math.cos(a);
        const y=seam+sign*(.53+(lower?6.3:11.7)*r*Math.sin(a))-(lower?0:2.8*t**10);
        const color=new T.Color(lower?0x4b4140:0x363135).lerp(new T.Color(0x988474),smooth(t,.58,.98)*.86);
        const k=m.point(mm(x,y,z),color,i===0||i===sides?.17:.68+.51*Math.sin(a));
        if(i&&j)m.quad(k-sides-2,k-sides-1,k,k-1);
        if(i===sides && j)m.quad(k-sides-1,k-2*sides-1,k-sides,k);
      }
    }
    return part(head,lower?'Mandible':'Culmen',m.finish('Horn'),material);
  }
  jaw(false);
  const mandible=jaw(true);
  const bib=plantMesh(),sides=level===detail.close?18:6;
  for(let j=0;j<=sides;j++){
    const u=j/sides,w=4+12*Math.sin(Math.PI*u)**.63;
    for(let i=0;i<sides;i++){
      const a=i*tau/sides;
      const k=bib.point(mm((w*.58)*Math.sin(a),-12-44*u,-12+22*u+w*Math.cos(a)),0x9f251d,
        .61+.31*Math.cos(u*12+a*.5)**2+.15*Math.sin(a));
      if(j){const n=i===sides-1?k+1-sides:k+1;bib.quad(k-sides,n-sides,n,k);}
    }
  }
  const wattle=part(head,'Scarlet dewlap',bib.finish('Dewlap'),material);
  const eyes=[];
  const soft=new T.MeshStandardMaterial({color:0x433f41,roughness:.66});
  const iris=new T.MeshStandardMaterial({color:0xac3920,roughness:.32});
  const dark=new T.MeshStandardMaterial({color:0x0f0e0a,roughness:.19});
  const glint=new T.MeshBasicMaterial({color:0xfff6e6});
  const geom=new T.SphereGeometry(.001,eye,Math.round(eye*.75));
  const bars=plantMesh(),roll=randomStream(318);
  for(const side of [-1,1]){
    function oval(name,m,x,y,z,rx,ry,rz,parent=head){
      const eye=part(parent,name,geom,m);
      eye.scale.set(rx,ry,rz);eye.position.copy(mm(side*x,y,z));
      return eye;
    }
    oval('Orbital skin',soft,27.3,3,-9,4.5,9.2,15.5);
    const lid=pivot(head,'Eye',mm(side*30,3,-10));
    eyes.push(lid);
    oval('Iris',iris,1,0,0,2.8,6.4,6.5,lid);
    oval('Pupil',dark,3,0,-.2,1.4,3.8,3.8,lid);
    if(level!==detail.distant){
      oval('Catchlight',glint,4.1,1.9,-1.5,.48,1.01,1.01,lid);
      oval('Nostril',dark,8.9,-1,-43,.7,1.2,3.8);
    }
    // Frosted feathers of the ear coverts, in staggered rows that sweep
    // back and down from the gape. Root colour matches the skin beneath.
    const rows=level===detail.close?5:2,columns=level===detail.close?12:4;
    for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
      const s=(i+.5*(j%2)+.42*(roll()-.5))/columns,q=j/(rows-1);
      const pale=.34+.48*roll()*Math.sin(Math.PI*clamp(s*.86+.09,0,1));
      faceFeather(bars,level,15.75-3.35*s,side*(1.78+.54*q+.20*s+.05*(roll()-.5)),
        .52+.24*roll(),side*(.12+.13*roll()),.00078+.00036*roll(),0x5b5047,0xb4aa94,pale);
    }
  }
  // Short, swept feathers over the nape soften the head silhouette.
  for(let i=0;i<(level===detail.close?58:8);i++){
    const angle=(roll()-.5)*2.3,s=roll();
    faceFeather(bars,level,15.6-4.1*s,angle,.62+.34*roll(),.10*(roll()-.5),
      .00125+.0005*roll(),0x5f564b,0x978c79,.25+.4*roll(),.00035+.0011*s*Math.cos(angle));
  }
  part(head,'Cheek and crown',bars.finish('Lanceolate feathers'),material);
  return {eyes,wattle,mandible};
}

// Overlapping, convex vanes. Individual feather shafts catch the light
// along the long tail, with shorter, warmer coverts over the primaries.
function vane(m,base,tip,side,normal,width,hex,gain,steps,arch=.003){
  const colors=new T.Color(hex);
  const edge=colors.clone().lerp(new T.Color(0xbba67a),.14);
  const cols=steps>=8?4:2;
  for(let i=0;i<=steps;i++){
    const t=1-(1-i/steps)**1.75;
    const p=base.clone().lerp(tip,t).addScaledVector(normal,arch*Math.sin(Math.PI*t));
    const r=width*(.40+.61*smooth(t,0,.56))*Math.pow(Math.max(.001,1-t**6),.32);
    for(let j=0;j<=cols;j++){
      const u=2*j/cols-1;
      const q=p.clone().addScaledVector(side,u*r).addScaledVector(normal,r*(1-u*u)*.23);
      const k=m.point(q,j===0||j===cols?edge:colors,
        gain*(.69+.34*t)*(1-.26*Math.abs(u)+(j===cols/2?.13:0)));
      if(i&&j)m.quad(k-cols-2,k-cols-1,k,k-1);
    }
  }
}
function tailFan(body,level,material){
  const roll=randomStream(571),m=plantMesh();
  // A dark, cambered layer holds the overlapping feathers together on
  // edge and closes the spaces between them when the tail fans to brake.
  const n=level.vanes*2;
  for(let j=0;j<=n;j++){
    const t=j/n;
    for(let i=0;i<=n;i++){
      const a=i/n*2-1,phi=a*Math.PI,edge=Math.sin(phi);
      const w=lerp(29,53,smooth(t,0,.54))*(1-.138*smooth(t,.85,1));
      const x=w*edge,y=-5-24*edge**2*t+Math.cos(phi)*(13-6*t);
      const k=m.point(mm(x,y,(244-21*edge**2)*t),0x3c3029,.64+.21*Math.cos(phi));
      if(i&&j)m.quad(k-n-2,k-n-1,k,k-1);
    }
  }
  for(let i=-5;i<=5;i++){
    if(level===detail.distant && i%2===0)continue;
    const edge=Math.abs(i);
    // Roll neighbouring vane edges around the same arc as the core.
    // A horizontal outer web used to hang free in profile.
    const rollAxis=v(1,-.18*i,0).normalize();
    vane(m,mm(i*4,1-edge,0),mm(i*10,-1.01*i*i-1,248-edge*5),
      rollAxis,up,level===detail.distant?.021:.013,0x3c3128,.90+.28*roll(),level.vanes,.009);
    vane(m,mm(i*4,-9-edge,0),mm(i*10,-13-.88*i*i,243-edge*5),
      rollAxis,up,level===detail.distant?.021:.013,0x362d28,.85+.28*roll(),level.vanes,.002);
  }
  for(let i=-5;i<=5;i++){
    if(level===detail.distant && i%2===0)continue;
    const edge=Math.abs(i);
    vane(m,mm(i*6.5,13-edge,2),mm(i*8.3,6-i*i,106-edge*4),
      across,up,.013,0x76432f,.77+.34*roll(),level.vanes);
  }
  return part(body,'Tail',m.finish('Rounded tail'),material);
}


// Intersect the outer surface of the breast at each covert. The back
// sweeps down behind the shoulder and narrows again toward the rump.
const chest=Array.from({length:53},(_,i)=>section(i*.16));
function flank(y,z){
  for(const [cz,cy,w,h,angle] of chest){
    const c=Math.cos(angle),s=Math.sin(angle);
    if((z-cz)*c-(y-cy)*s<0)continue;
    const t=((y-cy)*c+(z-cz)*s)/h;
    return w*Math.sqrt(Math.max(0,1-t*t));
  }
  return 0;
}
// Each row starts just inside the breast. The first exposed edges form
// a curved shoulder, with shorter, rounder coverts hiding the quill bases.
function foldedVane(m,side,root,u,row,n,color,roll,level){
  const turn=111*(u-.364)**2+16*(1-smooth(u,0,.17));
  // At distance a single continuous fan represents the entire stack.
  const coarse=level===detail.distant;
  const steps=level.wing;
  const start=(coarse?-82:[-7,-33,-54,-76,-91][row])+turn+6*roll;
  const end=[204,155,99,56,12][row]-[57,49,40,27,14][row]*u**1.68+
    (roll-.5)*(row<2?7:16)+turn*(.14*row);
  const cols=steps>=8?4:2;
  for(let i=0;i<=steps;i++){
    const t=1-(1-i/steps)**1.52,z=lerp(start,end,t);
    const chord=119-88*smooth(z,15,195);
    const top=62-.4*(z+21)-.0015*(z-32)**2;
    const width=chord/n*(.79+.22*t)*Math.pow(Math.max(.001,1-t**5),.39);
    for(let j=0;j<=cols;j++){
      const a=j*2/cols-1,dy=width*a;
      const y=top-chord*(u+.013*(roll-.5))+dy;
      const curve=Math.sin(u*Math.PI);
      const edge=Math.max(flank(y,z),36+24*curve-32*smooth(z,64,230));
      const offset=(2.2+2.05*row+3.5*Math.sin(Math.PI*t)+1.22*(1-a*a))*smooth(t,0,.47);
      const x=side*(edge+offset+(coarse?8:0)-15*(1-smooth(t,0,.37)));
      const gain=(.75+.38*t)*(.83+.38*roll)*(.93+.1*u)*(.85+.17*(1-a*a));
      const k=m.point(mm(x,y,z+.38*dy).sub(root),color,gain);
      if(i&&j)m.quad(k-cols-2,k-cols-1,k,k-1);
    }
  }
}
// Fold each fan into the same stack of primaries on the flank. The
// leading edge lifts from the shoulder while the tips sweep outward.
function foldedFan(side,level,material,body){
  const root=mm(52*side,29,-43);
  function generate(open){
    const m=plantMesh(),roll=randomStream(3210+(side+1)*43);
    const pigment=[level===detail.distant?0x614533:0x3b332d,0x594335,0x684a36,0x644c38,0x574335];
    const n=level===detail.close?21:level===detail.branch?12:9;
    for(let row=0;row<level.rows;row++){
      const layer=row/level.rows;
      for(let j=0;j<n;j++){
        const u=(j+.5)/n;
        const fluctuation=roll(),shine=roll();
        const base=mm(0,0,0),tip=mm(0,0,0);
        let width,axis,normal;
        const steps=level.wing;
        if(open){
          // Inner secondaries broaden the wing. Outer primaries have
          // longer, separate tips and less chord toward the leading edge.
          const x=36+u*260,span=78+309*Math.sin(u*1.59);
          const sweep=-77+29*u+12*Math.cos(u*5.2);
          base.copy(mm(side*(x-layer*x*.31),12*Math.sin(Math.PI*u),sweep));
          const edge=146-14*u-150*u**3.4+fluctuation*9;
          tip.copy(mm(side*lerp(span,x,layer),-14+21*Math.sin(u*3.2)+18*layer,lerp(edge,sweep,layer*.92)));
          // Across each shaft in the wing plane. The primaries rotate
          // outward from the wrist, maintaining overlap at their bases.
          axis=v(side*(tip.z-base.z),0,-side*(tip.x-base.x)).normalize();
          normal=up;
          width=(.413-.15*smooth(u,.76,1))/n;
        }else{
          foldedVane(m,side,root,u,row,n,pigment[row],fluctuation,level);
          continue;
        }
        vane(m,base.sub(root),tip.sub(root),axis,normal,width,pigment[row],
          .79+.31*shine,steps,.018);
      }
    }
    return m.finish(open?'Extended wing':'Layered coverts');
  }
  const closed=generate(false),open=generate(true);
  for(const attr of ['position','normal'])closed.morphAttributes[attr]=[open.attributes[attr]];
  closed.computeBoundingBox();closed.computeBoundingSphere();
  const wing=part(body,side<0?'Left wing':'Right wing',closed,material);
  wing.position.copy(root);
  return wing;
}

function legRig(group,side,level,material){
  const ankle=pivot(group,'Hock'),foot=plantMesh();
  const pad=v(side*.021,Math.sqrt(gripRadius**2-.021**2)-gripRadius+.0004,0);
  const sides=level===detail.close?7:4;
  // Three toes forward and a shorter opposing hallux grip the rounded bark.
  for(const [spread,reach] of [[-.43,.039],[0,.052],[.56,.042],[Math.PI-.12,.028]]){
    let p=v();
    for(let i=1;i<=level.toes;i++){
      const t=i/level.toes,x=side*Math.sin(spread)*reach*t;
      const y=Math.sqrt(gripRadius**2-(x+pad.x)**2)-gripRadius-pad.y+.0025-.002*t-.006*t**6;
      const q=v(x,y,-Math.cos(spread)*reach*t);
      foot.stem(p,q,.0038-.002*t,t===1?.0004:.0031-.0013*t,t===1?0x302020:0x9e4835,sides);
      p=q;
    }
  }
  const toes=part(group,'Toes',foot.finish('Gripping toes'),material);
  const shank=plantMesh(),thigh=plantMesh();
  const count=level===detail.close?16:3;
  for(let i=0;i<count;i++){
    const t=i/count;
    shank.stem(v(0,t,0),v(0,(i+1)/count,0),.0052+.0018*(1-t),.0059+.0015*(1-t),
      i%2?0x9a4939:0x8d4036,sides);
  }
  thigh.stem(v(),v(0,.7,0),.008,.018,0x4a342a,sides);
  thigh.stem(v(0,.7,0),up,.018,.012,0x674032,sides);
  const shin=part(ankle,'Tarsus',shank.finish('Red tarsus'),material);
  const drum=part(ankle,'Thigh',thigh.finish('Feathered thigh'),material);
  const top=v(),delta=v();
  function stretch(mesh,end){
    delta.copy(end).sub(ankle.position);
    mesh.scale.y=delta.length();
    mesh.quaternion.setFromUnitVectors(up,delta.normalize());
  }
  return {toes,pose(body,advance,lift,tuck){
    toes.position.copy(pad);
    toes.position.z=advance+.072*tuck;
    toes.position.y+=lift+.11*tuck;
    toes.rotation.x=-.95*tuck-.26*Math.sin(lift*70);
    top.set(side*.027,-.038,-.022).applyQuaternion(body.quaternion).add(body.position);
    ankle.position.copy(toes.position).lerp(top,.43);
    ankle.position.z+=.026+lift*.6+tuck*.025;
    stretch(shin,toes.position);stretch(drum,top);
  }};
}


export function createGuan(resolution='close',software=false){
  const level=detail[resolution];
  const group=new T.Group();
  group.name=guanProfile.name;group.userData.species='andean-guan';
  const body=pivot(group,'Body'),neck=pivot(body,'Neck',neckCenter),head=pivot(body,'Head',headCenter);
  const material=featherMaterial();
  mantle(body,neck,head,level,software);
  const {eyes,wattle,mandible}=face(head,level,material);
  const wings=[-1,1].map(s=>foldedFan(s,level,material,body));
  const legs=[-1,1].map(s=>legRig(group,s,level,material));
  const tail=tailFan(body,level,material);
  tail.position.copy(mm(0,-11,88));
  const food=part(head,'Plucked berry',new T.SphereGeometry(.0115,level.eye,level.eye),
    new T.MeshStandardMaterial({roughness:.35}));
  const target=v(),direction=headCenter.clone().sub(neckCenter).normalize(),relative=v();
  const mandibleHinge=mm(0,-6,-29);
  const mouth=pivot(head,'Bill tip',bite);
  function pose(seconds,p={}){
    const {reach=0,tuck=0,crouch=0,spread=0,flap=0,swallow=0,foodSize=0}=p;
    body.position.set(p.sway??0,guanHeight-.032*crouch+.0018*Math.sin(seconds*2.9),0);
    body.rotation.set((p.pitch??0)-.126*reach+.012*Math.sin(seconds*1.75),0,p.roll??0);
    const alert=p.alert??0;
    const yaw=-.14-.39*Math.tanh(3.2*Math.sin(seconds*1.13+.82)+.71*Math.cos(seconds*1.34));
    head.rotation.set((-.082+.14*Math.sin(seconds*1.52))*(1-reach)*(1-tuck)+
      .36*swallow-.177*reach+.074*tuck-body.rotation.x,
      lerp(yaw*(1-tuck),-.74,alert)*(1-reach)+.35*reach,-.05*Math.sin(seconds*1.86)*(1-tuck),'YXZ');
    head.position.copy(headCenter);
    head.position.z-=.006;
    head.position.y+=.0042*Math.cos(seconds*2.6)+.009*alert-.018*crouch-.092*tuck;
    head.position.z+=.009*Math.sin(seconds*1.24)-.056*tuck;
    if(reach && p.target){
      // Contact is solved at the tip, not at the head pivot. Account for
      // the body leaning over a foot before taking the berry into the bill.
      target.copy(p.target).sub(body.position).applyQuaternion(body.quaternion.clone().invert());
      relative.copy(bite).applyQuaternion(head.quaternion);
      head.position.lerp(target.sub(relative),reach);
    }
    relative.copy(head.position).sub(neckCenter);
    neck.quaternion.setFromUnitVectors(direction,relative.clone().normalize());
    neck.position.copy(neckCenter);
    neck.position.z-=.016*tuck+.012*reach;
    neck.position.y-=.025*tuck+.008*reach;
    wattle.rotation.x=.046*Math.sin(seconds*3.4)+.10*swallow-.13*reach;
    const call=p.call??0;
    wattle.scale.y=1+.2*swallow+.13*call;
    mandible.rotation.x=-.453*(p.gape??.85*call);
    mandible.position.copy(mandibleHinge).applyQuaternion(mandible.quaternion).negate().add(mandibleHinge);
    food.visible=foodSize>0;
    if(food.visible){
      food.material.color.setHex(p.fruitColor);
      food.scale.set(foodSize,foodSize*1.12,foodSize);
      food.position.copy(bite);
      food.position.z+=.042*swallow;
      food.position.y+=.011*swallow;
    }
    const open=smooth(Math.abs((seconds+.21*Math.sin(seconds))%4.35-3.26),.012,.093);
    for(const eye of eyes)eye.scale.y=.045+.955*open;
    tail.rotation.x=.267+.026*Math.sin(seconds*1.4)+(p.tail??0)-.31*tuck-.25*reach;
    tail.scale.x=1+spread*.53;
    for(let i=0;i<2;i++){
      const wing=wings[i];
      wing.morphTargetInfluences[0]=spread;
      wing.rotation.z=(i?1:-1)*flap;
      wing.rotation.x=.12*spread*Math.cos(flap);
      legs[i].pose(body,p.steps?.[i]??(i?-.023:.023),p.lifts?.[i]??0,tuck);
    }
  }
  pose(0);
  return {group,legs,mouth,pose};
}

// Detail follows the projected length, including the field camera's zoom.
// The animation clock and foot targets are independent of the selected mesh.
export function guanModel(software=false){
  const group=new T.Group(),levels=new Map();
  group.name='Llaviucu · Andean Guan';
  let active;
  function update(time,distance,fov,height,p){
    const px=height*guanProfile.length/(2*Math.max(.01,distance)*Math.tan(fov*Math.PI/360));
    const level=software?'distant':px>180?'close':px>54?'branch':'distant';
    if(!levels.has(level))levels.set(level,createGuan(level,software));
    const view=levels.get(level);
    if(active!==view){group.clear();group.add(view.group);active=view;}
    view.pose(time,p);
    return level;
  }
  function dispose(){
    const resources=new Set();
    for(const view of levels.values())view.group.traverse(m=>{
      if(m.isSkinnedMesh)m.skeleton.dispose();
      if(m.isMesh){resources.add(m.material);resources.add(m.geometry);}
    });
    for(const r of resources)r.dispose();
    group.clear();levels.clear();active=null;
  }
  return {group,update,dispose,get active(){return active;},restBodyY:guanHeight};
}
