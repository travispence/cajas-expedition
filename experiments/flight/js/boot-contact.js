// The ankle is 98 mm above the tread. Roll around the boot's long axis,
// then pitch up the grade, then point it in the direction of travel (YXZ).
const depth=.098;
const limit=(v,a,b)=>Math.max(a,Math.min(b,v));
const ease=t=>{t=limit(t,0,1);return t*t*(3-2*t);};

// Find a footprint that clears the riser at either end of the boot.
// A continuous grade can be steep without having an edge.
function plantOffset(height,x,z,fx,fz) {
  for(let d=0;d<.18;d+=.045){
    const floor=height(x-d*fx,z-d*fz);
    const front=height(x+(.19-d)*fx,z+(.19-d)*fz)-floor;
    const heel=height(x-(.08+d)*fx,z-(.08+d)*fz)-floor;
    if(d===0 && heel>.15 && heel+front*.08/.19>.12)return -.085;
    if(front<.15)return d;
    if(front+heel*.19/.08<.12)return d;
  }
  return .18;
}

// The toe reaches a lip before the body and the heel clears it last.
// Tuck the knee without changing the arc of the jump itself.
export function clearJump(leg,root,height) {
  const c=Math.cos(root.rotation.y),s=Math.sin(root.rotation.y);
  const x=root.position.x+c*leg.x, z=root.position.z-s*leg.x;
  const toe=height(x+s*(leg.z-.19),z+c*(leg.z-.19));
  const heel=height(x+s*(leg.z+.08),z+c*(leg.z+.08));
  const y=Math.max(toe,heel)-root.position.y;
  if(y>leg.lift && y<.65){
    const lift=Math.min(.34,y+.025);
    leg.z+=Math.sign(toe-heel)*limit((lift-leg.lift)*.58,0,.125);
    leg.lift=Math.max(lift,leg.lift);
  }
}

// Plan from the last planted height to the next contact. Lift the knee
// early going up and carry the boot past the edge before lowering it.
function stride(leg,root,height,plant,c,s,swing,reach){
  leg.arcFloor=null;
  if(swing>0){
    if(!leg.swing){
      const x=root.position.x+c*leg.x-s*reach, z=root.position.z-s*leg.x-c*reach;
      const inset=plantOffset(height,x,z,-s,-c);
      const next=height(x+s*inset,z+c*inset);
      const from=leg.floor ?? root.position.y;
      leg.swing={inset,from,rise:next-from,wasPlanted:leg.pinned};
    }
    const {from,rise,inset}=leg.swing;
    leg.z+=(leg.inset || 0)*(1-ease(swing/.55))+inset*ease(swing);
    if(swing>.5){
      // Correct the approach when slowing down or turning mid-step.
      const x=root.position.x+c*leg.x+s*leg.z, z=root.position.z-s*leg.x+c*leg.z;
      const shift=plantOffset(height,x,z,-s,-c);
      if(shift<0 || rise<.13)leg.z+=shift;
    }
    if(Math.abs(rise)>.13 && Math.abs(rise)<.62){
      leg.arcFloor=from+rise*(rise>0 ? ease(swing/.45) : ease((swing-.24)/.76));
      if(rise>0 && leg.swing.wasPlanted){
        // As the trailing boot lifts, hold the toe behind the riser until
        // the knee has risen. The heel can then swing forward freely.
        const lastZ=(leg.pinX-root.position.x)*s+(leg.pinZ-root.position.z)*c;
        leg.z+=limit(lastZ-leg.z,0,.26)*ease((.45-swing)/.24);
      }
    }
  }else{
    leg.swing=null;
    if(plant && !leg.pinned){
      const x=root.position.x+c*leg.x+s*leg.z, z=root.position.z-s*leg.x+c*leg.z;
      leg.inset=plantOffset(height,x,z,-s,-c);
      leg.z+=leg.inset;
    }else if(!plant)leg.inset=0;
  }
}

function pin(leg,root,c,s,plant) {
  if(!plant){leg.pinned=false;return;}
  if(leg.pinned) {
    const dx=leg.pinX-root.position.x, dz=leg.pinZ-root.position.z;
    const x=c*dx-s*dz, z=s*dx+c*dz;
    const turn=leg.pinYaw-root.rotation.y;
    const twist=Math.atan2(Math.sin(turn),Math.cos(turn));
    // Release if a reversal, a relocation or accelerated travel would pull
    // a planted leg across the other leg or outside the reach of the knee.
    if(x*leg.side>.022 && Math.abs(x)<.24 && Math.abs(z)<.54 &&
        Math.abs(z-leg.z-(leg.inset || 0))<.135 && Math.abs(twist)<.55) {
      leg.x=x;leg.z=z;leg.yaw=twist;
      return;
    }
  }
  leg.pinned=true;
  leg.pinX=root.position.x+c*leg.x+s*leg.z;
  leg.pinZ=root.position.z-s*leg.x+c*leg.z;
  leg.pinYaw=root.rotation.y+leg.yaw;
}

// Each foot samples a different patch of the surface. Only support the
// foot on reachable ground. A wall beside the ankle is not a step.
export function alignBoot(leg,root,height,plant,grade,swing=0,landingReach=0) {
  const yaw=root.rotation.y,c=Math.cos(yaw),s=Math.sin(yaw);
  stride(leg,root,height,plant,c,s,swing,landingReach);
  pin(leg,root,c,s,plant);
  const x=root.position.x+c*leg.x+s*leg.z, z=root.position.z-s*leg.x+c*leg.z;
  const a=yaw+leg.yaw, rx=Math.cos(a),rz=-Math.sin(a),fx=rz,fz=-rx;
  const reach=.38+Math.hypot(leg.x,leg.z)*1.28;
  const floor=height(x,z);
  const y=Math.abs(floor-root.position.y)<reach ? floor : root.position.y-limit(grade*leg.z,-.28,.28);
  leg.floor=y;
  const front=height(x+fx*.17,z+fz*.17)-y;
  const heel=height(x-fx*.07,z-fz*.07)-y;
  const outside=height(x+rx*.067,z+rz*.067)-y;
  const inside=height(x-rx*.067,z-rz*.067)-y;
  const rise=Math.abs(front)<.29 && Math.abs(heel)<.19 ? limit((front-heel)/.24,-1.55,1.55) : 0;
  const across=Math.abs(outside)<.145 && Math.abs(inside)<.145 ? limit((outside-inside)/.134,-1.1,1.1) : 0;
  const passing=leg.arcFloor!=null && leg.arcFloor>y+.08;
  const pitch=passing ? 0 : Math.atan(rise), roll=passing ? 0 : Math.atan(across*Math.cos(pitch));
  // Fit the plane to the highest part of a rough patch. Include a little
  // extra toe clearance when swinging across a rock lip.
  const lip=passing ? 0 : Math.max(0,front<.29 ? front-.17*rise : 0,heel<.19 ? heel+.07*rise : 0,
    outside<.145 ? outside-.067*across : 0,inside<.145 ? inside+.067*across : 0);
  const heelClearance=heel>=.19 && heel<.54 ? heel : 0;
  leg.y=Math.max(y,y+heelClearance-leg.lift,leg.arcFloor ?? y)-root.position.y+
    depth/(Math.cos(pitch)*Math.cos(roll))+Math.min(.068,lip)+
    leg.lift+Math.min(leg.lift*.8,Math.max(0,lip-.068));
  leg.roll=roll;
  leg.groundPitch=pitch;
}

// Report where the visible boot actually made contact. This also works
// with a hidden first-person body and when the player is facing sideways.
export function landingPoint(leg,root,point,height) {
  leg.sole.localToWorld(point.set(0,-.024,0));
  const hit={x:point.x,y:point.y,z:point.z,heading:-root.rotation.y-leg.yaw,
    side:leg.side,pitch:leg.groundPitch,roll:leg.roll};
  // At a lip, the heel may be the only part touching solid ground.
  let gap=height ? Math.abs(hit.y-height(hit.x,hit.z)) : 0;
  if(gap>.035){
    for(const z of [.122,-.117]){
      leg.sole.localToWorld(point.set(0,-.024,z));
      const distance=Math.abs(point.y-height(point.x,point.z));
      if(distance<gap){
        gap=distance;
        hit.x=point.x;hit.y=point.y;hit.z=point.z;
      }
    }
  }
  return hit;
}
