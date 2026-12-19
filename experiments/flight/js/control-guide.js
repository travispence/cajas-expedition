// Columns follow the three input choices in the controls panel.
const devices = ['keyboard', 'touch', 'controller'];
const modes = {
  walk: {
    title: 'On foot',
    rows: [
      ['Take flight', 'T or 1', 'Fly', 'Left trigger in Free Explore'],
      ['Offer hand to butterflies in Free Explore', 'F while still', 'Offer hand', 'Bottom button while still'],
      ['Skip stones from a lakeshore', 'Hold K and release in gold', 'Tap water or hold Skip stone', 'Hold right shoulder and release in gold'],
      ['Walk / step sideways', 'W / S forward and back · A / D sideways', 'Direction pad', 'Left stick'],
      ['Look around', 'Move mouse or use arrows · Alt holds view', 'Drag the landscape', 'Right stick'],
      ['Run while moving', 'Hold Shift', 'Hold Run', 'Hold right trigger'],
      ['Adjust pace', '− / +', 'Hiker pace in Settings', 'D-pad up / down'],
      ['Eye level / follow hiker', 'G', 'First-person walking in Settings', 'Left face button'],
      ['Follow camera distance', 'Scroll', 'Follow camera distance in Settings', 'Follow camera distance in Settings'],
    ],
  },
  flight: {
    title: 'Condor flight',
    rows: [
      ['Land / walk from perch', 'T or 2', 'Land / Walk', 'Left trigger in Free Explore'],
      ['Cancel approach', 'Escape', 'Cancel', 'Right face button'],
      ['Start or pause', 'Space', 'Flight button', 'Start / +'],
      ['Pitch and turn', 'W / S and A / D', 'Direction pad', 'Left stick'],
      ['Climb / descend', 'E / Q', 'Climb / Descend', 'Right / left shoulder'],
      ['Circle in rising wisps', 'Hold A or D', 'Hold left or right', 'Hold left stick sideways'],
      ['Dive and pull out', 'S then W', 'Down then up', 'Left stick down then up'],
      ['Flap', 'Hold F', 'Hold Flap', 'Hold bottom button'],
      ['Gather a flock in Free Explore', 'Fly through the birds, then tap F', 'Fly through the birds, then tap Flap', 'Fly through the birds, then tap the bottom button'],
      ['Boost', 'Hold Shift', 'Hold Boost', 'Hold right trigger'],
      ['Look around', 'Move mouse · Double-click to recenter', 'Drag the landscape', 'Right stick · Click to recenter'],
      ['First-person view', 'G', 'First person', 'Left face button'],
    ],
  },
  orbit: {
    title: 'Terrain orbit',
    rows: [
      ['Circle the terrain', 'Move mouse or use arrows', 'Drag the landscape', 'Right stick'],
      ['Zoom in / out', '+ / − or scroll', 'Zoom + / −', 'Right / left shoulder'],
      ['Return to your position', '2 on foot · 1 in flight', 'Walk or Fly in the view bar', 'D-pad left / right'],
    ],
  },
};
const shared = [
  ['Game menu', 'Esc', 'Menu', 'Start / + on foot · In flight, click left stick then Start'],
  ['Walk / Fly / Orbit', '2 / 1 / 3', 'View bar', 'D-pad left / right in Free Explore'],
  ['Field camera', 'P', 'Camera', 'Right face button'],
  ['Condor Vision', 'X', 'Tools → Condor Vision', 'Journal → Field tools → Condor Vision'],
  ['Overview map', 'M', 'Map', 'Select / −'],
  ['Free Explore field atlas', 'I · choose 1–9 inside', 'Compass or Map → Field atlas', 'Map → Field atlas'],
  ['Journal', 'J', 'Journal', 'Click left stick'],
];

function bindings(id, rows, device) {
  const column = devices.indexOf(device) + 1;
  document.getElementById(id).replaceChildren(...rows.map(row => {
    const pair = document.createElement('div');
    const action = document.createElement('dt');
    const input = document.createElement('dd');
    action.textContent = row[0];
    input.textContent = row[column];
    pair.append(action, input);
    return pair;
  }));
}

export function showControlGuide(mode, device) {
  const panel = document.getElementById('controls-panel');
  const radio = device ? panel.querySelector('input[value="' + device + '"]') : panel.querySelector('input:checked');
  radio.checked = true;
  const guide = modes[mode];
  document.getElementById('guide-mode').textContent = guide.title;
  bindings('mode-bindings', guide.rows, radio.value);
  bindings('shared-bindings', shared, radio.value);
  document.getElementById('controller-guide').hidden = radio.value !== 'controller';
}
