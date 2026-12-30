import { Vector4, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from '../../vendor/three.module.js';

// Share the game's moving light map. Only the primary directional light
// casts a local shadow. Outside its footprint the terrain horizon takes over.
export const shadowVertex = `
  #include <shadowmap_pars_vertex>
  void waterShadowAt(vec3 p) {
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*vec4(p,1.);
    #endif
  }
`;

export const shadowFragment = `
  #include <common>
  #include <packing>
  #include <shadowmap_pars_fragment>
  float waterShadow() {
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      DirectionalLightShadow light=directionalLightShadows[0];
      if(light.shadowIntensity<=0.)return 0.;
      vec4 q=vDirectionalShadowCoord[0];
      vec3 t=q.xyz/q.w;
      if(t.z>1. || t.z<0.)return 0.;
      // getShadow already fades out at the rim of the map.
      return 1.-getShadow(directionalShadowMap[0],
        light.shadowMapSize,light.shadowIntensity,light.shadowBias,light.shadowRadius,q);
    #else
      return 0.;
    #endif
  }
`;

// A short history in game time. Stone impacts get their own slots so a
// passing flock cannot erase a skip. Never retain a wake after a time jump.
const capacity=16;
export function lakeDisturbances() {
  const rings=Array.from({length:capacity},()=>new Vector4());
  const sources=new WeakMap(), hits=[], count={value:0};
  let clock=0,paused=false;
  function add(x,z,y,power) {
    if(paused || !Number.isFinite(x+z+y+power))return;
    if(hits.length===capacity) {
      const i=hits.findIndex(q=>q.power<.5);
      if(i<0 && power<.5)return;
      hits.splice(Math.max(0,i),1);
    }
    hits.push({x,z,y,power,at:clock});
  }
  function trail(source,x,z,y,landing=false) {
    if(paused)return;
    const last=sources.get(source);
    if(last && clock>=last.at && clock-last.at<.48 && !landing)return;
    if(last && Math.hypot(last.x-x,last.z-z)<.12 && last.landing===landing)return;
    add(x,z,y,landing?.48:.19);
    sources.set(source,{x,z,at:clock,landing});
  }
  function update(t,eye,reduced) {
    if(t<clock || reduced || t-clock>2.4)hits.length=0;
    clock=t;paused=reduced;
    let j=0;
    while(hits.length && t-hits[0].at>2.4)hits.shift();
    for(const {x,z,y,power,at} of hits){
      if((x-eye.x)**2+(z-eye.z)**2>55*55 || Math.abs(eye.y-y)>32)continue;
      rings[j++].set(x,z,t-at,power);
    }
    count.value=j;
  }
  return {uniforms:{uRingCount:count,uRings:{value:rings}},add,trail,update,
    // Report a physical impact even if motion preferences hide the waves.
    // Ordinary wakes (including a trout's own ripples) use add directly.
    splash(x,z,y,power){
      add(x,z,y,power);
      this.onSplash?.(x,z,y,power);
    },
  };
}

// Step only through the live rings, and test distance with a plain if. A fixed
// loop with break and continue costs the ground shader a sixth of its speed on
// Apple GPUs, even when no ring is ever drawn.
export const ringGLSL = `
  uniform int uRingCount;
  uniform vec4 uRings[${capacity}];
  vec2 surfaceRings(vec2 p) {
    vec2 delta=vec2(0.);
    for(int i=0;i<uRingCount;i++){
      vec4 ring=uRings[i];
      vec2 r=p-ring.xy;
      float sq=dot(r,r);
      if(sq<=4.){
        float age=ring.z, d=sqrt(sq);
        float front=d-.09-sqrt(age)*mix(.69,1.02,ring.w);
        float power=(1.-smoothstep(.04,2.4,age))*ring.w;
        float packet=exp(-34.*(front+.096)*(front+.096))*sin(front*36.-age*4.);
        delta+=r/max(.003,d)*packet*power*.22;
      }
    }
    return delta;
  }
`;

// Two periodic slope fields. Each combines many oblique waves with a
// random phase. Only the tile is baked. Independent wind-space drift and
// mip filtering keep even the compressed, near-horizontal view stable.
export function waveSlopes() {
  const n=128, fields=new Float32Array(n*n*4);
  let seed=751711;
  const roll=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  const s=new Float64Array(n),c=new Float64Array(n);
  for(let layer=0;layer<2;layer++)for(let j=0;j<46;j++){
    const k=4+Math.floor(roll()*11), l=Math.round(k*(roll()-.5)*(layer?2.5:1.27));
    const phase=roll()*2*Math.PI, scale=.069*k/Math.hypot(k,l);
    for(let x=0;x<n;x++) {
      const angle=phase+2*Math.PI*x*k/n;
      s[x]=Math.sin(angle); c[x]=Math.cos(angle);
    }
    for(let y=0;y<n;y++){
      const a=2*Math.PI*y*l/n,sy=scale*Math.sin(a),cy=scale*Math.cos(a);
      for(let x=0,i=4*n*y+2*layer;x<n;x++,i+=4) {
        const h=s[x]*cy+c[x]*sy;
        fields[i]+=h;
        fields[i+1]+=h*l/k;
      }
    }
  }
  const bytes=Uint8Array.from(fields,v=>Math.round(Math.min(255,Math.max(0,127.5+127.5*v))));
  const map=new DataTexture(bytes,n,n);
  map.wrapS=map.wrapT=RepeatWrapping;
  map.minFilter=LinearMipmapLinearFilter;
  map.magFilter=LinearFilter;
  // Oblique lakes routinely cover many more texels along the line
  // of sight than across it. Preserve the short cross-wind crests.
  map.anisotropy=4;
  map.generateMipmaps=map.needsUpdate=true;
  return map;
}

// Shared mineral grain, crust and dark wet foot on the shore and the river.
export function shadeShingle(shader,stone,grain){
  const vary='varying vec3 vShingle; varying float vCap;\n';
  shader.vertexShader=vary+shader.vertexShader;
  shader.uniforms.uStone=stone;
  shader.uniforms.uGrains=grain;
  shader.fragmentShader=vary+'uniform sampler2D uStone,uGrains;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 uv=vShingle.xz+vShingle.y*vec2(.58,.38);
    vec3 mineral=texture2D(uStone,uv*.88).rgb;
    float patina=texture2D(uGrains,uv*6.7/256.).b;
    float fleck=texture2D(uGrains,uv*41./256.).r;
    float crust=smoothstep(.47,.77,.59*patina+.31*fleck+.22*vCap);
    diffuseColor.rgb*=.38+1.56*mineral+.35*fleck;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.185,.198,.083)*(.61+.58*fleck),crust*.82);
    diffuseColor.rgb*=.48+.55*smoothstep(-.27,.45,vCap);
  `);
}
