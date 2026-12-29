// Higher resolution skins for the four local montane plants. Build-time only.
// The plant owns all attachment points and flower stages. This stream is used
// only for torsion, folds, pigments and small appendages.
import {randomStream,radial,tau,golden,v} from './mesh.js';
import {bellAnther} from './plants.js';
const {sin,cos,PI}=Math;
const across=a=>radial(a+PI/2,1);

// Connected rows keep normals continuous down a leaf. Vertices either side
// of its axis stay together as the angle and fold change.
function blade(m,base,tip,rows,slices,section){
  const first=m.point(...base);
  let previous;
  for(let i=1;i<rows;i++){
    let row;
    for(let k=0;k<=slices;k++){
      const n=m.point(...section(i/rows,2*k/slices-1,i,k));
      if(k===0)row=n;
      else if(i===1)m.idx.push(first,n-1,n);
      else m.quad(previous+k-1,n-1,n,previous+k);
    }
    previous=row;
  }
  const end=m.point(...tip);
  for(let k=0;k<slices;k++)m.idx.push(previous+k,end,previous+k+1);
}

function cylinder(m,rings,sides,sample){
  for(let i=0;i<=rings;i++){
    let start;
    for(let k=0;k<sides;k++){
      const p=m.point(...sample(i/rings,k*tau/sides,i,k));
      if(!k)start=p;
      if(!i)continue;
      const nx=start+(k+1)%sides;
      m.quad(p-sides,nx-sides,nx,p);
    }
  }
}

function fern(m,rng){
  // The main rachis follows the original frond. The pinna is pinnatifid:
  // alternating sinuses stop just short of the costa. The underside bears
  // sori on a subset of the older leaves. No genus is implied.
  m.pinna=(base,a,b,size,t,j,sign,light,next)=>{
    const end=base.clone().add(radial(b,size,(.49-t)*size*.68));
    const axis=end.clone().sub(base),forward=axis.clone().normalize();
    const side=across(b);
    const tilt=sign*(.33-.66*t+(.5-rng())*.38);
    side.applyAxisAngle(forward,tilt);
    const normal=forward.clone().cross(side).normalize();
    const width=.013*(1.25-t*t),curl=.3+rng()*.33;
    const pigment=j<3?0x436e39:j>9?0x89aa42:0x598b40;
    const count=Math.round(1.6+size*33),n=count*3+3;
    const fertile=j<6&&j%2===0&&t<.77;
    const origin=base.clone().lerp(next,sign<0?.035:.14);
    const sori=[],midrib=[];
    blade(m,[origin,pigment,light*.48],[end,pigment,light*.9],n,2,(f,u,i,k)=>{
      const shape=Math.sin(PI*f)**.5*(1.19-.39*f);
      const section=width*shape;
      const offset=k!==1;
      const notch=offset&&i%3===0;
      const wing=offset&&i%3===1;
      const depth=.47+.23*sin(i*.7+j*2.03);
      const taper=.075+.58*f;
      const z=offset?notch?depth:wing?.91:1:0;
      const lean=offset?notch?-.1:wing?.15+.59*taper:.08+.62*taper:0;
      const bend=sin(PI*f);
      const p=origin.clone().lerp(end,f)
        .addScaledVector(normal,width*bend*(.77+.16*u*u+.22*sin(4*f)*u))
        .addScaledVector(side,section*u*z+(curl-.45)*width*bend)
        .addScaledVector(forward,section*(lean+.045*u));
      if(k===1)midrib.push(p);
      if(fertile&&i%3===2&&f>.13&&f<.8){
        if(k===0)sori.push(p);
        if(k===1)sori.at(-1).lerp(p,.54);
        if(k===2)sori.push(p.clone().lerp(midrib.at(-1),.54));
      }
      return [p,offset?pigment:0x79a446,light*(!offset?1.1:notch?.69:wing?.95:.82)];
    });
    const vein=[origin,...midrib,end];
    for(let i=1;i<vein.length;i+=4){
      const q=vein[Math.min(i+3,vein.length-1)];
      m.stem(vein[i-1],q,.00105-.00062*i/n,.00088-.00071*i/n,0x94b253,3,light*.91);
    }
    for(const p of sori){
      const point=p.clone().addScaledVector(normal,-.00132);
      m.stem(p,point,.00174,.00017,0xa37637,4);
    }
  };
  m.scale=(base,a,t,j)=>{
    if(t>.176)return;
    const b=a+golden*t*17;
    for(let d=-1;d<=1;d++){
      const angle=b+d*1.8+rng()*.77;
      m.leaf(base,angle,.007+(.36-t)*.01,.012+.011*rng(),.0026,j%2?0x865432:0x95642c,.52+1.6*t);
    }
  };
  m.fiddlehead=coil=>{
    const root=v(0,-.02,0),top=coil(0);
    const shaft=t=>root.clone().lerp(top,t).add(radial(.7,.026*sin(PI*t)))
      .addScaledVector(across(.7),.014*sin(PI*t*2));
    for(let k=1;k<=19;k++){
      const t=k/19,q=shaft(t);
      for(let side=-1;side<=1;side+=2){
        const length=.018+.022*t*t;
        const a=.7+side*(1.14+.65*rng());
        const young=t>.48;
        m.leaf(q,a,length*(.16+.3*t),length*(.5+.4*rng()),.0035,young?0xbacc68:0x956f3f,.84);
        if(young)m.leaf(q,a-.4,length*.29,length*.56,.0045,0x8eb04a,.94);
      }
    }
    // Carry the same tube from the curved stipe through the entire coil.
    // Independent rings showed a collar at the start of the spiral.
    cylinder(m,75,8,(_,b,i)=>{
      const grow=Math.min(1,i/19);
      const t=Math.max(0,(i-19)/56);
      const a=t*10.4;
      const outward=radial(.7,cos(a),sin(a));
      const r=.0056-.003*t+.0035*(1-grow);
      const p=i<19?shaft(grow):coil(a);
      return [p.addScaledVector(across(.7),r*sin(b)).addScaledVector(outward,r*cos(b)),
        cos(b)>.24?0xa7c350:0xc1d56d,.48+.75*grow-.33*t+.14*sin(b)];
    });
    let p=top;
    for(let i=1;i<=40;i++){
      const f=i/40,t=f*10.4,q=coil(t);
      for(const sign of [-1,1]){
        const mid=p.clone().lerp(q,.5);
        const out=across(.7).multiplyScalar(sign*.0085*(1-.65*f));
        const toward=q.clone().sub(p);
        const away=radial(.7,cos(t),sin(t));
        const tip=mid.clone().addScaledVector(out,1.32).addScaledVector(toward,1.27)
          .addScaledVector(away,.0057*(1-f)*(.69+.31*rng()));
        blade(m,[mid,0xa2bc56,.72],[tip,0xe7e697,1.39],4,2,(s,u)=>{
          const arc=sin(PI*s);
          return [mid.clone().lerp(tip,s).addScaledVector(away,.0051*arc)
            .addScaledVector(toward,u*.53*arc),u?0x9cc652:0xd4df75,1.14+.17*cos(t)];
        });
      }
      p=q;
    }
  };
}

export function montaneSurfaces(m,id,variant){
  const rng=randomStream(9327+variant*17117);
  if(id==='forest-fern')return fern(m,rng);
  simpleLeaves(m,rng,id);
  if(id==='vallea')m.bell=hangingBell;
  if(id==='salvia')m.sageFlower=(...args)=>sageFlower(m,rng,...args);
  if(id==='barnadesia')m.thistleHead=(...args)=>thistleHead(m,rng,...args);
}

// Hold the root, tip and width of each original blade. An oblique roll bends
// the far margin into the light. The basal shoulders of Vallea sweep back
// beyond the attachment. Deep pockets alternate with teeth in the sage.
function simpleLeaves(m,rng,id){
  const heart=id==='vallea',sage=id==='salvia';
  m.leaf=(base,a,len,rise,width,pigment,gain)=>{
    const end=base.clone().add(radial(a,len,rise));
    const dz=end.clone().sub(base).normalize();
    const twist=(rng()-.5)*(heart?.82:1.25);
    const old=rng(),warm=old>.86;
    const fade=warm?(heart?0xbb7337:0xab9639):pigment;
    const hand=rng()-.5;
    const upper=heart&&base.y>1.3;
    const rows=heart?upper?14:9:sage?12:8,slices=upper||sage?4:2;
    const vein=heart?0x789f45:sage?0x88a568:0x8eaa56;
    const ridges=[];
    blade(m,[base,vein,.42*gain],[end,fade,.92*gain],rows,slices,(t,u,i,k)=>{
      const edge=Math.abs(u)===1;
      const pleat=sage&&i%2===0;
      const wave=sin(PI*t);
      const widthRatio=heart?.92*wave**.62*(1.73-1.28*t)*(1-.42*t**4):
        sage?1.03*wave**.56*(1.17-.48*t):1.04*wave**.71*(1.1-.25*t);
      const w=width*widthRatio;
      const side=across(a).applyAxisAngle(dz,twist*t);
      const up=dz.clone().cross(side);
      // The two basal lobes flare behind the petiole. Keep the terminal
      // quarter narrow and recurved so the tooth remains visible in profile.
      const t0=heart?t-.27*Math.abs(u)**1.55*(1-t)**2.3-.082*wave:sage&&edge&&!pleat?t+.028*wave:t;
      const curl=sage?.29-.24*u*u+(pleat?-.22:.15)*Math.abs(u):.23-.26*u*u;
      const p=base.clone().lerp(end,t0)
        .addScaledVector(side,u*w*(pleat&&edge?.85:1)+width*hand*t*wave*.34)
        .add(v(0,width*.59*wave,0)).addScaledVector(up,w*(curl+u*.08*sin(7*t)));
      if(heart){
        const turn=sin(9*t+hand*4);
        // Lift the free end of a drooping leaf into a gentle wave.
        const relief=rise<-.006?.31:0;
        p.y+=width*wave*(.13*u*turn-.12*u*u-.092+(rise<-.006?-.067*(1-t):0)+relief*t*t);
        p.addScaledVector(side,hand*width*.11*sin(PI*t*2));
      }
      const color=!u?vein:warm&&edge&&t>.56?fade:heart&&edge?0x95b55f:heart&&pigment===0x709447?0x76974d:pigment;
      const shade=!u?(heart?1.12:1.04):edge?pleat?.61:.91:pleat?.72:1.08;
      if(upper){
        ridges[i]??=[];
        ridges[i].push(p);
      }
      return [p,color,gain*shade*(.74+.28*wave+.09*u)];
    });
    if(upper){
      // Travel along actual mesh edges so a thin rib cannot float away
      // from the lobes when one shoulder rolls inwards.
      for(let j=1;j<=6;j++){
        m.stem(j===1?base:ridges[j-1][2],ridges[j][2],.00083-.000079*j,.00073-.000079*j,0xa4b659,3,gain);
        if(j===2||j===4)for(const sign of [-1,1]){
          m.stem(ridges[j][2],ridges[j][2+sign],.00056,.00018,0xa5b565,3,gain);
        }
      }
    }
  };
}

// Vallea. Preserve the five old supports, their terminal plane and the
// grasp point at each centre. Surround them with a second staggered rank.
// The number, lengths and pollen remnants are illustrative. Ecuadorian
// descriptions record dark stamens, two series and hairy filaments.
function valleaStamens(m,cap,b,size){
  const tip=bellAnther(cap,b,size);
  const hue=sin(3*b+size*81)>.23?0x76363f:0x5e2f40;
  const base=cap.clone().lerp(tip,.56).addScaledVector(across(b),sin(b*3)*.00094);
  const n=radial(b,1),s=across(b);
  // An oblong anther with parallel sides and a rounded shoulder. It runs
  // straight into the pore below it instead of pinching at a waist. The
  // paler lips of the outer face border its long dark slit.
  const rings=[[.665,.00118],[.955,.00139]].map(([t,r])=>{
    const mid=base.clone().lerp(tip,(t-.56)/.44);
    return [[0,0x3a1f2b,.95],[1,0x98533f,1.05],[2,hue,1.12],[3,hue,.8],[4,hue,1.02],[5,0x98533f,1.13]].map(([i,color,gain])=>{
      const a=i*tau/6;
      return m.point(mid.clone().addScaledVector(n,r*cos(a)).addScaledVector(s,r*sin(a)),color,gain);
    });
  });
  const from=m.point(base,0x7c3a40);
  for(let i=0;i<6;i++){
    const [[a,b],[c,d]]=rings.map(ring=>[ring[i],ring[(i+1)%6]]);
    m.idx.push(from,a,b,a,c,d,a,d,b);
  }
  // Seen from this close the thread is a tapering ribbon.
  const thread=[[cap,-.00034],[cap,.00034],[base,.00056],[base,-.00056]].map(([p,w])=>
    m.point(p.clone().addScaledVector(s,w),0xf2bf98,.92));
  m.quad(...thread);
  m.stem(cap.clone().lerp(tip,.949),tip,.00137,.00162,0x893d37,3,.96,0xb86f49);
  for(const sign of [-1,1]){
    const turn=b+.309*sign+.038*cos(5*b+sign);
    const w=radial(turn,1);
    const axis=across(turn);
    const end=cap.clone().addScaledVector(w,size*(.279+.057*sin(turn*7)));
    end.y-=size*(.808+.068*cos(turn*5+sign));
    const side=axis.clone().addScaledVector(w,.18*sign).normalize();
    const foot=cap.clone().lerp(end,.56).addScaledVector(side,sign*.0009);
    const past=foot.clone().lerp(end,.68).addScaledVector(w,.00054);
    const first=m.point(cap,0x8d3448,.71);
    const a=m.point(foot.clone().addScaledVector(side,-.00044),0xd89273);
    const d=m.point(foot.clone().addScaledVector(side,.00044),0xd57b63,.82);
    m.idx.push(first,a,d);
    // Two stations keep the blade parallel-sided, with a blunt end.
    const l=m.point(past.clone().lerp(foot,.52).addScaledVector(side,-.00112),0x4d1d35,1.02);
    const r=m.point(past.clone().lerp(foot,.52).addScaledVector(side,.00106),hue,1.24);
    const c=m.point(past.clone().lerp(end,.52).addScaledVector(side,-.00102),0x5b2638,1.05);
    const e=m.point(past.clone().lerp(end,.52).addScaledVector(side,.00098),hue,1.3);
    const nose=m.point(end,0xba6644,1.18);
    m.idx.push(a,l,r,a,r,d,l,c,e,l,e,r,c,nose,e);
  }
}


function hangingBell(m,base,a,size){
  const cap=base.clone().add(radial(a,.012,-.032));
  const mid=base.clone().lerp(cap,.44).add(radial(a,.004,.002));
  m.stem(base,mid,.0018,.0012,0x89292c,4);
  m.stem(mid,cap,.0012,.001,0xb24140,3);
  const style=cap.clone().add(v(0,-size*.746,0));
  m.stem(cap,style,size*.077,size*.012,0xe99c63,4);
  for(let j=0;j<3;j++){
    const fork=style.clone().add(radial(a+tau*j/3,.052*size,-(.14+.037*cos(5*a+j))*size));
    m.stem(style,fork,.00038,.00013,0xf6b480,3);
  }
  for(let k=0;k<5;k++){
    const b=a+tau*k/5;
    const r=radial(b,1),s=across(b);
    const sepal=cap.clone().add(radial(b+PI/5,.51*size,-.47*size));
    blade(m,[cap,0x93203d,.75],[sepal,0xe55960,.97],2,2,(t,u)=>[
      cap.clone().lerp(sepal,t).addScaledVector(r,.084*size).addScaledVector(s,u*.19*size),
      0xad2f4c,1-.16*u*u]);
    valleaStamens(m,cap,b,size);
    // Five free petals, each ending in three rounded lobes. Join
    // successive arcs in u order. Only the free edge needs 18 spans.
    // The shoulders overlap, and the individual petals part below them.
    const tone=sin(b*4+size*63),twist=cos(b*3+size*117);
    let start=m.point(cap,0x8b223d,.76),steps=0;
    for(const [f,count,hue] of [[.23,4,0xc3214a],[.542,6,0xeb405f],[.806,6,0xf36983],[1,18,0xffa1ad]]){
      let next;
      for(let i=0;i<=count;i++){
        const u=i*2/count-1,edge=Math.abs(u),rim=f===1;
        const cut=1-Math.abs(1-i%6/3);
        const notch=rim?Math.sqrt(Math.max(0,cut*(2-cut))):0;
        const well=1-Math.abs(Math.sin(1.5*PI*(u+1)));
        const wave=.037*tone+.017*twist*u+.011*sin(9*u+b);
        const height=f+f*(wave+.043*twist*u)+
          (rim?.112*notch-.059*edge**3-.016*well+.012*cos(PI*u):0);
        const bend=.54*(1-(1-f)**2.55)+.051*f;
        const arc=.086+bend+.05*tone*f-edge**2*(.074+.074*f);
        const tip=rim?.045*notch**1.65*(.29+.37*twist-.14*edge):0;
        const fold=.024*(.87-well)*f-.028*twist*u;
        const width=(.097+.401*f**.66-.045*f**6)*(1-.122*edge**2);
        const p=cap.clone().addScaledVector(r,size*(arc+tip+fold))
          .addScaledVector(s,size*(u*width+.042*twist*f**2+.009*tone));
        p.y-=height*size;
        const shade=.83+.19*tone+.15*f-.13*well-.067*u+.097*notch;
        const n=m.point(p,hue,shade);
        if(!i)next=n;
      }
      for(let i=0,j=0;i<steps||j<count;){
        if(i===steps||j<count&&(j+1)*steps<=(i+1)*count){
          m.idx.push(start+i,next+j,next+j+1);
          j++;
        }else{
          m.idx.push(start+i,next+j,start+i+1);
          i++;
        }
      }
      start=next;steps=count;
    }
  }
}

// Salvia. A curved tube ends between the projecting hood and an expanded
// three-part lower lip. The upper tiers retain their original closed cups.
// The opposite flowers of a whorl open on different days. Each has its own
// bow, twist and gape between a fixed calyx and a fixed nectar opening.
// Read these from its position so no other organ's random draw moves.
function quirk(p,k){
  const q=sin(p.x*719+p.y*1373+p.z*977+k*12.9898)*43758.5453;
  return 2*(q-Math.floor(q))-1;
}
function sageFlower(m,rng,base,a,lip,k){
  const side=across(a),along=radial(a,1);
  const open=k<5;
  const [bow,sway,turn,age,flare]=[1,2,3,4,5].map(n=>quirk(lip,n));
  cylinder(m,2,6,(t,b,i,n)=>{
    const l=base.clone().lerp(lip,t);
    const w=(.003+(.0021+.0005*flare)*t);
    const p=l.addScaledVector(side,w*sin(b)+.0008*sway*sin(PI*t)).add(v(0,w*cos(b)-.0009*bow*sin(PI*t),0));
    if(i===2&&n%2)p.addScaledVector(along,.0027+.0011*flare*cos(b+age));
    return [p,i===0?0x7c8544:n%2?0x894579:0xa86580,.97+.25*t+.14*cos(b)+.08*age];
  });
  if(!open){
    const end=lip.clone().add(radial(a+.4*sway,.004,.005+.0012*bow));
    m.stem(lip,end,.003,.00042,0x7b439c,5);
    return;
  }
  const throat=lip.clone().add(radial(a,.021,.008));
  // Twist the limb about the tube. The lips then face slightly off level.
  const lean=.52*turn,up=v(0,cos(lean),0).addScaledVector(side,sin(lean));
  const wide=side.clone().multiplyScalar(cos(lean)).add(v(0,-sin(lean),0));
  const gape=1+.34*age,sag=.0036+.0043*bow;
  cylinder(m,4,8,(t,b)=>{
    const w=.0029+.0008*sin(PI*t)+.0031*t*t;
    const p=lip.clone().lerp(throat,t);
    p.y-=sag*sin(PI*t);
    p.addScaledVector(side,.0025*sway*sin(PI*t));
    p.addScaledVector(up,w*cos(b)).addScaledVector(wide,w*sin(b));
    return [p,t===1&&cos(b)<-.5?0x9084ff:0x6550d8,.89+.38*t+.1*sin(b)+.07*age];
  });
  const roll=(rng()-.5)*.9;
  const inner=throat.clone().addScaledVector(up,.0047);
  const hood=throat.clone().add(radial(a+.3*sway,.0068-.0036*age)).addScaledVector(up,.0103+.0026*age);
  blade(m,[inner,0x6446be,1],[hood,0x7a60e7,1.16],4,4,(t,u)=>{
    const q=inner.clone().lerp(hood,t);
    q.addScaledVector(up,.0042*sin(PI*t));
    q.addScaledVector(wide,(.0055+.0009*flare)*u*sin(PI*t**.72)**.5);
    q.addScaledVector(along,.0027*(u*u-.82)*sin(t*PI));
    return [q,0x6653da,1.07+.13*u+.07*age];
  });
  const bottom=throat.clone().addScaledVector(up,-.0039);
  for(const lobe of [-1,0,1]){
    const drop=(lobe?-.006:-.0075)*gape-.0011*bow*(lobe?lobe*sway:1);
    const end=throat.clone().add(radial(a,(lobe?.0065:.011)*(1+.12*flare)))
      .addScaledVector(up,drop).addScaledVector(wide,.0063*lobe*gape);
    end.y+=.002*roll*lobe;
    blade(m,[bottom,0xb0a3fe,1],[end,0x8d77ff,1.17],4,2,(t,u)=>{
      const q=bottom.clone().lerp(end,t);
      q.addScaledVector(up,.0019*sin(PI*t)+.0012*u*u);
      q.addScaledVector(wide,(lobe?.0037:.0054)*sin(PI*t)**.5*u);
      return [q,t<.4?0xbbafff:0x7255f0,1.07+.15*u+.06*age];
    });
  }
  for(const s of [-1,1]){
    const q=inner.clone().lerp(hood,.73+.09*age*s).addScaledVector(wide,s*.0012);
    m.stem(inner,q,.00045,.00072,0xf1d7b7,3);
  }
}

// Barnadesia. Pale overlapping bracts trace the original tilted receptacle.
// Separate ray florets keep their own tips, including the less open heads.
function thistleHead(m,rng,start,cup,a,tips,open){
  m.stem(start,cup,.005,.011,0x94315d,9);
  for(let i=0;i<12;i++){
    const b=a+i*golden,t=.14+i*.049;
    const root=start.clone().lerp(cup,t);
    const side=across(b);
    const end=root.clone().lerp(cup,.69).add(radial(b,.0145+.0021*rng(),.004+.009*t));
    blade(m,[root,0x7d3446,.81],[end,0xe6b9b8,1],3,2,(f,u)=>{
      const p=root.clone().lerp(end,f).addScaledVector(side,.0057*u);
      p.add(radial(b,.0016*(1-u*u)));
      return [p,u?0xc3718b:0xebbfad,1.09-.14*u];
    });
    const p=end.clone().add(radial(b,.002,.005));
    m.stem(end,p,.00085,.0001,0xf4dfd1,3);
    m.stem(end,p.addScaledVector(side,.0026),.00048,.00005,0xe9d8cc,3);
    if(i===8)m.stem(end,p.addScaledVector(side,-.0054),.00055,.00004,0xe9d8cc,3);
  }
  for(const [i,tip] of tips.entries()){
    const b=a+i*golden;
    const side=across(b);
    const root=cup.clone().add(radial(b,.0049));
    cylinder(m,2,3,(t,angle)=>{
      const r=.0024+.0007*t;
      return [root.clone().lerp(tip,t).add(radial(b+angle,r)),t===1?0xe24c81:0xbb2661,1.01+.34*t];
    });
    const end=tip.clone().add(radial(b,open?.016:.006,open?.005:.012));
    const turn=rng()-.5;
    blade(m,[tip,0xe0497c,.97],[end,0xff8db1,1.15],5,2,(f,u)=>{
      const p=tip.clone().lerp(end,f);
      p.y+=sin(PI*f)*(.0029+.0037*turn+.0013*u*u);
      p.addScaledVector(side,.0038*sin(PI*f)**.52*(u+.47*turn));
      return [p,i%4?0xec3077:0xf25790,1.01+.13*u+.13*f];
    });
    const style=tip.clone().add(radial(b,.0015,.0058));
    m.stem(tip,style,.00074,.00034,0xffd2c6,3);
  }
}
