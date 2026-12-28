import { BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute } from '../../vendor/three.module.js';

// ETAPA 2012, printed pages 20–25. Measurements below are design dimensions
// in millimetres. See docs/gameplay/birds/hummingbirds.md for interpretation.
const mm = length => length / 1000;
const white = '#f6f2df', dark = '#212029';
const outer = v => Math.abs(2 * v - 1);
const fleck = (x, y, z) => Math.sin(x * 47 + z * 53 + y * 67) > .28;
const speckled = (x, y, z) => fleck(x, y, z) ? '#ac8756' : '#f6ddad';

// One tapered shaft. Curve the centreline progressively and keep the distal
// half slender, even when extended to the length of the sword-bill.
function billPart({ headParts, beakGeometry, at, solid, sp }, drop) {
  const { beak, head } = sp;
  const shaft = new CylinderGeometry(beak.r * .12, beak.r, beak.length, 7, 6, true);
  shaft.rotateX(-Math.PI / 2).translate(0, 0, -beak.length / 2);
  const p = shaft.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = -p.getZ(i) / beak.length;
    p.setY(i, p.getY(i) - drop * t * t);
  }
  shaft.computeVertexNormals();
  const part = headParts.find(item => item.geometry === beakGeometry);
  beakGeometry.dispose();
  part.geometry = shaft;
  part.matrix = at(0, head.up - head.r * .12, -head.forward - head.r * .95);
  part.paint = solid(beak.color);
}

function detail(options) {
  const { sp, sphere, at, solid, bodyParts, headParts, legParts } = options;
  const { head: h, puff, eyeSpot } = sp;
  // The short, full neck should still overlap the breast at the largest
  // lookout yaw. Tuck it into a rounded breast instead of a long keel.
  const [bw, bh, bl] = sp.body;
  bodyParts[2].matrix = at(0, -.035 * bh, -.55 * bl, bw * .97, bh * 1.04, bl * .59, -.19);
  if (sp.spots) {
    // Draw the speckles directly onto the breast. Stagger alternating rows
    // around the breast and fade the pattern as it reaches the flanks.
    const breast = bodyParts[2], original = breast.paint;
    breast.geometry.dispose();
    breast.geometry = sphere(40, 22);
    breast.paint = (x, y, z) => {
      const base = original(x, y, z);
      if (z > -.3 || y > .15 || y < -.82) return base;
      const row = Math.round(Math.acos(y) / Math.PI * 22);
      const angle = Math.round(Math.atan2(x, -z) / Math.PI * 20);
      const spot = row % 2 === 0 && (angle + row / 2) % 2 === 0;
      return spot ? base.lerp(new Color(sp.spots), Math.min(1, -z * 1.5)) : base;
    };
  }
  // More samples at the small throat, brow and cheek patches.
  const skull = headParts[1];
  skull.geometry.dispose();
  skull.geometry = sphere(18, 12);
  billPart(options, sp.beak.drop);
  for (const sign of [-1, 1]) {
    headParts.push({
      geometry: sphere(5, 4), paint: solid('#fff8df'),
      matrix: at(sign * h.r * .955, h.up + h.r * .29, -h.forward - h.r * .52, h.r * .052),
    });
    if (eyeSpot) headParts.push({
      geometry: sphere(6, 4), paint: solid(eyeSpot),
      matrix: at(sign * h.r * .89, h.up + h.r * .14, -h.forward - h.r * .07, h.r * .06, h.r * .1, h.r * .16),
    });
  }
  if (puff) {
    // Mounted on each upper leg so both tufts follow the feet when tucked.
    const size = sp.legHeight * .48;
    legParts.push({
      geometry: sphere(9, 6), paint: solid('#fffaf0'),
      matrix: at(0, -sp.legHeight * .54, 0, size, size * 1.18, size),
    });
  }
}

// A fan-shaped tail with a deep notch would still fill the space between
// the trains. Give the two outer feathers their own swept, cambered ribbons.
function trainGeometry(geometry) {
  const { tail, tailColor } = geometry.sp;
  const positions = [], colors = [], indices = [];
  for (const side of [-1, 1]) {
    for (let feather = 0; feather < 4; feather++) {
      const scale = [1, .57, .33, .23][feather];
      const start = positions.length / 3;
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const u = t * scale;
        const axis = side * (tail.root + (tail.tip - tail.root) * u) * (.47 - .135 * feather);
        const width = tail.root * (.46 - feather * .04) * (1 - .88 * t ** 10);
        const color = tailColor(u, side > 0 ? 1 : 0);
        for (let j = 0; j <= 2; j++) {
          const ridge = j === 1;
          const y = tail.length * (-.18 * u + .15 * u ** 3) - feather * .00036;
          positions.push(axis + (j - 1) * width, y + (ridge ? .0007 : 0), u * tail.length);
          colors.push(...color.clone().multiplyScalar(ridge ? 1.45 : .88).toArray());
          if (j && i) {
            const k = start + 3 * i + j;
            indices.push(k - 4, k - 1, k, k, k - 3, k - 4);
          }
        }
      }
    }
  }
  geometry.tail.dispose();
  geometry.tail = new BufferGeometry();
  geometry.tail.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.tail.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.tail.setIndex(indices);
  geometry.tail.computeVertexNormals();
  geometry.tail.computeBoundingSphere();
}

// Transform the bill tip through the two pivots in createBird.apply, at
// stepHummer's feeding pitch. Peak probing advances about a further 20 mm.
function flowerOffset(sp) {
  const [, bh, bl] = sp.body, { head, beak } = sp;
  const pitch = .85, tilt = pitch * .45;
  const tip = head.forward + head.r * .95 + beak.length;
  const rise = head.up - head.r * .12 - beak.drop;
  return {
    reach: .017 + bl * .78 * Math.cos(pitch) - bh * .62 * Math.sin(pitch)
      + tip * Math.cos(tilt) - rise * Math.sin(tilt),
    height: sp.legHeight + bh * .82 + bh * .62 * Math.cos(pitch) + bl * .78 * Math.sin(pitch)
      + rise * Math.cos(tilt) + tip * Math.sin(tilt),
  };
}

// Each colour function receives unscaled local coordinates. Dark edges and
// flecks are baked into the shared mesh. No per-frame shader or texture cost.
function plumage(p) {
  return {
    spots: p.spots,
    bodyColor(x, y, z) {
      const mark = p.body?.(x, y, z);
      const pigment = mark || (y > .12 ? p.back : z < -.34 ? p.breast : p.belly);
      return new Color(pigment).multiplyScalar(fleck(x, y, z) ? .83 : 1);
    },
    headColor(x, y, z) {
      const mark = p.face?.(x, y, z);
      const chin = z < .1 && y < -.06 && Math.abs(x) < .85;
      return new Color(mark || (chin ? p.throat : y > .42 ? p.crown : p.cheek || p.back));
    },
    wingColor(u, v) {
      const mark = p.wing?.(u, v);
      const pigment = new Color(mark || p.flight || '#514044');
      if (!mark) {
        const covert = Math.max(0, Math.min(1, 1.2 - 6 * (u - .25 + .44 * (v - .24) ** 2)));
        pigment.lerp(new Color(p.back), covert);
      }
      return pigment.multiplyScalar(v > .85 ? 1.35 : v < .2 ? .72 : 1);
    },
    tailColor(u, v) {
      return new Color(typeof p.tail === 'function' ? p.tail(u, v) : p.tail)
        .multiplyScalar(outer(v) > .7 ? .78 : 1);
    },
  };
}

export default function profiles(base) {
  const birds = {};
  function add(guide, name, local, latin, notes, shape, colors, female) {
    const { length, bill, tail, span, beat, fork = -.14, drop = 0, sector,
      width = 1, puff = false, eyeSpot, stance = .54 } = shape;
    // Match bill-to-tail length along the straight rig, allowing for the
    // different shoulder-to-rump proportions of long-tailed trainbearers.
    const scale = (length - bill - tail) / (30 * (.78 + .92) + 8 + 12.5 * .95);
    const m = value => mm(value * scale);
    const id = name.toLowerCase().replaceAll(' ', '-');
    const sp = {
      ...base.metaltail,
      guide, name, local, latin, notes, zone: 'flowers', brain: 'hummer', sector,
      length: mm(length), halfSpan: mm(span), body: [m(14.5), m(15.3), m(30)],
      legHeight: m(10.4), legWidth: m(1.05),
      head: { r: m(12.5), up: m(6), forward: m(8), neck: m(11.4) },
      beak: { length: mm(bill), r: m(1.5), drop: mm(drop), color: '#211f25' },
      wing: { ...base.metaltail.wing, rootChord: m(17), tipChord: m(11), sweep: mm(span * .33), camber: m(2) },
      tail: { length: mm(tail), root: m(9), tip: m(20 * width), curve: fork },
      wingbeat: beat, stance, puff, eyeSpot, detail,
      ...plumage(colors),
      variants: female ? [{}, plumage({ ...colors, ...female })] : undefined,
    };
    if (female?.train) {
      sp.finishGeometry = trainGeometry;
      sp.variants[1].length = mm(length - tail + female.train);
      sp.variants[1].tail = { ...sp.tail, length: mm(female.train), tip: m(18) };
    }
    sp.probe = flowerOffset(sp);
    birds[id] = sp;
  }

  add(38, 'Lesser Violetear', 'Orejivioleta verde', 'Colibri cyanotus',
    'Look for a violet ear patch above a green breast. The smaller of the two violetears visits flowering shrubs in western forest clearings.',
    { length: 90, bill: 17, drop: 2, tail: 23, span: 56, beat: 36, sector: 'west' }, {
      crown: '#659742', back: '#38814b', throat: '#39ac7b', breast: '#429660', belly: '#60a455',
      face: (x,y,z) => Math.abs(x) > .52 && y < .24 && y > -.27 && z > -.39 && '#553ca2',
      tail: u => u > .64 && u < .93 ? dark : '#247065',
    });

  add(39, 'Sparkling Violetear', 'Orejivioleta ventriazul', 'Colibri coruscans',
    'A broad violet cheek and a blue splash down the belly distinguish this large green hummingbird. It guards flower patches along woodland edges.',
    { length: 128, bill: 21, drop: 3, tail: 35, span: 79, beat: 29 }, {
      crown: '#528249', back: '#588646', throat: '#2d5cbe', breast: '#169879', belly: '#2760bc',
      face: (x,y,z) => Math.abs(x) > .38 && y < .3 && y > -.45 && z < .71 && '#4922ad',
      body: (x,y,z) => z >= -.34 && y < .13 && Math.abs(x) > .74 && '#358253',
      tail: u => u > .67 && u < .93 ? dark : '#286f80',
    });

  add(40, 'Speckled Hummingbird', 'Colibrí jaspeado', 'Adelomyia melanogenys',
    'A pale eyebrow outlines a dark cheek stripe. Look for a spotted buff breast as it clings to flowers in the lower western forest.',
    { length: 85, bill: 14, drop: 1, tail: 24, span: 54, beat: 37, sector: 'west' }, {
      crown: '#54743d', back: '#4b6b38', throat: '#efcb8d', breast: '#e2b36d', belly: '#f4d993',
      face: (x,y,z) => Math.abs(x) > .45 && z < .77 && (y > .26 && y < .58 ? white : y > -.25 && y <= .26 && '#352820'),
      spots: '#6a4a2c',
      tail: (u,v) => u > .75 && outer(v) > .4 ? '#ecd5a8' : '#473a2c',
    });

  add(41, 'Ecuadorian Hillstar', 'Estrella ecuatoriana', 'Oreotrochilus chimborazo',
    'Watch orange chuquiraga flowers in open páramo. Males have a violet hood and white belly. Females show a pale, spotted throat and white outer tail feathers.',
    { length: 115, bill: 20, drop: 3, tail: 31, span: 69, beat: 28, eyeSpot: white }, {
      crown: '#453eb2', cheek: '#392991', throat: '#422598', back: '#758142', breast: white, belly: white,
      body: (x,y,z) => y < -.46 && Math.abs(x) < .32 && z > -.5 && '#974429',
      tail: (u,v) => outer(v) > .38 ? white : '#24533f',
    }, {
      crown: '#758258', cheek: '#7a8875', throat: white, body: undefined, belly: '#e8d6b4',
      face: (x,y,z) => y < -.15 && z < 0 && speckled(x,y,z),
    });

  add(42, 'Northern Giant-Hummingbird', 'Colibrí gigante norteño', 'Patagona peruviana',
    'Long wings beat slowly over dry scrub and puyas. Look for a pale rump, a forked tail and warm underparts on a bird much larger than a metaltail.',
    { length: 180, bill: 38, tail: 50, span: 119, beat: 15, fork: -.4, eyeSpot: white }, {
      crown: '#877963', back: '#7c745b', throat: '#f4e5c6', breast: '#ce9363', belly: '#d2a175',
      face: (x,y,z) => y < -.11 && z < .13 && fleck(x,y,z) && '#80684a',
      body: (x,y,z) => y > .08 && z > .49 && white, spots: '#987453',
      wing: (u,v) => v > .74 && '#bfb499', flight: '#5b534e',
      tail: (u,v) => u > .86 && outer(v) > .43 ? white : '#665742',
    });

  add(43, 'Shining Sunbeam', 'Rayito brillante', 'Aglaeactis cupripennis',
    'A cinnamon breast stands out against the scrub. Wait for this territorial bird to turn and reveal the bright bands of colour across its lower back.',
    { length: 110, bill: 15, tail: 29, span: 72, beat: 31 }, {
      crown: '#995028', back: '#91512d', cheek: '#bf662e', throat: '#ec9848', breast: '#df7029', belly: '#cf5a24',
      body: (x,y,z) => y > .12 && z > .11 && (z < .39 ? '#a93299' : z < .6 ? '#eeb343' : '#7ea755'),
      face: (x,y,z) => Math.abs(x) > .71 && y > -.17 && y < .24 && '#4b3124',
      tail: '#985130', flight: '#683b2c',
    });

  add(44, 'Mountain Velvetbreast', 'Colibrí terciopelo', 'Lafresnaya lafresnayi',
    'A strongly curved bill and flashes of white in the tail stand out at a flowering shrub. Males have a velvety black belly and females have spotted underparts.',
    { length: 108, bill: 24, drop: 6, tail: 29, span: 66, beat: 33, eyeSpot: white }, {
      crown: '#488754', back: '#336848', throat: '#34a463', breast: '#318355', belly: '#131416',
      tail: (u,v) => outer(v) < .25 ? '#296741' : u > .81 ? dark : white,
    }, {
      throat: '#e8d9ad', body: (x,y,z) => y < .12 && (fleck(x,y,z) ? '#497240' : '#f0dfb3'),
    });

  add(45, 'Great Sapphirewing', 'Alizafiro grande', 'Pterophanes cyanopterus',
    'Slow sweeps of broad blue wings give this large hummingbird away. Males have green underparts and females have cinnamon breasts. Look near the forest line.',
    { length: 155, bill: 27, tail: 46, span: 98, beat: 18, fork: -.32, eyeSpot: white }, {
      crown: '#156344', cheek: '#105751', back: '#11614a', throat: '#0e736c', breast: '#10876a', belly: '#379366',
      wing: (u,v) => v > .77 ? '#20224c' : u < .31 ? '#125fa1' : '#293fcd',
      tail: '#1c325f',
    }, { throat: '#ce6430', breast: '#d67936', belly: '#d7965c' });

  add(46, 'Collared Inca', 'Inca collarejo', 'Coeligena torquata',
    'The white breast band cuts across an otherwise dark hummingbird. Watch for the long straight bill as it visits flowers at different heights in western forests.',
    { length: 110, bill: 28, tail: 26, span: 66, beat: 31, sector: 'west', eyeSpot: white }, {
      crown: '#3c396d', back: '#194337', cheek: '#17252e', throat: '#144a47', breast: white, belly: '#152627',
      body: (x,y,z) => y < .4 && z < -.18 && white,
      tail: (u,v) => outer(v) < .26 || u > .83 ? '#183d37' : white,
    });

  add(47, 'Rainbow Starfrontlet', 'Frentiestrella arcoíris', 'Coeligena iris',
    'At Llaviucu, watch for a green bib above a rusty belly. The multicoloured forehead is easiest to see as the bird turns between tubular flowers.',
    { length: 128, bill: 31, tail: 33, span: 72, beat: 29, eyeSpot: white }, {
      crown: '#88511f', back: '#874829', throat: '#179464', breast: '#299456', belly: '#c9541f',
      face: (x,y,z) => y > .3 && (z < -.48 ? '#efbc31' : z < -.02 ? '#e7681e' : z < .52 && '#209abc'),
      body: (x,y,z) => z > .3 && '#cf5521',
      wing: (u,v) => u < .43 && '#c15924',
      tail: (u,v) => outer(v) > .44 ? '#d66128' : '#742e1f',
    });

  add(48, 'Sword-billed Hummingbird', 'Colibrí pico espada', 'Ensifera ensifera',
    'The bill alone is about ten centimetres long. Watch for it held high on a perch. At Llaviucu this bird searches the forest for deep tubular flowers.',
    { length: 235, bill: 100, drop: -4, tail: 43, span: 84, beat: 26, fork: -.29, stance: .8, eyeSpot: white }, {
      crown: '#79572f', back: '#32603c', throat: '#59532d', breast: '#719c42', belly: '#2f6941',
      tail: '#28322c',
    }, { throat: white, body: (x,y,z) => y < -.3 && (fleck(x,y,z) ? '#44623e' : white) });

  add(49, 'Chestnut-breasted Coronet', 'Coronita pechicastaña', 'Boissonneaua matthewsii',
    'A green head and back contrast with deep chestnut below. Look among the trees around clearings on the western side of the park.',
    { length: 105, bill: 17, tail: 30, span: 69, beat: 30, sector: 'west', eyeSpot: white }, {
      crown: '#229e62', back: '#467338', throat: '#5b853e', breast: '#b4431d', belly: '#b83f17',
      wing: (u,v) => v < .32 && u < .5 && '#bd642b',
      tail: (u,v) => u > .79 || outer(v) < .28 ? '#593829' : '#bc5121',
    });

  add(50, 'Purple-throated Sunangel', 'Solángel gorjipúrpura', 'Heliangelus viola',
    'Watch the forehead catch the light as it moves through forest edges. The male combines a turquoise forehead with a large purple throat. The female has a paler, mottled throat.',
    { length: 105, bill: 15, tail: 35, span: 61, beat: 32, eyeSpot: white }, {
      crown: '#245439', back: '#285738', throat: '#aa287d', breast: '#385e99', belly: '#75a25c',
      face: (x,y,z) => y > .22 && z < -.16 && '#18b8be',
      body: (x,y,z) => y < .1 && z < -.59 && '#9e2c91',
      tail: '#123c34',
    }, { throat: '#987b5a', breast: '#917e69', body: (x,y,z) => y < .1 && z < -.4 && speckled(x,y,z) });

  add(51, 'Glowing Puffleg', 'Zamarrito luciente', 'Eriocnemis vestita',
    'White feather tufts cover the legs of this small forest-edge bird. Look for purple beneath the tail and, in males, a bright violet patch under the bill.',
    { length: 98, bill: 19, tail: 27, span: 58, beat: 34, fork: -.4, sector: 'east', puff: true, eyeSpot: white }, {
      crown: '#429c56', back: '#2f724c', throat: '#aa39a7', breast: '#29845d', belly: '#519a4d',
      body: (x,y,z) => y < 0 && z > .54 && '#8b369b',
      tail: '#242453',
    }, { throat: '#ac7f46', breast: '#878249' });

  add(52, 'Sapphire-vented Puffleg', 'Zamarrito colilargo', 'Eriocnemis luciani',
    'Check exposed twigs on the eastern forest edge for a long forked tail, white leg tufts and a blue forehead. The violet patch sits just under the tail.',
    { length: 120, bill: 22, tail: 41, span: 66, beat: 30, fork: -.5, sector: 'east', puff: true, eyeSpot: white }, {
      crown: '#248fad', back: '#559143', throat: '#2b8f55', breast: '#4d9745', belly: '#7ba43a',
      face: (x,y,z) => y > .31 && z < -.16 && '#175daf',
      body: (x,y,z) => y < .12 && z > .47 && '#6731bd',
      tail: '#182151',
    });

  add(53, 'Black-tailed Trainbearer', 'Colacintillo colinegro', 'Lesbia victoriae',
    'The male trails long, nearly black outer tail feathers behind a small green body. Females have shorter tails. Check flowering bushes in open scrub and páramo.',
    { length: 240, bill: 16, drop: 2, tail: 162, span: 61, beat: 33, fork: -.78, width: 1.23 }, {
      crown: '#548d40', back: '#356c3a', throat: '#18a362', breast: '#589949', belly: '#a3af49',
      tail: u => u < .29 || Math.sin(u * 40) > .91 ? '#25563b' : '#171722',
    }, {
      train: 52, throat: '#d5d6a6', body: (x,y,z) => y < 0 && (fleck(x,y,z) ? '#518239' : '#f1efca'),
    });

  add(54, 'Green-tailed Trainbearer', 'Colacintillo coliverde', 'Lesbia nuna',
    'Look for green bands flashing across a forked tail as this bird moves between small flowers. The male’s train is shorter and greener than the Black-tailed Trainbearer’s.',
    { length: 160, bill: 13, drop: 1, tail: 88, span: 53, beat: 36, fork: -.68, width: 1.12 }, {
      crown: '#579343', back: '#347544', throat: '#8ab12f', breast: '#6daf39', belly: '#94bd5b',
      tail: u => Math.sin(u * 32) > -.24 ? '#1c9960' : '#1d3535',
    }, {
      train: 38, throat: '#e3e4b2', body: (x,y,z) => y < .13 && (fleck(x,y,z) ? '#62954c' : white),
    });

  add(55, 'Purple-backed Thornbill', 'Picoespina dorsipúrpura', 'Ramphomicron microrhynchum',
    'The bill is exceptionally short even for a tiny hummingbird. Males show a purple back and green throat. Watch for quick insect-catching flights near high branches.',
    { length: 80, bill: 5, tail: 26, span: 51, beat: 39, fork: -.31, eyeSpot: white }, {
      crown: '#832c99', cheek: '#632c75', back: '#7e358c', throat: '#4bb34a', breast: '#5c9948', belly: '#58814a',
      flight: '#574159', tail: '#69354a',
    }, {
      crown: '#467647', cheek: '#355537', back: '#386d46', throat: white,
      body: (x,y,z) => y < .12 && (fleck(x,y,z) ? '#4f8245' : white),
    });

  add(56, 'Viridian Metaltail', 'Metalura verde', 'Metallura williami',
    'Bronze-green feathers and a dark purplish tail help distinguish this small metaltail. Watch low shrubs where the eastern forest opens into páramo.',
    { length: 80, bill: 12, tail: 24, span: 50, beat: 36, sector: 'east', eyeSpot: white }, {
      crown: '#567f42', back: '#447144', throat: '#133f31', breast: '#397c47', belly: '#739447',
      tail: (u,v) => outer(v) > .6 ? '#34264a' : '#553a7a',
    });

  // 57 is the existing Cajas endemic, Metallura baroni.
  add(58, 'Tyrian Metaltail', 'Metalura tiria', 'Metallura tyrianthina',
    'A flash of copper-red beneath the tail is the clue at a shady forest edge. The male has a green throat and the female is buff below.',
    { length: 82, bill: 12, tail: 25, span: 51, beat: 37, eyeSpot: white }, {
      crown: '#487342', back: '#3d663d', throat: '#069f59', breast: '#476936', belly: '#7e8247',
      tail: (u,v) => outer(v) > .64 ? '#a44632' : '#c94d3c',
    }, { throat: '#e5b960', breast: '#ceaa66', belly: '#ebc78b' });

  add(59, 'Rainbow-bearded Thornbill', 'Picoespina arcoíris', 'Chalcostigma herrani',
    'Look for a rust-red crown and white tail tips near rocky scrub. The male has a narrow stripe of colour down the throat. The guide records this bird at Migüir.',
    { length: 100, bill: 11, tail: 35, span: 62, beat: 34, sector: 'west', eyeSpot: white }, {
      crown: '#c8431b', back: '#6b6338', throat: '#1b9983', breast: '#746340', belly: '#807445',
      body: (x,y,z) => y < -.26 && Math.abs(x) < .43 && z < -.14 && (z < -.55 ? '#299ba8' : '#db333a'),
      tail: u => u > .82 ? white : '#243056',
    }, { throat: '#af946c', breast: '#968257', body: undefined });

  add(60, 'Blue-mantled Thornbill', 'Picoespina dorsiazul', 'Chalcostigma stanleyi',
    'A short bill and a long blue forked tail stand out among Polylepis branches. It takes insects and sweet droplets on Gynoxys leaves as well as nectar.',
    { length: 105, bill: 11, tail: 40, span: 64, beat: 32, fork: -.33, eyeSpot: white }, {
      crown: '#25526a', back: '#234a8b', cheek: '#293e51', throat: '#008e71', breast: '#50404e', belly: '#544b56',
      body: (x,y,z) => y < -.3 && Math.abs(x) < .4 && z < -.22 && '#a94079',
      tail: '#212f72',
    }, { crown: '#4f754e', cheek: '#46714f', throat: '#918770', body: undefined });

  add(61, 'White-bellied Woodstar', 'Estrellita ventriblanca', 'Chaetocercus mulsant',
    'Look for a tiny bird with a pale stripe behind the eye and a white belly at small flowers along forest edges. The male flashes a rose-red throat.',
    { length: 68, bill: 16, tail: 15, span: 39, beat: 43, fork: -.48, eyeSpot: white }, {
      crown: '#487539', back: '#3e672c', throat: '#d62151', breast: white, belly: white,
      face: (x,y,z) => Math.abs(x) > .49 && y < .2 && y > -.2 && z > .01 && white,
      body: (x,y,z) => y < .14 && Math.abs(x) > .6 && z > -.24 && z < .18 && '#3a813b',
      tail: dark, flight: '#673d36',
    }, { throat: '#f5d8ab', breast: '#fff2d9', tail: (u,v) => outer(v) > .54 ? '#b77040' : dark });

  return birds;
}
