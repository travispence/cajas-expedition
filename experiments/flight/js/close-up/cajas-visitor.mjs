// Supply a dedicated bird with a unit-scale group in the same frame as the Puya.
export function fitVisitor(bird) {
  if (bird.species !== 'metaltail') throw new Error('This fit requires the Cajas metaltail rig');
  const root = bird.group;
  const head = root.getObjectByName('Head').children[0];
  const vertices = head.geometry.attributes.position;
  let end = 0;
  for (let i = 1; i < vertices.count; i++) if (vertices.getZ(i) < vertices.getZ(end)) end = i;
  const tip = root.position.clone().fromBufferAttribute(vertices, end);
  const billWorld = () => head.localToWorld(tip.clone());
  // Resolve the actual stroke in the close view. The distant flock's
  // translucent wings would take the depth of the mountain behind them.
  const wings=[-1,1].map(side=>{
    const shoulder=root.getObjectByName(side<0?'Left wing':'Right wing');
    shoulder.traverse(m=>{if(m.isMesh)m.material=head.material;});
    return {shoulder,side};
  });
  const hover = { ...bird.pose, hover: 1, fold: 0, bodyPitch: .85, legTuck: .7 };
  function pose(state) {
    // The head joint cancels 55% of body pitch. The bill adds .04 rad.
    const rest=state.rest??0,bodyPitch=hover.bodyPitch-.4*rest;
    const phase=(state.wingTime??state.t)*Math.PI*8.8;
    const open=1-rest;
    bird.apply({ ...hover,wingPhase:phase,bodyPitch,
      tailSpread:.48*open,tailPitch:.12+.08*open*Math.sin(state.t*5),
      hover:open,fold:rest,legTuck:.7*open,headPitch: -state.pitch - .45 * bodyPitch - .04 });
    for(const {shoulder,side} of wings){
      // The chest is nearly upright. Counter its pitch to let each wing
      // sweep past the shoulder, turning its leading edge at the reversal.
      const sweep=.18+1.03*Math.sin(phase);
      shoulder.rotation.set((-bodyPitch+.63*Math.cos(phase))*open,
        -side*(sweep*open+1.36*rest),side*((.36+.23*Math.sin(2*phase))*open-.18*rest));
    }
    root.rotation.y = state.direction;
    const localTip = root.worldToLocal(billWorld());
    root.position.fromArray(state.bill).sub(localTip.applyQuaternion(root.quaternion));
  }
  return { root, pose, billWorld, hover };
}
