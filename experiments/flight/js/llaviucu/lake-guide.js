// The lake and the fishing notebook share the two fish IDs. New entries use
// only the taxonomic resolution supported by the cited inventories.
const plankton='https://dspace.uazuay.edu.ec/bitstream/datos/3592/1/10274.pdf#page=34';
const rivers='https://biologia.uazuay.edu.ec/sites/biologia.uazuay.edu.ec/files/public/Macroinvertebrados_Libro.pdf';
const plantId='plant:potamogeton-paramoanus';

function page(id,cell,name,local,latin,title,hint,notes,behaviors) {
  return {
    id,name,local,latin,title,hint,notes,behaviors,group:id===plantId?'plants':'animals',
    habitat:'Llaviucu shallows',llaviucu:'lake',
    area:{name:'llaviucu-lake',l:(cell%3)/3,t:Math.floor(cell/3)/2,width:1/3,height:1/2},
  };
}

export const lakeAnimals=[
  page('helicopsyche',0,'Snailcase caddisfly','Tricóptero de estuche espiral','Helicopsyche sp.',
    'A spiral made of sand','Look below the surface at Llaviucu. Wait for legs to reach out from a tiny coil of sand on a stone.',
    'A larva binds grains into a spiral case. Watch the dark head dip to scrape algae from the rock.',
    ['Grazing','Withdrawing']),
  page('andesiops',1,'Andean mayfly nymph','Ninfa de efímera','Andesiops sp.',
    'Gills like leaves','Scan the stones near the Llaviucu outlet. Look for a row of thin ovals flickering along a striped abdomen.',
    'This aquatic stage has six legs. Seven pairs of gills line the sides of the abdomen. Look behind the head for the developing wings.',
    ['Clinging','Crawling']),
  page('daphnia',3,'Water flea','Pulga de agua','Daphnia sp.',
    'A heartbeat through glass','Magnify the drifting specks in Llaviucu. Watch for a dark eye rising in short hops.',
    'A pair of branched antennae propels this crustacean. Look through its transparent shell for the heartbeat above the gut.',
    ['Paddling','Sinking']),
  page('bosmina',4,'Long-snouted water flea','Pulga de agua de rostro largo','Bosmina sp.',
    'A tiny hooked snout','Search the water column at Llaviucu. A speck smaller than a millimetre has a long curve below its eye.',
    'The first antennae form the curved projection below the eye. A second pair does the swimming. Look for the short spur on the shell.',
    ['Paddling','Sinking']),
  page('boeckella',5,'Calanoid copepod','Copépodo calanoide','Boeckella sp.',
    'Two long feelers','Follow a sudden dart in Llaviucu’s plankton. Look for antennae about as long as the body.',
    'A single eye sits between the antennae. The rear of the body narrows to a tiny fork fringed with bristles.',
    ['Darting','Drifting']),
];

export const lakePlants=[
  page(plantId,2,'Páramo pondweed','Espiga de agua','Potamogeton paramoanus',
    'Underwater ribbons','Look below the surface of Llaviucu. Follow the long green leaves as they turn in the current.',
    'The submerged leaves are long, narrow and translucent. Higher up, floating leaves can be much shorter and spoon-shaped.'),
];

export const lakeNotes={
  prenadilla:['A 2005 record places this native catfish at the outlet of Llaviucu. Its broad mouth helps it hold on in running water.',
    'Park fish guide · records','https://www.zoobioparqueamaru.com/conservacion/publicaciones-cientificas/Guia-de-Anfibios-Reptiles-Peces-del-Parque-Nacional-Cajas.pdf#page=147'],
  'rainbow-trout':['Introduced trout compete with native catfish across Cajas. This patrol near the outlet is simulated from that regional account.',
    'Cajas management plan · p. 32','https://www.ambiente.gob.ec/wp-content/uploads/downloads/2018/03/ACUERDO-001-ANEXO-PAQUE-NACIONAL-CAJAS.pdf'],
  helicopsyche:['A Cajas stream guide describes these larvae on stones in slow water and lake margins. This individual at the lake edge is inferred.',
    'Rincón et al. · ch. 10',rivers],
  andesiops:['Researchers describe this genus in clean streams of the region. The flowing outlet is a simulated habitat here.',
    'Rincón et al. · ch. 13',rivers],
  [plantId]:['This pondweed grows in still and slow water in Cajas. Its placement in Llaviucu is inferred from that habitat.',
    'Flora del páramo del Cajas','https://dspace.uazuay.edu.ec/bitstream/datos/8786/1/uazuay_LibroFloradelParamodelCajas.pdf'],
  daphnia:['A survey of Llaviucu reported three genera of water fleas. Compare this one’s long spine with the short spur of Bosmina.',
    'Ludeña & Rojas · discussion',plankton],
  bosmina:['This was one of three groups of water fleas reported in a survey of the recovering lake. Its size in this view is illustrative.',
    'Ludeña & Rojas · discussion',plankton],
  boeckella:['Boeckella was among the copepods recorded in samples from Llaviucu. A fish farm once altered the growth of plankton here.',
    'Ludeña & Rojas · discussion',plankton],
};

export const lakeIds=Object.keys(lakeNotes);
