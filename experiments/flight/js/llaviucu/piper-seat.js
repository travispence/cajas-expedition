// Millimetres. The frog spans the blade diagonally. The branch and both
// renderers keep the original world-space perch and animal heading.
// Herbarium dimensions and the modelled weight-bearing pose are separate.
export const bearing=Math.atan2(109,114);
export const skew=1;
export const bankAngle=bearing+skew;
export const basal=68;
export const length=130;
export const fold=(along,across)=>-1-.000885*along*along+.177*Math.abs(across);
export const reach=t=>{
  const base=Math.max(0,Math.sin(t*Math.PI));
  const apex=Math.max(0,Math.min(1,(t-.756)/.244));
  return 24.82*base**.54*(1.04-.08*t)*(1-.71*apex*apex*(3-2*apex));
};
