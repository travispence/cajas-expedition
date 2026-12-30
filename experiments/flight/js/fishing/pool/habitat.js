import {Habitat, rng} from '../../../vendor/river-morning/habitat.js';
import {clamp} from '../../motion.js';
import {shoreRingSegments} from '../../shore-habitat.js';
import {lakeProfile,modeledDepth} from '../../lake-bed.js';

function inside(x,y,ring) {
  let hit = false, [a,b] = ring.at(-1);
  for (const [u,v] of ring) {
    if ((v>y)!==(b>y) && x < u+(a-u)*(y-v)/(b-v)) hit = !hit;
    a=u; b=v;
  }
  return hit;
}

function lakeAtBank(world,bank) {
  if (!world.lakes || !world.meta) return null;
  const p = bank.point(bank.mid,0);
  const {cell,nx,ny,originX=(nx-1)/2} = world.meta;
  const x = originX+p.x/cell, y = (ny-1)/2-p.z/cell;
  return world.lakes.find(l => Math.abs(l.worldY-bank.level)<.02 &&
    inside(x,y,l.outline) && !l.islands?.some(r => inside(x,y,r)));
}

function edgeDistanceSq(seg,p) {
  const dx=p.x-seg.x,dz=p.z-seg.z;
  const t=clamp(dx*seg.ux+dz*seg.uz,0,seg.end-seg.start);
  return (dx-t*seg.ux)**2+(dz-t*seg.uz)**2;
}

function shoreDistance(segments,p) {
  let best=Infinity;
  for(const seg of segments) best=Math.min(best,edgeDistanceSq(seg,p));
  return Math.sqrt(best);
}

// A point within R of the centre can be at most R farther from its
// nearest edge. An edge over 2R beyond the centre's nearest edge can
// never win. This keeps the moving kayak grid exact on large lakes.
function nearbyBanks(lake,meta,bank,nx,nz) {
  if(!lake)return [];
  const segments=[lake.outline,...(lake.islands??[])].flatMap(ring=>shoreRingSegments(ring,meta).segments);
  const mid=bank.point((nz-1)*cell/2,0);
  const reach=shoreDistance(segments,mid)+Math.hypot(nx-1,nz-1)*cell;
  return segments.filter(seg=>edgeDistanceSq(seg,mid)<=reach*reach);
}

// Local metres. The angler is at the origin, -Z points into the lake.
// The shoreline and rock exclusions come from the game. Only the slope is
// survey-informed. Weed beds and feeding lies are invented for the outing.
const cell = .2;

// A narrow spit or rock shelf can divide the fan. The bottom beyond it
// still renders, but the angler can't draw a trout through dry ground.
function connectedWater(field, nx, mid) {
  const center = Math.round(mid / cell) * nx + (nx - 1) / 2;
  // The sampled shoreline can round the centre onto the edge of a rock.
  // Use the nearest wet cell in the middle of the verified casting strip.
  let start = center;
  if (!field[start]) {
    let best = Infinity;
    for (let i=0; i<field.length; i++) {
      if (!field[i]) continue;
      const d = (i%nx - (nx-1)/2)**2 + (Math.floor(i/nx) - mid/cell)**2;
      if (d<best) {start=i; best=d;}
    }
  }
  const queue = new Int32Array(field.length);
  let count = 0;
  function visit(i) {
    if (field[i] > 0) {
      field[i] *= -1;
      queue[count++] = i;
    }
  }
  visit(start);
  for (let j=0; j<count; j++) {
    const i = queue[j];
    if (i % nx) visit(i - 1);
    if (i % nx < nx - 1) visit(i + 1);
    visit(i - nx);
    visit(i + nx);
  }
  for (let i=0; i<field.length; i++) field[i] = Math.max(0, -field[i]);
  return {x:(start%nx - (nx-1)/2)*cell, z:-Math.floor(start/nx)*cell};
}

export class LakePool extends Habitat {
  constructor(bank, world, angler, seed) {
    super([]);
    this.bank = bank;
    this.level = bank.level;
    this.height = bank.eye - bank.level;
    this.wind = angler.wind;
    const lake = lakeAtBank(world,bank);
    this.lake = lake;
    this.profile = lakeProfile(lake);
    const d = bank.mid - 1.5;
    this.near = Math.max(2.15, d - 4);
    this.far = d + 7;
    this.width = Math.min(6.4, bank.spread * 1.85);
    const nx = this.nx = Math.ceil(this.width / cell) * 2 + 1;
    const nz = Math.ceil(this.far / cell) + 1;
    const banks = nearbyBanks(lake,world.meta,bank,nx,nz);
    const field = this.field = new Float32Array(nx * nz);
    const depths = this.depths = new Float32Array(nx * nz);
    // Casts from different banks and kayaks share a depth estimate at
    // the same world position. Fall back to the wet edge without a ring.
    const edges = new Float32Array(nx);
    for (let j = 0; j < nz; j++) {
      const dist = j * cell;
      for (let i = 0; i < nx; i++) {
        const x = (i - (nx - 1) / 2) * cell;
        const p = bank.point(dist, x);
        if (world.sampleWaterLevel(p.x,p.z) !== bank.level ||
            world.sampleHeight(p.x,p.z) > bank.level + .055) {
          edges[i] = dist;
          continue;
        }
        const offshore = banks.length ? shoreDistance(banks,p) : dist - edges[i];
        const depth = depths[j * nx + i] = modeledDepth(this.profile,offshore);
        if (dist < this.near || dist > this.far || Math.abs(x) > dist * .57) continue;
        // Keep a minimum swimming corridor for the fictional game. Cap
        // the simulated column at the upper 2 m, where a fly is visible.
        field[j * nx + i] = clamp(depth, .38, 2);
      }
    }

    this.center = connectedWater(field, nx, bank.mid);
    const random = rng(seed);
    this.stations = [];
    const add = (kind, x, distance, cm, range, holds=false) => {
      // Keep the opening pair within reach. Farther out, game trout
      // patrol the local contours, with browns favouring deeper water.
      let p = this.target(x, -distance);
      if (this.stations.length >= 2) p = this.feedingLie(p, kind==='brown' ? 2.2 : 1.25);
      const length = (cm + Math.floor(random() * 4)) / 100;
      this.stations.push({...p, kind, length, range, holds, suspend:.18});
    };
    add('rainbow', -1.45, d - .56, 33, 1.05, true);
    add('brown', 1.86, d + 1.08, 50, 1.28);
    add('rainbow', -.36, d + 3.6, 41, 1.83);
    add('brown', -3.44, d + 2.64, 44, 1.4);
    add('rainbow', 3.33, d + 4.33, 37, 1.53);
    // A snag on one side is visible in the water and changes the fight.
    const patch = this.target(2.78,-d + .28);
    this.cover = this.depthAt(patch.x + .42,patch.z) > .32 && patch.x > 1.8 &&
      this.depthAt(patch.x,patch.z,depths) < 1.85
      ? {...patch, r:.57} : null;
  }

  feedingLie(anchor, preferredDepth) {
    let best = anchor, cost = Infinity;
    for (let i=-4; i<=4; i++) for (let j=-4; j<=4; j++) {
      const x = anchor.x + i*.4, z = anchor.z + j*.4;
      if (!this.clear(x,z,.4)) continue;
      const spacing = Math.min(...this.stations.map(p=>Math.hypot(p.x-x,p.z-z)));
      const depth = this.depthAt(x,z,this.depths);
      const penalty = Math.abs(Math.min(3,depth)-preferredDepth) +
        .014*(i*i+j*j) + 2*Math.max(0,2.25-spacing);
      if (penalty < cost) {
        cost = penalty;
        best = {x,z};
      }
    }
    return best;
  }

  depthAt(x,z,field=this.field) {
    const i = Math.round(x / cell) + (this.nx - 1) / 2;
    if (i < 0 || i >= this.nx || z > 0) return 0;
    return field[Math.round(-z / cell) * this.nx + i] || 0;
  }

  at(x,z,w) {
    w.depth = this.depthAt(x,z);
    w.waterY = 0;
    w.bedY = -w.depth;
    w.flowX = this.wind * .065;
    w.flowZ = -.013;
    w.speed = Math.hypot(w.flowX, w.flowZ);
    return w.depth > 0;
  }

  currentAt(x,y,z,out) {
    const depth = this.depthAt(x,z);
    const k = depth ? (8 / 7) * clamp(1 + y / depth,.02,1) ** (1 / 7) : 0;
    out.x = this.wind * .065 * k;
    out.z = -.013 * k;
    return out;
  }

  sample(x,z,w) {
    w.wet = this.at(x,z,w);
    w.y = 0;
    w.groundY = w.bedY;
    return w;
  }

  clear(x,z,r) {
    return this.depthAt(x,z) && this.depthAt(x+r,z) && this.depthAt(x-r,z) &&
      this.depthAt(x,z+r) && this.depthAt(x,z-r);
  }

  // Stay inside the connected, fishable part of the pool. Search out from
  // the validated bank centre if a cast would hit land or overshoot.
  target(x,z) {
    z = clamp(z, -this.far + .55, -this.near - 1);
    x = clamp(x, -this.width + .36, this.width - .36);
    const center = this.center;
    for (let i=0; i<=64; i++) {
      const t = i / 64, u = x * (1 - t) + center.x*t, v = z * (1 - t) + center.z*t;
      if (this.clear(u,v,.26)) return {x:u, z:v};
    }
    return {...center};
  }
}
