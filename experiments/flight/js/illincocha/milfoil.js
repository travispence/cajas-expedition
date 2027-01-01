// The flora describes extensive Myriophyllum, but does not map individual
// beds. This low-frequency field is shared by the simulation and both renderers.
// Coordinates are relative to a gap used by the pintails on the southern shore.
export function matCoverAt(x,z){
  const a=x-2117, b=z+2307;
  const lane=b-4.5*Math.sin(.085*a)+.009*a*a;
  const pool=Math.max(0,1-a*a/650-lane*lane/125);
  const fold=Math.sin(.123*a+.053*b)+.78*Math.sin(.094*b-.067*a)+.51*Math.sin(.31*b+.163*a);
  const edge=.36*Math.sin(.88*a-.65*b)+.23*Math.sin(1.18*b+.33*a);
  return Math.max(0,Math.min(1,.64+.34*(fold+edge)-1.28*pool));
}

// A low stand shields the short wind waves more than the long swell.
// Look a short distance upwind as well. The still pocket trails beyond
// the visible edge while the same shelter has little grip in a clear lane.
export function matShelter(here,upwind){
  const x=Math.min(1,Math.max(0,(.68*here+.32*upwind-.12)/.76));
  return x*x*(3-2*x);
}
export const bedShapeGLSL=`
  float bedDensity(vec2 p) {
    vec2 q=p-vec2(2117.,-2307.);
    float lane=q.y-4.5*sin(.085*q.x)+.009*q.x*q.x;
    float pool=max(0.,1.-q.x*q.x/650.-lane*lane/125.);
    float fold=sin(.123*q.x+.053*q.y)+.78*sin(.094*q.y-.067*q.x)+.51*sin(.31*q.y+.163*q.x);
    float edge=.36*sin(.88*q.x-.65*q.y)+.23*sin(1.18*q.y+.33*q.x);
    return .64+.34*(fold+edge)-1.28*pool;
  }
  float matShelter(float here,float upwind){
    return smoothstep(.12,.88,.68*clamp(here,0.,1.)+.32*clamp(upwind,0.,1.));
  }
`;

// Select the actual atlas row, so a second lake at the same elevation
// is unaffected. Pigment and shelter read the same field.
export const milfoilGLSL=bedShapeGLSL+`
  uniform float uMilfoilRow,uBedDetail;
  vec3 floatingBeds(vec3 water,vec2 p,float footprint,float light,vec2 slope,float bed,vec2 px,vec2 py) {
    vec2 q=p-vec2(2117.,-2307.);
    // Separate the feathered, submerged layer from islands of emerging tips.
    float lace=n2(q*1.5+.41*slope)*.6+n2(q*5.2)*.4;
    float tips=mix(.5,n2(vec2(14.,20.)*q+lace*3.),1.-smoothstep(.03,.24,footprint));
    float wiggle=n2(q*.23+vec2(4.8,0.));
    float coverage=bed+.91*(lace-.5)+.67*(tips-.5)+.37*(wiggle-.5);
    vec3 deep=vec3(.022,.062,.036);
    vec3 leaf=mix(vec3(.058,.107,.028),vec3(.178,.211,.055),wiggle);
    vec3 point=mix(vec3(.25,.20,.045),vec3(.154,.071,.026),smoothstep(.46,.73,n2(q*.81)));
    vec3 herb=mix(leaf,point,smoothstep(.56,.89,tips)*.59);
    herb*=.65+.66*lace;
    vec3 daylight=mix(.35*uSky,vec3(1.08,.99,.85),min(1.,light));
    vec3 hue=mix(deep,herb,smoothstep(.39,.97,coverage));
    float mat=smoothstep(.02,.50,coverage);
    vec3 col=mix(water,hue*daylight,(.23+.52*smoothstep(.28,.87,coverage))*mat);
    #ifdef LAKE_MARGIN
      // Emergent tips distort less than shadows of the submerged fronds.
      // Both use the original water derivatives, including at mask edges.
      // In a macro lens keep a few millimetres of diffusion below
      // the sharp waterline. Tall individual stems retain priority.
      float macro=1.-smoothstep(.0018,.008,footprint);
      float detail=uBedDetail*(1.-smoothstep(.021,.128,footprint))*mat*(1.-.39*macro);
      if(detail>.002){
        const float scale=1./.64;
        vec2 uv=(q+vec2(.08*wiggle,.05*lace)+.014*slope)*scale;
        vec2 dx=px*scale*max(1.,.003*macro/max(.00001,length(px)));
        vec2 dy=py*scale*max(1.,.003*macro/max(.00001,length(py)));
        float sprays=textureGrad(uLakeStone,uv,dx,dy).a;
        const mat2 crossBed=mat2(.68,.49,-.49,.68);
        float fronds=textureGrad(uLakeStone,crossBed*(uv+.063*slope),crossBed*dx,crossBed*dy).a;
        float strength=detail*(.24+.67*smoothstep(.17,.83,coverage));
        col=mix(col,vec3(.032,.066,.024)*daylight,strength*fronds*.86);
        vec3 bud=mix(point,vec3(.201,.243,.048),smoothstep(.44,.95,sprays));
        col=mix(col,bud*daylight,strength*sprays);
      }
    #endif
    return col;
  }
`;

// Canvas uses a small, lazily populated lookup instead of trigonometry at
// each pixel of a close-up. The cache covers this lake alone at 0.5 m.
export function softwareBeds(){
  const cells=new Uint8Array(512*512);
  return (x,z)=>{
    const i=Math.floor((x-1978)*2),j=Math.floor((z+2460)*2);
    if(i<0||j<0||i>511||j>511)return 0;
    const k=i+512*j;
    if(!cells[k])cells[k]=1+Math.round(254*matCoverAt(1978.25+i*.5,-2459.75+j*.5));
    return (cells[k]-1)/254;
  };
}
