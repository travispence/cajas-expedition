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

// A baked rock has a clipped sole. Keep the vertices bordering a rising
// face, including concavities missed by the eight compass directions.
const feet = new WeakMap();
function clippedFoot(geometry) {
  const p = geometry.attributes.position, index = geometry.index;
  const rim = new Set();
  for (let i = 0; i < index.count; i += 3) {
    const ids = [index.getX(i), index.getX(i+1), index.getX(i+2)];
    if (ids.some(id => p.getY(id) > .00001))
      for (const id of ids) if (p.getY(id) <= .00001) rim.add(id);
  }
  return Array.from(rim, i => [p.getX(i), p.getY(i), p.getZ(i)]);
}

export function seatRock(geometry, matrix, ground) {
  // Use the same rounded XZ footprint as the instance and walking surface.
  const e = matrix.elements;
  let y = e[13];
  function support(x, h, z) {
    const floor = ground(e[12]+x*e[0]+z*e[8], e[14]+x*e[2]+z*e[10]);
    y = Math.min(y, floor - h*e[5] - .004);
  }
  if (geometry.userData.feet) {
    // Procedural split blocks and shelves have separate open lower rings.
    // Also probe long edges over a break in the triangulated bank.
    for (const ring of geometry.userData.feet) {
      let [a,b,c] = ring.at(-1);
      for (const [x,h,z] of ring) {
        support(x,h,z);
        if ((x-a)**2*(e[0]**2+e[2]**2) + (z-c)**2*(e[8]**2+e[10]**2) > 1)
          support((x+a)/2,(h+b)/2,(z+c)/2);
        a=x; b=h; c=z;
      }
    }
  } else {
    if (!feet.has(geometry)) feet.set(geometry, clippedFoot(geometry));
    for (const [x,h,z] of feet.get(geometry)) support(x,h,z);
  }
  // A severe drop would leave the entire crown below its original anchor.
  if (y + geometry.boundingBox.max.y*e[5] <= e[13]) return false;
  e[13] = Math.fround(y);
  return true;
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
