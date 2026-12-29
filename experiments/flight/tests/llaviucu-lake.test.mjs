import test from 'node:test';
import assert from 'node:assert/strict';
import {lakeAnimals,lakePlants,lakeIds,lakeNotes} from '../js/llaviucu/lake-guide.js';
import {lakeLife,lakeFrame,idealZoom,maxZoom} from '../js/llaviucu/lake-transect.js';
import {species} from '../js/nature-guide.js';

test('Llaviucu links six illustrated discoveries with both existing fish records',()=>{
  assert.equal(lakeIds.length,8);
  const occupied=new Set();
  for(const item of [...lakeAnimals,...lakePlants]){
    const {area,id}=item;
    assert.equal(item.llaviucu,'lake');
    assert.equal(species.get(id).name,item.name);
    assert.equal(area.name,'llaviucu-lake');
    assert.ok(area.l>=0&&area.t>=0&&area.l+area.width<=1&&area.t+area.height<=1);
    occupied.add(area.t+'-'+area.l);
  }
  assert.equal(occupied.size,6);
  const seen=new Map(lakeIds.map(id=>[id,new Set()]));
  for(let i=0;i<500;i++){
    for(const p of lakeLife(i/30))if(p.behavior)seen.get(p.id).add(p.behavior);
  }
  for(const [id,observed] of seen){
    assert.match(lakeNotes[id][2],/^https:\/\//);
    const entry=species.get(id);
    if(entry.behaviors)assert.deepEqual(observed,new Set(entry.behaviors));
    if(entry.group==='animals')assert.equal(observed.size,2);
  }
});

test('all eight clues are photographable at their own physical scale across screen shapes',()=>{
  for(const [w,h] of [[1280,720],[340,310],[288,460],[1120,232]]){
    for(let tick=0;tick<90;tick++){
      const life=lakeLife(tick*.123);
      for(const p of life){
        const zoom=idealZoom(p);
        const {candidate,width}=lakeFrame(life,{x:p.x,y:p.y,zoom},w,h);
        assert.equal(candidate?.id,p.id);
        assert.equal(candidate.clear,true);
        assert.ok(width>p.w);
      }
    }
  }
});

test('a clipped profile, an empty view and a distant speck never count',()=>{
  const life=lakeLife(2.63);
  const focal=(x,y,zoom)=>lakeFrame(life,{x,y,zoom},768,500).candidate;
  assert.equal(focal(580,402,maxZoom),undefined);
  assert.equal(focal(life[0].x,life[0].y,12).clear,false);
  assert.equal(focal(760,324,18).clear,false);
  const flea=life.find(p=>p.id==='bosmina');
  assert.equal(focal(flea.x,flea.y,maxZoom).clear,false);
  assert.equal(focal(flea.x,flea.y,idealZoom(flea)).clear,true);
});
