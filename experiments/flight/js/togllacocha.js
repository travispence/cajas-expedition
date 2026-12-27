import {ridge} from './terrain/togllacocha-relief.js';

// Metres in the expedition's X/Z frame. The local v axis points out into the lake.
const cx=29, cz=-133, angle=-.32, cs=Math.cos(angle), sn=Math.sin(angle);
// Tight sampling around the winding waterline; a wider spacing suits the meadow.
function axisNodes(start,end,fineStart,fineEnd){
  const values=[];
  for(let n=start;n<end;n+=n>=fineStart && n<fineEnd ? .5 : 1.5)values.push(n);
  values.push(end);
  return values;
}
const bendAcross=axisNodes(-158,160,-20,24), bendInland=axisNodes(-150,78,-10,40);

function cell(nodes,x){
  let lo=0,hi=nodes.length-1;
  while(hi-lo>1){
    const mid=(lo+hi)>>1;
    if(nodes[mid]>x)hi=mid;else lo=mid;
  }
  return lo;
}
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};

// Replace the softened source and seeded folds together. A four-sample
// transition returns to the original terrain before the patch boundary.
export function eastRidge(meta,heights){
  const {nx,ny,cell,originX=(nx-1)/2}=meta;
  const {step,cols,metres,bands}=ridge, rows=metres.length/cols;
  if(cell!==2*step || originX!==250 || ny!==498 || nx<280 ||
      !meta.lakes?.some(l=>l.sourceId===5048))return;
  const fade=(i,j)=>smooth(Math.min(i,j,cols-1-i,rows-1-j)/4);
  function fit(samples,distance){
    for(let j=1;j<rows-1;j++)for(let i=1;i<cols-1;i++){
      const u=2*originX+ridge.x/step+i,v=ny-1-ridge.z/step-j;
      const k=v*(nx*2-1)+u, n=(v>>1)*nx+(u>>1);
      const a=n+((u&1)&&(v&1)?1:0), b=n+((v&1)?nx:u&1);
      const amount=fade(i,j)*smooth(Math.min(distance[a],distance[b])/2);
      const h=metres[j*cols+i];
      samples[k]+=(h-samples[k])*amount;
      if(!(u&1) && !(v&1))heights[n]+=(h-heights[n])*amount;
    }
  }
  return {fit,contains:(x,z)=>fade((x-ridge.x)/step,(z-ridge.z)/step)>.5,
    *ledges(ground,excluded,clearance){
      for(const [width,rise,line] of bands){
        const mesh=buildLedge(width,rise,line,ground,excluded,clearance);
        if(mesh)yield mesh;
      }
    }};
}

// Across-strike coordinates as fractions of width and exposed relief.
// A broken cap, two steep steps and a low foot share the same contact mesh.
const section=[[-.68,-.4],[-.49,.10],[-.26,.72],[-.1,.9],[.04,1],
  [.10,.78],[.13,.48],[.24,.44],[.28,.19],[.47,.05],[.58,-.45]];
export function buildLedge(width,rise,line,ground,excluded,clearance,regional=false,support){
  const positions=[],colors=[],indices=[],stations=[];
  let length=0;
  for(let i=2;i<line.length;i+=2){
    const x=line[i-2],z=line[i-1],dx=line[i]-x,dz=line[i+1]-z;
    const l=Math.hypot(dx,dz),count=Math.ceil(l/3);
    for(let k=0;k<count;k++)stations.push([x+dx*k/count,z+dz*k/count,length+l*k/count]);
    length+=l;
  }
  stations.push([line.at(-2),line.at(-1),length]);
  // The steep steps face the positive cross axis. Use a common transverse
  // direction for each run to avoid folding the strip around sharp bends.
  const dx=line.at(-2)-line[0],dz=line.at(-1)-line[1],span=Math.hypot(dx,dz);
  // Separate the shelf edges so the sloping caps and vertical faces have
  // distinct normals, while sharing positions along each joint.
  const columns=regional ? [0,1,2,3,4,4,5,6,6,7,7,8,8,9,10] : section.map((_,j)=>j);
  const stride=columns.length;
  for(const [x,z,d] of stations){
    const end=smooth(Math.min(d,length-d)/Math.min(20,length*.28));
    // Recess sections into turf between exposures. Vary the joint spacing
    // with position so adjacent shelves don't break at the same intervals.
    const joint=Math.abs(Math.sin(d*.096+noise(x*.034,z*.034)*2.3));
    // Vary the depth and spacing of breaks along regional seams. Retain
    // the original profile of the hand-authored east bank.
    const fracture=regional ? .74*noise(x*.046,z*.046)+.26*noise(z*.15,x*.15) : 1;
    let strength=smooth((fracture-.22)/.34);
    if(support){
      // Sample the observed shadow along the arc. It guides gaps in the
      // modeled face, without translating shadow length into a cliff height.
      const t=d/length*(support.length-1),i=Math.min(Math.floor(t),support.length-2);
      const signal=(support[i]+(support[i+1]-support[i])*(t-i))/9;
      // On longer runs, taper some joints into turf to keep sustained
      // shadows from creating uninterrupted walls across the hillside.
      const split=smooth((length-45)/35)*smooth((.34-joint)/.26);
      strength=smooth(signal)*(.72+.28*strength)*(1-.96*split);
    }
    const exposure=end*(regional ? strength*(.57+.43*smooth(joint/.35)) : smooth((joint-.12)/.48));
    // The lower shelf pinches out along strike. Its foot can emerge where
    // the crown recedes, instead of forming two continuous parallel rails.
    const shelf=regional ? smooth((noise(z*.067,x*.067)-.27)/.49) : 1;
    const lip=regional ? noise(z*.19,x*.19) : .5;
    const height=rise*(.52+.58*noise(x*.073,z*.073));
    const bend=.23*(noise(x*.15,z*.15)-.5);
    const breadth=.49+.41*noise(x*.04,z*.04);
    for(let k=0;k<stride;k++){
      const j=columns[k], [cross,lift]=section[j];
      const lateral=regional && j>=7 ? (shelf-.65)*(j===7||j===8 ? .15 : .09) : 0;
      const across=width*((cross+lateral)*breadth+bend);
      const px=x+across*dz/span,pz=z-across*dx/span;
      if(excluded(px,pz) || clearance(px,pz)<9)return;
      const chip=regional ? .74+.36*noise(x*.31+j*.34,z*.29) : 1;
      const relief=regional && j>=6 && j<=9 ? .06+.92*shelf+.33*lip : 1;
      const offset=exposure*(height*lift*chip*relief+2.5)-2.5;
      const edge=regional ? (k<=4 ? 1.3 : k===8||k===9 ? 1+.24*shelf : k===7||k===11 ? .78 : 1) : 1;
      const tone=edge*(.90+.55*noise(d*.2,j*.36))*(j===6 || j===8 ? .76 : 1);
      const n=positions.length/3;
      positions.push(px,ground(px,pz)+offset,pz);
      colors.push(tone,tone*.99,tone*.94);
      if(n>=stride && k && columns[k-1]!==j){
        const a=n-stride-1;
        indices.push(a,n-1,a+1, a+1,n-1,n);
      }
    }
  }
  return {positions,colors,indices};
}

// The green-margin view shows broken, dark rock bands above the east bank.
// Use steep, high ground within that facing slope, not the whole horizon.
export function eastFace(x,z,altitude,slope,patch){
  const radius=Math.hypot((x-665)/490,(z-55)/495);
  return (1-smooth((radius-.56)/.44))*smooth((altitude-3910)/140)
    *smooth((slope+14*(patch-.5)-10)/15);
}

// Low, interlocking turf in front of the tall upland tussocks. The two
// wet fingers are estimates. Leave stream and trail exclusion to the player.
export function meadowCover(x,z){
  const a=Math.hypot((x+63)/94,(z+146+.33*(x+63))/64);
  const b=Math.hypot((x-10)/94,(z+182)/60);
  const west=Math.hypot((x+114)/52,(z+155)/57);
  const d=Math.min(a,b,west);
  return d>1.15 ? 0 : 1-smooth((d-.49+.24*(noise(x*.055,z*.074)-.5))/.53);
}
function world(u,v){return [cx+cs*u-sn*v,cz+sn*u+cs*v]}
function hash(x,z){
  let n=Math.imul(x,374761393)+Math.imul(z,668265263);
  n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;
}
function noise(x,z){
  const i=Math.floor(x),j=Math.floor(z),a=smooth(x-i),b=smooth(z-j);
  return (1-b)*((1-a)*hash(i,j)+a*hash(i+1,j))+b*((1-a)*hash(i,j+1)+a*hash(i+1,j+1));
}
const shoreline=[48,43,37,32,26,19,10,2,-6,-10,-10,-10,-8,-7,-6,-8,-14,-19,-17,-10,-2,6,14,20,24,29,33,36];
// The channel photograph has low, blunt cushion tips separated by winding
// cuts. Each station gives metres across shore, lakeward and half-width.
function shorelineStroke(stations){
  const us=stations.map(([u])=>u),vs=stations.map(([,v])=>v);
  const pad=Math.max(...stations.map(station=>station[2]))+8;
  return {stations,west:Math.min(...us)-pad,east:Math.max(...us)+pad,
    back:Math.min(...vs)-pad,front:Math.max(...vs)+pad};
}
const cushionTips=[
  [[-58,8,3],[-57,12,2.2],[-54,14,1.7],[-52,15.2,2]],
  [[-23,12,3.7],[-23,16,2.8],[-21,18,2],[-17.8,19.1,2.3]],
  [[-16,14.2,2.7],[-15,17,1.6],[-12.4,18.6,1.1]],
  [[-.5,28.8,2.7],[-1.9,31.5,1.9],[-.9,33.4,1.6]],
  [[19.8,17,3.5],[23.3,18.6,2.5],[25.7,21.1,1.6],[28.1,21.6,1.8]],
  [[28.1,9,3.3],[30.2,11,2],[33.4,11.9,1.6]],
  [[80,15,3.4],[80.4,18.6,2.5],[81.5,21.3,1.9],[81.8,22.7,1.6]]
].map(shorelineStroke);
const sideChannels=[
  [[-60,15.4,1.8],[-59,10.4,1.28],[-55.6,8.8,1.05],[-52,9.2,.85]],
  [[-28,15.4,1.7],[-24.8,12.5,1.38],[-21.8,12.8,1.06],[-18.7,14.3,.87],[-16.9,14.1,.62]],
  [[-10,21,1.6],[-11.2,17.5,1.15],[-14.7,15.1,.88],[-15.1,12.6,.61]],
  [[8.3,4.5,1.06],[6.3,5.25,.92],[4.7,4.85,.78],[3.1,3.9,.65],[1.4,4.15,.45]],
  [[3.7,10.7,1.03],[5.6,11.7,.95],[8.4,11.1,.76],[10,9.6,.57],[11.7,9.9,.48]],
  [[27,17.9,1.75],[23.2,16.1,1.48],[20.7,16.4,1.28],[18.9,14.5,1.07],[19.1,12.1,.83],[17.3,10.9,.65]],
  [[13,31.6,1.55],[14.1,28.3,1.08],[16.3,26.3,.85],[15.6,24.1,.62]],
  [[86.3,26.5,2],[86.3,21.4,1.8],[84.7,18.6,1.6],[83,17.1,1.35],[83.2,15.2,1.15]]
].map(shorelineStroke);

function strokeInterior(u,v,strokes){
  let depth=-Infinity;
  for(const stroke of strokes){
    if(u<stroke.west || u>stroke.east || v<stroke.back || v>stroke.front)continue;
    for(let i=1;i<stroke.stations.length;i++){
      const [x,z,r]=stroke.stations[i-1],[xx,zz,rr]=stroke.stations[i];
      const dx=xx-x,dz=zz-z,t=clamp(((u-x)*dx+(v-z)*dz)/(dx*dx+dz*dz));
      depth=Math.max(depth,r+t*(rr-r)-Math.hypot(u-x-t*dx,v-z-t*dz));
    }
  }
  return depth;
}
function margin(u,v){
  // Shore positions sampled every ten metres along the mapped northern margin.
  const t=clamp((u+135)/10,0,26.9999),i=Math.floor(t);
  const shore=shoreline[i]+(shoreline[i+1]-shoreline[i])*(t-i);
  const fine=(noise(u*.9,v*.9)-.5)*.65;
  const scallop=(noise(u*.095,v*.105)-.5)*4.8+1.4*Math.sin(u*.23+v*.09);
  const front=shore+10+28*Math.exp(-((u/32)**2))+6*Math.sin(u*.080)+4*Math.sin(u*.19);
  const valley=36*Math.exp(-(((u+37)/40)**2));
  const rear=shore-88-valley-13*Math.cos((u+15)*.068)-6*Math.sin(u*.13);
  const mid=(front+rear)*.5, radius=(front-rear)*.5;
  const rim=(1-Math.hypot((u-1)/149,(v-mid)/radius))*radius+scallop;
  const axis=7*Math.sin((v+1)*.22)+1.6*Math.sin(v*.46)+.14*v;
  const slope=1.54*Math.cos((v+1)*.22)+.736*Math.cos(v*.46)+.14;
  const bankWidth=1.05+1.1*smooth((v+5)/38)+.22*Math.sin(v*.39);
  const cut=Math.abs(u-axis)/Math.hypot(1,slope)-bankWidth+fine;
  const tongue=strokeInterior(u,v,cushionTips);
  const inlet=strokeInterior(u,v,sideChannels);
  return Math.min(Math.max(rim,tongue+.45*fine),Math.max(cut,-v-5.7),-inlet+.30*fine);
}

export const views={
  walk:{eye:world(-5.5,.2),above:1.63,look:world(1.6,4.5),lookHeight:.07,fov:65},
  condor:{eye:world(64,122),above:81,look:world(0,-27),lookHeight:0,fov:53}
};

// Shoreline stations in the bend's metre frame, traced from the fitted lake
// polygon. The areas between the two reaches stay open onto the native bank.
const shorelineReaches=[
  [[127.1,32.8],[163.7,45.5],[180.2,51.3],[188.9,59.4],[194.3,67.5],[198.5,77.2],
   [200.7,88.4],[198.6,105],[193,117.3],[176.2,135.3],[155.2,157.8],[135.9,170.5],
   [120.8,179.2],[96.4,193.1],[68.7,209.1],[52.1,218.7],[41.7,222.5],[31.6,223.9],
   [-.2,223.4],[-32,223.1]],
  [[-90.3,201.7],[-119.8,196.2],[-138.4,188.1],[-161.1,175.2],[-177.3,163],
   [-198.5,143.8],[-211.3,128.6],[-218.6,115.8],[-218.7,109.4],[-212.8,95.9],
   [-196.4,78.4],[-184.5,71.2],[-168,63.4],[-139.1,49.9]]
];
export const shorelineViews={
  walk:{eye:world(-174,169),above:1.63,look:world(-167,171.5),lookHeight:.15,fov:65},
  condor:{eye:world(-109,382),above:222,look:world(0,91),lookHeight:0,fov:53}
};

function bankReach(stations,groundAt,level){
  const segments=[];
  let length=0;
  const exposures=stations.map(([u,v],i)=>{
    const a=stations[Math.max(0,i-1)],b=stations[Math.min(i+1,stations.length-1)];
    const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
    const h=groundAt(...world(u+16*dz/l,v-16*dx/l))-level;
    return smooth((h/16-.06)/.47);
  });
  for(let i=1;i<stations.length;i++){
    const [u,v]=stations[i-1],[x,z]=stations[i],l=Math.hypot(x-u,z-v);
    segments.push({u,v,du:(x-u)/l,dv:(z-v)/l,l,start:length,
      exposure:exposures[i-1],endExposure:exposures[i]});
    length+=l;
  }
  const grid=dim=>{
    const values=stations.map(point=>point[dim]),lo=Math.floor(Math.min(...values))-38,hi=Math.ceil(Math.max(...values))+38;
    return Array.from({length:Math.ceil((hi-lo)/.9)+1},(_,i)=>lo+i*.9);
  };
  function sample(u,v){
    let best=Infinity,bank,along=0,offset=0;
    for(const seg of segments){
      const a=u-seg.u,b=v-seg.v,t=clamp(a*seg.du+b*seg.dv,0,seg.l);
      const dx=a-t*seg.du,dz=b-t*seg.dv,d=dx*dx+dz*dz;
      if(d<best){best=d;bank=seg;along=t;offset=(a*seg.dv-b*seg.du)}
    }
    const station=along+bank.start,exposure=bank.exposure+(bank.endExposure-bank.exposure)*along/bank.l;
    const breadth=noise(station*.029,3.7),lobe=noise(u*.12,v*.12);
    const end=smooth(Math.min(station,length-station)/17);
    const shelf=end*(1-exposure*.84);
    const inland=shelf*(14+19*breadth);
    const lakeward=shelf*(1.8+4*breadth+4*lobe)+1.8*(lobe-.5);
    const pocket=noise(station*.10,11)*.64+noise(station*.27,1)*.36;
    const notch=4.6*smooth((pocket-.51)/.33);

    const edge=Math.min(inland-offset,offset+lakeward-notch,inland+lakeward-Math.sqrt(best),
      station,length-station);
    const damp=clamp(.55+.42*(1-exposure)-.63*smooth((offset+1)/(inland+1)));
    return {edge,damp,exposure,offset};
  }
  function plantSite(random){
    const station=random()*length;
    const seg=segments.find(s=>s.start+s.l>=station)??segments.at(-1);
    const along=station-seg.start,offset=random()*35-8;
    return [seg.u+seg.du*along+seg.dv*offset,seg.v+seg.dv*along-seg.du*offset];
  }
  return {across:grid(0),inland:grid(1),sample,plantSite};
}

// Use the same cover field for ground pigment, close-up grain and plant sites.
// The broad runs follow the field photos. Smaller peat breaks follow the
// hollows between crowns in the modeled relief.
function cushionCover(u,v,hummock,patch,bed,bank){
  const warp=noise(u*.105+8,v*.12)*4;
  const run=noise(u*.065+warp*.21,v*.14-warp*.19);
  const lane=noise(u*.11+warp*.09,v*.32+5);
  const damp=.68*lane+.32*(1-patch)+(bank ? (bank.damp-.48)*.35 : 0);
  const hollow=1-smooth((hummock-.18)/.38);
  const peat=hollow*smooth((damp-.40)/.28)*.90;
  const shoulder=1-smooth((hummock-.50)/.38);
  const sedge=(1-peat)*smooth((run*.59+patch*.41+(bank ? .16*bank.exposure-.12*bank.damp : 0)-.32)/.34)*(.22+.78*shoulder);
  return {peat,sedge,moss:1-peat-sedge,gold:smooth((bed*.38+patch*.62-.30)/.48)};
}

export function makeBend(T,level,options={}){
  return makeMat(T,level,options);
}

export function makeShoreline(T,level,options={}){
  const bend=makeBend(T,level,options);
  const bankOptions=options.bankOptions??options;
  const patches=[bend,...shorelineReaches.map((stations,i)=>{
    const reach=bankReach(stations,bankOptions.groundAt??(()=>level),level);
    return makeMat(T,level,bankOptions,reach,bend.mat.material.map,i+1);
  })];
  return {...bend,patches,shorelineViews,heightAt(x,z){
    for(const p of patches){const y=p.heightAt(x,z);if(y!==undefined)return y}
  },onWaterline:(x,z)=>patches.some(p=>p.onWaterline(x,z))};
}

function makeMat(T,level,{lowDetail=false,groundAt=()=>level,clearanceAt=()=>Infinity},reach,tileFromBend,patchId=0){
  const across=reach?.across??bendAcross,inland=reach?.inland??bendInland;
  const cols=across.length,rows=inland.length;
  const minU=across[0],maxU=across.at(-1),minV=inland[0],maxV=inland.at(-1);
  // Keep a short transition onto native turf at the ends beside the original meadow.
  function edgeAt(u,v,bank){
    if(!bank)return margin(u,v);
    if(v<78 && v>-150 && Math.abs(u)<160)return Math.min(bank.edge,-margin(u,v)-2);
    return bank.edge;
  }
  const heights=new Float32Array(cols*rows),footprint=new Float32Array(cols*rows),land=[],pigment=[],opacity=[],triangles=[];
  const peat=new T.Color('#5d5039'),olive=new T.Color('#69783c'),ochre=new T.Color('#a39847');
  const sedgeLitter=new T.Color('#a79659'),peatFiber=new T.Color('#68553a'),coverWeights=[];
  const livingTips=new T.Color('#91a94b'),tone=new T.Color();
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const u=across[i],v=inland[j],id=j*cols+i,[x,z]=world(u,v);
    const bank=reach?.sample(u,v);
    const edge=edgeAt(u,v,bank);
    const outside=reach && edge < -3;
    const clearance=outside ? Infinity : clearanceAt(x,z,id,patchId);
    const d=Math.min(edge,clearance-1.2);
    const ground=outside ? 0 : groundAt(x,z,id,patchId)-level;
    const hummock=noise(u*.92,v*.92);
    const patch=noise(u*.058,v*.074),bed=noise(u*.17+4,v*.20);
    const cover=cushionCover(u,v,hummock,patch,bed,bank);
    const skirt=smooth(d/1.6),turf=smooth(d/8);
    // A low, rounded green lip alternates with exposed peat alongside open water.
    const atLake=bank ? 1-smooth(bank.offset/5) : smooth((v+5)/6);
    const shoreBand=atLake*(1-smooth((d-1)/3.4))*smooth((clearance-2)/3);
    const cushion=shoreBand*(.48+.52*bed);
    const crown=.10*cushion*smooth(d/.48)+skirt*(.12+.23*hummock+.19*patch+.17*bed);
    // Drape the mat over the fitted terrain, right through the landward wings.
    // A shallow buried skirt and a feathered rear margin meet the upland turf.
    const h=ground+(d<0 ? Math.max(-.42,d*.38) : crown);
    const upland=bank ? smooth(bank.offset/5) : smooth((-v+6)/30);
    footprint[id]=d;
    opacity.push((1-upland*(1-turf))*(.86+.14*skirt)*smooth((clearance-1)/2));
    heights[id]=h;land.push(x,level+h,z);
    tone.copy(olive).lerp(ochre,cover.gold*.87).lerp(livingTips,cushion*.53);
    tone.multiplyScalar((.76+.54*hummock)*cover.moss);
    const litter=cover.sedge*(.74+.32*bed);
    tone.r+=litter*sedgeLitter.r+cover.peat*peat.r;
    tone.g+=litter*sedgeLitter.g+cover.peat*peat.g;
    tone.b+=litter*sedgeLitter.b+cover.peat*peat.b;
    tone.lerp(peat, (1-skirt)*.64);
    pigment.push(tone.r,tone.g,tone.b);
    coverWeights.push(cover.moss*skirt,(1-skirt)+skirt*cover.peat,cover.sedge*skirt);
  }
  for(let j=0;j<rows-1;j++)for(let i=0;i<cols-1;i++){
    const a=j*cols+i,b=a+1,c=a+cols,d=c+1;
    for(const face of [[a,c,b],[b,c,d]])if(face.some(id=>footprint[id]>0))triangles.push(...face);
  }
  // Match the displayed triangles, including the diagonal through each cell.
  function sampleMat(x,z,sampleEdge=false){
    const dx=x-cx,dz=z-cz,u=cs*dx+sn*dz,v=-sn*dx+cs*dz;
    if(u<minU || u>=maxU || v<minV || v>=maxV)return;
    const i=cell(across,u),j=cell(inland,v),a=j*cols+i;
    const fx=(u-across[i])/(across[i+1]-across[i]),fy=(v-inland[j])/(inland[j+1]-inland[j]);
    const interpolate=values=>fx+fy<=1 ? values[a]*(1-fx-fy)+values[a+1]*fx+values[a+cols]*fy
      : values[a+cols+1]*(fx+fy-1)+values[a+1]*(1-fy)+values[a+cols]*(1-fx);
    const edge=interpolate(footprint);
    if(sampleEdge)return (reach || v>=-5) && edge>=-.8 && edge<4 && Math.abs(interpolate(heights))<1;
    if(edge>0)return level+interpolate(heights);
  }
  const heightAt=(x,z)=>sampleMat(x,z);
  // The mat supplies its own low sedges along the water. Keep the park's tall
  // upland tussocks behind this strip so the narrow inlets remain visible.
  const onWaterline=(x,z)=>sampleMat(x,z,true)===true;
  function mesh(name,pos,colors,indices,material){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
    const m=new T.Mesh(g,material);m.name=name;return m;
  }
  // The walking sampler needs the whole rectangular grid. Only send vertices
  // touching the curved ribbons to the WebGL and software renderers.
  if(reach){
    const ids=new Int32Array(cols*rows).fill(-1);
    for(const id of triangles)ids[id]=0;
    let used=0;
    for(let id=0;id<ids.length;id++){
      if(ids[id]<0)continue;
      ids[id]=used;opacity[used]=opacity[id];
      for(const attr of [land,pigment,coverWeights]){
        for(let k=0;k<3;k++)attr[3*used+k]=attr[3*id+k];
      }
      used++;
    }
    opacity.length=used;land.length=pigment.length=coverWeights.length=3*used;
    for(let k=0;k<triangles.length;k++)triangles[k]=ids[triangles[k]];
  }
  const mat=mesh('Togllacocha cushion mat',land,pigment,triangles,new T.MeshLambertMaterial({vertexColors:true}));
  const rgba=new Float32Array(opacity.length*4);
  for(let i=0;i<opacity.length;i++)rgba.set([pigment[3*i],pigment[3*i+1],pigment[3*i+2],opacity[i]],i*4);
  mat.geometry.setAttribute('color',new T.BufferAttribute(rgba,4));
  mat.material.transparent=true;mat.material.alphaTest=.025;
  // Three wrapping grain patterns share a texture lookup. Moss has overlapping
  // leafy heads, peat has fine roots and broken fibres, sedge has curled litter.
  const tile=tileFromBend??makeCoverTexture(T);
  mat.material.map=tile;
  mat.geometry.setAttribute('cushionCover',new T.Float32BufferAttribute(coverWeights,3));
  mat.material.onBeforeCompile=shader=>{
    shader.uniforms.uPeatLevel={value:level};
    shader.vertexShader='attribute vec3 cushionCover; varying vec3 vCover; varying float vPeatRise; uniform float uPeatLevel;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vCover=cushionCover; vPeatRise=position.y-uPeatLevel;');
    shader.fragmentShader='varying vec3 vCover; varying float vPeatRise;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 grain=texture2D(map,vMapUv).rgb;
      float speckle=texture2D(map,vMapUv*.29+vec2(.17,.61)).g-.52;
      diffuseColor.rgb*=dot(vCover,vec3(.46)+.78*grain);
      diffuseColor.rgb*=1.+speckle*(vCover.x*.72+vCover.y*.46);
      diffuseColor.rgb+=vCover.y*smoothstep(.57,.86,grain.g)*vec3(.032,.019,.006);
      diffuseColor.rgb+=vCover.z*smoothstep(.76,.94,grain.b)*vec3(.075,.048,.016);
      float damp=1.-smoothstep(.035,.32,vPeatRise+.22*speckle);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.049,.036,.021)*(.56+.85*grain.g),damp*.85);
    `);
  };
  const uv=[];
  for(let i=0;i<land.length;i+=3)uv.push(land[i]/1.8,land[i+2]/1.8);
  mat.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const verts=[],colors=[],faces=[],detailUv=[],detailCover=[];
  let drawingMoss=true;
  let state=5361+patchId*9359;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  function add(x,y,z,col){
    verts.push(x,y,z);
    colors.push(col.r,col.g,col.b);
    detailUv.push(x/1.8,z/1.8);
    detailCover.push(drawingMoss?1:0,0,drawingMoss?0:1);
    return verts.length/3-1;
  }
  const stalk=new T.Color('#485534'),straw=new T.Color('#bf9c58'),tip=new T.Color('#9aa353');
  for(let k=0;k<(reach ? (lowDetail?1100:4700) : (lowDetail?3400:12500));k++){
    // Denser detail along the playable waterline, with small colonies across the wider meadow.
    const close=!reach && k%3===0;
    const [u,v]=reach ? reach.plantSite(random) : [
      close?(random()-.5)*42:(random()-.5)*306,close?random()*48-9:random()*213-143
    ];
    const [x,z]=world(u,v),y=heightAt(x,z);
    if(y===undefined)continue;
    const bank=reach?.sample(u,v);
    if(edgeAt(u,v,bank)<.20)continue;
    const bed=noise(u*.17+4,v*.20),patch=noise(u*.058,v*.074);
    const cover=cushionCover(u,v,noise(u*.92,v*.92),patch,bed,bank);
    const choice=random();
    if(choice<cover.peat)continue;
    drawingMoss=choice<cover.peat+cover.moss;
    if(drawingMoss){
      // Offset the low lobes into one another; a darker skirt shows in the
      // gaps. The shared moss grain picks out the curved crowns.
      const spread=.13+.24*random(),yaw=random()*6.28;
      const lobes=1+Math.floor(random()*2),crown=new T.Color().copy(olive).lerp(ochre,cover.gold*.64);
      for(let lobe=0;lobe<lobes;lobe++){
        const t=yaw+lobe*2.2,r=spread*(lobe?.39+.25*random():1);
        const x0=x+(lobe?spread*.68*Math.cos(t):0),z0=z+(lobe?spread*.68*Math.sin(t):0);
        const base=heightAt(x0,z0);if(base===undefined)continue;
        const h=r*(.17+.16*random()),phase=random()*6.28,sides=lowDetail?7:9;
        const top=add(x0,base+h,z0,tone.copy(crown).lerp(tip,.25));
        for(let ring=0;ring<2;ring++)for(let n=0;n<sides;n++){
          const a=n*2*Math.PI/sides,rr=r*(ring?1:.62)*(.86+.14*Math.sin(3*a+phase));
          const px=x0+rr*Math.cos(a),pz=z0+rr*.78*Math.sin(a);
          const floor=heightAt(px,pz)??groundAt(px,pz);
          tone.copy(crown).lerp(ring?peatFiber:tip,ring?.25:.13+.20*random());
          add(px,floor+(ring?-.018:h*(.62+.13*Math.sin(3*a+phase))),pz,tone);
          const i=top+1+ring*sides+n,j=top+1+ring*sides+(n+1)%sides;
          if(ring)faces.push(i-sides,j-sides,j,i-sides,j,i);
          else faces.push(top,j,i);
        }
        // Short leafy tips interrupt the profile of nearby moss crowns.
        if((close || (reach && k%4===0)) && !lowDetail){
          for(let shoot=0;shoot<9;shoot++){
            const a=random()*Math.PI*2,f=Math.sqrt(random())*.76;
            const px=x0+r*f*Math.cos(a),pz=z0+r*.78*f*Math.sin(a);
            const floor=heightAt(px,pz);if(floor===undefined)continue;
            const py=floor+h*(1-f*f)-.009,w=.007+.007*random(),rise=.018+.025*random();
            const dx=Math.cos(a),dz=Math.sin(a);
            const base=add(px,py,pz,tone.copy(crown).multiplyScalar(.84));
            for(const side of [-1,1]){
              const middle=add(px+dx*w-side*dz*w,py+rise*.48,pz+dz*w+side*dx*w,crown);
              const end=add(px+dx*w*1.6-side*dz*w*.5,py+rise,pz+dz*w*1.6+side*dx*w*.5,
                tone.copy(crown).lerp(tip,.35+.32*random()));
              faces.push(base,middle,end);
            }
          }
        }
      }
    }else{
      const n=4+Math.floor(7*random()),s=.52+.83*cover.sedge+.46*random();
      for(let blade=0;blade<n;blade++){
        const a=random()*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a),r=random()*.12;
        const px=x+dx*r,pz=z+dz*r,w=s*(.005+.010*random()),h=s*(.12+.21*random());
        const spent=blade%4===0;
        const rise=spent?.33*h:h,reach=spent?1.28*h:.85*h;
        const root=add(px-dz*w,y-.022,pz+dx*w,stalk);
        add(px+dz*w,y-.015,pz-dx*w,stalk);
        tone.copy(olive).lerp(straw,random()*.72);
        add(px+dx*h*.28-dz*w*.51,y+rise*.68,pz+dz*h*.28+dx*w*.51,tone);
        add(px+dx*h*.28+dz*w*.51,y+rise*.68,pz+dz*h*.28-dx*w*.51,tone);
        add(px+dx*reach,y+rise*(spent?.3:1),pz+dz*reach,tone.copy(tip).lerp(straw,.38+.62*random()));
        faces.push(root,root+1,root+2,root+2,root+1,root+3,root+2,root+3,root+4);
      }
    }
  }
  const detail=mesh('Togllacocha sedges and cushions',verts,colors,faces,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  detail.geometry.setAttribute('uv',new T.Float32BufferAttribute(detailUv,2));
  detail.geometry.setAttribute('cushionCover',new T.Float32BufferAttribute(detailCover,3));
  detail.material.map=tile;
  detail.material.onBeforeCompile=mat.material.onBeforeCompile;
  return {mat,detail,heightAt,onWaterline,level,views,near:(x,z,distance)=>{
    const dx=x-cx,dz=z-cz,u=cs*dx+sn*dz,v=-sn*dx+cs*dz;
    if(reach)return Math.hypot(Math.max(0,minU-u,u-maxU),Math.max(0,minV-v,v-maxV))<distance;
    return Math.hypot(Math.max(0,Math.abs(u)-150),Math.max(0,-142-v,v-75))<distance;
  }};
}

function makeCoverTexture(T){
  const size=256,pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const offset=4*(y*size+x),grain=hash(x,y);
    pixels[offset]=132+39*grain;
    pixels[offset+1]=80+125*grain;
    pixels[offset+2]=128+56*grain;
    pixels[offset+3]=255;
  }
  function dab(x,y,channel,value){
    const offset=4*(((y%size+size)%size)*size+((x%size+size)%size));
    pixels[offset+channel]=clamp(value,0,255);
  }
  for(let k=0;k<3400;k++){
    const x=hash(k,1)*size,y=hash(k,2)*size,r=1.4+hash(k,3)*3.5;
    for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){
      const dist=Math.hypot(i,j*.90);
      if(dist<r)dab(Math.floor(x+i),Math.floor(y+j),0,149+50*(1-dist/r)-9*j-6*i+22*hash(k,i-j));
    }
  }
  for(let k=0;k<1350;k++){
    const x=hash(k,6)*size,y=hash(k,7)*size,a=hash(k,8)*6.28;
    const fibre=k%3===0,len=fibre?4+hash(k,9)*9:6+hash(k,9)*22;
    const bend=(hash(k,11)-.5)*len*.38;
    for(let j=0;j<len;j++){
      const curve=bend*Math.sin(Math.PI*j/len);
      const px=Math.floor(x+j*Math.cos(a)-curve*Math.sin(a)),py=Math.floor(y+j*Math.sin(a)+curve*Math.cos(a));
      dab(px,py,fibre?1:2,(fibre?157:195)+46*hash(k,5));
      if(!fibre && j>2 && j<len-2)dab(px,py+1,2,105+36*hash(k,10));
    }
  }
  const tile=new T.DataTexture(pixels,size,size);
  tile.wrapS=tile.wrapT=T.RepeatWrapping;tile.magFilter=T.LinearFilter;
  tile.minFilter=T.LinearMipmapLinearFilter;tile.generateMipmaps=true;tile.needsUpdate=true;
  return tile;
}
