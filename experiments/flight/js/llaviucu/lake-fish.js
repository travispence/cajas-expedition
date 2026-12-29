import {eye,line,oval,rng,shade,shape} from './lake-drawing.js';

// Lateral view looking a little down on the fish. The outlet flows left to
// right. Fin rays share the articulated base of each fin. One unit is 1%
// of total length here, converted to millimetres by the transect renderer.
function fin(c,x,y,a,reach,fan,ink,spots=false){
  c.save();c.translate(x,y);c.rotate(a);c.scale(reach/10,fan/10);
  const g=shade(c,0,0,9,2,ink,ink+'c4',ink+'69');
  const p=shape(c,'M0 0 Q7 -5 10 -5 Q8 0 10 5 Q3 5 0 1 Z',g,ink+'b5',.18);
  c.clip(p);
  for(let i=0;i<=11;i++){
    const h=i-5.5;
    line(c,.17,ink,0,.56,4,h*.65,10,h);
    line(c,.076,'#ffebb583',0,.67,4,h*.65+.1,10,h+.12);
    if(spots && i%2===0)for(let j=1;j<4;j++)oval(c,2*j+i%4*.35,.4+h*j*.24,.3,.22,.1*h,'#171b1cdd');
  }
  c.restore();
}

export function fishPortrait(c,t,trout,activity,detail=true){
  const rnd=rng(trout?527:325);
  const wave=Math.sin((trout?7:activity==='Advancing'?11:3)*t),breath=Math.sin(t*5.3);
  const flare=trout?.23:.44;
  // Tapered peduncle and caudal fin share one offset. A holding
  // preñadilla makes much smaller corrections than one swimming upstream.
  const sweep=trout?1.38:activity==='Advancing'?1.88:.48;
  const tail=sweep*wave;
  fin(c,34,tail,.133*tail,(trout?16:14)*(1-flare*wave*wave),trout?20:13,trout?'#785635':'#393435',trout);
  fin(c,-31,4,.58+.17*wave,14,7,'#392f29');
  fin(c,-2,5,.42+.13*wave,11,5,'#755136');
  fin(c,14,4+tail*.15,.47+.047*wave,11,5,trout?'#915236':'#46342a');
  fin(c,-13,-6,-.37,16,10,trout?'#594a2c':'#36303b',trout);
  // Fleshy adipose fin behind the dorsal.
  c.save();c.translate(0,.58*tail);
  shape(c,trout?'M21 -4 Q26 -9 27 -7 L27 -3Z':'M14 -3 Q21 -5 25 -6 Q28 -5 35 -2 L31 -1Z',
    trout?'#615c34':'#434143','#161f1a');
  c.restore();
  const skin=trout?shade(c,0,-10,0,11,'#3b4431','#7b8648','#9ba56c','#c7ac89','#d7c6b1','#e8dcc3','#816e56'):
    shade(c,0,-9,0,9,'#22242e','#404647','#373d43','#29252b','#59424a','#957878','#d4c2ac');
  const body=shape(c,trout?`M-50 2 Q-43 -6 -22 -9 C-6 -12 20 ${-4+.39*tail} 33 ${-4+tail} L37 ${tail-4} Q35 ${tail} 37 ${tail+4} C22 ${2+.4*tail} 10 9 -15 10 Q-35 11 -47 5 Z`:
    `M-50 4 Q-49 -6 -33 -7 C-21 -10 0 -5 33 ${tail-3} L38 ${tail-3} Q36 ${tail} 38 ${tail+3} C14 4 -28 9 -44 8 Q-49 8 -50 4Z`,
    skin,'#181b1a',.25);
  c.save();c.clip(body);
  if(trout){
    shape(c,`M-48 -3 C-22 -1 4 -1 38 ${tail-2} L38 ${tail+1} Q20 -1 -32 5Z`,
      shade(c,-2,-3,-2,6,'#eb9ca319','#c0375bdc','#dd6c7aa1','#f4b78524'));
    if(detail)for(let i=0;i<68;i++)for(let j=0;j<16;j++){
      const x=i*1.12-31+j%2*.56,y=j*1.11-8.9-x*.04;
      oval(c,x,y,.54,.48,-.4,rnd()<.55?'#f8edd211':'#43252618','#c7e6cd33',.05);
    }
    for(let i=0;i<(detail?230:100);i++){
      const x=-45+81*rnd(),y=-10+rnd()**1.7*17,w=.15+.54*rnd();
      oval(c,x,y,w,w*(.46+.43*rnd()),rnd()*2,'#16191aee','#e9dfbc74',.09);
    }
    line(c,.19,'#785747',-34,.78,-28,3,15,-.5,34,tail-.1);
    // Broken row of reflective scales at the lateral line.
    for(let i=0;i<49;i++){
      const x=-31+1.33*i;
      const y=.42-.024*x+(x>0?tail*x/34:0);
      line(c,.14,'#f8e9b88c',x,y,x+.79,y-.065);
    }
  }else for(let i=0;i<(detail?520:145);i++){
    const x=-51+rnd()*91,y=rnd()*15-9;
    oval(c,x,y,.08+rnd()**2*2,.12+.7*rnd(),rnd()-.45,i%4?'#0b0c1840':'#b1ac8452');
  }
  // Moving bands of refracted light. Keep the shadowed belly cool.
  for(let j=0;j<7;j++){
    const x=j*17-56+3*Math.sin(t*1.1+j);
    line(c,4,shade(c,0,-9,0,5,'#fffccd5b','#d9e8dc00'),x,-11,x+9,2);
  }
  c.restore();
  const cheek=trout?shade(c,-42,-6,-39,7,'#634e2a','#d97956','#b75055','#dbb48b'):
    shade(c,-36,-6,-36,8,'#465453','#41404a','#272632','#554449','#b1a8a8');
  c.save();c.clip(body);c.translate(.35*breath,0);
  shape(c,trout?'M-50 1 Q-42 -7 -35 -5 Q-26 0 -33 9 L-50 6 Z':
    'M-52 -4 L-29 -6 Q-22 -3 -28 9 L-52 10Z',cheek,'#1813139e',.36);
  line(c,.32,'#f3d3ae80',-35,-4,-32,3,-34,6);
  line(c,.18,'#150c19ad',-36,-4,-32,1,-35,5);
  for(let i=0;i<45;i++)oval(c,-49+rnd()*18,rnd()*14-7,rnd()*.43,rnd()*.4,0,'#30121c40');
  c.restore();
  if(trout){
    shape(c,'M-50 2 Q-46 -1 -44 -.5 L-39.6 1 Q-44 1.6 -50 2Z','#c18b5c','#78462f',.15);
    line(c,.51,'#411d1a',-50,2,-44,4,-40,1.44);
    line(c,.39,'#f2c19e',-49.7,2.7,-44,4.6,-40,1.88);
    oval(c,-41.5,-1.45,2.58,2.08,-.18,'#43242866','#f7c9827b',.21);
    eye(c,-41.5,-1.45,1.73);
  }else{
    // Broad ventral mouth, with the rim seated in the lower jaw and
    // paired short sensory barbels. Do not add scales to the smooth flank.
    shape(c,'M-50 3 Q-48 1 -44 3 Q-40 4 -39.3 6 Q-39.4 8.7 -45 9 Q-50 8.7 -50 3Z',
      shade(c,-47,2,-47,9,'#3e3335','#7a5d53','#3f3032'),'#382425',.23);
    oval(c,-45.3,7.12,4.29,1.64,.075,'#362426','#af8f75',.54);
    oval(c,-45.3,7.33,3.34,.89,.075,'#21191e','#76514a',.36);
    line(c,.26,'#c6a997',-49.3,6.32,-46.8,4.86,-41.6,6.71);
    line(c,.26,'#766355',-46,4,-49,1,-53,1.6+breath*.62);
    line(c,.37,'#3b3031',-46,5,-51,3,-54,5+breath*.7);
    line(c,.49,'#524244',-45,5,-42,5,-40,11+wave*.6);
    line(c,.11,'#decc91',-45,4.82,-42,4.9,-39.9,11+wave*.6);
    line(c,.28,'#544c50',-43,4.86,-38,3.3,-35.5,7.1+wave*.61);
    eye(c,-38,-4.25,1.1,'#989991');
  }
  fin(c,trout?-28:-29,3,.29+.15*wave,trout?13:18,trout?6:12,trout?'#81522e':'#443636');
}
