import test from 'node:test';
import assert from 'node:assert/strict';
import { Ray, Triangle, Vector3 } from '../vendor/three.module.js';
import { floraAnchors, makeValleyPlant, llaviucuPlants, valleyFlora } from '../js/llaviucu/flora.js';
import { journalPlants, notebookPlant, showsFlowers } from '../botanical/plants.js';
import { stops } from '../js/llaviucu/site.js';

test('each field subject has one plant page and the same visible flower state',()=>{
  const fresh=new Set(llaviucuPlants.map(p=>p.id));
  assert.equal(fresh.size,24);
  assert.equal(valleyFlora.length,31);
  for(const plant of valleyFlora){
    const {id,name,flowers,kind,shared,source,place,evidence}=plant;
    if(kind==='log'){
      assert.equal(notebookPlant('plant:'+id),undefined);
      continue;
    }
    assert.equal(journalPlants.filter(p=>p.id===id).length,1,id);
    assert.equal(notebookPlant('plant:'+id).name,name);
    assert.equal(showsFlowers(id),flowers,id);
    assert.equal(floraAnchors(id).flowers.length>0,flowers,id);
    assert.ok(stops[plant.llaviucu],id);
    assert.ok(place&&source[0]&&/^https:\/\//.test(source[1]),id);
    assert.ok(['local','regional','inferred'].includes(evidence));
    assert.equal(shared,!fresh.has(id));
    if(!shared){
      assert.ok(plant.hint&&plant.hint!==plant.mark&&plant.title,id);
      assert.ok(!plant.hint.includes(name),id);
    }
  }
  assert.equal(valleyFlora.find(p=>p.id==='passiflora').evidence,'inferred');
});

test('all models fit each detail budget, with solid Canvas foliage and no invalid attributes',()=>{
  for(const software of [false,true])for(const p of valleyFlora){
    for(const d of [0,1,2]){
      const {geometry:g}=makeValleyPlant(p.id,155,d,software);
      const label=p.id+' '+d+' '+(software?'Canvas':'WebGL');
      const count=g.attributes.position.count;
      assert.ok(g.index.count>0&&g.index.count/3<=[100,1000,6000][d],label+' '+g.index.count/3+' triangles');
      assert.ok(g.index.array.every(i=>i<count),label);
      for(const name of ['position','color','uv','normal']){
        assert.equal(g.attributes[name].count,count,label);
        assert.ok(g.attributes[name].array.every(Number.isFinite),label);
      }
      if(software){
        const uv=g.attributes.uv;
        for(let i=0;i<uv.count;i++){
          const u=uv.getX(i);
          assert.ok(u<0||u>.125,label+' has a leaf texture card');
        }
      }
      assert.ok(g.boundingSphere.radius>0,label);
      g.dispose();
    }
  }
});

function separation(g,point){
  let closest=Infinity;
  const t=new Triangle(),hit=new Vector3();
  for(let j=0;j<g.index.count;j+=3){
    t.a.fromBufferAttribute(g.attributes.position,g.index.array[j]);
    t.b.fromBufferAttribute(g.attributes.position,g.index.array[j+1]);
    t.c.fromBufferAttribute(g.attributes.position,g.index.array[j+2]);
    t.closestPointToPoint(point,hit);
    closest=Math.min(closest,point.distanceTo(hit));
    if(closest<.0005)break;
  }
  return closest;
}

test('living contacts stay on real surfaces when zooming or changing tree variant',()=>{
  for(const {id} of valleyFlora){
    const expected=floraAnchors(id);
    for(const [seed,detail,software] of [[155,1,true],[155,2,false],[526,2,false]]){
      const {geometry,...actual}=makeValleyPlant(id,seed,detail,software);
      assert.deepEqual(actual,expected);
      for(const [type,points] of Object.entries(actual))for(const point of points){
        const distance=separation(geometry,point);
        assert.ok(distance<.016,id+' '+type+' '+detail+' is '+distance+' m away');
      }
      geometry.dispose();
    }
  }
  const first=makeValleyPlant('miconia',155,2).geometry;
  const next=makeValleyPlant('miconia',155,2).geometry;
  assert.deepEqual(first.attributes.position.array,next.attributes.position.array);
  assert.notDeepEqual(first.attributes.position.array,makeValleyPlant('miconia',526,2).geometry.attributes.position.array);
});

// Regression for interleaved midrib geometry punching wedges out of the
// Piper leaf. Probe the blade between veins from directly above the frog.
test('the stream leaf is continuous beneath and around the frog',()=>{
  const ray=new Ray(new Vector3(),new Vector3(0,-1,0)),hit=new Vector3(),t=new Triangle();
  for(const d of [1,2]){
    const {geometry:g,perches:[p]}=makeValleyPlant('piper',155,d);
    const points=g.attributes.position;
    // The old 147 × 96 mm test rectangle is larger than the new
    // 130 × 50 mm blade. Follow its oblique midrib over 119 points,
    // including both sides of the frog and the narrowing apex.
    const width=[13,16,18,20,21,22,23,23,23,22,21,20,19,17,13,8,4];
    for(let i=-8;i<=8;i++)for(let j=-3;j<=3;j++){
      const a=i*.0065,b=j*width[i+8]/3000;
      ray.origin.set(p.x-.191003*a+.981589*b,p.y+.08,p.z+.981589*a+.191003*b);
      let solid=false;
      for(let k=0;k<g.index.count;k+=3){
        t.a.fromBufferAttribute(points,g.index.array[k]);
        t.b.fromBufferAttribute(points,g.index.array[k+1]);
        t.c.fromBufferAttribute(points,g.index.array[k+2]);
        if(ray.intersectTriangle(t.a,t.b,t.c,false,hit)&&Math.abs(hit.y-p.y)<.022){
          solid=true;
          break;
        }
      }
      assert.ok(solid,'missing blade at '+[d,i,j]);
    }
    g.dispose();
  }
});
