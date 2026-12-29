import {clamp,tau} from './lake-drawing.js';

// Millimetres, positive y down from the lake surface. A compressed teaching
// section runs from the stones of the outlet into a quiet bed of pondweed.
// Body lengths are illustrative. All scales share one coordinate system.
export const minZoom=1,maxZoom=1400;
const ramp=t=>t*t*(3-2*t);
const cycle=t=>t-Math.floor(t);

function flea(t,speed){
  const f=cycle(t*speed),stroke=Math.min(1,f/.23);
  return {lift:ramp(stroke)-f,swing:Math.sin(tau*(stroke+f)*.5),paddle:f<.23};
}

export function lakeLife(t){
  const t1=flea(t,1.34),t2=flea(t+.72,1.79);
  const kick=cycle(t*.56),burst=Math.sin(Math.PI*Math.min(1,kick/.18));
  const spring=ramp(Math.min(1,kick/.18))-kick;
  const rise=clamp(.8*Math.cos(.68*t)+.28,0,1);
  const glide=Math.cos(.88*t);
  const move=Math.sin(.93*t);
  return [
    {id:'rainbow-trout',zone:'Open water',x:732+107*Math.cos(.68*t)-48*rise,y:191-51*rise+8*Math.sin(t*2),
      angle:rise*.18,w:328,h:110,behavior:rise>.41?'Rising':'Cruising'},
    {id:'prenadilla',zone:'Outlet stones',x:198+14*glide,y:331-13.5,
      w:153,h:47,behavior:Math.sin(.88*t)>.46?'Advancing':'Holding'},
    {id:'andesiops',zone:'Outlet stones',x:338+4*move,y:352-1.46,
      w:15,h:3.8,behavior:Math.cos(.93*t)<-.31?'Crawling':'Clinging'},
    {id:'helicopsyche',zone:'Stone margin',x:461+1.9*Math.cos(.54*t),y:414-3.5,w:10,h:8.2,
      behavior:Math.cos(t)>.03?'Withdrawing':'Grazing'},
    {id:'plant:potamogeton-paramoanus',zone:'Still shallows',x:1174,y:244,w:410,h:525},
    {id:'daphnia',zone:'Plankton',x:760+.38*Math.sin(3*t),y:324-.85*t1.lift,
      w:2.3,h:2.4,angle:.18*t1.swing,stroke:t1.swing,behavior:t1.paddle?'Paddling':'Sinking'},
    {id:'bosmina',zone:'Plankton',x:764+.16*Math.sin(3.65*t),y:325-.42*t2.lift,
      w:.62,h:.59,angle:-.2+.14*t2.swing,stroke:t2.swing,behavior:t2.paddle?'Paddling':'Sinking'},
    {id:'boeckella',zone:'Plankton',x:769+.8*spring,y:323-1.78*spring,
      w:2.4,h:2.45,angle:.39+Math.cos(t*2)*.25,stroke:burst,behavior:burst>.15?'Darting':'Drifting'},
  ];
}

// Relative to the shorter side of the canvas. The largest targets fit even
// on phones in landscape orientation and the smallest ask for a macro lens.
export const idealZoom=p=>clamp(412/Math.max(p.w,p.h),minZoom,maxZoom);
export const pixelsPerMm=(w,h,zoom)=>Math.min(w,h)*zoom/690;
export function lakeFrame(actors,lens,w,h){
  const ppm=pixelsPerMm(w,h,lens.zoom),edges=[];
  for(const p of actors){
    const x=w*.5+(p.x-lens.x)*ppm,y=h*.5+(p.y-lens.y)*ppm;
    const width=p.w*ppm,height=p.h*ppm;
    const dx=Math.abs(x-w*.5),dy=Math.abs(y-h*.5);
    const size=Math.max(width,height)/Math.min(w,h);
    if(x+width*.54<0||x-width*.54>w||y+height*.54<0||y-height*.54>h)continue;
    const fits=dx+width*.51<w*.5&&dy+height*.51<h*.5;
    const centred=dx<=w*.31 && dy<=h*.31;
    const clear=fits&&centred&&size>=.21;
    const rank=Math.hypot(dx/w,dy/h)+(size<.04?.6:0)+(clear?0:.45)+Math.abs(Math.log(size/.65))*.04;
    edges.push({id:p.id,x,y,width,height,size,clear,fits,rank});
  }
  const candidate=edges.filter(edge=>edge.size>=.025).sort((a,b)=>a.rank-b.rank)[0];
  return {ppm,edges,candidate,width:w/ppm};
}
