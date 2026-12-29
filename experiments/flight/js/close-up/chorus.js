import { FROG_SPECIES } from '../frogs.js';

const species = [
  ['pristimantis','Rain frog',[0,5]],
  ['gastrotheca','Cuenca marsupial frog',[2,8]],
  ['hyloxalus','Cajas rocket frog',[1,5]],
];

export function listeningOrder(rng=Math.random) {
  const shuffle = () => {
    const values=[0,1,2];
    for(let i=2;i>0;i--){
      const j=Math.floor(rng()*(i+1));
      [values[i],values[j]]=[values[j],values[i]];
    }
    return values;
  };
  const first=shuffle(), second=shuffle();
  if(first[2]===second[0])second.push(second.shift());
  return first.concat(second);
}

// Each bar measures the RMS amplitude of one interval in the actual clip.
// Normalise each clip separately. This compares rhythms, not loudness.
export function envelope(samples, count=56) {
  const bars=Array.from({length:count},(_,i)=>{
    const a=Math.floor(i*samples.length/count), b=Math.floor((i+1)*samples.length/count);
    let sum=0;
    for(let j=a;j<b;j++)sum+=samples[j]**2;
    return Math.sqrt(sum/Math.max(1,b-a));
  });
  const peak=Math.max(...bars,1e-8);
  return bars.map(n=>Math.sqrt(n/peak));
}

function trace(c, values, w, h, progress=-1) {

  const dx=w/values.length;
  values.forEach((n,i)=>{
    c.fillStyle=i/values.length<progress?'#8ed6bc':'#f4d790';
    const length=Math.max(2,h*n);
    c.fillRect(dx*(i+.14),(h-length)/2,dx*.72,length);
  });
}

function pond(c,w,h) {
  const gradient=c.createLinearGradient(0,0,0,h);
  for(const [k,v] of [[0,'#0b1c2c'],[.37,'#426473'],[.56,'#e4a574'],[.57,'#51868c'],[1,'#102727']])gradient.addColorStop(k,v);
  c.fillStyle=gradient;
  c.fillRect(0,0,w,h);
  const circle=(x,y,r,ink)=>{
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=ink;c.fill();
  };
  const moonX=.745*w;
  for(let i=10;i>0;i--)circle(moonX,h*.21,Math.min(w,h)*(.069+i*.016),'#f9ebcb08');
  circle(moonX,h*.21,Math.min(w,h)*.075,'#fff2cc');
  for(let i=0;i<104;i++)circle(w*((i*1.618)%1),h*.37*((i*7.267)%1),.4+i%5*.23,'#fff0c788');
  for(let i=0;i<3;i++){
    c.beginPath();c.moveTo(0,h*.58);
    for(let x=0;x<=w+4;x+=4){
      const u=x/w;
      const y=.36+.065*i+.055*Math.sin(u*9+3*i)+.016*Math.sin(u*31+i)+.006*Math.sin(u*172);
      c.lineTo(x,y*h);
    }
    c.lineTo(w,.58*h);
    c.fillStyle=['#4b5763','#233d44','#152f36'][i];c.fill();
  }
  for(let i=0;i<320;i++){
    const x=(i*.618)%1, y=(i*1.419)%1;
    c.fillStyle=Math.abs(x-.74)<.067?'#ffdf9188':'#c7f2da30';
    c.fillRect(w*x,h*(.58+.36*y),w*(i%14)*.004,1.5);
  }
  c.fillStyle='#092023b8';c.fillRect(0,h*.645,w,h*.355);
  for(let i=0;i<40;i++){
    const x=w*((i%2?0:1)+Math.sin(i*77)*.11);
    const y=h*(.36+.33*(i%7)/7);
    c.strokeStyle='#091f22';c.lineWidth=Math.max(2,w*.003);
    c.beginPath();c.moveTo(x,h*.82);c.quadraticCurveTo(x,h*.55,x+w*.04,y);c.stroke();
    c.lineWidth=Math.max(5,w*.009);
    c.beginPath();c.moveTo(x+w*.04,y);c.lineTo(x+w*.046,y-.048*h);c.stroke();
  }
  const s=Math.min(w/780,h/520);
  c.save();c.translate(w*.40,h*.53);c.scale(s,s);
  function paint(d,fill,stroke,width=3){
    const p=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p);}
  }
  // A single imaginary caller. Its shape never gives away the species.
  // All marks are baked once when the sky is resized. Shadows borrow
  // green from the blade. The moon catches the brow, spine and forearm.
  function wash(top,bottom,...inks){
    const g=c.createLinearGradient(0,top,0,bottom);
    inks.forEach((ink,i)=>g.addColorStop(i/(inks.length-1),ink));
    return g;
  }
  c.lineJoin='round';c.lineCap='round';
  paint('M-236 79Q-69 13 133 50Q224 63 266 107Q157 68 52 78Q-148 82 -236 79',
    wash(34,86,'#91b67e','#4b8056','#173e3b'));
  paint('M-233 79Q-43 35 98 59Q -45 44 -233 79','#93b579');
  for(let i=-6;i<=6;i++){
    const x=i*25, y=52+.00048*x*x;
    paint(`M${x} ${y} q18 1 41 12`,null,'#bae7af58',.83);
  }
  paint('M-123 49Q-64 28 80 43Q106 49 59 57Q5 64-123 49','#0b2526cb');
  // Far hand and hind toes run under the belly.
  paint('M43 3Q54 25 39 36L89 45L88 51L24 45Q14 20 11 12Z','#3b533a','#16292b',2);
  paint('M-107 29C-98 1 -72 -17 -28 -38C-2 -53 6 -50 22 -65Q58 -99 87 -50Q112 -44 121 -33Q137 -25 125 -14Q112 2 81 13C54 38 -3 49 -73 45Z',
    wash(-73,48,'#c7b961','#819459','#486346','#253f3a'),'#162f2b');
  paint('M-68 30Q-8 -7 52 -8Q103 -11 129 -23Q117 0 85 13Q49 49-51 45Z',
    wash(-16,46,'#efe4a1','#d9b577','#876a42','#414333'));
  paint('M-99 22Q-69 -23 35 -58C17 -36 -72 -17 -99 22','#d2cc84');
  paint('M-32 -15Q11 -35 35 -56L78 -51L114 -36Q82 -39 46 -29Q8 -13-32 -15',
    wash(-57,-21,'#203931','#46613d','#304c35'));
  paint('M-42 -4Q14 -26 36 -16Q86 -13 130 -22Q55 -6 29 -13Q11 -20 -42 -4','#d4bb7d');
  paint('M28 -17Q78 -9 129 -22',null,'#23372b',2.1);
  for(let i=0;i<39;i++){
    const x=-67+((i*89)%93),y=-.55*x-21+18*Math.sin(i*9)**2;
    circle(x,y,1+(i%6)*.72,i%3?'#264739ab':'#bdb87291');
  }
  // Folded thigh over a returning shin and long, spread toes.
  paint('M-116 35Q-59 11-39 16Q-28 24-42 35Q-87 55-117 48Q-129 41-116 35',
    wash(15,50,'#9ba45e','#486342','#2e4935'),'#1a322c',2);
  paint('M-110 37Q-116 13 -88 -4Q-54 -22-28 6Q-17 16-34 24Q-82 24-110 37',
    wash(-10,36,'#cfbc71','#819350','#46603d'),'#243c31',2);
  paint('M-96 .1Q-95 10-72 18Q-79 3-77 -5 M-61 -10Q-62 9-42 15L-47 -3','#3b543ca8');
  for(let i=0;i<4;i++){
    const x=-67+i*13,y=43+10*Math.sin(i*1.21);
    paint(`M-113 44Q-81 41 ${x-11} ${y-4}L${x} ${y}`,null,'#8a9051',3.7);
    circle(x,y,2.65,'#b8ad67');
  }
  // Eye socket and crescent of reflected sky.
  paint('M13 -57Q55 -104 84 -54Q75 -24 41 -32Q33 -42 13 -57',wash(-81,-33,'#dec977','#8c985b','#293f35'));
  circle(58,-53,22,'#344630');
  circle(58,-53,19,'#112720');
  circle(59,-54,15.8,wash(-71,-38,'#894c25','#e3ad45','#b38739'));
  for(let i=0;i<41;i++){
    const a=i*2.4,r=10+(i%5);
    circle(59+r*Math.cos(a),-54+r*Math.sin(a),.85,'#75452da1');
  }
  paint('M44 -54Q58 -66 74 -54Q61 -42 44 -54','#0d1d1d');
  paint('M32 -60Q51 -94 80 -67Q52 -89 32 -60','#eee099');
  circle(67,-61,3,'#fcf5ce');circle(63,-63,1.1,'#fcf5ce');
  circle(110,-34,2.1,'#213931');
  paint('M87 -47Q116 -40 122 -30',null,'#f0d590',1.5);
  // Bent wrist bears the load. Different-length digits grip the blade.
  paint('M25 2Q34 13 11 29Q1 37 19 44Q35 48 56 50Q65 47 57 40L32 34Q63 9 48 -3',
    wash(0,49,'#c3b366','#80924d','#486243'),'#354b33',2.2);
  paint('M26 34Q51 17 50 2Q57 17 26 34 M21 34Q44 37 56 43Q38 41 21 34','#d4c477');
  for(const [x,y,k] of [[79,42,-5],[93,49,0],[85,56,5],[70,60,10]]){
    const finger=`M53 45Q63 ${45+k} ${x-8} ${y-1}L${x} ${y}`;
    paint(finger,null,'#192e28',4.35);
    paint(finger,null,'#a7a962',3.1);
    circle(x,y,2.9,'#c2b267');
  }
  paint('M43 41 Q49 37 62 44L61 50L49 49Z','#87934d');
  for(let i=0;i<63;i++){
    const x=(i*73)%178-83,y=x<30?18-.41*x:-.14*x+3;
    circle(x,y-8*Math.sin(i*5.23),.45+i%4*.36,i%3?'#23372347':'#e4b36772');
  }
  c.restore();
}

export async function create(ui) {
  const {canvas,button,actions,transport,record,feedback,signal}=ui;
  const base=new URL('../../data/audio/',import.meta.url);
  const manifest=await fetch(new URL('manifest.json',base),{signal}).then(r=>r.json());
  const context=typeof OfflineAudioContext==='function'?new OfflineAudioContext(1,1,22050):null;
  const calls=await Promise.all(species.map(async ([id,name,picks])=>Promise.all(picks.map(async n=>{
    const clip=manifest.frogs[id][n];
    const url=new URL(clip.file,base).href;
    const credit=manifest.credits.find(c=>c.id===clip.source);
    let bars;
    if(context) {
      try{
        const bytes=await fetch(url,{signal}).then(r=>r.arrayBuffer());
        const sound=await context.decodeAudioData(bytes);
        bars=envelope(sound.getChannelData(0));
      }catch{ /* Play by ear when the browser cannot decode an envelope. */ }
    }
    return {id,name,url,credit,bars};
  }))));
  if(signal.aborted)return {};
  const visual=calls.every(pair=>pair.every(c=>c.bars));
  const ctx=canvas.getContext('2d'), sky=document.createElement('canvas');
  const audio=new Audio();
  audio.volume=.68;
  let order=listeningOrder(), i=0, choice=null, correct=false, score=0, missed=false, finished=false;
  let playing=null, version=0, show=visual;
  const storage=ui.load();
  let best=Number.isInteger(storage?.best)?Math.min(6,Math.max(0,storage.best)):0;
  const reference=j=>calls[j][Math.floor(i/3)];
  const target=()=>reference(order[i]);
  function draw() {
    const w=canvas.width,h=canvas.height;
    ctx.drawImage(sky,0,0);
    const active=playing==='mystery' && audio.duration>0;
    if(show){
      ctx.save();ctx.translate(w*.1,h*.707);
      trace(ctx,target().bars,w*.8,h*.22,active?audio.currentTime/audio.duration:-1);
      ctx.restore();
    } else {
      ctx.font='500 '+Math.min(w/22,h/14)+'px Georgia';
      ctx.fillStyle='#fff5d9';ctx.textAlign='center';
      ctx.fillText(active?'Listening…':'Mystery call '+(i+1),w/2,h*.83);
    }
  }
  function resize(w,h){
    canvas.width=sky.width=w;canvas.height=sky.height=h;
    pond(sky.getContext('2d'),w,h);draw();
  }
  function stop(){
    version++;
    audio.pause();
    playing=null;
    listen.textContent='Play mystery';
    for(const ref of references)ref.preview.textContent='▷';
    draw();
  }
  async function play(which) {
    const toggle=playing===which;
    stop();
    if(toggle)return;
    const ticket=version;
    const clip=which==='mystery'?target():reference(which);
    audio.src=clip.url;
    playing=which;
    if(which==='mystery')listen.textContent='Stop call';
    else references[which].preview.textContent='Ⅱ';
    try {await audio.play();}
    catch {
      if(ticket!==version || signal.aborted)return;
      stop();
      feedback.textContent=visual?'Audio unavailable. Compare the call shapes.':'Audio unavailable. Check the sound settings and try again.';
      if(!show && visual)toggleVisual();
    }
  }
  audio.onended=stop;
  const listen=button('Play mystery',()=>play('mystery'),transport);
  const waves=button('Call shapes',toggleVisual,transport);
  waves.hidden=!visual;
  const references=species.map(([id,name],j)=>{
    const row=document.createElement('div');
    row.className='frog-choice';
    const preview=button('▷',()=>play(j),row);
    preview.setAttribute('aria-label','Listen to '+name);
    const pick=button(name,()=>answer(j),row);
    const drawing=document.createElement('canvas');
    drawing.width=340;drawing.height=48;
    drawing.setAttribute('aria-hidden','true');
    pick.append(drawing);
    actions.append(row);
    return {pick,preview,drawing};
  });
  const advance=button('Next call',next,actions,true);
  function toggleVisual(){show=!show;renderWaves();}
  function renderWaves(){
    waves.setAttribute('aria-pressed',String(show));
    for(const [j,{drawing}] of references.entries()){
      drawing.hidden=!show;
      if(show){
        const c=drawing.getContext('2d');
        c.clearRect(0,0,drawing.width,drawing.height);
        trace(c,reference(j).bars,drawing.width,drawing.height);
      }
    }
    ui.hint.textContent=show?'Match the gold pattern to a name. Play the mystery call or compare the three samples by ear.':
      'Play the mystery call, then listen to the three samples. Choose the matching name.';
    draw();
  }
  function answer(j) {
    if(correct || finished)return;
    stop();
    const ref=references[j];
    if(j!==order[i]){
      missed=true;
      ref.pick.disabled=true;
      const left=references.filter(r=>!r.pick.disabled);
      feedback.textContent=left.length===1?'One call left. Try listening to it.':'Different call. Compare the other two.';
      left[0].pick.focus({preventScroll:true});
      return;
    }
    choice=j;correct=true;
    if(!missed)score++;
    const frog=target();
    ui.task.textContent=frog.name;
    ref.pick.dataset.match='true';
    ui.hint.textContent=FROG_SPECIES[frog.id].latin;
    feedback.textContent=(missed?'Matched on retry':'First try')+' · '+score+' / 6';
    waves.disabled=true;
    for(const {pick} of references){
      pick.disabled=true;
      pick.parentElement.hidden=pick!==ref.pick;
    }
    const link=document.createElement('a');
    link.href=frog.credit.page;link.target='_blank';link.rel='noopener noreferrer';
    link.textContent='Recording by '+frog.credit.author+' · '+frog.credit.license+' ↗';
    record.replaceChildren(link);
    advance.hidden=false;
    advance.textContent=i===5?'See results':'Next call';
    advance.focus({preventScroll:true});
    advance.scrollIntoView({block:'nearest'});
  }
  function next(){
    stop();
    if(i===5 && !finished){
      finished=true;
      best=Math.max(best,score);
      const saved=ui.save({best});
      if(score===6)ui.award({kind:'frogs',score});
      ui.scene.textContent='Six calls matched';
      ui.task.textContent=score+' / 6 on the first try';
      ui.hint.textContent='Two recordings for each frog. Play again with the call shapes off to test your ear.';
      feedback.textContent='Best round · '+best+' / 6'+(saved?'':' · This visit only');
      for(const {pick} of references)pick.parentElement.hidden=true;
      advance.textContent='Another round';
      listen.hidden=listen.disabled=waves.hidden=true;
      record.replaceChildren();
      advance.scrollIntoView({block:'nearest'});
      return;
    }
    if(finished){
      order=listeningOrder();i=0;score=0;finished=false;
    }else i++;
    question();
    listen.focus({preventScroll:true});
  }
  function question(){
    choice=null;correct=false;missed=false;
    listen.hidden=listen.disabled=waves.disabled=false;
    waves.hidden=!visual;
    actions.closest('.close-play').scrollTop=0;
    actions.closest('.close-body').scrollTop=0;
    ui.progress.textContent='Call '+(i+1)+' / 6';
    ui.scene.textContent='Listen at the shore';
    ui.task.textContent='Which frog called?';
    feedback.textContent='First tries · '+score+' / 6';
    record.replaceChildren();
    for(const {pick} of references){
      pick.parentElement.hidden=false;
      pick.disabled=false;
      delete pick.dataset.match;
    }
    advance.hidden=true;
    canvas.setAttribute('aria-label','Illustrated frog by a mountain lake. Call '+(i+1)+' of 6.');
    renderWaves();
  }
  question();
  return {
    resize, pause:stop,
    dispose(){stop();audio.onended=null;audio.removeAttribute('src');audio.load();},
    tick(){if(playing==='mystery' && !ui.reduced)draw();},
    keys:{Space:()=>listen.click(),Digit1:()=>references[0].pick.click(),Digit2:()=>references[1].pick.click(),Digit3:()=>references[2].pick.click()},
    state:()=>({i,choice,playing,show,score,best,finished,correct}),
  };
}
