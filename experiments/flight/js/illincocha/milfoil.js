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

// Three lakeUv components are already assigned by createLakeSurface. Use
// the actual atlas row, so a second lake at the same elevation is unaffected.
export const milfoilGLSL=`
  uniform float uMilfoilRow;
  vec3 floatingBeds(vec3 water,vec2 p,float footprint,float light,vec2 slope) {
    vec2 q=p-vec2(2117.,-2307.);
    float lane=q.y-4.5*sin(.085*q.x)+.009*q.x*q.x;
    float pool=max(0.,1.-q.x*q.x/650.-lane*lane/125.);
    float fold=sin(.123*q.x+.053*q.y)+.78*sin(.094*q.y-.067*q.x)+.51*sin(.31*q.y+.163*q.x);
    float edge=.36*sin(.88*q.x-.65*q.y)+.23*sin(1.18*q.y+.33*q.x);
    float bed=.64+.34*(fold+edge)-1.28*pool;
    // Separate the feathered, submerged layer from islands of emerging tips.
    float lace=n2(q*1.5+2.*slope)*.6+n2(q*5.2)*.4;
    float tips=mix(.5,n2(vec2(14.,20.)*q+lace*3.),1.-smoothstep(.03,.24,footprint));
    float wiggle=n2(q*.23+vec2(4.8,0.));
    float coverage=bed+.91*(lace-.5)+.67*(tips-.5)+.37*(wiggle-.5);
    vec3 deep=vec3(.022,.062,.036);
    vec3 leaf=mix(vec3(.058,.107,.028),vec3(.178,.211,.055),wiggle);
    vec3 point=mix(vec3(.33,.23,.066),vec3(.19,.047,.019),smoothstep(.46,.73,n2(q*.81)));
    vec3 herb=mix(leaf,point,smoothstep(.56,.89,tips)*.9);
    herb*=.65+.66*lace;
    vec3 daylight=mix(.35*uSky,vec3(1.08,.99,.85),min(1.,light));
    vec3 hue=mix(deep,herb,smoothstep(.39,.97,coverage));
    return mix(water,hue*daylight,(.29+.58*smoothstep(.28,.87,coverage))*smoothstep(.02,.50,coverage));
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
