import {Habitat, rng} from '../../../vendor/river-morning/habitat.js';
import {clamp} from '../../motion.js';
import {lakeId as llaviucu} from '../../llaviucu/site.js';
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
const shelfSlope = .57;
// Extra room for wind drift and runs beyond the angler's aiming arc.
const waterLimit = 72;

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

// The visible group is a handful of fish passing this bank. Geography
// and a stable basin bias set a fictional mix. Visit seeds vary the lies
// and lengths independently of the number of fish a basin can support.
function population(lake,profile) {
  const roll=rng(lake?.sourceId ?? Math.round((lake?.worldY??0)*11));
  const area=lake?.area ?? Math.PI*(profile?.radius??72)**2;
  const room=clamp(Math.log2(Math.max(1,area/3100))/5.4,0,1);
  const depth=profile?clamp((profile.mean-.35)/9,0,1):.12+.49*room;
  const capacity=.43*room+.57*depth;
  const native=lake?.sourceId===llaviucu;
  const side=roll()<.20?-1:1;
  const brown=clamp(.12+.48*depth+(roll()-.5)*.58,.06,.90);
  const count=native || capacity>.66?5:capacity>.26?4:3;
  return {side,count,native,capacity,brown};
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
    this.sampleFan(world);
    const random=rng(seed);
    const {side,count,native,capacity,brown}=population(lake,this.profile);
    const visit=rng(seed ^ (lake?.sourceId??0) ^ 0xa631);
    // Feeding trout approach the margins. In daylight move them out
    // across the same shelf, still within a short cast.
    const retreat=angler.rising?0:angler.light==='day'?1.45:.52;
    this.stations=[];
    const add=(kind,x,distance,cm,range,holds=false,variation=4)=>{
      const scatter=this.stations.length<2?.32:1.12;
      x=x*side+(visit()-.5)*scatter;
      distance+=retreat+(visit()-.5)*scatter;
      let p=this.target(x,-distance);
      if(this.stations.length>=2)p=this.feedingLie(p,kind==='brown'?2.2:1.25);
      const length=(cm+Math.floor(random()*variation))/100;
      this.stations.push({...p,kind,length,range,holds,suspend:.18+retreat*.13});
    };
    const growth=Math.round(capacity*8);
    add('rainbow',-1.45,d-.56,25+growth,1.05,true);
    add(capacity>.72 || visit()<brown?'brown':'rainbow',1.86,d+1.08,30+Math.round(capacity*22),1.28,false,10);
    add(visit()<brown*.52?'brown':'rainbow',-.36,d+3.6,33+growth,1.83);
    if(count>3)add(capacity>.75 || visit()<brown?'brown':'rainbow',-3.44,d+2.64,28+growth*2,1.4);
    // Llaviucu has an outlet record for the native climbing catfish.
    // Its exact lie on this simulated shelf is fictional. It stays low
    // and only investigates a sunken nymph in shallow water.
    if(native) {
      const p=this.feedingLie(this.target(.45,-d-.55),.92);
      this.stations.push({...p,kind:'catfish',length:(14+Math.floor(random()*6))*.01,range:.85,holds:true});
    }else if(count>4)add(visit()<brown?'brown':'rainbow',3.33,d+4.33,28+growth,1.53);
    // A snag on one side is visible in the water and changes the fight.
    const patch = this.target(2.78,-d + .28);
    this.cover = this.depthAt(patch.x + .42,patch.z) > .32 && patch.x > 1.8 &&
      this.depthAt(patch.x,patch.z,this.depths) < 1.85
      ? {...patch, r:.57} : null;
  }

  // Keep the connected near-shore grid for the school. Sample the
  // wider fan at the same 20 cm spacing, only along lines we actually
  // cast, drift or swim. Each cell belongs to this stand and lake.
  extend(world) {
    if(this.far>=58)return;
    const shelf=this.far;
    this.far=58;
    this.width=32;
    const stride=Math.ceil(waterLimit/cell)*2+1;
    const banks=nearbyBanks(this.lake,world.meta,this.bank,stride,Math.ceil(waterLimit/cell)+1);
    this.outer={banks,world,shelf,stride,cells:new Map()};
  }

  offshore(i,j,estimate) {
    const x=i*cell,d=j*cell;
    if(Math.abs(x)>waterLimit || d>waterLimit || d<this.near)return 0;
    const {banks,world,stride,cells}=this.outer;
    const index=j*stride+i;
    let depth=cells.get(index);
    if(depth===undefined){
      const p=this.bank.point(d,x);
      const wet=world.sampleWaterLevel(p.x,p.z)===this.level && world.sampleHeight(p.x,p.z)<=this.level+.055;
      if(!wet)depth=-1;
      else if(banks.length)depth=modeledDepth(this.profile,shoreDistance(banks,p));
      else{
        // Off the mapped outlines the fallback shelf levels out at
        // 20 metres from the wet edge. Walk back just that far.
        let edge=0;
        for(let k=j-1;k>0 && (j-k)*cell<20;k--){
          const q=this.bank.point(k*cell,x);
          if(world.sampleWaterLevel(q.x,q.z)!==this.level || world.sampleHeight(q.x,q.z)>this.level+.055){
            edge=k*cell;
            break;
          }
        }
        depth=modeledDepth(null,d-edge);
      }
      cells.set(index,depth);
    }
    return depth<0?0:estimate?depth:clamp(depth,.38,2);
  }

  sampleFan(world) {
    const {bank,lake}=this;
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
        if(banks.length && Math.abs(x)>dist*shelfSlope)continue;
        const p = bank.point(dist, x);
        if (world.sampleWaterLevel(p.x,p.z) !== bank.level ||
            world.sampleHeight(p.x,p.z) > bank.level + .055) {
          edges[i] = dist;
          continue;
        }
        const offshore = banks.length ? shoreDistance(banks,p) : dist - edges[i];
        const depth = depths[j * nx + i] = modeledDepth(this.profile,offshore);
        if (dist < this.near || dist > this.far || Math.abs(x) > dist * (this.far>30?.88:.57)) continue;
        // Keep a minimum swimming corridor for the fictional game. Cap
        // the simulated column at the upper 2 m, where a fly is visible.
        field[j * nx + i] = clamp(depth, .38, 2);
      }
    }

    this.center = connectedWater(field, nx, bank.mid);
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
    if(z>0)return 0;
    const dx=Math.round(x/cell), j=Math.round(-z/cell);
    const i=dx+(this.nx-1)/2, index=j*this.nx+i;
    // A fractional shelf ends before the last allocated grid row.
    if(this.outer && (j*cell>this.outer.shelf || i<0 || i>=this.nx || Math.abs(dx*cell)>j*cell*shelfSlope)){
      return this.offshore(dx,j,field===this.depths);
    }
    return i<0 || i>=this.nx?0:field[index] || 0;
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

  // A connected bay can still be behind an island. Check the retrieve
  // all the way back to the strip of water verified by fishingBank.
  openLine(x,z) {
    if(!this.depthAt(x,z))return false;
    const length=Math.hypot(x,z);
    for(let d=this.bank.mid-1.5;d<length;d+=cell){
      if(!this.depthAt(x*d/length,z*d/length))return false;
    }
    return true;
  }

  // Stay inside the connected, fishable part of the pool. Search out from
  // the validated bank centre if a cast would hit land or overshoot.
  target(x,z) {
    z = clamp(z, -this.far + .55, -this.near - 1);
    const limit=this.outer ? Math.min(this.width-.36,-z*.88) : this.width-.36;
    x=clamp(x,-limit,limit);
    const center = this.center;
    for (let i=0; i<=64; i++) {
      const t = i / 64, u = x * (1 - t) + center.x*t, v = z * (1 - t) + center.z*t;
      if (this.clear(u,v,.26) && (!this.outer || this.openLine(u,v))) return {x:u, z:v};
    }
    return {...center};
  }
}
