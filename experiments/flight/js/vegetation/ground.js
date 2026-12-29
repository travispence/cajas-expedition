// Additional plants occupy their own seeded sites between the older roots.
// They share the cut and grazing system with the original meadow. The camera
// chooses which cells to fetch, never where an individual blade grows.
import * as T from '../../vendor/three.module.js';
import {plantBuffer, moreSlots} from './buffers.js';
import {createGrassBlades,grassLens,focusGrass} from './blades.js';
import {freezeStatic,DRAW_ORDER} from '../alpine-light.js';
const clamp=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,t)=>a+(b-a)*t;
const band=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
// Any eligible close site can be grass, a fern or a rush. Bound each
// by the full disk rather than truncating the far side of dense colonies.
// At most one site per 0.184 m square, including squares on the rim.
const closeSpacing=.184, closeMargin=4.8;
const closeLimit=Math.ceil(Math.PI*( (16*1.09 + closeMargin)/closeSpacing + Math.SQRT2 )**2);
const layers={
  fine: ['Meadow shoots','meadow',closeLimit,2.35],
  stand:['Páramo tufts','tussock',97600,6.5],
  fern: ['Woodland ferns','understory',closeLimit,.8],
  rush: ['Wetland rushes','shore',closeLimit,1.3],
  thread:['Threadlike grasses','meadow',51000,1.35],
  young: ['Young tussocks','tussock',30200,2.5],
};
// Once the normal sites are occupied, higher settings add a closer, finer
// generation. Each candidate has a fixed rank, independent of the camera.
const expansion={
  thread:{spacing:.11,margin:2.8,pages:6,limit:570,full:1+1/.245,max:14},
  young:{spacing:.455,margin:5,pages:5,limit:360,full:1+1/.51,max:8},
};
export function extraShare(form,density){
  const {full,max}=expansion[form];
  return Math.sqrt(clamp((density-full)/(max-full)));
}
// Fraction of the picture height subtended by a typical 60 cm fan
// after the altitude fade. Blend into the wider hummocks before the
// fan shrinks to a tiny fraction of a pixel. A long lens keeps it longer.
export function tuftLift(height,projection){
  const lift=1-band(28,68,height);
  if(lift===1 || !lift)return lift;
  const span=.5*.60*projection*lift/height;
  return lift*band(1/5400,1/1600,span);
}

// The cache covers a horizontal disk. Altitude changes the fade and the
// camera frustum, but does not move a plant across the edge of that disk.
const moved=(a,b,margin)=>(a.x-b.x)**2+(a.z-b.z)**2>margin*margin;

function plant(buffer,p,size,height,red,green,blue){
  if(buffer.count===buffer.instanceMatrix.count && !moreSlots(buffer))return;
  const i=buffer.count++,m=buffer.instanceMatrix.array,c=buffer.instanceColor.array;
  const k=16*i,j=3*i;
  const stature=p.stature??1;
  size*=.44+.56*stature;
  m[k]=p.cos*size;m[k+2]=-p.sin*size;m[k+5]=height*stature;m[k+8]=p.sin*size;m[k+10]=p.cos*size;
  m[k+12]=p.x;m[k+13]=p.y;m[k+14]=p.z;
  c[j]=Math.min(255,red*204);c[j+1]=Math.min(255,green*204);c[j+2]=Math.min(255,blue*204);
}
function commit(mesh){
  if(!mesh.count)return;
  for(const a of [mesh.instanceMatrix,mesh.instanceColor]){
    a.clearUpdateRanges();
    a.addUpdateRange(0,mesh.count*a.itemSize);
    a.needsUpdate=true;
  }
}

export function createGroundLayers({parent,views,light,plots,wind,focus,sun,sunlight,brush,lead,quality,painted,sunTint,
    hash,noise,bankPlantable,coverClasses,banks,wetlands,habitat,heights,slopes,forests,grassHeight=()=>1}){
  const draws={},sources=[],grids=[];
  function makeLayer(form){
    const [name,category,capacity,travel]=layers[form];
    const {geometry,material,range,end,full}=createGrassBlades(wind,focus,form,sun,sunlight,brush,true);
    material.userData.altitude=(form==='stand'||form==='young')?ridgeLift:lift;
    material.userData.gain=1.25;
    material.color.copy(sunTint.color);
    painted.push(material);
    light(material,{tips:true});
    // An estimate only. Sparse grass may need a fraction of a disk.
    // Growth never changes the ranks or the order of surviving sites.
    const amount=quality.density[category];
    const initial=form==='stand'?capacity*clamp((amount-1)*.51)*Math.min(1,quality.reach**2):
      form==='fine'?capacity*clamp((amount-1)*.245)*.82:
      form==='fern'?896:form==='rush'?1536:capacity*.35;
    const buffer=freezeStatic(plantBuffer(geometry,material,capacity,initial));
    buffer.name=name;
    buffer.userData.vegetationLayer=category;
    buffer.instanceColor=new T.InstancedBufferAttribute(new Uint8Array(buffer.instanceMatrix.count*3),3,true).setUsage(T.DynamicDrawUsage);
    buffer.receiveShadow=category!=='tussock';
    const limit={value:end};
    const mesh=views.add(buffer,{end:limit,travel,upright:'tinted',fade:true,optical:true});
    mesh.renderOrder=DRAW_ORDER.turf;
    mesh.userData.vegetationLayer=category;
    parent.add(mesh);
    sources.push([buffer,'grass']);
    draws[form]={buffer,mesh,limit,range,end,full};
    return buffer;
  }
  // Statistics here are predictions of growing conditions, not field records.
  // Exposed slopes keep gaps. Moister hollows carry low green, joined colonies.
  function site(x,z,i,v,close){
    if(heights[i]>4450 || slopes[i]>37 || !bankPlantable(i,coverClasses?.[i],x,z))return;
    const damp=habitat[4*i+2]/255,rock=habitat[4*i]/255;
    const bog=wetlands?.field[i]>40 ? wetlands.saturation(x,z) : 0;
    const wood=band(.94,1.76,forests[i]),wet=Math.max(banks.meadow[i]*damp,banks.peat[i],bog);
    const mass=noise(.16*x+.7,.22*z),patch=noise(.55*x,.47*z);
    const clump=.48*mass+.32*patch+.2*noise(x*.041-3,z*.07);
    const growth=band(.18,.66,clump+.13*damp-.1*wood-.18*rock);
    const age=hash(157+Math.floor(x*26),Math.floor(z*22)-51);
    if(v>(.14+.86*growth)*(1-.51*band(25,40,slopes[i]))*(1-.6*band(4130,4450,heights[i])))return;
    const turn=8.2*age+.91*mass;
    const dry=band(.16,.77,.54*noise(x*.092+7,z*.15)+.33*mass+.29*age-.3*wet-.36*wood);
    const size=(.64+.52*age)*(.72+.46*growth);
    const light=(.67+.42*patch+.18*age)*(1-.26*wood);
    const group=close && wood>.18 && patch>.43 && age<.085*wood ? 'fern':
      close && wet>.15 && mass>.42 && age<(.26+.36*bog)*wet ? 'rush':'';
    const rank=hash(Math.floor(x*13)+829,Math.floor(z*13)+517);
    return {x,y:0,z,variation:v,sin:Math.sin(turn),cos:Math.cos(turn),rank,size,group,stature:group==='rush' && bog>.32 ?
      Math.max(.22+.53*patch*(1-.65*band(.85,1,bog)),grassHeight(i,x,z)) : grassHeight(i,x,z),
      h:size*(.36+.73*growth)*(1-.26*wood),
      r:mix(.58,1.03,dry)*light,g:mix(.71,.98,dry)*light,b:mix(.51,.84,dry)*light};
  }
  let close,mid;
  const cohorts=[];
  function prepareCohorts(){
    for(const [form,config] of Object.entries(expansion)){
      const [name,key]=layers[form];
      let layer=draws[form];
      const share=quality.extra?extraShare(form,quality.density[key]):0;
      if(!share&&!layer)continue;
      if(!layer){
        makeLayer(form);
        layer=draws[form];
        layer.grid=plots(name,config.spacing,config.limit,(x,z,i,v)=>site(x,z,i,v,false));
        grids.push(layer.grid);
        layer.center=new T.Vector3();
        layer.form=form;
        cohorts.push(layer);
      }
      layer.center.x=Infinity;
      layer.share=share;
      const scale=Math.min(1.2,quality.lod);
      layer.limit.value=layer.range.value.y=layer.end*scale;
      layer.range.value.x=layer.full*scale;
      if(!share){layer.buffer.count=0;layer.buffer.visible=false;layer.grid.clear()}
    }
  }
  function updateCohort(layer,eye,enabled){
    const {form,buffer,grid,center,limit,share}=layer;
    const {margin,pages}=expansion[form];
    const young=form==='young';
    buffer.visible=enabled&&share>0&&(young?ridgeLift:lift).value>0;
    if(!buffer.visible)return;
    const r=limit.value+margin;
    if(moved(center,eye,margin-.25)){
      center.copy(eye);
      buffer.count=0;
      grid.visit(eye.x,eye.z,r,p=>{
        if(p.rank>=share)return;
        if(young)plant(buffer,p,1.23*p.size,.46+.51*p.h,p.r*.79,p.g,p.b*.89);
        else plant(buffer,p,.84*p.size,.22+.44*p.h,p.r*.81,p.g*1.11,p.b);
      });
      commit(buffer);
    }
    lead.warm(grid,r+margin,pages,margin);
  }
  const lift={value:1},ridgeLift={value:1};
  const center=new T.Vector3(Infinity,0,Infinity),farCenter=center.clone();
  let version=-1,nearRadius=0,farRadius=0,filledRadius=0,budget=1,fromAbove=false;
  const approach={x:0,z:0};
  function adjustReach(){
    budget=quality.budget;
    const layer=draws.stand;
    if(!layer||!farRadius)return;
    const factor=Math.min(1.07,quality.reach*budget);
    layer.range.value.x=layer.full*factor;
    farRadius=layer.limit.value=layer.range.value.y=layer.end*factor;
  }
  function configure(){
    const d=quality.density;
    if(quality.extra&&d.meadow>1&&!draws.fine)makeLayer('fine');
    if(quality.extra&&d.tussock>1&&!draws.stand)makeLayer('stand');
    if(quality.extra && d.understory && !draws.fern)makeLayer('fern');
    if(quality.extra && d.shore && !draws.rush)makeLayer('rush');
    prepareCohorts();
    nearRadius=farRadius=0;
    for(const [key,{buffer,limit,range,end,full}] of Object.entries(draws)){
      if(expansion[key])continue;
      const n=d[layers[key][1]];
      const exists=quality.extra && (key==='fine'||key==='stand'?n>1:n>0);
      const scale=key==='stand'?Math.min(1.07,quality.reach*quality.budget):
        Math.min(key==='rush'?.585:1.09,quality.lod);
      const radius=end*scale;
      limit.value=range.value.y=radius;
      range.value.x=full*scale;
      if(!exists){buffer.visible=false;buffer.count=0}
      else if(key==='stand')farRadius=radius;
      else nearRadius=Math.max(nearRadius,radius);
    }
    if(nearRadius&&!close){
      close=plots('Shoots',closeSpacing,720,(x,z,i,v)=>site(x,z,i,v,true),12);
      grids.push(close);
    }
    if(farRadius&&!mid){
      mid=plots('Hummocks',.66,1360,(x,z,i,v)=>site(x,z,i,v,false),11);
      grids.push(mid);
    }
    if(!nearRadius)close?.clear();
    if(!farRadius)mid?.clear();
    center.x=farCenter.x=Infinity;
    version=quality.version;budget=quality.budget;
  }

  function update(eye,height,enabled,projection=1.51,forecast=height){
    if(quality.version!==version)configure();
    else if(quality.budget!==budget)adjustReach();
    // Match the blade shader's zero-coverage threshold. A brief dip
    // above a ridge need not cause a full patch to be rebuilt.
    const closeFade=1-band(3.5,10,height),standFade=tuftLift(height,projection);
    lift.value=closeFade>.001?closeFade:0;
    ridgeLift.value=standFade>.001?standFade:0;
    const near=enabled&&nearRadius>0&&lift.value>0,far=enabled&&farRadius>0&&ridgeLift.value>0;
    const d=quality.density;
    for(const [name,layer] of Object.entries(draws))if(!expansion[name])layer.buffer.visible=
      (name==='stand'?far:near) && quality.extra && d[layers[name][1]]>(name==='stand'||name==='fine'?1:0);
    for(const layer of cohorts)updateCohort(layer,eye,enabled);
    if(near){
      const r=nearRadius+closeMargin;
      if(moved(center,eye,4.5)){
        center.copy(eye);
        const fine=draws.fine?.buffer,fern=draws.fern?.buffer,rush=draws.rush?.buffer;
        if(fine)fine.count=0;
        if(fern)fern.count=0;
        if(rush)rush.count=0;
        const ratio=clamp((d.meadow-1)*.245);
        close.visit(eye.x,eye.z,r,p=>{
          if(p.group==='fern' && fern && p.variation<.83*d.understory){
            plant(fern,p,1+p.variation,1.1+p.variation,.77,.93,.89);
          }else if(p.group==='rush' && rush && p.variation<.21*d.shore){
            plant(rush,p,p.size,.92*p.h,.59,.84,.57);
          }else if(fine && p.rank<ratio){
            plant(fine,p,.6+.48*p.size,.29+.66*p.h,p.r,p.g,p.b);
          }
        });
        if(fine)commit(fine);
        if(fern)commit(fern);
        if(rush)commit(rush);
      }
      lead.warm(close,r+3.8,6,5);
    }
    if(!far && enabled && farRadius && height>55){
      fromAbove=true;
      // Crosswinds over a rolling ridge can graze the outer fade. Save
      // speculative work for a pass that reaches the denser inner fans.
      if(forecast<46 && lead.project){
        lead.project(.34,96,approach);
        mid.warm(eye.x+approach.x,eye.z+approach.z,farRadius+14.5,18);
      }
    }
    if(far){
      const r=farRadius+14.5;
      // Small adaptive adjustments fit within the previously fetched disk.
      const margin=filledRadius-farRadius-.5;
      if(margin<0 || moved(farCenter,eye,margin)){
        farCenter.copy(eye);
        // A fast pass can dip just inside the altitude fade for a few
        // frames. Re-enter on the nearest cached fans instead of generating
        // an entire disk in one tick. The continuous turf is already there.
        // At walking height, after a jump or with a long lens fill all sites.
        const speed=fromAbove ? lead.reading?.().speed : 0;
        const entering=fromAbove && height>32 && projection<2.4 && speed>25;
        if(entering){
          // At boost speed the first dip may span the whole fade in
          // three frames. Prioritise the ground ahead inside this disk.
          lead.project?.(.16,42,approach);
          mid.warm(eye.x,eye.z,r,speed>120?72:36,approach);
        }
        const buffer=draws.stand.buffer;
        buffer.count=0;
        const ratio=clamp((d.tussock-1)*.51);
        const complete=mid.visit(eye.x,eye.z,r,p=>{
          if(p.rank<ratio)plant(buffer,p,1.46*p.size,p.h*1.1,p.r,p.g,p.b);
        },entering);
        commit(buffer);
        fromAbove=entering && !complete;
        filledRadius=fromAbove ? 0 : r;
        if(fromAbove)return;
      }
      fromAbove=false;
      lead.warm(mid,r+13,7,16);
    }
  }
  function focusLens(projection){
    for(const {buffer,mesh} of Object.values(draws))if(mesh.visible)focusGrass(mesh.geometry,buffer.geometry,projection);
    const stand=draws.stand;
    if(!stand||!stand.mesh.visible)return;
    const g=stand.mesh.geometry,n=stand.buffer.geometry.userData.fanPrefix;
    const focus=grassLens(projection);
    if(focus===0)g.setDrawRange(0,n);
    else if(focus===1)g.setDrawRange(n,g.index.count-n);
    else g.setDrawRange(0,g.index.count);
  }
  return {update,sources,grids,draws,focusLens};
}
