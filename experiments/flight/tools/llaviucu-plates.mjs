// Regenerate the transparent field plates from our procedural models.
// Requires ImageMagick for WebP encoding only. No player dependency.
// node experiments/flight/tools/llaviucu-plates.mjs
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {Color,Vector3} from '../vendor/three.module.js';
import {llaviucuPlants,makeValleyPlant} from '../js/llaviucu/flora.js';
import {valleyAnimals} from '../js/llaviucu/fauna-list.js';
import {makeValleyAnimal} from '../js/llaviucu/fauna-models.js';

const size=396,side=size*2;
const botanical={
  orchid:[-.8,.05,.6], passiflora:[0,-.13,1], piper:[.38,.55,.76],
  bromeliad:[-.32,.25,1], 'tree-fern':[.38,.35,.76], miconia:[.22,.1,1],
};
const profile={
  'tailless-bat':[1.2,.36,.52], 'red-bumblebee':[.45,.36,1], priscula:[.22,1,.19],
  'zurucucho-frog':[.53,.28,.88],culpeo:[.23,.09,1],
};

function study(entry,animal){
  const {id}=entry;
  const back=new Vector3(...((animal?profile:botanical)[id]??(animal?[.35,.13,1]:[.28,.23,1]))).normalize();
  const right=new Vector3(back.z,0,-back.x).normalize(), up=back.clone().cross(right);
  const poses=[],model=animal?makeValleyAnimal(id):makeValleyPlant(id,155,2,true);
  if(animal){
    model.animate(.17,'Listening',.4,.23);
    model.group.updateMatrixWorld(true);
    model.group.traverseVisible(m=>{if(m.geometry)poses.push([m.geometry,m.matrixWorld]);});
  }else poses.push([model.geometry]);
  const pigment=new Color(),p=new Vector3(),points=[],faces=[];
  let left=Infinity,top=Infinity,r=-Infinity,b=-Infinity;
  for(const [g,m] of poses){
    const start=points.length;
    for(let i=0;i<g.attributes.position.count;i++){
      p.fromBufferAttribute(g.attributes.position,i);
      if(m)p.applyMatrix4(m);
      const x=p.dot(right),y=-p.dot(up),z=p.dot(back);
      left=Math.min(left,x);r=Math.max(r,x);top=Math.min(top,y);b=Math.max(b,y);
      pigment.fromBufferAttribute(g.attributes.color,i).convertLinearToSRGB();
      points.push({x,y,z,r:pigment.r,g:pigment.g,b:pigment.b});
    }
    for(const i of g.index.array)faces.push(start+i);
  }
  const depth=new Float32Array(side*side).fill(-Infinity),ink=new Uint8ClampedArray(side*side*4);
  function draw(cx,cy,span,target,field){
    const scale=span/(field??Math.max(r-left,b-top));
    const tx=target?target.dot(right):(left+r)/2,ty=target?-target.dot(up):(top+b)/2;
    for(const p of points){
      p.u=(p.x-tx)*scale+cx;p.v=(p.y-ty)*scale+cy;
    }
    for(let i=0;i<faces.length;i+=3){
      const a=points[faces[i]],u=points[faces[i+1]],v=points[faces[i+2]];
      const ax=u.u-a.u,ay=u.v-a.v,bx=v.u-a.u,by=v.v-a.v;
      const area=ax*by-ay*bx;
      if(Math.abs(area)<1e-7)continue;
      const x1=Math.max(0,Math.ceil(Math.min(a.u,u.u,v.u))),x2=Math.min(side-1,Math.floor(Math.max(a.u,u.u,v.u)));
      const y1=Math.max(0,Math.ceil(Math.min(a.v,u.v,v.v))),y2=Math.min(side-1,Math.floor(Math.max(a.v,u.v,v.v)));
      if(x1>x2||y1>y2)continue;
      const az=(u.z-a.z)*scale,bz=(v.z-a.z)*scale;
      const nx=ay*bz-az*by,ny=az*bx-ax*bz;
      const shade=.84+.32*Math.max(-.4,Math.sign(area)*(.63*area-.4*nx-.66*ny)/Math.hypot(nx,ny,area));
      for(let y=y1;y<=y2;y++)for(let x=x1;x<=x2;x++){
        const w=((x-a.u)*by-(y-a.v)*bx)/area,h=((y-a.v)*ax-(x-a.u)*ay)/area,s=1-w-h;
        if(w<0||h<0||s<0)continue;
        const j=x+y*side;
        const d=(a.z*s+u.z*w+v.z*h)*scale+(field?1e5:0);
        if(d<=depth[j])continue;
        if(field && (x-cx)**2+(y-cy)**2>span*span*.245)continue;
        depth[j]=d;
        const k=j*4;
        ink[k]=241*(a.r*s+u.r*w+v.r*h)*shade+15;
        ink[k+1]=239*(a.g*s+u.g*w+v.g*h)*shade+12;
        ink[k+2]=233*(a.b*s+u.b*w+v.b*h)*shade+10;
        ink[k+3]=255;
      }
    }
  }
  // Pair the growth habit with a close study of a feeding twig or corolla.
  const tree=entry.kind==='tree',shrub=entry.kind==='shrub'&&model.flowers.length;
  const close=tree||shrub||id==='passiflora'||id==='orchid';
  draw(side*(close?.397:.5),side*(close?.435:.5),side*(close?.74:.91));
  if(close){
    const center=tree?model.perches[0].clone().add(new Vector3(.32,id==='miconia'?.02:-.09,-.05)):
      model.flowers[id==='orchid'?2:0];
    const field=tree?(id==='miconia'?.46:.63):id==='passiflora'?.39:id==='orchid'?.225:.285;
    draw(side*.714,side*.698,side*.516,center,field);
  }
  // Fine pen edges from depth discontinuities, warm wash and paper tooth.
  let seed=334;
  for(let j=0;j<depth.length;j++){
    if(!Number.isFinite(depth[j]))continue;
    const x=j%side,y=(j-x)/side;
    const tooth=((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296-.5)*33;
    const wet=3.5*Math.sin(x*.08+y*.13+Math.cos(y*.041))+2*Math.cos(.18*x-y*.06);
    const edge=Math.min(depth[j-1],depth[j+1],depth[j-side],depth[j+side]);
    const pigment=depth[j]-edge>6?.66:1;
    for(let c=0;c<3;c++)ink[j*4+c]=ink[j*4+c]*pigment+tooth+wet;
  }
  if(animal)model.dispose();else model.geometry.dispose();
  return ink;
}

function sheet(name,items,columns,rows,animal=false){
  const width=size*columns,height=size*rows;
  const page=Buffer.alloc(width*height*4);
  for(const [i,entry] of items.entries()){
    const ink=study(entry,animal);
    let coverage=0;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const start=4*(2*x+y*2*side);
      const cell=4*((i%columns)*size+x+width*(Math.floor(i/columns)*size+y));
      let n=0,r=0,g=0,b=0;
      for(const j of [start,start+4,start+4*side,start+4*side+4]){
        if(!ink[j+3])continue;
        r+=ink[j];g+=ink[j+1];b+=ink[j+2];n++;
      }
      if(!n)continue;
      page[cell]=r/n;page[cell+1]=g/n;page[cell+2]=b/n;page[cell+3]=255*n/4;
      coverage++;
    }
    if(coverage<800)throw new Error('Empty study: '+entry.id);
  }
  execFileSync('magick',['-limit','thread','1','-size',width+'x'+height,'-depth','8','rgba:-','-quality','93',
    fileURLToPath(new URL('../data/avifauna/llaviucu-'+name+'.webp',import.meta.url))],{input:page});
}
sheet('fauna',valleyAnimals,4,2,true);
sheet('plants1',llaviucuPlants.slice(0,12),3,4);
sheet('plants2',llaviucuPlants.slice(12),3,4);
