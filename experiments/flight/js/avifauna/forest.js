// Models for the forest, woodland edge and Polylepis groves. ETAPA checklist
// numbers stay stable even where Ecuador's current names differ (see forest.md).
import { BufferGeometry, Color, Float32BufferAttribute } from '../../vendor/three.module.js';

import {facePatch} from './anatomy.js';
import {chisel,backStripes,crest,speckledThroat} from './climbing.js';

const ink = 0x1c1d25, coal = 0x292b33, black = 0x11131a, ivory = 0xfff4dc, white = 0xf7f7f4;
const yellow = 0xffdc32, gold = 0xfdb332, red = 0xd42929, chestnut = 0xa54427;
const slate = 0x576776, cobalt = 0x306cc4, olive = 0x757a39, horn = 0x37302f, silver = 0xabb4b4;
const mix = (a,b,t) => new Color(a).lerp(new Color(b), t);
const clamp01 = t => Math.max(0,Math.min(1,t));
// The nearer of two edges, with the corner between them rounded off.
const within = (a,b,round=.03) => .5*(a+b-Math.sqrt((a-b)**2+round));
// A stripe of feathers from z0 to z1. Positive inside, pointed at both ends.
const stripe = (y,z,mid,half,z0,z1) => z<=z0||z>=z1 ? -1 :
  half*Math.sin(Math.PI*((z-z0)/(z1-z0))**.8)**.62-Math.abs(y-mid);
const specialBills = new Set(['toucan', 'parrot', 'flower']);
const shoulder = (u,v,rise,span) => (u/span)**2 + ((v-.22)/rise)**2 < 1;
const siskinPatch = (u,v) => v>.16 && Math.abs(u-.56+v*.17)<.12 ? yellow : null;

// Bill and tail lengths are fractions of tip-to-tip length. The trunk takes
// up the remaining axial distance between the head and tail pivots.
const shapes = {
  pigeon:      { bill:.069, depth:.024, tail:.32,  girth:.172, head:.099, legs:.151, span:.88, stance:.27 },
  parrot:      { bill:.086, depth:.053, tail:.29,  girth:.183, head:.132, legs:.137, span:.78, stance:.37 },
  trogon:      { bill:.066, depth:.038, tail:.435, girth:.147, head:.118, legs:.147, span:.64, stance:.41 },
  toucan:      { bill:.244, depth:.051, tail:.29,  girth:.121, head:.092, legs:.158, span:.61, stance:.40 },
  woodpecker:  { bill:.125, depth:.023, tail:.297, girth:.137, head:.108, legs:.174, span:.73, stance:.47 },
  thrush:      { bill:.088, depth:.022, tail:.373, girth:.143, head:.101, legs:.207, span:.72, stance:.31 },
  warbler:     { bill:.086, depth:.018, tail:.37,  girth:.151, head:.118, legs:.206, span:.69, stance:.29 },
  conebill:    { bill:.108, depth:.022, tail:.321, girth:.143, head:.115, legs:.197, span:.68, stance:.28 },
  flower:      { bill:.109, depth:.021, tail:.309, girth:.161, head:.119, legs:.192, span:.67, stance:.29 },
  tanager:     { bill:.078, depth:.029, tail:.333, girth:.165, head:.122, legs:.191, span:.74, stance:.29 },
  finch:       { bill:.081, depth:.039, tail:.313, girth:.167, head:.125, legs:.193, span:.73, stance:.27 },
};

// Both mandibles have flat flanks and meet at the same dark cutting edge.
// Duplicate the cutting edge so the lower jaw can hinge independently.
// Keep the upper hook at the measured fruit contact.
function mountainBill({headParts,sp:{beak,head},at}) {
  const points=[],indices=[],colors=[];
  // distance along blade, top, line of closure, bottom, half breadth
  const profile=[
    [-.13,1.12,.0,-.68,.51], [-.04,1.23,.0,-.71,.58],
    [.028,1.31,.0,-.74,.61], [.038,1.32,.0,-.74,.61],
    [.143,1.39,.008,-.73,.60], [.155,1.40,.01,-.73,.60],
    [.312,1.46,.03,-.68,.55], [.394,1.46,.04,-.64,.52],
    [.413,1.46,.042,-.63,.51], [.525,1.424,.055,-.56,.46],
    [.705,1.26,.062,-.43,.37], [.84,.996,.04,-.32,.28],
    [.91,.75,.003,-.235,.20], [.97,.31,-.164,-.26,.112],
    [1,-.395,-.41,-.42,.01],
  ];
  // y > 0 climbs towards the culmen. The offset at the lip breaks the
  // reflection at the jaw and tapers into the overhanging hook.
  const section=[[0,1],[.54,.947],[.86,.68],[1,.092],[.97,.026],
    [.87,0],[.92,-.06],[.82,-.60],[.43,-.911],[0,-1]];
  section.push(...section.slice(1,-1).reverse().map(([x,y])=>[-x,y]));
  section.splice(13,0,section[13]);
  section.splice(5,0,section[5]);
  const n=section.length,hinge=[];
  for (const [i,[t,top,seam,bottom,breadth]] of profile.entries()) {
    for(const [j,[x,y]] of section.entries()) {
      const h=seam+(y<0?seam-bottom:top-seam)*y;
      const z=t+(t>.85||t<0?0:(.032-.06*y)*Math.sin(Math.PI*t));
      points.push(x*breadth*beak.r,h*beak.r,-z*beak.length);
      const band=(t<.15&&(t>.03||y>.16));
      const scarlet=mix(0xffc43c,0xf1273f,Math.max(0,Math.min(1,(t-.31)*8+.28*y)));
      const pigment=y===0||band||t===1 ? ink
        : y<0 ? (t>.4?0x20232d:0xffdc60) : t<.31?0xffdc60:scarlet;
      colors.push(new Color(pigment).multiplyScalar(.9+.19*y+.08*Math.pow(1-Math.abs(x),2)));
      if(j>=6&&j<=14)hinge.push([i*n+j,Math.max(0,z)*beak.length]);
      if(i) {
        const a=i*n+j;
        // Close each half across its own palate.
        const b=i*n+(j===5?15:j===14?6:(j+1)%n);
        indices.push(a-n,a,b,a-n,b,b-n);
      }
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(points,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  headParts.push({geometry,hinge,matrix:at(0,head.up-head.r*.12,-head.forward-head.r*.86),paint:(_x,_y,_z,i)=>colors[i]});
}

// Both mandibles use elliptical sections. A toucan has a broad vertical blade,
// a parrot has a short deep overbite and a flowerpiercer bends only at the tip.
// The original one-piece cone is replaced within the shared head geometry.
function shapedBill({ headParts, beakGeometry, sp, at, portrait }, style) {
  const original = headParts.findIndex(p => p.geometry === beakGeometry);
  if (original < 0) return;
  const { beak, head } = sp;
  headParts.splice(original, 1);
  beakGeometry.dispose();
  if(style==='toucan')return mountainBill({headParts,sp,at});
  const parrot = style === 'parrot';
  for (const upper of [true, false]) {
    const points = [], indices = [];
    const length = beak.length * (upper ? 1 : parrot ? .76 : .88);
    const n = portrait ? 16 : 10, sides = portrait ? 22 : 10;
    for (let i=0; i<=n; i++) {
      const t = i/n;
      const taper = Math.sqrt(1 - .999 * t ** (parrot ? 2.6 : 1.5));
      const width = beak.r * taper * (parrot ? .95 : .76);
      const height = beak.r * taper * (upper ? .76 : .40);
      const curve = upper ? (parrot ? 1.06*t**3 : 1.04*t**8 - .25*t) : 0;
      const seam = (upper ? -.07 : .07) - curve;
      for (let j=0; j<sides; j++) {
        const angle = 2*Math.PI*j/sides;
        points.push(width*Math.cos(angle), beak.r*seam + height*((upper ? 1 : -1)+Math.sin(angle)), -t*length);
        if (i) {
          const a = i*sides+j, b = i*sides+(j+1)%sides;
          indices.push(a-sides,a,b, a-sides,b,b-sides);
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    headParts.push({
      geometry,
      matrix: at(0, head.up-head.r*.12, -head.forward-head.r*.86),
      paint(x,y,z) {
        const t = -z/length;
        return mix(beak.color, beak.tip ?? ink, (upper ? .5 : .23)*t*t);
      },
    });
  }
}

function plumage(kind, p) {
  const { back, belly, cap=back, throat=belly, wing=back, tips=ink, tail=wing, iris=0x402b21 } = p;
  return {
    eye:iris, orbitalRing:p.ring,
    pattern:p.pattern, spots:p.spots, markEnd:p.markEnd,
    ...(p.tuckedColor?{tuckedColor:p.tuckedColor}:{}),
    bodyColor(x,y,z) {
      const base = y > .08 ? back : z < -.49 ? throat : belly;
      const color = p.body?.(Math.abs(x),y,z) ?? base;
      return new Color(color).multiplyScalar(.94 + .06*Math.cos(20*z + Math.abs(x)*8));
    },
    headColor(x,y,z) {
      // Round the corner where the throat meets the side of the neck.
      const base = y < -.24-1.1*Math.max(0,z+.02)**2 && z<.35 ? throat : cap;
      return new Color(p.face?.(Math.abs(x),y,z) ?? base);
    },
    wingColor(u,v) {
      const mark = p.panel?.(u,v);
      const pigment = mark == null ? mix(wing,tips,Math.max(0,u-.4)*1.2 + (v>.74 ? .22 : 0)) : new Color(mark);
      // Arcs of overlapping coverts, then long strokes along the primaries.
      const line = u<.46 ? u*5.7 + .11*Math.sin(21*v) + v*.32 : v*4 + u*1.52;
      const edge = Math.max(0, Math.cos(2*Math.PI*line))**3;
      return pigment.multiplyScalar(1-.35*edge);
    },
    tailColor(u,v) {
      const mark = p.fan?.(u,Math.abs(v-.5)*2);
      return new Color(mark ?? tail).multiplyScalar(.94+.06*Math.cos(v*Math.PI*6));
    },
    detail(parts) {
      const { headParts } = parts;
      if (specialBills.has(kind)) shapedBill(parts,kind);
      if(kind==='woodpecker')chisel(parts);
      for (const s of [-1,1]) {
        const add = (shape,color) => headParts.push(facePatch(parts,s,shape,color));
        if (p.cheek) add([-.032,.03,.201,.26,-.36],p.cheek);
        if (p.tear) add([-.04,-.39,.257,.114,-.45],p.tear);
        if (p.brow) add([.521,-.21,.083,.524,.08],p.brow);
      }
      if(p.crest)crest(parts,p.crest);
    },
  };
}

// The axis of a woodpecker's bill is horizontal at contact. Draw its
// shoulders back between taps and brace the tail against the same trunk.
export function barkPose(phase=0,probing=false) {
  const thrust=probing ? Math.max(0,Math.cos(phase*19))**2 : 0;
  const pitch=1.69-.22*thrust;
  return {cling:1,bodyPitch:pitch,headPitch:-pitch*.45,headYaw:probing?0:.52*Math.sin(phase*2.3),
    tailPitch:pitch-2.41,fold:1,legTuck:0,crouch:0};
}

export default function profiles(base) {
  const birds = {};
  function add(id, guide, name, local, latin, cm, kind, notes, p, options={}) {
    const { bill, depth, tail, girth, head, legs, span, stance } = { ...shapes[kind], ...options };
    const length = cm/100, r = length*head, forward = r*.61;
    // Include curved tail tips and the insertion point of each mandible.
    const curve = options.curve ?? .10;
    const headReach = forward + r*(specialBills.has(kind) ? .86 : .95);
    const bl = (length*(1-tail-bill)-headReach)/1.70;
    const large = cm>=23;
    const zone = options.zone ?? 'forest', brain = options.brain ?? 'percher';
    const female = options.female;
    birds[id] = {
      ...base.finch, woodlandForm:kind, guide, name, local, latin, notes, zone, brain,
      // Body pivot, neck insertion and bill tip at full extension.
      barkReach:kind==='woodpecker' ?
        headReach+bill*length*Math.cos(.04)+bl*.78*Math.cos(1.47)-girth*length*.62*Math.sin(1.47) : undefined,
      primaryReach:kind==='woodpecker' ? (guide===65?1.34:1.42) : undefined,
      length, body:[girth*length*.92, girth*length, bl], halfSpan:length*span,
      head:{ r, up:r*(kind==='toucan' ? .68 : kind==='pigeon' ? .62 : .48), forward, neck:r*.82 },
      beak:{ length:bill*length, r:depth*length, color:p.bill ?? horn, tip:p.tip },
      wing:{ rootChord:bl*1.21, tipChord:bl*.71, sweep:bl*.43, round:.77, inner:.415, camber:length*.025 },
      tail:{ length:tail*length/(1+Math.max(0,curve)*.5), root:girth*length*.78, tip:girth*length*(options.fanWidth ?? 1.27), curve },
      legHeight:legs*length, legWidth:length*(large ? .011 : .012), legColor:p.legs ?? 0x545153,
      tailPitch:options.tailPitch ?? 0,
      stance, flight:large ? 'flap' : 'bound', gait:kind==='pigeon'?'walk':'hop',
      stride:length*.405, walkSpeed:large ? .66 : .46, tailFlick:kind==='warbler',
      wingbeat:Math.round(6+1/length), speed:large?11:8, clearance:brain==='ground'?[1.4,4]:[3,8],
      flush:large?12:7, flee:large?[28,70]:[15,38], social:options.social ?? [1,2], visible:Math.round(30+300*length),
      ...(guide===66?{finishGeometry:backStripes}:guide===65?{finishGeometry:speckledThroat}:{}),
      ...plumage(kind,p),
      variants:female ? [{},plumage(kind,female)] : undefined,
    };
  }
  const flock = [2,4];

  // Doves and parrots · checklist 52
  add('band-tailed-pigeon',24,'Band-tailed Pigeon','Paloma collareja','Patagioenas fasciata',36,'pigeon',
    'Look high in a fruiting tree for the white crescent across the nape. A pale band crosses the end of the tail.',
    { back:0x6d6577, belly:0x998398, throat:0x8e6f91, wing:0x696578, tail:0x433e50, bill:gold, legs:gold, iris:0xe6a02b,
      face:(x,y,z)=>z>.2 && y<.12-.16/(z+.6) ? y<-.38+.06*z ? 0x296f5c : white : null, fan:u=>u>.64?silver:null }, {social:flock});
  add('white-tipped-dove',25,'White-tipped Dove','Paloma apical','Leptotila verreauxi',27,'pigeon',
    'Pink legs and a pale forehead stand out against a brown back. Watch for the white tips on the outer tail feathers as it leaves the forest floor.',
    { back:0x886e56, belly:0xe7e0ce, throat:0xc6ac93, cap:0xac9b8a, tail:0x59453b, legs:0xc15d55, iris:0xe78b39,ring:0x99a1b2,
      face:(x,y,z)=>z<-.65?0xddd6c5:null, fan:(u,v)=>u>.78&&v>.43?white:null }, {brain:'ground', social:[1,1],legs:.185});
  add('golden-plumed-parakeet',26,'Golden-plumed Parakeet','Perico cachetidorado','Leptosittaca branickii',36.5,'parrot',
    'Follow the long pointed tail, then look for a fine gold plume behind the eye. Groups visit fruiting trees in mature forest.',
    { back:0x197947, belly:0x91be41, cap:0x309644, throat:0x64b545, wing:0x147a4e, tips:0x19446a, tail:0x27733a, bill:0xcdbd9f, ring:ivory, iris:0x934237,
      // A tuft that starts under the eye and tapers across the ear coverts.
      face:(x,y,z)=>z>-.42&&z<.74&&x>.3&&Math.abs(y-.155-.09*z)<.185*(1-((z+.42)/1.16)**1.7)*Math.min(1,(z+.42)/.2)**.5?gold:null,
      body:(x,y,z)=>y<-.52&&z>-.3&&z<.45?0xe77725:null, fan:(u,v)=>v<.4?0x85201c:null },
    {tail:.441,head:.094,girth:.133,bill:.065,depth:.041,fanWidth:.29,curve:.24,tailPitch:.13,social:flock});
  add('barred-parakeet',27,'Barred Parakeet','Perico barreteado','Bolborhynchus lineola',17.5,'parrot',
    'A compact green parakeet with a short tail and dark ripples over the back and wings. ETAPA places it on the western side of Cajas.',
    { back:0x78a449, belly:0x92c256, wing:0x457c45, cap:0x72a64d, bill:0xcbb394,
      body:(x,y,z)=>z>-.42&&Math.sin(z*17+y*2)>.16?0x29462e:null, panel:(u,v)=>Math.cos(22*u+v*4)>.3?0x1d382d:null }, {tail:.237,social:flock});
  add('red-faced-parrot',28,'Red-faced Parrot','Loro carirrojo','Hapalopsittaca pyrrhops',22,'parrot',
    'Red around the bill, golden cheeks and a red shoulder break up the green. ETAPA describes occasional visits to Llaviucu.',
    { back:0x60893e, belly:0xa2ae43, throat:0xc6c246, cap:0x668e3d, wing:0x388341, tips:0x1f3273, tail:0x275d68, iris:0xe4d475, bill:0xe2d7ae,
      face:(x,y,z)=>z<-.4?red:y<.2&&x>.55?gold:null, panel:(u,v)=>shoulder(u,v,.48,.35)?red:null },{tail:.24});
  add('speckle-faced-parrot',29,'Speckle-faced Parrot','Loro gorriblanco','Pionus tumultuosus',29,'parrot',
    'The local form has a pale speckled head, a dusky ear patch and a flushed pink breast. It moves between fruiting trees in flocks.',
    { back:0x246842, belly:0x95ae78, throat:0xd58c96, cap:0x796480, wing:0x278357, tail:0x236945, tip:0x92745a,bill:ivory,
      face:(x,y,z)=>y>.49?ivory:y<-.04?Math.cos(21*z+10*y)>.2?0x736080:ivory:x>.5?ink:null,
      body:(x,y,z)=>z>.54&&y<-.2?red:z<-.18&&y<.21?0xce8997:null },{social:flock,tail:.25});
  add('scaly-naped-amazon',30,'Scaly-naped Amazon','Amazona nuquiescamosa','Amazona mercenarius',32,'parrot',
    'This stocky green Amazon has a heavy bill and dark-edged feathers on the nape. Look for the red wing patch in flight.',
    { back:0x307a43, belly:0x4c9e41, cap:0x61a13c, wing:0x238148, tail:0x2b8256, bill:0x57504c, iris:0xb65326,ring:ivory,
      face:(x,y,z)=>z>.18&&Math.cos(z*18+y*6)>.18?0x29503c:null,panel:(u,v)=>Math.abs(u-.67+v*.17)<.11&&v>.38?red:null,
      fan:(u,v)=>u>.8?0xa9c047:null }, {tail:.275,depth:.06,social:flock});

  // Trogon, toucan and woodpeckers · checklist 53–54
  const trogon = {
    back:0x17624b, belly:0xec3035, throat:0x0a5c49, cap:0x176341, wing:0x3c4245, tail:0x1e443d, bill:yellow, ring:0xd24435,
    face:(x,y,z)=>z<-.17&&y<.51?black:null,
    body:(x,y,z)=>y<.15&&z<-.40 ? z<-.58 ? 0x17624b : white : null,
    panel:(u,v)=>Math.sin(34*u+v*6)>.36?0x62646a:ink,
    fan:(u,v)=>u>.87 || (v>.42&&Math.cos(u*23)>0) ? white : black,
  };
  add('masked-trogon',62,'Masked Trogon','Trogón enmascarado','Trogon personatus',25,'trogon',
    'Look for a long barred tail hanging from a still perch. The male is green above, the female brown. Both have a red belly and dart out for food.',
    trogon,{ legs:.192, fanWidth:1.75, female:{ ...trogon, throat:0x9e542f, cap:0x984f32, back:0x854929, ring:ivory,
      body:(x,y,z)=>y<.15&&z<-.40 ? z<-.58 ? 0x9e542f : white : null } });
  add('mountain-toucan',63,'Gray-breasted Mountain-Toucan','Tucán andino pechigrís','Andigena hypoglauca',45,'toucan',
    'A red, black and yellow bill rises above a blue-gray breast. Scan the crowns of mature trees for a single bird or a pair feeding on fruit.',
    { back:0x874e34, belly:0x97b1c4, cap:0x1e222e, throat:0x90b2ca, wing:0x545641, tips:0x36392e, tail:0x2d3443,
      iris:0x574536, ring:0x6391a0, legs:0x738087, bill:gold,
      body:(x,y,z)=>z>.59 ? y>.07?yellow:0xe13638 : z<-.43&&y>.50?0x98b0c5 : z<-.26&&y<.61?0x97b1c4:null,
      face:(x,y,z)=>y<-.035&&z<.31-.6*y ? 0x90b2ca : z>.33+1.57*y&&y<.46?0x9db3c3:null,
      panel:(u,v)=>u<.48-.11*v?0x8c502c:null, fan:(u,v)=>u>.83&&v<.67?0x9f512c:null }, { fanWidth:1.55, curve:.18 });
  const mask=(cap,cheek,malar)=>(x,y,z)=>{
    // Tilt the edge of the cheek towards the bill and soften its
    // boundary across the rounded ear coverts.
    // It closes in a curve behind the ear, below the nape.
    const width=within(within(.518-.078*z-y,y+.189+.155*z),.50-2.5*(y-.10)**2-z,.012);
    const base=y<-.137&&z<.34?(x>.56?malar:ink):cap;
    return mix(base,cheek,clamp01(.53+width*5.6));
  };
  const crimson = {
    back:0xa31626, belly:0xefbd37, cap:0xad1d26, throat:ink, wing:0xbb2637, tips:0x472c2a, tail:0x4b281b, iris:0xdaae49, bill:slate,
    face:mask(0xad1d26,0xf4d488,red),
    pattern:'scales',spots:0x35211b,markEnd:.55,
    body:(x,y,z)=>y<.18&&z<-.876?ink:y<.19&&z<-.48?0xefac34:null,
    panel:(u,v)=>u>.72-.082*v?0x542323:null,
  };
  add('crimson-woodpecker',64,'Crimson-mantled Woodpecker','Carpintero dorsicarmesí','Colaptes rivolii',25.5,'woodpecker',
    'A crimson back contrasts with pale cheeks and a dark-marked golden belly. Check trunks and branches near the forest edge for a bird probing for larvae.',
    crimson,{ female:{ ...crimson, cap:ink, face:mask(ink,0xe2be6c,ink) } });
  const barredFace=crown=>(x,y,z)=>{
    // Dusky ear coverts run back to a point between two pale lines, and
    // fade into the throat below and the olive side of the neck behind.
    const edge=within(.53-.30*Math.max(0,-.52-z)-y,.70-1.9*(Math.max(-.34,y)-.02)**2-z,.012);
    // The crown colour ends on the hind neck, above the olive mantle.
    const nape=mix(olive,crown,clamp01(.5+(y+.30)*5));
    const brow=stripe(y,z,.375+.10*z,.078,-.62,.60),jaw=stripe(y,z,-.165+.12*z,.082,-.93,.63);
    const cheek=mix(0x565039,0x9b9980,clamp01(.5+(-.30+.10*z-y)*7));
    cheek.lerp(new Color(0xe6dec2),clamp01(.42+Math.max(brow,jaw)*13));
    return nape.lerp(cheek,clamp01(.5+edge*9));
  };
  const barred = {
    back:olive, belly:ivory, cap:red, throat:0xb4b1a0, wing:0x866833, tail:0x372c26, bill:slate,
    face:barredFace(red),
    pattern:'heavyBars',spots:0x1b1d1e,markEnd:.94,
    body:(x,y,z)=>y<.09&&z<-.53?0xd8d5c3:null,
    panel:(u,v)=>Math.cos(u*20+v*2)>.35?0x55502a:null,
  };
  add('bar-bellied-woodpecker',65,'Bar-bellied Woodpecker','Carpintero ventribarrado','Veniliornis nigriceps',17,'woodpecker',
    'Dark bars cross the pale belly of this small olive woodpecker. It searches branches for insects, sometimes in Polylepis woodland.',
    barred,{ female:{ ...barred,cap:coal,face:barredFace(coal) },bill:.101 });
  const powerfulFace=crown=>(x,y,z)=>{
    // The white line drops behind the cheek to meet the stripe on the
    // neck. Black closes round it and the crest colour comes to a point.
    const cap=within(y-.40+.20*z,z+.80,.02);
    const fall=.55*Math.max(0,z-.06)**1.5;
    const line=within(-.052-.10*z-fall-y,y+.44+.62*fall);
    const d=within(line,z+.96,.012);
    const face=mix(ink,0xf8f1de,clamp01(.56+d*5.2));
    return face.lerp(new Color(crown),clamp01(.5+cap*9));
  };
  const powerful = {
    back:0x25252a, belly:0xb96037, throat:ink, cap:red, wing:0x302b2a, tail:ink, iris:0xe5d9ad, bill:silver, crest:red,
    face:powerfulFace(red),
    pattern:'heavyBars',spots:0x121317,markEnd:.98,
    body:(x,y,z)=>y<.09&&z<-.405?ink:null,
    tuckedColor:(u,v,row,s)=>new Color(row===0&&s===1&&v<.84?0x5d594e:row<2?0x211f23:0x302b2a),
    panel:(u,v)=>u>.965?0xb7b4ae:null,
  };
  add('powerful-woodpecker',66,'Powerful Woodpecker','Carpintero poderoso','Campephilus pollens',34,'woodpecker',
    'A white stripe runs down the neck from a pointed crest, red in the male and black in the female. ETAPA places it on large trees in western forests.',
    powerful,{female:{ ...powerful,crest:ink,cap:ink,face:powerfulFace(ink) },bill:.146,depth:.028,fanWidth:.76});

  // Thrushes · checklist 55
  add('nightingale-thrush',105,'Slaty-backed Nightingale-Thrush','Zorzal sombrío','Catharus fuscater',18,'thrush',
    'A red-orange bill and pale eye stand out against a dark face. The bird hops close to the ground in dense western forest.',
    { back:0x556268, belly:0xd3d3cb, cap:0x35444a, throat:0x989fa0, wing:0x404f58, tail:0x263849, bill:0xe85e32, iris:ivory,legs:0xb67e4b,
      face:(x,y,z)=>x>.5&&z<0&&y>-.1&&y<.48?ink:null }, {brain:'ground', tail:.311, social:[1,1]});
  add('great-thrush',106,'Great Thrush','Mirlo grande','Turdus fuscater',31.5,'thrush',
    'Watch this large dark thrush hop across short grass and pause. Its orange bill and legs contrast with the sooty plumage.',
    { back:0x4f4642, belly:0x6e625b, throat:0x524746, cap:0x39312f, wing:0x392f2c, tail:0x312a29, bill:0xf79523, legs:0xe8903b, ring:0xe89c37 },
    {brain:'ground',zone:'grass',legs:.19});
  add('glossy-black-thrush',107,'Glossy-black Thrush','Mirlo negribrilloso','Turdus serranus',25,'thrush',
    'The male has a blue-black sheen and a bright yellow-orange bill. The brown female also spends much of her time among dense branches.',
    { back:0x15202c, belly:0x182731, cap:black, wing:0x111924, tail:ink, bill:gold, legs:0xd16d35,ring:gold },
    {female:{back:0x754d38,belly:0x986845,cap:0x6a4939,wing:0x603c2b,tail:0x4f3427,legs:0xbc6439,ring:0xb59668},tail:.339});

  // Warblers and conebills · checklist 55
  const outerWhite = (u,v)=>v>.43&&u>.19?white:ink;
  add('slate-throated-whitestart',114,'Slate-throated Whitestart','Candelita goliplomiza','Myioborus miniatus',13.5,'warbler',
    'A gray throat separates the face from the yellow belly. As the bird works through low foliage it fans a tail edged in white.',
    {back:slate, belly:yellow, throat:0x404c5e, wing:0x35404f, fan:outerWhite, face:(x,y,z)=>y>.72&&z<.2?chestnut:null}, {social:flock});
  add('spectacled-whitestart',115,'Spectacled Whitestart','Candelita de anteojos','Myioborus melanocephalus',13,'warbler',
    'A yellow ring around each eye extends toward the bill. Look for flashes of white in the tail as a small group passes through the foliage.',
    {back:0x253744, belly:yellow, throat:yellow, cap:ink, ring:yellow, wing:0x233343, fan:outerWhite,
      face:(x,y,z)=>y>.68&&z<.23?chestnut:z<-.46&&y>.03&&y<.38?yellow:null}, {social:flock,fanWidth:1.52});
  add('black-crested-warbler',116,'Black-crested Warbler','Reinita crestinegra','Myiothlypis nigrocristata',13.5,'warbler',
    'A black cap and eye stripe frame a yellow brow. Check low tangled vegetation for a small party hunting insects.',
    {back:olive, belly:yellow, throat:0xddd653, cap:0xb6bf42, wing:0x818538,tail:olive,brow:yellow,face:(x,y,z)=>y>.51||y>.02&&y<.39?ink:null},
    {zone:'scrub',social:flock});
  add('russet-crowned-warbler',117,'Russet-crowned Warbler','Reinita coronirrojiza','Myiothlypis coronata',13.5,'warbler',
    'Dark stripes border a rusty crown above a gray face. Listen for its song at dawn and watch low in the forest.',
    {back:olive, belly:yellow, throat:0x9faeac, cap:silver, wing:olive,tail:olive,brow:0xd4d5c0,
      face:(x,y,z)=>y>.76?chestnut:y>.54||y>.05&&y<.31?ink:null}, {social:flock,tail:.33});
  add('cinereous-conebill',118,'Cinereous Conebill','Picocono cinéreo','Conirostrum cinereum',12.5,'conebill',
    'A pale eyebrow, slender bill and light wing marks help identify this gray bird. It follows small groups through shrubs in search of insects.',
    {back:0x737c85,belly:0xe9c899,throat:0xcdb995,brow:white,wing:ink,tail:slate,
      panel:(u,v)=>Math.abs(u-.42+v*.16)<.08&&v>.49?white:null}, {zone:'scrub',social:flock});
  add('blue-backed-conebill',119,'Blue-backed Conebill','Picocono dorsiazul','Conirostrum sitticolor',13,'conebill',
    'A black hood meets a blue back and rusty belly. Scan the outer branches high in a tree for its slim pointed bill among the leaves.',
    {back:0x437bb9,belly:0xd36532,throat:ink,cap:ink,wing:0x5083bc,tail:0x3662a0,ring:slate}, {social:flock});
  add('giant-conebill',120,'Giant Conebill','Picocono gigante','Conirostrum binghami',15,'conebill',
    'A long pointed bill and white cheeks contrast with a chestnut breast. This specialist probes beneath loose layers of Polylepis bark for insects.',
    {back:0x727d8d,belly:0xb04e28,cap:0x687481,throat:chestnut,wing:0x536271,tail:slate,
      face:(x,y,z)=>y>.12&&y<.49&&z<.43?0x6d3426:y<.13&&z<.45&&x>.41?white:null},
    {zone:'polylepis',bill:.136,legs:.229,stance:.385,tail:.29});
  // Pivot to the bill tip when prying bark. A conebill keeps its ordinary
  // three forward toes and one rear toe, even while climbing a trunk.
  birds['giant-conebill'].gripReach=.036;

  // Tanager relatives, grosbeak, cacique and siskin · checklist 55–56
  add('streaked-dacnis',121,'Streaked Dacnis','Xenodacnis listado','Xenodacnis petersi',14,'tanager',
    'Males are deep blue. Females have warm underparts and blue cheeks. Watch for an upward stretch beneath a broad leaf. ETAPA calls this bird Tit-like Dacnis.',
    {back:0x294b9c,belly:0x2f48a6,cap:0x3854a2,wing:0x2d4581,tail:0x263b71,bill:ink,
      body:(x,y,z)=>y<-.32&&Math.cos(26*x+z)>.5?0x4658ac:null},
    {zone:'polylepis',social:flock,bill:.064,tail:.30,female:{
      back:0x66574b,belly:0xc27d36,throat:0xe4a354,cap:0x845740,wing:0x3e5579,tail:0x355485,
      face:(x,y,z)=>x>.53&&y<.35&&z<.13?0x5586ae:null,
    }});
  add('masked-flowerpiercer',122,'Warbling Masked Flowerpiercer','Pinchaflor enmascarado cantor','Diglossa cyanea',14.5,'flower',
    'A red eye sits inside the black mask of this bright blue bird. Look for the hooked bill around flowers and small fruit in forest clearings.',
    {back:0x2c6cba,belly:0x397ad1,wing:0x2e5690,tail:0x20457f,iris:red,
      face:(x,y,z)=>z<.21&&y<.48&&y>-.22?black:null}, {social:flock});
  add('black-flowerpiercer',123,'Black Flowerpiercer','Pinchaflor negro','Diglossa humeralis',13,'flower',
    'The upper bill ends in a small hook. This dark bird can take nectar through a hole in the side of a flower. Look in dense scrub near Llaviucu.',
    {back:0x1f242b,belly:0x25262a,cap:0x19191f,wing:0x172328,tail:ink,iris:0x733526,bill:black},
    {zone:'scrub',social:flock,bill:.12});
  const flank=(x,y,z)=>x>.56 && z>-.21 && z<.62 && y<.2;
  add('white-sided-flowerpiercer',124,'White-sided Flowerpiercer','Pinchaflor flanquiblanco','Diglossa albilatera',12,'flower',
    'Look below the folded wing for a patch of white. The male is black and the female brown. Pairs move rapidly between flowers on the western slopes.',
    {back:coal,belly:0x242428,cap:ink,wing:0x22222b,tail:ink,iris:0x80332a,
      body:(x,y,z)=>flank(x,y,z)?white:null},
    {female:{back:0x935e41,belly:0xeca768,cap:0x804832,wing:0x7b4931,tail:0x714432,
      body:(x,y,z)=>flank(x,y,z)?white:null}});
  // Keep the hand closed while the shoulder briefly lifts. Both plumages
  // expose pale sides during the movement, particularly clear against black.
  birds['white-sided-flowerpiercer'].reveal = (pose,time,reduced) => {
    const phase=time%3.87;
    if(phase<.41)pose.fold=1-(reduced?.046:.18)*Math.sin(phase/.41*Math.PI)**2;
  };
  add('rufous-chested-tanager',125,'Rufous-chested Tanager','Tangara pechicanela','Thlypopsis ornata',12.5,'tanager',
    'An orange face and breast contrast with a muted olive-brown back. Look for birds emerging from dense scrub onto exposed twigs.',
    {back:0x837857,belly:0xf0b268,cap:0xdb7332,throat:0xe6742a,wing:0x928260,tail:0x776247,
      body:(x,y,z)=>z>.07&&y<-.48?ivory:null}, {zone:'scrub',bill:.066});
  add('blue-black-tanager',126,'Blue-and-black Tanager','Tangara azulinegra','Tangara vassorii',13,'tanager',
    'A small blue tanager with a black eye patch, dark wings and a short bill. Watch for it among mixed groups searching the canopy for fruit and insects.',
    {back:0x2f5b99, belly:0x638ecb,cap:0x4376bc,wing:0x101326,tail:ink,
      face:(x,y,z)=>y<.36&&y>-.12&&z<.12?black:null,panel:(u,v)=>v>.68?0x31598c:null}, {social:flock,tail:.29});
  add('scarlet-bellied-tanager',127,'Scarlet-bellied Mountain Tanager','Tangara montana ventriescarlata','Anisognathus igniventris',18.5,'tanager',
    'A scarlet belly and small red ear patch show against black plumage. Scan the upper branches of shrubs for a blue flash from the shoulder.',
    {back:ink,belly:0xea1827,throat:ink,cap:black,wing:coal,tail:ink,cheek:red,
      body:(x,y,z)=>z>.49&&y>.28?cobalt:y<-.22&&z>-.5?0xe51a27:ink, panel:(u,v)=>shoulder(u,v,.59,.32)?cobalt:null},
    {zone:'scrub',social:flock});
  add('lacrimose-tanager',128,'Lacrimose Mountain Tanager','Tangara montana lagrimosa','Anisognathus lacrymosus',18,'tanager',
    'A small yellow mark like a tear below the eye and a second spot behind it interrupt the dark blue face. Search the middle and upper forest canopy.',
    {back:0x344579,belly:gold,throat:gold,cap:0x202948,wing:0x324477,tail:0x25325d,tear:yellow,cheek:yellow,
      face:(x,y,z)=>x>.4?0x202948:null}, {social:flock});
  add('blue-winged-tanager',129,'Blue-winged Mountain Tanager','Tangara montana aliazul','Anisognathus somptuosus',18,'tanager',
    'A yellow crown above a black mask echoes the bright underparts. Look for blue wings among the outer leaves of western forest trees.',
    {back:ink,belly:yellow,cap:black,throat:yellow,wing:cobalt,tail:0x234f84,
      face:(x,y,z)=>y>.48?yellow:null, panel:(u,v)=>shoulder(u,v,.38,.36)?ink:null}, {social:flock});
  add('black-chested-tanager',130,'Black-chested Mountain Tanager','Tangara montana pechinegra','Cnemathraupis eximia',21,'tanager',
    'Find the blue crown above a black bib and a yellow belly. This large tanager feeds on small fruits high in montane forest.',
    {back:0x496b33,belly:yellow,cap:ink,throat:black,wing:0x5b813a,tail:ink,
      face:(x,y,z)=>y>.35?0x2869ae:null,panel:(u,v)=>shoulder(u,v,.31,.25)?cobalt:null}, {bill:.093,depth:.038});
  add('buff-banded-tanager',131,'Buff-banded Mountain Tanager','Tangara montana pechihabana','Dubusia taeniata',19.5,'tanager',
    'A fine blue eyebrow crosses a dark hood above a buff chest band. Watch for deliberate movements at mid-height along forest edges.',
    {back:0x25466d,belly:yellow,cap:ink,throat:ink,wing:0x245182,tail:0x172a45,brow:0x65acce,
      body:(x,y,z)=>y<.01&&z<-.22&&z>-.58?0xeaba80:null}, {tail:.36});
  add('superciliaried-hemispingus',132,'Superciliaried Hemispingus','Hemispingo cejón','Thlypopsis superciliaris',13.5,'tanager',
    'A strong pale eyebrow stands above a dark eye stripe. This small olive and yellow bird often travels with other species through leafy branches.',
    {back:olive,belly:0xf0d36e,cap:0x6f6539,wing:0x79813c,tail:olive,brow:ivory,
      face:(x,y,z)=>y>.02&&y<.42?0x4b4029:null}, {social:flock,bill:.066});
  add('black-headed-hemispingus',133,'Black-headed Hemispingus','Hemispingo cabecinegro','Pseudospingus verticalis',14,'tanager',
    'A pale crown stripe runs along the top of a black head. Look for a gray back and pale belly where montane shrubs meet the páramo.',
    {back:0x696868,belly:0xe0e2e4,cap:black,throat:black,wing:0x55555e,tail:0x414146,
      face:(x,y,z)=>x<.38&&y>.51?ivory:null}, {zone:'scrub',social:flock,bill:.066});
  add('plushcap',134,'Plushcap','Gorradiadema','Catamblyrhynchus diadema',14,'tanager',
    'A golden forehead framed in black and a rich chestnut breast stand out against gray wings. Check forest edges with dense Andean bamboo.',
    {back:0x666f7b,belly:chestnut,cap:black,throat:chestnut,wing:0x687687,tail:0x46515d,
      // The stiff golden forecrown rounds off behind the eye.
      face:(x,y,z)=>y>.35+.05*z&&z<.16-.34*x*x?yellow:y<.42&&z<.36-.38*Math.max(0,y+.1)?chestnut:null}, {bill:.047,depth:.039});
  add('golden-grosbeak',135,'Golden Grosbeak','Picogrueso dorado','Pheucticus chrysogaster',21,'finch',
    'A deep triangular bill breaks open seeds. Males have a yellow body and black wings with white spots. Females show more brown and streaking.',
    {back:yellow,belly:yellow,cap:yellow,wing:ink,tail:ink, bill:ink,
      panel:(u,v)=>u>.24&&u<.76&&v>.22&&Math.cos(21*u+v*2.6)+.4*Math.cos(18*v)>.54?white:null},
    {zone:'scrub',bill:.102,depth:.058, female:{
      back:0x9b5830,belly:0xe9bc54,cap:0xc29142,wing:0x965833,tail:0x75412a,brow:yellow,
      body:(x,y,z)=>z<-.05&&y<.12&&Math.sin(x*22+z*3)>.45?0x825335:null,panel:(u,v)=>Math.abs(u-.44+v*.17)<.08?ivory:null,
    }});
  add('yellow-billed-cacique',144,'Yellow-billed Cacique','Cacique piquiamarillo','Amblycercus holosericeus',23,'thrush',
    'The pale eye and long, ivory-yellow bill are conspicuous on an otherwise black bird. Look inside dense foliage at mid-height.',
    {back:ink,belly:0x252428,cap:black,wing:ink,tail:ink,bill:0xe3df8f,iris:0xe7d987,legs:slate},
    {bill:.131,depth:.036,tail:.335,legs:.177});
  add('hooded-siskin',145,'Hooded Siskin','Jilguero encapuchado','Spinus magellanicus',10.5,'finch',
    'The male has a black hood and the female an olive head. Watch for yellow flashes in the wings of a busy flock feeding on seeds.',
    {back:0x9a993b,belly:yellow,cap:black,throat:black,wing:black,tail:black,panel:siskinPatch},
    {zone:'grass',brain:'ground',social:[2,5],curve:-.15, female:{
      back:olive,belly:0xe8d85a,cap:0xa09d47,wing:coal,tail:coal,panel:siskinPatch,
    }});
  return birds;
}
