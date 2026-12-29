// Only named Llaviucu records (including its approach road). Records concern
// the valley as a whole. Habitat choices and perch locations are simulations.
// Keep this leaf module independent of the guide and the renderer.
const nj='https://www.naturalistjourneys.com/pdf/trip-reports/';
const reports={
  park:['ETAPA · pp. 44–45','https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=23'],
  fg:['Field Guides · 2013','https://fieldguides.com/triplists/jec13a.html'],
  nj17:['Naturalist Journeys · 2017',nj+'268-201711-south_america-ecuador-species_list.pdf'],
  nj18:['Naturalist Journeys · 2018',nj+'352-201811-south_america-ecuador-trip_report.pdf#page=11'],
  nj19:['Naturalist Journeys · 2019',nj+'489-201911-south_america-ecuador-species_list.pdf'],
  nj22:['Naturalist Journeys · 2022',nj+'844-202211-south_america-ecuador-trip_report.pdf#page=4'],
  vent:['VENT · August 2023','https://assets.ventbird.com/document/vent/Southern_Ecuador_Humm_and_Tan_Extrav_2023_Field_Report.pdf/651c409d9b1b541be48defb4'],
  xc:['Jonas Nilsson · XC275878','https://xeno-canto.org/275878'],
};
export const valleyBirds=new Map();
function record(id,habitat,report,text,page){
  const [label,url]=reports[report];
  valleyBirds.set(id,{habitat,report,note:[text,label,page?url+'#page='+page:url]});
}

// The first nineteen birds are named in the guide’s valley description.
record('teal','lake','park','ETAPA lists this small duck alongside the stiffer-tailed diving duck. Compare how each reaches food under the surface.');
record('andean-duck','lake','park','After a dive, keep watching the water beyond the last ripple. The bird can surface several body lengths away. Compare its short, raised tail with the teal’s.');
record('night-heron','shore','park','ETAPA places this heron on the lake. At twilight, scan a gap in the reeds for a stocky outline. A long pause can end in a sudden downward jab.');
record('andean-coot','lake','park','Try following a coot through the still water at the margin. A duck has webs between its toes, but each coot toe carries its own lobes.');
record('gull','lake','park','The gull shares this lake with ducks and coots. Look up from the swimmers to catch its long wings against the valley wall.');
record('andean-guan','forest','park','ETAPA names the guan among the woodland birds here. Listen before entering the trees and scan across the thicker branches.');
record('masked-trogon','forest','park','In the mountain forest, search the spaces between branches for a still bird with a long, hanging tail. A small turn of the head can give it away.');
record('mountain-toucan','forest','park','Watch the treetops for a long bill reaching beyond a branch. The fruiting tree here illustrates a feeding opportunity. ETAPA records the bird in the valley.');
record('turquoise-jay','forest','park','A flash of blue can lead the eye from one tree to the next. ETAPA lists this jay among the valley’s montane forest birds.');
record('shining-sunbeam','flowers','park','ETAPA reports twelve hummingbird species in the valley. Try catching the light on this one’s back as it turns.');
record('rainbow-starfrontlet','flowers','park','In this valley, look for a bright forehead that appears and vanishes as the bird turns at a flower.');
record('sword-billed-hummingbird','flowers','park','One of twelve hummingbirds reported here by ETAPA. The long flower in this scene lets you compare the reach of the bill with the depth of a floral tube.');
record('azaras-spinetail','scrub','park','The recovering pastures have become feeding ground for this spinetail. Look for a long tail moving through a knot of low branches.');
record('rufous-breasted-chat-tyrant','scrub','park','When bushes return to an old cattle pasture, low lookouts return with them. ETAPA names this bird among the visitors to that regrowth.');
record('yellow-breasted-brushfinch','scrub','park','ETAPA used the older name Rufous-naped Brush Finch in its account of the shrubs reclaiming former pasture.');
record('black-flowerpiercer','scrub','park','The guide places this bird among the shrubs of former pasture. Compare the hook at its bill tip with a hummingbird’s long, slender bill.');
record('golden-plumed-parakeet','occasional','park','ETAPA calls this an occasional visitor to the valley. A feeding or roosting visit does not establish a local breeding site.');
record('red-faced-parrot','occasional','park','This parrot is one of three occasional visitors singled out by ETAPA. A quiet day in these woods need not bring another sighting.');
record('condor','occasional','park','ETAPA counts this soaring bird as an occasional visitor here. Look for rising air along the valley walls. There is no fixed perch to revisit.');

// Field reports distinguish birds heard from those seen. The three birds
// at the entrance-road bridge really were observed in one mixed flock.
record('superciliaried-hemispingus','forest','nj18','Birders at the approach bridges saw this bird moving with whitestarts and masked flowerpiercers. If one leaves, follow its flight to the next crown.');
record('spectacled-whitestart','forest','nj18','A small group by the bridges included this bird, listed as Spectacled Redstart. Look for white in its tail as it moves with the flock.');
record('masked-flowerpiercer','forest','nj18','The 2018 bridge flock included a masked flowerpiercer. Watch the neighbouring branches for a whitestart and a hemispingus.');
record('hooded-siskin','edge','nj18','A flock turned up close to the entrance arch. When one bird lifts off, watch the grass beside it for more.');
record('tyrian-metaltail','flowers','nj18','The bridges on the approach offered two very different hummingbirds. Compare this metaltail’s bill with the mountain velvetbreast’s curved one.');
record('white-capped-dipper','stream','nj18','Birders found a dipper by the bridges on the way in. Face upstream and check the rocks breaking the current.');
record('great-thrush','edge','nj18','Observers reported this large thrush near the bridges. Check the open ground at the base of the bushes.');
record('plain-colored-seedeater','edge','nj18','A group watching from the shore also found this small seed eater. Turn from the water and check the stems on the landward side.');
record('white-banded-tyrannulet','forest','nj22','One tree on the wooded side of the lake held this tiny flycatcher and four other kinds of flocking birds.');
record('pearled-treerunner','forest','nj22','A walk in the wooded eastern part of the lake loop produced treerunners in two separate mixed flocks.');
record('streaked-tuftedcheek','forest','nj22','Birders picked this bird out of a mixed flock in a single large tree. Look from the moving leaves back toward the heavier branches.');
record('black-crested-warbler','forest','nj22','The 2022 observers saw one in a canopy flock alongside a tuftedcheek, a treerunner, a tyrannulet and a whitestart.');
record('blue-backed-conebill','forest','nj22','Scan above a feeding treerunner. This conebill and a mountain wren were among the birds moving in the same flock.');
record('mountain-wren','forest','nj22','A flock in the dense woods east of the lake included this wren. Compare that setting with the grass wren’s wet shoreline.');
record('yellow-billed-pintail','lake','vent','A pair was seen on the lake in August 2023. The yellow bill is often easier to pick out than the tail.');
record('purple-throated-sunangel','flowers','vent','A male appeared only briefly during the August visit. Keep a flowering patch in view after the first visitor leaves.');
record('sapphire-vented-puffleg','flowers','fg','A birding group saw this puffleg at flowers beside the lake. Look for white tufts where its legs meet the belly.');
record('mountain-velvetbreast','flowers','nj19','A bird followed the margins of the forest on the lake circuit. Look along the edge of the canopy for its arched bill.',5);
record('white-throated-tyrannulet','forest','vent','The same trip found this bird at three different places, including both Llaviucu and Illincocha. Compare the woodland around the two lakes.');
record('brown-bellied-swallow','sky','nj18','Many swallows were visible from the shore. Look past the gulls for much smaller birds turning quickly above the water.');
record('grass-wren','shore','fg','Observers saw this small wren among the marsh plants. Older accounts may call it a Sedge Wren.');
record('rufous-collared-sparrow','edge','vent','The August observers found sparrows here and at other highland stops. Search the low vegetation bordering open ground.');
record('black-chested-buzzard-eagle','sky','fg','Birders saw this eagle at the lake. Look for a short tail between broad wings and compare its outline with a condor’s.');
record('undulated-antpitta','forest','fg','The 2013 party heard a trill at Llaviucu. Listen for a bird near the floor of the forest before looking between the stems.');
record('rufous-chested-tanager','edge','fg','A group saw this small tanager near the lake edge. Search the shrubs behind the shore rather than the open water.');
record('gray-browed-brushfinch','forest','fg','A white throat stood out in the dark understory for observers here. Lower the camera from the canopy to look for it.');
record('chestnut-crowned-antpitta','forest','nj17','The calling bird was far easier to hear than to see on this visit. Wait for movement close to the ground.',9);
record('streak-throated-bush-tyrant','edge','nj19','A bird was seen perched near the old brewery. Scan for a solitary flycatcher on a conspicuous lookout.',14);
record('russet-crowned-warbler','forest','nj17','Birders saw this warbler well in the woodland around the lake. Watch the low foliage for a warm brown crown.',14);
record('viridian-metaltail','flowers','nj19','Observers saw this hummingbird from the covered boardwalk during a circuit of the lake.',4);
record('blackish-tapaculo','forest','nj19','The 2019 observers heard this bird only briefly on the lake circuit. Listen down in the tangled cover.',11);
record('red-crested-cotinga','forest','nj19','Birders saw this species twice on a walk around the lake. Look for the pointed crest above a still silhouette.',12);
record('crimson-woodpecker','forest','xc','Jonas Nilsson recorded a call at this lake, written Llaviuco in the recording archive. Listen for a reply from another part of the wood.');

export const valleyBirdNote=id=>valleyBirds.get(id)?.note;

// Relative weights in a habitat that has already passed the elevation,
// season, light and sector checks. They are not measured encounter rates.
export function valleyWeight(id){
  const entry=valleyBirds.get(id);
  if(!entry)return 1;
  if(entry.habitat==='occasional' || id==='night-heron')return .6;
  return entry.report==='park'?3:2.25;
}
