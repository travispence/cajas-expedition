export function classify(o) {
  const label = o => o.name || o.parent?.name || o.material?.name || o.material?.type || '';
  function group(o) {
    const n = label(o),
      p = o.parent?.name || '';
    if (o.geometry?.attributes?.tone && /After the rain/.test(n + ' ' + p)) return 'shore';
    // Keep the original mixed atlas group together even on shore tiles.
    if (o.geometry?.attributes.plantKind) return 'tussock';
    if (o.userData?.vegetationLayer) return o.userData.vegetationLayer;
    if (/^[a-z].*/.test(n) && /Taller del Páramo/.test(p)) return 'taller';
    if (/Windblown grass|Meadow undergrowth/.test(n)) return 'meadow';
    if (/Páramo ground plants|tussocks|rosettes/i.test(n)) return 'tussock';
    if (/Wild páramo flora/.test(n + ' ' + p)) return 'flower';
    if (/Puya|puya-/.test(n)) return 'puya';
    if (/Dripping Polylepis|Drifting leaves/.test(n)) return '';
    if (/woodland|Polylepis/i.test(n)) return 'wood';
    if (/sedges|reed clumps|reed stems|cushion mat|bank grass|aquatic/i.test(n)) return 'shore';
    if (/puffballs|lichen|rust-trunk|ochre-log|amber-fans|gold-cups|silver-fans|contact vegetation|fung|moss/i.test(n))
      return 'understory';
    if (/tussock|shrub|paramo-/.test(n)) return 'taller';
    return '';
  }
  return group(o);
}
