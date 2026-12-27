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
      const a=turn+golden*j,angle=roll()*tau;
      const reach=width*Math.sqrt(roll());
      const p=center.clone().add(radial(a,reach,(roll()-.45)*width));
      const span=width*(.42+.61*roll());
      const across=radial(angle,span,span*(roll()-.5)*.7);
      const tilt=j%4===0?1.05:roll()*.82;
      const along=radial(angle+Math.PI/2,tilt*span,span*(.86-tilt*.67));
      const tile=Math.floor(roll()*12),k=pos.length/3;
      const edge=Math.hypot(p.x,p.z);
      const row=T.MathUtils.clamp(Math.floor(4.64+4.6*(p.y-.73)+4*edge+3.9*(roll()-.55)-habit*.84),0,8);
      for(const [s,t] of [[0,0],[1,0],[1,1],[0,1]]){
        const q=p.clone().addScaledVector(across,2*s-1).addScaledVector(along,2*t-1);
        pos.push(q.x,q.y,q.z);uv.push((tile+s)/12,1-(row+1-t)/9);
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

function timber(axes,roll){
  const pos=[],uv=[],cover=[],light=[],idx=[];
  // Transport the ring along each axis so bends preserve the grain. A
  // root flare and unequal ridges break the straight cylindrical profile.
  for(const {curve,radius,tip,order} of axes){
    const steps=[14,8,4,2][order],sides=[10,6,4,3][order];
    let side=v(1,0,0),dist=roll()*.25;
    const phase=roll()*tau;
    for(let j=0;j<=steps;j++){
      const t=j/steps,p=curve.getPoint(t),dir=curve.getTangent(t);
      const face=v().crossVectors(dir,side).normalize();
      side=v().crossVectors(face,dir).normalize();
      const flare=order===0?1+.34*Math.max(0,1-p.y/.09):1;
      const r=(radius*(1-t)+tip*t)*(1+.13*Math.cos(6*t+phase))*flare;
      for(let i=0;i<=sides;i++){
        const angle=tau*i/sides;
        const n=side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(face,Math.sin(angle));
        const width=r*(1+.115*Math.cos(angle*3+2*t)+.068*Math.sin(angle*5-phase+7*t));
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
export function forestTree(habit){
  const split=habit===1,roll=randomStream(811+habit*711),clumps=randomStream(143+habit);
  const axes=[],tips=[],stems=[],epiphytes=plantMesh();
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
    axis([trunk.getPoint(.18),radial(a,.037,.016),radial(a,.066,-.012),radial(a+.4,.12,-.072)],.014,.004,1);
  }
  const second=split?axis([trunk.getPoint(.425),v(.118,.365,.024),v(.17,.51,-.095),
    v(.205,.616,-.073),v(.137,.795,-.107)],.021,.005,0):trunk;
  for(let i=0;i<13;i++){
    const a=i*golden+roll()*.44;
    const leader=i%2?trunk:second;
    const low=leader!==trunk?.18:split?.47:.54;
    const start=leader.getPoint(low+(.96-low)*i/13);
    const length=(.152+.18*roll())*(1-i*.032)*(split?1.07:.87);
    const elbow=start.clone().add(radial(a,length*.48,.049+.075*roll()));
    const fork=elbow.clone().add(radial(a+.86,length*.26,.074+.034*roll()));
    const tip=fork.clone().add(radial(a-.31,length*.3,.035+.079*roll()));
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
        axis([p,center.clone().lerp(p,.55).add(radial(c+.51,.012,-.011)),center],.0021,.00053,3);
        tips.push({center,turn:c,width:.073+.049*roll(),height:.074+.041*roll()});
      }
    }
  }
  const wood=timber(axes,clumps),crown=foliage(tips,clumps,habit);
  crown.computeBoundingBox();
  const scale=1/crown.boundingBox.max.y;
  const parts=[wood,crown,epiphytes.finish('Branch bromeliads')];
  for(const g of parts){
    g.scale(scale,scale,scale);
    g.computeBoundingBox();g.computeBoundingSphere();
  }
  for(const stem of stems){
    stem[0].multiplyScalar(scale);stem[1].multiplyScalar(scale);
    stem[2]*=scale;stem[3]*=scale;
  }
  for(const t of tips){t.center.multiplyScalar(scale);t.width*=scale;t.height*=scale;}
  return {parts,model:{stems,tips},trunkAt:t=>trunk.getPoint(t).multiplyScalar(scale)};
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
