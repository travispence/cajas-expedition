// Each stand is reproducible from its tile address. The existing landscape
// supplies the distant forest. These layers fill the gaps under its canopy.
import { Matrix4, Vector3 } from '../../vendor/three.module.js';
import { COVER } from '../scenery.js';
import { rootRank } from '../vegetation/quality.js';
import { valleyFlora, floraAnchors } from './flora.js';
import { valleyHabitat, nearTrail } from './geography.js';
import { stops as studyStops } from './site.js';

// Only the base woodland that competes with the new bird perches needs
// pruning. These are fixed gaps, never a clearing that follows the lens.
// The original jay and guan trees on Ruta 7 are well west of these gaps.
const windows=['fruit','flock','nectar','litter','twigs'].map(key=>{
  const {x,z,look:[tx,tz]}=studyStops[key];
  const len=Math.hypot(tx-x,tz-z);
  return {x,z,dx:(tx-x)/len,dz:(tz-z)/len,len};
});
export function valleySightline(x,z,margin=0){
  if(x<10025||x>11915||z<4530||z>4955)return false;
  for(const w of windows){
    const a=x-w.x,b=z-w.z;
    const along=a*w.dx+b*w.dz;
    const t=Math.max(0,Math.min(w.len,along));
    if((a-t*w.dx)**2+(b-t*w.dz)**2<(3+margin)**2)return true;
  }
  return false;
}

// A short floor between the two ferns. The thicket stays dense on
// every side. The two low patches join along the contour, so a hopping
// bird can cross a gap or step straight back into cover. The patches
// stay here when it leaves, including in a photograph and on the return.
export function fernFloor(x,z){
  const [a,b]=studyStops.litter.look;
  const dx=x-a,dz=z-b;
  if(Math.abs(dx)>3.2||Math.abs(dz)>3.2)return 0;
  const u=dx+.21*dz,v=dz-.21*dx;
  const edge=.098*Math.sin(u*5+v*2.4)+.053*Math.cos(v*9-u*4);
  const gap=Math.min(Math.hypot(u*.84,v*.87),Math.hypot((u+.20)*1.19,(v+1.58)*.96));
  const w=Math.max(0,Math.min(1,(1.46+edge-gap)/.83));
  return w*w*(3-2*w);
}

const forms=new Map(valleyFlora.map(p=>[p.id,p]));
const markers=new Map(valleyFlora.map(p=>[p.id,floraAnchors(p.id)]));
const layers={tree:'wood',vine:'shrub',shrub:'shrub',herb:'flower',fern:'understory',
  epiphyte:'understory',log:'understory',wetland:'shore'};
const up=new Vector3(0,1,0);
const twoPi=Math.PI*2;
function root(id,x,y,z,turn,size=1,tilt=0) {
  const form=forms.get(id);
  const matrix=new Matrix4().makeRotationY(turn);
  if(tilt)matrix.multiply(new Matrix4().makeRotationZ(tilt));
  matrix.scale(new Vector3(size,size,size)).setPosition(x,y,z);
  return {id,x,y,z,form,size,turn,matrix,layer:layers[form.kind],rank:rootRank(x,z)};
}
function contacts(plant){
  for(const [name,points] of Object.entries(markers.get(plant.id))){
    plant[name]=points.map(p=>p.clone().applyMatrix4(plant.matrix));
  }
  return plant;
}
function attach(host,index,id,size=1){
  const p=markers.get(host.id).forks[index].clone().applyMatrix4(host.matrix);
  const plant=root(id,p.x,p.y,p.z,host.turn,size);
  plant.host=host;
  return plant;
}

// Never put an upright trunk in a stream or grow through a mapped boulder.
// Pixel-sized patches (reed fringe, bank) use the actual shoreline instead
// of WorldCover, whose coarser cells can be labelled open water here.
function footing(world,x,z,kind) {
  if(world.sampleWater(x,z)||world.streams?.contains(x,z)||world.onTrail(x,z))return;
  const cover=world.sampleCoverClass(x,z);
  if(cover===COVER.built||cover===COVER.bare)return;
  if(kind==='tree'&&(cover===COVER.water||nearTrail(x,z)<1.65))return;
  const y=world.sampleBase(x,z);
  if(world.sampleHeight(x,z)>y+.055)return;
  const rise=Math.hypot(world.sampleBase(x+.5,z)-y,world.sampleBase(x,z+.5)-y);
  if(rise>(kind==='tree'?.52:.64))return;
  return y;
}

function groundPlant(world,id,x,z,turn,size=1) {
  const {kind}=forms.get(id);
  const y=footing(world,x,z,kind);
  if(y===undefined)return;
  if(kind!=='log')return root(id,x,y,z,turn,size);
  // A tapered bole can lie diagonally across the hill. Bind both ends to
  // ground before committing the log, dropping sites on a hump or gully.
  for(let step=0;step<6;step++){
    const a=turn+step*Math.PI/6;
    const dx=1.43*size*Math.cos(a),dz=-1.43*size*Math.sin(a);
    const low=footing(world,x-dx,z-dz,kind),high=footing(world,x+dx,z+dz,kind);
    if(low===undefined||high===undefined||Math.abs(high-low)>.65)continue;
    const mid=(high+low)/2;
    if(Math.abs(mid-y)>.095)continue;
    return root(id,x,Math.min(y,mid),z,a,size,Math.atan2(high-low,2.86*size));
  }
}

// (species, distance to the observer's right, distance past the subject).
// The feeding branch, near blossom or epiphyte fork sits on the sight line.
// Perches and flowers stay attached while instances switch levels of detail.
const lookouts={
  // Face the nearer panicle back across the gap. The flight to it from
  // the far edge crosses the opening without leading a bird onto the path.
  fruit:[['miconia',0,0,'perches'],['miconia',-5.6,2.6],
    ['miconia',3.7,-5.68,'perches',-1.55],['axinaea',2.85,-2.1],['viburnum-triphyllum',-3,-8]],
  shade:[['ocotea',0,0,'perches'],['prumnopitys',5.8,1.8],['palicourea',3,-9]],
  flock:[['weinmannia',0,0,'perches'],['hedyosmum',-5.8,1],['cornus',5.5,3.6],['vallea',-9,4.9]],
  twigs:[['hedyosmum',0,0,'perches'],['myrcianthes',-4.3,1.8],['cornus',4.5,1.2]],
  litter:[['forest-fern',1.4,.5],['forest-fern',-1.45,-.4],['palicourea',-2.1,1.3]],
  nectar:[['passiflora',0,0,'flowers'],['passiflora',2.35,1],['monnina',-2,.3],['berberis-conferta',4,-2]],
  meadow:[['baccharis',0,0,'flowers'],['hypericum',1.4,.65],['gaultheria-shoots',-1.7,1.2],
    ['gynoxys-corymbs',2.5,2.7],['orthrosanthus-fan',-.94,.3]],
  stream:[['piper',0,0,'perches'],['fuchsia-loxensis',2,2]],
  marsh:[['totora',0,0,'flowers']],
  epiphyte:[['myrcianthes',0,0,'forks']],
  log:[['fallen-log',0,2.5],['forest-fern',2,2.5],['tree-fern',-3.4,3.2]],
  pasture:[['baccharis',4,1],['monnina',-4.5,.2],['hypericum',-2.9,2],['uncinia',2.65,-2.2],['calceolaria',-2.85,-2.7]],
};

export function plantLookouts(world,stops) {
  const layout={};
  for(const [key,entries] of Object.entries(lookouts)){
    const stop=stops[key];
    if(!stop)continue;
    const {x,z,look:[tx,tz]}=stop;
    const d=Math.hypot(tx-x,tz-z),dx=(tx-x)/d,dz=(tz-z)/d;
    const towards=Math.atan2(-dz,-dx);
    const plants=layout[key]=[];
    for(const [id,side,back,feature,turn] of entries){
      // Turn a little off-axis for a profile of the visiting bird.
      const point=markers.get(id)[feature]?.[0];
      const angle=point?Math.atan2(point.z,point.x)-towards+(turn??(id==='passiflora'?-.42:id==='miconia'?.76:.26)):
        -towards+Math.PI/2+Math.sign(side)*.39;
      const offset=point?.clone().applyAxisAngle(up,angle);
      const px=tx-side*dz+back*dx-(offset?.x??0);
      const pz=tz+side*dx+back*dz-(offset?.z??0);
      let plant;
      for(let j=0;j<80&&!plant;j++){
        const r=Math.sqrt(j)*(feature?.16:.32),a=j*2.4;
        plant=groundPlant(world,id,px+r*Math.cos(a),pz+r*Math.sin(a),angle);
      }
      if(!plant)continue;
      plants.push(contacts(plant));
      if(feature)plant.aim=plant[feature][0];
    }
    if(key==='epiphyte' && plants.length){
      const host=plants[0];
      for(const [index,id] of [[0,'orchid'],[1,'bromeliad'],[2,'lichen'],[0,'moss']]){
        const plant=contacts(attach(host,index,id));
        if(id==='orchid')host.aim=plant.aim=plant.flowers[0];
        if(id==='bromeliad')plant.aim=plant.flowers[0];
        plants.push(plant);
      }
    }
    for(const p of plants)p.stop=key;
  }
  return layout;
}

// Keep earlier trail studies (jay, guan, fern and edge flora, lake margin
// and meadow boulders) unobstructed, as well as the new sightlines.
const legacy=[[8298,4121,14],[8805,4256,15],[9226,4509,8],[9244,4522,8],[11407,4932,7],[8165,3638,15]];
function openings(stops,layout) {
  const circles=legacy.concat(Object.values(layout).flat().map(p=>[p.x,p.z,Math.min(2.5,p.form.radius)]));
  const lanes=Object.entries(stops).map(([key,{x,z,look:[tx,tz]}])=>{
    const dx=tx-x,dz=tz-z;
    return {x,z,dx,dz,len:dx*dx+dz*dz,width:['pasture','log'].includes(key)?1.8:.86};
  });
  return (x,z,r)=>{
    for(const [cx,cz,span] of circles){
      if(Math.abs(x-cx)>span+r)continue;
      if((x-cx)**2+(z-cz)**2<(r+span)**2)return true;
    }
    for(const s of lanes){
      const a=x-s.x,b=z-s.z;
      const t=Math.min(1,Math.max(0,(a*s.dx+b*s.dz)/(s.len||1)));
      if((a-t*s.dx)**2+(b-t*s.dz)**2<(s.width+r)**2)return true;
    }
    return false;
  };
}

// The lighter valley floor retains open grass between islands of scrub.
// Near the inlet the gaps fill with sedges, not a wall of dry-land trees.
const zones={forest:'woodland',edge:'edge',recovery:'meadow',bank:'stream'};
const strata=[
  {n:4,habits:['tree'],chances:{forest:.91,edge:.43,recovery:0,bank:0}},
  {n:7,habits:['shrub','vine','log'],chances:{forest:.36,edge:.58,recovery:.27,bank:.14}},
  {n:10,habits:['herb','fern','wetland'],chances:{forest:.6,edge:.33,recovery:.22,bank:.57}},
];
const choices=strata.map(({habits})=>Object.fromEntries(Object.entries(zones).map(([zone,habitat])=>{
  const ids=valleyFlora.filter(p=>habits.includes(p.kind)&&
    (p.habitats.includes(habitat)||zone==='bank'&&p.habitats.includes('reeds'))).map(p=>p.id);
  if(zone==='forest'&&ids.includes('forest-fern'))ids.push('forest-fern','forest-fern');
  if(zone==='bank'&&ids.includes('uncinia'))ids.push('uncinia','uncinia','uncinia');
  return [zone,ids];
})));
const hangers=['moss','bromeliad','moss','lichen','orchid','lichen'];
const cell=24;
function plantTile(world,reserved,ix,iz,layer) {
  const plants=[];
  let seed=1+Math.floor(rootRank(ix+layer*.079,iz+.024)*4294967295);
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const {n,chances}=strata[layer];
  for(let i=0;i<n*n;i++){
    const x=ix*cell+(i%n+.13+.74*random())*cell/n;
    const z=iz*cell+(Math.floor(i/n)+.13+.74*random())*cell/n;
    const zone=valleyHabitat(x,z),chance=chances[zone];
    if(!chance)continue;
    // Coherent patches break up the underlying jittered grid.
    const shade=Math.sin(x*.172+z*.092)+Math.sin(z*.29-x*.057);
    if(random()>chance*(1+.39*shade))continue;
    const options=choices[layer][zone];
    const id=options[Math.floor(random()*options.length)];
    if(!id)continue;
    const form=forms.get(id),size=.69+random()*.53;
    if(reserved(x,z,Math.min(form.radius,2)*size))continue;
    const p=groundPlant(world,id,x,z,random()*twoPi,size);
    if(!p)continue;
    plants.push(p);
    if(form.kind==='tree'){
      for(let k=0;k<3;k++)if(random()<.55){
        const type=hangers[Math.floor(random()*hangers.length)];
        plants.push(attach(p,k,type,.72+.49*random()));
      }
    }
    // Grow families at a single microsite, rather than scattering the
    // same species uniformly over the whole field.
    if(layer===2&&form.radius<.8){
      const count=Math.floor(random()*4);
      for(let j=0;j<count;j++){
        const a=twoPi*random(),r=form.radius*(1+2*random());
        const px=x+r*Math.cos(a),pz=z+r*Math.sin(a);
        if(reserved(px,pz,form.radius)||valleyHabitat(px,pz)!==zone)continue;
        const other=groundPlant(world,id,px,pz,a,.55+.52*random());
        if(other)plants.push(other);
      }
    }
  }
  return plants;
}

export function createValleyPlots(world,stops,layout) {
  const reserved=openings(stops,layout);
  const tiles=new Map();
  let pass=0;
  function visit(eye,ranges,add,inView) {
    pass++;
    for(let layer=0;layer<3;layer++){
      const r=ranges[layer];
      for(let i=Math.floor((eye.x-r)/cell);i<=Math.floor((eye.x+r)/cell);i++){
        for(let j=Math.floor((eye.z-r)/cell);j<=Math.floor((eye.z+r)/cell);j++){
          const dx=Math.max(Math.abs(eye.x-cell*(i+.5))-cell*.5,0);
          const dz=Math.max(Math.abs(eye.z-cell*(j+.5))-cell*.5,0);
          if(dx*dx+dz*dz>r*r)continue;
          const key=(i*1024+j)*3+layer;
          let tile=tiles.get(key);
          // Keep stands behind the hiker available for the return view,
          // without populating the whole circle on the first frame.
          if(inView&&!inView((i+.5)*cell,(j+.5)*cell)){
            if(tile)tile.pass=pass;
            continue;
          }
          if(!tile){
            tile={plants:plantTile(world,reserved,i,j,layer)};
            tiles.set(key,tile);
          }
          tile.pass=pass;
          for(const plant of tile.plants)add(plant);
        }
      }
    }
    for(const [key,tile] of tiles)if(tile.pass!==pass)tiles.delete(key);
  }
  return {visit,clear:()=>tiles.clear(),get size(){return tiles.size;}};
}
