import {forestTree} from '../../experiments/flight/js/montane/trees.js';
import * as stand from '../../experiments/flight/llaviucu/forest.js';
const {forestSites,trail}=stand;
import {sediment} from '../../experiments/flight/js/rock-habitat.js';
import {randomStream,radial,v} from '../../experiments/flight/js/montane/mesh.js';
import {makeLandscape,crestX} from '../../experiments/flight/llaviucu/landscape.js';
import {read,json,manifest,sources} from './assets.mjs';
const ground=makeLandscape(await json('llaviucu/terrain.json'));
const sites=forestSites(ground);
await read('llaviucu/forest.js');
await read('llaviucu/landscape.js');
console.log(sites.length,'field-walk sites');
const t=sites.find(s=>s.host==='bromeliad')??sites[0];
const host=forestTree(t.variant).trunkAt(.38).multiplyScalar(t.size)
  .applyAxisAngle(v(0,1,0),t.turn).add(radial(-.84,.196));
const tank=[t.x+host.x,t.y+140+host.y-.08,t.z+host.z];
// Preserve the field walk's original seeded erratics and sorted gravel.
const stones=[],roll=randomStream(13612);
for(let i=0;i<17*73+55*4;i++)roll();
for(let k=0;k<174;k++){
  const z=(roll()-.5)*167,x=crestX(z)+(roll()+roll()-1)*27;
  if(ground.channel(x,z).edge<8)continue;
  stones.push([x,z,.40+1.2*roll()**2,roll()*6,.20+.22*roll(),.78+.25*roll(),.85+.36*roll()]);
}
for(let k=0;k<58;k++){
  const x=-245+roll()*185,z=-25+roll()*139;
  if(ground.channel(x,z).edge<12||Math.hypot(x+160,z-64)<20)continue;
  stones.push([x,z,.25+.59*roll(),roll()*6,.18+.21*roll(),.76+.28*roll(),1]);
}
const gravel=[];
for(let k=0;k<1600;k++){
  const i=Math.floor(roll()*(ground.barRows.length-1)),cross=roll();
  const [x,z]=ground.barPoint(i,roll(),cross);
  const {diameter,burial,light}=sediment(cross,roll());
  gravel.push([x,z,diameter,roll()*6,burial,light,.72+.68*roll()]);
}
for(const file of ['llaviucu/erratic.webp','llaviucu/streambed.webp','js/rock-habitat.js'])await read(file);
await manifest('forest.json',{sites,sources,gravel,stones,trail:stand.tread??[...trail,[-155,109],[-161,76],[-160,62]],tank});
