import {clamp} from '../../motion.js';

const dark='#092a29',paper='#fff8da',gold='#ffdb80',mint='#8cf0c9',red='#ff936e';
const colours={bite:gold,turn:mint,ease:red,wind:paper,steer:gold,run:paper};

// One priority order for the action at the line and the control strip.
// Keep a side lead during a dangerous run: the rod can turn a fish
// with line going out, even when the handle has stopped.
export function lineCue(s,key,tap){
  if(s.phase==='bite'){
    const remaining=clamp(1-s.time/s.window,0,1);
    return {tone:'bite',urgent:true,label:key?key+'  Strike':'Strike!',side:0,remaining};
  }
  const side=s.warning==='reeds'?-1:s.counter;
  const urgent=s.held && s.ease;
  const reel=key?key+'  Reel':'Reel';
  if(urgent)return {side,urgent,tone:'ease',label:tap?(key?'Tap '+key:'Tap Stop'):key?'Release '+key:'Let go'};
  if(!s.held && !s.ease && s.tension<.24 && s.warning!=='reeds' && !s.recovery)
    return {side,tone:'wind',label:reel};
  if(side)return {side,tone:'steer',label:side<0?'Pull left':'Pull right'};
  if(s.ease)return {tone:'run',label:'Let it run'};
  if(s.recovery>0){
    // Make the turn readable before a rapidly changing distance
    // replaces it. An open reel still needs an immediate wind cue.
    const gain=s.gain>=.1 && s.recovery<=1.2;
    return {tone:'turn',label:!s.held?reel:gain?'Gained '+s.gain.toFixed(1)+' m':'Fish turned'};
  }
  if(!s.held)return {tone:'wind',label:reel};
  return {tone:'wind',label:s.distance.toFixed(1)+' m'};
}

export function cuePosition(w,h,x,y,width,height){
  const short=h<=475,stacked=w<=560 || w<=720&&h>=w;
  const ceiling=(short?54:71)+height/2;
  const floor=Math.max(ceiling,h-(stacked?Math.min(190,h*.34):short?80:119)-height/2);
  const limit=v=>clamp(v,width/2+9,w-width/2-9);
  const top=y-height/2-(short?16:25);
  // A long cast approaches the header on a low screen. Slide the
  // instrument beside the wake before it runs out of space. Prefer the
  // side away from the rod even as the fish crosses the centre line.
  const t=clamp(1-(top-ceiling)/56,0,1);
  const gap=width/2+20;
  const side=x<Math.min(width+29,w/2)?1:-1;
  // Keep the normal right-hand line path open, including when the
  // tip is directly above a fighting fish. Ease back over the wake
  // near the left edge instead of clipping the label.
  const left=Math.min(1.52*height,gap);
  const base=limit(x-left),park=limit(x+side*gap);
  return {x:base+(park-base)*t*t*(3-2*t),y:clamp(top,ceiling,floor)};
}

// A small graduated arc sits just above the end of the line. The centre
// stays open below the instrument so the fish and its wake remain visible.
export function drawLineCue(c,w,h,at,s,key,tap,unit){
  const q=lineCue(s,key,tap);
  const bite=s.phase==='bite',side=q.side||0;
  const k=clamp(unit,.89,1.22);
  const colour=colours[q.tone];
  c.save();
  c.font='700 16px Inter, "Avenir Next", system-ui, sans-serif';
  c.textBaseline='middle';
  c.textAlign='center';
  const half=Math.ceil(Math.max(57,(c.measureText(q.label).width+(side?54:26))*.5));
  const p=cuePosition(w,h,at.x,at.y,2*half*k,54*k);
  c.translate(p.x,p.y);
  c.scale(k,k);
  const paint=(style,width)=>{
    c.strokeStyle=style;
    c.lineWidth=width;
    c.stroke();
  };
  c.lineCap=c.lineJoin='round';
  // A short leader points to the splash when the screen edge has moved
  // the cue away from it. Leave the strike itself completely uncovered.
  const dx=(at.x-p.x)/k,dy=(at.y-p.y)/k;
  const dist=Math.max(13,Math.hypot(dx,dy));
  c.beginPath();c.moveTo(0,0);c.lineTo(dx*(1-13/dist),dy*(1-13/dist));
  paint('#09201fe6',3.4);paint(colour,1.45);

  c.beginPath();
  c.moveTo(-half,-10);
  c.quadraticCurveTo(-half,-15,-half+6,-17);
  c.quadraticCurveTo(0,-33,half-6,-17);
  c.quadraticCurveTo(half,-15,half,-10);
  c.lineTo(half,15);c.quadraticCurveTo(half,22,half-7,22);
  c.lineTo(-half+7,22);c.quadraticCurveTo(-half,22,-half,15);c.closePath();
  c.fillStyle=dark;
  c.fill();
  paint(q.urgent?colour:'#e2eed672',q.urgent?1.8:1);
  const r=half-9;
  const ordinate=x=>-15+7*(x/r)**2;
  function scale(a,b,tint,width=4){
    const u=(2*a-1)*r,v=(2*b-1)*r;
    c.beginPath();c.moveTo(u,ordinate(u));
    c.quadraticCurveTo((u+v)/2,-15+7*u*v/(r*r),v,ordinate(v));
    paint(tint,width);
  }
  c.lineCap='butt';
  if(bite){
    scale(0,1,'#46655b');
    scale(0,q.remaining,q.remaining<.3?red:gold);
  }else{
    scale(0,.12,'#90afb7');
    scale(.12,.77,mint);
    scale(.77,.92,gold);
    scale(.92,1,red);
    const x=(2*clamp(s.tension,0,1)-1)*r;
    for(const at of [.12,.77,.92]){
      const v=(at*2-1)*r;
      c.beginPath();c.moveTo(v,ordinate(v)-2.4);c.lineTo(v,ordinate(v)+2.4);paint(dark,1.35);
    }
    // A contrasting brass-edged tooth stays legible over all four bands.
    c.save();c.translate(x,ordinate(x));c.rotate(Math.atan(14*x/(r*r)));
    c.beginPath();c.moveTo(-3,-6);c.lineTo(3,-6);c.lineTo(2,2);c.lineTo(0,6);c.lineTo(-2,2);c.closePath();
    c.fillStyle=paper;c.fill();paint(dark,1.15);c.restore();
  }
  if(side){
    // As the rod gets leverage the shaft fills toward the arrowhead.
    c.save();
    c.translate(side*(half-19),6);c.scale(side,1);c.lineCap='round';
    c.beginPath();c.moveTo(-1,-6);c.lineTo(6,0);c.lineTo(-1,6);
    paint(gold,2.9);
    c.beginPath();c.moveTo(-11,0);c.lineTo(5,0);paint('#789583',3.6);
    c.beginPath();c.moveTo(-11,0);c.lineTo(-11+16*s.pressure,0);paint(mint,3.6);
    c.restore();
    // A longer stroke under the command makes a partial turn readable
    // at phone size. It fills in the direction of the player's pull.
    if(s.pressure>0){
      c.beginPath();c.moveTo(-side*r,21);c.lineTo(side*r*(2*s.pressure-1),21);
      paint(mint,3);
    }
  }
  c.fillStyle=colour;
  c.fillText(q.label,-side*12,6.6);
  c.restore();
}
