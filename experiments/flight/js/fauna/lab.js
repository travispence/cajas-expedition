import * as THREE from '../../vendor/three.module.js';
import { FAUNA, MANDATORY, ACTIONS, profileFor } from './species.js';
import { libraryCatalog, speciesInfo } from './visuals.js';

// The Wildlife Lab panel: presets, spawning, model swaps, requested actions,
// time controls, population and quality limits, and debug overlays. It builds
// its own DOM inside the Flight World HUD and talks to the app only through
// the callbacks it is given.

const CSS = `
.lab-panel{width:400px}.lab-panel h3{margin:18px 0 8px;font-size:.8125rem;font-weight:600;color:#e1e9db}
.lab-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0}
.lab-row select,.lab-row input[type=number]{flex:1 1 110px;min-width:0;color:#e7eddf;background:#0d251f;border:1px solid var(--line);border-radius:7px;padding:8px 9px;font-size:.8125rem}
.lab-btn{height:34px;padding:0 11px;border-radius:7px;border:1px solid var(--line);background:#ecf2e40d;font-size:.8125rem;color:#e6ecdc}
.lab-btn:hover{background:#ecf2e41f}.lab-btn.primary{background:var(--accent);color:var(--accent-ink);border-color:transparent;font-weight:650}
.lab-btn[aria-pressed=true]{background:var(--accent);color:var(--accent-ink);border-color:transparent}
.lab-list{max-height:190px;overflow:auto;border:1px solid var(--line);border-radius:8px;margin:6px 0}
.lab-item{display:grid;grid-template-columns:1fr auto;gap:2px 8px;width:100%;text-align:left;padding:7px 9px;border-bottom:1px solid #d6e2cf12;font-size:.78rem}
.lab-item[aria-selected=true]{background:#e3cf9826}.lab-item small{grid-column:1/-1;color:var(--muted)}
.lab-caps{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}.lab-cap{font-size:.72rem;padding:2px 7px;border-radius:10px;border:1px solid var(--line)}
.lab-cap.native,.lab-cap.mapped{color:#bfe6b8;border-color:#5f8f5a}.lab-cap.fallback{color:#f0d68c;border-color:#94813f}.lab-cap.missing{color:#f1a39b;border-color:#8f4e47;text-decoration:line-through}
.lab-note{font-size:.75rem;line-height:1.5;color:var(--muted);margin:4px 0}.lab-note b{color:#e6ecdc;font-weight:600}
.lab-warn{color:#f0d68c}.lab-error{color:#f1a39b}.lab-checks{display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;font-size:.78rem;margin:6px 0}
.lab-checks label{display:flex;gap:6px;align-items:center}.lab-perf{font-size:.72rem;color:var(--muted);font-variant-numeric:tabular-nums;margin:10px 0 0}
.lab-labels{position:absolute;inset:0;pointer-events:none;overflow:hidden}.lab-label{position:absolute;transform:translate(-50%,-100%);font-size:.72rem;line-height:1.35;padding:3px 6px;border-radius:6px;background:#0b1d18d9;color:#eef0e2;white-space:nowrap}
.lab-label b{color:var(--accent);font-weight:600}
`;

export function createWildlifeLab({ fauna, hud, toolbar, getObserver, follow, toast, togglePanel }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') node.className = v; else if (k.startsWith('on')) node.addEventListener(k.slice(2), v); else if (v !== null && v !== undefined) node.setAttribute(k, v);
    }
    for (const c of children.flat()) if (c !== null && c !== undefined) node.append(c);
    return node;
  };
  const button = (label, onclick, extra = {}) => el('button', { type: 'button', class: `lab-btn ${extra.primary ? 'primary' : ''}`, onclick, title: extra.title, 'aria-pressed': extra.pressed }, label);

  // Toolbar button and panel.
  const toggle = el('button', { id: 'lab-toggle', class: 'field-tool', type: 'button', 'aria-controls': 'lab-panel', 'aria-expanded': 'false', title: 'Wildlife Lab · L', onclick: () => togglePanel('lab-panel') });
  toggle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8.5 13.5c-2 1.5-3 3.2-2.5 4.7.6 1.8 3 1.6 4.4.9 1-.5 1.6-.5 2.6 0 1.4.7 3.8.9 4.4-.9.5-1.5-.5-3.2-2.5-4.7-1.4-1-3-1-4.4 0Z"/><circle cx="6" cy="9" r="1.7"/><circle cx="10" cy="5.8" r="1.7"/><circle cx="14" cy="5.8" r="1.7"/><circle cx="18" cy="9" r="1.7"/></svg><span>Wildlife lab</span>';
  toolbar.insertBefore(toggle, toolbar.firstChild);
  const close = el('button', { class: 'close-button', 'data-close': 'lab-panel', type: 'button', 'aria-label': 'Close Wildlife Lab' });
  close.innerHTML = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg>';

  const speciesSelect = el('select', { 'aria-label': 'Species' });
  speciesSelect.append(el('optgroup', { label: 'Cajas animals' }, MANDATORY.map(id => el('option', { value: id }, `${FAUNA[id].name}`))));
  const catalogGroup = el('optgroup', { label: 'Procedural library (preview)' });
  speciesSelect.append(catalogGroup);
  const variantSelect = el('select', { 'aria-label': 'Variant' });
  const providerSelect = el('select', { 'aria-label': 'Visual provider' });
  const list = el('div', { class: 'lab-list', role: 'listbox', 'aria-label': 'Animals in the Lab' });
  const selectedBox = el('div', { class: 'lab-selected', 'aria-live': 'polite' });
  const perf = el('p', { class: 'lab-perf' });
  const status = el('p', { class: 'lab-note', role: 'status' });
  const capInput = el('input', { type: 'number', min: 1, max: 16, value: fauna.cap, 'aria-label': 'Population cap' });
  capInput.addEventListener('change', () => { fauna.cap = Number(capInput.value); capInput.value = fauna.cap; });
  const qualitySelect = el('select', { 'aria-label': 'Quality' }, ['crowd', 'low', 'medium', 'high'].map(q => el('option', { value: q, selected: q === fauna.quality ? '' : null }, q)));
  qualitySelect.addEventListener('change', () => fauna.setQuality(qualitySelect.value));
  const fileInput = el('input', { type: 'file', accept: '.glb,.gltf', 'aria-label': 'Local glTF or GLB model' });
  const scaleInput = el('input', { type: 'number', step: '0.01', value: '1', 'aria-label': 'Model scale' });
  const forwardSelect = el('select', { 'aria-label': 'Model forward axis' }, el('option', { value: '+z' }, 'faces +Z'), el('option', { value: '-z' }, 'faces −Z'));

  const timeButtons = [['Pause', 0], ['1×', 1], ['½×', .5], ['¼×', .25], ['⅒×', .1]].map(([label, v]) => {
    const b = button(label, () => { if (v === 0) fauna.paused = !fauna.paused; else { fauna.paused = false; fauna.timeScale = v; } render(); });
    b.dataset.speed = v; return b;
  });
  const calmButton = button('Animals ignore me', () => { fauna.calm = !fauna.calm; render(); });
  const debugChecks = Object.keys(fauna.debug).map(k => {
    const input = el('input', { type: 'checkbox' }); input.addEventListener('change', () => { fauna.debug[k] = input.checked; labels.hidden = !fauna.debug.labels; });
    return el('label', {}, input, { labels: 'State labels', targets: 'Targets', contacts: 'Mouth, paw, feet', bounds: 'Body bounds', reservations: 'Food reservations' }[k]);
  });

  const panel = el('section', { id: 'lab-panel', class: 'panel lab-panel', 'aria-labelledby': 'lab-title', hidden: '' },
    el('div', { class: 'panel-header' }, el('div', {}, el('div', { class: 'eyebrow' }, 'Experiment'), el('h2', { id: 'lab-title' }, 'Wildlife Lab')), close),
    el('p', { class: 'panel-lede' }, 'Large animals on the real terrain. Each keeps its behaviour when you change its model.'),
    el('h3', {}, 'Encounters'),
    el('div', { class: 'lab-row' },
      button('Mixed grazing group', () => run(() => fauna.presetGrazing(getObserver(), getObserver().heading), 'Deer, horses and llamas are grazing ahead.'), { primary: true }),
      button('Bear and Puya', watchBear, { primary: true }),
      button('Two bears, one patch', () => run(() => fauna.presetBearPuya(getObserver(), getObserver().heading, { bears: 2 }), 'Two bears are competing for the Puya ahead.'))),
    el('h3', {}, 'Spawn'),
    el('div', { class: 'lab-row' }, speciesSelect, variantSelect),
    el('div', { class: 'lab-row' }, providerSelect, button('Spawn ahead', spawnAhead, { primary: true })),
    el('details', {}, el('summary', { class: 'lab-note' }, 'Try a local glTF / GLB on the selected animal'),
      el('p', { class: 'lab-note' }, 'A temporary preview. To keep a model, add a provider to data/fauna/models.json.'),
      el('div', { class: 'lab-row' }, fileInput), el('div', { class: 'lab-row' }, scaleInput, forwardSelect, button('Apply', applyLocalModel))),
    status,
    el('h3', {}, 'Animals'), list, selectedBox,
    el('h3', {}, 'Time'), el('div', { class: 'lab-row' }, ...timeButtons, calmButton),
    el('h3', {}, 'Limits'), el('div', { class: 'lab-row' }, el('label', { class: 'lab-note' }, 'Cap'), capInput, el('label', { class: 'lab-note' }, 'Quality'), qualitySelect),
    el('p', { class: 'lab-note' }, 'Quality changes the procedural animals\' mesh resolution and fur shells. glTF models and placeholders are unaffected.'),
    el('h3', {}, 'Debug'), el('div', { class: 'lab-checks' }, debugChecks),
    el('div', { class: 'lab-row' }, button('Reset encounter', async () => { await fauna.reset(); say('Animals back at their start and Puya restored.'); }), button('Remove all', () => { fauna.removeAll('lab'); fauna.food.clear('Wildlife Lab'); selected = null; render(); })),
    perf);
  hud.append(panel);
  const labels = el('div', { class: 'lab-labels', hidden: '' }); hud.append(labels);

  let selected = null, renderClock = 0, localUrl = null;
  const say = text => { status.textContent = text; };
  let startingBear = false;
  async function watchBear() {
    if (startingBear) return;
    startingBear = true;
    try {
      const observer = getObserver();
      const result = await run(() => fauna.presetBearPuya(observer, observer.heading), 'Bear at the puya patch.');
      if (result?.animals.length) follow(result.animals[0]);
    } finally { startingBear = false; }
  }
  async function run(task, success) {
    say('Setting up…');
    const r = await task();
    if (r?.error) { say(r.error); toast?.(r.error); return; }
    if (r?.animals?.length) selected = r.animals.find(a => a.speciesId === 'bear') ?? r.animals[0];
    say(r?.warning ? `${success} ${r.warning}` : success); render();
    return r;
  }
  async function spawnAhead() {
    const o = getObserver(), id = speciesSelect.value, d = 14 + Math.random() * 6;
    const x = o.x + Math.sin(o.heading) * d, z = o.z - Math.cos(o.heading) * d;
    const provider = providerSelect.value || undefined;
    // A chosen variant is passed straight to a procedural provider.
    const base = fauna.providersFor(id)[provider];
    const providerConfig = variantSelect.value && base?.type === 'procedural' ? { ...base, variant: variantSelect.value } : null;
    const r = await fauna.spawn(id, { x, z, provider, providerConfig });
    if (r.error) { say(r.error); return; }
    selected = r.animal; say(`${profileFor(id).name} added ${d.toFixed(0)} m ahead.`); render();
  }
  async function applyLocalModel() {
    const file = fileInput.files?.[0];
    if (!selected || !file) { say('Select an animal and choose a .glb or .gltf file first.'); return; }
    if (localUrl) URL.revokeObjectURL(localUrl);
    localUrl = URL.createObjectURL(file);
    const config = { type: 'gltf', label: `Local file: ${file.name}`, url: localUrl, scale: Number(scaleInput.value) || 1, forward: forwardSelect.value, temporary: true,
      clips: {}, missing: {} };
    // Guess clip names; anything unmatched is reported as missing.
    const ok = await fauna.setProvider(selected, 'local', await guessClips(config));
    say(ok ? `${file.name} loaded. Check its capabilities below.` : `${file.name} could not be used: ${selected.loadError}. The animal kept its current model.`);
    render();
  }
  async function guessClips(config) {
    try {
      const { GLTFLoader } = await import('../../vendor/addons/loaders/GLTFLoader.js');
      const gltf = await new GLTFLoader().loadAsync(config.url);
      const names = gltf.animations.map(c => c.name), find = re => names.find(n => re.test(n));
      config.clips = { idle: find(/idle|stand/i), walk: find(/walk(?!.*slow)/i) ?? find(/walk/i), walkSlow: find(/walk.*slow|slow.*walk/i), run: find(/run|gallop|trot/i), graze: find(/eat|graze|feed/i), rest: find(/lie|rest|sleep|sit/i) };
      for (const k of Object.keys(config.clips)) if (!config.clips[k]) delete config.clips[k];
      config.clipSpeeds = Object.fromEntries(Object.values(config.clips).map(n => [n, /run|gallop|trot/i.test(n) ? 3 : /slow/i.test(n) ? .5 : 1]));
      config.missing = { note: `Clips found: ${names.join(', ') || 'none'}. Clip speeds are guesses; set clipSpeeds in models.json to stop foot sliding.` };
    } catch {}
    return config;
  }

  async function refreshVariants() {
    const id = speciesSelect.value;
    providerSelect.replaceChildren(...Object.entries(fauna.providersFor(id)).map(([pid, c]) =>
      el('option', { value: pid, selected: pid === fauna.defaultProvider(id) ? '' : null }, `${c.label ?? pid}${c.temporary ? ' · temporary' : ''}`)));
    variantSelect.replaceChildren(el('option', { value: '' }, 'Seeded variety'));
    const libId = FAUNA[id] ? fauna.providersFor(id).procedural?.species : id;
    if (!libId) { variantSelect.disabled = true; return; }
    variantSelect.disabled = false;
    try { const info = await speciesInfo(libId); variantSelect.append(...info.variants.map(v => el('option', { value: v.id }, v.name))); } catch {}
  }
  speciesSelect.addEventListener('change', refreshVariants);
  fauna.ready.then(async () => {
    refreshVariants();
    try {
      const all = await libraryCatalog();
      catalogGroup.append(...all.filter(id => !MANDATORY.includes(id) && id !== 'spectacled-bear').map(id => el('option', { value: id }, `${id[0].toUpperCase()}${id.slice(1)}`)));
    } catch (e) { catalogGroup.append(el('option', { disabled: '' }, 'Library unavailable')); }
  });

  function render() {
    for (const b of timeButtons) b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === 0 ? fauna.paused : !fauna.paused && Number(b.dataset.speed) === fauna.timeScale));
    calmButton.setAttribute('aria-pressed', String(fauna.calm));
    const d = fauna.diagnostics();
    list.replaceChildren(...fauna.animals.map(a => {
      const info = d.animals.find(x => x.id === a.id);
      return el('button', { type: 'button', class: 'lab-item', role: 'option', 'aria-selected': String(a === selected), onclick: () => { selected = a; render(); } },
        el('span', {}, `${a.profile.name} · ${a.id}`), el('span', {}, a.source === 'roster' ? 'world' : ''),
        el('small', {}, `${info.state}${info.loading ? ` · loading ${info.loading}` : ''} · ${info.provider}${info.plant ? ` · ${info.plant}` : ''}`));
    }));
    if (!fauna.animals.length) list.append(el('p', { class: 'lab-note', style: 'padding:8px' }, 'No animals yet. Start an encounter or spawn one.'));
    if (selected && !fauna.animals.includes(selected)) selected = null;
    selectedBox.replaceChildren();
    if (selected) {
      const a = selected, info = d.animals.find(x => x.id === a.id), cfg = a.providerConfig ?? a.visual.config ?? {};
      const swap = el('select', { 'aria-label': 'Change model' }, Object.entries(fauna.providersFor(a.speciesId)).map(([pid, c]) => el('option', { value: pid, selected: pid === a.providerId ? '' : null }, c.label ?? pid)));
      const caps = ACTIONS.map(act => {
        const v = a.visual.capabilities[act] ?? 'missing';
        return el('span', { class: `lab-cap ${v}`, title: a.visual.notes?.[act] ?? v }, act);
      });
      const notes = Object.entries(a.visual.notes ?? {}).map(([k, v]) => el('div', {}, el('b', {}, `${k}: `), v));
      const plant = info.plant && d.plants.find(p => p.id === info.plant);
      selectedBox.append(
        el('h3', {}, `${a.profile.name}${a.profile.latin ? ` · ${a.profile.latin}` : ''}`),
        el('p', { class: 'lab-note' }, `${info.state}, ${info.speed} m/s${info.observer !== null ? `, ${info.observer} m from you` : ''}${plant ? `. ${plant.id}: ${Math.round(plant.food * 100)}% food, ${plant.condition}${info.contactDistance !== null ? `, mouth ${info.contactDistance} m from the heart${info.contact ? ' (contact)' : ''}` : ''}` : ''}.`),
        el('div', { class: 'lab-row' }, swap, button('Change model', async () => {
          say('Loading the new model; the animal keeps going meanwhile…');
          const ok = await fauna.setProvider(a, swap.value);
          say(ok ? `Now shown as ${a.providerConfig.label}.` : `Kept the current model: ${a.loadError}`); render();
        })),
        el('p', { class: 'lab-note' }, el('b', {}, 'Model: '), `${cfg.label ?? a.providerId}${cfg.temporary ? ' (temporary artwork)' : ''}. ${cfg.note ?? ''} ${cfg.credit ? `Credit: ${cfg.credit}.` : ''}`),
        info.error ? el('p', { class: 'lab-note lab-error' }, info.error) : null,
        el('div', { class: 'lab-caps', 'aria-label': 'Supported actions' }, caps),
        notes.length ? el('div', { class: 'lab-note lab-warn' }, notes) : null,
        el('div', { class: 'lab-row' }, fauna.watch.behaviours(a).map(b => button(b.label, () => { if (!fauna.watch.trigger(a, b.id)) say(`${b.label}: not possible right now.`); render(); }))),
        el('div', { class: 'lab-row' }, button('Follow', () => follow(a), { primary: true }), button('Remove', () => { fauna.remove(a); selected = null; render(); })),
        info.log?.length ? el('p', { class: 'lab-note' }, `Feeding log: ${info.log.join(' · ')}`) : null);
    }
    perf.textContent = `${d.animals.length} animals · ${(d.vertices / 1000).toFixed(0)}k vertices · ${(d.triangles / 1000).toFixed(0)}k triangles · animal update ${d.updateMs} ms/frame`;
  }
  const projected = new THREE.Vector3();
  function frame(camera) {
    if (!panel.hidden && (renderClock -= 1 / 60) <= 0) { renderClock = .4; render(); }
    if (fauna.debug.labels) {
      labels.hidden = false;
      const w = innerWidth, h = innerHeight;
      const nodes = fauna.animals.map(a => {
        const v = { x: a.x, y: a.y + a.profile.body * 1.15, z: a.z };
        const p = projected.set(v.x, v.y, v.z).project(camera);
        if ( p.z > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1) return null;
        const extra = a.contactDistance !== undefined && ['manipulate', 'feed'].includes(a.state) ? ` · ${a.contactDistance.toFixed(2)} m` : '';
        return el('div', { class: 'lab-label', style: `left:${(p.x + 1) / 2 * w}px;top:${(1 - p.y) / 2 * h}px` }, el('b', {}, a.profile.name), ` ${a.state}${extra}`, a.plant ? ` · ${a.plant.id}` : '');
      }).filter(Boolean);
      labels.replaceChildren(...nodes);
    } else labels.hidden = true;
  }
  return { panel, toggle, frame, render, watchBear, get selected() { return selected; }, select: a => { selected = a; render(); } };
}
