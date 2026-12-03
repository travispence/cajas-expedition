// Generated from Taller llaviucu-boulders/placement.mjs by tools/sync-llaviucu-boulders.mjs.
import {generateRockGeometry,subdivideSupport,surfaceVectors} from './rock.js';
// Metres, Y up. Each accepted rock keeps its own shape seed in both layouts.
export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function channel(z) { return .85 * Math.sin(z * .42); }

export function groundAt(site, x, z) {
  const rough = .038 * Math.sin(2.1*x - .7*z) + .026 * Math.cos(1.5*z + .33*x);
  if (site === 'bed') {
    const bank = Math.min(1, Math.abs(x-channel(z)) / 2);
    return .09*z + .65 * bank**2 + rough;
  }
  return -.044*x + .036*z + .15*Math.cos(x*.42 + z*.24) + rough;
}

export function arrange(site, seed, layout = 'field') {
  const bed = site === 'bed';
  const shapes = random(seed), locations = random(seed ^ 0x7547b012);
  const rocks = [];
  const centers = bed ? [[0,3],[0,-.5],[0,-3.6]] : [[2.6,2.1],[-3.7,-2.4],[3.1,-4]];
  for (let i = 0; i < (bed ? 62 : 18); i++) {
    const group = i % centers.length;
    const size = i === 0 ? (bed ? 1.1 : 2.9) : i < 3 ? .9 + shapes()*.35
      : (bed ? .12 : .23) + shapes()**2 * (bed ? .62 : .70);
    const shapeSeed = Math.floor(shapes() * 4294967296);
    const yaw = shapes()*Math.PI*2;
    const burial = (bed ? .16 : .23) + shapes()*.19;
    const [cx,cz] = centers[group];
    const bounds = bed ? [3.0,5.5] : [6.7,5.4];
    let x, z, accepted = false;
    for (let trial = 0; trial < 180; trial++) {
      if (layout === 'scatter') {
        x = (locations()*2-1)*bounds[0]; z = (locations()*2-1)*bounds[1];
      } else if (i < 3) {
        z = cz; x = bed ? channel(z) + (group-1)*.44 : cx;
      } else {
        const angle = locations()*Math.PI*2;
        const r = Math.sqrt(locations());
        z = cz + r*Math.sin(angle)*(bed ? 2.8 : 1.6);
        x = (bed ? channel(z) : cx) + r*Math.cos(angle)*(bed ? 1.40 : 2.65);
      }
      if (Math.abs(x)>bounds[0] || Math.abs(z)>bounds[1]) continue;
      if (rocks.every(p => Math.hypot(x-p.x,z-p.z) >= (p.size+size)*.49)) {
        accepted = true; break;
      }
    }
    if (accepted) rocks.push({id:i+1, x,z,yaw,size,seed:shapeSeed,burial,
      shape:bed && size<.48 ? 'cobble' : 'moraine'});
  }
  return rocks;
}

export function worldXZ(rock, lx, lz) {
  const c = Math.cos(rock.yaw), s = Math.sin(rock.yaw);
  return [rock.x+c*lx+s*lz, rock.z-s*lx+c*lz];
}

// Use every basal mesh vertex. Even the lowest downhill contact is embedded.
export function seatRock(rock, geometry, terrain, burialScale=1) {
  const p = geometry.positions;
  let low = Infinity;
  for (let v=0; v<p.length; v+=3) {
    if (p[v+1] !== 0) continue;
    const [x,z] = worldXZ(rock,p[v],p[v+2]);
    low = Math.min(low,terrain(x,z));
  }
  return low - geometry.bounds.max[1]*rock.burial*burialScale;
}

// Alternate broken, plane-sided erratics with the rounded moraine family.
// Uniform scaling preserves face normals, local origin and basal contacts.
export function specimen(pose, revision=2) {
  const resolution=pose.id<=3 ? 48 : 12;
  const support=pose.id<=3 ? 'shared-v1' : undefined;
  const params={seed:pose.seed, resolution, support, size:pose.size, shape:pose.shape};
  if(pose.shape==='cobble' || pose.id%3===0) return generateRockGeometry(params);
  // Cut the shared coarse triangles before deriving their finer visual surface.
  const refine=revision===2 && resolution===48;
  const base=generateRockGeometry({resolution:refine?24:resolution,support,seed:pose.seed,rounding:.12,jointDepth:.96});
  const {min,max}=base.bounds;
  const scale=pose.size/Math.max(...max.map((v,i)=>v-min[i]));
  for(let k=0;k<base.positions.length;k++) base.positions[k]*=scale;
  for(const box of [base.bounds,base.contact]) {
    box.min=box.min.map(v=>v*scale);
    box.max=box.max.map(v=>v*scale);
  }
  base.params={...base.params,shape:'moraine',size:pose.size,form:'fractured-erratic-v1'};
  if(revision===1) return base;
  const positions=base.positions, joint=base.fields.joint;
  const rng=random(pose.seed), offset=(rng()-.5)*.13, phase=rng()*6.28;
  const width=pose.size, height=base.bounds.max[1];
  const cut=new Float32Array(joint.length);
  for(let i=0;i<joint.length;i++) {
    const k=3*i,x=positions[k]/width,y=positions[k+1]/height,z=positions[k+2]/width;
    if(y<.10) continue;
    // Two oblique discontinuities cross and terminate against the older joint.
    const drift=.012*Math.sin(14*z+5*y+phase)+.009*Math.sin(21*y-9*x);
    const first=Math.abs(x+.40*z-.31*y+.14+offset+drift);
    const cross=Math.abs(z-.57*x+.38*y-.22-offset+.015*Math.sin(17*x+phase));
    const seam=d=>Math.max(0,1-d/.054)**1.25;
    const taper=Math.min(1,(y-.10)/.16);
    const split=Math.max(seam(first),seam(cross)*Math.min(1,y*1.65));
    cut[i]=Math.max(joint[i]*.87,split)*taper;
    joint[i]=Math.max(joint[i],split*taper);
    // Retract points radially. The fixed basal footprint carries the original seat.
    const r=Math.hypot(x,(y-.45)*height/width,z);
    const fraction=.074*cut[i]/Math.max(.18,r);
    positions[k]*=1-fraction;
    positions[k+1]-=(y-.45)*height*fraction;
    positions[k+2]*=1-fraction;
  }
  const vectors=surfaceVectors(positions,base.indices);
  base.normals=vectors.normals;base.fields.curvature=vectors.curvature;base.fields.fracture=cut;
  base.params.form='fractured-erratic-v2';
  return refine?subdivideSupport(base):base;
}
