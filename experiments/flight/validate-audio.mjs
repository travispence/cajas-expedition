// Check Flight World's sound assets: every clip in the manifest exists, has a
// credited source with a licence that allows trimming, and every species and
// ambient layer the engine uses has clips.
//   node experiments/flight/validate-audio.mjs
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { ORIGINAL_BIRDS, GUIDE_IDS } from './js/birds.js';
import { mergeRecordings } from './js/avifauna/recordings.js';
import { createFrogChorus } from './js/frogs.js';
import { footstepBank } from './js/footsteps.js';
import { POND, world } from './js/bird-valley.js';

const root = new URL('./data/audio/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8'));
const sources = JSON.parse(readFileSync(new URL('./audio-sources.json', import.meta.url), 'utf8'));
const failures = [];
const listed = new Set();
const extra=JSON.parse(readFileSync(new URL('avifauna/catalog.json',root),'utf8'));
const credited = new Map([...manifest.credits,...extra.credits].map(c => [c.id, c]));

function checkClip(clip, where, original=false) {
  listed.add(clip.file);
  try {
    const size = statSync(new URL(clip.file, root)).size;
    if (size < 1000) failures.push(`${where}: ${clip.file} is only ${size} bytes`);
  } catch { failures.push(`${where}: ${clip.file} is missing`); }
  if (!clip.source || (!original && !credited.has(clip.source))) failures.push(`${where}: ${clip.file} has no credit for ${clip.source}`);
  if (!(clip.duration > .05)) failures.push(`${where}: ${clip.file} has no duration`);
}
const boots=manifest.originals?.footsteps;
const fox=manifest.mammals?.culpeo?.call[0];
if(!fox || fox.source!==sources.mammals?.find(item=>item.species==='culpeo')?.id)
  failures.push('Missing culpeo call or mismatched source');
if(fox)checkClip(fox,'mammals/culpeo');
if (boots?.file !== footstepBank.file || boots?.duration !== footstepBank.duration ||
    boots?.source !== sources.originals?.footsteps?.source) failures.push('Missing or outdated boot sounds');
if (boots) checkClip(boots, 'footsteps', true);
const trailRoles = {'andean-guan':['call','rattle'],'turquoise-jay':['call','reply','rasp','alarm']};
for (const kind of [...ORIGINAL_BIRDS,...Object.keys(trailRoles)]) {
  const roles = manifest.birds[kind];
  if (!roles) { failures.push(`${kind}: no clips`); continue; }
  for (const role of trailRoles[kind] ?? ['call','alarm']) {
    if (!roles[role]?.length && (trailRoles[kind] || !roles.call?.length)) failures.push(`${kind}: no ${role} clips`);
  }
  for (const [role, clips] of Object.entries(roles)) for (const clip of clips) checkClip(clip, `${kind}/${role}`);
}
for(const item of sources.birds.filter(b=>trailRoles[b.species])){
  const credit=credited.get(item.id);
  if(!credit?.edits || credit.license!==item.license || credit.licenseUrl!==item.licenseUrl ||
      credit.author!==item.recordist || credit.page!==item.page || !item.licenseUrl?.startsWith('https://creativecommons.org/licenses/'))
    failures.push(`${item.id}: missing licence, credit or edit information`);
  for(const role of item.roles){
    const clips=manifest.birds[item.species]?.[role]?.filter(c=>c.source===item.id)??[];
    if(clips.length!==item.windows.length || clips.some((clip,i)=>
      Math.abs(clip.duration-(item.windows[i][1]-item.windows[i][0]))>.01 || clip.gain!==item.gain))
      failures.push(`${item.id}: ${role} clips do not match their listening selections`);
  }
}
for (const layer of ['wind', 'lake', 'stream', 'rain', 'thunder']) {
  if (!manifest.ambient[layer]?.length) failures.push(`ambient ${layer}: no clips`);
  for (const clip of manifest.ambient[layer] ?? []) checkClip(clip, `ambient/${layer}`);
}
for (const species of ['pristimantis', 'gastrotheca', 'hyloxalus']) {
  if (!manifest.frogs?.[species]?.length) failures.push(`frogs ${species}: no clips`);
  for (const clip of manifest.frogs?.[species] ?? []) checkClip(clip, `frogs/${species}`);
}
for (const [number,roles] of Object.entries(extra.birds)) {
  for(const [role,clips] of Object.entries(roles)) for(const clip of clips) checkClip(clip,'ETAPA '+number+'/'+role);
}
for (const credit of [...manifest.credits,...extra.credits]) {
  if (/\bND\b|-nd\b/i.test(credit.license)) failures.push(`${credit.id}: ${credit.license} forbids trimmed clips`);
  for (const key of ['author', 'license', 'page']) if (!credit[key]) failures.push(`${credit.id}: credit lacks ${key}`);
}
const sourceIds = new Set([...sources.birds, ...sources.ambient, ...(sources.frogs ?? []), ...(sources.mammals ?? [])].map(s => s.id));
for (const id of sourceIds) if (!credited.has(id)) failures.push(`${id}: listed in audio-sources.json but not built`);
const walk = (dir, prefix = '') => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(new URL(`${e.name}/`, dir), `${prefix}${e.name}/`) : e.name.endsWith('.mp3') ? [`${prefix}${e.name}`] : []);
const files = walk(root);
for (const file of files) if (!listed.has(file)) failures.push(`${file} is not in the manifest`);
const bytes = files.reduce((sum, file) => sum + statSync(new URL(file, root)).size, 0);

// Frog chorus: who calls in each light, and whether frogs hush near the hiker.
function chorusCalls(atmosphere, seconds = 120, observer = null) {
  const chorus = createFrogChorus(world), shore = { x: POND.x - POND.r - 3, y: 0, z: POND.z };
  const counts = {}, heard = new Set();
  for (let t = 0; t < seconds; t += .1) {
    for (const c of chorus.update(.1, { listener: shore, observer: observer?.(chorus) ?? { x: 1e6, z: 1e6 }, atmosphere })) {
      counts[c.species] = (counts[c.species] ?? 0) + 1; heard.add(c);
    }
  }
  return { counts, chorus, heard };
}
const night = chorusCalls('sky'), day = chorusCalls('daylight'), dusk = chorusCalls('golden'), mist = chorusCalls('mist');
if (!(night.counts.pristimantis > 60)) failures.push(`night: only ${night.counts.pristimantis ?? 0} rain-frog calls in two minutes`);
if (!(night.counts.gastrotheca > 3)) failures.push(`night: only ${night.counts.gastrotheca ?? 0} marsupial-frog calls`);
if (night.counts.hyloxalus) failures.push('night: rocket frogs should be quiet');
if (day.counts.pristimantis || day.counts.gastrotheca) failures.push('daylight: rain or marsupial frogs calling by day');
if (!(day.counts.hyloxalus > 0)) failures.push('daylight: no rocket frogs by the water');
if (!((dusk.counts.pristimantis ?? 0) < night.counts.pristimantis)) failures.push('golden hour should be quieter than night');
if (!(mist.counts.pristimantis > 0)) failures.push('mist: no rain frogs in the drizzle');
// Stand on one calling frog: it must go quiet for at least ten seconds.
{
  let target = null, lastCall = -Infinity, silentFor = 0;
  const chorus = createFrogChorus(world), shore = { x: POND.x - POND.r - 3, y: 0, z: POND.z };
  for (let t = 0; t < 60; t += .1) {
    if (!target) target = chorus.callers.find(c => c.species === 'pristimantis') ?? null;
    const calls = chorus.update(.1, { listener: shore, observer: target && t > 5 ? target : { x: 1e6, z: 1e6 }, atmosphere: 'sky' });
    if (target && t > 5 && calls.includes(target)) lastCall = t;
  }
  if (!target) failures.push('no rain frog near the shore to approach');
  else if (lastCall > 5.2) failures.push(`a rain frog kept calling ${(lastCall - 5).toFixed(1)} s after the hiker reached it`);
}
console.log(`Frog calls in two minutes by the pond: night ${JSON.stringify(night.counts)}, golden ${JSON.stringify(dusk.counts)}, mist ${JSON.stringify(mist.counts)}, daylight ${JSON.stringify(day.counts)}.`);

const bank=mergeRecordings(manifest,extra).birds;
for (const id of Object.values(GUIDE_IDS)) {
  if (!Object.values(bank[id]??{}).flat().length) failures.push(id+': no field recording');
}
const clips = Object.values(bank).flatMap(r => Object.values(r).flat());
console.log(`${new Set(clips.map(c => c.file)).size} bird clips for ${Object.keys(bank).length} species, ${Object.values(manifest.frogs ?? {}).flat().length} frog clips, ${Object.values(manifest.ambient).flat().length} ambient clips, ${(bytes / 1e6).toFixed(2)} MB, ${credited.size} credited sources.`);
if (failures.length) {
  console.error(`\n${failures.length} problem(s):\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('Sound asset checks passed.');
