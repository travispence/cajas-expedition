// Printable counterpart to the interactive plot. Identical axes let each
// habitat and the three fixed-camera rendering workloads be read together.
const panels = [
  ['grass', 'Páramo grassland'],
  ['grove', 'Polylepis woodland'],
  ['shore', 'Lakeshore reeds'],
  ['flight', 'Low flight'],
  ['rock', 'Mossy rocks'],
  ['storm', 'Rain in the grove'],
];
const paint = {
  before: ['#9c4f25', '10 5'],
  base: ['#496594', '2 6'],
  after: ['#0b674c', ''],
};
const esc = v => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const fmt = v => (Number.isFinite(v) ? v.toLocaleString('en-US') : '–');
const fixed = n => Number(n.toFixed(2));

export function capacityFigure(runs) {
  const keys = Object.keys(paint).filter(k => runs[k]?.sweep?.length);
  if (!keys.includes('before') || !keys.includes('after')) return null;
  const series = (k, id) =>
    runs[k].sweep
      .filter(row => row.layer === 'all' && row.id === id && row.density > 0 && row.dt_mean > 0)
      .sort((a, b) => a.density - b.density);
  if (!panels.every(([id]) => keys.every(k => series(k, id).length >= 2))) return null;
  const values = panels.flatMap(([id]) => keys.flatMap(k => series(k, id)));
  const maxMs = Math.max(40, ...values.map(v => v.dt_mean)) * 1.08;
  const minMs = Math.min(14, ...values.map(v => v.dt_mean * 0.95));
  const high = Math.max(...values.map(v => v.density));
  const low = Math.min(...values.map(v => v.density));
  const factor = (a, b, v) => Math.log2(v / a) / Math.log2(b / a);
  const width = 1600,
    height = 1380;
  const frame = 568,
    plotH = 222;
  const pos = d => fixed(factor(low, high, d) * frame);
  const y = ms => fixed(plotH * (1 - factor(minMs, maxMs, ms)));
  const out = [];
  const text = (x, y, str, cls = '', anchor = 'start') =>
    out.push(
      '<text class="' + cls + '" x="' + x + '" y="' + y + '" text-anchor="' + anchor + '">' + esc(str) + '</text>',
    );
  const line = (x1, y1, x2, y2, stroke, extra = '') =>
    out.push(
      '<path fill="none" d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '" stroke="' + stroke + '" ' + extra + '/>',
    );
  const mark = (k, x, y) => {
    const [color] = paint[k];
    const style = 'stroke="' + color + '" stroke-width="2.5" fill="' + (k === 'after' ? color : '#f7f5ed') + '"';
    if (k === 'base')
      out.push('<rect x="' + fixed(x - 4.5) + '" y="' + fixed(y - 4.5) + '" width="9" height="9" ' + style + '/>');
    else out.push('<circle cx="' + x + '" cy="' + y + '" r="' + (k === 'before' ? 5.2 : 3.2) + '" ' + style + '/>');
  };
  const pens = k =>
    'stroke-width="' +
    (k === 'after' ? 4 : 3) +
    '" stroke-linecap="round" stroke-linejoin="round"' +
    (paint[k][1] ? ' stroke-dasharray="' + paint[k][1] + '"' : '');
  const ticks = [low];
  for (let d = 2 ** Math.ceil(Math.log2(low)); d <= high; d *= 2) {
    if (pos(d) - pos(ticks.at(-1)) >= 55 && pos(high) - pos(d) >= 50) ticks.push(d);
  }
  ticks.push(high);
  const scale = [60, 45, 30, 20, 15, 10, 7.5, 5, 3, 2, 1];
  const marks = [];
  for (const fps of scale) {
    const ms = 1000 / fps;
    if (ms < minMs || ms > maxMs || (marks.length && y(marks.at(-1).ms) - y(ms) < 20)) continue;
    marks.push({ ms, fps });
  }
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-labelledby="title description">
<title id="title">Cajas Expedition · Vegetation capacity by habitat</title>
<desc id="description">Mean frame time in milliseconds versus load multiplier at six fixed cameras. Lower is faster. Both axes use logarithmic spacing. The adjacent data tables in the comparison viewer include timing percentiles and passing levels.</desc>
<style>
text{fill:#193b31;font-family:"Avenir Next",Helvetica,Arial,sans-serif;font-size:20px;font-variant-numeric:tabular-nums}
.brand{font-weight:600;letter-spacing:3px;fill:#256047;font-size:17px}
.title{font-family:Georgia,serif;font-size:52px;letter-spacing:-1px}
.section{font-size:27px;font-weight:600;letter-spacing:-.3px}
.key{font-size:21px;font-weight:600}
.axis{fill:#4a6559;font-size:17px}
.target{font-size:17px;font-weight:600;fill:#1c493c}
.note{font-size:19px;fill:#3e584e}
</style>
<rect width="1600" height="1380" fill="#f7f5ed"/>`);
  text(70, 52, 'CAJAS EXPEDITION    /    FIELD STUDY', 'brand');
  text(68, 120, 'Vegetation capacity by habitat', 'title');
  text(70, 162, 'Mean frame time in milliseconds at each requested load. Lower is faster.', 'note');
  const res = runs.before.about.device.resolution.join(' × ');
  text(1530, 52, res + '  ·  Fixed cameras  ·  All plant layers', 'note', 'end');
  keys.forEach((k, i) => {
    const start = 844 + 236 * i,
      label = runs[k].title;
    line(start, 117, start + 55, 117, paint[k][0], pens(k));
    mark(k, start + 27, 117);
    text(start + 70, 124, label, 'key');
  });
  for (const [j, [id, label]] of panels.entries()) {
    const left = 68 + (j % 2) * 764;
    const top = 206 + Math.floor(j / 2) * 340;
    line(left, top, left + 695, top, '#b1beae');
    text(left, top + 39, label, 'section');
    const [a, b] = ['before', 'after'].map(k => series(k, id).find(r => r.density === 1)?.visible4);
    if ([a, b].every(Number.isFinite))
      text(left + 693, top + 38, '1×    ' + fmt(a) + ' → ' + fmt(b) + ' visible', 'note', 'end');
    out.push('<g transform="translate(' + (left + 54) + ' ' + (top + 62) + ')">');
    for (const { ms, fps } of marks) {
      const guide = fps >= 30;
      const y1 = y(ms);
      line(0, y1, frame, y1, guide ? '#b4c1b5' : '#d6d9ce', guide ? 'stroke-dasharray="5 5"' : '');
      text(-11, y1 + 6, Number(ms.toFixed(1)), 'axis', 'end');
      if (guide) text(frame + 12, y1 + 6, fps + ' fps', 'target');
    }
    for (const d of ticks) {
      const x = pos(d);
      line(x, plotH, x, plotH + 6, '#8da397');
      text(x, plotH + 30, fmt(d) + '×', 'axis', 'middle');
    }
    line(0, plotH, frame, plotH, '#719283');
    for (const key of keys) {
      const items = series(key, id);
      out.push(
        '<polyline fill="none" points="' +
          items.map(v => pos(v.density) + ',' + y(v.dt_mean)).join(' ') +
          '" stroke="' +
          paint[key][0] +
          '" ' +
          pens(key) +
          '/>',
      );
      for (const v of items) mark(key, pos(v.density), y(v.dt_mean));
    }
    out.push('</g>');
  }
  line(68, 1230, 1529, 1230, '#9eb3a7');
  text(
    70,
    1271,
    'Each 1× point uses its own planting. Counts compare original with ' +
      runs.after.title +
      ' at four or more depth-visible pixels per root.',
    'key',
  );
  text(
    70,
    1311,
    'Equal distances on each axis mean equal ratios. Points show measured loads. The lines connect samples, including reversals.',
    'note',
  );
  text(
    70,
    1345,
    'The guides show frame budgets. Passing a target also requires every repeat and its CPU and available GPU time checks to fit.',
    'note',
  );
  out.push('</svg>');
  return out.join('\n');
}
