import * as THREE from '../vendor/three.module.js';

import { primaryCut } from './plant-cuts.js';
import { treasureChest } from './treasure-chest.js';

// Retain the original per-item save keys so existing grass collections carry over.
const key = 'cajas-grass-finds-v1';
const sources = {
  grass: {label:'Grass',chance:.32,items:[
    {id:'sun',name:'Sun coin',weight:42},
    {id:'lake',name:'Lake crystal',weight:30},
    {id:'plume',name:'Ember feather',weight:19},
    {id:'star',name:'Midnight star',weight:9},
  ]},
  bush: {label:'Bushes',chance:.43,items:[
    {id:'berry',name:'Ruby berry',weight:65},
    {id:'bloom',name:'Golden bloom',weight:35},
  ]},
  reed: {label:'Reeds',chance:.50,items:[
    {id:'pearl',name:'Moon pearl',weight:65},
    {id:'skimmer',name:'Dragonfly pin',weight:35},
  ]},
  tree: {label:'Trees',chance:.66,maxMisses:1,items:[
    {id:'amber',name:'Forest amber',weight:65},
    {id:'owl',name:'Carved owl',weight:35},
  ]},
  rock: {label:'Rocks',chance:.55,maxMisses:2,items:[
    {id:'emerald',name:'Emerald',weight:36},
    {id:'amethyst',name:'Amethyst',weight:30},
    {id:'gold',name:'Gold nugget',weight:22},
    {id:'fossil',name:'Spiral fossil',weight:12},
  ]},
  soil: {label:'Buried treasure',chance:.35,maxMisses:3,items:[
    {id:'chest',name:'Treasure chest',weight:20},
    {id:'compass',name:'Brass compass',weight:28},
    {id:'pot',name:'Painted pot',weight:34},
    {id:'ring',name:'Jeweled ring',weight:18},
  ]},
};
const keepsakes=Object.values(sources).flatMap(source=>source.items);

export function plantCollection(storage, random = Math.random) {
  const counts = keepsakes.map(()=>0);
  function read() {
    keepsakes.forEach(({id},i)=>{
      try {
        const n=Number(storage?.getItem(key+'-'+id));
        if(Number.isSafeInteger(n) && n>counts[i])counts[i]=n;
      } catch { /* Keep the current session's finds. */ }
    });
  }
  read();
  const progress=Object.fromEntries(Object.keys(sources).map(kind=>
    [kind,{misses:0,repeats:0,last:null}]));
  let cooldown=0, previous;
  function roll(hits,pose) {
    const first=primaryCut(hits);
    if(!first || (first.kind==='tree' && !first.felled) || (first.kind==='rock' && !first.smashed))return null;
    const kind=first.kind??'grass';
    // A boulder or a fresh hole already limits its own reward to one roll.
    if(cooldown>0 && kind!=='rock' && kind!=='soil' && (kind===previous || kind==='grass'))return null;
    const {chance,items,maxMisses}=sources[kind], state=progress[kind];
    const owned=item=>counts[keepsakes.indexOf(item)]>0;
    // Check other tabs before granting the introductory chest. Reloading
    // the player restores the ground, but never resets this first find.
    if(kind==='soil')read();
    const firstDig=kind==='soil' && !items.some(owned);
    const limit=maxMisses ?? (items.some(owned) ? 4 : 2);
    if(!firstDig && state.misses<limit && random()>=chance){state.misses++;return null;}
    if(kind!=='soil')read();
    const preferNew=state.repeats>=3 && !items.every(owned);
    const weights=items.map(item=>preferNew && owned(item) ? 0 :
      item.weight*(item===state.last ? .25 : 1));
    let choice=random()*weights.reduce((sum,n)=>sum+n,0);
    const item=firstDig ? items.find(i=>i.id==='chest') : items[weights.findIndex(n=>(choice-=n)<0)];
    const index=keepsakes.indexOf(item);
    state.last=item;
    state.misses=0;
    state.repeats=owned(item) ? state.repeats+1 : 0;
    previous=kind;
    cooldown=1.65;
    const count=++counts[index];
    try { storage?.setItem(key+'-'+item.id,String(count)); } catch { /* Session only. */ }

    const x=pose.x+Math.sin(pose.heading)*1.85, z=pose.z-Math.cos(pose.heading)*1.85;
    const distance=root=>(root.x-x)**2+(root.z-z)**2;
    const root=hits.reduce((best,next)=>next.kind===first.kind && distance(next)<distance(best)?next:best,first);
    return {item,index,count,root,distinct:counts.filter(Boolean).length};
  }
  return {
    roll,
    tick(dt){cooldown=Math.max(0,cooldown-dt);},
    counts:kind=>kind ? sources[kind].items.map(item=>counts[keepsakes.indexOf(item)]) : counts.slice(),
  };
}

// The guide, pickup notice and in-world models share these enamel patterns.
// Each layer is a coloured polygon in a 32-unit square, with Y pointing up.
function radial(n,r,inner=r) {
  return Array.from({length:n},(_,i)=>{
    const a=i*2*Math.PI/n, radius=i%2?inner:r;
    return [Math.sin(a)*radius,Math.cos(a)*radius];
  });
}
const disc = (x,y,r) => radial(12,r).map(([dx,dy])=>[x+dx,y+dy]);
const patterns = {
  chest:[
    ['#512219',[[-15,-12],[-16,6],[-11,12],[11,12],[16,6],[15,-12]]],
    ['#c46022',[[-14,2],[-14,6],[-10,10],[10,10],[14,6],[14,2]]],
    ['#ffbb39',[[-14,6],[-10,10],[10,10],[14,6]]],
    ['#a44c22',[[-13,0],[13,0],[13,-10],[-13,-10]]],
    ...[-1,1].map(s=>['#ffc84b',[[8,10],[11,10],[12,6],[11,-10],[8,-10]].map(([x,y])=>[x*s,y])]),
    ['#ffe274',[[-15,3],[15,3],[15,0],[-15,0]]],
    ['#ffb532',[[-5,4],[5,4],[4,-4],[0,-6],[-4,-4]]],
    ['#692c1d',disc(0,.5,2)],['#692c1d',[[0,1],[-1.5,-3],[1.5,-3]]],
    ['#fffbc0',[[-13,11],[-9,12],[-8,16],[-7,12],[-3,11],[-7,10],[-8,6],[-9,10]]],
  ],
  compass:[
    ['#d59a47',disc(0,12,4)],['#483524',disc(0,12,2)],
    ['#8e5128',disc(0,-1,14)],['#ffd471',disc(0,0,13)],['#255461',disc(0,0,11)],
    ['#70bac2',radial(16,10,3)],['#fff4c5',[[-6,-9],[-3,2],[3,-2]]],
    ['#fa5438',[[-3,2],[6,9],[3,-2]]],['#ffcd60',disc(0,0,2)],
  ],
  pot:[
    ['#663123',[[-9,14],[9,14],[7,8],[14,3],[13,-6],[7,-14],[-7,-14],[-13,-6],[-14,3],[-7,8]]],
    ['#cd602c',[[-6,11],[6,11],[5,7],[12,2],[11,-5],[6,-12],[-6,-12],[-11,-5],[-12,2],[-5,7]]],
    ['#ffaf60',[[-5,6],[2,6],[-2,-11],[-6,-11],[-11,0]]],
    ['#ffdb91',[[-10,14],[10,14],[10,11],[-10,11]]],
    ['#204955',[[-13,3],[13,3],[12,-5],[-12,-5]]],
    ...[-8,0,8].map(x=>['#71ead4',[[x,2],[x+3,-1],[x,-4],[x-3,-1]]]),
  ],
  ring:[
    ...Array.from({length:12},(_,i)=>{
      const p=(j,r)=>[Math.sin(j*Math.PI/6)*r,-3+Math.cos(j*Math.PI/6)*r];
      return [i<5?'#ffdc62':'#da8825',[p(i,12),p(i+1,12),p(i+1,8),p(i,8)]];
    }),
    ['#71305c',[[-11,10],[-6,15],[6,15],[11,10],[0,0]]],
    ['#f44776',[[-9,10],[-5,14],[5,14],[9,10],[0,2]]],
    ['#ffafb4',[[-9,10],[-5,14],[0,14],[-3,10],[0,2]]],
    ['#b81957',[[2,10],[9,10],[0,2]]],['#fff4e4',disc(-4,12,1.8)],
  ],
  emerald:[
    ['#084239',[[-16,5],[-8,14],[8,14],[16,5],[0,-15]]],
    ['#26e3a8',[[-15,5],[-8,13],[8,13],[15,5],[0,-13]]],
    ['#c7ffda',[[-15,5],[-8,13],[-5,5]]],['#04ab82',[[-5,5],[0,13],[6,5]]],
    ['#8affb9',[[6,5],[8,13],[15,5]]],['#048a70',[[-15,5],[-5,5],[0,-13]]],
    ['#075a5d',[[15,5],[6,5],[0,-13]]],['#6cffcc',[[-5,5],[6,5],[0,-13]]],
    ['#fffde8',[[-9,13],[-8,8],[-3,7],[-8,6],[-9,1],[-10,6],[-15,7],[-10,8]]],
  ],
  amethyst:[
    ['#432458',[[-10,-12],[-15,4],[-11,10],[-6,6],[-5,12],[1,16],[7,10],[7,5],[15,8],[15,-2],[8,-13],[0,-16]]],
    ['#b773f3',[[-9,-11],[-14,4],[-11,9],[-6,4],[-1,-12]]],
    ['#7958df',[[3,-13],[7,3],[14,7],[14,-2],[7,-12]]],
    ['#eeb3ff',[[7,3],[14,7],[10,-2],[6,-4]]],['#d593ff',[[-6,9],[1,15],[6,9],[6,-11],[0,-15],[-7,-12]]],
    ['#f9e6ff',[[-6,9],[1,15],[0,5],[-7,-12]]],['#b054ed',[[0,5],[6,9],[6,-11],[0,-15]]],
    ['#6839bb',[[-7,-12],[0,-6],[6,-11],[0,-15]]],['#692bb1',[[0,5],[6,9],[1,15]]],
  ],
  gold:[
    ['#783a12',[[-16,-6],[-13,6],[-4,8],[0,14],[10,13],[15,6],[13,-6],[5,-12],[-8,-13]]],
    ['#f69213',[[-15,-6],[-12,5],[-3,7],[1,13],[10,12],[14,6],[12,-6],[5,-11],[-8,-12]]],
    ['#ffdb3c',[[-3,7],[1,13],[10,12],[14,6],[7,2],[2,3]]],
    ['#fff9b6',[[1,13],[10,12],[6,9],[-3,7]]],['#b15417',[[2,3],[7,2],[12,-6],[5,-11],[-3,-8]]],
    ['#ffcc2b',[[-15,-6],[-12,5],[-3,7],[3,0],[-4,-8],[-10,-9]]],
    ['#fff582',[[-15,-6],[-12,5],[-3,7],[-8,1]]],['#ffbd20',[[7,2],[14,6],[12,-6]]],
  ],
  fossil:[
    ['#263b4a',[[-16,0],[-11,11],[2,15],[12,11],[16,0],[11,-11],[-4,-15],[-14,-9]]],
    ['#677a89',[[-15,0],[-10,10],[2,14],[11,10],[15,0],[9,-10],[-4,-13],[-13,-9]]],
    ['#3d4b5d',[[-15,0],[-5,-6],[15,0],[9,-10],[-4,-13],[-13,-9]]],
    ['#ffe2a4',[[13,-8],[7,-13],[-3,-11],[-10,-6],[-11,3],[-6,10],[2,12],[9,8],[11,1],[7,-5],[0,-7],[-5,-3],[-5,3],[-1,7],[5,6],[7,1],[4,-3],[-1,-3],[-2,1],[1,3],[3,1],[1,0],[3,-1],[5,2],[2,5],[-2,4],[-3,-1],[1,-5],[7,-3],[9,2],[5,8],[-3,8],[-8,3],[-7,-3],[-1,-7],[6,-8]]],
    ['#be8246',[[-5,-10],[-2,-7],[-3,-11]]],['#be8246',[[2,-12],[4,-8],[5,-12]]],
  ],
  berry:[
    ['#4e1631',disc(-5,-3,9)],['#bb2145',disc(-5,-3,8)],
    ['#661339',disc(5,-6,9)],['#f74455',disc(5,-5,7.7)],
    ['#ffb3a1',disc(3,-2,2.5)],['#ff818a',disc(-7,-1,2)],
    ['#144837',[[-15,14],[-4,13],[1,7],[9,13],[15,12],[12,5],[2,3],[0,0],[-2,5],[-10,6]]],
    ['#9ad552',[[-14,13],[-6,12],[0,6],[-8,8]]],['#5bb750',[[2,5],[8,11],[14,11],[11,7]]],
  ],
  bloom:[
    ['#ac4518',radial(20,16,8)],['#ffae20',radial(20,14,7)],
    ['#ffed7c',radial(20,12,5)],['#973924',radial(12,5.7)],
    ['#e96e16',radial(10,4)],['#ffeb8a',disc(-1,1,1.6)],
  ],
  pearl:[
    ['#154467',radial(20,14)],['#71dcdb',radial(20,13)],
    ['#8b99e0',disc(1,-1,11)],['#c2f7ef',disc(-2,2,10)],
    ['#fffdf3',disc(-5,5,4)],['#b7faff',[[5,-10],[10,-4],[10,0],[11,-5]]],
    ['#fffad4',[[9,16],[10,11],[15,10],[10,9],[9,4],[8,9],[3,10],[8,11]]],
  ],
  skimmer:[
    ...[-1,1].flatMap(sign=>[
      ['#168996',[[0,4],[11,12],[16,11],[14,6],[0,2]].map(([x,y])=>[x*sign,y])],
      ['#96fff5',[[1,4],[11,11],[15,11],[12,8]].map(([x,y])=>[x*sign,y])],
      ['#37c2d7',[[0,2],[12,1],[15,-3],[11,-5],[0,0]].map(([x,y])=>[x*sign,y])],
      ['#d4f8ff',[[0,1],[11,0],[13,-3]].map(([x,y])=>[x*sign,y])],
    ]),
    ['#58264f',[[-3,6],[3,6],[1,-15],[-1,-15]]],['#ff6c30',[[-2,5],[2,5],[0,-15]]],
    ['#ffba44',disc(0,7,3)],['#fcffe2',disc(-1,8,1)],
  ],
  amber:[
    ['#812d17',[[0,16],[11,5],[12,-6],[6,-14],[-6,-14],[-12,-6],[-11,3]]],
    ['#ff9822',[[0,14],[9,4],[10,-5],[5,-12],[-5,-12],[-10,-5],[-9,2]]],
    ['#ffdb55',[[0,14],[5,4],[0,1],[-10,-5],[-9,2]]],
    ['#d0510b',[[9,4],[10,-5],[5,-12],[-5,-12],[3,-8]]],
    ['#983919',[[-5,1],[2,-3],[4,5],[4,0],[2,-7],[0,-4]]],['#fff3bc',disc(-4,4,2.8)],
  ],
  owl:[
    ['#512e28',[[-13,15],[-5,11],[5,11],[13,15],[11,-6],[6,-14],[-6,-14],[-11,-6]]],
    ['#cd7542',[[-11,12],[-4,9],[4,9],[11,12],[9,-5],[4,-12],[-4,-12],[-9,-5]]],
    ['#ffca7a',[[-7,-3],[0,-5],[7,-3],[3,-12],[-3,-12]]],
    ...[-1,1].flatMap(sign=>[['#ffe397',disc(5*sign,4,5)],['#3d2131',disc(5*sign,4,2.7)],
      ['#ffffff',disc(5*sign-1,5,1)]]),
    ['#70352a',[[-3,1],[3,1],[0,-4]]],['#ffd64f',[[-2,1],[2,1],[0,-2]]],
  ],
  sun:[
    ['#603311',radial(16,15)],['#ffd674',radial(16,14)],
    ['#ab5614',radial(16,11.6)],['#ffe990',radial(16,11,6)],
    ['#ffaf2f',radial(12,5)],['#fff7cb',[[-12,6],[-6,12],[0,14],[-6,10]]],
  ],
  lake:[
    ['#123650',[[0,16],[10,3],[11,-5],[7,-12],[0,-15],[-7,-12],[-11,-5],[-10,3]]],
    ['#62f1ee',[[0,14],[9,2],[9,-5],[5,-11],[0,-13],[-5,-11],[-9,-5],[-9,2]]],
    ['#1886ba',[[0,14],[9,2],[9,-5],[5,-11],[0,-13],[3,-3]]],
    ['#285794',[[-9,-5],[3,-3],[9,-5],[0,-13]]],
    ['#dbffff',[[0,14],[-9,2],[-9,-5],[-5,1]]],
  ],
  plume:[
    ['#631e26',[[-11,-15],[-6,-6],[-6,3],[0,11],[12,15],[11,6],[8,0],[4,-4],[-4,-7]]],
    ['#f56036',[[-5,-6],[-5,3],[1,10],[11,14],[9,5],[5,3],[8,3],[3,-3]]],
    ['#ffaf4e',[[-5,3],[1,10],[11,14],[3,6],[-1,5],[0,3],[-5,-6]]],
    ['#ffefa9',[[-11,-14],[8,11],[-9,-14]]],
  ],
  star:[
    ['#491e68',radial(16,16,7)],['#fff2bf',radial(16,15,6)],
    ['#b680ff',radial(8,12,5)],['#7436bc',[[0,12],[0,0],[12,0],[5,5]]],
    ['#7436bc',[[0,-12],[0,0],[-12,0],[-5,-5]]],['#fffaff',radial(4,4)],
  ],
};

function icon(id) {
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','-16 -16 32 32');
  svg.setAttribute('aria-hidden','true');
  for(const [color,points] of patterns[id]) {
    const polygon=document.createElementNS(ns,'polygon');
    polygon.setAttribute('fill',color);
    polygon.setAttribute('points',points.map(([x,y])=>x+','+(-y)).join(' '));
    svg.append(polygon);
  }
  return svg;
}

function model(layers) {
  const vertices=[], colors=[], indices=[];
  layers.forEach(([hex,shape],i)=>{
    const color=new THREE.Color(hex), offset=vertices.length/3;
    const points=shape.map(([x,y])=>new THREE.Vector2(x,y));
    for(const p of points) {
      vertices.push(p.x/32,p.y/32,i*.009);
      colors.push(color.r,color.g,color.b);
    }
    for(const face of THREE.ShapeUtils.triangulateShape(points,[]))
      for(const index of face)indices.push(offset+index);
  });
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  return new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    vertexColors:true,side:THREE.DoubleSide,toneMapped:false,
  }));
}

export function createFieldFinds(parent, {reduced,notify,chime}) {
  let storage;
  try { storage=window.localStorage; } catch { /* Storage may be disabled. */ }
  const collection=plantCollection(storage);
  const list=document.getElementById('plant-keepsakes');
  function draw() {
    const counts=collection.counts();
    const distinct=counts.filter(Boolean).length;
    document.getElementById('plant-record').textContent='Field finds · '+distinct+' of '+keepsakes.length;
    document.getElementById('plant-progress').textContent=distinct===keepsakes.length
      ? 'Full set! '+counts.reduce((a,b)=>a+b)+' keepsakes collected.'
      : 'Your finds are saved in this browser.';
    list.replaceChildren(...Object.entries(sources).map(([kind,{label,items}])=>{
      const section=document.createElement('section'), heading=document.createElement('h4');
      const tally=collection.counts(kind);
      heading.textContent=label+' · '+tally.filter(Boolean).length+' of '+items.length;
      const rows=document.createElement('ul');
      section.dataset.plant=kind;
      for(const [i,{id,name}] of items.entries()){
        const row=document.createElement('li');
        const title=document.createElement('strong'), amount=document.createElement('span');
        title.textContent=tally[i]?name:'Unknown';
        amount.textContent=tally[i]?'× '+tally[i]:'';
        row.classList.toggle('found',!!tally[i]);
        row.append(icon(id),title,amount);
        rows.append(row);
      }
      section.append(heading,rows);
      return section;
    }));
  }
  draw();

  const group=new THREE.Group();
  group.name='Field keepsake';
  group.visible=false;
  parent.add(group);
  const chest=treasureChest();
  const items=keepsakes.map(item=>item.id==='chest' ? chest.group : model(patterns[item.id]));
  const glint=model([['#fff6ae',radial(8,16,4)]]);
  const sparks=Array.from({length:6},()=>glint.clone());
  group.add(...items,...sparks);
  const target=new THREE.Vector3(), focus=new THREE.Vector3();
  let current=null, age=0;

  function reveal(hits,pose) {
    const find=collection.roll(hits,pose);
    if(!find)return;
    draw();
    current={...find,pose};
    group.visible=false;
    const wait=find.root.kind==='tree' ? find.root.duration*.9 : find.root.kind==='soil' ? .16 : 0;
    age=-find.root.delay-(reduced ? 0 : wait);
    items.forEach((mesh,i)=>mesh.visible=i===find.index);
    return find.item;
  }
  function frame(dt,player,camera,first,active) {
    if(!active) {
      group.visible=false;
      current=null;
      return;
    }
    collection.tick(dt);
    if(!current)return;
    const {item,index,root,count,distinct}=current;
    age+=dt;
    if(age<0)return;
    if(!current.announced && age>=.26) {
      current.announced=true;
      chime(index%4+2,count===1);
      const suffix=count>1 ? ' × '+count : distinct===keepsakes.length ? ' · Set complete!' :
        ' · '+distinct+' of '+keepsakes.length;
      notify(item.name+suffix,icon(item.id));
    }
    if(age>=1.22) {group.visible=false;current=null;return;}
    if(reduced)return;
    group.visible=true;
    // Spring up from the cut root, then draw the keepsake toward the walker.
    const rise=Math.min(1,age/.43), pull=THREE.MathUtils.smoothstep(age,.56,1.22);
    group.position.set(root.x,root.y+.18+1.11*rise*(2-rise)+.15*Math.sin(Math.PI*rise),root.z);
    // A walker covers the blade's reach in half a second. Carry the rising
    // find with them so even a sprint cannot put it behind the near plane.
    const {pose}=current;
    const carry=THREE.MathUtils.smoothstep(age,0,.18);
    group.position.x+=(player.x-pose.x)*carry;
    group.position.z+=(player.z-pose.z)*carry;
    group.position.y+=(player.y-1.85-pose.y)*carry;
    if(first) {
      focus.set(.08,.10+.25*Math.sin(rise*Math.PI),-1.72).applyQuaternion(camera.quaternion).add(camera.position);
      group.position.lerp(focus,THREE.MathUtils.smoothstep(age,.035,.4));
      target.set(.18,-.19,-.84).applyQuaternion(camera.quaternion).add(camera.position);
    } else target.set(player.x,player.y-.55,player.z);
    group.position.lerp(target,pull);
    group.quaternion.copy(camera.quaternion);
    const treasure=items[index]===chest.group;
    if(treasure)chest.open(age);
    items[index].rotation.y=(treasure ? .33 : .53)*Math.sin(age*8);
    items[index].rotation.z=.1*Math.sin(age*5);
    const scale=(first ? .36 : .60)*(treasure?1.22:1)*Math.min(1,rise*3)*(1-pull);
    group.scale.setScalar(scale);
    sparks.forEach((spark,i)=>{
      const angle=i*Math.PI/3+age*.82, radius=.46+rise*.36;
      spark.position.set(Math.cos(angle)*radius,Math.sin(angle)*radius,.06);
      spark.scale.setScalar(.17*(1-pull)*(.65+.35*Math.sin(i*4+age*15)));
    });
  }
  return {reveal,frame,counts:collection.counts};
}
