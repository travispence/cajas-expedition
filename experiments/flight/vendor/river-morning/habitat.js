// Adapted for Cajas Expedition from River Morning (src/fish/FishHabitat.ts).
// Copyright (c) 2026 Prasenjit. MIT, see LICENSE.txt in this directory.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export class Habitat {
  constructor(rocks) {
    this.rocks = rocks;
  }

  /** Unit direction toward deeper water (central differences over 0.5 m), zero on a flat bed. */
  deeper(x, z, out) {
    const e = 0.5;
    const gx = this.depthAt(x + e, z) - this.depthAt(x - e, z);
    const gz = this.depthAt(x, z + e) - this.depthAt(x, z - e);
    const l = Math.hypot(gx, gz);
    out.x = l > 1e-4 ? gx / l : 0;
    out.z = l > 1e-4 ? gz / l : 0;
    return out;
  }

  /** Distance to the nearest rock surface (m, negative inside its footprint) and that rock. */
  nearestRock(x, z) {
    let best = Infinity, rock = null;
    for (const r of this.rocks) {
      const d = Math.hypot(x - r.x, z - r.z) - r.r;
      if (d < best) { best = d; rock = r; }
    }
    return { d: best, rock };
  }
  refuge(x, z, awayX, awayZ, reach, minDepth, out) {
    const w = { waterY: 0, bedY: 0, depth: 0, flowX: 0, flowZ: 0, speed: 0 };
    let best = -Infinity;
    out.x = x;
    out.z = z;
    for (let a = 0; a < 24; a++) {
      const ang = (a / 24) * Math.PI * 2;
      for (const d of [reach * 0.35, reach * 0.65, reach]) {
        const px = x + Math.cos(ang) * d, pz = z + Math.sin(ang) * d;
        if (!this.at(px, pz, w) || w.depth < minDepth * 0.6) continue;
        const away = (Math.cos(ang) * awayX + Math.sin(ang) * awayZ);
        const score = Math.min(w.depth, minDepth * 2) + away * 1.2 - d * 0.05;
        if (score > best) { best = score; out.x = px; out.z = pz; }
      }
    }
    return out;
  }
}
