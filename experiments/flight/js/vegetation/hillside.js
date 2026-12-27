// The fourth channel of the existing turf mip chain holds a top-down
// impression of the grassland. It is continuous across tile boundaries.
// It never creates game plants or contributes to a visible instance count.
export function packSward(rgba,side){
  let seed=89576;
  const roll=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  // The staggered clumps have a dark foot, a pale crown and uneven outer
  // blades. Wrap indices for every stroke, including the cast shadow.
  const value=new Float32Array(side*side);
  for(let i=0;i<value.length;i++)value[i]=.26+.18*roll();
  const spacing=side/31;
  for(let j=0;j<31;j++)for(let i=0;i<31;i++){
    const x=(i+roll())*spacing,y=(j+roll())*spacing;
    const r=(.32+.48*roll())*spacing;
    const height=.52+.47*roll(),slant=roll()*.5-.25;
    const rim=Math.ceil(r*1.7);
    for(let py=Math.floor(y)-rim;py<=y+rim;py++){
      const v=(py-y)/r;
      for(let px=Math.floor(x)-rim;px<=x+rim;px++){
        const u=(px-x)/r+slant*v;
        if(u*u+v*v>2.6)continue;
        const k=((py+side)%side)*side+(px+side)%side;
        const shade=1-(u-.29)**2*.67-(v+.14)**2*.92;
        if(shade>0)value[k]*=1-.81*shade;
        const blade=1-u*u*(.87+.52*roll())-v*v*(.89+.64*roll());
        if(blade<=0)continue;
        const stroke=(height-.15*u+.13*v)*(.52+.48*roll());
        const pigment=Math.min(1,stroke*(.79+.56*blade));
        value[k]+=Math.min(1,blade*3)*(pigment-value[k]);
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
  if(uSward>0. && groundDistance>10. && groundDistance<3300.){
    float grazable=(1.-smoothstep(.17,.72,cover.r))*(1.-.86*cover.g)
      *smoothstep(.65,.93,abs(faceNormal.y))*(1.-.82*cover.a);
    vec2 bend=vec2(drift-.5,broad-.5);
    vec2 baseUv=p*(1./37.)+bend*vec2(.085,.106);
    vec2 bankUv=mat2(.8,-.6,.6,.8)*p*(1./81.)+bend*.15;
    float field=texture2D(uTurf,baseUv).a;
    float patchLight=texture2D(uTurf,bankUv).a;
    float fieldSize=smoothstep(110.,610.,groundDistance);
    float tussock=mix(field,patchLight,.23+.39*fieldSize);
    float roots=smoothstep(.27,.73,.49*drift+.29*hummock+.22*broad+.11*cover.b);
    float dry=smoothstep(.14,.79,.48*broad+.35*drift+.28*patchLight-.36*cover.b);
    float tuftLight=clamp((tussock-.21)*2.14,.0,1.);
    vec3 footing=mix(ground*.55,vec3(.042,.037,.019),.55);
    vec3 tops=mix(vec3(.235,.254,.091),vec3(.524,.395,.176),dry)*(.74+.32*roots);
    vec3 fieldColor=mix(footing,tops,tuftLight);
    // On a low pass the broad field shows through the tuft geometry
    // below the camera. Ease it in earlier where the view looks down.
    float angle=abs(vGroundWorld.y-cameraPosition.y)/max(groundDistance,1.);
    float shoulder=mix(57.+43.*broad,31.+17.*broad,smoothstep(.06,.38,angle));
    float projected=smoothstep(10.,shoulder,groundDistance)
      *(1.-smoothstep(640.,3300.,groundDistance))*(1.-smoothstep(2.1,7.2,grassFootprint));
    ground=mix(ground,fieldColor,uSward*grazable*projected*(.61+.33*roots));
  }
`;
