// Free Explore observation positions in metres, not field records or access advice.
// Observer stands on the sampled ground. Height is relative to the subject's ground.
export const lakeId=4690;
export const stops={
  ducks:{x:11406.74,z:4931.77,look:[11405,4901],height:.22,hour:7.25},
  litter:{x:11564.3,z:4924.7,look:[11564,4935],height:.10,hour:7.6},
  lake:{x:11809,z:4704,look:[11781,4701],height:.1,hour:10.4},
  flock:{x:11872.6,z:4602,look:[11876,4590],height:2.8,hour:8.15},
  twigs:{x:11829.7,z:4587.8,look:[11825,4579],height:2.7,hour:8.4},
  nectar:{x:11751,z:4568.2,look:[11748,4561],height:1.64,hour:9.5},
  reed:{x:11444,z:4608,look:[11470,4601],height:.42,hour:18.3},
  marsh:{x:11336,z:4673,look:[11338,4673],height:.63,hour:10.7},
  brewery:{x:11172,z:4861,look:[11165,4884],height:2.3,hour:15.5},
  lookout:{x:11169.4,z:4870,look:[11164.6,4881],height:4.2,hour:9.4},
  meadow:{x:10965.7,z:4880.3,look:[10965.7,4879.1],height:1,hour:10.3},
  pasture:{x:10710.3,z:4864.1,look:[10711,4854],height:.4,hour:17.4},
  stream:{x:10624,z:4801,look:[10624,4799.8],height:.8,hour:17.7},
  fruit:{x:10085.8,z:4650.2,look:[10069,4643],height:2.8,hour:7.2},
  epiphyte:{x:9592.9,z:4625.9,look:[9596,4624],height:1.8,hour:11.2},
  shade:{x:9242.3,z:4517.4,look:[9248,4502],height:2.8,hour:8.5},
  log:{x:9131.7,z:4492.4,look:[9134,4500],height:.36,hour:6.5},
};
export const birdStops={
  'mountain-toucan':'fruit','masked-trogon':'shade','spectacled-whitestart':'flock',
  'masked-flowerpiercer':'flock','superciliaried-hemispingus':'flock','sword-billed-hummingbird':'nectar',
  'night-heron':'reed','andean-duck':'ducks','undulated-antpitta':'litter','mountain-wren':'twigs',
  'streak-throated-bush-tyrant':'lookout',
};

// Four sites change character over the day. They share a single physical
// habitat and are visited in place, even when the observer arrives on foot.
export const visits={
  ...stops,
  web:{...stops.stream,base:'stream',hour:11,look:[10624,4800.27],height:.23},
  bat:{...stops.meadow,base:'meadow',hour:18.3,height:1.16},
  coati:{...stops.pasture,base:'pasture',hour:11,height:.2},
  paca:{...stops.log,base:'log',hour:18.16,height:.2},
};

const signs={
  uku:['Walk the Uku circuit','Follow the trail around the lake. The walk pauses at places to look and listen.'],
  'san-antonio':['Walk to San Antonio','Follow the trail west from the parking area. Pause by the old walls, pasture and fruit trees.'],
  ducks:['South bank at sunrise','Look for a stiff tail. Wait through the dive and watch where the ripples end.'],
  litter:['A trill in the leaves','Listen on the forest side of the path. A round, long-legged bird pauses between the ferns.'],
  lake:['Below Llaviucu','Look toward the lake through the camera to explore life below the surface.'],
  flock:['A travelling flock','Follow the movement from branch to branch. Several kinds of birds feed together.'],
  twigs:['A flick in the branches','Inspect the lowest branches for a tiny bird with an upturned tail. Try the strongest zoom.'],
  nectar:['Hanging flowers','Stay a few steps back from the long pink flowers. Watch the space beneath them.'],
  reed:['Reed gap at dusk','Look for a still figure at the waterline. A sudden jab gives it away.'],
  marsh:['West marsh','Look for the brown tuft just below the tip of a green stem.'],
  brewery:['Antigua Cervecería','Open the camera and study the old brickwork to trace the history of the hacienda.'],
  lookout:['Along the wall','Scan the broken ridge of the wall. A flycatcher uses the exposed bricks as a lookout.'],
  meadow:['Meadow in flower','Hold the camera near the flower heads. Look for a splash of red among the pollen.'],
  pasture:['Pasture at dusk','Stay by the trail. Scan the scrub for a low, bushy tail.'],
  stream:['Stream at dusk','Look for a pair of eyes on the broad leaf above the stream bank.'],
  fruit:['Berry branches','Listen near the fruiting trees. Scan the branches above the berries for a large bill.'],
  epiphyte:['A garden in the branches','Look for strap-like leaves and spots of gold at the fork of a tree.'],
  shade:['San Antonio canopy','Scan the shaded gaps for a long, hanging tail. Watch for the smallest turn of a head.'],
  log:['Forest floor at dawn','Look along the fallen trunk. A small browser moves among the ferns.'],
  web:['Under the bank','Look down into the sheltered recess. Zoom in until you can trace the legs.'],
  bat:['Meadow after sunset','Return to the flowers as daylight fades. Watch for a visitor with folded wings.'],
  coati:['Midday in the scrub','Watch the ground at the edge of the old pasture. Look for a long nose probing the litter.'],
  paca:['After dark in San Antonio','In the last light, check the far side of the log for a line of pale spots.'],
};
export const visitLink=(key,subject)=>'?watch=llaviucu-valley&site='+key+
  (subject && (subject.startsWith('plant:')||key==='lake')?'&view='+encodeURIComponent(subject):'');
export function walkChoices(...keys){
  return keys.map(key=>[signs[key][0],visitLink(key)]);
}

export function viewpoint(world,key,waterAim,{from,subject}={}){
  if(!Object.hasOwn(visits,key))key='fruit';
  const {look:[tx,tz],height,hour}=visits[key];
  const {x,z}=from??visits[key];
  const y=world.sampleHeight(x,z)+1.85;
  const plant=world.valleyForest?.prepare()[key]?.[0];
  let aim=key==='ducks'||key==='reed'?waterAim?.(world,key):plant?.aim;
  if(key==='lookout')aim=world.heritage?.lookouts[0];
  if(key==='nectar' && plant?.perches?.length && plant.flowers.length)
    aim=plant.perches[0].clone().lerp(plant.flowers[0],.5);
  const specimen=subject && world.valleyForest?.guidePlant?.(key,subject);
  if(specimen)aim=specimen.aim;
  const dx=(aim?.x??tx)-x, dz=(aim?.z??tz)-z;
  const offset={fruit:.14,shade:.14,flock:.05,twigs:.04,lookout:.08,nectar:-.015,stream:.019,meadow:.022};
  const target=aim ? aim.y+(specimen?0:offset[key]??0)
    : (world.sampleWaterLevel(tx,tz)??world.sampleHeight(tx,tz))+height;
  return {mode:'walk',x,y,z,heading:Math.atan2(dx,-dz),hour,
    pitch:Math.atan2(target-(y-.22),Math.hypot(dx,dz)),hint:specimen?.hint??signs[key].join(' · '),label:signs[key][0]};
}

export function inValley(x,z) {
  // Restrict player notes to the basin around Ruta 7 and the lake. The
  // upstream comparison at Mamamag keeps its own journal and soundscape.
  if(x<7840 || x>12250 || z<3620 || z>5360)return false;
  const mid=x<9900?4620+(x-9900)*.32:4740;
  return Math.abs(z-mid)<(x<9900?445:616);
}
export function areaOf(x,z){
  if(!inValley(x,z))return;
  if(x<9450)return 'Bosque de San Antonio';
  if(x<10140)return 'Llaviucu · Forest edge';
  if(x>11072 && x<11230 && z>4845 && z<4935)return 'Llaviucu · Antigua Cervecería';
  if(Math.hypot(x-stops.stream.x,z-stops.stream.z)<60)return 'Llaviucu · Stream bank';
  if(x<11100)return 'Llaviucu · Recovering pasture';
  return 'Laguna Llaviucu';
}

export function localHint({x,z}){
  if(!inValley(x,z))return;
  let nearest=Infinity,key;
  for(const [id,s] of Object.entries(stops)){
    const d=(x-s.x)**2+(z-s.z)**2;
    if(d<nearest){nearest=d;key=id;}
  }
  if(key==='brewery')return 'The old hacienda briefly housed a brewery. Face the brick walls with your camera to read its story.';
  if(key==='stream')return 'Compare the shelter beneath the leaves by day with the leaf tops at dusk.';
  if(key==='meadow')return 'Different visitors come to the flowers in sunlight and at dusk.';
  if(key==='log')return 'A different animal moves beyond the fallen trunk after sunset.';
  if(key==='pasture')return 'These former cattle pastures are growing back. Return at dusk to compare the tracks through the shrubs.';
  return signs[key][1];
}

// An observer may walk to the lake from any direction. The lens must be
// low enough to see the real sampled lake, and pointed out across water.
export function shoreStudy(world,camera,point){
  const {x,y,z}=camera.position;
  if(x<11040 || x>11940 || z<4460 || z>5010)return;
  camera.getWorldDirection(point);
  const length=Math.hypot(point.x,point.z);
  if(length<.015)return;
  if(world.heritage && Math.hypot(x-11140,z-4896)<115 && y-world.sampleBase(x,z)<18 && Math.abs(point.y)<.73){
    for(const [u,v] of [[11165,4884],[11182,4909],[11135,4895],[11105,4901]]){
      const dx=u-x,dz=v-z,d=Math.hypot(dx,dz);
      if(d<65 && point.x*dx+point.z*dz>length*d*.72)return 'hacienda';
    }
  }
  if(point.y>.28)return;
  for(const d of [2,6,12,19,28,40]){
    const u=x+d*point.x/length,v=z+d*point.z/length;
    const h=world.sampleWaterLevel(u,v);
    if(h!==undefined && y-h<14 && y-h>0 && point.y*d/length>h-y-5)return 'below-llaviucu';
  }
}
