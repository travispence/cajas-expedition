import { channelField, settlePools, fitMouth, wetlandApproach } from './hydrology/channel.js';
import { naturalChannel } from './terrain/contact.js';
import { riverClimate } from './after-rain/reach-weather.js';
import { freezeStatic } from './alpine-light.js';
import { joinStreamTriangles, roundConfluenceBanks } from './stream-junctions.js';
import { decodeFieldSites } from './field-binary.js';
import { makeTrailFootprint } from './trail-surface.js';
import * as THREE from '../vendor/three.module.js';

const fieldDir = new URL('../data/field/', import.meta.url);
export const ecosystemNames = ['', 'Páramo grassland', 'Evergreen páramo scrub and grassland',
  'Subnival páramo', 'Upper montane evergreen forest', 'Montane evergreen forest'];

export function prefetchFieldLandscape() {
  const load = file => fetch(new URL(file, fieldDir)).then(r => {
    if (!r.ok) throw Error('Field data unavailable: ' + file);
    return r;
  });
  return Promise.all([
    load('sites.bin').then(r => r.arrayBuffer()).then(decodeFieldSites),
    load('zones.bin').then(r => r.arrayBuffer()),
  ]);
}

export async function loadFieldLandscape(meta, prefetched) {
  const [sites, bytes] = await (prefetched ?? prefetchFieldLandscape());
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

// Prepared stations may predate rounding of the lake polygons. Split
// only the segments crossing today's water mask. Keep wet stations as
// separators so the mesh never takes a shortcut across a lake.
export function fitLakeContacts(line, water) {
  const points = [], wet = [];
  for (const p of line) {
    const inside = Boolean(water(...p));
    if (points.length && inside !== wet.at(-1)) {
      const last = points.at(-1);
      const bank = inside ? last : p;
      let dry = bank, lake = inside ? p : last;
      while (Math.hypot(lake[0]-dry[0],lake[1]-dry[1]) > .00025) {
        const mid = [(dry[0]+lake[0])/2, (dry[1]+lake[1])/2];
        if (water(...mid)) lake = mid;
        else dry = mid;
      }
      if (Math.hypot(bank[0]-dry[0],bank[1]-dry[1]) > .02) {
        points.push(dry);
        wet.push(false);
      }
    }
    points.push(p);
    wet.push(inside);
  }
  return {points, wet};
}

export function makeStreams(field, ground, water, noise, lakeUniforms, noiseGLSL, inCarvedCell, toreadoraPilot=true, mappedReaches=new Map(), surface=null, cover, fitWidth, wetlands) {
  const climate=riverClimate(field,ground,water,cover), responses=[];
  const positions = [], currents = [], wetSides = [], flowing = [], indices = [], ledges = [], gravelBars = [];
  const margin=[], bankIndices=[], widenedRows=new Set();
  const bankGrades=[], bedrock=[], rockMargins=[], fittedBanks=new Set();
  const widthBands = new Map(), cutbank = [], lakeJoins = [];
  // Conservative wet footprint. The extra metre accommodates overhanging blades.
  function reserve(a, b, halfWidth) {
    const width = Math.ceil(2*halfWidth) + 2;
    if (!widthBands.has(width)) widthBands.set(width, {width, lines:[]});
    widthBands.get(width).lines.push([a,b]);
  }
  function bankRun(drop,grade) {
    if(drop<=.012)return 0;
    const hillside=Math.max(0,Math.min(1,(grade-.08)/.2));
    return Math.min(1.2,drop*(.62+2.4*hillside));
  }
  function reach(line, halfWidth, index) {
    const patches=[...mappedReaches.values()].filter(p=>p.index===index);
    const patchBetween=(a,b)=>patches.find(p=>p.start<=b && p.start+p.length>=a);
    const course=patches.find(p=>p.course)?.course;
    // Adjacent profile windows can describe a single run. Fade the material
    // at its ends so the current continues through interior sampling boundaries.
    const runs=[];
    for(const [lo,hi,kind] of course?.bands ?? []) {
      if(kind!=='run')continue;
      const previousRun=runs.at(-1);
      if(previousRun?.[1]===lo)previousRun[1]=hi;
      else runs.push([lo,hi]);
    }
    const prepared = field.drainage;
    const source = prepared
      ? wetlandApproach(line,prepared.outlets?.[index],ground,water,prepared.crossings)
      : streamPath(line,halfWidth,ground,noise);
    const {points, wet} = fitLakeContacts(source, water);
    const toreadora=toreadoraPilot && index===235 && points[0][0]===2273.5 && points[0][1]===-2739.1;
    const inCourse=station=>course && station>=course.entry && station<=course.bands.at(-1)[1]+.01;
    const wetland = prepared?.outlets?.[index]?.type === 'wetland';
    const floodplain=wetlands && !patches.length && !toreadora;
    // Where a feeder is intercepted by a larger river, the separate
    // downstream slough still starts at its original wetland or spring.
    const slough=floodplain && springs.has(index);
    let previous = null, along = 0, lastLedge = -60;
    // A bend has to persist across several metres to expose an inside bar.
    const stations = [0];
    for (let i=1;i<points.length;i++)
      stations.push(stations[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
    const response=climate.classify(points,index,stations,source);
    // Only the meadow bend featured in the gravel-bar walking view.
    const bendIndex=points.findIndex(([x,z])=>Math.abs(x-5860.30)<.1 && Math.abs(z-2905.04)<.1);
    let upstream=0, downstream=0, bar=0, lastBar=-200;
    function section(x,z,sx,sz,width,foam,grade,station=along) {
      const last=previous;
      if (last) {
        const carved=inCarvedCell && (inCarvedCell(x,z) || inCarvedCell(...last.point));
        const crossGrade=Math.abs(ground(x+sx,z+sz)-ground(x-sx,z-sz))/2;
        const hillside=Math.max(grade,crossGrade,bankGrades[last.first/5])>.12;
        const dx=x-last.point[0],dz=z-last.point[1],length=Math.hypot(dx,dz);
        const local=patchBetween(last.station,station);
        const corridor=inCourse(station) || inCourse(last.station);
        const open=fitWidth && bendIndex<0 && naturalChannel(x,z)>.99 && !toreadora;
        const spacing=local ? .30 : corridor ? .65 : toreadora ? 1 : carved ? 1.25 : hillside ? 2 : open ? (floodplain && wetlands.at(x,z)>.34 ? 1.65 : 3.3) : Infinity;
        const steps=Math.ceil(length/spacing);
        // Use the cross-section tangents to round steep turns between surveyed
        // stations. Keep the curve in a narrow corridor around the fitted bed.
        const limit=carved ? .22 : Math.min(.9,.45*last.width,.45*width);
        const curved=(hillside || open) && !widenedRows.has(last.first+1) && bendIndex<0 && foam<.65 && last.foam<.65;
        const normalX=length ? -dz/length : 0,normalZ=length ? dx/length : 0;
        const startBend=length*(-last.sz*normalX+last.sx*normalZ);
        const endBend=length*(-sz*normalX+sx*normalZ);
        const scale=curved && !local && !corridor ? Math.min(1,4*limit/(Math.abs(startBend)+Math.abs(endBend)||1)) : 0;
        for(let j=1;j<steps;j++) {
          const t=j/steps, mix=(a,b)=>a+(b-a)*t;
          const offset=scale*t*(1-t)*((1-t)*startBend-t*endBend);
          addSection(mix(last.point[0],x)+normalX*offset,mix(last.point[1],z)+normalZ*offset,mix(last.sx,sx),mix(last.sz,sz),
            mix(last.width,width),mix(last.foam,foam),mix(last.station,station),mix(last.bar,bar),grade);
        }
      }
      addSection(x,z,sx,sz,width,foam,station,bar,grade);
    }
    function addSection(x,z,sx,sz,width,foam,station,bar,grade) {
      const normalLength=Math.hypot(sx,sz);
      if(normalLength>.0001) { sx/=normalLength; sz/=normalLength; }
      // The open boulder run alternates turbulent slots with deeper, dark glides.
      // Drive the contrast with the local descent and break up the white tongues
      // across the reach at metre scale. The bank and the lake still set its level.
      if (toreadora && foam<.65) {
        const falling=Math.max(0,(ground(x+sz,z-sx)-ground(x-sz,z+sx))/2);
        const band=noise(x*.17,z*.17);
        const pocket=Math.max(0,Math.min(1,(band-.24)/.48));
        foam=Math.min(.94,Math.max(0,(falling-.042)*4.8))*pocket*pocket;
      }
      const pilot=patchBetween(station,station);
      const s=pilot ? station-pilot.start : 0;
      const blend=pilot?.fade(s) ?? 0;
      if(blend) {
        foam+=(pilot.foam(s)-foam)*blend;
        bar+=(pilot.bar(s)-bar)*blend;
      }
      const run=course && runs.find(([lo,hi])=>station>=lo && station<hi);
      const runWeight=run ? Math.min(1,(station-run[0])/3,(run[1]-station)/3) : 0;
      if(runWeight)foam+=(Math.min(.34,Math.max(0,grade)*1.5)-foam)*runWeight;
      const mineral=pilot?.stairs ? (toreadora ? 1 : 0)+(toreadora ? 1 : 2)*blend :
        toreadora ? 1 : -Math.max(blend,runWeight*.75);
      const first = positions.length/3;
      const kind=response(station);
      responses.push(kind,kind,kind,kind,kind);
      if(blend && (pilot.course || pilot.replaces))fittedBanks.add(first+1);
      const distance=bendIndex<0 ? Infinity : Math.abs(station-stations[bendIndex]);
      const retreat=distance<21 ? 6.9*Math.cos(distance*Math.PI/42)**2 : 0;
      const bed=retreat ? ground(x-sx*width,z-sz*width) : 0;
      if (retreat) {
        widenedRows.add(first+1);
        cutbank.push({x:x-sx*(width+retreat),z:z-sz*(width+retreat),nx:-sx,nz:-sz,bed,retreat,station});
      }
      const centerBed=ground(x,z);
      const crossSlope=Math.abs(ground(x+sx,z+sz)-ground(x-sx,z-sz))/2;
      bankGrades.push(Math.max(grade,crossSlope));
      // A few centimetres keep ordinary water visible over the triangulated bed.
      // The surveyed slope supplies the fall across each rocky sill.
      const depth=toreadora ? .085 : inCourse(station) ? .06 : .035;
      const shallow=toreadora ? -.034 : -.008, deep=toreadora ? -.17 : -.095;
      let level=centerBed+depth;
      if(blend)level+=(pilot.level(s)-level)*blend;
      const banks=[];
      const mire=floodplain && !retreat && crossSlope<.08 && grade<.10
        ? Math.max(0,Math.min(1,(wetlands.at(x,z)-.23)*1.88))*naturalChannel(x,z) : 0;
      for (const side of [-1,0,1]) {
        const cut=side===-1 && retreat>0;
        const span=width+(cut ? retreat : 0);
        const nx=side*sx,nz=side*sz;
        let edge=span;
        // Stop at rising ground or at a hanging edge on a cross-slope. The
        // meadow trial already has a fitted toe on its excavated side.
        if(side && !cut) {
          let last=0;
          for(let k=1;k<=4;k++) {
            const d=span*k/4, diff=ground(x+nx*d,z+nz*d)-level;
            if(diff>shallow || diff<deep) {
              let lo=last,hi=d;
              for(let j=0;j<5;j++) {
                const mid=(lo+hi)/2,h=ground(x+nx*mid,z+nz*mid)-level;
                if(h>shallow || h<deep)hi=mid;else lo=mid;
              }
              edge=lo;break;
            }
            last=d;
          }
        }
        // A few centimetres of centreline clearance can otherwise collapse both
        // banks to zero on a cross-slope and leave holes between mapped stations.
        if(inCourse(station) && side)edge=Math.max(edge,.30);
        if(blend && !cut)edge+=(pilot.width(s)-edge)*blend;
        if (fitWidth && side && !cut && !toreadora && !blend && !inCourse(station)) {
          edge = fitWidth(x,z,side,edge,span,crossSlope);
        }
        // Let a peat shelf protrude over one bank, then the other.
        // Narrow the actual channel, so the cut and boots match the
        // grass above the water. Keep a wet central thread throughout.
        if(mire && side && edge>.27){
          const mat=noise((x+nx*edge)*.21+side*4.2,(z+nz*edge)*.21);
          const lobe=Math.min(1,Math.max(0,(mat-.23)*1.74));
          edge-=(edge-.27)*mire*(.53*lobe*lobe+.079);
        }
        const xx=x+nx*edge, zz=z+nz*edge;
        const edgeLevel=blend ? level+blend*(pilot.surface(s,side)-pilot.level(s)) : level;
        positions.push(xx,edgeLevel,zz);
        if(side)banks.push({x:xx,z:zz,nx,nz,cut,level:edgeLevel});
        currents.push(side,station,foam);
        // +/-1 is the wetted edge. Beyond it the same terrain ribbon shows gravel.
        wetSides.push(side/(1-Math.max(0,side*bar)));
        flowing.push(1);margin.push(0);bedrock.push(mineral);
      }
      // A short strip of damp substrate joins the waterline to the lower bank.
      // Put all bank faces after the water in the union so a tributary always
      // takes precedence over a bank apron at its mouth.
      const apron=banks.map((p,j)=>{
        const side=j===0?-1:1, id=positions.length/3;
        const bankGround=(xx,zz)=>{
          const old=ground(xx,zz);
          if(!blend || !(pilot.course || pilot.replaces))return old;
          const hit=pilot.project(xx,zz);
          return pilot.terrain(hit.station,hit.cross,old);
        };
        const drop=p.level-bankGround(p.x,p.z);
        const run=p.cut ? 0 : toreadora ? .45+.65*noise(x*.28+side,z*.28) : bankRun(drop,bankGrades[first/5]);
        const xx=p.x+p.nx*run,zz=p.z+p.nz*run;
        positions.push(xx,run ? bankGround(xx,zz)+(toreadora ? .012 : -.012) : p.level,zz);
        currents.push(side,station,0);wetSides.push(side);flowing.push(0);margin.push(1);bedrock.push(mineral);
        return id;
      });
      const wetWidth=Math.max(width,blend ? (pilot.clearance?.(s)??pilot.width(s))*blend : 0)+retreat/2;
      if (previous) {
        // The current mask is calculated after settling and welding.
        // A rising raw station can belong to a level pool by then.
        // The ford draws its own changing shoreline. Retain the vegetation
        // exclusion under it, but omit both the static water and its apron.
        if (!pilot?.replaces?.(s-(station-previous.station)/2)) {
          for (let j=0;j<2;j++) {
            const a=previous.first+j, b=first+j;
            indices.push(a,b,a+1, a+1,b,b+1);
          }
          for(let j=0;j<2;j++) {
            const a=previous.first+2*j,b=first+2*j,c=previous.apron[j],d=apron[j];
            bankIndices.push(a,b,c,c,b,d);
          }
        }
        // Shift the wet footprint toward the cut without clearing the gravel bank.
        reserve(previous.wetCenter,[x-sx*retreat/2,z-sz*retreat/2],Math.max(wetWidth,previous.wetWidth));
      }
      previous = {first,apron,wetCenter:[x-sx*retreat/2,z-sz*retreat/2],wetWidth,point:[x,z],width,sx,sz,foam,station,bar};
    }
    for (let i=0;i<points.length;i++) {
      const [x,z]=points[i], [ax,az]=points[Math.max(0,i-1)], [bx,bz]=points[Math.min(points.length-1,i+1)];
      along += Math.hypot(x-ax,z-az);
      if (wet[i]) { previous=null; continue; }
      const span=Math.hypot(bx-ax,bz-az);
      if (span < .01) continue;
      let tx=(bx-ax)/span, tz=(bz-az)/span;
      if(inCourse(along)) {
        // Equal weight on the incoming and outgoing unit tangents keeps a
        // hairpin's cross-section across the water even on unequal length legs.
        const before=Math.hypot(x-ax,z-az),after=Math.hypot(bx-x,bz-z);
        if(before>.01 && after>.01) {
          const dx=(x-ax)/before+(bx-x)/after,dz=(z-az)/before+(bz-z)/after;
          const norm=Math.hypot(dx,dz);
          if(norm>.01){tx=dx/norm;tz=dz/norm;}
        }
      }
      const grade=(ground(x-4*tx,z-4*tz)-ground(x+4*tx,z+4*tz))/8;
      let taper = wetland ? .012+.988*Math.min(1,(stations.at(-1)-along)/20) : 1;
      if(slough)taper*=.11+.89*Math.min(1,along/14);
      const width=halfWidth*taper*(.49+1.15*noise(x/40,z/40)+.49*noise(x/11,z/11));
      if (toreadora && grade>.075 && noise(x*.12,z*.12)>.46) {
        const side=noise(x*.35,z*.35)>.5 ? 1 : -1;
        const across=side*width*(.60+.55*noise(x*.5,z*.5));
        rockMargins.push({x:x+tz*across,z:z-tx*across,tx,tz,grade,side});
      }
      // Clusters of wet slabs break up broad rock slides. Choose them
      // in world metres, keeping the surveyed crossings and lake toes free.
      if (fitWidth && !toreadora && !inCourse(along) && !patchBetween(along-6,along+6) &&
          grade>.34 && width>1 && !wet[i-1] && !wet[i+1] && along-lastLedge>9 &&
          noise(x*.238,z*.238)>.62) {
        const side=noise(x*.57,z*.31)>.5 ? 1 : -1;
        const cross=side*width*(.29+.52*noise(z*.42,x*.73));
        rockMargins.push({x:x+tz*cross,z:z-tx*cross,tx,tz,grade,side});
      }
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
      if (Math.abs(bar) > .13 && along-lastBar > 145) {
        // bar is signed toward the inside of a gently graded bend. Place the
        // candidates just above the fitted wet margin and check that margin again in world.
        const offset = Math.sign(bar)*(width+2.6);
        gravelBars.push({x:x+tz*offset, z:z-tx*offset, tx,tz, side:Math.sign(bar), width});
        lastBar=along;
      }
      // A short receiving pool lies below a ledge before ordinary riffles resume.
      const belowLedge=along-lastLedge;
      const recovery=lastLedge>=0 ? Math.min(1,Math.max(0,(belowLedge-5)/7)) : 1;
      const rough=Math.max(0,Math.min(.58,(grade-.045)*1.2))*recovery;
      const stepLength=Math.hypot(bx-x,bz-z);
      const lip=!wet[i-1] && !wet[i+1] && !inCourse(along) && !patchBetween(along-1,along+1) && grade>.13 && stepLength>2 && along-lastLedge>65 && noise(x/23,z/23)>.54;
      if (lip) {
        const rise=Math.min(.82,.24+grade*.72);
        section(x,z,tz,-tx,width,.68,Math.abs(grade));
        const run=Math.min(.8,stepLength*.3), downX=(bx-x)/stepLength, downZ=(bz-z)/stepLength;
        section(x+downX*run,z+downZ*run,tz,-tx,width*1.06,1,Math.abs(grade),along+run);
        ledges.push({x,z,tx,tz,width,rise});
        lastLedge=along;
      } else section(x,z,tz,-tx,width,rough,Math.abs(grade));
      if (wet[i-1] || wet[i+1]) {
        const inflow = !!wet[i+1], sign = inflow ? 1 : -1;
        lakeJoins.push({x,z,level:ground(...points[i+sign]),inflow,
          dx:tx*sign,dz:tz*sign,center:previous.first+1,index});
      }
    }
  }
  const lines=[...field.rivers.map(r=>r.line),...field.channels];
  const springs=field.drainage?.springs??new Set();
  const visited=new Set();
  function addReach(i) {
    if(visited.has(i))return;
    visited.add(i);
    const outlet=field.drainage?.outlets?.[i];
    if(outlet?.type==='stream' && Number.isInteger(outlet.target))addReach(outlet.target);
    if(!lines[i]?.length)return;
    const river=field.rivers[i];
    reach(lines[i],river ? (river.name.startsWith('Río') ? 3.1 : 1.9) : 1.05,i);
  }
  lines.forEach((_,i)=>addReach(i));

  const sections=positions.length/15;
  if(fitWidth) {
    settlePools(positions,indices,bedrock,(x,z)=>naturalChannel(x,z)<1);
  }
  // Fit a gradual contraction on either side of a constriction. An isolated
  // flat terrain sample should not open a wide triangular bay on a steep run.
  function bankWidth(center,side) {
    const c=3*center,e=3*(center+side);
    return Math.hypot(positions[e]-positions[c],positions[e+2]-positions[c+2]);
  }
  function narrowBank(center,side,width) {
    if(fittedBanks.has(center))return;
    const c=3*center,e=3*(center+side);
    const dx=positions[e]-positions[c],dz=positions[e+2]-positions[c+2],span=Math.hypot(dx,dz);
    if(span<=width || (side===-1 && widenedRows.has(center)))return;
    const nx=dx/span,nz=dz/span;
    const xx=positions[c]+nx*width,zz=positions[c+2]+nz*width;
    positions[e]=xx;positions[e+2]=zz;
    const outer=3*(center+(side===-1?2:3)),level=positions[c+1];
    const drop=level-ground(xx,zz);
    const run=bedrock[center]>.01 ? .45+.65*noise(xx*.28+side,zz*.28) : bankRun(drop,bankGrades[(center-1)/5]);
    positions[outer]=xx+nx*run;positions[outer+2]=zz+nz*run;
    positions[outer+1]=run ? ground(positions[outer],positions[outer+2])+(bedrock[center]>.01 ? .012 : -.012) : level;
  }
  function taper(from,to) {
    const dx=positions[3*to]-positions[3*from],dz=positions[3*to+2]-positions[3*from+2];
    const allowance=.4*Math.hypot(dx,dz);
    for(const side of [-1,1])narrowBank(to,side,bankWidth(from,side)+allowance);
  }
  for(let i=0;i<indices.length;i+=12)taper(indices[i]+1,indices[i+1]+1);
  for(let i=indices.length-12;i>=0;i-=12)taper(indices[i+1]+1,indices[i]+1);

  // Round width peaks within the fitted shoreline. Measure on each side in
  // metres so short stations at cascades do not disproportionately pull a bank.
  // Read each width before changing its neighbours to keep both directions alike.
  for(const side of [-1,1]) {
    const widths=Float32Array.from({length:sections},(_,row)=>bankWidth(5*row+1,side));
    for(let i=12;i<indices.length;i+=12) {
      const a=indices[i-12]+1,b=indices[i]+1,c=indices[i+1]+1;
      if(indices[i-11]+1!==b || widenedRows.has(b) || currents[3*b+2]>=.65)continue;
      const strength=Math.min(1,(bankGrades[(b-1)/5]-.08)/.16);
      if(strength<=0)continue;
      const before=currents[3*b+1]-currents[3*a+1],after=currents[3*c+1]-currents[3*b+1];
      if(before<=0 || after<=0)continue;
      const left=widths[(a-1)/5],mid=widths[(b-1)/5],right=widths[(c-1)/5];
      const chord=(left*after+right*before)/(before+after);
      if(chord<mid)narrowBank(b,side,mid+.65*strength*(chord-mid));
    }
  }

  for (const site of lakeJoins) {
    site.width = bankWidth(site.center,-1) + bankWidth(site.center,1);
    fitMouth(site,positions,water,ground);
    // Lose the artificial bed clearance at the last row. Keep a few
    // millimetres over the terrain and never push a bank below its bed.
    let highest=site.level;
    for (let k=3*site.center-3;k<=3*site.center+3;k+=3)
      highest=Math.max(highest,ground(positions[k],positions[k+2]));
    const level=Math.min(positions[3*site.center+1],highest+.006);
    for (let k=3*site.center-3;k<=3*site.center+3;k+=3) positions[k+1]=level;
  }

  // Give the exposed downhill bank a rounded shoulder and a soft toe where
  // it meets the hillside. Share shoulder vertices between adjacent faces.
  const profiles=(surface || fitWidth || field.drainage?.shoreContacts) && channelField(positions,indices,wetSides,flowing);
  const shoulders=new Map(),roundedBanks=[];
  function shoulder(edge,toe) {
    if(shoulders.has(edge))return shoulders.get(edge);
    const row=Math.floor(edge/5);
    if(fittedBanks.has(row*5+1) || bankGrades[row]<.12 || positions[3*edge+1]-positions[3*toe+1]<.09)return toe;
    const mix=(k,t)=>positions[3*edge+k]*(1-t)+positions[3*toe+k]*t;
    const id=positions.length/3,x=mix(0,.58),z=mix(2,.58);
    const y=Math.max(ground(x,z),mix(1,.78));
    positions.push(x,y,z);
    profiles?.interpolate(id,edge,toe,.58);
    responses.push(responses[edge]);
    currents.push(currents[3*edge],currents[3*edge+1],0);
    wetSides.push(wetSides[toe]);flowing.push(0);margin.push(.58);bedrock.push(bedrock[edge]);
    shoulders.set(edge,id);
    return id;
  }
  for(let i=0;i<bankIndices.length;i+=6) {
    const a=bankIndices[i],b=bankIndices[i+1],c=bankIndices[i+2],d=bankIndices[i+5];
    const u=shoulder(a,c),v=shoulder(b,d);
    roundedBanks.push(a,b,u,u,b,v);
    if(u!==c)roundedBanks.push(c,u,v);
    if(v!==d)roundedBanks.push(c,v,d);
  }

  // At a shared mouth the old banks are submerged. Fade their gravel and
  // dark rim together on both sheets using distance in world coordinates.
  const mouths=new Map(),binSize=24;
  for(const [i,outlet] of (field.drainage?.outlets??[]).entries()) {
    if(outlet.type!=='stream' || !lines[i].length)continue;
    const [x,z]=lines[i].at(-1);
    for(let u=Math.floor((x-12)/binSize);u<=Math.floor((x+12)/binSize);u++)
      for(let v=Math.floor((z-12)/binSize);v<=Math.floor((z+12)/binSize);v++) {
        const key=u+65536*v;
        if(!mouths.has(key))mouths.set(key,[]);
        mouths.get(key).push([x,z]);
      }
  }
  const junction=[];
  for(let i=0;i<positions.length;i+=3) {
    const x=positions[i],z=positions[i+2];
    const sites=mouths.get(Math.floor(x/binSize)+65536*Math.floor(z/binSize));
    let blend=0;
    if(sites)for(const [a,b] of sites)blend=Math.max(blend,Math.min(1,(12-Math.hypot(x-a,z-b))/6));
    junction.push(blend);
    wetSides[i/3]*=1-blend;
  }
  // As at a tributary junction, the receiving sheet fixes the stage.
  for (const site of lakeJoins) junction[site.center]=1;
  // Use the positions that both renderers can actually represent.
  for(let i=0;i<positions.length;i++)positions[i]=Math.fround(positions[i]);
  function interpolate(a,b,t) {
    const id=positions.length/3;
    profiles?.interpolate(id,a,b,t);
    responses.push(responses[t<.5?a:b]);
    for(const attr of [positions,currents])for(let k=0;k<3;k++)
      attr.push(attr[3*a+k]+t*(attr[3*b+k]-attr[3*a+k]));
    for(const attr of [wetSides,margin,flowing,junction,bedrock])attr.push(attr[a]+t*(attr[b]-attr[a]));
    return id;
  }
  const pool=roundConfluenceBanks(positions,indices.concat(roundedBanks),interpolate,margin,ground);
  const joined=joinStreamTriangles(positions,pool,interpolate);
  // A welded mouth can expose a locally rising edge even when its original
  // row descended. Apply the same current rule to those final triangles.
  for(let i=0;i<joined.length;i+=3)for(let k=0;k<3;k++) {
    const a=joined[i+k],b=joined[i+(k+1)%3];
    if(margin[a] || margin[b])continue;
    const [lo,hi]=currents[3*a+1]<currents[3*b+1] ? [a,b] : [b,a];
    if(currents[3*hi+1]>currents[3*lo+1]+.00001 && positions[3*hi+1]>positions[3*lo+1]+.002)
      flowing[lo]=flowing[hi]=0;
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('response',new THREE.Uint8BufferAttribute(responses,1));
  geometry.setAttribute('bedrock',new THREE.Float32BufferAttribute(bedrock,1));
  geometry.setAttribute('junction',new THREE.Float32BufferAttribute(junction,1));
  geometry.setAttribute('margin',new THREE.Float32BufferAttribute(margin,1));
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('wetSide',new THREE.Float32BufferAttribute(wetSides,1));
  geometry.setAttribute('flowing',new THREE.Float32BufferAttribute(flowing,1));
  geometry.setAttribute('current',new THREE.Float32BufferAttribute(currents,3));
  profiles?.attach(geometry);
  geometry.setIndex(joined);
  const material=surface?.material ?? new THREE.ShaderMaterial({
    side:THREE.DoubleSide, fog:true, polygonOffset:true, polygonOffsetFactor:0, polygonOffsetUnits:-1,
    uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime:lakeUniforms.uTime,
      uDeep:lakeUniforms.uDeep, uSky:lakeUniforms.uSky,
      sillRocks:{value:Array.from({length:12},()=>new THREE.Vector4())}},
    vertexShader:`
      attribute float bedrock,flowing,wetSide,margin,junction;
      attribute vec3 current;
      varying float motion,wet,shore,mouth,mineral;
      varying vec3 stream, world;
      #include <fog_pars_vertex>
      void main() {
        mineral=bedrock; mouth=junction; shore=margin; motion=flowing; wet=wetSide; stream=current; world=(modelMatrix*vec4(position,1.)).xyz;
        vec4 mvPosition=viewMatrix*vec4(world,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      uniform float uTime;
      uniform vec3 uDeep,uSky;
      uniform vec4 sillRocks[12];
      varying float motion,wet,shore,mouth,mineral;
      varying vec3 stream,world;
      #include <fog_pars_fragment>
      ${noiseGLSL}
      void main() {
        vec2 p=world.xz;
        float d=distance(cameraPosition,world);
        float detail=1.-smoothstep(.10,1.2,length(fwidth(p)));

        float wetEdge=abs(wet)+.09*(n2(p*1.5)-.5);
        float rim=smoothstep(.61,1.,wetEdge);
        float drift=n2(vec2(stream.x*3.7,stream.y*.45-uTime*.32));
        float riffle=n2(vec2(stream.x*14.+drift*2.,stream.y*2.1-uTime*1.1));
        float stillDrift=n2(vec2(stream.x*3.7,stream.y*.45));
        float still=n2(vec2(stream.x*14.+stillDrift*2.,stream.y*2.1));
        drift=mix(stillDrift,drift,motion); riffle=mix(still,riffle,motion);
        riffle=mix(riffle,n2(p*.85),mouth);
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
        vec3 earth=mix(uSky*vec3(.23,.19,.12),uSky*vec3(.32,.28,.16),n2(p*.7));
        if(mineral>.01){
          float grain=n2(p*19.)*.26+n2(p*7.5)*.34+n2(p*2.1)*.40;
          float joints=n2(p*1.5)+.25*n2(p*6.);
          float crack=smoothstep(.025,.09,abs(joints-.58));
          vec3 slab=uSky*mix(vec3(.064,.071,.072),vec3(.24,.235,.21),grain*crack);
          earth=mix(earth,slab*(.65+.62*grain),min(1.,mineral));
          if(shore>.62+.32*grain+.13*n2(p*.9))discard;
          float fleck=n2(vec2(stream.x*33.+drift*3.,stream.y*12.-uTime*2.3*motion));
          float crest=smoothstep(.47,.79,.48*riffle+.52*fleck+.15*drift);
          vec3 reflected=mix(uSky*vec3(.045,.066,.073),uSky*.65,.08+.26*fresnel+.20*glint);
          float froth=stream.z*(.22+.78*tongue)*(.12+.88*crest)*detail;
          surface=mix(surface,mix(reflected,uSky*1.19,min(.91,froth*(.8+fleck))),min(1.,mineral));
        }
        if(mineral>1.001 || mineral<-.001) {
          float steps=max(0.,mineral-1.), influence=mineral>1. ? steps : -mineral;
          float eddy=n2(vec2(stream.x*4.8,stream.y*.63-uTime*.30));
          float ripple=.55*n2(vec2(stream.x*23.+eddy*2.,stream.y*3.8-uTime*.94))
            +.45*n2(p*5.7+vec2(eddy,stream.y*.16-uTime*.62));
          float spark=smoothstep(.56,.86,ripple)*detail;
          vec3 quiet=mix(uSky*vec3(.040,.057,.062),uSky,.028+.12*fresnel+.13*spark);
          vec3 pebble=mix(vec3(.09,.083,.069),vec3(.34,.30,.235),n2(p*18.)*.65+n2(p*6.)*.35);
          quiet=mix(quiet,pebble,.43*rim);
          float chute=1.-smoothstep(.23,.86,abs(stream.x-.51*sin(stream.y*.79+eddy*.73)));
          float filament=n2(vec2(stream.x*38.+eddy*2.8,stream.y*2.2-uTime*2.1));
          float white=stream.z*(.08+.92*chute)*(.16+.84*smoothstep(.25,.80,filament+.18*(ripple-.5)))*detail;
          if(steps>.01) {
            for(int i=0;i<12;i++) {
              vec4 rock=sillRocks[i];
              float down=stream.y-rock.z;
              if(rock.w>0. && down>0. && down<1.8) {
                float wake=(1.-smoothstep(.18,rock.w+down*.24,distance(p,rock.xy)))*
                  (1.-smoothstep(.2,1.8,down));
                white+=.48*wake*ripple;
              }
            }
          }
          surface=mix(surface,mix(quiet,uSky*1.12,min(.94,white)),influence);
          gravel=mix(gravel,pebble*(.83+.19*ripple),influence);
        }
        gl_FragColor=vec4(mix(mix(surface,gravel,dry),earth,smoothstep(0.,.65,shore)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='Mapped watercourses';
  // Split stream triangles into spatial chunks that share the exact same vertex
  // buffers so WebGL frustum-culls distant basins instead of drawing all 1.1M
  // triangles every frame, while keeping `mesh` intact for raycasts and Canvas.
  const chunks=freezeStatic(new THREE.Group());
  chunks.name='Mapped watercourses';
  const streamTile=1280, tileIndices=new Map(), tileFarIndices=new Map(), tileBounds=new Map();
  const riverAttr=geometry.attributes.river;
  for(let i=0;i<joined.length;i+=3) {
    const a=joined[i], b=joined[i+1], c=joined[i+2];
    const ax=positions[3*a], ay=positions[3*a+1], az=positions[3*a+2];
    const bx=positions[3*b], by=positions[3*b+1], bz=positions[3*b+2];
    const cx=positions[3*c], cy=positions[3*c+1], cz=positions[3*c+2];
    const key=Math.floor(ax/streamTile)+65536*Math.floor(az/streamTile);
    let list=tileIndices.get(key);
    if(!list) {
      list=[]; tileIndices.set(key,list);
      tileFarIndices.set(key,[]);
      tileBounds.set(key,[ax,ay,az,ax,ay,az]);
    }
    list.push(a,b,c);
    // Beyond 1 km, sub-metre dry aprons and 1 m headwater trickles become sub-pixel
    // dotted lines; keep only wet river sheets wide enough to resolve across valleys.
    if(!margin[a] && !margin[b] && !margin[c] &&
       (!riverAttr || riverAttr.getW(a)+riverAttr.getW(b)+riverAttr.getW(c)>=.36)) {
      tileFarIndices.get(key).push(a,b,c);
    }
    const box=tileBounds.get(key);
    if(bx<box[0])box[0]=bx; if(cx<box[0])box[0]=cx;
    if(by<box[1])box[1]=by; if(cy<box[1])box[1]=cy;
    if(bz<box[2])box[2]=bz; if(cz<box[2])box[2]=cz;
    if(bx>box[3])box[3]=bx; if(cx>box[3])box[3]=cx;
    if(by>box[4])box[4]=by; if(cy>box[4])box[4]=cy;
    if(bz>box[5])box[5]=bz; if(cz>box[5])box[5]=cz;
  }
  const useUint32 = positions.length / 3 > 65535;
  const IndexArray = useUint32 ? Uint32Array : Uint16Array;
  const tileRecords = [];
  for(const [key, list] of tileIndices) {
    const tileGeometry=new THREE.BufferGeometry();
    for(const [name, attr] of Object.entries(geometry.attributes)) tileGeometry.setAttribute(name, attr);
    const nearIndex=new THREE.BufferAttribute(new IndexArray(list), 1);
    const farIndex=new THREE.BufferAttribute(new IndexArray(tileFarIndices.get(key)), 1);
    tileGeometry.setIndex(nearIndex);
    const [minX,minY,minZ,maxX,maxY,maxZ]=tileBounds.get(key);
    const mx=(minX+maxX)*0.5, my=(minY+maxY)*0.5, mz=(minZ+maxZ)*0.5;
    tileGeometry.boundingBox=new THREE.Box3(new THREE.Vector3(minX,minY,minZ),new THREE.Vector3(maxX,maxY,maxZ));
    tileGeometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(mx,my,mz),Math.hypot(maxX-mx,maxY-my,maxZ-mz));
    const tileMesh=freezeStatic(new THREE.Mesh(tileGeometry,material));
    tileMesh.receiveShadow=true;
    tileMesh.name='Mapped watercourses tile';
    chunks.add(tileMesh);
    tileRecords.push({mesh:tileMesh,geometry:tileGeometry,sphere:tileGeometry.boundingSphere,nearIndex,farIndex});
  }
  const lastStreamEye=new THREE.Vector3(Infinity,Infinity,Infinity);
  let lastStreamQuality='';
  function update(eye,quality='high') {
    if(quality===lastStreamQuality && lastStreamEye.distanceToSquared(eye)<36*36)return;
    lastStreamQuality=quality;
    lastStreamEye.copy(eye);
    const nearEnd=quality==='low'?750:quality==='medium'?950:1150;
    const farEnd=quality==='low'?2600:quality==='medium'?3600:4600;
    for(const tile of tileRecords) {
      const d=eye.distanceTo(tile.sphere.center)-tile.sphere.radius;
      if(d>=farEnd) {
        tile.mesh.visible=false;
        continue;
      }
      const index=d<nearEnd ? tile.nearIndex : tile.farIndex;
      tile.mesh.visible=index.count>0;
      if(tile.mesh.visible && tile.geometry.index!==index)tile.geometry.setIndex(index);
    }
  }
  return {mesh, chunks, update, sections, climate, network:field.drainage, lakeJoins, ledges, gravelBars, rockMargins, cutbank, contains:makeTrailFootprint([...widthBands.values()])};
}

// Synthesize a quiet loop locally; enable audio only from a player gesture.
export function streamAmbience() {
  let context, gain, pan, tone;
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
        tone=context.createBiquadFilter();
        tone.type='lowpass';
        pan=context.createStereoPanner?.();
        source.connect(tone).connect(gain);
        if(pan)gain.connect(pan).connect(context.destination);
        else gain.connect(context.destination);
        source.start();
      }
      if (context.state === 'suspended') void context.resume().catch(() => {});
    },
    level(volume,bearing=0,energy=.4) {
      if(pan)pan.pan.setTargetAtTime(bearing,context.currentTime,.13);
      if(tone)tone.frequency.setTargetAtTime(900+energy*4800,context.currentTime,.15);
      if (gain) gain.gain.setTargetAtTime(volume, context.currentTime, .18);
    },
  };
}

// Sample the prepared drainage lines by travelled metres. Each group gets a
// stable seed from its reach and station, independent of player movement.
export function streamBoulderBanks(field, ground, containsWater, dry) {
  const sites = [];
  const lines = field.drainage?.lines ?? [];
  for (const [reach,line] of lines.entries()) {
    const river = field.rivers[reach];
    const toreadora = line[0]?.[0] === 2273.5 && line[0][1] === -2739.1;
    // Include the named waterways and a repeatable sample of smaller tributaries.
    if (!river?.name && !toreadora && reach%11 !== 0) continue;
    let station=0, next=55+(reach*59)%155, sequence=0;
    for (let i=1; i+3<line.length; i++) {
      const [x,z]=line[i], [ax,az]=line[i-1];
      station += Math.hypot(x-ax,z-az);
      if (station < next || i<3) continue;
      next=station+440+(reach*29+i*13)%290;
      const seed = (Math.imul(reach+1,2654435761)+Math.imul(++sequence,2246822519))>>>0;
      const [ux,uz]=line[i-3], [vx,vz]=line[i+3];
      const len=Math.hypot(vx-ux,vz-uz);
      if (len<1) continue;
      const tx=(vx-ux)/len, tz=(vz-uz)/len;
      const turn=((x-ux)*(vz-z)-(z-uz)*(vx-x))/
        Math.max(1,Math.hypot(x-ux,z-uz)*Math.hypot(vx-x,vz-z));
      for (const side of (seed&1 ? [1,-1] : [-1,1])) {
        const nx=-tz*side, nz=tx*side;
        let edge=1;
        while (edge<=20 && containsWater(x+nx*edge,z+nz*edge)) edge+=.5;
        if (edge>20) continue;
        const cx=x+nx*(edge+2.2), cz=z+nz*(edge+2.2);
        if (!dry(cx,cz) || !dry(cx+nx,cz+nz)) continue;
        const grade=(ground(cx+2*nx,cz+2*nz)-ground(cx-nx,cz-nz))/3;
        const run=(ground(cx+2*tx,cz+2*tz)-ground(cx-2*tx,cz-2*tz))/4;
        if (grade<-.20 || Math.hypot(grade,run)>.62) continue;
        const kind=grade>.21 ? 'steep-bank' : turn*side>.19 ? 'inside-bend' : 'low-bank';
        if (sites.some(p=>Math.hypot(cx-p.x,cz-p.z)<75)) continue;
        sites.push({x:cx,z:cz,tx,tz,nx,nz,grade,run,kind,seed,reach,station,
          name:river?.name || (toreadora ? 'Toreadora' : 'Tributary')});
        break;
      }
    }
  }
  return sites;
}
