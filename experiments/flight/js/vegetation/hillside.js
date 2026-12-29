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
    vec3 fieldColor=mix(footing,tops,tuftLight);
    // Carry the same average colour under upright plants. The short
    // shadow follows the sun and disappears as the strand blurs away.
    if(uDetail>.5 && fieldSize<1.){
      float neighbour=texture2D(uTurf,baseUv+uWeatherSun.xz*.014).a;
      fieldColor*=1.+(field-neighbour)*(.48+.235*spread)*(1.-fieldSize)*uWeatherLight;
    }
    float projected=smoothstep(6.,28.+17.*broad,groundDistance)
      *(1.-smoothstep(950.,3300.,groundDistance))*(1.-smoothstep(2.1,7.2,grassFootprint));
    ground=mix(ground,fieldColor,uSward*grazable*projected*(.67+.26*roots));
  }
`;
