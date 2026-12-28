// From the repository root, run node experiments/flight/tools/bird-inventory.mjs
// Use --check to compare the documentation with the live catalogs.
import {readFile,writeFile} from 'node:fs/promises';
import {SPECIES} from '../js/birds.js';
import {birdGuide} from '../js/avifauna/guide.js';
import {ranges} from '../js/avifauna/ranges.js';
import {mergeRecordings} from '../js/avifauna/recordings.js';

const file=new URL('../../../docs/gameplay/ETAPA-BIRD-PLAN.csv',import.meta.url);
const parse=async name=>JSON.parse(await readFile(new URL('../data/audio/'+name,import.meta.url),'utf8'));
const {birds}=mergeRecordings(await parse('manifest.json'),await parse('avifauna/catalog.json'));
const quote=value=>/[",\n]/.test(value) ? '"'+String(value).replaceAll('"','""')+'"' : value;
const rows=[['number','game_id','english','spanish','scientific','guide_name_2012','printed_page','guide_habitats',
  'guide_min_m','guide_max_m','named_site_notes_pp44_49','simulated_habitat','sim_min_m','sim_max_m','sector',
  'activity','months','model_variants','audio_clips','source_ids','audio_use']];
for(const b of birdGuide) {
  const [historical,lo,hi,codes]=ranges[b.number];
  const clips=Object.values(birds[b.id]).flat();
  const ids=[...new Set(clips.map(c=>c.source))];
  rows.push([b.number,b.id,b.name,b.local,b.latin,historical,b.page,codes,lo,hi,b.sites.join('|'),
    b.habitat,b.min,b.max,b.sector??'',b.nocturnal?'Dusk':'Day or dusk',b.months?.join('|')??'',
    SPECIES[b.id]?.variants?.length??1,clips.length,ids.join('|'),[6,8].includes(b.number)?'Notebook only':'Field and notebook']);
}
const text=rows.map(row=>row.map(quote).join(',')).join('\n')+'\n';
if(process.argv.includes('--check')){
  if (text!==await readFile(file,'utf8')) throw Error('Bird inventory is out of date.');
} else await writeFile(file,text);
console.log('Checked '+(rows.length-1)+' bird entries.');
