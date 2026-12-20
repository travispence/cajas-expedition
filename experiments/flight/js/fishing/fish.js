import { rangedRandom } from '../close-up/seeded-random.mjs';

// Local length 500, head to the left. The trunk, gill plate and fins have
// separate poses. The caudal peduncle carries the tail through each stroke.
const rnd = rangedRandom(6216);
const scales = Array.from({length:1200},()=>[rnd(-181,176),rnd(-55,53),rnd(3.2,7.5)]);
const spots = Array.from({length:154},()=>[rnd(-198,188),rnd(-53,28),rnd(1.6,4.5)]);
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

export function drawFish(c,kind,x,y,length,t,angle=0,facing=1) {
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
  fill(c,'M101-20Q106-42 119-41Q133-40 125-27L132-21Z',fins,'#24362f');
  fin(c,'M64 24Q78 50 123 59L108 18Z',[76,22],[83,60,127,68],fins);
  c.restore();
  fin(c,cat?'M-88-32L-70-83Q-46-71-9-35Z':'M-65-45Q-53-68-37-88Q-15-88 22-65L25-36Z',
    [-49,-45],[-41,-94,39,-67],fins);
  if(!cat)for(let i=0;i<10;i++)dot(c,-40+i*5,-71+Math.sin(i*6.7)*8,2.1,'#26352c');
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
      c.moveTo(sx,sy);
      c.quadraticCurveTo(sx+width,sy+2,sx,sy+4);
    }
    c.strokeStyle='#fff9d138';
    c.lineWidth=1.1;
    c.stroke();
    spots.forEach(([sx,sy,r],i)=>{
      if(sx<-150 && sy>-5 || sy>14 && !brown || sy>6 && i%2===0)return;
      const py=sy+Math.max(0,sx/160)*bend;
      if(brown)dot(c,sx,py,r+1.9,'#ffeab1b3');
      dot(c,sx,py,r,brown && sy>-12 && i%3!==0?'#b2341c':'#142829df');
    });
  }else{
    for(const [sx,sy,r] of spots)dot(c,sx,sy,2*r,'#a0a29021');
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
    fill(c,'M-246 0Q-224-3-206 10Q-221 35-242 23Z','#b29d88','#373339',3);
    line(c,'M-242 12Q-232 20-219 14','#291f29',5);
    for (const side of [1,-1]) {
      line(c,'M-227 6Q-254 '+(side*8)+' -273 '+(side*24+beat*3),'#ccb698',3);
      line(c,'M-218 10Q-201 '+(side*33)+' -182 '+(side*38+beat*4),'#dec1a1',2);
    }
  }else{
    for(const [sx,sy,r] of spots)if(sx< -155 && sy>-30 && sy<4)dot(c,sx,sy,r*.75,'#202d25');
    line(c,'M-248 1Q-229 9-187 4L-178 11','#352722',4);
    line(c,'M-245 6Q-215 14-193 6','#f0cf9d',3);
  }
  const ex=cat?-186:-204,ey=cat?-26:-14;
  dot(c,ex,ey,cat?8:12,'#132a29');
  dot(c,ex,ey,cat?6:10,'#e8c778');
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
