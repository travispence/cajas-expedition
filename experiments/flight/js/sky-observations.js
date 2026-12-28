import { SIDE, STEP, localTime, readObservation } from './satellite-weather.js';

// Never probe the interpolated texture. Retrieval gaps in the source scans
// remain visible, even where the cloud renderer supplies a plausible sky.
const clamp=(n,max=1)=>Math.max(0,Math.min(n,max));
const masks=['Clear','Probably clear','Probably cloudy','Cloudy'];
const colors=[[24,48,56],[60,104,119],[160,179,181],[244,241,226]];
const ramp=[[36,65,87],[56,141,149],[155,197,159],[249,218,146],[236,132,97],[255,243,239]];
function tint(f){
  const k=clamp(f)*(ramp.length-1),i=Math.min(Math.floor(k),ramp.length-2);
  return ramp[i].map((v,j)=>v+(ramp[i+1][j]-v)*(k-i));
}
const grey=f=>Array(3).fill(255*clamp(f));
const metres=v=>Math.round(v).toLocaleString('en-US')+' m';
const layers={
  mask:['Clear → cloudy',n=>colors[n],n=>masks[n]],
  infrared:['Warm → cold',n=>grey((305-n)/94),n=>(n-273.15).toFixed(1)+' °C'],
  visible:['Dark → bright',(n,max)=>grey(Math.sqrt(n/max)),n=>(100*n).toFixed(1)+'% reflectance'],
  height:['0 → 15 km',n=>tint(n/15000),metres],
  depth:['Thin → thick',n=>tint(Math.log1p(n)/4),n=>n.toFixed(1)],
};
const bound=n=>clamp(Math.floor(n),SIDE-1);
export function observationCell({x,z},[cx,cz]){
  return [bound(SIDE/2+(x-cx)/STEP),bound(SIDE/2+(z-cz)/STEP)];
}
export const nearestScan=({layer,f})=>layer+Number(f>=.5);

export function createObservationMap(observer){
  const get=id=>document.getElementById('archive-'+id);
  const card=get('observations'),button=get('map'),layer=get('layer');
  const canvas=get('grid'),ctx=canvas.getContext('2d');
  const plate=document.createElement('canvas');
  plate.width=plate.height=SIDE;
  const image=plate.getContext('2d');
  let sequence=null,scan=-1,band,here,probe;
  function raster(){
    const {bytes,meta,instants}=sequence,obs=meta.frames[scan];
    const pixels=image.createImageData(SIDE,SIDE);
    let maximum=.08,valid=0;
    const [legend,paint]=layers[band];
    if(band==='visible'){
      for(let i=0;i<SIDE*SIDE;i++){
        const code=bytes[(scan*SIDE*SIDE+i)*5+2];
        if(code!==255)maximum=Math.max(maximum,1.6*(code/254)**2);
      }
    }
    for(let i=0;i<SIDE*SIDE;i++){
      const x=i%SIDE,z=Math.floor(i/SIDE);
      const value=readObservation(bytes,scan,x,z)[band];
      if(value!==null)valid++;
      const rgb=value===null ? ((x+z)%9<2?[147,97,113]:[58,51,61]) : paint(value,maximum);
      pixels.data.set(rgb,i*4);
      pixels.data[i*4+3]=255;
    }
    image.putImageData(pixels,0,0);
    get('nearest').textContent='Scan · '+localTime(instants[scan]);
    get('legend').textContent=valid?legend:'No valid pixels';
    get('legend').dataset.scale=valid?band:'';
    const top=obs.medianTop===null?'':' · Median top '+metres(Math.round(obs.medianTop/100)*100);
    get('region').textContent='Central area · '+obs.cloudPercent+'% cloudy'+top;
  }
  function draw(){
    if(!sequence)return;
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(plate,0,0,400,400);
    ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.shadowColor='#102720';ctx.shadowBlur=4;
    ctx.setLineDash([6,4]);ctx.strokeRect(160,160,80,80);ctx.setLineDash([]);
    ctx.beginPath();ctx.arc(here[0]*2+1,here[1]*2+1,7,0,Math.PI*2);
    ctx.fillStyle='#ffd773';ctx.fill();ctx.strokeStyle='#173328';ctx.stroke();
    const [x,z]=probe??here;
    if(probe){
      ctx.strokeStyle='#ffe39f';ctx.lineWidth=3;
      ctx.strokeRect(x*2-8,z*2-8,18,18);
    }
    ctx.restore();
    const value=readObservation(sequence.bytes,scan,x,z)[band];
    get('value').textContent=value===null?'No data':layers[band][2](value);
    get('locate').textContent=probe?'Back to me':'My position';
  }
  function toggle(show){
    card.hidden=!show;
    button.setAttribute('aria-expanded',String(show));
    scan=-1;probe=sequence=null;
    if(show)card.scrollIntoView({block:'nearest'});
  }
  get('locate').onclick=()=>{probe=null;draw();};
  canvas.onpointerdown=e=>{
    const r=canvas.getBoundingClientRect();
    probe=[bound((e.clientX-r.left)*SIDE/r.width),bound((e.clientY-r.top)*SIDE/r.height)];
    draw();
  };
  canvas.onkeydown=e=>{
    if(!sequence)return;
    const keys={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(e.key==='Home')probe=null;
    else if(Object.hasOwn(keys,e.key))probe=(probe??here).map((v,i)=>bound(v+keys[e.key][i]*(e.shiftKey?10:1)));
    else return;
    e.preventDefault();draw();
  };
  return {
    toggle:()=>toggle(card.hidden),
    close:()=>toggle(false),
    update(next,archive){
      if(card.hidden || !next)return;
      const index=nearestScan(archive),position=observationCell(observer(),next.meta.center);
      const changed=sequence!==next || scan!==index || layer.value!==band;
      if(!changed && here[0]===position[0] && here[1]===position[1])return;
      here=position;
      if(changed){
        sequence=next;scan=index;band=layer.value;raster();
      }
      draw();
    }
  };
}
