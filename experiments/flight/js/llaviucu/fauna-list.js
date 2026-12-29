// The sources describe animals in the valley (or in Cajas for the bee).
// The pairs, the sight lines and the time windows are simulation choices.
// The same hours govern an ordinary walk and an atlas visit.
const mammals='https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_MAMIFEROS_2012_FINAL-edited.pdf?ver=2018-11-07-074817-740';
const woodland='https://dspace.utpl.edu.ec/bitstream/20.500.11962/21847/1/Idrovo_Caceres_Carlos_Ivan.pdf#page=16';
const amphibians='https://www.amarufundacion.com/publicaciones/Guia-de-Anfibios-Reptiles-Peces-del-Parque-Nacional-Cajas.pdf#page=90';
export const faunaNotes={
  brocket:['ETAPA records this deer as Mazama rufina in Llaviucu and Mazán. It can slip through tangles too dense for a larger deer.',
    'ETAPA · Mammals',mammals+'#page=14'],
  'mountain-paca':['Llaviucu’s mammal list includes this night visitor. Fallen fruit draws it along forest paths. Seeds travel with it.',
    'Idrovo · Study area',woodland],
  culpeo:['A local mammal list gives this fox its former name Pseudalopex culpaeus. Watch the dark tip of its tail as it turns.',
    'Idrovo · Study area',woodland],
  'mountain-coati':['A study of Llaviucu’s beetles lists the coati as Nasuella olivacea. Its long muzzle can reach under the leaf litter.',
    'Idrovo · Study area',woodland],
  'red-bumblebee':['Researchers saw this species in forest at 3,160 m in Cajas. Its visit to this particular shrub in Llaviucu is inferred.',
    'Padrón et al. · pp. 22–23','https://pure.au.dk/ws/files/445624810/Padr_n2025_16487_Bombus.pdf#page=23'],
  'tailless-bat':['ETAPA records this nectar feeder in Llaviucu. It also takes insects around flowers. The flight over this shrub is simulated.',
    'ETAPA · Mammals',mammals+'#page=36'],
  'zurucucho-frog':['The park guide lists a record from Zurucucho in 1892. Look for rounded pads at the ends of the toes, useful for gripping smooth leaves.',
    'Park amphibian guide · pp. 90–91',amphibians,
    ['Listen in Ecuador · Marc Anderson, XC1076849','https://xeno-canto.org/1076849']],
  priscula:['The 2021 collection on the eastern shore gave this spider its name. It hides in deep recesses at ground level. The model enlarges its fine legs.',
    'Huber et al. · pp. 19–23','https://doi.org/10.5852/ejt.2023.909.2351'],
};

const pages=[
  ['brocket','log',6,18,'San Antonio woodland','Dwarf red brocket','Yamala','Andinocervus rufinus',
    'A chestnut coat','Scan the opening in front of a fallen trunk in San Antonio early in the morning.',
    'This small deer has a rich red body and much darker legs and head. Watch the ears pivot above the leaves.',
    ['Browsing','Listening','Walking','Retreating']],
  ['mountain-paca','paca',18,6,'San Antonio woodland','Mountain paca','Guanta andina','Cuniculus taczanowskii',
    'Four rows of spots','Revisit the fallen trunk in San Antonio after sunset. Look for pale spots moving near the ground.',
    'Cream spots run in rows from neck to rump. Look for round ears, long whiskers and full cheeks above short legs.',
    ['Eating fruit','Listening','Walking','Retreating']],
  ['culpeo','pasture',17,8,'Llaviucu pasture edge','Culpeo','Lobo de páramo','Lycalopex culpaeus',
    'A dark-tipped brush','Watch the edge of the old pasture at Llaviucu towards sunset. Scan just above the grass.',
    'A grey saddle contrasts with rust-coloured legs and cheeks. The large upright ears move as it listens.',
    ['Sniffing','Listening','Walking','Retreating']],
  ['mountain-coati','coati',8,17,'Llaviucu pasture edge','Mountain coati','Coatí andino','Nasua olivacea',
    'Dark rings in the brush','Return in daylight to the scrub at the old Llaviucu pasture. Watch the low branches for a striped tail.',
    'The long dark muzzle probes the ground. Follow the alternating brown and black bands all the way to the tip of the tail.',
    ['Probing','Listening','Walking','Retreating']],
  ['red-bumblebee','meadow',6,18,'Llaviucu meadow','Red bumblebee','Abejorro rojizo','Bombus rubicundus',
    'Copper on cream','In daylight, zoom in on the pale flowers in the Llaviucu meadow. Wait for the copper fleck to settle.',
    'This worker has dark wings and a black band across a coppery abdomen. Look for pollen on its hind legs.',
    ['Visiting flowers','In flight']],
  ['tailless-bat','bat',18,6,'Llaviucu meadow','Geoffroy’s tailless bat','Murciélago longirostro de Geoffroy','Anoura geoffroyi',
    'Dark wings at dusk','Return to the Llaviucu meadow after sunset. Keep the top of the flowering bush in view.',
    'Thin dark membranes stretch between long fingers. Look for a small triangular nose leaf on the narrow muzzle.',
    ['Hovering','In flight']],
  ['zurucucho-frog','stream',17,8,'Llaviucu stream','Zurucucho robber frog','Sapito rayado de Zurucucho','Pristimantis w-nigrum',
    'A leaf with eyes','At dusk, magnify the broad leaves by the Llaviucu stream. Look for a throat pulsing beneath two golden eyes.',
    'Dark bars cross a tan back. Long toes splay out against the leaf, each with a small disc at the tip.',
    ['Resting','Watching']],
  ['priscula','web',8,17,'Llaviucu stream','Llaviucu cellar spider','Araña patona de Llaviucu','Priscula llaviucu',
    'Threads in a hollow','By daylight, look down at the shaded split in the wood by the Llaviucu stream. Zoom right in.',
    'Eight ringed legs surround a high, spotted abdomen. The male used to describe the species had a body only 5.8 mm long.',
    ['Hanging','Testing silk']],
];

export const valleyAnimals=pages.map(([id,llaviucu,start,end,habitat,name,local,latin,title,hint,notes,behaviors],i)=>({
  id,llaviucu,start,end,habitat,name,local,latin,title,hint,notes,behaviors,group:'animals',
  evidence:id==='red-bumblebee'?'regional':'local',source:faunaNotes[id][1],url:faunaNotes[id][2],
  area:{name:'llaviucu-fauna',l:(i%4)/4,t:Math.floor(i/4)/2,width:1/4,height:1/2},
}));
