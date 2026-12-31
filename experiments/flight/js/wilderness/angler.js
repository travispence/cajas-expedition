import {clamp} from '../motion.js';
import {fish,lures} from '../fishing/round.js';

// Both the log and the rod grade the length shown to the player in cm.
export const troutLevels=['Easy','Sport','Trophy'];
export const sizeGrade=cm=>cm<40?0:cm<50?1:2;
export const turnsLabel=n=>Number.isInteger(n) && n>0?n+(n===1?' turn':' turns'):'';

export function catchHighlight({length,turns},previous){
  const longest=previous.length && previous.every(r=>length>r.length);
  return [turnsLabel(turns),longest?'Longest in your log':'In your backpack log'].filter(Boolean).join(' · ');
}

export const logKey='cajas-angler-log-v1';
let session=null;
export const anglerLogSaved=()=>!session;

// Resolve the game's wind along and across the cast. Keep the tackle
// separate so changes in light and weather do not reset the outing.
export function conditions(place,heading,sky,grass=false) {
  return {place,...fishingWeather(place,heading,sky),grass,lure:grass?2:0,count:0};
}

export function fishingWeather(place,heading=0,sky) {
  const {hour=12,rainHere=0,wind,lakeTime}=sky??{};
  const light=hour<5.5 || hour>=19?'night':hour<8?'dawn':hour>=16.5?'dusk':'day';
  const rising=light==='dawn'||light==='dusk'||(rainHere>.05 && rainHere<.44);
  const exposure=place.includes('Luspa')?1.28:place.includes('Llaviucu')?.62:1;
  const speed=clamp(wind?.speed??0,0,20)*exposure;
  const crosswind=wind?((wind.x??0)*Math.cos(heading)+(wind.z??0)*Math.sin(heading))*speed:0;
  const tailwind=wind?((wind.x??0)*Math.sin(heading)-(wind.z??0)*Math.cos(heading))*speed:0;
  const squall=rainHere>.84 || sky?.hailHere>.15;
  return {hour,light,lakeTime,rising,squall,crosswind,tailwind,wind:clamp(crosswind/15,-1,1),rain:rainHere>.1};
}
// Fictional feeding windows, independent of the lake survey. Use the
// basin and the Free Explore clock across banks and boats. A standalone
// simulation without that clock advances on its own school time.
export function feedingAt(a,lake,time){
  const basin=lake?.sourceId??Math.round(lake?.worldY??0);
  const phase=((a.lakeTime??time)+basin*17+Math.floor(a.hour)*3)%82;
  if(a.squall)return 'quiet';
  if(a.light==='night')return phase<27?'quiet':'slow';
  if(a.rising)return 'feeding';
  if(phase<11)return 'quiet';
  return phase>67?'feeding':'steady';
}

export function readAnglerLog(){
  if(session)return session;
  try{
    const items=JSON.parse(localStorage.getItem(logKey));
    if(Array.isArray(items))return items.filter(r=>r && Object.hasOwn(fish,r.kind) &&
      Number.isInteger(r.length) && r.length>0 && r.length<100 && typeof r.place==='string' &&
      typeof r.light==='string' && lures.includes(r.lure)).slice(0,30);
  }catch{}
  return [];
}
export function recordCatch(s,previous=readAnglerLog()){
  const a=s.angler;
  const entry={kind:s.kind,length:s.length,place:a.place,light:a.light,rain:a.rain,
    lure:lures[a.lure],precise:s.precise,turns:s.turns};
  if(Number.isFinite(s.cast?.range))entry.range=Math.round(s.cast.range*10)/10;
  const catches=[entry,...previous].slice(0,30);
  try{localStorage.setItem(logKey,JSON.stringify(catches));session=null;return true;}
  catch{session=catches;return false;}
}
