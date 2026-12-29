import test from 'node:test';
import assert from 'node:assert/strict';
import {Line3,Vector3} from '../vendor/three.module.js';
import {floraAnchors,makeValleyPlant,valleyFlora} from '../js/llaviucu/flora.js';
import {onStem,scaffold} from '../js/llaviucu/arbor-growth.js';
import {bearingLimb} from '../js/llaviucu/arbor-forks.js';

const stand=[155,526,897,1268];
const seeds=[...stand,...Array.from({length:48},(_,i)=>Math.imul(i,2654435761)>>>0)];

test('jigua and sarar branches keep their fork, toe span and outer envelope through the lens',()=>{
  const closest=new Vector3();
  for(const id of ['ocotea','weinmannia'])for(let state of seeds){
    const shape=valleyFlora.find(s=>s.id===id),contacts=floraAnchors(id);
    const frame=scaffold(shape,()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296));
    for(const [i,p] of contacts.perches.entries()){
      const phase=frame.a+i*2.4,sign=Math.sign(p.x);
      const seat=p.clone().add(new Vector3(0,-.019,0));
      const end=seat.clone().add(new Vector3(.08*sign,0,0));
      const elbow=contacts.forks[[1,0,2][i]].clone().add(new Vector3(0,-.047,0));
      const paths=[];
      for(const d of [1,2,3]){
        const tip=seat.clone().add(new Vector3(.28*sign,-.02-.053*Math.cos(phase*1.27),-.025+.052*Math.sin(phase*4.2)));
        const cluster=seat.clone().add(new Vector3(.36*sign,-.11-.063*Math.cos(phase*1.27),-.081));
        const path=[],radii=[],bend=new Vector3();
        bearingLimb(id,i,d,phase,frame.axes[0],path,radii,elbow,bend,seat,end,tip,cluster);
        assert.ok(path[0].distanceTo(onStem(frame.axes[0],path[0].y))<1e-9);
        assert.equal(path.length,radii.length);
        assert.ok(path.indexOf(elbow)>0&&path.indexOf(elbow)<path.indexOf(bend));
        assert.equal(path[path.indexOf(seat)+1],end);
        assert.equal(radii[path.indexOf(seat)],.019);
        assert.equal(seat.y+.019,p.y);
        for(let j=1;j<path.length;j++)assert.ok(path[j-1].distanceTo(path[j])>.001);
        // Check centreline turns up to the fixed toe. A coarse mesh can
        // use a shallower budget, but even there avoid a square elbow.
        for(let j=1;j<path.indexOf(seat);j++){
          const a=path[j].clone().sub(path[j-1]),b=path[j+1].clone().sub(path[j]);
          assert.ok(a.angleTo(b)*180/Math.PI<[0,63,55,40][d]);
        }
        if(d===1)path.push(cluster);
        paths[d]=path;
      }
      for(const d of [1,2]){
        const lines=paths[d].slice(1).map((b,j)=>new Line3(paths[d][j],b));
        for(const p of paths[3]){
          assert.ok(lines.some(l=>p.distanceTo(l.closestPointToPoint(p,true,closest))<(d===1?.071:.041)));
        }
      }
    }
  }
});

test('the woodland Miconia support keeps all fruit anchors and stays within its mesh budget',()=>{
  for(const seed of stand)for(const d of [0,1,2,3]){
    const a=makeValleyPlant('miconia',seed,d);
    const b=makeValleyPlant('miconia',seed,d,false,true);
    for(const key of ['fruit','forks','perches'])assert.deepEqual(a[key],b[key]);
    assert.ok(b.geometry.index.count<=a.geometry.index.count);
    if(d!==2)assert.deepEqual(b.geometry.attributes.position.array,a.geometry.attributes.position.array);
    for(const model of [a,b])model.geometry.dispose();
  }
});

// 774553834 and 2708983966 give particularly low shoulders on the
// short sarar. Check the space a bird occupies, not just the toe point.
test('the first crown arms leave room above each occupied perch',()=>{
  const nearest=new Vector3();
  for(const id of ['ocotea','weinmannia'])for(let state of [...seeds,774553834,2708983966]){
    const plant=valleyFlora.find(s=>s.id===id);
    const {axes,arms}=scaffold(plant,()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296));
    for(const {nodes,neck} of arms){
      const [start,...rest]=nodes;
      assert.ok(axes.some(axis=>onStem(axis,start.y).distanceTo(start)<1e-9));
      const path=[start,neck,...rest];
      for(const p of floraAnchors(id).perches){
        const body=p.clone().add(new Vector3(0,.13,0));
        for(let j=1;j<path.length;j++){
          new Line3(path[j-1],path[j]).closestPointToPoint(body,true,nearest);
          assert.ok(nearest.distanceTo(body)>.19);
        }
      }
    }
  }
});
