import * as T from '../../vendor/three.module.js';
import { adjustable, baseSettings, layers, presets, plantSettings } from './quality.js';
import { describePlant, drawPlan, surveyView, nearestSquare } from './survey.js';
import { surveyPath, frameStats, surveyMeter, presetKey, loadViews } from './replay.js';

const $ = id => document.getElementById('plant-' + id);
const say = (id, s) => {
  if ($(id).textContent !== s) $(id).textContent = s;
};
const num = n => Math.round(n).toLocaleString('en');
const ms = n => (Number.isFinite(n) ? n.toFixed(1) + ' ms' : 'Unavailable');
const label = control => control.selectedOptions[0]?.textContent;
const stepsPerSecond = 60,
  warmFrames = 42;
const simpleNotes = {
  original: 'Original density on the new renderer. Extra clumps and shoots are off.',
  simple: 'Layered planting with the closest seed heads switched off.',
  layered: 'Layered planting and close detail. Use the same route to compare passes.',
};
function table(id, rows) {
  const list = $(id),
    values = rows.flat();
  if (list.childElementCount !== values.length) {
    list.replaceChildren(...values.map((_, i) => document.createElement(i % 2 ? 'dd' : 'dt')));
  }
  values.forEach((text, i) => {
    if (list.children[i].textContent !== text) list.children[i].textContent = text;
  });
}
function choices(control, values) {
  const previous = control.value;
  if (
    values.length === control.options.length &&
    values.every(([key, title], i) => control.options[i].value === key && control.options[i].textContent === title)
  )
    return;
  const children = [];
  let group;
  for (const [key, title, section] of values) {
    const option = new Option(title, key);
    if (!section) children.push(option);
    else {
      if (group?.label !== section) {
        group = document.createElement('optgroup');
        group.label = section;
        children.push(group);
      }
      group.append(option);
    }
  }
  control.replaceChildren(...children);
  if (values.some(([key]) => key === previous)) control.value = previous;
}
function readPose(camera) {
  const r = new T.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
  const { x, y, z } = camera.position;
  return { x, y, z, yaw: r.y, pitch: r.x, roll: r.z, fov: camera.fov, near: camera.near };
}
function setPose(camera, p) {
  camera.position.set(p.x, p.y, p.z);
  camera.rotation.set(p.pitch, p.yaw, Number.isFinite(p.roll) ? p.roll : 0, 'YXZ');
  camera.fov = p.fov;
  camera.near = p.near;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

export function createPlantStudio({ world, camera, scene, renderer, grove, reduced, climate, quality, shadows }) {
  const panel = $('panel'),
    software = !!renderer.isSoftwareRenderer,
    plants = world.vegetation;
  let active = false,
    page = 'inspect',
    original,
    here,
    setup,
    meter,
    art,
    loading = false;
  let position = 0,
    path,
    play = false,
    hold = true,
    seconds = 0,
    clock = 0,
    run,
    updateAt = 0;
  let focus,
    view,
    selected,
    dirty = true,
    draws = [],
    lastSize = '',
    pass = 0,
    saved = [],
    results = [];
  let drag,
    moved,
    folded = false,
    pair,
    square,
    revealPlan = false;
  const controls = new Map(),
    lastPositive = {};
  const notice = s => {
    say('notice', s);
    $('notice').hidden = !s;
  };
  const changed = () => {
    dirty = true;
    updateAt = 0;
    draws.length = 0;
    say('rate', '');
    notice('');
  };
  const sameSetup = (s, t) => JSON.stringify(s) === JSON.stringify(t);
  function holdSky(next) {
    hold = next;
    $('hold').setAttribute('aria-pressed', String(next));
    $('hold').querySelector('span').textContent = next ? 'Sky held' : 'Sky live';
    $('hold').title = next ? 'Resume wind, rain and sunlight' : 'Hold wind, rain and sunlight';
  }
  function playing(next) {
    play = next && $('route').value !== 'here';
    $('plots').inert = play;
    if (play) square = null;
    const control = $('play');
    control.disabled = $('route').value === 'here';
    control.setAttribute(
      'aria-label',
      (control.title = play ? 'Hold camera' : position >= 1 ? 'Replay route' : 'Play camera route'),
    );
    control.querySelector('path').setAttribute('d', play ? 'M8 5v14m8-14v14' : 'm7 4 12 8-12 8Z');
    if (!play) changed();
    else $('pin').hidden = true;
  }
  function seek(id, t = 0) {
    $('route').value = id;
    path = surveyPath(id, world, grove, here);
    position = t;
    $('scrub').hidden = id === 'here';
    $('distance').value = Math.round(position * 1000);
    $('measure').textContent = id === 'here' ? 'Measure this view' : 'Measure full pass';
    say('speed', Number(path.speed.toFixed(1)) + ' m/s');
    $('batch').value = '';
    focus = selected = square = null;
    playing(false);
    setPose(camera, path.pose(t, reduced));
  }
  function go(name) {
    page = name;
    revealPlan = false;
    for (const button of $('pages').children) {
      const shown = button.dataset.plantView === name;
      button.setAttribute('aria-pressed', String(shown));
      $(button.dataset.plantView).hidden = !shown;
    }
    $('scroll').scrollTop = 0;
    $('pin').hidden = true;
    changed();
  }
  function fold(value) {
    folded = value;
    if (folded) $('pin').hidden = true;
    $('dock').classList.toggle('folded', folded);
    $('fold').setAttribute('aria-expanded', String(!folded));
    $('fold').setAttribute('aria-label', ($('fold').title = folded ? 'Expand survey' : 'Minimize survey'));
    changed();
  }
  function slider(key, title, layer) {
    const line = document.createElement('div'),
      label = document.createElement('label');
    const range = document.createElement('input'),
      value = document.createElement('output');
    const check = layer ? document.createElement('input') : null;
    line.className = 'plant-slider';
    if (check) {
      check.type = 'checkbox';
      check.id = 'plant-enable-' + key;
      check.addEventListener('change', () => {
        setup.density[key] = check.checked ? lastPositive[key] || 1 : 0;
        apply();
      });
      label.append(check);
    }
    range.id = 'plant-scale-' + key;
    range.type = 'range';
    range.min = layer ? 0 : 0.5;
    range.max = layer ? (adjustable.has(key) ? 2 : 1) : 1.5;
    range.step = 0.05;
    range.setAttribute('aria-label', title + (layer ? ' density' : ' multiplier'));
    range.addEventListener('input', () => {
      const target = layer ? setup.density : setup;
      target[key] = range.valueAsNumber;
      if (target[key] > 0) lastPositive[key] = target[key];
      apply();
    });
    value.setAttribute('for', range.id);
    label.append(title);
    label.htmlFor = check?.id ?? range.id;
    line.append(label, range, value);
    $(layer ? 'sliders' : 'reach').append(line);
    controls.set(key, { range, value, check });
  }
  function syncLayers() {
    for (const [key, { range, value, check }] of controls) {
      const n = (check ? setup.density : setup)[key];
      if (check) {
        check.checked = n > 0;
        if (n > 0) lastPositive[key] = n;
      }
      const canAdd = adjustable.has(key) && setup.method !== 'original' && !(software && key === 'tussock');
      range.max = check ? (canAdd ? 2 : 1) : 1.5;
      range.value = n;
      value.textContent = n === 0 ? 'Off' : Math.round(range.valueAsNumber * 100) + '%';
      range.setAttribute('aria-valuetext', value.textContent);
    }
    $('profile').value = setup.profile;
    $('method').value = setup.method;
    $('pair-row').hidden = software || setup.method === 'original';
    $('art').checked = art;
    $('apply-row').hidden = sameSetup(setup, original.settings) && art === original.art;
    const workshop = controls.get('taller');
    if (workshop) {
      workshop.range.parentElement.hidden = !art;
      // These controls act on native instanced plants. Taller uses its
      // own instancing pools. Its meadow and flowers remain adjustable.
      for (const key of ['wood', 'puya', 'shrub', 'cushion']) {
        controls.get(key).range.parentElement.hidden = art;
      }
    }
    const profile = plants.current.name;
    say(
      'spec',
      software
        ? 'Canvas draws nearby plant stamps. Detailed models need WebGL.'
        : (setup.profile === 'auto' ? presets[profile]?.title + ' · ' : '') +
            (setup.method === 'original'
              ? 'Base planting ignores the reach multiplier.'
              : 'Adjust grass reach and the distance to simpler models.'),
    );
    say(
      'method-note',
      software
        ? 'Canvas preview · Frame times include CPU drawing.'
        : profile === 'low' && setup.method !== 'original'
          ? 'Low power skips seed heads in both layered modes.'
          : simpleNotes[setup.method],
    );
    if (!software) controls.get('reach').range.disabled = setup.method === 'original';
  }
  function apply() {
    quality(setup, original.budget);
    syncLayers();
    changed();
  }
  async function artwork(on) {
    if (software || !active || loading || art === on) return;
    loading = true;
    $('art').disabled = $('apply').disabled = $('measure').disabled = $('restore').disabled = true;
    const session = pass;
    notice('Loading models…');
    try {
      await world.setPlantArtwork(on);
      if (session !== pass) return;
      art = on;
      changed();
      syncLayers();
    } catch {
      if (session === pass) {
        $('art').checked = art;
        notice('Models could not load. Check the game files and retry.');
      }
    } finally {
      loading = false;
      $('art').disabled = $('apply').disabled = $('measure').disabled = $('restore').disabled = false;
    }
  }
  function target() {
    const { width, height } = panel.getBoundingClientRect();
    const dock = $('dock').getBoundingClientRect(),
      bar = $('rails').getBoundingClientRect();
    const bottom = dock.width >= width * 0.8 ? dock.top : height,
      right = bottom === height ? dock.left : width;
    return {
      width,
      height,
      bottom,
      right,
      barX: bar.right + 10,
      barY: bar.bottom + 6,
      x: focus?.x ?? right * 0.53,
      y: focus?.y ?? bottom * 0.64,
      root: focus?.root,
    };
  }
  function pointTo(p, animate) {
    const pin = $('pin');
    pin.hidden = !p;
    if (!p) return;
    pin.style.left = p.px + 'px';
    pin.style.top = p.py + 'px';
    pin.querySelector('span').textContent = (p.distance < 10 ? p.distance.toFixed(1) : Math.round(p.distance)) + ' m';
    if (animate && !reduced) {
      pin.classList.remove('placed');
      void pin.offsetWidth;
      pin.classList.add('placed');
    }
  }
  function showPlant(animate = false) {
    const title = $('batch').value;
    const b = view.batches.find(b => b.key === title);
    const subject = view.subjects.find(s => s.key === title);
    const item = selected && describePlant(world, selected, software);
    say('name', item?.name ?? (b ? b.key : 'No roots in view'));
    say('site', item?.location ?? (b ? 'Batch in this frame' : 'Choose Grassland or try a lower route.'));
    const rows =
      b && !software
        ? [
            ['Draws', num(b.draws)],
            ['Triangles', num(b.faces)],
          ]
        : [];
    table('facts', item?.rows ?? rows);
    say(
      'help',
      subject?.mark ||
        (selected
          ? 'Pick a plant or drag the view to aim.'
          : b
            ? 'No individual root centre is in the open part of the view.'
            : 'Use the route selector above the landscape.'),
    );
    $('prev').disabled = $('next').disabled = view.picks.length < 2;
    pointTo(selected, animate);
  }
  function pick(delta) {
    const list = view?.picks;
    if (!list?.length) return;
    selected = list[(list.indexOf(selected) + list.length + delta) % list.length];
    showPlant(true);
    dirty = true;
  }
  function survey() {
    const reticle = target();
    const batch = $('batch').value;
    const read = filter =>
      surveyView(world, camera, { software, focus: reticle, batch: filter, plan: !software && $('map').value });
    view = read(batch);
    choices($('batch'), [
      ['', 'All nearby plants'],
      ...view.subjects.map(s => [s.key, s.name + ' · ' + s.roots, 'Species and genera']),
      ...view.batches.map(b => [b.key, b.key, 'Rendering batches']),
    ]);
    // On a turn, a filter can disappear along with its last projected
    // specimen. Reacquire a plant immediately under the same reticle.
    if (batch !== $('batch').value) view = read('');
    const lastID = selected?.id;
    selected = view.picks.find(p => p.id === lastID) ?? view.picks[0];
    showPlant(!!focus && lastID !== selected?.id);
    if (!software) mapReading();
    dirty = false;
  }
  function mapReading() {
    const grids = world.getRenderSettings().plantCells;
    const mode = $('map').value,
      chart = $('chart');
    if (mode === 'cells')
      choices(
        $('grid'),
        grids.map(g => [g.name, g.name]),
      );
    const grid = grids.find(g => g.name === $('grid').value);
    $('grid-row').hidden = mode !== 'cells';
    say('map-note', drawPlan(chart, world, camera, view, mode, grid, selected, square));
    const cell = view.square;
    $('square-row').hidden = !cell;
    chart.classList.toggle('pickable', !!cell);
    if (cell) {
      const units = mode === 'cost' ? 'triangles' : 'entries';
      choices(
        $('square'),
        view.squares.map((t, i) => [t.key, i + 1 + ' · ' + num(t.value) + ' ' + units]),
      );
      $('square').value = cell.key;
      $('locate').disabled = !cell.leader.pin;
      $('locate').title = cell.leader.pin
        ? 'Inspect ' + cell.leader.key + ' in this square'
        : 'No root in the open view';
    }
    // Reveal a newly requested plan inside the sheet. Live wind updates
    // and camera movement must leave the reader's scroll position alone.
    if (revealPlan) {
      revealPlan = false;
      const scroller = $('scroll'),
        bounds = scroller.getBoundingClientRect();
      const plan = $('plots').getBoundingClientRect();
      scroller.scrollTop += Math.max(0, Math.min(plan.top - bounds.top, plan.bottom - bounds.bottom + 10));
    }
  }
  function reading() {
    const stats = frameStats(draws);
    if (stats.frames > 10 && stats.fps) say('rate', Math.round(stats.fps) + ' fps');
    if (page !== 'compare' || folded) return;
    const rows = [
      [
        'Median / 1% low',
        ms(stats.median) + ' / ' + (stats.low && stats.frames >= 100 ? Math.round(stats.low) + ' fps' : '—'),
      ],
      ['CPU / GPU', ms(stats.cpu) + ' / ' + ms(stats.gpu)],
    ];
    if (!software) {
      const view = surveyView(world, camera);
      const cells = world.getRenderSettings().plantCells;
      const sum = k => cells.reduce((n, c) => n + c[k], 0);
      rows.push(
        [
          'Scene calls / programs',
          (stats.calls == null ? '—' : num(stats.calls)) + ' / ' + num(renderer.info.programs.length),
        ],
        ['Plant entries', num(view.entries)],
        ['Plant triangles', num(view.faces)],
        ['Most triangles', view.batches[0]?.key ?? 'None'],
        ['Cells / preloaded', num(sum('resident')) + ' / ' + num(sum('prefetched'))],
      );
    }
    table('cost', rows);
  }
  function snapshot() {
    return {
      name: $('title').value.trim() || label($('route')),
      route: $('route').value,
      position,
      camera: readPose(camera),
      clock,
      art,
      hold,
      settings: plantSettings(setup),
      ...climate.snapshot(),
    };
  }
  function saveViews(next, value) {
    try {
      localStorage.setItem(presetKey, JSON.stringify(next));
    } catch {
      notice('Storage is unavailable. Allow local data to save views.');
      return false;
    }
    saved = next;
    listViews();
    if (value != null) $('presets').value = value;
    return true;
  }
  function listViews() {
    choices(
      $('presets'),
      saved.map((v, i) => [String(i), v.name]),
    );
    $('saves').hidden = !saved.length;
  }
  function save() {
    if (loading) return;
    if (saved.length >= 12) {
      notice('Remove a saved view to make room. This device keeps 12.');
      return;
    }
    const value = snapshot(),
      base = value.name.slice(0, 32);
    let suffix = 1;
    while (saved.some(v => v.name === value.name)) value.name = base + ' ' + ++suffix;
    if (saveViews([value, ...saved], 0)) {
      $('title').value = '';
      notice('Saved “' + value.name + '” on this device.');
    }
  }
  async function restore() {
    const v = saved[$('presets').value];
    if (!v || loading) return;
    here = { ...(v.route === 'here' ? v.camera : original.camera) };
    seek(v.route, v.position);
    climate.restore(v);
    clock = v.clock;
    holdSky(v.hold !== false);
    setup = plantSettings(v.settings);
    apply();
    await artwork(!!v.art);
    if (active && art === !!v.art) notice('Restored “' + v.name + '”.');
  }
  function history() {
    $('results').hidden = !results.length;
    const last = results.at(-1),
      base = results.at(-2);
    const matched = !!last?.pair && last.pair === base?.pair;
    $('difference').hidden = !matched;
    if (matched) {
      const a = base.summary,
        b = last.summary;
      const delta = (x, unit) =>
        Math.abs(x) < 0.05 ? '±0' + unit : (x > 0 ? '+' : '−') + Math.abs(x).toFixed(1) + unit;
      const gpu =
        Math.min(a.gpuSamples, b.gpuSamples) >= Math.max(a.frames, b.frames) * 0.85
          ? ' · GPU ' + delta(b.gpu - a.gpu, ' ms')
          : '';
      say('difference', 'Compared with base · ' + delta(b.fps - a.fps, ' fps') + gpu);
    }
    $('history').replaceChildren(
      ...results
        .slice(-4)
        .reverse()
        .map(result => {
          const item = document.createElement('li'),
            rate = document.createElement('span');
          item.append(result.label);
          rate.textContent = result.summary.fps.toFixed(1) + ' fps';
          const detail = document.createElement('small');
          const stats = result.summary;
          detail.textContent =
            '1% low ' +
            stats.low.toFixed(1) +
            ' · p95 ' +
            ms(stats.p95) +
            (stats.gpuSamples ? ' · GPU ' + ms(stats.gpu) : '');
          item.append(rate, detail);
          return item;
        }),
    );
  }
  function download() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            version: 1,
            renderer: software ? 'Canvas' : 'WebGL2',
            browser: navigator.userAgent,
            devicePixelRatio,
            reducedMotion: reduced,
            method:
              'Survey camera, simulation paused. Fixed steps at 60 Hz after 42 warm-up frames. Top speed takes 120 steps and other passes take 180. CPU measures update and draw. GPU is sampled asynchronously where supported. Plant counts describe draw submissions before depth and alpha tests.',
            runs: results,
          },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    );
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'Cajas-plant-survey.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1500);
  }
  function arm(state, baseline) {
    const method = baseline ? 'Base density' : label($('method'));
    run = {
      setup: state,
      pair: pair?.id,
      label: label($('route')) + ' · ' + presets[plants.current.name].title + (software ? '' : ' · ' + method),
      frames: [],
      target: path.duration * stepsPerSecond,
      speedMps: path.speed,
      iteration: -warmFrames,
      wait: 0,
      buffer: [renderer.domElement.width, renderer.domElement.height],
      started: new Date().toISOString(),
    };
    if (state.route !== 'here') position = 0;
    say('measure', 'Stop measurement');
    say(
      'run',
      pair ? (baseline ? '1 of 2 · Warming up base density…' : '2 of 2 · Warming up your settings…') : 'Warming up…',
    );
    $('measure').focus({ preventScroll: true });
  }
  const lock = ['pages', 'rails', 'method-row', 'pair-row', 'apply-row', 'results', 'title', 'save', 'saves', 'fold'];
  function start() {
    if (run) {
      finish(true);
      return;
    }
    if (loading) return;
    playing(false);
    for (const id of lock) $(id).inert = true;
    const state = snapshot();
    if (!$('pair-row').hidden && $('pair').checked) {
      pair = { state, seconds, id: new Date().toISOString(), budget: plants.current.budget };
      const base = { ...baseSettings(), method: 'original', profile: setup.profile };
      quality(base, 1);
      arm({ ...state, settings: base }, true);
    } else arm(state, false);
  }
  function finish(cancel) {
    if (!run) return;
    // Resolve or discard the previous queries before publishing the file.
    // Late answers must never change a finished or cancelled pass.
    meter.collect();
    meter.dispose();
    const state = pair?.state ?? run.setup;
    if (!cancel) {
      run.summary = frameStats(run.frames);
      run.renderer = world.getRenderSettings();
      run.batches = surveyView(world, camera, { software }).batches;
      run.culling = plants.batches();
    }
    seek(state.route, state.position);
    clock = state.clock;
    climate.restore(state);
    if (pair) {
      seconds = pair.seconds;
      if (!pair.first) {
        quality(state.settings, pair.budget);
        if (!cancel) {
          // Hold the first result privately until both passes have finished.
          pair.first = run;
          arm(state, false);
          return;
        }
      }
    }
    for (const id of lock) $(id).inert = false;
    if (cancel) say('run', 'Measurement stopped.');
    else {
      if (pair) results.push(pair.first);
      results.push(run);
      if (results.length > 24) results.splice(0, results.length - 24);
      history();
      say('run', pair ? 'Two passes complete.' : 'Pass complete · ' + run.summary.fps.toFixed(1) + ' fps');
    }
    run = pair = null;
  }
  // Run without the diagnostic map, DOM polling or per-frame readbacks.
  // Wait for the last delayed timers outside the measured sequence.
  function frame(dt, interval) {
    const size = innerWidth + 'x' + innerHeight;
    if (size !== lastSize) {
      if (run) finish(true);
      lastSize = size;
      changed();
      focus = selected = null;
    }
    if (
      run &&
      (document.hidden || run.buffer[0] !== renderer.domElement.width || run.buffer[1] !== renderer.domElement.height)
    )
      finish(true);
    if (run && run.frames.length) {
      // The incoming frame interval describes the PREVIOUS draw.
      const preceding = run.frames[run.frames.length - 1];
      if (preceding.interval == null) preceding.interval = interval;
    }
    if (run && run.iteration >= run.target) {
      meter.collect();
      if (!meter.waiting() || ++run.wait >= 18) finish(false);
      return;
    }
    const step = run ? 1 / stepsPerSecond : dt;
    if (run) {
      if (!run.iteration)
        say(
          'run',
          pair
            ? pair.first
              ? '2 of 2 · Measuring your settings…'
              : '1 of 2 · Measuring base density…'
            : 'Measuring ' + run.target + ' frames…',
        );
      if (path.speed) position = Math.max(0, run.iteration) / (run.target - 1);
    } else if (play) {
      position = Math.min(1, position + dt / path.duration);
      $('distance').value = position * 1000;
      if (position === 1) playing(false);
    }
    meter.begin(!!run);
    if (!hold) clock += step;
    seconds += step;
    setPose(camera, path.pose(position, reduced));
    climate.update(hold ? 0 : step);
    world.update(step, seconds, camera, reduced, 0, null, null, clock);
    shadows();
    renderer.render(scene, camera);
    const sample = meter.end(run ? null : interval);
    if (run) {
      if (run.iteration++ >= 0) run.frames.push(sample);
      return;
    }
    if (interval > 0 && interval < 1000) draws.push(sample);
    if (draws.length > 180) draws.shift();
    if (seconds >= updateAt) {
      updateAt = seconds + 0.45;
      if (page === 'inspect' && !play && !drag && !folded) {
        if (dirty || (!hold && $('map').value === 'wind') || !selected) survey();
        // Read wetness from the current sky. Moving weather alone doesn't
        // require projecting all the plant roots again.
        else if (!hold && world.livingSky) showPlant();
      }
      reading();
    }
  }
  function open(elapsed) {
    if (active) return;
    active = true;
    pass++;
    seconds = clock = elapsed;
    document.body.classList.add('surveying');
    meter = surveyMeter(renderer);
    here = readPose(camera);
    art = world.getRenderSettings().workbenchPlants;
    original = {
      settings: plants.settings(),
      budget: plants.current.budget,
      art,
      camera: { ...here },
      enabled: world.vegetationEnabled,
      ...climate.snapshot(),
    };
    setup = plants.settings();
    world.setVegetation(true);
    saved = loadViews();
    listViews();
    holdSky(true);
    fold(false);
    go('inspect');
    seek('here');
    syncLayers();
    history();
    say('run', '');
    say('rate', '');
  }
  function close() {
    if (!active) return;
    finish(true);
    active = false;
    pass++;
    meter.dispose();
    meter = null;
    document.body.classList.remove('surveying');
    setPose(camera, original.camera);
    quality(original.settings, original.budget);
    if (loading || art !== original.art) world.setPlantArtwork(original.art);
    world.setVegetation(original.enabled);
    plants.resume();
    climate.restore(original);
    view = focus = selected = null;
    drag = null;
    panel.classList.remove('dragging');
    $('pin').hidden = true;
  }
  function on(id, type, fn) {
    $(id).addEventListener(type, fn);
  }
  on('pages', 'click', event => {
    const page = event.target.closest('[data-plant-view]');
    if (page) go(page.dataset.plantView);
  });
  on('route', 'change', () => {
    here = { ...original.camera };
    seek($('route').value);
  });
  on('play', 'click', () => {
    if (position >= 1) position = 0;
    playing(!play);
  });
  on('hold', 'click', () => {
    holdSky(!hold);
    changed();
  });
  on('distance', 'input', () => {
    position = $('distance').valueAsNumber / 1000;
    playing(false);
    selected = focus = square = null;
  });
  on('batch', 'change', () => {
    playing(false);
    selected = focus = null;
  });
  on('map', 'change', () => {
    square = null;
    revealPlan = true;
    changed();
  });
  on('square', 'change', () => {
    if (!view?.squares || dirty) return;
    square = $('square').value;
    mapReading();
  });
  on('chart', 'click', e => {
    if (!view?.squares || dirty) return;
    const canvas = $('chart'),
      rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * canvas.width) / rect.width;
    const y = ((e.clientY - rect.top) * canvas.height) / rect.height;
    const hit = nearestSquare(view.squares, x, y, view.squareSize * 1.25);
    if (hit) {
      square = hit.key;
      mapReading();
    }
  });
  on('locate', 'click', () => {
    const group = view?.square?.leader;
    if (!group?.pin || dirty) return;
    playing(false);
    $('batch').value = group.key;
    focus = group.pin;
    selected = null;
    $('scroll').scrollTop = 0;
    $('batch').focus({ preventScroll: true });
  });
  on('grid', 'change', changed);
  on('prev', 'click', () => pick(-1));
  on('next', 'click', () => pick(1));
  on('fold', 'click', () => fold(!folded));
  function turn(yaw, pitch) {
    if (!active || run || !(yaw || pitch)) return;
    // A manual turn leaves the rail, keeping replay poses repeatable.
    if ($('route').value !== 'here') {
      here = readPose(camera);
      seek('here');
    }
    here.yaw += yaw;
    here.pitch = T.MathUtils.clamp(here.pitch + pitch, -1.49, 1.49);
    setPose(camera, here);
    $('pin').hidden = true;
    focus = selected = square = null;
    dirty = true;
  }
  on('panel', 'pointerdown', e => {
    moved = false;
    if (e.target !== panel || !e.isPrimary || e.button || run) return;
    panel.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  on('panel', 'pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!moved && dx * dx + dy * dy < 25) return;
    moved = true;
    drag.x = e.clientX;
    drag.y = e.clientY;
    panel.classList.add('dragging');
    const scale = (camera.fov * Math.PI) / 180 / innerHeight;
    turn(dx * scale, dy * scale);
  });
  for (const event of ['pointercancel', 'lostpointercapture', 'pointerup'])
    on('panel', event, e => {
      if (drag?.id !== e.pointerId) return;
      drag = null;
      panel.classList.remove('dragging');
      updateAt = 0;
    });
  on('panel', 'keydown', e => {
    if (e.target !== panel || run) return;
    const turns = { ArrowLeft: [0.061, 0], ArrowRight: [-0.061, 0], ArrowDown: [0, -0.05], ArrowUp: [0, 0.05] };
    if (turns[e.code]) {
      e.preventDefault();
      turn(...turns[e.code]);
    }
  });
  panel.addEventListener('click', event => {
    if (event.target !== panel || run || moved) return;
    if (folded) fold(false);
    playing(false);
    if (page !== 'inspect') go('inspect');
    $('batch').value = '';
    revealPlan = false;
    $('scroll').scrollTop = 0;
    focus = { x: event.clientX, y: event.clientY };
    selected = null;
    panel.focus({ preventScroll: true });
  });
  const options = [['auto', 'Match graphics'], ...Object.entries(presets).map(([key, value]) => [key, value.title])];
  choices($('profile'), options);
  if (software) {
    for (const key of ['art-row', 'method-row', 'plots']) $(key).hidden = true;
    $('profile').closest('.plant-line').hidden = true;
  } else {
    slider('reach', 'Grass reach', false);
    slider('lod', 'Detail range', false);
  }
  for (const [key, title] of Object.entries(layers)) {
    if (software && ['understory', 'taller', 'meadow'].includes(key)) continue;
    slider(key, title, true);
  }
  on('profile', 'change', () => {
    setup.profile = $('profile').value;
    apply();
  });
  on('method', 'change', () => {
    setup.method = $('method').value;
    apply();
  });
  on('art', 'change', () => void artwork($('art').checked));
  on('reset', 'click', () => {
    setup = baseSettings();
    apply();
    if (art !== original.art) void artwork(original.art);
  });
  on('apply', 'click', () => {
    original.settings = plantSettings(setup);
    original.art = art;
    syncLayers();
    notice(
      original.enabled
        ? 'Using these layers until you reset them or reload.'
        : 'Layers set for this session. Turn on Plants & woodland in Graphics to see them.',
    );
  });
  on('measure', 'click', start);
  on('export', 'click', download);
  on('save', 'click', save);
  on('restore', 'click', () => void restore());
  on('title', 'keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      save();
    }
  });
  on('remove', 'click', () => {
    const i = Number($('presets').value),
      v = saved[i];
    if (!v) return;
    if (saveViews(saved.filter((_, j) => j !== i))) {
      notice('Removed “' + v.name + '”.');
      if (!saved.length) $('title').focus();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (run && document.hidden) finish(true);
  });
  function diagnostics() {
    const q = active && !dirty && !play && page === 'inspect' && view?.square;
    const plot = q
      ? {
          key: q.key,
          batch: q.leader.key,
          root: q.leader.pin?.root,
          triangles: q.tile.faces,
          entries: q.tile.entries,
          px: q.px,
          py: q.py,
        }
      : null;
    return {
      active,
      page,
      plot,
      route: $('route').value,
      position,
      playing: play,
      held: hold,
      selected: selected?.id,
      measuring: !!run,
      passes: results.length,
      folded,
      art,
      loading,
      camera: active ? readPose(camera) : null,
      settings: plants.settings(),
    };
  }
  return {
    open,
    close,
    frame,
    turn,
    diagnostics,
    get active() {
      return active;
    },
  };
}
