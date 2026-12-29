// Loading screen. The map draws in a worker. The animals and tips are laid
// out once and change with compositor animations, so they also keep going
// while the page's own thread is building terrain.
import {lineup} from './tips.js';

const PERIOD = 8000;
const overlay = document.getElementById('loading-overlay');
const canvas = document.getElementById('loading-map');
const bar = document.getElementById('loading-progress');
const message = document.getElementById('loading-message');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const androidTv = location.origin === 'https://appassets.androidplatform.net';
const device = androidTv ? 'controller' : matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
const art = id => new URL('../../data/loading/'+id+'.webp',import.meta.url).href;

let map, animations = [], closed = false, mapReady;
const mapped = new Promise(resolve=>{mapReady=resolve;});
const paint = () => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
const pause = ms => new Promise(resolve=>setTimeout(resolve,ms));

function tipLine(text) {
  const line = document.createElement('p');
  line.className = 'loading-tip';
  line.append(...text.split(/\[([^\]]+)\]/).map((part,i)=>{
    if (i%2===0) return part;
    const key = document.createElement('kbd');
    key.textContent = part;
    return key;
  }));
  return line;
}

function picture(animal,shadow=false) {
  const image = new Image(...animal.size);
  image.alt = '';
  image.decoding = 'async';
  image.src = art(animal.id);
  image.className = shadow ? 'loading-shadow' : 'loading-animal';
  image.dataset.animal = animal.id;
  return image;
}

// Each slide owns one share of an endless loop. Birds in flight keep gliding
// along their own heading and their shadows cross the map more slowly.
function play(element,index,count,from,to) {
  const share = 1/count, enter = 700/PERIOD*share, exit = 450/PERIOD*share;
  const shown = {opacity:1}, still = reduced || !from;
  const keyframes = [
    {offset:0,opacity:0,...(still ? {} : {transform:from,easing:'linear'})},
    {offset:enter,...shown},
    {offset:share-exit,...shown},
    {offset:share,opacity:0,...(still ? {} : {transform:to})},
    {offset:1,opacity:0,...(still ? {} : {transform:to})},
  ];
  return element.animate(keyframes,{duration:PERIOD*count,delay:index*PERIOD,iterations:Infinity,fill:'backwards'});
}

function showAnimals() {
  const slides = lineup(device,androidTv ? {count:5} : {});
  const stage = document.getElementById('loading-animals'), notes = document.getElementById('loading-notes');
  slides.forEach((animal,i)=>{
    const image = picture(animal), note = document.createElement('li');
    const name = document.createElement('strong'), local = document.createElement('span');
    name.textContent = animal.name;
    local.className = 'loading-local';
    local.textContent = animal.local+(animal.lives ? ' · lives at '+animal.lives.map(m=>m.toLocaleString('en-US')).join('\u2060–\u2060')+'\u00a0m' : '');
    note.append(name,local,tipLine(animal.tip));
    if (animal.flies) {
      const shadow = picture(animal,true);
      stage.append(shadow);
      animations.push(play(shadow,i,slides.length,'translate(1%,28%) scale(.62)','translate(15%,20%) scale(.62)'));
    }
    stage.append(image);
    notes.append(note);
    animations.push(play(image,i,slides.length,...(animal.flies
      ? ['translate(-9%,5%) rotate(-1.5deg)','translate(9%,-5%) rotate(1.5deg)']
      : ['translate(0,2.5%) scale(.97)','translate(0,-1%) scale(1.02)'])),play(note,i,slides.length));
  });
  const start = document.timeline.currentTime ?? 0;
  for (const animation of animations) animation.startTime = start;
  return {epoch:performance.timeOrigin+performance.now(),period:PERIOD,ranges:slides.map(s=>s.lives ?? null)};
}

const size = () => {
  const {left,top,right,bottom} = document.getElementById('loading-animals').getBoundingClientRect();
  return {width:overlay.clientWidth,height:overlay.clientHeight,ratio:devicePixelRatio || 1,stage:[left,top,right,bottom]};
};

async function startMap(slides) {
  const done = () => close(), failed = error => {
    console.warn('Loading map unavailable:',error);
    overlay.classList.remove('is-mapped');
    overlay.classList.add('is-plain');
    mapReady();
    if (overlay.classList.contains('is-leaving')) close();
  };
  if (canvas.transferControlToOffscreen && typeof Worker==='function') {
    const worker = new Worker(new URL('./map-worker.js',import.meta.url),{type:'module'});
    const surface = canvas.transferControlToOffscreen();
    worker.onerror = event => failed(event.message);
    worker.onmessage = ({data}) => {
      if (data==='done') done();
      else if (data==='drawn') {overlay.classList.add('is-mapped');mapReady();}
      else failed(data.error);
    };
    worker.postMessage({type:'start',canvas:surface,reduced,size:size(),
      font:new URL('../../fonts/texturina-latin.woff2',import.meta.url).href},[surface]);
    map = Object.fromEntries(['progress','present','resize','leave'].map(type=>[type,value=>worker.postMessage({type,value})]));
    map.stop = () => worker.terminate();
  } else {
    // Older browsers draw on the page. The map can pause while terrain builds.
    const {createMapView} = await import('./map-view.js');
    map = createMapView(canvas,{reduced,onDone:done});
    map.resize(size());
    map.start().then(()=>{overlay.classList.add('is-mapped');mapReady();},failed);
  }
  map.present(slides);
  map.progress(bar.value);
}

const resize = () => map?.resize(size());

function close() {
  if (closed) return;
  closed = true;
  overlay.hidden = true;
  removeEventListener('resize',resize);
  for (const animation of animations) animation.cancel();
  animations = [];
  map?.stop();
  document.getElementById('loading-animals').replaceChildren();
  document.getElementById('loading-notes').replaceChildren();
}

// The title travels from the loading screen to its place on the menu.
function carryTitle(from) {
  const heading = document.getElementById('game-heading'), to = heading?.getBoundingClientRect();
  if (!to?.width || !from.width) return;
  const lockup = heading.parentElement, box = lockup.getBoundingClientRect(), scale = from.height/to.height;
  const x = from.left-box.left-scale*(to.left-box.left), y = from.top-box.top-scale*(to.top-box.top);
  lockup.animate([
    {transformOrigin:'0 0',transform:`translate(${x}px,${y}px) scale(${scale})`},
    {transformOrigin:'0 0',transform:'none'},
  ],{duration:750,easing:'cubic-bezier(.16,1,.3,1)'});
}

export const loadingScreen = {
  // The browser has to show the map's first frame before the page gets busy.
  // After that it updates by itself. A slow connection never holds up the game.
  async settled() {await Promise.race([mapped.then(paint),pause(900)]);},
  update(percent,text) {
    if (closed) return;
    // Later steps can report a smaller number. Progress never runs backwards.
    bar.value = Math.max(bar.value,percent);
    if (message.textContent!==text) message.textContent = text;
    map?.progress(percent);
  },
  // The map peels away over the title menu. Direct links to a place skip
  // straight to it.
  finish({reveal=false}={}) {
    if (!reveal || reduced || !overlay.classList.contains('is-mapped')) {close();return;}
    const title = document.getElementById('loading-name').getBoundingClientRect();
    overlay.classList.add('is-leaving');
    map.leave();
    setTimeout(close,3000);
    requestAnimationFrame(()=>carryTitle(title));
  },
  close,
};

addEventListener('resize',resize);
startMap(showAnimals());
