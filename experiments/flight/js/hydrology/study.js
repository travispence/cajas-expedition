// Stations for the optional water walk. The pose is where the observer
// stands. The sample is a fixed point in the scene, so pausing a storm,
// taking a photograph or turning the camera never shifts the reading.
export const waterStops=[
  {id:'falls',label:'Toreadora · Rock steps',pose:[2567.15,-2590.5,0,.03,-.24],portrait:[-.14,-.29],
    channel:[2566.34,-2596.81],note:'Pool below the upper ledge'},
  {id:'mouth',label:'Toreadora · Stream mouth',pose:[2657.64,-2534.23,0,2.27,-.51],portrait:[2.03,-.77],
    channel:[2661.17,-2531.84],note:'Current entering the lake'},
  {id:'luspa',label:'Luspa · Grassy shore',pose:[-1579.13,161.57,0,-2.99,-.13],lake:'Luspa'},
  {id:'bog',label:'High páramo · Sedge pools',pose:[5574,-6929,0,-.91,-.22],portrait:[-.91,-.45],
    peat:[5574,-6929],note:'Wet meadow'},
  {id:'outlet',label:'Totoras · Drainage basin',pose:[4196,-2381,849,-.65,-.53],
    peat:[4141.13,-2444.22],note:'Drainage outlet'},
  {id:'llaviucu',label:'Llaviucu · Valley floor',pose:[10440,4742,0,1.43,-.30],
    peat:[10440,4742],note:'Wetland'},
];

const bearings=['N','NE','E','SE','S','SW','W','NW'];
const heading=(dx,dz)=>bearings[(8+Math.round(Math.atan2(dx,-dz)*4/Math.PI))%8];

// Scale a mapped lake to the small locator in the field readout.
function outline({outline}) {
  const xs=outline.map(p=>p[0]),ys=outline.map(p=>p[1]);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const scale=Math.min(74/(x1-x0),34/(y1-y0));
  return 'M'+outline.map(([x,y])=>
    (40+(x-(x0+x1)/2)*scale).toFixed(1)+' '+(19-(y-(y0+y1)/2)*scale).toFixed(1)).join('L')+'Z';
}

function profile(heights,top=false) {
  const edge=top?4:35;
  return 'M2 '+edge+heights.map((h,i)=>'L'+(2+i*2)+' '+(top?4+31*h:35-31*h).toFixed(1)).join('')+'L78 '+edge+'Z';
}

export function waterReading(world,stop,frame) {
  if(stop.channel){
    const [x,z]=stop.channel;
    const sample=world.streamBanks?.channel??world.shallowsAt;
    const at=sample?.(x,z);
    if(!Number.isFinite(at?.depth))return {title:stop.note,note:'Outside the flowing channel'};
    const {depth,speed,dx,dz}=at;
    // Sample the same triangle mask as the boots. Gaps in a rocky
    // cross-section and the dry lips of banks stay empty.
    const bed=Array.from({length:39},(_,i)=>{
      const d=(i-19)*.155;
      const cell=sample(x+dz*d,z-dx*d);
      return !cell || cell.shingle ? 0 : Math.min(1,cell.depth/Math.max(.4,depth+.16));
    });
    const pace=speed>.04 ? speed.toFixed(1)+' m/s '+heading(dx,dz) : 'Still water';
    return {title:Math.round(100*depth)+' cm deep · '+pace,note:world.streamBanks ? stop.note : stop.note+' · Modelled bed',shape:profile(bed,true)};
  }
  if(stop.lake){
    const lake=world.lakes.find(l=>l.name===stop.lake);
    if(!lake)return {title:stop.label,note:'Fitted shoreline'};
    return {title:lake.waterLevel.toLocaleString('en-US')+' m · Waves '+heading(frame.wind.x,frame.wind.z),
      note:'Lake outline · ETAPA / IGM',shape:outline(lake)};
  }
  const [x,z]=stop.peat;
  const charge=world.wetlands?.charge??frame.wetness;
  const area=world.wetlands?.describe(x,z,charge);
  if(!area)return {title:stop.note,note:'Detailed terrain required'};
  const wet=Array.from({length:39},(_,i)=>{
    const d=(i-19)*.5;
    return world.wetlands.saturation(x+Math.cos(stop.pose[3])*d,z+Math.sin(stop.pose[3])*d,charge);
  });
  const source=area.mapped ? area.source : 'Terrain estimate';
  return {title:'Soil wetness · '+Math.round(100*area.saturation)+'%',note:stop.note+' · '+source,
    way:area.way,shape:profile(wet)};
}

export function createWaterStudy(world,pilot,site) {
  const start=waterStops.find(p=>p.id===site)??waterStops[0];
  const select=document.getElementById('weather-vantage');
  const here=new Option('Current position','');
  here.disabled=here.hidden=true;
  select.replaceChildren(here,...waterStops.map(p=>new Option(p.label,p.id)));
  select.setAttribute('aria-label','Water and wetland viewpoint');
  select.value=start.id;
  const row=document.getElementById('water-reading');
  const graph=row.querySelector('path'),title=row.querySelector('strong'),note=row.querySelector('small');
  let last='';
  function update(frame,available){
    const view=waterStops.find(p=>p.id===select.value);
    if(!available || !view || Math.hypot(pilot.x-view.pose[0],pilot.z-view.pose[1])>15) {
      row.hidden=true;
      select.value='';
      last='';
      return;
    }
    row.hidden=false;
    const key=[view.id,Math.round((world.wetlands?.charge??frame.wetness)*100),Math.round((world.streams?.climate.minute??0)*10)].join('/');
    if(last===key)return;
    const sample=waterReading(world,view,frame);
    // During travel the local bank tiles are ready on the next frame.
    last=sample.shape || !world.streamBanks ? key : '';
    title.textContent=sample.title;
    note.textContent=sample.note;
    note.title=sample.way ? 'OpenStreetMap way '+sample.way : '';
    graph.parentElement.toggleAttribute('hidden',!sample.shape);
    graph.setAttribute('d',sample.shape??'');
  }
  // On a narrow phone the weather controls sit below the view.
  // Keep the feature above them without moving the sampling station.
  function pose(id,portrait){
    const stop=waterStops.find(p=>p.id===id)??start;
    return portrait && stop.portrait ? [...stop.pose.slice(0,3),...stop.portrait] : stop.pose;
  }
  return {start:start.id,pose,update};
}
