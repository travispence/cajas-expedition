import { Vector3 } from '../../vendor/three.module.js';
import { clamp } from '../motion.js';
import { drawFish } from './fish.js';
import { BITE_TIME, CAST_TIME, catfishX, inFrame, pull, rise, underwaterPhase } from './round.js';

const tau = 2*Math.PI;
const gold = '#ffdb79', pale = '#fff8de';
const smooth = x => x*x*(3-2*x);

function stroke(c,path,ink,width) {
  c.strokeStyle=ink;
  c.lineWidth=width;
  c.stroke(path);
}
function oval(c,x,y,rx,ry,fill,edge,width=1) {
  c.beginPath();
  c.ellipse(x,y,rx,ry,0,0,tau);
  if(fill) { c.fillStyle=fill; c.fill(); }
  if(edge) { c.strokeStyle=edge; c.lineWidth=width; c.stroke(); }
}

function ripple(c,x,y,r,age,ink,alpha=1) {
  c.save();
  for(let i=0;i<3;i++) {
    const p=(age+i/3)%1, size=r*(.23+p);
    c.globalAlpha=(1-p)*alpha;
    oval(c,x,y+1.5,size,size*.22,null,'#092b32',3);
    oval(c,x,y,size,size*.22,null,ink,1.7);
  }
  c.restore();
}

function spray(c,x,y,r,t) {
  if (t<0 || t>1) return;
  c.save();
  c.globalAlpha=1-t*t;
  for (let i=0;i<25;i++) {
    const a=i*2.4, d=r*(.5 + .5*Math.sin(i*7)**2);
    const h=d*3*t*(1-t);
    oval(c,x+t*d*Math.cos(a),y+d*t*.13*Math.sin(a)-h,1+i%2,1+i%4,'#e2ffff', '#0b46444d');
  }
  c.restore();
}

// Tapered blank with a cork grip, wraps and line guides. Bend increases
// toward the tip, keeping the reel fixed in the player's hand.
function rod(c,w,h,tip,bend,reelAngle) {
  const u=clamp(Math.min(w/740,h/640),.65,1.45);
  const origin={x:w*.93,y:h+22*u};
  const control={x:origin.x-(origin.x-tip.x)*.18,y:tip.y+(origin.y-tip.y)*(.64-bend*.72)};
  function along(t) {
    const a=(1-t)**2,b=2*t*(1-t);
    return {x:a*origin.x+b*control.x+t*t*tip.x,y:a*origin.y+b*control.y+t*t*tip.y};
  }
  c.save();
  c.translate(origin.x,origin.y);
  c.rotate(Math.atan2(control.y-origin.y,control.x-origin.x)+Math.PI/2);
  c.scale(u,u);
  c.translate(25,-46);
  oval(c,0,0,36,36,'#122323','#deb573',3);
  oval(c,0,0,31,31,'#435452','#10171b',4);
  c.rotate(reelAngle);
  for(let i=0;i<10;i++){
    c.rotate(tau/10);
    oval(c,0,22,4.7,5.5,'#0b1d20','#96805b',1);
  }
  oval(c,0,0,14,14,'#132c2c','#d0ae6c',4);
  oval(c,0,0,7,7,'#b98b4b','#241e15',2);
  oval(c,16,14,6,7,'#55351b','#e2b977',2);
  c.restore();
  // Stroke each layer from grip to tip, so overlapping round caps do
  // not leave seams when the rod bends.
  for(const [colour,width,edge] of [['#121f1b',2,1.6],['#704326',1.8,0],['#dfa45c',.93,0],['#f7e6b6',.24,0]]) {
    for(let i=0;i<32;i++) {
      const a=along(i/32),b=along((i+1)/32);
      const radius=(1.3+4.4*(1-i/32))*u;
      c.beginPath();
      c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);
      c.strokeStyle=colour;
      c.lineWidth=radius*width+edge;
      c.stroke();
    }
  }
  // The handle stays the same apparent size across casts.
  const angle=Math.atan2(control.y-origin.y,control.x-origin.x);
  c.save();
  c.translate(origin.x,origin.y);
  c.rotate(angle+Math.PI/2);
  c.scale(u,u);
  const cork=c.createLinearGradient(-13,0,13,0);
  for(const [n,s] of [[0,'#53331d'],[.23,'#b27c42'],[.4,'#e6bd83'],[.58,'#f3d19c'],[1,'#663f25']])cork.addColorStop(n,s);
  c.fillStyle=cork;
  c.fillRect(-12,-128,24,112);
  for(let j=0;j<17;j++){
    c.fillStyle=j%2?'#4626004d':'#4726117a';
    c.fillRect(-12,-124+j*6.25,24,1);
    c.fillRect(-8+Math.cos(3.5*j)*5,-122+j*6.25,4+(j%4),.8);
  }
  c.fillStyle='#102627';c.fillRect(-12,-132,24,9);
  c.fillStyle='#e9bf6e';c.fillRect(-11,-129,22,2);
  c.restore();
  const guides=new Path2D();
  for (const t of [.32,.50,.66,.80,.91,1]) {
    const a=along(t),b=along(t-.015);
    const r=(6-4.1*t)*u;
    const wrap=new Path2D();
    wrap.moveTo(a.x,a.y);wrap.lineTo(b.x,b.y);
    stroke(c,wrap,'#102629',r*2.3);
    stroke(c,wrap,'#ae4721',r*1.35);
    oval(c,a.x-r*1.9,a.y,r,r*.8,null,'#142527',1.7);
    guides.lineTo(a.x-r*2.4,a.y);
  }
  stroke(c,guides,'#f0dea0',1);
}

function float(c,x,y,u,angle) {
  c.save();
  c.translate(x,y); c.scale(u,u); c.rotate(angle);
  oval(c,0,3,10,3,'#112a297d');
  c.fillStyle='#182a27'; c.fillRect(-1.6,-33,3.2,44);
  c.fillStyle='#ff4c24'; c.fillRect(-1.7,-33,3.4,8);
  oval(c,0,-6,6.9,13,'#fff5cd','#23352b',1.5);
  c.beginPath();
  c.ellipse(0,-6,6.3,12,0,Math.PI,tau);
  c.fillStyle='#fb431d'; c.fill();
  c.fillStyle='#203135';c.fillRect(-6.5,-8,13,3);
  oval(c,-2,-13,1.25,3,'#fff5bdbe');
  c.restore();
}

// Static painted cutaway for the release photograph. Fish are drawn and
// articulated independently, so the gallery can omit every HUD element.
function underwater(c,w,h,s,art,still,clean=false) {
  const cat=s.phase==='spot'||s.phase==='portrait';
  const t=s.phase==='portrait'?s.shotTime:s.time;
  const width=Math.max(w,1.5*h),height=width/1.5;
  if (art.naturalWidth) c.drawImage(art,(w-width)/2,(h-height)*.27,width,height);
  else {
    const water=c.createLinearGradient(0,0,0,h);
    water.addColorStop(0,'#5eaca1');water.addColorStop(1,'#04313a');
    c.fillStyle=water;c.fillRect(0,0,w,h);
  }
  const motion=still?0:t;
  for(let i=0;i<75;i++){
    const px=(i*.618%1)*w+Math.sin(motion*.8+i)*6;
    const py=h*(.3+.7*((i*.49+1-motion*.04%1)%1));
    oval(c,px,py,1+i%2,1+i%2,'#ffe8a34d');
  }
  const progress=s.phase==='release'?Math.min(1,t/.8)**2:0;
  const compact=h<=420 && !clean;
  const length=Math.min(w*(cat?.43:.73),h*(cat?.73:compact?.94:1.08))*(1-progress*.48);
  const eye=catfishX(t)*w;
  const x=cat?eye+length*.372:w*(.5-.94*progress)+Math.sin(motion*1.4)*w*.019;
  const centre=h*(compact?.47:.51);
  const y=centre+Math.sin(motion*1.7)*h*.012;
  c.save();
  c.shadowColor='#00191f77';c.shadowOffsetY=length*.03;c.shadowBlur=length*.07;
  oval(c,x,y+length*.1,length*.34,length*.047,'#002f341c');
  c.restore();
  drawFish(c,cat?'catfish':s.kind,x,y,length,motion*(cat?4.4:s.phase==='release'?17:3.1),progress*.17);
  if(s.phase!=='spot'||clean)return;
  const bracket=new Path2D(),size=w*.105;
  const halfHeight=Math.min(size,h*.13);
  const mid=centre-length*.052;
  for(const dx of [-1,1])for(const dy of [-1,1]){
    const ax=w/2+dx*size,ay=mid+dy*halfHeight;
    bracket.moveTo(ax,ay-dy*halfHeight*.45);
    bracket.lineTo(ax,ay);
    bracket.lineTo(ax-dx*halfHeight*.45,ay);
  }
  stroke(c,bracket,'#13241faa',6);
  stroke(c,bracket,inFrame(s)?gold:pale,3);
}

// A miniature print for each cast, using the same markings as the live fish.
export function printLog(list,casts,catches,airborne=false) {
  list.setAttribute('aria-label',airborne?'Results by pass':'Results by cast');
  list.replaceChildren();
  for(let n=1;n<=casts;n++){
    const caught=catches.find(f=>f.cast===n);
    const item=document.createElement('li');
    const image=document.createElement('canvas');
    image.width=208;
    image.height=78;
    const context=image.getContext('2d');
    if(caught){
      image.setAttribute('aria-label',caught.kind==='brown'?'Brown trout':'Rainbow trout');
      drawFish(context,caught.kind,104,41,192,.2);
    }else{
      image.setAttribute('aria-hidden','true');
      if(airborne)ripple(context,104,44,72,.17,pale);
      else float(context,104,59,1.42,.24);
    }
    item.append(image,caught?caught.length+' cm':'Miss');
    list.append(item);
  }
}

export function createView(canvas,camera,reduced) {
  const c=canvas.getContext('2d');
  const art=new Image();
  art.src=new URL('./inlet.webp',import.meta.url).href;
  const point=new Vector3();
  let w=0,h=0,reel=0,clock=0;
  function size() {
    w=canvas.clientWidth;h=canvas.clientHeight;
    const density=Math.min(devicePixelRatio||1,2,2100/Math.max(w,h));
    canvas.width=Math.round(w*density);
    canvas.height=Math.round(h*density);
    c.setTransform(density,0,0,density,0,0);
    c.lineCap=c.lineJoin='round';
  }
  function project(p) {
    point.copy(p).project(camera);
    return {x:(1+point.x)*w/2,y:(1-point.y)*h/2};
  }
  function position(bank,lane,progress=0,sway=0,depthOffset=0) {
    const distance=clamp((lane?bank.far:bank.mid)+depthOffset*2,bank.near,bank.far);
    const forward=distance+(bank.near-distance)*progress;
    const offset=Math.min(bank.spread,bank.mid*.19*w/h);
    const side=offset*((lane?1:-1)*(1-.94*progress)+sway);
    return project(bank.point(forward,side));
  }
  function draw(bank,s,dt) {
    if (w!==canvas.clientWidth || h!==canvas.clientHeight) size();
    if (!w || !h) return;
    c.clearRect(0,0,w,h);
    if (underwaterPhase(s.phase)) {
      underwater(c,w,h,s,art,reduced);
      return;
    }
    if (s.phase==='summary') return;
    if (!reduced) clock+=dt;
    const u=clamp(Math.min(w/780,h/650),.7,1.5);
    const {phase,time,lane}=s, hooked=phase==='fight', ready=phase==='aim'||phase==='load';
    const surge=hooked?pull(s):0;
    const progress=hooked?s.progress:0;
    const tension=hooked?s.tension:0;
    if(hooked&&s.held&&!reduced)reel+=dt*11;
    const throwTime=phase==='cast'?time/CAST_TIME:ready?0:1;
    const cast=smooth(Math.max(0,Math.min(1,(throwTime-.21)/.79)));
    const sway=reduced?0:(.17*Math.sin(time*3.2)+.1*Math.cos(time*5.4))*(hooked?1:0);
    const drift=(s.angler?.drift??0)*(1-progress);
    const run=hooked && s.angler?.rod!==undefined ? .38*Math.sin(s.pattern*7+s.time*(s.kind==='brown'?1.74:2.37))*(1-progress) : 0;
    const bob=position(bank,lane,progress,clamp(sway+drift+(reduced?0:run),-.65,.65),s.angler?.offset);
    const back=phase==='cast'&&!reduced?Math.sin(throwTime*tau)*Math.exp(-throwTime*1.35):0;
    const tip={
      x:w*(.705+back*.32-.13*tension+.02*sway+(hooked?(s.angler?.rod??0)*.125:0)),
      y:h*(.195-.21*back+.125*tension-(phase==='load'&&!reduced?.09*s.angler.power:0))+Math.sin(clock*1.7)*2,
    };
    const radius=clamp(.072*w,29,88);
    if(ready){
      for (let i=0;i<2;i++) {
        const pos=position(bank,i);
        const p=rise(time,i);
        const flash=s.angler?lane===i:p<1;
        const active=lane===i;
        c.save();
        c.translate(pos.x,pos.y);
        c.globalAlpha=.4;
        c.scale(1,.64);
        oval(c,0,0,radius*.67,radius*.13,'#0e353b');
        c.restore();
        ripple(c,pos.x,pos.y,radius,reduced?.29:p/1.7,flash?gold:pale,.98);
        if (flash) {
          oval(c,pos.x,pos.y,radius*.82,radius*.19,'#f4cc521c','#714a18',4);
          oval(c,pos.x,pos.y,radius*.82,radius*.19,null,gold,2.5);
          if(!reduced)spray(c,pos.x,pos.y,radius*.5,p);
        }
        if(active){
          const mark=new Path2D();
          mark.moveTo(pos.x-8,pos.y+22);mark.lineTo(pos.x,pos.y+15);mark.lineTo(pos.x+8,pos.y+22);
          stroke(c,mark,'#193534',6);stroke(c,mark,gold,3.5);
        }
      }
    }
    if(phase==='wait' || phase==='bite' || hooked) {
      ripple(c,bob.x,bob.y,(hooked?49:32)*u,clock*1.35,pale);
      if(!reduced && phase==='wait')spray(c,bob.x,bob.y,u*43,time/.43);
      if(!reduced && phase==='bite')spray(c,bob.x,bob.y,u*64,time/.51);
    }
    if (hooked) {
      const rainbow=s.kind==='rainbow';
      const arc=rainbow&&!reduced?surge:0;
      const dive=!rainbow&&!reduced?surge:0;
      const length=(.078+.055*progress)*Math.min(w,h*1.7)*(1-.3*dive);
      c.save();
      c.globalAlpha=.54+.46*arc-.45*dive;
      c.translate(bob.x,bob.y-arc*h*.135+dive*h*.046);
      c.scale(1,.54+.46*arc);
      drawFish(c,s.kind,0,0,length,clock*16,.4*Math.sin(clock*8)*arc-.44*dive,lane?1:-1);
      c.restore();
      if (dive>.08) {
        for(let i=0;i<13;i++){
          const age=(i*.43+clock*1.12)%1;
          oval(c,bob.x+Math.cos(i*2.3)*length*.23,bob.y+(1-age)*length*.4,1+i%3,1+i%3,'#c3efef37','#e3ffffab',1);
        }
      }
      if (!reduced && surge>.1)spray(c,bob.x,bob.y,radius*(rainbow?1.1:.55),surge);
    }
    if(phase==='miss') {
      ripple(c,bob.x,bob.y,radius,Math.min(.99,time*.83),pale,Math.max(0,1-time));
    } else if(!ready) {
      const fake=phase==='wait'?Math.exp(-(((time-s.wait*.51)*10)**2)):0;
      const dive=phase==='bite'?Math.min(1,time*7):0;
      const x=tip.x+(bob.x-tip.x)*cast;
      const y=tip.y+(bob.y-tip.y)*cast-(reduced?0:Math.sin(cast*Math.PI)*h*.23)+u*(dive*18+fake*8)+Math.sin(clock*5)*1.6;
      const thread=new Path2D();
      thread.moveTo(tip.x-4,tip.y);
      thread.quadraticCurveTo((tip.x+x)/2,(tip.y+y)/2+h*(hooked?.074*(1-tension):.1)*cast,x,y);
      stroke(c,thread,'#0d2f307d',2.9);stroke(c,thread,'#fff3b9',1.3);
      if(!hooked){
        c.save();c.globalAlpha=1-.91*dive;
        float(c,x,y,u*1.18,-.14+.1*Math.sin(clock*4)+fake*.28);
        c.restore();
      }
      if (phase==='bite') {
        const mark=new Path2D();
        mark.arc(bob.x,bob.y,25*u,-Math.PI/2,tau*(1-time/BITE_TIME)-Math.PI/2);
        stroke(c,mark,'#273523',7);stroke(c,mark,gold,4);
      }
    }
    rod(c,w,h,tip,tension,reel);
  }
  return {
    draw,position,resize(){w=0;},
    photograph(s) {
      const image=document.createElement('canvas');
      image.width=1200;image.height=800;
      underwater(image.getContext('2d'),1200,800,s,art,reduced,true);
      return image;
    },
  };
}
