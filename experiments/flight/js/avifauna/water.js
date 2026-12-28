// ETAPA 2012 water, shore and stream birds. See docs/gameplay/birds/water.md
// for field references, seasonal limits and the Llaviucu altitude exception.
import { Color, CylinderGeometry, Float32BufferAttribute } from '../../vendor/three.module.js';

const paint = hex => new Color(hex);
const plain = hex => () => paint(hex);
const sides = [-1, 1];

// Curved rows of buff margins on otherwise dark contour feathers. The marks
// are baked in the rig's shared geometry, so a moving bird keeps its pattern.
function scallop(y, z, dark, light, spacing = 5) {
  const row = Math.floor(y * spacing);
  const phase = (z + 1) * spacing + .5 * row;
  return paint(Math.cos(phase * Math.PI * 2) + Math.sin(y * spacing * 5) > .48 ? light : dark);
}

// Replace the rig's overlapping breast/rump spheres with one continuous
// contour. Swimmers carry their broadest section a little farther aft.
function contour({ sp, headParts, bodyParts, legParts, beakGeometry, sphere, at, solid }) {
  const { up, forward, neck, r } = sp.head;
  const [w,h,l] = sp.body;
  const hull = sphere(24, 15);
  const p = hull.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const taper = 1 - z*(sp.swimmer ? .09 : .2);
    p.setXYZ(i, x*taper, y*taper + .15*z*z - .03*z, z*1.1);
  }
  hull.computeVertexNormals();
  for (const part of bodyParts) part.geometry.dispose();
  bodyParts.length = 0;
  bodyParts.push({ geometry:hull, matrix:at(0,0,0,w,h,l), paint:sp.bodyColor });
  // Rings from the crown through the throat to the base of the neck.
  // Both move with the same pivot, including the cheek and eye stripe.
  const throat = up - .62*r;
  const rings = [
    [up+r, -forward, .025*r, .025*r],
    [up+.95*r, -forward, .32*r, .4*r],
    [up+.79*r, -forward, .59*r, .73*r],
    [up+.56*r, -forward, .78*r, .93*r],
    [up+.38*r, -forward, .87*r, 1.01*r],
    [up+.22*r, -forward, .9*r, 1.08*r],
    [up+.1*r, -forward, .92*r, 1.1*r],
    [up, -forward, .92*r, 1.11*r],
    [up-.17*r, -forward, .91*r, 1.08*r],
    [up-.34*r, -forward+.06*r, .87*r, 1.05*r],
    [throat, -forward+.19*r, .81*r, .99*r],
    [throat*.55, -forward*.43, .83*neck, 1.04*neck],
    [0, .11*r, neck, 1.2*neck],
    [-.38*r, .44*r, 1.18*neck, 1.28*neck],
    [-.71*r, .78*r, .9*neck, .91*neck],
    [-.91*r, r, .18*neck, .21*neck],
  ];
  const head = new CylinderGeometry(1,1,1,20,rings.length-1);
  const v = head.attributes.position;
  for (let i=0; i<v.count; i++) {
    const [y,center,rx,rz] = rings[Math.round((.5-v.getY(i))*(rings.length-1))];
    v.setXYZ(i, rx*v.getX(i), y, center+rz*v.getZ(i));
  }
  head.computeVertexNormals();
  // Replace the default neck, head and eyes, retaining the beak object
  // so species-specific bill sculptors can reshape it below.
  for (const part of headParts.splice(0)) {
    if (part.geometry === beakGeometry) headParts.push(part);
    else part.geometry.dispose();
  }
  headParts.push({ geometry:head, matrix:at(0,0,0), paint:(x,y,z) => {
    if (sp.guide===3 && y < throat && y>0 && Math.cos(590*x)*Math.sin(390*y) > .41) return paint('#53331d');
    return sp.headColor(x/r, (y-up)/r, (z+forward)/r);
  }});
  if (!sp.swimmer) {
    // Narrow ankle below the feathered thigh. The foot and ankle travel
    // together during a high step or a hop.
    const { legHeight:d, legWidth:t } = sp;
    legParts.push({
      geometry:sphere(7,5), matrix:at(0,-.115*d,0,t*2.2,.26*d,t*2.45,-.15),
      paint:() => sp.bodyColor(.4,-.9,.05),
    },{
      geometry:sphere(6,4), matrix:at(0,-d*.41,0,1.18*t,1.54*t,1.29*t), paint:solid(sp.legColor),
    });
  }
}

function brow({ sp, headParts, at, sphere, solid }, color) {
  const { r, up, forward } = sp.head;
  for (const side of sides) headParts.push({
    geometry:sphere(9, 5),
    matrix:at(side*r*.72, up+r*.446, -forward-r*.06, r*.145, r*.083, r*.71, .13),
    paint:solid(color),
  });
}

function eyes({ sp, headParts, at, sphere, solid }) {
  const { r, up, forward } = sp.head;
  for (const side of sides) {
    headParts.push({
      geometry: sphere(9,6),
      matrix: at(side*r*.757, up+.22*r, -forward-.48*r, .117*r, .178*r, .184*r, 0, side*.33),
      paint: solid(sp.eye),
    }, {
      geometry: sphere(7, 5),
      matrix: at(side*r*.841, up+.22*r, -forward-.513*r, .044*r, .118*r, .118*r, 0, side*.33),
      paint: solid('#140e0b'),
    }, {
      geometry: sphere(5, 3),
      matrix: at(side*r*.86, up+.27*r, -forward-.553*r, .029*r),
      paint: solid('#fffae9'),
    });
  }
}

// Give the ducks a broad nail and a thin lower mandible, and the snipe
// a probe of nearly constant width. Coordinates are fractions of bill length.
function bill({ sp, headParts, beakGeometry, at }, sections, color) {
  const { r, up, forward } = sp.head;
  const { length } = sp.beak;
  const part = headParts.find(p => p.geometry === beakGeometry);
  const g = new CylinderGeometry(1, 1, length, 12, sections.length - 1).rotateX(Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const row = Math.round((.5 - pos.getZ(i) / length) * (sections.length - 1));
    const [u, width, height, drop] = sections[row];
    pos.setXYZ(i, pos.getX(i) * width, pos.getY(i) * height - drop, -u * length);
  }
  g.computeVertexNormals();
  beakGeometry.dispose();
  part.geometry = g;
  part.matrix = at(0, up - r * .11, -forward - r * .9);
  part.paint = (x,y,z) => color(-z/length, Math.abs(x), y);
}

function duckBill(ctx) {
  const { color, tip, r } = ctx.sp.beak;
  bill(ctx, [
    [-.13, .87*r, .94*r, 0], [.22, 1.09*r, .61*r, .19*r],
    [.62, 1.14*r, .42*r, .34*r], [.85, r, .32*r, .42*r],
    [.97, .64*r, .27*r, .51*r], [1, .24*r, .15*r, .6*r],
  ], (u, x, y) => {
    if (u > .9 || (ctx.sp.guide === 3 && x < .47*r && y > 0)) return paint(tip);
    return paint(color).multiplyScalar(y < -.46*r ? .58 : 1);
  });
  eyes(ctx);
}

// Rounded feather tracts on each side keep field marks visible in profile
// while the flight panels are folded back against the body.
function coverts({ sp, foldedParts, at, sphere }, color) {
  const [w, h, l] = sp.body;
  for (const side of sides) {
    const patch = sphere(20, 12);
    const p = patch.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      p.setXYZ(i, p.getX(i)*(1-z*.32), p.getY(i)*(1-z*.5)+z*z*.14, z);
    }
    patch.computeVertexNormals();
    foldedParts.push({
      geometry:patch,
      matrix: at(side*w*.77, h*.27, l*.34, w*.31, h*.54, l*.96, .1, -side*.14),
      paint: (x,y,z) => color(y,z),
    });
    // Overlapping secondary feathers, following the taper of each flank.
    for (let i=0; i<4; i++) {
      const f = i/3;
      foldedParts.push({
        geometry:sphere(7,4),
        matrix:at(side*w*(.993-.069*f*f), h*(.013+.42*f), l*(.56+.11*f),
          w*.067, h*.12, l*(.48+.027*f), .007+.11*f, -side*.19),
        paint:(x,y,z) => sp.wingColor(.3+.23*z,.42+.06*i).multiplyScalar(y<-.18 ? .68 : 1.14),
      });
    }
  }
}

// Spread the outer primaries into a fan. Keep the five wrist samples from
// the shared flight rig and subdivide only on the hand side of that hinge.
function primaries({ sp, left, right }) {
  const { inner, rootChord, tipChord, sweep } = sp.wing;
  const broad = sp.guide === 5 || sp.guide === 18;
  const span = (1-inner)*sp.halfSpan;
  for (const { inner:arm, outer } of [left,right]) {
    // Keep the shared edge flat so the outer panel rotates about its
    // actual edge. Restore the camber toward the middle of each panel.
    const armPosition=arm.attributes.position;
    for (let i=armPosition.count-5; i<armPosition.count; i++) armPosition.setY(i,0);
    arm.computeVertexNormals();
    arm.computeBoundingSphere();
    const wrist = outer.attributes.position;
    const side = Math.sign(wrist.getX(wrist.count-1));
    const positions=[], colors=[], indices=[];
    for (let i=0; i<=6; i++) for (let j=0; j<=24; j++) {
      const u=i/6, v=j/24;
      const a=Math.min(3,Math.floor(j/6)), blend=j/6-a;
      const y=wrist.getY(a)*(1-blend)+wrist.getY(a+1)*blend;
      const z=wrist.getZ(a)*(1-blend)+wrist.getZ(a+1)*blend;
      const vane=Math.sin(6*Math.PI*v)**2;
      const notch=(1-vane)**3*(broad ? .14 : .07);
      const arc=(v-.32)**2*(broad ? .86 : 1.22);
      const reach=u*(1-arc-u**3*notch);
      const end=sweep-rootChord*.33+tipChord*(v-.16)*(broad ? 1.27 : .87);
      positions.push(side*span*reach, y*Math.sin(Math.PI*u), z+(end-z)*u);
      sp.wingColor(inner+u*(1-inner),v).multiplyScalar(1-u*(1-vane)*.23).toArray(colors,colors.length);
      if (i && j) {
        const k=i*25+j;
        indices.push(k-26,k-1,k-25, k-25,k-1,k);
      }
    }
    outer.setAttribute('position',new Float32BufferAttribute(positions,3));
    outer.setAttribute('color',new Float32BufferAttribute(colors,3));
    outer.setIndex(indices);
    outer.deleteAttribute('normal');
    outer.computeVertexNormals();
    outer.computeBoundingSphere();
  }
}

function cootDetails(ctx) {
  const { sp, headParts, legParts, at, sphere, solid } = ctx;
  eyes(ctx);
  // A bare shield rises from the base of the bill to the forehead.
  headParts.push({
    geometry: sphere(10, 8),
    matrix: at(0, sp.head.up + .011, -sp.head.forward - .038, .012, .021, .008, .29),
    paint: solid(sp.shield),
  });
  // Each of the three forward toes has separate lobes rather than a web.
  for (const angle of [-.45, 0, .45]) for (const t of [.15, .29, .39]) {
    const d = t * sp.legHeight;
    legParts.push({
      geometry: sphere(6, 4),
      matrix: at(-d * Math.sin(angle), -sp.legHeight+.002, -d*Math.cos(angle), .005, .0017, .007, 0, angle),
      paint: solid('#89935b'),
    });
  }
  coverts(ctx, (y,z) => paint(z > .5 ? '#30353b' : y > .28 ? '#555b62' : '#40464e'));
}

function heronDetails(ctx) {
  const { sp, headParts, at, sphere, solid } = ctx;
  eyes(ctx);
  // A pair of thin nape plumes on this adult.
  for (const side of sides) headParts.push({
    geometry: sphere(6, 7),
    matrix: at(side*.009, sp.head.up + .014, .022, .0022, .0026, .067, .14, side*.07),
    paint: solid('#fffdf0'),
  });
  coverts(ctx, (y,z) => paint(z > .46 ? '#687587' : y > .35 ? '#abb7c5' : '#8995a6'));
  bill(ctx, [
    [-.13,.013,.017,0],[.18,.013,.014,.002],[.5,.01,.01,.006],[1,.001,.001,.014],
  ], (u,x,y) => paint(y > -.006 ? '#19232c' : '#545b5d'));
}

function snipeDetails(ctx) {
  eyes(ctx);
  brow(ctx, '#f5d18d');
  bill(ctx, [
    [-.08,.005,.005,0], [.21,.0036,.0034,.005], [.77,.0026,.0026,.018],
    [.96,.0028,.0031,.023], [1,.0019,.0018,.024],
  ], u => paint(u > .7 ? '#27221e' : '#715244'));
  coverts(ctx, (y,z) => Math.abs(y + z*.38 - .24) < .13
    ? paint('#e6bd77') : scallop(y,z,'#472722','#a55e36',6));
}

const cootBill = (color, shield) => ({ beak: { length:.032, r:.012, color }, shield });

export default function profiles(base) {
  const birds = {
    'yellow-billed-pintail': {
      ...base.teal, guide:3, zone:'water', brain:'water',
      name:'Yellow-billed Pintail', local:'Ánade piquiamarillo', latin:'Anas georgica',
      notes:'Look for a yellow bill with a dark tip, a slim neck and a pointed tail. This scarce visitor tips forward to reach aquatic plants and small invertebrates.',
      length:.52, halfSpan:.405, body:[.073,.067,.164], legHeight:.069, legWidth:.006,
      head:{ r:.038, up:.09, forward:.048, neck:.026 },
      beak:{ length:.052, r:.014, flat:true, color:'#f8bd2b', tip:'#27241d' },
      wing:{ rootChord:.126, tipChord:.064, sweep:.082, round:.31, inner:.43, camber:.012 },
      tail:{ length:.091, root:.066, tip:.018, curve:.34 },
      eye:'#57361e', legColor:'#69634e',
      headColor(x,y,z) { return paint(y > .34 ? '#765132' : y < -.28 ? '#c1935a' : '#a57344'); },
      bodyColor(x,y,z) { return y > .35 ? scallop(y,z,'#443321','#c8a16e') : scallop(y,z,'#d3ac7b','#785132',7); },
      wingColor(u,v) { return paint(u > .6 ? '#463c34' : v > .85 ? '#ead9b8' : v > .4 ? '#256054' : '#795c3d'); },
      tailColor(u,v) { return paint(Math.abs(v-.5) > .31 ? '#dac69f' : '#564333'); },
      detail(ctx) {
        duckBill(ctx);
        coverts(ctx, (y,z) => z > .45 && y < .14 ? paint('#2e5547') : scallop(y,z,'#594732','#dbc093'));
      },
      stance:.045, float:.27, tailPitch:.17, social:[2,4],
    },
    'andean-duck': {
      ...base.teal, guide:4, zone:'water', brain:'water', dives:true, dabbles:false,
      name:'Andean Duck', local:'Pato rojizo andino', latin:'Oxyura jamaicensis ferruginea',
      notes:'A stiff tail points up above the water. Look for a chestnut male with a blue bill or a brown female with a dark cheek stripe. Both dive beneath the lake surface.',
      length:.42, halfSpan:.29, body:[.077,.064,.137], legHeight:.057, legWidth:.006,
      head:{ r:.043, up:.047, forward:.042, neck:.039 },
      beak:{ length:.048, r:.017, flat:true, color:'#66bff5', tip:'#294363' },
      wing:{ rootChord:.116, tipChord:.066, sweep:.04, round:.5, inner:.43, camber:.01 },
      tail:{ length:.086, root:.037, tip:.055, curve:.18 },
      eye:'#4d2717', legColor:'#525355',
      headColor:plain('#161a23'),
      bodyColor(x,y,z) { return paint(y < -.71 ? '#c29b77' : z > .65 ? '#643428' : y > .4 ? '#823e2c' : '#bd5029'); },
      wingColor(u,v) { return paint(u > .48 || v > .68 ? '#3c3232' : '#863728'); },
      tailColor(u,v) { return paint(Math.cos(v * Math.PI * 6) > 0 ? '#3a3333' : '#201f25'); },
      variants:[{}, {
        female:true, beak:{ length:.048, r:.016, flat:true, color:'#625c59', tip:'#362e2c' },
        headColor(x,y,z) { return paint(y > .23 || Math.abs(y+.04-z*.1)<.12 ? '#4f392f' : '#c5a681'); },
        bodyColor(x,y,z) { return scallop(y,z,'#866850','#aa8968'); },
        wingColor(u,v) { return paint(u > .5 ? '#46342c' : '#6e533e'); },
      }],
      detail(ctx) {
        duckBill(ctx);
        const { female } = ctx.sp;
        if (female) brow(ctx, '#d8c39c');
        coverts(ctx, (y,z) => paint(z > .43 ? '#45383a' : female ? '#715544' : '#913a22'));
      },
      stance:0, float:.12, tailPitch:1.04, social:[1,3], flush:17, flee:[8,18],
    },
    'night-heron': {
      ...base.lapwing, guide:5, zone:'shore', brain:'ground', nocturnal:true, mob:false,
      name:'Black-crowned Night-Heron', local:'Garza nocturna coroninegra', latin:'Nycticorax nycticorax',
      notes:'Watch for a stocky silhouette at dusk. Adults have red eyes, a black cap and pale gray wings. This occasional visitor has been recorded at Llaviucu above the usual range in the guide.',
      length:.59, halfSpan:.54, body:[.092,.101,.16], legHeight:.142, legWidth:.008,
      head:{ r:.053, up:.076, forward:.068, neck:.048 },
      beak:{ length:.091, r:.016, color:'#292b2c', tip:'#121319' },
      wing:{ rootChord:.235, tipChord:.145, sweep:.045, round:.95, inner:.46, camber:.021 },
      tail:{ length:.108, root:.068, tip:.098, curve:.06 },
      eye:'#c82622', legColor:'#dab543',
      headColor(x,y,z) { return paint(y > .33-z*.19 ? '#16212a' : z < -.68 && y > -.1 ? '#9fa56e' : '#f2eee6'); },
      bodyColor(x,y,z) { return paint(y > .48 && z > -.56 ? '#182b35' : y > .16 && z > -.24 ? '#a8b1bd' : '#f0ece3'); },
      wingColor(u,v) { return paint(v > .69 || u > .75 ? '#788596' : '#a2afbc'); },
      tailColor:plain('#8992a0'), detail:heronDetails,
      stance:.38, flight:'flapglide', speed:10, wingbeat:3.4, clearance:[5,15],
      gait:'walk', stride:.117, walkSpeed:.23, flush:19, flee:[48,85], social:[1,1], habitat:'shore', visible:215,
    },
    'andean-coot': {
      ...base.grebe, guide:18, zone:'water', brain:'water',
      name:'Andean Coot', local:'Gallareta andina', latin:'Fulica ardesiaca',
      notes:'Look just above the bill for a bare patch called a shield. It can be red, yellow or white on birds sharing a lake. Lobes on the toes help this round-bodied swimmer dive.',
      length:.41, halfSpan:.335, body:[.081,.077,.146], legHeight:.088, legWidth:.007,
      head:{ r:.04, up:.066, forward:.039, neck:.034 },
      ...cootBill('#ffd35a','#c83223'),
      variants:[{}, cootBill('#faf4df','#e9ab2d'), cootBill('#f4eddf','#fff8e8')],
      wing:{ rootChord:.14, tipChord:.083, sweep:.04, round:.7, inner:.44, camber:.011 },
      tail:{ length:.05, root:.033, tip:.06, curve:.14 },
      eye:'#b32221', legColor:'#868d4a',
      headColor(x,y,z) { return paint(y > .24 ? '#252833' : '#191b24'); },
      bodyColor(x,y,z) { return paint(z < -.65 ? '#2c303b' : y > .5 ? '#383c42' : '#4a4e59'); },
      wingColor(u,v) { return paint(v > .92 && u < .55 ? '#c6c9cb' : u > .55 ? '#292b36' : '#404751'); },
      tailColor:plain('#262a31'), detail:cootDetails,
      stance:.055, float:.31, tailPitch:.35, flush:15, flee:[8,16], social:[1,3], visible:195,
    },
    'spotted-sandpiper': {
      ...base.cinclodes, guide:19, zone:'shore', brain:'ground', months:[12,1,2,3,4],
      name:'Spotted Sandpiper', local:'Andarríos coleador', latin:'Actitis macularius',
      notes:'Follow the bobbing tail along a muddy bank. During its December to April visits the breast can be plain white. A pale wedge rises in front of the folded wing.',
      length:.187, halfSpan:.185, body:[.026,.027,.052], legHeight:.047, legWidth:.0025,
      head:{ r:.0175, up:.024, forward:.016, neck:.013 }, beak:{ length:.025, r:.003, color:'#cb9c53', tip:'#302a28' },
      wing:{ rootChord:.068, tipChord:.039, sweep:.04, round:.24, inner:.39, camber:.006 },
      tail:{ length:.04, root:.023, tip:.035, curve:.04 },
      eye:'#392317', legColor:'#bea562',
      headColor(x,y,z) { return paint(y < -.24 || y > .25 && y < .54 && z < .72 ? '#fbf6e8' : Math.abs(y-.1)<.16 ? '#4f3825' : '#8d7355'); },
      bodyColor(x,y,z) { return paint(y > (z < -.36 && z > -.74 ? .51 : .04) ? '#80674e' : '#fff9ea'); },
      wingColor(u,v) { return paint(v > .62 && v < .83 && u < .77 ? '#f0eadb' : u > .68 ? '#51453d' : '#7b614d'); },
      tailColor(u,v) { return paint(Math.abs(v-.5) > .34 ? '#fff9ee' : '#655144'); },
      detail(ctx) {
        eyes(ctx);
        brow(ctx, '#fff9ee');
        coverts(ctx, (y,z) => paint(z > .49 ? '#51473c' : y < -.25 ? '#6c553f' : '#846749'));
      },
      stance:.06, flight:'flapglide', speed:9, wingbeat:8, clearance:[1,3],
      gait:'walk', stride:.05, walkSpeed:.54, flush:10, flee:[22,55], social:[1,1], visible:90,
    },
    'bairds-sandpiper': {
      ...base.cinclodes, guide:20, zone:'shore', brain:'ground', months:[9,10,11], tailFlick:false,
      name:'Baird’s Sandpiper', local:'Playero de Baird', latin:'Calidris bairdii',
      notes:'Black legs and long folded wings distinguish this small migrant. Search exposed shorelines from September to November. The guide also mentions a possible March passage.',
      length:.175, halfSpan:.192, body:[.024,.025,.047], legHeight:.041, legWidth:.0024,
      head:{ r:.017, up:.022, forward:.014, neck:.013 }, beak:{ length:.022, r:.0026, color:'#262526' },
      wing:{ rootChord:.056, tipChord:.031, sweep:.041, round:.22, inner:.38, camber:.005 },
      tail:{ length:.025, root:.019, tip:.029, curve:.11 },
      eye:'#382218', legColor:'#282628',
      headColor(x,y,z) { return paint(y < -.28 || y > .19 && y < .47 ? '#f8e6c6' : y > .45 ? '#946e50' : '#c59d73'); },
      bodyColor(x,y,z) { return y < -.15 || (z > -.25 && y < .1) ? paint('#fff7e8') : scallop(y,z,'#b68f69','#796250'); },
      wingColor(u,v) { return u > .54 ? paint('#302a27') : scallop(u,v,'#6c5342','#d5b18c'); },
      tailColor:plain('#493d35'),
      detail(ctx) {
        eyes(ctx);
        brow(ctx, '#fff7e8');
        coverts(ctx, (y,z) => scallop(y,z,'#785a47','#deba89'));
        // Project the long folded primaries beyond the short tail.
        for (const side of sides) ctx.foldedParts.push({
          geometry:ctx.sphere(8,5), matrix:ctx.at(side*.013,.003,.058,.004,.0035,.029,.11,-side*.33),
          paint:ctx.solid('#39302c'),
        });
      },
      stance:.075, speed:10, wingbeat:10, clearance:[1,5],
      gait:'run', stride:.043, walkSpeed:.64, flush:12, flee:[30,58], social:[1,4], visible:85,
    },
    'andean-snipe': {
      ...base.cinclodes, guide:21, zone:'grass', brain:'ground', habitat:'ground', tailFlick:false,
      name:'Jameson’s Snipe', local:'Becasina de Jameson', latin:'Gallinago jamesoni',
      notes:'Watch the tussocks for a long straight bill and buff stripes down the back. The bird often stays crouched among the grass until a close approach sends it into flight.',
      length:.29, halfSpan:.221, body:[.045,.05,.077], legHeight:.056, legWidth:.0036,
      head:{ r:.028, up:.031, forward:.019, neck:.023 },
      beak:{ length:.07, r:.005, color:'#625546', tip:'#312928' },
      wing:{ rootChord:.107, tipChord:.069, sweep:.033, round:.64, inner:.43, camber:.009 },
      tail:{ length:.041, root:.032, tip:.041, curve:.19 },
      eye:'#553524', legColor:'#706954',
      headColor(x,y,z) { return paint(Math.abs(x)<.2 && y>.48 || y>.21 && y<.46 ? '#ebc382' : y<-.24 ? '#c5985d' : '#4d3025'); },
      bodyColor(x,y,z) {
        if (y > .35 && Math.abs(Math.abs(x)-.45) < .12) return paint('#f3d59a');
        if (y < -.26) return paint(Math.cos(z*37) > .43 ? '#7d583b' : '#ddc294');
        return scallop(y,z,'#422a23','#975333');
      },
      wingColor(u,v) { return u > .67 ? paint('#513932') : scallop(u,v,'#502d1d','#ba713c'); },
      tailColor(u,v) { return paint(u > .76 ? '#bc7041' : '#473129'); },
      detail:snipeDetails,
      stance:.13, speed:12, clearance:[4,10], wingbeat:8,
      gait:'walk', stride:.049, walkSpeed:.24, flush:5, flee:[45,95], social:[1,1], visible:100,
    },
    'black-phoebe': {
      ...base.finch, variants:undefined, guide:92, zone:'stream', brain:'percher', habitat:'shore', tailFlick:true,
      name:'Black Phoebe', local:'Febe guardarríos', latin:'Sayornis nigricans',
      notes:'A charcoal head and breast give way to a white belly. Watch for quick fly-catching sorties from rocks above running water and white flashes on the wings.',
      length:.175, halfSpan:.132, body:[.027,.029,.046], legHeight:.033, legWidth:.0028,
      head:{ r:.021, up:.017, forward:.015, neck:.016 },
      beak:{ length:.015, r:.0034, color:'#15161b' },
      wing:{ rootChord:.059, tipChord:.04, sweep:.02, round:.65, inner:.39, camber:.005 },
      tail:{ length:.047, root:.018, tip:.035, curve:-.06 },
      eye:'#654233', legColor:'#2c2a2a',
      headColor(x,y,z) { return paint(y > .4 ? '#28262a' : '#3b3535'); },
      bodyColor(x,y,z) { return paint(y < -.03 && z > -.45 ? '#f8f4e9' : '#373536'); },
      wingColor(u,v) { return paint(u < .56 && v > .67 ? '#f4eee5' : u > .62 ? '#242329' : '#454044'); },
      tailColor(u,v) { return paint(u > .87 && Math.abs(v-.5) > .32 ? '#ddd6ca' : '#29272d'); },
      detail(ctx) {
        eyes(ctx);
        coverts(ctx, (y,z) => paint(y < -.18 && y > -.46 && z < .51 ? '#f4eee5' : z > .48 ? '#242329' : '#3a3539'));
        const { sp, headParts, at, sphere, solid } = ctx;
        headParts.push({ geometry:sphere(7,5), matrix:at(0,sp.head.up+.016,-.005,.009,.006,.015,.37), paint:solid('#2c292c') });
      },
      stance:.43, speed:8, wingbeat:12, flight:'flap', clearance:[1,4],
      gait:'hop', stride:.1, walkSpeed:.38, social:[1,1], flush:10, flee:[16,42], visible:82,
    },
    'white-capped-dipper': {
      ...base.cinclodes, guide:108, zone:'stream', brain:'ground', tailFlick:false,
      name:'White-capped Dipper', local:'Mirlo de agua gorriblanco', latin:'Cinclus leucocephalus',
      notes:'A white crown, upper back and breast stand out against the dark wings. Look for this short-tailed bird on stream rocks, where it searches for aquatic insects.',
      length:.155, halfSpan:.121, body:[.031,.032,.049], legHeight:.034, legWidth:.003,
      head:{ r:.02, up:.015, forward:.015, neck:.018 }, beak:{ length:.017, r:.0035, color:'#32383b' },
      wing:{ rootChord:.062, tipChord:.045, sweep:.016, round:.97, inner:.4, camber:.006 },
      tail:{ length:.02, root:.019, tip:.03, curve:.09 },
      eye:'#6c3828', legColor:'#43464b',
      headColor(x,y,z) { return paint(y > .36 || z > .54 && y > .02 || y < -.29 && z < .38 ? '#fffef0' : '#18262a'); },
      bodyColor(x,y,z) { return paint(z < -.34 || y > .57 && z < .15 || y < -.45 && z < .26 ? '#fffcee' : '#22272c'); },
      wingColor(u,v) { return paint(v > .84 && u < .55 ? '#4f5657' : u > .57 ? '#1b1c20' : '#243137'); },
      tailColor:plain('#182027'),
      detail(ctx) {
        eyes(ctx);
        coverts(ctx, (y,z) => paint(z > .38 ? '#12191e' : y > .18 ? '#2e4045' : '#1b222a'));
      },
      stance:.19, tailPitch:.37, speed:10, wingbeat:14, clearance:[.7,2.7],
      gait:'hop', stride:.088, walkSpeed:.36, flush:9, flee:[20,52], social:[1,2], visible:75,
    },
  };
  for (const bird of Object.values(birds)) {
    const detail = bird.detail;
    bird.detail = ctx => { contour(ctx); detail(ctx); };
    bird.finishGeometry = primaries;
    bird.hingeOnly = true;
  }
  return birds;
}
