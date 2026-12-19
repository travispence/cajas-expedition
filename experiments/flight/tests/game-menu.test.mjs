import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bearingOffset} from '../js/hud-compass.js';
import {landscape} from '../js/menu-art.js';
import {lessons, simulations} from '../js/menu-lessons.js';
import {loadPreferences, savePreferences, sanitizePreferences} from '../js/preferences.js';

const markup = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ids = new Set([...markup.matchAll(/\sid="([^"]+)"/g)].map(match=>match[1]));

test('each guide can teach all three input methods and launch its activity', () => {
  for(const lesson of lessons){
    assert.ok(lesson.steps.length,lesson.id);
    for(const step of lesson.steps){
      assert.equal(step.length,4);
      for(const mode of ['lock','follow','drag'])
        assert.ok(step.every(key=>(typeof key==='function' ? key(mode) : key).trim()),lesson.id);
    }
    if(lesson.target.startsWith('?')){
      const params = new URLSearchParams(lesson.target);
      assert.ok(params.has('atlas') || params.has('watch'),lesson.target);
    }else assert.ok(ids.has(lesson.target),lesson.target);
  }
  for(const sim of simulations)assert.ok(ids.has('sim-'+sim.id),sim.id);
  for(const item of [...simulations,...lessons]){
    const svg=landscape(item.art);
    assert.match(svg,/^<svg /);
    assert.doesNotMatch(svg,/undefined|NaN|Infinity|<image|<script/);
  }
});

test('the compass takes the short turn across north and handles negative angles', () => {
  assert.equal(bearingOffset(357,2),5);
  assert.equal(bearingOffset(2,357),-5);
  assert.equal(bearingOffset(350,-10),0);
  assert.equal(bearingOffset(182,-170),8);
  assert.equal(Math.abs(bearingOffset(0,180)),180);
});

test('older saves get the standard HUD, and layout and scale persist independently', () => {
  const old = sanitizePreferences({labels:false,walkPace:4});
  assert.equal(old.compactHud,false);
  assert.equal(old.compassStrip,true);
  const storage = {setItem(key,value){this[key]=value;},getItem(key){return this[key];}};
  assert.ok(savePreferences({...old,compactHud:true,compassStrip:false}, storage));
  assert.deepEqual(loadPreferences(storage),{...old,compactHud:true,compassStrip:false});
  assert.equal(sanitizePreferences({compactHud:'false'}).compactHud,false);
});
