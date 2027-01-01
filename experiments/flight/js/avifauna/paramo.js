// Original field models. Guide numbers map to ETAPA-BIRD-PLAN.csv.
// The shape dimensions are illustrative fractions of tip-to-tail length.
// Short tails and deep bodies distinguish the terrestrial antpittas from
// long-tailed scrub birds even when the player can't yet see their colors.
import { Color, CylinderGeometry, BufferGeometry, Float32BufferAttribute, MathUtils } from '../../vendor/three.module.js';

const shapes = {
  walker:    { tail: .302, width: .148, depth: .152, head: .109, bill: .103, base: .018, legs: .23, span: .74, pose: .17 },
  spinetail: { tail: .423, width: .120, depth: .124, head: .103, bill: .082, base: .014, legs: .17, span: .54, pose: .22, tip: .094, curve: .42, lift: .44 },
  gleaner:   { tail: .321, width: .148, depth: .154, head: .113, bill: .098, base: .022, legs: .19, span: .67, pose: .39 },
  antpitta:  { tail: .112, width: .194, depth: .218, head: .148, bill: .098, base: .027, legs: .35, span: .70, pose: .78, tip: .144 },
  tyrant:    { tail: .334, width: .149, depth: .157, head: .136, bill: .081, base: .018, legs: .18, span: .71, pose: .38 },
  wren:      { tail: .285, width: .171, depth: .166, head: .134, bill: .107, base: .016, legs: .23, span: .62, pose: .15, lift: .95 },
  seed:      { tail: .302, width: .169, depth: .177, head: .139, bill: .071, base: .038, legs: .21, span: .71, pose: .28 },
};
const ink = 0x19181b, bone = 0xf5efe0, cream = 0xe8cc9e;
const paints = new Map();
function paint(key) {
  if (!paints.has(key)) paints.set(key, new Color(key));
  return paints.get(key);
}

// Markings wrap both sides and follow head rotation. Parameterize each
// eyebrow over the dome, from the bill around the eye to the nape.
function plumage(p,guide) {
  const tyrant=guide>=83&&guide<=90;
  const wren=guide===110||guide===111;
  function face(x, y, z) {
    if (p.crownStripe && y > .68 && Math.abs(x) < .30) return p.crownStripe;
    if (p.collar && z > .55 && y < .32) return p.collar;
    if (y > .45 || z > .80) return p.crown ?? p.back;
    if (p.throat && y < -.31 && z < .15) return p.throat;
    if (p.cheek && y < -.05 && z < .42) return p.cheek;
    if (p.mask && y > -.07 - z * .14 && y < .36 && z < .68) return p.mask;
    return p.face ?? p.back;
  }
  function coat(x, y, z) {
    if (p.rump && z > .62 && y > -.15) return p.rump;
    if (p.vent && z > .60 && y <= -.15) return p.vent;
    if (p.collar && z < -.43 && y > -.12 && z > -.80) return p.collar;
    if (z < -.75 && y > .05 && p.throat) return p.throat;
    const under = y < -.06 || (z < -.46 && y < .35);
    if (!under && p.mantle && Math.cos(14*x + 1.2*Math.sin(z*8)) > .36) return p.mantle;
    if (!under) return p.back;
    return z < -.23 ? p.breast ?? p.belly : p.belly;
  }
  function wing(u, v,rest=false) {
    if (!rest && p.bars && (Math.abs(u - .29) < .055 || Math.abs(u - .52) < .06) && v > .14) return p.bars;
    if (wren) return p.wing;
    if (p.barring && Math.cos(u*27) > .25) return p.barring;
    if (p.panel && u > .32 && u < .7 && v > .16 && v < .86) return p.panel;
    return v > .79 || u > .81 ? p.flight ?? p.wing : p.wing;
  }
  function tail(u, v) {
    if (p.tailBand && u >= .44 && u <= .63 && Math.abs(v-.5)>.11) return p.tailBand;
    if (wren && Math.cos((u-.391)*Math.PI*11.45)>.58) return p.barring;
    if (p.barring && !wren && (u === .25 || u === .75)) return p.barring;
    if (p.outer && Math.abs(v - .5) > .24) return p.outer;
    return p.tail ?? p.wing;
  }
  return {
    pattern:p.pattern, spots:p.marks, markEnd:p.markEnd,
    tailBand:p.tailBand, fineTail:wren, undertail:p.vent, mantleStreaks:p.mantleStreaks,
    bodyColor: (x,y,z) => paint(coat(x,y,z)),
    headColor: (x,y,z) => paint(face(x,y,z)),
    wingColor: (u,v) => wren ? paint(p.wing).clone().lerp(paint(p.barring),.81*Math.max(0,Math.cos(25*v+2*u))) : paint(wing(u,v,tyrant)),
    ...(tyrant ? {
      // Pale outer tips on the upper coverts. On an extended wing the
      // rows run along the forearm, stopping at the base of the hand.
      covertTips:p.bars,
      underwingColor:(u,v)=>paint(p.flight??p.wing).clone()
        .lerp(paint(p.belly),.22*(1-MathUtils.smoothstep(v,.13,.63))*(1-MathUtils.smoothstep(u,.38,.79))),
    } : {}),
    // The two bars are the pale tips of rows of wing coverts.
    tuckedColor(u,v,rank,end,edge){
      if(wren){
        // Cross-bands sit on the distal vanes, with paler shafts on
        // the shoulder of the streak-backed grass bird.
        const ink=paint(p.wing).clone();
        if(rank>=2&&guide===110&&edge===.5&&v<.46)ink.lerp(paint(p.marks),.148);
        const width=guide===111?.68:.94;
        const stripe=Math.cos(27*u+2.17*v+1.4*rank);
        return ink.lerp(paint(p.barring),width*MathUtils.smoothstep(stripe,.17,.77));
      }
      const broad=!tyrant||guide===84||guide===86||guide===87;
      if(p.bars&&rank>=2&&end>(broad?.7:.92)&&v>.12)return paint(p.bars);
      const base=paint(wing(u,v,true));
      if(p.vaneEdge&&rank===1&&v<.61&&edge===0)return base.clone().lerp(paint(p.vaneEdge),.42);
      return base;
    },
    tailColor: (u,v) => paint(tail(u,v)),
  };
}

// Interpolate the flank and front of the neck across the shoulder.
function featheredCoat(p) {
  const edge=MathUtils.smoothstep;
  return (x,y,z)=>{
    const nape=paint(p.back).clone();
    if(p.mantle){
      const line=Math.cos(14*x+1.2*Math.sin(z*8));
      nape.lerp(paint(p.mantle),edge(line,.07,.67));
    }
    const front=1-edge(z,-.84,-.37);
    const pale=paint(p.belly).clone().lerp(paint(p.breast??p.belly),1-edge(z,-.35,-.12));
    if(p.throat)pale.lerp(paint(p.throat),edge(y,-.54,.03)*(1-edge(z,-1,-.62)));
    if(p.vent)pale.lerp(paint(p.vent),edge(z,.42,.78));
    if(p.rump)nape.lerp(paint(p.rump),edge(z,.438,.69));
    const verge=.46*front-.033*Math.cos(15*x-7*z);
    return nape.lerp(pale,1-edge(y,verge-.22,verge+.14));
  };
}

// Place the supercilium, dark auriculars and throat patch relative to
// the fitted eye. The same skinning and texture carry them into the nape.
function featheredFace(guide,p) {
  const edge=MathUtils.smoothstep;
  return (lateral,y,z)=>{
    const x=Math.abs(lateral);
    const cheek=paint(p.face??p.back).clone();
    const eyeLine=.164-.14*z-.12*z*z;
    const stripe=.422-.11*z-.129*z*z;
    const temple=edge(x,.15,.55)*edge(z,-1.16,-.91)*(1-edge(z,.41,.91));
    const chin=(1-edge(y,-.46,-.17))*(1-edge(z,-.84,-.14));
    const bib=(1-edge(y,-.4,-.24))*edge(y,-1.03,-.69)*(1-edge(x,.42,.71))*(1-edge(z,-.56,-.16));
    const crown=edge(y,stripe-.008,stripe+.164)*edge(y,.02,.29);
    cheek.lerp(paint(p.back),edge(z,.24,1.04));
    cheek.lerp(paint(p.crown??p.back),crown);
    cheek.lerp(paint(p.throat??p.face??p.back),chin);
    if(p.cheek)cheek.lerp(paint(p.cheek),(1-edge(y,-.19,.076))*(1-edge(z,.19,.58)));
    if(p.mask){
      const width=guide===72 ? .115 : .142;
      const mask=(1-edge(Math.abs(y-eyeLine),width*.22,width+.061))*temple;
      cheek.lerp(paint(p.mask),mask);
    }
    if(p.brow){
      const width=guide===71||guide===89||guide===110||guide===93||guide===112 ? .085 : guide===72 ? .034 : .061;
      const offset=Math.abs(y-stripe);
      if(guide===71)cheek.lerp(paint(p.mask),temple*(1-edge(offset,.128,.215)));
      const colour=p.lores ? paint(p.brow).clone().lerp(paint(p.lores),1-edge(z,-.52,-.24)) : paint(p.brow);
      const taper=guide===95 ? 1-edge(z,-.07,.52):1;
      cheek.lerp(colour,temple*taper*(1-edge(offset,width*.49,width+.05)));
    }
    if(p.afterEye){
      const d=Math.hypot((y-eyeLine)*.93,(z+.13)*.64);
      cheek.lerp(paint(p.afterEye),temple*(1-edge(d,.044,.166)));
    }
    if(p.billSurround)cheek.lerp(paint(p.billSurround),(1-edge(z,-1.02,-.64))*(1-edge(Math.abs(y+.07),.21,.58)));
    if(guide===70){
      // Azara's has a compact dark gular spot and a dull grey forehead.
      cheek.lerp(paint(0x80776a),edge(y,.14,.45)*(1-edge(z,-.93,-.59)));
      cheek.lerp(paint(0x26272a),bib);
    }
    if(guide===72){
      const shaft=1-edge(Math.abs(y+.105+.19*z),.037,.125);
      cheek.lerp(paint(p.mask),.89*shaft*temple);
    }
    if(guide===74)cheek.lerp(paint(0xd08a42),bib);
    return cheek;
  };
}

// Thin markings need their own boundary. Let a tapered stripe follow the
// curvature of the skull just above the eye and die away behind the ear.
function browPatch(side) {
  const position = [], index = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    const z = 1.68 * u - .92;
    const arch = .43 - .38 * z * z - .06 * z;
    const width = .019 + .083 * Math.sin(u * Math.PI);
    for (const y of [arch - width, arch + width]) {
      const x = Math.sqrt(Math.max(0,1 - z * z - y * y));
      position.push(side * x, y, z);
    }
    const k = i * 2;
    if (i > 0) {
      if (side > 0) index.push(k-2,k-1,k,k,k-1,k+1);
      else index.push(k-2,k,k-1,k,k+1,k-1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(position,3));
  g.setAttribute('normal',new Float32BufferAttribute(position,3));
  g.setIndex(index);
  return g;
}

// A deep upper cone over a rounder lower mandible. The cutting edges
// curve down toward the point. Keep all visible parts on the head joint.
function seedBill(bill,sp,at){
  const {r,up,forward}=sp.head;
  const {r:b,length,color}=sp.beak;
  const jaw=paint(color),crown=jaw.clone().multiplyScalar(.66);
  const lower=jaw.clone().lerp(paint(0xedcbad),.21);
  const seam=paint(0x301c19);
  const points=[],colors=[],index=[];
  const angles=[0,.47,.94,1.43,1.57,1.69,2.33,Math.PI];
  const ring=angles.concat(angles.slice(1,-1).reverse().map(t=>2*Math.PI-t));
  const n=ring.length;
  for(const [j,t] of [0,.22,.33,.53,.73,.93,1].entries()){
    const width=b*(1-.98*t)*(.984+.38*t);
    const line=-length*(.08*t+.163*t*t);
    for(let i=0;i<n;i++){
      const y=Math.cos(ring[i]),x=Math.sin(ring[i]);
      const height=b*(1-.99*t)*(y>0?1.19+.96*t:.83+.54*t);
      const tint=Math.abs(y)<.013?seam:y>0?crown:lower;
      const k=points.length/3;
      points.push(x*width,line+y*height,-length*t);
      const nostril=j===2&&y>.45&&y<.68;
      colors.push(nostril?seam:tint.clone().lerp(jaw,Math.abs(x)*.17+t*.45));
      if(j){
        const next=i===n-1?k+1-n:k+1;
        index.push(k-n,next-n,k, k,next-n,next);
      }
    }
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(points,3));
  g.setIndex(index);g.computeVertexNormals();
  bill.geometry=g;
  bill.matrix=at(0,up-.093*r,-forward-.95*r);
  bill.paint=(_x,_y,_z,i)=>colors[i];
}

function billShape({sp, headParts, beakGeometry, at, portrait}) {
  const {r, up, forward} = sp.head;
  const {length, r:base, color, curve} = sp.beak;
  const bill = headParts.find(part => part.geometry === beakGeometry);
  // One continuous taper, with the tip bending down more steeply on
  // the Stout-billed Cinclodes and Black-billed Shrike-Tyrant.
  beakGeometry.dispose();
  if(sp.guide>=136&&sp.guide<=138)return seedBill(bill,sp,at);
  const g = new CylinderGeometry(.028,1,1,...(portrait?[22,12]:[8,6])).rotateX(-Math.PI/2).translate(0,0,-.5);
  const a = g.attributes.position;
  const drop = t => t * length * (sp.stance*.42 + .054) + curve * t**4;
  for (let i=0;i<a.count;i++) {
    const t = -a.getZ(i);
    a.setXYZ(i,a.getX(i)*base,a.getY(i)*base*(1.1 + 1.18*t) - drop(t),-length*t);
  }
  g.computeVertexNormals();
  bill.geometry = g;
  bill.matrix = at(0,up-.12*r,-forward-r*.95);
  const lower = sp.billRoot?paint(sp.billRoot):paint(color).clone().lerp(paint(cream),.13);
  if(!sp.featheredFace){
    bill.paint=(x,y,z)=>y+drop(-z/length)<-base*.09?lower:paint(color);
    return;
  }
  // A narrow dark commissure between the two horn surfaces. The ridge
  // light and the paler root of the mandible fade before reaching the tip.
  const ridge=paint(color).clone().lerp(paint(0xc5b4a4),.091);
  bill.paint=(_x,y,z)=>{
    const t=-z/length,height=y+drop(t);
    if(Math.abs(height)<base*.035)return paint(0x171314);
    const blade=height>0?ridge:lower;
    return blade.clone().lerp(paint(color),MathUtils.smoothstep(t,.19,.92));
  };
  for(const side of [-1,1]){
    const points=[],index=[];
    for(let i=0;i<8;i++){
      const a=i*Math.PI*.25,t=.236+.057*Math.cos(a);
      const h=.27+.086*Math.sin(a);
      const fence=base*(1-.972*t);
      const x=side*fence*(1.018-.414*h);
      points.push(x,h*fence*(1.1+1.18*t)-drop(t),-t*length);
      if(i>1)index.push(0,i-1,i);
    }
    const nostril=new BufferGeometry();
    nostril.setAttribute('position',new Float32BufferAttribute(points,3));
    nostril.setIndex(index);nostril.computeVertexNormals();
    headParts.push({geometry:nostril,matrix:bill.matrix,paint:()=>paint(0x171316)});
  }
}

function details(p) {
  return ctx => {
    const { headParts, sphere, at, solid, sp } = ctx;
    const { r, up, forward } = sp.head;
    const add = (parts, geometry, matrix, paint) => parts.push({geometry,matrix,paint});
    billShape(ctx);
    for (const side of [-1,1]) {
      if (p.brow&&!sp.featheredFace) add(headParts,browPatch(side),at(0,up,-forward,.948*r,1.015*r,1.091*r),
        (x,y,z) => paint(p.lores && z < -.35 ? p.lores : p.brow));
      if (p.tuft) {
        // The two fine plumes curl toward the forehead. Their bases
        // stay buried in the black crown at every angle of the head.
        const plume=sphere(6,8),a=plume.attributes.position;
        for(let j=0;j<a.count;j++){
          const t=.5+.5*a.getY(j);
          a.setZ(j,a.getZ(j)*(1-.41*t)-5.42*t**3);
        }
        plume.computeVertexNormals();
        add(headParts,plume,at(side*.147*r,up+1.21*r,-forward+.19*r,.084*r,.59*r,.108*r,.31,0,-side*.17),solid(p.tuft));
      }
    }
    if (p.crest) {
      // Taper and stagger the crest along the nape, embedding the outer
      // feathers more deeply in the crown than the central vanes.
      const flat=sp.guide===89,long=sp.guide===103;
      for(let i=-2;i<=2;i++){
        const edge=Math.abs(i)/2;
        const plume=sphere(5,4),points=plume.attributes.position;
        for(let j=0;j<points.count;j++){
          const z=points.getZ(j);
          points.setXY(j,points.getX(j)*(1-.34*z),points.getY(j)-1.1*z*z-(flat?1.7*Math.min(0,z)**2:0));
        }
        plume.computeVertexNormals();
        add(headParts,plume,at(i*.125*r,up+(.88-.039*edge+(long?0:flat?.043*(1-edge):.097*(1-edge)))*r,-forward+(flat?.476:.406)*r,
          .189*r,.119*r,(long?.949:flat?.746:.65)*r*(1-.17*edge),.32,.033*i),
          solid(edge>.5 && !long?p.crown:p.crest));
      }
    }
  };
}

function model(guide, name, local, latin, cm, shape, zone, p, notes, timing = {}) {
  const m = cm * .01;
  const s = { ...shapes[shape], ...p.build };
  const ground = ['antpitta','walker','seed'].includes(shape) || p.ground;
  const gait = p.gait ?? (shape === 'walker' ? 'walk' : 'hop');
  // The rig locates the head pivot .78 body lengths forward of the center,
  // the tail .92 lengths aft, and the beak .95 head radii beyond its center.
  const forward = .055 * m;
  const billLength = m*s.bill*1.13;
  const long = (m * (1 - s.tail - .95*s.head) - billLength - forward) / 1.70;
  const radius = m * s.head;
  const curve = s.curve ?? .16;
  const beak = {length:billLength, r:m*s.base, color:p.bill ?? 0x25201d, curve:m*(s.hook ?? 0)};
  const female = p.female;
  const fitted=(guide>=68&&guide<=78)||(guide>=83&&guide<=90)||(guide>=93&&guide<=97)||(guide>=110&&guide<=112)||(guide>=136&&guide<=138);
  function plumageFor(markings){
    const plumageSet=plumage(markings,guide);
    if(fitted)Object.assign(plumageSet,{featheredFace:true,bodyColor:featheredCoat(markings),
      headColor:featheredFace(guide,markings),orbitalRing:markings.ring});
    return plumageSet;
  }
  return {
    guide, name, local, latin, notes, zone, brain: ground ? 'ground' : 'percher',
    groundOnly:shape === 'antpitta' || !!p.groundOnly,
    // The two hopping feet meet the slope together. A short bill can
    // reach the top of the litter by lowering the whole breast.
    groundProbe:shape==='antpitta'?{period:.58+1.17*m,reach:.346*m,crouch:.94,depth:-.001}:undefined,
    length:m, halfSpan:m*s.span, body:[m*s.width,m*s.depth,long],
    legHeight:m*s.legs, legWidth:m*(shape === 'antpitta' ? .018 : shape==='spinetail' ? .012 : .014),
    head:{r:radius, up:radius*.43, forward, neck:radius*.70},
    beak,billRoot:p.billRoot,
    wing:{rootChord:long*1.15, tipChord:long*.76, sweep:long*.33, round:.91, inner:.44, camber:m*.029},
    tail:{length:m*s.tail/(1+curve*.5), root:m*(shape==='spinetail'?.126:.094), tip:m*(s.tip ?? .173), curve},
    eye:p.iris ?? 0x684328, legColor:p.leg ?? 0x534b47,
    ...plumageFor(p), detail:details(p), paramoForm:shape,
    variants:female ? [{}, {
      ...plumageFor(female),detail:details(female),beak:{...beak,color:female.bill},
    }] : undefined,
    stance:s.pose, tailPitch:s.lift ?? .08, tailFlick:!!s.lift,
    flight:shape === 'seed' || shape === 'wren' ? 'bound' : 'flap',
    speed:6 + 10*m, clearance:ground ? [1, 3] : [2, 5], wingbeat:Math.round(23 - 47*m),
    gait, stride:m*(gait === 'hop' ? .51 : .26), walkSpeed:gait === 'run' ? 1.10 : .48,
    flush:7, flee:[15,34], habitat:'ground', social:[1,2], visible:Math.round(m*410),
    ...timing,
  };
}

export default function profiles() {
  return {
    'stout-billed-cinclodes':model(68, 'Stout-billed Cinclodes','Cinclodes piquigrueso','Cinclodes excelsior',20,'walker','grass',{
      build:{bill:.126,base:.025,hook:.017,tail:.275,lift:.18},
      back:0x765744,crown:0x5e3b28,brow:bone,mask:0x402d22,face:0x785036,throat:bone,
      breast:0xccab84,belly:0xe7d6bb,wing:0x583c30,panel:0x915532,flight:0x38271f,tail:0x4d3627,outer:0xd2a377,
      pattern:'spots',marks:0x886047,markEnd:-0.38,
    },'Look for the broad, downcurved bill and long white eyebrow. Pairs walk the short turf, probing moss and mud for food.',{social:[2,3],speed:8}),
    'andean-tit-spinetail':model(69,'Andean Tit-Spinetail','Tijeral andino','Leptasthenura andicola',17,'spinetail','polylepis',{
      build:{tail:.50,curve:.49,tip:.078,lift:.09},
      back:0x655349,crown:0x914c32,brow:bone,face:0x694438,throat:bone,
      wing:0x49382d,bars:0x895437,belly:0xd3cec1,tail:0x4f3027,pattern:'streaks',marks:0x423229,mantle:0xa99776,
    },'An exceptionally long, narrow tail trails behind a streaked breast and chestnut cap. Small groups inspect bark and leaves in high scrub and quinua woods.'),
    'azaras-spinetail':model(70,'Azara’s Spinetail','Colaespina de Azara','Synallaxis azarae',17,'spinetail','scrub',{
      build:{tail:.44,lift:.58},back:0x736449,crown:0x9b4329,face:0x948f84,mask:0x66594b,throat:0xc9c5bc,
      belly:0xc9c4bc,wing:0xaf4d2f,flight:0x482d24,tail:0x944228,outer:0xa04a2c,
    },'Rusty wings, a matching cap and a pointed tail stand out when this gray-faced bird slips between the lower branches of dense scrub.'),
    'white-browed-spinetail':model(71,'White-browed Spinetail','Colaespina cejiblanca','Hellmayrea gularis',13.5,'spinetail','forest',{
      build:{tail:.278,head:.128,width:.155,depth:.156,tip:.115},back:0x9d4f2d,crown:0x984225,brow:bone,mask:0x573120,
      face:0xaa5633,throat:bone,belly:0xd29c69,wing:0x8f351f,tail:0x9a4125,
    },'A bright white eyebrow crosses the rich chestnut head. Look low in tangled regrowth for a relatively short-tailed spinetail.'),
    'line-cheeked-spinetail':model(72,'Line-cheeked Spinetail','Colaespina cachetilineada','Cranioleuca antisiensis',14,'spinetail','scrub',{
      build:{tail:.36,head:.121,lift:.08},back:0x977251,crown:0xa03b21,brow:bone,mask:0x513120,face:0xc69e76,throat:bone,
      belly:0xead9be,wing:0xa73e24,flight:0x742d20,tail:0x9d3820,
    },'A fine dark line crosses the pale cheek beneath a chestnut crown. It searches trunks and branches along woodland edges.'),
    'mouse-colored-thistletail':model(73,'Mouse-colored Thistletail','Colicardo murino','Asthenes griseomurina',19,'spinetail','polylepis',{
      build:{tail:.475,curve:.49,tip:.086,lift:.24},back:0x64504c,crown:0x66504c,ring:0xe8dfcf,face:0x706561,
      throat:0xc5c4be,belly:0x999595,wing:0x61473d,tail:0x743e2a,outer:0x895032,
    },'A gray underside and long, ragged brown tail help pick it out low in quinua woodland. It searches mossy twigs for insects.'),
    'many-striped-canastero':model(74,'Many-striped Canastero','Canastero multilistado','Asthenes flammulata',16.5,'spinetail','scrub',{
      ground:true, build:{tail:.358,lift:.31,width:.145,depth:.15},back:0x635349,crown:0x804127,brow:cream,mask:0x503b25,
      face:0xaf987f,throat:0xd3b997,belly:0xd5cbc0,pattern:'streaks',marks:0x59432e,mantle:0xdfcdc0,
      wing:0x65402e,bars:0xb48960,flight:0x493529,tail:0x703d2e,outer:0x995839,
    },'Bold streaks run along both back and breast. Check the tussocks around low shrubs and puyas for a pair hunting insects.'),
    'streaked-tuftedcheek':model(75,'Streaked Tuftedcheek','Barbablanca rayada','Pseudocolaptes boissonneautii',21.5,'gleaner','forest',{
      build:{tail:.341,bill:.106},back:0x623629,crown:0x3c2b24,mask:0x3e281e,face:0x5d3c30,brow:bone,cheek:bone,throat:bone,
      belly:0xc37042,breast:0xa96543,wing:0x562d20,tail:0xa0482b,pattern:'spots',marks:bone,mantle:cream,
    },'White cheek patches and a rich cinnamon belly mark this large tree climber. It probes bromeliads on thick branches for small prey.'),
    'pearled-treerunner':model(76,'Pearled Treerunner','Subepalo perlado','Margarornis squamiger',15,'gleaner','polylepis',{
      build:{tip:.096,curve:.37,pose:.49},back:0x863a20,crown:0x6e3323,brow:bone,mask:0x3b211f,face:0x88452a,throat:bone,
      belly:0x634032,pattern:'spots',marks:bone,wing:0xa34223,flight:0x6e3620,tail:0x9e4324,
    },'Rows of pale spots decorate the dark breast. This reddish climber moves along trunks and limbs, often with other species.'),
    'flammulated-treehunter':model(77,'Flammulated Treehunter','Trepamusgos flamulado','Thripadectes flammulatus',22.5,'gleaner','forest',{
      build:{bill:.12,base:.026,width:.166,depth:.17},back:0x524029,face:0x695035,brow:0xbd9859,throat:0x82613a,
      belly:0x553823,pattern:'streaks',marks:0xdbb26c,mantle:0xd2aa67,wing:0x8d3d23,tail:0xb35226,
    },'Buff streaks interrupt dark brown plumage above and below. This heavy-billed bird hunts among epiphytes, often near mountain bamboo.',{social:[1,1]}),

    'undulated-antpitta':model(78,'Undulated Antpitta','Gralaria ondulada','Grallaria squamigera',22,'antpitta','forest',{
      build:{base:.03,width:.201,pose:.62},back:0x544831,crown:0x333b39,mask:0x302b20,face:0xb69559,throat:bone,
      breast:0xf0c774,belly:0xe1b670,wing:0x6a3f2f,flight:0x4f3325,tail:0x5f412d,pattern:'bars',marks:0x392b25,leg:0x48515a,
    },'Dark ripples cross a golden breast beneath a gray crown. This large antpitta sometimes hops out of the forest onto a trail.',{clearance:[.65,1.5],flee:[8,18]}),
    'chestnut-crowned-antpitta':model(79,'Chestnut-crowned Antpitta','Gralaria coronicastaña','Grallaria ruficapilla',18.5,'antpitta','forest',{
      build:{pose:.83,legs:.37},back:0x724b35,crown:0xb94a20,face:0x9e4220,throat:bone,belly:0xeee6dc,
      pattern:'streaks',marks:0x643a2c,wing:0x553a2c,tail:0x754b34,leg:0x8a8582,
    },'A chestnut hood frames a white throat above dark breast streaks. Look for long-legged hops on the floor of dense mountain forest.',{clearance:[.65,1.6],flee:[7,18]}),
    'equatorial-antpitta':model(80,'Equatorial Antpitta','Gralaria rufa','Grallaria saturata',14.5,'antpitta','forest',{
      build:{tail:.091,pose:.80},back:0x913b22,crown:0x92371d,face:0x9f3d1b,throat:0xd67b40,belly:0xad4924,
      wing:0x8d351f,tail:0x823220,leg:0x69625c,
    },'Almost uniformly rusty from head to tiny tail. This small forest-floor hunter occasionally crosses a trail in the shade.',{clearance:[.6,1.5],flee:[6,16]}),
    'tawny-antpitta':model(81,'Tawny Antpitta','Gralaria leonada','Grallaria quitensis',16.5,'antpitta','grass',{
      build:{pose:.82,tail:.097,legs:.345,bill:.091},back:0x876044,crown:0x64432c,mask:0x493021,face:0xa57247,brow:0xc49364,
      throat:0xeedbbb,breast:0xc88e50,belly:0xe1b677,wing:0x905e33,flight:0x6c452b,tail:0x775435,leg:0x787272,
    },'An upright, almost tailless silhouette on long legs. Listen for repeated calls, then look for a warm brown bird hopping through the páramo tussocks.',{flush:5,clearance:[.6,1.5],flee:[7,17],social:[1,1]}),
    'blackish-tapaculo':model(82,'Blackish Tapaculo','Tapaculo negruzco','Scytalopus latrans',12.5,'wren','forest',{
      ground:true,groundOnly:true,build:{tail:.21,bill:.071,base:.019,legs:.24,lift:.76},back:0x26282c,crown:0x1c1f24,face:0x242730,
      throat:0x3d4045,belly:0x424142,wing:0x222225,tail:0x242126,
    },'This compact bird keeps its short tail raised as it threads through thick undergrowth. The model shows the dark male.',{clearance:[.4,1.1],flee:[5,12],social:[1,1]}),
    'black-capped-tyrannulet':model(83,'Black-capped Tyrannulet','Tiranolete gorrinegro','Tyranniscus nigrocapillus',11,'tyrant','forest',{
      build:{tail:.29,bill:.072},back:0x797a44,crown:0x252426,brow:bone,mask:0x302d28,face:0xb4ad86,throat:0xdfd6a0,
      belly:0xf2db76,wing:0x37322b,bars:bone,flight:0x42392e,vaneEdge:0xd4b47e,tail:0x64513b,
    },'A dark cap and pale eyebrow contrast with a yellowish belly and pale wing bars. Watch for restless movement among high forest branches.',{west:true}),
    'tawny-rumped-tyrannulet':model(84,'Tawny-rumped Tyrannulet','Tiranolete lomileonado','Tyranniscus uropygialis',11.5,'tyrant','forest',{
      build:{tail:.333,pose:.27,bill:.075},back:0x846b50,crown:0x615a51,brow:0xe1d9c5,mask:0x594631,face:0xbaa48a,throat:0xdbd3be,
      belly:0xdccbb1,breast:0xb1a89e,rump:0xd2823f,wing:0x483d34,bars:0xe8c68d,tail:0x504238,billRoot:0xcb873c,
    },'A tawny patch above the tail breaks up the olive back. Look for short flutters as it inspects foliage for insects.'),
    'white-crested-elaenia':model(85,'White-crested Elaenia','Elenia crestiblanca','Elaenia albiceps',14,'tyrant','scrub',{
      build:{pose:.44},back:0x85785f,crown:0x786652,face:0x8b775e,ring:0xb8aa8f,crest:bone,throat:bone,belly:0xe4decd,
      wing:0x4c4139,bars:bone,flight:0x71675c,tail:0x6d5743,
    },'A glimpse of white in the crest and two pale wing bars help identify this subdued flycatcher. It also eats small fruits.'),
    'white-throated-tyrannulet':model(86,'White-throated Tyrannulet','Tiranillo barbiblanco','Mecocerculus leucophrys',14,'tyrant','polylepis',{
      build:{tail:.366,pose:.33},back:0x856647,crown:0x6d4c36,brow:bone,mask:0x5d3725,face:0x92613d,cheek:bone,throat:bone,
      belly:0xe3d795,breast:0xb4a18b,wing:0x422e22,bars:0xd39354,tail:0x6b4d34,
    },'A bright white throat sits above a pale yellow belly. Small groups pause on exposed branches before flying out after insects.',{social:[2,3]}),
    'white-banded-tyrannulet':model(87,'White-banded Tyrannulet','Tiranillo albibandeado','Mecocerculus stictopterus',11,'tyrant','forest',{
      build:{tail:.31},back:0x807256,crown:0x646867,brow:bone,mask:0x553e32,face:0x948472,throat:bone,
      belly:0xe8e6d4,wing:0x312d2c,bars:0xfffcf1,tail:0x5c5651,
    },'Two white bars cut across the dark wings. Pairs often follow mixed flocks through the middle and upper branches of mountain forest.',{social:[2,2]}),
    'tufted-tit-tyrant':model(88,'Tufted Tit-Tyrant','Cachudito torito','Anairetes parulus',11,'tyrant','scrub',{
      build:{width:.16,depth:.166,tail:.35,pose:.43},back:0x7b7562,crown:0x353433,tuft:ink,brow:bone,mask:ink,face:0x9b8d7c,iris:0xcdb780,mantle:0x605a4e,
      throat:bone,belly:0xe9dc92,breast:bone,pattern:'streaks',marks:0x4e4034,wing:0x594333,bars:bone,tail:0x574437,
    },'Twin black crest feathers rise above a striped face. Watch for a short flight from a shrub to catch a passing insect.'),
    'agile-tit-tyrant':model(89,'Agile Tit-Tyrant','Cachudito ágil','Uromyias agilis',13.5,'tyrant','forest',{
      build:{tail:.405,tip:.135,bill:.074,pose:.36},back:0x827045,crown:0x37271f,crest:0x28211b,brow:bone,mask:0x302420,face:0x9b8574,throat:bone,belly:0xf2e9ac,
      breast:0xede4c8,pattern:'streaks',marks:0x392a22,wing:0x453831,vaneEdge:0xefe3c9,tail:0x594537,billRoot:0xb08046,
    },'Bold breast streaks and a long tail suggest a larger bird than it is. Groups work through dense foliage at middle height.',{social:[2,4]}),
    'streak-necked-flycatcher':model(90,'Streak-necked Flycatcher','Mosquerito cuellilistado','Mionectes striaticollis',13.5,'tyrant','forest',{
      build:{pose:.48,tail:.314},back:0x696b37,crown:0x505452,face:0x585e56,afterEye:bone,throat:0x83836f,breast:0x909152,billRoot:0xbd773c,
      belly:0xe6da69,pattern:'streaks',markEnd:-.18,marks:0xccc49a,wing:0x54552e,vaneEdge:0xaa9845,flight:0x423d2d,tail:0x615a33,
    },'Olive upperparts shade into a gray head and streaked yellowish breast. Look for an upright perch near fruit-laden branches.',{west:true}),
    'cinnamon-flycatcher':model(91,'Cinnamon Flycatcher','Mosquerito canelo','Pyrrhomyias cinnamomeus',13,'tyrant','forest',{
      build:{tail:.311,pose:.42},back:0x945732,crown:0x79452b,face:0xb26533,throat:0xdf9047,
      belly:0xde8948,breast:0xcb6b35,wing:0x4e3023,panel:0xab4a25,tail:0x713a22,
    },'A warm cinnamon breast contrasts with dark wings. Look for pairs making short hunting flights from exposed branches at a trail edge.',{social:[2,2]}),

    'brown-backed-chat-tyrant':model(93,'Brown-backed Chat-Tyrant','Pitajo dorsipardo','Ochthoeca fumicolor',14.5,'tyrant','scrub',{
      build:{tail:.347,pose:.45},back:0x715240,crown:0x815132,face:0x856046,brow:bone,mask:0x402920,throat:0xe1c299,
      breast:0xb87d50,belly:0xd8b380,wing:0x51362a,bars:0xa85b33,tail:0x50382a,outer:0x945e35,
    },'A white eyebrow contrasts with warm brown upperparts and a rusty breast. A lone bird often guards an exposed twig from which it darts after insects.',{social:[1,1]}),
    'rufous-breasted-chat-tyrant':model(94,'Rufous-breasted Chat-Tyrant','Pitajo pechirrufo','Ochthoeca rufipectoralis',13.5,'tyrant','scrub',{
      build:{tail:.34,pose:.44},back:0x63412d,crown:0x503521,brow:bone,mask:0x35271d,face:0x785238,throat:0xcab9a4,
      breast:0xba441b,belly:bone,wing:0x5c3626,bars:0xae512b,tail:0x513c2f,outer:0x976a45,
    },'The deep rusty breast ends abruptly at a white belly. Look beneath the canopy for short flights between leaves in pursuit of insects.'),
    'chestnut-bellied-chat-tyrant':model(95,'Chestnut-bellied Chat-Tyrant','Pitajo dorsipizarro','Ochthoeca cinnamomeiventris',11.5,'tyrant','stream',{
      build:{tail:.325,pose:.39},back:0x343639,crown:0x28282d,face:0x393a40,brow:bone,mask:ink,throat:0x494748,
      belly:0xba4c27,wing:0x29292d,flight:ink,tail:0x222228,
    },'A slate back, short white eyebrow and chestnut underside make a distinctive combination. It waits on branches over running water.',{social:[1,1]}),
    'crowned-chat-tyrant':model(96,'Crowned Chat-Tyrant','Pitajo coronado','Silvicultrix frontalis',12,'tyrant','forest',{
      build:{tail:.316,pose:.39},back:0x75503b,crown:0x443327,face:0x744529,brow:cream,lores:0xfbc73e,mask:0x362524,
      throat:0xc4b79d,belly:0xe2d1bb,wing:0x603422,flight:0x47291b,tail:0x674634,
    },'Look for a flash of yellow above the bill and a pale line over the eye. It favors shadowy foliage and catches insects from low perches.',{social:[1,1]}),
    'yellow-bellied-chat-tyrant':model(97,'Yellow-bellied Chat-Tyrant','Pitajo ventriamarillo','Silvicultrix diadema',12.5,'tyrant','forest',{
      build:{tail:.337,pose:.43},back:0x7e562d,crown:0x423021,face:0x83613b,mask:0x2f251e,brow:0xf9d442,throat:0xf2da62,
      belly:0xf4d438,wing:0x764021,panel:0xa5512c,tail:0x593f2e,
    },'A yellow eyebrow echoes the bright belly. A solitary bird or pair may appear briefly between leaves in dense western forest.',{west:true}),
    'red-rumped-bush-tyrant':model(98,'Red-rumped Bush-Tyrant','Alinaranja lomirrojiza','Cnemarchus erythropygius',23,'tyrant','polylepis',{
      build:{tail:.378,pose:.43,base:.017,bill:.073,head:.115},back:0x858788,crown:0xc1c7ca,mask:0x485359,face:0x9dadaf,throat:0xdad9d1,
      breast:0xa69a87,belly:0xcf663f,rump:0xd96637,wing:0x394245,panel:0xefe7d8,tail:0x453e3b,outer:0xc86237,
    },'Watch for a bright rusty rump between gray wings and tail. It surveys the ground from quinua treetops, flowering puyas or rocks.'),
    'streak-throated-bush-tyrant':model(99,'Streak-throated Bush-Tyrant','Alinaranja golilistada','Myiotheretes striaticollis',23,'tyrant','scrub',{
      build:{tail:.36,pose:.4,bill:.09,base:.022,head:.117},back:0x764130,crown:0x724026,face:0x7a573c,mask:0x38271e,brow:cream,
      throat:0xe0c69f,breast:0xe6b981,belly:0xc36a2c,pattern:'streaks',marks:0x513523,markEnd:-0.44,wing:0x633425,panel:0xa0522e,tail:0x74462a,outer:0xc2844e,
    },'Dark streaks cross the pale throat above a russet belly. From an exposed branch it hunts insects in the air or on the ground.'),
    'smoky-bush-tyrant':model(100,'Smoky Bush-Tyrant','Alinaranja ahumada','Myiotheretes fumigatus',20,'tyrant','forest',{
      build:{tail:.358,pose:.36,bill:.088,base:.021,head:.119},back:0x49332a,crown:0x3e302b,face:0x4d3931,mask:0x2b211c,throat:0x735641,
      breast:0x53382c,belly:0x5f3e30,pattern:'streaks',marks:0x99765a,markEnd:-0.54,wing:0x342620,panel:0x81452a,tail:0x493226,
    },'A uniformly smoky brown bird with faint throat streaks. A brief hunting flight reveals warmer tones in the wings.'),
    'black-billed-shrike-tyrant':model(101,'Black-billed Shrike-Tyrant','Arriero piquinegro','Agriornis montanus',22,'tyrant','grass',{
      build:{tail:.327,bill:.116,base:.029,hook:.023,pose:.24,head:.112},back:0x8c7966,crown:0x776250,face:0xa58b70,brow:0xd9c6ad,
      mask:0x4a3c31,throat:bone,belly:0xdebfa3,breast:0xe3d3b7,pattern:'streaks',marks:0x4e3928,markEnd:-0.48,bill:ink,
      wing:0x554234,bars:0xc8b298,tail:0x46382c,outer:bone,
    },'A heavy hooked bill and dark throat streaks give this large flycatcher a distinctive profile. It scans rocky grassland for large insects and other prey.',{social:[1,1]}),
    'paramo-ground-tyrant':model(102,'Páramo Ground-Tyrant','Dormilona del páramo','Muscisaxicola alpinus',19,'walker','grass',{
      gait:'run',build:{tail:.338,legs:.285,pose:.38,bill:.074,head:.112,span:.83},back:0x897962,crown:0x857151,face:0x958472,brow:bone,
      mask:0x554538,throat:bone,belly:0xe8e1ce,wing:0x5c472f,flight:0x423328,tail:0x332d28,outer:0xcebfad,
    },'An upright brown bird with a pale eyebrow, whitish belly and long dark legs. It runs across open ground and takes off quickly after insects.',{speed:10,flight:'bound'}),
    'red-crested-cotinga':model(103,'Red-crested Cotinga','Cotinga crestirroja','Ampelion rubrocristatus',21,'tyrant','forest',{
      build:{head:.145,width:.165,depth:.18,base:.029,bill:.078,tail:.298,pose:.51},back:0x69686c,crown:0x555157,
      crest:0xc22518,mask:0x28252a,face:0x636166,throat:0x6b686c,iris:0xbd2922,bill:0xdcc695,
      belly:0xb8b8bb,breast:0x8b888b,wing:0x383737,tail:0x2a2928,outer:0xcbcac5,
    },'Look for the red crest folded against the nape and a red eye on a gray face. This treetop fruit eater helps disperse seeds.'),

    'grass-wren':model(110,'Grass Wren','Soterrey sabanero','Cistothorus platensis',10.5,'wren','scrub',{
      ground:true,build:{tail:.361,lift:.90,tip:.191,head:.129},back:0x553424,crown:0x553727,face:0x865937,brow:0xf3e5ce,mask:0x562d22,throat:bone,
      pattern:'streaks',marks:0xe9c694,mantleStreaks:true,
      belly:0xf3e6cd,breast:0xe8c79e,wing:0x855329,barring:0x382720,tail:0x955b33,
    },'A cocked, barred tail and pale eyebrow appear briefly among tall grass stems. It hunts insects close to the ground.',{clearance:[.5,1.5],flee:[8,18]}),
    'mountain-wren':model(111,'Mountain Wren','Soterrey montañés','Troglodytes solstitialis',11,'wren','forest',{
      build:{tail:.217,lift:1.18,tip:.197,hook:.009},back:0x984c28,crown:0x803f26,face:0x955837,brow:0xae704e,mask:0x703a25,
      throat:0xd8a573,belly:0xd3a376,breast:0xb77847,wing:0x904d2b,barring:0x56281a,tail:0x8e4f2f,
    },'The warm buff underside and raised brown tail are easier to see when it pauses. It searches both bark and foliage in mountain forest.'),
    'gray-breasted-wood-wren':model(112,'Gray-breasted Wood-Wren','Soterrey montés pechigrís','Henicorhina leucophrys',11,'wren','forest',{
      build:{tail:.196,lift:.6,legs:.25,bill:.12},back:0x8c3923,crown:0x462925,face:0x292320,mask:ink,brow:bone,cheek:bone,
      throat:0xd6d4cd,belly:0xbabdbc,wing:0x963621,barring:0x401c19,tail:0x894126,
    },'A bold black-and-white face and gray breast contrast with a rusty back. It darts through low cover along forest edges.',{west:true}),
    'paramo-pipit':model(113,'Páramo Pipit','Bisbita del páramo','Anthus bogotensis',15,'walker','grass',{
      build:{width:.135,depth:.142,tail:.385,legs:.286,pose:.23,bill:.092,lift:.15},back:0xb28a4d,crown:0x806039,face:0xb69a63,
      brow:cream,mask:0x5d452a,throat:0xf0daac,belly:0xead197,pattern:'spots',marks:0x573f25,mantle:0x442d1c,
      wing:0x6f532f,bars:cream,tail:0x4a3623,outer:0xf2e5c9,leg:0xbc8573,
    },'Long pinkish legs, a spotted breast and a long tail help distinguish it from seed eaters. Look for it walking on wet grassland.'),

    'plain-colored-seedeater':model(136,'Plain-colored Seedeater','Semillero sencillo','Catamenia inornata',13.5,'seed','grass',{
      build:{tail:.321,bill:.077,base:.037},back:0x80858c,face:0x747e8b,belly:0xacb2b7,wing:0x49545d,tail:0x475464,vent:0xad4a25,bill:0xe3b9ae,
      mantle:0x586270,
      female:{back:0x846851,crown:0x775841,face:0xac8964,breast:0xaa8a68,belly:0xcab494,wing:0x665345,
        tail:0x574941,vent:0x8e5032,bill:0x7f6657,pattern:'streaks',marks:0x593b29,mantle:0x493829},
    },'The blue-gray male and streaked brown female both show chestnut under the tail. Small groups pick seeds from open grassland.',{social:[3,5]}),
    'paramo-seedeater':model(137,'Páramo Seedeater','Semillero paramero','Catamenia homochroa',13.5,'seed','scrub',{
      build:{tail:.306,base:.041},back:0x393d44,face:0x232730,belly:0x525457,wing:0x202329,tail:0x24262b,vent:0x9c3e1c,bill:0xdbaba2,
      female:{back:0x635042,crown:0x665e56,face:0x776e64,belly:0x927560,wing:0x524133,tail:0x48342a,vent:0x87462c,
        bill:0xd5ac9f,mantle:0x4b372d},
    },'Look for a pinkish bill on both the charcoal male and the brown female. Pairs and small flocks frequent humid scrub at the forest limit.',{social:[2,4]}),
    'band-tailed-seedeater':model(138,'Band-tailed Seedeater','Semillero colifajeado','Catamenia analis',12.5,'seed','scrub',{
      build:{tail:.337,tip:.192,bill:.067,base:.036},billSurround:0x252932,back:0x656e7b,face:0x667180,belly:0xb0b9bd,wing:0x333944,tail:0x22262d,tailBand:bone,vent:0xa13e1d,bill:0xe5a538,
      female:{back:0x90724e,face:0xb59872,belly:0xd5bc99,wing:0x775939,tail:0x53392c,tailBand:0xe1d5bc,vent:0xa66943,
        bill:0xd9b376,pattern:'streaks',marks:0x937656,mantle:0x694931},
    },'Check the dark tail for white patches when the flock takes off. The male is blue-gray with an orange bill, the female streaked brown.',{social:[2,4]}),
    'yellow-breasted-brushfinch':model(140,'Yellow-breasted Brushfinch','Matorralero nuquirrufo','Atlapetes latinuchus',17,'seed','scrub',{
      build:{tail:.367,base:.031,pose:.29},back:0x404955,crown:0xa43d1f,mask:ink,face:0x252932,throat:0xf4d232,
      belly:0xf1cf36,wing:0x2f3944,tail:0x2d333b,
    },'A chestnut crown and nape meet a black face above a yellow breast. Look for small groups searching edge vegetation for fruits and insects.',{social:[2,3]}),
    'white-winged-brushfinch':model(141,'White-winged Brushfinch','Matorralero aliblanco','Atlapetes leucopterus',15.5,'seed','scrub',{
      build:{tail:.36,base:.032,pose:.26},back:0x4e5449,crown:ink,crownStripe:0xe2c385,face:0x333633,mask:ink,throat:bone,
      belly:0xeae3cc,wing:0x353d39,panel:bone,tail:0x252925,
    },'The white wing patch is especially visible as the wings open. Look low in western scrub for pairs moving from bush to bush.',{west:true}),
    'gray-browed-brushfinch':model(142,'Gray-browed Brushfinch','Matorralero cejigrís','Arremon assimilis',18,'seed','forest',{
      build:{tail:.337,base:.031},back:0x847038,crown:ink,crownStripe:0xa5a4a2,brow:0xaaa9a4,face:ink,mask:ink,throat:bone,
      belly:0xdedcd3,breast:0x9b9a96,wing:0x8c6835,tail:0x474235,
    },'Gray stripes cross a black head above a clean white throat. This quiet brushfinch stays close to the ground in dense woodland margins.'),
    'rufous-collared-sparrow':model(143,'Rufous-collared Sparrow','Sabanero ruficollarejo','Zonotrichia capensis',14,'seed','grass',{
      build:{tail:.317,base:.029,pose:.27},back:0xa96d37,crown:0x322e2b,crownStripe:0xbcbab5,brow:0xb5b1a6,
      mask:ink,face:0xa5a5a3,throat:bone,collar:0xb24b22,belly:0xe1d6bc,wing:0x7c4b28,bars:bone,tail:0x63442d,bill:0x716459,
    },'A rusty collar wraps around the nape under a striped gray head. Family groups forage on the ground around clearings and pastures.',{social:[2,4]}),
  };
}
