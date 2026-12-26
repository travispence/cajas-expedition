// Species profiles for the Wildlife Lab's large animals: identity, diet,
// movement, alert distances, social spacing and behaviour tuning. These belong
// to the animal, not to its model: swapping the visual keeps all of this.
// Durations are seconds, distances metres, speeds m/s. They are game
// approximations, tuned for observation rather than measured.

export const FAUNA = {
  rabbit: {
    name: 'Páramo rabbit', local: 'Conejo de páramo', latin: '',
    plan: 'ground', group: [1, 2], spacing: .65, cohesion: 4,
    speeds: { walk: 1, trot: 1.8, run: 3.5 }, turnRate: 5, accel: 8,
    alert: { enter: 11, exit: 16 }, flee: { enter: 6, exit: 20 },
    diet: { grass: 1 }, activities: { graze: [3, 6], scan: [2, 3], wander: [2, 5], groom: [4, 6] },
    weights: { graze: .38, wander: .24, groom: .21, scan: .17 }, maxSlope: .64, body: .44,
    notes: 'A simulated encounter. Watch for the upright lookout pose and a double thump before a dash.',
  },
  deer: {
    name: 'White-tailed deer', local: 'Venado de cola blanca', latin: 'Odocoileus virginianus',
    plan: 'ground', group: [2, 4], spacing: 3, cohesion: 14,
    speeds: { walk: .8, trot: 2.1, run: 6 }, turnRate: 2.4, accel: 3,
    alert: { enter: 32, exit: 42 }, flee: { enter: 17, exit: 48 },
    diet: { grass: 1 }, activities: { graze: [8, 18], scan: [2, 4], wander: [6, 14], rest: [20, 40] },
    weights: { graze: .5, wander: .3, rest: .1, scan: .1 }, maxSlope: .8, body: 1.6,
    notes: 'The Andean white-tailed deer browses and grazes the páramo edges at dawn and dusk, lifting its head often to scan.',
  },
  horse: {
    name: 'Horse', local: 'Caballo', latin: 'Equus ferus caballus',
    plan: 'ground', group: [2, 4], spacing: 4.5, cohesion: 20,
    speeds: { walk: 1.3, trot: 3.4, run: 7 }, turnRate: 1.6, accel: 2.2,
    alert: { enter: 16, exit: 24 }, flee: { enter: 7, exit: 30 },
    diet: { grass: 1 }, activities: { graze: [12, 30], scan: [2, 4], wander: [8, 18], rest: [25, 50] },
    weights: { graze: .6, wander: .2, rest: .15, scan: .05 }, maxSlope: .6, body: 2.2,
    notes: 'Free-ranging horses graze the lower páramo pastures in loose groups.',
  },
  llama: {
    name: 'Llama', local: 'Llama', latin: 'Lama glama',
    plan: 'ground', group: [3, 5], spacing: 2.6, cohesion: 10,
    speeds: { walk: 1, trot: 2.6, run: 5 }, turnRate: 2, accel: 2.4,
    alert: { enter: 14, exit: 22 }, flee: { enter: 6, exit: 24 },
    diet: { grass: 1 }, activities: { graze: [8, 20], scan: [2.5, 5], wander: [6, 14], rest: [20, 45] },
    weights: { graze: .5, wander: .25, rest: .1, scan: .15 }, maxSlope: .8, body: 1.6,
    notes: 'Llamas graze and browse in a loose group, often pausing with heads raised to look around.',
  },
  bear: {
    name: 'Spectacled bear', local: 'Oso de anteojos', latin: 'Tremarctos ornatus',
    plan: 'ground', group: [1, 1], spacing: 6, cohesion: 0,
    speeds: { walk: 1, trot: 2.1, run: 5.5 }, turnRate: 1.5, accel: 1.8,
    alert: { enter: 24, exit: 32 }, flee: { enter: 13, exit: 45 },
    // Puya is one food among many: the bear also forages on the ground.
    diet: { puya: .7, forage: .3 }, activities: { forage: [6, 12], scan: [2, 4], wander: [8, 16], rest: [15, 30] },
    weights: { food: .55, wander: .25, forage: .1, rest: .1 }, maxSlope: 1, body: 1.7,
    feeding: {
      search: 40, reach: 1.05, tolerance: .55, align: .18,
      investigate: [1.5, 3], manipulate: [2, 4], bout: [14, 24], rate: .055, afterRest: .4,
    },
    notes: 'The spectacled bear tears open Puya rosettes to eat the tender heart, leaving the plant flattened and split.',
  },
};

export const MANDATORY = ['deer', 'horse', 'llama', 'bear', 'rabbit'];

// The procedural library's other species, previewed one at a time in the Lab.
// Only explicitly rostered animals ever enter the normal scene.
const FLYING = new Set(['crow', 'eagle']), SWIMMING = new Set(['fish', 'shark']);
export function catalogProfile(id) {
  const plan = FLYING.has(id) ? 'flying' : SWIMMING.has(id) ? 'swimming' : 'ground';
  return {
    name: id[0].toUpperCase() + id.slice(1), local: '', latin: '', catalog: true, plan,
    group: [1, 1], spacing: 2, cohesion: 0, speeds: { walk: 1, trot: 2.5, run: 5 }, turnRate: 2, accel: 2.5,
    alert: { enter: 8, exit: 14 }, flee: { enter: 4, exit: 16 }, diet: plan==='ground' ? { grass: 1 } : {},
    activities: { graze: [5, 10], scan: [2, 4], wander: [6, 12], rest: [10, 20], fly: [20, 40] },
    weights: plan === 'flying' ? { fly: .6, wander: .2, scan: .2 } : plan === 'swimming' ? { wander: .8, scan: .2 } : { wander: .6, rest: .2, scan: .2 },
    maxSlope: .9, body: 1,
    notes: plan==='swimming' ? 'Library preview at the surface. The lake model has no underwater view.' :
      'A model from the animal library, outside the Cajas field guide.',
  };
}
export function profileFor(id) { return FAUNA[id] ?? catalogProfile(id); }

// Semantic actions understood by every visual adapter.
export const ACTIONS = ['idle', 'walk', 'run', 'graze', 'feed', 'sniff', 'manipulate', 'alert', 'rest', 'groom', 'thump'];
