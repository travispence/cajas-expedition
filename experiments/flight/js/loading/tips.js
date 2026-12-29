// Animals and tips for the loading screen. Every tip describes something the
// game does. Write a key or button as [T] to print it as a key.
//
// lives: the metres used by the bird guide (js/avifauna/guide.js). Importing
// the guide here would hold up the first paint, so a test compares the two.
const same = text => ({keyboard:text,touch:text,controller:text});

export const animals = [
  {id:'condor',name:'Andean condor',local:'Cóndor andino',lives:[2000,4300],flies:true,size:[367,362],tips:[
    {keyboard:'Press [T] to trade your boots for wings. Press it again to land.',
      touch:'Tap [Fly] to trade your boots for wings. Tap [Walk] to land.',
      controller:'Press the top button to trade your boots for wings. Press it again to land.'},
    {keyboard:'Hold [A] or [D] in rising air. A steady turn lifts you without a wingbeat.',
      touch:'Hold left or right in rising air. A steady turn lifts you without a wingbeat.',
      controller:'Hold the left stick sideways in rising air. A steady turn lifts you without a wingbeat.'},
    {keyboard:'Dive with [S], then pull up with [W]. Speed from the dive carries you over the next ridge.',
      touch:'Hold down to dive, then up to climb. Speed from the dive carries you over the next ridge.',
      controller:'Push the left stick down to dive, then up to climb. Speed from the dive carries you over the next ridge.'},
  ]},
  {id:'hillstar',guide:'ecuadorian-hillstar',name:'Ecuadorian hillstar',local:'Estrella ecuatoriana',lives:[3600,4600],size:[308,358],tips:[
    same('Wait beside the orange chuquiraga flowers. A violet hood means you have found a male.'),
  ]},
  {id:'bear',name:'Spectacled bear',local:'Oso de anteojos',size:[379,289],tips:[
    same('Look for torn puya rosettes near Mamamag. A bear tears them open to reach the tender heart.'),
  ]},
  {id:'gull',name:'Andean gull',local:'Gaviota andina',lives:[2200,4200],flies:true,size:[314,338],tips:[
    {keyboard:'In flight, press [2] to land and stay perched. Then take in the lake.',
      touch:'In flight, tap [Perch] to land and stay perched. Then take in the lake.',
      controller:'In Free Explore, pull the left trigger to land and stay perched. Then take in the lake.'},
  ]},
  {id:'teal',name:'Andean teal',local:'Cerceta andina',lives:[3000,4100],size:[364,229],tips:[
    same('Give teals some room. Walk straight at them and they burst off the water.'),
  ]},
  {id:'caracara',name:'Carunculated caracara',local:'Curiquingue',lives:[3000,4200],size:[361,378],tips:[
    {keyboard:'Press [P] to raise your camera. Fill the frame and fit the whole bird in for three stars.',
      touch:'Tap [Camera], then fill the frame and fit the whole bird in for three stars.',
      controller:'Press the right button to raise your camera. Fill the frame and fit the whole bird in for three stars.'},
  ]},
  {id:'owl',guide:'paramo-horned-owl',name:'Páramo horned owl',local:'Cuscungo coronado',lives:[3200,4500],size:[359,392],tips:[
    same('Come back at dusk and scan the high Polylepis branches at Illincocha.'),
  ]},
  {id:'metaltail',name:'Violet-throated metaltail',local:'Metalura gorjivioleta',lives:[3300,4000],size:[268,336],tips:[
    same('This hummingbird is endemic to the Cajas area. It guards a flowering shrub from the same few perches.'),
  ]},
  {id:'jay',guide:'turquoise-jay',name:'Turquoise jay',local:'Urraca turquesa',lives:[1700,3500],size:[350,347],tips:[
    same('On Ruta 7 toward Llaviucu, scan the branches. If you spot one long tail, look higher for a second.'),
  ]},
  {id:'toucan',guide:'mountain-toucan',name:'Gray-breasted mountain-toucan',local:'Tucán andino pechigrís',lives:[2500,3300],size:[640,634],tips:[
    same('Near Llaviucu, look up into the fruiting trees for a splash of yellow.'),
  ]},
  {id:'rabbit',name:'Páramo rabbit',local:'Conejo de páramo',size:[277,335],tips:[
    same('Look for ears above the short grass at Toreadora. Keep still when they turn.'),
  ]},
  {id:'trout',name:'Rainbow trout',local:'Trucha arcoíris',size:[389,177],tips:[
    {keyboard:'Stand on a low bank, face the water and press [E] to fish.',
      touch:'Stand on a low bank, face the water and tap [Fish].',
      controller:'Stand on a low bank, face the water and press the left shoulder to fish.'},
  ]},
];

// The condor opens every loading screen. The rest arrive in a new order.
export function lineup(device,{count=7,random=Math.random}={}) {
  const [condor,...others]=animals;
  for (let i=others.length-1;i>0;i--) {
    const j=Math.floor(random()*(i+1));
    [others[i],others[j]]=[others[j],others[i]];
  }
  return [condor,...others.slice(0,count-1)].map(animal=>({...animal,
    tip:animal.tips[Math.floor(random()*animal.tips.length)][device]}));
}
