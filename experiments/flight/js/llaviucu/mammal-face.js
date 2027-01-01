// Head-local attachment frame for the procedural-animals eyes. Retain the
// library's cornea, iris, pupil and travelling lids. Pose the socket in local
// coordinates so kilometre-scale site coordinates cannot quantise the iris.
import {Color,Float32BufferAttribute,Group,SphereGeometry,Vector3} from '../../vendor/three.module.js';
import {createEyes} from '../../vendor/procedural-animals/src/core/render/eyes.js';
import {mix,stream} from './mammal-surface.js';
import {sides} from './fauna-shapes.js';

// A broad sky glint when the scene has no environment map.
export function skyReflection(source,custom=false){
  const uniform=custom?'uniform vec3 uFieldGlint;\n':'';
  return uniform+source.replace('#include <opaque_fragment>',`
          #ifndef USE_ENVMAP
            vec3 windowLight = ${custom?'uFieldGlint':'vec3(.17,.31,1.)'};
            vec3 sky = normalize(normalize(vCamObj) + vec3(windowLight.xy,0.));
            float align = dot(normalize(vEyeObj),sky);
            outgoingLight += vec3(.95,.96,1.) * windowLight.z * (1.-lidCover)
              * (.14*smoothstep(.962,1.,align) + .75*smoothstep(.992,1.,align));
          #endif
          #include <opaque_fragment>`);
}

// Keep the bony rim independent of the moving lid. The middle two
// rails follow the aperture and the outer rails tuck under the coat.
function socket(part,eye,id){
  const {spec,c,x,y,z}=eye;
  const r=spec.r*100,d=spec.d/spec.r;
  const half=Math.sqrt(1.15**2-d*d);
  const fox=id==='culpeo',paca=id==='mountain-paca';
  const warm=fox?0x804a32:paca?0x38231b:0x301d18;
  const rail=[
    [.98,.91,-.058,0x21130e],[1.04,1.06,.037,0x211411],
    [1.16,1.26,-.105,warm],[1.33,1.44,-.56,warm],
  ];
  // Only the upper fold clears the mantle. The moving eye shader
  // already supplies the line of the lower eyelid.
  part.sheet(3,11,(t,u,i)=>{
    const [a,b,h,ink]=rail[i],v=2*u-1;
    const dx=half*v,dy=Math.sqrt(1.15**2-dx*dx)-d;
    const dz=Math.sqrt(Math.max(.04,1-dx*dx-dy*dy));
    const q=dx*a,w=dy*b,depth=dz+h-.2*v*v-(fox?.19*t:0);
    const at=i=>c[i]+r*(q*x[i]+w*y[i]+depth*z[i]);
    return [at(0),at(1),at(2),ink];
  });
}

export function eyesOf(skull,id,p,width,orbit){
  const deer=id==='brocket'||id==='llama',fox=id==='culpeo',paca=id==='mountain-paca';
  const [a,b,r]=p.eye;
  const look={
    pupil:deer?'bar':'round',lidArc:true,lidHair:.7,lidFur:1,lidSpec:.1,
    ambient:.85,glaze:.75,irisLight:.75,fill:.42,
    lidFlat:.63,lidClump:.81,lidFill:.47,lidSeam:.00049,
    lidColor:new Color(mix(p.cheek,0x1c1613,fox?.55:.74)).toArray(),
    iris:{inner:[.043,.014,.005],mid:fox?[.37,.149,.044]:[.126,.053,.021],
      hi:fox?[.69,.31,.12]:[.24,.093,.041],outer:[.03,.014,.008]},
  };
  const data=sides.map(side=>{
    const z=new Vector3(fox?1.42:deer?.5:.68,.19,side).normalize();
    const x=new Vector3(z.z,0,-z.x).normalize();
    const y=new Vector3().crossVectors(z,x);
    return {side,c:[a,b,side*(width(a,b)-r*(paca?.67:id==='brocket'?.67:fox?.69:.59))],
      x:x.toArray(),y:y.toArray(),z:z.toArray(),spec:{r:r*.01,d:r*(paca?.61:.69)*.01},look};
  });
  if(orbit)for(const eye of data)socket(orbit,eye,id);
  const {eyes,geometries,uniforms}=createEyes(data);
  for(const g of geometries)g.dispose();
  for(const eye of eyes){
    const {c,ballQ}=eye.userData;
    const g=eye.geometry=new SphereGeometry(r*.01,14,9).rotateX(Math.PI/2);
    // A low-poly dark iris and fleck of sky also read in Canvas.
    const colors=[],n=g.attributes.normal;
    for(let i=0;i<n.count;i++){
      const lit=n.getX(i)>.1&&n.getX(i)<.4&&n.getY(i)>.1&&n.getY(i)<.41;
      const color=lit?0xf2e3c4:n.getZ(i)>.89?0x120e0b:fox?0x6c3518:0x392015;
      new Color(color).toArray(colors,colors.length);
    }
    g.setAttribute('color',new Float32BufferAttribute(colors,3));
    const mat=eye.material,compile=mat.onBeforeCompile,key=mat.customProgramCacheKey;
    mat.vertexColors=true;
    mat.customProgramCacheKey=()=>key()+'-local';
    mat.onBeforeCompile=shader=>{
      compile(shader);
      shader.vertexShader=shader.vertexShader.replace('inverse(modelMatrix) * vec4(cameraPosition, 1.0)',
        'inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)');
      shader.fragmentShader=shader.fragmentShader.replace('(uSocketInv * vec4(vEyeWorld, 1.0)).xyz','vEyeObj')
        .replace('#include <color_fragment>','');
      shader.fragmentShader=skyReflection(shader.fragmentShader);
    };
    eye.matrix.compose(c,ballQ,new Vector3(100,100,100));
    eye.matrixWorldNeedsUpdate=true;
    skull.add(eye);
  }
  return {
    update(t){
      const blink=Math.max(0,Math.cos(1.93*t+.53*Math.sin(.91*t)-3.7));
      uniforms.uBlink.value=blink**160;
      uniforms.uPupil.value=(deer?.26:paca?.64:.45)+.025*Math.sin(1.6*t);
    },
    dispose(){for(const eye of eyes)eye.material.dispose();},
  };
}

// Interpolate the actual sections of the face for roots of vibrissae,
// corners of the mouth and eyes. These sections have no throat rake.
function faceWidth(p,x,y){
  const u=x+p.shoulder[0]+p.head[0],v=y+p.shoulder[1]+p.head[1];
  for(let i=1;i<p.body.length;i++){
    const a=p.body[i-1],b=p.body[i];
    if(u>b[0])continue;
    const f=(u-a[0])/(b[0]-a[0]);
    const at=k=>(1-f)*(a[k]??0)+f*(b[k]??0);
    const h=(2*v-at(1)-at(2))/(at(1)-at(2));
    return at(3)*Math.sqrt(Math.max(0,1-h*h))*(1-at(5)*h);
  }
  return 0;
}

// A canid pinna is an open funnel. The near lip rolls out of the
// low concha, folds inward above its widest section and thins at
// the apex. Shape the *inside* and *back* of that fold independently.
function foxEar(ear,side,size,random){
  // Height, centre, half-width, rear edge, bowl depth.
  const rows=[
    [-.16,0,.21,-.06,.19],[.11,-.015,.31,-.094,.22],
    [.26,0,.346,-.125,.205],[.43,.017,.327,-.15,.167],
    [.62,.049,.268,-.164,.113],[.79,.086,.195,-.179,.069],
    [.923,.126,.121,-.204,.044],[.997,.15,.065,-.219,.021],
    [1.018,.156,.019,-.222,.005],
  ];
  // Across the bowl from cheek to crown, then around the back.
  const rim=0xd2b388,dark=0x302724,down=0xac9d85,copper=0xa76534;
  const contour=[[1,.87,.16,copper],[.94,1,.27,rim],[.8,.85,.21,down],
    [.64,.46,.14,down],[.36,.08,.135,dark],[-.08,0,.12,dark],
    [-.49,.22,.14,dark],[-.78,.66,.19,down],[-.94,.9,.24,rim],
    [-1,.75,.09,copper],[-.82,.38,-.08,copper],[-.47,.07,-.12,copper],
    [.08,0,-.18,0x8e5730],[.67,.25,-.05,copper]];
  const at=(k,j)=>{
    const [height,mid,width,back,bowl]=rows[k];
    const [w,d,r,ink]=contour[j];
    const colour=mix(ink,j===0||j>8?0x80462a:0xd3c5a8,Math.max(0,height-.46)*1.23);
    return [size*(back+d*bowl+r*width),size*height,size*side*(mid+width*w),colour];
  };
  ear.shell(rows.length,contour.length,(k,t,j)=>at(k,side>0?j:(contour.length-j)%contour.length));
  // Long, pale furnishing on the inside of both margins. Root the
  // strands on the actual facets so even a side view shows no gap.
  for(let i=0;i<82;i++){
    if(i%5===0){
      const u=random(),a=at(0,0),b=at(2,0);
      const root=a.slice(0,3).map((v,l)=>v+(b[l]-v)*u);
      const edge=[root[0]-.043*size,root[1]+.026*size,root[2]];
      const tip=[root[0]-size*(.09+.1*random()),root[1]+size*(.08+.113*random()),root[2]+.066*size*side];
      ear.triangle(root,edge,tip,mix(copper,rim,.61*random()));
      continue;
    }
    const s=i%3?1:-1,j=s>0?2:7;
    const k=1+Math.floor(random()*5.28);
    const a=at(k,j),b=at(k+1,j),u=random();
    const root=a.slice(0,3).map((v,l)=>v+(b[l]-v)*u);
    const reach=size*(.065+.175*random())*(1-.073*k);
    const edge=[root[0],root[1]+size*(.006+.009*random()),root[2]];
    const tip=[root[0]+reach*(.12*random()-.14),root[1]+reach*(.74*random()-.11),root[2]-s*side*reach];
    ear.triangle(root,edge,tip,mix(0xac9d88,0xd4caba,random()));
  }
}

// Crossed tapered ribbons stay legible both head-on and in profile.
// Their roots fan out of a small pad behind the nasal leather.
function foxWhiskers(skull,nx,ny,width,side,random){
  for(let i=0;i<6;i++){
    const f=(i+random()*.47)/5.47,x=nx-2.02-.18*i-2.15*random(),y=ny-.55-.89*f-.24*random();
    const z=width(x,y),reach=6.4+1.9*random(),ink=i%2?0x8a7364:0xebdab4;
    for(let plane=0;plane<2;plane++)skull.sheet(4,1,(t,u)=>{
      const r=(2*u-1)*(.041-.037*t);
      return [x-reach*t*(.21+.33*f+.15*t)+(plane?0:r),
        y+reach*t*(.38-.48*f-.275*t)+(plane?r:0),
        side*(z-.09+reach*t*(1-.38*f-.14*t)),
        mix(0x574238,ink,Math.min(1,t*2))];
    });
  }
}

function pinna(part,skull,p,id,side,size,random){
  const fox=id==='culpeo',deer=id==='brocket',paca=id==='mountain-paca';
  const ear=part(skull,fox?-2.1:deer?-.8:paca?-1.4:-2.1,
    fox||deer?4.2:paca?4.73:2.67,side*(fox?5.1:deer?3.7:paca?5.81:4.18));
  if(fox){
    foxEar(ear,side,size,random);
    return {side,mesh:ear.mesh};
  }
  const leather=deer?0x78534a:paca?0x815446:0x60483d;
  const rim=deer?0x86776b:paca?0x9b6d53:0x998977;
  // Revolve from convex back over a rolled lip into the shaded bowl.
  const rows=[[-.15,.13,p.cheek],[-.12,.71,p.cheek],[.02,.96,p.cheek],[.145,1,rim],
    [.149,.87,rim],[.04,.72,leather],[-.055,.32,deer?0x503938:0x341e1b]];
  function at(x,r,ink,t){
    const h=Math.cos(t)*r,w=Math.sin(t)*r;
    const height=.42+h*(deer?.61:.67);
    const width=deer?.38*(1-.21*h-.13*h*h):paca?.65:.68;
    const tip=deer&&h>.61?mix(ink,0x493a36,(h-.61)*1.9):ink;
    return [size*(x-.14*height-.07*h*h),size*height,
      size*(w*width+side*.1*height),tip];
  }
  ear.shell(rows.length,deer?20:18,(k,t)=>at(...rows[k],t));
  // Fine light hairs project into the bowl from the edge of the helix.
  // Share the ear mesh, rotating and flicking with the pinna.
  const hairs=deer?147:paca?34:58;
  for(let j=0;j<hairs;j++){
    const angle=(j+random())*6.283/hairs;
    const outer=Math.abs(Math.sin(angle)),r=.75+.21*random();
    const wisp=.45+.38*Math.sin(angle*11)+.17*Math.sin(angle*23);
    const length=.07+(deer?.41:.27)*random()*(.38+outer*wisp);
    const root=at(.151,r,rim,angle),tip=at(.171,r-length,rim,angle+.07+.23*wisp);
    tip[1]+=length*size*(deer?.34:.12);
    const edge=at(.146,r,rim,angle+(deer?.012+.022*random():.024+.046*random()));
    const ink=mix(leather,deer?0xe1d9ca:0xdeba8b,deer?.05+.4*random():.18+.57*random());
    ear.triangle(root.slice(0,3),tip.slice(0,3),edge.slice(0,3),ink);
  }
  return {side,mesh:ear.mesh};
}

export function face(part,body,id,p,seed){
  const deer=id==='brocket',fox=id==='culpeo',paca=id==='mountain-paca';
  const neck=new Group();
  neck.position.set(...p.shoulder,0);
  body.add(neck);
  const skull=part(neck,...p.head),ears=[],random=stream(seed^0x118c8);
  skull.mesh.name='Skull';
  const width=(x,y)=>faceWidth(p,x,y);
  const [nx,ny,nr]=p.nose;
  const size=p.ear*(.95+.1*random());
  // An optional pair of unbranched velvet spikes, as in the park guide.
  // The seed picks an appearance, not a measured sex or age distribution.
  const spikes=deer&&((seed^(seed>>>4))&4);
  const height=9+random()*2;
  const snout=[[-1,0,.63,.77],[-.3,0,.78,1],[.24,.03,.75,.96],[.52,.055,.64,.8],
    [.61,.06,.48,.67],[.68,.04,.25,.49]];
  const sectors=16;
  skull.loft(snout.map(row=>row.map(x=>x*nr)),
    (k,h)=>mix(0x1c1514,p.snout,.55+h*.5),sectors,0,0,nx,ny);
  const padEnd=skull.vertexCount;
  const eyes=eyesOf(skull.mesh,id,p,width,skull);
  const nostrils=skull.vertexCount;
  const guard=stream(seed^0x3aaae08),slits=[];
  for(const s of sides){
    if(spikes)skull.sweep([[1.3,5.2,2*s,1.39,1.17,0x6a4835],
      [1,7.4,2.12*s,1.12,1.09,0x8e6651],[-.1,7+height*.45,2.32*s,1.02,1,0xb09379],
      [-1.47,6.6+height*.85,2.54*s,.84,.81,0xb6a693],
      [-1.81,7+height*.85,2.57*s,.39,.39,0xc5b197]],9);
    // Slit with a high outer corner, nested in the rounded pad.
    const slit=skull.vertexCount;
    skull.sweep([[nx+.669*nr,ny+.084*nr,s*.21*nr,.042*nr,.03*nr,0x0c0707],
      [nx+.64*nr,ny+.12*nr,s*.43*nr,.139*nr,.091*nr,0x0b0707],
      [nx+.56*nr,ny+.19*nr,s*.6*nr,.138*nr,.095*nr,0x0b0707],
      [nx+.43*nr,ny+.23*nr,s*.79*nr,.047*nr,.052*nr,0x100b0a]],7);
    if(fox){
      slits.push([slit,skull.vertexCount]);
      foxWhiskers(skull,nx,ny,width,s,guard);
    }
    else if(!deer){
      const reach=nr*(paca?4.82:3.65);
      for(let i=0;i<(paca?10:6);i++){
        const u=(i+random()*.5)/(paca?10:6);
        const x=nx-nr*((paca?.74:1.19)+random()*.83),y=ny-nr*(.28+.55*u);
        const z=width(x,y),r=nr*(paca?.021:.028);
        const dx=-reach*(.17+.53*u),dy=reach*(.31-.74*u);
        const root=0x53433b,ink=i%4===1?0x88755d:0xe3d3b7;
        const point=t=>[x+dx*(.67*t+.33*t*t),y+(.34*reach*(1-t)+dy)*t,
          s*(z-.06+reach*t*(1.03-.36*u)),r*(1-.94*t),r*(1-.94*t),mix(root,ink,2*t)];
        skull.sweep([point(0),point(.2),point(.4),point(.6),point(.8),point(1)],3);
      }
    }
    ears.push(pinna(part,skull.mesh,p,id,s,size,guard));
  }
  const phase=random()*5;
  let rest;
  function update(t,attention,dig,sniff,check,cue){
    eyes.update(t+phase);
    if(dig){
      // The coati's nasal pad, slits and whiskers move together. Skip
      // the intervening eye sockets. The hide tapers to the same offset.
      const pos=skull.mesh.geometry.attributes.position;
      rest??=pos.array.slice();
      for(let i=0;i<pos.count;i++){
        if(i>=padEnd&&i<nostrils)continue;
        pos.setY(i,rest[3*i+1]+dig.up);
        pos.setZ(i,rest[3*i+2]+dig.across);
      }
      pos.needsUpdate=true;
    }
    if(fox){
      // The wing and the dark opening spread as a unit. The bridge
      // behind the pad stays fixed against the fur.
      const pos=skull.mesh.geometry.attributes.position;
      rest??=pos.array.slice();
      function flare(i){
        const weight=sniff*Math.min(1,Math.max(0,(rest[3*i]-nx)/nr*2.3));
        pos.setY(i,ny+(rest[3*i+1]-ny)*(1+.078*weight));
        pos.setZ(i,rest[3*i+2]*(1+.12*weight));
      }
      for(let i=0;i<padEnd;i++)flare(i);
      for(const [from,to] of slits)for(let i=from;i<to;i++)flare(i);
      pos.needsUpdate=true;
    }
    for(const {side,mesh} of ears){
      const flick=Math.max(0,Math.cos(t*2.24+side*1.52+phase))**12;
      const listen=fox&&side===(t%24<12?1:-1)?.43*check:0;
      let turn=-side*((fox?.397:.64)+flick*.67+listen+.21*Math.sin(2.65*t+side));
      if(cue?.ear>.001){
        // The nearer ear leads. Keep the far ear searching the clearing.
        const yaw=cue.bearing-skull.mesh.rotation.y;
        const near=Math.max(0,Math.min(1,.55-.83*side*Math.sin(yaw)));
        const aim=Math.atan2(-side*Math.abs(Math.sin(yaw)),Math.cos(yaw));
        const desired=Math.max(-1.89,Math.min(1.89,aim));
        turn+=(desired-turn)*near*cue.ear;
      }
      mesh.rotation.set(side*(deer?.46:fox?.42:.58)+side*flick*.24,turn,
        .08+.25*(1-attention),'ZXY');
    }
  }
  return {neck,skull:skull.mesh,ears,leather:snout.length*sectors,update,dispose:eyes.dispose};
}
