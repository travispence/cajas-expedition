import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Triangle} from '../vendor/three.module.js';
import {makeValleyPlant} from '../js/llaviucu/flora.js';

// Allow room for the moving animal beside the rotated midrib. Use the
// real triangles, including both adjacent shoots and their petioles.
const room=new Box3();
room.min.set(-.041,-.005,-.022);
room.max.set(.042,.034,.022);

test('outside shoots leave space above the occupied Piper leaf',()=>{
  const tri=new Triangle();
  const wide=Number(process.env.PIPER_SEEDS??0);
  const seeds=wide?Array.from({length:wide},(_,i)=>i<2?[155,526][i]:i<50?i:Math.imul(i,12931457)>>>0):
    [155,526,3,6,16,19,49,750024506,762955963,1668157953,3801848358];
  for(const seed of seeds){
    const {geometry,perches:[p]}=makeValleyPlant('piper',seed,3);
    const {position,uv}=geometry.attributes;
    const {array}=geometry.index;
    function local(v,i){
      const x=position.getX(i)-p.x,z=position.getZ(i)-p.z;
      return v.set(-.191003*x+.981589*z,position.getY(i)-p.y,.981589*x+.191003*z);
    }
    let host=0,adjacent=0;
    for(let i=0;i<array.length;i+=3){
      const k=array[i];
      // The occupied blade has negative V. Its neighbours use the
      // same tissue coordinates with an offset for individual variation.
      if(uv.getX(k)<-5.5){
        if(uv.getY(k)<0){host++;continue;}
        adjacent++;
      }
      local(tri.a,k);local(tri.b,array[i+1]);local(tri.c,array[i+2]);
      if(room.intersectsTriangle(tri))assert.fail('Obstruction in seed '+seed+' at triangle '+i/3);
    }
    assert.ok(host>0 && adjacent>0);
    geometry.dispose();
  }
});

