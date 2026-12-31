import { rangedRandom } from '../close-up/seeded-random.mjs';

// Local length 500, head to the left. The trunk, gill plate and fins have
// separate poses. The caudal peduncle carries the tail through each stroke.
const rnd = rangedRandom(6216);
const scales = Array.from({length:1560},(_,i)=>{
  const row=Math.floor(i/65),x=i%65*5.46-183+2.73*(row%2);
  return [x+rnd(-.35,.35),row*4.54-54+Math.sin(x/41)+rnd(-.46,.46),rnd(3.1,6.4)];
});
const spots = Array.from({length:208},()=>[rnd(-198,188),rnd(-53,28),rnd(1.4,4.1)]);
const tailSpots = Array.from({length:58},()=>[rnd(164,245),rnd(-44,44),rnd(1,3)]);

function fill(c,path,colour,edge,width=1.5) {
  const p = new Path2D(path);
  c.fillStyle=colour;
  c.fill(p);
  if(edge) {
    c.strokeStyle=edge;
    c.lineWidth=width;
    c.stroke(p);
  }
  return p;
}
function line(c,path,colour,width=1.5) {
  c.strokeStyle=colour;
  c.lineWidth=width;
  c.stroke(new Path2D(path));
}
function grad(c,from,to,stops) {
  const g=c.createLinearGradient(0,from,0,to);
  for(const [at,col] of stops)g.addColorStop(at,col);
  return g;
}
function dot(c,x,y,r,colour) {
  c.fillStyle=colour;
  c.beginPath();
  c.arc(x,y,r,0,Math.PI*2);
  c.fill();
}
function fin(c,d,root,tip,ink,spotted=false) {
  c.save();
  c.clip(fill(c,d,ink,'#192d2da6',2));
  const [x0,y0,x1,y1]=tip;
  for(let i=0;i<15;i++){
    const u=i/14;
    c.beginPath();
    c.moveTo(root[0],root[1]);
    c.lineTo(x0+(x1-x0)*u,y0+(y1-y0)*u);
    c.lineWidth=1.8;
    c.strokeStyle=i%2?'#1a2a3285':'#fbe3a06b';
    c.stroke();
  }
  if(spotted)for(const [x,y,r] of tailSpots)dot(c,x,y,r,'#1b2b2ed6');
  c.restore();
}

export function drawFish(c,kind,x,y,length,t,angle=0,facing=1,hands=0) {
  const cat=kind==='catfish', brown=kind==='brown';
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  c.scale(facing*length/500,length/500);
  c.lineCap='round';
  c.lineJoin='round';
  const beat=Math.sin(t), bend=beat*(cat?12:8);
  const skin=grad(c,-54,55,cat?[
    [0,'#14292e'],[.16,'#334647'],[.45,'#526062'],[.76,'#666272'],[1,'#c1b8bd'],
  ]:brown?[
    [0,'#273429'],[.2,'#63602d'],[.43,'#af8338'],[.59,'#edb555'],[.8,'#f0d37f'],[1,'#ffedc0'],
  ]:[
    [0,'#1c3b37'],[.19,'#537461'],[.37,'#90a68b'],[.5,'#ce7776'],[.59,'#dea099'],[.73,'#d0c7b1'],[.88,'#ede9cb'],[1,'#9eb4b3'],
  ]);
  const fins=grad(c,-58,75,[[0,cat?'#172930':brown?'#ab6a23':'#664940'],[.46,cat?'#485b60':'#75794c'],[1,cat?'#453d4c':brown?'#e88725':'#b8643c']]);
  // Tail fork, rays and small adipose fin.
  c.save();
  c.translate(146,bend);
  c.scale(.95+.05*Math.cos(t),1);
  c.rotate(beat*.14);
  c.translate(-146,0);
  fin(c,cat?'M138-13C176-16 219-42 242-30Q258 4 243 33Q217 42 138 15Z':
    'M141-16C180-15 210-46 244-50Q241-15 227 1Q233 26 248 50C214 48 184 13 141 16Z',
    [145,1],[248,-58,260,56],fins,!cat&&!brown);
  c.restore();
  c.save();
  c.translate(0,bend*.6);
  // In the Canvas catch the tail hand folds the adipose fin flat.
  fill(c,cat?'M54-20 Q92-22 110-32 Q120-29 148-12 L133-11Z':
    hands===2?'M101-20Q116-29 134-23L140-17Z':
    'M101-20Q106-42 119-41Q133-40 125-27L132-21Z',fins,'#24362f');
  fin(c,'M64 24Q78 50 123 59L108 18Z',[76,22],[83,60,127,68],fins);
  c.restore();
  // A thumb across the back of a small fish presses the dorsal down.
  // Leave it upright for the guide illustration and the WebGL texture.
  if(hands===1){
    fin(c,cat?'M-98-36 Q-82-56-34-51 L-17-35Z':'M-65-45Q-20-63 44-45L52-32Z',
      [-56,-40],[-27,-66,52,-43],fins);
  }else if(cat){
    fin(c,'M-98-36 Q-94-67-81-77 Q-55-68-26-36Z',[-95,-36],[-87,-85,-11,-41],fins);
    line(c,'M-97-40Q-91-66-82-75','#93a493b3',3.6);
  }else{
    fin(c,'M-65-45Q-53-68-37-88Q-15-88 22-65L25-36Z',
      [-49,-45],[-41,-94,39,-67],fins);
  }
  if(!cat && hands!==1)for(let i=0;i<10;i++)dot(c,-40+i*5,-71+Math.sin(i*6.7)*8,2.1,'#26352c');
  fin(c,'M-56 39L-32 76Q-1 76 9 42Z',[-52,39],[-32,85,22,72],fins);
  const body=cat?
    'M-249-3Q-250-33-188-40C-71-55 23-24 113 '+(bend-17)+'L161 '+(bend-13)+'L161 '+(bend+14)+'C57 '+(bend+19)+' -44 52 -168 43Q-240 38-249-3Z':
    'M-249-4C-203-36-146-52-69-54C25-56 80 '+(bend-23)+' 154 '+(bend-16)+'L154 '+(bend+16)+'C79 '+(bend+18)+' 16 57 -83 55Q-216 50-249 7Z';
  c.save();
  c.clip(fill(c,body,skin,'#192e2c',2));
  if(!cat){
    line(c,'M-183-2Q-100 8 16 2L160 '+bend,'#fae3b785',2);
    c.beginPath();
    for(const [sx,sy,width] of scales){
      const y=sy+Math.min(1,Math.max(0,sx/160))*bend;
      c.moveTo(sx,y);
      c.quadraticCurveTo(sx+width,y+2,sx,y+4);
    }
    c.strokeStyle='#fff9d138';
    c.lineWidth=.86;
    c.stroke();
    spots.forEach(([sx,sy,r],i)=>{
      if(sx<-150 && sy>-5 || sy>14 && !brown || sy>6 && i%2===0)return;
      const py=sy+Math.max(0,sx/160)*bend;
      // Individual spots follow the same flow as the scales and tail.
      const angle=.71*Math.sin(i*1.74),h=r*(.69+.25*Math.cos(i*2.17));
      if(brown){
        c.beginPath();c.ellipse(sx-.23,py,r+1.65,h+1.52,angle,0,2*Math.PI);
        c.fillStyle='#fff1b578';c.fill();
      }
      c.beginPath();c.ellipse(sx,py,r,h,angle,0,2*Math.PI);
      c.fillStyle=brown && sy>-13 && i%3!==0?'#ab3216':'#15211fe1';c.fill();
      if(i%3===0)dot(c,sx-.59*r,py+.41*h,.43*h,'#1d1e19bc');
    });
  }else{
    for(const [i,[sx,sy,r]] of spots.entries()){
      c.beginPath();
      c.ellipse(sx,sy+Math.max(0,sx/160)*bend,r*2.41,r*.92,.43*Math.cos(.78*i),0,Math.PI*2);
      c.fillStyle=i%4?'#16182032':'#aaa68838';c.fill();
    }
    line(c,'M-160-22Q-65-40 90 '+(bend-12),'#94c6b952',6);
  }
  // Light along the rounded shoulder, shadow under the throat.
  c.fillStyle=grad(c,-54,54,[[0,'#fffacb8a'],[.11,'#fff9b300'],[.7,'#fffccc00'],[1,'#2027384d']]);
  c.fillRect(-252,-60,510,120);
  c.restore();
  const gill=cat?'M-182-39Q-107-25 -142 42Q-201 43 -233 21Q-257 6 -244-17Q-229-35-182-39Z':
    'M-149-44Q-120-6-152 46Q-200 40-230 19L-248 5L-245-6Q-209-31-149-44Z';
  fill(c,gill,cat?skin:grad(c,-44,46,[[0,'#354333'],[.4,brown?'#b08b45':'#809489'],[.64,brown?'#e0ad5d':'#cb7975'],[1,'#ecd8af']]));
  line(c,'M-150-38Q-116 17-153 43M-171-29Q-148 3-175 29','#142b3175',3);
  line(c,'M-148-25Q-132 15-155 38','#fcda9f99',2);
  if(cat) {
    // Ventral disc under a broad, blunt head. The short, paired barbels
    // spring from the mouth corners and trail with the current.
    fill(c,'M-246 3 Q-222-6-197 13 Q-191 29 -213 37 Q-244 37 -247 27Z',
      grad(c,2,37,[[0,'#474349'],[.53,'#86685f'],[1,'#bc9682']]),'#382b27',2);
    c.save();c.translate(-224,28);c.rotate(.12);
    for(const [w,h,colour] of [[24,9,'#352725'],[22,7,'#c9977b'],[18,5,'#71473e'],[15,3.6,'#301d1d']]){
      c.beginPath();c.ellipse(0,0,w,h,0,0,Math.PI*2);c.fillStyle=colour;c.fill();
    }
    c.restore();
    for(const side of [-1,1]){
      const x=side===1?-199:-239;
      for(let i=0;i<2;i++){
        const start=11+7*i;
        const end=x+side*(21+9*i);
        const reach=start+(i?19:7)+beat*4;
        c.beginPath();c.moveTo(x,start);c.quadraticCurveTo(x+18*side,start-8,end,reach);
        c.strokeStyle='#372e2e';c.lineWidth=3.4;c.stroke();
        c.strokeStyle='#cba784';c.lineWidth=1.56;c.stroke();
      }
    }
  }else{
    for(const [sx,sy,r] of spots)if(sx< -155 && sy>-30 && sy<4)dot(c,sx,sy,r*.75,'#202d25');
    // Short premaxilla, upper jaw extending toward the gill cover.
    fill(c,brown?'M-249-4Q-244-11-228-15Q-225-11-211-7L-198-3L-231 4L-246 3Z':
      'M-249-4Q-226-17-213-10L-192-3Q-227-1-246 4Z',
      brown?'#96803e':'#878455','#453a2b',1.2);
    line(c,'M-248 1Q-229 8-191 4Q-185 4-179 8','#352722',2.81);
    line(c,'M-245 6Q-215 14-193 6','#f0cf9d',3);
    line(c,'M-233-9Q-228-12-222-12','#564832',2.2);
    dot(c,-225,-12,1.46,'#1c2527');
    line(c,'M-183-34Q-153-19-170 16Q-175 28-199 28','#65473a72',1.71);
    line(c,'M-177-29Q-156-14-171 15','#f8dd9c78',1.35);
  }
  const ex=cat?-186:-204,ey=cat?-26:-14;
  c.save();c.translate(ex,ey);c.rotate(-.24);
  c.beginPath();c.ellipse(0,0,cat?12:16,cat?9:13,0,0,2*Math.PI);
  c.fillStyle='#121c1d7b';c.fill();c.restore();
  dot(c,ex,ey,cat?8:12,'#132a29');
  dot(c,ex,ey,cat?6:10,'#e8c778');
  for(let i=0;i<13;i++){
    const a=Math.PI*2*i/13,radial=cat?5.4:8.6;
    dot(c,ex+Math.cos(a)*radial,ey+Math.sin(a)*radial,cat?.42:.91,'#74522691');
  }
  dot(c,ex-1,ey,cat?4.8:7,'#06191b');
  dot(c,ex-3,ey-3,cat?1.55:2.6,'white');
  c.save();
  c.translate(-133,20);
  c.rotate(.12*Math.sin(t+.6));
  c.translate(133,-20);
  fin(c,cat?'M-141 14Q-106 23-57 66Q-107 82-141 25Z':'M-142 22Q-125 15-49 58Q-118 69-142 22Z',
    [-137,23],[-107,88,-34,50],fins);
  c.restore();
  c.restore();
}
