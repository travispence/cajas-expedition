import {allowedTool,gear,sites,finds,tripFor} from './guide.js';
import {caches} from './traces.js';
import {readAnglerLog,anglerLogSaved,troutLevels,sizeGrade,turnsLabel} from './angler.js';
import {fish} from '../fishing/round.js';
import {names} from './hands.js';

const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{
  const el=document.createElement(tag);
  if(text)el.textContent=text;
  if(cls)el.className=cls;
  return el;
};
function button(title,action,parent,pressed){
  const b=node('button',title);
  b.type='button';b.onclick=action;
  if(pressed!==undefined)b.setAttribute('aria-pressed',String(pressed));
  parent.append(b);
  return b;
}
function entry(list,title,sub,drawing,action,selected){
  const b=button('',action,list,selected);
  b.className='pack-entry';
  if(drawing){
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    path.setAttribute('d',drawing);svg.append(path);b.append(svg);
  }
  const label=node('span',title);
  label.append(node('small',sub));b.append(label);
  return b;
}
export function createPack({camp,hands,place,canUse,choose,visit,stow,settings,log,clear,focus,software}){
  const dialog=$('backpack'),content=$('pack-content');
  const pages=[...dialog.querySelectorAll('nav button')];
  let page='gear';
  function leave(action){
    dialog.close();focus();
    action?.();
  }
  function note(title,line){
    const el=node('p',null,'pack-note');
    el.append(node('strong',title),line);
    content.append(el);
  }
  function tools(){
    const row=node('div',null,'pack-row');
    const segment=node('div',null,'pack-segment');
    row.append(node('strong','Play style'),segment);
    for(const [mode,label] of [['sandbox','Sandbox'],['naturalist','Naturalist']]){
      button(label,()=>{
        settings.mode=mode;
        if(mode==='naturalist' && !allowedTool(settings.tool,mode,software))choose(software?'search':'track',false);
        render();
        content.querySelector('.pack-segment [aria-pressed=true]').focus({preventScroll:true});
      },segment,settings.mode===mode);
    }
    content.append(row);
    if(camp.near()){
      const times=node('div',null,'pack-row group');
      for(const [hour,label] of [[6.25,'Dawn'],[17.7,'Dusk'],[22,'Night']]){
        button(label,()=>leave(()=>camp.rest(hour)),times);
      }
      if(!camp.seated)button('Build bench',()=>leave(camp.build),times);
      content.append(node('h3','Rest at camp'),times);
    }
    if(hands.held){
      const row=node('div',null,'pack-row');
      row.append(node('strong',names[hands.held]));
      button('Put down',()=>leave(()=>hands.action(true)),row);
      content.append(row);
    }
    const list=node('div',null,'pack-list');
    for(const [id,[label,detail,icon]] of Object.entries(gear)){
      if(!allowedTool(id,settings.mode,software))continue;
      const b=entry(list,label,id==='lamp' && camp.lamp?'On · Select and press Enter to turn off':detail,icon,
        ()=>leave(()=>choose(id,true)),settings.tool===id);
      b.dataset.tool=id;
    }
    content.append(list);
  }
  function trips(){
    content.append(node('p','Jump to a practice spot. Take your gear and leave your tent where you pitched it.','pack-intro'));
    const list=node('div',null,'pack-list');
    for(const id of Object.keys(sites)){
      const trip=tripFor(id,settings.mode,software,camp.pad);
      if(!trip)continue;
      const {title,hint,tool}=trip;
      const b=entry(list,title,hint,gear[tool][2],()=>leave(()=>visit(id)));
      b.dataset.site=id;
    }
    content.append(list);
  }
  function records(){
    const collection=caches.filter(c=>log.has(c.id));
    const items=Object.entries(finds).filter(([k])=>log.has(k)).map(([,name])=>name);
    content.append(node('h3','Field boxes · '+collection.length+' / '+caches.length));
    for(const c of collection)note(c.name,c.note);
    if(!collection.length)note('First clue','Start at Chart hunt. Walk inland past the first boulder.');
    content.append(node('h3','Discoveries · '+items.length+' / '+Object.keys(finds).length),
      node('p',items.join(' · ')||'Try picking up a striped pebble on the low shore.','pack-note'));
    const catches=readAnglerLog();
    content.append(node('h3','Fishing log'));
    if(!catches.length)note('No catches yet','Choose Trout rises in Trips. Five-cast challenge records live in the field guide.');
    else for(const r of catches){
      const grade=r.kind==='catfish'?'Native':troutLevels[sizeGrade(r.length)];
      note(fish[r.kind].name+' · '+r.length+' cm',
        [grade,r.place,r.lure,Number.isFinite(r.range)?r.range.toFixed(1)+' m cast':'',r.light,r.rain?'rain':'',
          r.precise?'on target':'',turnsLabel(r.turns)].filter(Boolean).join(' · '));
    }
  }
  function render(){
    $('pack-place').textContent=place();
    for(const el of pages)el.setAttribute('aria-pressed',String(page===el.dataset.page));
    content.replaceChildren();
    if(page==='gear')tools();
    else if(page==='trips')trips();
    else records();
    content.scrollTop=0;
    $('pack-stow').hidden=!settings.tool;
    $('pack-status').textContent=page==='finds'?(log.saved && anglerLogSaved()?'Saved in this browser · Last 30 catches':'Some finds are only available this session.'):
      software?'Canvas view · Use WebGL for the headlamp and deer.':
      settings.mode==='naturalist'?'Naturalist · Cutting, digging and fishing are off.':
      'These sandbox activities are fictional.';
  }
  for(const el of pages)el.onclick=()=>{page=el.dataset.page;render();};
  $('pack-stow').onclick=()=>leave(stow);
  dialog.querySelector('[data-close]').onclick=()=>leave();
  dialog.oncancel=e=>{e.preventDefault();leave();};
  dialog.addEventListener('keydown',e=>{
    if(e.code==='KeyU' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey){
      e.preventDefault();leave();
    }
  });
  function open(which='gear'){
    if(dialog.open||!canUse())return;
    clear();page=which;render();dialog.showModal();
    (page==='gear'?content.querySelector('.pack-entry[aria-pressed=true]')??content.querySelector('.pack-entry'):
      pages.find(p=>p.dataset.page===page)).focus({preventScroll:true});
    const focused=document.activeElement;
    if(content.contains(focused))focused.scrollIntoView({block:'nearest'});
  }
  return {open};
}
