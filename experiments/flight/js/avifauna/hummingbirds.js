import { BufferGeometry, Color, Float32BufferAttribute } from '../../vendor/three.module.js';

import {billOffset} from './corolla.js';

// ETAPA 2012, printed pages 20–25. Measurements below are design dimensions
// in millimetres. See docs/gameplay/birds/hummingbirds.md for interpretation.
const mm = length => length / 1000;
const white = '#f6f2df', dark = '#212029';
const outer = v => Math.abs(2 * v - 1);
const fleck = (x, y, z) => Math.sin(x * 47 + z * 53 + y * 67) > .28;
const speckled = (x, y, z) => fleck(x, y, z) ? '#ac8756' : '#f6ddad';

// Two cutting edges meeting in a narrow seam. The broad corners of the
// gape turn into the cheek. The final open ring stays centred on the
// calibrated tip even on the very short and deeply curved bills.
function billPart({headParts,beakGeometry,at,sp},drop){
  const {beak,head}=sp,L=beak.length,R=head.r;
  const rows=[-.08*R,.087*R,.208*R,Math.min(.4*R,.34*L)];
  for(const t of [.185,.32,.52,.73,.882,.963])if(t*L>rows.at(-1)+.0005)rows.push(t*L);
  rows.push(L);
  const half=[[0,1,1.99],[.76,.69,1.44],[1,.127,2.06],[.915,0,.39],
    [.96,-.127,1.98],[.739,-.69,1.53],[0,-1,1.6]];
  const ring=[...half,...half.slice(1,-1).reverse().map(([x,y,b])=>[-x,y,b])];
  const p=[],ink=[],index=[];
  for(const [j,z] of rows.entries()){
    const t=Math.max(0,z/L),base=Math.max(0,1-z/(.45*R))**2;
    const radius=beak.r*(.128+.808*(1-t)**.881);
    for(const [i,[x,y,light]] of ring.entries()){
      const gape=base*(1-Math.abs(y))**4;
      const spread=radius*(.96+1.88*gape);
      p.push(x*spread,radius*y*(.88+.16*base)-drop*t*t-.0003*gape,-z);
      ink.push(new Color(beak.color).multiplyScalar(light*(1+.25*base)));
      if(j){
        const k=j*ring.length+i,next=j*ring.length+(i+1)%ring.length;
        index.push(k-ring.length,next-ring.length,k,k,next-ring.length,next);
      }
    }
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(p,3));
  g.setIndex(index);g.computeVertexNormals();
  const part=headParts.find(item=>item.geometry===beakGeometry);
  beakGeometry.dispose();
  part.geometry=g;
  part.matrix=at(0,head.up-R*.12,-head.forward-R*.95);
  part.paint=(_x,_y,_z,i)=>ink[i];
}

// Five tiny feather tips lie along the cheek. The white mark follows
// the skull and traps a narrow line of shade where one tip covers another.
function eyeFeathers(h,sign,colour,at){
  const p=[],rgb=[],index=[];
  for(let row=0;row<5;row++){
    const offset=row-2;
    const extent=.305-.013*offset*offset+.024*Math.cos(row*3.9);
    for(let i=0;i<5;i++){
      const t=i*.25,base=p.length/3;
      const z=-.216+.01*offset*offset+extent*t;
      for(let j=-1;j<=1;j++){
        const lozenge=(.51+.57*Math.sin(t*Math.PI))*(1-t**8*.95);
        const y=.165-.081*t+.033*offset*(.69+.31*Math.sin(t*Math.PI)-.34*t)+.029*j*lozenge;
        const x=(.934-.146*(y-.115)**2)*Math.sqrt(1-((z-.008)/1.087)**2);
        const lip=.008*(1-j*j)*lozenge+.0017*row;
        p.push(sign*(x+lip+.0007),y,z-.009*j*j);
        const tone=1-.19*j*j-.066*Math.sin(row*3.3+t)-.045*t-.27*(1-t)**4;
        new Color(colour).multiplyScalar(tone).toArray(rgb,rgb.length);
        if(i&&j>-1){
          const a=base+j+1;
          const face=(u,v,w)=>sign>0?index.push(u,w,v):index.push(u,v,w);
          face(a-4,a-1,a-3);face(a-3,a-1,a);
        }
      }
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(p,3));
  geometry.setIndex(index);geometry.computeVertexNormals();
  return {geometry,matrix:at(0,h.up,-h.forward,h.r),paint:(_x,_y,_z,i)=>new Color().fromArray(rgb,i*3)};
}

function detail(options) {
  const { sp, sphere, at, solid, headParts, legParts } = options;
  const { head: h, puff, eyeSpot } = sp;
  billPart(options, sp.beak.drop);
  if(eyeSpot)for(const sign of [-1,1])headParts.push(eyeFeathers(h,sign,eyeSpot,at));
  if (puff) {
    // Soft tibial down flares over the tarsus. Break up the lower edge
    // into short tufts and keep a shaded gap between the two legs.
    const H=sp.legHeight;
    const tuft=sphere(18,7),v=tuft.attributes.position;
    for(let i=0;i<v.count;i++){
      const x=v.getX(i),y=v.getY(i),z=v.getZ(i);
      const tip=i%19%2;
      const spread=.895-.255*y+.105*tip;
      v.setXYZ(i,x*spread,.98*y-.16*tip*(1-y*y),z*spread+.19*y);
    }
    tuft.computeVertexNormals();
    legParts.push({
      geometry:tuft,
      paint:(x,y,z,i)=>new Color(0xfffcf0).multiplyScalar(Math.min(1,.81+.14*(i%19%2)+.14*y-.08*z)),
      matrix:at(0,-.41*H,.139*H,.414*H,.51*H,.491*H),
    });
  }
}

// Five overlapping pairs. The colour boundary belongs to each rectrix,
// not to a repeating distance along the whole fan. R1 is central. R5 has
// a narrow light outer web and carries most of the length. Keep the guide
// dimensions and treat the intervening lengths and camber as estimates.
function trainGeometry(geometry) {
  const {sp,tail:original}=geometry;
  const {tail,guide}=sp,green=guide===54,short=tail.length<.07;
  const positions=[],colors=[],lining=[],indices=[],spread=[],flex=[],grain=[];
  const central=green?.0217:.0248;
  const rows=[0,.15,.32,.47,.59,.68,.79,.854,.913,.951,.979,.994,1];
  const vanes=[-1,-.105,0,.118,1];
  function shade(r,t,d,under){
    const lightEdge=r===4&&d>0&&t<(green?short?.8:.665:.49);
    if(lightEdge)return under?0xad9d85:0x9a8d79;
    if(green){
      const outer=r===4;
      if(t>(outer?.9:.824))return outer?0x537443:0x33854e;
      if(outer)return t<.53||d>0?0x211f2e:short?0x26242b:0x233e29;
      if(t<.31+.045*r)return under?0x232029:0x23382b;
      return under?0x214534:short&&r===3?0x2c6441:0x228458;
    }
    if(t>.788+r*.043)return r<2?0x3a6747:0x334731;
    return t>.651?0x19223a:under?0x262533:0x201f2b;
  }
  for(const side of [-1,1])for(let r=0;r<5;r++){
    const length=central+(tail.length-central)*(r/4)**(short?1.63:green?2.15:2.85);
    const start=positions.length/3;
    for(let i=0;i<rows.length;i++){
      const t=rows[i],z=t*length,u=z/tail.length;
      const root=tail.root*(r+.28)*.102;
      const rise=r/4;
      const x=root+u*tail.tip*(.018+.296*rise**1.19);
      const drift=.006*Math.sin(u*4.8+side*.62+r*.173)*u*tail.length;
      const y=tail.length*u*(-.18+.15*u*u)-.00046*r;
      // Keep every cross-section perpendicular to the same axis. Pulling
      // back the two edges at the tip inverted the shortest inner vanes.
      const rounding=Math.min(.29,.0061/length);
      const curve=Math.max(0,(t+rounding-1)/rounding);
      const taper=Math.sqrt(1-.999*curve**2);
      const width=tail.root*(.369+.029*r)*taper*(1-.17*t+.043*Math.sin(t*5.4+r));
      for(let j=0;j<vanes.length;j++){
        const d=vanes[j],v=Math.abs(d),quill=d===0;
        const w=width*d*(d>0?(r===4?.46:.79):1);
        positions.push(side*(x+w+drift),y+(.00019*(1-v)+(quill?.000092:0)-.00016*d)*taper,z);
        grain.push(d,1000*z+1.422*side*r);
        // Keep the basal widths fixed. Even a widely braking bird does
        // not stretch the pen of each flight feather as its tail opens.
        const fork=u*(r+.17)*.37*tail.tip;
        spread.push(side*fork,-.0014*rise*t,0);
        const bow=u*u*tail.length;
        flex.push(.024*bow,.052*bow*(1+side*.37),0);
        const value=quill?1.48:d<0?.92:1.12;
        for(const [list,under] of [[colors,false],[lining,true]])
          new Color(shade(r,t,d,under)).multiplyScalar(value).toArray(list,list.length);
        if(i&&j){
          const k=start+i*vanes.length+j,a=k-vanes.length-1;
          if(side===1)indices.push(a,k-1,k,a,k,a+1);
          else indices.push(a,k,k-1,a,a+1,k);
        }
      }
    }
  }
  original.dispose();
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(positions,3));
  g.setAttribute('color',new Float32BufferAttribute(colors,3));
  g.setAttribute('underwing',new Float32BufferAttribute(lining,3));
  g.setAttribute('uv',new Float32BufferAttribute(grain,2));
  g.morphTargetsRelative=true;
  g.morphAttributes.position=[spread,flex].map(values=>new Float32BufferAttribute(values,3));
  g.setIndex(indices);
  g.computeVertexNormals();g.computeBoundingSphere();
  geometry.tail=g;
}

// Standby used by flights, guided encounters and the original open shrubs.
function flowerOffset(sp) {
  const offset=billOffset(sp,.85,.85*.45);
  offset.reach+=.017;
  return offset;
}

// Each colour function receives unscaled local coordinates. Broad marks are
// baked into the shared mesh. Fine spots use the common breast texture.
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
    if (female?.fork!=null) sp.variants[1].tail={...sp.tail,curve:female.fork};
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
    { length: 115, bill: 20, drop: 3, tail: 31, span: 69, beat: 28, fork: -.085, eyeSpot: white }, {
      crown: '#453eb2', cheek: '#392991', throat: '#422598', back: '#758142', breast: white, belly: white,
      body: (x,y,z) => y < -.46 && Math.abs(x) < .32 && z > -.5 && '#974429',
      tail: (u,v) => outer(v)<.21 ? '#1f332b' :
        (outer(v)>.83 && u>.45) || u>.968 ? '#1c2528' : white,
    }, {
      crown: '#758258', cheek: '#7a8875', throat: white, body: undefined, belly: '#e8d6b4',
      fork:-.032, tail: (u,v) => outer(v)>.56 && u>.69 ? white : '#283b33',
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
    { length: 108, bill: 24, drop: 6, tail: 29, span: 66, beat: 33, fork: -.19, eyeSpot: white }, {
      crown: '#488754', back: '#336848', throat: '#34a463', breast: '#318355', belly: '#131416',
      tail: (u,v) => outer(v) < .25 ? '#296741' : u > .74 ? dark : '#e7e6e1',
    }, {
      throat: '#e8d9ad', body: (x,y,z) => y < .12 && '#f0dfb3', spots:'#497240',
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
      crown: '#746035', back: '#43723e', throat: '#424328', breast: '#479255', belly: '#497444',
      tail: '#254e37', flight: '#484349',
    }, { throat: white, breast: '#eeeac9', belly: '#eeeac9', spots:'#375e36', body: (x,y,z)=>y>-.25&&x*x>.50&&'#597846' });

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
      crown: '#598a41', back: '#356c3a', throat: '#27895d', breast: '#487e39', belly: '#829344',
      body: (x,y,z) => y<.04 && (z<-.53 && Math.abs(x)<(-z-.5)*1.45 ? '#1c9453':
        z>.064&&Math.abs(x)<.43 ? '#bea766':z<-.08 ? '#457744':null),
      tail: u => u>.943?'#334731':'#201f2b',
    }, {
      train: 52, throat: '#dfdfbe', body: (x,y,z) => y<0 && (z>.26?'#ebd6a9':'#ecedd6'), spots:'#496e3c',
    });

  add(54, 'Green-tailed Trainbearer', 'Colacintillo coliverde', 'Lesbia nuna',
    'Look for green inner feathers and bronze tips on the forked tail as this bird turns. The male’s train is shorter and greener than the Black-tailed Trainbearer’s.',
    { length: 160, bill: 13, drop: .18, tail: 88, span: 53, beat: 36, fork: -.68, width: 1.12 }, {
      crown: '#898b37', back: '#5f7e3d', throat: '#879f31', breast: '#798f3f', belly: '#9d9b4e',
      body: (x,y,z) => y<.045 && (z<-.704&&Math.abs(x)<.51?'#85a72e':
        z>.36&&Math.abs(x)<.39?'#d4be8a':null),
      tail: u => u>.84?'#537443':u>.39?'#228458':'#23382b',
    }, {
      train: 38, throat: '#eee8cc', body: (x,y,z) => y<.065 && (z>.15?'#eec992':'#f3ebd4'), spots:'#798642',
    });

  add(55, 'Purple-backed Thornbill', 'Picoespina dorsipúrpura', 'Ramphomicron microrhynchum',
    'The bill is exceptionally short even for a tiny hummingbird. Males show a purple back and green throat. Watch for quick insect-catching flights near high branches.',
    { length: 80, bill: 5, tail: 26, span: 51, beat: 39, fork: -.31, eyeSpot: white }, {
      crown: '#832c99', cheek: '#632c75', back: '#7e358c', throat: '#4bb34a', breast: '#5c9948', belly: '#58814a',
      flight: '#574159', tail: '#69354a',
    }, {
      crown: '#467647', cheek: '#355537', back: '#386d46', throat: white,
      body: (x,y,z) => y < .12 && white, spots:'#4f8245',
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

// Two narrow channels share a dark base at the bill tip. Keep their
// breadth constant as the tongue projects, and open just the distal ends.
// One small mesh shared by all hummingbirds, allocated on the first lick.
export function tongueGeometry(){
  const position=[],color=[],index=[];
  const rings=[[-.028,.50,.62,0x623a3a],[.22,.69,.92,0x9d6052],[.64,.8,.94,0xb77a64],
    [.86,1.06,.86,0xc89981],[.97,1.33,.56,0xe8c796],[1,1.38,.02,0xffdaae]];
  const n=6,r=.000138;
  for(const side of [-1,1]){
    for(const [t,d,w,pigment] of rings){
      const c=new Color(pigment);
      const base=position.length/3;
      for(let i=0;i<n;i++){
        const u=i*Math.PI*2/n;
        position.push(r*(Math.cos(u)*w+side*d),r*.69*Math.sin(u)*w,-t);
        const s=.94+.13*Math.cos(u)*side;
        color.push(c.r*s,c.g*s,c.b*s);
        if(t>0){
          const j=base+i,k=base+(i+1)%n;
          index.push(j-n,j,k-n,k-n,j,k);
        }
      }
    }
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(position,3));
  g.setAttribute('color',new Float32BufferAttribute(color,3));
  g.setIndex(index);g.computeVertexNormals();
  return g;
}
