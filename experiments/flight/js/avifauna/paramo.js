// Original field models. Guide numbers map to ETAPA-BIRD-PLAN.csv.
// The shape dimensions are illustrative fractions of tip-to-tail length.
// Short tails and deep bodies distinguish the terrestrial antpittas from
// long-tailed scrub birds even when the player can't yet see their colors.
import { Color, CylinderGeometry, BufferGeometry, Float32BufferAttribute } from '../../vendor/three.module.js';

const shapes = {
  walker:    { tail: .302, width: .148, depth: .152, head: .109, bill: .103, base: .018, legs: .23, span: .74, pose: .17 },
  spinetail: { tail: .423, width: .120, depth: .124, head: .103, bill: .082, base: .014, legs: .17, span: .54, pose: .22, tip: .071, curve: .42, lift: .44 },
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
function plumage(p) {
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
  function wing(u, v) {
    if (p.bars && (Math.abs(u - .29) < .055 || Math.abs(u - .52) < .06) && v > .14) return p.bars;
    if (p.panel && u > .32 && u < .7 && v > .16 && v < .86) return p.panel;
    return v > .79 || u > .81 ? p.flight ?? p.wing : p.wing;
  }
  function tail(u, v) {
    if (p.tailBand && u > .54 && u < .95 && Math.abs(v - .5) > .1) return p.tailBand;
    if (p.barring && (u === .25 || u === .75)) return p.barring;
    if (p.outer && Math.abs(v - .5) > .24) return p.outer;
    return p.tail ?? p.wing;
  }
  return {
    bodyColor: (x,y,z) => paint(coat(x,y,z)),
    headColor: (x,y,z) => paint(face(x,y,z)),
    wingColor: (u,v) => paint(wing(u,v)),
    tailColor: (u,v) => paint(tail(u,v)),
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

// Reorient spherical rings along the beak-to-tail axis. Keep the widest
// point well forward of the hips, with a full throat and a tapered rump.
function contour(g, taper, tilt) {
  const a = g.attributes.position;
  for (let i=0; i<a.count; i++) {
    const z = a.getY(i);
    const k = 1 - taper * z - .08 * z * z;
    a.setXYZ(i, a.getX(i) * k, -a.getZ(i) * k - tilt * z, z);
  }
  g.computeVertexNormals();
  return g;
}

// Individual feather marks conform to the taper of the breast. Preserve
// shapes that disappear between vertices on a plain low-resolution sphere.
function breastMarks(p) {
  const position = [], index = [];
  const bars = p.pattern === 'bars', spots = p.pattern === 'spots';
  const pitch = bars ? .221 : spots ? .245 : .37;
  const limit = Math.asin(p.markEnd ?? (bars ? .18 : .28));
  for (let row=0;-1.22+pitch*row<limit;row++) {
    const start = -1.22 + pitch*row;
    for (let feather=-4;feather<=4;feather++) {
      const center = (feather + (row%2)*(bars || spots ? .5 : .22))*.29;
      if (Math.abs(center)>1.25) continue;
      const k = position.length / 3;
      for (let i=0;i<=4;i++) {
        const t = i*.5 - 1;
        const width = spots ? .088*Math.sqrt(1-t*t) : .042*(1-t*t);
        for (const side of [-1,1]) {
          const angle = center + (bars ? t*.124 : side*width + .019*t);
          const a = start + (bars ? (.055 + side*.034)*(1-t*t) : pitch*.43*t);
          const z = Math.sin(a);
          const radius = Math.cos(a)*(1 - .20*z - .08*z*z);
          position.push(Math.sin(angle)*radius,-Math.cos(angle)*radius-.094*z,z);
        }
        const j = k+2*i;
        if (i>1) index.push(j-2,j,j-1);
        if (i>0 && i<4) index.push(j-1,j,j+1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(position,3));
  g.setAttribute('normal',new Float32BufferAttribute(position,3));
  g.setIndex(index);
  return g;
}

function legs({ legParts, sp, at, sphere, solid }) {
  const h = sp.legHeight, r = sp.legWidth;
  const color = solid(sp.legColor);
  // Keep the same hip pivot and toe plane. The upper segment angles back
  // toward the visible ankle, the tarsus slopes forward again to the toes.
  const bend = h * .19;
  const upper = Math.hypot(h * .38,bend), lower = Math.hypot(h * .62,bend);
  legParts.shift().geometry.dispose();
  legParts.push({
    geometry:new CylinderGeometry(r*1.15,r*.9,upper,6),
    matrix:at(0,-h*.19,bend*.5,1,1,1,-Math.atan2(bend,h*.38)),paint:color,
  },{
    geometry:new CylinderGeometry(r*.82,r*.65,lower,6),
    matrix:at(0,-h*.69,bend*.5,1,1,1,Math.atan2(bend,h*.62)),paint:color,
  },{
    geometry:sphere(6,4),matrix:at(0,-h*.38,bend,r*1.16),paint:color,
  });
}

function billShape({sp, headParts, beakGeometry, at}) {
  const {r, up, forward} = sp.head;
  const {length, r:base, color, curve} = sp.beak;
  const bill = headParts.find(part => part.geometry === beakGeometry);
  // One continuous taper, with the tip bending down more steeply on
  // the Stout-billed Cinclodes and Black-billed Shrike-Tyrant.
  beakGeometry.dispose();
  const g = new CylinderGeometry(.028,1,1,8,6).rotateX(-Math.PI/2).translate(0,0,-.5);
  const a = g.attributes.position;
  const drop = t => t * length * (sp.stance*.42 + .054) + curve * t**4;
  for (let i=0;i<a.count;i++) {
    const t = -a.getZ(i);
    a.setXYZ(i,a.getX(i)*base,a.getY(i)*base*(1.1 + 1.18*t) - drop(t),-length*t);
  }
  g.computeVertexNormals();
  bill.geometry = g;
  bill.matrix = at(0,up-.12*r,-forward-r*.95);
  const lower = paint(color).clone().lerp(paint(cream),.13);
  bill.paint = (x,y,z) => y + drop(-z/length) < -base*.09 ? lower : paint(color);
}

function details(p) {
  return ctx => {
    const { headParts, bodyParts, foldedParts, sphere, at, solid, sp } = ctx;
    const { r, up, forward } = sp.head;
    const [bw,bh,bl] = sp.body;
    const add = (parts, geometry, matrix, paint) => parts.push({geometry,matrix,paint});
    legs(ctx);
    billShape(ctx);
    for (const part of bodyParts) part.geometry.dispose();
    bodyParts.length = 0;
    add(bodyParts,contour(sphere(24,16),.20,.094),at(0,0,0,bw,bh,bl*1.105),sp.bodyColor);
    if (p.pattern)
      add(bodyParts,breastMarks(p),at(0,0,0,bw*1.013,bh*1.013,bl*1.12),solid(p.marks));

    const [neck, skull] = headParts;
    skull.geometry.dispose();
    skull.geometry = sphere(22,15);
    neck.matrix = at(0,up*.14,-forward*.17,r*.901,r*1.05,r*1.15,.12);
    neck.paint = (x,y,z) => sp.headColor(x,y*.55-.5,z*.73+.27);

    for (const side of [-1,1]) {
      if (p.brow) add(headParts,browPatch(side),at(0,up,-forward,.927*r,1.009*r,1.128*r),
        (x,y,z) => paint(p.lores && z < -.35 ? p.lores : p.brow));
      add(headParts, sphere(6,4), at(side*.90*r,up+.22*r,-forward-.53*r,.106*r,.145*r,.145*r), solid(0x100f10));
      add(headParts, sphere(5,3), at(side*.99*r,up+.282*r,-forward-.58*r,.043*r), solid(bone));

      // Scapulars and coverts beneath each articulated wing. The two
      // feather bars stay visible when the bird folds its flight feathers.
      const g = contour(sphere(12,20),.35,.12);
      const short = sp.tail.length < sp.length*.15;
      const lighter = paint(p.wing).clone().lerp(paint(cream),.055);
      add(foldedParts,g,at(side*bw*.766,bh*.12,bl*.24,bw*.293,bh*.63,bl*.84,.056,-side*.22), (x,y,z) => {
        if (p.bars && (Math.abs(z+.32)<.061 || Math.abs(z-.16)<.065) && y < .72) return paint(p.bars);
        if (p.panel && z > -.10 && z < .52 && y > -.68 && y < .56) return paint(p.panel);
        if (p.barring && Math.cos(z*16) > .23) return paint(p.barring);
        if (z > .1 && y < -.17) return paint(p.flight ?? p.wing);
        const margin = Math.cos(15*y + 4*z);
        return margin > .54 ? lighter : paint(p.wing);
      });
      // Tapered flight feathers overlap beneath the coverts. Keep them
      // short on antpittas so the tail remains visible from the trail.
      for (let i=0;i<4;i++) {
        const end = (short ? .99 : 1.48) - .105*i;
        const highlight = paint(p.flight ?? p.wing).clone().lerp(paint(cream),.075);
        add(foldedParts,contour(sphere(7,5),.37,.02),
          at(side*bw*(.80+.031*i), bh*(.14-.117*i),bl*end*.5,
            bw*.117,bh*.145,bl*.51*end, .046, -side*.27),
          (x,y) => y > .63 ? highlight : paint(p.flight ?? p.wing));
      }
      if (p.tuft) {
        add(headParts,sphere(6,5),at(side*.20*r,up+1.23*r,-forward+.12*r,.09*r,.63*r,.13*r,.39,0,-side*.13),solid(p.tuft));
      }
    }
    if (p.crest) {
      add(headParts,sphere(8,5),at(0,up+.79*r,-forward+.67*r,.42*r,.22*r,.88*r,.27),solid(p.crest));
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
  return {
    guide, name, local, latin, notes, zone, brain: ground ? 'ground' : 'percher',
    groundOnly:shape === 'antpitta' || !!p.groundOnly,
    length:m, halfSpan:m*s.span, body:[m*s.width,m*s.depth,long],
    legHeight:m*s.legs, legWidth:m*(shape === 'antpitta' ? .018 : .014),
    head:{r:radius, up:radius*.43, forward, neck:radius*.70},
    beak,
    wing:{rootChord:long*1.15, tipChord:long*.76, sweep:long*.33, round:.91, inner:.44, camber:m*.029},
    tail:{length:m*s.tail/(1+curve*.5), root:m*.094, tip:m*(s.tip ?? .173), curve},
    eye:p.iris ?? 0x684328, legColor:p.leg ?? 0x534b47,
    ...plumage(p), detail:details(p), customCoverts:true,
    variants:female ? [{}, {
      ...plumage(female),detail:details(female),beak:{...beak,color:female.bill},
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
      build:{tail:.50,curve:.49,tip:.058,lift:.09},
      back:0x654335,crown:0x994623,brow:cream,face:0x694438,throat:bone,
      wing:0x493025,bars:0xad5931,belly:0xe3d4bc,tail:0x4f3027,pattern:'streaks',marks:0x423229,mantle:0xa99776,
    },'An exceptionally long, narrow tail trails behind a streaked breast and chestnut cap. Small groups inspect bark and leaves in high scrub and quinua woods.'),
    'azaras-spinetail':model(70,'Azara’s Spinetail','Colaespina de Azara','Synallaxis azarae',17,'spinetail','scrub',{
      build:{tail:.44,lift:.58},back:0x735b40,crown:0xa4462d,face:0x918f88,mask:0x4f4741,throat:0x353333,
      belly:0xc9c4bc,wing:0xaf4d2f,flight:0x482d24,tail:0x944228,outer:0xbc5f31,
    },'Rusty wings, a matching cap and a pointed tail stand out when this gray-faced bird slips between the lower branches of dense scrub.'),
    'white-browed-spinetail':model(71,'White-browed Spinetail','Colaespina cejiblanca','Hellmayrea gularis',13.5,'spinetail','forest',{
      build:{tail:.278,head:.128,width:.155,depth:.156,tip:.115},back:0x9d4f2d,crown:0x984225,brow:bone,mask:0x573120,
      face:0xaa5633,throat:bone,belly:0xd29c69,wing:0x8f351f,tail:0x9a4125,
    },'A bright white eyebrow crosses the rich chestnut head. Look low in tangled regrowth for a relatively short-tailed spinetail.'),
    'line-cheeked-spinetail':model(72,'Line-cheeked Spinetail','Colaespina cachetilineada','Cranioleuca antisiensis',14,'spinetail','scrub',{
      build:{tail:.36,head:.121,lift:.08},back:0x977251,crown:0xa03b21,brow:bone,mask:0x774b35,face:0xcdad89,throat:bone,
      belly:0xead9be,wing:0xa73e24,flight:0x742d20,tail:0x9d3820,
    },'A fine dark line crosses the pale cheek beneath a chestnut crown. It searches trunks and branches along woodland edges.'),
    'mouse-colored-thistletail':model(73,'Mouse-colored Thistletail','Colicardo murino','Asthenes griseomurina',19,'spinetail','polylepis',{
      build:{tail:.475,curve:.49,tip:.086,lift:.24},back:0x6b4e40,crown:0x704334,brow:0xb4a693,face:0x806052,
      throat:0xb9b7ac,belly:0xadaeaa,wing:0x6d3829,tail:0x884c31,outer:0xb36e48,
    },'A gray underside and long, ragged brown tail help pick it out low in quinua woodland. It searches mossy twigs for insects.'),
    'many-striped-canastero':model(74,'Many-striped Canastero','Canastero multilistado','Asthenes flammulata',16.5,'spinetail','scrub',{
      ground:true, build:{tail:.358,lift:.31,width:.145,depth:.15},back:0x694835,crown:0x914122,brow:cream,mask:0x503b25,
      face:0xb59772,throat:0xc57838,belly:0xecdabc,pattern:'streaks',marks:0x63422f,mantle:0xe4c79b,
      wing:0x844124,bars:0xd8a367,flight:0x523627,tail:0x863c25,outer:0xb76536,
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
      build:{tail:.29,bill:.072},back:0x8f8747,crown:0x312e29,brow:bone,mask:0x362c21,face:0xb6af6f,throat:bone,
      belly:0xf2dc87,wing:0x493c30,bars:bone,flight:0x665440,tail:0x64513b,
    },'A dark cap and pale eyebrow contrast with a yellowish belly and pale wing bars. Watch for restless movement among high forest branches.',{west:true}),
    'tawny-rumped-tyrannulet':model(84,'Tawny-rumped Tyrannulet','Tiranolete lomileonado','Tyranniscus uropygialis',11.5,'tyrant','forest',{
      build:{tail:.30,pose:.27},back:0x8f8b4a,crown:0x665f4a,brow:0xf2e7bb,mask:0x5b4c30,face:0xb8b16f,throat:cream,
      belly:0xeed481,rump:0xce8138,wing:0x524535,bars:0xf0d997,tail:0x7a693c,
    },'A tawny patch above the tail breaks up the olive back. Look for short flutters as it inspects foliage for insects.'),
    'white-crested-elaenia':model(85,'White-crested Elaenia','Elenia crestiblanca','Elaenia albiceps',14,'tyrant','scrub',{
      build:{pose:.44},back:0x85785f,crown:0x786652,face:0x8b775e,crest:bone,throat:bone,belly:0xe4decd,
      wing:0x4c4139,bars:bone,flight:0x71675c,tail:0x6d5743,
    },'A glimpse of white in the crest and two pale wing bars help identify this subdued flycatcher. It also eats small fruits.'),
    'white-throated-tyrannulet':model(86,'White-throated Tyrannulet','Tiranillo barbiblanco','Mecocerculus leucophrys',14,'tyrant','polylepis',{
      build:{tail:.366,pose:.33},back:0x856647,crown:0x6d4c36,brow:bone,mask:0x5d3725,face:0x92613d,cheek:bone,throat:bone,
      belly:0xe7d896,wing:0x503522,bars:0xcf9758,tail:0x6b4d34,
    },'A bright white throat sits above a pale yellow belly. Small groups pause on exposed branches before flying out after insects.',{social:[2,3]}),
    'white-banded-tyrannulet':model(87,'White-banded Tyrannulet','Tiranillo albibandeado','Mecocerculus stictopterus',11,'tyrant','forest',{
      build:{tail:.31},back:0x807256,crown:0x646867,brow:bone,mask:0x553e32,face:0x948472,throat:bone,
      belly:0xe8e6d4,wing:0x4e3c33,bars:0xfffcf1,tail:0x6b543b,
    },'Two white bars cut across the dark wings. Pairs often follow mixed flocks through the middle and upper branches of mountain forest.',{social:[2,2]}),
    'tufted-tit-tyrant':model(88,'Tufted Tit-Tyrant','Cachudito torito','Anairetes parulus',11,'tyrant','scrub',{
      build:{width:.16,depth:.166,tail:.35,pose:.43},back:0x85715a,crown:0x393835,tuft:ink,brow:bone,mask:ink,face:0x82725d,
      throat:bone,belly:0xe9dc92,breast:bone,pattern:'streaks',marks:0x4e4034,wing:0x594333,bars:bone,tail:0x574437,
    },'Twin black crest feathers rise above a striped face. Watch for a short flight from a shrub to catch a passing insect.'),
    'agile-tit-tyrant':model(89,'Agile Tit-Tyrant','Cachudito ágil','Uromyias agilis',13.5,'tyrant','forest',{
      build:{tail:.371,pose:.36},back:0x77703b,crown:0x37271f,brow:bone,mask:0x362622,face:0x735943,throat:bone,belly:0xf2e9ac,
      breast:bone,pattern:'streaks',marks:0x45382e,wing:0x433326,bars:0xf1e5c0,tail:0x5a432b,
    },'Bold breast streaks and a long tail suggest a larger bird than it is. Groups work through dense foliage at middle height.',{social:[2,4]}),
    'streak-necked-flycatcher':model(90,'Streak-necked Flycatcher','Mosquerito cuellilistado','Mionectes striaticollis',13.5,'tyrant','forest',{
      build:{pose:.48,tail:.314},back:0x696b37,crown:0x485d54,face:0x4b5f59,throat:0x9b9a63,breast:0xcac46a,
      belly:0xe6da69,pattern:'streaks',marks:0x455246,wing:0x484927,bars:0xa99b45,tail:0x615a33,
    },'Olive upperparts shade into a gray head and streaked yellowish breast. Look for an upright perch near fruit-laden branches.',{west:true}),
    'cinnamon-flycatcher':model(91,'Cinnamon Flycatcher','Mosquerito canelo','Pyrrhomyias cinnamomeus',13,'tyrant','forest',{
      build:{tail:.311,pose:.42},back:0x945732,crown:0x79452b,face:0xb26533,throat:0xdf9047,
      belly:0xde8948,breast:0xcb6b35,wing:0x4e3023,panel:0xab4a25,tail:0x713a22,
    },'A warm cinnamon breast contrasts with dark wings. Look for pairs making short hunting flights from exposed branches at a trail edge.',{social:[2,2]}),

    'brown-backed-chat-tyrant':model(93,'Brown-backed Chat-Tyrant','Pitajo dorsipardo','Ochthoeca fumicolor',14.5,'tyrant','scrub',{
      build:{tail:.347,pose:.45},back:0x835232,crown:0x714529,face:0x895739,brow:bone,mask:0x402920,throat:0xe1c299,
      breast:0xbd652f,belly:0xd88f4c,wing:0x79452c,bars:0xb96130,tail:0x67412d,outer:0xab7746,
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
      ground:true,build:{tail:.308,lift:1.05},back:0x935027,crown:0x643827,face:0x9a693d,brow:cream,mask:0x562d22,throat:bone,
      belly:0xeac389,wing:0x955026,barring:0x4e281f,tail:0x98532e,
    },'A cocked, barred tail and pale eyebrow appear briefly among tall grass stems. It hunts insects close to the ground.',{clearance:[.5,1.5],flee:[8,18]}),
    'mountain-wren':model(111,'Mountain Wren','Soterrey montañés','Troglodytes solstitialis',11,'wren','forest',{
      build:{tail:.28,lift:1.13},back:0x8d4c2e,crown:0x783f29,face:0xaa6841,brow:0xe0b78c,mask:0x4f2f1f,
      throat:0xefce96,belly:0xd09b56,wing:0x8e5029,barring:0x56281a,tail:0x8e4f2f,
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
      back:0x75808f,face:0x747e8b,belly:0xb4c0cd,wing:0x485766,tail:0x475464,vent:0xad4a25,bill:0xe3b9ae,
      mantle:0x586270,
      female:{back:0x846851,crown:0x775841,face:0xac8964,breast:0xaa8a68,belly:0xcab494,wing:0x665345,
        tail:0x574941,vent:0x8e5032,bill:0xa58771,pattern:'streaks',marks:0x826447,mantle:0x493829},
    },'The blue-gray male and streaked brown female both show chestnut under the tail. Small groups pick seeds from open grassland.',{social:[3,5]}),
    'paramo-seedeater':model(137,'Páramo Seedeater','Semillero paramero','Catamenia homochroa',13.5,'seed','scrub',{
      build:{tail:.313},back:0x393d44,face:0x232730,belly:0x525457,wing:0x202329,tail:0x24262b,vent:0x9c3e1c,bill:0xdbaba2,
      female:{back:0x635042,face:0x776e64,belly:0x927560,wing:0x524133,tail:0x48342a,vent:0x87462c,
        bill:0xd5ac9f,mantle:0x4b372d},
    },'Look for a pinkish bill on both the charcoal male and the brown female. Pairs and small flocks frequent humid scrub at the forest limit.',{social:[2,4]}),
    'band-tailed-seedeater':model(138,'Band-tailed Seedeater','Semillero colifajeado','Catamenia analis',12.5,'seed','scrub',{
      build:{tail:.322,tip:.194},back:0x656e7b,face:0x667180,belly:0xb0b9bd,wing:0x333944,tail:0x22262d,tailBand:bone,vent:0xa13e1d,bill:0xe5a538,
      female:{back:0x90724e,face:0xb59872,belly:0xd5bc99,wing:0x775939,tail:0x53392c,tailBand:0xe1d5bc,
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
