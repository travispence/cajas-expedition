// The IIGE unit supplies the material. Slope, 480 m topographic position and
// the source of the placement supply the landform. Probabilities are art choices.
const tuffUnits = new Set(['Formación Tomebamba', 'Formación Soldados', 'Formación Plancharumi',
  'Unidad Chulo', 'Unidad Filo Cajas']);
const lavaUnits = new Set(['Formación Chanlud', 'Formación Río Blanco']);
export const barkForms = ['rust-trunk','ochre-log','amber-fans','gold-cups'];
export const bankFungiForms = ['red-litter','brown-ground','pale-wood'];
export const ledgeForms = ['ash-puffballs','tan-puffballs','silver-fans'];

export function rockForm(base, setting, unit, slope, prominence, exposure, roll) {
  if (setting === 'stream-bar') return roll < .85 ? 'cobble' : base;
  if (setting === 'lake-bank' && slope < 18 && roll < .40) return 'cobble';
  if (setting === 'talus') return roll < .48 ? 'scree' : base;
  if (unit === 'Glaciar') return slope < 29 && roll < .60 ? 'moraine' : base;
  if (unit === 'Diorita' || unit === 'Granodiorita') return roll < .55 ? 'split' : base;
  if (exposure > .38 && (slope > 29 || prominence > 15)) {
    if (tuffUnits.has(unit) && roll < .54) return 'tuff';
    if ((tuffUnits.has(unit) || lavaUnits.has(unit)) && roll < .76) return 'crag';
    if (slope > 33 && roll > .83) return 'scree';
  }
  return base;
}

export function fungusHabitat(woodland, dampness, exposure, bank) {
  const moisture = Math.max(woodland, dampness * .80, bank ? .62 : 0);
  return moisture * (1 - .82 * exposure);
}

// A modeled inside-bar gradient shared by the expedition and the Llaviucu walk.
export function sediment(cross,seed) {
  const wetToDry=Math.min(1,Math.max(0,cross*1.4));
  return {diameter:.045+.23*(1-cross)**1.4*(.35+.9*seed)+.035*seed,
    burial:.10+.32*cross+.09*seed, light:.48+.47*wetToDry**2*(3-2*wetToDry)+.08*seed};
}
