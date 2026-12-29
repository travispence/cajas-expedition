import { createAtlasProgress, distanceTo, lakeName, nextLake } from './atlas-progress.js';
import { sites, crossing, atlasRoutes } from './atlas-stories.js';
import { createAtlasMap } from './atlas-map.js';
import { lakeOutline, makePrint, savePrint } from './atlas-prints.js';
import { createRubbing } from './atlas-rubbing.js';
import { createWindRose } from './atlas-rose.js';
import { bearing } from './expedition-route.js';

const $ = id => document.getElementById('atlas-'+id);
const label = (el,value) => {if(el.textContent!==value)el.textContent=value;};
const range = d => d>=1000 ? (d/1000).toFixed(1)+' km' : Math.ceil(d)+' m';
const compass = angle => ['N','NE','E','SE','S','SW','W','NW'][(Math.round(angle*4/Math.PI)+8)%8];
const arrows = ['↑','↗','→','↘','↓','↙','←','↖'];
const format = number => Math.round(number).toLocaleString('en-US');
const indexOf = site => sites.indexOf(site)+1;

// Face the wind rose across its lake. Sample the entire approach, including
// the ridges behind the lake, before setting the condor's starting height.
export function approach(site,world,walk=false,origin) {
  const length=site.lake?1830:720;
  let direction=site.lake?bearing(site,origin):site.heading*Math.PI/180;
  const at=d=>({x:site.x-d*Math.sin(direction),z:site.z+d*Math.cos(direction)});
  if(walk){
    const {x,z}=at(10);
    return {mode:'walk',x,z,y:world.sampleHeight(x,z)+1.85,heading:direction,pitch:-.035};
  }
  const start=at(-length);
  if(Math.abs(start.x - (world.centerX ?? 0))>world.width/2-120 || Math.abs(start.z)>world.depth/2-120)
    direction=bearing(site,{x:0,z:0});
  // Come in from the water side, looking back towards the bank.
  let ceiling=-Infinity;
  for(let d=0;d<=length;d+=8){
    const {x,z}=at(-d);
    ceiling=Math.max(ceiling,world.sampleHeight(x,z),world.sampleWaterLevel(x,z)??-Infinity);
  }
  const {x,z}=at(-length),y=ceiling+145;
  const fall=Math.atan2(y-world.sampleHeight(site.x,site.z)-35,length);
  return {mode:'flight', x,z,y,heading:Math.atan2(site.x-x,z-site.z),pitch:-Math.min(.34,fall)};
}

export function createFieldAtlas({world,routes,pilot,scene,camera,reduced,chime,prepare,travel,visitLake}) {
  const dialog=document.getElementById('field-atlas');
  const entry=document.getElementById('map-atlas'), cue=$('cue');
  const book=createAtlasProgress(world,sites);
  const rose=createWindRose(scene,world,camera,reduced);
  const lakes=new Map(world.lakes.map(lake=>[lake.sourceId,lake]));
  const map=createAtlasMap($('map'),world,book,pilot,routes,select);
  const art=$('art'),notes=$('notes'),primary=$('primary'),secondary=$('secondary');
  const source=$('source'),outline=$('outline');
  const mapLabel=entry.querySelector('span');
  const key=cue.querySelector('kbd'), pocket=$('pocket');
  const naming=$('naming'), nickname=$('nickname'), offered=new Set();
  const personal=$('personal');
  let site,tracked,recent,nearby,now=0,recentUntil=0,noticeUntil=0,active=false;
  let onPaper=false,full=false,print=null,printSite=null, mystery=null;
  const stamps=sites.map((item,i)=>{
    const button=document.createElement('button');
    button.type='button';button.textContent=i+1;
    button.title=item.name;
    button.addEventListener('click',()=>select(item));
    $('stamps').appendChild(button);
    return button;
  });
  const rubbing=createRubbing(art,reduced,n=>{
    $('rub').value=n;
    label($('percent'),n+'%');
  },()=>{
    if(!dialog.open || !onPaper)return;
    if(!reduced)map.beforePrint(site);
    if(!book.ink(site))return;
    chime(5,true);
    recent=null;
    if(book.prints.size===sites.length)full=true;
    render();
    primary.focus({preventScroll:true});
  });

  function status(item) {
    if(book.prints.has(item.id))return 'Printed';
    if(book.visited.has(item.id))return 'Ready to print';
    return tracked===item?'Tracking':'To find';
  }
  function updateCollection() {
    label($('lakes'),book.count+' / '+book.water.length);
    $('scout').hidden=book.count===book.water.length;
    label($('scout'),site===mystery?'Another lake':'Find a lake');
    label($('prints'),book.prints.size+' / '+sites.length);
    stamps.forEach((button,i)=>{
      const item=sites[i];
      button.classList.toggle('collected',book.prints.has(item.id));
      button.classList.toggle('available',book.visited.has(item.id));
      button.setAttribute('aria-pressed',String(site===item));
      button.setAttribute('aria-label',item.name+' · '+status(item));
    });
    $('rewards').hidden=book.prints.size!==sites.length;
    const named=book.water.filter(pool=>pool.nickname).sort((a,b)=>a.nickname.localeCompare(b.nickname));
    personal.hidden=!named.length;
    if(named.length){
      personal.replaceChildren(new Option('✦  My nicknamed lakes ('+named.length+')',''),
        ...named.map(p=>new Option(p.nickname+' · '+p.lake.sourceId,String(p.lake.sourceId))));
      personal.value=site.nickname?String(site.lake.sourceId):'';
    }
    $('full').setAttribute('aria-pressed',String(full));
    label($('full'),full?'Show my travels':'Reveal full terrain');
    const open=atlasRoutes(book.prints);
    $('routes').hidden=!open.length;
    label($('routes'),open.length>1?'Rutas 7 & 9':open.length?'Ruta '+open[0]:'');
    label($('footnote'),book.saved?'Illustrated game sites · Map shows the terrain crop':'Storage unavailable · Discoveries last for this session');
  }
  function context() {
    if(book.prints.size===sites.length)return 'All nine prints collected. Your full relief map and poster are ready.';
    if(site.id==='toreadora')return 'Ruta 9 now glows on the atlas. The gold line follows the mapped portion of the modern trail.';
    if(crossing.includes(site.id)){
      const remaining=crossing.filter(id=>!book.prints.has(id));
      if(!remaining.length)return 'Ruta 7 now glows on the atlas. The line follows the mapped modern trail across these basins.';
      return 'Print '+remaining.map(id=>sites.find(s=>s.id===id).name).join(' and ')+' to light up Ruta 7.';
    }
    return 'The colour on your map has spread farther around '+site.name+'.';
  }
  function lakeNotes(lake) {
    if(site===mystery&&!site.charted){
      label($('index'),site===tracked?'Lake search · Tracking':'Lake search');
      label($('place'),'Mystery lake');
      label($('title'),'Find this shoreline');
      label($('story'),'Follow the gold dot on your compass. The silhouette shows the lake from above, with north at the top. Look for its shape as the map clears.');
      label($('hint'),'Chart this basin to discover its name or give it a nickname. Start from here or glide in from a nearby ridge.');
      label(primary,site===tracked?'Stop tracking':'Track lake');
      label(secondary,'Start nearby in flight');
      return;
    }
    label($('index'),site.nickname?'Your nickname · Lake '+lake.sourceId:site.charted?'Charted lake':'Full relief');
    label($('place'),lakeName(lake) || site.nickname || 'Unnamed lake');
    label($('title'),'From the lake inventory');
    label($('story'),(lakeName(lake)?'The outline shows the fitted shoreline with north at the top.':'The inventory gives this lake no name. Its outline faces north.')+' Its mapped area is about '+
      (lake.area/10000).toLocaleString('en-US',{maximumFractionDigits:2})+' hectares.');
    const found=site===mystery && book.count<book.water.length;
    label($('hint'),book.count===book.water.length?'Every lake on this map is charted.':found?'Lake charted. Try another search from here, or choose a numbered wind rose.':'Choose a numbered wind rose to find the next print.');
    if(!lakeName(lake) && site.charted){
      naming.hidden=false;
      nickname.value=site.nickname||'';
      label($('save-name'),'Save');
    }
    label(primary,'Visit lake');label(secondary,found?'Find another lake':'Nearest print');
  }
  function details(ready,done) {
    const number=String(indexOf(site)).padStart(2,'0');
    label($('index'),'Print '+number+' · '+status(site));
    label($('place'),site.name);
    label($('title'),done||onPaper?site.title:'The clue');
    if(done){
      label($('story'),site.story);
      source.href=site.source[1];label(source,site.source[0]+' ↗');
      label($('hint'),context());
      label(primary,onPaper?'Show on map':'View print');
      label(secondary,onPaper?'Save print':'Walk here');
    }else if(onPaper){
      label($('story'),'Rub across the paper to bring out the ink. Sweep back and forth, or use the button below.');
      label($('hint'),'Finishing this print will reveal a wider circle of the map.');
      label(primary,'Reveal print');label(secondary,'Back to map');
    }else{
      label($('story'),site.clue);
      label($('hint'),ready?'You found the wind rose. Make a print to uncover its story and more of the map.':
        'Walk or fly toward the brass wind rose. Travelling clears the map, even between discoveries.');
      label(primary,ready?'Make print':tracked===site?'Stop tracking':'Track wind rose');
      label(secondary,ready?'Walk here':'Start nearby in flight');
    }
  }
  function render(recenter=false) {
    const lake=site.lake??lakes.get(site.lakeId);
    const done=book.prints.has(site.id),ready=book.visited.has(site.id);
    const gap=distanceTo(pilot,site);
    label($('altitude'),format(lake.waterLevel??lake.level)+' m · '+(gap<30?'Here':range(gap)+' '+compass(bearing(pilot,site))));
    const ctx=outline.getContext('2d');
    ctx.clearRect(0,0,outline.width,outline.height);
    lakeOutline(ctx,lake,82,78,148,140,'#73c5b7');
    source.hidden=!done;
    naming.hidden=true;
    if(site.lake)lakeNotes(lake);
    else details(ready,done);
    $('chart').hidden=onPaper;
    $('paper').hidden=!onPaper;
    $('rub-status').hidden=done;
    dialog.classList.toggle('on-paper',onPaper);
    if(onPaper){
      if(printSite!==site){
        print=makePrint(site,indexOf(site),lake);
        printSite=site;
      }
      art.setAttribute('aria-label',done?site.name+' · '+site.title:'Make a rubbing of the '+site.name+' print');
      rubbing.begin(print,done);
    }else{
      rubbing.stop();
      map.show(site,tracked,full,recenter);
    }
    updateCollection();
    notes.scrollTop=0;
    $('spread').scrollTop=0;
  }
  function select(next) {
    site=next;
    onPaper=false;
    render(true);
  }
  function close() {
    if(dialog.open)dialog.close();
  }
  function open(fromField=false, chosen=null) {
    if(dialog.open || !active)return;
    const available=recent && now<recentUntil?recent:null;
    const closest=book.nearest(pilot);
    const here=distanceTo(pilot,closest)<(pilot.mode==='flight'?220:22);
    const focus=chosen||available||tracked||(here?closest:null);
    site=focus || site || closest;
    onPaper=!!(fromField && focus && book.visited.has(site.id) && !book.prints.has(site.id));
    prepare();
    book.flush();
    dialog.showModal();
    render(true);
    primary.focus({preventScroll:true});
  }
  function setTrack(target) {
    tracked=target;
    recent=null;
    noticeUntil=0;
    close();
  }
  function goToSite(walk) {
    const target=site;
    setTrack(walk?null:target);
    travel(approach(target,world,walk,pilot),target);
  }
  function scout() {
    let lake=nextLake(book.water,pilot,offered);
    if(!lake){offered.clear();lake=nextLake(book.water,pilot);}
    if(!lake)return;
    offered.add(lake);
    mystery=lake;
    full=false;
    select(lake);
    primary.focus({preventScroll:true});
  }
  nickname.addEventListener('input',()=>{
    label($('save-name'),!nickname.value.trim() && site.nickname?'Clear':'Save');
  });
  naming.addEventListener('submit',event=>{
    event.preventDefault();
    if(naming.hidden || !book.nickname(site,nickname.value))return;
    render();
    label($('hint'),site.nickname?'Find it again under My nicknamed lakes. To remove it, erase the name and choose Clear.':'Nickname cleared.');
    primary.focus({preventScroll:true});
  });
  personal.addEventListener('change',()=>{
    const target=book.water.find(p=>p.nickname && String(p.lake.sourceId)===personal.value);
    if(target)select(target);
  });
  $('scout').addEventListener('click',scout);
  primary.addEventListener('click',()=>{
    if(site===mystery && !site.charted){setTrack(tracked===site?null:site);return;}
    if(site.lake){setTrack(null);visitLake(site.lake);return;}
    if(onPaper && !book.prints.has(site.id)){rubbing.finish();return;}
    if(book.visited.has(site.id)){
      onPaper=!onPaper;
      render(true);
    }else setTrack(tracked===site?null:site);
  });
  secondary.addEventListener('click',()=>{
    if(site===mystery && !site.charted){goToSite(false);return;}
    if(site===mystery && book.count<book.water.length){scout();return;}
    if(site.lake){select(book.nearest(site));return;}
    if(!onPaper){goToSite(book.visited.has(site.id));return;}
    if(book.prints.has(site.id))savePrint(print,site.id);
    else select(site);
  });
  $('close').addEventListener('click',close);
  $('in').addEventListener('click',()=>map.magnify(1.5));
  $('out').addEventListener('click',()=>map.magnify(1/1.5));
  $('fit').addEventListener('click',map.reset);
  $('full').addEventListener('click',()=>{
    full=!full;
    select(site.lake ? book.nearest(pilot) : site);
    map.reset();
  });
  $('poster').addEventListener('click',()=>{
    const canvas=document.createElement('canvas');
    canvas.width=2400;canvas.height=2600;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#122e2b';ctx.fillRect(0,0,2400,2600);
    ctx.fillStyle='#f6e6c0';ctx.textAlign='center';ctx.font='96px Georgia,serif';
    ctx.fillText('Cajas    ·    Field atlas',1200,146);
    sites.forEach((item,i)=>{
      const tile=makePrint(item,i+1,lakes.get(item.lakeId));
      ctx.drawImage(tile,60+(i%3)*768,220+Math.floor(i/3)*768,744,744);
    });
    ctx.font='36px Georgia,serif';
    ctx.fillText('ECUADOR     /     '+book.count+' LAKES CHARTED     /     CAJAS EXPEDITION',1200,2544);
    savePrint(canvas,'field-atlas');
  });
  dialog.addEventListener('close',()=>{
    rubbing.stop();
    onPaper=false;
  });
  dialog.addEventListener('keydown',event=>{
    if(event.altKey||event.metaKey||event.ctrlKey||event.repeat||event.target===nickname)return;
    if(event.code==='KeyI'||event.code==='KeyM'){
      event.preventDefault();close();
    }else if(/^Digit[1-9]$/.test(event.code)){
      event.preventDefault();select(sites[Number(event.code.at(-1))-1]);
    }
    event.stopPropagation();
  });
  entry.addEventListener('click',()=>open());
  cue.addEventListener('click',()=>open(true));
  window.addEventListener('pagehide',book.flush);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)book.flush();});

  function updateCue(p,nearest,d,show,pad) {
    const justFound=recent && now<recentUntil && !book.prints.has(recent.id);
    const near=d<(p.mode==='walk'?115:1050) && !book.prints.has(nearest.id);
    const goal=justFound?recent:tracked||(near?nearest:null);
    const ready=goal && book.visited.has(goal.id);
    cue.hidden=!show && !tracked;
    if(cue.hidden)return;
    const seeking=!!goal?.lake;
    pocket.hidden=!(tracked && goal===tracked);
    if(!pocket.hidden)map.pocket(pocket,tracked,now);
    const compact=!goal && now>noticeUntil;
    cue.classList.toggle('compact',compact);
    cue.classList.toggle('ready',!!ready);
    const gap=goal?distanceTo(p,goal):0;
    const arrow=goal?arrows[(Math.round((bearing(p,goal)-p.heading)*4/Math.PI)+8)%8]:'';
    const name=seeking?(goal.charted?lakeName(goal.lake)||goal.nickname||'Unnamed lake':'Mystery lake'):goal?goal.name:'Field atlas';
    const detail=ready?'Make a print':seeking&&goal.charted?'Lake charted!':goal?arrow+'  '+range(gap)+(seeking?' · Search':' · Wind rose'):book.count+(book.count===1?' lake charted':' lakes charted');
    label($('cue-title'),name);label($('cue-detail'),detail);
    const title=name+' · '+detail+' · '+(pad?'Map → Field atlas':'I');
    if(cue.title!==title)cue.title=title;
    label(key,pad?'Map':'I');
  }

  function frame(t,input) {
    now=t;
    active=input.enabled;
    entry.hidden=!active;
    if(!active || input.covered){
      cue.hidden=true;
      rose.frame(null);
      return;
    }
    const before=book.count;
    book.move(pilot,t);
    if(book.count>before)noticeUntil=t+4.5;
    nearby=book.nearest(pilot);
    const d=distanceTo(pilot,nearby),reach=pilot.mode==='flight'?220:22;
    if(d<=reach){
      if(tracked===nearby)tracked=null;
      if(book.visit(nearby)){
        if(input.show)chime(2,true);
        if(!tracked){recent=nearby;recentUntil=t+13;}
      }
    }
    if(tracked?.lake && tracked.charted){
      recent=mystery=tracked;
      recentUntil=t+12;
      tracked=null;
      if(input.show)chime(4,true);
    }
    label(mapLabel,book.prints.size+' / '+sites.length+' prints');
    if(input.clean){
      cue.hidden=true;
      rose.frame(null);
      return;
    }
    const done=book.prints.has(nearby.id);
    const scope=pilot.mode==='flight'?1150:190;
    rose.frame((input.show || tracked===nearby) && d<scope ? nearby:null,t,done);
    updateCue(pilot,nearby,d,input.show,input.pad);
  }
  return {frame,open,close,
    get flightPin(){return active && tracked ? tracked : null;},
    get targetBearing() {return active && tracked ? bearing(pilot,tracked)*180/Math.PI : null;},
    get mysteryLake() {return active && !tracked?.charted ? tracked?.lake : null;},
    tap(x,y) {
      if(!active || !rose.hit(x,y))return false;
      open(true,nearby);return true;
    },
    diagnostics:()=>({active,open:dialog.open,selection:site?.id??site?.lake?.sourceId,tracked:tracked?.id??tracked?.lake?.sourceId,
      charted:book.count,total:book.water.length,visited:[...book.visited],prints:[...book.prints],
      routes:atlasRoutes(book.prints),full,saved:book.saved})};
}
