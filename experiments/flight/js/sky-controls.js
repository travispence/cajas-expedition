import * as THREE from '../vendor/three.module.js';
import {
  createSkyClock,
  figureDirection,
  loadSkyAtlas,
  localSkyDate,
  nextDarkView,
  parseSkyDate,
  SKY_FIGURES,
  skyAt,
  skyTimeLabel,
} from './night-sky.js';
import { ANDEAN } from './sky-traditions.js';
import { lightForSky } from './night-renderer.js';

const $ = id => document.getElementById(id);
const degrees = 180 / Math.PI;

export function createSkyControls({ preferences, reduced, software, observer, save, look, leave, isLooking }) {
  const params = new URLSearchParams(location.search),
    requested = params.get('sky');
  let clock = createSkyClock(preferences.sky, reduced);
  let previousSky = null;
  let active = false;
  let figure = SKY_FIGURES.find(f => f.id === (params.get('figure') || preferences.sky.figure)) || SKY_FIGURES[0];
  let guides = preferences.sky.guides;
  let direct = false;
  if (requested === 'tonight') {
    clock.tonight();
    direct = true;
  } else if (requested === 'now') {
    clock.now();
    direct = true;
  } else if (requested && Number.isFinite(parseSkyDate(requested))) {
    clock.choose(parseSkyDate(requested), Date.now(), 0);
    direct = true;
  }
  let atlas = null,
    loading = false,
    lastFrame = null,
    lastGeo = null,
    light = null;
  let dirty = false,
    lastMinute = null;
  const field = $('sky-date'),
    labels = new Map(),
    labelPositions = [];
  const traditions = new Map();
  const trace = $('sky-trace');
  let neighbors = [];
  for (const item of SKY_FIGURES) {
    if (!traditions.has(item.tradition)) {
      traditions.set(item.tradition, []);
      $('sky-tradition').add(new Option(item.tradition, item.tradition));
    }
    traditions.get(item.tradition).push(item);
    const label = document.createElement('span');
    label.className = 'sky-object';
    label.textContent = item.name;
    label.hidden = true;
    $('sky-labels').append(label);
    labels.set(item, label);
  }
  function persist() {
    if (previousSky) return;
    preferences.sky = { ...clock.settings(), figure: figure.id, guides };
    save();
  }
  function sample() {
    const ms = clock.read(),
      geo = observer();
    if (
      !lastFrame ||
      Math.abs(ms - lastFrame.ms) >= 240 ||
      Math.abs(geo.lat - lastGeo.lat) + Math.abs(geo.lon - lastGeo.lon) > 0.00012
    ) {
      lastFrame = skyAt(ms, geo.lat, geo.lon);
      lastFrame.trace = reduced ? -1 : (((ms / 7200000) % 1) + 1) % 1;
      lastGeo = geo;
      light = lightForSky(lastFrame);
    }
    return lastFrame;
  }
  function writeTime(force = false) {
    const ms = clock.read(),
      minute = Math.floor(ms / 60000);
    if (lastMinute !== minute || force) {
      $('sky-clock').textContent = skyTimeLabel.format(ms) + ' · Cajas';
      $('sky-clock').dateTime = new Date(ms).toISOString();
      if (force || (!dirty && document.activeElement !== field)) field.value = localSkyDate(ms);
      lastMinute = minute;
    }
    $('sky-rate').value = String(clock.rate);
    $('sky-now').setAttribute('aria-pressed', String(clock.source === 'live'));
    $('sky-tonight').setAttribute('aria-pressed', String(clock.source === 'tonight'));
  }
  function openTab(tab, focus = false) {
    for (const name of ['time', 'guide']) {
      const active = tab === name,
        button = $('sky-tab-' + name);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      $('sky-' + name + '-pane').hidden = !active;
      if (active && focus) button.focus();
    }
  }
  for (const name of ['time', 'guide']) {
    const button = $('sky-tab-' + name);
    button.addEventListener('click', () => openTab(name));
    button.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      openTab(
        event.key === 'Home' ? 'time' : event.key === 'End' ? 'guide' : name === 'time' ? 'guide' : 'time',
        true,
      );
    });
  }
  openTab(direct && params.has('figure') ? 'guide' : 'time');
  function chooseFigure() {
    const group = traditions.get(figure.tradition);
    neighbors = [figure, ...group.filter(item => item !== figure)];
    for (const label of labels.values()) label.hidden = true;
    trace.removeAttribute('d');
    $('sky-tradition').value = figure.tradition;
    $('sky-figure').replaceChildren(...group.map(item => new Option(item.title, item.id)));
    $('sky-figure').value = figure.id;
    const matches = SKY_FIGURES.filter(item => figure.target && item !== figure && item.target === figure.target);
    $('sky-compare-row').hidden = !matches.length;
    $('sky-compare').replaceChildren(new Option('Compare stories…', ''),
      ...matches.map(item => new Option(item.name + ' · ' + item.tradition, item.id)));
    $('sky-guides').checked = guides;
    $('sky-story').textContent = figure.story;
    $('sky-source').textContent = figure.credit;
    $('sky-source').href = figure.source;
  }
  function visibleChoice() {
    const frame = sample(),
      vec = figureDirection(figure, frame),
      alt = Math.asin(vec.y) * degrees;
    const az = (Math.atan2(vec.x, -vec.z) * degrees + 360) % 360;
    const compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(az / 45) % 8];
    const darkEnough = frame.sunAltitude < -8;
    $('sky-visibility').textContent =
      alt <= 0
        ? 'Below the horizon'
        : (darkEnough ? '' : 'Daylight or twilight · ') + Math.round(alt) + '° above the ' + compass + ' horizon';
    const useful = alt > 5 && darkEnough;
    $('sky-find').textContent = useful ? 'Look toward ' + figure.name : 'Find a dark viewing time';
    return { vec, useful };
  }
  function resetTimeUI() {
    dirty = false;
    field.setCustomValidity('');
    lastFrame = null;
    writeTime(true);
    visibleChoice();
    persist();
  }
  function aimSelected() {
    let { vec, useful } = visibleChoice();
    if (!useful) {
      const time = nextDarkView(figure, clock.read(), observer());
      if (time === null) return;
      clock.choose(time, Date.now(), 0);
      resetTimeUI();
      vec = figureDirection(figure, sample());
    }
    look(vec);
  }
  function aimSky() {
    const frame = sample();
    let dir = figureDirection(figure, frame);
    if (dir.y < 0.16 || frame.sunAltitude > -8) dir = figureDirection(SKY_FIGURES[0], frame);
    look(dir);
  }
  async function load() {
    if (atlas || loading) return;
    loading = true;
    try {
      atlas = await loadSkyAtlas(software);
      $('sky-error').hidden = true;
    } catch {
      $('sky-error').textContent = 'The star map could not load. Reopen Sky to retry.';
      $('sky-error').hidden = false;
    } finally {
      loading = false;
    }
  }
  $('sky-date-form').addEventListener('submit', event => {
    event.preventDefault();
    const ms = parseSkyDate(field.value);
    if (!Number.isFinite(ms)) {
      field.setCustomValidity('Choose a valid date and time in mainland Ecuador.');
      field.reportValidity();
      return;
    }
    clock.choose(ms);
    resetTimeUI();
  });
  field.addEventListener('input', () => {
    dirty = true;
    field.setCustomValidity('');
  });
  $('sky-now').addEventListener('click', () => {
    clock.now();
    resetTimeUI();
  });
  $('sky-tonight').addEventListener('click', () => {
    clock.tonight();
    resetTimeUI();
  });
  $('sky-rate').addEventListener('change', e => {
    clock.setRate(Number(e.target.value));
    resetTimeUI();
  });
  function select(item) {
    if (!item) return;
    figure = item;
    chooseFigure();
    visibleChoice();
    persist();
  }
  $('sky-tradition').addEventListener('change', e => {
    const group = traditions.get(e.target.value);
    select(group.find(item => figure.target && item.target === figure.target) || group[0]);
  });
  for (const id of ['sky-figure', 'sky-compare']) {
    $(id).addEventListener('change', e => select(SKY_FIGURES.find(f => f.id === e.target.value)));
  }
  $('sky-guides').addEventListener('change', e => {
    guides = e.target.checked;
    persist();
  });
  $('sky-find').addEventListener('click', aimSelected);
  $('sky-view-time').addEventListener('click', aimSky);
  $('sky-browse').addEventListener('click', () => {
    $('sky-toggle').click();
    openTab('guide', true);
  });
  $('sky-watch').addEventListener('click', () => (isLooking() ? look(null) : aimSky()));
  $('sky-leave').addEventListener('click', leave);
  chooseFigure();
  writeTime(true);
  const projected = new THREE.Vector3();
  let riverPatch;
  function labelDirection(item, frame, camera) {
    if (item.vectors.length === 1) return figureDirection(item, frame);
    // Mayu spans the sky. Keep its label on the same patch as Earth turns.
    const visible = anchor => {
      projected.copy(anchor).applyMatrix3(frame.worldFromStars);
      if (projected.y < .05) return false;
      projected.multiplyScalar(20000).add(camera.position).project(camera);
      return Math.abs(projected.x) < .82 && Math.abs(projected.y) < .75 && Math.abs(projected.z) < 1;
    };
    if (!riverPatch || !visible(riverPatch)) riverPatch = item.vectors.find(visible);
    return riverPatch?.clone().applyMatrix3(frame.worldFromStars);
  }
  function aboveTerrain(dir, camera, world) {
    for (let d=8; d<24000; d*=1.35) {
      const x=camera.position.x+dir.x*d, z=camera.position.z+dir.z*d;
      if (Math.abs(x - (world.centerX ?? 0))>world.width/2 || Math.abs(z)>world.depth/2) break;
      if (world.sampleHeight(x,z)>camera.position.y+d*dir.y) return false;
    }
    return true;
  }
  // Only the original Andean illustrations are in the star atlas. Project
  // other finding lines through the same sky rotation and camera as the stars.
  const direction = new THREE.Vector3();
  let traceRight;
  function drawTrace(frame, camera, world) {
    let path = '';
    traceRight = 0;
    if (guides && frame.dark >= 0.18 && figure.strokes) {
      const point = anchor => {
        direction.copy(anchor).applyMatrix3(frame.worldFromStars);
        if (direction.y < 0.035) return null;
        projected.copy(direction).multiplyScalar(20000).add(camera.position).project(camera);
        if (Math.abs(projected.z) >= 1 || !aboveTerrain(direction, camera, world)) return null;
        const x = (projected.x + 1) * innerWidth / 2;
        traceRight = Math.max(traceRight, x);
        return x.toFixed(1) + ' ' + ((1 - projected.y) * innerHeight / 2).toFixed(1);
      };
      if (!figure.strokes.length) {
        const center = point(figure.vectors[0]);
        const r = figure.target === 'pleiades' || figure.target === 'coalsack' ? 21 : 9;
        traceRight += r;
        if (center) path = `M${center}m-${r} 0a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 -${2*r} 0`;
      }
      for (const line of figure.strokes) {
        let previous = null;
        for (const anchor of line) {
          const p = point(anchor);
          if (p) {
            if (previous) path += 'M' + previous + 'L' + p;
            path += 'M' + p + 'm-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0';
          }
          previous = p;
        }
      }
    }
    if (path !== trace.getAttribute('d')) trace.setAttribute('d', path);
  }
  function updateLabels(camera, world) {
    const frame = sample();
    labelPositions.length = 0;
    drawTrace(frame, camera, world);
    for (const item of neighbors) {
      const label = labels.get(item);
      label.hidden = true;
      if (!guides || frame.dark < 0.18) continue;
      const dir = labelDirection(item, frame, camera);
      if (!dir || dir.y < 0.035) continue;
      projected.copy(dir).multiplyScalar(20000).add(camera.position).project(camera);
      if (projected.z >= 1 || projected.z <= -1 || Math.abs(projected.x) > 0.93 || Math.abs(projected.y) > 0.84)
        continue;
      const width = item.name.length * 8 + 18;
      const anchorX = (projected.x * 0.5 + 0.5) * innerWidth;
      const x = item === figure && traceRight + width + 16 < innerWidth
        ? Math.max(anchorX, traceRight) + 8 : anchorX + 8;
      const y = (-projected.y * 0.5 + 0.5) * innerHeight - 9;
      if (
        y < 68 ||
        x + width > innerWidth - 8 ||
        labelPositions.some(p => Math.abs(p.y - y) < 24 && p.x < x + width && x < p.x + p.width)
      )
        continue;
      if (!aboveTerrain(dir,camera,world)) continue;
      label.style.left = x + 'px';
      label.style.top = y + 'px';
      label.hidden = false;
      labelPositions.push({ x, y, width });
    }
  }
  return {
    direct,
    visitEvening(ms) {
      if (!previousSky) {
        previousSky={clock,figure,guides};
        clock=createSkyClock({},reduced);
      }
      clock.choose(ms,Date.now(),0);
      figure=SKY_FIGURES.find(item=>item.id==='yacana');
      guides=true; lastFrame=null; dirty=false;
      chooseFigure(); writeTime(true);
      look(figureDirection(figure,sample()));
    },
    restoreViewer() {
      if (!previousSky) return;
      ({clock,figure,guides}=previousSky);
      previousSky=null; lastFrame=null; dirty=false;
      chooseFigure(); writeTime(true);
    },
    observingYacana(camera,world) { return this.observedFigure(camera,world)==='yacana'; },
    observedFigure(camera,world) {
      if (!active || !isLooking() || !atlas || sample().sunAltitude>=-12) return null;
      const dir=figureDirection(figure,sample());
      projected.copy(dir).multiplyScalar(20000).add(camera.position).project(camera);
      return dir.y>0 && Math.abs(projected.x)<.88 && Math.abs(projected.y)<.80 && Math.abs(projected.z)<1 && aboveTerrain(dir,camera,world) ? figure.id : null;
    },
    aimSky,
    load,
    open() {
      void load();
      writeTime();
      visibleChoice();
    },
    setActive(enabled) {
      document.body.dataset.sky = String(enabled);
      $('sky-watchbar').hidden = !enabled;
      if (enabled === active) return;
      active = enabled;
      lastFrame = null;
      if (enabled) {
        clock.enter();
        void load();
        writeTime(true);
      } else {
        clock.leave();
        if (!previousSky) preferences.sky = {...clock.settings(), figure:figure.id, guides};
        trace.removeAttribute('d');
        for (const label of labels.values()) label.hidden = true;
      }
    },
    update(camera, world) {
      writeTime();
      if (!$('sky-panel').hidden) visibleChoice();
      updateLabels(camera, world);
    },
    state() {
      const frame = sample();
      return { frame, atlas, light, guides: guides && figure.tradition === ANDEAN };
    },
    diagnostics() {
      return {
        time: new Date(clock.read()).toISOString(),
        source: clock.source,
        rate: clock.rate,
        figure: figure.id,
        tradition: figure.tradition,
        guides,
        atlas: !!atlas,
        sunAltitude: sample().sunAltitude,
      };
    },
  };
}
