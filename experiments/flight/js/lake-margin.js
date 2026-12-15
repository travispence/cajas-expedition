import * as T from '../vendor/three.module.js';
import { shoreRingSegments } from './shore-habitat.js';

// The 5 m atlas handles distant shelves. On foot, sample the mapped rings
// (including islands) on a finer, world-locked grid shared by land and lake.
const size = 384, span = 144, step = span / size, band = 5;
const tile = 96, key = (i,j) => i + 65536*j;
const maxJoins = 6;

function indexShores(meta, levels, wetland) {
  const tiles = new Map();
  function add(x,z,ux,uz,length,level,peat=false) {
    const k=key(Math.floor(x/tile),Math.floor(z/tile));
    if (!tiles.has(k)) tiles.set(k,[]);
    tiles.get(k).push({x,z,ux,uz,length,level,peat});
  }
  for (const [id,lake] of meta.lakes.entries()) {
    for (const ring of [lake.outline,...(lake.islands ?? [])]) {
      const {segments} = shoreRingSegments(ring,meta);
      for (const {x,z,ux,uz,start,end} of segments) {
        // Short runs bound the raster work even on a long straight edge.
        for (let d=0; d<end-start; d+=12) {
          const a=x+d*ux, b=z+d*uz;
          add(a,b,ux,uz,Math.min(12,end-start-d),levels[id]);
        }
      }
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

export function makeLakeMargin(meta, levels, streams, {ground, water, trail, rocks, hash, noise, stone, grain, wetland}) {
  const tiles = indexShores(meta,levels,wetland);
  const pixels = new Uint8Array(4*size*size);
  const map = new T.DataTexture(pixels,size,size);
  map.minFilter = map.magFilter = T.LinearFilter;
  const center = new T.Vector3(0,0,0);
  const origins = Array.from({length:maxJoins},()=>new T.Vector4());
  const flows = Array.from({length:maxJoins},()=>new T.Vector4());
  const uniforms = {
    uLakeEdge: {value:map}, uLakeWindow: {value:center},
    uLakeStone: {value:stone}, uJoinGrain: {value:grain ?? stone}, uJoinCount: {value:0},
    uJoinOrigin: {value:origins}, uJoinFlow: {value:flows},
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
      origins[nearby.length].set(p.x,p.level,p.z,Math.min(4,Math.max(.42,p.width*.52)));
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
      vColor.rgb*=.62+.42*smoothstep(-.1,.5,transformed.y);
    `);
  };
  const pose=new T.Object3D(), color=new T.Color();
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
        color.setRGB(shade*1.04,shade,shade*(.78+.29*roll(k+9)));
        pose.position.set(px,base,pz);
        pose.rotation.y=Math.atan2(-uz,ux)+1.9*(roll(k+10)-.5);
        pose.scale.set(r,h,r*(.46+.49*roll(k+11)));
        pose.updateMatrix();
        gravel.setMatrixAt(gravel.count,pose.matrix);
        gravel.setColorAt(gravel.count++,color);
        const i=Math.floor((px-center.x+span/2)/step), l=Math.floor((pz-center.y+span/2)/step);
        const offset=4*(l*size+i)+3;
        pixels[offset]=Math.max(pixels[offset],Math.round(185*Math.min(1,r/.24)));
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
      if (close) {
        const ix=Math.floor(x/tile), iz=Math.floor(z/tile);
        for(let i=ix-1;i<=ix+1;i++) for(let j=iz-1;j<=iz+1;j++) {
          for(const s of tiles.get(key(i,j)) ?? []) {
            if(Math.abs(s.x-x)>89 || Math.abs(s.z-z)>89)continue;
            if(!center.z) { pixels.fill(0); center.z=1; }
            stamp(s);
            if(!s.peat && Math.abs(s.x-x)<60 && Math.abs(s.z-z)<60)scatter(s);
          }
        }
        if(center.z)map.needsUpdate=true;
        if(gravel.count){
          gravel.instanceMatrix.needsUpdate=true;
          gravel.instanceColor.needsUpdate=true;
        }
      }
      gravel.visible=gravel.count>0;
    }
    for(let i=0;i<nearby.length;i++){
      const {dx,dz,index,inflow}=nearby[i];
      const stage=streams.climate.levels[4*streams.climate.types[index]];
      flows[i].set(dx,dz,inflow?1:-1,stage);
    }
  }
  return {uniforms,gravel,update,dispose:()=>map.dispose()};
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
`;

// Both sheets mix in display space before fog. The vector points into the
// lake, while flow.z selects a spreading inlet or a gathering outlet.
export const lakeJoinGLSL = `
  uniform sampler2D uJoinGrain;
  uniform int uJoinCount;
  uniform vec4 uJoinOrigin[${maxJoins}],uJoinFlow[${maxJoins}];
  vec3 mixLakeFlow(vec3 color,vec3 p,vec3 sky,float clock) {
    float distanceOut=distance(p,cameraPosition);
    if(distanceOut>410.)return color;
    for(int i=0;i<${maxJoins};i++){
      if(i>=uJoinCount)break;
      vec4 site=uJoinOrigin[i];
      vec3 delta=p-site.xyz;
      if(dot(delta,delta)>900. || abs(delta.y)>1.8)continue;
      vec4 flow=uJoinFlow[i];
      float along=dot(delta.xz,flow.xy);
      float crossFlow=dot(delta.xz,vec2(flow.y,-flow.x));
      float spread=max(0.,along);
      float radius=site.w*(1.+.17*flow.w)+spread*(flow.z>0.?.29:.17);
      float reach=4.+site.w*3.3+flow.w*5.;
      float envelope=(1.-smoothstep(.45,reach,spread))*smoothstep(-3.4,-.24,along)
        *(1.-smoothstep(.19,1.38,abs(delta.y)))*(1.-smoothstep(225.,410.,distanceOut));
      if(envelope<=0. || abs(crossFlow)>radius*1.6)continue;
      float t=clock*flow.z*(.76+.68*flow.w);
      // A widening, sheared current carries suspended sediment and
      // broken flecks of foam out of the channel. Noise repeats in the
      // moving frame so the reach stays still under reduced motion.
      vec2 uv=vec2(crossFlow,along-t);
      vec3 eddy=texture2D(uJoinGrain,uv*vec2(1.72,.84)/256.).rgb-.5;
      float side=crossFlow/radius+eddy.y*.42*smoothstep(.1,2.5,spread);
      float plume=(1.-smoothstep(.39,1.31,abs(side)))*envelope;
      float detail=1.-smoothstep(18.,90.,distanceOut);
      vec2 bend=uv+eddy.xz*.31;
      vec3 ripples=texture2D(uJoinGrain,bend*vec2(8.,3.7)/256.).rgb;
      float fleck=texture2D(uJoinGrain,(bend+eddy.zy*.15)*vec2(27.,18.)/256.).a;
      float foam=smoothstep(.62,.87,ripples.r*.47+fleck*.32+.21*(eddy.z+.5));
      float crest=1.-smoothstep(.12,reach*.86,spread);
      vec3 light=sqrt(sky);
      vec3 pool=vec3(.18,.35,.36)*light;
      float reflection=pow(1.-abs(normalize(cameraPosition-p).y),3.);
      pool=mix(pool,light,.06+.33*reflection+(.13*ripples.g+.11*eddy.z)*detail);
      pool+=light*detail*crest*(.12*(fleck-.5)+foam*(flow.z>0.?.68:.26)*(.74+.48*flow.w));
      color=mix(color,pool,plume*.96);
    }
    return color;
  }
`;
