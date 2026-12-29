import {brewery} from './geography.js';

// A field sketch over the measured plan. No historical photograph or
// invented floor plan is presented as evidence of how the rooms were used.
const study='https://revistas.udelar.edu.uy/OJS/index.php/msiacot/es/article/download/1317/1190/3773#page=4';
const guide='https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=23';
const pages=[
  ['The dairy','Above the pasture',
    'Workers here milked cattle and sent food to the Carrión household in Cuenca. The stables had water troughs. The family home stood higher up the slope.',
    'Look at the terrace behind the long wall. How much higher would a load have to travel to reach the house?',
    'A long range of stables below a taller house on a mountain slope.'],
  ['The brewery','A difficult delivery',
    'Edgar Goerke briefly made beer and spirits at the hacienda. Getting supplies up the valley proved so difficult that production stopped.',
    'In the 2017 study, look for an old glass bottle in figure 4. It is one of the few clues to how the building was used.',
    'A dark glass bottle and a wooden vessel, interpreted from the survey of the estate.'],
  ['The regrowth','A foothold for ferns',
    'In 1996 the owners sold 1,300 hectares to ETAPA. The architectural survey later found moss and ferns on the balconies. Shrubs have been reclaiming the old pasture too.',
    'Head west to the meadow and watch the flowers. Come back at dusk to see who visits as the light fades.',
    'Fern fronds arch from a ledge beneath the open window of a weathered brick wall.'],
];

function plate(canvas,index){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const ink='#443d2e',paper='#f4ebd1';
  let seed=1996;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  c.save();c.fillStyle=paper;c.fillRect(0,0,w,h);
  const scale=Math.min(w/840,h/565);
  c.translate(w/2-420*scale,h/2-283*scale);c.scale(scale,scale);
  c.lineJoin=c.lineCap='round';
  function path(d,fill,line=ink,thick=1.8){
    const p=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(line){c.strokeStyle=line;c.lineWidth=thick;c.stroke(p);}
  }
  function rect(x,y,l,b,t){c.fillStyle=t;c.fillRect(x,y,l,b);}
  function oval(x,y,a,b,t,s=0){
    c.beginPath();c.ellipse(x,y,a,b,s,0,2*Math.PI);c.fillStyle=t;c.fill();
  }
  function label(t,x,y,size,align='left',style='italic'){
    c.textAlign=align;c.font=style+' '+size+'px Georgia,serif';c.fillStyle=ink;c.fillText(t,x,y);
  }
  // A common valley skyline, muted behind the closer detail studies.
  c.save();
  c.clip(new Path2D('M35 42 Q400 19 805 38 L798 355 Q533 374 35 357 Z'));
  rect(32,20,780,340,'#d6dfce');
  for(let i=0;i<90;i++)oval(20+rnd()*800,40+rnd()*85,100*rnd(),rnd()*19,'#fcf5dc44');
  for(let i=0;i<3;i++){
    const edge=[];
    for(let x=0;x<860;x+=7){
      const y=88+i*55+58*Math.sin(.008*x-.82*i)+14*Math.sin(.026*x)+rnd()*10;
      edge.push([x,y]);
    }
    path('M0 405 L'+edge.join(' L')+' L860 405Z',['#a7b7ab','#839d8f','#627e69'][i],'#546256',1.1);
    for(const [x,y] of edge){
      path('M'+x+' '+y+'l'+(rnd()*40-45)+' '+(16+rnd()*90),null,'#32463530',1.1);
      if(i===2)for(let j=0;j<14;j++)oval(x+rnd()*12,y+rnd()*34,rnd()*12,5+rnd()*8,rnd()<.5?'#344e37aa':'#9baf6855');
    }
  }
  path('M0 295 Q240 244 460 255 Q705 282 860 213 L860 385H0Z','#b3b270','#77744a');
  path('M-10 390 Q295 266 670 300 Q328 284 -10 327Z','#d6c491','#998a59',1);
  for(let i=0;i<450;i++)rect(rnd()*820,284+rnd()*86,rnd()*28,1,rnd()<.5?'#6b632963':'#eddf9b8c');
  if(index===0){
    function range(x,y,l,n,levels){
      const top=y-52*levels;
      rect(x,top,l,y-top,'#d9b886');
      for(let i=0;i<300;i++)rect(x+rnd()*(l-13),top+rnd()*(y-top),12,4,rnd()<.5?'#995b324a':'#fff6cf33');
      path('M'+x+' '+top+'h'+l+'v'+(y-top)+'h-'+l+'Z',null);
      path('M'+(x+l)+' '+top+'l42 -22v'+(y-top)+'l-42 22Z','#966844');
      for(let j=0;j<levels;j++)for(let i=0;i<n;i++){
        const left=x+12+i*l/n,high=y-38-52*j;
        const door=i===1 && j===0;
        rect(left-2,high-3,26,door?41:30,'#ad7a4e');
        rect(left,high,21,door?38:25,'#4d4330');
        rect(left-4,high-4,30,3,ink);
        if(!door){rect(left+9,high,2,26,'#a98a59');rect(left,high+10,20,2,'#a98a59');}
      }
      path('M'+(x-9)+' '+top+'l38 -32h'+(l+4)+'l-20 32Z','#ae623b');
      path('M'+(x+l+13)+' '+top+'l20 -32l18 13Z','#673b28');
      for(let i=0;i<l;i+=6)path('M'+(x+i)+' '+top+'l'+(36-15*i/l)+' -32',null,'#693b2a',1.25);
      rect(x,top,l,7,'#51342177');
    }
    range(455,252,178,4,2);range(123,297,357,8,1);
    for(let i=0;i<11;i++){
      const x=45+i*70,y=333+Math.cos(i*.55)*11;
      path('M'+x+' '+y+'l-3 -27m-2 8l71 '+(-6*Math.sin(i*.55)),null,'#65502d',3);
    }
  }else if(index===1){
    rect(20,20,800,329,'#f6edcf69');
    oval(444,325,247,22,'#5c463077');
    path('M358 149 Q327 238 359 316 Q474 347 596 316 Q629 236 594 149Z','#b67a42');
    for(let i=0;i<21;i++){
      const x=360+i*11.5;
      path('M'+x+' 149 q'+((i-10)*4.4)+' 93 0 166',null,'#754c30',1.8);
    }
    for(const y of [176,278])path('M346 '+y+' q120 30 261 0v15q-130 34 -261 0Z','#666555');
    oval(476,148,122,23,ink);oval(476,148,115,20,'#d6ac71');oval(476,149,107,16,'#5a4130');
    path('M275 57H313L316 124C318 143 358 134 361 173L366 311Q365 332 296 332Q232 330 230 315L233 173Q235 147 263 140Q273 136 273 120Z','#293f30');
    path('M280 65L279 133Q278 147 255 157L250 307L264 317L269 166L288 142L290 65Z','#798354',null);
    path('M276 51h39v15h-39Z','#685630');
    path('M240 188Q301 200 353 188V272Q298 289 240 271Z','#e4d1a0');
    path('M251 230L295 202L342 230L295 261Z','#ac683c');
    path('M263 230L295 210L331 230L295 252Z','#e9d4a5');
  }else{
    for(let j=0;j<18;j++)for(let i=0;i<10;i++){
      const x=360+52*i-j%2*26-rnd()*5,y=31+j*21;
      if(x>423 && x<660 && y<238)continue;
      rect(x,y,50,19,['#aa603f','#bf8056','#b2734d','#be8358','#a15b42'][Math.floor(rnd()*5)]);
      path('M'+x+' '+y+'h50v19h-50Z',null,'#75452e',.7);
    }
    path('M372 227H709L686 253H347Z','#947453');
    path('M347 253H686V273H347Z','#70492e');
    for(let i=0;i<60;i++)oval(382+rnd()*260,239+rnd()*16,4+rnd()*18,rnd()*12,'#68722cbb');
    function frond(x,y,turn,l){
      c.save();c.translate(x,y);c.rotate(turn);
      path('M0 0Q'+(-l*.2)+' '+(-l*.55)+' 0 '+(-l),null,'#3e5228',3);
      for(let i=2;i<=18;i++){
        const t=i/19,b=-l*t,a=-.4*l*t*(1-t);
        const len=l*.23*Math.sin(Math.PI*t)**.8;
        for(const side of [-1,1]){
          const end=side*len;
          path('M'+a+' '+b+'q'+(end*.59)+' 0 '+end+' '+(-len*.64)+'Q'+(a+end*.56)+' '+(b-len*.51)+' '+a+' '+b,
            rnd()<.45?'#647c32':'#4a692b','#344824',1);
        }
      }
      c.restore();
    }
    for(const [r,l] of [[-1.53,220],[-.91,220],[.6,180],[.17,155],[-2.2,169],[1.3,128]])frond(407,236,r,l);
  }
  c.restore();
  for(let i=0;i<10500;i++)rect(840*rnd(),565*rnd(),1.15,.8,'#54412024');
  label(['La hacienda','La cervecería','Los helechos'][index],425,402,32,'center');
  path('M45 424H795',null,'#836b4c77',1);
  // Same north-up plan for every page. The study records two principal
  // buildings. It does not locate equipment within these four outlines.
  for(const {outline} of brewery){
    const map=outline.map(([x,z])=>[84+(x-11088)*2.9,443+(z-4880)*2.9]);
    path('M'+map.join(' L')+'Z','#b97a50',ink,1.8);
  }
  label('N ↑',49,470,21,'left','normal');
  label('Hacienda de Llaviucu',440,476,29);
  label('Mapped remains · © OpenStreetMap',440,514,19,'left','normal');
  c.restore();
}

export function create(ui){
  let index=0;
  const buttons=pages.map(([name],i)=>ui.button(name,()=>show(i),ui.actions));
  function show(n){
    index=(n+pages.length)%pages.length;
    const [,title,text,note,caption]=pages[index];
    ui.scene.textContent='Llaviucu  /  South bank';
    ui.task.textContent=title;ui.hint.textContent=text;ui.feedback.textContent=note;
    ui.canvas.setAttribute('aria-label',caption+' A plan of the four mapped building footprints lies below.');
    ui.progress.textContent=(index+1)+' / '+pages.length;
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    plate(ui.canvas,index);
  }
  ui.record.append('Illustrated reconstruction. The original walls and rooms are uncertain. ');
  for(const [label,url] of [['2017 study ↗',study],['ETAPA guide ↗',guide],['© OpenStreetMap contributors ↗','https://www.openstreetmap.org/copyright']]){
    const a=document.createElement('a');
    a.textContent=label;a.href=url;a.target='_blank';a.rel='noopener noreferrer';
    ui.record.append(a);
  }
  show(0);
  return {
    resize(w,h){ui.canvas.width=w;ui.canvas.height=h;plate(ui.canvas,index);},
    keys:{KeyD:()=>show(index+1),KeyA:()=>show(index-1)},
    state:()=>({page:index+1}),
  };
}
