import { random } from './seeded-random.mjs';

// Out-of-focus illustrative valley. Paint into the texture once per aspect
// ratio, keeping each ridge farther from the focal plane than the grasses.
export function backdrop(width, height) {
  const paper = document.createElement('canvas');
  const w = paper.width = 720, h = paper.height = Math.round(w * height / width);
  const ctx = paper.getContext('2d', { willReadFrequently: true }), rng = random(405879763);
  function wash(y, bottom, topColor, baseColor) {
    const g = ctx.createLinearGradient(0, y, 0, bottom);
    g.addColorStop(0, topColor);
    g.addColorStop(1, baseColor);
    return g;
  }
  ctx.fillStyle = wash(0, .5 * h, '#8ab8c6', '#fcf2d7');
  ctx.fillRect(0, 0, w, h);
  function dab(x, y, rx, ry, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.filter = 'blur(10px)';
  for (let i = 0; i < 48; i++) {
    const x = rng() * w;
    dab(x, h * (.11 + .12 * Math.sin(x / w * 7) + .1 * rng()), 118 * rng(), h * .063 * rng(), '#fffdf135');
  }
  for (const [level, bias, sky, base] of [
    [.26, .06, '#698999','#ced6bd'], [.38, -.16, '#496e75','#b9c6a8'],
    [.51, .14, '#33595b','#97ac8a'], [.63, -.27, '#435d46','#8d9957'],
    [.81, .15, '#7e8544','#4d5938']
  ]) {
    ctx.filter = 'blur(5px)';
    const path = new Path2D();
    path.moveTo(-60, h + 60);
    let noise = 0;
    for (let x = -60; x <= w + 60; x += 6) {
      const u = x / w;
      noise = noise * .82 + .018 * (rng() - .5);
      const y = level + bias * (u - .5) + .062 * Math.sin(8 * u + 31 * level)
        + .029 * Math.sin(21 * u + level * 26) + .012 * Math.cos(52 * u + level * 12);
      path.lineTo(x, h * (y + noise));
    }
    path.lineTo(w + 64, h + 64);
    ctx.fillStyle = wash((level - .08) * h, (level + .23) * h, sky, base);
    ctx.fill(path);
    if (level === .51) {
      ctx.fillStyle = wash(h * .565, h * .735, '#c6d8ce', '#517f80');
      ctx.fillRect(-32, h * .566, w + 64, h * .19);
    }
  }
  // Tufts against the lake and close, amber stems along the edges.
  const turf = document.createElement('canvas');
  turf.width = w; turf.height = h;
  const c = turf.getContext('2d', { willReadFrequently: true });
  for (let i = 0; i < 145; i++) {
    const x = rng() * w, y = h * (.84 + rng() * .24);
    const size = h * (.11 + rng() * (.13 + .25 * Math.abs(x / w - .5)));
    for (let j = 0; j < 38; j++) {
      const reach = (rng() - .42) * size * .87, top = y - size * (.45 + rng() * .55);
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + reach * .24, y - size * .5, x + reach, top);
      c.strokeStyle = ['#483b1c','#263f2c','#657337','#c8923e','#d7b25e','#edce84'][Math.floor(rng() * 6)];
      c.lineWidth = 1 + rng() * 2.6;
      c.stroke();
    }
  }
  ctx.filter = 'blur(5px)';
  ctx.drawImage(turf, -24, 0, w + 48, h + 24);
  ctx.filter = 'blur(2px)';
  for (let i = 0; i < 95; i++) {
    const r = 1 + 8 * rng();
    dab(w * rng(), h * (.63 + .42 * rng()), r, r, '#fff0af29');
  }
  return paper;
}
