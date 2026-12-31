import {DEFAULT_PROFILE} from './gamepad-input.js';

// The Gamepad API reports where a button is, not what is printed on it.
// Name the printed button when the maker is known, and its place otherwise.
const makers = {
  nintendo: { flap: 'B', back: 'A', cycleCamera: 'Y', toggleMode: 'X', descend: 'L', ascend: 'R', objective: 'ZL', boost: 'ZR',
    toggleMap: '−', pause: '+', journal: 'L stick', resetCamera: 'R stick' },
  xbox: { flap: 'A', back: 'B', cycleCamera: 'X', toggleMode: 'Y', descend: 'LB', ascend: 'RB', objective: 'LT', boost: 'RT',
    toggleMap: 'View', pause: 'Menu', journal: 'L stick', resetCamera: 'R stick' },
  playstation: { flap: '✕', back: '○', cycleCamera: '□', toggleMode: '△', descend: 'L1', ascend: 'R1', objective: 'L2', boost: 'R2',
    toggleMap: 'Create', pause: 'Options', journal: 'L3', resetCamera: 'R3' },
  generic: { flap: 'Bottom', back: 'Right', cycleCamera: 'Left', toggleMode: 'Top', descend: 'LB', ascend: 'RB', objective: 'LT', boost: 'RT',
    toggleMap: 'Select', pause: 'Start', journal: 'L stick', resetCamera: 'R stick' },
};
// Spoken by a screen reader in place of a drawn symbol.
const spoken = { '✕': 'Cross', '○': 'Circle', '□': 'Square', '△': 'Triangle', '−': 'Minus', '+': 'Plus' };

export function padFamily(id = '') {
  // Apple's compatibility layer reports every controller as this Xbox pad,
  // so the buttons in the player's hands may be printed differently.
  if (/^045e-028e-GamePad-\d+$/i.test(id)) return 'generic';
  if (/Nintendo|Switch|Pro Controller|Joy-Con|057e/i.test(id)) return 'nintendo';
  // Sony pads can call themselves just "Wireless Controller", so look for
  // Microsoft's name first.
  if (/Xbox|XInput|X-Box|045e/i.test(id)) return 'xbox';
  if (/DualSense|DualShock|PlayStation|054c|^Wireless Controller\b/i.test(id)) return 'playstation';
  return 'generic';
}

export function padLabels(id, profile=null, layout=DEFAULT_PROFILE) {
  const family=padFamily(id);
  const buttons={...makers[family],up:'↑',down:'↓',left:'←',right:'→'};
  const names={...buttons};
  // Use physical positions, including a player's saved remaps. Unknown
  // layouts use the same raw button numbers shown in Controller check.
  for(const action of Object.keys(names)){
    const axis=profile?.buttonAxes?.[action];
    if(axis!=null){
      const source=Object.keys(layout?.buttonAxes??{}).find(k=>layout.buttonAxes[k]===axis);
      names[action]=buttons[source]??'Axis '+axis;
    }else if(Object.hasOwn(profile?.buttons??{},action)){
      const n=profile.buttons[action];
      const source=Object.keys(layout?.buttons??{}).find(k=>layout.buttons[k]===n);
      names[action]=n===null?'':buttons[source]??'Btn '+n;
    }else if(!layout)names[action]='';
  }
  // Prompts in a sentence need more than a bare position.
  const button = action => family === 'generic' && ['flap','back','cycleCamera','toggleMode'].includes(action)
    ? names[action] + ' button' : names[action];
  return { family, ...names, button, say: action => spoken[names[action]] ?? button(action) };
}

// The pad in use, for the small prompts drawn by separate activities.
let current = padLabels('');
export function usePad(id,profile,layout) { current = padLabels(id,profile,layout); return current; }
export const currentPad = () => current;

// Rows of printed buttons and what they do: [['LB','RB'], 'Section'].
export function fillPadHints(root, rows) {
  if (!root) return;
  const key = rows ? rows.map(([keys, text]) => keys.join('+') + '=' + text).join('|') : '';
  root.hidden = !key;
  if (root.dataset.hints === key) return;
  root.dataset.hints = key;
  root.replaceChildren(...(rows ?? []).map(([keys, text]) => {
    const item = document.createElement('li');
    item.append(...keys.map(name => Object.assign(document.createElement('kbd'), { textContent: name })), text);
    return item;
  }));
}
