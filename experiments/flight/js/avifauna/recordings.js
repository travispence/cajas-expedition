import { GUIDE_IDS } from '../birds.js';

// Older xeno-canto excerpts carry the exact licence text in the manifest.
// Supply the corresponding link and the processing done in build-audio.py.
function existingCredit(c) {
  if (c.licenseUrl || !c.id?.startsWith('XC')) return c;
  const match=/^CC (BY(?:-NC)?-SA) ([34]\.0)$/.exec(c.license);
  if (!match) return c;
  const licenseUrl='https://creativecommons.org/licenses/'+match[1].toLowerCase()+'/'+match[2]+'/';
  return {...c,licenseUrl,edits:c.edits??'Excerpted, filtered and faded for the game. The clip retains its source license.'};
}

// Files remain lazy. The same credit and source IDs power spatial audio and
// notebook playback, including the existing jay, guan and lagoon recordings.
export function mergeRecordings(manifest,extra) {
  const birds={...manifest.birds};
  for (const [number,roles] of Object.entries(extra.birds)) {
    const id=GUIDE_IDS[number];
    if (id) birds[id]={...birds[id],...roles};
  }
  return {...manifest, birds, credits:[...manifest.credits.map(existingCredit),...extra.credits]};
}

// A phrase can be used for more than one action in the simulation. List
// each file just once in the notebook, with its primary listening cue.
const roles = {
  song:'Song',call:'Call',reply:'Reply',rasp:'Rasp',alarm:'Alarm',flight:'Flight',
  rattle:'Wing rattle',captive:'Captive bird',hiss:'Hiss',
};
export function notebookRecordings(manifest,id,base) {
  const bank=manifest?.birds[id]??manifest?.mammals?.[id];
  if (!bank) return [];
  const files=new Set(), clips=[];
  for (const [role,label] of Object.entries(roles)) {
    let number=0;
    for (const clip of bank[role]??[]) {
      if (files.has(clip.file)) continue;
      const credit=manifest.credits.find(c=>c.id===clip.source);
      if (!credit) continue;
      files.add(clip.file);
      const title=label+(bank[role].length>1?' '+(++number):'')+' · '+clip.duration.toFixed(1)+' s';
      clips.push({url:new URL(clip.file,base).href,file:clip.file,duration:clip.duration,credit,title,role});
    }
  }
  return clips;
}

export async function loadRecordings(base) {
  const load=async file=>{
    const res=await fetch(new URL(file,base));
    if (!res.ok) throw new Error('Sound catalog '+file+' ('+res.status+')');
    return res.json();
  };
  const [original,extra]=await Promise.all([load('manifest.json'),load('avifauna/catalog.json')
    .catch(()=>({birds:{},credits:[]}))]);
  return mergeRecordings(original,extra);
}
