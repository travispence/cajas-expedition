// The shipping game's modules stay read-only. Only the offline baker uses Node.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = new URL('../../experiments/flight/',import.meta.url);
export const cache = process.env.VALLEY_CACHE ? pathToFileURL(process.env.VALLEY_CACHE+'/') : new URL('../cache/',import.meta.url);
await mkdir(cache,{recursive:true});
export const sources={};
export async function read(path) {
  const file = new URL(path,root);
  if(!file.href.startsWith(root.href)) throw Error('Expected an expedition input');
  const bytes=await readFile(file);
  sources[file.href.slice(root.href.length)]=createHash('sha256').update(bytes).digest('hex');
  return bytes;
}
export const json=async path=>JSON.parse(await read(path));
export const save=(name,bytes)=>writeFile(new URL(name,cache),bytes);
export const manifest=(name,data)=>save(name,JSON.stringify(data)+'\n');
globalThis.fetch=async url=>{
  if(url instanceof Request)url=url.url;
  if(new URL(url).protocol!=='file:') throw Error('Assets must be local');
  return new Response(await read(fileURLToPath(url)));
};
