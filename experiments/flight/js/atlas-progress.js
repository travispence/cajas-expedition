// The map covers the DEM rectangle. Its squares are an exploration record,
// independent of both the hiker's last safe position and the guided journal.
export const GRID = 192;
export const ATLAS_KEY = 'cajas-field-atlas-v1';
const bytes = GRID * GRID / 8;
const clampCell = i => Math.max(0, Math.min(GRID - 1, Math.floor(i)));
export const distanceTo = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
// S/N ("sin nombre") is a placeholder in the source inventory.
export const lakeName = lake => lake.name && lake.name!=='S/N' ? lake.name : '';

// Prefer a basin just beyond the area a gliding condor can chart.
export function nextLake(water, pilot, offered=new Set()) {
  let target=null, best=Infinity;
  // Mix a nameless shoreline into every third set of suggestions. Avoid
  // going back and forth between the two closest lakes on repeated clicks.
  const preferNamed=offered.size%3!==2;
  for(const pool of water){
    if(pool.charted || offered.has(pool))continue;
    const gap=distanceTo(pool,pilot);
    const score=Math.abs(gap-2100)+(Boolean(lakeName(pool.lake))===preferNamed?0:35000)+
      (pool.lake.area<24000?3000:0)+(gap<1400?2800:0);
    if(score<best){target=pool;best=score;}
  }
  return target;
}

// Some lake centroids sit outside this particular terrain crop. Use a
// shoreline vertex actually inside it so those lakes can also be charted.
export function lakePoint(lake, world) {
  const {width, depth, meta} = world;
  if (Math.abs(lake.worldX - (world.centerX??0)) <= width / 2 && Math.abs(lake.worldZ) <= depth / 2)
    return {x:lake.worldX, z:lake.worldZ};
  const point = lake.outline.find(([x, y]) => x >= 0 && x <= meta.nx - 1 && y >= 0 && y <= meta.ny - 1);
  if (!point) return null;
  return {x:(world.centerX??0)+(point[0] / (meta.nx-1) - .5) * width, z:(.5 - point[1] / (meta.ny-1)) * depth};
}

export function createAtlasProgress(world, sites, storage) {
  // Keep the 192 historic columns and the v1 save payload byte-for-byte.
  // The strip stores its own survey bits so old journals never slide east.
  const added = 2*(world.centerX??0), core = world.width-added;
  const extra = Math.round(GRID*added/core), columns = GRID+extra;
  const fields = new Uint8Array(bytes + extra*GRID/8);
  const address = i => {
    const x = i%columns, y = Math.floor(i/columns);
    return x < GRID ? y*GRID+x : GRID*GRID+y*extra+x-GRID;
  };
  const visited = new Set(), prints = new Set();
  const known = new Set(sites.map(s => s.id));
  const cx = x => !extra || x<core/2 ? clampCell((x/core+.5)*GRID)
    : GRID+Math.min(extra-1,Math.floor((x-core/2)*extra/added));
  const cz = z => clampCell((z / world.depth + .5) * GRID);
  const visible = i => { const bit = address(i); return !!(fields[bit >> 3] & (1 << (bit & 7))); };
  // Two basins straddle the old boundary. Keep discoveries made at the
  // original bank even when the expanded map can now show their centre.
  const original = extra && {width:core,depth:world.depth,
    meta:{nx:core/world.meta.cell+1,ny:world.meta.ny}};
  const water = world.lakes.flatMap(lake => {
    const point = lakePoint(lake, world);
    if (!point) return [];
    const pool={...point, lake, cell:cz(point.z)*columns + cx(point.x)};
    if (original && lake.worldX>core/2) {
      const bank=lakePoint(lake,original);
      if (bank) pool.bank=cz(bank.z)*columns + Math.min(GRID-1,cx(bank.x));
    }
    return [pool];
  });
  let count = 0, dirty = false, revision = 0, saved = true;
  let editing;
  let lastX, lastZ, lastMode, lastWrite = -Infinity;
  const sz = world.depth / GRID;
  function survey() {
    for (const pool of water) pool.charted = visible(pool.cell) || (pool.bank!=null && visible(pool.bank));
    count = water.reduce((n,pool) => n + Number(pool.charted), 0);
    revision++;
  }
  function merge() {
    const raw = storage.getItem(ATLAS_KEY);
    if (!raw) return;
    const record = JSON.parse(raw);
    if (record?.map?.length !== bytes * 4 / 3 || !Array.isArray(record.visited) || !Array.isArray(record.prints))
      throw Error('Unrecognized field atlas');
    const map = atob(record.map) + (extra && record.east ? atob(record.east) : "");
    if (map.length !== bytes && map.length !== fields.length) throw Error('Incomplete map');
    let expanded = false;
    for (let i=0; i<map.length; i++) {
      const union = fields[i] | map.charCodeAt(i);
      if (union !== fields[i]) expanded = true;
      fields[i] = union;
    }
    for (const id of record.visited) if (known.has(id)) visited.add(id);
    for (const id of record.prints) if (visited.has(id)) prints.add(id);
    if (expanded) survey();
    for (const pool of water) {
      if (pool===editing || !pool.charted || lakeName(pool.lake)) continue;
      const nick=record.nicknames?.[pool.lake.sourceId];
      if (typeof nick==='string')pool.nickname=nick.trim().slice(0,26);
      else delete pool.nickname;
    }
  }
  try {
    storage ??= globalThis.localStorage;
    merge();
  } catch { saved = false; }
  // Union the cells and collected stories first, so a second open tab
  // cannot replace last week's discoveries with a shorter trip.
  function flush() {
    if (!dirty) return;
    try {
      merge();
      const map = btoa(String.fromCharCode(...fields.subarray(0,bytes)));
      const east = extra ? btoa(String.fromCharCode(...fields.subarray(bytes))) : undefined;
      const nicknames=Object.fromEntries(water.filter(p=>p.nickname).map(p=>[p.lake.sourceId,p.nickname]));
      storage.setItem(ATLAS_KEY, JSON.stringify({map, east, visited:[...visited], prints:[...prints], nicknames}));
      saved = true;
    } catch { saved = false; }
    dirty = false;
  }
  function nickname(pool,name) {
    if(!water.includes(pool) || !pool.charted || lakeName(pool.lake))return false;
    editing=pool;
    pool.nickname=name.trim().slice(0,26);
    dirty=true;
    flush();
    editing=null;
    return true;
  }
  function uncover(p, radius) {
    let changed = false;
    for (let row=cz(p.z-radius); row<=cz(p.z+radius); row++) {
      const dz = (row+.5) * sz - world.depth*.5 - p.z;
      const span = Math.sqrt(Math.max(0, radius*radius - dz*dz));
      const end = cx(p.x+span);
      for (let col=cx(p.x-span); col<=end; col++) {
        const cell = row*columns + col;
        if (visible(cell)) continue;
        const bit = address(cell);
        fields[bit >> 3] |= 1 << (bit & 7);
        changed = true;
      }
    }
    if (changed) { dirty = true; survey(); }
  }
  function move(p, seconds) {
    if (dirty && seconds-lastWrite >= 3) { flush(); lastWrite=seconds; }
    if (lastMode === p.mode && Math.hypot(lastX-p.x, lastZ-p.z) < 32) return;
    lastX=p.x; lastZ=p.z; lastMode=p.mode;
    // Stamp only the present position. Map jumps never paint a straight
    // line of "travel" between distant basins.
    uncover(p, p.mode === 'flight' ? 1080 : 620);
  }
  function visit(site) {
    if (visited.has(site.id)) return false;
    visited.add(site.id);
    dirty = true;
    uncover(site, 1350);
    flush();
    return true;
  }
  function ink(site) {
    if (!visited.has(site.id) || prints.has(site.id)) return false;
    prints.add(site.id);
    dirty = true;
    uncover(site, 2380);
    flush();
    return true;
  }
  function nearest(p) {
    let match = null, d = Infinity;
    for (const site of sites) {
      const gap = distanceTo(p,site);
      if (gap < d) { match = site; d = gap; }
    }
    return match;
  }
  return {columns, move, visit, ink, visible, nearest, flush, water, visited, prints, nickname,
    get saved() { return saved; }, get revision() { return revision; }, get count() { return count; }};
}
