// The fourth channel of the existing turf mip chain holds a top-down
// impression of the grassland. It is continuous across tile boundaries.
// It never creates game plants or contributes to a visible instance count.
export function packSward(rgba,side){
  let seed=89576;
  const roll=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  // Strands grow in uneven, wind-combed fans. This channel is a height
  // impression, not a lit colour. Wrap every mark across texture edges.
  const value=new Float32Array(side*side);
  for(let i=0;i<value.length;i++)value[i]=.14+.25*roll();
  const spacing=side/37;
  for(let i=0;i<2350;i++){
    const x=roll()*side,y=roll()*side;
    const r=(.36+.86*roll())*spacing;
    const angle=.38*Math.sin(y/side*2*Math.PI)+.49*Math.cos(x/side*4*Math.PI)+.52*(roll()-.5);
    const height=.46+.54*roll();
    for(let blade=0;blade<11;blade++){
      const a=angle+(roll()-.5)*1.96;
      const reach=r*(.38+.86*roll());
      const dx=Math.cos(a),dy=Math.sin(a);
      const light=height*(.56+.44*roll());
      const ox=x+(roll()-.5)*r*.66,oy=y+(roll()-.5)*r*.66;
      for(let j=0;j<reach;j++){
        const t=j/reach,bend=t*t*r*.25;
        const u=ox+j*dx-bend*dy,v=oy+j*dy+bend*dx;
        const px=Math.floor(u),py=Math.floor(v);
        const tip=light*(.35+.65*t*(2-t));
        for(let k=0;k<4;k++){
          const b=px+(k&1),c=py+(k>>1);
          const at=((c+side)%side)*side+(b+side)%side;
          const weight=(1-Math.abs(u-b))*(1-Math.abs(v-c));
          // Overlapping straw can hide a lower blade. Retain some of
          // that height, particularly where several fans run together.
          value[at]+=weight*(tip-value[at])*(tip>value[at]?1:.52);
        }
      }
    }
  }
  for(let i=0;i<value.length;i++)rgba[i*4+3]=Math.round(255*value[i]);
  return rgba;
}

// At shallow angles, sample upright ranks of low growth between the
// standing clumps. Copy the actual folded blades into the unused alpha
// of the mineral tile. The lake has its own copy of the RGB face.
export function packGrassProfiles(rgba,side,sprays){
  let state=105841;
  const random=()=>(state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
  const bands=4,height=side/bands;
  const blades=[sprays(false),sprays(true),sprays(false,1),sprays(true,2),sprays(false,3)];
  const ink=new Uint8ClampedArray(side*side);
  for(let row=0;row<bands;row++){
    const n=7+row%3;
    for(let j=0;j<n;j++){
      const root=side*(j+.57*random())/n;
      const reach=height*(.55+.37*random());
      const wide=height*(.64+.27*random());
      const y0=side-1-height*row;
      const a=6.283185*random(),dx=Math.sin(a)*wide,dz=Math.cos(a)*wide;
      const light=.63+.37*random();
      for(const {base,bend,tip,dry,tone,width} of blades[(2*row+j)%blades.length]){
        const toneAtTip=light*((dry?135:72)+110*tone);
        const count=Math.ceil(height*(.24+bend.y));
        for(let i=0;i<count;i++){
          const t=i/count,s=1-t;
          const u=s*s,v=2*s*t,w=t*t;
          const x=base.x*u+bend.x*v+tip.x*w;
          const y=base.y*u+bend.y*v+tip.y*w;
          const z=base.z*u+bend.z*v+tip.z*w;
          const h=4+y*reach;
          if(h>=height-4 || h<2)continue;
          const px=root+x*dx+z*dz,py=y0-h;
          const value=toneAtTip*(.62+.62*y);
          const left=Math.floor(px),low=Math.floor(py);
          for(let k=0;k<4;k++){
            const col=left+(k&1),line=low+(k>>1);
            const weight=Math.min(.96,(1-Math.abs(px-col))*(1-Math.abs(py-line))*width);
            const idx=line*side+(col+side)%side;
            ink[idx]+=(value-ink[idx])*weight;
          }
        }
      }
    }
  }
  for(let i=0;i<ink.length;i++)rgba[i*4+3]=ink[i];
  return rgba;
}

// Mix two differently oriented scales in world space. Use terrain normals,
// habitat, moisture and footprint to keep the silhouettes off bare cliffs.
// The existing terrain pass supplies ridge shade, clouds, rain and haze.
export const hillsideField=`
  float grassFootprint=min(footprint,4.*min(length(dFdx(p)),length(dFdy(p))));
  if(uSward>0. && groundDistance>6. && groundDistance<3300.){
    float grazable=(1.-smoothstep(.17,.72,exposure))*(1.-.86*cover.g)
      *smoothstep(.65,.93,abs(faceNormal.y))*(1.-.82*cover.a);
    vec2 bend=vec2(drift-.5,broad-.5);
    vec2 baseUv=p*(1./42.)+bend*vec2(.092,.116);
    vec2 bankUv=mat2(.8,-.6,.6,.8)*p*(1./103.)+bend*.165;
    float field=texture2D(uTurf,baseUv).a;
    float patchLight=texture2D(uTurf,bankUv).a;
    float fieldSize=smoothstep(.11,1.49,grassFootprint);
    // Hand the short fans to the coarser bank-aligned fans as their
    // footprints shrink. Preserve separation between light tips and roots
    // through the crossover without a texture fetch or a second draw.
    float spread=smoothstep(38.+18.*broad,97.+41.*drift,groundDistance);
    float tussock=mix(field,patchLight,.25+.37*fieldSize+.13*spread);
    tussock+=(patchLight-.44)*.47*spread*(1.-smoothstep(.56,2.25,grassFootprint));
    float roots=smoothstep(.27,.73,.49*drift+.29*hummock+.22*broad+.11*cover.b);
    float dry=smoothstep(.12,.78,.47*broad+.42*drift+.21*patchLight-.36*cover.b+.15*crest-.27*shelter);
    vec3 footing=mix(ground*.68,vec3(.067,.074,.032),.41);
    vec3 tops=mix(vec3(.233,.26,.102),vec3(.456,.365,.148),dry)*(.86+.24*roots);
    float tuftLight=smoothstep(.15,.624,tussock);
    // Rolling leaves show a brighter side as the sweep passes. Keep
    // the dark gaps anchored to the ground. Under low light or rain
    // the same passage is visible in silhouette, with less gold.
    float strawLight=strawTurn*(.63+.37*uWeatherLight)*(.71+.29*dry);
    tops*=1.+vec3(.40,.36,.24)*strawLight;
    tuftLight+=.56*strawLight*tuftLight*(1.-tuftLight);
    vec3 fieldColor=mix(footing,tops,tuftLight);
    // Carry the same average colour under upright plants. The short
    // shadow follows the sun and disappears as the strand blurs away.
    if(uDetail>.5 && fieldSize<1.){
      float neighbour=texture2D(uTurf,baseUv+uWeatherSun.xz*.014).a;
      fieldColor*=1.+(field-neighbour)*(.48+.235*spread)*(1.-fieldSize)*uWeatherLight;
    }
    // Low growth seen across a lake. A top view alone stretches into
    // streaks at grazing angles. Cross two sets of fixed rows in order
    // from the soil back towards the eye. The slope sets the rise along
    // this ray. Limit the reach at a very shallow angle and fade the
    // last rows. A wide lens hands the work back to the overhead field.
    vec3 toward=(cameraPosition-vGroundWorld)/groundDistance;
    float across=abs(dot(toward,faceNormal))/max(.5,abs(faceNormal.y));
    float pix=length(dFdx(vViewPosition.xy)-dFdx(vViewPosition.z)*vViewPosition.xy/max(.1,vViewPosition.z));
    float optic=1.-smoothstep(.042,.172,pix);
    float slope=(1.-smoothstep(.18,.53,across))*optic*smoothstep(26.,67.,groundDistance)
      *(1.-smoothstep(350.,640.,groundDistance));
    if(slope>.001 && grazable>.01 && uDetail>.5){
      vec2 look=toward.xz;
      const float stepSize=.535;
      vec2 stepTo=stepSize/max(abs(look),vec2(.001));
      // The next crossing on each axis. A ray parallel to a rank
      // cannot reveal its side, so fade that rank out.
      vec2 next=fract(-p*sign(look)/stepSize)*stepTo;
      float level=clamp(log2(102.*max(.001,pix)),0.,3.25);
      float surface=mix(.34,.51,roots);
      float card=.21+.34*tuftLight;
      for(int i=0;i<9;i++){
        vec2 run=next.x<next.y?vec2(1.,0.):vec2(0.,1.);
        float walk=min(next.x,next.y);
        next+=run*stepTo;
        float high=walk*max(.108,across)/surface;
        if(high>.96)break;
        float key=floor(dot(p+look*walk,run)/stepSize+.5)+173.*run.x;
        float salt=fract(fract(key*.618034)*15.73);
        float wave=.16*strawLight*high*high;
        float u=dot(p+look*walk,run.yx)*.255+salt+wave;
        vec2 uv=vec2(u,.25*(mod(key,4.)+.048+.88*high));
        // Four profile strips, inset past the guards on both edges.
        float hatch=textureLod(uStone,uv,level).a;
        float show=smoothstep(.09,.39,abs(dot(look,run)));
        float opaque=smoothstep(.04,.23,hatch)*show*(1.-smoothstep(.74,.96,high))
          *(1.-smoothstep(5.,9.,float(i)));
        float gleam=-.085+.88*hatch+.84*high+.13*strawLight+.33*(salt-.5);
        card=mix(card,gleam,opaque);
      }
      vec3 volume=mix(footing,tops,clamp(card,0.,1.))*(.92+.21*roots);
      fieldColor=mix(fieldColor,volume,.96*slope);
    }
    float projected=smoothstep(6.,28.+17.*broad,groundDistance)
      *(1.-smoothstep(950.,3300.,groundDistance))*(1.-smoothstep(2.1,7.2,grassFootprint));
    ground=mix(ground,fieldColor,uSward*grazable*projected*(.67+.26*roots));
  }
`;
