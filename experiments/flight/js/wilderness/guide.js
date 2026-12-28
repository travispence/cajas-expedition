export const sites={
  shore:{title:'Low shore',hint:'Pick up a striped pebble. Inspect it, then aim across the water and throw.',pose:[2872.43,-2440.79,3.11,-.57],tool:'hand'},
  kayak:{title:'Kayak launch',hint:'Paddle south in search of the floating tin.',pose:[2872.43,-2440.79,3.126,-.14],tool:'kayak'},
  fishing:{title:'Trout rises',hint:'Choose a fly or spinner. Release the cast in green, then wait for the float to dive.',pose:[2872.43,-2440.79,3.11,-.14],tool:'rod'},
  meadow:{title:'Deer meadow',hint:'Read a pair of hoofprints. Follow the toes and keep an eye on the hillside.',pose:[3047,-2522,0,-.51],tool:'track'},
  camp:{title:'Lakeside camp',hint:'Pitch a tent. Open the backpack again to sleep until dusk, night or dawn.',pose:[2946.01,-2402.43,1.38,-.18],tool:'camp'},
  night:{title:'Night walk',hint:'Try the lamp on the grass. Watch for moths in the light.',pose:[2946.01,-2402.43,1.38,-.26],tool:'lamp'},
  climb:{title:'Boulder lip',hint:'Look at the rock ahead. Scramble onto its broad top.',pose:[2872.53,-2442.63,.20,-.32],tool:'climb'},
  trail:{title:'Chart hunt',hint:'Find a field box inland from the shore. Read its clue in Finds.',pose:[2872.43,-2440.79,-.32,-.33],tool:'search'},
  earth:{title:'Seep experiment',hint:'Dig three times in one spot, let the pool fill, then open an outlet.',pose:[2870.8,-2446.35,.18,-.65],tool:'dig'},
  grove:{title:'Polylepis grove',hint:'Hold C to chop. Carry a wood cutting to camp or toss it into the lake.',pose:[3362.38,-2714.765,2.45,-.48],tool:'cut'},
  reeds:{title:'Reed fringe',hint:'Cut a bundle for a grass fly. Then try the trout rises.',pose:[2870.277,-2437.066,Math.PI,-.39],tool:'cut'},
  rock:{title:'Geode rock',hint:'Hold C to break loose rock. Examine the crystals with the hand tool.',pose:[2872.53,-2442.63,.2,-.475],tool:'cut'},
};

export const gear={
  hand:['Hand','Collect, inspect, place or throw','M5 12V6a1.5 1.5 0 0 1 3 0v5-8a1.5 1.5 0 0 1 3 0v8-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v8l2-3q3-2 2 2l-4 7q-1 2-4 2h-3q-3 0-5-5Z'],
  rod:['Fishing rod','Choose a lure and cast at will','M2 22 14 4l4-2v13q0 7-5 4l-1-3 3 1M4 16l4 3'],
  cut:['Blade, axe & hammer','Cut grass, chop wood or split rock','M5 22 16 3m-4 3 5 3 4 3-3 5-4-6-4-2M3 19l5 3'],
  dig:['Shovel','Dig layers, drain and refill','m5 20 10-10m-4 5-3-3-6 5v5h5l6-6Zm3-7 4-6 4 4-6 4Z'],
  track:['Read tracks','Follow deer to a photo opportunity','M8 2Q1 6 3 11q5 2 5-9Zm4 0q7 4 5 9-5 2-5-9ZM7 15l-1 2m8-2 1 2M21 21l-3-2'],
  search:['Cache hunt','Find the lost field boxes','M4 9h16v11H4Zm-1 0V5h18v4M10 9v4h4V9M8 3h8'],
  climb:['Scramble','Climb a low, broad ledge','M2 20h5v-5h5v-5h5V5h5M3 10l7-7m-6 0h6v6'],
  kayak:['Kayak','Paddle, drift and fish afloat','M2 14q10 2 20 0-3 6-10 6T2 14ZM7 17 19 3m-2 2 3-3 2 2-3 3Z'],
  camp:['Tent','Pitch, rest and pack up','M2 20 12 4l10 16H2Zm5 0 5-8 5 8M10 2l2 2 2-2'],
  lamp:['Headlamp','Aim the beam as you look around','M3 9h7l4-3v12l-4-3H3V9Zm7 0v6m7-6 4-3m-4 6h5m-5 3 4 3'],
};

export function allowedTool(id,mode,software){
  if(!Object.hasOwn(gear,id))return false;
  if(software && (id==='track'||id==='lamp'))return false;
  return mode!=='naturalist'||!['cut','dig','rod'].includes(id);
}

// Use the same descriptions and gear for the list and the actual arrival.
export function tripFor(id,mode,software,pitched){
  if(!Object.hasOwn(sites,id))return null;
  const site=sites[id];
  if(id==='camp' && pitched)return {...site,title:'Return to your tent',hint:'Go back to the place you set up camp.'};
  if(id==='grove' && mode==='naturalist')return {...site,tool:'search',hint:'Find the field box at the edge of the grove.'};
  if(id==='meadow' && software)return {...site,tool:'search',hint:'Find the lost antler sketch.'};
  return allowedTool(site.tool,mode,software)?site:null;
}

export const finds={
  stone:'Striped pebble',splash:'Stone splash',wood:'Wood cutting',drift:'Floating cargo',
  crystal:'Open geode',grass:'Grass fly',pool:'Underground seep',flow:'Downhill outlet',
  tent:'First camp',rest:'A night away',seat:'Camp bench',lamp:'Headlamp',deer:'Deer trail',
  summit:'Boulder top',paddle:'First strokes',land:'New landing',
};
const key='cajas-wilderness-v1';

export function discoveries(ids,storage){
  const found=new Set();
  let saved=true;
  function read(){
    try{
      const data=JSON.parse(storage().getItem(key));
      if(Array.isArray(data))for(const id of data)if(ids.includes(id))found.add(id);
    }catch{saved=false;}
  }
  read();
  return {
    has:id=>found.has(id),
    record(id){
      if(found.has(id)||!ids.includes(id))return;
      read();found.add(id);
      try{storage().setItem(key,JSON.stringify([...found]));saved=true;}catch{saved=false;}
    },
    get saved(){return saved;},
    list:()=>[...found],
  };
}
