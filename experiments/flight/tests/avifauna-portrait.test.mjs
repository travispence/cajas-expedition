import test from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE_IDS } from '../js/birds.js';
import { drawBirdPortrait } from '../js/avifauna/portrait.js';

// Node only supplies the two Canvas operations needed for a blit. The actual
// projection, pose, visibility, depth, shading and antialiasing all run here.
function portrait(id, options, width=104, height=66) {
  const canvas = {
    width, height,
    getContext(kind) { assert.equal(kind,'2d'); return this; },
    createImageData(w,h) {
      assert.equal(w,width);
      assert.equal(h,height);
      return {width,height,data:new Uint8ClampedArray(w*h*4)};
    },
    putImageData(frame,x,y) {
      assert.equal(x,0);
      assert.equal(y,0);
      this.data = frame.data;
    }
  };
  assert.equal(drawBirdPortrait(canvas,id,options),true,id);
  const {data} = canvas;
  let ink=0, edge=0;
  const colors = new Set();
  for (let k=0;k<data.length;k+=4) {
    if (!data[k+3]) continue;
    ink++;
    const x = (k/4)%width, y = Math.floor(k/4/width);
    if (!x || !y || x===width-1 || y===height-1) edge++;
    colors.add((data[k]<<16) | (data[k+1]<<8) | data[k+2]);
  }
  assert.equal(edge,0,id+' clipped');
  assert.ok(ink>width*height*.015,id+' empty');
  assert.ok(colors.size>8,id+' unshaded');
  return data;
}

test('all ETAPA entries draw a shaded, transparent, uncropped notebook portrait', () => {
  assert.equal(Object.keys(GUIDE_IDS).length,145);
  for (const id of Object.values(GUIDE_IDS)) portrait(id);
});

test('rotating and returning to a pose preserves its colors and silhouette', () => {
  const id='paramo-seedeater';
  const draw=options=>portrait(id,options,180,112);
  const initial=draw();
  const changed=next=>initial.some((value,i)=>value!==next[i]);
  assert.ok(changed(draw({angle:1.4})));
  assert.ok(!changed(draw()));
  assert.ok(changed(draw({variant:1})));
  assert.ok(changed(draw({flying:true})));
  assert.ok(!changed(draw()));
});

test('special rigs and the hovering metaltail also work in flight and in detail', () => {
  for (const id of ['condor','andean-guan','turquoise-jay','metaltail']) {
    const rest=portrait(id,{},380,230);
    const flight=portrait(id,{flying:true},380,230);
    assert.ok(rest.some((value,i)=>value!==flight[i]),id);
  }
  portrait('tawny-antpitta',{angle:-.3},600,360);
});

test('invalid notebook subjects, views and missing canvas contexts fail gracefully', () => {
  const canvas={width:180,height:112,getContext(){return null;}};
  for (const id of ['condor','toString','unknown','']) assert.equal(drawBirdPortrait(canvas,id),false);
  assert.equal(drawBirdPortrait(null,'finch'),false);
  assert.equal(drawBirdPortrait({...canvas,width:0},'finch'),false);
  assert.equal(drawBirdPortrait(canvas,'finch',{angle:NaN}),false);
});
