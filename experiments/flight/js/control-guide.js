// A missing entry means that device uses another gesture or has no shortcut.
const devices = ['keyboard', 'touch', 'controller'];
function lookBinding(mouse) {
  if (mouse === 'follow') return 'Move mouse · Alt to hold';
  if (mouse === 'drag') return 'Drag the landscape';
  return 'Click to lock · Esc to release';
}
const aim = mouse => mouse === 'follow' ? 'Move mouse or use arrows' : 'Drag or use arrows';
export const lookAround = ['Look around', lookBinding, 'Drag the landscape', 'Right stick'];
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
      ['Take flight', 'T or 1', 'Fly', 'Left trigger in Free Explore'],
      ['Cut grass, bushes or reeds', 'C or right-click', 'Cut', 'Bottom button while moving'],
      ['Chop a tree', 'Hold C or right-click', 'Hold Cut', 'Hold bottom button'],
      ['Smash a rock', 'Hold C or right-click', 'Hold Smash', 'Hold bottom button'],
      ['Dig for treasure', 'Q or click Dig', 'Tap Dig', 'Left shoulder on land'],
      ['Offer hand to butterflies', 'F while still', 'Offer hand', 'Bottom button while still'],
      ['Fish from a low bank', 'E facing water', 'Fish', 'Left shoulder'],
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
      ['Land / walk from perch', 'T or 2', 'Land / Walk', 'Left trigger in Free Explore'],
      ['Cancel approach', 'Esc', 'Cancel', 'Right face button'],
      ['Circle in rising air', 'Hold A or D', 'Hold left or right', 'Hold left stick sideways'],
      ['Dive and pull out', 'S then W', 'Down then up', 'Left stick down then up'],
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
      ['Return to your position', '2 on foot · 1 in flight', 'Walk or Fly', 'D-pad left / right'],
    ],
  },
  camera: {
    title: 'Field camera',
    rows: [
      ['Aim', aim, 'Drag the view', 'Right stick'],
      ['Center a subject', 'Click the subject', 'Tap the subject'],
      ['Orbit a tracked subject', 'Q / E', 'Angle arrows'],
      ['Zoom', 'Scroll, 1–5 or + / −', 'Pinch or tap + / −', 'Shoulders'],
      ['Take photo', 'C, Space or right-click', 'Take photo', 'Bottom button on shutter'],
      ['Reset framing', 'R', 'Reset', 'Click right stick'],
      ['Bird journal', 'J', 'Journal'],
      ['Review photos', 'Gallery', 'Gallery', 'Click left stick'],
      ['Close camera', 'P or Esc', 'Back', 'Right face button'],
    ],
  },
};
const shared = (hasWildlife, worldStyles) => [
  ['Guided action', 'Enter', 'Tap the objective button', 'Left trigger'],
  ['Game menu', 'Esc', 'Menu', 'Start / + on foot · In flight, click left stick then Start'],
  ['Overview map', 'M', 'Map', 'Select / −'],
  ['Field journal', 'J', 'Journal', 'Click left stick'],
  ['Field camera', 'P', 'Camera', 'Right face button'],
  ['Mountain weather', 'Y', 'Tools → Weather', 'Journal → Field tools → Weather'],
  ['Observe a habitat', 'O', 'Tools → Field lens', 'Journal → Field tools → Field lens'],
  ['Walk / Fly / Orbit', '2 / 1 / 3', 'View bar', 'D-pad left / right in Free Explore'],
  ['Field atlas in Free Explore', 'I · Pick a clue with 1–9', 'Map → Field atlas', 'Map → Field atlas'],
  ['Condor Vision', 'X', 'Tools → Condor Vision', 'Journal → Field tools → Condor Vision'],
  ...(worldStyles ? [['Cycle world style', 'Z', 'Settings → Graphics', 'Settings → Graphics']] : []),
  ...(hasWildlife ? [['Watch wildlife', 'B · L to place animals', 'Tools → Wildlife', 'Journal → Field tools → Wildlife']] : []),
  ['Clean view', 'H', 'Tools → Clean view', 'Journal → Field tools → Clean view'],
  ['Controls', '?', 'Controls', 'Menu → Controls'],
];

export function renderBindings(id, rows, device, mouse) {
  const column = devices.indexOf(device) + 1;
  document.getElementById(id).replaceChildren(...rows.filter(row => row[column]).map(row => {
    const pair = document.createElement('div');
    const action = document.createElement('dt');
    const input = document.createElement('dd');
    const binding = row[column];
    action.textContent = row[0];
    input.textContent = typeof binding === 'function' ? binding(mouse) : binding;
    pair.append(action, input);
    return pair;
  }));
}

export function showControlGuide(mode, device, mouse, hasWildlife) {
  const panel = document.getElementById('controls-panel');
  const radio = panel.querySelector('input[value="' + device + '"]');
  radio.checked = true;
  const guide = modes[mode];
  document.getElementById('guide-mode').textContent = guide.title;
  renderBindings('mode-bindings', guide.rows, device, mouse);
  renderBindings('shared-bindings', shared(hasWildlife, !document.getElementById('world-style-row').hidden), device, mouse);
  document.getElementById('controller-guide').hidden = device !== 'controller';
}
