import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decodeSequence,readObservation,sampleSequence,positionAt,station,localTime,scenes,SIDE,DURATION} from '../js/satellite-weather.js';

const read=async name=>{
  const file=await readFile(new URL('../data/atmosphere/'+name+'.bin',import.meta.url));
  return file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength);
};
const list=JSON.parse(await readFile(new URL('../../../files.json',import.meta.url),'utf8'));
const eye={x:3135,y:919,z:-2250};
for(const name of Object.keys(scenes).filter(k=>k!=='recent')){
  test(name+' has three registered NOAA scans and a continuous replay',async()=>{
    assert.ok(list.includes('/experiments/flight/data/atmosphere/'+name+'.bin'));
    const sequence=decodeSequence(await read(name),name);
    const {meta,map,bytes,instants}=sequence;
    assert.deepEqual(meta.center,[2880,-2260]);
    assert.equal(map.image.width,SIDE);
    assert.equal(map.image.height,3*SIDE);
    for(const [i,frame] of meta.frames.entries()){
      assert.equal(positionAt(sequence,i*30).instant,instants[i]);
      assert.equal(localTime(instants[i]).length,5);
      const start=Date.parse(frame.start),end=Date.parse(frame.end);
      assert.ok(start<instants[i] && instants[i]<end);
      assert.ok(end-start>540000 && end-start<610000);
      assert.equal(Object.keys(frame.keys).length,5);
      for(const key of Object.values(frame.keys)){
        assert.match(key,/^ABI-L2-[A-Z0-9]+\/2025\/\d{3}\/\d{2}\/OR_ABI-L2-[A-Z0-9-]+_G19_s\d+_e\d+_c\d+\.nc$/);
      }
      let cloudy=0,valid=0;
      for(let z=80;z<120;z++)for(let x=80;x<120;x++){
        const {mask}=readObservation(bytes,i,x,z);
        if(mask!==null){valid++;if(mask>=2)cloudy++;}
      }
      assert.ok(valid>1400);
      assert.ok(Math.abs(100*cloudy/valid-frame.cloudPercent)<=.501);
    }
    assert.equal(positionAt(sequence,-1).instant,instants[0]);
    assert.equal(positionAt(sequence,DURATION+1).instant,instants[2]);
    const middle=sampleSequence(sequence,30,eye);
    assert.equal(middle.archive.instant,instants[1]);
    assert.ok(Math.abs(Math.hypot(...middle.sunVector)-1)<1e-6);
    assert.equal(middle.hail,0);
    assert.equal(middle.strike,null);
    assert.equal(middle.rain>0,name==='storm');
    assert.equal(middle.rainbow,0);
    const flight=sampleSequence(sequence,30,{x:7215,y:3000,z:3435});
    assert.deepEqual(flight.sunVector,middle.sunVector);
    assert.deepEqual(flight.archive,middle.archive);
    assert.equal(middle.archive.f,0);
    assert.deepEqual(sampleSequence(sequence,30,eye),middle);
    assert.ok(map.image.data.some((x,i)=>i%4===0 && x!==map.image.data[i+4*SIDE*SIDE] && i<4*SIDE*SIDE));
    sequence.dispose();
  });
}

test('the scanner rejects truncated and mislabeled replays',async()=>{
  const buffer=await read('sunset');
  assert.throws(()=>decodeSequence(buffer.slice(0,-1),'sunset'),/Incomplete/);
  assert.throws(()=>decodeSequence(buffer,'morning'),/Incomplete/);
  assert.throws(()=>decodeSequence(buffer,'constructor'),/Incomplete/);
});
test('missing pixels stay missing in the comparison',()=>{
  assert.deepEqual(readObservation(new Uint8Array(5).fill(255),0,0,0),
    {mask:null,height:null,visible:null,infrared:null,depth:null});
  assert.equal(readObservation(new Uint8Array([3,50,0,150,0]),0,0,0).height,4000);
});
test('the shore and summit follow local terrain and the storm flight stays below the bank',()=>{
  const ground={sampleHeight:()=>917};
  assert.equal(station('shore',ground).y,918.85);
  assert.ok(station('ridge',ground).y>917);
  assert.ok(station('clouds',ground,'storm').y<scenes.storm.base);
  assert.ok(station('clouds',ground,'ridge').y>scenes.ridge.top-3000);
});
