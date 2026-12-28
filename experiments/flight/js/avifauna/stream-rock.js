// Fallback for stream birds when no natural perch can be claimed. Metres,
// Y up, dry bank at Y=0, local -Z toward the stream. See stream-rock.md.
import * as THREE from '../../vendor/three.module.js';
import { generateRockGeometry } from '../taller-boulders/rock.js';
import { random } from '../taller-boulders/placement.js';

const forms = new Map();
let material;
const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;
const dark = new THREE.Color('#343b3c'), dry = new THREE.Color('#858078');
const olive = new THREE.Color('#52582c'), chalk = new THREE.Color('#c6c7a6');

// A short moss cushion or a nearly flush pale lichen colony. The base is
// inscribed in one sloping face. Roots never project past the host triangle.
function colony(vertices, colors, indices, a, b, c, normal, moss, rng) {
  // Incentre and inradius give a circular patch tangent to the three edges.
  const A=b.distanceTo(c), B=c.distanceTo(a), C=a.distanceTo(b), perimeter=A+B+C;
  const center=a.clone().multiplyScalar(A).addScaledVector(b,B).addScaledVector(c,C).divideScalar(perimeter);
  const u=b.clone().sub(a), v=c.clone().sub(a);
  const radius=new THREE.Vector3().crossVectors(u,v).length()/perimeter;
  u.normalize();
  v.crossVectors(normal,u);
  const height=moss ? radius*(.38+.36*rng()) : .0012;
  const tint=moss ? olive : chalk;
  const tip=moss ? new THREE.Color('#98a34b') : chalk.clone();
  const add = (point,color) => {
    const id=vertices.length/3;
    point.toArray(vertices,vertices.length);
    color.toArray(colors,colors.length);
    return id;
  };
  const cap=add(center.clone().addScaledVector(normal,height),tip.multiplyScalar(.71+.32*rng()));
  const n=moss ? 6 : 7;
  const phase=rng()*Math.PI*2;
  for (let i=0;i<n;i++) {
    const angle=phase+Math.PI*2*(i+.2*rng())/n;
    const r=radius*(moss ? .82+.18*rng() : .48+.5*rng());
    const span=u.clone().multiplyScalar(r*Math.cos(angle)).addScaledVector(v,r*Math.sin(angle));
    const edge=add(center.clone().add(span).addScaledVector(normal,.0004),tint.clone().multiplyScalar(.61+.46*rng()));
    const next=cap+1+((i+1)%n)*(moss ? 2 : 1);
    if (moss) {
      const rim=add(center.clone().addScaledVector(span,.64).addScaledVector(normal,height*(.63+.23*rng())),
        tint.clone().lerp(tip,.43+.35*rng()));
      indices.push(cap,rim,next+1, rim,edge,next, rim,next,next+1);
    } else indices.push(cap,edge,next);
  }
}

function build(index) {
  const seed = 30737+index*719, rng=random(seed);
  const size = .82+.16*rng();
  const rock=generateRockGeometry({shape:'moraine',resolution:8,seed,size,
    rounding:.29+.35*rng(),jointDepth:.51+.33*rng()});
  const vertices=Array.from(rock.positions), colors=[], indices=Array.from(rock.indices);
  const rise=Math.fround(.304+.156*rng()), burial=.155;
  const perch=new THREE.Vector3(.072*(rng()-.5),rise,-.075);
  const wet=new THREE.Color('#252f32');
  const phase=rng()*Math.PI*2;
  // Compress the weathered crown into a shallow ledge wide enough for both
  // feet. Keep a deep skirt beneath the bank instead of cutting off at Y=0.
  for (let k=0; k<vertices.length; k+=3) {
    const x=vertices[k], z=vertices[k+2], h=vertices[k+1]/rock.bounds.max[1];
    const d=Math.hypot(x-perch.x,z-perch.z);
    const flat=(1-smooth(d,.15,.26))*smooth(h,.61,.82);
    const y=vertices[k+1]=rise-(1-h)*(rise+burial)*(1-flat);
    const seam=rock.fields.joint[k/3];
    const mineral=.5+.24*Math.sin(17*x-5*y+phase)*Math.cos(13*z+3*y)+.51*(rng()-.5);
    const stain=smooth(y,-.02,.26)*.7+.3*smooth(z,-.25,.25);
    const patch=Math.sin(15*x+4*y+phase)+Math.cos(13*z+phase-2*y);
    const stone=dark.clone().lerp(dry,clamp(.06+.51*mineral+.44*stain,0,1))
      .lerp(wet,.43*(1-stain)).multiplyScalar(1-.57*seam);
    if (patch > 1) stone.lerp(chalk,.37*(patch-1)*stain);
    if (patch < -.5) stone.lerp(olive,.63*(-.5-patch)*smooth(h,.34,.82));
    stone.toArray(colors,colors.length);
  }
  const vertex = i => new THREE.Vector3().fromArray(vertices,3*rock.indices[i]);
  const sites=[];
  for (let i=0; i<rock.indices.length; i+=3) {
    const a=vertex(i), b=vertex(i+1), c=vertex(i+2);
    const center=a.clone().add(b).add(c).multiplyScalar(1/3);
    if (center.y<.055 || Math.hypot(center.x-perch.x,center.z-perch.z)<.18) continue;
    const normal=THREE.Triangle.getNormal(a,b,c,new THREE.Vector3());
    if (normal.y<.23) continue;
    const score=Math.sin(15*center.x+4*center.y+phase)+Math.cos(13*center.z+phase-2*center.y)+(rng()-.5)*.8;
    sites.push({a,b,c,normal,score});
  }
  sites.sort((a,b)=>a.score-b.score);
  const count=Math.min(24,sites.length);
  for (let i=0;i<count;i++) {
    const moss=i<14;
    const {a,b,c,normal}=sites[moss ? i : sites.length-count+i];
    colony(vertices,colors,indices,a,b,c,normal,moss,rng);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return {geometry,perch};
}

export function createStreamRock(seed = 1) {
  const index=(seed>>>0)%8;
  if (!forms.has(index)) forms.set(index,build(index));
  const {geometry,perch}=forms.get(index);
  material??=new THREE.MeshLambertMaterial({vertexColors:true});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='Stream bank boulder';
  return {mesh,perch:perch.clone()};
}

export function disposeStreamRockAssets() {
  for (const {geometry} of forms.values()) geometry.dispose();
  forms.clear();
  material?.dispose();
  material=undefined;
}
