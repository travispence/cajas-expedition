// Contour geometry and pacing for the loading map. No DOM and no imports, so
// the worker, the main-thread fallback and the tests share the same code.

// Metres between lines. Every fourth line is heavier.
export const CONTOUR = 25;

// Trace the closed edges of all ground at or above a level. The grid gets a
// low border, so every line closes on itself. Each grid edge is crossed at
// most once and every crossing leads to exactly one other, which lets a flat
// table replace the usual search for matching segment ends.
export function contourTracer(heights, width, height) {
  const w = width+2, h = height+2, z = new Float32Array(w*h).fill(-1e5);
  for (let y=0;y<height;y++) z.set(heights.subarray(y*width,(y+1)*width),(y+1)*w+1);
  const next = new Int32Array(2*w*h).fill(-1);
  const starts = new Int32Array(2*w*h);
  return level => {
    let count = 0;
    const link = (from,to) => {next[from]=to;starts[count++]=from;};
    for (let y=0;y<h-1;y++) for (let x=0,i=y*w;x<w-1;x++,i++) {
      const code = (z[i]>=level ? 1 : 0) | (z[i+1]>=level ? 2 : 0) |
        (z[i+w+1]>=level ? 4 : 0) | (z[i+w]>=level ? 8 : 0);
      if (!code || code===15) continue;
      const top=2*i, left=top+1, right=left+2, bottom=top+2*w;
      switch (code) {
        case 1: link(left,top); break;
        case 2: link(top,right); break;
        case 3: link(left,right); break;
        case 4: link(right,bottom); break;
        case 5: link(left,top); link(right,bottom); break;
        case 6: link(top,bottom); break;
        case 7: link(left,bottom); break;
        case 8: link(bottom,left); break;
        case 9: link(bottom,top); break;
        case 10: link(top,right); link(bottom,left); break;
        case 11: link(bottom,right); break;
        case 12: link(right,left); break;
        case 13: link(right,top); break;
        case 14: link(top,left); break;
      }
    }
    const loops = [];
    for (let k=0;k<count;k++) {
      if (next[starts[k]]<0) continue;
      const loop = [];
      for (let edge=starts[k];next[edge]>=0;) {
        const i=edge>>1, down=edge&1, a=z[i], b=z[i+(down ? w : 1)];
        const t=(level-a)/(b-a), x=i%w-1, y=Math.floor(i/w)-1;
        loop.push(down ? x : x+t, down ? y+t : y);
        const following=next[edge];
        next[edge]=-1;
        edge=following;
      }
      loops.push(loop);
    }
    return loops;
  };
}

// Reported percentages follow the code. These shares follow the clock, so
// the map fills at an even rate. Most of the wait is one long terrain step.
const SHARE = [[0,0],[6,.02],[15,.05],[18,.32],[48,.44],[60,.5],[63,.55],[68,.74],[70,.78],[86,.86],[90,.91],[94,.95],[100,1]];
export function pace(percent) {
  const p = Math.min(100,Math.max(0,percent));
  const i = Math.max(1,SHARE.findIndex(([at])=>at>=p));
  const [a,from]=SHARE[i-1], [b,to]=SHARE[i];
  return from+(to-from)*(p-a)/(b-a);
}

// Keep drawing during a long step without claiming it has finished. The
// estimate closes in on the next milestone and stops short of it.
export function estimate(percent, seconds) {
  const from = pace(percent);
  if (from>=1) return 1;
  const next = SHARE.find(([at])=>at>percent)[1], span = next-from;
  return from+.9*span*(1-Math.exp(-Math.max(0,seconds)/Math.max(1.5,42*span)));
}

// Half follows altitude and half follows area. A plain altitude scale would
// spend a third of the wait in a few deep valleys.
export function elevationScale(heights) {
  const sorted = Float32Array.from(heights).sort(), last = sorted.length-1;
  const low = Math.floor(sorted[Math.round(last*.004)]/CONTOUR)*CONTOUR, high = sorted[last];
  return {low, high, at(p) {
    if (p<=0) return low;
    if (p>=1) return high+1;
    return .5*(low+(high-low)*p)+.5*Math.max(low,sorted[Math.round(last*p)]);
  }};
}
