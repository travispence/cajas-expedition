// Lower forest geometry uses the Expedition woodland vertex format. The
// original wood, moss, shoot, weather and shadow materials remain shared.
import * as T from '../../vendor/three.module.js';
import {plantMesh,randomStream,radial,tau,golden,v} from './mesh.js';
import {COVER} from '../scenery.js';
import {bromeliad} from './plants.js';

export const canopyNames=['Sarar','Arrayán'];
export const montaneStart=Object.freeze({x:9226.4,z:4508.97,heading:1.99,pitch:-.105});
export const forestEdge=Object.freeze({x:9244.4,z:4522.32,heading:2.057,pitch:.023});

// The eastern Llaviucu–Mazán study band intersects the game's upper
// montane evergreen polygons and WorldCover. Elevation alone is insufficient.
export function forestBelt(x,elevation,zone,cover){
  if(!(x>0 && elevation>=2900 && elevation<=3400 && (zone&15)===4))return null;
  if(cover===COVER.nativeForest)return 'montane';
  return cover===COVER.shrubAndHerb?'margin':null;
}


// A second, denser tier of sprays grows along the outer branches. Positions
// are in units of height, like the Taller tree bakes. The shoot atlas has 12
// variants in each of nine light levels, from shade to exposed tips.
function foliage(tips,roll,habit){
  const pos=[],uv=[],idx=[];
  for(const {center,turn,width} of tips) {
    for(let j=0;j<21;j++){
      const a=turn+golden*j,angle=turn+1.57+(roll()-.5)*2.88;
      const reach=width*Math.sqrt(roll());
      const p=center.clone().add(radial(a,reach*.79,(roll()-.45)*width*.94))
        .add(radial(turn,reach*.23,.019*Math.sin(turn)));
      const span=width*(.41+.49*roll());
      const across=radial(angle,span,span*(roll()-.5)*.7);
      const tilt=j%4===0?1.05:roll()*.82;
      const along=radial(angle+Math.PI/2,tilt*span,span*(.86-tilt*.67));
      const tile=Math.floor(roll()*12),k=pos.length/3;
      const edge=Math.hypot(p.x,p.z);
      const row=T.MathUtils.clamp(Math.floor(4.64+4.6*(p.y-.73)+4*edge+3.9*(roll()-.55)-habit*.84),0,8);
      for(const [s,t] of [[0,0],[1,0],[1,1],[0,1]]){
        const q=p.clone().addScaledVector(across,2*s-1).addScaledVector(along,2*t-1);
        pos.push(q.x,q.y,q.z);uv.push((tile+.023+s*.954)/12,1-(row+.977-.954*t)/9);
      }
      idx.push(k,k+1,k+2,k,k+2,k+3);
    }
  }
  const crown=new T.BufferGeometry();
  crown.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  crown.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  crown.setIndex(idx);crown.computeVertexNormals();
  return crown;
}

// Use the same tip joint as the side branch and hold the conventional
// stand's height scale. Roots, stems and epiphytes must not move just
// because the higher-resolution field sheet became available.
function rootedSprays(joints,habit){
  const roll=randomStream(40319+habit*291);
  const pos=[],uv=[],idx=[];
  for(const {curve,turn,width,height} of joints){
    // Third-order wood is two straight spans between three sampled rings.
    const nodes=[0,.5,1].map(f=>curve.getPoint(f));
    for(let j=0;j<21;j++){
      const small=j%3!==0;
      const tile=(habit===1?2:14)+Number(small);
      const t=turn+golden*j+.42*roll();
      const tilt=(j%4===3?-.65:j%4===1?.75:.11)+.46*(roll()-.5);
      const reach=width*(.44+.41*roll());
      const growth=radial(t,reach,height*tilt);
      const f=.64+1.36*(j%7)/6,i=f<1?0:1;
      const start=nodes[i].clone().lerp(nodes[i+1],f-i);
      const side=radial(t+Math.PI/2,1).applyAxisAngle(growth.clone().normalize(),1.64*(roll()-.5));
      side.multiplyScalar(growth.length()*(.41+.24*roll()));
      const k=pos.length/3;
      for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]]){
        const q=start.clone().addScaledVector(side,2*x-1).addScaledVector(growth,y-26/448);
        pos.push(q.x,q.y,q.z);
        uv.push((tile%4+x)/4,1-(Math.floor(tile/4)+1-y)/4);
      }
      idx.push(k,k+1,k+2,k,k+2,k+3);
    }
  }
  const crown=new T.BufferGeometry();
  crown.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  crown.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  crown.setIndex(idx);crown.computeVertexNormals();
  return crown;
}

// The overlapping middle-distance model still has three quads at each
// former clump. Attach them to its straight, simplified branch instead
// of the finer tree's curved wood. Negative U selects the same leaf
// sheet on this material and keeps the existing edge test.
export function infillSprays(g,tree,habit){
  const {uv,position}=g.attributes;
  let n=0;
  for(let k=0;k<uv.count;k++){
    if(uv.getX(k)>=.125)continue;
    const index=Math.floor(n/3),j=n++%3;
    const {turn,width,height}=tree.model.tips[index];
    const start=tree.infillTips[index];
    const angle=turn+[.21,-1.08,1.18][j];
    const growth=radial(angle,width*(j?1.27:.78),height*[1.22,-.31,.58][j]);
    const side=radial(angle+Math.PI/2,width*.76).applyAxisAngle(
      growth.clone().normalize(),.71*Math.sin(turn+j*1.87));
    const tile=habit===1?2:14;
    for(const [i,x,y] of [[0,0,0],[1,1,0],[2,1,1],[3,0,1]]){
      const q=start.clone().addScaledVector(side,2*x-1).addScaledVector(growth,y-26/448);
      position.setXYZ(k+i,q.x,q.y,q.z);
      uv.setXY(k+i,-(tile%4+x)/4,1-(Math.floor(tile/4)+1-y)/4);
    }
    k+=3;
  }
  g.computeVertexNormals();g.computeBoundingSphere();
  return g;
}

export function timber(axes,roll,close=false){
  const pos=[],uv=[],cover=[],light=[],idx=[];
  // Transport the ring along each axis so bends preserve the grain. A
  // root flare and unequal ridges break the straight cylindrical profile.
  for(const {curve,radius,tip,order,perchRadius} of axes){
    const steps=close?[0,40,16,8][order]:[14,8,4,2][order];
    const sides=close?[0,20,9,7][order]:[10,6,4,3][order];
    let side=v(1,0,0),dist=roll()*.25;
    const phase=roll()*tau;
    for(let j=0;j<=steps;j++){
      const t=j/steps,p=curve.getPoint(t),dir=curve.getTangent(t);
      const face=v().crossVectors(dir,side).normalize();
      side=v().crossVectors(face,dir).normalize();
      const flare=order===0?1+.34*Math.max(0,1-p.y/.09):1;
      const grip=perchRadius ? T.MathUtils.smoothstep(t,.31,.45)*(1-T.MathUtils.smoothstep(t,.79,.95)) : 0;
      const r=(radius*(1-t)+tip*t)*(1+.13*Math.cos(6*t+phase))*flare;
      for(let i=0;i<=sides;i++){
        const angle=tau*i/sides;
        const n=side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(face,Math.sin(angle));
        const ridge=r*(1+.115*Math.cos(angle*3+2*t)+.068*Math.sin(angle*5-phase+7*t));
        const width=grip?T.MathUtils.lerp(ridge,perchRadius,grip*.97):ridge;
        const q=p.clone().addScaledVector(n,width);
        const k=pos.length/3;
        pos.push(q.x,q.y,q.z);uv.push(i/sides,dist);
        const damp=.37+.37*n.y+.24*Math.cos(2*angle+phase+9*t)+.31*roll()-.115*order;
        cover.push(T.MathUtils.clamp(damp,0,1));light.push(.63+.18*n.y+.12*roll()+.07*t);
        if(j&&i){const l=k-sides-1;idx.push(l-1,l,k,l-1,k,k-1);}
      }
      dist+=p.distanceTo(curve.getPoint(Math.min(1,t+1/steps)))/(.11+5*r);
    }
  }
  const g=new T.BufferGeometry();
  for(const [name,data,stride] of [['position',pos,3],['uv',uv,2],['_cover',cover,1],['_light',light,1]]){
    g.setAttribute(name,new T.Float32BufferAttribute(data,stride));
  }
  g.setIndex(idx);g.computeVertexNormals();
  return g;
}

// Two growth habits informed by Weinmannia and Myrcianthes. A taller main
// leader contrasts with a low, divided crown. These are illustrative forms.
export function forestTree(habit,botanical=false){
  const split=habit===1,roll=randomStream(811+habit*711),clumps=randomStream(143+habit);
  const axes=[],tips=[],joints=[],stems=[],epiphytes=plantMesh();
  function axis(points,radius,tip,order){
    const curve=new T.CatmullRomCurve3(points);
    axes.push({curve,radius,tip,order});
    if(order<=2){
      const count=order===0?6:order===1?3:1;
      for(let j=0;j<count;j++){
        const r=t=>radius+(tip-radius)*t;
        stems.push([curve.getPoint(j/count),curve.getPoint((j+1)/count),r(j/count),r((j+1)/count)]);
      }
    }
    return curve;
  }
  const trunk=axis(split?
    [v(0,-.066,0),v(),v(.015,.095,.014),v(.031,.19,.016),v(.023,.28,-.004),
     v(-.042,.407,.032),v(-.109,.54,.057),v(-.156,.69,.032),v(-.18,.85,.105)]:
    [v(0,-.068,0),v(),v(-.013,.105,-.017),v(-.028,.235,.006),v(.007,.345,.015),
     v(.013,.482,.022),v(-.019,.654,.075),v(.001,.77,.084),v(.051,.95,.036)],.032,.006,0);
  for(let i=0;i<6;i++){
    const a=i*golden;
    const turn=Math.sin(a*3.62);
    axis([trunk.getPoint(.18+.04*turn),radial(a,.038,.019),radial(a+.24*turn,.074,.003+.013*turn),
      radial(a+.43*turn,.12+.02*turn,-.068)],.017+.002*turn,.003,1);
  }
  // The low axis reaches out into a gap, dips, then sends up a daughter.
  // Keep both forms' central leaders available to the historic bird walks.
  const second=split?axis([trunk.getPoint(.425),v(.084,.316,.046),v(.176,.362,.018),
    v(.217,.435,-.034),v(.17,.51,-.095),v(.205,.616,-.073),v(.137,.795,-.107)],.021,.005,0):trunk;
  for(let i=0;i<13;i++){
    const a=i*golden+roll()*.68;
    const leader=i%2?trunk:second;
    const low=leader!==trunk?.16:split?.44:.49;
    const level=low+(.96-low)*i/13;
    // Two additional samples shape the secondary stem's low sweep. From
    // its midpoint up, preserve the previous spacing of its terminal buds.
    const start=leader.getPoint(leader===trunk?level:level<.5?level*4/3:(2+4*level)/6);
    const exposure=.86+.22*Math.sin(a-.78)+.13*Math.cos(a*2.81);
    const length=(.164+.171*roll())*(1-i*.032)*(split?1.1:.82)*exposure;
    const light=i<8?Math.sin(1.46*a+habit):0;
    const elbow=start.clone().add(radial(a+.42*light,length*(.48-.094*light),.057+.081*roll()+.052*light));
    const fork=elbow.clone().add(radial(a+.66*Math.cos(a*.67),length*.26,.067+.034*roll()-.026*light));
    const tip=fork.clone().add(radial(a-.31,length*(.3-.07*light),.022+.086*roll()));
    const limb=axis([start,elbow,fork,tip],.0135-i*.00058,.0028,1);
    if(i===0||i===4||i===7){
      const host=limb.getPoint(.39);
      bromeliad(epiphytes,host,.083+.029*clumps(),clumps,split && i===0);
    }
    for(let j=0;j<3;j++){
      const b=a+(j-1)*(1.15+.58*roll());
      const base=limb.getPoint(.43+.26*j);
      const end=base.clone().add(radial(b,.074+.088*roll(),.027+.085*roll()));
      const twig=axis([base,base.clone().lerp(end,.49).add(radial(b+.83,.038,-.018)),end],.0048,.0011,2);
      for(let k=0;k<2;k++){
        const c=b+(k?1:-1)*.83;
        const p=twig.getPoint(.58+.42*k);
        const center=p.clone().add(radial(c,.047,.042));
        const curve=axis([p,center.clone().lerp(p,.55).add(radial(c+.51,.012,-.011)),center],.0021,.00053,3);
        const shoot={center,turn:c,width:.073+.049*roll(),height:.074+.041*roll()};
        tips.push(shoot);
        if(botanical)joints.push({...shoot,curve,contact:base.clone().lerp(end,.58+.42*k)});
      }
    }
  }
  const wood=timber(axes,clumps),crown=foliage(tips,clumps,habit);
  // Add whole repeat intervals so the old bark map still tiles when the
  // optional grain sheet fails. Stage 34 Polylepis keeps its original UVs.
  if(botanical){
    const {uv}=wood.attributes;
    for(let k=0;k<uv.count;k++)uv.setY(k,uv.getY(k)+(split?64:192));
  }
  crown.computeBoundingBox();
  const scale=1/crown.boundingBox.max.y;
  const parts=[wood,botanical?rootedSprays(joints,habit):crown,epiphytes.finish('Branch bromeliads')];
  for(const g of parts){
    g.scale(scale,scale,scale);
    g.computeBoundingBox();g.computeBoundingSphere();
  }
  for(const stem of stems){
    stem[0].multiplyScalar(scale);stem[1].multiplyScalar(scale);
    stem[2]*=scale;stem[3]*=scale;
  }
  for(const t of tips){t.center.multiplyScalar(scale);t.width*=scale;t.height*=scale;}
  const infillTips=joints.map(({contact})=>contact.multiplyScalar(scale));
  // Use the woodland's mature and young leaf tones on the Canvas walk.
  const colours=habit?[0x263e2d,0x486435,0x768840]:[0x293e29,0x526c39,0x93a454];
  return {parts,model:{stems,tips,colours},infillTips,trunkAt:t=>trunk.getPoint(t).multiplyScalar(scale)};
}

// A low side branch on the field walk's tree, in the same height units.
// Sample the actual top of the ring for foot contact on the horizontal run.
export function lookoutBranch(){
  const limb=new T.CatmullRomCurve3([v(),v(.025,.018,.025),v(.056,.026,.057),
    v(.074,.051,.094),v(.103,.044,.124),v(.136,.048,.134),
    v(.165,.048,.136),v(.199,.05,.139),v(.223,.068,.132)]);
  const fork=new T.CatmullRomCurve3([limb.getPoint(.5),v(.135,.033,.103),v(.154,.025,.071),v(.195,.042,.046)]);
  const twig=new T.CatmullRomCurve3([limb.getPoint(.875),v(.226,.041,.161),v(.245,.054,.189)]);
  const geometry=timber([{curve:limb,radius:.009,tip:.0016,order:1},
    {curve:fork,radius:.0038,tip:.0009,order:2},{curve:twig,radius:.0024,tip:.0006,order:2}],randomStream(6164));
  const perch=v(0,-Infinity,0),p=v();
  for(let j=0;j<6;j++){
    p.fromBufferAttribute(geometry.attributes.position,6*7+j);
    if(p.y>perch.y)perch.copy(p);
  }
  return {geometry,perch,tips:[limb,fork,twig].map(c=>c.getPoint(1))};
}

// The trail camera can fill the frame with a single shoot. Fold each
// paired blade along a raised midrib and twist the tip independently.
export function arrayanLeaf(mesh,base,angle,roll,young){
  const length=.033+.027*roll(),width=length*(.21+.074*roll());
  const rise=length*(roll()-.58+(young ? .31 : 0));
  const bias=(roll()-.5)*1.05,curl=width*(roll()-.5)*2;
  const start=base.clone().add(radial(angle,.005,rise*.12));
  const leaf=young?0x768840:roll()<.5?0x486435:0x395a36;
  const light=.69+.44*roll();
  mesh.stem(base,start,.00116,.00064,0x777445,4);
  for(let j=0;j<=9;j++){
    const t=j/9,arch=Math.sin(Math.PI*t);
    const p=start.clone().add(radial(angle,length*t,rise*t+width*.71*arch));
    const across=radial(angle+Math.PI*.5,1,bias*(.38+t)).normalize();
    p.addScaledVector(across,curl*t*t);
    const breadth=width*(.006+Math.pow(arch,.78)*(.91+.24*t));
    for(const s of [-1,-.48,-.033,0,.033,.48,1]){
      const q=p.clone().addScaledVector(across,s*breadth);
      q.y+=breadth*(.31*s*s+(s===0 ? .056 : 0));
      const k=mesh.point(q,s===0?0xa1ac61:leaf,light*(.78+.17*t+.19*roll()-.14*s));
      if(j && s!==-1)mesh.quad(k-8,k-1,k,k-7);
    }
  }
}

export function footShadows(wood){
  // The woodland uses baked bark lighting. Keep a small contact shadow
  // on that surface, following each foot pair as it leaves the limb.
  const feet=[v(),v()];
  const barkShader=wood.onBeforeCompile;
  wood.onBeforeCompile=shader=>{
    barkShader(shader);
    shader.uniforms.uFeet={value:feet};
    shader.vertexShader='varying vec3 vBark;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vBark=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader=`varying vec3 vBark;
      uniform vec3 uFeet[2];
      float contact(vec3 anchor){
        vec3 delta=anchor-vBark;
        float d=length(delta.xz);
        float shade=.23*(1.-smoothstep(.014,.083,d))+.28*(1.-smoothstep(.008,.029,d));
        return shade*(1.-smoothstep(.004,.073,abs(delta.y)));
      }\n`+shader.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.rgb*=1.-contact(uFeet[0])-contact(uFeet[1]);');
  };
  return feet;
}

// Two swept boughs on the same Arrayán. Work in units of tree height
// through the bark pass, then use metres for leaves and footholds.
export function jayBoughs(tree,wood,compact=false){
  const group=new T.Group(), limbs=[];
  group.name='Llaviucu · Arrayán lookout';
  const feet=footShadows(wood);
  const green=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.84});
  for(const [i,t,turn] of [[0,.496,-.78],[1,.637,1.16]]){
    const origin=tree.trunkAt(t),size=tree.h*(i ? .86 : 1);
    const roll=randomStream(1632+i);
    const axis=new T.CatmullRomCurve3([v(),v(-.024,.027,-.033),v(-.055,.035,-.086),
      v(-.047,.052,-.144),v(-.018,.053,-.153),v(.011,.053,-.154),
      v(.040,.055,-.153),v(.066,.056,-.154),v(.096,.074,-.164)]);
    const lateral=new T.CatmullRomCurve3([axis.getPoint(.25),v(-.072,.026,-.118),
      v(-.081,.011,-.158),v(-.095,.025,-.18),v(-.119,.045,-.185)]);
    const twig=new T.CatmullRomCurve3([axis.getPoint(.875),v(.085,.05,-.119),v(.110,.055,-.107)]);
    const fork=new T.CatmullRomCurve3([lateral.getPoint(.75),v(-.092,.034,-.211),v(-.1,.053,-.229)]);
    const radius=.034;
    const bark=timber([{curve:axis,radius:.008,tip:.0015,order:1,perchRadius:radius/size},
      {curve:lateral,radius:.004,tip:.0008,order:2},{curve:twig,radius:.002,tip:.0006,order:2},
      {curve:fork,radius:.0016,tip:.0006,order:3}],roll,true);
    const branch=new T.Mesh(bark,wood);
    branch.scale.setScalar(size);
    const leaves=plantMesh();
    for(const c of [axis,lateral,twig,fork]){
      for(let j=0;j<6;j++){
        const p=c.getPoint(1-.027*j).multiplyScalar(size);
        const angle=j*Math.PI*.54+roll()*.47;
        for(const side of [0,Math.PI]){
          if(compact)leaves.leaf(p,angle+side,.095,.045*roll()-.016,.019,0x4e7436,.76+.41*roll());
          else arrayanLeaf(leaves,p,angle+side,roll,j<2);
        }
      }
    }
    const spray=new T.Mesh(leaves.finish('Arrayán shoots'),green);
    for(const mesh of [branch,spray]){
      mesh.position.copy(origin);
      mesh.rotation.y=turn;
      mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);
    }
    branch.updateMatrixWorld();
    // Centre the pads over the limb instead of snapping the bird to the
    // highest vertex (which can be well to one side of the branch axis).
    const grips=[.5,.75].map(u=>{
      const top=axis.getPoint(u).applyMatrix4(branch.matrixWorld);
      top.y+=radius-.0009;
      return top.add(v(0,0,-.0039).applyAxisAngle(v(0,1,0),turn));
    });
    limbs.push({grips,heading:-turn,branch,radius,feet:feet[i]});
  }
  return {group,limbs,x:tree.x,z:tree.z};
}
