// Models on the host's existing fork origins. The flowering axes reach
// fixed contact points. The rest of the colony varies independently.
import { vec, ray, turn, offset } from '../illincocha/plant-mesh.js';
import { grain, lamina, section, growthStream, stemCurve } from './botany-organs.js';


// Split facets on the pigment boundary. Floating dots or coplanar
// overlays break up at field-camera distance. The two pigments now meet
// at exactly the same cut edges, even on the reverse of a curled petal.
function speckledPetal(m,rows,cols,sample,spots){
  const vertices=[];
  function emit(p,color,gain,darkness){
    return {p,gain,darkness,index:m.vertex(p,darkness>0?0x672614:color,gain,-3)};
  }
  function edge(a,b){
    const t=a.darkness/(a.darkness-b.darkness);
    const p=a.p.clone().lerp(b.p,t);
    const light=a.gain*(1-t)+b.gain*t;
    const gold=m.vertex(p,0xedb12d,light,-3),ink=m.vertex(p,0x8a3413,light,-3);
    return a.darkness>0?[ink,gold]:[gold,ink];
  }
  function patch(a,b,c){
    const one=a.darkness>0,two=b.darkness>0,three=c.darkness>0;
    if(one===two&&two===three){m.face(a.index,b.index,c.index);return;}
    if(one===two)[a,b,c]=[c,a,b];
    else if(one===three)[a,b,c]=[b,c,a];
    const [u,v]=edge(a,b),[w,x]=edge(a,c);
    m.face(a.index,u,w);
    m.quad(v,b.index,c.index,x);
  }
  for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
    const t=i/rows,u=2*j/cols-1;
    let darkness=-1;
    for(const [v,q,r,w,phase] of spots){
      const a=(v-t)/r,b=(q-u)/w;
      darkness=Math.max(darkness,1+.19*Math.sin(phase+3*b)-a*a-b*b);
    }
    const k=vertices.length;
    vertices.push(emit(...sample(t,u),darkness));
    if(i&&j){
      patch(vertices[k-cols-2],vertices[k-1],vertices[k]);
      patch(vertices[k-cols-2],vertices[k],vertices[k-cols-1]);
    }
  }
}

// Narrow lanceolate sepals, two waved petals and an unequal lip.
// The floral axis is normal to the face rather than along the raceme.
function orchidFlower(m,p,index,d,roll){
  const fine=d>=2,macro=d>2;
  const yaw=-1.03+.58*Math.sin(index*4.21)+.26*(roll()-.5);
  const pitch=.24+.25*roll()-.14*Math.cos(index*4.7);
  const face=vec(Math.sin(yaw),Math.tan(pitch),Math.cos(yaw)).normalize();
  const right=vec(Math.cos(yaw),0,-Math.sin(yaw));
  const high=face.clone().cross(right);
  const tilt=(roll()-.5)*.47;
  for(let k=0;k<6;k++){
    const angle=turn*k/6+tilt+(k===3?0:.09*Math.sin(k*17+index));
    const lip=k===3,sepal=k%2===0;
    const span=(lip?.022:sepal?.032:.026)*(.89+.17*roll());
    const width=(lip?.009:sepal?.0037:.0058)*(.92+.16*roll());
    const axis=high.clone().multiplyScalar(Math.cos(angle)).addScaledVector(right,Math.sin(angle));
    const side=axis.clone().cross(face);
    const curl=(roll()-.44)*.009;
    const colour=lip?0xffcd3b:sepal?0xebbb3c:0xffc738;
    const at=(t,u)=>{
      const bow=Math.sin(Math.PI*t);
      const edge=1+(lip?.108:sepal?0:.094)*Math.cos((lip?19:15)*t+index*.81+u)*u*u;
      const spread=width*(.03+bow**.69)*(lip?.51+.9*t:1.19-.51*t)*edge;
      const depth=lip?.016*t+.0022*bow-.003*u*u*bow+.00051*bow*Math.sin(17*t+u*4):
        t*t*curl-.003*bow+.0021*u*Math.sin(t*13+index)*bow;
      return p.clone().addScaledVector(axis,t*span).addScaledVector(side,spread*u+.0022*bow*Math.sin(k*7))
        .addScaledVector(face,depth);
    };
    const spots=[];
    for(let n=0;n<(lip?10:7);n++){
      const t=(lip?.22:.15)+n*(lip?.063:.094)+.039*roll();
      const u=(n%2?1:-1)*(.245+.24*roll());
      const size=(lip?.82:1)*(n%3===0?.72:1);
      spots.push([t,u,(.046+.034*roll())*size,(.27+.12*roll())*size,turn*roll()]);
    }
    function sample(t,u){
      return [at(t,u),t<.16?0xb56d20:colour,.82+.19*t+.14*u+.17*u*u];
    }
    if(fine)speckledPetal(m,macro?16:8,macro||lip?6:4,sample,spots);
    else lamina(m,3,2,(t,u,i)=>[at(t,u),u===0&&i===1?0x772915:colour,.81+.29*t],-3);
  }
  if(fine){
    const column=face.clone().addScaledVector(high,.41).normalize();
    const bulb=p.clone().addScaledVector(column,.0073);
    grain(m,p.clone().addScaledVector(column,.004),column,.0045,.0018,0xffc72e,6);
    grain(m,bulb,column,.0023,.0025,0xffedb2,6);
    if(macro){
      const tip=bulb.clone().addScaledVector(column,.0019);
      for(const side of [-1,1]){
        const wing=tip.clone().addScaledVector(right,.0024*side).addScaledVector(high,-.0008);
        grain(m,wing,column,.0021,.00071,0xee9327,5);
      }
    }
    for(const u of [-1,0,1]){
      const end=p.clone().addScaledVector(face,.007).addScaledVector(high,-.006).addScaledVector(right,.0016*u);
      m.twig(p,end,.0011,0xffcf26,4);
      if(macro)grain(m,end,face,.002,.00082,0xed8e14);
    }
  }else m.bud(p,.003,.004,0xffd562,3);
}

// Narrow pleated leaves emerge from a clump of compressed pseudobulbs.
// Keep the rhizome, clinging roots and inflorescence physically joined.
function orchidClump(m,d,roll){
  const foot=vec(0,0,0),fine=d>=2,macro=d>2;
  const crown=vec(.019,.066,.014);
  for(let i=0;i<6;i++){
    const a=2.4*i+.28*roll(),r=.026+.043*roll();
    const base=i?ray(foot,a,r,.009):foot;
    const neck=i?ray(base,a,.013+.014*roll(),.056+.037*roll()):crown;
    const dir=neck.clone().sub(base),length=dir.length();
    const width=.014+.007*roll();
    // Keep long leaves below the lowest open segment of the raceme.
    const leafLen=Math.min(.25-neck.y,.124+.089*roll()),twist=roll()-.5;
    if(!fine&&i>3)continue;
    if(i)m.twig(foot,base,.007,0x5a5b28,3);
    if(!fine){
      m.bud(base.clone().lerp(neck,.5),width,length*.57,0x5f8938,4);
      m.blade(neck,ray(neck,a,.17,leafLen),.033,0x557b34,.041);
      continue;
    }
    const bulb=[[0,.006,0x775d29,.74,.66],[length*.28,width,0x608338,.84,.72],
      [length*.66,width*.85,0x79a143,1,.72],[length,.0048,0x58802f,1.09,.8]];
    if(macro){
      bulb.splice(2,0,[length*.48,width,0x87a849,.95,.67]);
      bulb.splice(4,0,[length*.9,width*.43,0x69863c,1,.74]);
    }
    section(m,base,dir.normalize(),bulb,macro?12:6,-2);
    if(macro){
      const front=dir.clone().cross(vec(1,0,0)).normalize();
      const side=front.clone().cross(dir);
      for(let k=0;k<2;k++){
        // A narrowing sheath follows the compressed bulb, with its tip
        // peeled away from the emerging leaf in the older growths.
        const old=i===3||i===5;
        lamina(m,5,2,(t,u)=>{
          const theta=a+k*Math.PI+u*(.75-.71*t)+.34*t;
          const at=base.clone().lerp(neck,.56+.56*t-.05*u*u);
          const r=width*(.94-.76*Math.sin(1.63*t)**1.6)+.0035+.004*t*t;
          const p=at.addScaledVector(side,r*Math.cos(theta)).addScaledVector(front,.74*r*Math.sin(theta));
          const color=old&&t>.69?0x936436:u?0x5a7836:0x8a9b4b;
          return [p,color,.68+.36*t+.14*u];
        });
      }
    }
    for(let j=0;j<2;j++){
      const side=j?.41:-.36,theta=a+side;
      const spread=.47+.26*j+.09*Math.cos(a);
      const age=i*2+j;
      const phase=age*4.16+twist;
      const w=.0177+.0039*Math.sin(phase);
      const reach=leafLen*spread;
      const left=vec(Math.sin(theta),0,-Math.cos(theta));
      const tip=t=>ray(neck,theta+.16*Math.sin(phase)*t,reach*t**1.47,
        leafLen*(1.28-.63*spread*t)*t-(.011*j+.023*Math.cos(phase))*t**4).addScaledVector(left,.19*reach*twist*t**2);
      const dry=age===6||age===9;
      let p,normal,across,fold;
      lamina(m,macro?16:8,macro?10:2,(t,u,k,c)=>{
        if(!c){
          p=tip(t);
          const direction=tip(t+.00001).sub(p).normalize();
          normal=direction.clone().cross(left).normalize().applyAxisAngle(direction,twist*(.16+1.54*t));
          across=normal.clone().cross(direction);
          fold=.27+.17*Math.cos(t*4.5+phase);
        }
        // Parallel pleats originate in the sheath. Recess the rib between
        // its two pale ridges and let the lamina twist about that axis.
        const bow=Math.sin(t*Math.PI);
        const width=w*(.023+.97*bow**.56+.097*(1-t)**5);
        const amount=macro?Math.sign(u)*[0,.034,.33,.54,.811,1][Math.abs(c-5)]:u;
        const relief=macro?[-.033,.066,0,.032,-.018,0][Math.abs(c-5)]:0;
        const lift=width*(Math.abs(amount)*fold+relief+.061*Math.sin(t*11+phase)*u*u);
        const q=p.clone().addScaledVector(across,width*amount).addScaledVector(normal,lift);
        const gain=.47+.49*t+.17*u*u+.078*u+.115*Math.cos(phase+t*8+5*u)+.055*Math.sin(3*phase+11*u-6*t);
        const bleached=dry&&t>.905+.079*u||age===2&&t>.91&&u<-.4;
        const shade=bleached?0x976537:c===0||u===1?0x79954a:
          macro&&Math.abs(c-5)===1?0x84a44e:u===0?0x476430:
          j?0x47682c:i%2?0x55803b:0x638940;
        return [q,shade,gain];
      });
    }
    const count=macro?10:6;
    for(let j=0;j<(macro?3:1);j++){
      const theta=a+.51*(j-1);
      const root=[base],radii=[.003];
      for(let k=1;k<=count;k++){
        const t=k/count;
        root.push(ray(foot,theta+.23*Math.sin(6*t+i),r+.083*t+.006*Math.sin(15*t+j),
          .01-.099*t**1.75+.007*Math.sin(17*t+i)));
        radii.push(.003-.0023*t);
      }
      m.branch(root,radii,j===1?0x9d9b6d:0xb8b9a5,4);
      if(macro)grain(m,root[count],root[count].clone().sub(root[count-1]).normalize(),.003,.0011,0x76934b);
    }
  }
  return crown;
}

export function orchid(m,s,random,d) {
  const origin=vec(0,0,0),fine=d>=2;
  const roll=growthStream(random);
  if(!d){
    for(let i=0;i<8;i++)m.blade(origin,ray(origin,i*2.4,.18,.23),.047,0x628641,.031);
    let prev=origin;
    for(const p of s.flowers){
      m.twig(prev,p,.003,0x8d6726,3);
      prev=p;
      m.bud(p,.022,.024,0xf1bd27,4);
    }
    return;
  }
  const base=orchidClump(m,d,roll),first=s.flowers[0];
  // An arch rising behind the flowers replaces an exposed zigzag through
  // their faces. Each short pedicel branches independently from the arch.
  const elbow=offset(first,.049,-.081,-.043);
  const arc=[base,vec(.063,.11,.032),vec(.132,.155,.068),vec(.165,.181,.081),elbow];
  const forks=s.flowers.map((p,i)=>vec(p.x+.038-i*.003,p.y-.019-.006*Math.sin(i*1.66),.111+.022*Math.sin(i*1.66)));
  const gauge=[.0042,.0037,.003,.0029,.0027];
  if(d>2)stemCurve(m,arc.concat(forks),gauge.concat(forks.map((_,i)=>.00228-i*.00022)),0x697737,7,5);
  else m.branch(arc,gauge,0x677634,4);
  let prev=elbow;
  for(const [i,p] of s.flowers.entries()){
    const fork=forks[i];
    if(d===2){
      const bend=prev.clone().lerp(fork,.51);
      bend.x+=i===0?.008:.003;
      bend.y+=.0035;
      m.branch([prev,bend,fork],[.0025-i*.00022,.0024-i*.00022,.00228-i*.00022],0x737b36,5);
    }else if(!fine)m.twig(prev,fork,.0027-.00022*i,0x6d782f,4);
    if(fine){
      const joint=offset(p,.021,-.005,-.013);
      if(d>2){
        stemCurve(m,[fork,joint,p],[.0013,.0026,.0018],0x8e852d,5,3);
        const a=2.03+.91*Math.sin(i*4.2);
        lamina(m,5,2,(t,u)=>{
          const tip=ray(fork,a+.42*t,.01*t,.012*t+.004*Math.sin(t*Math.PI));
          const q=ray(tip,a-Math.PI/2,u*(.00023+.003*Math.sin(Math.PI*t)),u*u*.001);
          return [q,t>.7?0xad8c46:0x7b8139,.64+.55*t+.08*u];
        });
      }else{
        m.branch([fork,joint,p],[.0013,.0026,.0018],0x8e852d,5);
        const bract=ray(fork,2.03,.012,.018);
        m.blade(fork,bract,.004,0xa59c4e,.004);
      }
    }else m.twig(fork,p,.0016,0x988640,3);
    prev=fork;
    orchidFlower(m,p,i,d,roll);
  }
  if(fine)for(let i=0;i<3;i++){
    const q=offset(prev,-.016,.012,-.005);
    const at=ray(q,i*2.4,.015,.005);
    m.twig(prev,q,.0014,0x78813c,4);
    m.twig(q,at,.00095,0x9d8741,3);
    grain(m,at,at.clone().sub(q).normalize(),.01-.0021*i,.005-.0008*i,i?0x98933d:0xe9aa31);
    prev=q;
  }
}

export function bromeliad(m,s,rand,d){
  const base=vec(0,-.014,0),roll=growthStream(rand),macro=d>2;
  const count=24;
  for(let i=0;i<count;i++){
    const age=i/(count-1),dry=i<3;
    const a=i*2.4+.22*roll();
    const length=(.384+.105*roll())*(1-.31*age**4);
    const half=.026+.014*roll(),twist=1.5*roll()-.75;
    const phase=turn*roll(),brittle=1.016-.22*roll()**3;
    const pigment=dry?0x945833:[0x4e722c,0x769645,0x748b36,0x47723c][i%4];
    if((!d&&i%2)||(d===1&&i%3===0))continue;
    const across=vec(Math.sin(a),0,-Math.cos(a));
    function centre(t){
      const reach=.021*(1-age)+length*(1-.71*age)*(.34*t+.81*t*t-.31*t**4);
      const rise=length*t*(1.34+.061*age-(1.63-1.44*age)*t**1.31);
      return ray(base,a,reach,rise).addScaledVector(across,.27*twist*length*t*t);
    }
    if(!d){m.blade(base,centre(1),half*1.6,pigment,.105);continue;}
    const rows=macro?24:d===2?13:5,cols=macro?8:d===2?4:2;
    let side,up,mid;
    lamina(m,rows,cols,(t,u,row,k)=>{
      if(k===0){
        mid=centre(t);
        const dir=centre(t+.0001).sub(mid).normalize();
        side=across.clone().applyAxisAngle(dir,twist*t);
        up=dir.clone().cross(side).normalize();
      }
      const w=half*(.039+(1-t**2.42)*(.96+.12*Math.cos(8*t)));
      const fold=.53*u*u+.13*u*Math.sin(phase+9*t);
      const q=mid.clone().addScaledVector(side,u*w).addScaledVector(up,w*(fold+.024*(k%2)));
      const stippled=t<.37&&Math.sin(row*51.7+k*29.7+phase)>.65+1.22*t;
      const color=t>brittle?0xa6793b:stippled?0x6c3c36:pigment;
      const tone=(.39+.65*Math.sin(1.71*t)+.14*age)*(.94+.13*Math.cos(phase+17*u)+.28*u*u);
      return [q,color,tone];
    });
  }
  if(d>=2)for(let i=0;i<(macro?14:7);i++){
    const a=i*2.4;
    const count=macro?10:5,points=[base],widths=[.004];
    for(let k=1;k<=count;k++){
      const t=k/count;
      const p=ray(base,a+.18*Math.sin(6*t+i),t*(.069+.021*Math.sin(i*7)),-.066*t*t+.006*Math.sin(15*t+i));
      points.push(p);widths.push(.0039-.0032*t);
    }
    m.branch(points,widths,i%2?0x855830:0xaa9564,4);
  }
  tankSpike(m,base,s.flowers[0],d,roll);
}

// A family-level bromeliad. The lower sheaths wrap the scape. Above them
// two ranks of floral bracts open around an emerging tube.
function tankSpike(m,base,top,d,roll){
  const fine=d>=2,macro=d>2;
  const axis=t=>base.clone().lerp(top,t).add(vec(-.034*Math.sin(Math.PI*t),0,-.019*Math.sin(turn*t)));
  const count=d?18:5;
  const stalk=Array.from({length:d?9:2},(_,i)=>axis(d?i/8:i));
  const stem=d?stalk.slice(0,-1).concat(stalk[7].clone().lerp(top,.272)):stalk;
  m.branch(stem,stem.map((_,i)=>.0084-i*.00064),0xc5431d,d?5:3);
  for(let i=0;i<count;i++){
    const t=i/(count-1);
    const origin=.305+.604*t;
    const step=origin*(stalk.length-1),k=Math.floor(step);
    const p=stalk[k].clone().lerp(stalk[k+1],step-k);
    const a=(i<6?i*2.4:.31+(i%2)*Math.PI+.24*Math.sin(i*16))+.22*(roll()-.5);
    const age=1-t;
    const rise=(.078-.047*t)*(.86+.16*roll());
    const reach=(.066-.042*t)*(.88+.19*roll());
    const width=.0155+.011*age+.0036*Math.sin(7*i);
    const torsion=Math.sin(i*9)*.008;
    const spent=i<9&&i%3!==0;
    if(!d){m.blade(p,ray(p,a,reach,rise),.027,0xe13a24);continue;}
    const pigment=i<4?0x973c26:i<11?0xc42e27:0xdb3424;
    lamina(m,macro?14:fine?8:3,macro?8:fine?4:2,(v,u)=>{
      const curve=Math.sin(v*Math.PI);
      const w=width*(.022+.44*(1-v)+.76*curve**.81);
      const rollOver=spent?v**4*age:0;
      const side=ray(p,a,reach*(.36*v+.74*v*v)+.011*curve-w*.55*u*u,rise*(v-.35*rollOver));
      const q=ray(side,a-Math.PI/2,u*w+v*v*torsion,u*u*w*.38+u*torsion*curve);
      const rim=v>.74&&u*Math.sign(torsion)>.56;
      const vein=.13*Math.cos(16*u+.66*v)+.069*Math.sin(13*v+u*7+i);
      const colour=spent&&(v>.9||rim)?0x9b4b2a:v>.84?0xff7a48:!u&&v>.57?0xf94b27:pigment;
      return [q,colour,.58+.44*v+.19*u+.23*u*u+vein];
    },-3);
    if(i===9||i===10||i===12||i===15||i===17){
      const advance=.052+.003*Math.sin(i*7);
      const stemAhead=stalk[k+1].clone().sub(stalk[k]);
      const tip=i===17?top:ray(p,a+.22*Math.cos(i*4),.046-.005*t,0)
        .addScaledVector(stemAhead,advance/stemAhead.y);
      if(!fine){m.twig(p,tip,.006,0xa177d0,3);m.bud(tip,.007,.013,0xac77df,4);continue;}
      const tangent=tip.clone().sub(p).normalize();
      const side=vec(Math.sin(a),0,-Math.cos(a));
      const normal=tangent.clone().cross(side);
      section(m,tip,tangent,[[-tip.distanceTo(p),.0036,0x984029],[-.032,.0045,0x815597],
        [-.016,.0049,0x7045ac],[-.006,.0045,0x8a61d0],[0,.0048,0xb184db],
        [-.002,.0037,0x7250a3],[-.009,.002,0x391960]],macro?15:6);
      for(let k=0;k<3;k++){
        const b=turn*k/3;
        const right=side.clone().multiplyScalar(Math.cos(b)).addScaledVector(normal,Math.sin(b));
        const across=tangent.clone().cross(right);
        lamina(m,macro?7:3,macro?4:2,(v,u)=>[
          tip.clone().addScaledVector(right,.0042+.0067*v*v).addScaledVector(across,.0047*u*(1.03-v**3))
            .addScaledVector(tangent,.011*v-.003*v*v+.002*u*u*v),v>.65?0xdfa3ea:0x9267ce,.82+.41*v+.19*u],-3);
        if(macro)for(const sign of [-1,1]){
          const foot=tip.clone().addScaledVector(tangent,-.007).addScaledVector(right,.0028);
          const end=tip.clone().addScaledVector(tangent,.012+.002*Math.cos(k*4.7+i)+.0016*sign)
            .addScaledVector(right,.0032).addScaledVector(across,.00155*sign);
          m.twig(foot,end,.00048,0xd7a5e0,3);
          grain(m,end,tangent,.00147,.00069,0xffc744,5);
        }
      }
      if(macro){
        const stigma=tip.clone().addScaledVector(tangent,.017);
        m.twig(tip.clone().addScaledVector(tangent,-.009),stigma,.00047,0xd5a7de,4);
        grain(m,stigma,tangent,.0013,.0007,0xe2d08d,4);
      }
    }
  }
}


// Each short lateral shoot has its base on the upright axis. Rotate
// around that axis, including on the rolled outer lip of the cushion.
// One tapered face carries the little paired blades and costa. On the
// far side the light catches the opposite edge of the fold.
function mossSprig(m,p,tip,dir,size,bristle,a,leaves,color){
  const root=m.vertex(p,color,.32);
  const flank=m.vertex(ray(p,a+.91,.00094,0),color,.47);
  m.face(root,flank,m.vertex(tip,color,.69));
  const side=vec(-Math.sin(a),0,Math.cos(a));
  const rad=dir.clone().cross(side);
  for(let b=0;b<leaves;b++){
    const t=(b+.22)/leaves,v=b*2.399963+1.73*bristle;
    const ca=Math.cos(v),sa=Math.sin(v);
    const axis=rad.clone().multiplyScalar(ca).addScaledVector(side,sa);
    const across=side.clone().multiplyScalar(ca).addScaledVector(rad,-sa);
    const length=size*(.87-.31*t)*(.94+.15*Math.sin(8.3*b+a));
    const reach=length*(.88-.43*t);
    const up=length*(.39+.31*bristle+.21*t);
    const seat=p.clone().lerp(tip,t*.94);
    const end=seat.clone().addScaledVector(dir,up).addScaledVector(axis,reach);
    const twist=.34*Math.sin(a-2.8*b);
    across.addScaledVector(dir,twist).addScaledVector(axis,-twist*up/reach).normalize();
    const width=length*(.36+.12*bristle);
    const u=-8.5;
    const order=-2*((b+Math.floor(7*bristle))%5);
    const shade=.41+.49*t;
    m.face(
      m.vertex(seat.clone().addScaledVector(across,-width),color,shade*.74,u-.5,order),
      m.vertex(seat.clone().addScaledVector(across,width),color,shade*1.12,u+.5,order),
      m.vertex(end,color,.91+.56*t,u,order+1),
    );
  }
}

// The fork carries a continuous dark mat, with the green shoots on its
// upper surface. Sample the *rendered* triangles, including at coarse LOD.
// A separate cloud of points based on the ideal dome can float at the rim.
export function moss(m,random,d){
  const roll=growthStream(random),phase=roll()*turn;
  const rows=[4,8,14,24][d],cols=[12,21,38,70][d];
  const sheet=[];
  for(let i=0;i<=rows;i++){
    const lat=Math.PI*i/rows,r=Math.sin(lat);
    for(let j=0;j<cols;j++){
      const a=turn*j/cols;
      const scuff=Math.sin(a*7+phase+lat*3)*.56+.44*Math.sin(13*a+lat*6);
      const patch=.43*Math.cos(a*4+phase+lat)+.41*Math.sin(a*3+2*lat)+.16*scuff;
      const radius=.235*r*(1+.13*patch+.035*scuff);
      const noise=Math.sin(113.4*j+15.9*i);
      const p=vec(radius*Math.cos(a),.034*Math.cos(lat)+r*(.025*patch+.01*scuff-.009+.004*noise),.76*radius*Math.sin(a));
      const under=Math.max(0,-Math.cos(lat));
      // Deep narrow lobes turn under the host limb. Do not subtract the
      // upper-surface noise here, which produced a flat dark band.
      const fold=.5+.5*Math.sin(5*a+phase+lat);
      p.y-=under*(.061+r*(.013+.039*fold));
      p.x*=1-.24*under;
      p.z*=1-.29*under;
      p.z-=under*.051;
      p.x+=under*.059;
      sheet.push(p);
      const color=lat<1.22?(patch>0?0x708233:0x536125):lat<1.8?0x586025:patch>.14?0x76632f:0x584526;
      // A continuous base under the separate green shoots. Project on
      // the local fork so the texture stays fixed as the branch moves.
      const k=m.vertex(p,color,.52+.11*Math.cos(lat)+.18*patch+.07*scuff+.18*noise*r,
        -12.5+p.x-.48*p.y,p.z+.64*p.y);
      const next=j<cols-1?k+1:k+1-cols;
      if(i)m.quad(k-cols,next-cols,next,k);
    }
  }
  function surface(a,y){
    const x=a*cols/turn;
    const j=Math.floor(x),k=Math.floor(y),u=x-j,v=y-k;
    const at=(di,dj)=>sheet[(k+di)*cols+(j+dj)%cols];
    return at(0,0).clone().multiplyScalar(1-Math.max(u,v)).addScaledVector(at(1,1),Math.min(u,v))
      .addScaledVector(at(Number(v>u),Number(u>v)),Math.abs(v-u));
  }
  const crown=[0,43,320,925][d];
  const rim=[0,14,41,77][d];
  for(let i=0;i<crown+rim;i++){
    const trailing=i>=crown;
    const a=(i*2.4+phase+.38*roll())%turn;
    const y=(trailing?1.71+.55*roll():.12+1.6*Math.sqrt(roll()))*rows/Math.PI;
    const p=surface(a,y);
    const size=.013+.016*roll(),bristle=.29+roll()*.71;
    const tilt=Math.min(2.15,.23*y/rows+Math.pow(y/rows*1.95,4)*1.37);
    const dir=vec(Math.sin(tilt)*Math.cos(a),Math.cos(tilt),Math.sin(tilt)*Math.sin(a));
    const tip=p.clone().addScaledVector(dir,size);
    const color=tilt>1.4?0x7b6428:[0x8fa33d,0x749338,0x5a7d2d,0x9a9f3d][i%4];
    const leaves=trailing||d===1?6:d===2?9:13;
    if(d>=2)mossSprig(m,p,tip,dir,size,bristle,a,leaves,color);
    else{
      const start=m.vertex(p,color,.38);
      const neck=m.vertex(tip,color,.82);
      for(let b=0;b<leaves;b++){
        const t=b/leaves,w=size*(.19+.14*t);
        const point=p.clone().lerp(tip,t*.73);
        const end=ray(point,b*2.4+a,size*(.73-.43*t),size*bristle*(.51+.26*t));
        end.addScaledVector(dir,.4*size);
        const mid=point.clone().lerp(end,.49);
        const left=ray(mid,b*2.4+a-Math.PI/2,1.5*w,.001);
        const right=point;
        if(!b)m.face(start,neck,m.vertex(left,color,.58));
        m.face(m.vertex(left,color,.53+t*.41),m.vertex(right,color,.38+t*.35),m.vertex(end,color,.86+.6*t));
      }
    }
    if(i<[0,4,16,23][d]&&tilt<.82){
      const mid=ray(tip,a,.013,.027),q=ray(mid,a+.56,.012,.021+.016*bristle);
      const tangent=q.clone().sub(mid).normalize();
      m.branch([tip,mid,q],[.00081,.00063,.00049],0x9f5727,3);
      if(d===1)m.bud(q,.0027,.005,0xa57034,4);
      else{
        tangent.y*=.4;tangent.normalize();
        section(m,q,tangent,[[-.001,.00065,0x7d3b19],[.003,.0024,0x9b5c2d],
          [.007,.0022,0xd79343],[.0077,.002,0x712d19],[.009,.00034,0xc8844a]],5,-1);
      }
    }
  }
  // Uneven trails of older shoots break up the skirt beneath the fork.
  // These stemlets drape over the wood and retain scattered green tips.
  for(let i=0;i<[0,23,81,174][d];i++){
    const a=(i*2.4+phase+.38*roll())%turn;
    const y=(1.48+.61*roll())*rows/Math.PI;
    const p=surface(a,y),patch=.5+.5*Math.sin(a*5+phase+1.9);
    const length=.012+(.027+.061*patch)*roll()**1.51;
    const steps=d===3?4:d===2?3:2;
    let left,right,q=p;
    const color=i%4?0x726931:0x746039;
    for(let k=0;k<=steps;k++){
      const t=k/steps;
      const side=a+Math.sin(k*1.3+i)*.57;
      const next=ray(p,side,.017*t*(2-t),-length*t);
      const w=(.0048+.0031*patch)*(1-.93*t);
      const band=d>=2?-10.5:-1;
      const u=d>=2?.5:0;
      const age=t-2*(i%5);
      const l=m.vertex(ray(next,side+1.57,w,0),color,.52+.23*t,band-u,age);
      const r=m.vertex(ray(next,side-1.57,w,0),color,.68+.42*t,band+u,age);
      if(k){
        m.quad(left,right,r,l);
        const b=a+2.4*k;
        const tip=ray(q,b,.0086+.006*patch,-.015);
        m.face(left,right,m.vertex(tip,k===steps?0x97a641:0x868032,.8+.35*t,band,age));
      }
      q=next;left=l;right=r;
    }
  }
}

// A pendant, branching thallus. The palm of each fork is sampled at a
// node of its parent and every daughter tapers to a fine pale tip.
export function beard(m,random,d){
  const roll=growthStream(random),base=vec(0,.009,0);
  const tilt=roll()*turn;
  for(let i=0;i<[10,12,19,23][d];i++){
    const a=tilt+i*2.4+.4*roll(),r=.032+.065*roll();
    const length=.142+.263*roll()-.61*(r-.032);
    const dye=[0x8d9973,0xabb699,0xa6b692,0xb2c4a7][i%4];
    const shoot=(start,b,L,width,count,bend,scale)=>{
      const path=[start],radii=[width];
      for(let j=1;j<=count;j++){
        const t=j/count;
        const e=b+.52*Math.sin(t*6+i);
        const p=ray(start,b,bend*(1-Math.exp(-t*4)),-L*t);
        path.push(ray(p,e,scale*(.43*Math.sin(t*14+i+b)+.51*Math.sin(t*8+i)),0));
        radii.push(width*(1.08-.97*t+.16*Math.sin(j*2)));
      }
      radii[count]=width*.084;
      m.branch(path,radii,dye,3);
      return path;
    };
    if(!d){m.blade(base,ray(base,a,r,-length),.019,dye);continue;}
    const n=[0,5,10,15][d];
    const path=shoot(base,a,length,.0021,n,r,.013);
    for(let j=1;j<n;j++){
      const b=a+j*2.4;
      if(d===1||j%2===0){
        m.blade(path[j],ray(path[j],b,.021,-.04),d===1?.004:.0013,dye,.012);
        continue;
      }
      const count=d===2?4:7;
      const limb=shoot(path[j],b,.088-.035*j/n+.018*Math.sin(i*13+j),.00121,count,.032+.011*Math.cos(i*9+j),.004);
      for(let k=1;k<count;k++){
        const e=b+k*2.4;
        if(d>2&&k%3===1)shoot(limb[k],e,.038,.00087,3,.024,.003);
        else m.blade(limb[k],ray(limb[k],e,.014,-.021),.00083,dye,.007);
      }
    }
  }
}
