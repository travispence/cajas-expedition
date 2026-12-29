import {eye,line,oval,rng,shade,shape} from './lake-drawing.js';

// The two cladocerans are seen from the side. Transparent valves reveal a
// curved digestive tract, filtering limbs, brood chamber and beating heart.
export function waterFlea(c,t,small,stroke){
  const r=rng(88);
  const shell=small?'M-36 -4 Q-41 -33 -11 -35 C19 -43 37 -27 36 8 L46 13 L33 14 Q23 31 -6 27 Q-22 26 -22 12 Z':
    'M-35 -11 C-44 -28 -30 -43 -16 -32 C28 -30 28 -2 30 15 L45 39 L24 22 C3 33 -29 23 -23 -10Z';
  const outline=shape(c,shell,shade(c,-24,-32,15,31,
    '#ffedd5b8','#f7e6b893','#ddc2877b','#f3d2889f','#eee8b1cc'),'#6e4627',.59);
  c.save();c.clip(outline);
  line(c,5.1,'#997544',-25,-15,-3,-19,23,-13,9,14);
  line(c,2.65,'#574324',-25,-15,-3,-19,23,-13,9,14);
  line(c,.86,'#e4d589',-25,-16,-3,-20,23,-14,9,13);
  // The postabdomen bends back toward the shell opening. The food
  // groove and comb of setae move together during each filtering beat.
  const flex=1.3*Math.sin(14*t);
  c.save();c.translate(10,12);c.rotate(.11*flex);
  shape(c,'M-3 -1 Q1 -3 5 1 Q9 9 3 12 L-11 10 Q-3 9 -2 6Z','#ddac6b99','#704b2f',.44);
  line(c,.54,'#66421d',-8,10,-13,10,-15,6);
  for(let i=0;i<7;i++)line(c,.19,'#825427',-7+1.53*i,10.5,-8+1.63*i,12.37);
  c.restore();
  const pairs=small?6:5;
  for(let i=0;i<pairs;i++){
    const k=i/(pairs-1);
    oval(c,-16+23*k,3+10*k,7.1,2.95,.7+.3*Math.sin(t*33+3*k),'#efce8e86','#704626',.34);
    for(let j=0;j<8;j++){
      const reach=1.86*Math.sin(t*33+3*k);
      line(c,.19,'#654928',-13+23*k,4+10*k,-7+23*k+j*.54+reach,14+10*k-j*.28);
    }
  }
  for(let i=0;i<(small?4:3);i++){
    const x=6+7*i,y=-21+i*i*1.75;
    oval(c,x,y,4,4.7,-.74,'#ac6926ae','#684421',.39);
    oval(c,x-1.2,y-1.4,1.46,1,0,'#ffdaa2d8');
  }
  oval(c,-6,-21,4+Math.sin(20*t),2.78,-.37,'#af4829a3','#93361e',.28);
  for(let i=0;i<620;i++){
    const x=r()*86-43,y=r()*79-39;
    oval(c,x,y,.93,.59,.42,null,'#9b621b52',.16);
    oval(c,x-.63,y-.39,.35,.19,.42,'#f9f5c698');
  }
  c.lineWidth=1.89;c.strokeStyle='#fefce1cb';c.stroke(outline);
  line(c,.33,'#7c5323',-24,-7,-4,-1,13,-5,27,17);
  c.restore();
  c.save();
  if(small){
    shape(c,'M-36 -7 Q-46 29 -17 35 Q-38 23 -27 -5 Z','#d4b673b5','#66411c',.5);
    line(c,.38,'#fdf5c2',-34,-4,-43,21,-20,33);
    line(c,.24,'#593c23',-35,-6,-41,-9,-44,-14);
    eye(c,-29,-12,4.62,'#ad7e3c');
  }else{
    eye(c,-30,-24,4.48,'#aa6e26');
    oval(c,-32,-15,.93,.93,0,'#27180f');
    // Denticles along the spine and ventral margin, visible in macro.
    for(let j=0;j<15;j++){
      const u=j/15;
      line(c,.15,'#845127',30+u*15,15+u*24,31.8+u*15,15.8+u*24);
      line(c,.13,'#725429',24+u*21,22+u*17,24.72+u*21,23.43+u*17);
    }
  }
  for(let i=0;i<17;i++){
    const alpha=i*2.4,rad=Math.sqrt(r())*3;
    oval(c,-29.5+Math.cos(alpha)*rad,(small?-12:-24)+Math.sin(alpha)*rad,.64,.62,0,'#c7b39136');
  }
  c.translate(-18,small?-4:-14);
  // Two branches carry spreading setae at the tip of the swimming limb.
  c.rotate((small?.46:.12)+.48*stroke);
  for(let pair=0;pair<2;pair++){
    c.rotate(.17*pair);
    const ink=pair?'#8c5628':'#82512587';
    line(c,3.18,ink,0,0,3,10,0,21);
    line(c,1.4,'#f1d691',0,0,3,10,0,21);
    oval(c,0,21,1.88,1.34,.084,'#b77331','#694220',.29);
    for(const sign of [-1,1]){
      const x=sign*7;
      line(c,1.3,ink,0,21,x,28,x,33);
      for(let i=0;i<3;i++){
        const d=3*i-3;
        const tip=x+d*3+3*sign,high=42-1.22*Math.abs(d);
        line(c,.39,ink,x,33,x+d,35,tip,high);
        for(let j=1;j<6;j++){
          const u=j/6,y=33+4*u+(high-37)*u*u;
          const px=x+2*d*u+(d+3*sign)*u*u;
          line(c,.12,ink,px,y,px+sign*1.19,y+.17);
        }
      }
    }
  }
  c.restore();
}

// Dorsal view. Long segmented first antennae bend back during the kick.
// Paired swimming legs beat in sequence toward the narrower urosome.
export function copepod(c,t,kick){
  const r=rng(192);
  const carapace=shade(c,-13,0,13,0,'#6c301a','#e77c35','#ee9c55','#b33f16','#621f11');
  c.save();c.translate(0,-4);c.scale(.9,.93);
  for(const sign of [-1,1]){
    c.save();c.scale(sign,1);
    c.save();c.translate(4,-24);c.rotate(.67*kick+.06*Math.sin(5*t));
    let x=0,y=0;
    for(let i=0;i<24;i++){
      const u=i/24,dx=(2.22-.71*u),dy=(u-.51)*3.88;
      line(c,1.52-u,'#6c341a',x,y,x+dx,y+dy);
      line(c,1.1-u,'#e9b25e',x,y,x+dx*.85,y+dy*.85);
      line(c,.24,'#582d1a',x,y,x+2,y-1.8-4*r());
      if(i%2===1)line(c,.15,'#ebcf8d',x,y,x-.35,y-1.17);
      if(i<9)oval(c,x,y,.76-u,.83-u,0,'#7c3518','#eebd6a',.13);
      x+=dx;y+=dy;
    }
    c.restore();
    for(let i=0;i<5;i++){
      const y=-12+5*i,dx=3*Math.sin(t*18-i);
      line(c,1.91,'#79391a',6,y,16+dx,y+3,13+dx,y+10);
      for(let j=0;j<5;j++)line(c,.26,'#9f592c',13+dx,y+10,12+dx+j,y+13+3*r());
    }
    oval(c,1.68,35.27,1.25,3.1,-.18,'#b66129','#622f17',.34);
    for(let i=0;i<6;i++)line(c,.33,'#7a371d',1.82,37,1.9+i*.82,43,4+i,47+4*r()-i*.63);
    c.restore();
  }
  for(let j=0;j<5;j++){
    const y=14+j*4.66,w=4.07-j*.39;
    oval(c,0,y,w,4.5,0,shade(c,-w,0,w,0,'#8b351ae6','#e89745b0','#832017dc'),'#51200e',.38);
  }
  for(let i=3;i>=0;i--){
    c.save();c.translate(0,5.81*i-7);c.scale(1-i*.087,1);
    shape(c,'M-11 -5 L-13 8 Q0 3 13 8 L11 -5 Z',carapace,'#6d2314',.52);
    line(c,.65,'#ffdfa1',-12,7,-6,4,6,4,12,7);
    c.restore();
  }
  shape(c,'M-12 -6 Q-13 -33 0 -33 Q13 -33 12 -6 Q0 -12 -12 -6Z',carapace,'#482318',.63);
  line(c,3,'#6a211c95',0,-23,2,-7,0,27);
  line(c,1.07,'#ffeac09e',-4,-30,-12,-27,-9,-10);
  for(let i=0;i<108;i++)oval(c,-6+r()*12,-28+r()*39,r()*.66,.7,-.33,i%4?'#6014144f':'#ecce7f92');
  eye(c,0,-28,2.34,'#f39242');
  c.restore();
}
