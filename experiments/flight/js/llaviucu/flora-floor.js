import { growthStream, lamina, grain, section } from './botany-organs.js';
import { orchid, bromeliad, moss, beard } from './botany-epiphytes.js';
import { vec, ray, turn, offset } from '../illincocha/plant-mesh.js';

import {piper} from './piper.js';

// Interpolate on the rendered rachis. Sampling the analytic curve between
// two coarse knots left daylight under the pinnae of the old frond.
function between(nodes,t){
  const f=t*(nodes.length-1),i=Math.min(Math.floor(f),nodes.length-2);
  return nodes[i].clone().lerp(nodes[i+1],f-i);
}

function fern(m,tree,random,d){
  const roll=growthStream(random),fine=d>=2,macro=d>2;
  const root=vec(0,-.074,0),h=tree?2.31:.092,R=tree?1.46:.68;
  const hub=vec(.012,h,.075);
  const trunk=tree?vec(-.087+roll()*.13,1,.027-.12*roll()):null;
  if(tree){
    m.branch([root,trunk,hub],[.159,.107,.138],0x432d22,d?9:5);
    // The youngest retained stipes clasp the upper shaft. Each one
    // leaves as a folded strap and keels as it dries. Its free end
    // droops back towards the trunk, without crossing the frond tips.
    for(let i=0;i<[7,14,25,51][d];i++){
      const a=i*2.4,age=i/51,kink=.23*Math.sin(5*a);
      const p=hub.clone().lerp(trunk,.012+.26*age**1.5);
      const base=ray(p,a,.104,0);
      const length=.072+.055*Math.cos(i*5)**2;
      const tip=ray(base,a,length,.072+.061*(1-age));
      const end=ray(tip,a+kink,.031+.036*Math.sin(a),-.12-.32*Math.cos(i*5)**2);
      const shell=i%3?0x704328:0x543524;
      if(!d){
        m.blade(base,tip,.034,shell,.012);
        m.blade(tip,end,.018,0x564125);
        continue;
      }
      lamina(m,macro?4:2,2,(t,u)=>{
        const mid=t<=.5?base.clone().lerp(tip,2*t):tip.clone().lerp(end,2*t-1);
        const w=(1-t*.94)*(.033+.016*Math.sin(t*Math.PI));
        const cross=ray(mid,a+Math.PI/2+kink*t,w*u,.011*u*u*(1-t));
        const q=ray(cross,a,.012*(1-u*u)+.012*Math.sin(t*4),0);
        return [q,t>.7?0x86633d:shell,.64+.3*t+.23*u+.31*(1-u*u)];
      },-1);
      if(macro&&i%2===0)m.blade(tip,ray(end,a+.43,.014,-.054),.0041,0xa37f49);
    }
  }
  if(!tree){
    m.branch([root,vec(0,.013,.025),hub],[.047,.042,.024],0x674629,d?6:3);
    for(let i=0;i<[4,6,31,57][d];i++){
      const a=i*2.4;
      const base=hub.clone().lerp(root,i%4*.092);
      const tip=ray(base,a,.072+.032*Math.sin(a*3),.019+.023*Math.cos(a*3));
      m.blade(base,tip,.021,i%2?0x76532b:0x675529,.012);
      if(fine)m.blade(tip,ray(tip,a,.026,-.064),.011,0x8a7734);
    }
  }
  if(tree&&fine){
    // Old stipe scars sit nearly flush in the fibrous mantle. Sink the
    // rim just inside the tapered shaft and let only the raised centre
    // catch light. This avoids wide brown polygons projecting into a
    // close view of a smaller fern growing beside the trunk.
    for(let j=0;j<73;j++){
      const t=j/73,a=j*2.4+.14*Math.sin(j*2);
      const fraction=t<.55?.121+t*1.59:(t-.55)*2.13;
      const p=t<.55?hub.clone().lerp(trunk,fraction):trunk.clone().lerp(root,fraction);
      const width=t<.55?.138-.031*fraction:.107+.052*fraction;
      const dye=[0x583828,0x483224,0x64442f,0x533728][j%4];
      const w=.018+.009*Math.cos(a*3)**2;
      const edge=ray(p,a,width-.011,0),centre=ray(p,a,width+.004+.003*Math.sin(a*7),.005);
      // Continue the fibrous bark across the scar. A solid pigment patch
      // showed up as a dark plate behind the much smaller ground fern.
      const n=macro?9:6;
      const u=1.5+.29*Math.sin(a*1.41);
      const c=m.vertex(centre,dye,.94+.18*Math.cos(a*2),u/8,.125);
      for(let i=0;i<n;i++){
        const b=turn*i/n+.39*Math.sin(a*3);
        const q=ray(edge,a+Math.PI/2,w*Math.cos(b),w*1.24*Math.sin(b));
        m.vertex(q,dye,.83+.2*Math.sin(b),(u+.08*Math.cos(b))/8,.125+.012*Math.sin(b));
      }
      for(let i=0;i<n;i++){
        const next=(i+1)%n;
        m.face(c,c+1+i,c+1+next);
      }
      if(macro){
        for(let i=-1;i<=1;i++){
          const slip=ray(centre,a+Math.PI/2,w*i*.37,-.016);
          const tip=ray(slip,a,.008,-.046-.046*Math.cos(j*7+i)**2);
          m.blade(centre,tip,.0045,0x6e5036,-.014);
        }
      }
    }
  }
  const n=14;
  const light=turn*roll(),sweep=roll()-.5;
  for(let k=0;k<n;k++){
    const a=light+k*2.4+roll()*.23,u=k/n;
    const radius=R*(1-.38*u)*(.88+.2*roll());
    const rise=R*((tree?.26:.36)+.41*u)*(.84+.26*roll());
    const lean=(roll()-.5)*.34+sweep*.31;
    const pigment=k<2?0x766929:k>11?0x7f9f42:[0x3d6b31,0x4e792f,0x306132][k%3];
    if((!d&&k%2)||(d===1&&k%3===1))continue;
    const spans=[2,6,12,18][d];
    const stem=Array.from({length:spans+1},(_,i)=>{
      const t=i/spans;
      const drop=(tree?.38:.24)-.42*u;
      return ray(hub,a+lean*t,radius*t,rise*Math.sin((tree?2.61:2.27)*t)-R*drop*t*t);
    });
    if(!d){
      m.blade(hub,stem[1],radius*.11,pigment,.067);
      m.blade(stem[1],stem[2],radius*.094,pigment,.083);
      continue;
    }
    const thickness=tree?.013:.006;
    m.branch(stem,stem.map((p,i)=>thickness*(1-.94*i/spans)),0x829849,3);
    const pairs=fine?18:9;
    for(let j=0;j<pairs;j++)for(const side of [-1,1]){
      const t=.15+.836*(j+(side>0?.38:0))/pairs;
      const p=between(stem,t),b=a+2*lean*t+side*(1.28-.52*t);
      const length=radius*(tree?.159:.14)*(.1+Math.sin(Math.PI*t)**1.23)*(1-.37*t);
      const width=radius*(tree?.34:.49)/pairs*(1-.69*t**4);
      const slope=rise*2.53*Math.cos(2.53*t)/radius;
      const tip=ray(p,b,length,length*(slope*.36-.25+.14*Math.cos(j+k)));
      if(!fine){m.blade(p,tip,width,pigment,.006);continue;}
      const mid=p.clone().lerp(tip,.5);mid.y+=length*.095;
      const path=[p,mid,tip];
      lamina(m,2,2,(v,w)=>{
        const size=width*(.07+Math.sin(v*Math.PI));
        return [ray(between(path,v),b-Math.PI/2,size*w,size*(.24*w*w+.22*side*w)),
          pigment,.61+.46*v+.17*w*w+.28*u];
      });
      if(macro){
        const pieces=tree?5:4;
        for(let l=0;l<pieces;l++)for(const sign of [-1,1]){
          const f=.07+.76*(l+(sign>0?.48:0))/pieces;
          const edge=between(path,f);
          const q=ray(edge,b+sign*.94,width*(1.57-.45*f),width*(.28*sign*side-.21));
          q.y+=slope*.14*width;
          m.blade(edge,q,length*.086,pigment,.002,.68+.17*f+.27*u);
        }
      }
    }
  }
  if(!d)return;
  const angle=light+.53;
  const axis=ray(hub,angle,R*.133,R*(tree?.56:.74));
  const points=[hub,hub.clone().lerp(axis,.58),axis],widths=[R*.014,R*.012,R*.009];
  const center=ray(axis,angle+Math.PI,R*.065,0);
  const nCoil=macro?38:fine?25:13;
  for(let i=1;i<=nCoil;i++){
    const a=i*11/nCoil,r=R*.065*Math.exp(-.18*a);
    points.push(ray(center,angle,r*Math.cos(a),r*Math.sin(a)));
    widths.push(R*.009*(1-.64*i/nCoil));
  }
  m.branch(points,widths,0x9faa4c,fine?5:3);
  if(macro)for(let k=1;k<nCoil;k++){
    const p=points[k+1];
    const b=light+k*2.4;
    m.blade(p,ray(p,b,R*.014,R*.018),R*.006,k%2?0x9b8538:0x7b6932);
  }
}

function marsh(m,s,random,d,sedge){
  const roll=growthStream(random),fine=d>=2,macro=d>2;
  const base=vec(0,-.054,0);
  for(const [i,p] of s.flowers.entries()){
    const a=2.4*i+.28;
    if(!d){
      m.blade(base,p,.017,0x718139,.046);
      m.bud(p,.016,sedge?.045:.037,0x8b5931,3);
      m.blade(base,ray(base,a,.14,sedge?.34:.88),.019,0x577536,.078);
      continue;
    }
    const start=p.clone().multiplyScalar(.45);start.y=base.y;
    const bend=ray(start.clone().lerp(p,.49),a+.67,.022,.012);
    const tip=ray(p,a+.23,sedge?.007:.023,sedge?.057:.112);
    m.branch([start,bend,p,tip],sedge?[.003,.002,.0015,.00051]:[.0085,.007,.005,.001],0x667b36,d===1?3:6);
    if(sedge){
      const low=p.clone().lerp(bend,.044/p.distanceTo(bend));
      const axis=tip.clone().sub(low).normalize();
      if(!fine){m.bud(p,.008,.045,0x573224);continue;}
      section(m,p,axis,[[-.041,.0014,0x83513a],[-.031,.005,0x441e16],
        [.028,.0048,0x51271a],[.049,.0012,0x9a6b41]],6,-1);
      for(let j=0;j<23;j++){
        const theta=j*2.4+a;
        const q=p.clone().addScaledVector(axis,(j-11)*.0034);
        const fruit=ray(q,theta,.0059,.0059);
        const hook=ray(fruit,theta,.0044,.0071+.0017*Math.sin(j*6+i));
        const barb=ray(hook,theta,.0023,-.0024);
        if(macro){
          const dir=fruit.clone().sub(q).normalize();
          grain(m,fruit,dir,.005,.0019,j%3?0x7d4425:0x9e683e,5);
          m.branch([fruit,hook,ray(hook,theta,.0015,.00051),barb],
            [.00067,.00046,.00038,.00016],0x995126,4);
        }else m.branch([q,hook,barb],[.0024,.0007,.00028],0x77411f,3);
      }
    }else{
      // Several compact spikelets arise on one side below a long green
      // continuation of the culm. Each bract is anchored to the spikelet.
      for(let j=0;j<(fine?7:3);j++){
        const b=a+1.23*Math.sin(9*j+i);
        const reach=.014+.018*Math.sin(j*4)**2;
        const foot=ray(p,b,reach*.44,.006+j*.0035);
        const q=ray(foot,b,reach*.59,.009+.013*Math.cos(j*5+i));
        const dir=q.clone().sub(foot).normalize();
        m.twig(p,foot,.0019,0x99753d,3);
        const hue=j%2?0xa35a27:0x854021;
        if(!fine){m.bud(foot,.009,.013,hue,4);continue;}
        const length=foot.distanceTo(q)+.005;
        grain(m,foot.clone().addScaledVector(dir,length*.46),dir,length*.56,.0057,hue,5);
        if(macro){
          const side=dir.clone().cross(vec(0,1,0)).normalize();
          for(let n=0;n<21;n++){
            const t=n/21;
            const v=side.clone().applyAxisAngle(dir,n*2.4);
            const center=foot.clone().addScaledVector(dir,length*t);
            const end=center.clone().addScaledVector(dir,.006).addScaledVector(v,.005*Math.sin(t*Math.PI)+.0015);
            m.blade(center,end,.0033,n%3?0xbc7632:0xd09147,.001);
          }
        }
      }
    }
  }
  if(!d)return;
  for(let i=0;i<(sedge?35:13);i++){
    const a=i*2.4+.44*roll(),r=.093+roll()*.17;
    const height=sedge?.13+.32*roll():.36+.51*roll();
    const twist=.56*roll()-.28,origin=ray(base,a,roll()*.061,0);
    const color=i%8===0?0x947039:i%2?0x798f4b:0x496938;
    if(!fine){m.blade(origin,ray(origin,a,r,height),.009,color,.044);continue;}
    lamina(m,macro?13:7,macro?4:2,(t,u)=>{
      const span=(sedge?.006:.009)*(.06+1-t**2.3);
      const mid=ray(origin,a+twist*t,r*t*t,height*(t+(sedge?.34:.11)*Math.sin(Math.PI*t)));
      const q=ray(mid,a-Math.PI/2+twist*2*t,u*span,u*u*span*.51);
      return [q,color,.47+.66*t+.2*Math.abs(u)+.09*Math.sin(t*21)];
    });
  }
}

function iris(m,s,d){
  const base=vec(0,-.045,0),fine=d>=2,macro=d>2;
  for(let k=0;k<17;k++){
    const tip=vec((k-8)*.024,.38-.027*Math.abs(k-8),.064*Math.sin(k));
    if(!fine){m.blade(base,tip,.014,0x4b7639,.022);continue;}
    lamina(m,macro?16:8,macro?6:2,(t,u)=>{
      const mid=base.clone().lerp(tip,t);
      mid.y+=.024*Math.sin(t*Math.PI);
      const q=ray(mid,.66*Math.sin(k*3)+t*.36,.009*u*(1-t**4),.004*u*u);
      return [q,k%3?0x467432:0x719148,.56+.53*t+.12*u*u+.09*Math.cos(13*u)];
    });
  }
  for(const [i,p] of s.flowers.entries()){
    m.twig(base,p,.004,0x748035);
    for(let j=0;j<6;j++){
      const a=j*turn/6+.93*i;
      if(!fine){m.blade(p,ray(p,a,.032,.007),.011,0x7288e2,-.005);continue;}
      lamina(m,macro?12:7,macro?8:4,(t,u)=>{
        const b=Math.sin(t*Math.PI);
        const w=(j%2?.009:.011)*(.024+b**.61)*(.59+.94*t);
        const mid=ray(p,a,t*(j%2?.028:.032),.009*t+.005*b-.003*t*t);
        const q=ray(mid,a-Math.PI/2,w*u,.0024*u*u*b+.001*u*Math.sin(j*7+13*t));
        const hue=t<.2?0xd4e3ed:j%2?0x7e86d8:0x766ccd;
        return [q,hue,.78+.33*t+.18*u*u+.08*Math.cos(11*u)];
      },-3);
    }
    if(!fine){if(d)m.bud(p,.005,.006,0xffd141);continue;}
    for(let j=0;j<3;j++){
      const q=ray(p,j*turn/3,.003,.01);
      m.twig(p,q,.00084,0xfff7ef,4);
      grain(m,q,vec(0,1,0),.0036,.0013,0xffbd19,macro?8:5);
    }
    const neck=base.clone().lerp(p,.91);
    for(let j=0;j<3;j++)m.blade(neck,ray(p,j*2.4,.008,.001),.005,0x748342,.003);
  }
}

export function lowPlant(m,{id},s,rand,d){
  switch(id){
    case 'piper':return piper(m,s,rand,d);
    case 'tree-fern':
    case 'forest-fern':return fern(m,id==='tree-fern',rand,d);
    case 'orchid':return orchid(m,s,rand,d);
    case 'bromeliad':return bromeliad(m,s,rand,d);
    case 'lichen':return beard(m,rand,d);
    case 'moss':return moss(m,rand,d);
    case 'uncinia':
    case 'totora':return marsh(m,s,rand,d,id==='uncinia');
    case 'orthrosanthus-fan':return iris(m,s,d);
    default:throw new RangeError('Unknown understory plant '+id);
  }
}
