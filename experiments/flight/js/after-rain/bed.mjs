// Metres, +Z downstream. The 40 m map does not resolve this channel.
// The hydraulic grid and the rendered meshes sample the same stone profiles.
export const dx = .125, nx = 65, nz = 169, count = nx * nz;
export const X = i => (i % nx - 32) * dx;
export const Z = i => (Math.floor(i / nx) - 84) * dx;
export const clamp = (a, lo=0, hi=1) => Math.min(hi, Math.max(lo,a));
export function smooth(a,b,t) {
  const v = clamp((t-a)/(b-a));
  return v*v*(3-2*v);
}
export const center = z => .49 * Math.sin(z * .52 + .4) + .13 * Math.sin(z * 1.21) - .18;
export const width = z => 1.32 + .24 * Math.cos(z * .83 - .56) + .12 * Math.sin(z * 1.64);
export function grade(z) {
  return -.032*z + .38*smooth(-4.9,-5.8,z) + .33*smooth(-2.6,-3.35,z)
    + .24*smooth(-7.7,-8.5,z) - .24*smooth(4.2,5.15,z) - .18*smooth(7.8,8.6,z);
}
export function ground(x,z) {
  const r = Math.abs(x - center(z)), w = width(z);
  const rough = .028*Math.cos(5*x+2*z)*Math.cos(4.2*z-x) + .016*Math.sin(14*x+1.2*z)*Math.cos(11.5*z)
    + .025*Math.sin(2*x-2*z);
  // The west bench has a second shallow course around a grassy hummock.
  const branch = -2.1 + .135*z*z - .24*Math.cos(z*1.18);
  const sill = .308 + .052*Math.cos(1.46*z) + .38*smooth(.28,.95,Math.abs(x-branch)) + .73*smooth(3.28,4.65,Math.abs(z));
  const bank = .09*(r/w)**2 + .36*smooth(w-.37,w+.53,r) + .13*Math.max(0,r-w);
  const profile = Math.min(sill, bank) + .15*smooth(2.9,4,r) + .15*Math.max(0,r-4)
    + .65*smooth(2.82,4,Math.abs(x));
  const seam=clamp(.48*x+.36*Math.sin(x*3.36)+.37*Math.sin(x*6.3+z*.64),-.84,.84);
  const broken=grade(z+seam)-grade(z);
  return grade(z) + profile + rough + broken*smooth(.6,1.8,Math.abs(z))*(1-smooth(2,3.2,r))
    + smooth(.3,.95,profile) * (.19*Math.sin(.95*x+1.24*z)+.105*Math.sin(2*x-.69*z));
}

// x, z, radii, height above the local grade, yaw. Flat crowns define the ford.
export const steps = [
  [-1, 2.125,.26,.33,.52,-.07], [-.375,2.375,.226,.27,.328,.24],
  [.25,2.25,.231,.28,.406,-.28], [.875,2,.247,.31,.46,.35], [1.5,1.875,.3,.32,.625,.05],
];
const blocks = [
  [.25,-.625,.64,.85,.79,-.45],[-1.13,.02,.44,.42,.35,.35],[1.24,.72,.43,.32,.27,.4],
  [-1.22,-2.875,.67,.76,.93,.78],[.16,-3.19,.49,.43,.54,-.7], [1.2,-2.36,.78,.6,.94,.3],
  [-.49,-5.625,.62,.77,.74,.3],[1.10,-5.75,.69,.57,.88,.35],[.37,-4.55,.27,.31,.32,.1],
  [-.76,-2.20,.39,.34,.29,.52],[-.46,-4.07,.27,.39,.335,.42],[.91,-3.85,.49,.63,.74,.07],[-.98,-6.94,.42,.41,.67,.2],
  [.12,-8.25,.49,.67,.48,.17],[1.67,-7.11,.61,1,.57,-.19],[-.91,-7.875,.34,.56,.49,.3],
  [.29,4.97,.63,.65,.47,.51],[-.93,4.3,.51,.41,.37,-.4],[1.21,4.35,.66,.74,.74,-.72],
  [.47,6.66,.31,.61,.29,.15],[-1.27,6.18,.53,.52,.3,-.64],[-.09,8.17,.44,.6,.42,.31],
  [-1.57,-1.56,.36,.64,.58,.01],[-1.52,1.09,.47,.62,.54,.1],[-2.77,.67,.36,.46,.47,-.7],
  [1.93,-.84,.75,.86,1.03,-.2],[-2.26,3.34,.69,.6,.76,.28],[2.02,3.13,.57,.65,.65,-.07],
];
export const rocks = [...steps,...blocks].map(([x,z,a,b,h,r],i) =>
  ({x,z,a,b,h,r,c:Math.cos(r),s:Math.sin(r),top:grade(z)+h, step:i<steps.length, id:i}));

export function crown(rock,x,z) {
  const u=((x-rock.x)*rock.c + (z-rock.z)*rock.s)/rock.a;
  const v=((z-rock.z)*rock.c - (x-rock.x)*rock.s)/rock.b;
  const d=Math.max(Math.abs(u+.14*v),Math.abs(v-.06*u),Math.abs(.68*u-.71*v),Math.abs(.79*u+.5*v));
  const uneven = (.09*u - .055*v + .06*Math.sin(4*u+rock.id)*Math.sin(5*v)) * (rock.step?.09:rock.h);
  return rock.top - (.65+rock.h)*Math.max(0,d-(rock.step?.65:.35))**2.1*1.9 + uneven;
}
export function bedHeight(x,z) {
  let y = ground(x,z);
  for (const rock of rocks) {
    if (Math.abs(x-rock.x) < 1.9*Math.max(rock.a,rock.b) && Math.abs(z-rock.z)<1.9*Math.max(rock.a,rock.b))
      y=Math.max(y,crown(rock,x,z));
  }
  return y;
}
export function makeBed() {
  return Float64Array.from({length:count},(_,i)=>bedHeight(X(i),Z(i)));
}
export function sample(array, x, z) {
  const a=clamp(x/dx+32,0,nx-1.001),b=clamp(z/dx+84,0,nz-1.001);
  const i=Math.floor(a)+nx*Math.floor(b),f=a%1,g=b%1;
  return (1-g)*((1-f)*array[i]+f*array[i+1])+g*((1-f)*array[i+nx]+f*array[i+nx+1]);
}
