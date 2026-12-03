// Refresh the browser-native Taller modules used by the expedition. No runtime
// dependency on the studio checkout, its textures, or its reference photographs.
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const studio = pathToFileURL(resolve(process.argv[2] ?? '../taller-del-paramo') + '/lab/');
const destination = new URL('../experiments/flight/js/taller-boulders/', import.meta.url);
await mkdir(destination, {recursive:true});
for (const [file, name] of [
  ['rock-surface/rock.mjs', 'rock'],
  ['llaviucu-boulders/placement.mjs', 'placement'],
  ['llaviucu-boulders/growth.mjs', 'growth'],
  ['llaviucu-boulders/terrain.mjs', 'contact-meshes'],
]) {
  let body = await readFile(new URL(file, studio), 'utf8');
  if (name === 'contact-meshes') {
    // Only the contact vegetation belongs in Cajas. The studio's floor, lights
    // and texture loader belong to its comparison viewer.
    const start = body.indexOf('export function makeGrowthMeshes()');
    if (start === -1) throw Error('Taller contact mesh generator moved');
    body = body.slice(0,body.indexOf('\n\n')).replace('channel,groundAt,random','random') +
      '\n\n' + body.slice(start);
  }
  body = body.replaceAll('../rock-surface/rock.mjs', './rock.js')
    .replaceAll('../rock-surface/mineral-grain.mjs', '../mineral-grain.js')
    .replaceAll('../../vendor/three/three.module.js','../../vendor/three.module.js')
    .replaceAll('./placement.mjs', './placement.js').replaceAll('./growth.mjs','./growth.js');
  await writeFile(new URL(name + '.js',destination),
    '// Generated from Taller ' + file + ' by tools/sync-llaviucu-boulders.mjs.\n' + body);
}
