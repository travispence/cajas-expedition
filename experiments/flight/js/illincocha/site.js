// The IGM lake is labelled Izhincocha. ETAPA knows the same lake as
// Illincocha. Keep the original polygon, index and water elevation.
// Coordinates in game metres, north is -z. See docs/gameplay/birds/illincocha-research.md.
export const lakeId=4555;
export const lakeTitle='Illincocha';
export function atIllincocha(x,z) {
  return Math.abs(x-2115)<216 && Math.abs(z+2285)<232 &&
    ((x-2115)/216)**2+((z+2285)/232)**2<1;
}

// The forest on the southern bank. Generalised from the municipal
// orthophoto and checked against the shape of the study area in Fig. 2.
// The notch leaves the shore clearing open. No individual trees surveyed.
export const woodland=[
  [2037,-2173],[2053,-2209],[2073,-2234],[2088,-2236],[2106,-2221],
  [2124,-2225],[2140,-2237],[2165,-2232],[2190,-2210],[2214,-2186],
  [2240,-2155],[2220,-2130],[2200,-2117],[2176,-2118],[2143,-2139],
  [2127,-2172],[2105,-2186],[2075,-2178],
];

// Pockets of low wet turf, merging into the taller surrounding pajonal.
// Follow the wet margin and the shade of the flowering scrub, leaving
// peat hummocks, water, collision and the density of the grass unchanged.
export function understory(x,z) {
  const bank=x<2050;
  const u=bank?(x-2014)/21:(x-2198)/8;
  const v=bank?(z+2338)/13:(z+2214)/6;
  const r=u*u+v*v;
  if(r>=1.6)return 1;
  const patch=r+.09*Math.sin(7*u+v)+.11*Math.cos(u-6*v)+.06*Math.sin(19*u-21*v);
  const edge=Math.max(0,Math.min(1,(patch-.29)/.87));
  const low=(bank?.12:.33)+.052*Math.sin(17*u)*Math.cos(9*v);
  return low+(1-low)*edge*edge*(3-2*edge);
}

export function insideWood(x,z) {
  let inside=false;
  for(let i=0,j=woodland.length-1;i<woodland.length;j=i++){
    const [a,b]=woodland[i],[c,d]=woodland[j];
    if((b>z)!==(d>z) && x<a+(c-a)*(z-b)/(d-b))inside=!inside;
  }
  return inside;
}

// These are observation positions, not real trails or nesting sites.
export const stops={
  leaves:{x:2161,z:-2242,look:[2162.7,-2233.5],height:2.15,
    hint:'Illincocha · Stay still. Look beneath the broad leaves for a flash of blue.'},
  shore:{x:2115,z:-2269,look:[2117,-2307],height:.18,
    hint:'Illincocha · Follow the open lanes between the floating leaves.'},
  turf:{x:1989,z:-2329,look:[2017,-2338],height:.115,
    hint:'Illincocha · Stay back and scan the short turf for two birds running between feeding stops.'},
  shallows:{x:2128,z:-2266,look:[2128,-2274],height:.04,
    hint:'Illincocha · Watch for the branching red tips of watermilfoil just above the surface.'},
  flowers:{x:2196,z:-2218,look:[2196,-2211],height:1.32,
    hint:'Illincocha · Look for a hovering bird among the orange flowers.'},
  bark:{x:2143,z:-2231,look:[2143,-2222],height:2.35,
    hint:'Illincocha · Watch for movement on the peeling red bark.'},
  thicket:{x:2183,z:-2227,look:[2184,-2218],height:.89,
    hint:'Illincocha · Look through the lowest branches for a long, ragged tail.'},
  dusk:{x:2086,z:-2247,look:[2086,-2232],height:4.22,
    hint:'Illincocha · Stay back from the broken branch. Watch for yellow eyes and two pointed tufts.'},
  mist:{x:2036,z:-2388,look:[2156,-2228],height:4.1,
    hint:'Izhincocha · Lake of mist. Look across the water for the grove sheltered by the rock wall.'},
  ridge:{x:2043,z:-2492,look:[2118,-2324],above:78,
    hint:'Illincocha · Look south across the lake to the sheltered stand of quinua.'},
};

export function viewpoint(world,key) {
  const s=Object.hasOwn(stops,key)?stops[key]:stops.leaves;
  const {x,z,look:[tx,tz],above,height=0,hint}=s;
  const y=world.sampleHeight(x,z)+(above??1.85);
  // Walking collision uses 1.85 m. The first-person lens is at 1.63 m.
  const eye=above?y:y-.22;
  const target=(world.sampleWaterLevel(tx,tz)??world.sampleHeight(tx,tz))+height+(above?0:.054);
  return {mode:above?'flight':'walk',x,y,z,heading:Math.atan2(tx-x,z-tz),
    pitch:Math.atan2(target-eye,Math.hypot(tx-x,tz-z)),hint};
}

export const birdStops={
  'streaked-dacnis':'leaves', 'blue-mantled-thornbill':'leaves',
  'giant-conebill':'bark', 'mouse-colored-thistletail':'thicket',
  'ecuadorian-hillstar':'flowers', metaltail:'flowers', 'paramo-horned-owl':'dusk', 'yellow-billed-pintail':'shore',lapwing:'turf',
};
// Local leads move between the organisms sharing a feeding branch or a
// water margin. Existing photos and heard calls still belong to the player.
const woods=['streaked-dacnis','blue-mantled-thornbill','plant:quishuar',
  'mouse-colored-thistletail','giant-conebill','ecuadorian-hillstar','metaltail','paramo-horned-owl'];
const water=['yellow-billed-pintail','plant:myriophyllum-quitense','hyalella-cajasi','plant:ranunculus-limoselloides','lapwing'];

export function nextLocalFind({x,z},pages,hearings,after){
  if(!atIllincocha(x,z))return;
  const byWater=water.includes(after) || !woods.includes(after) && z<-2256;
  const list=byWater?[...water,...woods]:[...woods,...water];
  const remaining=id=>id!==after && !pages.has(id);
  const paired={
    'plant:myriophyllum-quitense':'hyalella-cajasi','hyalella-cajasi':'plant:myriophyllum-quitense',
    'streaked-dacnis':'blue-mantled-thornbill','blue-mantled-thornbill':'streaked-dacnis',
    'metaltail':'ecuadorian-hillstar','ecuadorian-hillstar':'metaltail',
  }[after];
  if(paired && remaining(paired))return paired;
  if(Math.hypot(x-stops.dusk.x,z-stops.dusk.z)<7 && remaining('paramo-horned-owl'))return 'paramo-horned-owl';
  if(x<2028 && remaining('lapwing'))return 'lapwing';
  return list.find(id=>remaining(id)&&hearings.has(id)) ?? list.find(remaining);
}

// The displayed photograph supplies the location. A different print on
// the same journal page may come from another lake or a botanical walk.
const guide='https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=';
const grove='https://elmercurio.com.ec/actualidad/2020/07/22/laguna-illincocha-una-joya-del-cajas-que-debe-ser-protegida-fotos/';
const localNotes={
  'streaked-dacnis':['Researchers found mites and nectar under the leaves of tucshi (Gynoxys). Even at close range they couldn’t tell which the birds took.',
    'Aguilar & Iñiguez','https://ornneo.ornitologianeotropical.org/index.php/ornneo/article/download/29/20/56'],
  'blue-mantled-thornbill':['Look beyond the flowers. This hummingbird also hovers beneath tucshi leaves, where a blue neighbour feeds from a perch.',
    'Field study','https://revistas.usfq.edu.ec/index.php/reo/article/download/2229/2765'],
  'giant-conebill':['ETAPA lists the conebill as an occasional visitor here. The peeling bark gives it a place to probe with its bill.',
    'ETAPA · pp. 48–49',guide+25],
  'mouse-colored-thistletail':['The rock wall shelters a small woodland. ETAPA suggests watching the lowest branches for this bird.',
    'ETAPA · pp. 48–49',guide+25],
  'ecuadorian-hillstar':['On the open slope, look for the hillstar visiting the orange heads of chuquiraga. A single head holds many small flowers.',
    'ETAPA · p. 20',guide+11],
  metaltail:['Observers have seen this hummingbird visit flowers along the edge of the grove and lake. ETAPA describes occasional sightings here.',
    'Local account',grove],
  'paramo-horned-owl':['An older birding guide reports occasional sightings here under the name Great Horned Owl. The call comes from high in Cajas.',
    'Birding guide · p. 49','https://ilamdocs.org/blob/Avitusismo_C-Tur.pdf?classname=Document&fieldname=attachment&record=3021#page=49'],
  lapwing:['Niels Krabbe recorded lapwings calling here, including calls in flight. Compare those sounds with the birds on the bank.',
    'XC239200','https://xeno-canto.org/239200'],
  'yellow-billed-pintail':['ETAPA mentions several kinds of ducks at this lake. Niels Krabbe recorded the pintail here. Listen for its short call.',
    'XC237960','https://xeno-canto.org/237960'],
  'plant:gynoxys-corymbs':['Researchers counted 326 tucshi trees (Gynoxys cuicochensis) in this small grove. A sample of 20 averaged 3.9 m tall.',
    '2011 survey','https://dspace.uazuay.edu.ec/bitstream/datos/172/1/08419.pdf#page=13'],
  'plant:polylepis-3d':['Quinua and quishuar share this shelter beneath the rock wall. Watch for birds climbing the loose layers of bark.',
    'ETAPA · pp. 48–49',guide+25],
  'plant:quishuar':['Quishuar grows beside quinua under the rock wall. The guide identifies it only to the genus Buddleja.',
    'ETAPA · pp. 48–49',guide+25],
  'plant:chuquiraga-shrub':['Pause a few steps away. The spiny bushes offer nectar to hummingbirds that can perch on their stout stems.',
    'ETAPA · p. 20',guide+11],
  'plant:myriophyllum-quitense':['This lake is so shallow that the submerged beds can spread across almost its entire surface. Look for red tips along the edge.',
    'ETAPA · Aquatic plants','https://www.etapa.net.ec/gestion-ambiental/parque-nacional-cajas/biofisico-cultural/flora-zonas-de-vida-vivero/'],
  'plant:ranunculus-limoselloides':['The park flora describes this buttercup as common here. Look for small patches of white among the much larger beds of watermilfoil.',
    'Flora del páramo','https://dspace.uazuay.edu.ec/bitstream/datos/8786/1/uazuay_LibroFloradelParamodelCajas.pdf#page=123'],
  'hyalella-cajasi':['A 2015 sample from this shore contained one male and four females. Their movements among the leaves here are simulated.',
    'Alonso & Jaume','https://doi.org/10.3897/zookeys.686.12223'],
};
export function photoNote(id,point){
  if(point && atIllincocha(point.x,point.z) && Object.hasOwn(localNotes,id))return localNotes[id];
}

export function randomSequence(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
