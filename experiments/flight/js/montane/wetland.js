// High páramo wetland plants. A cushion is a colony, a firmoss is shown
// as a handful of forked shoots. All dimensions below are in metres.
import {plantMesh,randomStream,radial,tau,golden,v} from './mesh.js';

export const wetlandStart=Object.freeze({x:-86.13,z:-95.94,heading:3.02,pitch:-.65});

export const wetlandPlants=[
  {id:'plantago-rigida',name:'Plantago rigida',mark:'The cushion is made of many small rosettes. Each stiff leaf ends in a sharp point.'},
  {id:'firmoss',name:'Phlegmariurus crassus',mark:'Follow the overlapping scales up a stem to where it forks. The red tips are leaves.'},
];

export function cushionHabitat(elevation,slope,ecosystem){
  // The caller first selects peat or herbaceous wetland cells. Check
  // individual roots for dry footing separately from this grid test.
  return elevation>=3500 && elevation<=4450 && slope<=13 && ecosystem>=1 && ecosystem<=3;
}

function plantago(m,roll){
  const radius=.36+.14*roll(),rise=.134+.092*roll(),phase=roll()*tau;
  const wobble=a=>1+.133*Math.sin(3*a+phase)+.062*Math.sin(8*a)+.043*Math.cos(13*a-phase);
  const surface=(a,r)=>{
    const p=radial(a,r*radius*wobble(a));
    p.z*=.86;
    const lobes=.012*Math.sin(p.x*29+p.z*9)+.008*Math.cos(p.z*48+p.x*25);
    p.y=rise*(1-r**2.87)**.79+lobes-.026;
    return p;
  };
  // A closed skirt holds the distant silhouette even when the millimetre
  // leaf tips are smaller than a pixel.
  const centre=m.point(surface(0,0),0x64832d);
  const sides=43;
  for(let j=1;j<=14;j++){
    const r=Math.sin(Math.PI*j/28);
    for(let i=0;i<sides;i++){
      const p=surface(i*tau/sides,r);
      const n=m.point(p,r>.96?0x706425:0x627b28,(.67+.54*roll())*(1-.53*r**6));
      const next=i+1===sides?n+1-sides:n+1;
      if(j===1)m.idx.push(centre,n,next);
      else m.quad(n-sides,n,next,next-sides);
    }
  }
  // New leaves stand upright. Older marginal rosettes lean outward and
  // fade to straw, breaking up the edge where it meets the sedges.
  const hearts=880;
  for(let i=0;i<hearts;i++){
    const a=i*golden+phase+.034*roll(),r=Math.sqrt((i+.25)/hearts)*.987;
    const root=surface(a,r);
    const dry=r>.8 && roll()<.48*r**8;
    const pigment=dry?0xa48234:roll()>.83?0x869936:roll()>.5?0x688924:0x5a781f;
    const glow=(.83+.43*roll())*(1-.42*r**6);
    for(let k=0;k<9;k++){
      const angle=a+k*golden,spread=k/9;
      const length=.014+.006*roll();
      const blade=radial(angle,length*(1.02-spread*.66),length*(.5+.45*spread))
        .add(radial(a,length*.61*r**5,-.004*r**7));
      const mid=root.clone().addScaledVector(blade,.48);
      const across=radial(angle+Math.PI/2,.0021+.0009*roll());
      const j=m.point(root,pigment,.45*glow);
      m.point(mid.clone().sub(across),pigment,.79*glow);
      m.point(root.clone().add(blade),dry?0xd3a552:k>6?0xc3cd52:0xa2b644,1.2*glow);
      m.point(mid.add(across),pigment,1.16*glow);
      m.quad(j,j+1,j+2,j+3);
    }
  }
}

function firmoss(m,roll){
  // Forks grow out of the same shaft. Their outer leaves and the scale
  // leaves on the leading shoots have the same spiral arrangement.
  function shaft(from,angle,height,lean,tip){
    const axis=t=>from.clone().add(radial(angle,lean*(1-(1-t)**1.6),t*height));
    const phase=roll()*tau,steps=Math.ceil(height/.0038);
    const purple=roll()<.22;
    const tint=purple?0x963647:0xc04024;
    for(let i=0;i<steps;i++){
      const t=i/steps,p=axis(t);
      const scale=tip?1-.48*t**8:1;
      m.stem(p,axis((i+1)/steps),.0021*scale,.0021*scale,tip?tint:0x735a2d,5);
      for(let k=0;k<6;k++){
        const a=phase+k*tau/6+i*.54;
        const reach=(.0036+.0009*roll())*scale;
        const base=p.clone().add(radial(a,.0018*scale,.0012*k/6));
        const mid=base.clone().add(radial(a,reach*.78,.0036));
        const side=radial(a+Math.PI/2,.00138);
        const colour=tip || t>.67 ? tint:t<.2?0x825530:0x848534;
        const n=m.point(base,colour,.46);
        m.point(mid.clone().sub(side),colour,.84);
        m.point(mid.clone().add(radial(a,.00061)),colour,1.25);
        m.point(mid.add(side),colour,.74);
        m.point(base.clone().add(radial(a,reach,.0068+.001*roll())),
          tip && t>.8?(purple?0xce5971:0xf17929):colour,1.07);
        m.quad(n,n+1,n+4,n+2);m.quad(n,n+2,n+4,n+3);
      }
    }
    return axis(1);
  }
  for(let i=0;i<7;i++){
    const a=i*golden+.27*roll(),r=.027+.11*roll(),h=.113+.112*roll();
    const base=radial(a,r,-.019);
    const fork=shaft(base,a,h*.58,.036*roll(),false);
    for(const sign of [-1,1])shaft(fork,a+sign*1.42,h*(.34+.16*roll()),.012+.018*roll(),true);
  }
}

export function wetlandPlant(id,variant=0){
  const m=plantMesh(),roll=randomStream(777+variant*9083);
  ({'plantago-rigida':plantago,firmoss})[id](m,roll);
  return m.finish(id);
}
