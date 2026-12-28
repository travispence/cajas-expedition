import {clamp} from '../motion.js';
import {lures} from '../fishing/round.js';

export const logKey='cajas-angler-log-v1';
let session=null;
export const anglerLogSaved=()=>!session;

// Illustrative feeding windows and crosswind. Only the direction of the
// current sky and the bearing of the selected bank affect the cast.
export function conditions(place,heading,sky,grass=false) {
  const {hour=12,rainHere=0,wind}=sky??{};
  const light=hour<5.5 || hour>=19?'night':hour<8?'dawn':hour>=16.5?'dusk':'day';
  const rising=light==='dawn'||light==='dusk'||(rainHere>.05 && rainHere<.44);
  const exposure=place.includes('Luspa')?1.28:place.includes('Llaviucu')?.62:1;
  const cross=wind?(wind.x*Math.cos(heading)+wind.z*Math.sin(heading))*(wind.speed??0):0;
  return {place,light,rising,wind:clamp(cross*exposure/15,-1,1),rain:rainHere>.1,
    range:exposure,grass,lure:grass?2:0,rod:0,power:0,count:0,wariness:[0,0]};
}
export function readAnglerLog(){
  if(session)return session;
  try{
    const items=JSON.parse(localStorage.getItem(logKey));
    if(Array.isArray(items))return items.filter(r=>r && ['rainbow','brown'].includes(r.kind) &&
      Number.isInteger(r.length) && r.length>0 && r.length<100 && typeof r.place==='string' &&
      typeof r.light==='string' && lures.includes(r.lure)).slice(0,30);
  }catch{}
  return [];
}
export function recordCatch(s){
  const a=s.angler;
  const entry={kind:s.kind,length:s.length,place:a.place,light:a.light,rain:a.rain,lure:lures[a.lure],precise:s.precise};
  const catches=[entry,...readAnglerLog()].slice(0,30);
  try{localStorage.setItem(logKey,JSON.stringify(catches));session=null;return true;}
  catch{session=catches;return false;}
}
