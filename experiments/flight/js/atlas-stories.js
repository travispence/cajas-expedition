// The brass wind roses are made for the game. Positions are dry viewpoints
// near the named lakes, never coordinates for ruins or sensitive wildlife.
const park = 'https://www.etapa.net.ec/gestion-ambiental/parque-nacional-cajas/';
const landscape = park + 'biofisico-cultural/';
const guides = 'https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/';
const trade = 'https://historicomintur.produccion.gob.ec/recorra-en-ecuador-108-km-de-la-ruta-arqueologica-del-qhapaq-nan/';
const mamamag = ['Ministerio de Turismo · Ruta Mamamag', trade];

export const sites = [
  {
    id:'toreadora', name:'Toreadora', lakeId:4554, x:3000.51, z:-2523.41, heading:217,
    title:'Salt from the sea', motif:'mule', ink:'#ad4c2d',
    clue:'Start on the north bank, where the trail bends away from the water. What came over the mountains from Isla Puná?',
    story:'Salt and dried fish crossed the high páramo on their way to Cuenca. The Camino García Moreno reused portions of the Inca road through Cajas and Molleturo. Imagine smelling the sea on a load of provisions this far inland.',
    source:['ETAPA · Historia y cultura, p. 27', guides+'rutas_editado.pdf?ver=2018-11-07-074845-667#page=27'],
  },
  {
    id:'pallca', name:'Pallca Cocha', lakeId:3868, x:2103.28, z:-3167.29, heading:289,
    title:'A lake that writes', motif:'rain', ink:'#a64d36',
    clue:'Look northwest of Toreadora for a small basin with two lobes. What trace can a storm leave under still water?',
    story:'Intense rain from the Pacific washes fine sediment into Pallcacocha. Layer by layer, the lake bed keeps a record of storms. Scientists look for clues to past El Niño events there, allowing for streams that switch course between the two basins.',
    source:['Quaternary Science Reviews · 2021', 'https://doi.org/10.1016/j.quascirev.2021.106900'],
  },
  {
    id:'pampeada', name:'Pampeada Grande', lakeId:4443, x:-1680, z:-3460, heading:334,
    title:'A flash of violet', motif:'hummingbird', ink:'#74507b',
    clue:'Cross the northern ridge to the high lake west of Pallca Cocha. Look for a flash of colour in the print.',
    story:'The violet-throated metaltail lives only in Ecuador. In Cajas, this tiny hummingbird uses shrubs and patches of Polylepis woodland at the edge of the páramo. A fold in a hillside can shelter a whole neighbourhood for a bird this small.',
    source:['ETAPA · Aves del Parque Nacional Cajas', guides+'GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=12'],
  },
  {
    id:'luspa', name:'Luspa', lakeId:4535, x:-1578.15, z:112.36, heading:142,
    title:'A road across the Andes', motif:'road', ink:'#a7462a',
    clue:'Glide past the northwest end of Luspa. Three prints between this lake and Mamamag will trace a crossing on your atlas.',
    story:'Think of the Qhapaq Ñan as a network. Here, a crosswise branch of the Inca road linked highland basins to the coast. ETAPA names four lakes along the corridor. From Luspa, look east toward Burines and Mamamag. Beyond the high grasslands, the valley drops into the forest around Llaviucu.',
    source:['ETAPA · Arqueología y vestigios culturales', landscape+'arqueologia-y-vestigios-culturales/'],
  },
  {
    id:'burines', name:'Burín Grande', lakeId:4192, x:4151.83, z:632.58, heading:213,
    title:'The shell in the mountains', motif:'shell', ink:'#bd4628',
    clue:'Look east of Luspa in the Burines valley, beside the largest of three neighbouring lakes. What did Cañari traders value?',
    story:'Picture the spines of a Spondylus shell against a woollen load. This Pacific shell was one of the goods exchanged through Cañari trade networks. A route across Cajas connected people living at very different elevations.',
    source:mamamag,
  },
  {
    id:'mamamag', name:'Mamamag', lakeId:4830, x:6440, z:3540, heading:15,
    title:'Room for a traveller', motif:'tambo', ink:'#a7542d',
    clue:'Follow the valley southeast from Burines. The wind rose stands on the southern shore of the long lake also called Taita Chugo.',
    story:'A long journey needs places to pause. A tambo was a way station on the Andean road system. Accounts of the Mamamag route describe a stop here before the descent toward the woods of Llaviucu. The shelter in the print is imagined.',
    source:mamamag,
  },
  {
    id:'oso', name:'Oso Huayco', lakeId:4962, x:2960, z:3540, heading:314,
    title:'The slow way to Cuenca', motif:'river', ink:'#187475',
    clue:'Seek the many bays of Oso Huayco west of Mamamag. Look beyond the open lake for the land that holds water.',
    story:'Even a shallow patch of wet ground can hold water and release it slowly. Across Cajas, wetlands help regulate the supply that feeds rivers including the Tomebamba and Yanuncay. The high lakes and wet páramo matter to people turning on a tap in Cuenca.',
    source:['ETAPA · Limnología', landscape+'limnologia/'],
  },
  {
    id:'lagarto', name:'Lagarto Cocha', lakeId:4812, x:2905.02, z:6060.85, heading:278,
    title:'A stop on a longer flight', motif:'birds', ink:'#28666d',
    clue:'Fly south from Oso Huayco to the lake with an island. From the eastern bank, imagine arriving from much farther away.',
    story:'On 14 August 2002, Cajas joined the Ramsar list of wetlands of international importance. Among the reasons this landscape matters is the passage of migratory birds. A lake can be a home for some birds and a brief pause for others.',
    source:['Ramsar · Parque Nacional Cajas, site 1203', 'https://rsis.ramsar.org/sites/default/files/rsiswp_search/exports/Ramsar-Sites-annotated-summary-Ecuador.pdf#page=8'],
  },
  {
    id:'ankas', name:'Ankas', lakeId:4379, x:-5320, z:7780, heading:314,
    title:'The ridge ice left behind', motif:'ice', ink:'#366581',
    clue:'Fly to the southwest. Find the lake south of Dugllay and look for the divide between the two bowls.',
    story:'Imagine ice carrying a load of broken rock down a valley. When it retreats, the debris can remain as a ridge called a moraine. The park management plan illustrates one between these lakes, spelling their names Dublay and Angas.',
    source:['Plan de manejo del Parque Nacional Cajas · Fig. 7', 'https://www.ambiente.gob.ec/wp-content/uploads/downloads/2018/03/ACUERDO-001-ANEXO-PAQUE-NACIONAL-CAJAS.pdf#page=29'],
  },
];

export const crossing = ['luspa', 'burines', 'mamamag'];
export function atlasRoutes(prints) {
  const routes = [];
  if (prints.has('toreadora')) routes.push(9);
  if (crossing.every(id => prints.has(id))) routes.push(7);
  return routes;
}
