import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshStandardMaterial, Vector3,
} from '../../vendor/three.module.js';

import {blade as shootBlade, backBlade, sprig, cane, randomStream, blend, along, velvet} from './shrub-shoots.js';
import {blossom} from './shrub-flowers.js';
import {shrubSource} from './shrub-lens.js';

// Flowering silhouettes for the field camera. Neither the mesh nor a bird's
// visit is a botanical identification. See docs/gameplay/birds/nectar.md.
const plants = {
  fuchsia: {
    name: 'Pena pena · hanging tubes', height: 1.08, radius: .41, arms: 7,
    bark: '#745041', shoot: '#b2404d', leaf: '#527d39', flush: '#9dad55', blade: .09,
  },
  oreocallis: {
    name: 'Cucharillo · flowering sprays', height: 1.28, radius: .48, arms: 5,
    bark: '#69503a', shoot: '#995337', leaf: '#3b6240', flush: '#8f9943', blade: .115,
  },
  brachyotum: {
    name: 'Zarcillo sacha · paired bells', height: .425, radius: .214, arms: 9,
    bark: '#6b4a33', shoot: '#823f39', leaf: '#536830', flush: '#a09445', blade: .021,
  },
  ribes: {
    name: 'Ribes · trailing clusters', height: .52, radius: .25, arms: 7,
    bark: '#5e4438', shoot: '#935349', leaf: '#355f37', flush: '#849342', blade: .033,
  },
};

const up = new Vector3(0, 1, 0);
const radial = angle => new Vector3(Math.cos(angle), 0, Math.sin(angle));
const offset = (from, axis, distance) => from.clone().addScaledVector(axis, distance);
const mix = (a, b, t) => a.clone().lerp(b, t);
const tau = 2 * Math.PI;
const templates = new Map();
let material;

// Build directly into the final indexed buffers. Linear vertex colours keep
// both faces of every folded leaf readable without alpha cards or textures.
function builder() {
  const positions = [], colors = [], indices = [];
  const palette = new Map();

  function vertex(point, pigment, light = 1) {
    if (!palette.has(pigment)) palette.set(pigment, new Color(pigment));
    const { r, g, b } = palette.get(pigment);
    colors.push(r * light, g * light, b * light);
    return positions.push(point.x, point.y, point.z) / 3 - 1;
  }

  // Open at both ends. The outermost ring is the actual feeding aperture.
  function tube(a, b, r0, r1, color, tip = color, sides = 5) {
    const axis = b.clone().sub(a).normalize();
    const across = new Vector3().crossVectors(axis, Math.abs(axis.y) > .96 ? radial(0) : up).normalize();
    const top = new Vector3().crossVectors(across, axis);
    for (let i = 0; i < sides; i++) {
      const angle = tau * i / sides;
      const normal = top.clone().multiplyScalar(Math.cos(angle)).addScaledVector(across, Math.sin(angle));
      const k = vertex(offset(a, normal, r0), color, .85);
      vertex(offset(b, normal, r1), tip);
      const next = i + 1 < sides ? k + 2 : k - 2 * i;
      indices.push(k, k + 1, next, next, k + 1, next + 1);
    }
  }

  // Fold both halves around a raised midrib. Vary the margin for the
  // rounded lobes on Ribes, and taper to a narrow point on Brachyotum.
  function leaf(start, angle, length, rise, key, pigment) {
    const direction = radial(angle), across = radial(angle + Math.PI / 2);
    const width = length * ({ fuchsia: .21, oreocallis: .18, brachyotum: .16, ribes: .36 })[key];
    const at = (t, h) => offset(start, direction, t * length).addScaledVector(up, length * (rise * t + h));
    const root = vertex(start, pigment, .61);
    const ridge = vertex(at(.48, .12), pigment, 1.36);
    const apex = vertex(at(1, -.05), pigment, .91);
    const margin = key === 'ribes' ? [[.25,.85],[.38,.56],[.59,1],[.7,.45],[.79,.64]]
      : [[.32,.86],[.67,.93]];
    for (const sign of [-1, 1]) {
      let last = root;
      for (const [t, w] of margin) {
        const next = vertex(offset(at(t, .035), across, width * w * sign), pigment, .71 + .1 * sign);
        if (sign === 1) indices.push(last, ridge, next);
        else indices.push(last, next, ridge);
        last = next;
      }
      if (sign === 1) indices.push(last, ridge, apex);
      else indices.push(last, apex, ridge);
    }
  }

  // Background foliage uses a simpler pointed blade. Changing the tilt of
  // alternating leaves keeps the inner shoots visible from the trail.
  function shootLeaf(start, angle, length, rise, width, color) {
    const out = radial(angle), side = radial(angle + Math.PI / 2);
    const end = offset(start, out, length).addScaledVector(up, length * rise);
    const mid = mix(start, end, .47).addScaledVector(up, length * .08);
    const edge = side.addScaledVector(up, .36 * Math.sin(angle)).multiplyScalar(width * length);
    const a = vertex(start, color, .39);
    const b = vertex(mid.clone().add(edge), color, .73);
    const c = vertex(end, color, 1.36);
    const d = vertex(mid.clone().sub(edge), color, .96);
    indices.push(a, b, c, a, c, d);
  }

  // A petal spreads away from a tube near its lip, leaving a hollow
  // centre. Each lobe has a ridge and a different colour at its tip.
  function lobe(base, axis, angle, radius, flare, length, pigment, tip) {
    const side = new Vector3().crossVectors(axis, up).normalize();
    const normal = side.applyAxisAngle(axis, angle);
    const tangent = new Vector3().crossVectors(axis, normal);
    const a = offset(base, normal, radius);
    const b = offset(a, axis, length * .55).addScaledVector(normal, flare * .43);
    const c = offset(a, axis, length).addScaledVector(normal, flare);
    const root = vertex(a, pigment, .77), end = vertex(c, tip);
    const mid = vertex(offset(b, normal, .0008), tip, 1.2);
    for (const sign of [-1, 1]) {
      const edge = vertex(offset(b, tangent, sign * radius * .59), pigment);
      indices.push(root, mid, edge, edge, mid, end);
    }
  }

  function finish() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }
  return { tube, leaf, shootLeaf, lobe, finish };
}

// Arc pendant pedicels away from the foliage. Only outward-facing flowers
// supply local targets for wildlife.makeShrubs to rotate and scale.
function inflorescence(key, model, start, angle, flowers, axes) {
  const { tube, lobe } = model;
  const out = radial(angle);
  const side = radial(angle + Math.PI / 2);
  if (key === 'oreocallis') {
    const top = offset(start, up, .113);
    tube(start, top, .005, .002, '#a36849', '#e8a27c');
    for (let i = 0; i < 10; i++) {
      const from = mix(start, top, .07 + .1 * i);
      const axis = radial(angle + (i - 3) * 2.4).addScaledVector(up, i === 3 ? -.29 : .12 + i * .18).normalize();
      const mouth = offset(from, axis, .045 + Math.sin(i * 4) * .004);
      const mid = mix(from, mouth, .53).addScaledVector(up, -.004);
      tube(from, mid, .0034, .003, '#d97b89', '#f29da0');
      tube(mid, mouth, .003, .0041, '#f29da0', '#fff0cc');
      const base = offset(mouth, up, .003);
      const bent = offset(mouth, up, .015).addScaledVector(axis, .008);
      const arc = mix(base, bent, .53).addScaledVector(axis, .004);
      const curl = offset(bent, axis, -.009).addScaledVector(up, .005);
      tube(base, arc, .0011, .001, '#f6c69c', '#fff4d1', 3);
      tube(arc, bent, .001, .0009, '#fff4d1', '#fff4d1', 3);
      tube(bent, curl, .001, .0016, '#fff1cf', '#fbc159', 3);
      if (i === 3) { flowers.push(mouth); axes.push(axis); }
    }
    return;
  }
  if (key === 'ribes') {
    const bottom = offset(start, up, -.085).addScaledVector(out, .016);
    tube(start, bottom, .001, .0007, '#9c493c', '#c7615c', 4);
    for (let i = 0; i < 6; i++) {
      const from = mix(start, bottom, .2 + .16 * i);
      const axis = radial(angle + (i - 4) * 2.4).addScaledVector(up, -.55).normalize();
      const cup = offset(from, axis, .009);
      const mouth = offset(cup, axis, .010);
      tube(from, cup, .0008, .0021, '#a9434b', '#c9505c', 3);
      tube(cup, mouth, .0021, .0033, '#d43553', '#ff8c7b');
      tube(mouth, offset(mouth, axis, -.003), .0032, .002, '#ffc25e', '#bf562d');
      if (i === 4) {
        for (let j = 0; j < 5; j++) lobe(mouth, axis, j * tau / 5, .0032, .002, .0024, '#ed6269', '#ffc67f');
        flowers.push(mouth); axes.push(axis);
      }
    }
    return;
  }
  if (key === 'brachyotum') {
    for (const sign of [-1, 1]) {
      const from = offset(start, side, sign * .014).addScaledVector(up, -.015);
      tube(start, from, .0012, .0014, '#9b3a40', '#e01657', 4);
      const axis = out.clone().addScaledVector(side, .15 * sign).addScaledVector(up, -.65).normalize();
      const neck = offset(from, axis, .008);
      const mouth = offset(from, axis, .020);
      tube(from, neck, .0025, .006, '#ae164e', '#fc3073');
      tube(neck, mouth, .0055, .004, '#8b217e', '#401b62');
      for (let j = 0; j < 4; j++) lobe(neck, axis, j * tau / 4, .0055, .0016, .006, '#e41455', '#f24e79');
      flowers.push(mouth); axes.push(axis);
    }
    return;
  }

  // Fuchsia. Four reflexed sepals surround the inner set of four petals.
  const cup = offset(start, out, .029).addScaledVector(up, -.034);
  const axis = out.clone().addScaledVector(up, -.61).normalize();
  const lip = offset(cup, axis, .055);
  tube(start, cup, .0014, .0031, '#a63443', '#bc2445');
  tube(cup, lip, .0037, .0068, '#a4123b', '#fb315d', 8);
  for (let i = 0; i < 4; i++) {
    const az = i * Math.PI / 2;
    lobe(lip, axis, az, .006, .014, .019, '#e92149', '#ff7859');
    lobe(lip, axis, az + Math.PI / 4, .005, .003, .022, '#aa1133', '#ff3978');
    const normal = side.clone().applyAxisAngle(axis, az);
    const stamen = offset(lip, normal, .004);
    const anther = offset(lip, axis, .032).addScaledVector(normal, .012);
    tube(stamen, anther, .00055, .00083, '#fab896', '#ffd774', 3);
  }
  flowers.push(offset(lip, axis, .022)); axes.push(axis);
}

// Two old station patterns hold every flower and perch in place. On
// each, grow up to eight independent sets of younger shoots. Use integer
// keys shared with the worker. Only nearby plants need a second surface.
export const growthForm=seed=>(seed>>>1)&7;
function observation(key,variant,detail,form){
  const m=sprig(detail,76848+variant*993+key.length+form*77119);
  const phase=form*2.39996+variant*1.73;
  m.form=form;
  m.exposure=Math.sin(phase*.82);
  m.shelter=bearing=>Math.cos(bearing-phase);
  // Main stem, growing laterals, whorls, then terminal flower branches.
  function foliage(p,angle,length,tilt,colour,exposed){
    const shade=m.shelter(angle);
    const fresh=p.y/plants[key].height;
    const tone=shade>.18?blend(colour,0x325332,.26*shade):
      blend(colour,fresh<.54?0x955529:0x99a045,.26*-shade*(.78+.36*m.exposure));
    shootBlade(m,key,p,angle,length*(.95+.089*shade),tilt+.085*shade,tone,exposed);
  }
  return {...m,
    shootLeaf:(p,a,l,t,w,c)=>foliage(p,a,l,t,c,false),
    leaf:(p,a,l,t,k,c)=>foliage(p,a,l,t,c,true),
  };
}

// A terminal cluster of new leaves carries on beyond the flower axil.
// Laterals grow across the last stem, clear of the outward bill corridor.
function flushAt(model,key,p,angle,bearing,spec,apex=false){
  const {blade,shoot,leaf,flush}=spec;
  const fuchsia=key==='fuchsia',small=key==='ribes'||key==='brachyotum';
  const whorl=fuchsia?3:key==='brachyotum'?2:1;
  const h=blade*(apex?.27:key==='oreocallis'?.41:.66);
  const across=radial(bearing);
  const a=offset(p,across,h*.58).addScaledVector(up,h*(apex?.79:1));
  const stem=cane(model,p,a,small?.00115:.00187,.00044,shoot,leaf,4,.19);
  const count=apex?2:whorl===1?5:3;
  for(let i=0;i<count;i++){
    const t=i/(count-1);
    const base=stem(.03+.92*t);
    const length=blade*(.88-.52*t)*(apex?.43:1);
    for(let j=0;j<whorl;j++){
      const yaw=angle+1.44+t*3.3+j*tau/whorl;
      const tilt=key==='brachyotum'?.44+1.76*t+.14*Math.sin(yaw):.26+t*.61;
      model.leaf(base,yaw,length,tilt,key,t>.64?flush:leaf);
    }
  }
  const bud=offset(a,up,h*.074);
  model.bead(bud,up,.00174,h*.119,leaf,key==='ribes'?0xb5b84e:0xbf6d48,5);
}


// Short shoots form a second generation along an older axis. Their
// paired scars survive below the first leaves. Keep dormant buds on the
// old wood and let some shoots stop well short of a neighbouring bloom.
function undergrowth(m,key,variant,spec,branches,back,leader,wood) {
  const {height,radius,leaf,flush,shoot,bark,blade}=spec;
  const rnd=randomStream(585049+variant*149+spec.arms*8681+m.form*97553);
  const berry=key==='ribes',bell=key==='brachyotum',compact=berry||bell;
  const leaves=bell?2:key==='fuchsia'?3:1;
  const colour=blend(leaf,flush,.18);
  function bud(at,heading,r,tip){
    const axis=radial(heading).addScaledVector(up,.76).normalize();
    const root=offset(at,axis,r*.87);
    const end=offset(at,axis,r*2.13);
    m.sweep([[at,1.14*r,bark],[root,r,0x8b4e2f],[end,r*.67,tip],
      [offset(end,axis,.0006),r*.41,0x694231]],m.high?6:3,7);
  }
  function twig(p,az,reach,lift,num){
    const end=offset(p,radial(az),reach).addScaledVector(up,lift);
    const r=compact?.00131:.00175;
    const at=cane(m,p,end,r,.00048,shoot,colour,3,.158);
    const hue=blend(leaf,shoot,rnd()*.25);
    const size=blade*(compact?.82:.71)*(.84+rnd()*.35);
    const leafWidth=bell?.173:berry?.375:key==='fuchsia'?.266:.237;
    for(let j=0;j<num;j++){
      const t=(j+.48)/num;
      const where=at(t),a=az+.33*rnd()+j*(leaves===1?2.4:Math.PI/leaves);
      if(!j&&bell)bud(where,a,r*.7,0x9b6544);
      const length=size*(.98-.36*t*t)*(.76+.36*rnd());
      const raise=.96*t-.32+.39*rnd();
      const pigment=blend(hue,flush,.091+.66*t**4);
      for(let k=0;k<leaves;k++){
        const lean=bell?.23+.56*t*t+.28*Math.sin(az+j):0;
        const axis=radial(a+tau*k/leaves+.18*rnd()).addScaledVector(up,raise+lean).normalize();
        const fin=offset(where,axis,length).addScaledVector(up,-.17*length);
        const mid=mix(where,fin,.51).addScaledVector(up,.15*length);
        const coast=axis.clone().cross(up).normalize().applyAxisAngle(axis,.79*(rnd()-.5));
        const w=length*leafWidth;
        const base=offset(mid,up,-w*.54);
        backBlade(m,key,where,offset(base,coast,-w),mid,offset(base,coast,w),fin,pigment,.62+.4*rnd());
      }
    }
    return at;
  }
  // Dampen symmetry by spending most of the lateral extension on
  // the side of each node facing away from its parent.
  for(const {base,upper,angle} of branches){
    const n=bell?7:berry?6:3;
    for(let j=0;j<n;j++){
      const a=angle+(j%2?-1:1)*(.82+rnd()*1.07);
      const f=(j+.22+.56*rnd())/n;
      const where=f<.46?base(.36+f*1.32):upper((f-.46)*1.46);
      if(j===0||j===2)bud(where,a+Math.PI,wood*.237,j?bark:0x956446);
      const size=(.61+.62*rnd())*(1.14-f*.45);
      const short=twig(where,a,radius*.192*size,height*size*(.063+.143*rnd()),bell?8:berry?6:4);
      if(compact&&j%2===0){
        const left=a+1.42+1.21*rnd();
        twig(short(.44),left,radius*.122*size,height*.079*size,5);
      }
    }
    // The compact melastome's new stems carry a red-brown pile.
    if(bell||berry){
      const t=.74+.13*rnd();
      velvet(m,upper(t),upper(t+.11),.00131,.0012,35,.00069,0xa45f35,0xecc291,angle);
    }
  }
  for(let i=0;i<(compact?12:7);i++){
    const turn=i*2.4+.47*rnd();
    const start=i<4?back((i+.52)/5):leader((i-3)/(compact?9.5:5.3));
    const end=Math.min(height*.92-start.y,height*(.073+.114*rnd()));
    twig(start,turn,radius*(.14+.22*rnd()),end,compact?8:5);
  }
}

// A fork escapes the main leader below the occupied part. Keep a short
// horizontal reach between the two foot pads, right down to the vertex on
// its upper surface. The elbow, cut end and young shoots can vary freely
// below and outside that reach.
function perchFork(m,peak,elbow,middle,end,low,spec,key,small){
  const {form}=m,spin=1.72*form,red=key==='fuchsia';
  const sign=Math.sin(spin+.73)>0?1:-1;
  const tone=red?0x943a35:0x68432c,tip=red?0xb83a3e:0x94462d;
  const hinge=offset(elbow,up,-.0102-.0057*Math.sin(spin)).addScaledVector(radial(1.57),.008*Math.cos(spin));
  const branch=mix(peak,hinge,.47).addScaledVector(up,.0061*Math.sin(spin))
    .addScaledVector(radial(1.57),.012*Math.cos(spin*.68));
  const inner=mix(peak,branch,.46).addScaledVector(up,-.0037);
  const shoulder=mix(branch,hinge,.67).addScaledVector(up,.0031+.0027*Math.cos(spin));
  const fore=mix(elbow,middle,.56);
  const crease=mix(hinge,fore,.48).addScaledVector(up,.00106);
  const far=mix(middle,end,.55),axil=mix(middle,end,.94).addScaledVector(up,-.0047).addScaledVector(radial(1.57),.004*sign);
  end=offset(axil,radial(.52*sign),.0067).addScaledVector(up,-.0033-.0017*Math.cos(spin));
  const elbowBud=mix(branch,shoulder,.48).addScaledVector(up,-.00096);
  const knuckle=offset(end,radial(.32*sign),.015).addScaledVector(up,-.004);
  const stub=offset(knuckle,radial(.7*sign),.013+.005*Math.cos(spin)).addScaledVector(up,-.004-.003*Math.sin(spin));
  m.sweep([[peak,.00436,tone],[inner,.00376,spec.shoot],[branch,.00419,tone],[elbowBud,.00359,spec.bark],[shoulder,.00381,spec.bark],
    [hinge,.00373,tone],[crease,.00321,spec.shoot],[mix(crease,fore,.63),.00361,tone],
    [fore,.00311,tone],[middle,.003,spec.bark],[far,.00277,tone],
    [mix(far,axil,.62).addScaledVector(up,.0013),.00265,spec.shoot],
    [axil,.00314,spec.shoot],[end,.00213,tone],[knuckle,.00145,tip],[stub,.00078,spec.shoot],
    [offset(stub,radial(.7*sign),.0017),.00021,0xb68454]],m.high?9:5,7,0,0,4,up);
  flushAt(m,key,low,Math.PI,2.33,spec,true);
  const spur=offset(peak,radial(2.44+.59*Math.sin(spin)),spec.radius*.15).addScaledVector(up,-.013);
  cane(m,peak,spur,.0025,.00137,spec.bark,spec.shoot);
  flushAt(m,key,spur,2.44,3.71,spec);
  m.bead(shoulder,along(branch,hinge),.0042,.00263,spec.bark,tip,5);
  const bud=offset(axil,up,-.0037).addScaledVector(radial(-.93*sign),.0041);
  m.sweep([[axil,.0016,tone],[bud,.00149,tip],[offset(bud,radial(.53*sign),.003),.00024,0x9a7151]],6,7);
  const line=offset(axil,radial(.18+(.967+.411*Math.cos(spin))*sign),small?.056:.086)
    .addScaledVector(up,-(small?.042:.074)*(.97+.43*Math.sin(spin)));
  const stalk=cane(m,axil,line,.00162,.00079,tone,tip,4,.087);
  flushAt(m,key,line,.84*sign,.91*sign,spec,true);
  const twig=offset(branch,radial(-sign*1.67),small?.054:.091).addScaledVector(up,-spec.height*(.071+.027*Math.sin(spin)));
  const tipAt=cane(m,branch,twig,.00191,.0004,spec.bark,spec.shoot,4,.113);
  const number=key==='fuchsia'?3:key==='brachyotum'?2:1;
  const rnd=randomStream(48579+form*71);
  for(const locus of [tipAt,stalk]){
    const stations=red?4:number===2?6:9;
    for(let j=0;j<stations;j++){
      const origin=locus(.23+.74*j/stations);
      const orient=j*2.4+spin;
      for(let k=0;k<number;k++){
        const heading=orient+tau*k/number;
        const leafLength=spec.blade*(red?.38:.75)*(.77+.34*rnd());
        const axis=radial(heading,-.36+.47*rnd()+.35*j/stations).normalize();
        const q=offset(origin,axis,leafLength),w=leafLength*(key==='ribes'?.37:.24);
        const top=mix(origin,q,.56).addScaledVector(up,w*.57);
        const side=radial(heading+tau*.25).applyAxisAngle(axis,(rnd()-.5)*1.46);
        backBlade(m,key,origin,offset(top,side,-w),top,offset(top,side,w),q,
          blend(spec.leaf,spec.flush,.1+.8*j/stations),.67+.44*rnd());
      }
    }
  }
}

function grow(key, variant, detail=0,form=0) {
  const spec = plants[key];
  const { height, radius, arms, bark, shoot, leaf, flush, blade } = spec;
  const model = detail ? observation(key,variant,detail,form) : builder();
  const { tube } = model;
  const flowers = [], axes = [], branches=[];
  const small = key === 'brachyotum' || key === 'ribes';
  const upright = key === 'oreocallis';
  const noise = n => .5 + .5 * Math.sin(n * 71.14 + variant * 234.7);
  const origin = new Vector3();
  const fork = offset(origin, up, height * (upright ? .39 : .13));
  const peak = offset(origin, up, height * .98).addScaledVector(radial(.31), -radius * .35);
  const wood = small ? .006 : .016;
  const trunkBend = mix(fork, peak, .52).addScaledVector(radial(1.05), radius * .18);
  if(detail){
    // A leaning root and an off-centre renewal shoot break the bilateral
    // outline below the flowers. The supports at both ends stay fixed.
    const lean=radial(form*2.4+variant);
    fork.addScaledVector(lean,Math.min(.16*radius,.41*fork.y));
    trunkBend.addScaledVector(lean,radius*.138).addScaledVector(up,.047*height*model.exposure);
  }
  const stem=detail?(...args)=>cane(model,...args):(a,b,...args)=>{
    tube(a,b,...args);
    return t=>mix(a,b,t);
  };
  stem(origin, fork, wood * 1.44, wood, bark, bark, 7);
  const trunk=stem(fork, trunkBend, wood, wood * .72, bark, bark, 6);
  const leader=stem(trunkBend, peak, wood * .72, .0034, bark, shoot, 6);
  function spray(base, angle, rise, distance) {
    if(detail){
      // Growth is correlated along one side. A low, wind-exposed stem
      // has shorter internodes, a sheltered one makes a longer spray.
      const edge=model.shelter(angle);
      const vigour=.96+.17*edge+.071*model.exposure;
      const lean=.21*Math.sin(angle*1.9+.7*form);
      angle+=lean;
      distance*=Math.min(1.11,vigour);
      rise*=Math.min(1.09,vigour+.04*lean);
    }
    if(detail&&base.y>height*.56)rise=Math.min(rise,peak.y-base.y-blade*.77);
    const tip = offset(base, radial(angle), distance).addScaledVector(up, rise);
    const caneAt=stem(base, tip, small ? .0015 : .0027, .0007, shoot, leaf, 3,small?.173:.132);
    if(detail&&model.high){
      // Young buds close a shoot rather than leaving its last section
      // sawn through. Keep a point of colour above the final leaves.
      const dir=along(caneAt(.82),tip);
      const head=offset(tip,dir,small?.0022:.0041);
      model.sweep([[caneAt(.97),.0007,shoot],[tip,.00117,leaf],
        [mix(tip,head,.49),.00098,flush],[head,.00008,0xa06938]],5,7);
    }
    const paired = key === 'brachyotum' || key === 'fuchsia';
    const count = key === 'ribes' ? 13 : 9;
    for (let j = 0; j < count; j++) {
      const pivot = caneAt((j + .9) / count);
      const size = blade * (.67 + .42 * noise(j - angle));
      const tilt = .66 * noise(j + angle) - .03;
      const bearing = angle + j * (paired ? 1.571 : 2.4);
      const tone = j < count * .69 ? leaf : flush;
      const width = key === 'ribes' ? .35 : .21;
      model.shootLeaf(pivot, bearing, size, tilt, width, tone);
      if(detail && key==='fuchsia'){
        for(const sign of [-1,1])model.shootLeaf(pivot,bearing+sign*tau/3,size,tilt,width,tone);
      }else if (paired) model.shootLeaf(pivot, bearing + Math.PI, size, tilt, width, tone);
    }
  }
  for (let j = 0; j < 7; j++) {
    const at = leader(j / 10);
    spray(at, j * 2.4, height * (.12 + .08 * noise(j)), radius * .42);
  }
  for (let i = 0; i < arms; i++) {
    const angle = i * tau / arms + .27 * noise(i + 5);
    const out = radial(angle);
    const extent = radius * (.72 + .28 * noise(i));
    const from = trunk((i % 3) * .24);
    const bend = offset(from, radial(angle + .36 * Math.sin(6.8 * i)), extent * .57)
      .addScaledVector(up, height * (.17 + .13 * noise(i + 8)));
    const tip = offset(origin, up, height * (.61 + .25 * noise(i + 4))).addScaledVector(out, extent);
    const shoulder = mix(bend, tip, .63).addScaledVector(up, upright ? -.04 : height * .074);
    if(detail){
      const lean=model.shelter(angle);
      bend.addScaledVector(radial(angle+1.57),extent*.194*lean)
        .addScaledVector(up,.073*height*Math.sin(form*2.1+angle*1.8));
      shoulder.addScaledVector(radial(angle-1.57),extent*.126*Math.cos(1.6*angle-form))
        .addScaledVector(up,-.052*height*(1-lean));
    }
    const limb=detail?[]:null;
    const lower=stem(from,bend,wood*.55,wood*.36,bark,shoot,5,.086+.079*noise(i),limb);
    const upper=stem(bend,shoulder,wood*.36,wood*.19,shoot,shoot,5,.158-.076*noise(i+14),limb);
    const last=stem(shoulder,tip,wood*.19,.0015,shoot,shoot,4,.105,limb);
    if(limb)model.sweep(limb,model.high?8:5,7,angle,.054,3);
    if(detail)branches.push({base:lower,upper,angle});
    for (let j = 0; j < 4; j++) {
      const node = j < 2 ? lower(.42 + .32 * j) : upper(.33 * (j - 1));
      const facing = angle + (j % 2 ? 1 : -1) * (.65 + .78 * noise(i + j));
      spray(node, facing, height * (.14 + .09 * noise(j - i)), radius * (.35 - j * .057));
    }
    const opposite = key === 'fuchsia' || key === 'brachyotum';
    const count = small ? 9 : 7;
    for (let j = 0; j < count; j++) {
      const t = .1 + .84 * j / count;
      const base = t < .6 ? upper(t / .6) : last((t - .6) / .4);
      const size = blade * (.72 + .28 * noise(i * count + j));
      const facing = angle + 1.48 + (opposite ? j * Math.PI / 2 : j * 2.4);
      const rise = .28 + .38 * noise(i - j);
      const tone = j < count - 2 ? leaf : flush;
      model.leaf(base, facing, size, rise, key, tone);
      if(detail && key==='fuchsia'){
        for(const sign of [-1,1])model.leaf(base,facing+sign*tau/3,size,rise,key,tone);
      }else if (opposite) model.leaf(base, facing + Math.PI, size, rise, key, tone);
    }
    // Short lateral growth fills the inner crown without blocking an
    // approach to the exposed flowers at the ends of the main branches.
    const side = angle + (i % 2 ? -1 : 1) * 1.08;
    const offshoot = offset(bend, radial(side), extent * .35).addScaledVector(up, height * .14);
    const lateral=stem(bend,offshoot,wood*.2,.00071,shoot,shoot,4,.144);
    if(detail)model.bead(offshoot,along(bend,offshoot),.00121,small?.00165:.0028,shoot,flush,5);
    for (let j = 0; j < 6; j++) {
      const at = lateral(.16 + j * .16);
      model.leaf(at, side + j * 2.4, blade * .86, .44, key, j === 5 ? flush : leaf);
    }
    if(detail && blossom[key]){
      if(key!=='oreocallis')flushAt(model,key,tip,angle,angle+(i%2?1.25:-1.17),spec);
      blossom[key](model,tip,angle,flowers);
    }
    else inflorescence(key, model, tip, angle, flowers, axes);
  }
  // A true, horizontal bare twig with the foot contact on its top surface.
  const elbow = offset(peak, radial(0), radius * .16).addScaledVector(up, .026);
  const end = offset(elbow, radial(0), .095);
  const middle = mix(elbow, end, .56);
  if(detail){
    undergrowth(model,key,variant,spec,branches,trunk,leader,wood);
    perchFork(model,peak,elbow,middle,end,leader(.92),spec,key,small);
  }else{
    tube(peak, elbow, .004, .003, shoot, bark);
    tube(elbow, middle, .003, .003, bark, bark, 6);
    tube(middle, end, .003, .0015, bark, shoot, 6);
  }
  const geometry=model.finish();
  // A photograph can contain the end of a hanging raceme without the
  // centre of the shrub. Keep local stations even in the distant mesh.
  geometry.userData.organs={Flowers:flowers};
  return { geometry, perch: offset(middle, up, .003), flowers, axes };
}

export function nectarDetail(key,variant,level,form=0){
  if(blossom[key])return grow(key,variant,level,form).geometry;
}

// These are broad art-direction bands, not occurrence data. The shape of
// the bill can favour a long tube only where its plant type is plausible.
function choose(seed, { elevation = 3800, forest, scrub, kind, bill }) {
  const choice = (Math.imul(seed, 2654435761) >>> 0) / 4294967296;
  const long = bill >= .023 || kind === 'sword-billed-hummingbird' || kind === 'rainbow-starfrontlet';
  if (elevation <= 3400 || (forest && elevation < 3580)) {
    if (long) return 'fuchsia';
    return choice < (forest ? .72 : .56) ? 'oreocallis' : 'fuchsia';
  }
  if (elevation < 3660 && (forest || scrub) && long) return 'fuchsia';
  return choice < (scrub || forest ? .44 : .26) ? 'ribes' : 'brachyotum';
}

export function createNectarPlant(seed = 1, habitat = {}, detail=0) {
  const key = choose(seed, habitat);
  const variant = seed & 1;
  const id = key + variant;
  if (!templates.has(id)) templates.set(id, grow(key, variant));
  const { geometry, flowers, axes, perch } = templates.get(id);
  material ??= new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: .92 });
  const mesh = new Mesh(geometry, material);
  const form=growthForm(seed);
  if(blossom[key])shrubSource(mesh,id+'~'+form,level=>nectarDetail(key,variant,level,form),detail);
  mesh.name = plants[key].name;
  mesh.userData.nectarPlant = key;
  mesh.userData.plantId = ({fuchsia:'fuchsia-vulcanica',oreocallis:'oreocallis-racemes',
    brachyotum:'brachyotum-bells',ribes:'ribes-lehmannii'})[key];
  mesh.rotation.y = seed * 2.3999632297;
  mesh.scale.setScalar(.88 + ((Math.imul(seed, 1597334677) >>> 0) / 4294967296) * .22);
  return { mesh, flowers: flowers.map(f => f.clone()), axes: axes.map(a => a.clone()), perch: perch.clone() };
}

export function disposeNectarPlants() {
  for (const template of templates.values()) template.geometry.dispose();
  templates.clear();
  material?.dispose();
  material = null;
}
