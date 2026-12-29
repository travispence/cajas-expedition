import {tau,up,radial,along,mix,offset,curve,frame,velvet,blend,blade,randomStream} from './shrub-shoots.js';

// Cross-sections fan around the true opening. A pointed sepal and a
// cupped petal bend independently even when they spring from one tube.
function limb(m,p,axis,dir,r,w,h,flare,pigment,edge,shape='petal',steps=m.high?6:3){
  const side=axis.clone().cross(dir);
  const round=shape==='disc',broad=round||shape==='petal',n=m.high&&steps>3?5:3;
  m.sheet(steps,n,4,t=>{
    const a=offset(p,axis,h*t).addScaledVector(dir,r+flare*(.35*t+.65*t*t));
    const breadth=w*(round?.053+Math.sin(Math.PI*(.12+.88*t))**.57*(.73+.48*t):broad?(.33+.73*Math.sin(Math.PI*(.13+.87*t))**.64)*(1-.63*t**9):(.72+.5*Math.sin(Math.PI*t))*(1-.98*t**1.6));
    const tone=blend(pigment,edge,t);
    return u=>{
      const point=offset(a,side,breadth*(u+.11*t*t*Math.sin(5*dir.z)));
      point.addScaledVector(dir,-w*(broad?.47:.26)*u*u*(1-.61*t)+w*t*t*u*.18*Math.cos(dir.x*8));
      point.addScaledVector(axis,-(round?.46:broad?.29:.1)*h*t*u*u*.5);
      m.vertex(point,tone,(1-.16*Math.abs(u))*(.81+.31*t));
    };
  });
}

// Four ridges over the ovary, then a continuous flaring, open hypanthium.
// The pollinator station in the old model is at the petal tips, 22 mm
// beyond the old 'lip'. Keep the station and shorten the tube from above.
function fuchsia(m,start,angle,flowers){
  const out=radial(angle),axis=radial(angle,-.61).normalize();
  const original=offset(start,out,.029).addScaledVector(up,-.034);
  const mouth=offset(offset(original,axis,.055),axis,.022);
  flowers.push(mouth);
  const side=frame(axis),high=m.high;
  const end=offset(mouth,axis,-.011);
  // The old attachment was 55 mm from the ovary. Carry the young
  // branch outward to an axil, leaving a short, drooping pedicel.
  // Keep the outer 14 mm of the mouth on the original feeding axis.
  const upturn=side(.23*Math.cos(5*angle));
  const rise=.0042+.0015*Math.sin(angle*7+.2);
  const tubeAt=d=>offset(end,axis,d-.046)
    .addScaledVector(upturn,rise*Math.max(0,1-d/.032)**2);
  const base=tubeAt(0),first=along(base,tubeAt(.0021));
  const stalk=offset(base,first,-.0077);
  const axil=mix(start,stalk,.63).addScaledVector(up,.0021);
  const crook=mix(axil,stalk,.51).addScaledVector(out,.003).addScaledVector(up,.0024);
  const shoulder=mix(start,axil,.47).addScaledVector(up,.0029)
    .addScaledVector(side(1.57),.0034*Math.cos(angle*3.8));
  m.sweep([[start,.00149,0x943338],[shoulder,.00124,0xa23d44],[axil,.00143,0x97313b]],high?7:4,7);
  const rand=randomStream(43977+angle*1913);
  for(let i=0;i<3;i++){
    blade(m,'fuchsia',axil,angle+.46+tau*i/3,.038+.006*rand(),.42+.29*rand(),0x768840,false,rand);
  }
  const crookAt=t=>curve(axil,crook,stalk,t);
  m.sweep([[axil,.00091,0x903338],[crookAt(.29),.00068,0xae3941],
    [crookAt(.58),.00059,0xc2404d],[crookAt(.83),.00061,0xba3647],[stalk,.00087,0x9c2935]],high?7:4,7);
  m.sweep([[stalk,.00084,0x843c32],[offset(stalk,first,.0013),.00126,0x943f38],
    [offset(stalk,first,.0034),.00153,0xa4393d],[offset(base,first,-.00137),.00137,0xb4253b],
    [base,.00119,0x9c123c]],high?16:6,5,angle,.145);
  const n=high?20:8;
  m.sweep([[base,.00117,0xa51a45],[tubeAt(.00152),.00187,0xc62351],
    [tubeAt(.0032),.00195,0xc2294b],[tubeAt(.0061),.00156,0xcc1941],
    [tubeAt(.0108),.00153,0xd01a49],[tubeAt(.019),.00189,0xd81746],
    [tubeAt(.026),.00235,0xe11f50],[tubeAt(.032),.00294,0xec2c53],
    [tubeAt(.0395),.00364,0xf63156],[end,.0046,0xf84b63]],n,5,angle,.038,4,side(angle));
  velvet(m,stalk,base,.00126,.0014,78,.00043,0x9f6136,0xefcc9c,angle);
  velvet(m,crookAt(.29),crookAt(.83),.00069,.00058,47,.00044,0xad6b44,0xf4d9b5,angle*7);
  m.sweep([[end,.0046,0xff6561],[offset(end,axis,.00015),.00412,0xef4940],
    [offset(end,axis,-.0013),.00388,0xc92633],[offset(end,axis,-.004),.00339,0x891228],
    [offset(end,axis,-.014),.00184,0x470814],[offset(end,axis,-.0146),.00019,0x541023]],
    n,5,angle,.038,4,side(angle));
  for(let i=0;i<4;i++){
    const a=i*tau/4+angle;
    limb(m,end,axis,side(a),.00446,.00244,.0139+Math.sin(a+angle)*.0023,.0104+.0031*Math.sin(a+.7),0xe7264b,0xff7859,'sepal',high?8:3);
    limb(m,end,axis,side(a+tau/8),.0041,.00554,.0119+.0014*Math.sin(5*a),.0037+.0015*Math.cos(7*a),0xa71332,0xf94368,'disc',high?9:4);
  }
  for(let i=0;i<8;i++){
    const a=i*tau/8+angle+.12;
    const root=offset(end,axis,-.00088).addScaledVector(side(a),.00401);
    const anther=offset(end,axis,i%2?.0088:.0125).addScaledVector(side(a+.19),i%2?.00323:.00479);
    const bow=mix(root,anther,.42).addScaledVector(side(a-.31),-.00063);
    m.sweep([[root,.00029,0xc6263e],[bow,.000224,0xe93249],[anther,.00017,0xff7070]],high?5:3);
    // Cream, oblong, in two ranks. One longitudinal groove between
    // the paired pollen sacs. Keep the centre clear for the visitor.
    const through=along(bow,anther).addScaledVector(side(a-.56),.27).normalize();
    const at=d=>offset(anther,through,d);
    m.sweep([[at(-.00159),.000014,0xd48c4d],[at(-.00105),.00072,0xe9b36c],
      [at(.00056),.00078,0xffe8ac],[at(.00145),.00058,0xfff4bf],
      [at(.0018),.000013,0xffe1a8]],high?8:4,0,angle,.17,2);
  }
  const below=side(Math.PI+.22*Math.sin(angle));
  const stigma=offset(end,axis,.0187).addScaledVector(below,.00384);
  const centre=offset(end,axis,-.01439);
  const turn=offset(end,axis,.0102).addScaledVector(below,.00254);
  m.sweep([[centre,.00052,0x920f29],[end,.00041,0xd81733],[turn,.00036,0xeb394c],
    [stigma,.00032,0xe83848]],high?6:3);
  const cap=d=>offset(stigma,along(turn,stigma),d);
  m.sweep([[cap(-.00138),.00034,0xdc193a],[cap(-.00071),.00094,0xe02136],
    [stigma,.00122,0xf44541],[cap(.00093),.00098,0xff7158],
    [cap(.00122),.00053,0xf43d33],[cap(.00119),.000014,0xd63c33]],high?12:6,0,angle,.144,4);
}

function ribes(m,start,angle,flowers){
  // Freire-Fierro (2002), p.14 and table 2. Keep the stalk of a
  // terminal shoot separate from the shorter, hanging raceme. Its lower
  // open flower still serves the original fifth station exactly.
  const form=m.form??0;
  const random=randomStream(18531+form*422397+angle*37919);
  const nFlowers=6+Math.floor(random()*4),visit=nFlowers-(random()<.39?3:2);
  const across=radial(angle+tau/4),out=radial(angle);
  const side=.0083*(2*random()-1);
  const drop=.034+random()*.0073;
  const bottom=offset(start,up,-.085).addScaledVector(out,.016);
  const old=mix(start,bottom,.2+.16*4);
  const base=offset(start,up,-drop).addScaledVector(out,.016+random()*.006).addScaledVector(across,side);
  const joint=mix(start,base,.43).addScaledVector(up,.0069).addScaledVector(out,.004);
  const crown=mix(joint,base,.61).addScaledVector(across,side*.71);
  m.sweep([[start,.00151,0x88442d],[joint,.00112,0x963c2a],[crown,.00148,0x96442f],[base,.00099,0xbb564c]],m.high?7:4,7);
  blade(m,'ribes',joint,angle+.52,.026,.48,0x486335,true,random);
  blade(m,'ribes',crown,angle-2.09,.023,.27,0x657332,true,random);
  const rings=[[base,.00091,0x8d3c31]];
  const lean=.0014+.0036*random();
  const ending=offset(old,up,-.0051*(nFlowers-1-visit)).addScaledVector(across,side*.33);
  for(let i=0;i<nFlowers;i++){
    const target=i===visit;
    const t=(i+1)/nFlowers;
    const f=(i+1)/(visit+1);
    const from=i<=visit?mix(base,old,f):mix(old,ending,(i-visit)/(nFlowers-1-visit));
    from.addScaledVector(across,lean*Math.sin(Math.PI*f)).addScaledVector(out,.0037*Math.sin(Math.PI*f));
    const bearing=angle+(i-visit)*2.4+(target?0:random()*.38-.19);
    const axis=radial(bearing,target?-.55:-.21-.91*t-.22*Math.sin(bearing)).normalize(),normal=frame(axis);
    const mouth=target?offset(offset(old,axis,.009),axis,.01):offset(from,axis,.0124+.0045*random());
    if(target)flowers.push(mouth);
    const cup=offset(mouth,axis,-.0081);
    const size=target?.99:.79+.21*random()-.12*t**5;
    rings.push([from,.00083-.00038*t,blend(0x90482f,0xd25e59,t)]);
    const r=.00321*size,n=m.high?(target?20:15):10;
    const elbow=mix(from,cup,.52).addScaledVector(up,.0022+.0012*Math.sin(i+angle));
    const stalk=[[from,.00074,0x9e4135]];
    if(m.high)stalk.push([curve(from,elbow,cup,.28),.00049,0xc24936]);
    stalk.push([curve(from,elbow,cup,.63),.00046,0xc6504b],[cup,.00078,0xcf4444]);
    m.sweep(stalk,m.high?5:3);
    if(m.high){
      velvet(m,stalk[stalk.length-2][0],cup,.00045,.0008,16,.00042,0xbd6b41,0xffc79b,bearing);
      velvet(m,from,rings[rings.length-2][0],.00061,.00073,24,.00064,0xab5e26,0xfce5bb,bearing);
      limb(m,from,axis,normal(2.86),.00028,.00117,.005,.0016,0x8c3f20,0xba8634,'bract',3);
    }
    if(i===nFlowers-1){
      m.sweep([[cup,.0008,0xb24843],[offset(cup,axis,.0016),r*.89,0xe86465],
        [offset(cup,axis,.0051),r,0xe44852],[offset(cup,axis,.0068),r*.56,0xf3504e],
        [offset(cup,axis,.0077),r*.11,0xe3915e]],m.high?20:6,5,bearing,.086,5);
      if(m.high)for(let j=0;j<5;j++){
        const out=normal(1.257*j+bearing);
        limb(m,offset(cup,axis,.00538),axis,out,r*.988,.00102,.00274,-r*.92,0xe94c44,0xee8d4a,'sepal',3);
      }
      continue;
    }
    // The salmon colour belongs to the calyx. Tiny pale tips between the
    // lobes are the petals. Model a staminate flower with its stamens
    // prominent. Keep the amber interior open down to the nectar cup.
    const ripe=(1-t)*.47+.16*Math.sin(angle+form)+.32*random();
    const salmon=blend(0xf17668,0xe33449,.23+ripe*.81);
    const honey=blend(0xffdf6b,0xf6a027,ripe);
    const centre=angle+form*.84+i*.57;
    m.sweep([[cup,.00072,0x9c3c35],[offset(cup,axis,.0013),r*.71,0xcf3943],
      [offset(cup,axis,.0021),r*.78,0xe05345],[offset(cup,axis,.0047),r*.69,salmon],
      [offset(cup,axis,.0067),r*.89,blend(salmon,0xfd963e,.36)],[mouth,r,0xffa548],
      [offset(mouth,axis,.00006),r*.91,honey],[offset(mouth,axis,-.0022),r*.7,0xffc245],
      [offset(mouth,axis,-.0037),r*.54,0xed9327],[offset(mouth,axis,-.0048),r*.12,0x772b10],
      [offset(mouth,axis,-.0051),r*.014,0x692713]],n,5,centre,.055,5,normal(centre));
    velvet(m,offset(cup,axis,.0026),mouth,r*.73,r*.91,32,.00047,0xea7555,0xffe7b3,angle+i);
    for(let j=0;j<5;j++){
      const spread=ripe*.86+.21*random();
      const a=(j+.5)*tau/5+centre;
      const sepal=normal(a);
      // Adjacent lobes separate above one continuous rim. Their first
      // vertices run around the exact last outward ring, even in low LOD.
      const height=.00168+.00028*Math.sin(a);
      const flare=.00109+.00134*spread;
      m.sheet(m.high?(target?7:4):3,n/5+1,4,t=>{
        const q=1-.986*t**1.34;
        const tone=blend(0xffa548,honey,.17+.78*t);
        return u=>{
          const az=a+u*tau*.1*q+.078*t*t*Math.sin(a+1);
          const ridge=.055*Math.cos(5*(az-centre))*(1-t)**3;
          const radius=r*(1+ridge)+flare*t*(.49+.51*t+.27*u*u);
          const p=offset(mouth,normal(az),radius)
            .addScaledVector(axis,height*t*(1-.23*u*u-.43*spread*t**3));
          m.vertex(p,tone,1.04+.21*t-.16*Math.abs(u));
        };
      });
      if(m.high){
        const inside=offset(mouth,axis,-.00032);
        limb(m,inside,axis,normal(a+.628),r*.88,.00052,.00104+.00022*Math.cos(a),-.00058,0xf7a442,0xfff7b2,'disc',3);
        const filament=offset(mouth,axis,-.00102).addScaledVector(sepal,r*.85);
        const anther=offset(mouth,axis,.00049+.00021*Math.sin(a)).addScaledVector(normal(a+.12),r*.61);
        m.tube(filament,anther,.00013,.000096,0xe8821e,0xffdb72,4);
        const upright=along(filament,anther).addScaledVector(sepal,.21).normalize();
        m.sweep([[offset(anther,upright,-.00023),.00012,0x9e5012],[anther,.00027,0xf49d25],
          [offset(anther,upright,.00027),.00023,0xffdc75],[offset(anther,upright,.00039),.00005,0xffed91]],target?7:4,0,a,.21,2);
      }
    }
  }
  m.sweep(rings,m.high?6:4);
}


// Twin red cups clasping the dark overlapping petals. The youngest
// buds remain closed. Each pedicel carries its own pair of bracts.
function brachyotum(m,start,angle,flowers){
  const out=radial(angle),side=radial(angle+tau/4);
  for(const sign of [-1,1]){
    const from=offset(start,side,sign*.014).addScaledVector(up,-.015);
    const axis=out.clone().addScaledVector(side,sign*.15).addScaledVector(up,-.65).normalize();
    const mouth=offset(from,axis,.020),basis=frame(axis);
    flowers.push(mouth);
    // Let the pedicel approach the ovary from behind, tangent to the
    // flower axis. It can rise above the axil before hanging down.
    const elbow=offset(start,side,sign*.0116).addScaledVector(up,.003+.0047*Math.sin(angle*3+sign))
      .addScaledVector(out,-.0017);
    const hook=offset(from,axis,-.0098).addScaledVector(up,.0049).addScaledVector(side,sign*.00186);
    const joints=[],steps=m.high?9:5;
    for(let j=0;j<=steps;j++){
      const t=j/steps;
      const p=mix(curve(start,elbow,hook,t),curve(elbow,hook,from,t),t);
      joints.push([p,.00072+.00016*Math.cos(5*t)+.00072*t**8,blend(0x833538,0xbd304d,t)]);
    }
    m.bristles(angle*61311+sign,62,axis,null,.00073,0xc88672,0xffddc6,()=>m.sweep(joints,m.high?7:4,7));
    m.bead(offset(from,axis,.00059),axis,.00231,.00219,0x70242b,0x411327,m.high?6:4);
    const shoulder=offset(from,axis,.0044),waist=offset(from,axis,.0095);
    const centre=offset(from,axis,.0146);
    const size=.95+.069*Math.cos(angle+sign);
    const radius=.00525*size,n=m.high?16:8;
    m.bristles(6507+angle*8439+sign,71,axis,null,.00088,0xf8c8a7,0xffecdf,()=>m.sweep([[from,.00174,0x922b3b],[offset(from,axis,.0017),radius*.64,0xb02b45],
      [shoulder,radius*.92,0xae2433],[waist,radius*.864,0xaf203f],
      [centre,radius*.68,0x4c1636]],m.high?12:n,5,angle,.083,4));
    for(let j=0;j<4;j++){
      const turn=angle+tau*j/4+sign*.21;
      const d=basis(turn);
      // Follow the four creases in the red cup. A broader, irregular
      // tip reveals the dark inner corolla between adjacent sepals.
      const tangent=axis.clone().cross(d);
      const span=.0106+.0018*Math.sin(turn+sign*angle);
      m.bristles(2051+(turn+angle)*12573,75,axis,d,.00094,0xf2baa7,0xffefdf,()=>m.sheet(m.high?7:3,m.high?5:3,4,t=>{
        const h=4*t*(1-t);
        const centre=offset(shoulder,axis,span*t).addScaledVector(d,radius*(.88+.29*h+.032*t));
        return u=>{
          const edge=Math.abs(u);
          const point=offset(centre,tangent,u*radius*(.62+.29*h-.50*t*t));
          point.addScaledVector(d,-u*u*radius*(.32+.16*h)).addScaledVector(axis,-.00163*edge*t);
          m.vertex(point,blend(0xa92342,0xe73e60,t),1.04-.29*edge+.135*h);
        };
      }));
      // Four petals curve around one another. One margin rides over
      // the next petal and the other lies just inside its neighbour.
      const lift=.00053*Math.cos(4*turn+angle*3+j*1.88);
      const hue=blend(0x520e33,0x481933,.52+.44*Math.cos(3*turn+angle));
      m.sheet(m.high?6:4,m.high?7:4,4,t=>{
        const z=.01045*t+lift*t*t;
        const r=radius*(.802-.29*t-.097*t*t+.056*Math.sin(3.9*t));
        const rose=blend(0x8d224c,hue,Math.min(1,t*1.3));
        return u=>{
          const edge=Math.abs(u);
          const a=.96*u+.084*u*(1-t)+.118*t*t+.03*Math.sin(4.7*t+turn);
          const rad=basis(turn+.59+a);
          const span=r*(.986+.072*u+.034*Math.cos(a*4.5)+.035*t*t*Math.cos(turn));
          const height=z-t*t*edge*edge*(.00048+.00062*edge)+.00011*t*u;
          const p=offset(waist,axis,height).addScaledVector(rad,span);
          const shade=blend(rose,u>0?0x782443:0x210e26,edge**4*.72);
          m.vertex(p,shade,(.64+.35*Math.sin(3.42*t))*(1-.23*u));
        };
      });
    }
    // Eight equal stamens sit just behind the overlapping lobes. Start
    // each on the inside of the cup, out of the central probing path.
    if(m.high)for(let j=0;j<8;j++){
      const phase=Math.PI+.34*Math.sin(angle*3+sign)+(j+.5)*tau/8;
      const d=basis(phase),side=basis(phase+.5*Math.PI);
      const at=(z,r,bend=0)=>offset(mouth,axis,z).addScaledVector(d,r).addScaledVector(side,bend);
      const tip=-.00161+.00079*Math.cos(3*phase+sign)+.00017*Math.sin(phase*5+angle);
      const r=.00153+.00014*Math.sin(phase*4+sign);
      const tint=blend(0xb15833,0xffc675,.58+.26*Math.sin(phase*2+angle+sign));
      m.sweep([[at(-.0121,.00368),.000174,0x6b152b],[at(tip-.00182,.00185,.00019),.00013,0xbc5863],
        [at(tip-.00141,r+.00029,.00017),.000304,0xa84331],
        [at(tip-.00048,r+.00014,.00011),.000301,tint],
        [at(tip-.00006,r,.00003),.000209,0xf4b871],
        [at(tip,r),.000105,0xffd895],[at(tip-.00016,r+.00005),.000073,0x621b1a]],6,0,phase,.092,2);
    }
    const style=basis(Math.PI+.34*Math.sin(angle*3+sign));
    const at=(z,r)=>offset(mouth,axis,z).addScaledVector(style,r);
    m.sweep([[at(-.0121,.00364),.00024,0x6d2234],[at(-.0051,.00132),.00021,0xb53055],[at(-.00064,.00122),.00019,0xd53767],
      [at(.00121,.00153),.00018,0xeb608a],[at(.00263,.00213),.00017,0xe87285],
      [at(.00286,.00222),.00025,0xcc4766],[at(.003,.00226),.000226,0xf1918e],
      [at(.00311,.00228),.00001,0xffb095]],m.high?6:4);
  }
}

// The broad terminal spray develops from the base upwards. A knot of
// closed buds remains above the outer ring of long, exserted styles.
function oreocallis(m,start,angle,flowers){
  const top=offset(start,up,.113);
  const axis=radial(angle,-.29).normalize();
  const station=mix(start,top,.07+.1*3);
  const mouth=offset(station,axis,.045+Math.sin(12)*.004);
  flowers.push(mouth);
  // One invariant low station serves the feeding bird. The inflorescence
  // then leans out over it. Upper buds share the actual rachis.
  const reach=radial(angle+.81);
  const bow=offset(mix(start,top,.70),reach,.007);
  const peak=offset(top,reach,.017+.006*Math.sin(angle));
  const centre=t=>t<.37?mix(start,station,t/.37):t<.70?
    mix(station,bow,(t-.37)/.33):mix(bow,peak,(t-.70)/.30);
  m.sweep([[start,.00495,0x7d4c2b],[station,.0041,0xa85445],
    [bow,.0034,0xd28475],[peak,.00174,0xebbaa6]],m.high?9:5,7);
  for(let i=0;i<35;i++){
    const t=i/35,k=i===12;
    const bearing=k?angle:angle+(i-12)*2.39996+.134*Math.sin(i*3);
    const rise=-.15+1.64*t+.4*Math.cos(angle+i*4);
    const dir=k?axis:radial(bearing,rise).normalize();
    const from=k?station:centre(.06+.91*t+.008*Math.sin(i+angle));
    const bud=i>24;
    const size=k?.045:.039+.016*Math.sin(t*3.4)+.006*Math.sin(i*13+angle);
    const end=k?mouth:offset(from,dir,size*(bud?1-.32*t:1));
    const bend=mix(from,end,.53).addScaledVector(up,k?-.005:-.0083)
      .addScaledVector(radial(bearing+tau*.25),.0058*Math.sin(i*4+angle));
    const mid=curve(from,bend,end,.54);
    const colour=blend(0xe38482,0xd94c74,.64*t+.13*Math.sin(i*8));
    const ivory=blend(0xfff1df,0xef80a5,t*.83);
    const sides=m.high?7:4;
    const base=frame(dir);
    const facing=radial(bearing);
    // An angled basal bract holds each flower and breaks up the
    // continuous surface of the rachis.
    limb(m,from,up,facing,.002,.00266,.0052+.003*t,.0032,0x874326,0xd18862,'bract',m.high?4:2);
    if(bud){
      m.sweep([[from,.00152,0xbc5457],[mid,.00227,colour],[offset(end,dir,-.004),.00341,colour],
        [end,.00309,ivory],[offset(end,dir,.00227),.00039,ivory]],sides,5,bearing,.082,4);
      continue;
    }
    const radius=k?.00382:.00188;
    m.sweep([[from,.00153,0x9d3b39],[curve(from,bend,end,.21),.00128,0xc95765],
      [mid,.00159,colour],[curve(from,bend,end,.78),radius*.79,colour],
      [curve(from,bend,end,.94),radius*.87,ivory],[end,radius,ivory]],sides,5);
    if(m.high){
      // The light pink cut edge rolls back into the darker throat.
      m.sweep([[end,radius,ivory],[offset(end,dir,-.00006),radius*.77,0xffc0ad],
        [offset(end,dir,-.0048),radius*.39,0xbd4e44]],sides);
    }
    for(let j=0;j<4;j++){
      const normal=base(bearing+j*tau/4);
      const start=offset(end,normal,radius*.91);
      const curl=offset(start,dir,.0061).addScaledVector(normal,.0043);
      const back=offset(start,dir,-.0054+.0024*Math.sin(j+i)).addScaledVector(normal,.0065);
      const tangent=normal.clone().cross(dir);
      m.sheet(m.high?4:2,2,4,t=>{
        const p=curve(start,curl,back,t);
        return u=>m.vertex(offset(p,tangent,(.00139-.00066*t)*u),
          blend(ivory,0xd37074,t),1+.094*u);
      });
    }
    const normal=base(.18+.47*Math.sin(bearing));
    const root=offset(end,normal,radius*.79);
    const hook=offset(root,dir,.020).addScaledVector(normal,.0076);
    const last=offset(root,dir,.012).addScaledVector(normal,.023+.006*Math.sin(bearing));
    const high=curve(root,hook,last,.9);
    m.sweep([[root,.00048,0xfbb69c],[curve(root,hook,last,.37),.00039,ivory],
      [curve(root,hook,last,.64),.00042,ivory],[high,.00044,0xffefcb],[last,.00078,0xf2bf71]],m.high?5:3);
  }
}

export const blossom={fuchsia,ribes,brachyotum,oreocallis};
