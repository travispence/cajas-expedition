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
  paint('M-230 71 Q-40 20 184 55 L225 77 Q26 105-230 71','#1d3737');
  paint('M-224 69Q-54 18 182 54Q72 34 -224 69','#98b480');
  paint('M-105 32Q-94 -16 -30 -31Q-17 -88 53 -76Q77 -70 93 -46L129 -24Q141 -7 101 5L42 24 23 48-89 49Z','#566c40','#131f21');
  paint('M-23 -13Q24 0 127 -15Q119 9 73 16L38 35-13 27Z','#dcbb78');
  paint('M-24 -36 Q-23 -65 49 -73 Q-16 -73 -24 -36','#dec45f');
  paint('M-105 27Q-100 -12-53 -12Q-1 -7-20 32L-54 39 -103 47 -118 39 -37 20Z','#879449','#1e3425');
  paint('M36 -2Q53 14 5 42L77 49 M58 46L89 39 M44 45L59 57',null,'#9c9b52',9);
  paint('M23 -26Q99 -13 129 -27',null,'#152328',4);
  circle(61,-58,26,'#183127');circle(62,-58,20,'#e3b650');
  paint('M43 -58Q62 -72 80 -58Q65 -44 43 -58','#101e1c');
  circle(55,-65,4,'#ffffff');circle(112,-32,3,'#1c3523');
  for(let i=0;i<13;i++)circle(-80+8*i,7-22*Math.sin(i*.28),3+i%5,'#354e2d');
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
