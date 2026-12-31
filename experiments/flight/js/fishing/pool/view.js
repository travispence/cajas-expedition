import {Vector3} from '../../../vendor/three.module.js';
import {clamp} from '../../motion.js';
import {drawFish} from '../fish.js';
import {rod,float} from '../view.js';
import {drawLineCue} from './feedback.js';
import {paintCradle} from './cradle.js';

const tau=2*Math.PI;
const ink='#0b2525', paper='#fffad5', gold='#ffdc83', red='#ff845f';

export function paintWater(canvas,game,camera,software,paintRod) {
  const c=canvas.getContext('2d');
  const s=game.state,g=game.gear,bank=game.pool.bank,school=game.school;
  const project=new Vector3(), rings=[];
  const sprites={};
  let w=0,h=0,unit=1,catchArt;

  function screen({x,y=0,z}) {
    project.copy(bank.point(-z,x));
    project.y+=y;
    project.project(camera);
    return {x:(1+project.x)*w/2,y:(1-project.y)*h/2};
  }

  // Use the same air/water interface as trout.js for pointer diagnostics
  // and wakes. A direct projection through an opaque lake puts the marked
  // fish several body lengths below its visible position.
  function fishScreen(f) {
    if(software)return screen({x:f.pos.x,z:f.pos.z});
    const {x,y,z}=f.pos;
    if(y>=0)return screen(f.pos);
    const distance=Math.hypot(x,z,game.pool.height-y);
    const k=.751/distance;
    const scale=1+y*k/Math.max(.55,Math.sqrt(1-k*k*(x*x+z*z)));
    return screen({x:x*scale,y:.028,z:z*scale});
  }

  // Cache the many individual scales of the guide art in Canvas mode.
  function sprite(kind) {
    if(sprites[kind])return sprites[kind];
    const art=document.createElement('canvas');
    art.width=224;art.height=92;
    drawFish(art.getContext('2d'),kind,112,46,216,0);
    sprites[kind]=art;
    return art;
  }

  function reedBed({x,z,r}) {
    const p=screen({x,z}), side=screen({x:x+r,z}), top=screen({x,y:r,z});
    const width=Math.abs(side.x-p.x), height=p.y-top.y;
    c.save();
    c.translate(p.x,p.y);
    c.fillStyle='#193c28a8';
    c.beginPath();c.ellipse(0,0,width,.21*width,0,0,tau);c.fill();
    for(let i=0;i<61;i++) {
      const u=Math.sin(i*2.4)*width*.75, v=.15*width*Math.cos(i*2.4);
      const tip=u+Math.cos(i*5.87)*width*.26;
      const h=height*(.57+.38*Math.sin(i*17.4));
      c.beginPath();c.moveTo(u,v);c.quadraticCurveTo(u,v-h*.65,tip,v-h);
      stroke(i%3?1.4:2.6,['#46562e','#7a7c38','#ac9346'][i%3]);
    }
    c.restore();
  }

  function stroke(width,colour) {
    c.lineWidth=width;
    c.strokeStyle=colour;
    c.stroke();
  }

  function arc(p,r,k,start=0,end=tau) {
    c.beginPath();
    c.ellipse(p.x,p.y,r,r*k,0,start,end);
  }

  function impact(e) {
    rings.push({...e,at:school.time});
    if (rings.length>24)rings.shift();
  }

  function waves() {
    while(rings.length && school.time-rings[0].at>1.6)rings.shift();
    c.save();
    for(const e of rings) {
      const t=(school.time-e.at)/1.6;
      const p=screen({x:e.x,z:e.z}), size=12+clamp(e.strength,.1,1)*50;
      for (let i=0;i<3;i++) {
        const a=t-i*.12;
        if(a<=0)continue;
        c.globalAlpha=.7*(1-t);
        arc(p,(.16+1.82*Math.sqrt(a))*size*unit,.24);
        stroke(2.6,'#07262766');
        stroke(1.15,'#e3fff3');
      }
      if (!game.reduced && t<.38 && e.strength>=.22) {
        const f=t/.38;
        c.fillStyle='#f6ffef';
        c.globalAlpha=1-f;
        for(let j=0;j<22;j++){
          const d=unit*size*f*(.58+.42*Math.cos(j*3.1));
          const y=d*(.22*Math.sin(j*2.4)-(1-f)*(2.1+2*Math.sin(j*6.8)));
          c.beginPath();
          c.ellipse(p.x+d*Math.cos(j*2.4),p.y+y,1.2*unit,unit*(1+j%4),j,0,tau);
          c.fill();
        }
      }
    }
    c.restore();
  }

  function feeding(f) {
    const p=screen({x:f.pos.x,z:f.pos.z});
    const follow=f.id===s.follower && s.phase==='wait';
    const rise=f.state==='rise', speed=Math.hypot(f.vel.x,f.vel.z);
    const fighting=f.id===s.fishId && s.phase==='fight';
    if (software) {
      const n=screen({x:f.pos.x+Math.sin(f.yaw)*f.length,z:f.pos.z+Math.cos(f.yaw)*f.length});
      const bearing=Math.atan2(p.y-n.y,p.x-n.x);
      c.save();
      c.globalAlpha=clamp(.91+f.pos.y*.6,.5,1);
      const size=Math.max(32*unit,Math.hypot(n.y-p.y,n.x-p.x));
      c.translate(p.x,p.y+(f.pos.y<0?6:0));
      c.rotate(bearing+.06*Math.sin(f.phase));
      c.drawImage(sprite(f.sp.id),-size*.5,-size*.205,size,size*.41);
      c.restore();
    }
    if (!rise && !follow && !fighting && (speed<.19 || f.pos.y<-.28))return;
    c.save();
    const k=clamp(.23+speed*.09,0,.5);
    const side=Math.atan2(Math.cos(f.yaw),Math.sin(f.yaw));
    for(let i=1;i<=3;i++) {
      const r=(4+i*6)*unit;
      arc(p,r,k,side-1.34,side+1.34);
      c.globalAlpha=(rise||fighting?.95:follow?.82:.44)*(1-i*.22);
      stroke(1.45,i===1 && follow?gold:'#edfff7');
    }
    c.restore();
  }

  function marker() {
    const loading=s.phase==='load',flying=s.phase==='cast',cast=s.cast;
    const p=screen(cast??s.limit??game.aim);
    const r=unit*(flying?13:loading?17:20);
    const colour=cast?.blocked?red:loading || s.targetId>=0?gold:paper;
    c.save();
    const marked=school.fish[s.targetId];
    if(marked && !flying && !cast?.power){
      const q=fishScreen(marked);
      const dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy);
      // A short broken line links the feeding fish to the spot ahead
      // of its nose. Keep the body and the tip of the fly unobstructed.
      if(d>r*1.8 && d<Math.max(w,h)*.42){
        const ux=dx/d,uy=dy/d;
        c.save();
        c.beginPath();
        c.moveTo(p.x+ux*r*1.3,p.y+uy*r*1.3);
        c.lineTo(q.x-ux*r*.76,q.y-uy*r*.76);
        c.setLineDash([2,5]);stroke(3,'#0a252681');stroke(1.6,gold);
        c.restore();
      }
    }
    if (loading) {
      // Project the integrated flight, including crosswind. Keep the
      // original mark as a faint ring when loading past a sight cast.
      const mark=screen(game.aim);
      if(Math.hypot(mark.x-p.x,mark.y-p.y)>r*1.8){
        arc(mark,r,.35);stroke(3,'#07262766');stroke(1.1,'#fffaceaa');
      }
      c.beginPath();
      for(const v of game.shot.path){
        const q=screen(v);
        c.lineTo(q.x,q.y);
      }
      c.setLineDash([2*unit,7*unit]);
      stroke(3.3,'#09262881');stroke(1.65,colour);
      c.setLineDash([]);
    }
    if(flying)c.globalAlpha=.78*clamp((cast.flight-s.time)*2,0,1);
    c.shadowColor=ink;c.shadowBlur=3;
    arc(p,r,.38);
    stroke(flying?1.45:2,colour);
    c.beginPath();
    for(const d of [-1,1]){
      c.moveTo(p.x+d*r*.77,p.y);c.lineTo(p.x+d*r*1.28,p.y);
      c.moveTo(p.x,p.y+d*r*.27);c.lineTo(p.x,p.y+d*r*.60);
    }
    stroke(1.7,colour);
    arc(p,2.3,1);c.fillStyle=cast?.blocked?red:gold;c.fill();
    c.restore();
    if(!flying)rangeLabel(p,r,colour);
  }

  // One range label beside the landing ring. Only a held button needs a
  // release scale. A finger placing a fly keeps the same unobscured mark.
  function rangeLabel(p,r,colour){
    const a=s.cast,held=a && !a.placed;
    const d=a?.range??s.limit?.range??Math.hypot(game.aim.x,game.aim.z);
    const text=a?.blocked?'Blocked':d.toFixed(1)+' m';
    const k=clamp(unit,.94,1.13);
    c.save();
    c.font='650 '+Math.round(14*k)+'px system-ui';
    c.textAlign='center';c.textBaseline='middle';
    const width=held?118*k:Math.ceil(c.measureText(text).width)+22*k;
    const height=(held?43:27)*k;
    const side=p.x-r*1.5-width>9?-1:1;
    const left=clamp(p.x+side*r*1.5-(side<0?width:0),7,w-width-7);
    const top=clamp(p.y-height-14*k,h<450?55:73,h-height-12);
    c.beginPath();
    c.moveTo(p.x+side*r*.92,p.y-5);
    c.lineTo(left+(side<0?width-5:5),top+height-5);
    stroke(2.8,'#041c229c');stroke(1.2,colour);
    c.beginPath();c.roundRect(left,top,width,height,7*k);
    c.fillStyle='#092322ed';c.fill();stroke(1,'#ffffd655');
    c.fillStyle=colour;c.fillText(text,left+width/2,top+14*k);
    if(held){
      const x=left+10*k,y=top+29*k,length=width-20*k;
      c.fillStyle='#c0ded366';c.fillRect(x,y,length,4*k);
      c.fillStyle=a.quality==='limited'?'#667f79':gold;c.fillRect(x+a.from*length,y-1*k,(a.to-a.from)*length,6*k);
      const at=x+a.progress*length;
      c.beginPath();c.moveTo(at,y-4*k);c.lineTo(at,y+8*k);
      stroke(4.6,ink);stroke(2.55,paper);
    }
    c.restore();
  }

  function line(key,tap) {
    const rope=g.rope;
    const tip=screen(g.tip), bob=screen(g.float);
    const fighting=s.phase==='fight', bite=s.phase==='bite', ready=['aim','load'].includes(s.phase);
    const turned=fighting && s.recovery>0 && !s.ease;
    c.save();
    c.beginPath();
    c.moveTo(tip.x,tip.y);
    let last=tip;
    for(let i=1;i<rope.n;i++) {
      const p=screen({x:rope.x[i],y:rope.y[i],z:rope.z[i]});
      c.quadraticCurveTo(last.x,last.y,(last.x+p.x)/2,(last.y+p.y)/2);
      last=p;
    }
    c.lineTo(last.x,last.y);
    stroke(3,'#071f265c');
    stroke(fighting && s.ease?2.35:turned?1.9:1.25,fighting && s.ease?red:turned?'#91f3cd':'#fff3bedd');
    if(ready){
      c.translate(bob.x,bob.y);
      c.rotate(.2*Math.sin(school.time*3));
      c.beginPath();
      c.moveTo(0,-6);c.lineTo(0,4);c.quadraticCurveTo(0,9,-3.4,7);c.lineTo(-4,4);
      stroke(1.6,ink);
      arc({x:0,y:0},s.angler.lure===1?4:3,1.5);
      c.fillStyle=[paper,'#ed9f31','#c0da60','#d9ac75'][s.angler.lure];c.fill();
    }else if(fighting||bite) {
      const at=screen({x:g.float.x,y:Math.max(0,g.float.y),z:g.float.z});
      if(!s.paused)drawLineCue(c,w,h,at,s,key,tap,unit);
    }else {
      const fly=s.phase==='cast';
      if (!fly) {
        arc(bob,14*unit,.27);
        stroke(1.1,'#efffdfbd');
      }
      // At long range a few centimetres project to less than a pixel.
      // Carry that movement through to the enlarged float too.
      const dip=game.reduced?0:Math.sin(s.nibble*Math.PI);
      float(c,bob.x,bob.y+6*unit*dip,unit*(fly?.6:.85),fly?-.4:.31*dip+.12*game.speed+.065*Math.sin(s.time*5));
    }
    c.restore();
  }

  function draw(key,tap) {
    w=canvas.clientWidth;h=canvas.clientHeight;
    if (!w||!h)return;
    unit=clamp(Math.min(w/820,h/670),.85,1.28);
    const ratio=Math.min(2,devicePixelRatio,2400/Math.max(w,h));
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    c.clearRect(0,0,w,h);
    c.lineJoin=c.lineCap='round';
    if(s.phase==='landed'||s.lift>0){
      if(software){
        paintRod?.(c,w,h);
        // Bound the one-off depth and colour buffers on high-DPI screens.
        const scale=Math.min(1,Math.sqrt(1200000/(canvas.width*canvas.height)));
        const cw=Math.round(canvas.width*scale),ch=Math.round(canvas.height*scale);
        if(!catchArt || catchArt.width!==cw || catchArt.height!==ch){
          catchArt=paintCradle(cw,ch,s.kind,s.length);
        }
        c.drawImage(catchArt,0,(1-s.lift)**2*h,w,h);
      }
      return;
    }
    catchArt=null;
    for(const f of school.fish)feeding(f);
    if(software && game.pool.cover)reedBed(game.pool.cover);
    waves();
    if(s.phase==='release')return;
    if(!paintRod?.(c,w,h) && software)
      rod(c,w,h,screen(g.tip),g.bend,game.rod.crankAngle);
    if(s.phase==='miss' || s.phase==='retrieve')return;
    if(!s.paused && ['aim','load','cast'].includes(s.phase))marker();
    line(key,tap);
  }

  return {screen,fishScreen,impact,draw};
}
