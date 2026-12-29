// All routes are suggestions. The naturalist journal remains the sole
// owner of the flight's visited names; an atlas pin always wins.
export function lakeCourse(lakes,p,visited) {
  const fx=Math.sin(p.heading),fz=-Math.cos(p.heading);
  let best=null,score=Infinity;
  for(const lake of lakes){
    if(!lake.name || visited.has(lake.name))continue;
    const dx=lake.worldX-p.x,dz=lake.worldZ-p.z;
    const range=Math.hypot(dx,dz);
    // Favour a chain across the view rather than about-turns after each lake.
    const alignment=(fx*dx+fz*dz)/Math.max(range,1);
    const cost=range+(1-alignment)*Math.min(1100,range*1.25);
    if(cost<score){
      score=cost;
      best={x:lake.worldX,z:lake.worldZ,name:lake.name,id:lake.sourceId};
    }
  }
  return best;
}

// Estimated additional height for an unpowered, wings-level crossing.
// This is a coarse cue about intervening ridges, never used for collision.
export function glideDeficit(world,p,target) {
  const dx=target.x-p.x,dz=target.z-p.z;
  const distance=Math.hypot(dx,dz);
  const speed=Math.max(8,Math.min(p.flight?.airspeed??24,p.speed??24));
  const wind=world.livingSky?.wind;
  const drift=wind?(dx*wind.x+dz*wind.z)/Math.max(distance,1)*wind.speed*.29:0;
  const sink=(.72+.015*speed)/Math.max(6,speed+drift);
  const steps=Math.min(40,Math.ceil(distance/55));
  let deficit=0;
  for(let i=1;i<=steps;i++){
    const t=i/steps,x=p.x+dx*t,z=p.z+dz*t;
    const h=Math.max(world.sampleBase(x,z),world.sampleWaterLevel?.(x,z)??-Infinity);
    deficit=Math.max(deficit,h+14+distance*t*sink-p.y);
  }
  return Math.ceil(deficit/10)*10;
}

export function createFlightNavigation(world,visited) {
  let lake=null,enabled=false,pinned=null,deficit=0,timer=0,previous=null;
  // The overview spans the whole surveyed massif. A point roughly every
  // map pixel preserves turns without recording a session's worth of poses.
  const trace=new Float32Array(512*2);
  let end=0,count=0;
  function sample(p){
    const last=(end+trace.length-2)%trace.length;
    if(count && (p.x-trace[last])**2+(p.z-trace[last+1])**2<48**2)return;
    trace[end]=p.x;trace[end+1]=p.z;
    end=(end+2)%trace.length;
    count=Math.min(count+1,trace.length/2);
  }
  return {
    get enabled(){return enabled;},
    get isPinned(){return !!pinned;},
    get goal(){return enabled ? pinned??lake : null;},
    get climb(){return deficit;},
    get count(){return visited.size;},
    get name(){const g=this.goal;return g?.lake ? 'Mystery lake' : g?.name;},
    get samples(){return count;},
    toggle(){enabled=!enabled;timer=deficit=0;pinned=lake=previous=null;},
    reset(){enabled=false;pinned=lake=previous=null;timer=deficit=end=count=0;},
    update(p,dt,atlasPin){
      if(p.cruising)sample(p);
      if(!enabled)return;
      pinned=atlasPin;
      if(!pinned && (!lake || visited.has(lake.name)))lake=lakeCourse(world.lakes,p,visited);
      const target=pinned??lake;
      timer-=dt;
      if(target && (timer<=0 || target!==previous)){
        deficit=glideDeficit(world,p,target);
        timer=.65;
      }
      previous=target;
    },
    draw(ctx,p){
      const {width,height}=ctx.canvas;
      const sx=x=>((x-(world.centerX??0))/world.width+.5)*width;
      const sy=z=>(z/world.depth+.5)*height;
      ctx.save();
      ctx.lineCap='round';
      ctx.lineJoin='round';
      // The 560 px relief can be displayed at just 210 CSS pixels. Back
      // the track and destination with ink to separate them from the trails.
      function stroke(colour,width=3.8){
        ctx.lineWidth=width+4;ctx.strokeStyle='#062422ed';ctx.stroke();
        ctx.lineWidth=width;ctx.strokeStyle=colour;ctx.stroke();
      }
      if(count>1){
        ctx.beginPath();
        for(let j=count;j>0;j--){
          const i=(end+trace.length-j*2)%trace.length;
          ctx.lineTo(sx(trace[i]),sy(trace[i+1]));
        }
        ctx.lineTo(sx(p.x),sy(p.z));
        stroke('#ffdf99');
      }
      const goal=this.goal;
      if(goal){
        const x=sx(goal.x),y=sy(goal.z);
        ctx.beginPath();
        ctx.setLineDash([4,10]);
        ctx.moveTo(sx(p.x),sy(p.z));ctx.lineTo(x,y);
        stroke('#99fff1');
        ctx.setLineDash([]);
        ctx.beginPath();ctx.arc(x,y,11,0,Math.PI*2);
        stroke('#99fff1',4.5);
      }
      ctx.restore();
    }
  };
}
