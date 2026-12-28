import {drawAmphipod} from './amphipod.js';
import {randomSequence} from './site.js';

// All distances in the plane of the animal are in millimetres. The motion
// is an interpretation of a freshwater amphipod, not a tracking record.
const tau=2*Math.PI;
const ramp=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
const mix=(a,b,t)=>a+(b-a)*t;
const disk=(ctx,x,y,r,col)=>{
  ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
};
const current=(t,i)=>.22*Math.sin(.91*t+i)+.15*Math.sin(1.27*t+i*.68);

export function macroState(seconds){
  const phase=(seconds%16+16)%16;
  const i=phase>=8?1:0,lane=phase%8;
  const seats=[
    {x:1.5+current(seconds,1),y:2.67+.4*current(seconds,2),a:-.12+.08*current(seconds,3)},
    {x:-7.1+current(seconds,6),y:-1.04+.26*current(seconds,5),a:.16+.09*current(seconds,7)},
  ];
  const here=seats[i],there=seats[1-i],s=ramp((lane-5.5)/2.5);
  const travel=Math.sin(s*Math.PI);
  const swim=ramp((lane-5.25)/.84)*ramp((8-lane)/.66);
  const side=i?1:-1;
  // Turn to face the other plant just after landing. Anchor the feet on
  // the moving frond before the next kick.
  const yaw=Math.PI*(1-ramp((lane-.32)/.84));
  const turn=side*Math.cos(yaw);
  const angle=mix(here.a,there.a,s)-side*travel*(.38-.35*s);
  const d=2.32;
  const x=mix(here.x,there.x,s)+Math.sin(angle)*d+travel*.13*Math.sin(seconds*8);
  const y=mix(here.y,there.y,s)-Math.cos(angle)*d-travel*(1.92+.1*Math.sin(seconds*8));
  const motion=swim>.1?'Swimming':Math.abs(turn)<.86?'Turning':'Clinging';
  const action={Swimming:'Swimming between fronds',Turning:'Turning on a leaf',Clinging:'Clinging to watermilfoil'}[motion];
  return {x,y,angle,turn,swim,seats,phase,seconds,motion,action};
}

function frond(ctx,x,y,angle,length,radius,seed,dim=false){
  const rng=randomSequence(seed);
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  const side=seed%2?1:-1;
  // A submerged Myriophyllum leaf is divided into fine, opposing pinnae.
  // Draw each as a curved, tapering strand with its own lit margin.
  const main=ctx.createLinearGradient(0,0,length,0);
  main.addColorStop(0,dim?'#193e32':'#573827');main.addColorStop(.42,dim?'#465f34':'#7c611e');
  main.addColorStop(1,dim?'#6b8549':'#bdc858');
  ctx.globalAlpha*=dim?.7:1;
  const arch=u=>side*.36*u*u;
  const count=Math.round(length*1.55);
  for(let n=0;n<count;n++){
    const u=n/count,start=length*u;
    for(const sign of [-1,1]){
      const r=radius*(.42+.58*Math.sin(Math.PI*(.13+.86*u)))*(.76+.27*rng());
      const q=sign*r,p=length*u-.08*sign,stem=arch(u);
      const tip=p+r*(.47+.5*u+.25*rng());
      const w=(.036+rng()*.061)*(1-u*.43);
      const strand=ctx.createLinearGradient(p,stem,tip,stem+q);
      const red=seed%5===2 && rng()<.67;
      strand.addColorStop(0,dim?'#233e24':red?'#5e2c1a':'#43511b');
      strand.addColorStop(.57,dim?'#516632':red?'#b75224':rng()<.44?'#8e9035':'#7b9027');
      strand.addColorStop(1,dim?'#94a23e':red?'#e28732':'#d2cf67');
      ctx.fillStyle=strand;ctx.beginPath();ctx.moveTo(p-w,stem);
      ctx.bezierCurveTo(p+q*.03-w,stem+q*.35,tip-.42-w,stem+q*.92,tip,stem+q);
      ctx.bezierCurveTo(tip-.34+w,stem+q*.89,p+q*.03+w,stem+q*.39,p+w,stem);
      ctx.closePath();ctx.fill();
      if(dim)continue;
      ctx.lineWidth=.014;ctx.strokeStyle='#dfdb7d75';ctx.stroke();
      for(let h=0;h<5;h++){
        const k=rng(),b=k*k*(1.45-.45*k);
        disk(ctx,mix(p,tip,b),stem+k*q,rng()*.037,'#35392056');
      }
    }
  }
  ctx.fillStyle=main;ctx.beginPath();
  ctx.moveTo(0,-.125);ctx.quadraticCurveTo(length*.5,-.079,length+.29,arch(1));
  ctx.quadraticCurveTo(length*.5,.079,0,.125);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(length*.5,0,length,arch(1));
  if(!dim){
    ctx.lineWidth=.027;ctx.strokeStyle='#eee29a98';ctx.stroke();
    for(let n=0;n<65;n++){
      const k=rng();
      disk(ctx,length*k,arch(k)+.068*(rng()-.5),.008+.04*rng(),rng()<.6?'#ede59f60':'#19271480');
    }
  }
  ctx.restore();
}

// Render distant layers once. Scene coordinates stay stable as the player
// changes magnification. Only the foreground leaves follow the local eddy.
function background(){
  const image=document.createElement('canvas');
  image.width=1728;image.height=1440;
  const c=image.getContext('2d'),rng=randomSequence(625);
  c.scale(24,24);c.translate(36,30);
  const water=c.createLinearGradient(0,-16,0,15);
  for(const [u,color] of [[0,'#c4c785'],[.26,'#82a57c'],[.48,'#477d66'],[.72,'#17463b'],[1,'#0b2924']])
    water.addColorStop(u,color);
  c.fillStyle=water;c.fillRect(-38,-31,76,62);
  for(let k=0;k<65;k++){
    const x=-36+rng()*72,y=-19+rng()*41,r=1+3.7*rng();
    const shade=c.createRadialGradient(x,y,0,x,y,r);
    shade.addColorStop(0,k%3?'#d7c55544':'#021e23bb');
    shade.addColorStop(1,'#053a3000');
    disk(c,x,y,r,shade);
  }
  for(let k=0;k<19;k++){
    const x=-34+66*rng(),y=-22+44*rng();
    if(Math.abs(x+2)<10 && Math.abs(y+1)<4)continue;
    for(let i=0;i<4;i++)frond(c,x,y,i*1.6+rng(),6+rng()*7,2.1+rng(),32+k+i,true);
  }
  // Scattered light and fine particles in the water column.
  for(let k=0;k<34;k++){
    const x=-31+rng()*58,w=.28+2.18*rng();
    const cone=c.createLinearGradient(0,-13,0,11);
    cone.addColorStop(0,'#fbf4c453');cone.addColorStop(1,'#c4eece00');
    c.beginPath();c.moveTo(x,-14);c.lineTo(x+w,-14);c.lineTo(x+w+14,13);
    c.lineTo(x+11,13);c.closePath();c.fillStyle=cone;c.fill();
  }
  const back=document.createElement('canvas');back.width=image.width;back.height=image.height;
  const z=back.getContext('2d');z.filter='blur(8px)';z.drawImage(image,0,0);
  z.filter='none';z.scale(24,24);z.translate(36,30);
  for(let k=0;k<520;k++)disk(z,-28+rng()*54,-16+rng()*31,.014+rng()**5*.47,'#eff3b230');
  return back;
}

function stem(c,x,y,side){
  c.save();c.translate(x,y);c.scale(side,1);
  const g=c.createLinearGradient(-1,0,1,0);
  g.addColorStop(0,'#552917');g.addColorStop(.37,'#a56631');g.addColorStop(1,'#3c4822');
  c.beginPath();c.moveTo(-5,31);c.bezierCurveTo(-2,12,-.3,3,0,0);
  c.bezierCurveTo(.7,-6,3.9,-13,7,-30);
  c.strokeStyle=g;c.lineWidth=.61;c.stroke();
  c.strokeStyle='#ffcd702e';c.lineWidth=.26;c.stroke();
  c.strokeStyle='#ffc88092';c.lineWidth=.034;c.stroke();c.restore();
}

function plant(i){
  const leaf=document.createElement('canvas'),ppm=57;
  leaf.width=22*ppm;leaf.height=15*ppm;
  const c=leaf.getContext('2d'),d=5.9;
  c.scale(ppm,ppm);c.translate(11,7.5);
  if(i)c.scale(-1,1);
  frond(c,4.96,6.0,3.38,8,1.51,31);
  frond(c,4.96,6.0,-.85,3.94,1.12,27);
  frond(c,7.29,-6.2,2.36,5.8,1.23,14);
  frond(c,d,0,-.64,6.1,1.4,67);
  frond(c,d,0,1.96,8.1,1.62,46);
  frond(c,d,0,.65,6.3,1.24,71);
  // The animal holds the upper margin of this branchlet. A few short
  // translucent pinnae leave a clear view through to the walking legs.
  c.save();c.scale(1,.37);
  frond(c,d,.055,Math.PI,10.45,1.52,i?14:18);
  c.restore();
  return leaf;
}

export function makeMacroScene(canvas){
  const c=canvas.getContext('2d',{alpha:false});
  const back=background(),sprigs=[plant(0),plant(1)];
  const random=randomSequence(397);
  const dust=Array.from({length:190},()=>({x:random()*32,y:random()*26,r:.009+random()**4*.077,v:random()}));
  function draw(p,{zoom,panX,panY,guide=true}){
    const {width:w,height:h}=canvas,t=p.seconds;
    const ppm=Math.min(w/24,h/16)*zoom;
    // Keep the antennae in frame. Focus follows the animal, not every
    // small vibration of the trunk or tips of the swimming limbs.
    const cx=p.x+.82*p.turn+panX,cy=p.y+.92+panY;
    const x=w/2+(p.x-cx)*ppm,y=h/2+(p.y-cy)*ppm;
    c.setTransform(ppm,0,0,ppm,w/2-cx*ppm,h/2-cy*ppm);
    c.fillStyle='#284e38';c.fillRect(cx-w/ppm,cy-h/ppm,w*2/ppm,h*2/ppm);
    c.drawImage(back,-36,-30,72,60);
    c.save();c.globalAlpha=.77;
    frond(c,-19,6+current(t,3),-.71,9,1.7,9,true);
    frond(c,11,-8+current(t,5),2.2,7,1.9,24,true);
    frond(c,7,12+current(t,1),-2.55,13,2.8,32,true);
    frond(c,-12,-9+current(t,1),.38,9,1.7,63,true);
    c.restore();
    for(let i=0;i<2;i++){
      const seat=p.seats[i];
      c.save();c.translate(seat.x,seat.y);c.rotate(seat.a);
      stem(c,i?-5.9:5.9,0,i?-1:1);
      c.drawImage(sprigs[i],-11,-7.5,22,15);c.restore();
    }
    c.save();c.translate(p.x,p.y);c.rotate(p.angle);
    if(p.swim<.35){
      c.fillStyle='#0b160e55';c.beginPath();
      c.ellipse(-.1*p.turn,2.36,Math.hypot(.64,2.83*p.turn),.22,0,0,tau);c.fill();
    }
    drawAmphipod(c,t,p.swim,false,p.turn);
    c.restore();
    for(const d of dust){
      const u=d.x-18+.19*Math.sin(t*.74+d.y);
      const v=(d.y+t*(.033+.1*d.v))%26-13;
      disk(c,u,v,d.r,d.v>.23?'#f5f8bb78':'#3f482682');
    }
    c.setTransform(1,0,0,1,0,0);
    const vignette=c.createRadialGradient(w*.5,h*.44,Math.min(w,h)*.21,w*.5,h*.46,Math.hypot(w,h)*.56);
    vignette.addColorStop(0,'#182b2000');vignette.addColorStop(.7,'#17231830');vignette.addColorStop(1,'#081813c9');
    c.fillStyle=vignette;c.fillRect(0,0,w,h);
    if(guide){
      const size=Math.max(13,Math.min(w/26,h/22,17*(devicePixelRatio||1)));
      const left=size*1.45,base=h-size*1.5;
      c.save();c.strokeStyle=c.fillStyle='#fffde6';c.lineWidth=Math.max(1.5,size*.13);
      c.shadowColor='#0a1b15';c.shadowBlur=4;c.font='550 '+size+'px system-ui';
      c.beginPath();c.moveTo(left,base-6);c.lineTo(left,base);c.lineTo(left+ppm,base);
      c.lineTo(left+ppm,base-6);c.stroke();c.fillText('1 mm',left+ppm+size*.69,base+size*.2);c.restore();
    }
    const sideOn=Math.abs(p.turn)>.8;
    const clear=sideOn && x-2.12*ppm>0 && x+2.12*ppm<w && y-.45*ppm>0 && y+2.09*ppm<h;
    return {ppm,clear,sideOn,width:w/ppm};
  }
  return {draw};
}
