// Sample the same ground that the fitted water mesh uses, in elevation metres.
import {readFile} from 'node:fs/promises';
import {text} from 'node:stream/consumers';
import {Scene} from '../../experiments/flight/vendor/three.module.js';
import {createWorld} from '../../experiments/flight/js/world.js';
globalThis.fetch = async url => new Response(await readFile(url));
const trails=JSON.parse(await readFile(new URL('../../experiments/flight/data/routes.json',import.meta.url)));
const world=await createWorld(new Scene(), {trailData:trails,withFieldSites:!process.argv.includes('--without-drainage'),osohuaycuPilot:process.argv.includes('--osohuaycu'),withPlantTextures:false});
const series=JSON.parse(await text(process.stdin));
process.stdout.write(JSON.stringify(series.map(line=>line.map(([x,z])=>
  Math.round((world.sampleBase(x,z)+world.baseElevation)*100)/100))));
