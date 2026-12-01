import { Vector3 } from '../../../vendor/three.module.js';
import { GLTFLoader } from '../../../vendor/addons/loaders/GLTFLoader.js';
import { createPuyaFromObject } from './puya.js';
import { createFeedingController } from './feeding.js';

let source;
export async function loadFloweringPuya() {
  source ??= new GLTFLoader().loadAsync(new URL('../../../data/fauna/models/puya-clava-herculis.glb', import.meta.url).href)
    .catch(error => { source = null; throw error; });
  const { scene } = await source;
  return () => createPuyaFromObject(scene, { height: 1.35, cutRatio: .48 });
}

// The library faces +Z. Start the authored walk at the animal's actual position.
export function startMeal(animal, flower) {
  const cut = flower.getBreakPoint(new Vector3());
  const dx = cut.x - animal.position.x, dz = cut.z - animal.position.z;
  const heading = Math.atan2(dx, dz);
  const approachDistance = Math.max(0, Math.hypot(dx, dz) - 1.10 * animal.motion.cfg.s);
  return createFeedingController(animal, flower, { heading, approachDistance });
}
