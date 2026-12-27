import {Vector3} from '../vendor/three.module.js';

const worldStyles = ['normal', 'neon', 'psychedelic'];

// One uniform for the whole scene. The normal weight is implicit. Starting a
// new fade from the visible mix keeps repeated taps continuous in mid-flight.
export function createWorldStyle(reducedMotion) {
  const uniform = {value:new Vector3()};
  const duration = reducedMotion ? .25 : 1.45;
  let selected = 'normal', progress = 1, neon = 0, psychedelic = 0;
  let fromNeon = 0, fromPsychedelic = 0, time = 0;
  function select(id) {
    if (!worldStyles.includes(id) || id === selected) return;
    selected = id;
    fromNeon = neon;
    fromPsychedelic = psychedelic;
    progress = 0;
  }
  function update(dt, visible = true) {
    if (visible && progress < 1) {
      progress = Math.min(1, progress + dt / duration);
      const k = progress * progress * (3 - 2 * progress);
      neon = (1 - k) * fromNeon + (selected === 'neon' ? k : 0);
      psychedelic = (1 - k) * fromPsychedelic + (selected === 'psychedelic' ? k : 0);
    }
    if (visible && !reducedMotion && (neon || psychedelic)) time += dt;
    uniform.value.set(visible ? neon : 0, visible ? psychedelic : 0, time);
  }
  function bind(material, kind) {
    const compile = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + '-world-' + kind;
    material.onBeforeCompile = function(shader, renderer) {
      compile.call(this, shader, renderer);
      shader.uniforms.uWorldStyle = uniform;
      // These materials end in main(). Work in display colours, after each
      // surface's own fog, exposure and weather. Leave cutout alpha intact.
      const end = shader.fragmentShader.lastIndexOf('}');
      shader.fragmentShader = common + (helpers[kind] ?? '') + shader.fragmentShader.slice(0,end) + `
        if (uWorldStyle.x + uWorldStyle.y > 0.) {
          vec3 original = gl_FragColor.rgb;
          float lightness = clamp(dot(original, vec3(.24,.66,.10)), 0., 1.);
          float clock = uWorldStyle.z;
          vec3 neon = vec3(0.), psychedelic = vec3(0.);
          ${finishes[kind]}
          gl_FragColor.rgb = original * max(0., 1. - uWorldStyle.x - uWorldStyle.y)
            + clamp(neon,0.,1.) * uWorldStyle.x + clamp(psychedelic,0.,1.) * uWorldStyle.y;
        }
      }`;
    };
  }
  return {
    select, update, bind,
    get selected() { return selected; },
    cycle() { select(worldStyles[(worldStyles.indexOf(selected) + 1) % worldStyles.length]); },
    status() { return {selected, neon:uniform.value.x, psychedelic:uniform.value.y, time}; },
  };
}

const common = `
  uniform vec3 uWorldStyle;
  vec3 spectrumDye(float phase) {
    vec3 dye = .5 + .5*cos(6.2831853*(phase - vec3(0.,.3333,.6667)));
    return .035 + 1.19*dye*dye + .12*dye;
  }
`;

// Measure a line in pixels on the actual slope, including in the distance.
// Fade sub-pixel cells out before they alias and let the coarser lattice take over.
const grid = `
  float filament(float u, float width) {
    float footprint=max(.000001, fwidth(u));
    float d=abs(fract(u+.5)-.5)/footprint;
    float core=1.-smoothstep(width-.45,width+.45,d);
    return (core+.32*exp(-.66*d))*(1.-smoothstep(.055,.19,footprint));
  }
  float lattice(vec2 p, float interval) {
    return max(filament(p.x/interval,.51),filament(p.y/interval,.51));
  }
`;
const solar = `
  // A fixed bearing above the far end of the lake. The very same disk
  // appears in the reflection, perturbed by the water's animated normals.
  float sunRadius(vec3 direction) {
    return length(direction-normalize(vec3(.766,.115,.643)))/.097;
  }
  vec3 gridSun(vec3 direction, float r) {
    float y=(direction.y-.114)/.097;
    float edge=clamp(fwidth(r)*.62,.006,.25);
    float slot=abs(fract(y*6.1+.5)-.5);
    float gap=.24*(1.-smoothstep(-1.,.48,y));
    float slices=smoothstep(gap-.045,gap+.045,slot);
    vec3 disk=mix(vec3(1.,.035,.48),vec3(1.,.88,.38),smoothstep(-.65,1.1,y));
    vec3 aura=vec3(.69,.074,.33)*exp(-1.05*r*r);
    float arc=1.-smoothstep(0.,2.*edge,abs(r-1.25));
    return aura+.38*arc*vec3(1.,.26,.68)
      + disk*(1.-smoothstep(1.-edge,1.+edge,r))*mix(slices,1.,smoothstep(.14,.48,y));
  }
`;
const helpers = {terrain:grid,sky:solar,lake:solar};

const finishes = {
  terrain:`
    if(uWorldStyle.x>0.){
      vec2 plane=vGroundWorld.xz;
      float elevation=vGroundWorld.y;
      float range=length(vGroundWorld-cameraPosition);
      float distant=smoothstep(1800.,6400.,range);
      float cells=lattice(plane,2.)*(1.-smoothstep(14.,90.,range))
        + lattice(plane,16.)*(1.-smoothstep(140.,750.,range))
        + lattice(plane,128.)*(1.-.64*distant) + lattice(plane,512.)*distant;
      float contour=filament((elevation+1.5)/50.,.68)*(1.-.50*distant)
        + .78*filament((elevation+1.5)/200.,.7)*distant
        + .62*filament((elevation+1.5)/10.,.45)*(1.-smoothstep(140.,1000.,range));
      float current=.5+.5*cos(elevation*.047-clock*.68);
      vec3 base=vec3(.014,.023,.077)+vec3(.032,.126,.27)*lightness*lightness;
      base+=vec3(.064,.018,.14)*max(0.,dot(normalize(vSlopeNormal),vec3(.74,.08,-.66)));
      neon=base+vec3(.03,.48,.98)*cells*.78
        + mix(vec3(.06,.60,.85),vec3(.26,1.,.94),current)*contour;
      neon=mix(neon,vec3(.31,.13,.51),smoothstep(1300.,15500.,range)*.84);
    }
    if(uWorldStyle.y>0.){
      vec2 q=vGroundWorld.xz*.004;
      float flow=sin(q.y+.58*sin(q.x*1.2+clock*.18)+clock*.21);
      float marbling=sin(q.x*1.7+flow*2.3-clock*.22);
      float contour=vGroundWorld.y*.0038+.29*flow+.16*marbling+.065*sin(4.*marbling+q.y*2.4);
      float hue=contour+.046*clock+.32*lightness+.09*vSlopeNormal.x;
      float crest=filament(contour*6.+clock*.09,.84);
      vec3 ink=spectrumDye(hue);
      // Keep the crest bright and carve a shadow into the reverse face,
      // even at orbit height where the original mist softens the relief.
      float flank=dot(normalize(vSlopeNormal),vec3(-.72,.34,-.60));
      float relief=(.18+.63*lightness+.46*lightness*lightness)*(.61+.55*smoothstep(-.20,.67,flank));
      psychedelic=ink*relief+vec3(.075,.01,.18)+.20*crest*spectrumDye(hue+.22);
      psychedelic+=smoothstep(.66,.95,lightness)*.17;
      psychedelic=mix(psychedelic,vec3(.46,.21,.68),.53*smoothstep(2400.,14500.,length(vGroundWorld-cameraPosition)));
    }
  `,
  sky:`
    if(uWorldStyle.x>0.){
      float high=max(.0,ray.y);
      neon=mix(vec3(.018,.012,.085),vec3(.40,.085,.57),exp(-high*8.));
      neon+=vec3(.06,.16,.32)*pow(lightness,4.);
      vec2 cell=ray.xz*146./(1.+high);
      float star=hash21(floor(cell));
      float speck=1.-smoothstep(.0,.31,length(fract(cell)-.5));
      float r=sunRadius(ray);
      neon+=vec3(.68,.88,1.)*speck*smoothstep(.956,.999,star)*smoothstep(.03,.21,high);
      neon*=.21+.79*smoothstep(.96,1.35,r);
      neon+=gridSun(ray,r);
    }
    if(uWorldStyle.y>0.){
      vec2 p=ray.xz/(1.+max(ray.y,0.));
      float tendril=sin(7.*p.x+sin(p.y*5.-clock*.21)*2.+clock*.19);
      float swirl=sin(ray.y*19.+tendril*1.8+clock*.25);
      float h=.67+ray.y*.81+.105*swirl+.11*tendril+.86*(lightness-.73)+clock*.034;
      psychedelic=vec3(.11,.026,.26)+spectrumDye(h)*(.17+.62*lightness)
        +vec3(.37,.38,.29)*smoothstep(.76,.98,lightness);
    }
  `,
  lake:`
    if(uWorldStyle.x>0.){
      float span=clamp(.23+.86*footprint,.23,6.);
      float rim=exp(-max(0.,coast)/span);
      float foam=exp(-max(0.,coast)/(span*3.8));
      neon=vec3(.011,.026,.094)+vec3(.08,.44,.74)*lightness*lightness
        +.65*(1.-ridge)*gridSun(reflected,sunRadius(reflected));
      neon+=vec3(1.,.015,.47)*(.76*foam+1.15*rim)+vec3(.1,.37,.53)*rim;
    }
    if(uWorldStyle.y>0.){
      float ribbon=sin(11.*reflected.x+3.*sin(5.*reflected.z+clock*.21)-clock*.19);
      float hue=.64+.15*ribbon+.14*sin(7.*reflected.y+clock*.33)+.32*(lightness-.42);
      psychedelic=vec3(.033,.052,.23)+spectrumDye(hue)*(.22+.93*lightness)
        +vec3(.26,.72,.68)*exp(-max(0.,coast)/clamp(.55+1.1*footprint,.55,8.));
    }
  `,
  stream:`
    neon=vec3(.09,.005,.21)+vec3(.98,.22,.82)*lightness;
    psychedelic=spectrumDye(.51+lightness*.78+clock*.046)*(.4+lightness)+vec3(.02,.19,.34);
  `,
  plant:`
    neon=vec3(.011,.018,.07)+vec3(.03,.70,.82)*lightness*lightness
      +vec3(.62,.12,.27)*smoothstep(.58,.91,lightness);
    psychedelic=vec3(.055,.008,.18)+spectrumDye(.65+.46*lightness+.046*clock+.57*(original.r-original.g))
      *(.075+1.22*lightness);
  `,
  trail:`
    neon=vec3(.19,.02,.18)+lightness*vec3(1.,.27,.66);
    psychedelic=vec3(.38,.09,.10)+spectrumDye(.06+.35*lightness+.046*clock)*(.4+lightness);
  `,
  stone:`
    neon=vec3(.022,.016,.081)+vec3(.18,.30,.78)*lightness*lightness;
    psychedelic=vec3(.05,.017,.13)+spectrumDye(.56+.62*lightness+.046*clock)*(.19+lightness);
  `,
  player:`
    float rim=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.);
    neon=vec3(.012,.021,.08)+vec3(.04,.92,1.)*(lightness+.68*rim)
      +vec3(.87,.11,.56)*rim;
    psychedelic=vec3(.09,.02,.18)+spectrumDye(.62+.81*lightness+.046*clock)*(.1+lightness)
      +vec3(.29,.51,.45)*rim;
  `,
};
