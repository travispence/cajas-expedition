import {clamp,oval,rng,shade,line,tau} from './lake-drawing.js';
import {pondweed} from './lake-benthos.js';
import {drawLife} from './lake-life.js';
import {lakeFrame} from './lake-transect.js';

const ramp=(x,lo,hi)=>clamp((x-lo)/(hi-lo),0,1);
const wrap=(x,n)=>x-n*Math.floor(x/n);
const layer=(w,h)=>{
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  return canvas.getContext('2d');
};

function lightRays(c,top,h,seed){
  const r=rng(seed),sun=shade(c,0,top,0,top+h,'#fff7bd6b','#fff8b22a','#b5ffd000');
  c.fillStyle=sun;
  for(let i=0;i<42;i++){
    const x=-h+r()*h*3,w=(.001+.045*r()**2)*h;
    c.beginPath();c.moveTo(x,top);c.lineTo(x+w,top);
    c.lineTo(x+h*.63+w,top+h);c.lineTo(x+h*.57,top+h);c.closePath();c.fill();
  }
}

function backdrop(){
  const raw=layer(2250,1040),r=rng(121);
  raw.translate(395,260);
  raw.fillStyle=shade(raw,0,-110,0,680,'#bfd7ae','#71aba0','#317465','#214c46','#0c2c32','#081f26');
  raw.fillRect(-410,-270,2280,1050);
  for(let i=0;i<90;i++){
    const x=r()*2260-390,y=r()*493,radius=6+r()**2*152;
    const g=raw.createRadialGradient(x,y,0,x,y,radius);
    g.addColorStop(0,i%3?'#062d3377':'#f5f7b277');g.addColorStop(1,'#fff0b300');
    oval(raw,x,y,radius,radius,0,g);
  }
  for(let j=0;j<3;j++){
    for(let i=0;i<26;i++){
      const x=r()*2170-345;
      if(x>400&&x<940&&i>5)continue;
      const size=1.8+r()*3.5+j*.49;
      raw.save();raw.translate(x,size*46);raw.transform(size,0,.23*r(),size,0,0);
      raw.globalAlpha=.25+j*.145;
      pondweed(raw,i*9,false);raw.restore();
    }
    for(let i=0;i<108;i++){
      const x=-450+r()*2430,y=360+125*r()+105*j+Math.sin(x/411)*32;
      const a=32+r()*110,b=15+r()*56;
      oval(raw,x,y,a,b,r()*.55-.3,shade(raw,x,y-b,x-4,y+b,'#82945f','#293f2f','#102827'));
    }
  }
  raw.fillStyle='#13434743';raw.fillRect(-400,-270,2260,1060);
  lightRays(raw,-55,764,97);
  const blurred=layer(2250,1040);
  blurred.filter='blur(7px)';blurred.drawImage(raw.canvas,0,0);
  return blurred.canvas;
}

// The top of each supporting slab is level at the focal animal. Textures
// remain in section coordinates, so grit stays put when the lens moves.
const stones=[
  [194,331,128,164,131],[339,352,57,166,597],[458,414,68,103,691],
];
function bed(){
  const b=layer(2250,520),r=rng(528);
  b.translate(395,-270);
  b.fillStyle=shade(b,0,453,0,664,'#61714a','#443d26','#141c13','#06131a');
  b.fillRect(-400,453,2280,357);
  for(let i=0;i<1570;i++){
    const x=-395+r()*2250,y=447+r()*240,w=2+r()**2*63;
    const colors=['#64734a','#77764c','#a38a5b','#434634'];
    oval(b,x,y,w,w*.63,r()*.57,shade(b,x,y-w*.68,x,y+w*.53,colors[i%4],'#423e2a','#192019','#151914'));
  }
  for(const [x,y,w,h,seed] of stones){
    b.save();b.translate(x,y);
    b.fillStyle=shade(b,0,0,0,h,'#ac9e67','#756443','#3a372a','#171b13','#0c1414');
    b.beginPath();b.moveTo(-w*.72,0);
    for(let k=-72;k<=57;k++){
      const rough=1.3+.68*Math.sin(k*.25);
      b.lineTo(k*.01*w,rough*(r()-.5));
    }
    b.bezierCurveTo(.76*w,0,1.13*w,.32*h,w,h*.76);
    b.lineTo(w*.69,h);b.lineTo(-w*.96,h);
    b.bezierCurveTo(-w*1.28,.84*h,-w*1.16,.05*h,-w*.72,0);
    b.fill();b.clip();
    const rr=rng(seed);
    for(let j=0;j<8;j++){
      const y0=rr()*h;
      line(b,1+rr()*13,j%2?'#23150544':'#9e953835',-w,y0,0,y0-16,w,y0-h*.67);
    }
    for(let j=0;j<1150;j++){
      const px=rr()*2.1*w-w,py=rr()**2*h;
      oval(b,px,py,.35+rr()**5*6,.25+rr()**5*4,-.5,j%3?'#18190c43':'#e3d68859');
    }
    for(let group=0;group<64;group++){
      const sx=rr()*1.8*w-.92*w,sy=rr()**3*h;
      for(let k=0;k<27;k++){
        const u=sx+rr()*15,v=sy+rr()*5,rad=.23+rr()**3*3;
        oval(b,u,v,rad,rad*.55,-.3,k%2?'#28361a62':'#d9d16c67');
      }
    }
    b.restore();
  }
  return b.canvas;
}

function stoneClose(c,x,y,seed){
  c.save();c.translate(x,y);
  const r=rng(seed);
  c.fillStyle=shade(c,0,0,0,13,'#858048','#72703d','#544529','#312f22');
  c.fillRect(-28,0,56,19);
  for(let k=0;k<1860;k++){
    const u=r()*54-27,v=r()**2*17,w=.021+.32*r()**4;
    oval(c,u,v,w,v<.4?w:w*.74,r(),k%2?'#26130875':'#eac77d62');
  }
  for(let k=0;k<260;k++){
    const u=r()*54-27,reach=.04+r()**3*.45;
    line(c,.045+.07*r(),k%2?'#ebd35992':'#345020ae',u,.08,u,-reach,u+reach*1.4,-reach);
  }
  c.restore();
}

function surface(c,t){
  const r=rng(845);
  c.fillStyle=shade(c,0,-290,0,1,'#092634','#3d8371','#9cb990','#e7ebaf');
  c.fillRect(-390,-360,2190,361);
  for(let i=0;i<340;i++){
    const x=-405+r()*2220+15*Math.cos(t*.64+i),y=7-r()**2*206;
    oval(c,x,y,3+r()**3*102,.68+r()*4.42,.04*Math.cos(i+t),i%4?'#2c654e64':'#fffbcdaa');
  }
}

// Show particulate at three scales. Each field is stable under panning.
function particles(c,lens,ppm,w,h,t,unit,opacity,seed){
  if(opacity<=0)return;
  const r=rng(seed);
  c.save();c.globalAlpha=opacity;
  for(let j=0;j<195;j++){
    const dx=(unit*(r()-.5+.013*Math.sin(j+t)+t*.004)-lens.x)*ppm;
    const dy=(unit*(r()-.5+t*(j%5?.004:-.014))-lens.y)*ppm;
    const x=wrap(dx+w/2,w),y=wrap(dy+h/2,h),radius=.45+4*r()**5;
    oval(c,x,y,radius,radius,0,j%5?'#f8f7a97b':'#0f221799');
  }
  c.restore();
}

function ruler(c,ppm,w,h){
  const unit=[.05,.1,.25,.5,1,2,5,10,20,50,100].filter(x=>x*ppm<.156*w).at(-1)??.05;
  const size=clamp(Math.min(w,h)*.038,12,25),x=size*1.41,y=h-size*1.35;
  c.save();c.shadowColor='#071816';c.shadowBlur=4;
  c.strokeStyle=c.fillStyle='#fffbdc';c.lineWidth=Math.max(1.3,size*.12);
  c.beginPath();c.moveTo(x,y-size*.43);c.lineTo(x,y);c.lineTo(x+unit*ppm,y);c.lineTo(x+unit*ppm,y-size*.43);c.stroke();
  c.font='550 '+size+'px system-ui';
  c.fillText(unit>=10?unit/10+' cm':unit<1?unit*1000+' μm':unit+' mm',x+unit*ppm+size*.57,y+size*.1);
  c.restore();
}

function reticle(c,f,w,h){
  const pad=.024*Math.min(w,h),arm=pad,halfWidth=f.width*.5+pad,halfHeight=f.height*.5+pad;
  c.save();c.translate(f.x,f.y);c.strokeStyle=f.clear?'#ffe7a3d4':'#ebeed6a9';
  c.shadowBlur=4;c.shadowColor='#142215';c.lineWidth=clamp(arm*.15,1.3,3.5);
  for(const u of [-1,1])for(const v of [-1,1]){
    c.beginPath();c.moveTo(u*(halfWidth-arm),v*halfHeight);c.lineTo(u*halfWidth,v*halfHeight);
    c.lineTo(u*halfWidth,v*(halfHeight-arm));c.stroke();
  }
  c.restore();
}

export function makeLakeView(canvas){
  const c=canvas.getContext('2d',{alpha:false}),back=backdrop(),bottom=bed();
  function draw(life,t,lens,guides=true){
    const {width:w,height:h}=canvas;
    const frame=lakeFrame(life,lens,w,h);
    const {ppm}=frame,tx=w*.5-lens.x*ppm,ty=h*.5-lens.y*ppm;
    const macro=ramp(lens.zoom,3,13);
    const cave=ramp(lens.y,305,357)*ramp(lens.zoom,4,20);
    c.setTransform(1,0,0,1,0,0);
    c.fillStyle='#1e3d32';c.fillRect(0,0,w,h);
    const farScale=Math.max(Math.min(ppm,1.75*Math.max(h/690,w/1300)),w/1130,h/742);
    c.drawImage(back,w/2-(lens.x+395)*farScale,h/2-(lens.y+260)*farScale,2250*farScale,1040*farScale);
    if(macro>0){
      const light=c.createRadialGradient(.42*w,.18*h,h*.05,.41*w,.36*h,Math.hypot(w,h)*.7);
      light.addColorStop(0,cave>.5?'#a2b071':'#b4d9ac');light.addColorStop(.55,cave>.5?'#4b754e':'#509287');light.addColorStop(1,'#092625');
      c.globalAlpha=macro;c.fillStyle=light;c.fillRect(0,0,w,h);
      const r=rng(478);
      for(let k=0;k<88;k++){
        const x=w*r(),y=h*r(),radius=h*(.014+r()**4*.09);
        const haze=c.createRadialGradient(x,y,0,x,y,radius);
        haze.addColorStop(0,k%3?'#ffed9c55':'#275c3177');haze.addColorStop(1,'#bbdb8f00');
        oval(c,x,y,radius,radius,0,haze);
      }
      c.globalAlpha=1;
    }
    c.setTransform(ppm,0,0,ppm,tx,ty);
    if(ty>0)surface(c,t);
    if((270-lens.y)*ppm<h*.5)c.drawImage(bottom,-395,270,2250,520);
    for(const [x,y,,,seed] of stones.slice(1)){
      if(lens.zoom<9||Math.abs(tx+x*ppm-w/2)>w*.5+28*ppm||Math.abs(ty+y*ppm-h/2)>h*.5+19*ppm)continue;
      c.globalAlpha=ramp(lens.zoom,9,21);
      stoneClose(c,x,y,seed);
      c.globalAlpha=1;
    }
    for(const edge of frame.edges){
      if(edge.size<.001)continue;
      const p=life.find(actor=>actor.id===edge.id);
      c.save();c.translate(p.x,p.y);
      if(edge.size<.018){
        oval(c,0,0,p.w*.51,p.h*.43,0,'#302b147d');
      }else{
        if(p.id==='prenadilla'||p.id==='andesiops'||p.id==='helicopsyche'){
          c.save();c.scale(p.w,p.h);c.translate(0,.39);c.scale(1,.17);
          const shadow=c.createRadialGradient(0,0,.014,0,0,.55);
          shadow.addColorStop(0,'#180d05a0');shadow.addColorStop(1,'#22170f00');
          oval(c,0,0,.55,.55,0,shadow);c.restore();
        }
        drawLife(c,p,t,edge.size>.15);
      }
      c.restore();
    }
    c.setTransform(1,0,0,1,0,0);
    c.save();c.translate(w*.08*Math.sin(.32*t),0);c.globalAlpha=.245-.12*macro;
    lightRays(c,0,Math.max(w/1.2,h),779);c.restore();
    particles(c,lens,ppm,w,h,t,770,1-ramp(lens.zoom,2,8),326);
    particles(c,lens,ppm,w,h,t,24,macro*(1-ramp(lens.zoom,48,110)),953);
    particles(c,lens,ppm,w,h,t,2,ramp(lens.zoom,48,110),463);
    const vignette=c.createRadialGradient(w*.5,h*.45,h*.25,w*.5,h*.45,Math.hypot(w,h)*.56);
    vignette.addColorStop(0,'#11200f00');vignette.addColorStop(.58,'#1836222e');vignette.addColorStop(1,'#021815b3');
    c.fillStyle=vignette;c.fillRect(0,0,w,h);
    if(guides){
      ruler(c,ppm,w,h);
      if(frame.candidate)reticle(c,frame.candidate,w,h);
    }
    return frame;
  }
  return {draw};
}
