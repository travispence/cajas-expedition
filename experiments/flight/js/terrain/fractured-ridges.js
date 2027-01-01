// Fractured from Taller del Páramo's Mountain Terrain Studio, with
// sharpness reduced from 71% to 50%. Geometry is expressed in game metres.
import * as T from '../../vendor/three.module.js';
import {freezeStatic} from '../alpine-light.js';
import {rockBedsGLSL} from './daylight.js';

// Study coordinates are game metres. Each guide follows a crest in a fixed
// local frame (along, depth, prominence weight), independent of the camera.
// Guides were fitted by inspecting sections of the existing Cajas mesh.
// All finer structure is invented. No survey is written back to the game.
export const studyRidges={
  togllacocha:{name:'Togllacocha',origin:[-137.7,-188.6,110],eye:[0,0,877.4,0,10,39],seed:5,
    guides:[
      [[-560,1060,0],[-410,1105,.34],[-296,1090,.66],[-206,1040,1],[-122,976,.9],[-44,925,.42],[24,887,.32],[100,845,.91],[163,802,.78],[225,767,.33],[307,716,.57],[400,690,0]],
      [[-376,833,0],[-254,830,.52],[-168,811,.42],[-80,742,.55],[48,681,0]],
      [[-5,697,0],[82,688,.32],[148,639,.61],[222,612,.23],[294,616,0]]
    ]},
  west:{name:'Western wall',origin:[-4380,-1900,263],eye:[0,0,1365,4,-2,43],seed:83,
    guides:[
      [[-461,1321,0],[-312,1184,.36],[-220,1102,.78],[-115,993,1],[4,963,.6],[127,923,.93],[212,858,.82],[275,804,.42],[369,748,.85],[465,714,.91],[577,690,.6],[668,706,.83],[818,750,0]],
      [[-300,893,0],[-152,839,.48],[-78,802,.74],[48,764,.68],[157,779,.25],[288,659,.61],[419,622,.45],[590,601,0]],
      [[-270,665,0],[-142,652,.41],[2,620,.49],[78,599,0]]
    ]},
  north:{name:'Northern ridges',origin:[-3500,-3400,330],eye:[0,545,1360,1,-1,38],seed:41,
    guides:[
      [[-867,1512,0],[-614,1516,.52],[-467,1473,.41],[-310,1400,.84],[-171,1376,.45],[-71,1350,.74],[29,1356,1],[125,1384,.91],[217,1387,.68],[351,1360,.32],[475,1358,.15],[627,1335,.86],[820,1278,0]],
      [[-604,1338,0],[-385,1264,.42],[-287,1245,.43],[-145,1197,.19],[-45,1183,.65],[98,1193,.7],[181,1180,.24],[310,1209,.5],[472,1248,0]]
    ]},
  diablo:{name:'Del Diablo',origin:[-5164,4909,300],eye:[0,125,1205,-7,0,38],seed:74,
    guides:[
      [[-1180,1101,0],[-1010,1148,.6],[-813,1304,.94],[-677,1370,.68],[-538,1433,.94],[-406,1480,.76],[-312,1586,.25],[-237,1680,.42],[-112,1837,0]],
      [[-810,1110,0],[-696,1162,.26],[-525,1246,.67],[-385,1322,.44],[-203,1467,0]],
      [[-506,1180,0],[-331,1284,.36],[-227,1373,.55],[-175,1492,.38],[-110,1671,0]],
      [[-401,2031,0],[-275,2125,.57],[-100,2150,.72],[12,2105,.92],[121,2141,.52],[278,2161,0]]
    ]}
};

const clamp=t=>Math.min(1,Math.max(0,t));
const smooth=t=>clamp(t)**2*(3-2*clamp(t));
const mix=(a,b,t)=>a+(b-a)*t;
function noise(x,seed){
  const n=Math.floor(x),u=x-n;
  function hash(i){
    const v=Math.sin(i*71.753+seed*101.38)*92645.167;
    return (v-Math.floor(v))*2-1;
  }
  return mix(hash(n),hash(n+1),mix(u,smooth(u),.45));
}
export function point(site,u,d){
  const [x,z,az]=site.origin,h=az*Math.PI/180;
  return [x+u*Math.cos(h)+d*Math.sin(h),z+u*Math.sin(h)-d*Math.cos(h)];
}

export function ridgeFlight(site){
  if(!Object.hasOwn(studyRidges,site))site='togllacocha';
  const study=studyRidges[site];
  const [u,d]=study.eye;
  const [x,z]=point(study,u,d);
  // Begin above the valley, with the initial course crossing the skyline.
  const [y,turn,pitch]={
    west:[1435,-9,-2], north:[1440,-10,-2], diablo:[1370,-6,2],
    togllacocha:[1115,-1,4],
  }[site];
  return {mode:'flight',x,y,z,heading:(study.origin[2]+turn)*Math.PI/180,pitch:pitch*Math.PI/180};
}

// A strip spans the whole landform. Concentrate vertices near the lip
// and the steps in its face. The long rear slope returns to the base mesh.
// Local depth is strictly increasing, even where the exposed wall is steep.
export function ridgePatches(site,ground,clearance){
  const lift=43,rise=37,F=.76,E=.64,S=.50;
  const {origin:[ox,oz,turn]}=site,angle=turn*Math.PI/180;
  const cs=Math.cos(angle),sn=Math.sin(angle);
  const patches=[];
  // Preserve both bench boundaries at every resolution. The four study
  // areas get finer facets, while distant ranges share fewer samples.
  const [spacing,toe,wall,backRows]=site.regional?[6,6,10,8]:[3,13,22,16];
  const lip=toe+wall,rows=lip+backRows;
  site.guides.forEach((line,band)=>{
    const start=line[0][0],span=line.at(-1)[0]-start;
    const columns=Math.ceil(span/spacing);
    let maxRise=0;
    const count=(columns+1)*(rows+1);
    const positions=new Float32Array(count*3),tones=new Float32Array(count*3);
    const indices=new Uint16Array(columns*rows*6);
    let k=0,seg=1;
    for(let i=0;i<=columns;i++){
      const u=start+span*i/columns;
      while(seg<line.length-1 && line[seg][0]<u)seg++;
      const [ua,da,wa]=line[seg-1],[ub,db,wb]=line[seg],t=(u-ua)/(ub-ua);

      const n=(s,id)=>noise(u/s,site.seed+id+19*band);
      const massif=n(90,1),rib=n(27,2),fissure=n(9,3);
      const notch=Math.pow(1-Math.abs(n(51,8)),5);
      const slot=Math.pow(1-Math.abs(n(15,7)),4);
      const peak=mix(wa,wb,smooth(t));
      const weight=peak*smooth((u-start)/53)*smooth((start+span-u)/53);
      const cut=E*(.62*notch+.32*slot);
      const depth=mix(da,db,t)+massif*25+rib*13+F*(fissure*5+slot*6+notch*23);
      // Offset joints along the same bedding plane. Short, steep steps
      // interrupt longer sloping roofs and form occasional isolated teeth.
      const fault=n(38,22);
      const ledge=Math.round(fault*2)*.5;
      const crown=lift*(.73+.25*massif+S*(.16*rib+.19*ledge+.11*fissure+.07*n(4,9)));
      const face=rise*(.62+.21*n(62,11)+.12*rib+.18*ledge);
      const prominence=weight*(1-cut);
      const upper=prominence*Math.max(0,crown),lower=prominence*Math.max(0,face);
      const offset=upper+lower;
      const flank=n(76,33);
      const setback=7*F*n(34,42);
      const width=15+(1-S)*32+6*massif+3*rib;
      const apron=81+28*massif+24*n(42,5);
      const back=108+24*rib+22*massif;
      const step=.48+.17*n(80,15);
      const gap=.12+.14*(1-S);
      const foot=.23+.07*n(22,13);
      for(let j=0;j<=rows;j++){
        let v,h,rock,shade;
        if(j<toe){
          // Scree and low projecting shoulders merge into the grass.
          const a=j/toe;
          v=-width-apron*(1-a)+setback;
          h=smooth(a)*(foot+.06*Math.sin(a*14+rib*3)*F);
          rock=smooth(a)*.71;
          shade=.69+.21*a;
        }else if(j<lip){
          const a=(j-toe)/wall;
          v=(-width+setback)*(1-a);
          const stair=.54*smooth((a-step+gap)/gap)+.46*smooth((a-step-.12)/gap);
          h=mix(foot+.06*Math.sin(14+rib*3)*F,1,a*.48+stair*.52);
          rock=1;
          shade=.84-.18*smooth(1-Math.abs(a-step)*10)+.12*a;
        }else{
          const a=(j-lip)/backRows;
          v=back*a;
          h=(1-smooth(a))*(1-.55*S*Math.pow(a,.62));
          rock=.95-.81*smooth(a*3);
          shade=1;
        }
        const x=ox+u*cs+(depth+v)*sn,z=oz+u*sn-(depth+v)*cs;
        const base=ground(x,z),safe=clearance(x,z);
        const chip=F*(noise(u/5+v*.087,site.seed)*1.55+noise(u/2.8-v*.2,site.seed+4)*.64);
        // The broader summit folds persist on the back slope, while
        // the cliff uplift falls away quickly behind its exposed lip.
        const cap=v>0 ? lower*smooth(v/back*1.85)*.68 : 0;
        const shelf=v<0 ? h*(1-h)*(.5*upper-.39*lower)*flank : 0;
        // Bury the perimeter on steep ground, including the long edges
        // between successive cross sections.
        const rim=Math.min(i,columns-i,j,rows-j);
        const delta=((offset-cap)*h+shelf+chip*weight*h)*safe-2.4-8*(1-smooth(rim/2));
        maxRise=Math.max(maxRise,delta);
        const idx=i*(rows+1)+j;
        positions[idx*3]=x; positions[idx*3+1]=base+delta; positions[idx*3+2]=z;
        tones[idx*3]=rock;
        tones[idx*3+1]=shade*(1-F*(.31*slot+.22*notch))+.09*fissure;
        tones[idx*3+2]=clamp(delta/8);
        if(i&&j){
          const a=idx-rows-2,b=idx-1,c=idx-rows-1;
          indices[k++]=a;indices[k++]=b;indices[k++]=c;
          indices[k++]=c;indices[k++]=b;indices[k++]=idx;
        }
      }
    }
    if(maxRise>4)patches.push({positions,tones,indices,columns,rows,maxRise,start,span,ox,oz,cs,sn});
  });
  return patches;
}

function cliffMaterial(texture){
  const stone=new T.MeshLambertMaterial({emissive:0x212326});
  stone.onBeforeCompile=shader=>{
    shader.uniforms.uRockTile={value:texture};
    const shared='varying vec3 cliffPos,cliffTone,cliffNorm;\n';
    shader.vertexShader=shared+'attribute vec3 weathering,ridgeTarget,ridgeTone,ridgeNormal;\n'+shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      float mergeRow=smoothstep(1360.,2075.,distance(position,cameraPosition));
      vec3 blended=mix(objectNormal,ridgeNormal,mergeRow);
      objectNormal=dot(blended,blended)>.000001?normalize(blended):vec3(0.,1.,0.);
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed=mix(position,ridgeTarget,mergeRow);
      cliffPos=transformed; cliffNorm=objectNormal; cliffTone=mix(weathering,ridgeTone*1.25,mergeRow);
    `);
    shader.fragmentShader=shared+rockBedsGLSL+`
      uniform sampler2D uRockTile;
      float grit(vec2 p){
        vec3 r=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        r+=dot(r,r.yzx+33.33);
        return fract((r.x+r.y)*r.z);
      }
      float wear(vec2 p){
        vec2 a=floor(p),b=fract(p); b=b*b*(3.-2.*b);
        return mix(mix(grit(a),grit(a+vec2(1,0)),b.x),mix(grit(a+vec2(0,1)),grit(a+vec2(1)),b.x),b.y);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      vec3 p=cliffPos;
      vec2 face=vec2(dot(p.xz,vec2(.78,.63)),p.y);
      vec2 uv=p.xz+vec2(.41,-.66)*p.y;
      float footprint=max(length(dFdx(p)),length(dFdy(p)));
      float broad=wear(uv*.045);
      float chip=mix(wear(uv*.84),wear(uv*.24),smoothstep(.36,1.13,footprint));
      float dust=mix(wear(uv*2.9),.5,smoothstep(.092,.43,footprint));
      float bedding=wear(face*.072+vec2(4.8,6.7));
      float cleft=wear(face*vec2(.35,.10));
      // A second scale of the same stone used underfoot. Mip filtering
      // follows the actual projected slope, including near-edge-on faces.
      vec2 shelves=uv*.0031+face*vec2(.0016,.0053)+vec2(broad,cleft)*.029;
      float flakes=texture2D(uRockTile,shelves).g-.163;
      float mineral=texture2D(uRockTile,uv*.096+face*.061).g-.163;
      float fracture=clamp(flakes*3.68+mineral*2.2,-.54,.64);
      vec3 rock=mix(vec3(.057,.069,.077),vec3(.31,.283,.248),.48*broad+.52*cleft);
      rock=rockBeds(rock,p,1.-cliffTone.b,broad,.41*bedding+.45*chip+.14*cleft,footprint);
      rock*=max(.29,.49+.54*chip+.44*dust+.89*fracture);
      float weathered=flakeRelief(uRockTile,p,broad,chip,footprint)*smoothstep(42.,121.,distance(p,cameraPosition));
      rock=weatheredFace(rock,weathered,broad,chip);
      float lipHeight=rockShoulder(rock,p,normalize(cliffNorm),cliffTone.b,broad,chip,weathered,footprint);
      float closeStone=(1.-smoothstep(50.,260.,distance(cameraPosition,p)))*(1.-smoothstep(.033,.15,footprint));
      if(closeStone>.001){
        vec2 grain=uv+vec2(.44,-.22)*face;
        float fleck=wear(grain*7.6)*.61+wear(grain*23.5)*.39;
        rock*=1.+closeStone*(fleck-.5)*.88;
        rock=mix(rock,vec3(.34,.34,.26)*(.61+.72*fleck),
          .48*closeStone*smoothstep(.66,.86,chip*.44+dust*.27+broad*.29));
      }
      vec3 turf=mix(vec3(.075,.084,.046),vec3(.34,.264,.131),.54*broad+.46*chip);
      float steep=1.-smoothstep(.49,.92,normalize(cliffNorm).y);
      float bare=clamp(.63*cliffTone.r+.59*steep+.53*(broad-.5)+.34*(chip-.5)+.31*fracture,0.,1.);
      diffuseColor.rgb=mix(turf*(1.+.74*fracture),rock,bare)*cliffTone.g*(.73+.27*cliffTone.b);
      totalEmissiveRadiance+=diffuseColor.rgb*.10;
    `).replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal=fracturedNormal(normal,vViewPosition,.59*chip+fracture+weathered+1.76*lipHeight,
        .18*bare*smoothstep(.035,.47,footprint)*(1.-smoothstep(2.,7.,footprint)));
    `);
  };
  return stone;
}

// The top of each strip is a height field in its own rotated frame. Project
// into a column, binary-search its rows and interpolate the actual diagonal.
// This avoids building a second triangle array for walking and flight.
export function ridgeContact({positions:p,columns,rows,start,span,ox,oz,cs,sn}){
  const stride=(rows+1)*3;
  const depth=i=>(p[i]-ox)*sn-(p[i+2]-oz)*cs;
  return (x,z,ground)=>{
    const u=((x-ox)*cs+(z-oz)*sn-start)*columns/span;
    if(u<0||u>columns)return ground;
    const col=Math.min(columns-1,Math.floor(u)),t=u-col,d=(x-ox)*sn-(z-oz)*cs;
    const first=col*stride;
    let lo=0,hi=rows;
    while(hi-lo>1){
      const mid=(hi+lo)>>1,i=first+mid*3;
      if(d<mix(depth(i),depth(i+stride),t))hi=mid;
      else lo=mid;
    }
    const a=first+3*lo,b=a+stride,c=a+3,e=b+3;
    const da=depth(a),db=depth(b),dc=depth(c),de=depth(e);
    const bottom=mix(da,db,t),top=mix(dc,de,t);
    if(d<bottom||d>top)return ground;
    const y=d<=mix(dc,db,t)
      ? mix(p[a+1],p[b+1],t)+(d-bottom)*(p[c+1]-p[a+1])/(dc-da)
      : mix(p[c+1],p[e+1],t)+(d-top)*(p[e+1]-p[b+1])/(de-db);
    return Math.max(ground,y);
  };
}

// Trace outwards from the game's two-sided summits and from the shoulders
// of steep valley walls. Seek a local break of slope on each cross section.
export function regionalGuides({meta,heights,summits,blocked,hash}){
  const {nx,ny,cell,originX=(nx-1)/2}=meta,half=(ny-1)/2;
  function elevation(x,z){
    const u=x/cell+originX,v=half-z/cell;
    if(u<0||u>=nx-1||v<0||v>=ny-1)return -Infinity;
    const i=Math.floor(u),j=Math.floor(v),a=j*nx+i;
    return mix(mix(heights[a],heights[a+1],u-i),mix(heights[a+nx],heights[a+nx+1],u-i),v-j);
  }
  const candidates=[...summits];
  for(let j=7;j<ny-7;j+=3)for(let i=7;i<nx-7;i+=3){
    const k=j*nx+i,h=heights[k];
    if(h<3450)continue;
    const x=(i-originX)*cell,z=(half-j)*cell;
    const a=heights[k-1]-heights[k+1],b=heights[k+nx]-heights[k-nx],n=Math.hypot(a,b);
    if(n<cell*.83)continue;
    const dx=a/n,dz=b/n;
    const drop=h-elevation(x+dx*140,z+dz*140);
    const back=elevation(x-dx*140,z-dz*140)-h;
    if(drop<69 || back>41 || drop-back<56)continue;
    candidates.push({x,z,dx,dz,prominence:(drop-back)*.58,seed:hash(i+849,j+203),wall:true});
  }
  // A study guide takes precedence over a generated ridge at the same spot.
  const taken=[];
  for(const site of Object.values(studyRidges))for(const line of site.guides)
    for(const [u,d] of line)taken.push(point(site,u,d));
  const guides=[];
  for(const {x,z,dx,dz,prominence,seed,wall} of candidates){
    if(blocked(x,z)||taken.some(([a,b])=>(a-x)**2+(b-z)**2<(wall?305:215)**2))continue;
    const strength=.50+.50*smooth((prominence-23)/96);
    const step=39+13*seed;
    const line=[];
    for(let i=-4;i<=4;i++){
      const u=i*step;
      let best=-Infinity,d=0,relief=0;
      for(let q=-60;q<=60;q+=20){
        const a=x+dz*u-dx*q,b=z-dx*u-dz*q;
        const h=elevation(a,b);
        const drop=h-elevation(a+dx*110,b+dz*110);
        const shoulder=drop+h-elevation(a-dx*110,b-dz*110);
        if(!Number.isFinite(shoulder))continue;
        const score=.45*drop+.55*shoulder-.36*Math.abs(q);
        if(score>best){best=score;d=q;relief=drop}
      }
      const weight=smooth((4-Math.abs(i))/2.3)*strength*(.32+.68*smooth((relief-8)/68));
      line.push([u,d*.48-17,weight]);
    }
    if(line[4][2]<.23)continue;
    taken.push([x,z]);
    guides.push({origin:[x,z,Math.atan2(-dx,dz)*180/Math.PI],seed:Math.floor(seed*100000),guides:[line],regional:true});
  }
  return guides;
}

// Cache a 10 m clearance grid only around active ridges. The blocked test
// includes a margin around trails. Fade to zero before protected terrain.
function clearanceGrid({meta,blocked}){
  const {nx,ny,cell,originX=(nx-1)/2}=meta;
  const w=(nx-1)*4+1,h=(ny-1)*4+1,s=cell/4;
  const left=originX*cell,top=(ny-1)*cell/2;
  const cells=new Uint8Array(w*h);
  function at(i,j){
    const k=j*w+i;
    if(!cells[k])cells[k]=blocked(i*s-left,top-j*s)?1:2;
    return cells[k]-1;
  }
  return (x,z)=>{
    const a=(x+left)/s,b=(top-z)/s,i=Math.floor(a),j=Math.floor(b);
    if(i<3||j<3||i>=w-3||j>=h-3)return 0;
    let d=3;
    for(let r=-2;r<=3;r++)for(let c=-2;c<=3;c++){
      if(!at(i+c,j+r)){
        const dist=Math.max(Math.abs(i+c-a),Math.abs(j+r-b));
        if(dist<=1.5)return 0;
        d=Math.min(d,dist);
      }
    }
    return smooth((d-1.5)/1.5);
  };
}

// Keep the same silhouette columns in the distance but use fewer rows
// below them. The original vertex buffer remains the contact surface.
export function distantFaces(geometry,{columns,rows}){
  const sections=rows===24 ? [0,3,6,9,12,15,16,19,22,24]
    : [0,4,8,13,17,21,25,29,33,35,38,43,48,51];
  // Collapse surplus rows onto the preceding retained row. At full
  // collapse every non-degenerate triangle has exactly the coarse mesh's
  // three endpoints. A draw range switch can no longer kick the skyline.
  // Only rendering changes. Ridge contact still samples the original mesh.
  const {position,weathering,normal}=geometry.attributes;
  const target=new T.BufferAttribute(new Float32Array(position.array.length),3);
  const shade=new T.BufferAttribute(new Uint8Array(position.array.length),3,true);
  const axis=new T.BufferAttribute(new Int8Array(position.array.length),3,true);
  for(let i=0;i<=columns;i++){
    for(let j=0,s=0;j<=rows;j++){
      if(j===sections[s+1])s++;
      const start=i*(rows+1),a=start+j,b=start+sections[s];
      target.copyAt(a,position,b);
      shade.setXYZ(a,weathering.getX(b)/1.25,weathering.getY(b)/1.25,weathering.getZ(b)/1.25);
      axis.setXYZ(a,normal.getX(b),normal.getY(b),normal.getZ(b));
    }
  }
  geometry.setAttribute('ridgeTarget',target);
  geometry.setAttribute('ridgeTone',shade);
  geometry.setAttribute('ridgeNormal',axis);
  const faces=new Uint16Array(columns*(sections.length-1)*6);
  let k=0;
  for(let i=0;i<columns;i++)for(let j=1;j<sections.length;j++){
    const a=i*(rows+1)+sections[j-1],b=a+rows+1,c=i*(rows+1)+sections[j],d=c+rows+1;
    faces[k++]=a;faces[k++]=b;faces[k++]=c;
    faces[k++]=c;faces[k++]=b;faces[k++]=d;
  }
  return faces;
}

export async function fracturedRidges(options){
  const {ground,surface,group,lightRocks,fixedTiles,yieldFrame}=options;
  const clearance=clearanceGrid(options);
  const sites=[...Object.values(studyRidges),...regionalGuides(options)];
  const material=lightRocks(cliffMaterial(options.stone));
  let bands=0,triangles=0,maxRise=0;
  for(let i=0;i<sites.length;i++){
    const site=sites[i];
    for(const patch of ridgePatches(site,ground,clearance)){
      const {positions,tones,indices}=patch;
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.BufferAttribute(positions,3));
      geometry.setAttribute('weathering',new T.BufferAttribute(tones,3));
      geometry.setIndex(new T.BufferAttribute(indices,1));
      geometry.computeVertexNormals();
      const far=distantFaces(geometry,patch);
      const combined=new Uint16Array(indices.length+far.length);
      combined.set(indices);combined.set(far,indices.length);
      geometry.setIndex(new T.BufferAttribute(combined,1));
      geometry.setDrawRange(0,indices.length);
      geometry.computeBoundingBox();
      const mesh=freezeStatic(new T.Mesh(geometry,material));
      mesh.name='Fractured ridge · '+(site.name??i);
      mesh.receiveShadow=true;
      group.add(mesh);
      fixedTiles.push({mesh,box:geometry.boundingBox,nearCount:indices.length});
      surface.addPatch(geometry.boundingBox,ridgeContact(patch));
      bands++;
      triangles+=indices.length/3;
      maxRise=Math.max(maxRise,patch.maxRise);
    }
    if(i%48===0)await yieldFrame();
  }
  return {bands,triangles,maxRise};
}
