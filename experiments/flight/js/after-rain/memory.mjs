// The River Remembers. Shared by the field study and the standalone game.
// Times and stores are authored scenarios. All branches receive the same
// 23 mm storm as After the rain. There is no inferred gauge discharge.
export const end = 75;
export const barLimit = .43;
export const WEST=0, HILL=1, NORTH=2, LAKE=3, JOIN=4;
const rain=[0,0,.15,.5,.76,.82,.78,1,.78,.54,.31,.25,.11,0];
const sum=rain.reduce((a,b)=>a+b);
export const shower=rain.map(v=>v*23/sum);
const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x);

// Lag the storm input, then drain a pair of stores in series. Preserve
// water left in storage at the end rather than renormalising each peak.
function route(delay,fast,slow){
  const rates=[fast,slow].map(t=>1-Math.exp(-1/t));
  let a=0,b=0;
  return Array.from({length:end+1},(_,i)=>{
    a+=shower[i-delay]??0;
    const transfer=a*rates[0];
    a-=transfer;
    b+=transfer;
    const release=b*rates[1];
    b-=release;
    return release;
  });
}
const rock=route(2,1.65,3.2);
const scale=Math.max(...rock);
function bed(series){
  let peak=0,wet=0,pools=0;
  return series.map((flow,minute)=>{
    const stage=Math.sqrt(flow/scale);
    peak=Math.max(stage,peak);
    // The high-water line and the capillary fringe outlast isolated pools.
    const drying=1-ease((minute-50)/25);
    wet=Math.max(stage,wet*Math.exp(-1/33));
    pools=Math.max(stage,pools*Math.exp(-1/14));
    const level=stage*(1-ease((minute-60)/15));
    return {flow,level,wet:Math.max(level,wet*drying),pools:Math.max(level,pools*drying),
      wrack:Math.max(0,peak-level)*drying};
  });
}
export const curves=[rock,route(5,3,6),route(9,6,11),route(10,12,19)].map(bed);
export function confluence(west,north){
  // One minute of travel from the two observation points. Combine the
  // outflows before mapping discharge to the visible stage.
  return bed(west.map((_,i)=>i ? .42*west[i-1].flow+.58*north[i-1].flow : 0));
}
curves.push(confluence(curves[WEST],curves[NORTH]));
export function at(curve,minute){
  const t=Math.min(end,Math.max(0,minute));
  const a=curve[Math.floor(t)],b=curve[Math.ceil(t)],f=t%1;
  const blend=k=>a[k]+(b[k]-a[k])*f;
  return {level:blend('level'),wet:blend('wet'),pools:blend('pools'),wrack:blend('wrack')};
}
export function trend(curve,minute){
  const stage=at(curve,minute).level;
  const delta=at(curve,minute+.5).level-at(curve,minute-.5).level;
  return stage<.01?'low':Math.abs(delta)<.002?'steady':delta>0?'rising':'falling';
}
export function exposed(minute,west=curves[WEST]){
  return at(west,minute).level<barLimit;
}

// Interpolate both crossings of one level, independently of the speed
// of playback and the chart's horizontal sampling.
export function visits(curve,level=.34){
  const times=[];
  for(let i=1;i<curve.length;i++){
    const a=curve[i-1].level,b=curve[i].level;
    if((a<level)!==(b<level))times.push(i-1+(level-a)/(b-a));
  }
  return times;
}
