import { cue, hunter, midge, perch, strike } from './flight.mjs';

const tau = Math.PI * 2;
function stroke(c, path, ink, width = 1) {
  c.lineWidth = width;
  c.strokeStyle = ink;
  c.stroke(path);
}
function wash(c, y, bottom, ...colours) {
  const g = c.createLinearGradient(0, y, 0, bottom);
  colours.forEach((colour,i) => g.addColorStop(i/(colours.length-1), colour));
  return g;
}
function oval(c, x,y, rx,ry, ink, tilt=0) {
  c.fillStyle = ink;
  c.beginPath();
  c.ellipse(x,y,rx,ry,tilt,0,tau);
  c.fill();
}
function path(c,d,fill,outline,width) {
  const p = new Path2D(d);
  if (fill) { c.fillStyle = fill; c.fill(p); }
  if (outline) stroke(c,p,outline,width);
}
function marsh(canvas, transform) {
  // A fixed seed keeps every stem still as the timeline moves.
  let seed = 372;
  const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296);
  const c = canvas.getContext('2d');
  c.setTransform(transform);
  const {a:s,e,f}=transform, left=-e/s, right=(canvas.width-e)/s;
  const top=-f/s, bottom=(canvas.height-f)/s;
  c.fillStyle=wash(c,-170,290,'#557d87','#e6c88b','#fff4bd');
  c.fillRect(left,top,right-left,bottom-top);
  const sun = c.createRadialGradient(761,78,42,761,78,240);
  sun.addColorStop(0,'#fff6ba');sun.addColorStop(1,'#fff6ba00');
  oval(c,761,78,241,241,sun);
  oval(c,761,78,63,63,'#fffbd8');
  for(let i=0;i<45;i++) {
    oval(c,rand()*(right-left)+left,rand()*150-60,rand()*140,rand()*3,'#fffad639');
  }
  for(const [k,colour,base] of [[0,'#987766','#dfba81'],[1,'#696c5c','#b9b080'],[2,'#345b51','#8a9971']]){
    const ridge = new Path2D();
    let noise=0;
    ridge.moveTo(left-10,350);
    for(let x=left-10;x<=right+18;x+=6) {
      noise=.84*noise+rand()*6-3;
      const y=142+k*63 + Math.sin(x*.01+k*3)*33 + Math.sin(x*.026+k*8)*9
        + Math.cos(x*.004)*-31 + noise;
      ridge.lineTo(x,y);
    }
    ridge.lineTo(right+15,350);
    c.fillStyle=wash(c,106+k*57,340,colour,base);
    c.fill(ridge);
  }
  c.fillStyle=wash(c,328,680,'#c2d0ac','#5a9482','#215c59','#11363a');
  c.fillRect(left,328,right-left,bottom-328);
  for(let i=0;i<960;i++) {
    const y=328+rand()*410, x=rand()*(right-left)+left;
    const lit=Math.abs(x-761)<rand()*(y-270)*.9;
    oval(c,x,y,(1+rand()*26)*Math.min(1,(y-285)*.01),.25+rand()*1.4,lit?'#fff6cda1':rand()>.6?'#13545645':'#dce4b736');
  }
  function rush(x,y,size,lean,dark) {
    const tip=x+lean;
    const colour=dark?'#173c32':'#536037';
    path(c,'M'+x+' '+y+'q'+lean*.05+' '+(-size*.7)+' '+lean+' '+(-size),null,colour,size*.015);
    c.save();c.translate(tip,y-size);c.rotate(Math.atan2(lean,size*.4));
    oval(c,0,0,size*.024,size*.119,colour);
    oval(c,-size*.006,-size*.015,size*.013,size*.095,dark?'#704924':'#a66f39');
    oval(c,-size*.016,-size*.025,size*.004,size*.057,'#fdce79');
    c.restore();
    for(let j=0;j<7;j++){
      const reach=(rand()-.5)*size*1.2,h=(.2+rand()*.67)*size;
      const blade = new Path2D();
      blade.moveTo(x,y);blade.quadraticCurveTo(x+reach*.24,y-h*.85,x+reach,y-h);
      blade.quadraticCurveTo(x+reach*.4+9,y-h*.76,x+size*.03,y);
      c.fillStyle = dark ? ['#16392f','#24462c','#294f36','#536238'][j%4] : ['#687445','#73834d','#b69a4c'][j%3];
      c.fill(blade);
    }
  }
  for(let i=0;i<95;i++){
    const x=rand()*(right-left)+left;
    rush(x,335+Math.sin(x*.025)*5,10+rand()*18,rand()*13,false);
  }
  for(let i=0;i<30;i++){
    const x=i%2 ? 986+rand()*280 : 25-rand()*280;
    rush(x,480+rand()*135,155+rand()*172,rand()*114-57,true);
  }
  for(let i=0;i<75;i++){
    const x=rand()*(right-left)+left;
    rush(x,Math.max(734,bottom+28)+rand()*90,80+rand()*149,rand()*126-63,true);
  }
  // A sharp, broken reed in front of the more distant rushes.
  path(c,'M68 731 Q81 533 206 347 L216 345 Q112 498 90 731Z','#3b4728');
  path(c,'M70 731 Q81 547 209 347 Q100 532 85 731Z','#b88b3b');
  path(c,'M116 603 Q155 410 355 365 Q172 405 129 607Z','#53672e');
  path(c,'M127 567 Q168 402 355 365 Q166 420 139 565Z','#9e9c48');
  path(c,'M122 580 Q136 420 14 309 Q149 401 139 556Z','#344b2b');
  oval(c,perch.x-4,perch.y,13,4.4,'#473820',-.1);
  oval(c,perch.x-4,perch.y-1,12,2.2,'#e4be6d',-.1);
}

// The wing bands follow pairs of cubic curves like the forked-twig drawing
// in examples/dragonfly. The front and back hinges beat out of phase.
function wing(c, fore, near, t, flying, turn) {
  c.save();
  const phase=t*24+(fore?0:-1.14);
  const span=fore?132:115;
  c.translate(fore?3:-9,-6);
  c.rotate((fore?-.09:-.53) + (near?-.19:.08) + .54*Math.sin(phase)*flying);
  c.scale(near?1:.9, .94 - flying*.4*(1+Math.cos(phase)) + .25*turn);
  const film=wash(c,-span,0,'#fffadcd9','#d7e8d5b0','#ffcf7480','#f8eec6b3');
  const side = (f,u) => {
    const w=(fore?15:22)*Math.pow(Math.sin(Math.PI*u),.61)*(fore?.81+.38*u:1.28-.54*u);
    return [-(fore?21:34)*u + w*f, -span*u+5*f*Math.sin(3*u)];
  };
  const skin=new Path2D();
  for(let i=0;i<=36;i++)skin.lineTo(...side(1,i/36));
  for(let i=35;i>=0;i--)skin.lineTo(...side(-1,i/36));
  c.fillStyle=film;c.fill(skin);stroke(c,skin,'#4b3825',1.6);
  const veins=new Path2D();
  for(let j=1;j<6;j++){
    veins.moveTo(0,0);
    for(let i=1;i<=32;i++)veins.lineTo(...side(j/3-1,i/32));
  }
  for(let j=0;j<6;j++)for(let i=2;i<27;i++){
    const u=(i+(j%2)*.44)/28;
    veins.moveTo(...side(j/3-1,u));veins.lineTo(...side((j+1)/3-1,u+.018*Math.sin(i*.68+j)));
  }
  stroke(c,veins,'#44544491',.7);
  const costa=new Path2D();
  for(let j=0;j<=18;j++)costa.lineTo(...side(1,j/18));
  stroke(c,costa,'#634422',1.33);
  const [nx,ny]=side(.98,.49);
  oval(c,nx,ny,1.19,2.27,'#7a4f2a');
  const spot=new Path2D();spot.moveTo(...side(.88,.78));spot.lineTo(...side(.93,.89));
  stroke(c,spot,'#612d19',3.2);
  c.restore();
}

export function dragonfly(c, pose, t, scale=1) {
  const { x,y,flying,pitch,facing }=pose, turn=1-Math.abs(facing);
  c.save();
  c.translate(x,y);c.scale(scale,scale);
  c.translate(0,-25);c.rotate(pitch*facing);
  // Foreshorten into the turn. The head still faces the viewer at mid-turn.
  c.scale((facing<0?-1:1)*(.22+.78*Math.abs(facing)),1);
  wing(c,true,false,t,flying,turn);wing(c,false,false,t,flying,turn);
  function legs(side){
    for(let k=-1;k<=1;k++){
      const x=k*17+side*4+4;
      const end=k*5.54+side*2+flying*k*6;
      const y=25-flying*(3+k),knee=11.6+1.86*k;
      path(c,'M'+(k*8)+' 4 Q'+(k*15+9)+' 7 '+x+' '+knee+' L'+end+' '+y+
        ' q2 2 3 -.3',null,side<0?'#402c23':'#241c19',2.34);
      for(let j=1;j<5;j++){
        const a=x+(end-x)*j*.18,b=knee+(y-knee)*j*.18;
        path(c,'M'+a+' '+b+' l1.8 -1.5',null,'#362219',.74);
      }
    }
  }
  legs(-1);
  c.save();c.translate(-12,-1);c.rotate(.04+flying*.13*Math.cos(4*t));
  path(c,'M-116 -2 L-125 -1 L-118 0 L-124 3 L-115 2Z','#3c2019');
  for(let i=9;i>=0;i--){
    const r=6.81-i*.27+.56*Math.cos(i*.85);
    c.save();c.translate(-11.55*i,0);
    path(c,'M3 '+(-r)+' Q-2 '+(-1.1*r)+' -10 '+(-.92*r)+' L-13 '+(-.67*r)+
      ' L-13 '+(.76*r)+' Q-7 '+r+' 3 '+r+'Z',wash(c,-r,r,'#ffa143','#d24316','#782119'),'#491d14',.94);
    path(c,'M-11 '+(-.63*r)+' Q-4 '+(-.88*r)+' 1 '+(-.74*r),null,'#ffcf829d',1.03);
    path(c,'M-10 '+(.43*r)+' L-3 '+(.56*r)+' L-8 '+(.72*r)+'Z','#662014');
    c.restore();
  }
  c.restore();
  legs(1);
  oval(c,0,0,21,15,'#52251a');oval(c,1,-1,19,13,wash(c,-16,15,'#ffbe4c','#d14116','#6f1d14'));
  for(let j=0;j<3;j++)path(c,'M'+(-14+8*j)+' 5l7 -15',null,'#702416',2.3);
  oval(c,23,0,15,14,'#572019');oval(c,24,-3,13,12,'#ef651d');
  const eye=c.createRadialGradient(21,-10,1,25,-5,13);
  eye.addColorStop(0,'#f5c85d');eye.addColorStop(.38,'#b74814');eye.addColorStop(.74,'#59221a');eye.addColorStop(1,'#161e18');
  oval(c,25,-6,11,11,eye);
  for(let i=-4;i<5;i++)for(let j=-4;j<5;j++){
    if(i*i+j*j>20)continue;
    oval(c,25+i*2.16+(j%2)*.62,-6+j*2.04,.77,.68,'#ffd38328');
  }
  oval(c,25,-12,3.24,1.54,'#fffadf',-.4);
  path(c,'M35 -7l5 -5 2 -5 M34 -9l3 -5 1 -4',null,'#31211d',.98);
  path(c,'M24 8 Q32 9 36 4',null,'#251b12',2.1);
  wing(c,true,true,t,flying,turn);wing(c,false,true,t,flying,turn);
  c.restore();
}

function gnat(c, {x,y}, t) {
  for(const side of [-1,1]){
    oval(c,x+7*side,y-9,5,12,'#fff2cae0',(.5+.24*Math.cos(t*48))*side);
  }
  oval(c,x,y,10,5,'#281d18',-.42);
  oval(c,x-6,y+2,5,5,'#422211');
  c.save();c.translate(x,y);path(c,'M-12 8l5 -8 6 7 M-1 8l4 -10 6 5',null,'#312924',1.6);c.restore();
}

export function createPlate(canvas) {
  const c=canvas.getContext('2d'), layer=document.createElement('canvas');
  let transform;
  return (state,course,{ paths=false, guide=false, launch=null, zoom=1 }={}) => {
    const w=canvas.width,h=canvas.height;
    if(!w || !h)return;
    if(layer.width!==w || layer.height!==h || !transform){
      layer.width=w;layer.height=h;
      const s=Math.min(w/1000,h/472);
      transform=new DOMMatrix([s,0,0,s,(w-1000*s)/2,h*.5-s*239]);
      marsh(layer,transform);
    }
    c.resetTransform();
    const aim = hunter(strike,course);
    if(zoom>1){
      c.translate(w*.5,h*.5);
      c.scale(zoom,zoom);
      c.translate(-w*.5-(aim.x-500)*transform.a*(zoom-1)/zoom,-h*.5+18*transform.a*(zoom-1)/zoom);
    }
    c.drawImage(layer,0,0);
    c.transform(...[transform.a,0,0,transform.d,transform.e,transform.f]);
    const {dragon,prey,t,elapsed,result}=state;
    for(let i=0;i<8;i++){
      const k=(i*.39+t*.35)%1;
      c.globalAlpha=.48*(1-k);
      const ring = new Path2D();
      ring.ellipse(200+(i*153)%678,375+(i*67)%163,5+72*k,1+9*k,0,0,tau);
      stroke(c,ring,'#fff2b0',2);
    }
    c.globalAlpha=1;
    if(paths) {
      const track=new Path2D(), chase=new Path2D();
      for(let i=0;i<=110;i++){
        const a=hunter(i*strike/110,course), b=midge(i*840/course.speed/110,course);
        track.lineTo(a.x,a.y);chase.lineTo(b.x,b.y);
      }
      stroke(c,track,'#273c37',5);stroke(c,track,'#ffe182',2.7);
      c.setLineDash([10,7]);stroke(c,chase,'#17372f',3);c.setLineDash([]);
      if(launch!=null){
        const q=midge(launch+strike,course);
        path(c,'M'+q.x+' '+q.y+' L'+aim.x+' '+aim.y,null,'#922f1e',4);
        oval(c,q.x,q.y,6,6,'#922f1e');
      }
      const basket=new Path2D();
      basket.arc(aim.x,aim.y,course.reach,0,tau);stroke(c,basket,'#17372f',2.5);
    }
    if(guide && elapsed<=0){
      const x=cue(course), y=midge((932-x)/course.speed,course).y;
      c.save();c.translate(x,y);
      const gates=new Path2D();
      for(const d of [-1,1]){
        const dx=d*course.reach;
        gates.moveTo(dx-10*d,-36);gates.lineTo(dx,-36);gates.lineTo(dx,36);gates.lineTo(dx-10*d,36);
      }
      stroke(c,gates,'#102d25',9);stroke(c,gates,'#ffe185',4);
      c.restore();
    }
    const scale=Math.min(1.22,1+Math.max(0,1-w/1150)*.6);
    dragonfly(c,dragon,t,scale);
    if(!result?.caught || elapsed<strike+.1)gnat(c,prey,t);
  };
}
