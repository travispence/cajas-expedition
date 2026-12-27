import {streambedSurface} from './scenery.js';

// Keep the survey, game release and experimental reconstruction independently selectable.
export async function osohuaycuField(field) {
  const response = await fetch(new URL('../data/field/osohuaycu-pilot.json', import.meta.url));
  if (!response.ok) throw new Error('Osohuaycu pilot data unavailable');
  const pilot = await response.json();
  const {profiles, start, end, split, anchors} = pilot;
  const lines = [...field.drainage.lines], outlets = [...field.drainage.outlets];
  const main = lines[21];
  for (const [i,p] of [main[start], main[end], lines[241][0]].entries()) {
    if (!p || p.some((v,k)=>v!==anchors[i][k])) throw new Error('Osohuaycu pilot anchors do not match the drainage release');
  }
  const [west,north,out] = profiles.map(path=>path.map(([x,z])=>[x,z]));
  lines[21] = [...main.slice(0,start), ...north, ...out.slice(1), ...main.slice(end+1)];
  lines[241] = west.slice(0,split+1);
  lines[242] = west.slice(split);
  outlets[241] = {type:'stream',target:242};
  outlets[242] = {type:'stream',target:21};
  const remove = new Set(pilot.removeCrossings.map(p=>p.join(',')));
  const crossings = field.crossings.filter(p=>!remove.has(p.join(','))).concat(pilot.addCrossings);
  return {...field, profiles, crossings, drainage:{...field.drainage,lines,outlets,crossings},
    rivers:field.rivers.map((r,i)=>({...r,line:lines[i]})),channels:lines.slice(field.rivers.length)};
}

// Corrections are measured against the fitted walking surface. Both banks fade
// back into it. The wet floor is broad enough to survive triangle interpolation.
export function osohuaycuBed(profiles, meta, existingHeight, hillCell) {
  if (!profiles) return null;
  const n=64, step=meta.cell/n, columns=(meta.nx-1)*n+1;
  const halfX=(meta.originX ?? (meta.nx-1)/2)*meta.cell, halfZ=(meta.ny-1)*meta.cell/2;
  const nodes=new Map(), nearest=new Map();
  for (const [branch,path] of profiles.entries()) {
    const station=[0];
    for(let i=1;i<path.length;i++)station.push(station[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]));
    for (let i=1;i<path.length;i++) {
      const [ax,az,ah]=path[i-1], [bx,bz,bh]=path[i];
      const dx=bx-ax,dz=bz-az,len2=dx*dx+dz*dz;
      if (!len2) continue;
      const radius=16;
      const u0=Math.floor((Math.min(ax,bx)-radius+halfX)/step),u1=Math.ceil((Math.max(ax,bx)+radius+halfX)/step);
      const v0=Math.floor((halfZ-Math.max(az,bz)-radius)/step),v1=Math.ceil((halfZ-Math.min(az,bz)+radius)/step);
      for(let v=v0;v<=v1;v++) for(let u=u0;u<=u1;u++) {
        const x=u*step-halfX,z=halfZ-v*step, key=v*columns+u;
        const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/len2));
        const d=Math.hypot(x-ax-t*dx,z-az-t*dz);
        if(d>=radius || d>=(nearest.get(key)??Infinity))continue;
        nearest.set(key,d);
        const fade=Math.max(0,(d-3)/(radius-3)), blend=1-fade*fade*(3-2*fade);
        const bank=Math.max(0,d-2);
        const floor=ah+t*(bh-ah)+Math.min(1.45,bank*.30);
        const along=station[i-1]+t*(station[i]-station[i-1]);
        const tie=Math.min(1,(branch===2 ? station.at(-1)-along : along)/(branch===1 ? 2 : 6));
        nodes.set(key,(existingHeight(u/n,v/n)-floor)*blend*tie*100);
      }
    }
  }
  return streambedSurface(meta,[...nodes],existingHeight,hillCell,null,n);
}
