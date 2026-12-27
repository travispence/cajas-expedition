import { contactField, fitWidth } from './contact.js';

// The source outlines and survey elevations stay in the original assets.
// Charco 1 anexo Ingacocha 1 is the only modeled level correction.
export const expeditionTerrain = Object.freeze({
  lakes:true, trails:true, streams:true, lakeOffsets:Object.freeze({2844:-30}),
});

// Fit the same terrain used by vegetation, movement and rendering. Taller
// can optionally retain the shore weights for live elevation experiments.
export function makeGround(settings = expeditionTerrain, makeLevels) {
  const { lakes, trails, streams } = settings;
  let drainage;
  return {
    lakes, trails, streams, fitWidth: streams ? fitWidth : undefined,
    waterLevels(data) { if (lakes) setLakeLevels(data,settings); },
    basins(data) {
      if (!lakes && !makeLevels) return;
      const nearest = nearestBasins(data.meta,220);
      if (lakes) {
        const lifts = new Float32Array(data.hills.samples.length);
        this.changes = shapeBasins(data,lifts,nearest);
        if (data.field?.drainage) drainage = { lines:data.field.drainage.lines, lifts, network:!!data.field.drainage.outlets };
      }
      if (makeLevels) this.levels = makeLevels(data,nearest);
    },
    divides(data) {
      const surface = gradeDivides(data,drainage);
      drainage = null;
      return surface;
    },
    contacts(data) {
      drainage = null;
      if (!trails && !streams) return data.ground;
      this.field = contactField(data,settings,!!makeLevels);
      return this.field.height;
    },
  };
}

// Small dry islands can lie wholly inside one elevation cell.
function insideRing(ring, x, y) {
  let result = false;
  for (let i=0, j=ring.length-1; i<ring.length; j=i++) {
    const [ax,ay] = ring[j], [bx,by] = ring[i];
    if ((ay>y) !== (by>y) && x < ax+(y-ay)*(bx-ax)/(by-ay)) result = !result;
  }
  return result;
}

// SHL2 stores elevations in several places. Update all copies before Cajas
// builds the water mesh, terrain sampler, plant sites and stream joins.
// Matching XY vertices also works when two lakes share a clipped cell.
export function setLakeLevels({ meta, shoreData, heights }, { lakeOffsets }) {
  const { levels, nodes, triangulatedPatches } = shoreData;
  const adjusted = new Map(), islands = [];
  const indices = new Map(meta.lakes.map((lake, index) => [lake.sourceId, index]));
  for (const [id,offset] of Object.entries(lakeOffsets)) {
    const index = indices.get(+id);
    if (index === undefined) throw Error('The requested lake is missing from the Cajas data ('+id+').');
    const lake = meta.lakes[index];
    lake.mappedLevel = levels[index];
    levels[index] = Math.round((levels[index]+offset)*10)/10;
    lake.level = levels[index];
    adjusted.set(index,lake.level);
    for (const ring of lake.islands ?? []) {
      const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
      islands.push({ ring, offset, left:Math.min(...xs), right:Math.max(...xs), bottom:Math.min(...ys), top:Math.max(...ys) });
    }
  }
  if (!adjusted.size) return;
  const boundary = new Map(), corners = new Map();
  for (const patch of triangulatedPatches) {
    const { water, waterLakes } = patch;
    for (let j=0; j<waterLakes.length; j++) {
      const level = adjusted.get(waterLakes[j]);
      if (level===undefined) continue;
      if (patch.waterHeight!==undefined) patch.waterHeight = level;
      for (let k=9*j; k<9*j+9; k+=3) {
        const x=water[k], y=water[k+1];
        water[k+2] = level;
        boundary.set(x+','+y,level);
        if (Number.isInteger(x) && Number.isInteger(y)) corners.set(y*meta.nx+x,level);
      }
    }
  }
  for (const { land } of triangulatedPatches) {
    for (let j=0; j<land.length; j+=3) {
      const x = land[j], y = land[j+1], level = boundary.get(x+','+y);
      if (level!==undefined) { land[j+2] = level; continue; }
      for (const island of islands) {
        if (x<island.left || x>island.right || y<island.bottom || y>island.top || !insideRing(island.ring,x,y)) continue;
        land[j+2] += island.offset;
        if (Number.isInteger(x) && Number.isInteger(y)) corners.set(y*meta.nx+x,land[j+2]);
        break;
      }
    }
  }
  for (const [i,h] of corners) heights[i] = h;
  for (const node of nodes) if (corners.has(node[0])) node[1] = corners.get(node[0]);
}

// A lake is a level constraint on the DEM. Work in the game's
// south-to-north half-cell lattice before drainage, boulders and plants are built.
// All coordinates in this module are grid units unless explicitly in metres.
const clamp = t => Math.max(0, Math.min(1, t));
function smooth(a, b, v) {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// Visit lattice points close to each segment without scanning the whole map.
function aroundLakes({ nx, ny, cell, lakes }, radius, scale, visit) {
  const columns = (nx-1)*scale+1, rows = (ny-1)*scale+1;
  const limit = scale * radius / cell;
  for (let id = 0; id < lakes.length; id++) {
    const ring = lakes[id].outline;
    for (let j = 0; j < ring.length; j++) {
      const a = ring[j], b = ring[(j + 1) % ring.length];
      const x = scale * a[0], y = scale * a[1], dx = scale * b[0] - x, dy = scale * b[1] - y;
      const length2 = dx * dx + dy * dy;
      if (!length2) continue;
      const left = Math.max(0, Math.ceil(Math.min(x, x + dx) - limit));
      const right = Math.min(columns - 1, Math.floor(Math.max(x, x + dx) + limit));
      const bottom = Math.max(0, Math.ceil(Math.min(y, y + dy) - limit));
      const top = Math.min(rows - 1, Math.floor(Math.max(y, y + dy) + limit));
      for (let v = bottom; v <= top; v++) for (let u = left; u <= right; u++) {
        const i = v * columns + u;
        const t = clamp(((u - x) * dx + (v - y) * dy) / length2);
        const d = (u - x - dx * t) ** 2 + (v - y - dy * t) ** 2;
        if (d < limit * limit) visit(i, id, d, u, v);
      }
    }
  }
}

// Keep two *different* shorelines. A narrow ridge between high and low
// lakes must descend to both of them, even when their levels are far apart.
function nearestBasins(meta, radius) {
  const columns = 2*meta.nx-1, count = columns*(2*meta.ny-1);
  const nearest = new Int16Array(count).fill(-1), second = new Int16Array(count).fill(-1);
  const d1 = new Float32Array(count).fill(Infinity), d2 = d1.slice();
  aroundLakes(meta, radius, 2, (i, id, d) => {
    if (d >= d2[i]) return;
    if (d < d1[i]) {
      if (nearest[i] !== id) { d2[i] = d1[i]; second[i] = nearest[i]; }
      d1[i] = d;
      nearest[i] = id;
    } else if (nearest[i] !== id) {
      d2[i] = d;
      second[i] = id;
    }
  });
  return { columns, nearest, second, d1, d2 };
}

// A soft minimum for low ground, with the maximum rise reached *inland*.
// The easing distance varies along a bank so the repair doesn't draw a
// second, parallel shoreline out on the adjacent hillside.
function gradeBank(h, level, distance, grade, spread, mappedLevel = level) {
  // With a lower water plane, pull the immediate dry bank down as well.
  // Restrict the cut to the drop and fade it into the original high ground.
  const drop = mappedLevel-level;
  if (drop>0 && h>level+.14*distance) {
    return -Math.min(drop,h-level-.14*distance)*(1-smooth(6,82+drop*2,distance));
  }
  const rim = grade * Math.min(distance, 60);
  const gap = level + rim - h;
  const softness = Math.min(.85, distance * .055);
  const amount = gap > softness ? gap : gap <= -softness ? 0 : (gap + softness) ** 2 / (4 * softness);
  return amount * (1 - smooth(52, spread, distance));
}

// The two Togllacocha field views look down across the lake. The smoothed
// terrain puts one station below the water plane. Model the two shoulders
// separately, leaving a low corridor for the tributaries between them.
// These are illustrative rises in metres, never applied to a water vertex.
export function togllacochaRise(x,z,distance) {
  const west = 17 * smooth(-300,-170,x) * (1-smooth(-155,-82,x))
    * smooth(-350,-230,z) * (1-smooth(-205,-85,z));
  const north = 12 * smooth(-32,24,x) * (1-smooth(56,175,x))
    * smooth(-370,-300,z) * (1-smooth(-300,-210,z));
  return (west+north)*smooth(34,87,distance)*(1-smooth(165,215,distance));
}

export function shapeBasins({ meta, heights, water, shore, shoreData, hills, lowland }, weight = new Float32Array(hills.samples.length),
  neighbors = nearestBasins(meta,220)) {
  const { nx, ny, cell } = meta;
  const { columns, nearest, second, d1, d2 } = neighbors;
  const { samples, cellFlags } = hills;
  let raised = 0, peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const id = nearest[i];
    if (id < 0) continue;
    const u = i % columns, v = Math.floor(i / columns);
    const x = u / 2, y = v / 2;
    const corner = !(u % 2 || v % 2);
    if (corner ? water[y * nx + x] : shore.waterAt(x, y) !== undefined) continue;
    if (meta.lakes[id].mappedLevel !== undefined && meta.lakes[id].islands?.some(ring => insideRing(ring,x,y))) continue;
    const d = Math.sqrt(d1[i]) * cell / 2;
    if (d < .002) continue;
    const undulation = .5 * Math.sin(.28 * u + .17 * v) + .5 * Math.cos(.35 * v - .08 * u);
    // Where the mapped fen meets the lagoon, a full hillside rim would
    // dam the inlet. Sample its taper on the same 20 m grid as the folds.
    let grade = .051 + .022 * undulation;
    if (lowland) {
      const left = Math.floor(x), right = Math.ceil(x);
      const a = Math.floor(y)*nx, b = Math.ceil(y)*nx;
      const wet = (lowland[a+left]+lowland[a+right]+lowland[b+left]+lowland[b+right])/(4*255);
      grade += (.009-grade)*wet;
    }
    const spread = 186 + 32 * undulation;
    let lift = gradeBank(samples[i], shore.levels[id], d, grade, spread, meta.lakes[id].mappedLevel);
    if (second[i] >= 0) {
      const far = Math.sqrt(d2[i]) * cell / 2;
      const other = gradeBank(samples[i], shore.levels[second[i]], far, grade, spread, meta.lakes[second[i]].mappedLevel);
      // Close to either waterline its level wins. Around the divide, blend
      // both profiles continuously rather than choosing a new lake abruptly.
      const mix = .5 * smooth(.37, 1, d / far);
      lift += (other - lift) * mix;
    }
    // Keep the existing fillets at the confluence on their original
    // ground. The meadow reach is more than a hundred metres inland.
    const east = (x-(meta.originX ?? (nx-1)/2))*cell, south = ((ny-1)/2-y)*cell;
    if (meta.lakes[id].sourceId===5048) lift += togllacochaRise(east,south,d);
    if (Math.abs(east-5773)<100) lift *= smooth(64,100,Math.hypot(east-5773,south-2841));
    if (Math.abs(lift) <= .0005) continue;
    weight[i] = lift;
    if (corner) {
      heights[y * nx + x] += lift;
      if (lift>0) raised++;
      peak = Math.max(peak, lift);
    }
  }

  // A midpoint removed by the game's adaptive mesh must remain exactly on
  // its shared edge. Retain the original topology, including uncut shore faces.
  for (let v = 0; v < 2 * ny - 1; v++) for (let u = 1 - (v & 1); u < columns; u += 2) {
    const i = v * columns + u, k = (v >> 1) * (nx - 1) + (u >> 1);
    const horizontal = (u & 1) !== 0;
    const split = horizontal
      ? v === 2 * ny - 2 ? cellFlags[k - nx + 1] & 4 : cellFlags[k] & 1
      : u === columns - 1 ? cellFlags[k - 1] & 2 : cellFlags[k] & 8;
    const step = horizontal ? 1 : columns;
    if (!split) weight[i] = .5 * (weight[i - step] + weight[i + step]);
  }
  for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    if (cellFlags[y * (nx - 1) + x]) continue;
    const i = (2 * y + 1) * columns + 2 * x + 1;
    weight[i] = .5 * (weight[i + 1 - columns] + weight[i - 1 + columns]);
  }
  for (let i = 0; i < samples.length; i++) samples[i] += weight[i];

  // Shore triangles have their own baked copies of the dry grid corners.
  // Their fractional vertices belong to the lake boundary or island crowns.
  // Do not lift a water vertex or recompute the mapped rings.
  for (const { land } of shoreData.triangulatedPatches) {
    for (let i = 0; i < land.length; i += 3) {
      const x = land[i], y = land[i + 1];
      if (!Number.isInteger(x) || !Number.isInteger(y)) continue;
      const lift = weight[2 * (y * columns + x)];
      if (lift) land[i + 2] += lift;
    }
  }
  return { raised, peak };
}

// A clipped face can join two shores with no DEM point between them.
// Use the existing 5 m triangulation for the remaining low shoulders.
// Limit residual drainage cuts only next to water. The mapped streams are
// generated afterwards and still cut their own channels.
export function gradeDivides(data, drainage) {
  const { meta, shore, originalGrid, cutGrid, divisions, build } = data;
  const step = meta.cell / divisions;
  const columns = (meta.nx-1)*divisions+1;
  const tiles = new Map();
  aroundLakes(meta, 48, divisions, (i, id, d, u, v) => {
    const a = u%32, b = v%32, origin = i-a-b*columns;
    let tile = tiles.get(origin);
    if (!tile) {
      tile = { ids: new Int16Array(1024).fill(-1),
        first: new Float32Array(1024).fill(Infinity), second: new Float32Array(1024).fill(Infinity) };
      tiles.set(origin, tile);
    }
    const j = b*32+a;
    if (d < tile.first[j]) {
      if (tile.ids[j] !== id) tile.second[j] = tile.first[j];
      tile.ids[j] = id;
      tile.first[j] = d;
    } else if (id !== tile.ids[j] && d < tile.second[j]) tile.second[j] = d;
  });
  const nodes = [];
  for (const [origin, { ids, first, second }] of tiles) for (let j=0; j<1024; j++) {
    const d = first[j], next = second[j], id = ids[j];
    const distance = Math.sqrt(d)*step;
    if (distance > 44) continue;
    const i = origin + j%32 + Math.floor(j/32)*columns;
    const x = (i%columns)/divisions, y = Math.floor(i/columns)/divisions;
    if (shore.waterAt(x,y) !== undefined) continue;
    const h = originalGrid(x,y), level = shore.levels[id];
    const bank = distance < 24 ? cutGrid(x,y) : h;
    if (bank >= level-.015 && h >= level-.015) continue;
    const ratio = Math.sqrt(d/next);
    const hold = (1-smooth(16,44,distance)) * (1-smooth(.43,1,ratio));
    const target = level+.052*Math.min(distance,16);
    const lift = Math.max(target-h, (level-bank)*(1-smooth(6,24,distance)))*hold;
    if (lift > .01) nodes.push([i, -lift*100]);
  }
  function anchored(values) {
    const surface = build(values);
    return surface ? anchorEdges(surface, shore, meta) : null;
  }
  let shelf = anchored(nodes);
  if (!drainage?.lines) return shelf;
  const adjusted = new Map(nodes);
  // The first pass grades the surrounding shoulders. Small, bounded
  // corrections then account for interpolation of the 5 m triangles.
  for (let pass=0; pass<5; pass++) {
    const changes = fitDrainage(data,drainage,shelf,tiles,pass);
    if (!changes.size) break;
    for (const [i,shift] of changes) adjusted.set(i,(adjusted.get(i) || 0)-shift*100);
    shelf = anchored([...adjusted]);
  }
  return shelf;
}

// Raising a lake approach can put a hump across a stream. Pool successive
// uphill stations into a common grade, splitting the profile at every lake.
// Correct adverse grades in valley floors too. Keep the survey files intact.
function fitDrainage({ meta, shore, cutGrid, divisions }, { lines, lifts, network }, shelf, tiles, pass) {
  const { nx, ny, cell } = meta;
  const columns = (nx-1)*divisions+1, rows = (ny-1)*divisions+1, step = cell/divisions;
  const shifts = new Map();
  function spread({ x, y, h }, target) {
    const delta = target-h;
    const radius = Math.min(52,pass || Math.abs(delta)<.025 ? 7 : 13+4*Math.abs(delta))/step;
    const a = x*divisions, b = y*divisions;
    for (let v=Math.max(0,Math.ceil(b-radius)); v<=Math.min(rows-1,b+radius); v++) {
      for (let u=Math.max(0,Math.ceil(a-radius)); u<=Math.min(columns-1,a+radius); u++) {
        const d = (a-u)**2+(b-v)**2;
        if (d>=radius*radius) continue;
        const i = v*columns+u;
        if (!shifts.has(i)) shifts.set(i,{ sum:0, weight:0 });
        const value = shifts.get(i), weight = 1/(.35+d)**2;
        value.sum += weight*delta*(1-smooth(.9,radius,Math.sqrt(d)));
        value.weight += weight;
      }
    }
  }
  function grade(points) {
    const runs = [];
    for (let i=0; i<points.length; i++) {
      const p = points[i];
      let start = i, sum = p.h, affected = p.affected, floor = p.floor;
      while (runs.length && runs.at(-1).level < Math.max(floor,sum/(i-start+1))) {
        const previous = runs.pop();
        start = previous.start;
        sum += previous.sum;
        affected ||= previous.affected;
        floor = Math.max(floor,previous.floor);
      }
      runs.push({ start, end:i, sum, affected, floor, level:Math.max(floor,sum/(i-start+1)) });
    }
    let changed = false;
    for (const { start, end, level, affected } of runs) {
      if (!affected && !network) continue;
      if (points[end].h-points[start].h < (affected ? .054 : .17)) continue;
      changed = true;
      for (let j=start; j<=end; j++) points[j].target = level;
    }
    // The downstream grade may never rise above a head fixed by a lake
    // or a previous reach. A run can be split by several separate lakes.
    for (const p of points) if ((p.target ?? p.h)>p.head+.005) {
      p.target = p.head;
      changed = true;
    }
    // An unchanged station still contributes zero displacement along the
    // channel. Only the adjacent banks need the full width of the taper.
    if (changed) for (const p of points) spread(p,p.target ?? p.h);
  }
  const heads = new Map(), outlets = [];
  for (const line of lines) if (line.length) {
    const start = line[0], end = line.at(-1);
    const x = (meta.originX ?? (nx-1)/2)+start[0]/cell, y = (ny-1)/2-start[1]/cell;
    const h = cutGrid(x,y)-(shelf?.depthAt(x,y)||0);
    const key = start.join();
    heads.set(key,h);
    outlets.push([key,end.join()]);
  }
  for (let n=0; n<outlets.length; n++) {
    let changed = false;
    for (const [a,b] of outlets) if (heads.get(a)<(heads.get(b) ?? Infinity)) {
      heads.set(b,heads.get(a));
      changed = true;
    }
    if (!changed) break;
  }
  for (const line of lines) if (line.length) {
    const dry = [];
    let head = heads.get(line[0].join());
    for (const [u,v] of line) {
      const x = (meta.originX ?? (nx-1)/2)+u/cell, y = (ny-1)/2-v/cell;
      const level = shore.waterAt(x,y);
      if (level!==undefined) {
        grade(dry);
        head = level;
        dry.length = 0;
        continue;
      }
      const depth = shelf?.depthAt(x,y) || 0;
      const lift = lifts[Math.round(2*y)*(2*nx-1)+Math.round(2*x)];
      const a = Math.round(x*divisions), b = Math.round(y*divisions);
      const tile = tiles.get(a-a%32+(b-b%32)*columns), j = b%32*32+a%32;
      const h = cutGrid(x,y)-depth;
      const floor = tile && tile.first[j]*step*step<15*15 ? Math.min(h,shore.levels[tile.ids[j]]) : -Infinity;
      head = Math.min(head,heads.get(u+','+v) ?? Infinity);
      dry.push({ x,y,h,floor,head,affected:Math.abs(lift)>.04 || Math.abs(depth)>.04 });
    }
    grade(dry);
  }
  const changes = new Map();
  for (const [i,{ sum,weight }] of shifts) {
    const u=i%columns, v=Math.floor(i/columns), x=u/divisions, y=v/divisions;
    if (shore.waterAt(x,y)!==undefined) continue;
    let shift = sum/weight;
    const east = (x-(meta.originX ?? (nx-1)/2))*cell, south = ((ny-1)/2-y)*cell;
    if (Math.abs(east-5773)<100) shift *= smooth(64,100,Math.hypot(east-5773,south-2841));
    const tile = tiles.get(i-u%32-(v%32)*columns);
    if (tile) {
      const j = v%32*32+u%32, distance = step*Math.sqrt(tile.first[j]);
      // Keep the newly supported waterline intact at the stream mouth.
      if (distance<18) {
        const h = cutGrid(x,y)-(shelf?.depthAt(x,y) || 0);
        const floor = Math.min(0,shore.levels[tile.ids[j]]-h);
        const limit = -.45 + Math.min(0,shift)*smooth(5,16,distance);
        shift = shift<0 ? Math.max(limit,Math.max(shift,floor)+Math.min(0,shift-floor)*smooth(7,18,distance))
          : shift*smooth(0,12,distance);
      }
    }
    // Do not excavate a second channel through the hand-fitted stair
    // or the confluence. Limit new corrections to the local drainage.
    if(Math.abs(east-3982)<60)shift*=smooth(35,59,Math.hypot(east-3981.79,south+5810.36));
    if (Math.abs(shift)>.01) changes.set(i,shift);
  }
  return changes;
}

// A few of the source triangles contain two different water planes. The
// intervening land can be narrower than one 5 m subdivision. Support its
// upper edge using the actual clipped shoreline, then let it fall away.
// Preserve all shared triangle edges so the next patch always meets it.
function narrowBank(water, u, v, height, cell) {
  const a=u-Math.floor(u), b=v-Math.floor(v);
  const interior = Math.min(a,b,1-a,1-b,Math.abs(a+b-1))*cell;
  if (interior<.001) return 0;
  let nearest=Infinity, other=Infinity, level;
  for (let j=0; j<water.length; j+=3) {
    const k=j%9===6 ? j-6 : j+3;
    const x=water[j], y=water[j+1], h=water[j+2], dx=water[k]-x, dy=water[k+1]-y;
    const t=clamp(((u-x)*dx+(v-y)*dy)/(dx*dx+dy*dy || 1));
    const d=(x+t*dx-u)**2+(y+t*dy-v)**2;
    if (d<nearest) {
      if (level!==h) other=nearest;
      nearest=d;
      level=h;
    } else if (level!==h) other=Math.min(other,d);
  }
  const metres=Math.sqrt(nearest)*cell;
  if (metres<.001 || metres>6 || height>=level) return 0;
  return (level-height)*smooth(0,1,interior)*(1-smooth(2,6,metres))*(1-smooth(.45,1,Math.sqrt(nearest/other)));
}

// A 5 m fill can straddle the shoreline. Pin the clipped vertices back
// onto that line, and use the very same triangles for ground queries.
function anchorEdges(surface, shore, { nx,cell }) {
  const adjusted = new Map();
  function patchAt(x,y,side) {
    const patch = surface.patchAt(x,y,side);
    // Interpolate the surrounding hillside normals through the shelf. The
    // stream-specific normals otherwise draw a hard square at a fill edge.
    if (patch) patch.bed = false;
    if (!patch) return patch;
    const source = shore.patchAt(x,y,side);
    if (!source) return patch;
    const key = 2*(y*nx+x)+side;
    if (adjusted.has(key)) return patch;
    const { land } = patch;
    const mixed = source.water?.some((h,i) => i%9===2 && h!==source.water[2]);
    const delta = new Float32Array(land.length/3);
    let changed = false;
    for (let i=0; i<land.length; i+=3) {
      const u = land[i], v = land[i+1];
      const shift = shore.waterAt(u,v) !== undefined ? surface.depthAt(u,v)
        : mixed ? narrowBank(source.water,u,v,land[i+2],cell) : 0;
      if (!shift) continue;
      delta[i/3] = shift;
      land[i+2] += shift;
      changed = true;
    }
    adjusted.set(key, changed ? delta : null);
    return patch;
  }
  function depthAt(u,v) {
    const d = surface.depthAt(u,v);
    const x = Math.floor(u), y = Math.floor(v), side = +(u-x+v-y>1);
    if (!surface.has(x,y) || !shore.patchAt(x,y,side)) return d;
    if (shore.waterAt(u,v) !== undefined) return 0;
    const patch = patchAt(x,y,side), delta = adjusted.get(2*(y*nx+x)+side);
    if (!delta) return d;
    const p = patch.land;
    for (let i=0; i<p.length; i+=9) {
      const k = i/3;
      if (!delta[k] && !delta[k+1] && !delta[k+2]) continue;
      const a = u-p[i], b = v-p[i+1];
      const bx = p[i+3]-p[i], by = p[i+4]-p[i+1], cx = p[i+6]-p[i], cy = p[i+7]-p[i+1];
      const det = bx*cy-by*cx;
      if (Math.abs(det)<1e-12) continue;
      const t = (a*cy-b*cx)/det, s = (b*bx-a*by)/det;
      if (t>=-1e-7 && s>=-1e-7 && t+s<=1.0000001) {
        return d - (1-t-s)*delta[k] - t*delta[k+1] - s*delta[k+2];
      }
    }
    return d;
  }
  return { has: surface.has, depthAt, patchAt };
}

// From a flight the game's small walking-distance texture has already faded.
// Pack only tiles within 16 m of a lake or a mapped channel. Each of
// the two layers has an extra pixel at every tile edge for filtering.
export function bankAtlas({ nx, ny, cell, lakes, originX=(nx-1)/2 }, lines, maxSize, step = 2, shores) {
  const side = 24, pitch = side + 2, band = 16/step;
  const width = Math.ceil((nx-1)*cell/step/side), height = Math.ceil((ny-1)*cell/step/side);
  const tiles = new Map();
  function draw(ring, channel) {
    for (let i = 0; i < ring.length-channel; i++) {
      const p = ring[i], q = ring[(i+1)%ring.length];
      const x = (channel ? p[0]+originX*cell : p[0]*cell)/step;
      const y = (channel ? (ny-1)*cell/2-p[1] : p[1]*cell)/step;
      const dx = (q[0]-p[0])*(channel ? 1 : cell)/step, dy = (q[1]-p[1])*(channel ? -1 : cell)/step;
      drawSpan(x,y,dx,dy,channel);
    }
  }
  function drawSpan(x,y,dx,dy,channel) {
    const length = dx*dx + dy*dy;
    if (!length) return;
    const left = Math.ceil(Math.min(x,x+dx)-band), right = Math.floor(Math.max(x,x+dx)+band);
    const bottom = Math.ceil(Math.min(y,y+dy)-band), top = Math.floor(Math.max(y,y+dy)+band);
    for (let j=Math.max(0,Math.floor((bottom-1)/side)); j<=Math.min(height-1,Math.floor((top+1)/side)); j++) {
      for (let k=Math.max(0,Math.floor((left-1)/side)); k<=Math.min(width-1,Math.floor((right+1)/side)); k++) {
        const id = j*width + k, a = k*side-1, b = j*side-1;
        if (!tiles.has(id)) tiles.set(id, new Uint8Array(2*pitch*pitch));
        const data = tiles.get(id);
        for (let v=Math.max(bottom,b); v<=Math.min(top,b+pitch-1); v++) {
          for (let u=Math.max(left,a); u<=Math.min(right,a+pitch-1); u++) {
            const t = clamp(((u-x)*dx+(v-y)*dy)/length);
            const d = (u-x-t*dx)**2 + (v-y-t*dy)**2;
            if (d >= band*band) continue;
            const at = 2*((v-b)*pitch + u-a)+channel;
            data[at] = Math.max(data[at], Math.round(255*(1-Math.sqrt(d)/band)));
          }
        }
      }
    }
  }
  if (shores) {
    const scale=cell/step;
    for(let i=0;i<shores.length;i+=5)drawSpan(shores[i]*scale,shores[i+1]*scale,
      (shores[i+2]-shores[i])*scale,(shores[i+3]-shores[i+1])*scale,0);
  } else for (const lake of lakes) for (const ring of [lake.outline,...(lake.islands ?? [])]) draw(ring, 0);
  for (const line of lines) draw(line, 1);
  const columns = Math.max(1, Math.ceil(Math.sqrt(tiles.size))), size = pitch*columns;
  if (columns>255 || size>maxSize) {
    if (step>=8) throw Error('The bank texture exceeds the GPU limit.');
    return bankAtlas({nx,ny,cell,lakes,originX},lines,maxSize,step+1,shores);
  }
  const lookup = new Uint8Array(width*height*2), values = new Uint8Array(2*size*size);
  let slot = 0;
  for (const [id, data] of tiles) {
    const x = slot % columns, y = Math.floor(slot / columns);
    lookup[2*id] = x+1;
    lookup[2*id+1] = y+1;
    for (let j=0;j<pitch;j++) values.set(data.subarray(2*j*pitch,2*(j+1)*pitch), 2*((y*pitch+j)*size+x*pitch));
    slot++;
  }
  return { lookup, values, width, height, size, step, side, pitch };
}
