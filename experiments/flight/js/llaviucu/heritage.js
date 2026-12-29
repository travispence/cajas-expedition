// Four mapped footprints on a sloping terrace. The openings, wall heights,
// broken balcony and pier joinery are interpretations. See llaviucu-geography.md.
import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial} from '../../vendor/three.module.js';
import {brewery,pier} from './geography.js';

// Translate the mapped pier along its own axis onto the fitted IGM bank.
// Keep its bearing and length. The water plane continues beneath the deck.
const [[x0,z0],[x1,z1]]=pier;
const span=Math.hypot(x1-x0,z1-z0),dx=(x1-x0)/span,dz=(z1-z0)/span;
export const landing={x:x0+15.4,z:z0+28.6,dx,dz,span};
const width=1.04;
export function onPier(x,z){
  const a=x-landing.x,b=z-landing.z;
  if(a< -1 || a>8 || b< -1 || b>14)return false;
  const d=dx*a+dz*b;
  return d>=0 && d<=span && Math.abs(dx*b-dz*a)<=width;
}

function masonry(){
  const vertices=[],colours=[],indices=[],c=new Color();
  function face(ink,a,b,p,q,light=1){
    const i=vertices.length/3;
    vertices.push(...a,...b,...p,...q);
    c.set(ink).multiplyScalar(light);
    for(let k=0;k<4;k++)colours.push(c.r,c.g,c.b);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  function along(x,z,ux,uz){
    const pt=(u,v,w)=>[x+ux*u-uz*w,v,z+uz*u+ux*w];
    // Local coordinates are length along face, height, outward depth.
    function box(ink,a,b,lo,hi,back,front){
      if(hi<=lo || b<=a)return;
      const m=pt(a,lo,front),n=pt(b,lo,front),o=pt(b,hi,front),p=pt(a,hi,front);
      const e=pt(a,lo,back),f=pt(b,lo,back),g=pt(b,hi,back),h=pt(a,hi,back);
      face(ink,m,n,o,p);face(ink,f,e,h,g,.8);
      face(ink,e,m,p,h,.66);face(ink,n,f,g,o,.72);
      face(ink,p,o,g,h,1.16);face(ink,m,e,f,n,.42);
    }
    return {pt,box};
  }
  function mesh(name,material){
    const geo=new BufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new Float32BufferAttribute(colours,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const m=new Mesh(geo,material);
    m.name=name;m.receiveShadow=true;
    return m;
  }
  return {face,along,mesh};
}

function buildPier(level,material){
  const wood=masonry();
  const {box}=wood.along(landing.x,landing.z,dx,dz);
  for(const side of [-1,1]){
    const w=side*.87;
    box(0x61442d,0,span,level-.30,level-.095,w-.08,w+.08);
    for(let i=0;i<=5;i++){
      const u=.35+(span-.7)*i/5;
      box(0x674e39,u-.09,u+.09,level-1.6,level+.32,w-.09,w+.09);
      box(0x9b835b,u-.1,u+.1,level+.32,level+.36,w-.1,w+.1);
    }
  }
  for(let i=0;i<60;i++){
    const u=span*i/60;
    box([0xb39063,0x98734d,0xa98865,0x997955,0xa8875f][i%5],u,u+span/60-.014,level-.11,level,-width,width);
  }
  return wood.mesh('Llaviucu · north pier',material);
}

// Both the collision segments and the drawn slabs follow these same bays.
// Gaps through the walls are wide enough to walk back out from inside.
function walls(world){
  const runs=[];
  for(const [k,{outline,levels}] of brewery.entries()){
    const heights=outline.map(([x,z])=>world.sampleBase(x,z));
    const floor=Math.min(...heights)+[.68,.56,.34,.48][k];
    for(const [j,[x,z]] of outline.entries()){
      const [a,b]=outline[(j+1)%outline.length];
      const len=Math.hypot(a-x,b-z),ux=(a-x)/len,uz=(b-z)/len;
      const n=Math.max(1,Math.round(len/(k===3?3.75:3.2)));
      for(let i=0;i<n;i++){
        const start=i*len/n,end=(i+1)*len/n;
        const mid=(start+end)/2;
        const gap=(j===0 || (k===0 && j===4)) && i===Math.floor(n/2);
        const ground=world.sampleBase(x+mid*ux,z+mid*uz);
        const lo=floor+Math.max(0,Math.floor((ground-floor+.48)/2.85))*2.85;
        const hi=floor+(levels===2?5.95:k===0?3.65:k===2?2.18:2.46);
        // Three surviving brick caps on the north elevation support a
        // flycatcher. Use the same top even with reduced surface detail.
        const cap=k===0 && j===4 && [1,4,6].includes(i)?hi-.12*(i%3):undefined;
        runs.push({k,x,z,ux,uz,start,end,lo,hi,ground,gap,cap});
      }
    }
  }
  return runs;
}

function buildHouse(runs,k,material,compact){
  const shell=masonry(),detail=masonry();
  let seed=k+71;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const choose=palette=>palette[Math.floor(rand()*palette.length)];
  const brick=[0xb36b46,0xa15d42,0x864831,0xb07659,0x975138],stone=[0x756857,0x827262,0x645543];
  for(const r of runs){
    if(r.k!==k)continue;
    const {x,z,ux,uz,start,end,lo,hi,ground,gap}=r;
    const {box}=shell.along(x,z,ux,uz),{pt,box:trim}=detail.along(x,z,ux,uz);
    const center=(start+end)/2,split=gap?.91:.57;
    const lintel=lo+2.39,sill=lo+.87;
    const base=Math.min(lo,ground+.5);
    const crown=r.cap??hi-.12*Math.floor(rand()*(k<2?4:8));
    const worn=r.cap===undefined && (crown<lintel+.25 || (rand()<.13 && !gap));
    function slab(a,b,l,h,stones=false){
      if(l>=h)return;
      box(stones?0x817260:0xb07a58,a,b,l,h,-.2,.2);
      // Weathered patches on the exposed elevation. The silhouette and
      // all openings remain the same after the detail mesh drops away.
      const step=stones?.26:.126;
      const wide=stones?.54:.32;
      const plaster=rand();
      for(let j=0;l+(j+1)*step<h;j++){
        const row=l+j*step;
        if(row<ground-.55 || (compact && j%2))continue;
        for(let u=a-(j%2)*wide*.5;u<b;u+=wide){
          const left=Math.max(a,u)+.009,right=Math.min(u+wide,b)-.009;
          if(right-left<.055)continue;
          const lime=!stones && plaster+.32*Math.sin(3*u+1.7*row)+.35*rand()>.97;
          if(!lime && rand()<(compact?.72:.34))continue;
          const ink=lime?choose([0xd5be98,0xe1cda4,0xc3ab85]):choose(stones?stone:brick);
          const depth=lime?.217:.211;
          detail.face(ink,pt(left,row,depth),pt(right,row,depth),
            pt(right,row+step-.014,depth),pt(left,row+step-.012,depth));
        }
      }
    }
    function column(a,b){
      slab(a,b,ground-1,base,true);
      const top=worn?Math.max(ground+.42,crown-.13*Math.floor(rand()*8)):crown;
      slab(a,b,base,top);
      if(top>base)box(choose([0x706840,0x894d33,0x845239]),a-.015,b+.015,top,top+.095,-.225,.225);
    }
    column(start-.018,center-split);column(center+split,end+.018);
    if(!gap){
      slab(center-split,center+split,ground-1,base,true);
      slab(center-split,center+split,base,Math.min(crown,sill));
    }
    if(worn)continue;
    const a=center-split,b=center+split;
    const jamb=(low,high)=>{
      trim(0x583c24,a-.12,b+.12,high-.13,high,-.2,.245);
      if(!gap)trim(0x88704e,a-.1,b+.1,low-.095,low+.025,-.2,.28);
      for(const edge of [a,b])trim(0x674128,edge-.045,edge+.045,low,high-.125,.12,.23);
    };
    jamb(gap?base:sill,lintel);
    const upper=k===1 && crown>lintel+2.7;
    slab(a,b,lintel,upper?sill+2.85:crown);
    if(upper){
      jamb(sill+2.85,lintel+2.85);slab(a,b,lintel+2.85,crown);
      for(const edge of [a,b])trim(0x654328,edge-.08,edge+.08,lo+2.7,lo+2.9,-.42,1.1+rand()*.45);
      if(rand()<.7)trim(0x806344,a-.2,b+.13,lo+2.9,lo+3,.3,1.1);
    }
    // Fronds hanging over a sill, with the stem rooted in the masonry.
    if(rand()<.56)for(let i=0;i<7;i++){
      const u=a+rand()*.2-.1,v=lintel+.05,w=.25,drop=.22+rand()*.74;
      const side=rand()-.5;
      detail.face(choose([0x4a5a24,0x859443,0x587034]),pt(u,v,w),pt(u+side*.5-.066,v+.13,.44),
        pt(u+side,v-drop,.56+rand()*.24),pt(u+side*.5+.058,v+.12,.42));
    }
  }
  const name='Llaviucu · hacienda '+brewery[k].id;
  return [shell.mesh(name,material),detail.mesh(name+' · brick and timber',material)];
}

export function createHeritage(world,compact){
  const group=new Group();
  group.name='Llaviucu · built heritage';
  const level=world.sampleWaterLevel(landing.x+dx*span,landing.z+dz*span)+.68;
  const runs=walls(world);
  const lookouts=runs.filter(r=>r.cap!==undefined).map(({x,z,ux,uz,start,cap},i)=>({
    kind:'masonry',x:x+ux*(start+.45)-uz*.19,z:z+uz*(start+.45)+ux*.19,y:cap+.095,
    heading:i===1?1.25:-1.08,crown:i,
  }));
  // Start with the seat in the middle of the wall.
  lookouts.unshift(lookouts.splice(1,1)[0]);
  let deck,material;
  const blocks=[];
  function blocksWalk(x,z,tx,tz){
    if(tx<11087 || tx>11189 || tz<4879 || tz>4918)return false;
    for(const {x:a,z:b,ux,uz,start,end,gap} of runs){
      const forward=(tx-a)*ux+(tz-b)*uz;
      if(forward<start-.24 || forward>end+.24 || (gap && Math.abs(forward-(start+end)/2)<.67))continue;
      const d=(tz-b)*ux-(tx-a)*uz;
      if(Math.abs(d)<.43 && Math.abs(d)<Math.abs((z-b)*ux-(x-a)*uz))return true;
    }
    return false;
  }
  function update(eye){
    const nearDeck=(eye.x-11448)**2+(eye.z-4610)**2<420**2;
    const nearHouses=(eye.x-11143)**2+(eye.z-4894)**2<640**2;
    group.visible=nearDeck || nearHouses;
    if(!group.visible)return;
    material??=world.lightPlants(new MeshBasicMaterial({vertexColors:true,side:DoubleSide}),{facets:true,leaf:0});
    if(nearDeck && !deck && Number.isFinite(level)){
      deck=buildPier(level,material);group.add(deck);
    }
    if(deck)deck.visible=nearDeck;
    if(nearHouses && !blocks.length)for(const [i,{outline}] of brewery.entries()){
      const [body,detail]=buildHouse(runs,i,material,compact);
      blocks.push({body,detail,center:outline[0]});
      group.add(body,detail);
    }
    for(const {body,detail,center:[x,z]} of blocks){
      body.visible=nearHouses;
      detail.visible=nearHouses && (eye.x-x)**2+(eye.z-z)**2<(compact?48:97)**2;
    }
  }
  return {group,lookouts,update,blocks:blocksWalk,deckAt:(x,z)=>onPier(x,z) && Number.isFinite(level)?level:undefined};
}
