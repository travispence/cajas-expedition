import * as THREE from '../vendor/three.module.js';

function dataTexture(bytes, width, height) {
  const texture = new THREE.DataTexture(bytes, width, height, THREE.RedFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createLakeSurface(shore, layout, buffer, meta, base, noiseGLSL) {
  const [width, height] = layout.size, count = meta.lakes.length;
  const shoreBytes = width * height;
  if (layout.origins.length !== count || buffer.byteLength !== shoreBytes + count * layout.directions) {
    throw new Error('The water atlas does not match the fitted lake polygons.');
  }
  const banks = dataTexture(new Uint8Array(buffer, 0, shoreBytes), width, height);
  const ridges = dataTexture(new Uint8Array(buffer, shoreBytes), layout.directions, count);
  ridges.wrapS = THREE.RepeatWrapping;
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: {value: 0}, uDeep: {value: new THREE.Color('#154b4c')},
    uSky: {value: new THREE.Color('#adccd0')}, uSun: {value: new THREE.Vector3(-.53, .69, -.49).normalize()},
    uSunStrength: {value: 1}, uRidgeOffset: {value: .5 / layout.directions},
  }]);
  uniforms.uBanks = { value: banks };
  uniforms.uRidges = { value: ridges };
  const material = new THREE.ShaderMaterial({
    uniforms, fog: true, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: `
      attribute vec3 lakeUv;
      varying vec3 vLake,vWorld;
      #include <fog_pars_vertex>
      void main(){
        vec4 world=modelMatrix*vec4(position,1.0);
        vLake=lakeUv; vWorld=world.xyz;
        vec4 mvPosition=viewMatrix*world;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vLake,vWorld;
      uniform float uTime,uSunStrength,uRidgeOffset;
      uniform vec3 uDeep,uSky,uSun;
      uniform sampler2D uBanks,uRidges;
      #include <fog_pars_fragment>
      ${noiseGLSL}
      // Suppress wave frequencies too small to resolve in an airborne view.
      float ripple(float phase){return sin(phase)*(1.0-smoothstep(.45,2.7,fwidth(phase)));}
      void main(){
        vec2 p=vWorld.xz;
        vec3 eye=cameraPosition-vWorld, V=normalize(eye);
        float d=length(eye), gust=n2(p*.009+vec2(uTime*.006,0.0));
        float bank=clamp((texture2D(uBanks,vLake.xy).r*255.0-32.0)/216.0,0.0,1.0);
        float shelf=smoothstep(.02,.99,bank);
        float footprint=max(length(dFdx(p)),length(dFdy(p)));
        float resolved=1.0-smoothstep(.35,2.8,footprint);
        float drift=n2(p*.080+vec2(0.0,uTime*.021));
        vec2 windSpace=vec2(dot(p,vec2(.83,-.55)),dot(p,vec2(.55,.83)));
        float chop=2.0*n2(windSpace*vec2(.31,1.15)+vec2(drift,drift*1.7-uTime*.82))-1.0;
        float capillary=2.0*n2(windSpace*vec2(.72,2.35)+vec2(8.0,drift*.92-uTime*1.39))-1.0;
        float swell=n2(p*vec2(.042,.077)+vec2(uTime*.017,0.0))-.5;
        float shoreWave=ripple(bank*22.0+drift*6.2+gust*3.6-uTime*1.5)*(1.0-smoothstep(.14,.72,bank));
        float wind=.40+.75*gust;
        vec3 N=normalize(vec3((.040*chop*resolved+.026*capillary*resolved+.045*swell)*wind,1.0,
                              (.051*chop*resolved-.020*capillary*resolved+.035*(drift-.5)+.010*shoreWave*resolved)*wind));
        vec3 reflected=reflect(-V,N);
        float azimuth=atan(reflected.x,-reflected.z)/6.2831853+uRidgeOffset;
        float crest=texture2D(uRidges,vec2(azimuth,vLake.z)).r;
        float ridge=1.0-smoothstep(crest-.055,crest+.060,reflected.y);
        float slope=clamp(reflected.y/max(.04,crest),0.0,1.0);
        vec3 reflectedLand=mix(uDeep*.42+uSky*vec3(.115,.136,.118),
                               uSky*vec3(.34,.36,.32),slope);
        vec3 reflectedSky=uSky*mix(.87,.55,smoothstep(.02,.92,reflected.y));
        vec3 reflection=mix(reflectedSky,reflectedLand,ridge);
        float bedTexture=n2(p*.18)*.22+gust*.20;
        vec3 bed=uSky*vec3(.19,.20,.106)*(.70+bedTexture)+uDeep*.32;
        // Let the shallow bed show at the wet edge. The patchy extent follows
        // the baked shore field so it meets the ground even around islands.
        float sediment=n2(p*.53+vec2(7.2,2.8));
        float wetEdge=1.0-smoothstep(.015,.13+.07*sediment,bank);
        vec3 peat=vec3(.107,.105,.063)*(.77+.43*sediment);
        bed=mix(bed,peat,wetEdge*.66);
        vec3 openWater=(uDeep*vec3(.64,.69,.80)+uSky*vec3(.028,.048,.075))*(.89+.20*gust);
        float fresnel=(.10+.74*pow(1.0-clamp(dot(N,V),0.0,1.0),2.65))*(1.0-.55*wetEdge);
        vec3 col=mix(mix(bed,openWater,shelf),reflection,fresnel);
        col+=uSky*.023*max(0.0,shoreWave)*wind*(1.0-smoothstep(65.0,480.0,d));
        float sun=pow(max(dot(N,normalize(V+uSun)),0.0),mix(100.0,220.0,resolved));
        col+=vec3(1.0,.90,.75)*sun*uSunStrength*(.07+.12*resolved)*(.72+.42*gust);
        gl_FragColor=vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const positions = new Float32Array(shore.waterTriangles.length);
  const coordinates = new Float32Array(positions.length);
  const step = meta.cell / layout.spacing;
  for (let i = 0; i < positions.length; i += 3) {
    const x = shore.waterTriangles[i], y = shore.waterTriangles[i + 1];
    const lake = shore.waterLake[Math.floor(i / 9)], [gx, gy, ax, ay] = layout.origins[lake];
    positions[i] = (x - (meta.nx - 1) / 2) * meta.cell;
    positions[i + 1] = shore.waterTriangles[i + 2] - base;
    positions[i + 2] = ((meta.ny - 1) / 2 - y) * meta.cell;
    coordinates[i] = (x * step - gx + ax + .5) / width;
    coordinates[i + 1] = (y * step - gy + ay + .5) / height;
    coordinates[i + 2] = (lake + .5) / count;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('lakeUv', new THREE.BufferAttribute(coordinates, 3));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Mapped Cajas lakes'; mesh.renderOrder = 1;
  return mesh;
}
