import {simulations, lessons, descriptions} from './menu-lessons.js';
import {landscape} from './menu-art.js';
import {navigatePanel, focusPanelControl} from './panel-navigation.js';
import {showControlGuide} from './control-guide.js';

const $ = id=>document.getElementById(id);
const pages = {home:'Cajas',simulations:'Simulations',journal:'Field journal',settings:'Settings',
  controls:'Controls',learn:'How to play','field-walks':'Field walks'};
const directions = {ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',
  KeyW:'up',KeyS:'down',KeyA:'left',KeyD:'right'};

function choose(container,selected) {
  for(const button of container.querySelectorAll('button'))
    button.setAttribute('aria-pressed',String(button===selected));
  const picker=container.previousElementSibling?.querySelector('select');
  if(picker)picker.selectedIndex=Array.from(container.children).indexOf(selected);
}

// Phone layouts keep every chapter discoverable in one native list, with
// previous/next for one-handed use. Both views use the same button actions.
function compactPicker(list,topic) {
  const row=document.createElement('div'),pick=document.createElement('select');
  row.className='chapter-picker';
  pick.setAttribute('aria-label',topic);
  const options=Array.from(list.children);
  options.forEach((b,i)=>pick.add(new Option((i+1)+' / '+options.length+'   ·   '+b.textContent)));
  pick.addEventListener('change',()=>options[pick.selectedIndex].click());
  const step=delta=>{
    const b=document.createElement('button');
    b.type='button';
    b.textContent=delta<0?'‹':'›';
    b.setAttribute('aria-label',(delta<0?'Previous ':'Next ')+topic);
    b.addEventListener('click',()=>options[(pick.selectedIndex+delta+options.length)%options.length].click());
    return b;
  };
  row.append(step(-1),pick,step(1));
  list.before(row);
}
function focus(control) {
  if(!control || !control.getClientRects().length)return;
  control.focus({preventScroll:true});
  control.scrollIntoView({block:'nearest',inline:'nearest'});
}

// The journal remains the owner of its save, restart confirmation and game
// actions. These pages move its existing buttons, so there is only one
// entrance to each activity, regardless of the input used.
export function createGameMenu({mode,device,software,hasLab,openPanel,clear,active,practice}) {
  const book=$('journey-book'), body=$('game-body'), home=$('home-panel');
  const trail=[];
  let current='home',opening=false,view,sim=0,lesson=0,group='movement';
  const selected = {simulations:'sim-choices',learn:'learn-choices',settings:'settings-nav'};
  const nav = () => selected[current] ? $(selected[current]) : null;
  const section = () => $(current+'-panel');
  const getDevice=()=>device()||'keyboard';

  function describe(button) {
    if(!button || !descriptions[button.id])return;
    for(const item of home.querySelectorAll('button'))item.classList.toggle('pointed',button===item);
    $('game-description').textContent=descriptions[button.id];
  }
  function renderLesson(index) {
    lesson=index;
    const entry=lessons[index];
    choose($('learn-choices'),$('learn-choices').children[index]);
    $('learn-title').textContent=entry.title;
    $('learn-description').textContent=entry.text;
    $('learn-scene').innerHTML=landscape(entry.art);
    const column={keyboard:1,touch:2,controller:3}[getDevice()];
    $('learn-steps').replaceChildren(...entry.steps.map(row=>{
      const pair=document.createElement('div');
      const action=document.createElement('dt'),key=document.createElement('dd');
      action.textContent=row[0];key.textContent=row[column];
      pair.append(action,key);
      return pair;
    }));
    $('lesson-try').textContent=entry.action;
    $('lesson-next').textContent=index===lessons.length-1?'First lesson ↺':'Next lesson →';
    $('learn-panel').querySelector('.game-feature').scrollTop=0;
  }
  function renderSimulation(index) {
    sim=index;
    const entry=simulations[index];
    choose($('sim-choices'),$('sim-choices').children[index]);
    $('sim-scene').innerHTML=landscape(entry.art);
    $('sim-title').textContent=entry.title;
    $('sim-description').textContent=entry.text;
    for(const row of $('simulations-panel').querySelectorAll('.sim-actions'))row.hidden=row.id!=='sim-'+entry.id;
    if(software && entry.id==='river')
      $('sim-description').textContent='Open these river banks in the Canvas landscape. Interactive storm crossings need WebGL.';
    if(software && entry.id==='fauna')
      $('sim-description').textContent='Photograph Andean teals on the lake. The wildlife lab and land animals need WebGL.';
    $('simulations-panel').querySelector('.game-feature').scrollTop=0;
  }
  function buildList(list,items,display) {
    items.forEach((item,index)=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=item.name;
      button.dataset.option=item.id;
      button.addEventListener('click',()=>display(index));
      list.append(button);
    });
  }
  buildList($('sim-choices'),simulations,renderSimulation);
  buildList($('learn-choices'),lessons,renderLesson);
  compactPicker($('sim-choices'),'simulation group');
  compactPicker($('learn-choices'),'lesson');
  compactPicker($('settings-nav'),'settings category');
  $('game-lab').hidden=!hasLab;
  $('game-birds').hidden=software;
  $('lesson-next').addEventListener('click',()=>{
    renderLesson((lesson+1)%lessons.length);
    focus($('learn-choices').children[lesson]);
  });
  $('lesson-try').addEventListener('click',()=>{
    const target=lessons[lesson].target;
    if(target.startsWith('?'))location.assign(target);
    else $(target).click();
  });

  function renderSettings(next) {
    group=next;
    choose($('settings-nav'),$('settings-nav').querySelector('[data-group="'+group+'"]'));
    for(const pane of $('settings-panel').querySelectorAll('.settings-group')){
      pane.hidden=pane.id!=='options-'+group;
      pane.scrollTop=0;
    }
  }
  for(const button of $('settings-nav').children)
    button.addEventListener('click',()=>renderSettings(button.dataset.group));
  function bindings(next=view,method=getDevice()) {
    view=next;
    choose(book.querySelector('.view-bindings'),book.querySelector('[data-view="'+view+'"]'));
    showControlGuide(view,method);
  }
  for(const button of book.querySelectorAll('[data-view]'))
    button.addEventListener('click',()=>bindings(button.dataset.view));

  function draw(page,previous) {
    current=page;
    book.dataset.page=page;
    book.dataset.opening=String(opening);
    const root=page==='home';
    const play=root||page==='journal';
    $('game-heading').textContent=root&&!opening?'Paused':pages[page];
    $('game-subtitle').textContent=opening?'Expedition':'Cajas Expedition';
    $('game-back').hidden=root;
    $('game-back').querySelector('span').textContent=trail.length || opening ? 'Back' : 'Menu';
    $('game-back').setAttribute('aria-label',trail.length || opening ? 'Back' : 'Game menu');
    $('game-cancel-key').textContent=root ? (opening?'Explore':'Resume') : 'Back';
    $('game-exit').hidden=opening;
    $('game-resume').hidden=opening;
    $('game-bindings').hidden=page==='controls';
    $('game-bindings').textContent=page==='learn'?'All controls':'Controls';
    if(play){
      $(root?'play-slot':'journal-slot').append($('play-choices'));
      const running=active();
      $('book-free').hidden=root&&!opening&&!running&&!practice();
      $('book-start').hidden=root && (!$('book-continue').hidden || running);
      $('book-continue').classList.toggle('redundant',root && running);
    }
    for(const panel of body.querySelectorAll(':scope > .menu-page'))panel.hidden=panel!==section();
    if(page==='simulations')renderSimulation(sim);
    if(page==='learn')renderLesson(lesson);
    if(page==='settings')renderSettings(group);
    if(page==='field-walks')$('field-walk-directory').scrollTop=0;
    if(page==='controls')bindings(previous ? view : mode());
    body.scrollTop=section().scrollTop=0;
    const initial=previous||nav()?.querySelector('[aria-pressed="true"]')||
      (root?$(opening?'book-free':'game-resume'):null);
    if(root)describe(initial);
    if(!book.open)book.showModal();
    const preferred=initial?.getClientRects().length ? initial : Array.from(
      section().querySelectorAll('.chapter-picker select,button:not(.chapter-picker button),input:checked,input:not([type=radio],[type=search]),select,a[href]')).find(el=>el.getClientRects().length);
    focus(preferred);
    // On a small screen keep the chapter title and artwork in view, even
    // when the focused action is farther down the page.
    body.scrollTop=section().scrollTop=0;
  }
  function go(page,from=document.activeElement) {
    if(page===current)return;
    trail.push({page:current,from});
    draw(page);
  }
  function back() {
    const parent=trail.pop();
    if(parent)draw(parent.page,parent.from);
    else if(current!=='home' && opening)draw('home');
    else if(opening)$('book-free').click();
    else book.close();
  }
  $('game-back').addEventListener('click',()=>{
    if(!trail.length && !opening)draw('home');
    else back();
  });
  for(const id of ['game-resume','game-exit'])$(id).addEventListener('click',()=>book.close());
  book.addEventListener('cancel',event=>{event.preventDefault();back();});
  book.addEventListener('close',()=>{if(!book.open)clear();});
  book.addEventListener('click',event=>{
    const link=event.target.closest('[data-game-page]');
    if(link)go(link.dataset.gamePage,link);
  });
  home.addEventListener('focusin',event=>describe(event.target.closest('button')));
  home.addEventListener('pointermove',event=>{
    const button=event.target.closest('button');
    if(button && !button.classList.contains('pointed'))describe(button);
  });
  home.addEventListener('pointerleave',()=>describe(document.activeElement));
  $('book-walks').addEventListener('click',()=>go('field-walks'));
  $('game-weather').addEventListener('click',()=>{group='weather';go('settings');});
  for(const [id,panel] of [['game-lab','lab-panel'],['game-birds','birds-panel'],['game-night','sky-panel'],['settings-sky','sky-panel']])
    $(id).addEventListener('click',()=>{book.close();openPanel(panel);});

  function control(pressed) {
    const target=document.activeElement;
    if(pressed.back && target.closest('.settings-group,.sim-actions,.lesson-actions') && nav()?.getClientRects().length){
      focus(nav().querySelector('[aria-pressed=true]'));
      return;
    }
    if(pressed.back || pressed.journal){back();return;}
    if(pressed.pause){
      if(opening)navigatePanel(book,{},true);
      else if(current==='journal' && !trail.length)draw('home');
      else book.close();
      return;
    }
    if(!pressed.up && !pressed.down && !pressed.left && !pressed.right && !pressed.flap)return;
    const list=nav()?.getClientRects().length?nav():null;
    const category=list?.contains(target);
    const horizontal=list && getComputedStyle(list).flexDirection==='row';
    const previous=horizontal?pressed.left:pressed.up, next=horizontal?pressed.right:pressed.down;
    if(category && (previous||next)){
      const peers=Array.from(list.children);
      const item=peers[(peers.indexOf(target)+(next?1:-1)+peers.length)%peers.length];
      item.click();focus(item);return;
    }
    if(category && (pressed.flap || (horizontal?pressed.down:pressed.right))){
      const first=section().querySelector('.settings-group:not([hidden]), .sim-actions:not([hidden]), .lesson-actions');
      if(first)focusPanelControl(first);
      return;
    }
    const row=target.closest('.sim-actions,.lesson-actions');
    const firstInRow = row && Array.from(row.children).find(b=>b.getClientRects().length)===target;
    if(list && !category && (horizontal?pressed.up:pressed.left) && (!row || firstInRow) &&
      !target.matches('select,input[type="range"]')){
      focus(list.querySelector('[aria-pressed=true]'));return;
    }
    if(current==='controls' && pressed.down && target.closest('.view-bindings,.source-details') &&
      section().scrollTop+section().clientHeight < section().scrollHeight-2){
      section().scrollBy(0,section().clientHeight*.65);
      return;
    }
    if(current==='controls' && pressed.up && section().scrollTop>0 && target.closest('.view-bindings')){
      section().scrollBy(0,-section().clientHeight*.65);
      return;
    }
    if(current==='home' && (pressed.up||pressed.down)){
      const buttons=Array.from(book.querySelectorAll('#home-panel button,#game-bindings')).filter(b=>b.getClientRects().length);
      const index=buttons.indexOf(target);
      focus(buttons[(index+(pressed.down?1:-1)+buttons.length)%buttons.length]);return;
    }
    navigatePanel(book,pressed,pressed.flap);
  }

  book.addEventListener('keydown',event=>{
    if(event.metaKey||event.altKey||event.ctrlKey)return;
    // A repeated native cancel can become non-cancelable after the first
    // close request. Consume one Escape per page before it hits the dialog.
    if(event.key==='Escape'){
      event.preventDefault();
      event.stopPropagation();
      if(event.target.id==='walk-search' && event.target.value){
        event.target.value='';
        event.target.dispatchEvent(new Event('input'));
      }else if(!event.repeat)back();
      return;
    }
    if(event.key==='?' && !event.target.matches('input[type=search]')){
      event.preventDefault();
      event.stopPropagation();
      if(!event.repeat){if(current==='controls')back();else go('controls');}
      return;
    }
    if(event.target.matches('select,textarea,input[type=search],input[type=radio]'))return;
    if(event.target.matches('input[type=range]') && ['ArrowLeft','ArrowRight'].includes(event.key))return;
    const dir=directions[event.code];
    if(dir){event.preventDefault();control({[dir]:true});}
    else if(event.key==='Enter' && nav()?.contains(event.target)){
      event.preventDefault();control({flap:true});
    }
  });
  return {
    present(page,atStart){
      opening=atStart;
      trail.length=0;
      clear();
      draw(page);
    },
    inputChanged(){
      if(!book.open)return;
      if(current==='controls')bindings();
      if(current==='learn')renderLesson(lesson);
    },
    control,bindings,
    get opening(){return opening;},
  };
}
