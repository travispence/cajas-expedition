// boots.mp3 holds three short variations per material. Each half-second
// slot includes a quiet tail so another tread never bleeds into playback.
const bank=['trail','earth','grass','brush','litter','gravel','rock','mud','peat','stream'];
const duration=.5;
export const footstepBank={file:'boots.mp3',duration:bank.length*3*duration};

export function stepSound({surface,step,side,running,impact}){
  const index=bank.indexOf(surface);
  return {
    offset:((index<0?1:index)*3+step%3)*duration,duration,
    rate:(impact ? .92 : running ? 1.09 : 1)+.038*Math.sin(step*2.24),
    gain:impact ? .9 : running ? .68 : .54,
    pan:side*.12,
  };
}

export function createFootsteps(ctx,master,load){
  const active=new Set();
  let count=0,boots;
  // Drop a missed contact during loading. Delayed audio would be out of
  // step with the boots and could play after sound had been muted.
  load(footstepBank.file).then(buffer=>{boots=buffer;});
  function play(contact){
    if(!boots)return;
    const cue=stepSound(contact);
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=boots;
    source.playbackRate.value=cue.rate;
    gain.gain.value=cue.gain;
    source.connect(gain);
    const pan=ctx.createStereoPanner?.();
    if(pan){
      pan.pan.value=cue.pan;
      gain.connect(pan).connect(master);
    }else gain.connect(master);
    source.onended=()=>{
      active.delete(source);
      source.disconnect();gain.disconnect();pan?.disconnect();
    };
    active.add(source);
    source.start(ctx.currentTime,cue.offset,cue.duration);
    count++;
  }
  return {
    play,stop(){for(const source of active)source.stop();active.clear();},
    get count(){return count;},get ready(){return !!boots;},
  };
}
