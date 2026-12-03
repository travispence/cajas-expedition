// Generated from Taller llaviucu-boulders/growth.mjs by tools/sync-llaviucu-boulders.mjs.
import {growRockSurface} from './rock.js';
import {random,worldXZ} from './placement.js';

const clamp = x => Math.max(0, Math.min(1,x));
export const treatments = {
  field: {crust:.29, moss:.52}, crust: {crust:.78, moss:.24},
  seam: {crust:.20, moss:.77}, bare: {crust:0, moss:0},
};

// Pair with mineralGrain. The underlying vertex paint also serves low-detail
// and software renderers. These millimetre-scale features fade at distance.
export function crustFinish(material) {
  const compile=material.onBeforeCompile;
  material.defaultAttributeValues={...material.defaultAttributeValues,lichenCover:[0]};
  material.onBeforeCompile=function(shader,renderer) {
    compile.call(this,shader,renderer);
    shader.vertexShader='attribute float lichenCover; varying float vCrust; varying vec3 vRockNormal;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n vCrust=lichenCover; vRockNormal=normal;');
    shader.fragmentShader=`
      varying float vCrust;
      varying vec3 vRockNormal;
      // Irregular areoles have short, interrupted boundaries of different sizes.
      float plateEdge(vec2 point) {
        vec2 tile=floor(point), f=fract(point);
        float first=8.,second=8.;
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) {
          vec2 cell=vec2(float(x),float(y));
          vec3 h=fract(vec3((tile+cell).xy,(tile+cell).x)*vec3(.1031,.1030,.0973));
          h+=dot(h,h.yzx+33.33);
          vec2 offset=fract((h.xx+h.yz)*h.zy);
          vec2 d=cell+.10+.80*offset-f;
          float dist=dot(d,d);
          second=min(second,max(first,dist));first=min(first,dist);
        }
        return sqrt(second)-sqrt(first);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 rp=vMineralPoint;
      float footprint=max(length(dFdx(rp)),length(dFdy(rp)));
      float visibility=1.-smoothstep(.001,.009,footprint);
      if(vCrust>.025 && visibility>.001) {
        float broad=grit(rp*18.+4.);
        float chips=grit(rp*89.+7.);
        float cover=vCrust+.83*broad+.26*chips;
        float island=smoothstep(.39,.51,cover);
        float rim=island*(1.-smoothstep(.49,.66,cover));
        vec3 ns=abs(vRockNormal);
        vec3 q=rp*168.+vec3(broad,grit(rp*34.+3.),grit(rp*37.+8.))*2.1;
        vec2 plane=ns.x>ns.y && ns.x>ns.z ? q.yz : ns.y>ns.z ? q.xz : q.xy;
        float edge=plateEdge(plane);
        float fissure=(1.-smoothstep(.01,.15,edge))*smoothstep(-.31,.20,chips+broad)*.42;
        vec3 cortex=mix(vec3(.36,.37,.32),vec3(.64,.65,.57),.50+broad);
        cortex*=1.-fissure;
        diffuseColor.rgb=mix(diffuseColor.rgb,cortex,island*.73*visibility);
        diffuseColor.rgb+=vec3(.055,.052,.035)*rim*visibility;
      }`);
  };
  return material;
}

// Terrace-scale shelter and the seated ground line modulate the studio's
// object-space patterns. Neither operation changes the host triangles.
export function hostLayers(geometry,treatment) {
  const {crust,moss} = treatments[treatment];
  const skin = growRockSurface(geometry,{surfaceStyle:'silver-mosaic',
    lichenSize:.65,lichenCover:crust,mossCover:0,exposure:.65});
  const mats = growRockSurface(geometry,{surfaceStyle:'mossy-crevice',
    dampness:.71,lichenCover:0,mossCover:moss,mossSize:.55});
  return {skin,mats};
}

export function paintHost(geometry, host, neighbors, terrain, treatment, layers=hostLayers(geometry,treatment)) {
  const {moss,crust:crustCover}=treatments[treatment], {skin,mats}=layers;
  const {positions:p,normals:n,fields}=geometry, count=p.length/3;
  const color=skin.bare.slice(), above=new Float32Array(count);
  const damp=new Float32Array(count), mossMask=new Float32Array(count);
  const lichenMask=new Float32Array(count), pocketMask=new Float32Array(count);
  const branchMask=new Float32Array(count);
  const nearby=neighbors.filter(r=>r.id!==host.id && Math.hypot(r.x-host.x,r.z-host.z)<host.size+r.size);
  const phase=(host.seed%113)*.31;
  for (let v=0;v<count;v++) {
    const k=v*3, [x,z]=worldXZ(host,p[k],p[k+2]);
    above[v]=host.y+p[k+1]-terrain(x,z);
    if (above[v]<=0) continue;
    const foot=clamp(1-above[v]/(host.size*.33));
    let lee=0;
    for (const other of nearby) {
      lee=Math.max(lee,clamp(1-Math.hypot(x-other.x,z-other.z)/(other.size*.84)));
    }
    const fracture=fields.fracture?.[v]??0;
    const joint=clamp(Math.max(fracture,fields.joint[v])+.38*Math.max(0,-fields.curvature[v]));
    const shelf=clamp((n[k+1]+.05)*1.3);
    const u=p[k]/host.size,h=p[k+1]/host.size,w=p[k+2]/host.size;
    // Broken patches persist in rock coordinates as the host is turned or seated.
    const patch=clamp(.50+.23*Math.sin(21*u+9*h+phase)*Math.cos(14*w-8*h)
      +.18*Math.cos(33*w-19*h-phase)+.12*Math.sin(52*u+37*w+phase));
    const wet=clamp(.04+.68*joint+.28*foot+.26*lee+.11*(1-shelf)+.08*(patch-.5));
    damp[v]=wet;
    const exposed=clamp((.82-wet)*1.7);
    const crustStrength=exposed*clamp((patch-.12)*1.65);
    const colony=.48+.27*Math.sin(12*u+phase+2*Math.sin(8*w))+
      .21*Math.cos(14*w-9*h)+.13*(patch-.5);
    const rim=clamp((colony-.43)*5.5);
    const crust=exposed*clamp(crustStrength*skin.fields.lichen[v]+crustCover*rim*1.35);
    lichenMask[v]=crust;
    // A hollow can stay dark and empty. Olive tips collect at its lip and
    // on small shelves, including shelves high on an otherwise pale crown.
    const toe=foot*clamp((patch-.35)*2.7);
    const green=clamp((wet-.17)*1.6)*(.38+.62*shelf)*clamp((patch-.12)*1.8);
    const crown=clamp((p[k+1]/geometry.bounds.max[1]-.63)*4)*clamp((n[k+1]-.12)*1.7);
    const cap=crown*clamp((.68-colony)*4.5)*clamp(.55+.65*patch);
    const mat=mossMask[v]=clamp(moss*(1.65*mats.fields.moss[v]*green+.52*toe*(1-exposed)+1.78*cap));
    lichenMask[v]*=1-mat;
    branchMask[v]=clamp((colony-.52)*5)*shelf*exposed*(1-mat)*clamp(crustCover*3.4);
    const pocket=pocketMask[v]=mat*(1-.85*crown)*shelf*clamp((wet-.27)*2.25);
    const wetShade=1-.22*wet-.30*fracture;
    for(let c=0;c<3;c++) {
      const rock=skin.bare[k+c], painted=rock+(skin.surface[k+c]-rock)*crustStrength;
      // A warm grey rim, mineral windows, dark organic substrate and olive tufts.
      const chalk=clamp((crust-.26)*1.65)*rim;
      const face=painted*wetShade*(1-.63*chalk)+[.48,.49,.43][c]*.63*chalk;
      const pigment=[.115,.145,.040][c]*(.64+patch*.81+shelf*.15+cap*.38);
      color[k+c]=Math.max(0,(face*(1-mat)+mat*pigment)*(1-.13*pocket));
    }
  }
  return {color,above,damp,lichenMask,branchMask,mossMask,pocketMask};
}

// Hosts with no sufficiently mossy, exposed, upward-facing pocket stay empty.
export function pocketRoots(geometry, growth) {
  const {positions:p,indices} = geometry;
  const candidates=[];
  for (let t=0;t<indices.length;t+=3) {
    const a=indices[t],b=indices[t+1],c=indices[t+2];
    if (Math.min(growth.above[a],growth.above[b],growth.above[c])<.045) continue;
    const mask=(growth.mossMask[a]+growth.mossMask[b]+growth.mossMask[c])/3;
    const organic=(growth.pocketMask[a]+growth.pocketMask[b]+growth.pocketMask[c])/3;
    if (mask<.35 || organic<.21) continue;
    const ab=[0,1,2].map(k=>p[3*b+k]-p[3*a+k]);
    const ac=[0,1,2].map(k=>p[3*c+k]-p[3*a+k]);
    const normal=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
    const length=Math.hypot(...normal);
    if (!length || normal[1]/length<.50) continue;
    candidates.push({triangle:t/3, point:[0,1,2].map(k=>(p[a*3+k]+p[b*3+k]+p[c*3+k])/3),
      normal:normal.map(v=>v/length),score:.45*mask+.55*organic});
  }
  candidates.sort((a,b)=>b.score-a.score);
  // A near-vertical inspection should have a clear view of every root.
  // Test only shortlisted roots, caching answers on the local candidates.
  function openAbove(hit) {
    if (hit.clear !== undefined) return hit.clear;
    const [x,y,z]=hit.point;
    for(let k=0;k<indices.length;k+=3) {
      const a=indices[k]*3,b=indices[k+1]*3,c=indices[k+2]*3;
      if (Math.max(p[a+1],p[b+1],p[c+1])<y+.005) continue;
      const ux=p[b]-p[a],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vz=p[c+2]-p[a+2];
      const det=ux*vz-uz*vx;
      if(Math.abs(det)<1e-12) continue;
      const u=((x-p[a])*vz-(z-p[a+2])*vx)/det;
      const v=(ux*(z-p[a+2])-uz*(x-p[a]))/det;
      if(u<0 || v<0 || u+v>1) continue;
      if(p[a+1]+u*(p[b+1]-p[a+1])+v*(p[c+1]-p[a+1])>y+.005) {
        hit.clear=false;return false;
      }
    }
    hit.clear=true;return true;
  }
  let best=[];
  for (const anchor of candidates.filter((_,i)=>i%13===0).slice(0,64)) {
    if(!openAbove(anchor)) continue;
    const chosen=[anchor];
    for (const hit of candidates) {
      const distance=r=>Math.hypot(...hit.point.map((v,i)=>v-r.point[i]));
      if (distance(anchor)>.28 || chosen.some(r=>distance(r)<.082) || !openAbove(hit)) continue;
      chosen.push(hit);
      if(chosen.length===4) break;
    }
    if(chosen.length>best.length) best=chosen;
    if(best.length===4) break;
  }
  return best;
}

// Illustrative fruiting on organic cover. Use the same occupancy, grouping and
// body size in the studio and the park. Eligible pockets can stay unoccupied.
export function fruitingColony(geometry,growth,pose,treatment,roots) {
  const rng=random(pose.seed);
  const occupancy={seam:.62,field:.40,crust:.14,bare:0}[treatment];
  if (pose.size<.65 || rng()>=occupancy) return [];
  const candidates=roots ?? pocketRoots(geometry,growth);
  if (!candidates.length) return [];
  const forms=['tan-puffballs','ash-puffballs'];
  const preset=forms[Math.floor(rng()*forms.length)];
  const count=Math.min(candidates.length,1+Math.floor(rng()*3));
  return candidates.slice(0,count).map((hit,i)=>({...hit,
    recipe:{preset,support:'rock',count:1,lod:'game',seed:(pose.seed+i)>>>0,scale:.55+.43*rng()}}));
}

// Tufts occupy islands on exposed, upward-facing triangles. Use true area
// so a finer host mesh does not sprout more lichen per square metre.
export function branchingSites(geometry,growth,seed) {
  const {positions:p,indices}=geometry, rng=random(seed^0x6dac139), sites=[];
  for(let t=0;t<indices.length;t+=3) {
    const a=indices[t],b=indices[t+1],c=indices[t+2];
    const cover=(growth.branchMask[a]+growth.branchMask[b]+growth.branchMask[c])/3;
    if(cover<.22 || Math.min(growth.above[a],growth.above[b],growth.above[c])<.025) continue;
    const edge=(v,k)=>p[v*3+k]-p[a*3+k];
    const ux=edge(b,0),uy=edge(b,1),uz=edge(b,2),vx=edge(c,0),vy=edge(c,1),vz=edge(c,2);
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx, twiceArea=Math.hypot(nx,ny,nz);
    if(ny<.26*twiceArea || rng()>twiceArea*48*cover) continue;
    const u=Math.sqrt(rng()),v=rng();
    const point=[0,1,2].map(k=>p[a*3+k]+u*((1-v)*edge(b,k)+v*edge(c,k)));
    sites.push({point,normal:[nx/twiceArea,ny/twiceArea,nz/twiceArea],angle:rng()*2*Math.PI,
      height:.016+.042*cover*rng(),width:.024+.042*rng()});
  }
  return sites;
}

// Area-weighted cushions on the three inspectable hosts. Small, offset lobes
// give the moss depth when seen beside a centimetre-scale fruiting body.
export function cushionSites(geometry,growth,random) {
  const {positions:p,indices,normals:n}=geometry,sites=[];
  for(let t=0;t<indices.length;t+=3) {
    const a=indices[t],b=indices[t+1],c=indices[t+2];
    const moss=(growth.mossMask[a]+growth.mossMask[b]+growth.mossMask[c])/3;
    if(moss<.34 || Math.min(growth.above[a],growth.above[b],growth.above[c])<.012) continue;
    const ab=[0,1,2].map(k=>p[b*3+k]-p[a*3+k]),ac=[0,1,2].map(k=>p[c*3+k]-p[a*3+k]);
    const area=.5*Math.hypot(ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]);
    if(random()>area*850*moss*moss) continue;
    const point=[0,1,2].map(k=>(p[a*3+k]+p[b*3+k]+p[c*3+k])/3);
    const normal=[0,1,2].map(k=>(n[a*3+k]+n[b*3+k]+n[c*3+k])/3);
    const wet=(growth.damp[a]+growth.damp[b]+growth.damp[c])/3;
    const radius=(.008+random()*.014)*(.7+.6*moss);
    const tone=clamp(.18+.40*(1-wet)+random()*.42);
    sites.push({point,normal,radius,tone,angle:random()*Math.PI,
      thickness:.14+.27*moss,spread:1.12+.72*(1-moss)});
  }
  return sites;
}

// Sample actual triangle/grade crossings. Roots sit just outside the stone,
// in separated colonies around its perimeter; the same rule serves stream banks.
export function grassAtContact(geometry, host, growth, usable=()=>true) {
  const {indices,positions:p,normals}=geometry;
  const seeds=[],phase=host.seed%41;
  const c=Math.cos(host.yaw), s=Math.sin(host.yaw);
  for(let t=0;t<indices.length;t+=3) {
    const corners=[indices[t],indices[t+1],indices[t+2]],cuts=[];
    for(let i=0;i<3;i++) {
      const a=corners[i],b=corners[(i+1)%3],ha=growth.above[a],hb=growth.above[b];
      if((ha>0)===(hb>0)) continue;
      const f=ha/(ha-hb);
      cuts.push([0,2].map(k=>p[3*a+k]+(p[3*b+k]-p[3*a+k])*f));
    }
    if(cuts.length!==2) continue;
    const [lx,lz]=cuts[0].map((v,i)=>(v+cuts[1][i])*.5);
    const len=Math.hypot(cuts[0][0]-cuts[1][0],cuts[0][1]-cuts[1][1]);
    if(len<.005) continue;
    const nx=corners.reduce((n,i)=>n+normals[3*i],0),nz=corners.reduce((n,i)=>n+normals[3*i+2],0);
    const norm=Math.hypot(nx,nz);
    if(norm<.15)continue;
    const dx=(nx*c+nz*s)/norm,dz=(-nx*s+nz*c)/norm;
    const [x,z]=worldXZ(host,lx,lz);
    const a=Math.atan2(lz,lx);
    const patch=.53+.30*Math.sin(3*a+phase)+.22*Math.cos(5*a-phase);
    if(patch<.38 || !usable(x,z))continue;
    seeds.push({x,z,dx,dz,len,patch});
  }
  return seeds;
}
