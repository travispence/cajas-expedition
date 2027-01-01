// A view-independent light field for the continuous terrain. Distances and
// heights are game metres. Only the elevation grid is surveyed. Occlusion,
// rock aprons and canopy cover are visual estimates, never contact or habitat.
const clamp=x=>Math.max(0,Math.min(1,x));
const steps=[1,3,9,22];
const axes=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];

// The highest terrain angle in eight directions limits the diffuse sky.
// Opposed slopes cancel on an inclined plane, but distinguish a cool hollow
// from a convex, wind-exposed shoulder. Skip missing rays at the map edge.
export function skyExposure({nx,ny,cell},height){
  const field=new Uint8Array(nx*ny*2);
  const offsets=axes.map(([dx,dy])=>steps.map(step=>({
    dx:dx*step,dy:dy*step,stride:(dy*nx+dx)*step,
    scale:1/(cell*step*Math.hypot(dx,dy))
  })));
  for(let y=0,i=0;y<ny;y++)for(let x=0;x<nx;x++,i++){
    let shelter=0,curvature=0,samples=0,rays=0;
    const h=height[i];
    for(let k=0;k<8;k++){
      let crest=0;
      const ray=offsets[k];
      for(let m=0;m<ray.length;m++){
        const {dx,dy,stride,scale}=ray[m];
        if(x+dx<0 || x+dx>=nx || y+dy<0 || y+dy>=ny)break;
        const grade=(height[i+stride]-h)*scale;
        crest=Math.max(crest,grade);
        if(!m)rays++;
        if(k<4 && x-dx>=0 && x-dx<nx && y-dy>=0 && y-dy<ny){
          curvature+=(2*h-height[i+stride]-height[i-stride])*scale;
          samples++;
        }
      }
      shelter+=crest*crest/(1+crest*crest);
    }
    field[2*i]=Math.round(255*clamp(3.6*shelter/Math.max(1,rays)));
    const bend=curvature/Math.max(1,samples);
    field[2*i+1]=Math.round(127.5*(1+bend/Math.sqrt(.034+bend*bend)));
  }
  return field;
}

// Include the tops of the static crags in the skyline seen by the sun,
// cloud layers and reflected rays. Project only height *above* the DEM:
// splatting absolute altitude would turn a steep plane into a false ridge.
// The original DEM, collision mesh and every water level remain unchanged.
export function includeHighGround({nx,ny,cell,originX=(nx-1)/2},heights,base,massif,geometry){
  const pixels=massif.image.data;
  const rises=new Float32Array(nx*ny);
  for(const {attributes:{position,rockRise}} of geometry){
    const p=position.array;
    for(let i=0;i<p.length;i+=3){
      const x=p[i]/cell+originX,y=(ny-1)*.5-p[i+2]/cell;
      const ix=Math.floor(x),iy=Math.floor(y);
      if(ix<0 || iy<0 || ix>=nx-1 || iy>=ny-1)continue;
      const k=iy*nx+ix,s=x-ix,t=y-iy;
      const a=heights[k]*(1-s)+heights[k+1]*s;
      const b=heights[k+nx]*(1-s)+heights[k+nx+1]*s;
      const lift=p[i+1]+base-a*(1-t)-b*t;
      // Keep the signed gap on batched summit rock. Its transition
      // into turf reuses this pass, without another elevation texture.
      if(rockRise)rockRise.setX(i/3,Math.max(-1,Math.min(1,lift/12)));
      if(lift<=1)continue;
      for(let j=0;j<4;j++){
        const u=j&1,v=j>>1,at=k+v*nx+u;
        const weight=Math.max(0,1-(s-u)**2-(t-v)**2);
        rises[at]=Math.max(rises[at],lift*weight);
      }
    }
  }
  for(let i=0;i<rises.length;i++){
    if(!rises[i])continue;
    const h=Math.round((heights[i]+rises[i])*8);
    pixels[2*i]=h>>8;
    pixels[2*i+1]=h&255;
  }
  massif.needsUpdate=true;
  return rises;
}

// No additional fragment sampler. The first ny rows contain the original
// habitat, including its east extension. The rest use a finer grid for the
// light field. Keep both lookups half a texel inside their own rectangle.
export function terrainLightAtlas(meta,heights,habitat,shelves,woodland,scale=2,rises){
  const {nx,ny,cell,originX=(nx-1)/2}=meta;
  const width=nx*scale,height=ny*(1+scale),pitch=cell/scale;
  const data=new Uint8Array(width*height*4);
  for(let j=0;j<ny;j++)data.set(habitat.subarray(j*nx*4,(j+1)*nx*4),j*width*4);
  const relief=skyExposure(meta,heights);
  const start=ny*width*4;
  // Scale about texel centres, preserving the 40 m DEM's exact position.
  for(let j=0,k=start;j<ny*scale;j++){
    const y=Math.max(0,(j+.5)/scale-.5),iy=Math.floor(y),ty=y-iy;
    const dy=iy<ny-1 ? nx*2 : 0;
    for(let i=0;i<width;i++,k+=4){
      const x=Math.max(0,(i+.5)/scale-.5),ix=Math.floor(x),tx=x-ix;
      const dx=ix<nx-1?2:0;
      for(let c=0;c<2;c++){
        const a=(iy*nx+ix)*2+c;
        const top=relief[a]*(1-tx)+relief[a+dx]*tx;
        const bottom=relief[a+dy]*(1-tx)+relief[a+dy+dx]*tx;
        data[k+c]=Math.round(top*(1-ty)+bottom*ty);
      }
      if(rises){
        const a=iy*nx+ix;
        const top=rises[a]*(1-tx)+rises[a+dx/2]*tx;
        const bottom=rises[a+dy/2]*(1-tx)+rises[a+(dy+dx)/2]*tx;
        data[k+2]=Math.round(255*clamp((top*(1-ty)+bottom*ty)/32));
      }
    }
  }
  const left=(originX+.5)*scale-.5,north=ny*scale*.5-.5;
  // Orient each apron along the same bedding plane as the drawn slab.
  // A union avoids double darkening where adjoining slabs overlap.
  for(const {instances:m} of shelves){
    for(let k=0;k<m.length;k+=16){
      const x=left+m[k+12]/pitch,y=north-m[k+14]/pitch;
      const length=Math.hypot(m[k],m[k+2]),depth=Math.hypot(m[k+8],m[k+10]);
      const c=m[k]/length,s=m[k+2]/length;
      const w=length/pitch+1.05,d=depth/pitch+1.05,r=Math.max(w,d);
      const weight=clamp(m[k+5]/24)*clamp(length*depth/(pitch*pitch));
      for(let j=Math.max(0,Math.ceil(y-r));j<=Math.min(ny*scale-1,y+r);j++){
        for(let i=Math.max(0,Math.ceil(x-r));i<=Math.min(width-1,x+r);i++){
          const u=(c*(i-x)-s*(j-y))/w,v=(s*(i-x)+c*(j-y))/d;
          const f=1-u*u-v*v;
          if(f<=0)continue;
          const at=start+4*(j*width+i)+2;
          data[at]=Math.max(data[at],Math.round(255*weight*f*f));
        }
      }
    }
  }
  // Splat crown area into the four surrounding samples. This is the mass of
  // a distant stand. Individual felled trees use the live local map instead.
  for(const {trees} of woodland)for(const {x,z,h} of trees){
    const u=left+x/pitch,v=north-z/pitch,ix=Math.floor(u),iy=Math.floor(v);
    const area=255*1.15*h*h/(pitch*pitch);
    for(let j=iy;j<=iy+1;j++)for(let i=ix;i<=ix+1;i++){
      if(i<0 || j<0 || i>=width || j>=ny*scale)continue;
      const at=start+4*(j*width+i)+3;
      data[at]=Math.min(255,data[at]+Math.round(area*(1-Math.abs(u-i))*(1-Math.abs(v-j))));
    }
  }
  return {width,height,data};
}

// The unused rectangle beside habitat can hold the exposed height of the
// nearest ledges at 3 m intervals. Sample the same triangles as a boot would.
// The lattice stays fixed in world space when we recenter. Camera rotation,
// changing sun and ordinary walking inside the window cost no new upload.
export function ledgeField({nx,ny},texture,sources,surface,field){
  const {width,height,data}=texture.image, pitch=3, step=64*pitch;
  if(!sources.length || width<2*nx || height<3*ny)return null;
  const hx=Math.floor(nx/2),hz=Math.floor(ny/2);
  const radius=Math.min(hx,hz)*pitch-step/2-40;
  if(radius<=0)return null;
  const n=64,span=2.30,scale=n/span;
  const shapes=sources.map(({geometry,matrix,instanceMatrix})=>{
    const item=surface.describe(geometry,matrix);
    const top=new Float32Array(n*n);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      top[i+j*n]=surface.heightOn(item,(i+.5-n/2)/scale,(j+.5-n/2)/scale);
    }
    return {top,m:instanceMatrix.array,bed:geometry.attributes.slabBed.array};
  });
  // Squared distances on a 5 × 5 stencil in units of one cell.
  const falloff=[0,.75,.59,0,.32,.24,0,0,.074];
  let cx,cz;
  return function update({x,z}){
    // Hysteresis prevents repeat uploads on a step boundary.
    if(Math.abs(x-cx)<=step/2+12 && Math.abs(z-cz)<=step/2+12)return false;
    cx=Math.round(x/step)*step;
    cz=Math.round(z/step)*step;
    const west=cx-hx*pitch,north=cz-hz*pitch;
    for(let j=0;j<ny;j++)data.fill(0,4*(width*j+nx),4*(width*j+2*nx));
    for(const {top,m,bed} of shapes)for(let k=0;k<m.length;k+=16){
      const px=m[k+12],pz=m[k+14];
      // Generator bounds each half-axis to 61 m and the skirt to 1.14.
      if(Math.abs(px-cx)>hx*pitch+110 || Math.abs(pz-cz)>hz*pitch+110)continue;
      const ax=m[k],az=m[k+2],bx=m[k+8],bz=m[k+10],h=m[k+5],b=k/4;
      const rx=(Math.abs(ax)+Math.abs(bx))*span/2,rz=(Math.abs(az)+Math.abs(bz))*span/2;
      const i0=Math.max(0,Math.ceil((px-rx-west)/pitch)),i1=Math.min(nx-1,(px+rx-west)/pitch);
      const j0=Math.max(0,Math.ceil((pz-rz-north)/pitch)),j1=Math.min(ny-1,(pz+rz-north)/pitch);
      const il=1/(ax*ax+az*az),iw=1/(bx*bx+bz*bz);
      for(let j=j0;j<=j1;j++){
        const dz=north+j*pitch-pz;
        for(let i=i0;i<=i1;i++){
          const dx=west+i*pitch-px;
          const u=(ax*dx+az*dz)*il,v=(bx*dx+bz*dz)*iw;
          const a=Math.floor(u*scale+n/2),c=Math.floor(v*scale+n/2);
          if(a<0 || a>=n || c<0 || c>=n)continue;
          const rise=top[a+c*n]*h+bed[b+2]-u*bed[b]-v*bed[b+1];
          if(rise<=0)continue;
          const at=4*(j*width+nx+i);
          data[at]=Math.max(data[at],Math.round(255*clamp(rise/32)));
          data[at+1]=Math.max(data[at+1],Math.round(255*clamp(rise/1.8)));
        }
      }
    }
    // The visible turf begins outside the triangle. Let the nearest stone
    // take a little sky from that turf too, without another shader lookup.
    // Accumulate a max, never a sum across overlapping pieces of one ledge.
    for(let j=2;j<ny-2;j++)for(let i=nx+2;i<2*nx-2;i++){
      const k=4*(width*j+i)+1;
      const weight=data[k];
      if(!weight)continue;
      if(data[k-4]===255 && data[k+4]===255 && data[k-width*4]===255 && data[k+width*4]===255)continue;
      for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
        const at=k+1+4*(width*dz+dx);
        const f=weight*falloff[dz*dz+dx*dx];
        if(f>data[at])data[at]=Math.round(f);
      }
    }
    field.set(cx,cz,1/pitch,radius);
    texture.needsUpdate=true;
    return true;
  };
}

export const sampleLandGLSL=`
  // Habitat occupies the north-west corner, with finer lighting rows
  // below it. uGroundGrid converts metres, not cells, to texture UVs.
  uniform vec2 uHabitatSize;
  vec4 landLight(vec2 uv){
    vec2 size=vec2(textureSize(uHabitat,0));
    vec2 region=uHabitatSize/size;
    if(region.y>.99)return vec4(0.,.5,0.,0.);
    vec2 coord=vec2(uv.x,region.y+uv.y*(1.-region.y));
    return texture2D(uHabitat,clamp(coord,vec2(0.,region.y)+.5/size,1.-.5/size));
  }
`;

export const landLightGLSL=`
  uniform float uWoodCover,uUnderstoryActive,uTreeShade,uCrownRange;
  ${sampleLandGLSL}
  uniform vec4 uLedgeField;
  vec2 ledgeShade(vec2 p,vec3 sun,float direct,float distanceToEye){
    if(distanceToEye>=uLedgeField.w)return vec2(0.);
    vec2 size=vec2(textureSize(uHabitat,0));
    vec2 centre=vec2(uHabitatSize.x,0.)+floor(.5*uHabitatSize)+.5;
    vec2 uv=(centre+(p-uLedgeField.xy)*uLedgeField.z)/size;
    vec2 bed=texture2D(uHabitat,uv).gb;
    float foot=max(smoothstep(.015,.58,bed.x),bed.y);
    float projected=0.;
    if(sun.y>.018 && direct>.001){
      vec2 stepUV=sun.xz/max(.46,sun.y)*uLedgeField.z/size;
      float low=32.*texture2D(uHabitat,uv+3.5*stepUV).r;
      float high=32.*texture2D(uHabitat,uv+10.*stepUV).r;
      projected=direct*max(smoothstep(1.8,5.2,low),smoothstep(6.,13.,high));
    }
    float fade=1.-smoothstep(.67,1.,distanceToEye/uLedgeField.w);
    return vec2(.86*foot,.82*projected)*fade;
  }
  vec4 terrainCover(vec2 uv){
    vec2 size=vec2(textureSize(uHabitat,0));
    vec2 region=uHabitatSize/size;
    return texture2D(uHabitat,clamp(uv*region,.5/size,region-.5/size));
  }
`;

// The fractured skyline, summit meshes and smaller exposed ledges follow
// one dip. An oxidised lip sits just above the darker seam. Integrate the
// unresolved chips back into the parent pigment before they can shimmer.
export const rockBedsGLSL=`
  // Each occupied interval holds one fracture. Vary the intercept and
  // lose the line before the next interval so neighboring strata do not
  // read as a rectangular grid at long focal lengths.
  float offsetJoint(float plane) {
    float i=fract(floor(plane)*.1031);
    i*=i+31.47;
    return fract(plane)-(.24+.52*fract(i*(i+2.7)));
  }
  // The coarse layer survives a whole-valley view. As the focal
  // length increases, pick out broken flakes between it and the fine
  // walking-distance grain. Oblique projections avoid stretched bands.
  float flakeRelief(sampler2D stone,vec3 p,float fold,float chip,float footprint){
    vec2 a=vec2(dot(p,vec3(.86,-.13,.44)),dot(p,vec3(.27,.91,-.26)));
    vec2 b=vec2(dot(p,vec3(-.43,.12,.76)),dot(p,vec3(.37,.94,.19)));
    float trace=texture2D(stone,a*vec2(.016,.027)+.024*vec2(fold,chip)).g-.163;
    float grit=texture2D(stone,b*.041+.097*trace).g-.163;
    float chipScale=1.-smoothstep(.39,1.78,footprint);
    float shelf=trace*3.11+grit*(1.06+2.29*chipScale);
    return clamp(shelf,-.53,.72)*(1.-smoothstep(1.15,3.06,footprint));
  }
  vec3 weatheredFace(vec3 rock,float flakes,float fold,float chip){
    float ledge=smoothstep(.26,.69,flakes-.13*chip);
    float damp=smoothstep(.15,.6,-flakes+.19*(.46-fold));
    vec3 worn=rock*(1.+.91*flakes);
    worn=mix(worn,rock*vec3(.39,.46,.53),damp*.73);
    return mix(worn,vec3(.42,.402,.343)*(.84+.31*fold),.52*ledge);
  }
  // Follow short, broken steps along a large mass of exposed rock.
  // The summit and the ridge sample the same fracture at a given point.
  float rockShoulder(inout vec3 rock,vec3 p,vec3 n,float rise,float fold,float chip,float grain,float footprint) {
    float visible=1.-smoothstep(.74,3.38,footprint);
    vec2 strike=vec2(dot(p,vec3(.058,.012,-.043)),dot(p,vec3(.028,.097,.017)));
    float shear=fold-.5,tooth=chip-.5;
    float warp=.39*shear+.18*tooth+.14*grain;
    float cut=offsetJoint(strike.x+.43*warp-.29*sin(strike.y*.46+strike.x*.77));
    float breakUp=.47*sin(strike.x*1.41-.33*strike.y)+.21*sin(strike.x*2.72+.56*strike.y);
    float shelf=offsetJoint(strike.y+breakUp+.49*abs(cut)+warp);
    float gate=smoothstep(.35,.74,fold+.31*grain-.32*tooth);
    float edge=(1.-smoothstep(.021,.18,abs(shelf-.081)))*gate;
    float seam=(1.-smoothstep(.017,.127,abs(shelf+.036)))*gate;
    float split=(1.-smoothstep(.008,.103,abs(cut)))*smoothstep(.24,.71,chip-.46*shear);
    float wall=1.-smoothstep(.41,.88,n.y);
    float cleft=clamp(.59*seam+.83*split,0.,1.);
    // Broad dark planes interrupted by pale weathered edges. A rough
    // apron climbs further up a projecting corner than a recessed one.
    float heel=1.-smoothstep(.01,.92,rise+.49*shear+.23*tooth+.37*grain);
    float crust=smoothstep(.30,.64,grain+.37*shear+.56*tooth+.23*edge);
    float slab=smoothstep(.25,.56,abs(cut)+.51*shear+.18*tooth+.13*grain);
    vec3 stone=rock*(.81+.27*slab+.32*edge-.49*cleft-.12*heel);
    stone=mix(stone,vec3(.32,.312,.279)*(.78+.43*fold),crust*.71*(1.-.67*cleft));
    float bed=clamp(heel*.63+(1.-wall)*.45+edge*.22,0.,1.);
    float rooted=smoothstep(.37,.64,bed+tooth*.47+.35*shear-.44*grain-.16*cleft);
    vec3 mat=mix(vec3(.053,.063,.032),vec3(.31,.245,.119),
      clamp(.63*chip+.52*fold+.28*grain,0.,1.));
    stone=mix(stone,mat*(.71+.55*chip+.82*grain),rooted*.78);
    rock=mix(rock,stone,visible);
    return visible*(.43*edge-.71*cleft+.42*crust+.26*slab+.14*rooted);
  }
  vec3 rockBeds(vec3 pigment,vec3 p,float wetSide,float fold,float grain,float footprint){
    float flake=grain-.5;
    float shear=fold-.5;
    float layer=dot(p,vec3(.019,.065,-.014))+.37*shear+.083*flake;
    float lip=offsetJoint(layer);
    float cleft=offsetJoint(dot(p,vec3(-.053,.012,.043))+.12*shear-.076*flake);
    float seen=1.-smoothstep(.38,2.33,footprint);
    // A fissure darkens only where it opens. The raised side catches a
    // broken pale edge and a little oxide collects under the lip.
    float cuts=smoothstep(.31,.74,grain+.21*shear);
    float stain=smoothstep(.38,.73,fold-.38*flake);
    float bedding=(1.-smoothstep(.004,.042,abs(lip)))*cuts;
    float joint=(1.-smoothstep(.004,.034,abs(cleft)))*stain;
    float ledge=(1.-smoothstep(.003,.042,abs(lip-.037)))*cuts;
    float rust=smoothstep(.012,.054,-lip)*(1.-smoothstep(.059,.124,-lip))*cuts;
    vec3 iron=mix(vec3(.85,.93,1.),vec3(1.16,1.07,.93),smoothstep(.19,.78,fold));
    vec3 band=mix(pigment,vec3(.22,.166,.102),rust*.26*seen);
    return band*iron*(1.+seen*(.25*ledge-.31*bedding-.34*joint))*(1.-.23*wetSide);
  }
  // Perturb the view normal in its tangent plane. World-anchored relief
  // survives an orbit, while subpixel grain loses influence with distance.
  vec3 fracturedNormal(vec3 n,vec3 eye,float detail,float strength){
    vec3 dx=dFdx(-eye),dy=dFdy(-eye);
    vec3 u=cross(dy,n),v=cross(n,dx);
    float det=dot(dx,u);
    vec3 gradient=dFdx(detail)*u+dFdy(detail)*v;
    return normalize(n-sign(det)*strength*gradient/max(.0000001,abs(det)));
  }
`;
