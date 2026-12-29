// Notebook portraits use the actual articulated models. A small orthographic
// depth buffer keeps wing tips, eyebrows and feet in order without opening a
// WebGL context for each entry. All coordinates remain in the rig's metres.
import { Color, Matrix3, SRGBColorSpace, Vector3 } from '../../vendor/three.module.js';
import { createBird, neutralPose, SPECIES } from '../birds.js';
import { createCondor } from '../characters.js';
import { createGuan } from '../montane/guan.js';
import { createJay } from '../montane/jay.js';

function posedGroup(id, variant, flying, detail) {
  if (id === 'condor') {
    const condor = createCondor();
    condor.update(0, 0, {phase:flying ? 'glide' : 'perched', reducedMotion:true});
    return condor.group;
  }
  if (id === 'andean-guan') {
    const guan = createGuan(detail, true);
    guan.pose(0, flying ? {tuck:1, spread:1, flap:.38} : {});
    return guan.group;
  }
  const jay = id === 'turquoise-jay' && createJay(detail);
  const bird = jay ? jay.bird : createBird(id, variant, {...SPECIES[id], transient:true});
  if (jay) {
    jay.scan(0, {glance:{yaw:-.10,pitch:.03,weight:1}});
    if (!flying) return bird.group;
    // A perched jay carries modeled folded feathers over the stock wing
    // joints. For the airborne study, expose those original flight panels.
    for (const side of ['Left wing','Right wing']) bird.group.getObjectByName(side).visible = true;
    bird.group.getObjectByName('Folded wings').visible = false;
  }
  const sp = bird.profile;
  const pose = neutralPose();
  pose.bodyPitch = sp.stance ?? .15;
  if (flying) {
    Object.assign(pose,{bodyPitch:.09,fold:0,wingPhase:.70,flapAmp:.31,legTuck:1,tailSpread:.44});
    if (sp.blurWings) Object.assign(pose,{hover:1,bodyPitch:.70,wingPhase:-.29});
  } else if (sp.swimmer) pose.hideLegs = 1;
  bird.apply(pose);
  return bird.group;
}

// Capture a single pose before projecting it. Moving the notebook dial only
// changes the camera, so no geometry or skeleton is rebuilt during a drag.
function snapshot(group) {
  group.updateMatrixWorld(true);
  let count = 0, elements = 0;
  const meshes = [];
  group.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    const n = mesh.geometry.attributes.position.count;
    count += n;
    elements += mesh.geometry.index?.count ?? n;
    meshes.push(mesh);
  });
  // XYZ followed by linear RGB. Colors include the small parts that use
  // solid materials rather than vertex colors, such as the condor's ruff.
  const vertices = new Float32Array(count*6);
  const index = new Uint32Array(elements);
  const point = new Vector3(), normal = new Vector3(), transform = new Matrix3();
  const color = new Color(), texel = new Color();
  let next = 0, start = 0, ventral;
  for (const mesh of meshes) {
    const {material, geometry} = mesh;
    const {position, normal:normals, color:colors, uv, underwing} = geometry.attributes;
    if (underwing) ventral ??= new Float32Array(vertices.length);
    transform.getNormalMatrix(mesh.matrixWorld);
    const texture = material.map?.image;
    for (let i=0; i<position.count; i++) {
      const k = 6*(start+i);
      // getVertexPosition includes the guan's morph targets and the skin
      // weights of the flexible necks of both Llaviucu birds.
      mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld).toArray(vertices,k);
      color.copy(material.color);
      if (colors && material.vertexColors) color.multiply(texel.fromBufferAttribute(colors,i));
      // The jay's black eye mask and collar live in a shared DataTexture.
      if (texture?.data && uv) {
        const x = Math.round(uv.getX(i)*(texture.width-1));
        const y = Math.round(uv.getY(i)*(texture.height-1));
        const j = 4*(x+texture.width*y), data = texture.data;
        color.multiply(texel.setRGB(data[j]/255,data[j+1]/255,data[j+2]/255,SRGBColorSpace));
      }
      if (normals && !material.isMeshBasicMaterial) {
        normal.fromBufferAttribute(normals,i).applyNormalMatrix(transform);
        const key = .34*normal.x + .78*normal.y - .52*normal.z;
        color.multiplyScalar(.76 + .13*normal.y + .53*Math.max(0,key));
        if (underwing) {
          ventral[k]=1;
          texel.fromBufferAttribute(underwing,i).multiplyScalar(.76-.13*normal.y+.53*Math.max(0,-key))
            .toArray(ventral,k+3);
        }
      }
      color.toArray(vertices,k+3);
    }
    const indices = geometry.index;
    const n = indices?.count ?? position.count;
    for (let i=0;i<n;i++) index[next++] = 6*(start+(indices ? indices.getX(i) : i));
    start += position.count;
  }
  return {vertices, index, ventral, screen:new Float32Array(vertices.length)};
}

function project(model, width, height, angle, flying) {
  const {vertices,screen} = model;
  const azimuth = angle + (flying ? .74 : .43);
  const elevation = flying ? .60 : .105;
  const c = Math.cos(azimuth), s = Math.sin(azimuth);
  const u = Math.cos(elevation), v = Math.sin(elevation);
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for (let k=0;k<vertices.length;k+=6) {
    const x=vertices[k], y=vertices[k+1], z=vertices[k+2];
    const horizontal = c*x-s*z;
    const dx = -s*x-c*z, dy = horizontal*v-u*y;
    left=Math.min(left,dx); right=Math.max(right,dx);
    top=Math.min(top,dy); bottom=Math.max(bottom,dy);
    screen[k]=dx; screen[k+1]=dy; screen[k+2]=horizontal*u+y*v;
  }
  const scale = .90*Math.min(width/(right-left),height/(bottom-top));
  const cx = (width-(right+left)*scale)*.5;
  const cy = (height-(bottom+top)*scale)*.5;
  for (let k=0;k<vertices.length;k+=6) {
    screen[k]=cx+screen[k]*scale;
    screen[k+1]=cy+screen[k+1]*scale;
    screen[k+3]=vertices[k+3]; screen[k+4]=vertices[k+4]; screen[k+5]=vertices[k+5];
  }
}

// Table lookup avoids three pow() calls per covered sample.
const srgb = Uint8Array.from({length:4097},(_,i)=>{
  const x=i/4096;
  return Math.round(255*(x<=.0031308 ? x*12.92 : 1.055*Math.pow(x,1/2.4)-.055));
});
const channel = x => srgb[Math.min(4096,Math.max(0,Math.round(x*4096)))];

function raster({screen:p,index,ventral},width,height,depth,pixels) {
  for (let i=0;i<index.length;i+=3) {
    const a=index[i], b=index[i+1], c=index[i+2];
    const x=p[a],y=p[a+1], bx=p[b],by=p[b+1], cx=p[c],cy=p[c+1];
    const abx=bx-x, aby=by-y, acx=cx-x, acy=cy-y;
    const area=abx*acy-aby*acx;
    if (Math.abs(area)<.0001) continue;
    // Positive area is the reverse face in Y-down canvas coordinates.
    const rgb = ventral && ventral[a] && area>0 ? ventral : p;
    const x0=Math.max(0,Math.ceil(Math.min(x,bx,cx)-.5));
    const x1=Math.min(width-1,Math.floor(Math.max(x,bx,cx)-.5));
    const y0=Math.max(0,Math.ceil(Math.min(y,by,cy)-.5));
    const y1=Math.min(height-1,Math.floor(Math.max(y,by,cy)-.5));
    const du=acy/area, dv=-aby/area;
    for (let row=y0;row<=y1;row++) {
      let u=((x0+.5-x)*acy-(row+.5-y)*acx)/area;
      let v=((row+.5-y)*abx-(x0+.5-x)*aby)/area;
      let k=row*width+x0;
      for (let col=x0;col<=x1;col++,k++,u+=du,v+=dv) {
        const w=1-u-v;
        if (u<0 || v<0 || w<0) continue;
        const z=w*p[a+2]+u*p[b+2]+v*p[c+2];
        if (z<=depth[k]) continue;
        depth[k]=z;
        const r=channel(w*rgb[a+3]+u*rgb[b+3]+v*rgb[c+3]);
        const g=channel(w*rgb[a+4]+u*rgb[b+4]+v*rgb[c+4]);
        const blue=channel(w*rgb[a+5]+u*rgb[b+5]+v*rgb[c+5]);
        pixels[k]=0xff000000 | (blue<<16) | (g<<8) | r;
      }
    }
  }
}

function resolve(frame,pixels,scale) {
  const {width,height,data}=frame;
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    let r=0,g=0,b=0,n=0;
    for (let j=0;j<scale;j++) {
      const start=((y*scale+j)*width+x)*scale;
      for (let i=0;i<scale;i++) {
        const sample=pixels[start+i];
        if (!sample) continue;
        r+=sample&255; g+=(sample>>>8)&255; b+=(sample>>>16)&255; n++;
      }
    }
    if (!n) continue;
    const k=(y*width+x)*4;
    data[k]=r/n; data[k+1]=g/n; data[k+2]=b/n;
    data[k+3]=255*n/(scale*scale);
  }
}

// Keep only the last model and a reusable scratch buffer. Never retain a
// canvas, its pixels, an event handler or one scene for each species.
let last, scratch;
export function drawBirdPortrait(canvas,id,{angle=0,variant=0,flying=false}={}) {
  if (!canvas || !canvas.width || !canvas.height || !Number.isFinite(angle)) return false;
  if (!Object.hasOwn(SPECIES,id) && !['condor','andean-guan','turquoise-jay'].includes(id)) return false;
  const context=canvas.getContext('2d');
  if (!context) return false;
  const {width,height}=canvas;
  const detail=width>360?'close':'branch';
  const key=[id,variant,flying,detail].join('/');
  if (last?.key!==key) {
    const group=posedGroup(id,variant,flying,detail);
    last={key,...snapshot(group)};
  }
  const scale=width*height<=165000 ? 2 : 1;
  const size=width*height*scale*scale;
  if (!scratch || scratch.depth.length<size || scratch.depth.length>size*4)
    scratch={depth:new Float32Array(size),pixels:new Uint32Array(size)};
  const {depth,pixels}=scratch;
  depth.fill(-Infinity,0,size);
  pixels.fill(0,0,size);
  project(last,width*scale,height*scale,angle,flying);
  raster(last,width*scale,height*scale,depth,pixels);
  const frame=context.createImageData(width,height);
  resolve(frame,pixels,scale);
  context.putImageData(frame,0,0);
  return true;
}
