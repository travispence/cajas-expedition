// Untimed readbacks along the real sprint, glide and boost. Project a fixed
// two-metre ground grid into successive frames. Texture, brightness and their
// change are appearance proxies. Foreground occlusion and parallax still count.
export function transition({ T, camera, gl, world }, base, v) {
  const w = gl.drawingBufferWidth,
    h = gl.drawingBufferHeight;
  const rgb = new Uint8Array(w * h * 4);
  const s = Math.sin(base.heading),
    c = Math.cos(base.heading);
  const pv = new T.Matrix4(),
    p = new T.Vector3();
  const rows = [],
    bins = Array.from({ length: 90 }, (_, i) => ({
      meters: i * 5 + 2.5,
      n: 0,
      pairs: 0,
      luma: 0,
      contrast: 0,
      delta: 0,
      change: 0,
      sharp: 0,
    }));
  for (let z = 0; z <= Math.ceil(v.travel + 450); z += 2) {
    const row = [];
    for (let x = -126; x <= 126; x += 2) {
      const X = base.x + s * z + c * x,
        Z = base.z - c * z + s * x;
      if (world.sampleWater(X, Z)) continue;
      row.push({ X, Z, Y: world.sampleBase(X, Z), when: -2 });
    }
    rows.push(row);
  }
  const Y = i => (rgb[i] * 54 + rgb[i + 1] * 183 + rgb[i + 2] * 19) / 256;
  const ridge = new Float64Array(256);
  function sample(frame, k) {
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgb);
    const here = v.travel * k,
      eye = camera.position;
    ridge.fill(-1);
    for (let i = Math.floor(here / 2); i < Math.min(rows.length, here / 2 + 226); i++) {
      for (const site of rows[i]) {
        p.set(site.X, site.Y, site.Z);
        const d = p.distanceTo(eye);
        if (d < 4 || d >= 450) continue;
        p.applyMatrix4(pv);
        if (Math.abs(p.x) > 0.82 || Math.abs(p.y) > 0.98 || p.z > 1) continue;
        const sector = Math.floor((p.x + 1) * 128);
        if (p.y < ridge[sector] - 0.006) continue;
        if (p.y > ridge[sector]) ridge[sector] = p.y;
        const x = Math.floor((p.x + 1) * w * 0.5),
          y = Math.floor((p.y + 1) * h * 0.5);
        if (x < 3 || y < 3 || x >= w - 3 || y >= h - 3) continue;
        let luma = 0,
          square = 0;
        for (let row = y - 2; row <= y + 2; row++)
          for (let col = x - 2; col <= x + 2; col++) {
            const l = Y(4 * (row * w + col));
            luma += l;
            square += l * l;
          }
        luma /= 25;
        const contrast = Math.sqrt(Math.max(0, square / 25 - luma * luma));
        const b = bins[Math.floor(d / 5)];
        b.n++;
        b.luma += luma;
        b.contrast += contrast;
        if (site.when === frame - 1) {
          b.pairs++;
          const delta = Math.abs(luma - site.luma);
          b.change += luma - site.luma;
          b.delta += delta;
          if (delta > 12) b.sharp++;
        }
        site.luma = luma;
        site.when = frame;
      }
    }
  }
  function finish() {
    for (const b of bins) {
      for (const name of ['luma', 'contrast', 'delta', 'change', 'sharp']) {
        const count = name === 'luma' || name === 'contrast' ? b.n : b.pairs;
        b[name] = count ? +(b[name] / count).toFixed(5) : null;
      }
    }
    return bins;
  }
  return { sample, finish };
}
