// A phrase belongs to a particular bird, not to the trail waypoint. The
// soundscape owns playback. The two trees use the wildlife simulation clock.
export const canVocalize = b => b.mode==='perch' && !b.task && b.hop==null;

export function createTrailCalls(random=Math.random){
  let host, next=0, alarm=0, reply, lead, airborne=false, braking=false;
  const distance=(b,ear)=>Math.hypot(b.x-ear.x,b.y-ear.y,b.z-ear.z);
  function reset(){
    host=reply=lead=null;
    airborne=braking=false;
    alarm=0;
  }
  function update(dt,birds,ear,light,play){
    const first=birds?.[0];
    if(!first || distance(first,ear)>40){reset();return;}
    const guan=first.kind==='andean-guan';
    if(host!==first){
      reset();
      host=lead=first;
      next=.88+.45*random();
      airborne=first.mode==='air';
      braking=first.act==='brake';
    }
    if(guan){
      const flight=first.mode==='air',brake=first.act==='brake';
      // Only the deliberate return in golden light is a display. Ordinary
      // departures get two strokes and a short, quiet flare on approach.
      const display=first.index===1 && light==='golden';
      if(flight && !airborne)play(first,display?'rattle':'launch');
      if(brake && !braking && !display)play(first,'brake');
      airborne=flight;braking=brake;
    }
    next-=dt;alarm-=dt;
    const manual=birds.find(b=>b.callRequested);
    if(manual)manual.callRequested=false;
    if(!manual && (light==='sky' || distance(first,ear)>30))return;
    // A single alarm for the pair. A glance is already suppressed by
    // Ignore me, flying over the trail and reduced motion.
    const warning=!guan && !manual && alarm<=0 && birds.find(b=>b.act==='notice');
    if(warning){
      play(warning,'alarm');
      alarm=12;next=16+random()*10;reply=null;
      return;
    }
    if(!manual && (next>0 || birds.some(b=>b.calling)))return;
    const b=manual || reply || lead;
    if(!canVocalize(b))return;
    const greeting=!guan && (manual || !reply);
    const role=guan?'call':b===first?'call':greeting && random()<.55?'rasp':'reply';
    if(!play(b,role))return;
    if(greeting){
      reply=birds.find(other=>other!==b);
      lead=reply??first;
      next=1.45+.73*random();
    }else{
      reply=null;
      next=guan ? 24+20*random() : 16+13*random();
    }
  }
  return {update,reset};
}

// Read the energy of the actual decoded call, including MP3 padding. A
// short look-ahead lets the lower jaw close between the guan's notes.
export function billOpening(buffer,seconds) {
  const samples=buffer.getChannelData(0),rate=buffer.sampleRate;
  const from=Math.max(0,Math.floor((seconds-.018)*rate));
  const to=Math.min(samples.length,Math.ceil((seconds+.038)*rate));
  if(to<=from)return 0;
  let power=0;
  for(let i=from;i<to;i+=4)power+=samples[i]*samples[i];
  const level=Math.sqrt(power*4/(to-from));
  return Math.max(0,Math.min(1,(level-.025)*5));
}

// Air displaced by the shoulder and a softer trailing edge. The first two
// downstrokes peak at 0.23 and 0.53 s in crossing(). The landing is a
// single flare. Keep these distinct from the recorded display rattle.
export function wingStrokes(rate,launch,random=Math.random){
  const data=new Float32Array(Math.ceil(rate*(launch ? .81 : .45)));
  const pole=hz=>1-Math.exp(-2*Math.PI*hz/rate);
  const low=pole(90),mid=pole(440),high=pole(1580);
  let air=0,chest=0,base=0;
  function pulse(t){
    if(Math.abs(t)>=1)return 0;
    return (.5+.5*Math.cos(t*Math.PI))**2;
  }
  for(let i=0;i<data.length;i++){
    const t=i/rate;
    air+=(random()*2-1-air)*high;
    chest+=(air-chest)*mid;
    base+=(chest-base)*low;
    const stroke=launch?pulse((t-.23)/.21)+.59*pulse((t-.53)/.194):.55*pulse((t-.22)/.21);
    const edge=launch?pulse((t-.301)/.248)+.49*pulse((t-.597)/.212):.7*pulse((t-.26)/.185);
    data[i]=(chest-base)*.48*stroke+(air-chest)*.064*edge;
  }
  return data;
}
