import assert from 'node:assert/strict';
import {Scene, Matrix4, Vector3, Quaternion} from '../../experiments/flight/vendor/three.module.js';
import {createWorld} from '../../experiments/flight/js/world.valley.mjs';
import {makeGround} from '../../experiments/flight/js/terrain/ground.js';
import {mamamagLayout} from '../../experiments/flight/js/mamamag-study.js';
import {json,read,save,manifest,sources} from './assets.mjs';

const scene=new Scene(), routes=await json('data/routes.json');
const world=await createWorld(scene,{
  withFieldSites:true,withMappedReaches:true,trailData:routes,
  // Fitted samples and tree sites only. Rust builds its own indexed mesh.
  groundFit:makeGround(), withTerrainMesh:false, withPlantTextures:false,
  onProgress:(n,msg)=>{if(n%10===0)console.log(n,msg)}
});
const {meta,field}=world;
assert.equal(world.baseElevation,3000);
assert(world.groundFit.field && world.landCoverAvailable);
const at=(x,z)=>world.sampleBase(x,z);
const west=2800,north=-800,east=10000,south=8400,step=5;
const cols=(east-west)/step+1, rows=(south-north)/step+1;
const within=(x,z)=>x>=west&&x<=east&&z>=north&&z<=south;
const ground=new Float32Array(cols*rows);
for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)ground[j*cols+i]=at(west+i*step,north+j*step);
assert(ground.every(Number.isFinite));
await save('ground.f32',ground);
const lake=meta.lakes.find(l=>l.sourceId===4830);
assert.equal(lake.level,3543);
const ring=lake.outline.map(([x,y])=>[x*meta.cell-world.width/2,world.depth/2-y*meta.cell]);
const reach=field.drainage.report.contourAudit.llaviucu.reach;
// Probe the original welded water surface on both sides of the line.
// Store the equivalent half-width. A minimum is applied in Rust only where
// a narrow section could otherwise disappear between two mesh samples.
const points=field.drainage.lines[reach], contact=world.groundFit.field;
const channel=points.map(([x,z],i)=>{
  const [ax,az]=points[Math.max(0,i-1)], [bx,bz]=points[Math.min(points.length-1,i+1)];
  const length=Math.hypot(bx-ax,bz-az)||1;
  const y=at(x,z), probe=d=>contact.sample(x+(bz-az)*d/length,z-(bx-ax)*d/length,y,{});
  const middle=probe(0);
  const width=sign=>{
    if(middle.edge>0)return 0;
    let d=.25;
    while(d<10&&probe(sign*d).edge<=0)d+=.25;
    return d-.125;
  };
  const surface=Math.abs(middle.level-y)<2?middle.level:y+.13;
  return [x,surface,z,(width(-1)+width(1))*.5];
});
console.log('Channel samples over water',channel.filter(a=>a[3]>0).length);
assert(Math.hypot(channel[0][0]-7534,channel[0][2]-3334)<5);
const sites=[];
const pose=new Matrix4(),p=new Vector3(),q=new Quaternion(),s=new Vector3();
scene.traverse(mesh=>{
  if(!mesh.isInstancedMesh || mesh.name!=='Woodland silhouettes')return;
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,pose); pose.decompose(p,q,s);
    if(within(p.x,p.z))sites.push([p.x,p.z,s.y,Math.atan2(pose.elements[8],pose.elements[0]),world.woodlandHabit(p.x,p.z)]);
  }
});
// The Expedition uses a separate, denser set of trees near the pilot.
// Preserve its ecosystem, elevation and WorldCover tests as well as rank.
const copses=[];
world.scatterInfill(7500,3800,3570,world.INFILL_TREE_SPACING,(x,z,i,variation)=>{
  if(x<4560||z<1360||z>6330)return;
  const tree=world.infillTree(i,x,z,variation);
  if(tree)copses.push([x,z,5.8*tree.size,tree.turn,world.woodlandHabit(x,z)]);
},0);
assert(copses.length && copses.some(p=>p[4]>2));
console.log('Near woodland',copses.length,'at',world.INFILL_RANGES.high.trees,'m');
const reeds=world.shoreHabitat.patches.filter(b=>b.x>5500&&b.x<7690&&b.z>2650&&b.z<3910&&Math.abs(b.y-543)<.1)
  .flatMap(b=>world.shoreReedSites(b).map(a=>[a.x,a.z,a.height,a.turn]));
const layout=mamamagLayout(world);
console.log({cols,rows,reach,trees:sites.length,reeds:reeds.length,channel:channel.length,layout:layout?.poses});
assert(sites.length>100 && reeds.length>0 && layout);
const paths=routes.network.flatMap(g=>g.lines).filter(l=>l.some(([x,z])=>within(x,z)));
for(const path of ['data/aerial.webp','data/land-cover.bin','llaviucu/terrain.json','llaviucu/valley.webp',
  'js/terrain/ground.js','js/terrain/contact.js','js/world.js','js/shore-habitat.js','js/scenery.js'])await read(path);
await manifest('terrain.json',{west,north,step,cols,rows,trees:sites,copses,copseRange:world.INFILL_RANGES.high.trees,reeds,ring,level:lake.level-3000,channel,paths,
  props:layout.rows,poses:layout.poses,source:[...meta.bounds,...meta.metresPerDegree],sources});
