'use strict';
const { runs, ids, media, machine, speeds } = analysis;
const { before } = runs;
const $ = id => document.getElementById(id);
const say = (id, value) => {
  $(id).textContent = value;
};
const hide = id => {
  $(id).hidden = true;
};
const fmt = (n, places = 0) =>
  Number.isFinite(n)
    ? n.toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places })
    : '–';
const fixed = n => fmt(n, 1);
const percent = n => fixed(n) + '%';
const ratio = (n, m) => (m ? fmt(n / m, 2) + '×' : '–');
const sum = (r, k) => r.routes.reduce((a, row) => a + row[k], 0);
const safe = s =>
  String(s).replace(/[&<>"']/g, v => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[v]);
const pick = (id, choices, selected) => {
  $(id).replaceChildren(...choices.map(([key, label]) => new Option(label, key)));
  if (selected && choices.some(([k]) => k === selected)) $(id).value = selected;
};
const names = {
  grass: 'Páramo grassland',
  macro: 'Lupine close-up',
  grove: 'Polylepis trail',
  shore: 'Lakeshore',
  flight: 'Low flight',
  vista: 'Mountain panorama',
  storm: 'Rain in the grove',
  browse: 'Disturbed ground',
  taller: 'Taller del Páramo',
  mire: 'Peatland',
  rock: 'Mossy rocks',
  slope: 'Open slope',
  glade: 'Woodland glade',
  sprint: 'Fast run',
  glide: 'Hill crossing',
  boost: 'Boost flight',
  stream: 'Stream bank',
};
const guides = {
  grass:
    'Look between the large straw fans for smaller shoots, narrow blades and seed heads. The trail still has open soil.',
  macro: 'Look for separate stems behind the lupine. The lens clears nearby blades along the line of sight.',
  grove: 'Compare the verge of the trail, the twisting limbs and the shade under the crown.',
  shore: 'Watch the shallows. Young rushes and grass mark the transition between damp soil and standing water.',
  flight:
    'Follow the strip between the near tufts and the far hillside. Texture should taper as individual plants disappear.',
  vista: 'At this height, the broad terrain should carry the view. Individual blades provide little extra information.',
  storm: 'Compare the wet trail, the tree shadows and the grass along the edge of the path.',
  browse: 'The same patch is grazed and cut along this route. Inspect the shorter grass around the disturbed area.',
  taller: 'The imported botanical artwork shares the slope with native plants. Look at the open gaps between clumps.',
  mire: 'Compare the low vegetation on the saturated ground and the clear areas of water.',
  rock: 'Inspect the smaller plants between exposed rocks, especially around the dark edges.',
  slope: 'Compare the spacing and color of grass on the exposed slope and in the hollows.',
  glade: 'Look for smaller plants below the canopy and changes in the silhouette of the trees.',
  sprint: 'Follow the bank toward the water. Look for a band of plants appearing together as the camera advances.',
  glide: 'Watch the middle of the slope. Individual crowns should resolve gradually out of the distant grass.',
  boost: 'Look for a sudden change of texture across the ridge as the camera flies toward the lakes.',
  stream: 'Compare the individual bank sedges and the gaps left open around the water.',
};
const labels = {
  tussock: 'Mixed ground atlas',
  tuft: 'Tussocks',
  meadow: 'Fine grass',
  flower: 'Wildflowers',
  wood: 'Woodland',
  puya: 'Puya',
  shrub: 'Shrubs',
  cushion: 'Cushion plants',
  sedge: 'Sedges behind the camera',
  rush: 'Sedges at the stream',
  shore: 'Shoreline plants',
  understory: 'Understory',
  taller: 'Taller artwork',
};
const colors = {
  before: '#915129',
  base: '#58656d',
  low: '#347b91',
  balanced: '#835c05',
  after: '#136347',
  ultra: '#393e9b',
  max: '#704069',
};
const patterns = {
  before: '7 4',
  base: '2 3',
  low: '14 4',
  balanced: '2 5 7 5',
  after: '',
  ultra: '4 4',
  max: '10 3 2 3',
};
const titles = Object.keys(runs).map(k => [k, runs[k].title]);
const selected = () => runs[$('renderer').value];
const route = (r, id) => r.routes.find(t => t.id === id);
const path = (k, id, map = false) => 'views/' + k + '/' + id + (map ? '-ids' : '') + '.png';
// The same eight colors as the single-sample ID pass in audit.mjs.
const swatches = {
  wood: '#569c86',
  flower: '#f8b2c8',
  meadow: '#e8c568',
  tussock: '#c2d97c',
  shore: '#70cbeb',
  puya: '#c8c0fb',
  taller: '#d58e51',
  understory: '#fa8051',
};
function showCoverage(id, build) {
  const [width, height] = before.about.device.resolution;
  const total = width * height;
  const a = before.plantPixels[id],
    b = build.plantPixels[id];
  const max = k => Math.max(a[k] ?? 0, b[k] ?? 0);
  const layers = Array.from(new Set([...Object.keys(a), ...Object.keys(b)])).sort((x, y) => max(y) - max(x));
  const share = v => (!v ? '0%' : (v * 100) / total < 0.01 ? '<0.01%' : fmt((v * 100) / total, 2) + '%');
  table(
    'map-key',
    'Coverage by rendering layer',
    ['Area of frame', 'Original', build.title],
    layers.map(k => [labels[k] ?? k, share(a[k]), share(b[k])]),
  );
  $('map-key')
    .querySelectorAll('tbody th')
    .forEach((cell, i) => cell.style.setProperty('--swatch', swatches[layers[i]] ?? '#fff3da'));
}
function table(id, caption, head, rows, wide = false, active = -1, click = false) {
  const content =
    '<table aria-label="' +
    safe(caption) +
    '"><thead><tr>' +
    head.map(t => '<th scope="col">' + safe(t) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        (cells, i) =>
          '<tr' +
          (i === active ? ' class="active"' : '') +
          '><th scope="row">' +
          (click ? '<a href="#views" data-view="' + i + '">' + safe(cells[0]) + '</a>' : safe(cells[0])) +
          '</th>' +
          cells
            .slice(1)
            .map(v => '<td>' + safe(v) + '</td>')
            .join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table>';
  $(id).innerHTML = wide
    ? '<div class="scroll" role="region" aria-label="' + safe(caption) + '" tabindex="0">' + content + '</div>'
    : content;
}
function link(id, title, href) {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = title;
  $(id).append(a);
}
function wipe() {
  const f = Number($('wipe').value);
  $('print').style.setProperty('--split', f + '%');
  $('wipe').setAttribute('aria-valuetext', f + '% original, ' + (100 - f) + '% ' + selected().title);
  const pixels = $('print').clientWidth;
  document.querySelector('.tag.left').hidden = pixels * f < 10000;
  $('tag').hidden = pixels * (100 - f) < (selected().title.length * 8 + 35) * 100;
}
function scene() {
  const id = $('view').value,
    key = $('renderer').value,
    c = selected();
  const a = route(before, id),
    b = route(c, id);
  say('tag', c.title);
  say('number', String(ids.indexOf(id) + 1).padStart(2, '0') + ' / ' + ids.length);
  const map = !!before.plantPixels && $('map').checked,
    subject = map ? 'plant cover · ' : '';
  $('map-info').hidden = !map;
  if (map) showCoverage(id, c);
  $('old').alt = 'Original · ' + subject + names[id];
  $('new').alt = c.title + ' · ' + subject + names[id];
  $('old').src = path('before', id, map);
  $('new').src = path(key, id, map);
  say('factor', ratio(b.visible4, a.visible4));
  const noun = document.createElement('span');
  noun.textContent = 'as many visible plants';
  $('factor').append(noun);
  say('caption', guides[id]);
  table(
    'metrics',
    names[id],
    ['View', 'Original', c.title],
    [
      ['Visible ≥4 px', fmt(a.visible4), fmt(b.visible4)],
      ['≥4 px, first 12 m', fmt(a.near12), fmt(b.near12)],
      ['Visible ≥16 px', fmt(a.visible16), fmt(b.visible16)],
      ['Coverage', percent(a.coverage), percent(b.coverage)],
      ['Route FPS', fixed(a.fps), fixed(b.fps)],
      ['1% low', fixed(a.low), fixed(b.low)],
    ],
  );
  $('stills').replaceChildren();
  const suffix = map ? ' cover PNG' : ' PNG';
  link('stills', 'Original' + suffix, path('before', id, map));
  link('stills', c.title + suffix, path(key, id, map));
  for (const [i, tr] of Array.from($('each').querySelectorAll('tbody tr')).entries())
    tr.classList.toggle('active', ids[i] === id);
  wipe();
}
function shift(delta) {
  $('view').selectedIndex = (ids.length + $('view').selectedIndex + delta) % ids.length;
  scene();
}
function routes() {
  const r = selected(),
    d = r.overall,
    o = before.overall;
  const avg = r => sum(r, 'coverage') / ids.length;
  say(
    'overall',
    'Across ' +
      ids.length +
      ' views, ' +
      r.title +
      ' shows ' +
      ratio(sum(r, 'visible4'), sum(before, 'visible4')) +
      ' as many roots at four pixels and ' +
      ratio(sum(r, 'visible16'), sum(before, 'visible16')) +
      ' at sixteen. Mean coverage moves from ' +
      percent(avg(before)) +
      ' to ' +
      percent(avg(r)) +
      '. The same camera paths average ' +
      fixed(o.fps) +
      ' FPS in the original and ' +
      fixed(d.fps) +
      ' FPS with ' +
      r.title +
      '.',
  );
  table(
    'matrix',
    'Pooled frame and visibility results',
    ['Build', 'FPS', '1% low', 'p95 ms', 'CPU ms', 'GPU ms', 'Visible ≥4 px', 'Plant triangles', 'Coverage'],
    Object.values(runs).map(x => [
      x.title,
      fixed(x.overall.fps),
      fixed(x.overall.low),
      fixed(x.overall.dt_p95),
      fixed(x.overall.cpu_mean),
      fixed(x.overall.gpu_mean),
      fmt(sum(x, 'visible4') / ids.length),
      fmt(sum(x, 'mainTriangles') / ids.length),
      percent(avg(x)),
    ]),
    true,
    Object.keys(runs).indexOf($('renderer').value),
  );
  say(
    'route-note',
    'Frame statistics pool ' +
      fmt(d.frames) +
      ' moving frames per build. Plant counts, triangles submitted and coverage are averages of the ' +
      ids.length +
      ' matched stills. CPU and GPU columns show mean elapsed time.',
  );
  table(
    'each',
    'Routes compared with ' + r.title,
    [
      'Route',
      'Original FPS',
      r.title + ' FPS',
      '1% low',
      'GPU ms',
      'Resident',
      'Submitted',
      'Visible ≥1 px',
      '≥4 px',
      'Ratio ≥4 px',
      '≥16 px',
      '≥64 px',
      '≥256 px',
      '≥1,024 px',
      'Visible triangles',
      'Coverage',
    ],
    ids.map(id => {
      const a = route(before, id),
        b = route(r, id);
      return [
        names[id],
        fixed(a.fps),
        fixed(b.fps),
        fixed(b.low),
        fixed(b.gpu_mean),
        fmt(b.resident),
        fmt(b.submitted),
        fmt(b.visible),
        fmt(b.visible4),
        ratio(b.visible4, a.visible4),
        fmt(b.visible16),
        fmt(b.visible64),
        fmt(b.visible256),
        fmt(b.visible1024),
        fmt(b.visibleTriangles),
        percent(b.coverage),
      ];
    }),
    true,
    -1,
    true,
  );
}
function show(id) {
  const box = $(id);
  box.hidden = false;
  return box;
}

// Draw at the available width, keeping labels and point hit areas in CSS pixels.
function plot(id, series, options) {
  const el = $(id),
    w = Math.max(240, Math.floor(el.clientWidth)),
    dark = options.motion,
    h = dark ? 180 : w < 490 ? 260 : 316;
  const left = dark ? 28 : w < 410 ? 32 : 38,
    right = w - (dark ? 17 : 59),
    top = dark ? 36 : 19,
    bottom = h - 30;
  const values = series.flatMap(s => s.points);
  if (!values.length) {
    el.replaceChildren();
    return;
  }
  const actual = options.unit && options.unit !== 'density';
  const min = Math.min(...values.map(p => p.x)),
    max = Math.max(...values.map(p => p.x));
  const low = dark ? Math.floor(Math.min(...values.map(p => p.y)) - 1) : 0;
  const peak = Math.max(...values.map(p => p.y), dark ? 0 : 35);
  const gap = [5, 10, 20, 25, 40, 50, 100, 150, 200, 500, 1000].find(n => n * 6 >= peak) ?? Math.ceil(peak / 5);
  const high = dark ? Math.ceil(peak + 1) : Math.ceil((peak + 0.01) / gap) * gap;
  const scale = n => (dark || actual ? n : Math.log2(n));
  const x = n => left + (right - left) * (max === min ? 0.5 : (scale(n) - scale(min)) / (scale(max) - scale(min)));
  const y = n => bottom - ((bottom - top) * (n - low)) / (high - low);
  const ink = dark ? '#dfeee4' : '#43584d',
    rule = dark ? '#567368' : '#c3cebd';
  let svg = '<svg role="img" aria-label="' + safe(options.label) + '" viewBox="0 0 ' + w + ' ' + h + '">';
  const txt = (u, v, label, anchor = 'start', color = ink) =>
    '<text x="' + u + '" y="' + v + '" text-anchor="' + anchor + '" fill="' + color + '">' + safe(label) + '</text>';
  const stroke = (a, b, c, d, col = rule, dash = '') =>
    '<line x1="' +
    a +
    '" y1="' +
    b +
    '" x2="' +
    c +
    '" y2="' +
    d +
    '" stroke="' +
    col +
    '" stroke-dasharray="' +
    dash +
    '"/>';
  if (!dark) {
    for (let i = 0; i <= high; i += gap) svg += stroke(left, y(i), right, y(i)) + txt(left - 9, y(i) + 4, i, 'end');
    const ticks = new Set([min, max]);
    if (actual && min !== max) {
      // Preserve the tested domain. Occlusion can make the line double back.
      const span = (max - min) / Math.max(1, Math.floor((right - left) / 65));
      const base = 10 ** Math.floor(Math.log10(span));
      const stride = Math.max(1, base * [1, 2, 2.5, 5, 10].find(n => n * base >= span));
      for (let i = Math.ceil(min / stride); i * stride < max; i++) ticks.add(Math.round(i * stride));
    } else for (let k = Math.ceil(scale(min)); k <= scale(max); k++) ticks.add(2 ** k);
    let prev = -Infinity;
    for (const t of [...ticks].sort((a, b) => a - b)) {
      if (t !== max && (x(t) < prev + (actual ? 64 : 32) || x(t) > x(max) - (actual ? 64 : 34))) continue;
      const tick = actual ? fmt(t) : t + '×';
      svg += txt(x(t), bottom + 23, tick, 'middle') + stroke(x(t), bottom, x(t), bottom + 6);
      prev = x(t);
    }
    let prevY = Infinity;
    for (const hz of [60, 45, 30]) {
      const py = y(1000 / hz);
      if (prevY - py < 14) continue;
      svg += stroke(left, py, right, py, '#98a999', '4 4');
      svg += txt(right + 8, py + 4, hz + ' FPS');
      prevY = py;
    }
  } else {
    const lo = Math.max(80, min),
      hi = Math.min(140, max);
    if (hi > lo)
      svg +=
        '<rect x="' +
        x(lo) +
        '" y="' +
        top +
        '" width="' +
        (x(hi) - x(lo)) +
        '" height="' +
        (bottom - top) +
        '" fill="#d8f8e2" fill-opacity=".10"/>';
    svg += stroke(left, bottom, right, bottom);
    for (const n of [low, high]) svg += txt(left - 8, y(n) + 4, n, 'end');
    svg += stroke(left, top, right, top, rule, '3 5');
    const step = w < 490 ? 100 : 50;
    const start = Math.ceil(min / step) * step;
    for (let m = start; m < max - 10; m += step) {
      if (x(m) < left + 10) continue;
      svg += stroke(x(m), bottom, x(m), bottom + 5) + txt(x(m), bottom + 21, m + ' m', 'middle');
    }
    let pos = left;
    for (const s of series) {
      svg += stroke(pos, 10, pos + 18, 10, s.color, s.dash) + txt(pos + 23, 14, s.title, 'start', s.color);
      pos += 100;
    }
  }
  for (const row of series) {
    const path = row.points.map(p => x(p.x) + ',' + y(p.y)).join(' ');
    svg +=
      '<polyline fill="none" stroke="' +
      row.color +
      '" stroke-width="' +
      (row.strong ? 3 : 2) +
      '" stroke-dasharray="' +
      row.dash +
      '" stroke-linecap="round" stroke-linejoin="round" points="' +
      path +
      '"/>';
    if (!dark)
      for (const p of row.points) {
        svg +=
          '<circle cx="' +
          x(p.x) +
          '" cy="' +
          y(p.y) +
          '" r="' +
          (row.strong ? 4.3 : 3.2) +
          '" stroke="' +
          row.color +
          '" stroke-width="2" fill="' +
          (row.strong ? row.color : '#f6f4eb') +
          '"><title>' +
          safe(
            row.title +
              ' · ' +
              p.factor +
              '× · ' +
              fixed(p.y) +
              ' ms · ' +
              fixed(p.fps) +
              ' FPS' +
              (actual ? ' · ' + fmt(p.x) : ''),
          ) +
          '</title></circle>';
      }
  }
  el.innerHTML = svg + '</svg>';
}
const crossings = new Map();
function chooseRate() {
  const scans = crossings.get($('pace').value);
  if (!scans) return;
  const currentHz = speeds[$('rate').value]?.hz;
  const sorted = scans.slice().sort((a, b) => speeds[b].hz - speeds[a].hz);
  pick(
    'rate',
    sorted.map(id => [id, speeds[id].hz + ' Hz']),
    sorted.find(k => speeds[k].hz === currentHz),
  );
  $('clock').hidden = sorted.length < 2;
}
function motion() {
  const id = $('rate').value;
  if (!id) return;
  const { hz, mps, frames } = speeds[id];
  $('step-size').hidden = $('clock').hidden;
  say(
    'step-size',
    fmt((mps * frames) / hz / (frames - 1), 2) +
      ' m between updates at ' +
      hz +
      ' simulated steps per second. The contrast scan runs separately from the FPS test.',
  );
  const band = (r, start, end, key = 'contrast', weight = 'n') => {
    const points = r.transition.filter(
      b => b.id === id && b.meters >= start && b.meters < end && b[weight] && Number.isFinite(b[key]),
    );
    const n = points.reduce((s, p) => s + p[weight], 0);
    return n ? points.reduce((s, p) => s + p[key] * p[weight], 0) / n : null;
  };
  const lines = [before, runs.after].map((r, j) => {
    const points = [];
    for (let i = 0; i < 450; i += 10) {
      const c = band(r, i, i + 10);
      if (c !== null) points.push({ x: i + 5, y: c });
    }
    return { title: r.title, points, stroke: 2, color: j ? '#f5d698' : '#b9cec5', dash: j ? '' : '6 4', strong: j };
  });
  plot('texture', lines, {
    motion: true,
    label: 'Local contrast along the route from near to far, original and ' + runs.after.title,
  });
  const changes = [before, runs.after].map(r => {
    const n = band(r, 80, 100),
      f = band(r, 120, 140);
    return (
      r.title +
      ' ' +
      (n && f ? (n > f ? 'lost ' : 'gained ') + percent((100 * Math.abs(n - f)) / n) : 'has no paired samples')
    );
  });
  say('falloff', 'Between 80–100 m and 120–140 m, ' + changes.join(' and ') + ' of local contrast.');
  const falls = [before, runs.after].map(r => r.edges[id]);
  say(
    'steepest',
    falls.every(Boolean)
      ? 'Across the full 60–450 m scan, the largest drop between adjacent 15 m bands was ' +
          fixed(falls[0].drop) +
          ' at ' +
          falls[0].boundary +
          ' m in the original and ' +
          fixed(falls[1].drop) +
          ' at ' +
          falls[1].boundary +
          ' m on ' +
          runs.after.title +
          '.'
      : '',
  );
  const large = [before, runs.after].map(r => band(r, 80, 140, 'sharp', 'pairs'));
  say(
    'patches',
    large.every(Number.isFinite)
      ? 'At 80–140 m, brightness changed by over 12 levels in one frame for ' +
          fmt(100 * large[0], 2) +
          '% of original samples and ' +
          fmt(100 * large[1], 2) +
          '% on ' +
          runs.after.title +
          '. Moving stems and occlusion count too.'
      : '',
  );
}
const groupKey = item => item.id + '/' + item.layer;
let unit = 'density';
const units = {
  density: 'Requested multiplier',
  submitted: 'Submitted plant entries',
  visible4: 'Visible roots at ≥4 pixels',
};
const activeGroup = () => Object.keys(runs).filter(k => runs[k].capacity.some(g => groupKey(g) === $('group').value));
const seriesFor = key =>
  runs[key].sweep.filter(row => groupKey(row) === $('group').value).sort((a, b) => a.density - b.density);
function loadChart() {
  const focus = $('series').value;
  const keys = activeGroup();
  if (!keys.length) return;
  const series = keys.map(k => ({
    title: runs[k].title,
    color: colors[k],
    strong: k === focus,
    dash: patterns[k],
    points: seriesFor(k)
      .filter(r => Number.isFinite(r[unit]))
      .map(r => ({ x: r[unit], factor: r.density, y: r.dt_mean, fps: r.fps })),
  }));
  plot(
    'chart',
    series.sort((a, b) => a.strong - b.strong),
    { label: 'Mean frame time by ' + units[unit] + ' · ' + $('group').selectedOptions[0].text, unit },
  );
  say(
    'chart-key',
    'Time per frame in milliseconds. Lower is faster. ' +
      (unit === 'density'
        ? 'Equal spacing along the horizontal axis represents a doubling of the requested load.'
        : units[unit] + ' across the whole view. Lines follow increasing load. Extra plants can hide others.'),
  );
}
function points() {
  const key = $('series').value;
  if (!key) return;
  const keys = activeGroup(),
    capRows = keys.map(k => {
      const group = runs[k].capacity.find(g => groupKey(g) === $('group').value);
      const sample = seriesFor(k);
      return [
        runs[k].title,
        ...[60, 45, 30].map(t => {
          if (group.culled) return 'Culled';
          if (group[t] == null) return '–';
          if (unit !== 'density') return fmt(sample.find(x => x.density === group[t])?.[unit]);
          return (group.tested === group[t] ? '≥' : '') + group[t] + '×';
        }),
      ];
    });
  say(
    'limit-title',
    unit === 'density'
      ? 'Last passing load'
      : unit === 'visible4'
        ? 'Visible at that limit'
        : 'Submitted at that limit',
  );
  table(
    'limits',
    'Last passing loads in this test',
    ['Build', '60 FPS', '45 FPS', '30 FPS'],
    capRows,
    unit !== 'density',
    keys.indexOf(key),
  );
  const d = seriesFor(key);
  const f = d[0];
  say(
    'load-note',
    'Every repeat must pass at each step from ' +
      f.density +
      '× up. ' +
      (unit === 'density' ? 'A ≥ sign means the highest load passed. ' : 'Counts cover all plants in the view. ') +
      'A dash means the first step failed.',
  );
  if (f.layer === 'sedge') {
    say(
      'load-note',
      'The boulder view faces away from the sedges. A culled batch submitted no plants at any load. Choose Sedges at the stream to check visible stems.',
    );
  }
  const bank = ['sedge', 'rush'].includes(f.layer);
  const singleLayer = f.layer !== 'all';
  const measuredRoots = d.every(r => Number.isFinite(r.visible4));
  table(
    'trials',
    'Load trials for ' + runs[key].title,
    [
      'Load',
      'Mean ms',
      'FPS',
      '1% low',
      'CPU p90',
      'GPU p90',
      'Workload entries',
      ...(singleLayer ? [bank ? 'Lit sedge entries' : 'Layer ≥1 px'] : []),
      ...(measuredRoots ? ['View ≥4 px', 'Coverage'] : []),
      'Likely limit',
    ],
    d.map(r => [
      r.density + '×',
      fixed(r.dt_mean),
      fixed(r.fps),
      fixed(r.low),
      fixed(r.cpu_p90),
      fixed(r.gpu_p90),
      fmt(r.instances),
      ...(singleLayer ? [fmt(bank ? r.bankLitEntries : r.layerVisible)] : []),
      ...(measuredRoots ? [fmt(r.visible4), percent(r.coverage)] : []),
      r.limiter,
    ]),
    true,
  );
  loadChart();
}
function groups() {
  const choices = activeGroup().map(k => [k, runs[k].title]);
  $('legend').replaceChildren();
  for (const [k, s] of choices) {
    const item = document.createElement('span'),
      line = document.createElement('i');
    line.style.borderColor = colors[k];
    line.style.borderTopStyle = k === 'base' ? 'dotted' : patterns[k] ? 'dashed' : 'solid';
    item.append(line, s);
    $('legend').append(item);
  }
  const preference = choices.some(([k]) => k === $('renderer').value) ? $('renderer').value : 'after';
  pick('series', choices, preference);
  points();
}

function setup() {
  const { device, config, browser } = before.about;
  say('edition', 'Field study · ' + ids.length + ' matched ' + (ids.length === 1 ? 'view' : 'views'));
  say(
    'hardware',
    (machine ? machine + '. ' : '') +
      'Chrome ' +
      browser +
      ' in headless mode. ' +
      device.gpu +
      '. ' +
      device.resolution.join(' × ') +
      ' px at device scale ' +
      device.dpr +
      ', ' +
      device.samples +
      '× MSAA. Fixed ' +
      config.quality +
      ' graphics. Seed ' +
      config.seed +
      '.',
  );
  say(
    'samples',
    'Each route uses ' +
      config.repeat +
      ' repeats of ' +
      config.frames +
      ' measured frames, with ' +
      config.warm +
      ' warm-up frames per repeat. These results apply to this setup.',
  );
  say(
    'protocol',
    'A sustained load must meet the target in every repeat. The 60 Hz check allows 59 FPS. The 90th percentile CPU and available GPU samples must also fit the target interval.',
  );
  const style = device.resolution.join('/');
  $('print').style.aspectRatio = style;
  $('enlarged').style.setProperty('--ratio', device.resolution[0] / device.resolution[1]);
  pick('renderer', titles.slice(1), 'after');
  pick(
    'view',
    ids.map(id => [id, names[id]]),
  );
  const groupsList = [...new Map(Object.values(runs).flatMap(r => r.capacity.map(g => [groupKey(g), g]))).entries()];
  groupsList.sort(
    ([, a], [, b]) => Number(b.layer === 'all') - Number(a.layer === 'all') || ids.indexOf(a.id) - ids.indexOf(b.id),
  );
  if (groupsList.length)
    pick(
      'group',
      groupsList.map(([k, g]) => [k, g.layer === 'all' ? names[g.id] + ' · all layers' : labels[g.layer]]),
      'grass/all',
    );
  else {
    hide('capacity');
    hide('capacity-link');
  }
  for (const button of document.querySelectorAll('[data-unit]')) {
    // Standalone timing reports may have no matching stressed depth pass.
    if (!Object.values(runs).every(r => r.sweep.every(s => Number.isFinite(s[button.dataset.unit])))) {
      button.remove();
      continue;
    }
    button.onclick = () => {
      unit = button.dataset.unit;
      for (const choice of document.querySelectorAll('[data-unit]'))
        choice.setAttribute('aria-pressed', String(choice === button));
      points();
    };
    button.disabled = !Object.values(runs).some(r => r.sweep.some(row => Number.isFinite(row[button.dataset.unit])));
  }
  const film = document.querySelector('video');
  for (const route of ['glide', 'sprint', 'boost']) {
    const paths = new Map();
    for (const [key, scan] of Object.entries(speeds)) {
      if (scan.route !== route) continue;
      if (!paths.has(scan.mps)) paths.set(scan.mps, []);
      paths.get(scan.mps).push(key);
    }
    for (const keys of paths.values()) crossings.set(keys[0], keys);
  }
  const speedKeys = [...crossings.keys()];
  if (media.video) {
    film.src = media.video;
    film.poster = path('after', ids.includes('glide') ? 'glide' : ids[0]);
    say(
      'video-note',
      'Recorded in the game. Paired views use the same camera and weather. Silent comparison with playback speeds marked on screen.',
    );
  } else hide('film');
  if (speedKeys.length) {
    pick(
      'pace',
      speedKeys.map(id => {
        const { route, mps } = speeds[id];
        const title = route === 'boost' && mps === 450 ? 'Top speed' : names[route];
        return [id, title + ' · ' + Number(mps.toFixed(1)) + ' m/s'];
      }),
    );
    chooseRate();
  } else hide('depth');
  if (!media.video && !speedKeys.length) {
    hide('motion');
    hide('motion-link');
  }
  if (media.report) link('files', 'Field report (PDF)', media.report);
  if (media.notes) link('files', 'Field notes (Markdown)', media.notes);
  if (media.archive) link('files', 'Measurements (ZIP)', media.archive);
  if (media.kit) link('files', 'Play both builds (ZIP)', media.kit);
  if (media.figure) link('files', 'All habitats (SVG)', media.figure);
  if (Object.keys(before.edges).length || Object.keys(runs.after.edges).length)
    link('files', 'Distance scan (CSV)', 'distance.csv');
  if (analysis.choices.length) {
    const rows = analysis.choices.map(({ id }) => [names[id], '–', '–', '–']);
    table('by-speed', 'Highest passing detail per route', ['Route', '60 FPS', '45 FPS', '30 FPS'], rows, true);
    for (const [i, row] of analysis.choices.entries()) {
      const cells = $('by-speed').querySelectorAll('tbody tr')[i].cells;
      for (const [col, fps] of [60, 45, 30].entries()) {
        const key = row['target' + fps];
        if (!key) continue;
        const a = document.createElement('a');
        a.textContent = runs[key].title;
        a.href = '#views';
        a.setAttribute('aria-label', names[row.id] + ' at ' + fps + ' FPS · ' + runs[key].title);
        a.onclick = () => {
          $('view').value = row.id;
          $('renderer').value = key;
          $('renderer').onchange();
          $('wipe').focus({ preventScroll: true });
        };
        cells[col + 1].replaceChildren(a);
      }
    }
    link('files', 'Passing presets (CSV)', 'targets.csv');
  } else hide('targets');
  for (const [k, s] of titles) link('files', s + ' routes (CSV)', 'views/' + k + '/routes.csv');
  for (const [k, s] of titles)
    if (runs[k].sweep.length) link('files', s + ' trials (CSV)', 'views/' + k + '/sweep.csv');
  $('view').onchange = scene;
  if (before.plantPixels) {
    show('map-choice');
    $('map').onchange = scene;
  }
  $('prev').onclick = () => shift(-1);
  $('next').onclick = () => shift(1);
  $('wipe').oninput = wipe;
  $('group').onchange = groups;
  $('pace').onchange = () => {
    chooseRate();
    motion();
  };
  $('rate').onchange = motion;
  $('series').onchange = points;
  $('renderer').onchange = () => {
    routes();
    scene();
    groups();
  };
  $('each').onclick = event => {
    const t = event.target.closest('a[data-view]');
    if (t) {
      $('view').selectedIndex = Number(t.dataset.view);
      scene();
      $('wipe').focus({ preventScroll: true });
    }
  };
  const base = $('viewer').parentNode;
  $('large').onclick = () => {
    $('enlarged').append($('viewer'));
    $('enlarged').showModal();
    $('wipe').focus();
    wipe();
  };
  $('close').onclick = () => $('enlarged').close();
  $('enlarged').onclose = () => {
    base.prepend($('viewer'));
    $('large').focus({ preventScroll: true });
    wipe();
  };
  routes();
  scene();
  motion();
  groups();
  let width = 0;
  new ResizeObserver(() => {
    const next = document.body.clientWidth;
    wipe();
    if (next !== width) {
      width = next;
      motion();
      loadChart();
    }
  }).observe(document.body);
}
setup();
