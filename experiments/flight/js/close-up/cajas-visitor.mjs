// Trial adapter for createBird('metaltail') at Cajas 5ad1f82. Supply a
// dedicated bird with a unit-scale group in the same frame as the Puya.
export function fitVisitor(bird) {
  if (bird.species !== 'metaltail') throw new Error('This fit requires the Cajas metaltail rig');
  const root = bird.group;
  const head = root.getObjectByName('Head').children[0];
  const vertices = head.geometry.attributes.position;
  let end = 0;
  for (let i = 1; i < vertices.count; i++) if (vertices.getZ(i) < vertices.getZ(end)) end = i;
  const tip = root.position.clone().fromBufferAttribute(vertices, end);
  const billWorld = () => head.localToWorld(tip.clone());
  const hover = { ...bird.pose, hover: 1, fold: 0, bodyPitch: .85, legTuck: .7 };
  function pose(state) {
    // The head joint cancels 55% of body pitch. The bill adds .04 rad.
    bird.apply({ ...hover, wingPhase: state.t * Math.PI * 5.6,
      headPitch: -state.pitch - .45 * hover.bodyPitch - .04 });
    root.rotation.y = state.direction;
    const localTip = root.worldToLocal(billWorld());
    root.position.fromArray(state.bill).sub(localTip.applyQuaternion(root.quaternion));
  }
  return { root, pose, billWorld, hover };
}
