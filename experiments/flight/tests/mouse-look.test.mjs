import test from 'node:test';
import assert from 'node:assert/strict';
import {createMouseLook} from '../js/mouse-look.js';
import {sanitizePreferences} from '../js/preferences.js';

const point=(clientX,clientY=42)=>({clientX,clientY});
test('fast and slow displays turn the same distance and settle without drift',()=>{
  for(const hz of [20,60,120,240]){
    const mouse=createMouseLook();
    let x=0,y=0,moves=0;
    const apply=(dx,dy)=>{x+=dx;y+=dy;moves++;};
    for(let i=0;i<=hz;i++){
      mouse.move('walk',point(250+i*320/hz,80-i*40/hz));
      mouse.flush('walk',1/hz,apply);
    }
    for(let i=0;i<hz;i++)mouse.flush('walk',1/hz,apply);
    assert.ok(Math.abs(x-320)<1e-7);
    assert.ok(Math.abs(y+40)<1e-7);
    const count=moves;
    mouse.flush('walk',1/hz,apply);
    assert.equal(moves,count);
  }
});

test('hover, pointer lock and focus changes never bridge the previous position',()=>{
  const mouse=createMouseLook(), turns=[];
  const apply=(x,y)=>turns.push([x,y]);
  mouse.move('walk',point(50));
  mouse.move('walk',point(180));
  mouse.reset();
  mouse.move('walk',point(500));
  mouse.flush('walk',.1,apply,true);
  mouse.move('walk',point(505));
  mouse.flush('photo',.1,apply,true);
  mouse.move('photo',point(950));
  mouse.move('photo',point(960,43));
  mouse.flush('photo',.1,apply,true);
  mouse.reset();
  mouse.move('flight',{movementX:-15,movementY:3},true);
  mouse.flush('flight',.1,apply,true);
  assert.deepEqual(turns,[[10,1],[-15,3]]);
});

test('mouse modes preserve previous choices and bound sensitivity',()=>{
  for (const [saved,mode] of [
    [{},'lock'], [{mouseLook:true},'lock'], [{mouseLook:false},'drag'],
    [{mouseLook:true,lockMouse:false},'follow'], [{mouseMode:'invalid'},'lock'],
  ]) assert.equal(sanitizePreferences(saved).mouseMode,mode);
  for(const mouseMode of ['lock','follow','drag'])
    assert.equal(sanitizePreferences({mouseMode}).mouseMode,mouseMode);
  for(const [input,want] of [[null,100],['invalid',100],[-10,25],[345,200],[75,75]])
    assert.equal(sanitizePreferences({mouseSensitivity:input}).mouseSensitivity,want);
});
