// World coordinates are metres, with +Z pointing south. A small spatial index
// keeps plant placement and camera queries independent of the network length.
const tile = 12;
const key = (x, z) => x + z * 65536;
const clamp = t => Math.max(0, Math.min(1, t));
const mix = (a, b, t) => a + t * (b - a);
function smooth(a, b, v) {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function bins() {
  const tiles = new Map();
  function add(value, west, east, north, south, margin) {
    for (let z = Math.floor((north - margin) / tile); z <= Math.floor((south + margin) / tile); z++) {
      for (let x = Math.floor((west - margin) / tile); x <= Math.floor((east + margin) / tile); x++) {
        const id = key(x, z);
        if (!tiles.has(id)) tiles.set(id, []);
        tiles.get(id).push(value);
      }
    }
  }
  return { add, at: (x, z) => tiles.get(key(Math.floor(x / tile), Math.floor(z / tile))) };
}

function paths(groups) {
  const index = bins();
  for (const { lines, width, surface } of groups) {
    for (const line of lines) for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i - 1], [u, v] = line[i];
      const dx = u - x, dz = v - z, length2 = dx * dx + dz * dz;
      if (length2 < 1e-6) continue;
      const span = width / 2;
      const part = { x, z, dx, dz, span, length2, stone: surface === 'dirt' ? .28 : .74 };
      index.add(part, Math.min(x, u), Math.max(x, u), Math.min(z, v), Math.max(z, v), span + 5);
    }
  }
  return index;
}

// The cascade, rounded confluence and meadow cutbank already have their
// own surveyed or hand-cut cross sections. Taper the generic fit around
// each one so it doesn't cut a second bed or move an engineered corner.
export function naturalChannel(x,z) {
  if (Math.abs(x-3982)<44) return smooth(32,43,Math.hypot(x-3981.79,z+5810.36));
  if (Math.abs(x-5773)<41) return smooth(29,40,Math.hypot(x-5773,z-2841));
  if (Math.abs(x-5860)<44) return smooth(32,43,Math.hypot(x-5860.30,z-2905.04));
  return 1;
}

// On steep cross-slopes the game's width test can reduce an entire stream
// to a few centimetres. A carved bed has room for an irregular wet runnel.
// Stay inside the source span. Do this before tapering and welding mouths.
export function fitWidth(x, z, side, edge, span, crossSlope) {
  const pocket = .37 + .094*Math.sin(.47*x-.33*z+side) + .075*Math.cos(.7*z+.23*x+2*side);
  const fitted = Math.max(edge, Math.min(span, pocket, .24/Math.max(.01,crossSlope)));
  // Shift the wetted margin inside its surveyed corridor. Opposite
  // banks respond differently at a bend. Leave narrow, rock-bound chutes
  // and the three engineered cross sections alone.
  const bend=.55*Math.sin(.24*x+.157*z)+.45*Math.cos(.18*z-.23*x);
  const notch=.43*Math.cos(.51*x-.29*z+side*1.97)+.57*Math.sin(.35*z+.29*x+side);
  const bite=clamp(.37+.52*side*bend+.43*notch);
  const free=smooth(.64,1,edge/Math.max(.001,span))*(1-smooth(.06,.20,crossSlope));
  const trim=Math.min(.82,Math.max(0,fitted-.39)*.37)*bite*free;
  return mix(edge,fitted-trim,naturalChannel(x,z));
}

// Incision tapers to zero at joins, lake shores and protected reaches.
// A flat run must not climb out of that cut. Propagate its downstream
// limit back to the previous station. Work on the welded triangle order,
// including new vertices inserted during clipping. Existing falls and
// crossing geometry remain fixed. Never deepen an individual cut.
export function limitIncision(geometry,cut,sections) {
  const {position:p,current,margin,transit}=geometry.attributes;
  if(!transit || !sections)return;
  // Share the lowest allowed cut across each row and its two shoulders.
  for(let center=5*sections-4;center>=1;center-=5){
    let depth=Math.min(cut[center-1],cut[center],cut[center+1]);
    const next=center+5;
    if(next<5*sections && transit.getX(next)>transit.getX(center)){
      const fall=p.getY(center)-p.getY(next);
      depth=Math.min(depth,cut[next]+Math.max(0,fall));
    }
    for(let j=center-1;j<=center+3;j++)cut[j]=Math.min(depth,cut[j]);
  }
  const faces=geometry.index.array,firstExtra=5*sections;
  for(let k=faces.length-3;k>=0;k-=3){
    if(faces[k]<firstExtra && faces[k+1]<firstExtra && faces[k+2]<firstExtra)continue;
    for(let j=0;j<3;j++){
      const a=faces[k+j],b=faces[k+(j+1)%3];
      if(margin.getX(a) || margin.getX(b))continue;
      const lo=current.getY(a)<current.getY(b)?a:b,hi=lo===a?b:a;
      if(lo>=firstExtra)cut[lo]=Math.min(cut[lo],cut[hi]+Math.max(0,p.getY(lo)-p.getY(hi)));
    }
  }
}

// Keep the hand-authored cascades, crossing and mouths at their existing
// elevations. Elsewhere cut the water and bed into the slope together.
function channelDepth(streams, ford, channelFit) {
  const mouths = bins();
  for (const site of streams.lakeJoins ?? []) mouths.add(site, site.x,site.x,site.z,site.z, 14);
  const { position, junction, bedrock } = streams.mesh.geometry.attributes;
  const incision = new Float32Array(position.count);
  for (let i=0; i<incision.length; i++) {
    const x = position.getX(i), z = position.getZ(i);
    const mapped = Math.abs(bedrock.getX(i));
    let amount = (1-smooth(0,.55,mapped)) * (1-junction.getX(i));
    if (ford) amount *= smooth(12,23,Math.hypot(x-ford.cx,z-ford.cz));
    const nearby = mouths.at(x,z);
    if (nearby) for (const join of nearby) amount *= smooth(4,14,Math.hypot(x-join.x,z-join.z));
    incision[i] = .205 * amount * channelFit(x,z);
  }
  limitIncision(streams.mesh.geometry,incision,streams.sections);
  return incision;
}

// Index the final welded wet triangles, not the survey lines or the separate
// gravel apron. This preserves actual widths, turns, breaks and confluences.
function channels(streams, incision, editable) {
  const water = bins(), banks = bins();
  const { attributes, index: faces } = streams.mesh.geometry;
  const { position, margin, current, flowing, hydraulic } = attributes;
  // The live lake editor moves the display buffer. Keep the original
  // channel for generating new walking detail in the unshifted frame.
  const ids = faces.array, xyz = editable ? position.array.slice() : position.array, flow = current.array;
  const height = p => xyz[p+1]-incision[p/3];
  for (let k = 0; k < ids.length; k += 3) {
    const a = ids[k], b = ids[k + 1], c = ids[k + 2];
    if (margin.array[a] || margin.array[b] || margin.array[c]) continue;
    const ax = xyz[3*a], az = xyz[3*a+2], bx = xyz[3*b], bz = xyz[3*b+2], cx = xyz[3*c], cz = xyz[3*c+2];
    water.add(k, Math.min(ax,bx,cx), Math.max(ax,bx,cx), Math.min(az,bz,cz), Math.max(az,bz,cz), 0);
    // The two endpoints of a wet boundary have the same signed side.
    // Cache only those edges for the much more frequent dry-bank queries.
    for (let j=0; j<3; j++) {
      const p = 3*ids[k+j], q = 3*ids[k+(j+1)%3];
      // A tapered cut may reverse the slope at a join. Match the game's
      // current rule on the near surface as well as the distant sheet.
      if (flowing && flow[p+1] !== flow[q+1]) {
        const rise = flow[p+1] < flow[q+1] ? height(q)-height(p) : height(p)-height(q);
        if (rise>.002) flowing.array[p/3] = flowing.array[q/3] = 0;
      }
      if (flow[p]*flow[q] < .998) continue;
      banks.add(k+j, Math.min(xyz[p],xyz[q]),Math.max(xyz[p],xyz[q]),
        Math.min(xyz[p+2],xyz[q+2]),Math.max(xyz[p+2],xyz[q+2]), 4);
    }
  }
  function sample(x, z, result) {
    const wet = water.at(x,z);
    if (wet) for (const k of wet) {
      const a = ids[k]*3, b = ids[k+1]*3, c = ids[k+2]*3;
      if (x < Math.min(xyz[a],xyz[b],xyz[c]) || x > Math.max(xyz[a],xyz[b],xyz[c]) ||
          z < Math.min(xyz[a+2],xyz[b+2],xyz[c+2]) || z > Math.max(xyz[a+2],xyz[b+2],xyz[c+2])) continue;
      const px = x - xyz[a], pz = z - xyz[a+2];
      const dx = xyz[b]-xyz[a], dz = xyz[b+2]-xyz[a+2];
      const ex = xyz[c]-xyz[a], ez = xyz[c+2]-xyz[a+2];
      const det = dx*ez - dz*ex;
      if (Math.abs(det) < .000001) continue;
      const u = (px*ez - pz*ex)/det, v = (dx*pz - dz*px)/det;
      if (u < -1e-6 || v < -1e-6 || u+v > 1.000001) continue;
      result.level = height(a)*(1-u-v) + height(b)*u + height(c)*v;
      const side = Math.abs(flow[a]*(1-u-v) + flow[b]*u + flow[c]*v);
      result.edge = -Math.max(0, 1-side);
      if(hydraulic) {
        const bed=hydraulic.array;
        result.depth=(bed[4*(a/3)]*(1-u-v)+bed[4*(b/3)]*u+bed[4*(c/3)]*v)*(1.2/255);
      }
      return;
    }
    const edges = banks.at(x,z);
    if (!edges) return;
    let nearest = 16;
    for (const j of edges) {
      const p = ids[j]*3, q = ids[j%3===2 ? j-2 : j+1]*3;
      const vx = xyz[q]-xyz[p], vz = xyz[q+2]-xyz[p+2];
      const t = clamp(((x-xyz[p])*vx+(z-xyz[p+2])*vz)/(vx*vx+vz*vz || 1));
      const d2 = (x-xyz[p]-vx*t)**2+(z-xyz[p+2]-vz*t)**2;
      if (d2 >= nearest) continue;
      nearest = d2;
      result.level = mix(height(p), height(q), t);
    }
    if (nearest < 16) result.edge = Math.sqrt(nearest);
  }
  return { sample, at: (x,z) => banks.at(x,z) || water.at(x,z) };
}

export function contactField({ trails, streams, ground, water, ford, lines }, options, editable = false) {
  const track = options.trails && trails && paths([
    ...trails.network, ...trails.etapa.map(r => ({ ...r, lines: r.extraLines })),
  ]);
  // The grade is permanent. The traveler's route options affect only the
  // dirt and gravel, including the ETAPA portions shared with an OSM way.
  let visible = track, layers = 3;
  function showTrails({osm, etapa, guides}) {
    const mask = guides ? 0 : (osm ? 1 : 0) + (etapa ? 2 : 0);
    if (!track || layers === mask) return;
    layers = mask;
    visible = !mask ? null : mask===3 ? track : paths(mask===1 ? trails.network : trails.etapa);
  }
  function wear(x,z,physical) {
    if (visible === track) return physical;
    const sections = visible?.at(x,z);
    if (!sections) return 0;
    let tread = 0;
    for (const s of sections) {
      const t = clamp(((x-s.x)*s.dx+(z-s.z)*s.dz)/s.length2);
      tread = Math.max(tread,2-Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)/s.span);
    }
    return Math.min(physical,tread);
  }
  // A shared endpoint is an elevation constraint, even where two mapped
  // reaches approach it with different widths or one is inside a lake.
  const ends = bins();
  for (const line of lines ?? []) if (line.length) {
    for (const p of [line[0],line.at(-1)]) ends.add(p,p[0],p[0],p[1],p[1],35);
  }
  function channelFit(x,z) {
    let amount = naturalChannel(x,z);
    const near = ends.at(x,z);
    if (near) for (const p of near) amount = Math.min(amount,smooth(2,35,Math.hypot(x-p[0],z-p[1])));
    return amount;
  }
  const incision = options.streams && streams && channelDepth(streams, ford, channelFit);
  const river = incision && channels(streams, incision, editable);
  const scratch = {};
  function sample(x, z, h, out = scratch) {
    out.y = h;
    out.tread = out.stone = out.bank = 0;
    out.edge = out.distance = Infinity;
    out.level = undefined;
    out.depth = .183;
    const sections = track && track.at(x, z);
    if (river) river.sample(x, z, out);
    if (sections) {
      let nearest = Infinity, cx = 0, cz = 0, total = 0, path;
      for (const s of sections) {
        const t = clamp(((x-s.x)*s.dx+(z-s.z)*s.dz)/s.length2);
        const px = s.x+t*s.dx, pz = s.z+t*s.dz;
        const d2 = ((x-px)**2 + (z-pz)**2)/(s.span*s.span);
        // At a fork, switching to the closest segment alone makes a step.
        // Blend the projected centrelines but retain the union of the treads.
        if (d2 < 12.25) {
          const w = (1-d2/12.25)**8;
          cx += px*w; cz += pz*w; total += w;
        }
        if (d2 >= nearest) continue;
        nearest = d2;
        path = s;
      }
      if (path) {
        nearest = Math.sqrt(nearest);
        out.distance = (nearest-1)*path.span;
        if (total) { cx /= total; cz /= total; }
        // Bench into the uphill bank and support the downhill shoulder. Keep
        // the longitudinal profile, a little crossfall and a shallow worn rut.
        if (total && out.distance < 1.5 && out.edge > .15 && !water(x,z) && !water(cx,cz)) {
          const middle = ground(cx, cz), tilt = h - middle;
          const drain = Math.max(-.035, Math.min(.035, tilt*.085));
          const erosion = .087 + .021*Math.cos(x*1.25+z*.72) + .018*Math.sin(z*2.31-x*.94);
          const rut = .024*Math.exp(-((nearest-.43)**2)*22);
          const cut = middle + drain - erosion - rut + .047*smooth(.44, 1.12, nearest);
          const fit = (1-smooth(-.12, 1.25, out.distance)) * smooth(.15, 1.7, out.edge)
            * (1-smooth(.85, 1.75, Math.abs(tilt)));
          out.y = mix(h, cut, fit);
          out.tread = wear(x,z,Math.max(0, 2-nearest)) * smooth(.18, .96, out.edge);
          out.stone = path.stone;
        }
      }
    }
    if (out.edge < 3.5 && !water(x,z)) {
      const e = out.edge, level = out.level;
      // Keep the simulated ford's changing water and the tops of its stones.
      const clear = ford ? smooth(11, 16, Math.hypot(x-ford.cx, z-ford.cz)) : 1;
      const rise = .13 + .042 * Math.sin(.91*x+.66*z) + .029 * Math.sin(z*1.91-.47*x);
      // Interpolate the same pool floor as the optics. Keep the shallow
      // toe and the slope into a ford, without raising the water plane.
      const depth = e <= 0 ? .043 + (out.depth-.043)*(-e)*(1-.28*(1+e)) : 0;
      const toe = level - .043 + (.043+rise)*smooth(0, .61, e);
      const edgeY = e <= 0 ? level-depth : Math.max(toe, mix(toe, h, smooth(.12, 1.25, e)));
      const blend = clear * channelFit(x,z) * (1-smooth(.59, 2.95, e)) * (1-smooth(.8, 1.8, Math.abs(level-h)));
      out.y = mix(out.y, edgeY, blend);
      out.bank = blend;
    }
    out.distance = Math.min(out.distance, out.edge);
    return out;
  }
  return {
    ground, sample, incision, showTrails, get layers() { return layers; },
    height: (x,z) => sample(x,z,ground(x,z)).y,
    nearby: (x,z) => !!(track && track.at(x,z) || river && river.at(x,z)),
  };
}

// Subdivide the actual source faces, so a stream cut or a narrow shoreline
// that crosses a cell survives intact. The split decision depends on the
// edge's two endpoints only. Adjacent faces therefore agree on every split.
export function refineCell(geometry, from, to, field) {
  const { position, normal, color, streamBank, studyLift } = geometry.attributes;
  const faces = geometry.index.array;
  const vertices = [], ids = [], initial = new Map(), halves = new Map();
  let touched = false;
  function vertex(x, h, z, r, g, b, nx, ny, nz, substrate) {
    const v = field.sample(x, z, h, { x, h, z, r, g, b, nx, ny, nz, substrate, i: vertices.length });
    if (v.y!==h || v.tread || v.bank) touched = true;
    vertices.push(v);
    return v;
  }
  function read(i) {
    if (!initial.has(i)) initial.set(i, vertex(
      position.getX(i), position.getY(i)-(studyLift?.getX(i) ?? 0), position.getZ(i),
      color.getX(i), color.getY(i), color.getZ(i),
      normal.getX(i), normal.getY(i), normal.getZ(i), streamBank?.getX(i) ?? 0));
    return initial.get(i);
  }
  function halfway(a, b) {
    const key = Math.min(a.i,b.i) * 1000000 + Math.max(a.i,b.i);
    if (!halves.has(key)) halves.set(key, vertex(
      (a.x+b.x)/2, (a.h+b.h)/2, (a.z+b.z)/2,
      (a.r+b.r)/2, (a.g+b.g)/2, (a.b+b.b)/2,
      (a.nx+b.nx)/2, (a.ny+b.ny)/2, (a.nz+b.nz)/2, (a.substrate+b.substrate)/2));
    return halves.get(key);
  }
  function size(a, b) {
    const length2 = (a.x-b.x)**2 + (a.z-b.z)**2;
    if (length2 > 16) return length2;
    const d = Math.min(a.distance, b.distance);
    const limit = .315 + Math.max(0, d-.32)*.68;
    return length2 > limit*limit ? length2 : 0;
  }
  function face(a,b,c) {
    const ab = size(a,b), bc = size(b,c), ca = size(c,a);
    if (!ab && !bc && !ca) {
      ids.push(a.i,b.i,c.i);
      return;
    }
    if (bc >= ca && bc > ab) [a,b,c] = [b,c,a];
    else if (ca > ab && ca > bc) [a,b,c] = [c,a,b];
    const m = halfway(a,b);
    face(a,m,c);
    face(m,b,c);
  }
  for (let i=from; i<to; i+=3) face(read(faces[i]), read(faces[i+1]), read(faces[i+2]));
  if (!touched) return;
  const count = vertices.length;
  const positions = new Float32Array(3*count), normals = new Float32Array(3*count);
  const colors = new Float32Array(3*count), profile = new Float32Array(4*count);
  const bank = new Float32Array(count);
  for (const v of vertices) {
    const {i} = v;
    // The streamer's forward strip crosses several banks at speed. Avoid
    // four short-lived arrays per vertex on every newly fitted bank.
    const k=3*i,q=4*i;
    positions[k]=v.x;positions[k+1]=v.y;positions[k+2]=v.z;
    normals[k]=v.nx;normals[k+1]=v.ny;normals[k+2]=v.nz;
    colors[k]=v.r;colors[k+1]=v.g;colors[k+2]=v.b;
    profile[q]=v.y-v.h;profile[q+1]=v.tread;profile[q+2]=v.stone;profile[q+3]=v.bank;
    bank[i] = v.substrate;
  }
  return { positions, colors, normals, bank, profile, ids };
}
