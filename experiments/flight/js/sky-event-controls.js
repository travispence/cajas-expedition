import { planets, planetSampler, nextPlanet, showers, showerAt, showerWindow, shootingStars } from './sky-events.js';
import { skyTimeLabel } from './night-sky.js';
import { planetColors } from './night-renderer.js';

const $ = id => document.getElementById(id);
const position = ({dir, altitude}) => {
  const i = Math.round(Math.atan2(dir.x,-dir.z)*4/Math.PI);
  return Math.round(altitude)+'° '+['N','NE','E','SE','S','SW','W','NW'][(i+8)%8];
};
const status = p => p.altitude <= 0 ? 'Below horizon' : p.occulted ? 'Behind Moon' :
  p.visible ? position(p) : p.altitude < 4 ? 'Low on horizon' : p.separation < 16 ? 'Near Sun' : 'Bright sky';

// Kept in the night-only import so normal walks never load the ephemeris.
export function createEvents({ observer, sample, chooseTime, look, reduced, params }) {
  const positions = planetSampler(), streak = shootingStars();
  const list = $('shower-list'), rows = new Map();
  let planet, shower, selected = null, lastMinute, lastTab, forecast, forecastTime, forecastId;
  let pickedShower = showers.some(s=>s.id===params.get('shower'));
  for (const [index, name] of planets.entries()) {
    const row = document.createElement('button');
    row.type = 'button';
    row.style.setProperty('--orb', planetColors[index]);
    row.append(name,document.createElement('small'));
    row.addEventListener('click', () => {
      planet = name;
      refresh('planets',true);
    });
    $('planet-list').append(row);
    rows.set(name,row);
  }
  for (const item of showers) list.add(new Option(item.name,item.id));
  list.addEventListener('change', () => { pickedShower = true; shower = list.value; refresh('meteors',true); });

  function populate(frame, geo) {
    frame.planets = positions(frame,geo);
    frame.showers = showers.map(s => showerAt(s,frame));
    frame.streak = streak;
    if (!planet) {
      planet = planets.find(n=>n.toLowerCase()===params.get('planet')) ||
        frame.planets.filter(p=>p.visible).sort((a,b)=>b.light-a.light)[0]?.name || 'Jupiter';
    }
    if (!shower || (!pickedShower && !selected && frame.showers.some(s=>s.id===shower && !s.active))) {
      shower = showers.find(s=>s.id===params.get('shower'))?.id ||
        frame.showers.filter(s=>s.active).sort((a,b)=>b.strength*b.zhr-a.strength*a.zhr || Math.abs(a.delta)-Math.abs(b.delta))[0]?.id ||
        frame.showers.reduce((a,b)=>((a.delta+365.25)%365.25 > (b.delta+365.25)%365.25 ? a : b)).id;
      list.value = shower;
    }
  }
  function refresh(tab,force=false) {
    if (tab!=='planets' && tab!=='meteors') return;
    const frame = sample(), minute = Math.floor(frame.ms/60000);
    if (!force && minute===lastMinute && lastTab===tab) return;
    lastMinute = minute;
    lastTab = tab;
    for (const clock of document.querySelectorAll('.event-clock')) {
      clock.textContent = skyTimeLabel.format(frame.ms)+' · Cajas';
      clock.dateTime = new Date(frame.ms).toISOString();
    }
    if (tab==='planets') {
      for (const p of frame.planets) {
        const row = rows.get(p.name);
        row.setAttribute('aria-pressed',String(planet===p.name));
        row.dataset.visible = String(p.visible);
        row.lastChild.textContent = status(p);
      }
      const p = frame.planets.find(p=>p.name===planet);
      const aid = planet==='Neptune' ? 'Telescope target. Brightness enhanced.' :
        planet==='Uranus' ? 'Very faint. Binoculars help.' : 'Mountains can hide low planets.';
      $('planet-info').textContent = planet+' · Magnitude '+p.mag.toFixed(1)+' · '+aid;
      $('planet-find').textContent = p.visible ? 'Look toward '+planet : 'Find a viewing time for '+planet;
      $('planet-find').disabled = false;
      return;
    }
    const s = frame.showers.find(s=>s.id===shower);
    for (const [i,item] of frame.showers.entries()) {
      list.options[i].textContent = item.name+(item.active ? ' · In season' : '');
    }
    if (forecastId!==shower || !forecast || Math.abs(frame.ms-forecastTime)>3600000 || frame.ms>forecast.time) {
      forecast = showerWindow(s,frame.ms,observer());
      forecastTime = frame.ms;
      forecastId = shower;
    }
    $('shower-peak').textContent = forecast ? skyTimeLabel.format(forecast.peak) : 'Unavailable';
    $('shower-time').textContent = forecast ? skyTimeLabel.format(forecast.time) : 'Unavailable';
    $('shower-info').textContent = !s.active ? 'Outside the usual activity window. Choose a night near the next peak.' :
      (s.altitude<=1 ? 'The radiant is below or near the horizon.' :
      'Radiant '+position(s)+' · '+(s.visible ? (frame.moonlight>.45 ? 'Moonlight may hide faint trails.' : 'Dark enough to watch.') : 'The sky is still too bright.'));
    $('shower-note').textContent = reduced ?
      'Reduced motion is on. The guide marks the point meteors appear to come from without animating streaks.' :
      'Look around the radiant. Watch mode shortens the wait between simulated streaks, even when the sky clock is paused.';
    $('shower-find').disabled = !s.visible && !forecast;
    $('shower-find').textContent = s.visible ? 'Watch '+s.name : 'Go to viewing time';
    $('shower-jump').hidden = !s.visible || !forecast || Math.abs(forecast.time-frame.ms)<60000;
  }
  function aim(kind, jump=false) {
    const get = () => kind==='planets' ? sample().planets.find(p=>p.name===planet)
      : sample().showers.find(s=>s.id===shower);
    const item = get();
    if (!item.visible || jump) {
      const time = kind==='planets' ? nextPlanet(planet,sample().ms,observer()) :
        showerWindow(item,sample().ms,observer())?.time;
      if (time == null) {
        $('planet-info').textContent = 'No viewing time found within the next 400 days.';
        return;
      }
      chooseTime(time);
    }
    if (kind==='meteors') pickedShower = true;
    selected = kind==='planets' ? planet : shower;
    look(get().dir);
  }
  $('planet-find').addEventListener('click',()=>aim('planets'));
  $('shower-find').addEventListener('click',()=>aim('meteors'));
  $('shower-jump').addEventListener('click',()=>aim('meteors',true));
  return {
    populate, refresh,
    aimDirect(kind) {
      const frame = sample();
      const target = kind==='planets' ? frame.planets.find(p=>p.name.toLowerCase()===params.get('planet')) :
        frame.showers.find(s=>s.id===params.get('shower'));
      if (!target?.visible) return false; // Honour explicit dates even when a target is down.
      selected = target.id || target.name;
      look(target.dir);
      return true;
    },
    reAim() {
      if (!selected) return false;
      const frame = sample();
      const target = frame.planets.find(p=>p.name===selected) || frame.showers.find(s=>s.id===selected);
      if (!target?.visible) { selected = null; return false; }
      look(target.dir);
      return true;
    },
    clear() { selected = null; },
    get selected() { return selected; },
    get tab() { return planets.includes(selected) ? 'planets' : 'meteors'; },
    animate(frame,watching) {
      streak.update(frame.showers,performance.now()/1000,watching ? selected : null,reduced);
    },
    labels(frame) {
      return [...frame.planets,...frame.showers.filter(s=>s.id===selected)]
        .filter(p=>p.visible).sort((a,b)=>Number((b.id||b.name)===selected)-Number((a.id||a.name)===selected));
    },
  };
}
