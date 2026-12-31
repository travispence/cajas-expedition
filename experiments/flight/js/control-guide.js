// A missing entry means that device uses another gesture or has no shortcut.
const devices = ['keyboard', 'touch', 'controller'];
function lookBinding(mouse) {
  if (mouse === 'follow') return 'Move mouse · Alt to hold';
  if (mouse === 'drag') return 'Drag the landscape';
  return 'Click to lock · Esc to release';
}
const aim = mouse => mouse === 'follow' ? 'Move mouse or use arrows' : 'Drag or use arrows';
export const lookAround = ['Look around', lookBinding, 'Drag the landscape', 'Right stick'];
// When browsing without a pad, teach the physical position. With one
// connected, use the same printed buttons as the active fishing screen.
const rodButton=(action,fallback)=>(mouse,pad)=>pad?pad[action] || 'Unassigned':fallback;
const reel=(mouse,pad)=>(pad?pad.boost || pad.flap || 'Unassigned':'Right trigger')+' · Left stick to steer';
const modes = {
  walk: {
    title: 'On foot',
    rows: [
      ['Walk and sidestep', 'W A S D', 'Direction pad', 'Left stick'],
      lookAround,
      ['Look with keys', '← ↑ ↓ →'],
      ['Face trail on guided walk', 'Double-click', null, 'Click right stick'],
      ['Run while moving', 'Hold Shift', 'Hold Run', 'Hold right trigger'],
      ['Jump', 'Space', 'Jump', 'Right shoulder while moving'],
      ['Change pace', '− / +', 'Settings → Hiker pace', 'D-pad up / down'],
      ['Eye level / follow hiker', 'G', 'Settings → First-person walking', 'Left face button'],
      ['Follow distance', 'Scroll', 'Settings → Follow camera distance', 'Settings → Follow camera distance'],
      ['Take flight', 'T or 1', 'Fly', 'X · Top button'],
      ['Retrieve nearby print', 'V', 'Retrieve photograph', 'D-pad left'],
      ['Cut grass, bushes or reeds', 'C or right-click', 'Cut', 'Bottom button while moving'],
      ['Chop a tree', 'Hold C or right-click', 'Hold Cut', 'Hold bottom button'],
      ['Smash a rock', 'Hold C or right-click', 'Hold Smash', 'Hold bottom button'],
      ['Dig for treasure', 'Q or click Dig', 'Tap Dig', 'Left shoulder on land'],
      ['Offer hand to butterflies', 'F while still', 'Offer hand', 'Bottom button while still'],
      ['Fish from shore or kayak', 'E facing water', 'Fish', rodButton('descend','Left shoulder')],
      ['Cast, hook and reel', 'Hold Space for range · Arrows to steer', 'Hold Cast or drag · Hold to reel', reel],
      ['Change lure, retrieve or save', 'C', 'Lure, Retrieve or Save photo', rodButton('cycleCamera','Left face button')],
      ['Skip a stone', 'Hold K · Release in gold', 'Tap water or hold Skip stone', 'Stand still · Hold right shoulder · Release in gold'],
    ],
  },
  flight: {
    title: 'Condor flight',
    rows: [
      ['Start / pause flight', 'Space', 'Flight button', 'Start / +'],
      ['Pitch and turn', 'W / S and A / D', 'Direction pad', 'Left stick'],
      lookAround,
      ['Face forward', 'Double-click', null, 'Click right stick'],
      ['Climb / descend', 'E / Q', 'Climb / Descend', 'Right / left shoulder'],
      ['Flap', 'Hold F', 'Hold Flap', 'Hold bottom button'],
      ['Boost', 'Hold Shift', 'Hold Boost', 'Hold right trigger'],
      ['First person / chase', 'G', 'First person / Chase', 'Left face button'],
      ['Land and walk', 'T', 'Walk', 'X · Top button'],
      ['Land and stay perched', '2', 'Perch', 'Left trigger in Free Explore'],
      ['Walk from perch', 'T or 2', 'Walk', 'X · Top button'],
      ['Cancel takeoff or landing', 'T or Esc', 'Cancel', 'X · Top button'],
      ['Circle in rising air', 'Hold A or D', 'Hold left or right', 'Hold left stick sideways'],
      ['Dive and pull out', 'S then W', 'Down then up', 'Left stick down then up'],
      ['Barrel roll in open air', 'C · Steer to pick a side', 'Roll while steering', 'D-pad up · Steer to pick a side'],
      ['Lake course or atlas pin', 'N', 'Lakes', 'D-pad down away from fishing'],
      ['Fish low over Toreadora or Luspa', 'K · Space to swoop', 'Condor fishing, then Swoop', 'D-pad down · Bottom button to swoop'],
      ['Call a passing flock', 'Tap F in the flock', 'Tap Flap in the flock', 'Tap bottom button in flock'],
    ],
  },
  orbit: {
    title: 'Terrain orbit',
    rows: [
      ['Circle the terrain', lookBinding, 'Drag the landscape', 'Right stick'],
      ['Orbit with keys', '← ↑ ↓ →'],
      ['Zoom in / out', '+ / − or scroll', 'Zoom + / −', 'Right / left shoulder'],
      ['Return to your position', 'T', 'Return', 'X · Top button'],
    ],
  },
  camera: {
    title: 'Field camera',
    rows: [
      ['Aim', aim, 'Drag the view', 'Right stick · Left stick for fine aim'],
      ['Mark or release', 'F', 'Tap brackets or empty space', 'ZL · Left trigger'],
      ['Center once', 'Click the view', 'Tap the view'],
      ['Orbit a tracked subject', 'Q / E', 'Angle arrows'],
      ['Zoom', 'Hold + / −, scroll or 1–5', 'Pinch or hold + / −', 'Hold R / L'],
      ['Take photo', 'C, Space or right-click', 'Take photo', 'Bottom button · Right trigger'],
      ['Reset framing', 'R', 'Reset', 'Click right stick'],
      ['Field journal', 'J', 'Journal', 'X · Top button'],
      ['Review photos', 'Gallery', 'Gallery', 'Click left stick'],
      ['Close camera', 'P, middle-click or Esc', 'Back', 'A · Right button'],
    ],
  },
};
const shared = (hasWildlife, worldStyles) => [
  ['Guided action', 'Enter', 'Tap the objective button', 'Left trigger'],
  ['Game menu', 'Esc', 'Menu', 'Start / + on foot · In flight, click left stick then Start'],
  ['Overview map', 'M', 'Map', 'Select / −'],
  ['Field journal', 'J', 'Journal', 'Click left stick'],
  ['Field camera', 'P or middle-click', 'Camera', 'A · Right button'],
  ['Mountain weather', 'Y', 'Tools → Weather', 'Journal → Field tools → Weather'],
  ['Observe a habitat', 'O', 'Tools → Field lens', 'Journal → Field tools → Field lens'],
  ['Terrain orbit', '3', 'Orbit', 'D-pad left / right in Free Explore'],
  ['Field atlas in Free Explore', 'I · Pick a clue with 1–9', 'Map → Field atlas', 'Map → Field atlas'],
  ['Condor Vision', 'X', 'Tools → Condor Vision', 'Journal → Field tools → Condor Vision'],
  ...(worldStyles ? [['Cycle world style', 'Z', 'Settings → Graphics', 'Settings → Graphics']] : []),
  ...(hasWildlife ? [['Watch wildlife', 'B · L to place animals', 'Tools → Wildlife', 'Journal → Field tools → Wildlife']] : []),
  ['Clean view', 'H', 'Tools → Clean view', 'Journal → Field tools → Clean view'],
  ['Controls', '?', 'Menu → Controls', 'Menu → Controls'],
];

export function renderBindings(id, rows, device, mouse, pad) {
  const column = devices.indexOf(device) + 1;
  document.getElementById(id).replaceChildren(...rows.filter(row => row[column]).map(row => {
    const pair = document.createElement('div');
    const action = document.createElement('dt');
    const input = document.createElement('dd');
    const binding = row[column];
    action.textContent = row[0];
    input.textContent = typeof binding === 'function' ? binding(mouse,pad) : binding;
    pair.append(action, input);
    return pair;
  }));
}

export function showControlGuide(mode, device, mouse, hasWildlife, pad) {
  const panel = document.getElementById('controls-panel');
  const radio = panel.querySelector('input[value="' + device + '"]');
  radio.checked = true;
  const guide = modes[mode];
  drawControlMap(mode,device);
  document.getElementById('guide-mode').textContent = guide.title;
  renderBindings('mode-bindings', guide.rows, device, mouse, pad);
  const camera = mode === 'camera';
  document.getElementById('shared-bindings').parentElement.hidden = camera;
  document.querySelector('.guide-lists').classList.toggle('camera-guide',camera);
  if (!camera) {
    const shortcuts = shared(hasWildlife, !document.getElementById('world-style-row').hidden);
    renderBindings('shared-bindings', shortcuts, device, mouse);
  }
  document.getElementById('controller-guide').hidden = device !== 'controller';
}

// The diagrams show physical positions on a standard Switch Pro and a
// staggered QWERTY board. Both legends and key highlights use the same groups.
const padMap = {
  walk: [
    ['LS','Move'], ['ZR','Run'], ['R','Jump'], ['RS','Look'],
    ['X','Take flight'], ['A','Camera'], ['B','Use tool'], ['Y','Change view'],
  ],
  flight: [
    ['LS','Steer'], ['ZR','Boost'], ['L R','Down / up'], ['RS','Look'],
    ['X','Land & walk'], ['A','Camera'], ['B','Flap'], ['+','Pause / fly'],
  ],
  orbit: [
    ['RS','Orbit'], ['L R','Zoom out / in'], ['−','Map'], ['LS','Click for journal'],
    ['X','Return'], ['A','Camera'], ['+','Menu'],
  ],
  camera: [
    ['RS','Aim'], ['L R','Hold to zoom'], ['ZL','Mark subject'], ['LS','Click for gallery'],
    ['B ZR','Shutter'], ['X','Field journal'], ['A','Put away'], ['RS','Click to reset'],
  ],
};
const keyMap = {
  walk: [
    ['W A S D','Move'], ['Shift','Run'], ['Space','Jump'], ['Mouse','Look'],
    ['T','Take flight'], ['P','Camera'], ['C','Use tool'], ['G','Change view'],
  ],
  flight: [
    ['W A S D','Steer'], ['Shift','Boost'], ['Q E','Down / up'], ['Mouse','Look'],
    ['T','Land & walk'], ['P','Camera'], ['F','Flap'], ['Space','Pause / fly'],
  ],
  orbit: [
    ['Mouse','Orbit'], ['− +','Zoom out / in'], ['M','Map'], ['J','Journal'],
    ['T','Return'], ['P','Camera'], ['Esc','Menu'],
  ],
  camera: [
    ['Mouse','Aim'], ['− +','Hold to zoom'], ['F','Mark subject'], ['Q E','Orbit subject'],
    ['Space','Shutter'], ['J','Field journal'], ['P','Put away'], ['R','Reset'],
  ],
};

function switchDrawing() {
  const stick = (id,x,y) => `<g transform="translate(${x} ${y})" data-cap="${id}">
    <circle r="33" class="well"/><circle r="25" class="cap"/><circle r="20" fill="none" stroke="currentColor" opacity=".45"/>
    <text y="1">${id}</text></g>`;
  const face = (id,x,y) => `<g transform="translate(${x} ${y})" data-cap="${id}">
    <circle r="17" class="well"/><circle r="14.5" class="cap"/><text y="1">${id}</text></g>`;
  const shoulder = (id,x,y) => `<g transform="translate(${x} ${y})" data-cap="${id}">
    <rect x="-27" y="-11" width="54" height="22" rx="9" class="cap"/><text y="1">${id}</text></g>`;
  return `<svg viewBox="0 0 392 258" aria-hidden="true">
    ${shoulder('ZL',95,14)}${shoulder('ZR',297,14)}
    <path class="shell" d="M97 33Q42 31 28 94Q-4 217 13 241Q37 269 63 237L112 188Q196 174 280 188L329 237Q355 269 379 241Q396 217 364 94Q350 31 295 33Q196 43 97 33Z"/>
    <path fill="none" stroke="#64887a" d="M48 54Q7 165 110 188M344 54Q385 165 282 188M121 46Q196 54 271 46"/>
    ${shoulder('L',74,39)}${shoulder('R',318,39)}
    ${stick('LS',84,95)}${stick('RS',253,145)}
    <g transform="translate(139 145)" class="cap"><path d="M-10-28H10V-10H28V10H10V28H-10V10H-28V-10H-10Z"/>
      <circle r="6" class="well"/></g>
    ${face('X',308,67)}${face('Y',280,95)}${face('A',336,95)}${face('B',308,123)}
    ${face('−',148,70)}${face('+',244,70)}
    <rect x="164" y="93" width="15" height="15" rx="3" class="well"/>
    <circle cx="221" cy="101" r="10" class="well"/><circle cx="221" cy="101" r="6" fill="none" stroke="#64887a"/>
  </svg>`;
}

function keyboardDrawing() {
  const rows = [
    [['Esc',1.5],...'1234567890−+', ['Del',1.5]],
    [['Tab',1.5],...'QWERTYUIOP[]', ['\\',1.5]],
    [['Caps',1.8],...'ASDFGHJKL', ';', "'", ['Enter',2.2]],
    [['Shift',2.3],...'ZXCVBNM,./',['Shift',2.7]],
    [['Ctrl',1.4],['Alt',1.4],['Cmd',1.4],['Space',5.4],['Alt',1.4],'←','↑','↓','→'],
  ];
  let keys = '';
  rows.forEach((row,i)=>{
    let x = 12;
    for(const entry of row) {
      const [id,units] = Array.isArray(entry) ? entry : [entry,1];
      const width = units * 34 - 4;
      keys += `<g transform="translate(${x} ${i*36+12})" data-cap="${id}">
        <rect width="${width}" height="32" rx="5" class="well"/>
        <rect width="${width}" height="29" rx="5" class="cap"/>
        <text x="${width/2}" y="16">${id}</text></g>`;
      x += units*34;
    }
  });
  return `<svg viewBox="0 0 630 202" aria-hidden="true">
    <rect x="1" y="1" width="530" height="200" rx="15" class="shell"/>${keys}
    <g data-cap="Mouse"><rect x="551" y="36" width="76" height="130" rx="38" class="cap"/>
    <path d="M589 36V97M551 97H627" stroke="currentColor" opacity=".6"/>
    <rect x="584" y="52" width="10" height="23" rx="5" class="well"/></g>
  </svg>`;
}

function drawControlMap(mode,device) {
  const figure = document.getElementById('control-map');
  figure.hidden = device === 'touch';
  figure.replaceChildren();
  if (figure.hidden) return;
  const pad = device === 'controller';
  const groups = (pad ? padMap : keyMap)[mode];
  const drawing = document.createElement('div');
  drawing.className = 'device-drawing';
  drawing.innerHTML = pad ? switchDrawing() : keyboardDrawing();
  const caps = Array.from(drawing.querySelectorAll('[data-cap]'));
  const legend = rows => {
    const list = document.createElement('dl');
    for (const [binding,action] of rows) {
      const pair = document.createElement('div');
      const key = document.createElement('dt');
      const label = document.createElement('dd');
      key.textContent = binding;
      label.textContent = action;
      const matching = caps.filter(cap => binding.split(' ').includes(cap.dataset.cap));
      const primary = (pad ? ['X','A'] : ['T','P']).includes(binding);
      for (const item of [pair,...matching]) item.dataset.tone = primary ? 'gold' : 'mint';
      // Point at either the drawing or a legend entry to trace the binding.
      for (const target of [pair,...matching]) {
        for (const event of ['pointerenter','pointerleave']) {
          target.addEventListener(event, () => {
            const lit = event === 'pointerenter';
            pair.classList.toggle('lit',lit);
            matching.forEach(cap => cap.classList.toggle('lit',lit));
          });
        }
      }
      pair.append(key,label);
      list.append(pair);
    }
    return list;
  };
  const split = Math.ceil(groups.length/2);
  figure.dataset.device = device;
  figure.setAttribute('aria-label', (pad ? 'Switch Pro' : 'Keyboard and mouse') + ' · ' + modes[mode].title);
  const note = document.createElement('figcaption');
  note.textContent = mode === 'camera'
    ? 'Mark a subject to follow it with the brackets. The arrow points back when it leaves the frame.'
    : pad ? 'Switch Pro · Default layout. LS and RS are the left and right sticks.'
    : 'Middle-click also opens the camera.';
  figure.append(legend(groups.slice(0,split)), drawing, legend(groups.slice(split)), note);
}
