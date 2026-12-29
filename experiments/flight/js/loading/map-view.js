// The loading map. Draws the Cajas massif from the terrain files the game is
// about to use, with a gold contour climbing from the lowest valley to the
// highest summit as the world loads.
import {CONTOUR,contourTracer,elevationScale,estimate} from './contours.js';

const data = name => new URL('../../data/'+name,import.meta.url).href;
const SERIF = 'Texturina, Georgia, serif';
const GOLD = '#ffe2a0', CREAM = '#fff5d9';
// Moss in the valleys, straw on the open páramo, pale rock on the summits.
const RAMP = [[0,58,99,70],[.2,88,124,72],[.42,137,148,82],[.62,181,164,98],[.8,212,192,136],[1,242,232,207]];
const FOG = [68,97,83], PAPER = '#2f5247';
const LABELS = new Set(['Toreadora','Luspa','Unidas','Laguna Larga','Toglla Cocha','Lagarto Cocha','Oso Huayco','Burín Grande','Mamamag / Taita Chugo']);
// Keep Toreadora where the title menu's own view of the lake appears.
const FOCUS = {x:322,y:305};

async function loadTerrain() {
  const [meta,buffer] = await Promise.all([
    fetch(data('terrain.json')).then(r=>{if(!r.ok)throw Error('Terrain metadata: '+r.status);return r.json();}),
    fetch(data('terrain.bin')).then(r=>{if(!r.ok)throw Error('Terrain data: '+r.status);return r.arrayBuffer();}),
  ]);
  const {nx,ny,lakes} = meta, raw = new DataView(buffer), rows = new Float32Array(nx*ny);
  // The file starts in the south. The map has north at the top.
  for (let y=0;y<ny;y++) for (let x=0;x<nx;x++)
    rows[(ny-1-y)*nx+x]=(raw.getUint16(2*(y*nx+x),true)&0x7fff)*.25;
  return {nx,ny,heights:soften(rows,nx,ny),lakes:lakes.map(l=>({name:l.name,level:l.level,area:l.area,x:l.x,y:ny-1-l.y,
    outline:l.outline.map(([x,y])=>[x,ny-1-y])}))};
}

// One binomial pass takes the stair steps out of the 40 m grid.
function soften(z,nx,ny) {
  const across = z.slice(), out = z.slice();
  for (let y=0;y<ny;y++) for (let x=1,i=y*nx+1;x<nx-1;x++,i++) across[i]=(z[i-1]+2*z[i]+z[i+1])/4;
  for (let i=nx;i<nx*(ny-1);i++) out[i]=(across[i-nx]+2*across[i]+across[i+nx])/4;
  return out;
}

const cubic = (a,b,c,d,t) => b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));

export function createMapView(canvas,{reduced=false,onDone=()=>{}}={}) {
  const context = canvas.getContext('2d');
  const layer = (w,h) => typeof OffscreenCanvas==='function' ? new OffscreenCanvas(w,h) :
    Object.assign(document.createElement('canvas'),{width:w,height:h});
  let terrain, view, size, percent = 0, reported = 0, shown = 0, last = 0, drawn = -1;
  let slides = null, leaving = 0, band = null, stopped = false, born = 0;

  function frame(w,h) {
    // Always cover the window. Wide windows see about 13 km, phones about 7.
    const {nx,ny} = terrain, tall = h>w*1.1;
    const scale = Math.max(w/(tall ? 178 : 330),h/(tall ? 400 : 250),w/(nx-4),h/(ny-4));
    const cols = w/scale, rows = h/scale;
    const x = Math.min(nx-2-cols,Math.max(2,FOCUS.x-cols*(tall ? .58 : .7)));
    const y = Math.min(ny-2-rows,Math.max(2,ny-1-FOCUS.y-rows*(tall ? .36 : .5)));
    return {scale,x,y,cols,rows,tall};
  }

  function build() {
    if (!terrain || !size) return;
    const {nx} = terrain, {w,h,ratio} = size, f = frame(w,h);
    const x0=Math.floor(f.x)-2, y0=Math.floor(f.y)-2, cw=Math.ceil(f.cols)+5, ch=Math.ceil(f.rows)+5;
    const crop = new Float32Array(cw*ch);
    for (let y=0;y<ch;y++) for (let x=0;x<cw;x++)
      crop[y*cw+x]=terrain.heights[Math.min(terrain.ny-1,Math.max(0,y0+y))*nx+Math.min(nx-1,Math.max(0,x0+x))];
    const scale = elevationScale(crop), k = f.scale*ratio;
    view = {...f,...scale,trace:contourTracer(crop,cw,ch),k,ox:(x0-f.x)*k,oy:(y0-f.y)*k,x0,y0,
      lakes:terrain.lakes.filter(l=>l.x>x0-20&&l.x<x0+cw+20&&l.y>y0-20&&l.y<y0+ch+20)};
    [view.map,view.fog]=paint(crop,cw,ch);
    drawn=-1;
  }

  // Relief comes from a cubic resampling of the grid, then the printed lines
  // and lakes go on top at full resolution.
  function paint(crop,cw,ch) {
    const up=3, w=(cw-1)*up+1, h=(ch-1)*up+1, z=new Float32Array(w*h), pass=new Float32Array(w*ch);
    const at=(x,y)=>crop[y*cw+Math.min(cw-1,Math.max(0,x))];
    for (let y=0;y<ch;y++) for (let x=0;x<w;x++) {
      const i=Math.floor(x/up);
      pass[y*w+x]=cubic(at(i-1,y),at(i,y),at(i+1,y),at(i+2,y),x/up-i);
    }
    const row=y=>w*Math.min(ch-1,Math.max(0,y));
    for (let y=0;y<h;y++) {
      const i=Math.floor(y/up), t=y/up-i, a=row(i-1), b=row(i), c=row(i+1), d=row(i+2);
      for (let x=0;x<w;x++) z[y*w+x]=cubic(pass[a+x],pass[b+x],pass[c+x],pass[d+x],t);
    }
    const map=new ImageData(w,h), fog=new ImageData(w,h), {low,high}=view;
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const i=y*w+x, l=x ? i-1 : i, r=x<w-1 ? i+1 : i, u=y ? i-w : i, d=y<h-1 ? i+w : i;
      const gx=(z[r]-z[l])/(80/up), gy=(z[d]-z[u])/(80/up);
      // Light from the northwest, the usual convention for relief maps.
      const lit=(.56*gx+.56*gy+.62)/Math.hypot(1,gx,gy)/.62;
      const p=Math.min(1,Math.max(0,(z[i]-low)/(high-low)));
      let s=1;while(RAMP[s][0]<p)s++;
      const [a,...from]=RAMP[s-1],[b,...to]=RAMP[s],t=(p-a)/(b-a),shade=.38+.62*Math.min(1.42,Math.max(.1,lit));
      for (let c=0;c<3;c++) {
        map.data[4*i+c]=(from[c]+(to[c]-from[c])*t)*shade;
        fog.data[4*i+c]=FOG[c]*(.86+.14*Math.min(1.5,Math.max(0,lit)));
      }
      map.data[4*i+3]=fog.data[4*i+3]=255;
    }
    const stretch=image=>{
      const small=layer(w,h), out=layer(size.pw,size.ph), c=out.getContext('2d');
      small.getContext('2d').putImageData(image,0,0);
      c.imageSmoothingQuality='high';
      // Samples sit on grid nodes, half a small pixel in from its corner.
      const step=view.k/up;
      c.drawImage(small,view.ox-step/2,view.oy-step/2,w*step,h*step);
      return out;
    };
    const full=stretch(map), waiting=stretch(fog), c=full.getContext('2d'), g=waiting.getContext('2d');
    c.lineJoin=g.lineJoin='round';
    for (let level=Math.ceil(low/CONTOUR)*CONTOUR;level<high;level+=CONTOUR) {
      const index=level%(4*CONTOUR)===0, line=outline(level);
      c.lineWidth=(index ? 1.5 : .8)*size.ratio;
      c.strokeStyle=index ? '#2b2c18d0' : '#33331f8c';
      c.stroke(line);
      // Pale lines wait under the mist until the survey reaches them.
      if (!index) continue;
      g.lineWidth=.9*size.ratio;g.strokeStyle='#e6f0d826';g.stroke(line);
    }
    for (const lake of view.lakes) {
      const path=shore(lake);
      c.fillStyle='#2f6c86';c.fill(path);
      c.lineWidth=1.1*size.ratio;c.strokeStyle='#d8ecec';c.stroke(path);
    }
    return [full,waiting];
  }

  function shore({outline:points}) {
    const path=new Path2D();
    for (const [x,y] of points) path.lineTo((x-view.x)*view.k,(y-view.y)*view.k);
    path.closePath();
    return path;
  }

  // Curves through the midpoints round the corners of each traced line.
  function outline(level,path=new Path2D()) {
    const {k,ox,oy}=view;
    for (const p of view.trace(level)) {
      const n=p.length;
      if (n<8) continue;
      let x=p[n-2]*k+ox, y=p[n-1]*k+oy;
      path.moveTo((x+p[0]*k+ox)/2,(y+p[1]*k+oy)/2);
      for (let i=0;i<n;i+=2) {
        x=p[i]*k+ox;y=p[i+1]*k+oy;
        path.quadraticCurveTo(x,y,(x+p[(i+2)%n]*k+ox)/2,(y+p[(i+3)%n]*k+oy)/2);
      }
      path.closePath();
    }
    return path;
  }

  const below = level => {
    const path=new Path2D();
    path.rect(-9,-9,size.pw+18,size.ph+18);
    return outline(level,path);
  };

  function climbingLine(level,strength=1) {
    const line=outline(level), r=size.ratio;
    context.lineJoin='round';
    context.globalAlpha=.24*strength;context.strokeStyle=GOLD;context.lineWidth=7*r;context.stroke(line);
    context.globalAlpha=strength;context.strokeStyle='#fff0c4';context.lineWidth=1.8*r;context.stroke(line);
    context.globalAlpha=1;
  }

  function label(text,x,y,font,color,align='left') {
    context.font=font;context.textAlign=align;context.textBaseline='middle';
    context.lineJoin='round';context.lineWidth=3.5*size.ratio;
    context.strokeStyle='#12302bcc';context.strokeText(text,x,y);
    context.fillStyle=color;context.fillText(text,x,y);
  }

  function lakeNames(level) {
    const r=size.ratio;
    for (const lake of view.lakes) {
      if (!LABELS.has(lake.name) || lake.level>level) continue;
      const name=lake.name.split(' / ')[0], font=`500 ${14*r}px ${SERIF}`;
      const x=(lake.x-view.x)*view.k, y=(Math.max(...lake.outline.map(p=>p[1]))-view.y)*view.k+11*r;
      // Leave room for the tip and the altitude scale.
      context.font=font;
      const half=context.measureText(name).width/2+6*r;
      if (view.tall ? x<half || y>.52*size.ph || y<.2*size.ph : x-half<.38*size.pw) continue;
      if (x+half>size.pw-(view.tall ? 100 : 125)*r) continue;
      // A name half hidden by an animal reads as a mistake.
      const [left,top,right,bottom]=size.stage.map(v=>v*r);
      if (x+half>left && x-half<right && y+9*r>top && y-9*r<bottom) continue;
      context.globalAlpha=Math.min(1,(level-lake.level)/14);
      label(name,x,y,font,'#e4f5f6','center');
    }
    context.globalAlpha=1;
  }

  // The altitude scale is the progress bar. The bracket beside it marks where
  // the animal on screen lives.
  function altitudeScale(level) {
    const r=size.ratio, {low,high,tall}=view;
    const top=(tall ? .17 : .13)*size.ph, bottom=(tall ? .52 : .87)*size.ph, x=size.pw-(tall ? 20 : 44)*r;
    const edge=context.createLinearGradient(size.pw,0,size.pw-(tall ? 90 : 190)*r,0);
    edge.addColorStop(0,'#0b2625bf');edge.addColorStop(1,'#0b262500');
    context.fillStyle=edge;context.fillRect(size.pw-190*r,0,190*r,size.ph);
    const y=z=>bottom-(bottom-top)*Math.min(1,Math.max(0,(z-low)/(high-low)));
    context.lineCap='round';
    if (band) {
      const strength=band.alpha*(band.range[1]>low && band.range[0]<high ? 1 : 0);
      if (strength>.01) {
        context.globalAlpha=.46*strength;context.strokeStyle=GOLD;context.lineWidth=13*r;context.lineCap='butt';
        context.beginPath();context.moveTo(x,y(band.range[0]));context.lineTo(x,y(band.range[1]));context.stroke();
        context.globalAlpha=1;context.lineCap='round';
      }
    }
    const rule=(from,to,width,color)=>{
      context.strokeStyle=color;context.lineWidth=width*r;
      context.beginPath();context.moveTo(x,y(from));context.lineTo(x,y(to));context.stroke();
    };
    rule(low,high,6,'#12302b99');rule(low,high,2,'#fff5d970');rule(low,Math.min(high,level),3.5,GOLD);
    for (let z=Math.ceil(low/200)*200;z<=high;z+=200) {
      if (!tall && Math.abs(y(z)-y(level))<17*r) continue;
      label(z.toLocaleString('en-US'),x-15*r,y(z),`450 ${(tall ? 11.5 : 13)*r}px ${SERIF}`,z<=level ? CREAM : '#fff5d9b0','right');
    }
    const at=y(level);
    context.fillStyle='#12302b';context.beginPath();context.arc(x,at,8*r,0,7);context.fill();
    context.fillStyle=GOLD;context.beginPath();context.arc(x,at,5.5*r,0,7);context.fill();
    const metres=Math.round(Math.min(high,Math.max(low,level))/5)*5;
    // Beside the marker there is room on a wide screen. On a phone the animal
    // would cover it, so it stands above the scale.
    label(metres.toLocaleString('en-US')+' m',x+(tall ? 9 : -17)*r,tall ? top-22*r : at,`600 ${(tall ? 18 : 25)*r}px ${SERIF}`,GOLD,'right');
  }

  function updateBand(now) {
    if (!slides) return;
    const at=(now-slides.epoch)/slides.period, i=Math.floor(at);
    const range=i>=0 ? slides.ranges[i%slides.ranges.length] : null;
    const t=(at-i)*slides.period;
    band=range && {range,alpha:reduced ? 1 : Math.min(1,t/500,Math.max(0,slides.period-t)/350)};
  }

  function render(now) {
    if (!view) return;
    const seconds=Math.min(.1,(now-last)/1000);
    last=now;
    const target=leaving ? 1 : estimate(percent,(now-reported)/1000);
    shown=reduced ? Math.max(shown,target) : shown+(target-shown)*(1-Math.exp(-seconds*(leaving ? 11 : 2.6)));
    if (leaving && target-shown<.004) shown=1;
    let level=view.at(shown);
    if (reduced) level=Math.floor(level/CONTOUR)*CONTOUR;
    const {pw,ph}=size;
    if (leaving && shown===1) {
      // The finished map gives way to the ground it describes, in the same
      // order it was drawn.
      if (leaving<0) leaving=now;
      const gone=(now-leaving)/950;
      if (gone>=1) {context.clearRect(0,0,pw,ph);stopped=true;onDone();return;}
      const edge=view.at(Math.max(0,1-(1-gone)**1.7));
      context.drawImage(view.map,0,0);
      context.globalCompositeOperation='destination-out';
      context.fill(below(edge),'evenodd');
      context.globalCompositeOperation='source-over';
      climbingLine(edge,Math.min(1,3*(1-gone)));
      return;
    }
    updateBand(performance.timeOrigin+now);
    const state=level+(band ? band.alpha+band.range[0]*7 : 0);
    if (Math.abs(state-drawn)<.02) return;
    drawn=state;
    context.drawImage(view.fog,0,0);
    context.save();
    context.clip(below(level),'evenodd');
    context.drawImage(view.map,0,0);
    context.restore();
    if (level<view.high) climbingLine(level);
    if (leaving) return;
    lakeNames(level);
    altitudeScale(level);
    const veil=1-(now-born)/700;
    if (veil>0 && !reduced) {blank(veil);drawn=-1;}
  }

  function blank(alpha=1) {
    context.globalAlpha=alpha;
    context.fillStyle=PAPER;context.fillRect(0,0,size.pw,size.ph);
    context.globalAlpha=1;
  }

  let previous=0;
  function tick(now) {
    if (stopped) return;
    // Thirty frames a second leaves room for the terrain workers.
    if (leaving || now-previous>30) {previous=now;render(now);}
    requestAnimationFrame(tick);
  }

  return {
    async start() {
      terrain=await loadTerrain();
      build();
      last=born=performance.now();
      requestAnimationFrame(tick);
    },
    redraw() {drawn=-1;},
    resize({width:w,height:h,ratio,stage}) {
      if (!w || !h) return;
      ratio=Math.min(ratio,2,Math.sqrt(3.4e6/(w*h)));
      size={w,h,ratio,stage,pw:Math.round(w*ratio),ph:Math.round(h*ratio)};
      canvas.width=size.pw;canvas.height=size.ph;
      // A first frame puts the canvas on screen while the page is still free.
      blank();
      build();
    },
    progress(value) {
      if (value<=percent) return;
      percent=value;reported=performance.now();
    },
    present(value) {slides=value;},
    leave() {
      if (!view) {stopped=true;onDone();return;}
      percent=100;leaving=-1;
    },
    stop() {stopped=true;},
  };
}
