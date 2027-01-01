import { loadRecordings, notebookRecordings } from './avifauna/recordings.js';
// Flight World sound: positional bird calls and an ambient bed of wind, lake
// water, streams and weather. Calls are short clips trimmed from xeno-canto
// recordings by build-audio.py; data/audio/manifest.json lists every file and
// its credit. Web Audio starts only after the first user gesture.
//
// Calls follow what each bird is doing: an alarm or take-off call when it
// flushes, flight calls in the air, alarm calls while it watches you, and
// occasional songs and contact calls at rest. Slow motion lowers their pitch.

import { thunderTrack } from './weather-field.js';
import { gustAt, windShelter } from './landscape-weather.js';
import { createFootsteps } from './footsteps.js';
import { createFrogChorus, FROG_SPECIES } from './frogs.js';
import { billOpening, canVocalize, createTrailCalls, wingStrokes } from './montane/calls.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];

// Sample the first two arcs that meet the shoreline. An entire arc of
// water has a stable bearing even while the nearest point changes sides.
// The middle of a lake and dry ground both leave the stereo bed centred.
const bearings=Array.from({length:12},(_,i)=>[Math.cos(i*Math.PI/6),Math.sin(i*Math.PI/6)]);
export function lakeBearing(world,listener){
  const {x,z}=listener;
  let distance=world.sampleWater(x,z)?0:Infinity,arcs=0,dx=0,dz=0,total=0;
  for(const r of [2,6,12,20,32,48,64,80]){
    let hit=false;
    for(const [u,v] of bearings){
      if(!world.sampleWater(x+u*r,z+v*r))continue;
      const weight=1/(4+r);
      distance=Math.min(distance,r);
      dx+=u*weight;dz+=v*weight;total+=weight;
      hit=true;
    }
    if(hit&&++arcs===2)break;
  }
  return {x,z,distance,dx:dx/(total||1),dz:dz/(total||1)};
}

// A walker hears the passing swath slightly before and after contact.
// Left and right are two positions in the plants, not two competing
// loops. Keep the broad stereo recordings and subtly shift their balance.
export function airAtEar(world,listener,forward,bank,grounded){
  const {x,z}=listener,sky=world.livingSky,plants=world.vegetation;
  const gain=sky?.wind?.gain??1,clock=world.windTime??0;
  const rx=-forward.z,rz=forward.x;
  const air=(x,z)=>{
    const relief=plants?.windExposure?.(x,z)??1;
    const canopy=plants?.windCanopy?.(x,z)??plants?.canopy?.(x,z)??0;
    return gustAt(x,z,clock,gain)*relief*(1-windShelter(canopy));
  };
  const left=air(x-rx*5,z-rz*5),right=air(x+rx*5,z+rz*5);
  const local=air(x,z)*.62+.19*(left+right);
  const openness=clamp(plants?.windExposure?.(x,z)??1,.36,1.17);
  return {
    pulse:grounded*(local-.29),
    exposure:1+(openness-1)*.76*grounded,
    wind:grounded*clamp(.43*(right-left),-.42,.42),
    lake:grounded*.72*(rx*bank.dx+rz*bank.dz),
  };
}

// Each upend owns its own action object. Listen to the rising edge of
// its existing water impact, never to an event that predated the visit.
export function billContact(bird,state,distance){
  const dip=bird.act==='dabble'&&bird.aux?.dip?bird.aux:null;
  const fresh=dip && state.dip===null && bird.actT<.4;
  state.dip=dip;
  return !!fresh && distance<14;
}

// A single brief noise transient at contact. The first speck of impact
// loses its high end quickly. The softer tail lasts a few tens of ms.
// Vary the grain without advancing the game's random sequence.
export function dripNoise(samples,hz,{height,seed}){
  let random=(seed*0xffffffff)>>>0;
  let skin=0,mid=0,low=0,edge=1,body=1,attack=1;
  const k=2*Math.PI/hz;
  const a=1-Math.exp(-k*(3300+1600*seed)),b=1-Math.exp(-k*(850+510*seed)),c=1-Math.exp(-k*260);
  const rise=Math.exp(-2600/hz),tip=Math.exp(-350/hz),decay=Math.exp(-114/hz);
  // Keep the attack at a similar level across sample rates. Each filtered
  // noise sample carries less energy as the audio clock speeds up. Bound
  // the transient before applying distance and drop height.
  const gain=1.01*Math.sqrt(hz/48000),strength=Math.sqrt(clamp(height/1.9,.05,1));
  for(let i=0;i<samples.length;i++){
    random=(1664525*random+1013904223)>>>0;
    const grain=random/2147483648-1;
    skin+=a*(grain-skin);
    mid+=b*(skin-mid);
    low+=c*(mid-low);
    const fall=Math.min(1,(samples.length-1-i)*800/hz);
    const tap=gain*(1-attack)*fall*(.64*edge*(skin-mid)+body*(mid-low));
    samples[i]=strength*tap/Math.sqrt(1+6.25*tap*tap);
    edge*=tip;body*=decay;attack*=rise;
  }
}

// Seconds between calls by state; null means the species stays quiet then.
const CALL_RATES = {
  caracara: { idle: [25, 60], watch: [6, 14], air: [5, 12] },
  lapwing: { idle: [18, 45], watch: [1.8, 4], air: [1.6, 4], mob: [.7, 1.6] },
  cinclodes: { idle: [7, 18], watch: [3, 7], air: [2, 5] },
  finch: { idle: [6, 16], watch: [4, 9], air: [1.5, 4] },
  metaltail: { idle: [6, 16], watch: [3, 7], air: [2.5, 6] },
  teal: { idle: [10, 28], watch: [4, 9], air: [1.4, 3.5] },
  grebe: { idle: [16, 40], watch: [6, 14], air: null },
  gull: { idle: [14, 40], watch: [6, 14], air: [4, 10] },
};
// Distance at which each species plays at full level; louder birds carry farther.
const REFERENCE = { caracara: 14, lapwing: 16, cinclodes: 6, finch: 5, metaltail: 3.5, teal: 10, grebe: 8, gull: 12,
  'turquoise-jay': 8, 'andean-guan': 10 };
const IDLE_ROLES = { song: .55, call: .45 };
const MAX_VOICES = 10, BIRD_RANGE = 140, MAX_FROG_VOICES = 8;
// A defensive hiss and a captive bird are useful field-guide references
// but would be misleading as a circling raptor's voice.
const NOTEBOOK_ONLY = new Set(['turkey-vulture','condor']);

export function createSoundscape({ world, wildlife, base = new URL('../data/audio/', import.meta.url), onStatus = () => {}, onBirdHeard, onSound } = {}) {
  let ctx = null, footsteps, master, birdBus, ambientBus, manifest = null, enabled = true, volume = .8, failed = null;
  let ambientState = 'loading', resumeError = null, unsupported = false;
  const buffers = new Map(), voices = [], birdState = new WeakMap(), frogVoices = new Set();
  const chorus = world ? createFrogChorus(world) : null;
  const trailCalls = createTrailCalls(), lastPhrase = new WeakMap();
  let lastTrailSound = null, trailCount = 0, nearSpecies = null, callsEnabled = true;
  let ear, birdLevel = 0;
  let frogBus = null, lastAtmosphere = 'daylight';
  const layers = {};
  let shore, forwardVector = null, waterDistance = Infinity, streamFactor = 0, probeClock = 0, hum = null;
  let lastDrop=null,nextDrop=0,dropCount=0;
  const thunder=thunderTrack(), rolls=new Set();
  let thunderBuffer, thunderRevision, thunderCount=0, lastThunder=null, pellets=null;
  const manifestReady = loadRecordings(base).then(m => { manifest = m; return m; })
    .catch(error => { failed = error.message; ambientState = 'failed'; onStatus(); return null; });
  async function fieldRecordings(id) {
    return notebookRecordings(await manifestReady,id,base);
  }
  /* -------------------------------------------------------------- loading */
  function buffer(file) {
    if (!buffers.has(file)) {
      buffers.set(file, fetch(new URL(file, base)).then(r => r.arrayBuffer()).then(data => ctx.decodeAudioData(data))
        .catch(error => { buffers.delete(file); console.warn('Sound clip failed:', file, error.message); return null; }));
    }
    return buffers.get(file);
  }
  // MP3 encoders pad both ends with silence; loop only the sounding part.
  function soundingRange(audio) {
    const data = audio.getChannelData(0);
    let start = 0, end = data.length - 1;
    while (start < end && Math.abs(data[start]) < 1e-4) start++;
    while (end > start && Math.abs(data[end]) < 1e-4) end--;
    return [start / audio.sampleRate, (end + 1) / audio.sampleRate];
  }

  /* ---------------------------------------------------------------- start */
  // Browsers only allow audio after a gesture; the app calls this on input.
  function unlock() {
    if (!enabled || unsupported) return;
    if (!ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) { unsupported = true; failed = 'Web Audio is not available'; onStatus(); return; }
      try { ctx = new Context({ latencyHint: 'playback' }); }
      catch (error) { unsupported = true; failed = error.message; onStatus(); return; }
      ctx.addEventListener('statechange', onStatus);
      master = ctx.createGain(); master.gain.value = volume;
      // A gentle limiter keeps a flushing flock from clipping.
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10; limiter.knee.value = 8; limiter.ratio.value = 6;
      master.connect(limiter).connect(ctx.destination);
      footsteps=createFootsteps(ctx,master,buffer);
      birdBus = ctx.createGain(); birdBus.connect(master);
      ambientBus = ctx.createGain(); ambientBus.gain.value = .7; ambientBus.connect(master);
      frogBus = ctx.createGain(); frogBus.gain.value = .9; frogBus.connect(master);
      // Start loading clips separately. resume() must run before leaving the input handler.
      void manifestReady.then(m => m && startAmbient());
    }
    return resumeContext();
  }
  function resumeContext() {
    if (ctx.state === 'running') return;
    resumeError = null;
    const resumed = ctx.resume();
    onStatus();
    return resumed.then(onStatus, error => {
      resumeError = error.message;
      onStatus();
    });
  }
  async function startAmbient() {
    const clips = [];
    for (const [name, files] of Object.entries(manifest.ambient)) {
      if (name === 'thunder' || !files.length) continue;
      const layer = layers[name] = { gain: ctx.createGain(), target: 0, sources: [] };
      layer.gain.gain.value = 0;
      let output=layer.gain;
      if (name === 'wind') {
        layer.filter = ctx.createBiquadFilter(); layer.filter.type = 'lowpass'; layer.filter.frequency.value = 900;
        output=output.connect(layer.filter);
      }
      if((name==='wind'||name==='lake')&&ctx.createStereoPanner){
        layer.pan=ctx.createStereoPanner();
        output=output.connect(layer.pan);
      }
      output.connect(ambientBus);
      // Two recordings per layer, offset and slightly detuned, so the loop is hard to hear.
      files.slice(0, 2).forEach((entry, i) => clips.push(buffer(entry.file).then(audio => {
        if (!audio) return false;
        const source = ctx.createBufferSource();
        source.buffer = audio; source.loop = true;
        [source.loopStart, source.loopEnd] = soundingRange(audio);
        source.playbackRate.value = 1 + (i ? .03 : 0);
        const mix = ctx.createGain(); mix.gain.value = i ? .6 : 1;
        source.connect(mix).connect(layer.gain);
        source.start(ctx.currentTime + .05, source.loopStart + rand(0, audio.duration * .8));
        layer.sources.push(source);
        return true;
      })));
    }
    const loaded = await Promise.allSettled(clips);
    ambientState = loaded.some(result => result.status === 'fulfilled' && result.value) ? 'ready' : 'failed';
    if (ambientState === 'failed') failed = 'Ambient audio clips could not be loaded';
    onStatus();
  }

  /* ----------------------------------------------------------- bird calls */
  function guanWings(role) {
    const samples=wingStrokes(ctx.sampleRate,role==='launch');
    const sound=ctx.createBuffer(1,samples.length,ctx.sampleRate);
    sound.copyToChannel(samples,0);
    return sound;
  }
  // Evaluate the current mix after decoding. A listener can walk away, pause,
  // or change the volume while a file loads. Only count a clear field cue.
  function reportHeard(bird, clip, panner, trail) {
    if (!ear || !enabled || !callsEnabled || !wildlife.enabled || ctx.state !== 'running' || globalThis.document?.hidden) return;
    if (bird.source === 'lab' || bird.source === 'study' || bird.placed) return;
    if (trail ? !wildlife.trailResidents?.includes(bird) : !wildlife.birds.has(bird)) return;
    if (!manifest.credits.some(c => c.id === clip.source && c.license)) return;
    const { x, y, z, kind: id } = bird;
    const distance = Math.hypot(x - ear.x, y + (bird.model?.restBodyY ?? 0) - ear.y, z - ear.z);
    // Web Audio inverse distance model. Require at least -20 dB gain.
    const attenuation = 1 + panner.rolloffFactor * Math.max(0, distance / panner.refDistance - 1);
    if (volume * birdLevel * (clip.gain ?? 1) / attenuation >= .1) {
      onBirdHeard({ id, file: clip.file, x, y, z });
    }
  }
  // Captions describe what is audible now, whether or not it earns a sketch.
  // They ignore the volume slider, so they still work with the sound low.
  const clearly = (distance, reference, rolloff, gain=1) => gain/(1+rolloff*Math.max(0,distance/reference-1));
  function caption(kind, bird, {role,distance,duration,level=1}) {
    if (!onSound || !ear || !enabled || globalThis.document?.hidden || birdLevel*level < .06) return;
    onSound({kind,id:bird.kind,role,source:bird,distance,duration,placed:bird.source==='lab' || !!bird.placed});
  }
  function playCall(bird, role, timeScale, distance, trail = false, manual = false) {
    if (NOTEBOOK_ONLY.has(bird.kind)) return false;
    if (!callsEnabled || !ctx || ctx.state !== 'running' || !manifest) return false;
    const clips = manifest.birds[bird.kind];
    const wing=trail && (role==='launch' || role==='brake');
    const options=clips?.[role]?.length ? clips[role] : !trail && (clips?.call ??
      (role==='call' ? clips?.song : undefined));
    if (!wing && !options?.length) return false;
    if (voices.length >= MAX_VOICES) {
      // Replace the most distant voice rather than dropping a close call.
      const far = voices.reduce((a, b) => (a.distance > b.distance ? a : b));
      if (far.distance < distance) return false;
      stopVoice(far);
    }
    const clip = wing ? {file:null} : pick(trail && options.length>1 ? options.filter(c=>c!==lastPhrase.get(bird)) : options);
    const voice = { bird, distance, end: Infinity, source: null, trail, vocal:trail && !wing && role!=='rattle' };
    if (voice.vocal) bird.calling=true;
    voices.push(voice);
    const loaded=wing ? Promise.resolve(guanWings(role)) : buffer(clip.file);
    loaded.then(audio => {
      if (!audio || !voices.includes(voice)) return removeVoice(voice);
      const source = ctx.createBufferSource();
      source.buffer = audio;
      source.playbackRate.value = clamp(timeScale, .1, 2) * (trail ? 1 : rand(.97, 1.03));
      const gain = ctx.createGain(); gain.gain.value = clip.gain ?? 1;
      const panner = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: wing ? 4.5 : REFERENCE[bird.kind] ?? 8, rolloffFactor: 1.15, maxDistance: 600 });
      setPosition(panner, bird, true);
      source.connect(gain).connect(panner).connect(birdBus);
      source.onended = () => removeVoice(voice);
      try { source.start(); }
      catch { return removeVoice(voice); }
      Object.assign(voice, { source, panner, gain, end: ctx.currentTime + audio.duration / source.playbackRate.value });
      if(trail){
        if(voice.vocal)lastPhrase.set(bird,clip);
        voice.time=ctx.currentTime;voice.offset=0;
        recordTrailSound(bird,role,clip.file);
      }
      if (onSound && ear) {
        const d=Math.hypot(bird.x-ear.x,bird.y-ear.y,bird.z-ear.z);
        caption(wing?'wings':'bird',bird,{role,distance:d,duration:audio.duration/source.playbackRate.value,
          level:clearly(d,panner.refDistance,panner.rolloffFactor,clip.gain)});
      }
      if (onBirdHeard && !wing && !manual) reportHeard(bird, clip, panner, trail);
    });
    return true;
  }
  function setPosition(panner, bird, initial=false) {
    const t = ctx.currentTime, y = bird.y + (bird.model?.restBodyY ?? 0);
    if(initial){
      // The valley is several km from the origin. Starting a short whistle
      // there and interpolating to the perch would lose the first notes.
      panner.positionX.value=bird.x;panner.positionY.value=y;panner.positionZ.value=bird.z;
      return;
    }
    panner.positionX.setTargetAtTime(bird.x, t, .03);
    panner.positionY.setTargetAtTime(y, t, .03);
    panner.positionZ.setTargetAtTime(bird.z, t, .03);
  }
  function stopVoice(voice) {
    if(voice.trail && voice.gain && enabled){
      const t=ctx.currentTime;
      voice.gain.gain.cancelScheduledValues(t);
      voice.gain.gain.setTargetAtTime(0,t,.006);
      voice.source.stop(t+.03);
    }else try { voice.source?.stop(); } catch {}
    removeVoice(voice);
  }
  function removeVoice(voice) {
    const i=voices.indexOf(voice);
    if(i<0)return;
    voices.splice(i,1);
    if(voice.vocal){voice.bird.calling=false;voice.bird.callLevel=0;}
  }

  // Short synthesized effects: wingbeats on take-off and splashes on water.
  let noise = null;
  function noiseBuffer() {
    if (noise) return noise;
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return noise;
  }
  function burst(bird, { duration, frequency, q = 1, level = .5, flutter = 0, timeScale = 1 }) {
    if (!ctx || ctx.state !== 'running' || voices.length >= MAX_VOICES + 4) return;
    const t = ctx.currentTime, length = duration / clamp(timeScale, .1, 2);
    const source = ctx.createBufferSource(); source.buffer = noiseBuffer();
    const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = frequency; filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    if (flutter) {
      // Amplitude pulses at the wingbeat rate.
      const beats = Math.max(1, Math.round(length * flutter * clamp(timeScale, .1, 2)));
      for (let i = 0; i < beats; i++) {
        const at = t + i / beats * length;
        gain.gain.linearRampToValueAtTime(level * (1 - i / beats * .6), at + .015);
        gain.gain.linearRampToValueAtTime(level * .1, at + length / beats * .8);
      }
    } else {
      gain.gain.linearRampToValueAtTime(level, t + .01);
      gain.gain.exponentialRampToValueAtTime(.001, t + length);
    }
    gain.gain.linearRampToValueAtTime(0, t + length + .02);
    const panner = new PannerNode(ctx, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: (REFERENCE[bird.kind] ?? 8) * .5, rolloffFactor: 1.4, maxDistance: 300 });
    // A short contact is already over by the time a panner can travel
    // from the origin to a lake several kilometres away.
    setPosition(panner, bird, true);
    source.connect(filter).connect(gain).connect(panner).connect(birdBus);
    source.start(t, Math.random() * .5, length + .05);
  }

  function recordTrailSound(bird,role,file){
    lastTrailSound={kind:bird.kind,role,file,index:bird.index};
    trailCount++;
  }
  function canCall(kind){
    return !NOTEBOOK_ONLY.has(kind) && enabled && callsEnabled && volume>0 && ctx?.state==='running' && !!manifest?.birds[kind]?.call?.length;
  }
  function updateTrail(dt, listener, timeScale, light) {
    const residents=wildlife?.trailResidents;
    const active=!!(callsEnabled && residents?.length && wildlife.enabled && volume>0 && timeScale>0);
    // Unlike the free population, the whole encounter may disappear at
    // once when a supporting tree is cut or the player leaves the grove.
    for(let i=voices.length-1;i>=0;i--){
      const v=voices[i];
      if(!v.trail)continue;
      const b=v.bird;
      if(!active || !residents.includes(b) || (v.vocal && !canVocalize(b))){stopVoice(v);continue;}
      if(!v.source)continue;
      setPosition(v.panner,b);
      const rate=v.source.playbackRate;
      v.offset+=(ctx.currentTime-v.time)*rate.value;v.time=ctx.currentTime;
      rate.value=clamp(timeScale,.1,2);
      if(v.vocal)b.callLevel=billOpening(v.source.buffer,v.offset);
    }
    if(!active){nearSpecies=null;trailCalls.reset();return;}
    if(nearSpecies!==residents[0].kind){
      // Load this grove only. The first call and take-off can be very short.
      nearSpecies=residents[0].kind;
      for(const bank of Object.values(manifest.birds[nearSpecies]??{}))
        for(const clip of bank)buffer(clip.file);
    }
    const manual=residents.some(b=>b.callRequested);
    trailCalls.update(Math.min(dt,.1)*timeScale,residents,listener,light,(bird,role)=>{
      for(const v of [...voices])if(v.trail && v.vocal)stopVoice(v);
      const d=Math.hypot(bird.x-listener.x,bird.y-listener.y,bird.z-listener.z);
      return playCall(bird,role,timeScale,d,true,manual);
    });
  }

  function updateBirds(dt, listener, timeScale) {
    const now = performance.now() / 1000;
    for (const bird of wildlife.birds) {
      const d = Math.hypot(bird.x - listener.x, bird.y - listener.y, bird.z - listener.z);
      let state = birdState.get(bird);
      if (!state) { state = { mode: bird.mode, next: now + rand(2, 20) }; birdState.set(bird, state); }
      const singing=bird.act==='sing' && state.act!=='sing';
      state.act=bird.act;
      if (d > BIRD_RANGE) { state.mode = bird.mode; continue; }
      const rates = CALL_RATES[bird.kind] ?? (bird.sp.length>.35 ? CALL_RATES.caracara : CALL_RATES.finch);
      // The lake has already emitted one packet at contact. Only its
      // onset is audible, even while the duck stays upended. Do not play
      // an old dip on unmute or when entering the near field.
      if(billContact(bird,state,d)){
        burst(bird,{duration:.18,frequency:715,q:.73,level:.134,timeScale});
        if(d<7)caption('splash',bird,{distance:d,duration:.35,level:.14});
      }
      // Events: take-off, landing on water, diving.
      if (bird.mode !== state.mode) {
        const size = bird.sp.length;
        if (bird.mode === 'air' && state.mode !== 'air') {
          if (bird.brain !== 'hummer') burst(bird, { duration: .5 + size, frequency: 500 / Math.sqrt(size), q: .8, level: .35 + size * .5, flutter: bird.sp.wingbeat * .8, timeScale });
          if (bird.brain !== 'hummer' && d < 20) caption('wings', bird, { distance: d, duration: .5 + size });
          if (bird.fleeing || bird.act === 'mob') { playCall(bird, 'alarm', timeScale, d); state.next = now + rand(.6, 1.5) / timeScale; }
        }
        if (bird.mode === 'water' && state.mode === 'air') {
          burst(bird, { duration: .45, frequency: 900, q: .6, level: .5, timeScale });
          if (d < 28) caption('splash', bird, { distance: d, duration: .6 });
        }
        if (bird.mode === 'under' && state.mode === 'water') burst(bird, { duration: .25, frequency: 1300, q: 1.2, level: .35, timeScale });
        state.mode = bird.mode;
      }
      if (singing && !voices.some(voice=>voice.bird===bird)) {
        if (playCall(bird,'song',timeScale,d)) state.next=now+rand(...rates.idle)/Math.max(.1,timeScale);
      }
      if (bird.mode === 'under' || now < state.next) continue;
      let role, rate;
      if (bird.mode === 'air') { role = bird.act === 'mob' ? 'alarm' : 'flight'; rate = bird.act === 'mob' ? rates.mob ?? rates.air : rates.air; }
      else if (bird.act === 'watch' || bird.act === 'retreat') { role = 'alarm'; rate = rates.watch; }
      else { role = Math.random() < IDLE_ROLES.song ? 'song' : 'call'; rate = rates.idle; }
      if (!rate) { state.next = now + 5; continue; }
      state.next = now + rand(rate[0], rate[1]) / Math.max(.1, timeScale);
      // Distant birds call less often, which keeps the mix from piling up.
      if (d > 60 && Math.random() < .5) continue;
      playCall(bird, role, timeScale, d);
    }
    for (const voice of voices) if (voice.panner && wildlife.birds.has(voice.bird)) setPosition(voice.panner, voice.bird);
    updateHum(listener, timeScale);
  }
  // A soft wing hum from the nearest hovering metaltail.
  let nextHum = 0;
  function updateHum(listener, timeScale) {
    let nearest = null, best = 7;
    for (const bird of wildlife.birds) {
      if (bird.brain !== 'hummer' || (bird.mode !== 'hover' && bird.mode !== 'air')) continue;
      const d = Math.hypot(bird.x - listener.x, bird.y - listener.y, bird.z - listener.z);
      if (d < best) { best = d; nearest = bird; }
    }
    if (!hum && nearest) {
      const osc = ctx.createOscillator(); osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
      const gain = ctx.createGain(); gain.gain.value = 0;
      const panner = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: .6, rolloffFactor: 1.6 });
      osc.connect(filter).connect(gain).connect(panner).connect(birdBus);
      osc.start();
      hum = { osc, gain, panner };
    }
    if (!hum) return;
    hum.gain.gain.setTargetAtTime(nearest ? .22 : 0, ctx.currentTime, .08);
    if (nearest) {
      hum.osc.frequency.setTargetAtTime(46 * clamp(timeScale, .1, 2) * (1 + Math.sin(performance.now() / 300) * .04), ctx.currentTime, .05);
      setPosition(hum.panner, nearest);
      if (onSound && ctx.currentTime >= nextHum) {
        nextHum = ctx.currentTime + .8;
        caption('hum', nearest, { distance: best, duration: 1 });
      }
    }
  }

  /* ------------------------------------------------------------- ambience */
  function probeWater(listener) {
    // Nearest open water within 80 m, and whether the ground drops steeply
    // nearby (a stand-in for the streams feeding and draining the lakes).
    shore=lakeBearing(world,listener);
    waterDistance=shore.distance;
    const h = world.sampleHeight(listener.x, listener.z);
    let drop = 0;
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      drop = Math.max(drop, h - world.sampleHeight(listener.x + Math.cos(a) * 25, listener.z + Math.sin(a) * 25));
    }
    streamFactor = clamp((drop - 4) / 10, 0, 1);
  }
  // Clip starts are distinct attacks in the credited 32-second field take.
  // Schedule only at wave arrival. Pausing, scrubbing or muting cannot leave
  // browser timers or late buffer callbacks playing a previous storm.
  function playThunder(wave,listener){
    if(!thunderBuffer)return;
    const t=ctx.currentTime;
    const offset=[1.19,18.65,12.19,14.9,27.9][wave.id];
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    const near=1/(1+wave.distance/1900);
    source.buffer=thunderBuffer;
    source.playbackRate.value=.76+.25*near;
    filter.type='lowpass';filter.frequency.value=310+near*2450;
    const length=Math.min(6.4,(thunderBuffer.duration-offset)/source.playbackRate.value);
    const level=wave.energy*.95*near;
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(level,t+.07);
    gain.gain.exponentialRampToValueAtTime(level*.55,t+length*.5);
    gain.gain.exponentialRampToValueAtTime(.0001,t+length);
    source.connect(filter).connect(gain);
    if(ctx.createStereoPanner){
      const pan=ctx.createStereoPanner();
      const side=(wave.z-listener.z)*forwardVector.x-(wave.x-listener.x)*forwardVector.z;
      pan.pan.value=.72*clamp(side/Math.max(wave.distance,1),-1,1);
      gain.connect(pan).connect(ambientBus);
    }else gain.connect(ambientBus);
    source.onended=()=>rolls.delete(source);
    rolls.add(source);
    source.start(t,offset);source.stop(t+length);
    thunderCount++;
    lastThunder={strike:wave.id,delay:wave.delay,distance:wave.distance};
    onSound?.({kind:'thunder',id:wave.id,source:{x:wave.x,y:listener.y,z:wave.z},distance:wave.distance,duration:length});
  }
  function silenceStorm(){
    for(const source of rolls)source.stop();
    rolls.clear();
    if(pellets)pellets.gain.gain.setTargetAtTime(0,ctx.currentTime,.03);
  }
  // A small, reusable granular bed adds hard, scattered impacts to the
  // recorded shower. No per-frame nodes or scheduling one node per pellet.
  function hailBed(){
    const clip=ctx.createBuffer(2,ctx.sampleRate*3,ctx.sampleRate);
    let seed=461;
    function random(){seed=seed*16807%2147483647;return seed/2147483647;}
    for(let c=0;c<2;c++){
      const data=clip.getChannelData(c);
      for(let i=0;i<225;i++){
        const start=Math.floor(random()*(data.length-ctx.sampleRate*.035));
        const weight=random()**3*.56+.04, pitch=1800+random()*5900;
        for(let j=0;j<ctx.sampleRate*.028;j++){
          const t=j/ctx.sampleRate;
          data[start+j]+=weight*Math.exp(-t*240)*(.52*Math.sin(t*pitch)+random()-.5);
        }
      }
    }
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=clip;source.loop=true;gain.gain.value=0;
    source.connect(gain).connect(ambientBus);source.start();
    return {source,gain};
  }
  function updateStorm(sky,listener,shelter){
    if(sky?.storm && thunderBuffer===undefined && manifest.ambient.thunder?.length){
      thunderBuffer=null;
      buffer(manifest.ambient.thunder[0].file).then(audio=>{thunderBuffer=audio;});
    }
    if(thunderRevision!==sky?.revision || (rolls.size && (!sky?.playing || !sky.storm)))silenceStorm();
    thunderRevision=sky?.revision;
    const wave=thunder.advance(sky,listener);
    if(wave)playThunder(wave,listener);
    const hail=sky?.playing ? sky.hailHere : 0;
    if(hail>.015 && !pellets)pellets=hailBed();
    if(pellets)pellets.gain.gain.setTargetAtTime(hail*(.57-.23*shelter),ctx.currentTime,.12);
  }
  function dropSound(contact,listener){
    const distance=Math.hypot(listener.x-contact.x,listener.y-contact.y,listener.z-contact.z);
    if(distance>=5.5 || volume===0 || ctx.currentTime<nextDrop)return;
    const source=ctx.createBufferSource(),hz=ctx.sampleRate;
    const clip=ctx.createBuffer(1,Math.ceil(hz*.046),hz);
    dripNoise(clip.getChannelData(0),hz,contact);
    source.buffer=clip;
    const pan=new PannerNode(ctx,{panningModel:'equalpower',distanceModel:'inverse',
      refDistance:1.65,rolloffFactor:1.15,maxDistance:6});
    setPosition(pan,contact,true);
    source.connect(pan).connect(ambientBus);
    source.start();
    nextDrop=ctx.currentTime+.135;
    dropCount++;
    onSound?.({kind:'ambient',id:'drip',duration:.5,source:contact,distance});
  }
  function updateAmbient(dt, s) {
    probeClock -= dt;
    if(probeClock<=0 || !shore || (s.listener.x-shore.x)**2+(s.listener.z-shore.z)**2>144){
      probeClock=.5;
      probeWater(s.listener);
    }
    const clearance = Math.max(0, s.listener.y - world.sampleHeight(s.listener.x, s.listener.z));
    const sky=world.livingSky;
    const night = s.atmosphere === 'sky' || sky?.day<.25, mist = s.atmosphere === 'mist';
    const height = clamp(clearance / 250, 0, 1), rush = clamp(s.speed / 45, 0, 1);
    const near = Number.isFinite(waterDistance) ? (1 - clamp(waterDistance / 80, 0, 1)) ** 1.6 : 0;
    const grounded = 1 - clamp((clearance - 4) / 60, 0, 1);
    const crown=world.vegetation?.windCanopy?.(s.listener.x,s.listener.z)??0;
    const branches=sky?0:world.canopyCover?.(s.listener.x,s.listener.z)??0;
    const exposed=clamp((clearance-3)/7,0,1);
    const shelter=Math.max(sky?.shelter??0,Math.max(crown*.78,branches)*(1-exposed*exposed*(3-2*exposed)));
    const earAir=airAtEar(world,s.listener,forwardVector,shore,grounded);
    const blow=sky ? .085+sky.wind.speed*.03 : (night ? .25 : .3)+(mist ? .12 : 0);
    const shower=sky ? Math.max(sky.rainHere,sky.hailHere*.8) : 0;
    const targets = {
      wind: (blow*earAir.exposure*(1+.47*earAir.pulse) + height * .35 + rush * .45)*(1-.54*shelter),
      lake: near * .75 * grounded*clamp(.94+.19*earAir.pulse,.84,1.1),
      stream: near * streamFactor * .55 * grounded,
      rain: (shower*.74+(sky?.wetness??0)*.052*(1-(sky?.aloft??0)))*(1-.26*shelter),
    };
    const t = ctx.currentTime;
    for(const [name,layer] of Object.entries(layers)){
      layer.gain.gain.setTargetAtTime(targets[name]??0,t,name==='wind'?.17:.38);
      if(layer.pan)layer.pan.pan.setTargetAtTime(earAir[name],t,name==='wind'?.15:.26);
    }
    const cut=(450+blow*1030+earAir.pulse*1150+(height+rush)*1600)*(1-.38*shelter);
    layers.wind?.filter.frequency.setTargetAtTime(Math.max(310,cut),t,.18);
    updateStorm(sky,s.listener,shelter);
    if (onSound) noticeWeather({rain:sky?.rainHere??0,hail:sky?.hailHere??0,stream:targets.stream,lake:targets.lake,
      wind:s.speed<20 ? blow*earAir.exposure*(1-.54*shelter) : 0});
  }
  // Name an ambient sound once as it rises, then leave it in the background.
  const thresholds={rain:[.16,.05],hail:[.1,.03],stream:[.16,.07],lake:[.5,.2],wind:[.62,.4]}, present=new Set();
  function noticeWeather(levels) {
    for (const [id,level] of Object.entries(levels)) {
      const [on,off]=thresholds[id];
      if (level<off) present.delete(id);
      else if (level>on && !present.has(id)) {
        present.add(id);
        onSound({kind:'ambient',id,duration:2});
      }
    }
  }

  /* ---------------------------------------------------------------- frogs */
  // A buffer may finish loading after a move to a different lake.
  // Retire both playing and pending calls, including those muted mid-load.
  let frogCount=0;
  function quietFrogs(all=true){
    for(const voice of frogVoices){
      if(!all && chorus.audible(voice.caller))continue;
      frogVoices.delete(voice);
      if(voice.source){
        voice.gain.gain.setTargetAtTime(0,ctx.currentTime,.012);
        voice.source.stop(ctx.currentTime+.06);
      }
    }
  }
  function playFrog(caller) {
    const clips = manifest.frogs?.[caller.species];
    if (!clips?.length || frogVoices.size >= MAX_FROG_VOICES) return;
    // A long recording can outlast the next interval, even mid-fetch.
    for(const active of frogVoices)if(active.caller===caller)return;
    const voice = {caller};
    frogVoices.add(voice);
    buffer(pick(clips).file).then(audio => {
      if(!frogVoices.has(voice))return;
      if(!audio || ctx?.state!=='running' || !enabled || !callsEnabled || !volume ||
        globalThis.document?.hidden || !chorus.audible(caller))return frogVoices.delete(voice);
      const source = voice.source = ctx.createBufferSource();
      source.buffer = audio; source.playbackRate.value = caller.pitch;
      const gain = voice.gain = ctx.createGain(); gain.gain.value = caller.level * .9;
      const panner = new PannerNode(ctx, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: FROG_SPECIES[caller.species].reference, rolloffFactor: 1.3, maxDistance: 200,
        positionX: caller.x, positionY: caller.y, positionZ: caller.z });
      source.connect(gain).connect(panner).connect(frogBus);
      source.onended = () => frogVoices.delete(voice);
      source.start();
      frogCount++;
      if (onSound && ear) {
        const d=Math.hypot(caller.x-ear.x,caller.y-ear.y,caller.z-ear.z);
        if (clearly(d,FROG_SPECIES[caller.species].reference,1.3,caller.level) >= .07)
          onSound({kind:'frog',id:caller.species,source:caller,distance:d,duration:audio.duration/caller.pitch});
      }
    });
  }

  /* --------------------------------------------------------------- update */
  // One identified recording, heard only near the active animal. Recheck
  // the caller after decoding so a fast return to the lake stays quiet.
  let foxDelay=3,foxVoice,foxCalls=0;
  function quietFox(){
    if(foxVoice?.source)foxVoice.source.stop();
    foxVoice=null;
    foxDelay=3;
  }
  function pastureCall(dt,listener){
    const animal=world?.valleyFauna?.fox;
    const clip=manifest.mammals?.culpeo?.call[0];
    if(!animal || !clip || !callsEnabled || !volume || listener.distanceTo(animal)>40){
      if(foxVoice || foxDelay!==3)quietFox();
      return;
    }
    if(foxVoice?.panner)setPosition(foxVoice.panner,animal);
    foxDelay-=dt;
    if(foxDelay>0 || foxVoice)return;
    foxDelay=rand(35,58);
    const voice=foxVoice={};
    buffer(clip.file).then(audio=>{
      if(voice!==foxVoice)return;
      if(!audio || animal!==world.valleyFauna.fox || ctx.state!=='running'){
        foxVoice=null;
        return;
      }
      const source=voice.source=ctx.createBufferSource(), gain=ctx.createGain();
      const panner=voice.panner=new PannerNode(ctx,{panningModel:'HRTF',refDistance:10,rolloffFactor:1.15});
      source.buffer=audio;
      gain.gain.value=clip.gain;
      setPosition(panner,animal,true);
      source.connect(gain).connect(panner).connect(birdBus);
      source.onended=()=>{if(foxVoice===voice)foxVoice=null;};
      source.start();
      foxCalls++;
      onSound?.({kind:'mammal',id:'culpeo',source:animal,distance:listener.distanceTo(animal),duration:audio.duration});
    });
  }
  function update(dt, state) {
    const drop=world?.valleyForest?.dropImpact;
    const fresh=drop && drop!==lastDrop;
    lastDrop=drop;
    if (!ctx || !manifest || !enabled || ctx.state !== 'running') return;
    const listener = state.camera.position, l = ctx.listener, t = ctx.currentTime;
    forwardVector ??= new listener.constructor();
    const forward = state.camera.getWorldDirection(forwardVector);
    if (l.positionX) {
      l.positionX.setTargetAtTime(listener.x, t, .02); l.positionY.setTargetAtTime(listener.y, t, .02); l.positionZ.setTargetAtTime(listener.z, t, .02);
      l.forwardX.setTargetAtTime(forward.x, t, .02); l.forwardY.setTargetAtTime(forward.y, t, .02); l.forwardZ.setTargetAtTime(forward.z, t, .02);
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else {
      l.setPosition(listener.x, listener.y, listener.z);
      l.setOrientation(forward.x, forward.y, forward.z, 0, 1, 0);
    }
    const birdsPlaying = wildlife?.enabled && state.timeScale !== 0;
    ear = listener;
    birdLevel = birdsPlaying ? 1-.72*(world.livingSky?.cover??0) : 0;
    birdBus.gain.setTargetAtTime(birdLevel, t, .3);
    if (birdsPlaying) updateBirds(dt, listener, state.timeScale ?? 1);
    if(birdsPlaying)pastureCall(dt,listener);
    else if(foxVoice)quietFox();
    updateTrail(dt,listener,state.timeScale ?? 1,state.atmosphere);
    if(fresh && dt>0)dropSound(drop,listener);
    updateAmbient(dt, { listener, speed: state.speed ?? 0, atmosphere: state.atmosphere });
    lastAtmosphere = state.atmosphere;
    const frogsPlaying = callsEnabled && volume>0 && state.frogs !== false && state.timeScale !== 0;
    frogBus.gain.setTargetAtTime(frogsPlaying ? .9 : 0, t, .4);
    if (chorus && manifest.frogs && frogsPlaying) {
      const calls=chorus.update(dt*(state.timeScale ?? 1), {listener, observer:state.observer??listener, atmosphere:state.atmosphere});
      quietFrogs(false);
      for (const caller of calls) playFrog(caller);
    }else quietFrogs();
  }
  function setCalls(value) {
    if (callsEnabled === !!value) return;
    callsEnabled = !!value;
    if (!callsEnabled) {
      quietFrogs();
      quietFox();
      trailCalls.reset();
      for (const v of [...voices]) stopVoice(v);
      for (const b of wildlife?.trailResidents ?? []) b.callRequested = false;
    }
  }
  function setEnabled(value) {
    if (enabled === !!value) return;
    enabled = !!value;
    if (ctx) {
      if (enabled) void resumeContext();
      else { quietFrogs();quietFox();silenceStorm();thunder.reset();trailCalls.reset();footsteps.stop(); for (const v of [...voices]) stopVoice(v); ctx.suspend().catch(() => {}); }
    }
    onStatus();
  }
  function setVolume(value) {
    volume = clamp(Number(value) || 0, 0, 1);
    if(!volume)quietFrogs();
    master?.gain.setTargetAtTime(volume, ctx.currentTime, .05);
  }
  async function credits() {
    const m = await manifestReady;
    return m?.credits ?? [];
  }
  function diagnostics() {
    return {
      callsEnabled,trailCount,lastTrailSound,dropCount,foxCalls,
      thunderCount,lastThunder,hail:pellets?.gain.gain.value??0,
      footsteps:footsteps?.count ?? 0,bootsReady:!!footsteps?.ready,
      state: ctx?.state ?? 'locked', enabled, volume, failed, resumeError, ambientState, unsupported, voices: voices.length, loadedClips: buffers.size,
      waterDistance: Number.isFinite(waterDistance) ? waterDistance : null,
      balance:{wind:layers.wind?.pan?.pan.value??0,lake:layers.lake?.pan?.pan.value??0},
      frogs: chorus ? { ...chorus.diagnostics(lastAtmosphere), voices: frogVoices.size, played: frogCount } : null,
      layers: Object.fromEntries(Object.entries(layers).map(([k, v]) => [k, Math.round(v.gain.gain.value * 100) / 100])),
    };
  }
  function chime(streak, perfect) {
    if (!enabled || ctx?.state !== 'running') return;
    const note = [0,2,4,7,9,12][Math.min(5,streak-1)];
    const t = ctx.currentTime;
    for (const octave of perfect ? [1,2] : [1]) {
      const tone=ctx.createOscillator(), envelope=ctx.createGain();
      tone.frequency.value=392*octave*2**(note/12);
      envelope.gain.setValueAtTime(0,t);
      envelope.gain.linearRampToValueAtTime(.09/octave,t+.012);
      envelope.gain.exponentialRampToValueAtTime(.0001,t+.65);
      tone.connect(envelope).connect(master);
      tone.start(t); tone.stop(t+.66);
    }
  }
  // Short rising water drops through the same mute and master volume as
  // the landscape. Successive taps get lighter as the stone loses speed.
  function plink(skip) {
    if (!enabled || ctx?.state !== 'running') return;
    const t=ctx.currentTime, tone=ctx.createOscillator(), envelope=ctx.createGain();
    const pitch=278+skip*53;
    tone.frequency.setValueAtTime(pitch,t);
    tone.frequency.exponentialRampToValueAtTime(pitch*2.35,t+.075);
    envelope.gain.setValueAtTime(0,t);
    envelope.gain.linearRampToValueAtTime(.14/Math.sqrt(skip),t+.004);
    envelope.gain.exponentialRampToValueAtTime(.0001,t+.18);
    tone.connect(envelope).connect(master);
    tone.start(t);tone.stop(t+.2);
  }
  // Share the soundscape's noise buffer and mute control. The wind rises
  // through a dive, where the reel and water sounds have a sharp attack.
  const fishingCues={
    cast:{duration:.38,hz:2480,q:1.6,level:.14},
    click:{duration:.028,hz:2300,q:2,level:.075},
    nibble:{duration:.11,hz:940,q:1.8,level:.11},
    turn:{duration:.18,hz:720,q:2.8,level:.13},
    draw:{duration:.28,hz:580,q:1.2,level:.062},
    drag:{duration:.14,hz:1660,q:4,level:.15},
    splash:{duration:.30,hz:640,q:.8,level:.28},
    swoop:{duration:.86,hz:310,q:.75,level:.2},
  };
  function fishing(cue,force=1) {
    if(!enabled || ctx?.state!=='running')return;
    const {duration,hz,q,level}=fishingCues[cue];
    const t=ctx.currentTime;
    const source=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
    source.buffer=noiseBuffer();
    filter.type='bandpass';
    filter.frequency.setValueAtTime(cue==='click'?hz*(.65+.35*force):hz,t);
    if(cue==='turn' || cue==='draw')filter.frequency.exponentialRampToValueAtTime(2050,t+duration);
    if(cue==='swoop')filter.frequency.exponentialRampToValueAtTime(1380,t+duration);
    if(cue==='cast')filter.frequency.exponentialRampToValueAtTime(680,t+duration);
    filter.Q.value=q;
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(level*force,t+(cue==='swoop'?.57:cue==='cast' || cue==='draw'?.085:.004));
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(t,0,duration);
  }
  function noiseBrush(t) {
    return (delay,hz,end,duration,level)=>{
      const source=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
      source.buffer=noiseBuffer();
      filter.type='bandpass';
      filter.frequency.setValueAtTime(hz,t+delay);
      filter.frequency.exponentialRampToValueAtTime(end,t+delay+duration);
      gain.gain.setValueAtTime(0,t+delay);
      gain.gain.linearRampToValueAtTime(level,t+delay+duration*.24);
      gain.gain.exponentialRampToValueAtTime(.0001,t+delay+duration);
      source.connect(filter).connect(gain).connect(master);
      source.start(t+delay,Math.random()*.5,duration);
    };
  }
  // A small struck bell: the fundamental, and a quieter, faster partial.
  function bell(hz,delay=0,level=.07,decay=.5) {
    const at=ctx.currentTime+delay;
    for (const [ratio,share,length] of [[1,1,decay],[2.76,.26,decay*.42]]) {
      const tone=ctx.createOscillator(), envelope=ctx.createGain();
      tone.frequency.value=hz*ratio;
      envelope.gain.setValueAtTime(0,at);
      envelope.gain.linearRampToValueAtTime(level*share,at+.006);
      envelope.gain.exponentialRampToValueAtTime(.0001,at+length);
      tone.connect(envelope).connect(master);
      tone.start(at);tone.stop(at+length+.01);
    }
  }
  const melody=(notes,step,level,decay)=>notes.forEach((hz,i)=>bell(hz,i*step,level,i===notes.length-1?decay*2:decay));
  let nextDetent=0, nextTick=0;
  function cameraCue(action) {
    if (!enabled || ctx?.state!=='running') return;
    const t=ctx.currentTime, brush=noiseBrush(t);
    if (action==='in' || action==='out') {
      if (t<nextDetent) return;
      nextDetent=t+.1;
      brush(0,action==='in'?2150:1550,680,.034,.095);
      brush(.006,490,290,.068,.08);
    } else if (action==='shutter') {
      // Mirror lift, curtain travel, and the softer return of the latch.
      brush(0,1850,270,.054,.44);
      brush(.009,4700,1450,.026,.22);
      brush(.026,790,375,.09,.2);
      brush(.084,2900,560,.052,.32);
      brush(.095,510,132,.094,.27);
    } else if (action==='focus') {
      brush(0,3100,1550,.032,.13);
      brush(.034,1400,480,.046,.12);
    } else if (action==='lock') {
      // The quiet double beep of a lens that has found its subject.
      for (const delay of [0,.085]) {
        const tone=ctx.createOscillator(), envelope=ctx.createGain();
        tone.frequency.value=2090;
        envelope.gain.setValueAtTime(0,t+delay);
        envelope.gain.linearRampToValueAtTime(.028,t+delay+.004);
        envelope.gain.setValueAtTime(.028,t+delay+.034);
        envelope.gain.linearRampToValueAtTime(0,t+delay+.048);
        tone.connect(envelope).connect(master);
        tone.start(t+delay);tone.stop(t+delay+.05);
      }
    } else if (action==='wind') {
      // The film advances one frame while the print slides out.
      for (let i=0;i<9;i++) brush(i*.031,1500+i*85,620,.021,.085);
      brush(.02,900,2300,.31,.075);
    } else if (action==='file') {
      brush(0,2500,640,.13,.13);
      brush(.1,420,150,.07,.2);
    } else if (/^star[1-3]$/.test(action)) {
      bell([1046.5,1318.5,1568][action[4]-1],0,.055,.42);
    } else if (action==='find') melody([523.25,659.25,783.99,1046.5,1318.5],.085,.075,.5);
    else if (action==='complete') melody([523.25,659.25,783.99,1046.5,783.99,1046.5,1318.5,1568],.115,.085,.7);
    else if (action==='best') melody([783.99,987.77,1174.66],.08,.06,.45);
    else if (action==='again') melody([659.25,783.99],.09,.035,.32);
    else if (action==='miss') {
      brush(0,310,120,.12,.28);
      brush(.07,220,95,.1,.18);
    } else if (action==='page') {
      brush(0,900,3600,.13,.1);
      brush(.09,2700,800,.16,.12);
    } else if (action==='stamp') {
      brush(0,360,88,.13,.5);
      brush(.004,2100,500,.045,.2);
    } else if (action==='tick') {
      if (t<nextTick) return;
      nextTick=t+.045;
      brush(0,2300,1100,.018,.05);
    } else {
      brush(0,action==='open'?260:940,action==='open'?1300:220,.175,.15);
      brush(.086,1730,350,.055,.18);
    }
  }
  function useTool(hit) {
    if(!enabled || ctx?.state!=='running')return;
    const t=ctx.currentTime;
    const brush=noiseBrush(t);
    if(hit?.kind==='soil'){
      // Steel through turf, a muffled impact, then falling crumbs of earth.
      const contact=hit.delay;
      brush(0,285,1320,.31,.18);
      brush(contact,2430,395,.19,.57);
      brush(contact,267,79,.22,.74);
      brush(contact+.095,525,1850,.26,.31);
      for(let i=0;i<9;i++){
        const hz=580+Math.random()*1760;
        brush(contact+.22+i*.043+Math.random()*.032,hz,hz*.27,.11,.29/(1+i*.26));
      }
      return;
    }
    if(hit?.kind==='rock'){
      // A short stone knock under two inharmonic resonances of the steel.
      const impact=hit.delay;
      brush(0,280,1220,.23,.22);
      brush(impact,4300,580,.075,.55);
      brush(impact,330,92,.15,.53);
      for(const [hz,level,decay] of [[124,.17,.13],[946,.082,.27],[2363,.043,.19]]){
        const tone=ctx.createOscillator(), gain=ctx.createGain();
        tone.frequency.value=hz*(1+hit.hits*.024);
        gain.gain.setValueAtTime(0,t+impact);
        gain.gain.linearRampToValueAtTime(level,t+impact+.003);
        gain.gain.exponentialRampToValueAtTime(.0001,t+impact+decay);
        tone.connect(gain).connect(master);
        tone.start(t+impact);tone.stop(t+impact+decay+.01);
      }
      if(hit.smashed){
        brush(impact+.014,1190,87,.35,.54);
        for(let i=0;i<7;i++){
          const pitch=440+Math.random()*1450;
          brush(impact+.07+i*.06+Math.random()*.05,pitch,pitch*.34,.086,.37/(1+i*.46));
        }
      }
      return;
    }
    if(hit?.kind==='tree'){
      // The bright crack and short hollow knock coincide with the axe head.
      const impact=hit.delay;
      brush(0,320,1290,.19,.19);
      brush(impact,3700,450,.095,.52);
      brush(impact,570,230,.15,.38);
      const tone=ctx.createOscillator(), gain=ctx.createGain();
      tone.type='triangle';
      tone.frequency.setValueAtTime(225+hit.chops*23,t+impact);
      tone.frequency.exponentialRampToValueAtTime(93,t+impact+.105);
      gain.gain.setValueAtTime(.19,t+impact);
      gain.gain.exponentialRampToValueAtTime(.0001,t+impact+.125);
      tone.connect(gain).connect(master);
      tone.start(t+impact);tone.stop(t+impact+.14);
      if(hit.felled){
        const land=impact+(hit.reduced ? .12 : hit.duration);
        brush(impact+.03,930,215,.45,.31);
        brush(Math.max(impact,land-.26),3400,565,.57,.26);
        brush(land,270,73,.39,.73);
      }
      return;
    }
    brush(0,470,1950,.29,.27);
    if(hit) {
      brush(.075,5700,1700,.14,.2);
      brush(.12,3200,780,.24,.17);
      if(hit.kind==='bush')brush(.12,1100,390,.29,.35);
      if(hit.kind==='reed'){brush(.12,1750,460,.32,.22);plink(1);}
    }
  }
  function footstep(contact) {
    if(enabled && ctx?.state==='running')footsteps.play(contact);
  }
  return { fieldRecordings, chime, plink, fishing, cameraCue, useTool, footstep, unlock, update, setEnabled, setCalls, setVolume, credits, diagnostics, canCall, get ready() { return !!manifest; } };
}
