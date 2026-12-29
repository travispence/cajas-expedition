// Dimensions in mm, local water surface y = 0. See Flora del páramo del
// Cajas, pp. 249–250 and 260–261. Work down from the marked shoots so the
// same nodes, leaf tips and flower centres survive each change of sampling.
import { offset, plantMesh, ray, turn, vec } from './plant-mesh.js';
import { randomSequence } from './site.js';

const start=vec(0,0,0),sin=Math.sin,cos=Math.cos;
const up=vec(0,1,0);
const metres=p=>p.clone().multiplyScalar(.001);

// Follow a midrib under two curved margins. Use the same strip for a
// floating leaf, narrow emergent blade or petal. U selects transmission
// in the shared forest material. Keep the bright upper surface facing up.
function lamina(m,p,a,rise,length,width,tint,back,level,flower=false){
  const end=ray(p,a,length,rise);
  const side=vec(-sin(a),0,cos(a));
  const vertex=(p,t,light)=>m.vertex(p,t,light,flower?-3:-2);
  const rings=level===2?9:level?4:2;
  let prev;
  for(let j=0;j<=rings;j++){
    const t=j/rings,bow=sin(Math.PI*t);
    const w=width*bow**.65*(flower?.46+.89*t:1.10-.22*t);
    const c=p.clone().lerp(end,t);
    c.y+=(flower?-.54:.31)*bow;
    const base=j===0,tip=j===rings;
    const edge=c.clone().addScaledVector(up,.18*w);
    const shade=base?.62:.81+.22*t;
    const mid=vertex(c,t<.15?back:tint,shade*1.07);
    if(base){prev=mid;continue;}
    if(tip){m.face(prev+1,mid,prev);m.face(prev,mid,prev+2);continue;}
    const left=vertex(edge.clone().addScaledVector(side,w),tint,shade);
    const right=vertex(edge.clone().addScaledVector(side,-w),tint,shade*.92);
    if(j===1){m.face(prev,left,mid);m.face(prev,mid,right);}
    else {m.quad(prev,prev+1,left,mid);m.quad(prev,mid,right,prev+2);}
    prev=mid;
  }
}

// A short, fan-shaped petal broadens from a yellow claw.
// Its open upper margin curves across the width of the petal.
function petal(m,p,b,rise,len,w){
  let row;
  for(let j=0;j<=10;j++){
    const t=(1-cos(Math.PI*j/10))*.5;
    const width=w*(.19+.81*sin(Math.PI*t**1.48)**.52);
    const mid=ray(p,b,len*t,rise*(t*t*.73+t*.27));
    for(let k=0;k<=6;k++){
      const f=(k-3)/3;
      const q=ray(mid,b+turn/4,f*width,width*.21*f*f+.11*sin(5*t+b));
      q.y+=.031*sin(k*2.67)*sin(t*Math.PI);
      const shade=.72+.23*t+.067*cos(k*1.83)-.035*f*f;
      const c=t<.16?0xe7ae28:t<.42?0xffeea9:k===0||k===6?0xfff9ee:0xf5f5e8;
      const id=m.vertex(q,c,shade,-3);
      if(j&&k)m.quad(row+k-1,row+k,id,id-1);
      if(k===6)row=id-k;
    }
  }
}

// Slender pale peduncles can turn slightly towards the light. Use
// overlapping nodes for a smooth bend and spots on the older stalk.
function scape(m,p,mid,top,fruit){
  for(let j=0;j<=14;j++){
    const u=j/14;
    const centre=p.clone().lerp(top,u);
    const bend=mid.clone().sub(p.clone().lerp(top,.5));
    centre.addScaledVector(bend,4*u*(1-u));
    const w=.48+.21*(1-u)**2+.2*u**9;
    for(let k=0;k<9;k++){
      const d=turn*k/9,spot=sin(347*j+13.1*k);
      const color=fruit&&spot>.91?0x785335:spot>.988?0x998136:u>.79?0xc7b751:0xabb34d;
      const q=ray(centre,d,w,0);
      const id=m.vertex(q,color,.79+.12*cos(d)+.17*u,-2);
      const next=k===8?id-8:id+1;
      if(j)m.quad(id-9,id,next,next-9);
    }
  }
}

// Bulging centre built of separate pistils. The mug-shaped calyx
// and the clustered green achenes echo the companion heads on p. 260.
function grain(m,p,r,h,color,n=5){
  const pole=m.vertex(offset(p,0,-h,0),color,.42,-3);
  for(let i=0;i<3;i++){
    const v=i-1;
    for(let k=0;k<n;k++){
      const a=turn*k/n,f=1-.30*v*v;
      const j=m.vertex(ray(p,a,r*f,v*h*.68),color,.85+v*.25+.1*cos(a),-3);
      const next=k===n-1?j+1-n:j+1;
      if(i)m.quad(j-n,j,next,next-n);
      else m.face(pole,j,next);
    }
  }
  const top=m.vertex(offset(p,0,h,0),color,1.12,-3);
  for(let k=0;k<n;k++)m.face(top,top-n+(k+1)%n,top-n+k);
}

function blossom(m,p,a,level,fruit=false){
  const head=offset(p,0,.68,0);
  if(!fruit)for(let i=0;i<5;i++){
    const b=a+i*turn/5+.031*sin(i*9),rise=1.35+.33*sin(i+a),l=3.27+.18*sin(7*i);
    if(level===2){
      petal(m,p,b,rise,l,1.13);
      lamina(m,offset(p,0,-.34,0),b+.55,.33,1.63,.59,0x8e864c,0x988347,1);
    }else lamina(m,p,b,rise,l,1.13,0xfffbea,0xd9be5a,level,true);
  }
  const color=fruit?0x798931:0xd4871f;
  if(level!==2){
    m.bud(head,fruit?1.9:1.06,fruit?1.66:.91,color,6);
    return;
  }
  grain(m,head,fruit?1.63:.98,fruit?1.59:.93,color,9);
  const n=fruit?21:28;
  for(let i=0;i<n;i++){
    const u=i/n,r=Math.sqrt(1-u*u),b=i*2.4+a;
    const q=ray(head,b,r*(fruit?1.79:1.06),u*(fruit?1.71:1.04)-.03);
    const c=fruit?i%3?0x899e33:0x6a7a23:i%4?0xedd337:0xddaf18;
    const size=1+.084*sin(8*i+a);
    grain(m,q,(fruit?.56:.22)*size,(fruit?.65:.239)*size,c,fruit?9:7);
    if(fruit){
      const style=ray(q,b,.45*r,u*.42);
      m.twig(style,ray(style,b+.29,.21*r,.39),.096,0xbab556,3);
    }
  }
}

// An elliptic blade lies close to the water. Keep the lowest margin
// a quarter millimetre above the mean plane so it does not flicker
// under the depth buffer. Darken that margin and roll one edge.
function pad(m,p,a,l,w,c){
  m.margin?.pool(ray(p,a,l*.51,0),a,l*.5+3,w+2.7,.79,true);
  const ribs=[-1,-.93,-.58,-.19,-.052,0,.052,.19,.58,.93,1];
  const side=vec(-sin(a),0,cos(a));
  const vertex=(q,c,s)=>m.vertex(q,c,s,-2);
  const base=vertex(p,0xb2b95c,.84);
  let prev;
  for(let j=1;j<11;j++){
    const t=(1-cos(Math.PI*j/11))*.5,arch=sin(t*Math.PI);
    const mid=ray(p,a,l*t,.09*t+.29*arch);
    const width=w*arch**.51*(.97+.06*t);
    for(let k=0;k<ribs.length;k++){
      const u=ribs[k],outer=Math.abs(u);
      const v=mid.clone().addScaledVector(side,width*u);
      v.y+=arch*(.22*outer+.21*u*sin(a))+.028*sin(7*k+a+1.6*j);
      const tan=outer>.94&&cos(5*a)>.85;
      const vein=k===5&&j<9;
      const color=tan?0xbb8f44:vein?0xb6bd69:outer===1?0x829845:c;
      const shade=(.86+.16*t+.13*cos(j*1.3+a+u*4)+.091*sin(j*5.21+k))*(outer>.93?.81:1);
      const id=vertex(v,color,shade);
      if(!k)continue;
      if(!prev)m.face(base,id,id-1);
      else m.quad(prev+k-1,prev+k,id,id-1);
    }
    prev=base+1+(j-1)*ribs.length;
  }
  const tip=vertex(ray(p,a,l,.09),c,1);
  for(let k=1;k<ribs.length;k++)m.face(prev+k-1,prev+k,tip);
}

function petiole(m,p,leaf,a,arc,length){
  const path=[],radii=[];
  for(const t of [0,.045,.16,.31,.52,.72,.91,1]){
    const q=ray(p,a-(1-t)*arc,length*t,0);
    q.y=.36-.095*sin(5*t+a)+(p.y-.36)*Math.max(0,1-t*2.8)**2;
    if(!t)q.y=p.y;
    if(t===1)q.copy(leaf);
    path.push(q);
    radii.push(.34+.32*(1-t)**8+.061*t**7);
  }
  m.margin?.trail(path,1.78,.61);
  m.branch(path,radii,cos(a)>.3?0x96a45b:0xb1b767,4);
  const sheath=ray(p,a-arc,3.42,1.04);
  m.blade(p,sheath,.72,0x8e973e,.33);
}

// Three staggered stolons. Long petioles rise from sheathing nodes and
// skim the surface before entering their blades. The section is shown at
// the waterline, with the ends of the runners continuing below it.
function runners(m,random,level,organs){
  const {Flower,Leaf}=organs;
  const bearing=turn*random();
  for(let j=0;j<3;j++){
    const d=bearing+(random()-.5)*.86;
    const side=vec(-sin(d),0,cos(d)),nodes=[];
    for(let i=0;i<8;i++){
      const b=i*1.21+j;
      const p=ray(start,d,(i-3.5)*40,.27+.64*sin(b));
      p.addScaledVector(side,(j-1)*87+17*sin(b+.4));
      if(i===0||i===7)p.y=-.18;
      if(i>1&&i<6)p.y=Math.max(.32,p.y);
      nodes.push(p);
      const angle=d+(.76+random()*1.63)*(i%2?-1:1);
      for(let k=0;k<3;k++){
        const a=angle+k*2.36;
        const reach=17+random()*45,arc=sin(i+2.5*k+j)*.67;
        const leaf=ray(p,a,reach,0);
        leaf.y=.37;
        const l=10+5*random(),w=2.6+1.39*random();
        const colour=[0x708339,0x819343,0x4f7438,0x658139][(i+k+j)%4];
        if(!level&&k)continue;
        if(!level)m.twig(p,leaf,.48,0x98a455,3);
        else{
          const arm=ray(p,a-arc*.53,reach*.36,0);
          arm.y=.21+.1*sin(i+k);
          if(level===2){
            petiole(m,p,leaf,a,arc,reach);
          }else m.branch([p,arm,leaf],[.53,.41,.35],0x99a450,3);
        }
        if(level===2)pad(m,leaf,a+arc,l,w,colour);
        else lamina(m,leaf,a+arc,.09,l,w,colour,0x95a34e,level);
        Leaf.push(metres(ray(leaf,a+arc,l*.5,.35)));
      }
      if(i!==2&&i!==5&&i!==3)continue;
      if(level)for(const sign of [-1,1]){
        const side=angle+.71*sign;
        const leaf=ray(p,side,7,.12);
        m.margin?.trail([p,leaf],2,.56);
        m.twig(p,leaf,.52,0x8c9e3a,3);
        if(level===2)pad(m,leaf,side,10.4,2.92,0x748433);
        else lamina(m,leaf,side,.36,10.4,2.92,0x7e8b31,0x637a35,level);
      }
      m.margin?.pool(p,angle,8,6,.46);
      const top=ray(p,angle+.29,11,13+random()*9);
      if(level){
        const mid=p.clone().lerp(top,.46);
        mid.addScaledVector(side,sin(b)*1.9);
        if(level===2)scape(m,p,mid,top,i===3);
        else m.branch([p,mid,top],[.69,.52,.41],0xa5a441,3);
      }else m.twig(p,top,.75,0x8c9028,3);
      blossom(m,top,angle,level,i===3);
      (i===3?organs.Fruit:Flower).push(metres(top));
    }
    // The distal sheaths stay at the surface while the runner sinks.
    for(const [k,sign] of [[0,-1],[7,1]]){
      const p=nodes[k],q=ray(p,d,12*sign,-.61);
      const end=ray(q,d+.41,14*sign,-4);
      if(level)m.branch([p,q,end],[.77,.63,.46],0x646331,3);
      else m.twig(p,end,.77,0x646331,3);
    }
    m.margin?.trail(nodes,2.8,.65);
    m.branch(nodes,nodes.map((p,i)=>.71+.12*sin(i*7.1)),0x83913e,level===2?5:3);
  }
}

// The pinnate leaf has a continuous rachis. Short paired pinnae
// flex into the direction of growth, with a pale line near their tips.
function frond(m,p,a,r){
  const tip=ray(p,a,13.8,1.62);
  m.blade(p,tip,.29,0x998743);
  for(let j=0;j<7;j++){
    const t=(j+.59)/8;
    const q=p.clone().lerp(tip,t);
    const l=6.26*(1-t*.63);
    for(const sign of [-1,1]){
      const b=a+sign*(1.31-.63*t+.24*r());
      const edge=ray(q,b,l*.54,.49+1.62*r());
      const h=ray(edge,b-sign*.37,l*.51,.12+r());
      if(q.y<-.49)h.y=Math.min(-.19,h.y);
      const dark=q.y<-.2,green=dark?0x6b742d:j%3?0x9d9b33:0xb7b645;
      const cross=vec(-sin(b),0,cos(b));
      const base=m.vertex(q,green,.56,-2);
      const u=m.vertex(edge.clone().addScaledVector(cross,.19),green,.89,-2);
      const v=m.vertex(edge.clone().addScaledVector(cross,-.19),green,.75,-2);
      const point=m.vertex(h,dark?0x858a2a:0xc4bd44,1.11,-2);
      m.face(base,u,v);m.face(v,u,point);
    }
  }
}

// Progressive teeth on a simple aerial leaf. Keep its midrib and
// outline aligned between the shoulder view and the high power lens.
function aerial(m,p,d,rise,length,width,color,tip,shade){
  const side=vec(-sin(d),0,cos(d));
  const end=ray(p,d,length,rise);
  const count=18;
  const v=(q,c,s)=>m.vertex(q,c,s*shade,-2);
  let last,echo;
  for(let i=0;i<=count;i++){
    const u=i/count;
    const arch=sin(u*Math.PI),w=width*arch**.89*(1.33-.66*u);
    const mid=p.clone().lerp(end,u).addScaledVector(side,arch*.49*cos(d*5));
    mid.y+=arch*(.23+.14*rise);
    const centre=v(mid,u<.2?0x805138:u>.51?color:0x919238,.73+.31*u);
    if(!i){last=centre;echo=centre;continue;}
    if(i===count){
      m.margin?.echo(echo+1,centre,echo+2);
      m.face(last+1,centre,last);m.face(last,centre,last+2);continue;
    }
    // Teeth taper towards the apex. Alternate smaller sinuses and
    // forward-reaching teeth, each slightly offset from its opposite.
    for(const sign of [1,-1]){
      const tooth=i%2?0:1;
      const edge=mid.clone().addScaledVector(side,w*sign*(tooth?1:.77+.16*u+.035*sin(9*i+d)));
      edge.y+=w*(.25+sign*.21*sin(d+u));
      if(tooth)edge.addScaledVector(end.clone().sub(p),(.049+.006*sign)*arch);
      const margin=u>.78||tooth&&u>.5?tip:color;
      v(edge,margin,(.62+.33*u+sign*.094)*(.96+.22*tooth+.079*cos(3.2*d+6*i)));
    }
    // Three sections of the real outline give the reflected blade
    // some curvature even when the water moves through a narrow angle.
    if(m.margin&&(i===4||i===9||i===14)){
      if(i===4)m.margin.echo(echo,centre+1,centre+2);
      else m.margin.echo(echo+1,centre+1,centre+2,echo+2);
      echo=centre;
    }
    if(i===1){m.face(last,centre+1,centre);m.face(last,centre,centre+2);}
    else {m.quad(last,last+1,centre+1,centre);m.quad(last,centre,centre+2,last+2);}
    last=centre;
  }
}

// At a growing tip the cut end of a tube should never show. Swell
// each short node, taper through the next internode and finish in a
// tight bud. Keep a submerged section for viewing from below in Taller.
function shoot(m,nodes){
  const side=vec(1,0,0),w=[1.16,1.08,1.04,.92,.84,.73,.64,.58];
  const slices=[];
  const last=nodes.length-1;
  for(let i=0;i<=last;i++){
    const p=nodes[i],tangent=(nodes[i+1]??p).clone().sub(nodes[i-1]??p).normalize();
    if(i>0)slices.push([p.clone().lerp(nodes[i-1],.19),w[i]*.96,tangent,false]);
    slices.push([p,w[i]*(i===last?.8:1.16),tangent,true]);
  }
  const apex=nodes[last];
  const tip=slices.at(-1)[2];
  slices.push([apex.clone().addScaledVector(tip,.52),.21,tip,true]);
  let ring;
  for(const [i,[p,r,axis,node]] of slices.entries()){
    const cross=axis.clone().cross(side).normalize();
    side.crossVectors(cross,axis).normalize();
    for(let k=0;k<8;k++){
      const a=turn*k/8;
      const q=p.clone().addScaledVector(side,r*cos(a)).addScaledVector(cross,r*sin(a));
      const c=i===slices.length-1?0xafa231:i<4?0x644837:node?0x843832:0xb43747;
      const idx=m.vertex(q,c,.88+.23*cos(a)+.07*sin(k*5+i),-2);
      const next=k===7?idx-7:idx+1;
      if(i)m.quad(idx-8,next-8,next,idx);
      if(m.margin&&node&&p.y>=0&&k===7){
        const start=idx-7;
        if(ring!==undefined)for(let j=0;j<8;j+=2){
          const after=(j+2)%8;
          m.margin.echo(ring+j,ring+after,start+after,start+j);
        }
        ring=start;
      }
    }
  }
  const end=m.vertex(apex.clone().addScaledVector(tip,.66),0xa4ae36,.84,-2);
  for(let i=0;i<8;i++)m.face(end-8+i,end-8+(i+1)%8,end);
}

// Low branches trail just at the surface between the vertical shoots.
// Only their uppermost leaves appear above the game's opaque water.
function drift(m,anchor,a,level,r){
  const nodes=[anchor];
  for(let i=1;i<=5;i++){
    const t=i/5;
    const b=a+.21*sin(i*.84);
    nodes.push(ray(anchor,b,12*i,.68+1.08*sin(i*1.3)-7*t**6));
  }
  m.margin?.trail(nodes,6.6,.45,false);
  m.branch(nodes,[1.22,1.06,1,.92,.81,.65],0x825442,level===2?5:3);
  for(let i=1;i<=4;i++){
    const p=nodes[i],d=a+.61*i;
    for(let k=0;k<4;k++){
      const b=d+k*turn/4;
      if(level===2)frond(m,p,b,r);
      else m.blade(p,ray(p,b,12,2.3),1.93,0x747932,.61);
    }
  }
}

// Broad arcs are sections of prostrate stems between the shoots.
// They pass in and out of the surface layer. Wet portions are darker
// and carry a short, broken light edge on the sunward side.
function crossing(m,a,b,phase,level){
  const right=vec(b.z-a.z,0,a.x-b.x).normalize();
  const points=[];
  for(let i=0;i<=12;i++){
    const t=i/12,arch=sin(Math.PI*t);
    const p=a.clone().lerp(b,t).addScaledVector(right,arch*(11*sin(3*t+phase)-15));
    p.y=.19+arch*(.42*cos(i*.91+phase)-.36);
    points.push(p);
    if(i&&i<12&&i%3===0){
      const d=Math.atan2(right.z,right.x)+phase*.38+.74*i;
      for(let k=0;k<4;k++){
        const axis=d+k*turn/4;
        const end=ray(p,axis,11.5,.34+.43*cos(d));
        m.blade(p,end,.39,0x525d29,.44);
        if(level===2)for(let j=0;j<6;j++){
          const u=.12+.124*j,q=p.clone().lerp(end,u);
          for(const sign of [1,-1]){
            const tip=ray(q,axis+sign*(1.01-.35*u),5.5-3.5*u,.51*sin(j+phase));
            m.blade(q,tip,.29,j%2?0x585929:0x677433,.41);
          }
        }
      }
    }
  }
  m.margin?.trail(points,3.2,.50);
  m.branch(points,points.map((p,i)=>.73+.12*cos(i*2.1)),0x664c33,level===2?5:3);
  if(level===2)for(let i=1;i<11;i++){
    const p=points[i],q=points[i+1];
    if(p.y<.09)continue;
    const v=p.clone().addScaledVector(right,.63);v.y+=.39;
    const w=q.clone().addScaledVector(right,.63);w.y+=.39;
    m.blade(v,w,.18,0xc8b967,.06,.64);
  }
}

function whorls(m,random,level,organs){
  const {Whorl,Frond}=organs;
  const count=level?15:7;
  const patches=[],stolons=[],waterline=[];
  for(let j=0;j<count;j++){
    const a=random()*turn,span=(j>=5&&j%3!==2?.43:.72)+.59*random(),n=j%4===2?5:4;
    const index=j%5;
    if(j<5){
      patches.push(ray(start,2.4*j+.24*a,j?60+12*j:0,0));
      stolons.push(ray(patches[index],a+2.2,37,-12));
    }
    const origin=stolons[index];
    const anchor=j<5?patches[index]:ray(patches[index],a+1.9,19+6*sin(a*8),0);
    const r=randomSequence(Math.floor(1e7*random()));
    const arch=(j%3===1?4.6:1.46)+4.8*r(),roll=.61+r()*.68;
    const nodes=[-21,-8,.13,5,13,19,23,25].map((h,i)=>
      ray(anchor,a+.082*i,arch*(i-2)-.21*(i-2)**2,h*span));
    nodes[0]=origin;
    nodes[1].lerp(origin,.33);
    const tip=nodes.at(-1);
    Whorl.push(metres(tip));Frond.push(metres(nodes[1]));
    if(!level){
      m.branch([nodes[1],nodes[3],nodes[5],tip],[1.38,1.11,.96,.73],0x88373b,3);
      for(const h of [3,5,7])for(let k=0;k<4;k++){
        const b=a+k*turn/n+.69*h;
        m.blade(nodes[h],ray(nodes[h],b,14-1.56*(h-2),.31*(h-2)**2*roll),2,h===3?0x747131:0xa17140);
      }
      continue;
    }
    if(j<5){
      waterline.push(nodes[2]);
      drift(m,nodes[2],a-1.4,level,r);
    }
    m.margin?.pool(anchor,a,21,16,.44);
    m.margin?.pool(anchor,a,4.6,3.9,.67);
    if(level===2)shoot(m,nodes);
    else m.branch(nodes,[1.24,1.1,1.09,.95,.87,.77,.71,.58],0x984038,3);
    for(let h=level===2?1:2;h<nodes.length;h++){
      const p=nodes[h],b=a+h*.69;
      const green=h<4?0x646c31:h===7?(j%3===2?0xc87854:0xaabe52):
        j%3?0xad7542:0x829435;
      for(let k=0;k<n;k++){
        const d=b+k*turn/n+.061*sin(h*13.2+k*1.4+a);
        if(h<3){
          if(level===2)frond(m,p,d,r);
          else m.blade(p,ray(p,d,14,1.7),2.1,0x858536,.53);
        }
        else{
          const rise=.31*(h-2)**2*roll+.94*sin(k*7.1+a);
          const len=(14-1.56*(h-2))*(.94+.10*cos(8.4*k+a));
          if(level===2)aerial(m,p,d,rise,len,2.09,green,j%3===0?0xc47d44:0xc8ba56,.92+.22*sin(3*d));
          else lamina(m,p,d,rise,len,2.09,green,0x8d523a,0);
        }
      }
    }
  }
  if(level)for(const [i,j] of [[1,3],[4,0],[0,2]]){
    crossing(m,waterline[i],waterline[j],i+.3*j,level);
  }
}

export function aquaticPatch(white,seed,level,margin){
  const m=plantMesh(randomSequence(seed+471));
  if(level===2)m.margin=margin;
  const organs=white?{Flower:[],Fruit:[],Leaf:[]}:{Whorl:[],Frond:[]};
  (white?runners:whorls)(m,randomSequence(seed),level,organs);
  const g=m.geometry();
  // plantMesh normally receives metres and marks twigs >= 9 mm as
  // woody bark. These millimetre-scale shoots and petioles are green.
  const uv=g.attributes.uv;
  for(let i=0;i<uv.count;i++)if(uv.getX(i)>0)uv.setXY(i,-2,0);
  g.scale(.001,.001,.001);
  g.userData.organs=organs;
  return g;
}
