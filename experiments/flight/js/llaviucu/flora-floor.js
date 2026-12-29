import { vec, ray, turn, offset } from '../illincocha/plant-mesh.js';

function piper(m,s,rand,d){
  const root=vec(0,-.06,0);
  const nodes=[root,vec(-.034,.38,.046),vec(.076,.65,.14),vec(.014,.96,.073)];
  m.branch(nodes,[.019,.014,.01,.003],0x57733d,d?6:3);
  const p=s.perches[0];
  // The midrib has a flat patch at the resting point. Raise the edges
  // slightly and arch the tip down past the last pair of lateral veins.
  const left=offset(p,-.114,0,-.109),right=offset(p,.114,-.013,.109);
  m.twig(nodes[2],d?offset(left,0,-.022,0):left,.006,0x7f9346);
  if(d){
    const steps=d===2?18:8,veins=[];
    for(let i=0;i<=steps;i++){
      const t=i/steps,w=.097*Math.sin(Math.PI*t)**.74*(1.3-.6*t);
      const mid=left.clone().lerp(right,t);
      mid.y=p.y-.022*(2*t-1)**2-.001;
      const l=offset(mid,-w*.71,.24*w,w*.71),r=offset(mid,w*.71,.24*w,-w*.71);
      const k=m.vertex(l,0x548334,i%2?.81:.94);
      m.vertex(mid,0x3b622c);
      m.vertex(r,0x51863c,i%2?.95:.85);
      if(i){
        m.quad(k-3,k,k+1,k-2);
        m.quad(k-2,k+1,k+2,k-1);
      }
      if(i>0&&i<steps&&i%2===0){
        for(const tip of [l,r])veins.push([offset(mid,-.016,.0009,-.017),tip]);
      }
    }
    // Keep adjacent rows consecutive in the index buffer. Interleaving
    // the vein vertices here cuts wedges out of the blade beneath the frog.
    for(const [start,tip] of veins)m.twig(start,tip,.001,0x8ea551,3);
    m.branch([offset(left,0,-.022,0),offset(p,0,-.001,0),offset(right,0,-.009,0)],
      [.002,.0013,.00056],0x99b544,4);
  }else m.blade(left,right,.104,0x557c39,.007);
  for(let i=0;i<(d?12:6);i++){
    const j=i%3;
    const start=nodes[j].clone().lerp(nodes[j+1],.35+rand()*.65),b=i*2.4+2.9;
    if(b%turn<1.6&&start.y>.55)continue;
    const base=ray(start,b,.105,.042);
    const tip=ray(base,b,.193+rand()*.074,.11*rand()-.078);
    m.twig(start,base,.005,0x6e8a40,3);
    if(d===2)m.leaf(base,tip,.076,0x396433,0x779556,.023,true);
    else m.blade(base,tip,.076,0x4b7234,.019);
  }
}

function fern(m,tree,rand,d){
  const root=vec(0,-.074,0),h=tree?2.31:.12,R=tree?1.46:.68;
  const hub=vec(.012,h,.075);
  if(tree){
    const trunk=vec(-.087,1,.027);
    m.branch([root,trunk,hub],[.159,.107,.138],0x432d22,d?9:5);
    for(let i=0;i<[7,14,58][d];i++){
      const a=i*2.4;
      const p=hub.clone().lerp(trunk,(rand()*.52)**2);
      const base=ray(p,a,.109,0);
      const tip=ray(base,a,.173,.092);
      m.blade(base,tip,.073,i%3?0x794528:0x674226);
      m.blade(tip,ray(tip,a,.043,-.19-.49*rand()),.065,0x533821);
    }
  }
  const n=[8,11,15][d];
  for(let k=0;k<n;k++){
    const a=k*2.4+rand()*.17,u=k/n,radius=R*(1-.45*u);
    const rise=R*(.27+.4*u);
    const at=t=>ray(hub,a,radius*t,rise*Math.sin(2.53*t)-R*(.47-.56*u)*t*t);
    if(!d){
      const p=at(.45);
      m.blade(hub,p,radius*.104,0x42682c,.069);
      m.blade(p,at(1),radius*.098,0x5d8436,.088);
      continue;
    }
    const stem=[0,.27,.53,.77,1].map(at);
    m.branch(stem,[.011,.009,.006,.004,.001],0x728c3e,3);
    const pairs=d===2?24:10;
    for(let j=0;j<pairs;j++){
      const t=.17+.82*j/pairs;
      const p=at(t),size=radius*(.15*Math.sin(.27*t+Math.PI*t)**2+.036)*(1-t*.48);
      for(const sign of [-1,1]){
        const b=a+sign*(1.21-.36*t);
        const tip=ray(p,b,size,.012-size*.21);
        const col=[0x467329,0x547a38,0x729340][k%3];
        m.blade(p,tip,radius*.31/pairs,col,.011);
        if(d===2&&j%2===0)for(const side of [-1,1]){
          const base=p.clone().lerp(tip,.48);
          m.blade(base,ray(base,b+side*.83,size*.31,-.009),radius*.006,col);
        }
      }
    }
  }
  if(d){
    const axis=offset(hub,0,R*.55,0);
    const points=[hub,axis],widths=[.011,.009];
    for(let i=1;i<=19;i++){
      const a=i*.5,r=R*.068*Math.exp(-.16*a);
      points.push(offset(axis,r*Math.cos(a)-R*.068,r*Math.sin(a),.005*a));
      widths.push(.008-i*.00024);
    }
    m.branch(points,widths,0x9eaa4b,5);
  }
}

function orchid(m,s,rand,d){
  const base=vec(0,0,0),stem=vec(.063,.207,.048);
  for(let i=0;i<(d?7:3);i++){
    const a=2.4*i;
    const bulb=ray(base,a,.074,.052);
    m.bud(bulb,.016,.062,0x5f8938,4);
    m.blade(bulb,ray(bulb,a,.061+.113*rand(),.125+.107*rand()),.027,0x517938,.046);
    if(d===2){
      const p=ray(base,a,.08,-.021);
      m.branch([bulb,p,ray(p,a+.7,.068,-.054),ray(p,a+.3,.116,-.13)],[.003,.002,.002,.001],0xbcc2a3,4);
    }
  }
  m.twig(base,stem,.005,0x637332);
  let prev=stem;
  for(const p of s.flowers){
    m.twig(prev,p,.002,0x8d6726,3);
    prev=p;
    if(!d){
      m.bud(p,.022,.024,0xf1bd27,3);
      continue;
    }
    for(let j=0;j<6;j++){
      const a=j*turn/6,lip=j===3;
      // Face slightly outward, exposing the broad lip below the column.
      const point=(u,v,f)=>offset(p,.61*u-f,v,.8*u+.68*f);
      const petal=(length,spread,f)=>point(Math.sin(a)*length+Math.cos(a)*spread,
        Math.cos(a)*length-Math.sin(a)*spread,f);
      const w=lip?.014:j%2?.009:.007;
      const left=petal(.017,-w,.004),right=petal(.017,w,.004);
      const tip=petal(lip?.031:.028,0,lip?.016:.008);
      const col=lip?0xffd932:0xffb626;
      if(d===2){
        const centre=m.vertex(petal(.014,0,.002),col);
        for(let k=0;k<12;k++){
          const t=k*turn/12;
          const point=petal((1-Math.cos(t))*(lip?.0155:.014),Math.sin(t)*w*(1-.26*Math.cos(t)),
            .003*(1-Math.cos(t))*(lip?2:1)+.001*Math.sin(t*3));
          const j=m.vertex(point,k%3?col:0xffdf59);
          m.face(centre,j,centre+1+(k+1)%12);
        }
      }else m.quad(m.vertex(p,0xbfc032),m.vertex(left,col),m.vertex(tip,0xffde43),m.vertex(right,col));
      if(d===2)for(let k=0;k<5;k++){
        const q=petal(.005+.0038*k,(rand()-.5)*w,.002+.001*k);
        m.bud(q,k<3?.0017:.0012,.0015,0x722516,4);
      }
    }
    m.bud(offset(p,-.006,0,.005),.004,.005,0xfff3bf);
  }
}

function bromeliad(m,s,rand,d){
  const base=vec(0,-.045,0);
  const n=[10,16,25][d];
  for(let k=0;k<n;k++){
    const a=k*2.4,u=k/n;
    const r=.318*(1-u*.68)+rand()*.045;
    const col=[0x446b34,0x68994c,0x7b8f40,0x617335][k%4];
    const tip=ray(base,a,r,u*.37+.05);
    if(!d)m.blade(base,tip,.056,col,.08);
    else {
      const steps=d===2?10:4;
      for(let i=0;i<=steps;i++){
        const t=i/steps,w=.034*(1-t**3);
        const q=ray(base,a,.021+(r-.021)*t*t,t*(tip.y-base.y)+Math.sin(t*Math.PI)*.094);
        const j=m.vertex(ray(q,a+1.57,w,w*.3),col,.58+.6*t);
        m.vertex(q,col,.38+.5*t);
        m.vertex(ray(q,a-1.57,w,w*.3),col,.49+.61*t);
        if(i){
          m.quad(j-3,j,j+1,j-2);
          m.quad(j-2,j+1,j+2,j-1);
        }
      }
    }
  }
  const top=s.flowers[0];
  m.twig(base,top,.013,0xb54127,5);
  for(let i=0;i<(d?17:5);i++){
    const p=base.clone().lerp(top,.43+.56*i/(d?17:5));
    const tip=ray(p,i*2.4,.033,.071);
    m.blade(p,tip,.022,i%3?0xe44822:0xc72a14,.008);
    if(d===2&&i>10)m.bud(tip,.005,.012,0x8854cc,4);
  }
}

function tuft(m,lichen,rand,d){
  const n=lichen?[6,19,47][d]:[9,44,106][d];
  for(let i=0;i<n;i++){
    const a=i*2.4;
    const p=ray(vec(0,0,0),a,rand()*(lichen?.085:.23),-.016+rand()*.022);
    if(lichen){
      const tip=ray(p,a,.039,-.19*rand()-.16);
      const c=i%2?0x9aae88:0xbac4a7;
      m.blade(p,tip,d?.004:.013,c,.041);
      if(d)for(let j=1;j<=5;j++){
        const end=p.clone().lerp(tip,.12*j);
        const q=ray(end,a+j*2.4,.04,-rand()*.08);
        m.blade(end,q,.0027,c);
        if(d===2)m.blade(q,ray(q,j*2.4,.02,-.048),.0016,c);
      }
    }else{
      m.bud(p,.048,.044,[0x547429,0x637230,0x82974a][i%3],4);
      if(d)for(let j=0;j<5;j++)m.blade(p,ray(p,j*2.4,.023,.06),.005,0x799739);
      if(d===2&&i%3===0){
        const q=ray(p,a,.021,.092+rand()*.024);
        m.twig(p,q,.001,0xa47433,3);
        m.bud(q,.004,.007,0xb57423);
      }
    }
  }
}

function marsh(m,s,rand,d,sedge){
  const base=vec(0,-.054,0);
  if(!d){
    for(const p of s.flowers){
      const a=2.4*p.y;
      m.blade(base,p,.017,0x718139,.046);
      m.bud(p,.016,sedge?.045:.037,0x8b5931,3);
      m.blade(base,ray(base,a,.14,sedge?.34:.88),.019,0x577536,.078);
    }
    return;
  }
  for(const p of s.flowers){
    const start=p.clone().multiplyScalar(.45);start.y=base.y;
    const tip=offset(p,.017,sedge?.07:.11,-.009);
    const hue=sedge?0x573224:0x87502d;
    m.branch([start,p,tip],sedge?[.003,.002,.001]:[.011,.006,.002],0x667b36,d?5:3);
    if(sedge){
      m.bud(p,.009,.055,hue);
      if(d===2)for(let j=0;j<23;j++){
        const q=offset(p,0,(j-11)*.004,0);
        const hook=ray(q,j*2.4,.012,.007);
        m.branch([q,hook,offset(hook,0,-.005,0)],[.0018,.0007,.0004],hue,3);
      }
    }else {
      for(let j=0;j<(d?5:1);j++)m.bud(ray(p,j*2.4,.014,.011*j),.011,.024,hue,4);
    }
  }
  for(let i=0;i<(sedge?35:13);i++){
    const a=i*2.4,r=.11+rand()*.17;
    const tip=ray(base,a,r,sedge?.11+rand()*.29:.38+rand()*.47);
    const bend=ray(base,a,.32*r,tip.y*(sedge?.81:.56)+.056);
    const c=i%2?0x798f4b:0x496938;
    m.blade(base,bend,.008,c,.012);
    m.blade(bend,tip,.007,c,sedge?.02:.01);
  }
}

function iris(m,s,d){
  const base=vec(0,-.045,0);
  for(let k=0;k<17;k++)m.blade(base,vec((k-8)*.024,.38-.027*Math.abs(k-8),.064*Math.sin(k)),.014,0x4b7639,.022);
  for(const p of s.flowers){
    m.twig(base,p,.004,0x748035);
    for(let j=0;j<6;j++){
      const a=j*turn/6;
      const q=ray(p,a,.035,.007);
      if(d===2)m.leaf(p,q,.011,0x738cea,0x6a74d5,-.005);
      else m.blade(p,q,.011,0x7288e2,-.005);
    }
    if(d)m.bud(p,.006,.007,0xffd141);
  }
}

export function lowPlant(m,{id},s,rand,d){
  switch(id){
    case 'piper':return piper(m,s,rand,d);
    case 'tree-fern':
    case 'forest-fern':return fern(m,id==='tree-fern',rand,d);
    case 'orchid':return orchid(m,s,rand,d);
    case 'bromeliad':return bromeliad(m,s,rand,d);
    case 'lichen':
    case 'moss':return tuft(m,id==='lichen',rand,d);
    case 'uncinia':
    case 'totora':return marsh(m,s,rand,d,id==='uncinia');
    case 'orthrosanthus-fan':return iris(m,s,d);
    default:throw new RangeError('Unknown understory plant '+id);
  }
}
