import test from 'node:test';
import assert from 'node:assert/strict';
import { Line3, Ray, Vector3, Triangle } from '../vendor/three.module.js';
import { makeValleyPlant, valleyFlora, floraAnchors } from '../js/llaviucu/flora.js';
import { chuquiraga } from '../js/illincocha/flowers.js';

function valid(geometry,limit,label){
  const vertices=geometry.attributes.position.count;
  assert.ok(geometry.index.count>0 && geometry.index.count%3===0,label);
  assert.ok(geometry.index.count/3<=limit,label+' '+geometry.index.count/3);
  assert.ok(geometry.index.array.every(i=>i<vertices),label);
  for(const buffer of Object.values(geometry.attributes)){
    assert.equal(buffer.count,vertices,label);
    assert.ok(buffer.array.every(Number.isFinite),label);
  }
}

test('the optical plant tier adds real surface detail within one specimen budget',()=>{
  for(const {id,kind} of valleyFlora){
    if(kind==='tree'||kind==='log')continue;
    for(const seed of [155,526]){
      const close=makeValleyPlant(id,seed,2);
      const {geometry,...contacts}=makeValleyPlant(id,seed,3);
      assert.deepEqual(contacts,floraAnchors(id));
      assert.ok(geometry.index.count>close.geometry.index.count,id+' lost its close model');
      const featured=['passiflora','baccharis','gynoxys-corymbs'].includes(id);
      valid(geometry,featured?40000:20000,id+' '+seed);
      geometry.dispose();close.geometry.dispose();
    }
  }
});

function verticalHits(g,x,y,z){
  const ray=new Ray(new Vector3(x,y+.03,z),new Vector3(0,-1,0));
  const hit=new Vector3(),tri=new Triangle(),heights=[];
  const points=g.attributes.position;
  for(let i=0;i<g.index.count;i+=3){
    tri.a.fromBufferAttribute(points,g.index.array[i]);
    tri.b.fromBufferAttribute(points,g.index.array[i+1]);
    tri.c.fromBufferAttribute(points,g.index.array[i+2]);
    if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit))heights.push(hit.y-y);
  }
  return heights;
}

test('Piper supports a foot across the painted midrib, and Baccharis supports the visitor above its disc',()=>{
  const {geometry:g,perches:[p]}=makeValleyPlant('piper',155,3);
  // Sample above the rotated host midrib and near each margin in
  // world metres, independently of the shared formula used by the rig.
  for(let i=-5;i<=5;i++)for(let j=-3;j<=3;j++){
    const a=i*.0075,b=j*(i===5?.005:.006);
    const expected=-.001-.885*a*a+.177*Math.abs(b);
    const hits=verticalHits(g,p.x-.191003*a+.981589*b,p.y,p.z+.981589*a+.191003*b);
    assert.ok(Math.abs(Math.max(...hits)-expected)<.00016,'support '+[i,j]);
  }
  const {geometry,flowers:[q]}=makeValleyPlant('baccharis',155,3);
  for(const [x,z] of [[.0001,0],[.004,.003],[-.006,.002],[.003,-.007]]){
    const h=Math.max(...verticalHits(geometry,q.x+x,q.y,q.z+z));
    assert.ok(h>.007&&h<.013,'landing height '+h);
  }
  geometry.dispose();g.dispose();
});

test('all 112 original Chuquiraga targets remain identical between Canvas, walking and optics',()=>{
  for(let seed=51;seed<=58;seed++){
    const walking=chuquiraga(seed);
    const {perch,flowers}=walking;
    assert.equal(flowers.length,14);
    if(seed===51)assert.deepEqual(flowers[0].toArray(),[-.2185298521537636,1.0493217811565845,.14530798887075796]);
    if(seed===58)assert.deepEqual(flowers[13].toArray(),[-.14435463992746309,.9816840104055592,.1697572953918032]);
    for(const [model,budget] of [[walking,16000],[chuquiraga(seed,true),1400],[chuquiraga(seed,false,true),35000]]){
      assert.deepEqual(model.flowers,flowers);
      assert.deepEqual(model.perch,perch);
      valid(model.geometry,budget,'Chuquiraga '+seed);
      model.geometry.dispose();
    }
  }
});

test('both variants of the cushion and its companion fit the low walking allowance together',async()=>{
  const {wetlandPlant}=await import('../js/montane/wetland.js');
  for(const i of [0,1]){
    const mat=wetlandPlant('plantago-rigida',i),tuft=wetlandPlant('firmoss',1-i);
    assert.ok((mat.index.count+tuft.index.count)/3<=40000);
    for(const g of [mat,tuft]){
      assert.ok(g.boundingBox.min.y<0);
      assert.ok(g.boundingBox.max.y<.25);
      g.dispose();
    }
  }
});

test('the swordbill lookout supports both feet within one millimetre at the inspected perch',()=>{
  for(const d of [1,2,3])for(const seed of [155,526]){
    const {geometry:g,perches:[p]}=makeValleyPlant('passiflora',seed,d);
    for(const t of [-.012,-.006,0,.006,.012]){
      const hits=verticalHits(g,p.x+.95*t,p.y,p.z+.32*t);
      assert.ok(Math.abs(Math.max(...hits))<.001,'perch crest at '+t+' level '+d);
    }
    g.dispose();
  }
});

test('the swordbill’s supporting crown retains all 162 insertions and tips through the lens',()=>{
  const stamp=(p,i)=>[p.getX(i),p.getY(i),p.getZ(i)].join('/');
  for(const seed of [155,526]){
    const walk=makeValleyPlant('passiflora',seed,2).geometry;
    const fine=makeValleyPlant('passiflora',seed,3).geometry;
    const points=walk.attributes.position,standing=new Set();
    for(let i=0;i<points.count;i++)standing.add(stamp(points,i));
    const {position,uv}=fine.attributes;
    let bases=0,tips=0,spurs=0;
    const styles=new Set();
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i),v=uv.getY(i);
      if(u< -5 || u> -4 || v<1.5)continue;
      const rank=Math.floor((v+.5)*.5);
      styles.add(rank);
      const t=v-2*rank;
      assert.ok(t>=0 && t<=1);
      if(t!==0&&t!==1)continue;
      assert.equal(u,-4.5);
      if(!standing.has(stamp(position,i)))spurs++;
      else if(t===0)bases++;
      else tips++;
    }
    // Only the three woody spurs by the flowers gain a pair of
    // new blades each. Their end points have no walking counterpart.
    assert.deepEqual([bases,tips,spurs],[162,162,12]);
    assert.equal(styles.size,7);
    walk.dispose();fine.dispose();
  }
});

test('all three passionflower tubes retain the probing axis on subsequent visits',async()=>{
  const {passionVine}=await import('../js/llaviucu/flora-bloom.js');
  const {plantMesh}=await import('../js/illincocha/plant-mesh.js');
  const anchors=floraAnchors('passiflora');
  for(const detail of [2,3])for(const seed of [155,526,6891]){
    let state=seed;
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const m=plantMesh(random),point=m.vertex;
    const rings=anchors.flowers.map(()=>[]);
    m.vertex=(p,colour,...rest)=>{
      for(const [j,f] of anchors.flowers.entries()){
        if(Math.abs(p.y-f.y-.105)<.003&&Math.abs(p.z-f.z+.034)<.006&&Math.abs(p.x-f.x)<.007){
          rings[j].push(p);
        }
      }
      return point(p,colour,...rest);
    };
    passionVine(m,{},anchors,random,detail,false);
    for(const [j,points] of rings.entries()){
      // A tube section is a closed ring. Its centroid gives an independent
      // measurement of the insertion axis, without using a pigment code.
      const n=detail===3?16:8;
      const centres=[];
      for(let k=0;k<=points.length-n;k++){
        const row=points.slice(k,k+n);
        const c=row.reduce((sum,p)=>sum.add(p),new Vector3()).divideScalar(n);
        if(row.every(p=>Math.abs(c.distanceTo(p)-.0049)<1e-7))centres.push(c);
      }
      assert.equal(centres.length,1);
      const axis=centres[0].sub(anchors.flowers[j]);
      assert.ok(Math.abs(axis.x)<=.0015);
      assert.ok(Math.abs(axis.y-.105)<1e-6&&Math.abs(axis.z+.034)<1e-6);
    }
  }
});

test('omitting the shoot atlas on software keeps every solid stem, flower and folded leaf in place',()=>{
  for(const seed of [155,526])for(const detail of [2,3]){
    const build=software=>makeValleyPlant('passiflora',seed,detail,software).geometry;
    const full=build(false),solid=build(true);
    const {uv,position,color}=full.attributes;
    const match=solid.attributes;
    let n=0;
    for(let i=0;i<uv.count;i++){
      if(uv.getX(i)>=4)continue;
      for(let c=0;c<3;c++){
        assert.equal(position.array[i*3+c],match.position.array[n*3+c]);
        assert.equal(color.array[i*3+c],match.color.array[n*3+c]);
      }
      n++;
    }
    assert.equal(uv.count-n,9*3*4);
    assert.equal(n,match.position.count);
    assert.equal((full.index.count-solid.index.count)/3,9*3*2);
    full.dispose();solid.dispose();
  }
});

test('distant shrub shoots follow their seven stems without solid green screens under magnification',()=>{
  for(const {kind,id} of valleyFlora){
    if(kind!=='shrub')continue;
    const {geometry,flowers}=makeValleyPlant(id,155,0);
    const software=makeValleyPlant(id,155,0,true).geometry;
    const {uv,position}=geometry.attributes;
    const cards=[];
    for(let i=0;i<uv.count;i++){
      if(uv.getX(i)>=4)cards.push(new Vector3().fromBufferAttribute(position,i));
      assert.ok(software.attributes.uv.getX(i)<4);
    }
    assert.equal(software.index.count,geometry.index.count);
    assert.equal(cards.length,4*flowers.length);
    for(const [j,p] of flowers.entries()){
      const [a,b,c,d]=cards.slice(4*j,4*j+4);
      const root=new Vector3(0,-.055,0),axis=p.clone().sub(root);
      // Each painted stem leaves the foot of its tile at 26 / 448.
      const start=a.lerp(b,.5).lerp(c.lerp(d,.5),26/448);
      const t=start.clone().sub(root).dot(axis)/axis.lengthSq();
      assert.ok(t>0&&t<1);
      assert.ok(start.distanceTo(root.addScaledVector(axis,t))<1e-6,id);
    }
    geometry.dispose();software.dispose();
  }
});

// Sample a real mesh of each support at the coil centreline. The tendril
// must touch the bark or stay within 0.2 mm of it throughout both turns.
test('every flowering leader grows from the climber and winds around its own support',async()=>{
  const {passionVine}=await import('../js/llaviucu/flora-bloom.js');
  const {plantMesh}=await import('../js/illincocha/plant-mesh.js');
  const anchors=floraAnchors('passiflora');
  const face=new Triangle(),point=new Vector3();
  for(let state of [155,526,6891,1852]){
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const m=plantMesh(random),draw=m.branch,coils=[],leaders=[],wood=[];
    let runner;
    m.branch=(path,radii,color,sides)=>{
      if(radii[0]===.0056)runner=path;
      if(radii[0]===.013){
        const support=plantMesh(()=>.5);
        support.branch(path,radii,color,sides);
        wood.push(support.geometry());
      }
      if(radii[0]===.005&&radii.at(-1)===.002)leaders.push(path);
      if(radii[0]===.00095)coils.push({path,radii});
      draw(path,radii,color,sides);
    };
    passionVine(m,{},anchors,random,3,false);
    assert.equal(leaders.length,3);
    assert.equal(wood.length,3);
    assert.equal(coils.length,6);
    for(const [j,stem] of leaders.entries()){
      assert.ok(runner.some(p=>p.distanceTo(stem[0])<1e-8));
      const g=wood[j],v=g.attributes.position,index=g.index.array;
      const pair=coils.slice(j*2,j*2+2);
      for(const {path} of pair)assert.ok(stem.some(p=>p.distanceTo(path[0])<1e-8));
      const {path,radii}=pair[0];
      let close=0;
      for(let k=Math.floor(path.length/4);k<path.length;k++){
        let nearest=Infinity;
        for(let n=0;n<index.length;n+=3){
          face.a.fromBufferAttribute(v,index[n]);
          face.b.fromBufferAttribute(v,index[n+1]);
          face.c.fromBufferAttribute(v,index[n+2]);
          const dist=face.closestPointToPoint(path[k],point).distanceTo(path[k]);
          nearest=Math.min(nearest,dist);
        }
        assert.ok(nearest<radii[k]+.0002,'tendril separates at '+j+' / '+k);
        if(nearest<radii[k])close++;
      }
      assert.ok(close>=path.length/3,'too few touches on the wood');
      g.dispose();
    }
  }
});

test('orchid spike, pedicels and bloom centres meet at every inspected flower',async()=>{
  const {orchid}=await import('../js/llaviucu/botany-epiphytes.js');
  const {plantMesh}=await import('../js/illincocha/plant-mesh.js');
  const anchors=floraAnchors('orchid');
  for(let state of [155,526,5699,7403]){
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const m=plantMesh(random),draw=m.branch;
    const stems=[];
    m.branch=(path,...args)=>{stems.push(path);draw(path,...args);};
    orchid(m,anchors,random,3);
    const geometry=m.geometry();
    const {position,uv}=geometry.attributes;
    const q=new Vector3();
    for(const p of anchors.flowers){
      const pedicel=stems.find(s=>s.at(-1).distanceTo(p)<1e-8);
      assert.ok(pedicel);
      assert.ok(stems.some(s=>s!==pedicel&&s.some(v=>v.distanceTo(pedicel[0])<1e-8)));
      let petals=0;
      for(let i=0;i<position.count;i++)if(uv.getX(i)===-3&&q.fromBufferAttribute(position,i).distanceTo(p)<.00001)petals++;
      assert.ok(petals>=6,'missing perianth at '+p.toArray());
    }
    geometry.dispose();
  }
});

test('all seven Baccharis crowns support the bee at the original 25 floret openings',async()=>{
  const {compositeTip}=await import('../js/llaviucu/flora-bloom.js');
  for(const seed of [155,526,6891]){
    const {geometry,flowers}=makeValleyPlant('baccharis',seed,3);
    const {position,uv}=geometry.attributes;
    const levels=new Map();
    for(let i=0;i<uv.count;i++)if(uv.getX(i)===-3){
      const p=new Vector3().fromBufferAttribute(position,i);
      if(!levels.has(p.y))levels.set(p.y,[]);
      levels.get(p.y).push(p);
    }
    for(const head of flowers)for(let j=0;j<25;j++){
      const a=j*2.4,r=.0108*1.05*Math.sqrt((j+.5)/25);
      const expected=new Vector3(r*Math.cos(a),.0099+.0011*Math.cos(j*37),r*Math.sin(a));
      assert.ok(expected.distanceTo(compositeTip(j))<1e-12);
      const tip=expected.add(head);
      const rim=(levels.get(Math.fround(tip.y))??[]).filter(p=>Math.abs(p.distanceTo(tip)-.00112)<1e-7);
      assert.equal(rim.length,5,'Each bee target needs all five edges');
      const centre=rim.reduce((a,b)=>a.add(b),new Vector3()).divideScalar(5);
      assert.ok(centre.distanceTo(tip)<1e-7);
      // Apothem to circumradius brackets the near-side grasp at 0.99 mm.
      for(const [i,v] of rim.entries()){
        const midpoint=v.clone().lerp(rim[(i+1)%rim.length],.5);
        assert.ok(midpoint.distanceTo(tip)<.00099&&v.distanceTo(tip)>.00099);
      }
    }
    geometry.dispose();
  }
});

test('the Gynoxys lateral clears the flowers at both nearby levels',async()=>{
  const {shrub}=await import('../js/llaviucu/flora-bloom.js');
  const {plantMesh}=await import('../js/illincocha/plant-mesh.js');
  const id='gynoxys-corymbs',plant=valleyFlora.find(p=>p.id===id);
  const positions=floraAnchors(id),head=positions.flowers[0];
  const gap=(a,b)=>new Line3(a,b).closestPointToPoint(head,true,new Vector3()).distanceTo(head);
  let original;
  for(const level of [2,3]){
    let state=155;
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const m=plantMesh(random),draw=m.branch;
    let found=false;
    m.branch=(path,radii,...args)=>{
      if(radii[0]===.0046&&gap(path[0],path.at(-1))<.022){
        found=true;
        for(let i=1;i<path.length;i++)assert.ok(gap(path[i-1],path[i])>.060);
        original??=path;
        assert.deepEqual(path,original);
      }
      draw(path,radii,...args);
    };
    shrub(m,plant,positions,random,level,false);
    assert.ok(found,'missing the shoot crossing the first flower');
  }
});
