// An authored, accelerated squall in local metres, east (+x) and south (+z).
// Anchor it once when the sky opens. Moving the camera must not drag the rain
// curtain or a lightning strike along with it. The sun clock remains independent.
export const PERIOD=135;
export const FLOW={x:5/Math.sqrt(34),z:-3/Math.sqrt(34)};
export const FRONT_SPEED=144;
export const START_HOUR=15.25;
export const SECONDS_PER_HOUR=32;

const fronts={
  clear:[0,0,0,0], rain:[.55,.72,0,0], storm:[1,1,0,0],
  hail:[.88,.32,1,0], clearing:[.13,0,0,1]
};
const sequence=[[0,'clear'],[12,'clear'],[27,'rain'],[38,'storm'],[46,'hail'],[52,'rain'],
  [65,'clearing'],[80,'clearing'],[104,'clear'],[PERIOD,'clear']];
// Each non-constant interval contributes a smooth change in four channels.
// The renderer uses the same transitions for terrain, rain shafts and lakes.
export const TRANSITIONS=sequence.slice(1).flatMap(([end,to],i)=>{
  const [start,from]=sequence[i];
  if(from===to)return [];
  return [{start,end,from:fronts[from],delta:fronts[to].map((v,j)=>v-fronts[from][j])}];
});
export const wrap=(x,n)=>((x%n)+n)%n;
// Wrapping an authored hour such as 17.3 can lose a fraction of a second.
// Keep the panel and the saved frame on the same minute at that boundary.
export const clockMinutes=hour=>Math.floor(wrap(hour,24)*60+1e-7)%1440;
const smoothstep=(x,a,b)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
};

export function sampleWeather(hour,seconds,override='auto'){
  hour=wrap(hour,24);
  const t=wrap(seconds,PERIOD);
  const interval=TRANSITIONS.find(segment=>t<segment.end);
  let values=fronts.clear;
  if(Object.hasOwn(fronts,override))values=fronts[override];
  else if(interval){
    const f=smoothstep(t,interval.start,interval.end);
    values=interval.from.map((v,j)=>v+interval.delta[j]*f);
  }
  const [cover,rain,hail,bow]=values;
  const angle=(hour-6)*Math.PI/12, height=Math.sin(angle);
  const day=smoothstep(height,-.20,.12);
  const gold=(1-smoothstep(Math.abs(height),.04,.46))*day;
  const rainbow=bow*smoothstep(height,0,.08)*(1-smoothstep(height,.47,.66));
  // A film persists through the clearing even when the sun is too high for a bow.
  const wetness=Math.min(1,rain*1.23+hail*.83+bow*.66);
  return {hour,seconds,front:override,cover,rain,hail,rainbow,wetness,day,gold,angle,
    sunset:hour>12 && height>0 && height<.35 && cover<.4};
}

export function phaseAt(time,origin,point){
  return time-((point.x-origin.x)*FLOW.x+(point.z-origin.z)*FLOW.z)/FRONT_SPEED;
}

// Bolt time, offsets from the first viewpoint, relative energy. The storm
// approaches from the west and recedes eastward. Keep flashes well separated.
export const STRIKES=[
  [24,-2630,1250,.75],[32,-1480,550,1],[39.5,-960,-690,.83],
  [47,810,300,.91],[54,1840,-1270,.66],
];
export function strikesFor(origin,sampleHeight){
  return STRIKES.map(([at,east,south,energy],id)=>{
    const x=origin.x+east,z=origin.z+south;
    const y=sampleHeight(x,z);
    return {id,at,x,y,z,top:Math.max(y+430,1810),energy};
  });
}
export function thunderAt(strike,eye){
  const distance=Math.hypot(strike.x-eye.x,strike.z-eye.z,(strike.top+strike.y)*.5-eye.y);
  return {distance,at:strike.at+distance/343};
}
export function lightningAt(time,strikes){
  for(const strike of strikes){
    const age=wrap(time-strike.at,PERIOD);
    if(age>.84)continue;
    // One bright return stroke with a short tail. No strobe or screen wash.
    return {...strike,age,flash:Math.exp(-age*6.8)*strike.energy};
  }
  return null;
}

export function weatherAt({hour,time,origin,eye,front='auto',clock=time,strikes=[],lightning=true}){
  const seconds=phaseAt(time,origin,eye);
  const frame=sampleWeather(hour,seconds,front);
  const {cover,hail,rain,wetness}=frame;
  const gust=.51+.3*Math.sin(clock*.79+Math.sin(clock*.18))+.19*Math.sin(clock*1.63);
  const speed=5.4+cover*8.7+hail*1.8+(1.6+4.6*cover)*gust;
  const wind={...FLOW,speed,gust,gain:speed/10};
  const storm=front==='auto'||front==='storm'||front==='hail';
  const strike=lightning && storm ? lightningAt(time,strikes) : null;
  const toStrike=strike && {bearing:Math.atan2(strike.x-eye.x,eye.z-strike.z),
    distance:Math.hypot(strike.x-eye.x,strike.z-eye.z)};
  const flash=strike ? strike.flash/(1+Math.hypot(toStrike.distance,(eye.y??0)-strike.y)/2900) : 0;
  const mist=.25+.78*cover+.61*Math.max(0,wetness-rain)+.88*(1-smoothstep(Math.abs(frame.hour-6.5),.4,2.1));
  const aloft=smoothstep(eye.y??0,1460+760*cover,2090+870*cover);
  const convection=(.23+.77*frame.day)*(1-.79*cover);
  return {...frame,time,clock,origin,wind,mist,strike,toStrike,flash,storm,aloft,convection,
    rainHere:rain*(1-aloft),hailHere:hail*(1-aloft)};
}

export function conditions(frame){
  if(frame.archive)return frame.archive.storm?'Simulated rain':frame.archive.inversion?'Valley mist':
    frame.sunset?'Sunset':frame.aloft>.88?'Above the clouds':frame.archive.ridge?'Low cloud':'Fair weather';
  if(frame.aloft>.88)return 'Above the clouds';
  if(frame.hail>.32)return 'Hail';
  if(frame.strike || frame.cover>.71)return 'Thunderstorm';
  if(frame.rain>.44)return 'Heavy rain';
  if(frame.rain>.08)return 'Rain';
  if(frame.wetness>.34)return 'Clearing';
  if(frame.mist>.55)return 'Valley mist';
  if(frame.day<.18)return 'Night';
  if(frame.gold>.45)return frame.hour>12?'Sunset':'Sunrise';
  return 'Fair weather';
}

// Follow an expanding wavefront on the simulation clock. A pause holds the
// wave, moving changes its arrival time, and a seek invalidates the old sky.
export function thunderTrack(){
  const pending=[];
  let revision=null,last=null;
  function reset(){
    pending.length=0;
    last=revision=null;
  }
  function advance(frame,listener){
    if(!frame || frame.replay || !frame.storm){reset();return;}
    if(frame.revision!==revision){reset();revision=frame.revision;}
    if(!frame.playing)return;
    const {strike,time}=frame;
    if(strike){
      const at=strike.at+PERIOD*Math.round((time-strike.at)/PERIOD);
      if(at!==last){
        pending.push({...strike,at});
        last=at;
      }
    }
    for(let i=0;i<pending.length;i++){
      const wave=pending[i];
      const {at,distance}=thunderAt(wave,listener);
      if(time<at)continue;
      pending.splice(i--,1);
      if(distance<8500)return {...wave,distance,delay:at-wave.at};
    }
  }
  return {advance,reset};
}
