// Serialized into the game's module by the local replay. Camera positions
// use the real fitted terrain. Capture and diagnostics never enter a timed run.
export function install(inspect, stress, group, transition) {
  const frame = () => new Promise(r => requestAnimationFrame(r));
  const T = THREE;
  let gl, timer, conf, hike, v, base, origin, macro, temper, probe;
  let pending = [],
    discarded = 0;
  const number = x => +x.toFixed(3),
    xyz = a => a.toArray().map(number);
  const shot = () => ({
    position: xyz(camera.position),
    rotation: xyz(camera.quaternion),
    fov: number(camera.fov),
    near: number(camera.near),
    at: number(elapsed),
    weather:
      world.livingSky &&
      [world.livingSky.rain, world.livingSky.cover, world.livingSky.wetness].map(x => number(x ?? 0)),
  });
  function info() {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      gpu: gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
      timer: !!timer,
      gl: gl.getParameter(gl.VERSION),
      samples: gl.getParameter(gl.SAMPLES),
      maxSamples: gl.getParameter(gl.MAX_SAMPLES),
      context: gl.getContextAttributes(),
      userAgent: navigator.userAgent,
      dpr: devicePixelRatio,
      resolution: [gl.drawingBufferWidth, gl.drawingBufferHeight],
    };
  }
  async function setup(c) {
    conf = c;
    gl = renderer.getContext();
    timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    hike = makeHike(await (await fetch(new URL('../data/routes.json', import.meta.url))).json());
    cleanView(true);
    setQuality(conf.quality);
    const args = { T, group, conf, gl, renderer, scene, camera, world };
    if (c.mode === 'pressure' || c.mode === 'count') temper = stress(args);
    if (window.__vg) probe = inspect(args);
    return info();
  }
  function getPose(k) {
    const { x, z, heading, pitch, mode } = base,
      d = k * (v.travel || 0);
    const u = x + Math.sin(heading) * d,
      w = z - Math.cos(heading) * d;
    const y = v.absolute
      ? base.y
      : base.rail
        ? T.MathUtils.lerp(base.rail[Math.floor(k * 32)], base.rail[Math.ceil(k * 32)], (k * 32) % 1)
        : world.sampleHeight(u, w) + base.height;
    return {
      x: u,
      y,
      z: w,
      mode,
      actualSpeed: mode === 'walk' ? 1.45 : 45,
      heading: heading + (k - 0.5) * v.pan,
      pitch: pitch + (v.steady ? 0 : 0.024 * Math.sin(2 * Math.PI * k)),
    };
  }
  function pose(k) {
    window.__markPose = getPose(k);
    window.__setPose = () => {
      const { x, y, z, heading, pitch } = window.__markPose;
      if (v.flower && macro) {
        const a = heading,
          r = macro.range;
        camera.position.set(macro.at.x - Math.sin(a) * r, macro.at.y + 0.36 * r, macro.at.z + Math.cos(a) * r);
        camera.lookAt(macro.at);
        camera.fov = 30;
        camera.near = Math.max(0.03, 0.4 * r);
      } else {
        const h = base.mode === 'walk' ? y - 0.21 + 0.017 * Math.sin(30 * k) : y;
        camera.position.set(x, h, z);
        camera.rotation.set(pitch, -heading, 0, 'YXZ');
        camera.fov = base.mode === 'walk' ? 67 : 66;
        camera.near = 0.18;
      }
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    };
  }
  function step(k) {
    temper?.release();
    pose(temper ? conf.shot : k);
    animate(previousTime + 1000 / 60);
  }
  async function loadPlants() {
    if (conf.strategy === 'bare' || camera.position.y - world.sampleBase(camera.position.x, camera.position.z) > 120)
      return;
    const until = performance.now() + 15000;
    while (!world.wildFlora.cell && performance.now() < until) await frame();
    if (!world.wildFlora.cell) throw Error('Missing flora atlas');
    const { finishPlantLoads } = await import('./plant-geometry.js');
    world.wildFlora.update(camera, true, world.getRenderSettings().quality);
    await finishPlantLoads();
  }
  async function prepare(id, path) {
    window.__markPose = null;
    window.__setPose = null;
    if (lens.active) closePanels();
    cleanView(true);
    preferences.walkFirstPerson = true;
    if (temper) temper.reset();
    macro = null;
    v = { id, ...path };
    window.restartSequence(conf.seed);
    if (world.getRenderSettings().workbenchPlants !== !!v.art) await world.setPlantArtwork(!!v.art);
    if (v.wetland) visitTogllacocha('walk');
    if (v.rocks) visitBoulderBank(world.llaviucuBoulders.view);
    let walk = v.walk;
    if (v.station) {
      const a = hike.at(v.station);
      walk = [a.x, a.z, bearing(a, hike.at(v.station + 17)), -0.135];
    }
    const [x, z, heading, pitch] = walk ?? [pilot.x, pilot.z, pilot.heading, pilot.pitch];
    base = { x, z, heading, pitch, mode: 'walk', height: 1.85 };
    if (v.flight) {
      const [x, z, height, heading, pitch] = v.flight;
      base = { x, z, height, heading, pitch, mode: 'flight', y: height };
      chase = false;
      if (!v.absolute) {
        const rail = Array.from({ length: 33 }, (_, i) => {
          const d = (i * (v.travel || 0)) / 32;
          return world.sampleBase(x + Math.sin(heading) * d, z - Math.cos(heading) * d) + height;
        });
        base.rail = rail.map((h, i) => (h * 2 + (rail[i - 1] ?? h) + (rail[i + 1] ?? h)) * 0.25);
      }
    }
    placePilot(getPose(0));
    atmosphere(v.at ? 'living' : 'daylight', false);
    if (v.at) weather.seek(v.at, { sunHour: v.hour, recenter: true, play: true });
    world.setVegetation(conf.strategy !== 'bare');
    if (world.vegetation?.apply) {
      world.vegetation.apply(conf.planting);
      if (conf.plantScale !== undefined) {
        const active = world.vegetation.settings().density;
        for (const [key, n] of Object.entries(conf.planting.density))
          if (active[key] !== n) throw Error('Plant slider mismatch for ' + key);
      }
      applySceneryQuality(conf.quality);
    }
    if (conf.plantScale !== undefined && !world.vegetation?.apply) throw Error('No plant sliders on this player');
    elapsed = 12;
    previousTime = 10000;
    canopyAdaptation = 0;
    const cold = [],
      begin = performance.now();
    probe?.begin();
    for (let i = 0; i < 5; i++) {
      await frame();
      const start = performance.now();
      step(0);
      cold.push(number(performance.now() - start));
    }
    await loadPlants();
    if (v.flower) {
      togglePanel('habitat-panel', 'nearby');
      for (let i = 0; i < 5; i++) {
        await frame();
        step(0);
        await loadPlants();
      }
      const root = lens.flower;
      if (!root) throw Error('No macro flower');
      const at = world.wildFlora.flowers(root)[0].clone();
      macro = { at, range: Math.min(1.5, Math.max(0.32, root.form.side * 0.65)), name: root.form.id };
    }
    for (let j = 0; j < 3; j++) {
      await frame();
      step(0.5);
      await loadPlants();
    }
    origin = shot();

    return { base, macro, origin, cold, loadMs: number(performance.now() - begin), coldStats: probe?.end() };
  }
  function collect() {
    const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT);
    while (pending.length && (disjoint || gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE))) {
      const { query, sample } = pending.shift();
      if (!disjoint) sample.gpu = number(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      else discarded++;
      gl.deleteQuery(query);
    }
  }
  async function drain() {
    if (timer) {
      for (let j = 0; j < 30 && pending.length; j++) {
        await frame();
        collect();
      }
      for (const { query } of pending) {
        discarded++;
        gl.deleteQuery(query);
      }
      pending = [];
    }
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('WebGL error in ' + v.id);
  }
  function resetPath() {
    window.restartSequence(conf.seed + 32);
    elapsed = 40;
    previousTime = 10000;
    canopyAdaptation = 0;
    if (v.at) weather.seek(v.at, { sunHour: v.hour, recenter: true, play: true });
    if (v.bites) {
      world.habitats.fast = true;
      world.habitats.advance(21, null);
      world.plantCuts.update(21, 8);
      const p = { ...base, y: world.sampleHeight(base.x, base.z) };
      const hits = world.plantCuts.swing(p, false);
      world.habitats.cut(hits, hits[0], p);
      const x = p.x + Math.sin(p.heading) * 1.4,
        z = p.z - Math.cos(p.heading) * 1.4;
      const bite = { x, z, y: world.sampleHeight(x, z) };
      for (let j = 0; j < 2; j++) world.habitats.graze(bite, 0.35);
      v.change = { hits: hits.length, bite };
    } else world.habitats.fast = false;
  }
  const digest = (a, key) => {
    const r = a
      .map(s => s[key])
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    if (!r.length) return null;
    const mean = n => r.slice(-n).reduce((a, b) => a + b, 0) / n;
    const at = f => r[Math.ceil(f * r.length) - 1];
    return [mean(r.length), at(0.5), at(0.9), at(0.95), at(0.99), at(1), mean(Math.ceil(r.length * 0.01))].map(number);
  };
  const image = (jpeg = false) => renderer.domElement.toDataURL(jpeg ? 'image/jpeg' : 'image/png', 0.93).split(',')[1];
  async function run(layer, level) {
    const { mode, repeat, frames, warm } = conf;
    const timing = ['pressure', 'route'].includes(mode);
    const clean = !!temper;
    const out = { runs: [], change: null },
      all = [];
    if (temper) {
      temper.reset();
      resetPath();
      await frame();
      step(conf.shot);
      await loadPlants();
      await frame();
      step(conf.shot);
      temper.select(layer, level);
      step(0);
      await frame();
      step(0);
    }
    const draw = () => ({
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      programs: renderer.info.programs.length,
      ram: renderer.info.memory,
    });
    if (mode === 'transition') {
      const strip = transition({ T, camera, gl, world }, base, v);
      // Readback is untimed. Separate the distance travelled per update
      // from the host's refresh rate and the time spent reading pixels.
      const advance = k => {
        pose(k);
        animate(previousTime + 1000 / (conf.hz ?? 60));
      };
      resetPath();
      for (let i = 0; i < warm; i++) {
        await frame();
        advance(0);
      }
      for (let i = 0; i < frames; i++) {
        const k = i / Math.max(1, frames - 1);
        await frame();
        advance(k);
        strip.sample(i, k);
      }
      out.transition = strip.finish();
      await drain();
    }
    if (timing || mode === 'capture' || mode === 'probe') {
      const paired = conf.strategy === 'paired';
      // Counterbalance vegetation and tree shadows on one running context.
      const sequence = ['normal', 'unshadowed', 'bare', 'bare', 'unshadowed', 'normal'];
      for (let rep = 0; rep < repeat * (paired ? 3 : 1); rep++) {
        const strategy = paired ? sequence[rep % sequence.length] : conf.strategy;
        if (paired) {
          preferences.shadowDetail = strategy === 'unshadowed' ? 'low' : 'high';
          applySceneryQuality(conf.quality);
          world.setVegetation(strategy !== 'bare');
        }
        resetPath();
        const samples = [];
        for (let i = 0; i < warm; i++) {
          await frame();
          step(0);
        }
        probe?.begin();
        let last = await frame(),
          start = performance.now();
        for (let i = 0; i < frames; i++) {
          const k = conf.positions ? conf.positions[i] : i / Math.max(1, frames - 1);
          if (timer) collect();
          const query = timer ? gl.createQuery() : null;
          if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
          const t = performance.now();
          step(k);
          const sample = { cpu: number(performance.now() - t) };
          if (query) {
            gl.endQuery(timer.TIME_ELAPSED_EXT);
            pending.push({ query, sample });
          }
          if (mode === 'capture') await window.takeFrame(v.id, rep * frames + i, image(true));
          const next = await frame();
          sample.dt = number(next - last);
          last = next;
          sample.calls = renderer.info.render.calls;
          sample.tri = renderer.info.render.triangles;
          samples.push(sample);
          all.push(sample);
        }
        const wall = number(performance.now() - start),
          obs = probe?.end();
        await drain();
        out.runs.push({
          wall,
          pose: shot(),
          samples,
          obs,
          strategy,
          settings: paired ? world.getRenderSettings() : undefined,
        });
        if (strategy === 'bare' && paired) world.setVegetation(true);
      }
    }
    const dt = digest(all, 'dt'),
      gpu = digest(all, 'gpu'),
      cpu = digest(all, 'cpu');
    out.summary = {
      dt,
      gpu,
      cpu,
      fps: dt ? number(1000 / dt[0]) : null,
      low: dt ? number(1000 / dt[6]) : null,
      discarded,
    };
    resetPath();
    for (let i = 0; i < (timing ? 5 : 14); i++) {
      await frame();
      step(conf.shot);
    }
    await loadPlants();
    await frame();
    step(conf.shot);
    out.change = v.change;
    out.snapshot = {
      pose: shot(),
      render: draw(),
      settings: world.getRenderSettings(),
      cuts: world.plantCuts.stats(),
      macro,
    };
    if (mode !== 'capture' && mode !== 'count' && (!clean || [1, 2, 4, 8, 10].includes(level)))
      out.image = image(clean);
    if (temper) out.stress = temper.stats();
    if (probe) {
      const data = await probe.inspect({ step: () => step(conf.shot), frame });
      out.audit = data.stats;
      if (data.ids) out.ids = data.ids;
      await drain();
    }
    out.result = [
      out.snapshot.render.triangles,
      out.snapshot.render.calls,
      out.summary.fps,
      gpu?.[0],
      cpu?.[0],
      out.audit?.total?.visible,
    ].join(' ');
    world.habitats.fast = false;
    if (temper) temper.reset();
    return out;
  }
  window.plots = { setup, prepare, run };
}
