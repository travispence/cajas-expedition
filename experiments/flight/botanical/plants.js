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
  [565, 'polylepis-3d', 'Polylepis', 'Trace the red trunk into crooked branches and clusters of three leaflets.'],
  [618, 'oreocallis-racemes', 'Oreocallis grandiflora', 'Long pale styles arc out of curled pink flowers.'],
  [677, 'epidendrum-canes', 'Epidendrum', 'Pink orchid flowers cluster at the tips of reed-like canes.'],
  [737, 'gaultheria-shoots', 'Gaultheria', 'Small pink urns hang beneath the arching shoots.'],
  [798, 'valeriana-microphylla', 'Valeriana microphylla', 'Tiny opposite leaves sit below rounded clusters of pale flowers.'],
  [854, 'gentianella-hyssopifolia', 'Gentianella hyssopifolia', 'Red-tipped yellow buds sit in pairs against the upright stems.'],
  [922, 'gentianella-cerastioides', 'Gentianella cerastioides', 'Open lavender flowers sit almost flush with the cushion.'],
  [984, 'pinguicula-rosettes', 'Pinguicula calyptrata', 'Look beneath the violet flower for the small pink rosettes.'],
].map(([metres, id, name, mark]) => ({metres, id, name, mark}));

// The walk and the landscape use the same notebook identity for each model.
const plantPages = new Map([...plants,...forestPlants,...wetlandPlants].map(plant => ['plant:' + plant.id, plant]));
// The cushion is modeled in leaf. Real Plantago can flower, but there
// are no blossoms on this mesh for an animal to visit.
const withoutBlooms = new Set(['polylepis-3d','forest-fern','firmoss','plantago-rigida']);
export function showsFlowers(id) { return !withoutBlooms.has(id); }
export function notebookPlant(id) { return plantPages.get(id); }
export function plantSubject(id) {
  const key = 'plant:' + id;
  const plant = notebookPlant(key);
  return plant && { id: key, name: plant.name };
}
