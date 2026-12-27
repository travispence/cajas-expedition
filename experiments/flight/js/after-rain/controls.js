import {discharge,stormMinute,stormSecond,weatherMinute} from './crossing.js';

// Passing storms drive the stream during ordinary exploration. A manual
// experiment is local to the bank and never changes saved weather settings.
export function crossingControls(ford,pilot,visit,restoreSky) {
  const $=id=>document.getElementById('ford-'+id);
  const panel=document.getElementById('ford');
  const curve=discharge.map((q,m)=>(m?'L':'M')+(2*m)+' '+(47-12*q)).join(' ');
  $('line').setAttribute('d',curve);
  $('fill').setAttribute('d',curve+'V48H0Z');
  let view='bank',manual=false,replay=false,playing=false,seconds=0,clock=0,quiz=null;
  const nearby=()=>pilot.mode!=='orbit' && !pilot.cruising && Math.abs(pilot.y-ford.y0)<35 &&
    ford.distance(pilot.x,pilot.z)<25;
  function expand(open=true) {
    $('fold').setAttribute('aria-expanded',String(open));
    $('study').hidden=!open;
  }
  function read() {
    const {minute:m,q,state,leaf}=ford;
    const phase=m<2?'Before':m<13?'Rain':m<17?'Rising':m<18?'Peak':'Falling';
    $('rate').textContent=phase+' · '+Math.floor(m)+' min · '+q.toFixed(q<1?3:2)+' m³/s';
    const cm=Math.round(state.branch*100);
    $('detail').textContent=state.exposed+'/5 dry · Side channel '+(cm?cm+' cm':'dry');
    $('dot').setAttribute('cx',2*m);
    $('dot').setAttribute('cy',47-12*q);
    $('minute').value=Math.round(m);
    $('minute').setAttribute('aria-valuetext',Math.round(m)+' minutes, '+phase+', '+q.toFixed(2)+' cubic metres per second');
    $('low').setAttribute('aria-pressed',String(m===0));
    $('peak').setAttribute('aria-pressed',String(m===17));
    $('storm').textContent=playing?'Pause':replay && m<75?'Resume':'Play storm';
    $('leaf').textContent=leaf?'New leaf':'Float a leaf';
    for(const b of panel.querySelectorAll('[data-ford]'))b.setAttribute('aria-pressed',String(b.dataset.ford===view));
    let note='';
    if(leaf) {
      const side=leaf.side ? ' · '+leaf.side+' of rock' : '';
      note=leaf.ford!==null?'Reached the stones in '+leaf.ford.toFixed(1)+' s'+side :
        leaf.status==='stranded'?'Leaf caught in the shallows' :
        leaf.status==='held'?'Leaf held in an eddy' :
        'Gold leaf'+side+(q>.106?' · Dots show low water':'');
    } else if(view==='steps') {
      note=state.exposed===5?'Walk forward along the five stones.':'The steps are under water. Try Low.';
    } else if(replay && m>=13 && m<17)note='Rain has stopped. The stream is still rising.';
    else if(replay && m>=17 && m<21)note='The stream peaked four minutes after the rain.';
    if($('note').textContent!==note)$('note').textContent=note;
    $('note').hidden=!!quiz || !note;
  }
  function hold(m,preview=false) {
    playing=false;
    manual=true;
    if(replay && !preview)restoreSky();
    replay=preview;
    seconds=stormSecond(m);
    ford.clearLeaf();
    ford.setMinute(m);
    read();
  }
  function resumeSky() {
    if(!manual)return;
    if(quiz)endQuiz();
    if(replay)restoreSky();
    manual=replay=playing=false;
    ford.clearLeaf();
  }
  // Two visits in the same light and from the same camera. The player can
  // move between bank, stones and air without revealing a gauge or a time.
  function compare(label) {
    quiz.current=label;
    quiz.seen.add(label);
    hold(label===quiz.later?30:0);
    $('a').setAttribute('aria-pressed',String(label==='A'));
    $('b').setAttribute('aria-pressed',String(label==='B'));
    $('pick').disabled=quiz.seen.size<2;
    $('pick').textContent=quiz.done?'Again':'Choose '+label;
  }
  function beginQuiz() {
    const previous=quiz?.previous??{minute:ford.minute,replay,playing,manual};
    quiz={later:Math.random()<.5?'A':'B',seen:new Set(),previous};
    $('readings').hidden=$('actions').hidden=true;
    $('quiz').hidden=false;
    $('prompt').textContent='Which visit came after the storm? Compare the stepping stones and the side channel.';
    compare('A');
  }
  function endQuiz() {
    const {previous}=quiz;
    quiz=null;
    $('readings').hidden=$('actions').hidden=false;
    $('quiz').hidden=true;
    hold(previous.minute,previous.replay);
    manual=previous.manual;
    playing=previous.playing;
  }
  $('test').onclick=beginQuiz;
  $('a').onclick=()=>compare('A');
  $('b').onclick=()=>compare('B');
  $('pick').onclick=()=>{
    if(quiz.done)return beginQuiz();
    quiz.done=true;
    const right=quiz.current===quiz.later;
    compare(quiz.later);
    const cm=Math.round(ford.state.branch*100);
    $('prompt').textContent=(right?'Correct. ':'')+'Visit '+quiz.later+' came after the storm. Only one stone is dry. The side channel still holds '+cm+' cm of water.';
  };
  $('back').onclick=endQuiz;
  $('fold').onclick=()=>expand($('study').hidden);
  $('low').onclick=()=>hold(0);
  $('peak').onclick=()=>hold(17);
  $('minute').oninput=()=>hold(+$('minute').value,true);
  $('storm').onclick=()=>{
    if(!replay || ford.minute>=75)hold(0,true);
    playing=!playing;
    ford.clearLeaf();
    read();
  };
  $('leaf').onclick=()=>{
    // Hold runoff while the tracer follows the velocity field in real seconds.
    playing=false;
    manual=true;
    ford.float();
    read();
  };
  for(const b of panel.querySelectorAll('[data-ford]'))b.onclick=()=>{
    view=b.dataset.ford;
    visit(view);
    read();
  };
  for(const id of ['time-select','weather-front','weather-clock','weather-pause'])
    document.getElementById(id).addEventListener('input',resumeSky);

  return {
    expand,resumeSky,
    start(key) {
      view=['above','steps'].includes(key)?key:'bank';
      hold(view==='steps'?0:30);
      if(key==='test')beginQuiz();
    },
    show(allowed,free=true) {
      const here=free && nearby();
      $('tool').hidden=!here;
      panel.hidden=!allowed || !here;
      if(!panel.hidden)read();
    },
    advance(dt) {
      if(!manual)return;
      if(!nearby()){resumeSky();return;}
      ford.tick(dt);
      if(!replay)return;
      clock+=dt;
      if(playing) {
        seconds=Math.min(135,seconds+dt*3.6);
        ford.setMinute(seconds>=135?75:stormMinute(seconds));
        if(seconds>=135)playing=false;
      }
      return {seconds,hour:15.25+ford.minute/60,clock};
    },
    follow(frame) {
      if(manual || ford.distance(pilot.x,pilot.z)>100)return;
      const minute=weatherMinute(frame);
      ford.setMinute(Math.round(minute*20)/20);
    },
  };
}
