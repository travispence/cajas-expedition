import {bankFungiForms,barkForms,ledgeForms} from './rock-habitat.js';
import {mountAtHit} from './fungi-mount.js';
import * as T from '../vendor/three.module.js';
import {GLTFLoader} from '../vendor/addons/loaders/GLTFLoader.js';

export const fieldRockForms = ['moraine', 'tuff', 'crag', 'cobble', 'scree'];
const data = new URL('../data/field-props/', import.meta.url);
export async function loadFieldProps(withBarkFungi) {
  const loader = new GLTFLoader();
  const forms = [...fieldRockForms,...fieldRockForms.map(form => form+'-far'),...ledgeForms,...bankFungiForms];
  if (withBarkFungi) forms.push(...barkForms);
  const results = await Promise.all(forms.map(async form => {
    const response = await fetch(new URL(form+'.glb', data));
    if (!response.ok) throw new Error('Field prop ' + form + ': ' + response.status);
    const {scene} = await loader.parseAsync(await response.arrayBuffer(), '');
    const mesh = scene.children[0];
    mesh.material.dispose();
    mesh.geometry.computeBoundingBox();
    return [form, mesh.geometry];
  }));
  return Object.fromEntries(results);
}

// The baked rocks have a flat, clipped foot. Sample its perimeter once and
// seat that foot on the actual terrain under each rotated, scaled instance.
const feet = new WeakMap();
export function seatRock(geometry, matrix, ground) {
  if (!feet.has(geometry)) {
    const positions=geometry.getAttribute('position'), rim=[];
    for (let k=0;k<8;k++) {
      const dx=Math.cos(k*Math.PI/4), dz=Math.sin(k*Math.PI/4);
      let best=-Infinity, at=0;
      for (let i=0;i<positions.count;i++) {
        if (positions.getY(i)>.00001) continue;
        const projection=dx*positions.getX(i)+dz*positions.getZ(i);
        if (projection>best) {best=projection; at=i;}
      }
      rim.push([positions.getX(at),positions.getZ(at)]);
    }
    feet.set(geometry,rim);
  }
  const e=matrix.elements;
  for (const [x,z] of feet.get(geometry)) {
    const height=ground(e[12]+x*e[0]+z*e[8],e[14]+x*e[2]+z*e[10]);
    e[13]=Math.min(e[13],height);
  }
}

// Only the full-detail studio rock has the original painting and joint fields.
function mossContacts(geometry) {
  const mask = geometry.getAttribute('_moss_joint');
  if (!mask) return [];
  const vertices = geometry.getAttribute('position'), indices = geometry.index;
  const tri = new T.Triangle(), candidates = [];
  for (let i = 0; i < indices.count; i += 3) {
    const ids = [0,1,2].map(k => indices.getX(i+k));
    const moss = ids.reduce((sum,id) => sum + mask.getX(id), 0)/3;
    const joint = ids.reduce((sum,id) => sum + mask.getY(id), 0)/3;
    if (moss < .58 || joint < .12) continue;
    tri.setFromAttributeAndIndices(vertices, ...ids);
    const normal = tri.getNormal(new T.Vector3());
    if (normal.y < .58) continue;
    candidates.push({point:tri.getMidpoint(new T.Vector3()), face:{normal}, faceIndex:i/3,
      moss, joint, score:moss + .36*joint});
  }
  candidates.sort((a,b) => b.score-a.score);
  const hits = [];
  for (const candidate of candidates) {
    if (hits.length && (hits[0].point.distanceTo(candidate.point) > .48 ||
        hits.some(hit => hit.point.distanceTo(candidate.point) < .10))) continue;
    candidate.size = [1,.72,.87][hits.length];
    hits.push(candidate);
    if (hits.length === 3) break;
  }
  return hits;
}

const contacts = new WeakMap();
const doubleSided = new T.MeshBasicMaterial({side:T.DoubleSide});
export function colonyContacts(geometry, trunk) {
  if (contacts.has(geometry)) return contacts.get(geometry);
  if (!trunk) {
    const hits = mossContacts(geometry);
    contacts.set(geometry,hits);
    return hits;
  }
  const host = new T.Mesh(geometry, doubleSided);
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const size = box.getSize(new T.Vector3());
  const target = box.getCenter(new T.Vector3());
  // The first stem ring follows leaning and reclining trunks.
  const pos = geometry.getAttribute('position');
  target.fromBufferAttribute(pos, Math.min(39, pos.count-1));
  const outward = new T.Vector3(0,0,1);
  const span = size.length()+1;
  const ray = new T.Raycaster();
  const hits = [];
  for (const [side,rise] of [[0,0],[-.7,-.9],[.45,1],[.75,-.8],[-.2,1.6]]) {
    const origin = target.clone().addScaledVector(outward,span);
    origin.x += side * size.x * .008;
    origin.y += rise * size.y * .012;
    ray.set(origin,outward.clone().negate());
    const hit = ray.intersectObject(host)[0];
    if (!hit) continue;
    const normal = hit.face.normal.clone();
    if (normal.dot(outward)<0) normal.negate();
    if (Math.abs(normal.y) > .68) continue;
    hits.push({point:hit.point, face:{normal}, size:[1,.72,.87][hits.length]});
    if (hits.length===3) break;
  }
  contacts.set(geometry,hits);
  return hits;
}

export function colonyMatrices(geometry, hostMatrix, trunk, hits = colonyContacts(geometry,trunk)) {
  const rayDirection = new T.Vector3(0,trunk?0:-1,trunk?-1:0).transformDirection(hostMatrix);
  return hits.map(contact => {
    const hit = {point:contact.point.clone().applyMatrix4(hostMatrix), face:contact.face};
    const mount = mountAtHit(hit, trunk?'trunk':'rock', rayDirection, hostMatrix);
    mount.scale(new T.Vector3().setScalar(contact.size));
    return mount;
  });
}
