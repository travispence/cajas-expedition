// ETAPA 2012 water, shore and stream birds. See docs/gameplay/birds/water.md
// for field references, seasonal limits and the Llaviucu altitude exception.
import { BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute } from '../../vendor/three.module.js';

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

// A tapered supercilium follows the eye and fades into the auriculars
// rather than projecting beyond the silhouette in a frontal view.
function sandpiperFace(x,y,z,spotted){
  const base=paint(spotted?'#80664e':'#9f805e');
  const cheek=paint(spotted?'#806754':'#af9571');
  const light=paint(spotted?'#f7f4e7':'#ede3cc');
  const dark=paint(spotted?'#4c3928':'#715746');
  if(y>.57)return base;
  const brow=Math.max(0,1-5.78*Math.abs(y-.372+z*.095));
  const lore=Math.max(0,1-5.25*Math.abs(y-.103+.073*z));
  const fade=Math.max(0,Math.min(1,(.91-z)*1.39));
  const throat=Math.max(0,Math.min(1,-2.18*y+.34));
  return cheek.lerp(light,throat).lerp(dark,lore*fade).lerp(light,Math.min(1,1.49*brow*fade));
}

function sandpiperBill(ctx){
  const {r,color,tip}=ctx.sp.beak;
  bill(ctx,[
    [-.12,1.06*r,.97*r,0],[.26,.741*r,.69*r,.092*r],[.78,.531*r,.551*r,.429*r],
    [.93,.425*r,.393*r,.615*r],[1,.135*r,.17*r,.819*r],
  ],(u,x,y)=>paint(u>.52&&tip?tip:color).multiplyScalar(y>0?.88:1));
}

export function lapwingBill(ctx){
  const {r,color,tip}=ctx.sp.beak;
  bill(ctx, [
    [-.18,.91*r,1.12*r,0],[.37,.662*r,.627*r,.089*r],[.54,.51*r,.507*r,.131*r],
    [.73,.45*r,.476*r,.177*r],[.926,.348*r,.309*r,.29*r],[1,.129*r,.137*r,.449*r],
  ],(u,x,y)=>paint(u>.62?tip:color).multiplyScalar(y<-.191*r?.7:1));
}

// Give the ducks a broad nail and a thin lower mandible, and the snipe
// a probe of nearly constant width. Coordinates are fractions of bill length.
function bill({ sp, headParts, beakGeometry, at, portrait }, sections, color) {
  const { r, up, forward } = sp.head;
  const { length } = sp.beak;
  const part = headParts.find(p => p.geometry === beakGeometry);
  const g = new CylinderGeometry(1, 1, length, portrait ? 24 : 12, sections.length - 1).rotateX(Math.PI / 2);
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

// The highland grebe's silvery auricular plumes trail from the eye
// across the nape. Use narrow, curved vanes on the rigid cheek.
export function grebeDetails(ctx) {
  const {sp,headParts,at}=ctx,{r,up,forward}=sp.head;
  bill(ctx, [
    [-.18,.0047,.0048,0],[.13,.0031,.0033,.0002],
    [.69,.00185,.00167,.0007],[1,.00035,.00026,.0008],
  ], (u,x,y)=>paint(y<-.001&&u<.85?'#465055':'#111620'));
  const xyz=[],indices=[];
  for(const side of sides)for(let i=0;i<7;i++){
    const v=i/6;
    for(let j=0;j<=4;j++)for(const edge of [-1,0,1]){
      const t=j/4;
      const z=-.371+(.97+.19*Math.sin(i*2.17))*t;
      const y=.146+.062*t+.284*(1-v)*t+.061*edge*(1-t**4);
      const x=.963*Math.sqrt(1-.715*z*z-.9*y*y)+.04*t-.014*Math.abs(edge)-.063*(1-t)**3;
      xyz.push(side*x,y,z);
      if(!j||edge===-1)continue;
      const k=xyz.length/3-1;
      indices.push(k-4,k-1,k,k-4,k,k-3);
    }
  }
  const g=new BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position',new Float32BufferAttribute(xyz,3));
  g.computeVertexNormals();
  headParts.push({geometry:g,matrix:at(0,up,-forward,r),
    paint:(x,y,z,i)=>paint(i%3===1?'#c9c8bf':'#a8aaa5').multiplyScalar(.93+.13*Math.sin(i*.44))});
  sp.tuckedColor=(u,v,rank)=>paint(rank>0?'#727d88':'#596370');
}

export function gullDetails(ctx) {
  bill(ctx, [
    [-.14,.0076,.0085,0],[.19,.006,.0069,.0009],
    [.73,.0049,.0065,.0024],[.932,.003,.0039,.0039],[1,.0006,.0007,.0059],
  ],(u,x,y)=>paint(y<-.004?'#66242c':u>.84?'#843034':'#a33935'));
}

export function duckBill(ctx) {
  const {sp,at,sphere,headParts,solid}=ctx;
  const { color, tip, r, length } = sp.beak;
  const crown=paint(color);
  const pintail=sp.guide===3, stiff=sp.guide===4;
  // Broad-based, pinched at the nares, with a distinct rounded nail.
  bill(ctx, [
    [-.21,.86*r,1.04*r,-.041*r],[.04,.98*r,.864*r,.061*r],
    [.191,.95*r,.61*r,.19*r],[.396,.92*r,.47*r,.306*r],
    [.659,1.084*r,.364*r,.368*r],[.84,1.036*r,.31*r,.403*r],
    [.928,.855*r,.262*r,.474*r],[.983,.526*r,.211*r,.516*r],
    [1,.181*r,.153*r,.55*r],
  ], (u,x,y) => {
    if (u>.966 || (u>.92 && x<.49*r) || (pintail && x<.39*r && y>-.084*r)) return paint(tip);
    const ridge = x>.871*r&&y<-.18*r&&y>-.48*r;
    return crown.clone().multiplyScalar(ridge?.55:y<-.46*r?.66:1+.23*y/r);
  });
  for(const side of sides){
    headParts.push({geometry:sphere(7,4),
      matrix:at(side*.578*r,sp.head.up-sp.head.r*.11+.181*r,-sp.head.forward-sp.head.r*.9-.227*length,
        .094*r,.069*r,.098*length,-.241,.012*side,-side*.72),
      paint:solid(stiff?'#1e293a':'#362e28')});
  }
}

// Buff edges belong to each individual covert and follow it when the
// wing folds. Only a narrow band of reflected green escapes the tertials.
export function duckCoverts(pintail){
  const edge=paint(pintail?'#cfb080':'#a59c86');
  const veil=paint(pintail?'#6a4931':'#4b463d');
  return (u,v,row,s,t)=>{
    if(row<1){
      if(u>.44&&u<.75&&v>.61)return paint(v>.875?'#d5ccb5':pintail?'#304337':'#27524b');
      return paint(pintail?'#4b4038':'#433e38');
    }
    const rim=(s===1?.37:s>.71?.019:0)+(t===0?.184:t===1?.172:.012);
    return veil.clone().lerp(edge,Math.min(1,rim*(pintail?1:.59)));
  };
}

// Retain the species' patch and speculum maps on the folded wing. The
// row of pale-edged feathers over the flank follows its own paint function.
function coverts({sp},color) {
  sp.tuckedColor=(u,v,row)=>{
    if(row<1)return sp.wingColor(u,v);
    return color(1-2*v,2.1*u-.88);
  };
}

export function flexPlumes(sp,head){
  if(sp.plumeVertices){
    // The plumes are the final component of the head. Keep the roots
    // pinned and let the tips flex backwards under gravity in a strike.
    const pos=head.attributes.position,rest=pos.clone();
    const baseY=sp.head.up+.021, baseZ=.73*sp.head.r-sp.head.forward;
    for(let i=pos.count-sp.plumeVertices;i<pos.count;i++){
      const dz=pos.getZ(i)-baseZ,dy=pos.getY(i)-baseY;
      const a=Math.min(1,dz/.128)*.724;
      rest.setY(i,baseY+dy*Math.cos(a)-dz*Math.sin(a));
      rest.setZ(i,baseZ+dz*Math.cos(a)+dy*Math.sin(a));
    }
    head.morphAttributes.position=[rest];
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
  // Continue the frontal shield onto the culmen, following the brow.
  // The pale lower mandible tucks beneath the tip of the upper.
  const pigment=paint(sp.beak.color),shield=paint(sp.shield);
  bill(ctx, [
    [-.20,.0112,.016,-.002],[.11,.0102,.0128,-.001],[.36,.008,.0088,.0011],
    [.746,.0054,.006,.0037],[.932,.003,.0038,.0063],[1,.0006,.0011,.0094],
  ], (u,x,y)=>pigment.clone().lerp(shield,u<.36&&y>.004?.78:0)
    .multiplyScalar(y<-.0048?.65:y<-.002?.89:1));
  headParts.push({
    geometry: sphere(9, 6),
    matrix: at(0, sp.head.up + .0103, -sp.head.forward - .037, .0136, .0235, .0093, .42),
    paint: (x,y,z)=>shield.clone().multiplyScalar(y<-.43?.78:Math.abs(x)>.91?.85:1),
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
  coverts(ctx, (y,z) => paint(z > .5 ? '#30353b' : y > .28 ? '#444953' : '#393f48'));
}

function heronDetails(ctx) {
  const {sp,headParts,at}=ctx;
  // A pair of attenuated white plumes trails down behind the black cap.
  const {up,r,forward}=sp.head;
  const xyz=[],indices=[];
  for(const side of sides){
    for(let j=0;j<=9;j++)for(let i=0;i<5;i++){
      const t=j/9,a=i*2*Math.PI/5;
      const width=.0021*(1-.94*t*t);
      const x=side*(.008+.006*t+.002*Math.sin(5*t));
      const y=.021-.002*t-.039*t*t;
      xyz.push(x+width*Math.cos(a),y+width*Math.sin(a),.73*r+t*(side<0?.119:.129));
      if(!j)continue;
      const k=xyz.length/3-1,m=k+(i===4?-4:1);
      indices.push(k-5,k,m,m,m-5,k-5);
    }
  }
  const g=new BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position',new Float32BufferAttribute(xyz,3));
  g.computeVertexNormals();
  sp.plumeVertices=xyz.length/3;
  headParts.push({geometry:g,matrix:at(0,up,-forward),paint:plain('#fffbed')});
  coverts(ctx, (y,z) => paint(z > .46 ? '#687587' : y > .35 ? '#abb7c5' : '#8995a6'));
  bill(ctx, [
    [-.13,.013,.017,0],[.18,.013,.014,.002],[.5,.01,.01,.006],[1,.001,.001,.014],
  ], (u,x,y) => paint(y > -.006 ? '#19232c' : '#545b5d'));
}

function snipeDetails(ctx) {
  bill(ctx, [
    [-.08,.005,.005,0], [.21,.0036,.0034,.002], [.77,.0026,.0026,.005],
    [.96,.0028,.0031,.006], [1,.0019,.0018,.0066],
  ], u => paint(u > .7 ? '#27221e' : '#715244'));
  ctx.sp.tuckedColor=(u,v,row,t,edge)=>{
    if(row<1)return paint('#49342b');
    const stripe=Math.max(0,1-8*Math.abs(v-.22-.12*u));
    const tip=t===1?.36:edge===1?.27:.056;
    return paint('#4a2d24').lerp(paint('#a55e36'),tip).lerp(paint('#e8bc7b'),stripe*.89);
  };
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
      duckSpots:true, spots:'#462f21',
      headColor(x,y,z) {
        return paint('#c49d72').lerp(paint('#755339'),Math.max(0,Math.min(1,(y+.26)*.91)));
      },
      bodyColor(x,y,z) {
        const back=paint('#896746').lerp(paint('#674b36'),Math.min(1,Math.abs(x)*1.31));
        return paint('#ceb187').lerp(back,Math.max(0,Math.min(1,(y+.21)*2.14+(z+.42)*.27)));
      },
      // A near-black speculum between two buff bars. Leave the outer
      // primaries dark and the folded coverts separately patterned.
      wingColor(u,v) {
        if(u>.6)return paint('#463c34');
        if(v<.32)return paint('#795c3d');
        return paint(v<.43||v>.86?'#dfc18b':'#1d2927');
      },
      tailColor(u,v) { return paint(Math.abs(v-.5) > .31 ? '#dac69f' : '#564333'); },
      detail(ctx) {
        duckBill(ctx);
        ctx.sp.tuckedColor=duckCoverts(true);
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
      tail:{ length:.087, root:.037, tip:.055, curve:.18 },
      eye:'#4d2717', legColor:'#525355',
      duckSpots:false,spots:null,stiffTail:true, headColor:plain('#161a23'),
      bodyColor(x,y,z) {
        return paint('#ab4927').lerp(paint('#603326'),Math.max(0,Math.min(1,y*.72+z*.65)))
          .lerp(paint('#5c4941'),Math.max(0,Math.min(1,(-y-.52)*2.26)));
      },
      wingColor(u,v) { return paint(u > .48 || v > .68 ? '#3c3232' : '#863728'); },
      tailColor(u,v) { return paint(u>.67?'#241e22':'#30282a'); },
      variants:[{}, {
        female:true, beak:{ length:.048, r:.016, flat:true, color:'#625c59', tip:'#362e2c' },
        duckSpots:true,spots:'#3b3027',
        headColor(x,y,z) {
          const dark=Math.abs(y+.032-z*.048)<.113;
          return paint(y > .257 || dark ? '#44312b' : y<-.31?'#b19679':'#9c8064');
        },
        bodyColor(x,y,z) { return paint(y>.236?'#705847':'#907458'); },
        wingColor(u,v) { return paint(u > .5 ? '#46342c' : '#6e533e'); },
      }],
      detail(ctx) {
        duckBill(ctx);
        const { female } = ctx.sp;
        coverts(ctx, (y,z) => paint(z > .43 ? '#45383a' : female ? '#715544' : '#913a22'));
      },
      stance:0, float:.12, tailPitch:1.04, social:[1,3], flush:17, flee:[8,18],
    },
    'night-heron': {
      ...base.lapwing, guide:5, groundProbe:{period:.94,reach:.228,crouch:.78,depth:.001}, zone:'shore', brain:'ground', nocturnal:true, mob:false,
      name:'Black-crowned Night-Heron', local:'Garza nocturna coroninegra', latin:'Nycticorax nycticorax',
      notes:'Watch for a stocky silhouette at dusk. Adults have red eyes, a black cap and pale gray wings. This occasional visitor has been recorded at Llaviucu above the usual range in the guide.',
      length:.59, halfSpan:.54, body:[.092,.101,.16], legHeight:.142, legWidth:.008,
      head:{ r:.053, up:.076, forward:.068, neck:.048 },
      beak:{ length:.091, r:.016, color:'#292b2c', tip:'#121319' },
      wing:{ rootChord:.235, tipChord:.145, sweep:.045, round:.95, inner:.46, camber:.021 },
      tail:{ length:.108, root:.068, tip:.098, curve:.06 },
      eye:'#c82622', legColor:'#dab543', trailingFeet:.52,
      browRows:true, orbitalRing:'#434742',
      headColor(x,y,z) {
        const crown=Math.min(1,Math.max(0,(y-.382+z*.257)*7.3));
        const bare=Math.max(0,Math.min(1,(-z-.44)*3.3))*Math.max(0,1-2.65*Math.abs(y-.123));
        return paint('#e5e5de').lerp(paint('#a8ac81'),bare).lerp(paint('#19212c'),crown);
      },
      bodyColor(x,y,z) { return paint(y > .48 && z > -.56 ? '#182b35' : y > .16 && z > -.24 ? '#a8b1bd' : '#f0ece3'); },
      wingColor(u,v) { return paint(v > .69 || u > .75 ? '#788596' : '#a2afbc'); },
      tailColor:plain('#8992a0'), detail:heronDetails,
      stance:.242, flight:'flapglide', speed:10, wingbeat:3.4, clearance:[5,15],
      gait:'walk', stride:.117, walkSpeed:.23, flush:19, flee:[48,85], social:[1,1], habitat:'shore', visible:215,
    },
    'andean-coot': {
      ...base.grebe, grebe:false, guide:18, zone:'water', brain:'water',
      name:'Andean Coot', local:'Gallareta andina', latin:'Fulica ardesiaca',
      notes:'Look just above the bill for a bare patch called a shield. It can be red, yellow or white on birds sharing a lake. Lobes on the toes help this round-bodied swimmer dive.',
      length:.41, halfSpan:.335, body:[.081,.077,.146], legHeight:.088, legWidth:.007,
      head:{ r:.04, up:.066, forward:.039, neck:.034 },
      ...cootBill('#ffd35a','#c83223'),
      variants:[{}, cootBill('#faf4df','#e9ab2d'), cootBill('#f4eddf','#fff8e8')],
      wing:{ rootChord:.14, tipChord:.083, sweep:.04, round:.7, inner:.44, camber:.011 },
      tail:{ length:.05, root:.033, tip:.06, curve:.14 },
      orbitalRing:'#241f27', eye:'#ae221f', legColor:'#868d4a', trailingFeet:.68,
      headColor(x,y,z) { return paint(y > .24 ? '#252833' : '#191b24'); },
      bodyColor(x,y,z) { return paint(z < -.65 ? '#2c303b' : y > .5 ? '#383c42' : '#4a4e59'); },
      wingColor(u,v) { return paint(v > .92 && u < .55 ? '#c6c9cb' : u > .55 ? '#292b36' : '#404751'); },
      tailColor:plain('#262a31'), detail:cootDetails,
      stance:.055, float:.31, tailPitch:.35, flush:15, flee:[8,16], social:[1,3], visible:195,
    },
    'spotted-sandpiper': {
      ...base.cinclodes, guide:19, groundProbe:{period:.52,reach:.072,crouch:.59,depth:.0006}, zone:'shore', brain:'ground', months:[12,1,2,3,4],
      name:'Spotted Sandpiper', local:'Andarríos coleador', latin:'Actitis macularius',
      notes:'Follow the bobbing tail along a muddy bank. During its December to April visits the breast can be plain white. A pale wedge rises in front of the folded wing.',
      length:.187, halfSpan:.185, body:[.026,.027,.052], legHeight:.047, legWidth:.0025,
      head:{ r:.0175, up:.024, forward:.016, neck:.013 }, beak:{ length:.025, r:.003, color:'#cb9c53', tip:'#302a28' },
      wing:{ rootChord:.068, tipChord:.039, sweep:.04, round:.24, inner:.39, camber:.006 },
      tail:{ length:.04, root:.023, tip:.035, curve:.04 },
      eye:'#392317', legColor:'#bea562',
      browRows:true, orbitalRing:'#c4bca9', headColor:(x,y,z)=>sandpiperFace(x,y,z,true),
      bodyColor(x,y,z) { return paint(y > (z < -.36 && z > -.74 ? .51 : .04) ? '#80674e' : '#fff9ea'); },
      wingColor(u,v) { return paint(v > .62 && v < .83 && u < .77 ? '#f0eadb' : u > .68 ? '#51453d' : '#7b614d'); },
      tailColor(u,v) { return paint(Math.abs(v-.5) > .34 ? '#fff9ee' : '#655144'); },
      detail(ctx) {
        sandpiperBill(ctx);
        ctx.sp.tuckedColor=(u,v,row,t)=>paint(u<.14&&v>.35?'#f7f4ea':
          row<1?'#544638':t===1?'#957956':'#796149');
      },
      // Spotted Sandpipers nod the rump while standing and moving. Keep
      // the bill approximately level through the roll of the trunk.
      teeter(p,t,reduced) {
        const angle=.129*Math.sin(11.42*t+.23*Math.sin(3.27*t))*(reduced?.18:1);
        p.bodyPitch-=angle;
        p.headPitch+=angle*.39;
        p.tailPitch+=angle*.48;
      },
      stance:.06, flight:'flapglide', speed:9, wingbeat:8, clearance:[1,3],
      gait:'walk', stride:.05, walkSpeed:.54, flush:10, flee:[22,55], social:[1,1], visible:90,
    },
    'bairds-sandpiper': {
      ...base.cinclodes, guide:20, groundProbe:{period:.61,reach:.061,crouch:.55,depth:.0018}, zone:'shore', brain:'ground', months:[9,10,11], tailFlick:false,
      name:'Baird’s Sandpiper', local:'Playero de Baird', latin:'Calidris bairdii',
      notes:'Black legs and long folded wings distinguish this small migrant. Search exposed shorelines from September to November. The guide also mentions a possible March passage.',
      length:.175, halfSpan:.192, body:[.024,.025,.047], legHeight:.041, legWidth:.0024,
      head:{ r:.017, up:.022, forward:.014, neck:.013 }, beak:{ length:.022, r:.0026, color:'#262526' },
      wing:{ rootChord:.056, tipChord:.031, sweep:.041, round:.22, inner:.38, camber:.005 },
      tail:{ length:.025, root:.019, tip:.029, curve:.11 },
      eye:'#382218', legColor:'#282628',
      browRows:true, headColor:(x,y,z)=>sandpiperFace(x,y,z,false),
      spots:'#624834',pattern:'streaks',markEnd:-.41,
      bodyColor(x,y,z) {
        return paint(y>.24?'#8f775e':z<-.56?'#cdb697':'#f7f1de');
      },
      wingColor(u,v) { return u > .54 ? paint('#302a27') : scallop(u,v,'#6c5342','#d5b18c'); },
      tailColor:plain('#493d35'),
      detail(ctx) {
        sandpiperBill(ctx);
        ctx.sp.tuckedColor=(u,v,row,t,edge)=>{
          if(row<1)return paint('#3d332e');
          const line=t===1?.611:edge===1?.309:.026;
          return paint('#67503e').lerp(paint('#d7bb94'),line);
        };
      },
      stance:.075, speed:10, wingbeat:10, clearance:[1,5],
      gait:'run', stride:.043, walkSpeed:.64, flush:12, flee:[30,58], social:[1,4], visible:85,
    },
    'andean-snipe': {
      ...base.cinclodes, guide:21, groundProbe:{period:.88,reach:.095,crouch:.57,depth:.028}, zone:'grass', brain:'ground', habitat:'ground', tailFlick:false,
      name:'Jameson’s Snipe', local:'Becasina de Jameson', latin:'Gallinago jamesoni',
      notes:'Watch the tussocks for a long straight bill and buff stripes down the back. The bird often stays crouched among the grass until a close approach sends it into flight.',
      length:.29, halfSpan:.221, body:[.045,.05,.077], legHeight:.056, legWidth:.0036,
      head:{ r:.028, up:.031, forward:.019, neck:.023 },
      beak:{ length:.07, r:.005, color:'#625546', tip:'#312928' },
      wing:{ rootChord:.107, tipChord:.069, sweep:.033, round:.64, inner:.43, camber:.009 },
      tail:{ length:.041, root:.032, tip:.041, curve:.19 },
      eye:'#553524', legColor:'#706954',
      browRows:true, spots:'#71432e',pattern:'bars',markEnd:.71,
      headColor(x,y,z) {
        const stripe=Math.abs(x)<.211&&y>.54;
        const brow=Math.abs(y-.373+.112*z)<.113;
        const cheek=Math.abs(y+.084+.167*z)<.124;
        return paint(stripe||brow?'#d3af73':cheek?'#8d603f':y<-.217?'#bb945d':'#493126');
      },
      bodyColor(x,y,z) {
        if(y<-.15)return paint('#c69765');
        const stripe=Math.max(0,1-6.54*Math.abs(Math.abs(x)-.44));
        return paint('#533021').lerp(paint('#efc785'),stripe);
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
      wingColor(u,v) {
        const tip=u<.47 && v>.925;
        return paint(tip ? '#cccac4' : u>.58 ? '#242329' : '#454044');
      },
      tailColor(u,v) { return paint(u > .87 && Math.abs(v-.5) > .32 ? '#ddd6ca' : '#29272d'); },
      detail(ctx) {
        ctx.sp.tuckedColor=(u,v,row,end)=>paint(
          row>0 && row<3 && end>.92 && v>.24 ? '#cbc6bd' : u>.48 ? '#242329' : '#3a3539');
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
        coverts(ctx, (y,z) => paint(z > .38 ? '#12191e' : y > .18 ? '#2e4045' : '#1b222a'));
      },
      stance:.19, tailPitch:.37, speed:10, wingbeat:14, clearance:[.7,2.7],
      gait:'hop', stride:.088, walkSpeed:.36, flush:9, flee:[20,52], social:[1,2], visible:75,
    },
  };
  for (const bird of Object.values(birds)) {
    bird.waterForm=true;
    bird.webbed=!!bird.beak.flat;
    bird.finishGeometry = primaries;
    bird.hingeOnly = true;
  }
  return birds;
}
