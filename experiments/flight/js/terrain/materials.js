import * as T from '../../vendor/three.module.js';
import { peatFunctions, mireBank } from '../hydrology/mire-material.js';

// Install after the landscape's lighting, weather and field materials.
function extend(material, key, apply) {
  const compile = material.onBeforeCompile;
  const cacheKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => cacheKey + '-terrain-' + key;
  material.onBeforeCompile = function(shader, renderer) {
    compile.call(this, shader, renderer);
    apply(shader);
  };
}
function insert(src, anchor, replacement) {
  if (!src.includes(anchor)) throw new Error('Cajas shader changed. Missing ' + anchor);
  return src.replace(anchor, replacement);
}

// Sample the same distance on both sides of a shoreline. Tile borders hold
// one extra pixel of the adjacent field for uninterrupted linear filtering.
export function bankTextures(world, atlas) {
  const { lookup, values, width, height, size, step, side, pitch } = atlas;
  const tiles = new T.DataTexture(lookup, width, height, T.RGFormat);
  const coast = new T.DataTexture(values, size, size, T.RGFormat);
  coast.minFilter = coast.magFilter = T.LinearFilter;
  tiles.needsUpdate = coast.needsUpdate = true;
  const uniforms = {
    uCoastTiles: { value: tiles }, uCoast: { value: coast },
    uCoastOrigin: { value: new T.Vector2((world.width/2-(world.centerX??0)),world.depth/2) },
    uCoastTilesSize: { value: new T.Vector2(width,height) },
    uCoastScale: { value: new T.Vector4(step,side,pitch,size) },
  };
  const source = `
    uniform sampler2D uCoastTiles,uCoast;
    uniform vec2 uCoastOrigin,uCoastTilesSize;
    uniform vec4 uCoastScale;
    vec2 bankDistances(vec2 p) {
      vec2 pixel=(p*vec2(1.,-1.)+uCoastOrigin)/uCoastScale.x;
      vec2 tile=floor(pixel/uCoastScale.y);
      vec2 slot=floor(texture2D(uCoastTiles,(tile+.5)/uCoastTilesSize).rg*255.+.5)-1.;
      if(slot.x<0.) return vec2(16.);
      vec2 uv=(slot*uCoastScale.z+mod(pixel,uCoastScale.y)+1.5)/uCoastScale.w;
      return 16.*(1.-texture2D(uCoast,uv).rg);
    }
  `;
  function add(shader) {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = source + shader.fragmentShader;
  }
  return { add, dispose() { tiles.dispose(); coast.dispose(); } };
}

function shoreline(world, maps) {
  const water = world.waterGroup.getObjectByName('Mapped Cajas lakes');
  extend(water.material, 'shallows', shader => {
    maps.add(shader);
    shader.defines.COAST_ATLAS=1;
  });
}

const shoreSoil = `
  float coast=toBanks.x;
  if(coast<15.){
    float damp=1.-smoothstep(.3,3.2+6.4*broad+3.2*hummock,coast+1.9*(tuft-.5));
    float bare=1.-smoothstep(.24,1.35+2.1*hummock,coast+.86*(tuft-.5));
    vec3 peat=mix(ground,vec3(.088,.107,.052)*(.45+.76*tuft+.32*hummock),.46);
    vec3 silt=mix(vec3(.075,.061,.041),vec3(.23,.195,.132),tuft)*(.58+.48*hummock);
    ground=mix(ground,mix(peat,silt,bare*.76),damp*(.42+.52*smoothstep(25.,88.,groundDistance)));
    ground*=1.-.24*bare;
  }
`;

const streamSoil = `
  if(toBanks.y<15.) {
    float bankEdge=toBanks.y+1.22*(tuft-.5)+2.16*(hummock-.5);
    float lush=1.-smoothstep(.23,3.8+6.*broad+2.8*hummock,bankEdge);
    float damp=1.-smoothstep(.23,1.86+1.66*hummock,bankEdge);
    vec3 sedge=mix(ground*vec3(.71,.94,.81),vec3(.063,.104,.052)*(.58+.75*tuft),.38);
    vec3 stones=mix(vec3(.054,.049,.037),vec3(.126,.129,.099),tuft);
    ground=mix(ground,mix(sedge,stones,damp*.77),lush*(.27+.55*smoothstep(14.,100.,groundDistance)));
  }
`;

const treadAndBanks = `
  vec2 treadSlope=vec2(0.);
  if(vContact>.001 && (vFit.z>.001 || vFit.x>.001)) {
    vec3 baseGround=ground;
    float gritRange=1.-smoothstep(.010,.051,footprint);
    float rough=mix(.5,n2(p*8.3),1.-smoothstep(.045,.135,footprint))
      +.47*mix(.5,n2(p*22.6),gritRange)+.31*n2(p*2.18);
    vec3 grit=texture2D(uStone,p*.83+.047*tuft).rgb;
    float smoothBed=smoothstep(.54,1.14,vFit.z+.36*(hummock-.5)+.12*(rough-.85));
    vec3 peat=mix(vec3(.094,.069,.046),grit*.67,.32+.42*smoothBed);
    ground=mix(ground,peat*(.47+.56*rough),smoothBed*(.8-.43*smoothstep(17.,72.,groundDistance)));
    ground*=1.-.13*vFit.z;
    float wear=vFit.x+(.29*rough+.35*tuft+.36*hummock-.64);
    float fringe=smoothstep(.52,1.3,wear);
    float compact=smoothstep(.89,1.65,wear);
    vec3 dirt=mix(vec3(.162,.095,.046),vec3(.38,.251,.132),.20+.66*hummock);
    vec3 track=mix(dirt,grit*.88,.065+.25*vFit.y);
    track*=(.52+.52*rough)*(.72+.43*compact);
    // Irregular embedded chips with a bright face and a shadowed lip.
    // Fade small details at distance before their edges start to shimmer.
    // Keep the stone scale independent of the interpolated tread type.
    // Wrapping cell IDs keeps the hash precise kilometres from the origin.
    vec2 zone=mat2(.8,.6,-.6,.8)*p*7.1+vec2(.68*tuft+.21*hummock,.28*rough-.37*tuft);
    vec2 cell=mod(floor(zone),vec2(163.,181.));
    float scatter=hash21(cell+12.4);
    vec2 q=fract(zone)-.24-.51*vec2(hash21(cell-5.),hash21(cell+7.6));
    float skew=hash21(cell+23.)-.5;
    float chip=max(abs(q.x-skew*q.y),abs(q.y)*(1.16+.48*skew)+abs(q.x)*.39);
    float size=(.072+.225*pow(hash21(cell-6.2),1.45))*(.85+.44*vFit.y);
    float cluster=step(.66-.40*vFit.y+.28*(tuft-.5),scatter);
    float fleck=(1.-smoothstep(.64*size,size,chip))*cluster;
    vec3 flint=mix(vec3(.129,.112,.079),vec3(.445,.374,.266),hash21(cell+5.));
    vec2 tilt=mat2(.8,-.6,.6,.8)*q/max(.02,size);
    flint*=.67+.61*smoothstep(-.58,.58,dot(tilt,uWeatherSun.xz));
    float rim=cluster*(1.-smoothstep(.80*size,1.45*size,chip));
    float occlusion=rim*(.17-.10*dot(tilt,uWeatherSun.xz));
    track=mix(track*(1.-occlusion*gritRange),flint,fleck*gritRange*.92);
    if(uDetail>.5 && gritRange>.0){
      // Aggregate and stone edges catch raking light. Worn centres are
      // smoother, and the entire finish dies away with the fitted mesh.
      vec3 sand=slopeNoise(p*26.+.63*tuft);
      float abrasion=gritRange*vContact*fringe;
      treadSlope=abrasion*(sand.yz*(.21-.085*compact)-.36*tilt*fleck);
      float coarse=(sand.x-.5)*.54+(grit.g-.17)*1.12;
      float silt=texture2D(uStone,p*1.83+.12*grit.r).g;
      track*=max(.37,1.+gritRange*(coarse+(silt-.16)*1.89));
    }
    track*=1.-.145*(1.-smoothstep(.02,.225,abs(vFit.x-1.54)));
    ground=mix(ground,track,fringe*.94);
    ground=mix(baseGround,ground,vContact);
  }
`;

// Walking detail uses the same near-to-far transition on land and water.
export function blendGround(world, fit, maps) {
  const banks = fit.lakes || fit.streams;
  if (fit.lakes) shoreline(world, maps);
  const detail = fit.trails || fit.streams;
  const material = world.terrainMaterial;
  if (detail) material.defaultAttributeValues.studyFit = [0,0,0,0];
  if (detail || banks) extend(material, 'grade-' + [fit.trails, fit.streams, fit.lakes].join('-'), shader => {
    if (banks) maps.add(shader);
    if (detail) {
      shader.defines.FITTED_WETLANDS=1;
      const fields = 'varying vec3 vFit; varying float vContact;\n';
      shader.vertexShader = 'attribute vec4 studyFit; ' + fields + insert(shader.vertexShader,
        'vGroundWorld=(modelMatrix*vec4(position,1.0)).xyz;', `
          vContact=1.-smoothstep(60.,104.,distance(cameraPosition,position));
          transformed.y-=studyFit.x*(1.-vContact);
          vFit=studyFit.yzw;
          vGroundWorld=(modelMatrix*vec4(transformed,1.0)).xyz;`);
      const normal = '#include <normal_fragment_begin>';
      shader.fragmentShader = fields + insert(shader.fragmentShader, normal, normal + `
        vec3 contactNormal=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
        normal=normalize(mix(normal,contactNormal,.72*vContact*clamp(max(vFit.x*.81,vFit.z),0.,1.))
          -mat3(viewMatrix)*vec3(treadSlope.x,0.,treadSlope.y));`);
    }
    const anchor = 'vec3 slopeN=normalize(vSlopeNormal);';
    shader.fragmentShader = insert(shader.fragmentShader, anchor,
      (banks ? 'vec2 toBanks=groundDistance<2200. ? bankDistances(p) : vec2(16.);' : '') + (fit.lakes ? shoreSoil : '') +
      (fit.streams ? streamSoil : '') + (detail ? treadAndBanks : '') + anchor);
  });
  if (fit.streams && world.streamMesh) extend(world.streamMesh.material, 'apron', shader => {
    shader.vertexShader = 'attribute float studyCut;\n' + insert(shader.vertexShader, 'point=position;', `
      point=position;
      float nearby=1.-smoothstep(60.,104.,distance(cameraPosition,position));
      point.y-=studyCut*nearby+margin*.115*(1.-junction);`);
    shader.fragmentShader = insert(shader.fragmentShader, 'float detail=1.-smoothstep(35.,100.,dist);',
      'float detail=1.-smoothstep(45.,158.,dist);');
    const wetland=!!shader.uniforms.uShoreHabitat;
    if(wetland)shader.fragmentShader=peatFunctions+
      'uniform vec3 uGroundGrid; uniform sampler2D uShoreHabitat;\n'+shader.fragmentShader;
    shader.fragmentShader = insert(shader.fragmentShader, 'gl_FragColor=vec4(surface,1.);', `
      float distanceFade=smoothstep(21.,126.,dist);
      // At flight height, retain wet, asymmetric, broken-up margins.
      // Billow and bars stay in world space, even as the local bank
      // atlas gives way to a coarser bed on the far side of the valley.
      vec4 beach=grain(w*.42);
      float barEdge=edge+.42*(ragged-.5)+.34*(beach.x-.5);
      float mineralEdge=smoothstep(.48,1.,barEdge);
      vec3 reflection=mix(vec3(.135,.255,.22),vec3(.52,.619,.618),.61*ragged+.39*beach.g)*light;
      reflection*=1.-.27*bowl-.12*mineralEdge;
      vec3 stone=mix(vec3(.185,.197,.123),vec3(.42,.43,.29),.48*pattern+.52*beach.b)*light;
      vec3 farStream=mix(reflection,stone,mineralEdge);
      farStream+=light*.59*rapids*(.25+.75*smoothstep(.15,.86,pattern));
      float tuftEdge=smoothstep(.69,1.08,barEdge+.21*(beach.y-.5));
      float marginFade=smoothstep(8.,60.,dist)*tuftEdge;
      surface=mix(surface,farStream,distanceFade*(.67+.21*mineralEdge));
      surface=mix(surface,stone*.88,marginFade*.83);
      surface*=1.-dry*(.14+.18*bank.y)*(1.-distanceFade);
      ${wetland ? mireBank : ''}
      gl_FragColor=vec4(surface,1.);`);
  });
}
