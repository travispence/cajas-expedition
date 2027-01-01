import { fieldLessons, setLessonLink } from './field-lessons.js';
import { PRACTICE_SITES } from './practice-sites.js';
import { walkChoices } from './llaviucu/site.js';

const groups = [
  {
    id: 'walks-streams', shortName: 'Streams', title: 'Streams and cascades',
    lesson: fieldLessons.streams,
    walks: [
      {
        name: 'After the rain · Toreadora west',
        note: 'Five stepping stones in a simulated stream. Float a leaf, then replay the storm and watch what happens after the sky clears. Detailed water requires WebGL.',
        starts: [
          ['Walk to the ford', '?watch=after-rain&walkView=first'],
          ['View from above', '?watch=after-rain&walkView=above'],
          ['Cross at low water', '?watch=after-rain&walkView=steps'],
          ['Read the stream', '?watch=after-rain&walkView=test'],
        ],
      },
      {
        name: 'Water and wetlands',
        note: 'Measure the plunge pool, follow the current into Toreadora and compare wetland soils as a storm passes.',
        starts: [
          ['Rock steps', '?watch=water'],
          ['High bog', '?watch=water&site=bog'],
          ['Drainage basin', '?watch=water&site=outlet'],
        ],
      },
      {
        name: 'Read the riverbank',
        note: 'Look for the drop below a rock step, a stream fading into a wetland and the gravel left on the inside of a bend.',
        starts: [
          ['Cascade', '?watch=cascade'], ['Wetland outlet', '?watch=wetland'],
          ['Gravel bar', '?watch=gravelbar'], ['Bend', '?watch=riverbend'],
          ['Stream junction', '?watch=confluence'], ['Fitted streambed', '?watch=streambed'],
        ],
      },
      {
        name: 'Quebrada Coles Surcu',
        note: '987 m inside the park. Turn right at the junction, about 120 m downstream.',
        starts: [
          ['Start at the tributary cascades', '?watch=coles-surcu-cascades&walkView=first'],
          ['Lower cascades', '?watch=coles-surcu-transition&walkView=first'],
          ['Meadow', '?watch=coles-surcu-meadow&walkView=first'],
        ],
      },
      {
        name: 'Río Cajas',
        note: '603 m from cascades to meadow. Keep the river on your right.',
        starts: [
          ['Start at the upper cascades', '?watch=rio-cajas-cascades&walkView=first'],
          ['Last rock steps', '?watch=rio-cajas-transition&walkView=first'],
          ['Meadow bend', '?watch=rio-cajas-meadow&walkView=first'],
        ],
      },
      {
        name: 'Río Soldados',
        note: '732 m of modeled river. Foot travel ends near 670 m at the game boundary.',
        starts: [
          ['Start at the headwater', '?watch=soldados-headwater&walkView=first'],
          ['Cascades', '?watch=soldados-cascades&walkView=first'],
          ['River junction', '?watch=soldados-junction&walkView=first'],
          ['Original headwater', '?watch=soldados-headwater&walkView=first&stream=original'],
        ],
      },
      {
        name: 'Toreadora staircase',
        note: 'Four short drops over a 32 m reach.',
        starts: [['Start the staircase walk', '?watch=toreadora-staircase&walkView=first']],
      },
      {
        name: 'Toreadora west',
        starts: [
          ['Start at the trail crossing', '?watch=toreadora-stream'],
          ['Lake approach', '?watch=toreadora-mouth'],
          ['Original crossing', '?watch=toreadora-stream&stream=original'],
        ],
      },
      {
        name: 'Taitachugo meadow',
        note: 'A quiet bend with a gravel bar and a cut turf bank.',
        starts: [['Start at the meadow bend', '?watch=taitachugo-meadow&walkView=first']],
      },
      {
        name: 'The river remembers · Quebrada Osohuaycu',
        note: 'Two branches rise at different times. Replay the storm and find the gravel bar as it emerges. Simulated crossing in WebGL.',
        starts: [
          ['Watch both branches', '?watch=osohuaycu&walkView=first'],
          ['Walk the gravel bar', '?watch=osohuaycu&walkView=bar'],
          ['Start at the reconstructed confluence', '?watch=osohuaycu'],
          ['Original bed', '?watch=osohuaycu&bed=original'],
        ],
      },
    ],
  },
  {
    id: 'walks-banks', shortName: 'Woods & rocks', title: 'Forests, rock banks and fungi',
    lesson: fieldLessons.boulders,
    walks: [
      {
        name: 'Llaviucu · From the lake to the marsh',
        note: 'Circle Zorrocucho on the 2.1 km Uku walk. Pause for a mixed flock, a hanging flower and ripples on the lake. Or go straight to a watch below.',
        lesson: fieldLessons.shore,
        starts: walkChoices('uku','ducks','litter','lake','flock','twigs','nectar','reed','marsh'),
      },
      {
        name: 'Llaviucu · The old hacienda',
        note: 'Look through the camera at the brewery ruins. Walk west into the recovering pastures and compare the visitors to one flowering bush by day and at dusk.',
        lesson: fieldLessons.woodland,
        starts: walkChoices('brewery','lookout','meadow','bat','coati','pasture','web','stream'),
      },
      {
        name: 'Llaviucu · Bosque de San Antonio',
        note: 'Walk 2.7 km west from the parking area along the south shore and Ruta 7. Continue into the woods for a fallen log and its visitors. The observation sites are simulated.',
        lesson: fieldLessons.woodland,
        starts: walkChoices('san-antonio','fruit','epiphyte','shade','log','paca'),
      },
      {
        name: 'Laguna Illincocha · Izhincocha',
        note: 'Follow the south bank from floating flowers to a sheltered grove. Watch the undersides of leaves or magnify the tiny animals among the watermilfoil. The observation points are simulated.',
        lesson: fieldLessons.woodland,
        starts: [
          ['Leaf watch', '?watch=illincocha'], ['Lagoon edge', '?watch=illincocha&site=shore'],
          ['Flowering slope', '?watch=illincocha&site=flowers'], ['Paper bark', '?watch=illincocha&site=bark'],
          ['Low thicket', '?watch=illincocha&site=thicket'], ['Lake of mist at dawn', '?watch=illincocha&site=mist'],
          ['Beneath the watermilfoil', '?watch=illincocha&site=shallows'],
          ['West bank', '?watch=illincocha&site=turf'], ['Quinua at dusk', '?watch=illincocha&site=dusk'],
          ['Fly over the lake', '?watch=illincocha&site=ridge'],
        ],
      },
      {
        name: 'Botanical walk · Toreadora to Unidas',
        note: 'Examine 18 plants and record a specimen. Walk Ruta 1 from the selected stop.',
        starts: [['Botanical walk', './botanical/index.html']],
      },
      {
        name: 'Down to Llaviucu · Páramo to forest',
        note: 'Follow Ruta 7 into the montane forest. Look for Turquoise Jays, then an Andean Guan (Pava andina) about 760 m farther down. Or fly from Mamamag to Laguna Llaviucu (Llaviuco).',
        starts: [['Walk downhill', '?watch=llaviucu-descent'], ['Turquoise Jays', '?watch=turquoise-jay'], ['Andean Guan', '?watch=andean-guan'], ['Fly the valley', '?watch=llaviucu-flight'], ['Start at the lake', '?watch=llaviucu-lake']],
      },
      {
        name: 'Ruta 7 · Upper montane forest',
        note: 'Look for ferns under the evergreens, then follow the bend toward blue sage and the pink flowers of Barnadesia.',
        lesson: fieldLessons.woodland,
        starts: [['Enter the forest', '?watch=montane'], ['Follow the hiker', '?watch=montane&walkView=follow'], ['Flowering shrubs', '?watch=montane-edge'], ['Compare the high grove', '?watch=woodland']],
      },
      {
        name: 'Llaviucu field walk',
        note: 'Follow six stops from the forest edge in Llaviucu (Llaviuco) across the meadow to the river and moss seam.',
        starts: [['Walk from the forest', './llaviucu/index.html'], ['Turquoise Jay', './llaviucu/index.html?stop=jay'], ['Bromeliad close-up', './llaviucu/index.html?stop=bromeliad'], ['Across the moraine', './llaviucu/index.html?stop=moraine']],
      },
      {
        name: 'Rock outcrops of Cajas',
        note: 'Fly along broken ledges traced from aerial photographs. The shapes and heights are estimates.',
        starts: [
          ['Toreadora', '?watch=outcrop&rock=b52f2c27de'],
          ['Manga Cocha', '?watch=outcrop&rock=bf97b8dfc8'],
          ['Del Diablo', '?watch=outcrop&rock=effc7f6aec'],
          ['Potro Muerto', '?watch=outcrop&rock=d5933ccc61'],
          ['Luspa Chica', '?watch=outcrop&rock=39b87ffd38'],
        ],
      },
      { name: 'Llaviucu boulder bank', starts: [['Walk the boulder bank', '?watch=llaviucu-boulders']] },
      { name: 'Low stream bank', starts: [['Walk the low bank', '?watch=low-bank']] },
      { name: 'Inside bend', starts: [['Walk the inside bend', '?watch=inside-bend']] },
      { name: 'Steep stream bank', starts: [['Walk the steep bank', '?watch=steep-bank']] },
      { name: 'Scarlet caps in moss', lesson: fieldLessons.fungi, starts: [['Visit the scarlet caps', '?watch=red-litter']] },
      { name: 'Brown cap in litter', lesson: fieldLessons.fungi, starts: [['Visit the brown cap', '?watch=brown-ground']] },
      { name: 'Shelves on fallen wood', lesson: fieldLessons.fungi, starts: [['Visit the shelves', '?watch=pale-wood']] },
      {
        name: 'Mamamag outlet comparison',
        starts: [
          ['Open the comparison on foot', '?watch=llaviucu&scenery=after'],
          ['Condor view', '?watch=llaviucu&scenery=after&sceneryView=condor'],
        ],
      },
    ],
  },
  {
    id: 'walks-shore', shortName: 'Shore & wildlife', title: 'Wetlands and wildlife',
    lesson: fieldLessons.wetland,
    walks: [
      {
        name: 'Birdwatching · Field journal',
        note: 'Follow a clue and photograph the bird. Each first photo unlocks its name, field marks and calls in your journal.',
        starts: [['Browse 145 birds', '?notebook=birds'], ['Llaviucu canopy', '?notebook=mountain-toucan'],
          ['Stream boulder', '?notebook=white-capped-dipper'], ['Toreadora grass', '?notebook=tawny-antpitta']],
      },
      {
        name: 'Living habitats · Toreadora',
        note: 'Offer a hand to a butterfly before the shower. Follow pollen, watch a dragonfly hunt or revisit a grazed patch.',
        starts: [['Butterfly bank', '?watch=butterfly-bank'], ['Puya flowers', '?watch=habitats'],
          ['Reed bed', '?watch=habitats&site=reeds'], ['Deer meadow', '?watch=habitats&site=meadow']],
      },
      {
        name: 'Hummingbird watch · Ruta 1',
        note: 'Start at the first botanical stop. Capture the hover and the visit to a woolly Puya in a staged close-up.',
        lesson: fieldLessons.puya,
        starts: [['Watch the metaltail', '?watch=puya'], ['Field camera', '?watch=puya-field']],
      },
      {
        name: 'Reed patrol · Toreadora',
        note: 'Time a dragonfly’s launch, watch it hunt from the reed camera or match three frog calls by ear.',
        lesson: fieldLessons.shore,
        starts: [['Chase a midge', '?watch=dragonfly'], ['Reed camera', '?watch=reed-bed'], ['Frog chorus', '?watch=frogs']],
      },
      {
        name: 'Togllacocha · Cushion plants',
        note: 'Look beside the Plantago cushions for forked red firmoss. Use the field camera at 3× to see the leaves.',
        starts: [['Explore the peat mat', '?watch=cushions']],
      },
      {
        name: 'Togllacocha wetland bend',
        starts: [
          ['Walk the original bend', '?watch=togllacocha'],
          ['Condor view', '?watch=togllacocha-condor'],
          ['Channel photo viewpoint', '?watch=togllacocha-channel'],
          ['Green margin photo viewpoint', '?watch=togllacocha-margins'],
        ],
      },
      {
        name: 'Togllacocha expanded shoreline',
        starts: [
          ['Walk the western bank', '?watch=togllacocha-shore'],
          ['Fly over both banks', '?watch=togllacocha-shore-condor'],
        ],
      },
      {
        name: 'Toreadora shoreline and Andean teal',
        lesson: fieldLessons.shore,
        starts: [['Open the teal camera', '?watch=teals'],['Skip stones', '?watch=toreadora-stones']],
      },
    ],
  },
  {
    id: 'walks-flights', shortName: 'Flights', title: 'Condor flights and landings',
    walks: [
      {
        name: 'Condor flight practice',
        note: 'Fly low over the lake or feel the lift on a ridge. Compare takeoff and landing on a flat trail and a slope.',
        starts: PRACTICE_SITES.filter(site=>site.group!=='hiking').map(site=>[site.label,'?practice='+site.id]),
      },
      {
        name: 'Wetland flights',
        note: 'Look for low mats and reed beds along channels, pool margins and the eastern valley floor.',
        lesson: fieldLessons.wetland,
        starts: [
          ['Mamamag', '?watch=wetlands&site=mamamag'], ['Togllacocha', '?watch=wetlands&site=togllacocha'],
          ['High pools', '?watch=wetlands&site=pools'], ['North', '?watch=wetlands&site=north'],
          ['West', '?watch=wetlands&site=west'], ['East', '?watch=wetlands&site=east'],
          ['South', '?watch=wetlands&site=south'], ['Valley', '?watch=wetlands&site=valley'],
        ],
      },
      {
        name: 'Fly the Polylepis groves',
        note: 'Explore the denser woodland across Cajas. Compare three flights with the original tree cover.',
        lesson: fieldLessons.woodland,
        starts: [
          ['Southern forest', '?watch=groves&site=south'],
          ['Eastern slopes', '?watch=groves&site=east'],
          ['Northern valley', '?watch=groves&site=north'],
          ['Lagunas Unidas', '?watch=groves&site=unidas'],
          ['Barrancos', '?watch=groves&site=barrancos'],
          ['Hunanchi', '?watch=groves&site=hunanchi'],
          ['Unidas · original', '?watch=groves&site=unidas&groves=off'],
          ['Barrancos · original', '?watch=groves&site=barrancos&groves=off'],
          ['Hunanchi · original', '?watch=groves&site=hunanchi&groves=off'],
        ],
      },
      {
        name: 'Fly the broken ridges',
        note: 'Glide toward new cliff faces modeled from the terrain. Steer through the saddles or pause to study the skyline.',
        lesson: fieldLessons.boulders,
        starts: [
          ['Togllacocha', '?watch=ridges&site=togllacocha'],
          ['Western wall', '?watch=ridges&site=west'],
          ['Northern ridges', '?watch=ridges&site=north'],
          ['Del Diablo', '?watch=ridges&site=diablo'],
        ],
      },
      {
        name: 'Mountain rock study',
        note: 'Fly over the same valley with different amounts of invented rock. Each view keeps the traced ledges and the same 30 m elevation source.',
        lesson: fieldLessons.boulders,
        starts: [
          ['Maximum rock', '?watch=mountains&rocks=extreme'],
          ['Dense', '?watch=mountains&rocks=dense'],
          ['Light', '?watch=mountains&rocks=light'],
          ['Original', '?watch=mountains&rocks=off'],
        ],
      },
    ],
  },
];

function link(label, href) {
  const anchor = document.createElement('a');
  anchor.textContent = label;
  if (href) anchor.href = href;
  return anchor;
}

const fold = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export function renderFieldWalks(categories, directory) {
  const sections = [];
  const search = document.getElementById('walk-search');
  const count = document.getElementById('walk-count');
  const reset = document.getElementById('walk-clear');
  for (const group of groups) {
    const category = link(group.shortName, '#' + group.id);
    categories.append(category);
    const entries = [];
    const heading = document.createElement('h3');
    heading.id = group.id;
    heading.tabIndex = -1;
    heading.textContent = group.title;
    const list = document.createElement('ul');
    list.setAttribute('role', 'list');
    list.setAttribute('aria-labelledby', group.id);
    for (const walk of group.walks) {
      const row = document.createElement('li');
      const title = document.createElement('h4');
      title.textContent = walk.name;
      row.append(title);
      if (walk.note) {
        const note = document.createElement('p');
        note.textContent = walk.note;
        row.append(note);
      }
      const [primary, ...alternates] = walk.starts;
      const actions = document.createElement('div');
      actions.className = 'walk-actions';
      const start = link(...primary);
      start.className = 'walk-start';
      const lesson = link('Taller lesson ↗');
      lesson.setAttribute('aria-label', `Taller lesson for ${walk.name} (opens in a new tab)`);
      lesson.target = '_blank';
      lesson.rel = 'noopener noreferrer';
      setLessonLink(lesson, walk.lesson ?? group.lesson);
      actions.append(start, lesson);
      row.append(actions);
      if (alternates.length) {
        const alternateStarts = document.createElement('div');
        alternateStarts.className = 'walk-alternates';
        for (const [label, href] of alternates) {
          const alternate = link(label, href);
          alternate.setAttribute('aria-label', `${label} for ${walk.name}`);
          alternateStarts.append(alternate);
        }
        row.append(alternateStarts);
      }
      list.append(row);
      const keywords = [group.shortName,group.title,walk.name,walk.note,...walk.starts.map(([name])=>name)];
      entries.push({row, words:fold(keywords.join(' '))});
    }
    directory.append(heading, list);
    sections.push({category,heading,list,entries});
  }
  function filter() {
    const terms = fold(search.value).split(/\s+/);
    let matches = 0;
    for(const {entries,category,heading,list} of sections){
      let shown = 0;
      for(const {row,words} of entries){
        row.hidden = !terms.every(word=>words.includes(word));
        if(!row.hidden)shown++;
      }
      heading.hidden = list.hidden = category.hidden = !shown;
      matches += shown;
    }
    count.textContent = matches ? matches + (matches===1 ? ' result' : ' results') : 'No results';
    reset.hidden = !!matches;
    directory.hidden = categories.hidden = !matches;
    directory.scrollTop = 0;
  }
  search.addEventListener('input',filter);
  search.addEventListener('keydown',e=>{
    if(!['ArrowDown','Enter'].includes(e.key))return;
    e.preventDefault();
    (directory.querySelector('li:not([hidden]) .walk-start') || reset).focus();
  });
  reset.addEventListener('click',()=>{
    search.value = '';
    filter();
    search.focus();
  });
  filter();
}
