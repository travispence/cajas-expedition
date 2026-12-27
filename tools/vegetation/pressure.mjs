// Controlled render-load test. The original game has no density sliders.
// Hold the actual camera and its culling result fixed. Add seeded neighbours
// around each submitted root, seated back on the same terrain. Keep geometry,
// programs, atlas cells, cutouts, shadow rules and lighting. The moving route
// runs separately and includes streaming these locked-pose trials exclude.
export function pressure({ T, scene, camera, world, group }) {
  const view = new T.Frustum(),
    mat = new T.Matrix4();
  const before = scene.onBeforeRender;
  let installed = false,
    pools = [],
    detail;
  function release() {
    if (!installed) return;
    for (const p of pools) {
      Object.assign(p.o, p.original);
      for (const [key, a] of p.attributes) p.o.geometry.setAttribute(key, a);
    }
    installed = false;
  }
  function apply() {
    if (installed) return;
    for (const p of pools) {
      Object.assign(p.o, p.loaded);
      for (const [key, a] of p.copies) p.o.geometry.setAttribute(key, a);
    }
    installed = true;
  }
  function reset() {
    if (pools.length) {
      apply();
      for (const { o, loaded } of pools) {
        const g = loaded.geometry;
        if (g) {
          // Keep the shared base geometry resident between pressure trials.
          g.setIndex(null);
          for (const [key, a] of Object.entries(g.attributes))
            if (!a.isInstancedBufferAttribute) g.deleteAttribute(key);
          g.dispose();
        } else o.dispose();
      }
      release();
    }
    scene.onBeforeRender = before;
    pools = [];
    detail = {};
  }
  function fraction(x, z, j) {
    let v =
      (Math.imul(Math.round(x * 1000), 12347) ^ Math.imul(Math.round(z * 1000), 53681) ^ Math.imul(j, 2873)) >>> 0;
    v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
    v = Math.imul(v ^ (v >>> 15), 0x846ca68b);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  }
  function select(layer, level) {
    reset();
    const begin = performance.now();
    view.setFromProjectionMatrix(mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let marked = 0,
      output = 0,
      skipped = 0,
      transferred = 0;
    scene.traverseVisible(o => {
      const packed = o.geometry?.attributes.stemRoot;
      if (!(packed || o.isInstancedMesh) || !o.count || (o.frustumCulled && !view.intersectsObject(o))) return;
      const category = group(o);
      if (!category) return;
      const kinds = o.geometry.attributes.plantKind;
      const family = kinds && ['shrub', 'cushion', 'puya', 'tuft'].includes(layer);
      const tufts = layer === 'tuft' && category === 'tussock';
      const bank = (layer === 'sedge' || layer === 'rush') && /Bank sedges/.test(o.name);
      if (layer !== 'all' && !bank && !tufts && !family && category !== layer) return;
      const selected = layer === 'shrub' ? 4 : layer === 'cushion' ? 2 : 3;
      const match = i => !family || (tufts ? kinds.getX(i) < 2 : kinds.getX(i) === selected);
      // Avoid scaling every sibling in a mixed atlas to stress one species.
      let matches = 0;
      if (family) {
        for (let i = 0; i < o.count; i++) if (match(i)) matches++;
      } else matches = o.count;
      if (!matches) return;
      marked += matches;
      if (level === 1) {
        output += matches;
        return;
      }
      const capacity = o.count + matches * (Math.max(1, Math.ceil(level)) - 1);
      const fields = Object.entries(o.geometry.attributes).filter(
        ([, a]) => a.isInstancedBufferAttribute && a !== packed,
      );
      const attr = n =>
        new T.InstancedBufferAttribute(new n.array.constructor(capacity * n.itemSize), n.itemSize, n.normalized);
      const original = {
        count: o.count,
        instanceMatrix: o.instanceMatrix,
        instanceColor: o.instanceColor,
        onBeforeShadow: o.onBeforeShadow,
        onAfterShadow: o.onAfterShadow,
      };
      const matrix = attr(packed ?? o.instanceMatrix),
        colors = o.instanceColor ? attr(o.instanceColor) : null;
      const copies = fields.map(([key, a]) => [key, attr(a)]);
      const a = (packed ?? o.instanceMatrix).array,
        b = matrix.array,
        size = matrix.itemSize,
        origin = packed ? 0 : 12;
      const wet = category === 'shore',
        rock = category === 'understory',
        tree = category === 'wood';
      const spread =
        {
          meadow: 0.28,
          tussock: 1.15,
          flower: 0.82,
          wood: 4.1,
          shore: 0.43,
          puya: 1.08,
          understory: 0.13,
          taller: 1.17,
        }[category] ?? 0.73;
      const prefix = new Uint32Array(o.count + 1);
      let cursor = 0;
      for (let i = 0; i < o.count; i++) {
        const picked = match(i),
          rate = picked ? level : 1;
        const k = size * i,
          x = a[k + origin],
          y = a[k + origin + 1],
          z = a[k + origin + 2];
        const chosen = Math.floor(rate) + Number(fraction(x, z, 0) < rate % 1);
        let ground;
        for (let j = 0; j < chosen; j++) {
          let u = x,
            v = z,
            h = y;
          if (j) {
            const angle = fraction(x, z, 0) * 6.28318531 + 2.39996323 * j;
            const r = (0.38 + 0.62 * fraction(x, z, j)) * spread;
            u += r * Math.sin(angle);
            v += r * Math.cos(angle);
            if (!wet && !rock) {
              if (world.onTrail(u, v) || world.sampleWater(u, v)) {
                skipped++;
                continue;
              }
              ground ??= world.sampleBase(x, z);
              h += world.sampleBase(u, v) - ground;
            }
          }
          const off = cursor * size;
          for (let m = 0; m < size; m++) b[off + m] = a[k + m];
          b[off + origin] = u;
          b[off + origin + 1] = h;
          b[off + origin + 2] = v;
          if (colors) for (let m = 0; m < 3; m++) colors.array[cursor * 3 + m] = o.instanceColor.array[i * 3 + m];
          for (let f = 0; f < fields.length; f++) {
            const src = fields[f][1],
              dst = copies[f][1];
            for (let m = 0; m < src.itemSize; m++)
              dst.array[cursor * src.itemSize + m] = src.array[i * src.itemSize + m];
          }
          if (picked) output++;
          cursor++;
        }
        prefix[i + 1] = cursor;
      }
      if (cursor > matrix.count) throw Error('Stress buffer overflow ' + o.name);
      transferred +=
        b.byteLength + (colors?.array.byteLength || 0) + copies.reduce((n, [, a]) => n + a.array.byteLength, 0);
      if (packed) {
        const g = new T.InstancedBufferGeometry();
        g.setIndex(o.geometry.index);
        for (const [key, attr] of Object.entries(o.geometry.attributes)) g.setAttribute(key, attr);
        for (const [key, attr] of copies) g.setAttribute(key, attr);
        g.setAttribute('stemRoot', matrix);
        g.instanceCount = cursor;
        const { start, count } = o.geometry.drawRange;
        g.setDrawRange(start, count);
        pools.push({
          o,
          loaded: { count: cursor, geometry: g },
          original: { count: o.count, geometry: o.geometry },
          attributes: [],
          copies: [],
        });
        return;
      }
      const loaded = { instanceMatrix: matrix, instanceColor: colors, count: cursor };
      if (o.castShadow) {
        loaded.onBeforeShadow = function (...args) {
          o.count = original.count;
          original.onBeforeShadow.apply(o, args);
          o.count = prefix[o.count] ?? cursor;
        };
        loaded.onAfterShadow = function (...args) {
          original.onAfterShadow.apply(o, args);
          o.count = cursor;
        };
      }
      pools.push({ o, loaded, original, attributes: fields, copies });
    });
    // The boulder camera looks away from the bank. It deliberately checks
    // for a culled draw. The separate stream camera ('rush') must still
    // submit sedges. Record the former as a negative control, never a win.
    if (!marked && layer !== 'sedge') throw Error('No active roots in ' + layer + ' at this pose');
    detail = { marked, output, skipped, generatedMs: +(performance.now() - begin).toFixed(2), transferred };
    if (!marked) detail.culled = true;
    if (marked && level !== 1)
      scene.onBeforeRender = function (...args) {
        release();
        before.apply(this, args);
        if (args[2] === camera) apply();
      };
  }
  return { select, release, reset, stats: () => detail };
}
