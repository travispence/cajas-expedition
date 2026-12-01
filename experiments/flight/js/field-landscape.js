import { makeTrailFootprint } from './trail-surface.js';
import * as THREE from '../vendor/three.module.js';

const fieldDir = new URL('../data/field/', import.meta.url);
export const ecosystemNames = ['', 'Páramo grassland', 'Evergreen páramo scrub and grassland',
  'Subnival páramo', 'Upper montane evergreen forest', 'Montane evergreen forest'];

export async function loadFieldLandscape(meta) {
  async function load(file) {
    const response = await fetch(new URL(file, fieldDir));
    if (!response.ok) throw Error('Field data unavailable: ' + file);
    return response;
  }
  const [sites, bytes] = await Promise.all([load('sites.json').then(r => r.json()),
    load('zones.bin').then(r => r.arrayBuffer())]);
  const zones = new Uint8Array(bytes);
  if (zones.length !== meta.nx * meta.ny ||
      sites.grid.join() !== [meta.nx, meta.ny, meta.cell, ...meta.bounds.slice(0, 2)].join()) {
    throw Error('Field data and terrain use different grids.');
  }
  const drainage = sites.drainage;
  if (!drainage) return { ...sites, zones };
  if (drainage.lines.length !== sites.rivers.length + sites.channels.length)
    throw Error('Prepared drainage and mapped reaches do not match.');
  return {...sites, zones, rivers:sites.rivers.map((r,i)=>({...r,line:drainage.lines[i]})),
    channels:drainage.lines.slice(sites.rivers.length), crossings:drainage.crossings};
}

// Keep the layer's original formation names; translate the generic map units.
export function geologyLabel(unit) {
  return ({Glaciar:'Glacial deposits', Diorita:'Diorite', Granodiorita:'Granodiorite'})[unit] || unit;
}

export function nearbyRiver(rivers, x, z) {
  let best = 80 * 80, name = '';
  for (const river of rivers) {
    if (!river.name) continue;
    for (let i = 1; i < river.line.length; i++) {
      const [ax, az] = river.line[i-1], [bx, bz] = river.line[i];
      const dx = bx-ax, dz = bz-az, length2 = dx*dx + dz*dz;
      if (!length2) continue;
      const t = Math.max(0, Math.min(1, ((x-ax)*dx + (z-az)*dz)/length2));
      const distance2 = (x-ax-t*dx)**2 + (z-az-t*dz)**2;
      if (distance2 < best) { best = distance2; name = river.name; }
    }
  }
  return name;
}

// Retain mapped endpoints. Round surveyed polyline corners over a few metres,
// then add a smaller bank-scale bend between them. Both vanish at junctions.
export function streamPath(line, width, ground, noise) {
  const path = ground(...line[0]) >= ground(...line.at(-1)) ? line : [...line].reverse();
  const corners = [path[0]];
  for (let i = 1; i + 1 < path.length; i++) {
    const [x,z] = path[i], [ax,az] = path[i-1], [bx,bz] = path[i+1];
    const a = Math.hypot(x-ax,z-az), b = Math.hypot(bx-x,bz-z);
    if (a < .1 || b < .1) continue;
    const trim = Math.min(width*2, a*.25, b*.25);
    const enter = [x+(ax-x)*trim/a, z+(az-z)*trim/a];
    const exit = [x+(bx-x)*trim/b, z+(bz-z)*trim/b];
    corners.push(enter, [(enter[0]+2*x+exit[0])/4,(enter[1]+2*z+exit[1])/4], exit);
  }
  corners.push(path.at(-1));
  const samples = [corners[0]];
  for (let i = 1; i < corners.length; i++) {
    const [x,z] = corners[i-1], dx = corners[i][0]-x, dz = corners[i][1]-z;
    const length = Math.hypot(dx,dz);
    if (length < .05) continue;
    const steps = Math.ceil(length/7);
    for (let j = 1; j <= steps; j++) {
      const t = j/steps, px = x+dx*t, pz = z+dz*t;
      const bend = (noise(px/34,pz/34)-.5)*2*width*Math.sin(Math.PI*t);
      samples.push([px+bend*dz/length, pz-bend*dx/length]);
    }
  }
  return samples;
}

export function makeStreams(field, ground, water, noise, lakeUniforms, noiseGLSL, inCarvedCell) {
  const positions = [], currents = [], wetSides = [], flowing = [], indices = [], ledges = [];
  const widthBands = new Map();
  // Conservative wet footprint. The extra metre accommodates overhanging blades.
  function reserve(a, b, halfWidth) {
    const width = Math.ceil(2*halfWidth) + 2;
    if (!widthBands.has(width)) widthBands.set(width, {width, lines:[]});
    widthBands.get(width).lines.push([a,b]);
  }
  function reach(line, halfWidth, index) {
    const prepared = field.drainage;
    const points = prepared ? line : streamPath(line, halfWidth, ground, noise);
    const wetland = prepared?.outlets[index]?.type === 'wetland';
    let previous = null, along = 0, lastLedge = -60;
    // A bend has to persist across several metres to expose an inside bar.
    const stations = [0];
    for (let i=1;i<points.length;i++)
      stations.push(stations[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
    let upstream=0, downstream=0, bar=0;
    function section(x,z,sx,sz,width,height,foam,station=along) {
      const last=previous;
      if (last && inCarvedCell && (inCarvedCell(x,z) || inCarvedCell(...last.point))) {
        const steps=Math.ceil(Math.hypot(x-last.point[0],z-last.point[1])/1.25);
        for(let j=1;j<steps;j++) {
          const t=j/steps, mix=(a,b)=>a+(b-a)*t;
          addSection(mix(last.point[0],x),mix(last.point[1],z),mix(last.sx,sx),mix(last.sz,sz),
            mix(last.width,width),mix(last.height,height),mix(last.foam,foam),mix(last.station,station),mix(last.bar,bar));
        }
      }
      addSection(x,z,sx,sz,width,height,foam,station,bar);
    }
    function addSection(x,z,sx,sz,width,height,foam,station,bar) {
      const first = positions.length/3;
      for (const side of [-1,0,1]) {
        const xx = x+side*sx*width, zz = z+side*sz*width;
        positions.push(xx,ground(xx,zz)+height,zz);
        currents.push(side,station,foam);
        // +/-1 is the wetted edge. Beyond it the same terrain ribbon shows gravel.
        wetSides.push(side/(1-Math.max(0,side*bar)));
        flowing.push(1);
      }
      if (previous) {
        // The river is drawn on terrain triangles. Withhold visible current
        // across a rising centre seam, including the approach to an illustrated lip.
        const y = positions[3*(first+1)+1];
        if (y > previous.y + .02) {
          for (let j=0;j<3;j++) flowing[previous.first+j]=flowing[first+j]=0;
        }
        for (let j=0;j<2;j++) {
          const a=previous.first+j, b=first+j;
          indices.push(a,b,a+1, a+1,b,b+1);
        }
        reserve(previous.point,[x,z],Math.max(width,previous.width));
      }
      previous = {first,point:[x,z],width,sx,sz,height,foam,station,bar,y:positions[3*(first+1)+1]};
    }
    for (let i=0;i<points.length;i++) {
      const [x,z]=points[i], [ax,az]=points[Math.max(0,i-1)], [bx,bz]=points[Math.min(points.length-1,i+1)];
      along += Math.hypot(x-ax,z-az);
      if (water(x,z)) { previous=null; continue; }
      const span=Math.hypot(bx-ax,bz-az);
      if (span < .01) continue;
      const tx=(bx-ax)/span, tz=(bz-az)/span;
      const grade=(ground(x-4*tx,z-4*tz)-ground(x+4*tx,z+4*tz))/8;
      const taper = wetland ? .25+.75*Math.min(1,Math.hypot(x-points.at(-1)[0],z-points.at(-1)[1])/18) : 1;
      const width=halfWidth*taper*(.49+1.15*noise(x/40,z/40)+.49*noise(x/11,z/11));
      const window = Math.max(12,width*4);
      while (upstream+1<i && stations[upstream+1]<=along-window) upstream++;
      while (downstream+1<points.length && stations[downstream]<along+window) downstream++;
      const [ux,uz]=points[upstream], [dx,dz]=points[downstream];
      const before=Math.hypot(x-ux,z-uz), after=Math.hypot(dx-x,dz-z);
      bar=0;
      if (before>window*.65 && after>window*.65) {
        const turn=((z-uz)*(dx-x)-(x-ux)*(dz-z))/(before*after);
        const valleyGrade=Math.abs(ground(ux,uz)-ground(dx,dz))/(before+after);
        const gentle=Math.max(0,1-valleyGrade/.075);
        bar=Math.sign(turn)*Math.min(.62,Math.max(0,Math.abs(turn)-.12))*gentle;
      }
      // A short receiving pool lies below a ledge before ordinary riffles resume.
      const belowLedge=along-lastLedge;
      const recovery=lastLedge>=0 ? Math.min(1,Math.max(0,(belowLedge-5)/7)) : 1;
      const rough=Math.max(0,Math.min(.58,(grade-.045)*1.2))*recovery;
      const stepLength=Math.hypot(bx-x,bz-z);
      const lip=grade>.13 && stepLength>2 && along-lastLedge>65 && noise(x/23,z/23)>.54;
      if (lip) {
        const rise=Math.min(.82,.24+grade*.72);
        section(x,z,tz,-tx,width,.12+rise,.68);
        const run=Math.min(.8,stepLength*.3), downX=(bx-x)/stepLength, downZ=(bz-z)/stepLength;
        section(x+downX*run,z+downZ*run,tz,-tx,width*1.06,.13,1,along+run);
        ledges.push({x,z,tx,tz,width,rise});
        lastLedge=along;
      } else section(x,z,tz,-tx,width,.13,rough);
    }
  }
  field.rivers.forEach((river,i)=>reach(river.line, river.name.startsWith('Río') ? 3.1 : 1.9,i));
  field.channels.forEach((line,i)=>reach(line,1.05,i+field.rivers.length));

  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('wetSide',new THREE.Float32BufferAttribute(wetSides,1));
  geometry.setAttribute('flowing',new THREE.Uint8BufferAttribute(flowing,1));
  geometry.setAttribute('current',new THREE.Float32BufferAttribute(currents,3));
  geometry.setIndex(indices);
  const material=new THREE.ShaderMaterial({
    side:THREE.DoubleSide, fog:true, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1,
    uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime:lakeUniforms.uTime,
      uDeep:lakeUniforms.uDeep, uSky:lakeUniforms.uSky},
    vertexShader:`
      attribute float flowing,wetSide;
      attribute vec3 current;
      varying float motion,wet;
      varying vec3 stream, world;
      #include <fog_pars_vertex>
      void main() {
        motion=flowing; wet=wetSide; stream=current; world=(modelMatrix*vec4(position,1.)).xyz;
        vec4 mvPosition=viewMatrix*vec4(world,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      uniform float uTime;
      uniform vec3 uDeep,uSky;
      varying float motion,wet;
      varying vec3 stream,world;
      #include <fog_pars_fragment>
      ${noiseGLSL}
      void main() {
        vec2 p=world.xz;
        float d=distance(cameraPosition,world);
        float detail=1.-smoothstep(.10,1.2,length(fwidth(p)));
        float bank=abs(stream.x)+.15*(n2(p*1.5)-.5)+.055*(n2(p*5.)-.5);
        if (bank>1.) discard;
        float wetEdge=abs(wet)+.09*(n2(p*1.5)-.5);
        float rim=smoothstep(.61,1.,wetEdge);
        float drift=n2(vec2(stream.x*3.7,stream.y*.45-uTime*.32));
        float riffle=n2(vec2(stream.x*14.+drift*2.,stream.y*2.1-uTime*1.1));
        float stillDrift=n2(vec2(stream.x*3.7,stream.y*.45));
        float still=n2(vec2(stream.x*14.+stillDrift*2.,stream.y*2.1));
        drift=mix(stillDrift,drift,motion); riffle=mix(still,riffle,motion);
        float glint=smoothstep(.68,.88,riffle)*detail;
        float fresnel=pow(1.-clamp(abs(cameraPosition.y-world.y)/max(d,.1),0.,1.),2.);
        vec3 bottom=uSky*vec3(.155,.085,.047);
        vec3 pool=mix(mix(bottom,uDeep*.53,.32),uSky,.018+.22*fresnel+.025*drift+.035*glint);
        // A mottled stone bed shows through the shallow margins.
        float stones=n2(p*8.)*.62+n2(p*2.3)*.38;
        vec3 bed=mix(bottom*.72,uSky*vec3(.30,.25,.18),stones);
        vec3 water=mix(pool,bed,rim*.85);
        float broken=smoothstep(.42,.77,riffle+.30*(drift-.5));
        // White tongues stay in uneven rock slots along a drop.
        float slot=abs(sin(wet*5.7+.7*n2(p*.3)));
        float tongue=smoothstep(.32,.91,slot);
        float foam=stream.z*tongue*(.08+.88*broken*detail)*(1.-.78*rim);
        vec3 surface=mix(water,uSky*.95,foam);
        vec3 gravel=uSky*vec3(.52,.44,.34)*(.82+.38*(stones-.35)*detail);
        float dry=smoothstep(.98,1.08,wetEdge);
        gl_FragColor=vec4(mix(surface,gravel,dry),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='Mapped watercourses';
  return {mesh, ledges, contains:makeTrailFootprint([...widthBands.values()])};
}

// Synthesize a quiet loop locally; enable audio only from a player gesture.
export function streamAmbience() {
  let context, gain;
  return {
    unlock() {
      if (!window.AudioContext) return;
      if (!context) {
        context = new AudioContext();
        const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
        const data = buffer.getChannelData(0);
        let previous = 0;
        for (let i = 0; i < data.length; i++) {
          previous = .79 * previous + .21 * (Math.random() * 2 - 1);
          data[i] = previous;
        }
        const source = context.createBufferSource();
        source.buffer = buffer; source.loop = true;
        gain = context.createGain(); gain.gain.value = 0;
        source.connect(gain).connect(context.destination); source.start();
      }
      if (context.state === 'suspended') void context.resume().catch(() => {});
    },
    level(volume) {
      if (gain) gain.gain.setTargetAtTime(volume, context.currentTime, .18);
    },
  };
}
