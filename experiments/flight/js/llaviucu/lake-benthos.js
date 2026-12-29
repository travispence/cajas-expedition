import {eye,line,oval,rng,shade,shape,tau} from './lake-drawing.js';

function leg(c,x,y,x2,y2,x3,y3,w){
  for(const [u,v] of [[x,y],[x2,y2]])oval(c,u,v,w*.53,w*.53,0,'#70472f');
  for(const [a,b,d,e,r] of [[x,y,x2,y2,w],[x2,y2,x3,y3,.6*w]]){
    line(c,r,'#341e13',a,b,d,e);
    line(c,r*.63,'#bd9351',a,b,d,e);
    line(c,r*.18,'#e7d897',a,b-.11,d,e-.05);
    for(let i=1;i<=4;i++){
      const u=a+(d-a)*i/5,v=b+(e-b)*i/5;
      line(c,.14,'#39251d',u,v,u+.85,v-.73*r);
    }
  }
  line(c,.27,'#352216',x3,y3,x3-.18,y3+.8,x3-1,y3+.83);
  for(let i=1;i<=5;i++)line(c,.065,'#594123',x3-.15*i,y3+.66,x3-.2*i,y3+.43);
}

// The larva backs into its sand case. Only the head and thorax project,
// with the three pairs of legs emerging through the same opening.
export function caseBuilder(c,t,motion,detail){
  const r=rng(96081),lift=motion==='Withdrawing'?1:0;
  const pull=Math.max(lift,Math.min(1,Math.max(0,-.08+2*Math.cos(t))));
  const graze=Math.sin(t*4.8);
  c.save();c.translate(-29+pull*24,20-3*pull+graze*1.2);
  for(let i=0;i<3;i++)leg(c,i*6,2,i*6-6,4,i*6-9,13,2.4);
  for(let i=2;i>=0;i--){
    const x=7*i;
    oval(c,x,0,6,6.3,0,shade(c,x,-6,x,6,'#ddb055','#6d391d','#2c1c13'),'#341908',.44);
    leg(c,x,3,x-5,1,x-10+graze,14-graze*1.2,3.1);
  }
  c.translate(-9,2+2*graze);c.rotate(-.57-.2*graze);
  oval(c,0,0,8.8,6.7,.1,shade(c,0,-6,0,6,'#dd9442','#8f4a1d','#582d1b','#241913'),'#22160e',.72);
  line(c,1.4,'#201914',-5,2,-9,4,-10,1+graze);
  for(let i=0;i<8;i++)line(c,.23,'#3c1d0a',-5+i,-4,-10+i*2,-10-r()*3);
  eye(c,-4,-1,1.03,'#704121');
  for(let j=0;j<48;j++)oval(c,-5+r()*8,-4+r()*8,.08+r()*.36,.21,.25,r()>.3?'#36200d75':'#e3af647b');
  c.restore();
  oval(c,10,1,26,25,0,shade(c,6,-36,9,34,'#ba975f','#694528','#37261c'),'#3d2817',.67);
  // Wind the silk tube out to the larva. Grains on the outer lip catch light.
  const n=detail?1380:280;
  for(let i=0;i<n;i++){
    const u=Math.sqrt(i/n),a=u*tau*2.4+.64,rad=2+u*29;
    const off=(r()-.5)*(5+u*11),x=10+Math.cos(a)*(rad+off),y=1+Math.sin(a)*(rad+off);
    const bright=off>0;
    const grain=(.81+r())*(detail?1.42:2.9)*(.59+.52*u);
    const colors=bright?['#e4c699','#b7956c','#645339','#977759']:['#3b2a20','#836749','#614325','#aa7f51'];
    const ink=colors[Math.floor(r()*4)],angle=r()*Math.PI;
    if(i%3===1){
      // Angular mineral chips among the rounded grains of the spiral.
      c.save();c.translate(x,y);c.rotate(angle);c.scale(grain,grain);
      shape(c,'M-1 -.2 L-.59 -.71 L.64 -.56 L.91 .22 L.1 .86 L-.7 .47Z',ink,'#372719',.11);
      c.restore();
    }else oval(c,x,y,grain,.7*grain,angle,ink,'#372719',.19);
    if(y>0)oval(c,x,y,grain,.7*grain,angle,'rgba(30,11,2,'+y*.012+')');
    if(detail)oval(c,x-.22*grain,y-.39*grain,.43*grain,grain*.16,angle,'#fff2c988');
  }

}

export function nymph(c,t,motion){
  const crawling=motion==='Crawling',beat=crawling?t*9:0;
  // Caudal filaments trail in the flow. Body points upstream.
  for(let n=-1;n<2;n++){
    const tip=2+n*7+1.1*Math.sin(t*3+n);
    line(c,.29,'#4d3620',13,1,32,1+n*2,50,tip);
    for(let k=0;k<21;k++){
      const u=k/21,x=13+37*u,y=1+n*4*u+u*u*(tip-1-n*4);
      line(c,.21,'#c9b17e',x,y,x+1,y+u*.17*n);
      line(c,.09,'#946839',x,y,x+.71,y+(n||1)*(.38+.19*Math.sin(k)));
    }
  }
  for(let i=0;i<3;i++){
    const x=-25+6*i,j=i*6;
    leg(c,x,-1,x+j-9,-8,x+j-11,8,.98);
  }
  for(let i=9;i>=0;i--){
    const x=-14+i*3.04,h=4.46-i*.27;
    oval(c,x,1,2.9,h,0,shade(c,x,1-h,x,1+h,'#44301c','#a8742f','#ebcf84','#936335'),'#372914',.33);
    line(c,.83,'#6a371de0',x+.72,1-h*.88,x+2.1,1,x+.75,1+h*.83);
    if(i>=7)continue;
    const a=.7*Math.sin(t*13+i*.72);
    c.save();c.translate(x,-.16);c.rotate(-.68+a*.24);
    c.scale(1,1+.19*a);
    shape(c,'M-.2 .3C.77 -2.36 3.89 -3.95 6.5 -2 Q7 .74 1.1 .41Z',
      shade(c,1,-2,5,1,'#f7f8e0c4','#eeedbd9f','#fff8cce1'),'#875322',.17);
    line(c,.13,'#946137',0,0,1,-1.7,6,-.89);
    for(let k=1;k<6;k++){
      line(c,.072,'#996f3e',k,-1,k+.75,-2.33+k*.06);
      line(c,.065,'#996f3e',k,-1,k+.59,.24-.04*k*k);
    }
    c.restore();
  }
  oval(c,-21,-1,11,6.78,0,shade(c,-24,-8,-24,6,'#4f321a','#c68e3b','#80401c','#cba961'),'#322516',.5);
  shape(c,'M-23 -5 Q-14 -9 -9 -1 Q-18 4 -23 -5Z','#795228','#482918',.29);
  for(let j=0;j<5;j++)line(c,.18,'#d7a753',-22,-5,-15,-6+.96*j,-10,-1);
  for(let i=0;i<3;i++){
    const x=-26+5*i,step=Math.sin(beat+i*2.09),rise=Math.max(0,Math.cos(beat+i*2.09));
    leg(c,x,2,x-6+7*i+step,-1,x-10+12*i+3*step,9-rise*1.95,1.84);
  }
  oval(c,-32,.5,5.61,4.08,.1,shade(c,-32,-4,-32,5,'#e2ac50','#66401c','#955328'),'#352415',.36);
  eye(c,-32,-2,1.85,'#a0652b');
  for(let i=0;i<2;i++)line(c,.2,'#3f2f1d',-36,0,-41,-2,-48,-2-6*i+Math.sin(t*2));
  line(c,.52,'#322318',-37,2,-37,4,-34,4);
}

export function pondweed(c,t,detail=true){
  const r=rng(341),wave=Math.sin(t*1.18)*1.95;
  // Spiral phyllotaxy and narrow submerged leaves. Spoon-shaped leaves
  // sit almost edge-on at the surface, above the long ribbons.
  const anchor=y=>wave*(53-y)/100+Math.sin(y*.12+t*.6)*1.55;
  const stem=shade(c,0,-46,0,52,'#bfba48','#7c902c','#354f1f','#232a11');
  for(let y=53;y>-47;y-=1)line(c,.74,stem,anchor(y),y,anchor(y-1),y-1);
  for(let n=0;n<18;n++){
    const y=48-5.1*n,x=anchor(y),yaw=2.39996*n,side=Math.cos(yaw);
    const len=(.65+.3*r())*(Math.min(47,y+54));
    const tipX=side*len*.94+wave,tipY=-len*(.52+.12*Math.sin(yaw));
    const width=1.1+r()*.85,curve=3+7*r();
    const leaf=shade(c,x,y,x+tipX,y+tipY,'#325224','#617923','#97aa31','#b4b748');
    c.save();c.translate(x,y);c.globalAlpha*=.63+.33*r();
    c.beginPath();c.moveTo(0,0);
    c.bezierCurveTo(side*16,-curve,tipX*.61,tipY-5,tipX,tipY);
    c.bezierCurveTo(tipX*.64,tipY-4+width,side*16,-curve+width,0,0);
    c.fillStyle=leaf;c.fill();
    if(detail)line(c,.095,'#f6ff9cb8',0,0,side*16,-curve+width*.44,tipX*.61,tipY-4.4+width*.5,tipX,tipY);
    c.restore();
  }
  for(let i=0;i<7;i++){
    const x=anchor(-46),dx=(i%2?1:-1)*(3+i*1.6),y=-46+.14*i;
    line(c,.29,'#93a63d',x,-45,x+dx,y);
    oval(c,x+dx,y,4.9,.69,.025*dx/5,shade(c,x,y-1,x,y+1,'#e6e161','#657633'),'#495626',.09);
  }
}
