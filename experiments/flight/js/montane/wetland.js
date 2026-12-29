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
  const center=surface(0,0);
  const centre=m.point(center,0x465723);
  const shell=[];
  const sides=43;
  for(let j=1;j<=14;j++){
    const r=Math.sin(Math.PI*j/28);
    for(let i=0;i<sides;i++){
      const p=surface(i*tau/sides,r);
      shell.push(p);
      const n=m.point(p,r>.96?0x59411d:0x465b28,(.63+.48*roll())*(1-.53*r**6));
      const next=i+1===sides?n+1-sides:n+1;
      if(j===1)m.idx.push(centre,n,next);
      else m.quad(n-sides,n,next,next-sides);
    }
  }
  // New leaves stand upright. Older marginal rosettes lean outward and
  // fade to straw, breaking up the edge where it meets the sedges.
  // Root on the visible triangle. On the lobed sections, evaluating the
  // ideal surface put entire rosettes under the triangles between samples.
  function surfacePoint(a,r){
    const x=(a%tau)*sides/tau,y=Math.asin(r)*28/Math.PI;
    const j=Math.floor(x),k=Math.floor(y),u=x-j,v=y-k;
    const at=(di,dj)=>k+di===0?center:shell[(k+di-1)*sides+(j+dj)%sides];
    if(!k)return center.clone().lerp(at(1,0).clone().lerp(at(1,1),u),v);
    return at(0,0).clone().multiplyScalar(1-Math.max(u,v)).addScaledVector(at(1,1),Math.min(u,v))
      .addScaledVector(at(Number(v>u),Number(u>v)),Math.abs(v-u));
  }
  const hearts=1200;
  for(let i=0;i<hearts;i++){
    const a=i*golden+phase+.016*roll(),r=Math.sqrt((i+.25)/hearts)*.993;
    const root=surfacePoint(a,r);
    const dry=r>.8 && roll()<.48*r**8;
    const pigment=dry?0xa48234:roll()>.83?0x869936:roll()>.5?0x688924:0x5a781f;
    const glow=(.83+.43*roll())*(1-.42*r**6);
    for(let k=0;k<8;k++){
      const angle=a+k*golden+.13*Math.sin(i*7+k),spread=k/8;
      const length=.018+.005*roll();
      const blade=radial(angle,length*(1.08-spread*.74),length*(.56+.51*spread))
        .add(radial(a,length*.42*r**5,-.004*r**7));
      const mid=root.clone().addScaledVector(blade,.48);
      mid.y+=.0017*Math.cos(k+i);
      const across=radial(angle+Math.PI/2,.0032+.0015*roll());
      const j=m.point(root,pigment,.45*glow);
      m.point(mid.clone().sub(across),pigment,.79*glow);
      m.point(root.clone().add(blade),dry?0xd3a552:k>5?0xbfc949:0x9cae42,1.16*glow);
      m.point(mid.add(across),pigment,1.16*glow);
      m.quad(j,j+1,j+2,j+3);
      if(k===7){
        // A folded central spear emerging inside the youngest whorl.
        const neck=root.clone().add(radial(a,.001,.018+.006*Math.sin(i*2.4)**2));
        const side=radial(angle,.0026);
        const elbow=root.clone().lerp(neck,.58);
        const n=m.point(elbow.add(side),0x88952d,glow*.78);
        m.point(neck,0xbec94c,glow*.99);
        m.point(elbow.addScaledVector(side,-2),0x74862d,glow*.73);
        m.quad(j,n,n+1,n+2);
      }
    }
  }
}

function firmoss(m,roll){
  // Forks grow out of the same shaft. Their outer leaves and the scale
  // leaves on the leading shoots have the same spiral arrangement.
  function shaft(from,angle,height,lean,tip,phaseOffset){
    const axis=t=>from.clone().add(radial(angle+.31*Math.sin(t*3+phaseOffset),lean*(1-(1-t)**1.6),t*height));
    const phase=roll()*tau,steps=Math.ceil(height/.0035);
    const purple=roll()<.22;
    const tint=purple?0x8e3f54:0xb44728;
    const threshold=.41+.33*roll();
    for(let i=0;i<steps;i++){
      const t=i/steps,p=axis(t);
      const scale=tip?1-.58*t**7:1;
      m.stem(p,axis((i+1)/steps),.0021*scale,.0021*scale,tip?tint:0x735a2d,4);
      for(let k=0;k<6;k++){
        const a=phase+k*tau/6+i*.49;
        const reach=(.0031+.0009*roll())*scale;
        const base=p.clone().add(radial(a,.0016*scale,.0024*k/6));
        const mid=base.clone().add(radial(a,reach*.78,.0036));
        const side=radial(a+Math.PI/2,.00203*scale);
        const red=tip&&t+.17*Math.sin(a*5)>threshold;
        const colour=red?tint:tip?0x947336:t<.18?0x75502b:t>.8?0x76752f:0x6c8237;
        const n=m.point(base,colour,.46);
        m.point(mid.clone().sub(side),colour,.84);
        m.point(mid.clone().add(radial(a,.00061)),colour,1.25);
        m.point(mid.add(side),colour,.74);
        m.point(base.clone().add(radial(a,reach,.0068+.001*roll())),
          red?(purple?0xc85a67:0xf18527):t>.66?0xad9a3e:colour,1.07);
        m.quad(n,n+1,n+4,n+2);m.quad(n,n+2,n+4,n+3);
        if(tip&&k===i%6&&t>.42&&t<.82){
          // A pair of joined lobes at selected fertile leaf bases,
          // subtended by the red scale. Width approximately 2 mm.
          const center=base.clone().add(radial(a,.00188,.0024));
          const edge=radial(a+Math.PI/2,.0006);
          const coat=red?0xc1b042:0x9c9f36;
          for(const sign of [-1,1]){
            const lobe=center.clone().addScaledVector(edge,sign);
            const lower=m.point(lobe.clone().add(v(0,-.00071,0)),coat,.57);
            const upper=m.point(lobe.clone().add(v(0,.0006,0)),coat,1.32);
            for(let k=0;k<4;k++){
              const n=m.point(lobe.clone().add(radial(a+k*tau/4,.00066)),coat,.73+.11*k);
              const next=k===3?n-3:n+1;
              m.idx.push(n,lower,next,n,next,upper);
            }
          }
        }
      }
    }
    return axis(1);
  }
  for(let i=0;i<8;i++){
    const a=i*golden+.27*roll(),r=.019+.081*roll(),h=.109+.106*roll();
    const base=radial(a,r,-.019);
    if(i%3===2){shaft(base,a,h,.037*roll(),true,a);continue;}
    const fork=shaft(base,a,h*.61,.043*roll(),false,a);
    for(const sign of [-1,1])shaft(fork,a+sign*1.42,h*(.31+.14*roll()),.009+.016*roll(),true,a+sign);
  }
}

export function wetlandPlant(id,variant=0){
  const m=plantMesh(),roll=randomStream(777+variant*9083);
  ({'plantago-rigida':plantago,firmoss})[id](m,roll);
  return m.finish(id);
}
