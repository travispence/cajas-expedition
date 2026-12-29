import {forestPlants} from '../js/montane/plants.js';
import {wetlandPlants} from '../js/montane/wetland.js';

// Curated stops on the simulated Ruta 1 walk. Distances are metres from its start.
// These illustrative placements are distinct from the source photo localities.
export const plants = [
  [12, 'puya-clava-herculis', 'Puya clava-herculis', 'Blue-green flowers peek through woolly bracts above a ring of arching leaves.'],
  [58, 'chuquiraga-shrub', 'Chuquiraga jussieui', 'Look for orange cones at the tips of the spiny branches.'],
  [106, 'lupine-shrub', 'Lupinus', 'The lowest violet flowers open first. Buds crowd the tip of each spike.'],
  [160, 'orthrosanthus-fan', 'Orthrosanthus chimboracensis', 'Six blue petals spread above a fan of narrow leaves.'],
  [214, 'eryngium-humile', 'Eryngium humile', 'Star-shaped bracts ring the blue-grey flower heads.'],
  [266, 'gentianella-globito', 'Gentianella hirculus', 'Follow the red seams twisting around each closed yellow flower.'],
  [325, 'pedicularis-incurva', 'Pedicularis incurva', 'Curved flowers emerge between spiral rows of pink bracts.'],
  [386, 'berberis-shrub', 'Berberis rigida', 'Orange bells and blue berries hang below the spiny branches.'],
  [444, 'gynoxys-corymbs', 'Gynoxys', 'Flat sprays of yellow flower heads rise above broad leaves.'],
  [502, 'brachyotum-bells', 'Brachyotum jamesonii', 'Crimson bells hang beneath pairs of hairy leaves.'],
  [565, 'polylepis-3d', 'Polylepis', 'Follow the peeling red bark to the tips. Look for paired leaflets and a single one at the end.'],
  [618, 'oreocallis-racemes', 'Oreocallis grandiflora', 'Long pale styles arc out of curled pink flowers.'],
  [677, 'epidendrum-canes', 'Epidendrum', 'Pink orchid flowers cluster at the tips of reed-like canes.'],
  [737, 'gaultheria-shoots', 'Gaultheria', 'Small pink urns hang beneath the arching shoots.'],
  [798, 'valeriana-microphylla', 'Valeriana microphylla', 'Tiny opposite leaves sit below rounded clusters of pale flowers.'],
  [854, 'gentianella-hyssopifolia', 'Gentianella hyssopifolia', 'Red-tipped yellow buds sit in pairs against the upright stems.'],
  [922, 'gentianella-cerastioides', 'Gentianella cerastioides', 'Open lavender flowers sit almost flush with the cushion.'],
  [984, 'pinguicula-rosettes', 'Pinguicula calyptrata', 'Look beneath the violet flower for the small pink rosettes.'],
].map(([metres, id, name, mark]) => ({metres, id, name, mark}));

// Botanical models in the bird habitats use the same page as their
// counterparts on a walk. Keep the additional plants off the fixed route.
const birdPlants = [
  {id:'fuchsia-vulcanica',name:'Fuchsia vulcanica',local:'Pena pena',mark:'Pink-red tubes hang below pairs of broad leaves. Four pointed sepals flare out around the petals.'},
  {id:'ribes-lehmannii',name:'Ribes lehmannii',mark:'Look beneath the lobed leaves for trailing strings of salmon-pink flowers with yellow centres.'},
  {id:'viburnum-triphyllum',name:'Viburnum triphyllum',local:'Rañas',mark:'Broad leaves form whorls along the stem. Cream flowers gather in flat clusters near the ends of the branches.'},
  {id:'miconia-salicifolia',name:'Miconia salicifolia',mark:'Look for narrow, paired leaves along the upright stems and clusters of small blue-green or purple fruits.'},
  {id:'hesperomeles-obtusifolia',name:'Hesperomeles obtusifolia',local:'Casha jalo',mark:'Small leaves alternate along thorn-tipped branches. Look for red or dark fruits beside the spines.'},
];
// The park guide identifies quishuar to genus. These are off the fixed Ruta 1 walk.
export const illincochaPlants = [
  {id:'quishuar',name:'Buddleja sp.',local:'Quishuar',illincocha:'leaves',
    title:'Two sides of a leaf',hint:'At Illincocha, look for narrow leaves with silver backs to the right of the leaf watch.',
    mark:'Leaves grow in opposite pairs. Look for pale, woolly undersides and clusters of tiny orange flowers at the woodland edge.'},
  {id:'myriophyllum-quitense',name:'Myriophyllum quitense',local:'Milhojas de agua',illincocha:'shore',
    title:'Feathers in the shallows',hint:'From Illincocha’s south shore, look down into the green mats around the openings in the water.',
    mark:'Fine leaves form whorls under water. Follow the stems to reddish tips just above the surface. Large mats can cover much of Illincocha.'},
  {id:'ranunculus-limoselloides',name:'Ranunculus limoselloides',illincocha:'shore',
    title:'White stars on the water',hint:'Look for tiny white flowers between the floating leaves at the edge of Illincocha.',
    mark:'Small oval leaves float on the surface. Look for five white petals around a bright yellow centre, held just above the water.'},
];
import {llaviucuPlants} from '../js/llaviucu/flora-list.js';
export const journalPlants = [...plants,...forestPlants,...wetlandPlants,...birdPlants,...illincochaPlants,...llaviucuPlants];
const plantPages = new Map(journalPlants.map(plant => ['plant:' + plant.id, plant]));
// The cushion is modeled in leaf. Real Plantago can flower, but there
// are no blossoms on this mesh for an animal to visit.
const withoutBlooms = new Set(['myriophyllum-quitense','polylepis-3d','forest-fern','firmoss','plantago-rigida','miconia-salicifolia','hesperomeles-obtusifolia']);
export function showsFlowers(id) { return plantPages.get('plant:'+id)?.flowers ?? !withoutBlooms.has(id); }
export function notebookPlant(id) { return plantPages.get(id); }
export function plantSubject(id) {
  const key = 'plant:' + id;
  const plant = notebookPlant(key);
  return plant && { id: key, name: plant.name };
}
