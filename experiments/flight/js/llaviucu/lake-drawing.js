// Small primitives shared by the live underwater studies and the six journal plates.
export const tau=2*Math.PI;
export const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function shade(c,x,y,u,v,...stops){
  const g=c.createLinearGradient(x,y,u,v);
  stops.forEach((ink,i)=>g.addColorStop(i/(stops.length-1),ink));
  return g;
}
export function oval(c,x,y,w,h,a,fill,stroke,line=.15){
  c.beginPath();c.ellipse(x,y,w,h,a,0,tau);
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=line;c.stroke();}
}
export function shape(c,path,fill,stroke,w=.16){
  const p=new Path2D(path);
  if(fill){c.fillStyle=fill;c.fill(p);}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(p);}
  return p;
}
export function line(c,w,color,x,y,...points){
  c.beginPath();c.moveTo(x,y);
  if(points.length===4)c.quadraticCurveTo(...points);
  else if(points.length===6)c.bezierCurveTo(...points);
  else c.lineTo(...points);
  c.lineWidth=w;c.strokeStyle=color;c.stroke();
}
export function eye(c,x,y,r,rim='#bbad69'){
  oval(c,x,y,r,r,0,rim,'#221f15',.12);
  oval(c,x-.06*r,y+.11*r,r*.8,r*.76,0,'#111515');
  oval(c,x-.38*r,y-.41*r,r*.29,r*.24,-.19,'#fefff8');
  oval(c,x+.42*r,y+.4*r,r*.1,r*.08,.3,'#c5dfeb');
}
