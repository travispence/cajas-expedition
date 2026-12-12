import * as THREE from '../vendor/three.module.js';
import { clamp } from './motion.js';
import { navigatePanel } from './panel-navigation.js';

import { courses, raceKey, medal, recordFrame, validGhost, ghostAt } from './race-courses.js';

const LIMIT = 43;
export const gates = courses[0].gates;

export function newRun() {
  return { distance:0, lane:0, lateral:0, speed:34, index:0, hits:0, perfect:0, streak:0, longest:0, score:0, time:0 };
}

// Integrate the lateral response analytically. Split at the gate plane so
// a slow frame cannot skip a gate or score the wrong side of its rim.
export function advanceRun(run, input, seconds, course=courses[0]) {
  const {gates,radius}=course;
  const velocity = clamp(input.turn || 0,-1,1)*31;
  const speed = input.boost ? 51 : 34;
  let result = null;
  while (seconds > 0 && run.index < gates.length) {
    const gate = gates[run.index];
    const remaining = (gate.distance-run.distance)/speed;
    const dt = Math.min(seconds,remaining);
    const lag = (run.lateral-velocity)*(1-Math.exp(-6*dt));
    run.lane = clamp(run.lane+velocity*dt+lag/6,-LIMIT,LIMIT);
    run.lateral = Math.abs(run.lane)===LIMIT ? 0 : run.lateral-lag;
    run.distance += dt*speed;
    run.speed = speed;
    run.time += dt;
    seconds -= dt;
    if (dt < remaining) break;
    run.distance = gate.distance;
    const error = Math.abs(run.lane-gate.lane);
    const hit = error <= radius, perfect = error <= 4;
    run.streak = hit ? run.streak+1 : 0;
    run.longest = Math.max(run.streak,run.longest);
    run.hits += Number(hit);
    run.perfect += Number(perfect);
    const points = hit ? 100 + (perfect ? 75 : 0) + 20*Math.min(5,run.streak-1) : 0;
    run.score += points;
    run.index++;
    if (run.index===gates.length) {
      // A speed bonus is earned only for the fraction of gates cleared.
      run.bonus = Math.round(Math.max(0,gate.distance/34-run.time)*24*run.hits/gates.length);
      run.score += run.bonus;
    }
    result = { hit, perfect, points };
  }
  return result;
}

function makeGate() {
  const ring=new THREE.Group();
  const paint=color=>new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,toneMapped:false,fog:false});
  const rim=paint('#443628'), gold=paint('#ffc355'), light=paint('#fff9cb');
  function band(inner,outer,mat,start=0,arc=Math.PI*2,z=0) {
    const mesh=new THREE.Mesh(new THREE.RingGeometry(inner,outer,80,1,start,arc),mat);
    mesh.position.z=z;
    ring.add(mesh);
  }
  band(11.72,12.72,rim);
  band(11.86,12.59,gold,0,Math.PI*2,.04);
  band(11.87,12.10,light,0,Math.PI*2,.08);
  // Four tapered vanes on each side, like the splayed tips of the wing.
  const vertices=[];
  for(const side of [-1,1]) for(let i=0;i<4;i++){
    const y=1.7-i*1.2, x=side*12.45;
    vertices.push(x,y,.10, x+side*(6.1-i*.91),y+2.3,.10, x,y+1,.10);
  }
  const vanes=new THREE.BufferGeometry();
  vanes.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  ring.add(new THREE.Mesh(vanes,gold));
  const gem=new THREE.Mesh(new THREE.OctahedronGeometry(1.05),light);
  gem.scale.set(1,1.65,1);
  ring.add(gem);
  ring.userData={ gold,light,gem };
  return ring;
}

export function createSlalom({scene,camera,condor,hiker,clearInputs,exit,chime,reduced,finished}) {
  const $=id=>document.getElementById(id);
  const panel=$('slalom-panel'), overlay=$('slalom');
  const course=new THREE.Group();
  course.name='Condor slalom';
  scene.add(course);
  course.visible=false;
  const hoops=Array.from({length:4},makeGate);
  course.add(...hoops);
  // Keep the replay light enough for Canvas. A folded pair of swept wings
  // and a fan tail mark the other flight without hiding a gate's diamond.
  const silhouette=new THREE.BufferGeometry();
  const points=[];
  for(const side of [-1,1]){
    const a=[0,.08,-.42], b=[side*.98,.18,-.22], c=[side*1.82,.46,.22];
    const d=[side*.87,-.06,.29], e=[0,-.23,.34];
    points.push(...a,...b,...d,...b,...c,...d,...a,...d,...e,...a,...e,side*.32,-.35,.88);
  }
  silhouette.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  const ghost=new THREE.Mesh(silhouette,new THREE.MeshBasicMaterial({
    color:0x83fff4,side:THREE.DoubleSide,transparent:true,opacity:.88,depthWrite:false,toneMapped:false,
  }));
  // A dark edge keeps the translucent wings legible against bright water.
  const edge=new THREE.Mesh(silhouette,new THREE.MeshBasicMaterial({
    color:0x003e4a,side:THREE.DoubleSide,transparent:true,opacity:.76,depthWrite:false,toneMapped:false,
  }));
  edge.scale.set(1.09,1.55,1.08);
  edge.position.y=-.055;
  ghost.renderOrder=1;
  ghost.add(edge);
  course.add(ghost);
  const spot=new THREE.Vector3();
  const place=(x,y,z)=>spot.set(x,y,z).applyMatrix4(course.matrixWorld);
  let run, state='off', feedbackUntil=0, boostView=0, trace=[];
  let selected=0, route=courses[0];
  const records=courses.map(track=>{
    const key=raceKey(track);
    let score=0, ghost=null;
    try {
      // Preserve scores from the original single-course player.
      const old=Number(localStorage.getItem(key));
      if(Number.isInteger(old) && old>0 && old<=3400)score=old;
      const saved=JSON.parse(localStorage.getItem(key+'-ghost'));
      if(validGhost(saved,track) && saved.score===score)ghost=saved;
    } catch {}
    return {score,ghost};
  });
  const buttons=courses.map((track,i)=>{
    const button=document.createElement('button');
    button.type='button';
    button.onclick=()=>{selected=i;reset();menu('ready');};
    $('slalom-courses').append(button);
    return button;
  });
  function showRecords(){
    buttons.forEach((button,i)=>{
      button.disabled=i>0 && !medal(records[i-1].score);
      button.setAttribute('aria-pressed',String(i===selected));
      const award=medal(records[i].score);
      button.textContent=courses[i].name;
      const detail=document.createElement('small');
      detail.textContent=button.disabled?'Locked':award || ['Easy','Sport','Expert'][i];
      button.append(detail);
    });
    $('slalom-place').textContent=route.name;
    $('slalom-best').textContent=records[selected].score ? 'Best · '+records[selected].score :
      route.gates.length+' gates · '+(route.length/1000).toFixed(2)+' km';
    $('slalom-replay').hidden=!records[selected].ghost;
    $('slalom-target').textContent=buttons[selected+1]?.disabled
      ? '900 pts unlocks '+courses[selected+1].name+' · Silver 1850 · Gold 2750'
      : 'Bronze 900 · Silver 1850 · Gold 2750';
  }
  function menu(next) {
    clearInputs();
    state=next;
    overlay.dataset.state=next;
    panel.hidden=next==='flying';
    $('slalom-courses').hidden=next==='paused';
    $('slalom-restart').hidden=next!=='paused';
    $('slalom-title').textContent={ready:'Condor slalom',paused:'Flight paused'}[next]||'';
    $('slalom-go').textContent={ready:'Take flight',paused:'Resume',finished:'Fly again'}[next]||'';
    if(next==='finished'){
      finished?.(route.id);
      const best=records[selected];
      const record=run.score>best.score;
      const unlocked=buttons[selected+1]?.disabled && medal(run.score);
      if(record || (run.score===best.score && run.time<(best.ghost?.time??Infinity))){
        best.score=run.score;
        best.ghost={trace,time:run.time,score:run.score};
        try {
          const key=raceKey(route);
          localStorage.setItem(key,String(run.score));
          localStorage.setItem(key+'-ghost',JSON.stringify(best.ghost));
        } catch {}
      }
      const award=medal(run.score);
      $('slalom-title').textContent=(award ? award+' · ' : '')+run.score+' pts';
      $('slalom-detail').textContent=run.hits+' of 12 gates · '+run.perfect+' perfect · '+run.longest+' in a row';
      $('slalom-hint').textContent=run.time.toFixed(2)+' s · +'+run.bonus+' speed bonus';
      showRecords();
      if(unlocked)$('slalom-target').textContent=courses[selected+1].name+' unlocked. Choose it above to fly the new course.';
      if(record)$('slalom-best').textContent='New personal best';
    } else if(next!=='flying'){
      showRecords();
      $('slalom-detail').textContent='Steer through the gold rings. Aim for the diamonds and chain hits for extra points.';
      $('slalom-hint').textContent=document.body.classList.contains('android-tv') ?
        'Remote · Hold left or right to steer, up to boost and OK to pause.' : matchMedia('(pointer: coarse)').matches ? 'Hold the arrows to steer. Boost for a faster finish.' :
        'A / D or left stick to steer · Shift or right trigger to boost';
    }
    (panel.hidden ? $('slalom-pause') : $('slalom-go')).focus({preventScroll:true});
  }
  function reset(){
    route=courses[selected];
    course.rotation.y=-route.heading;
    course.position.set(route.x,0,route.z);
    course.updateMatrixWorld();
    for(const hoop of hoops)hoop.scale.setScalar(route.radius/12);
    trace=[];
    run=newRun();
    boostView=0;
    feedbackUntil=0;
    $('slalom-feedback').textContent='';
    $('slalom-marks').replaceChildren(...route.gates.map(()=>document.createElement('i')));
  }
  function start(){
    reset();
    course.visible=true;
    overlay.hidden=false;
    document.body.classList.add('slalom-active');
    menu('ready');
  }
  function leave(){
    state='off';
    clearInputs();
    course.visible=false;
    overlay.hidden=true;
    document.body.classList.remove('slalom-active');
    exit();
  }
  function go(){
    if(state==='finished')reset();
    menu('flying');
  }
  function pause(){ if(state==='flying')menu('paused'); }
  $('slalom-go').onclick=go;
  $('slalom-exit').onclick=leave;
  $('slalom-pause').onclick=pause;
  $('slalom-restart').onclick=()=>{ reset(); go(); };
  function control(pressed){
    if(pressed.back || pressed.journal) state==='flying' ? pause() : leave();
    else if(state==='flying'){ if(pressed.pause)pause(); }
    else navigatePanel(panel,pressed,pressed.flap || pressed.pause);
  }
  function key(event,keys){
    const code=event.code;
    if(event.metaKey || event.ctrlKey || event.altKey || code==='Tab')return;
    if(event.target===$('slalom-ghost') && code==='Space')return;
    if(event.target instanceof HTMLButtonElement &&
      (code==='Enter' || (code==='Space' && panel.contains(event.target))))return;
    event.preventDefault();
    if(event.repeat)return;
    if(code==='Escape')state==='flying' ? pause() : leave();
    else if(code==='Space')state==='flying' ? pause() : go();
    else if(code==='KeyR'){reset();go();}
    else keys.add(code);
  }

  function label(id,value){
    const element=$(id);
    if(element.textContent!==value)element.textContent=value;
  }
  function frame(dt,input){
    const {gates,altitude,heading}=route;
    if(state==='flying'){
      boostView+=(Number(Boolean(input.boost))-boostView)*(1-Math.exp(-6*dt));
      const before={distance:run.distance,time:run.time,lane:run.lane};
      const result=advanceRun(run,input,dt,route);
      recordFrame(trace,before,run,run.index===gates.length);
      if(result){
        const {hit,perfect,points}=result;
        $('slalom-marks').children[run.index-1].className=perfect?'perfect':hit?'hit':'miss';
        $('slalom-feedback').textContent=hit ? (perfect?'Perfect':'Through')+'  +'+points+(run.streak>1?' · '+run.streak+' in a row':'') : 'Missed';
        feedbackUntil=run.time+1.15;
        if(hit)chime(run.streak,perfect);
        if(run.index===gates.length)menu('finished');
      }
      if(run.time>feedbackUntil)label('slalom-feedback','');
    }
    const {distance,lane,lateral,index,time}=run;
    const y=altitude(distance), bank=lateral/31;
    const replay=records[selected].ghost;
    const raceGhost=replay && $('slalom-ghost').checked && state==='flying';
    const gap=$('slalom-gap');
    gap.hidden=!raceGhost;
    ghost.visible=false;
    if(raceGhost){
      const rival=ghostAt(replay,time);
      const lead=distance-rival.distance;
      gap.textContent=Math.abs(lead)<1?'Level with ghost':
        (lead>0?'You lead by ':'Ghost leads by ')+Math.round(Math.abs(lead))+' m';
      ghost.visible=lead<1 && Math.hypot(lead,lane-rival.lane)>2.5 && time<replay.time;
      const height=altitude(rival.distance);
      ghost.position.set(rival.lane,height+.18,-rival.distance);
      ghost.scale.setScalar(clamp(-lead/35,1,2));
      ghost.rotation.set(Math.atan((altitude(rival.distance+12)-height)/12)-.14,-rival.bank*.26,-rival.bank*.57,'YXZ');
    }
    const bird=condor.group;
    bird.visible=true;
    hiker.group.visible=false;
    bird.position.copy(place(lane,y,-distance));
    const pitch=Math.atan((altitude(distance+12)-y)/12);
    bird.rotation.set(pitch*.65,-heading-bank*.26,-bank*.57,'YXZ');
    condor.update(state==='flying'?dt:0,time,{cruising:true,phase:'glide',bank:-bank*.57,
      boost:run.speed>34 && state==='flying',speed:run.speed,reducedMotion:reduced});
    const portrait=clamp(1-camera.aspect,0,.6);
    const behind=4.85+portrait*5;
    // Rotate the chase offset with the course so the bird stays below
    // the aiming point even when the route dives over a ridge.
    const slope=Math.atan((altitude(Math.min(route.length,distance+80))-y)/80);
    const up=1.96+portrait, c=Math.cos(slope), s=Math.sin(slope);
    camera.position.copy(place(lane,y+up*c-behind*s,-distance+behind*c+up*s));
    camera.rotation.set(-.165+slope,-heading,0,'YXZ');
    camera.fov=60+portrait*13+(reduced?0:boostView*5);
    camera.updateProjectionMatrix();
    for(const [i,hoop] of hoops.entries()){
      const gate=gates[index+i];
      hoop.visible=Boolean(gate);
      if(!gate)continue;
      hoop.position.set(gate.lane,altitude(gate.distance),-gate.distance);
      const {gold,light,gem}=hoop.userData;
      gold.color.set(i?'#83c8c9':'#ffc355');
      light.color.set(i?'#e0ffff':'#fff9cb');
      gem.visible=!i && gate.distance-distance>14;
      if(!reduced)gem.rotation.y=time*2.6;
    }
    const gate=gates[index];
    label('slalom-count',run.hits+' / '+gates.length);
    $('slalom-clock').classList.toggle('boosting',run.speed>34);
    label('slalom-score',run.score+' pts');
    label('slalom-clock',time.toFixed(1)+' s');
    if(gate){
      const error=gate.lane-lane;
      label('slalom-aim',Math.abs(error)<=4?'◆':(error>0?'Right  →':'←  Left'));
      label('slalom-distance',Math.ceil(gate.distance-distance)+' m');
    }
  }
  return {start,frame,control,key,pause,get flying(){return state==='flying';},get speed(){return state==='flying'?run.speed:0;},get active(){return state!=='off';},
    diagnostics:()=>({state,course:route.id,best:records[selected].score,ghost:!!records[selected].ghost,...run})};
}
