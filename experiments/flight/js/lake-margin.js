import { shadeShingle } from './hydrology/surface.js';
import * as T from '../vendor/three.module.js';
import { FLOW } from './weather-field.js';
import { rootRank } from './vegetation/quality.js';
import { shoreRingSegments } from './shore-habitat.js';

// The 5 m atlas handles distant shelves. On foot, sample the mapped rings
// (including islands) on a finer, world-locked grid shared by land and lake.
const size = 384, span = 144, step = span / size, band = 5;
const tile = 96, key = (i,j) => i + 65536*j;
const maxJoins = 6;

function indexShores(meta, levels, wetland, edges) {
  const tiles = new Map();
  function add(x,z,ux,uz,length,level,peat=false) {
    const k=key(Math.floor(x/tile),Math.floor(z/tile));
    if (!tiles.has(k)) tiles.set(k,[]);
    tiles.get(k).push({x,z,ux,uz,length,level,peat});
  }
  function segment(x,z,ux,uz,length,id) {
    for (let d=0; d<length; d+=12) add(x+d*ux,z+d*uz,ux,uz,Math.min(12,length-d),levels[id]);
  }
  if (edges) {
    const {cell,nx,ny,originX=(nx-1)/2}=meta;
    for(let i=0;i<edges.length;i+=5) {
      const x=(edges[i]-originX)*cell, z=((ny-1)/2-edges[i+1])*cell;
      const dx=(edges[i+2]-edges[i])*cell, dz=(edges[i+1]-edges[i+3])*cell;
      const length=Math.hypot(dx,dz);
      if(length>.001)segment(x,z,dx/length,dz/length,length,edges[i+4]);
    }
  } else for (const [id,lake] of meta.lakes.entries()) {
    for (const ring of [lake.outline,...(lake.islands ?? [])]) {
      const {segments} = shoreRingSegments(ring,meta);
      for (const {x,z,ux,uz,start,end} of segments) segment(x,z,ux,uz,end-start,id);
    }
  }
  // A floating peat mat can make its own shore inside the mapped lake.
  // Intersect its actual triangles with the lake plane once, including
  // small channels and the turns at each cushion tip.
  for (const {mat,level} of wetland?.patches ?? []) {
    const {index,attributes:{position:p}}=mat.geometry;
    for (let i=0;i<index.count;i+=3) {
      let x,z;
      for (let j=0;j<3;j++) {
        const a=index.getX(i+j), b=index.getX(i+(j+1)%3);
        const ya=p.getY(a), yb=p.getY(b);
        if ((ya>level)===(yb>level)) continue;
        const t=(level-ya)/(yb-ya);
        const px=p.getX(a)+t*(p.getX(b)-p.getX(a)), pz=p.getZ(a)+t*(p.getZ(b)-p.getZ(a));
        if (x===undefined) { x=px; z=pz; continue; }
        const length=Math.hypot(px-x,pz-z);
        if (length>.001) add(x,z,(px-x)/length,(pz-z)/length,length,level,true);
      }
    }
  }
  return tiles;
}

export function makeLakeMargin(meta, levels, streams, {ground, water, trail, rocks, hash, noise, stone, grain, wetland, shoreEdges, planting}) {
  const tiles = indexShores(meta,levels,wetland,shoreEdges);
  const pixels = new Uint8Array(4*size*size);
  const map = new T.DataTexture(pixels,size,size);
  map.minFilter = map.magFilter = T.LinearFilter;
  const center = new T.Vector3(0,0,0);
  // R follows the roots used by direct and reflected light. G follows
  // short chop into their lee. One field serves both layers, including
  // sparse young shoots. Each texel centre stays on the same 25 cm grid.
  const roots=new Uint8Array(2*256*256), shade=new T.DataTexture(roots,256,256,T.RGFormat);
  shade.minFilter=shade.magFilter=T.LinearFilter;
  const focus=new T.Vector3();
  let reedVersion,youngVersion,reedCount,youngCount,lastShare,lastY;
  function stampStand(mesh,young,share,y) {
    if(!mesh?.count)return;
    const m=mesh.instanceMatrix.array;
    for(let i=0;i<mesh.count*16;i+=16){
      const height=m[i+5],x=m[i+12],z=m[i+14];
      if(height<.056 || Math.abs(m[i+13]-y)>30 || (share<1 && rootRank(x,z)>=share))continue;
      const cx=(x-focus.x)*4+127.5,cz=(z-focus.y)*4+127.5;
      if(cx<0 || cx>255 || cz<0 || cz>255)continue;
      // A cut stand lets the chop through. Overlapping stems intercept
      // what remains of the wave, without a hard seam at the next root.
      const radius=(young?.64:1.07)+1.12*height;
      const reach=radius+7.2*height;
      const gain=Math.min(1,height*(young?.90:1.16));
      const shadeStrength=Math.min(1,height*(young?.72:1));
      const minX=Math.max(0,Math.ceil(cx-radius+Math.min(0,FLOW.x*reach)));
      const minZ=Math.max(0,Math.ceil(cz-radius+Math.min(0,FLOW.z*reach)));
      const maxX=Math.min(255,cx+radius+Math.max(0,FLOW.x*reach));
      const maxZ=Math.min(255,cz+radius+Math.max(0,FLOW.z*reach));
      for(let b=minZ;b<=maxZ;b++)for(let a=minX;a<=maxX;a++){
        const dx=a-cx,dz=b-cz,k=2*(b*256+a);
        const weight=1-(dx*dx+dz*dz)/(radius*radius);
        if(weight>0)roots[k]=Math.max(roots[k],Math.round(255*weight*shadeStrength));
        const along=dx*FLOW.x+dz*FLOW.z,across=dz*FLOW.x-dx*FLOW.z;
        if(along<=-radius || along>=reach)continue;
        const t=along/(along>0?reach:radius);
        const width=radius+.14*Math.max(0,along);
        const taper=1-across*across/(width*width);
        if(taper<=0)continue;
        const intercept=.63*gain*(1-t*t)*taper*taper;
        roots[k+1]+=Math.round((255-roots[k+1])*intercept);
      }
      focus.z=1;
    }
  }
  function reeds(eye,mesh,young,share=1) {
    if((!mesh?.count && !young?.count) || !center.z || share<=0){
      focus.z=0;lastShare=0;return;
    }
    const x=Math.round(eye.x/6)*6,z=Math.round(eye.z/6)*6,y=Math.round(eye.y/3)*3;
    const a=mesh?.instanceMatrix?.version,b=young?.instanceMatrix?.version;
    if(reedVersion===a && youngVersion===b && mesh?.count===reedCount && young?.count===youngCount &&
      share===lastShare && x===focus.x && z===focus.y && y===lastY)return;
    reedVersion=a;youngVersion=b;reedCount=mesh?.count;youngCount=young?.count;
    lastShare=share;lastY=y;
    focus.set(x,z,0);
    roots.fill(0);
    stampStand(mesh,false,share,y);
    stampStand(young,true,share,y);
    if(focus.z)shade.needsUpdate=true;
  }
  const origins = Array.from({length:maxJoins},()=>new T.Vector4());
  const flows = Array.from({length:maxJoins},()=>new T.Vector4());
  const clocks = Array.from({length:maxJoins},()=>new T.Vector4());
  const uniforms = {
    uReedShade:{value:shade}, uReedWindow:{value:focus},
    uLakeEdge: {value:map}, uLakeWindow: {value:center},
    uLakeStone: {value:stone}, uJoinGrain: {value:grain ?? stone}, uJoinCount: {value:0},
    uJoinOrigin: {value:origins}, uJoinFlow: {value:flows}, uJoinClock:{value:clocks},
  };
  let nearby = [];
  function selectJoins(x,z) {
    // Several prepared lines may share the same downstream course.
    nearby = [];
    const candidates = (streams?.lakeJoins ?? []).filter(p => p.width>.04 &&
      Math.abs(p.x-x)<480 && Math.abs(p.z-z)<480);
    const distance = p => (p.x-x)**2+(p.z-z)**2;
    candidates.sort((a,b)=>distance(a)-distance(b));
    for (const p of candidates) {
      if (nearby.some(q => (q.x-p.x)**2+(q.z-p.z)**2 < 1)) continue;
      origins[nearby.length].set(p.x,p.level,p.z,Math.min(6,Math.max(.5,p.width*.63)));
      nearby.push(p);
      if (nearby.length === maxJoins) break;
    }
    uniforms.uJoinCount.value = nearby.length;
  }

  function stamp({x,z,ux,uz,length,level}) {
    const a=(x-center.x+span/2)/step-.5, b=(z-center.y+span/2)/step-.5;
    const dx=ux*length/step, dz=uz*length/step;
    const x0=Math.max(0,Math.ceil(a+Math.min(0,dx)-band/step));
    const z0=Math.max(0,Math.ceil(b+Math.min(0,dz)-band/step));
    const x1=Math.min(size-1,Math.floor(a+Math.max(0,dx)+band/step));
    const z1=Math.min(size-1,Math.floor(b+Math.max(0,dz)+band/step));
    // Terrain elevations relative to the player datum, in 1/32 m units.
    const h=Math.round((level+256)*32);
    for(let j=z0;j<=z1;j++) for(let i=x0;i<=x1;i++) {
      const u=(i-a)*step, v=(j-b)*step;
      const t=Math.max(0,Math.min(length,u*ux+v*uz));
      const d2=(u-t*ux)**2+(v-t*uz)**2;
      if (d2>=band*band) continue;
      const k=4*(j*size+i), weight=Math.round(255*(1-Math.sqrt(d2)/band));
      if (weight<=pixels[k]) continue;
      pixels[k]=weight;
      pixels[k+1]=h>>8;
      pixels[k+2]=h&255;
    }
  }

  // Low, decorative shingle. Keep the trail, live channels, floating peat
  // mats and the walkable boulder meshes clear. Weathered groups straddle
  // the waterline, with only the crowns of submerged stones showing.
  const gravel = new T.InstancedMesh(new T.IcosahedronGeometry(1,1),
    new T.MeshLambertMaterial({emissive:0x151510}),2400);
  gravel.name='Lake shore shingle';
  gravel.receiveShadow=true;
  gravel.instanceMatrix.setUsage(T.DynamicDrawUsage);
  gravel.count=0;
  gravel.frustumCulled=false;
  gravel.material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 root=instanceMatrix[3].xyz;
      vec3 seed=fract(root.zxy*vec3(.71,2.93,1.47));
      transformed*=.89+.21*sin(dot(position,seed*6.)+seed.y*9.);
      transformed.y=min(transformed.y,.42+seed.x*.46)+.37*position.x*(seed.y-.5);
      transformed*=1.-smoothstep(22.,36.,distance(cameraPosition,root));
      vShingle=(instanceMatrix*vec4(transformed,1.)).xyz;
      vCap=transformed.y;
    `);
    shadeShingle(shader,uniforms.uLakeStone,uniforms.uJoinGrain);
  };
  // Leave a gap for each rooted clump before placing decorative gravel.
  // Keep the reserve independent of the camera's detail level or a recent
  // cut. The stones must still be in the same place when a blade regrows.
  const stems=new Map();
  function reserve(site){
    const slot=key(Math.floor(site.x),Math.floor(site.z));
    if(!stems.has(slot))stems.set(slot,[]);
    stems.get(slot).push(site);
  }
  function underStem(x,z,y,r,h,w,turn){
    if(!stems.size)return false;
    const reach=1.1*Math.max(r,w)+.16;
    const c=Math.cos(turn),s=Math.sin(turn);
    for(let i=Math.floor(x-reach);i<=x+reach;i++)for(let j=Math.floor(z-reach);j<=z+reach;j++){
      const row=stems.get(key(i,j));
      if(!row)continue;
      for(const p of row){
        const level=p.y+(p.young?.028:.075);
        if(y+1.09*h<level-.009 || y-h>level+.24)continue;
        const dx=x-p.x,dz=z-p.z,gap=p.young?.047:.16;
        const along=(dx*c-dz*s)/(1.1*r+gap),cross=(dx*s+dz*c)/(1.1*w+gap);
        if(along*along+cross*cross<1)return true;
      }
    }
    return false;
  }
  const pose=new T.Object3D(), color=new T.Color();
  function stoneAt(x,z,y,r,h,width,turn,tone,blue) {
    if(underStem(x,z,y,r,h,width,turn))return;
    color.setRGB(tone*1.04,tone,tone*blue);
    pose.position.set(x,y,z);
    pose.rotation.y=turn;
    pose.scale.set(r,h,width);
    pose.updateMatrix();
    gravel.setMatrixAt(gravel.count,pose.matrix);
    gravel.setColorAt(gravel.count++,color);
    const i=Math.floor((x-center.x+span/2)/step), l=Math.floor((z-center.y+span/2)/step);
    if(i<0 || i>=size || l<0 || l>=size)return;
    const offset=4*(l*size+i)+3;
    pixels[offset]=Math.max(pixels[offset],Math.round(185*Math.min(1,r/.24)));
  }
  // Low shingle fans straddle the corners of real inlets. Keep the
  // centre open, with the longest axes aligned with the entering current.
  function fan(site) {
    if(!site.left || !site.right)return;
    const {x,z,level,dx,dz}=site;
    for(const side of [-1,1]){
      const extent=side<0 ? site.left : site.right;
      const random=(n,k)=>hash(Math.floor(x*7)+n*97+side,Math.floor(z*7)+k*43);
      const scale=Math.min(1,extent);
      for(let n=0;n<43 && gravel.count<gravel.instanceMatrix.count;n++){
        // A few larger stones hold back pockets of smaller shingle at
        // the corner. Give fine gravel a tighter line across the wet lip.
        const fine=n>=24;
        const r=(fine ? .032+random(n,1)**2*.139 : .057+random(n,1)**3*.37)*scale;
        const along=(random(n,2)-.51)*(fine ? .93 : 2.3);
        const width=side*(extent*(.94+.41*random(n,3))+.94*r+random(n,4)**3*.71);
        const px=x+dx*along+dz*width,pz=z+dz*along-dx*width;
        const y=ground(px,pz),under=water(px,pz);
        if(Math.abs(y-level)>.43 || wetland?.onWaterline(px,pz) || trail(px,pz) || rocks.heightAt(px,pz,y)>y+.042)continue;
        const h=r*(.23+.21*random(n,5));
        stoneAt(px,pz,y-h*(under ? .54 : .13),r,h,r*(.47+.36*random(n,6)),
          Math.atan2(-dz,dx)+random(n,7)*1.4-.7,(.086+.19*random(n,8))*(under ? .64 : .87),.82+.24*random(n,9));
      }
    }
  }
  function scatter({x,z,ux,uz,length,level}) {
    const seed=Math.round(x*31), row=Math.round(z*31);
    for (let n=0; n<length*2; n++) {
      const roll=k=>hash(seed+73*n,row+37*k);
      const along=(n+roll(0))*.5;
      if(along>=length)continue;
      const a=x+ux*along, b=z+uz*along;
      const patch=noise(a*.27,b*.27)*.71+noise(a*1.41,b*1.41)*.29;
      if(patch<.39 || roll(1)>.25+patch)continue;
      for(let j=0;j<1+5*roll(2);j++){
        if(gravel.count===gravel.instanceMatrix.count)return;
        const k=j*12, cross=(roll(k+3)-.5)*(.45+2.3*roll(k+4)), drift=(roll(k+5)-.5)*1.07;
        const px=a+ux*drift-uz*cross,pz=b+uz*drift+ux*cross;
        const y=ground(px,pz), rise=y-level;
        if(rise<-.06 || rise>.84 || wetland?.onWaterline(px,pz) || trail(px,pz) || streams?.contains(px,pz) ||
           rocks.heightAt(px,pz,y)>y+.043)continue;
        const under=water(px,pz);
        const r=.036+roll(k+6)**3*(.13+.38*patch);
        const h=r*(.29+.38*roll(k+7));
        const base=y-h*(under ? .46 : .17);
        const shade=(.13+.24*roll(k+8))*(under ? .50 : rise<.12 ? .70 : 1);
        stoneAt(px,pz,base,r,h,r*(.46+.49*roll(k+11)),Math.atan2(-uz,ux)+1.9*(roll(k+10)-.5),shade,.78+.29*roll(k+9));
      }
    }
  }
  let lastX, lastZ, low;
  function update(eye) {
    const x=Math.round(eye.x/18)*18, z=Math.round(eye.z/18)*18;
    const close=eye.y-ground(eye.x,eye.z)<90;
    if (lastX!==x || lastZ!==z || close!==low) {
      lastX=x; lastZ=z; low=close;
      selectJoins(x,z);
      center.set(x,z,0);
      gravel.count=0;
      stems.clear();
      if (close) {
        // A source segment can start 60 m away on either axis and
        // project another twelve metres before the next segment.
        if(planting)for(const patch of planting.patchesNear(x,z,106)){
          for(const site of planting.reeds(patch))reserve(site);
          for(const site of planting.fringe(patch))reserve(site);
        }
        const ix=Math.floor(x/tile), iz=Math.floor(z/tile);
        for(let i=ix-1;i<=ix+1;i++) for(let j=iz-1;j<=iz+1;j++) {
          for(const s of tiles.get(key(i,j)) ?? []) {
            if(Math.abs(s.x-x)>89 || Math.abs(s.z-z)>89)continue;
            if(!center.z) { pixels.fill(0); center.z=1; }
            stamp(s);
            if(!s.peat && Math.abs(s.x-x)<60 && Math.abs(s.z-z)<60)scatter(s);
          }
        }
        if(center.z){
          for(const p of nearby)if(Math.abs(p.x-x)<54 && Math.abs(p.z-z)<54)fan(p);
          map.needsUpdate=true;
        }
        if(gravel.count){
          gravel.instanceMatrix.needsUpdate=true;
          gravel.instanceColor.needsUpdate=true;
        }
      }
      gravel.visible=gravel.count>0;
    }
    for(let i=0;i<nearby.length;i++){
      const {dx,dz,index,inflow}=nearby[i];
      const {center}=nearby[i], data=streams.mesh?.geometry.attributes;
      const type=data?.response?.getX(center) ?? streams.climate.types[index];
      const stage=streams.climate.levels[4*type];
      const grade=data?.river?.getZ(center) ?? 0;
      const speed=data?.hydraulic ? 4.5*data.hydraulic.getY(center) : 1;
      const running=data?.flowing?.getX(center)??1;
      flows[i].set(dx,dz,inflow?1:-1,stage);
      clocks[i].set((streams.climate.clocks?.[type]??0)*Math.min(1.61,.48+.44*speed)*running,
        Math.min(1,grade*2.6)*running,nearby[i].left??0,nearby[i].right??0);
    }
  }
  return {uniforms,gravel,update,reeds,dispose(){map.dispose();shade.dispose();}};
}

// x = metres from the ring, y = height above this lake, z = contact shade,
// w = weight. Fade before the local texture boundary, also on steep slopes.
export const lakeSampleGLSL = `
  uniform sampler2D uLakeEdge;
  uniform vec3 uLakeWindow;
  vec4 lakeEdge(vec3 p) {
    vec2 delta=p.xz-uLakeWindow.xy;
    float fade=uLakeWindow.z*(1.-smoothstep(37.,59.,distance(cameraPosition,p)));
    if(fade<=0. || max(abs(delta.x),abs(delta.y))>70.)return vec4(5.,0.,0.,0.);
    vec4 data=texture2D(uLakeEdge,delta/${span.toFixed(1)}+.5);
    float y=dot(data.gb,vec2(256.,1.))*(255./32.)-256.;
    return vec4((1.-data.r)*${band.toFixed(1)},p.y-y,data.a,
      fade*smoothstep(.14,.48,data.r)*(1.-smoothstep(.52,1.58,abs(p.y-y))));
  }

`;

export const lakeEdgeGLSL = lakeSampleGLSL + `
  vec3 lakeSediment(vec2 p,sampler2D stone,float distanceOut) {
    float mottle=n2(p*.59);
    float grain=n2(p*6.7+mottle);
    vec3 rock=texture2D(stone,p*.66).rgb;
    vec3 peat=vec3(.067,.054,.038)*(.62+.42*mottle+.59*grain);
    vec3 gravel=mix(vec3(.19,.174,.146),rock,.61)*(.59+.91*grain);
    float scatter=smoothstep(.27,.74,mottle*.66+grain*.34);
    float fleck=n2(p*25.)*(1.-smoothstep(7.,22.,distanceOut));
    return mix(peat,gravel,scatter)*(.84+.43*fleck);
  }

  // On the last few decimetres, use the same wet grains on the exposed
  // bank and through the shallows. Restore their common colour after
  // lighting, retaining the shade and the white of arriving ripples.
  vec3 wetShingle(vec3 color,vec3 point,vec4 edge,vec3 sky,sampler2D stone) {
    if(edge.w<=.02 || edge.x>.79 || edge.y>.19)return color;
    vec2 p=point.xz;
    float patchiness=n2(p*3.36);
    float vein=n2(p*12.3+.55*patchiness);
    float reach=.46+.27*patchiness;
    float toe=edge.x+2.6*max(0.,edge.y)+.15*(vein-.54);
    float weight=(1.-smoothstep(.15,reach,toe))*edge.w;
    vec3 mineral=texture2D(stone,p*.66).rgb;
    float fleck=n2(p*46.2+.36*vein);
    vec3 wash=mix(vec3(.193,.172,.109),sqrt(mineral),.29+.26*vein);
    wash*=sqrt(sky)*(.41+.58*vein+.56*fleck)*(.78+.37*patchiness);
    wash*=1.-.48*edge.z;
    float pearl=smoothstep(.32,.72,max(color.g,color.b));
    return mix(color,wash,weight*(.82-.63*pearl));
  }
`;

// Both sheets mix in display space before fog. The vector points into the
// lake, while flow.z selects a spreading inlet or a gathering outlet.
export const lakeJoinGLSL = `
  uniform sampler2D uJoinGrain;
  uniform int uJoinCount;
  uniform vec4 uJoinOrigin[${maxJoins}],uJoinFlow[${maxJoins}];
  uniform vec4 uJoinClock[${maxJoins}];
  vec3 mixLakeFlow(vec3 color,vec3 p,vec3 sky) {
    float distanceOut=distance(p,cameraPosition);
    if(distanceOut>410.)return color;
    for(int i=0;i<${maxJoins};i++){
      if(i>=uJoinCount)break;
      vec4 site=uJoinOrigin[i];
      vec3 delta=p-site.xyz;
      if(dot(delta,delta)>900. || abs(delta.y)>2.4)continue;
      vec4 flow=uJoinFlow[i];
      float along=dot(delta.xz,flow.xy);
      float crossFlow=dot(delta.xz,vec2(flow.y,-flow.x));
      float spread=max(0.,along);
      float grade=uJoinClock[i].y;
      // Asymmetric banks at an oblique mouth. Match each stream edge
      // before the plume starts to spread through the lake.
      float span=mix(uJoinClock[i].z,uJoinClock[i].w,step(0.,crossFlow));
      float throat=mix(max(.24,span),site.w,smoothstep(.05,1.8,abs(along)));
      float radius=throat*(1.+.14*flow.w)+spread*(flow.z>0.?.34:.18);
      float reach=4.+site.w*3.3+flow.w*5.;
      float envelope=(1.-smoothstep(1.1,reach,spread))*smoothstep(-4.6,-.66,along)
        *(1.-smoothstep(.46,2.19,abs(delta.y)))*(1.-smoothstep(225.,410.,distanceOut));
      if(envelope<=0. || abs(crossFlow)>radius*1.6)continue;
      float t=uJoinClock[i].x*flow.z;
      // A widening, sheared current carries suspended sediment and
      // broken flecks of foam out of the channel. Noise repeats in the
      // moving frame so the reach stays still under reduced motion.
      vec2 uv=vec2(crossFlow,along-t);
      vec3 eddy=texture2D(uJoinGrain,uv*vec2(1.72,.84)/256.).rgb-.5;
      float side=crossFlow/radius+eddy.y*.42*smoothstep(.1,2.5,spread);
      float plume=(1.-smoothstep(.71,1.22,abs(side)))*envelope;
      float detail=1.-smoothstep(18.,90.,distanceOut);
      vec2 bend=uv+eddy.xz*.31;
      vec3 ripples=texture2D(uJoinGrain,bend*vec2(8.,3.7)/256.).rgb;
      float fleck=texture2D(uJoinGrain,(bend+eddy.zy*.15)*vec2(27.,18.)/256.).a;
      float foam=smoothstep(.62,.87,ripples.r*.47+fleck*.32+.21*(eddy.z+.5));
      float crest=1.-smoothstep(.12,reach*.86,spread);
      vec3 light=sqrt(sky);
      vec3 pool=vec3(.125,.278,.29)*light;
      float reflection=pow(1.-abs(normalize(cameraPosition-p).y),3.);
      pool=mix(pool,light,.06+.33*reflection+(.13*ripples.g+.11*eddy.z)*detail);
      // Broken aeration in the throat and a trailing train of bubbles.
      // Outlets converge quietly. Feeders fan out over the open water.
      float roll=1.-smoothstep(.12,1.37+1.25*grade,abs(along-.23-.35*eddy.g));
      float tendon=smoothstep(.34,.87,.37*ripples.y+.34*fleck+.29*(eddy.x+.5));
      float surge=flow.z>0. ? grade*roll*(.07+.83*tendon+.25*foam) : 0.;
      if(surge>0. && detail>0.){
        // A broken standing roller hides the change of slope where a
        // steep feeder hits flat water. Its foam keeps moving offshore.
        float heel=abs(along-.135-.55*eddy.x-.29*(ripples.b-.5));
        float hit=(1.-smoothstep(.045,.26+.41*fleck,heel))*detail;
        float crumbs=texture2D(uJoinGrain,(uv+.07*eddy.xz)*vec2(43.,31.)/256.).g;
        surge+=hit*grade*smoothstep(.36,.84,.61*crumbs+.39*fleck)*.59;
      }
      pool+=light*detail*crest*(.19*(fleck-.5)+foam*(flow.z>0.?.65:.24)*(.74+.48*flow.w));
      pool=mix(pool,light*vec3(.84,.94,.95),clamp(surge,.0,.93));
      color=mix(color,pool,plume);
    }
    return color;
  }
`;
