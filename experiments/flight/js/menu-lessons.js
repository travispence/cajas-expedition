import {lookAround} from './control-guide.js';

// The illustrated pages link to the game's own entry points. Keyboard,
// touch and controller prompts use the same order as the control reference.
export const simulations = [
  {id:'flight', name:'Condor flight', title:'Catch the rising air', art:'condor',
    text:'Fly through gates, circle in a thermal or swoop for trout in a fantasy flight over Toreadora and Luspa.'},
  {id:'river', name:'Rivers & storms', title:'After the rain', art:'river',
    text:'Watch rain fill a high bog, float a leaf across the Toreadora ford or compare the two branches of Osohuaycu as the storm passes.'},
  {id:'fauna', name:'Wildlife', title:'Life in the páramo', art:'wildlife',
    text:'Watch flowers, insects and grazing deer respond to a shower in Living habitats. Follow or place an animal with the Wildlife guide.'},
  {id:'close', name:'Close encounters', title:'One moment in the reeds', art:'metaltail',
    text:'Photograph a hummingbird at a flower, launch a dragonfly after a midge or match a hidden frog to its call. Each encounter keeps its own field record.'},
  {id:'sky', name:'Sky & weather', title:'Watch the sky change', art:'sky',
    text:'Watch a simulated storm cross Toreadora, pause on a lightning strike or photograph the clearing light. After dark, trace the shapes in the Milky Way.'},
  {id:'trail', name:'Trail practice', title:'Find your footing', art:'hike',
    text:'Try a low step, jump onto a boulder or leave wet tracks along Ruta 1. Change the pace, view and weather for this practice session.'},
  {id:'walks', name:'Field walks', title:'Follow the water', art:'hike',
    text:'Choose a starting point along a cascade, a mossy bank or a wetland. The botanical and Llaviucu walks open separate field studies.'},
  {id:'wild', name:'Wilderness', title:'A backpack for the wild', art:'hike',
    text:'Paddle across Toreadora, read deer tracks or sleep by the lake. Choose a start in Trips or take your gear anywhere on foot. A fictional sandbox for Free Explore.'},
  {id:'explore', name:'Lake discoveries', title:'Along the shore', art:'atlas',
    text:'Fish for trout at Toreadora, skip a stone, follow the wind roses or find butterflies among the rocks. Each trip starts in Free Explore.'},
];

export const lessons = [
  {id:'walk',name:'Getting around',title:'Start on foot',art:'hike',
    text:'Look along the shore and pick a landmark. You can leave the trail at any time in Free Explore.',
    steps:[
      ['Move','W A S D','Direction pad','Left stick'],
      lookAround,
      ['Run','Hold Shift','Hold Run','Hold right trigger'],
      ['Jump','Space','Jump','Right shoulder while moving'],
      ['Open the map','M','Map','Select / −'],
    ],action:'Free Explore',target:'book-free'},
  {id:'flight',name:'Flying',title:'Ride a thermal',art:'condor',
    text:'Fly into a column of rising wisps. Hold a steady turn inside it and watch your vertical speed climb. Glide out toward the next ridge.',
    steps:[
      ['Launch or land','T','Fly or Land','Left trigger'],
      ['Steer','A / D','Left / right','Left stick'],
      ['Climb or descend','E / Q','Climb / Descend','Shoulders'],
      ['Start or pause flight','Space','Flight button','Start / +'],
    ],action:'Practise at Luspa',target:'book-soar'},
  {id:'atlas',name:'Field atlas',title:'Print a piece of Cajas',art:'atlas',
    text:'Follow the gold dot on your compass to a wind rose. Rub across the paper or choose Reveal print. Each print brings more terrain into colour.',
    steps:[
      ['Open the atlas','I','Compass','Map → Field atlas'],
      ['Select a clue','1–9','Tap a number','D-pad + bottom button'],
      ['Search for a shoreline','Find a lake','Find a lake','Find a lake'],
    ],action:'Try at Toreadora',target:'?atlas'},
  {id:'camera',name:'Photography',title:'Wait for the right frame',art:'camera',
    text:'Move the viewfinder until the bird is clear. A recognisable subject earns a page in your field notebook.',
    steps:[
      ['Open the camera','P','Camera','Right face button'],
      ['Aim','Drag or click to center','Drag or tap to center','Right stick'],
      ['Zoom','+ / −','Zoom buttons','Shoulders'],
      ['Photograph','C','Shutter','Bottom button'],
    ],action:'Photograph teals',target:'?watch=teals'},
  {id:'close',name:'Close encounters',title:'The next flower',art:'metaltail',
    text:'Watch the gap between the bill and the flower. The hummingbird pauses at one bloom before feeding at another. Try to photograph both moments.',
    steps:[
      ['Take the shot','C','Take photo','Select Take photo'],
      ['Pause or play','Space','Pause or Play','Select Pause or Play'],
      ['Look closer','Next moment','Next moment','Select Next moment'],
    ],action:'Try the Puya watch',target:'book-puya'},
  {id:'encounters',name:'Encounters',title:'Pause and look around',art:'wildlife',
    text:'Stand still near flowers and offer your hand. At a low bank, release a stone in the gold zone. In flight, pass through a flock and flap to send a wave along it.',
    steps:[
      ['Offer your hand','F','Offer hand','Bottom button'],
      ['Charge a skip','Hold K','Hold Skip stone','Hold right shoulder'],
      ['Send a wave','Tap F','Tap Flap','Tap bottom button'],
    ],action:'Try skipping stones',target:'?watch=toreadora-stones'},
  {id:'river',name:'Storm replay',title:'Read the current',art:'river',
    text:'At the simulated ford, start the storm and follow a gold leaf. Watch the stones after the sky clears. The stream can still be rising.',
    steps:[
      ['Run the simulation','Play storm','Play storm','Play storm'],
      ['Trace the flow','Float a leaf','Float a leaf','Float a leaf'],
      ['Compare water levels','Drag the clock','Slide the clock','D-pad on clock'],
    ],action:'Visit the ford',target:'?watch=after-rain&walkView=first'},
  {id:'sky',name:'Stargazing',title:'Find the dark llama',art:'sky',
    text:'The Andean figure Yacana takes shape in the dark clouds of the Milky Way. Open the sky guide and follow its direction.',
    steps:[
      ['Change the time','Time','Time','Time'],
      ['Choose a figure','Sky guide','Sky guide','Sky guide'],
      ['Leave the sky viewer','Return to daylight','Return to daylight','Return to daylight'],
    ],action:'Open night sky',target:'game-night'},
];

export const descriptions = {
  'game-resume':'Return to the landscape exactly where you paused.',
  'book-free':'Walk or fly anywhere. Chart lakes, find wind roses and photograph wildlife.',
  'book-start':'Follow the trail from Toreadora to Unidas, then take flight over the ridge.',
  'book-continue':'Pick up your guided journey from the last checkpoint.',
  'game-simulations':'Choose a flight challenge, a storm, a wildlife encounter or a field walk.',
  'game-journal':'Revisit your route, photographs, species and Naturalist Challenge badges.',
  'game-learn':'Explore eight illustrated lessons and try each one in the game.',
  'game-settings':'Adjust movement, graphics, weather, wildlife, sound and the HUD.',
};
