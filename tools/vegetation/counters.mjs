// Diagnostics are collected on a separate pass so intercepting GL calls and
// reading pixels never changes the capacity or route frame-time samples.
export function watchGL(captureSources=false) {
  const proto = WebGL2RenderingContext.prototype;
  const data = {
    source: new Map(),
    time: {},
    start: performance.now(),
    alloc: 0,
    buffers: 0,
    textures: 0,
    tex: 0,
    program: null,
    programs: new Map(),
    latest: null,
    stats: {},
    render: {},
    bound: new Map(),
  };
  window.__vg = data;
  data.count = (name, n = 1) => (data.stats[name] = (data.stats[name] || 0) + n);
  const count = data.count;
  data.watch = (name, fn) =>
    function (...a) {
      const t = performance.now();
      const result = fn.apply(this, a);
      const dt = performance.now() - t,
        z = (data.time[name] ??= { ms: 0, max: 0, n: 0 });
      z.ms += dt;
      z.max = Math.max(dt, z.max);
      z.n++;
      return result;
    };
  const buf = new WeakMap(),
    tex = new WeakMap(),
    binding = new Map();
  const wrap = (key, exec) => {
    const orig = proto[key];
    proto[key] = function (...a) {
      return exec(this, orig, a);
    };
  };
  const size = (t, start, length) =>
    typeof t === 'number' ? t : (length || t.length - (start || 0)) * (t.BYTES_PER_ELEMENT || 1) || t.byteLength || 0;
  wrap('bindBuffer', (gl, call, a) => {
    binding.set(a[0], a[1]);
    return call.apply(gl, a);
  });
  wrap('bufferData', (gl, call, a) => {
    const b = binding.get(a[0]),
      n = size(a[1], a[3], a[4]);
    if (b) {
      data.alloc += n - (buf.get(b) || 0);
      if (!buf.has(b)) data.buffers++;
      buf.set(b, n);
    }
    count('bufferData');
    count('bufferBytes', n);
    return call.apply(gl, a);
  });
  wrap('bufferSubData', (gl, call, a) => {
    const n = size(a[2], a[3], a[4]);
    count('bufferSubData');
    count('updateBytes', n);
    if (data.attributes?.has(a[2]?.buffer)) {
      count('instanceWrites');
      count('instanceBytes', n);
      const group = data.attributes.get(a[2].buffer);
      if (group) count('write.' + group, n);
    }
    return call.apply(gl, a);
  });
  wrap('deleteBuffer', (gl, call, a) => {
    if (buf.has(a[0])) {
      data.alloc -= buf.get(a[0]);
      data.buffers--;
      buf.delete(a[0]);
    }
    return call.apply(gl, a);
  });
  let unit = 0;
  wrap('activeTexture', (gl, call, a) => {
    unit = a[0] - gl.TEXTURE0;
    return call.apply(gl, a);
  });
  wrap('bindTexture', (gl, call, a) => {
    data.bound.set(unit + '-' + a[0], a[1]);
    return call.apply(gl, a);
  });
  const bytes = f =>
    ({
      33321: 1,
      33323: 2,
      33325: 2,
      33327: 4,
      33328: 8,
      32849: 3,
      32856: 4,
      35907: 4,
      34842: 8,
      34836: 16,
      33189: 2,
      33190: 4,
      36012: 4,
      35056: 4,
      6407: 3,
      6408: 4,
      6406: 1,
      33326: 4,
      33330: 4,
    })[f] || 4;
  function texture(target, levels, format, w, h, z = 1) {
    const t = data.bound.get(unit + '-' + target);
    if (!t || !w || !h) return;
    if (tex.has(t)) data.tex -= tex.get(t);
    else data.textures++;
    let n = 0;
    for (let k = 0; k < levels; k++) n += Math.max(1, w >> k) * Math.max(1, h >> k) * Math.max(1, z) * bytes(format);
    if (target === 34067) n *= 6;
    tex.set(t, n);
    data.tex += n;
  }
  for (const k of ['texStorage2D', 'texStorage3D'])
    wrap(k, (gl, call, a) => {
      texture(...a);
      return call.apply(gl, a);
    });
  wrap('texImage2D', (gl, call, a) => {
    if (a[1] === 0) texture(a[0], 1, a[2], a.length >= 9 ? a[3] : a[5]?.width, a.length >= 9 ? a[4] : a[5]?.height);
    return call.apply(gl, a);
  });
  wrap('deleteTexture', (gl, call, a) => {
    if (tex.has(a[0])) {
      data.tex -= tex.get(a[0]);
      tex.delete(a[0]);
      data.textures--;
    }
    return call.apply(gl, a);
  });
  if(captureSources){
    // Three can release shader handles immediately after linking. Capture
    // the submitted GLSL before that happens, only on the untimed audit.
    const stages=new WeakMap(), programs=new WeakMap();
    wrap('createShader',(gl,call,args)=>{
      const shader=call.apply(gl,args);
      if(shader)stages.set(shader,{type:args[0]===gl.VERTEX_SHADER?'vertex':'fragment'});
      return shader;
    });
    wrap('shaderSource',(gl,call,args)=>{
      const stage=stages.get(args[0]);
      if(stage)stage.source=args[1];
      return call.apply(gl,args);
    });
    wrap('attachShader',(gl,call,args)=>{
      const stage=stages.get(args[1]);
      if(stage&&args[0]){
        const pair=programs.get(args[0])??{};
        pair[stage.type]=stage;
        programs.set(args[0],pair);
      }
      return call.apply(gl,args);
    });
    async function identify(stage){
      if(!stage?.source || !globalThis.crypto?.subtle)return null;
      const bytes=new TextEncoder().encode(stage.source);
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      return Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('');
    }
    data.variant=async program=>{
      const pair=programs.get(program);
      if(!pair)return null;
      if(!pair.result){
        const [vertex,fragment]=await Promise.all([identify(pair.vertex),identify(pair.fragment)]);
        pair.result={program:data.programs.get(program),vertex,fragment};
      }
      return pair.result;
    };
  }
  for (const method of ['compileShader', 'linkProgram', 'getProgramParameter', 'getShaderParameter']) {
    wrap(method, (gl, call, a) => {
      const t = performance.now(),
        r = call.apply(gl, a),
        dt = performance.now() - t;
      count(method);
      count(method + 'Ms', dt);
      if (dt > (data.stats[method + 'Max'] || 0)) data.stats[method + 'Max'] = dt;
      return r;
    });
  }
  wrap('useProgram', (gl, call, a) => {
    const pg = a[0];
    data.program = pg;
    if (pg && !data.programs.has(pg)) data.programs.set(pg, data.programs.size + 1);
    count('switches');
    return call.apply(gl, a);
  });
  data.attributes = new WeakMap();
  data.begin = () => {
    data.time = {};
    data.stats = {};
  };
  data.end = () => ({
    time: structuredClone(data.time),
    gl: { ...data.stats },
    bytes: { buffers: data.alloc, textures: data.tex },
    counts: { buffers: data.buffers, textures: data.textures, programs: data.programs.size },
  });
}

// Measure existing production functions, never generate test scenery here.
export function observeSource(url, src, tracked) {
  const tag = (needle, addition) => {
    if (src.includes(needle)) src = src.replace(needle, addition + needle);
  };
  if (url.endsWith('landscape-visibility.js')) {
    tag('batches.push(batch);', 'window.__sources??=new Map();window.__sources.set(mesh,source);');
    if (tracked)
      tag(
        src.includes('return {add,update,summary};') ? 'return {add,update,summary};' : 'return {add,update};',
        "fill=window.__vg.watch('batchCull',fill);",
      );
  }
  if (tracked) {
    const methods = {
      'world.js': [
        'rebuildDetail',
        'rebuildInfill',
        'updateFieldTrees',
        'updateMeadow',
        'updateTurf',
        'updateFloor',
        'inSight',
        'fillTussocks',
      ],
      'wild-flora.js': ['scatterSites', 'update'],
      'shore-reeds.js': ['update'],
      'meadow-bank.js': ['update', 'wetFootprint', 'bankTufts'],
      'ground.js': ['update', 'configure'],
      'cells.js': ['warm', 'visit'],
    };
    const file = url.split('/').at(-1);
    for (const name of methods[file] || []) {
      // Imported functions are immutable. Wrap only the one local call.
      if (name === 'fillTussocks') {
        src = src.replace(
          'fillTussocks(tussocks,tuftSources,camera.position)',
          "window.__vg.watch('tussocks',fillTussocks)(tussocks,tuftSources,camera.position)",
        );
        continue;
      }
      const re = new RegExp('function ' + name + '\\s*\\(');
      if (re.test(src)) {
        src = src.replace(
          re,
          'const ' + name + "=window.__vg.watch('" + file + '.' + name + "',_" + name + ');function _' + name + '(',
        );
      }
    }
  }
  return src;
}
