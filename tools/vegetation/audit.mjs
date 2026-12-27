// A separate visibility audit. Render the world depth first, then draw each
// plant with its original displacement, atlas, dither and cutout logic. Give
// every submitted *triangle* a unique integer for this view. The single-sample
// depth winners distinguish submitted work from visible roots, area and detail.
export function audit({ T, group, conf, gl, renderer, scene, camera, world }) {
  const data = window.__vg;
  const init = data.end();
  const sources = window.__sources || new Map();
  const label = o => o.name || o.parent?.name || o.material?.name || o.material?.type || '';
  const batch = o => o.geometry?.attributes?.stemRoot ?? o.instanceMatrix;
  const eachAttr = o =>
    [
      o.instanceMatrix,
      o.instanceColor,
      ...Object.values(o.geometry?.attributes || {}).filter(a => a.isInstancedBufferAttribute),
    ].filter(Boolean);
  function tag(census = false) {
    const used = new Set();
    const totals = {},
      textures = new Map(),
      generated = new Set();
    const resident = census ? new Map() : null,
      perType = {};
    const root = new T.Vector3();
    scene.traverse(o => {
      if (!o.isMesh) return;
      const k = group(o);
      if (!k) return;
      const s = sources.get(o) ?? o;
      const info = (totals[k] ??= {
        generated: 0,
        slots: 0,
        batches: 0,
        instanceBytes: 0,
        geometryBytes: 0,
        patches: 0,
      });
      for (const mesh of s === o ? [o] : [s, o]) {
        for (const attr of eachAttr(mesh)) {
          const a = attr.array.buffer;
          data.attributes.set(a, k);
          if (!used.has(a)) {
            info.instanceBytes += a.byteLength;
            used.add(a);
          }
        }
      }
      for (const a of [...Object.values(o.geometry.attributes), o.geometry.index]) {
        if (!a || a.isInstancedBufferAttribute) continue;
        const b = a.array?.buffer ?? a.data?.array?.buffer;
        if (b && !used.has(b)) {
          info.geometryBytes += b.byteLength;
          used.add(b);
        }
      }
      for (const property of ['map', 'alphaMap', 'normalMap']) {
        const tx = o.material?.[property];
        if (!tx?.image || textures.has(tx)) continue;
        const { height, width } = tx.image;
        if (height && width)
          textures.set(tx, {
            name: label(o),
            kind: k,
            property,
            width,
            height,
            mip: !!tx.generateMipmaps,
            bytes: Math.round(width * height * 4 * (tx.generateMipmaps ? 4 / 3 : 1)),
          });
      }
      if (generated.has(s)) return;
      generated.add(s);
      info.batches++;
      if (batch(s)) {
        info.generated += s.count;
        info.slots += batch(s).count;
        if (resident) {
          const m = batch(s).array,
            form = s.geometry.attributes.plantKind;
          for (let i = 0; i < s.count; i++) {
            root.fromArray(m, s.instanceMatrix ? 16 * i + 12 : 4 * i);
            root.applyMatrix4(o.matrixWorld);
            const id = Math.round(root.x * 1000) * 100000000 + Math.round(root.z * 1000);
            if (resident.has(id)) continue;
            resident.set(id, 1);
            const name = form ? (['straw', 'green', 'cushion', 'puya', 'shrub'][form.getX(i)] ?? k) : k;
            perType[name] = (perType[name] || 0) + 1;
            info.roots = (info.roots || 0) + 1;
          }
        }
      } else info.patches++;
    });
    return { totals, perType, resident: resident?.size, atlas: [...textures.values()] };
  }
  const begin = () => {
    tag();
    data.begin();
  };
  const end = () => data.end();
  const fresh = () => ({
    submitted: 0,
    batches: 0,
    geometry: 0,
    visible: 0,
    visibleTriangles: 0,
    pixels: 0,
    cutout: 0,
    blended: 0,
    shadow: 0,
  });
  async function shadows(step, frame) {
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const map = renderer.shadowMap,
      original = map.render;
    const queries = [],
      gpu = [],
      cpu = [];
    if (!map.enabled) return { enabled: false, cpu, gpu };
    let open = false;
    map.render = function (...args) {
      if (open) return original.apply(map, args);
      const q = ext ? gl.createQuery() : null;
      open = true;
      if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      const t = performance.now();
      const result = original.apply(map, args);
      cpu.push(+(performance.now() - t).toFixed(3));
      if (q) {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        queries.push(q);
      }
      open = false;
      return result;
    };
    try {
      for (let k = 0; k < 7; k++) {
        await frame();
        step();
      }
    } finally {
      map.render = original;
    }
    for (let i = 0; i < 20 && queries.length; i++) {
      await frame();
      const skip = gl.getParameter(ext.GPU_DISJOINT_EXT);
      while (queries.length && (skip || gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE))) {
        const q = queries.shift();
        if (!skip) gpu.push(+(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6).toFixed(4));
        gl.deleteQuery(q);
      }
    }
    for (const q of queries) gl.deleteQuery(q);
    return { enabled: true, cpu, gpu };
  }
  const clean = x => Math.round(1000 * x) / 1000;
  async function inspect({ step, frame }) {
    const r = renderer,
      original = r.renderBufferDirect,
      inventory = tag(conf.mode === 'audit');
    const programs = r.info.programs;
    const stats = {
      ...inventory,
      initial: init,
      total: fresh(),
      layers: {},
      draws: [],
      programs: programs.length,
      materialSwitches: 0,
      programSwitches: 0,
      passes: {},
      textures: r.info.memory.textures,
      geometries: r.info.memory.geometries,
    };
    const shaders = new Set(),
      materials = new Set(),
      used = new Set(),
      veg = new Set(),
      names = new Map();
    let prevProgram, prevMaterial;
    data.begin();
    await frame();
    r.renderBufferDirect = function (cam, sc, g, m, obj, part) {
      const before = r.info.render.triangles,
        calls = r.info.render.calls;
      const value = original.call(this, cam, sc, g, m, obj, part);
      if (calls === r.info.render.calls) return value;
      const tri = r.info.render.triangles - before;
      const key = cam === camera ? 'main' : m.isMeshDepthMaterial ? 'shadow' : 'aux';
      const pass = (stats.passes[key] ??= { triangles: 0, calls: 0 });
      pass.triangles += tri;
      pass.calls++;
      if (prevProgram !== data.program) stats.programSwitches++;
      if (prevMaterial !== m) stats.materialSwitches++;
      prevProgram = data.program;
      prevMaterial = m;
      used.add(data.program);
      const k = group(obj);
      if (!k) {
        if (obj.isInstancedMesh) names.set(label(obj), tri + (names.get(label(obj)) || 0));
        return value;
      }
      const n = label(obj);
      const q = (stats.layers[k] ??= fresh());
      if (key === 'shadow') {
        q.shadow += tri;
        stats.total.shadow += tri;
        return value;
      }
      if (key !== 'main') return value;
      veg.add(obj);
      shaders.add(data.program);
      materials.add(m);
      for (const item of [stats.total, q]) {
        item.submitted += batch(obj) ? obj.count : 0;
        item.batches++;
        item.geometry += tri;
        if (m.alphaTest > 0) item.cutout += tri;
        if (m.transparent) item.blended += tri;
      }
      stats.draws.push({
        k,
        n,
        tri,
        instances: batch(obj) ? obj.count : 0,
        program: data.programs.get(data.program),
        material: m.id,
        cutout: m.alphaTest || 0,
        blend: !!m.transparent,
      });
      return value;
    };
    try {
      step();
    } finally {
      r.renderBufferDirect = original;
    }
    stats.frame = data.end();
    stats.unassigned = Object.fromEntries(names);
    stats.activePrograms = used.size;
    stats.plantPrograms = shaders.size;
    stats.materials = materials.size;
    if (data.variant) stats.variants = (await Promise.all(Array.from(shaders, data.variant))).filter(Boolean);
    if (conf.mode !== 'count') stats.shadowCost = await shadows(step, frame);
    if (conf.mode === 'probe') return { stats };
    // Keep visibility instrumentation separate from the linked-program counts.
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight;
    const target = new T.WebGLRenderTarget(w, h, { depthBuffer: true, samples: 0 });
    const beforeScene = scene.onBeforeRender,
      afterScene = scene.onAfterRender,
      background = scene.background;
    const auto = r.autoClear,
      shadow = r.shadowMap.autoUpdate,
      dirty = r.shadowMap.needsUpdate,
      previous = r.getRenderTarget();
    const restore = [],
      expanded = new Map(),
      blocks = [],
      pixel = new Uint8Array(w * h * 4);
    const clear = r.getClearColor(new T.Color()),
      alpha = r.getClearAlpha();
    let next = 1,
      kind = 'depth',
      ids;

    try {
      scene.onBeforeRender = () => {};
      scene.onAfterRender = () => {};
      r.shadowMap.autoUpdate = false;
      r.shadowMap.needsUpdate = false;
      r.setRenderTarget(target);
      r.autoClear = false;
      scene.background = null;
      r.setClearColor(0, 0);
      r.clear();
      r.renderBufferDirect = function (cam, sc, g, m, obj, part) {
        const plant = veg.has(obj);
        if (kind === 'depth' ? plant || !m.depthWrite : !plant) return;
        original.call(this, cam, sc, g, m, obj, part);
      };
      r.render(scene, camera);
      r.clear(true, false, false);
      for (const obj of veg) {
        const g = obj.geometry,
          m = obj.material,
          k = group(obj),
          n = label(obj);
        const instanceN = batch(obj) ? obj.count : 1;
        if (!instanceN || !m.isMaterial) continue;
        const first = g.drawRange.start || 0;
        const length = Math.min((g.index?.count ?? g.attributes.position.count) - first, g.drawRange.count);
        const tri = Math.floor(length / 3);
        if (!tri) continue;
        const from = next;
        next += tri * instanceN;
        const start = from - Math.floor(first / 3);
        const key = { value: new T.Vector4(start % 65536, tri, Math.floor(start / 65536), 0) };
        blocks.push({ obj, k, n, from, to: next, tri, instanceN });
        if (g.index) {
          if (!expanded.has(g)) {
            const out = g.toNonIndexed();
            out.setDrawRange(first, g.drawRange.count);
            out.boundingSphere = g.boundingSphere;
            if (g.isInstancedBufferGeometry) {
              out.isInstancedBufferGeometry = true;
              out.instanceCount = g.instanceCount;
            }
            for (const [attr, a] of Object.entries(g.attributes))
              if (a.isInstancedBufferAttribute) out.setAttribute(attr, a);
            expanded.set(g, out);
          }
          obj.geometry = expanded.get(g);
        }
        const mat = m.clone(),
          cache = m.customProgramCacheKey();
        mat.transparent = false;
        mat.depthWrite = true;
        mat.alphaToCoverage = false;
        mat.toneMapped = false;
        mat.blending = T.NoBlending;
        mat.customProgramCacheKey = () => cache + '-coverage';
        mat.onBeforeCompile = function (sh, renderer) {
          m.onBeforeCompile.call(m, sh, renderer);
          sh.uniforms.uCountID = key;
          sh.uniforms.uSurfaceTags = { value: new T.Vector2(Number(m.alphaTest > 0), Number(!!m.transparent)) };
          const rename = s => s.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, 'void counted(){');
          sh.vertexShader =
            'uniform vec4 uCountID;flat out highp uint vCountID;\n' +
            rename(sh.vertexShader) +
            '\nvoid main(){ counted();vCountID=uint(uCountID.x)+(uint(uCountID.z)<<16u)+uint(uCountID.y)*uint(gl_InstanceID)+uint(gl_VertexID)/3u;}';
          sh.fragmentShader =
            'uniform vec4 uCountID;uniform vec2 uSurfaceTags;flat in highp uint vCountID;\n' +
            rename(sh.fragmentShader) +
            '\nvoid main(){ if(uCountID.w<2.)counted();gl_FragColor=uCountID.w>0.?vec4(1.,uSurfaceTags,1.)/255.:vec4((uvec4(vCountID)>>uvec4(0,8,16,24))&255u)/255.;}';
        };
        obj.material = mat;
        restore.push({ obj, m, mat, g, key });
      }
      kind = 'id';
      if (next > 75000000) throw Error('Reduce density to stay inside the diagnostic memory limit.');
      r.render(scene, camera);
      r.readRenderTargetPixels(target, 0, 0, w, h, pixel);
      const counts = new Uint32Array(next);
      for (let i = 0; i < pixel.length; i += 4) {
        const id = pixel[i] + pixel[i + 1] * 256 + pixel[i + 2] * 65536 + pixel[i + 3] * 16777216;
        if (id > 0 && id < next) counts[id]++;
      }
      if (conf.mode === 'audit') {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d'),
          a = ctx.createImageData(w, h);
        const colors = {
          wood: 0x569c86,
          flower: 0xf8b2c8,
          meadow: 0xe8c568,
          tussock: 0xc2d97c,
          shore: 0x70cbeb,
          puya: 0xc8c0fb,
          taller: 0xd58e51,
          understory: 0xfa8051,
        };
        const palette = new Uint32Array(next);
        for (const { k, from, to } of blocks) palette.fill(colors[k] ?? 0xfff3da, from, to);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const t = 4 * (x + y * w),
              offset = 4 * (x + (h - y - 1) * w);
            const id = pixel[t] + pixel[t + 1] * 256 + pixel[t + 2] * 65536 + pixel[t + 3] * 16777216;
            const c = palette[id] || 0x142521;
            a.data[offset] = c >> 16;
            a.data[offset + 1] = (c >> 8) & 255;
            a.data[offset + 2] = c & 255;
            a.data[offset + 3] = 255;
          }
        ctx.putImageData(a, 0, 0);
        ids = canvas.toDataURL().split(',')[1];
      }
      const roots = new Map(),
        dist = {},
        bands = [2, 5, 12, 30, 100, 1000, Infinity];
      const vec = new T.Vector3(),
        matrix = new T.Matrix4();

      for (const { obj, k, n, from, to, tri, instanceN } of blocks) {
        const q = stats.layers[k],
          a = batch(obj)?.array;
        const kinds = obj.geometry.attributes.plantKind;
        let lit = 0;
        for (let t = 0; t < instanceN; t++) {
          let np = 0,
            nt = 0;
          for (let i = from + tri * t, limit = i + tri; i < limit; i++)
            if (counts[i]) {
              np += counts[i];
              nt++;
            }
          if (!np) continue;
          lit++;
          for (const d of [stats.total, q]) {
            d.pixels += np;
            d.visibleTriangles += nt;
          }
          if (!a) continue;
          vec.fromArray(a, obj.instanceMatrix ? t * 16 + 12 : t * 4).applyMatrix4(obj.matrixWorld);
          // Same world-space root can submit several meshes or both LODs.
          const id = [vec.x, vec.z].map(x => Math.round(1000 * x)).join(',');
          const groupName = kinds ? (['straw', 'green', 'cushion', 'puya', 'shrub'][kinds.getX(t)] ?? k) : k;
          let root = roots.get(id);
          if (!root) {
            root = { d: camera.position.distanceTo(vec), category: k, name: groupName, px: 0 };
            roots.set(id, root);
          }
          root.px += np;
        }
        const entry = stats.draws.find(d => d.n === n && d.instances === instanceN && d.lit == null);
        if (entry) entry.lit = lit;
      }
      const countsByClass = {},
        larger = {};
      for (const r of roots.values()) {
        stats.layers[r.category].visible++;
        stats.total.visible++;
        countsByClass[r.name] = (countsByClass[r.name] || 0) + 1;
        const band = bands.find(x => x >= r.d);
        const val = (dist[band] ??= { roots: 0, px: 0, solid: 0 });
        val.roots++;
        val.px += r.px;
        if (r.px >= 4) val.solid++;
        for (const limit of [1, 4, 16, 64, 256, 1024]) if (r.px >= limit) larger[limit] = (larger[limit] || 0) + 1;
      }
      stats.dist = dist;
      stats.byType = countsByClass;
      stats.atLeastPixels = larger;
      stats.coverage = clean((stats.total.pixels * 100) / (w * h));
      // Sum fragments that survive cutout and dithering if depth did not
      // reject them. This counts hidden work too, not measured GPU cycles.
      r.clear();
      for (const { mat, key } of restore) {
        key.value.w = 1;
        mat.depthTest = false;
        mat.depthWrite = false;
        mat.blending = T.CustomBlending;
        mat.blendEquation = T.AddEquation;
        mat.blendSrc = T.OneFactor;
        mat.blendDst = T.OneFactor;
      }
      kind = 'layers';
      r.render(scene, camera);
      r.readRenderTargetPixels(target, 0, 0, w, h, pixel);
      let sum = 0,
        cutout = 0,
        blended = 0,
        n = 0,
        max = 0;
      for (let i = 0; i < pixel.length; i += 4) {
        sum += pixel[i];
        cutout += pixel[i + 1];
        blended += pixel[i + 2];
        if (pixel[i]) n++;
        max = Math.max(max, pixel[i]);
      }
      stats.overdraw = {
        survived: sum,
        cutout,
        blended,
        area: n,
        max,
        mean: clean(sum / Math.max(n, 1)),
        hiddenAndOverlapping: clean(sum / Math.max(stats.total.pixels, 1)),
      };
      if (conf.mode === 'audit') {
        // Same displaced triangles, but no fragment discards. R counts all
        // coverage, G alpha-tested materials, B transparent materials.
        // Dither and shader visibility guards also discard some samples.
        r.clear();
        for (const { key } of restore) key.value.w = 2;
        r.render(scene, camera);
        r.readRenderTargetPixels(target, 0, 0, w, h, pixel);
        const raw = { all: 0, cutout: 0, blended: 0, saturated: 0 };
        for (let i = 0; i < pixel.length; i += 4) {
          raw.all += pixel[i];
          raw.cutout += pixel[i + 1];
          raw.blended += pixel[i + 2];
          if (pixel[i] === 255) raw.saturated++;
        }
        if (raw.all < sum || raw.cutout < cutout || raw.blended < blended)
          throw Error('Discard-free coverage was smaller than cutout coverage');
        stats.overdraw.raw = raw;
      }
    } finally {
      r.renderBufferDirect = original;
      for (const { obj, m, mat, g } of restore) {
        obj.material = m;
        obj.geometry = g;
        mat.dispose();
      }
      for (const geo of expanded.values()) {
        // The nonindexed ID pass borrows the live instance buffers. Disposing
        // them here leaves stale VAOs on the *next* real camera position.
        for (const [key, a] of Object.entries(geo.attributes))
          if (a.isInstancedBufferAttribute) geo.deleteAttribute(key);
        geo.dispose();
      }
      r.setRenderTarget(previous);
      target.dispose();
      r.setClearColor(clear, alpha);
      r.autoClear = auto;
      r.shadowMap.autoUpdate = shadow;
      r.shadowMap.needsUpdate = dirty;
      scene.background = background;
      scene.onBeforeRender = beforeScene;
      scene.onAfterRender = afterScene;
    }
    return { stats, ids };
  }
  return { begin, end, inspect };
}
