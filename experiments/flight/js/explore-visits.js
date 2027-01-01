import { courseForWalk } from './mapped-stream-reaches.js';

// These comparisons change the terrain or placement data at world creation.
// Keep the current player intact while the alternate world is in another tab.
export function separateLandscape(params){
  return params.has('rocks') || params.get('groves')==='off' ||
    params.get('stream')==='original' || params.get('bed')==='original';
}

// Dedicated links stay shareable. Only plain clicks are handled in the player.
const visits=new Set(['atmosphere','storm','water','after-rain','osohuaycu','habitats','vegetation','wilderness',
  'llaviucu-boulders','low-bank','inside-bend','steep-bank','toreadora-stones','teals','fishing','five-casts','condor-fishing',
  'illincocha','llaviucu-valley','llaviucu-descent','llaviucu-flight','llaviucu-lake','turquoise-jay','andean-guan',
  'red-litter','brown-ground','pale-wood','cut-reeds','cut-bushes','chop-tree','smash-rock','dig',
  'cushions','montane','montane-edge','woodland','butterfly-bank','ridges','groves','wetlands','outcrop',
  'cascade','wetland','streambed','riverbend','gravelbar','confluence',
  'toreadora-stream','toreadora-mouth','toreadora-staircase','taitachugo-meadow',
  'togllacocha','togllacocha-condor','togllacocha-channel','togllacocha-margins',
  'togllacocha-shore','togllacocha-shore-condor','puya','dragonfly','frogs','reed-bed','puya-field']);
export function exploreTarget(href,base){
  const root=new URL('./',base);
  const url=new URL(href,base);
  const params=url.searchParams;
  if(url.origin!==root.origin || url.hash)return null;
  if(url.pathname===root.pathname+'botanical/index.html')return {kind:'botanical',params};
  if(url.pathname===root.pathname+'llaviucu/index.html')return {kind:'llaviucu',params};
  if(url.pathname!==root.pathname && url.pathname!==root.pathname+'index.html')return null;
  if(params.size===1 && params.get('notebook'))return {kind:'notebook',params};
  if(params.get('watch')==='llaviucu' && params.has('scenery') &&
    [...params.keys()].every(key=>['watch','scenery','sceneryView'].includes(key)))return {kind:'mamamag',params};
  for(const key of params.keys()){
    if(!['watch','practice','ground','walkView','riverMinute','site','scene','view','moment','atlas','rock'].includes(key))return null;
  }
  if(params.has('atlas'))return {kind:'atlas',params};
  if(params.has('practice'))return {kind:'trail',params};
  const kind=params.get('watch');
  return visits.has(kind) || courseForWalk(kind)?{kind,params}:null;
}

// A single return point survives moving through several stops. Never persist
// a tour's camera, hiking pace or intermediate position as the ordinary outing.
export function createVisitSession({capture,finish,show}){
  let origin=null;
  function leave(stay=false){
    if(!origin)return;
    const before=origin;
    origin=null;
    finish(before,stay);
    show(false);
  }
  return {
    begin(){
      if(!origin)origin=capture();
      else finish(origin,false);
      show(true);
    },
    leave,
    get active(){return origin!==null;},
    get controls(){return origin?.controls;},
  };
}

export function connectExploreMenu({start,back,stay}){
  const get=id=>document.getElementById(id);
  const book=get('journey-book');
  for(const link of get('field-walk-directory').querySelectorAll('a[href]:not([target])')){
    if(!separateLandscape(new URL(link.href).searchParams))continue;
    link.target='_blank';
    link.rel='noopener noreferrer';
    link.title='Open a separate landscape in a new tab';
    link.setAttribute('aria-label',(link.getAttribute('aria-label')||link.textContent)+' (opens in a new tab)');
    link.append(' ↗');
  }
  const launch=href=>{
    const target=exploreTarget(href,location.href);
    return target && start(target);
  };
  function follow(event){
    if(event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)return;
    const link=event.target.closest('a[href]');
    if(!link || link.target || link.hasAttribute('download'))return;
    if(launch(link.href))event.preventDefault();
  }
  for(const root of [book,get('help-panel'),get('naturalist')])root.addEventListener('click',follow);
  get('visit-back').onclick=back;
  get('visit-resume').onclick=()=>{book.close();back();};
  get('visit-stay').onclick=()=>{book.close();stay();};
  return launch;
}
