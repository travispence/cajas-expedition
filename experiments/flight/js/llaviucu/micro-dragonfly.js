// A red skimmer for the reed-bed encounter, with the small-animal
// millimetre rig used by Llaviucu. This game form has no species ID.
import {rig,sides} from './fauna-shapes.js';
import * as THREE from '../../vendor/three.module.js';

// The thin film is mostly clear when viewed square on. The folded
// sections of the wing catch different strips of sky at a grazing angle.
// Leave the primary veins and the dark pterostigma in their own material.
function wingFilm(software,light){
  const pane=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,
    opacity:software?1:.063,transparent:!software,depthWrite:true,forceSinglePass:true});
  if(software || !light)return pane;
  pane.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,light);
    shader.vertexShader=`
      uniform vec3 uWingSun;
      uniform float uWingPower,uWingNight,uWingMotion;
      varying float vFilm;
    `+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec3 filmNormal=normalize(normalMatrix*(normal+vec3(0.,0.,.00001)));
      vec3 toEye=-normalize(mvPosition.xyz);
      vec3 halfway=toEye+mat3(viewMatrix)*uWingSun;
      float matchLight=abs(dot(filmNormal,halfway))/max(.001,length(halfway));
      float across=1.-clamp(abs(dot(toEye,filmNormal)),0.,1.);
      float amber=smoothstep(.01,.48,vColor.r-vColor.b);
      float glimmer=smoothstep(.91,.998,matchLight)*clamp(uWingPower,0.,1.)*uWingMotion;
      float glancing=mix(.27,across*across,uWingMotion);
      vFilm=.69+1.31*glancing+.66*amber+1.26*glimmer;
      vColor.rgb=mix(vColor.rgb,vec3(.97,.94,.82),.47*glimmer);
      vColor.rgb*=1.-.84*uWingNight;
    `);
    shader.fragmentShader='varying float vFilm;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      diffuseColor.a*=vFilm;
    `);
  };
  pane.customProgramCacheKey=()=> 'skimmer-clear-wing';
  return pane;
}

export function skimmer(body,software=false,light){
  const hinges=[];
  const model=rig('Red dragonfly',.001),thorax=model.part();
  const black=0x241b19,amber=0xe99144,legs=model.part();
  // S10 to S1. Short dark terminals, a flattened paddle swelling across
  // S7–8, then the slim waist and the wider collar against the thorax.
  const segments=[
    [-77,1.12,1.48],[-74.7,1.76,2.31],[-70.8,2.31,3.23],[-63.8,2.48,3.63],
    [-54.9,2.15,3.11],[-45.7,1.89,2.74],[-36.3,1.93,2.62],[-26.8,2.16,2.86],
    [-18.1,2.72,3.4],[-12.6,3.68,4.28],[-9.4,3.92,4.37]
  ];
  const rows=[];
  for(let j=0;j<10;j++){
    const [x,h,w]=segments[j],[x1,h1,w1]=segments[j+1];
    for(const t of [0,.082,.29,.73,.959]){
      const u=x+(x1-x)*t, size=t===0?.92:t===.959?.99:1;
      const y=.061*(-u-13)+.32*Math.sin(.069*(-u-23));
      rows.push([u,y,(h+(h1-h)*t)*size,(w+(w1-w)*t)*size,t,j]);
    }
  }
  thorax.shell(rows.length,16,(i,a)=>{
    const [x,y,h,w,t,j]=rows[i],up=Math.cos(a),z=Math.sin(a);
    const dark=t===0||j===0&&up<.6;
    const keel=up>.99,flank=up<.05&&up>-.45;
    const shade=dark?0x401e1a:up<-.42?0x74271c:flank?
      (t===.73?0xd45323:0x63261f):keel&&t<.74?
      (j<3?0x51211c:0xbf321b):t===.082&&up>.29?0xff8942:up>.4?0xf74722:0xd4331e;
    return [x+.39*up,y+h*up*(keel?1.12:1),w*z,shade];
  });
  // Flight muscles fill the steeply inclined meso- and metathorax.
  // Each light suture follows the curvature of its shell up to a wing.
  const shields=[
    [-12,3.4,3.7,0x562219],[-10,5.57,5.11,0x9e3920],[-8.8,6.6,6.62,0x532821],
    [-8.35,7.01,7.12,0xef9c46],[-7.9,7.42,7.47,0xeda449],[-6.8,7.76,7.79,0x8b3f20],
    [-5.4,7.87,8.31,0xb73f22],[-4.62,7.91,8.38,0x612920],[-4.38,7.84,8.26,0x692a1a],
    [-3.95,8.11,8.42,0xffb24b],[-3.44,8.18,8.49,0xdb7d30],[-1.38,8.4,8.72,0x92301e],
    [-.1,8.49,8.81,0xd94322],[.71,8.4,8.74,0x8a301f],[1.43,8.1,8.34,0x48261d],
    [1.74,8.03,8.29,0x623220],[2.31,8.21,8.46,0xf5a942],[2.84,8.27,8.42,0xe2732d],
    [4.48,8.09,8.13,0xaa3620],[6.17,7.46,7.53,0xcb3f20],[7.1,6.76,6.48,0x9c3320],
    [7.57,5.8,5.57,0x54251a],[8.3,4.67,4.38,0x61281b]
  ];
  thorax.shell(shields.length,18,(i,a)=>{
    const [x,h,w,p]=shields[i],v=Math.cos(a),u=Math.sin(a);
    const dorsal=v>.76, ridge=v>.98;
    const y=h*v-.36;
    return [x+y*(.41-.018*x)+.45*u*u,y+(ridge?.51:0),w*u*(dorsal?.87:1),
      v<-.65?0x572620:ridge?0x642619:dorsal?(i%7===2?0x4d271b:0xb7441d):p];
  });
  thorax.loft([[7,-1.94,3.6,4.3],[8.44,-1.34,4.66,4.97],[9,-1.12,4.91,5.22],
    [9.71,-1,4.57,5.18],[10.51,-.61,3.96,4.06],[12,.17,3.72,3.56]],
    (j,c)=>c<-.32?0x692919:j===2?0xdd762e:0x532218,12);
  const head=model.part();
  head.loft([[10,.91,4.2,4.4],[12.47,1.19,5.51,7.6],[14.76,.5,6.51,9.38],
    [17.5,.5,6.72,9.56],[20.68,.64,5.44,7.86],[22.5,.73,3.47,5.87],
    [23.34,1.46,1.16,3.08]],(j,c)=>c>.41?0x80361b:c<-.48?0x54281d:amber,14);
  head.loft([[19.88,-2.62,2.71,4.67],[21.23,-2.9,2.91,5.89],
    [22.93,-2.4,2.51,5.08],[23.34,-1.89,1.83,4.55],[23.55,-1.76,1.2,3.23]],
    (j,c)=>c<-.4?0x74351b:c<-.13?0x9a4920:c>.84?0xa85420:0xde8534,12);
  for(const s of sides){
    thorax.sweep([[-76.8,4.08,s*.78,.86,.91,black],[-79,4.47,s*1.28,.8,.54,black],
      [-80.64,4.7,s*1.1,.21,.35,0x5d2e20]],5);
    // Compound eyes meet on the dorsal midline and taper to a dark
    // cheek. A few shared vertices catch a reflection across the facets.
    const facets=[];
    head.shell(14,18,(j,a,n)=>{
      const b=(j/13-.5)*3.05,r=Math.cos(b),v=r*Math.cos(a),u=r*Math.sin(a);
      const x=16.46+6.54*Math.sin(b)-.76*v,y=3.73+6.85*v;
      const z=5.35+(5.85-.51*v)*u*s-.58*v;
      const light=s>0?n:18-n;
      const glow=j===9&&light===2;
      const d=Math.sin(j*27.4+n*6);
      const tint=glow?0xfbd993:v>.69?0xb25931:v>.44?(d>.53?0x8e472d:0x833423):
        v>.06?0x512522:v>-.3?(d>.27?0x3e2525:0x311e1f):v>-.53?0x1f1c1b:0x452620;
      facets.push([x,y,z*s]);
      return [x,y,z*s,tint];
    });
    // Tiny discontinuous reflections sample the real surface triangles.
    // A full mesh per ommatidium would flicker at this scale.
    for(let i=2;i<12;i++)for(let n=1;n<8;n++){
      const index=i*18+(s>0?n:17-n);
      const a=facets[index],b=facets[index+1],c=facets[index+18],d=facets[index+19];
      for(const p of [a,d]){
        const at=(u,v)=>p.map((x,k)=>x+(b[k]-x)*u+(c[k]-x)*v+(k===2?s*.035:0));
        const light=n===2&&i>6&&i<10;
        const tint=light?0xffda8e:n<4?0xcc783c:(i+n)%3?0x8e4b30:0x704434;
        head.triangle(at(.19,.21),at(.39,.2),at(.28,.45),tint);
      }
    }
    head.sweep([[22.15,2.44,s*2.1,.41,.43,black],[23.09,3.89,s*2.61,.31,.33,black],
      [23.32,5.84,s*3.95,.19,.19,black],[23.2,6.63,s*4.73,.07,.06,black]],5);
    head.sweep([[18.38,-3.54,s*4.53,1.61,1.86,0x4a2518],[20.29,-4.43,s*4.16,1.54,1.63,0x73381d],
      [21.78,-4.88,s*2.19,1.26,1.28,0x63301c],[22.13,-4.43,s*.35,.54,.66,0x2b1c19]],6);
    // A jointed basket for the hunt. At rest three distinct sets of
    // tarsi wrap the flanks of the reed at different levels.
    for(let j=0;j<3;j++){
      const i=j-1,base=i*5-.83,x=i*11.86+3.48,z=10.8-.72*j,y=-5.65+i*.92;
      const foot=2.08*i,h=-16.83-i*.44,reach=Math.sqrt(2.57**2-foot**2);
      const knee=[x,y,z*s],ankle=[foot*1.41,-13.83,(reach+1.05)*s];
      legs.sweep([[base,-4.39,s*3.91,1.27,.94,0x76351c],
        [base+.19,-5.67,s*5.72,1.26,1.14,0x994322],
        [base+.53,-6.28,s*6.71,1,.98,black],
        [x-.37,y+.16,(z-.67)*s,.85,.79,0x522518],
        [...knee,.67,.74,black],
        [x-.04,y-.54,z*s,.75,.69,0x36201b],
        [...ankle,.51,.44,black],
        [foot*1.29,-14.9,(reach+.63)*s,.45,.49,0x673721],
        [foot*1.08,-15.95,(reach+.15)*s,.42,.43,black],
        [foot,h,reach*s,.39,.35,0x4b2319],
        [foot*.96,h-.6,reach*s*.97,.22,.23,black],
        [foot*.87,h-.75,reach*s*.83,.07,.08,black]],6,[0,0,1]);
      for(let k=0;k<7;k++){
        const u=.13+k*.111;
        const cx=x*(1-u)+ankle[0]*u,cy=y-.51+u*(ankle[1]-y+.51),cz=s*z*(1-u)+ankle[2]*u;
        legs.triangle([cx-.31,cy+.1,cz+.32*s],[cx+.36,cy-.31,cz+.35*s],
          [cx-.31*i,cy-1.47,cz+1.34*s],black);
      }
    }
  }
  for(const s of sides)for(const fore of [true,false]){
    const x=fore?4:-6;
    thorax.sweep([[x,4,1.8*s,1.23,1.3,black],[x,5.7,5*s,1.14,1.08,0x673020],
      [x+(fore?.47:-.84),6.1,7.24*s,.87,.96,0xbb592c]],6);
  }
  body.add(model.finish().group);
  // A single pivot where the head meets the short neck. The eyes,
  // antennae and jaws turn together, clear of the front wing hinges.
  head.mesh.name='Skimmer head';
  head.mesh.position.set(10.4,.18,0);
  head.mesh.geometry.translate(-10.4,-.18,0);
  // Keep the coxae planted and unfold the distal segments forwards
  // during interception. Wings and basket share the takeoff envelope.
  const feet=legs.mesh.geometry,grasp=feet.attributes.position.clone();
  for(let i=0;i<grasp.count;i++){
    const y=grasp.getY(i),z=grasp.getZ(i);
    const u=THREE.MathUtils.smoothstep(-y,6.15,17.43);
    grasp.setXYZ(i,grasp.getX(i)+10.22*u,y+3.81*u,z*(1+.83*u));
  }
  feet.morphAttributes.position=[grasp];
  legs.mesh.updateMorphTargets();
  feet.computeBoundingSphere();
  const flex=amount=>{legs.mesh.morphTargetInfluences[0]=amount;};

  const membrane=wingFilm(software,light);
  const veinMaterial=software?null:new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.88,depthWrite:false});
  const strut=new THREE.MeshLambertMaterial({color:0x6a3619,side:THREE.DoubleSide});
  // Narrower, longer forewing and a broad hindwing base. Every cross
  // vein, margin and pterostigma samples its own cambered surface.
  for(const side of sides)for(const front of [true,false]){
    const hinge=new THREE.Group();
    hinge.position.set(front?.004:-.006,.0053,.0051*side);
    body.add(hinge);
    const bands=software?[0,.088,.24,.395,.59,.79,1]:[0,.094,.192,.307,.44,.59,.745,.882,1];
    const point=(u,v)=>{
      // Curving costa, distal nodus, narrow forewing petiole and a
      // deep anal field at the base of the much shorter hindwing.
      const arc=Math.sin(u*Math.PI);
      const width=front?12.32*arc**.62*(.48+.96*u):19.35*arc**.51*(1.73-1.38*u);
      const x=(front?11.8:-29)*u+arc*(front?5.82:1.24)+width*((front?.44:.27)-v);
      const y=(front?66:54.73)*u;
      const z=(.9*Math.sin(v*Math.PI)+.34*Math.sin(v*4*Math.PI))*arc-.059*v*width;
      return [x*.001,y*.001,z*side*.001];
    };
    const positions=[],indices=[],colors=[],ribs=[],veinColors=[];
    // Jitter each junction once. The cross-veins on either side meet
    // on the same ridge, with a small kink between adjacent ridges.
    const edgeAt=(i,j)=>i/28+.0092*Math.sin(j*1.7+i*4.3+Math.sin(i*3.41))+((j%2)*.009);
    function subdivision(i,j){
      const v=bands[j-1],w=bands[j],a=edgeAt(i,j-1),b=edgeAt(i,j);
      const m=.46+.16*Math.sin(3.21*i+j*1.647);
      const f=a+(b-a)*m+.009*Math.sin(2.55*i+j*.31);
      const knot=point(f,v+(w-v)*m);
      rib(point(a,v),knot,weak);
      rib(knot,point(b,w),weak);
    }
    const edge=new THREE.Color(0xe29247),tip=new THREE.Color(0xc1ddd9),tint=new THREE.Color();
    const strong=new THREE.Color(0x211e19),weak=new THREE.Color(0x493722);
    // The CPU renderer draws triangles only. Substitute tapered strips
    // with clear gaps so the eyes and abdomen remain visible through them.
    const stride=software?2:1;
    function rib(a,b,ink){
      if(software){
        const dx=b[0]-a[0],dy=b[1]-a[1];
        // Cover at least a pixel along most ridges at 24×.
        const radius=ink===strong?.000208:.000168;
        const scale=radius/Math.max(.000001,Math.hypot(dx,dy)),k=positions.length/3;
        for(const p of [a,b])for(const s of sides){
          const u=s*scale*(p===a?1:.95);
          positions.push(p[0]+dy*u,p[1]-dx*u,p[2]);
          ink.toArray(colors,colors.length);
        }
        indices.push(k,k+1,k+2,k+2,k+1,k+3);
        return;
      }
      ribs.push(...a,...b);
      ink.toArray(veinColors,veinColors.length);ink.toArray(veinColors,veinColors.length);
    }
    for(let i=0;i<=28;i+=stride)for(let j=0;j<bands.length;j++){
      const u=i/28,v=bands[j],k=positions.length/3;
      const p=point(u,v);
      if(!software){
        positions.push(...p);
        const root=front?.088:v>.45?.31:.19;
        tint.copy(edge).lerp(tip,THREE.MathUtils.smoothstep(u,0,root+.21)).toArray(colors,colors.length);
        if(i&&j){
          const a=k-bands.length;
          indices.push(a-1,a,k,a-1,k,k-1);
        }
      }
      if(i)rib(point((i-stride)/28,v),p,j<2||j===3||j===bands.length-1?strong:weak);
      if(j){
        if(i<28&&i>1){
          // Leave the three central cells clear for a short triangle.
          if((j===4||j===5)&&i>4&&i<8)continue;
          if(!software && j>=3 && i<27){
            subdivision(i,j);
            continue;
          }
          const f=software?u:u+(j%2?.013:.007)*Math.sin(3.73*j+1.42*i);
          rib(point(f,bands[j-1]),point(software?u:f+.012*Math.sin(i*.71+j),v),j===1||i===13?strong:weak);
        }
      }
    }
    rib(point(4/28,bands[4]),point(8/28,bands[3]),strong);
    rib(point(4/28,bands[4]),point(8/28,bands[5]),strong);
    rib(point(13/28,0),point(14/28,bands[2]),strong);
    const web=new THREE.BufferGeometry();
    web.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    web.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    web.setIndex(indices);web.computeVertexNormals();
    const mark=new THREE.BufferGeometry();
    mark.setAttribute('position',new THREE.Float32BufferAttribute([
      ...point(.759,0),...point(.862,0),...point(.851,.141),...point(.773,.131)],3));
    mark.setIndex([0,1,2,0,2,3]);mark.computeVertexNormals();
    // Draw the network against the far bank first. The translucent
    // film then leaves the depth of the wing in the field photograph.
    // Otherwise the far pair of wings gets the lake's defocus radius.
    const pane=new THREE.Mesh(web,membrane);
    if(!software)pane.renderOrder=2;
    hinge.add(pane);
    if(!software){
      const net=new THREE.BufferGeometry();
      net.setAttribute('position',new THREE.Float32BufferAttribute(ribs,3));
      net.setAttribute('color',new THREE.Float32BufferAttribute(veinColors,3));
      const veins=new THREE.LineSegments(net,veinMaterial);
      veins.renderOrder=1;
      hinge.add(veins);
    }
    hinge.add(new THREE.Mesh(mark,strut));
    hinges.push({hinge,side,front});
  }
  return {hinges,flex,head:head.mesh};
}

// A non-biting midge, drawn large enough to follow in the reed
// encounter. The thorax is the interception point. Its six legs and
// the foreleg pose share one batch. Each wing has its own pivot.
export function midgeModel(software=false){
  const model=rig('Emerging midge',.001),fly=model.part();
  const dark=0x2b2019,bronze=0x72452a,joint=0xae7538;
  const n=software?4:6;
  fly.sweep([[-10.5,-1.62,0,.18,.19,dark],[-9.9,-1.77,0,.56,.52,bronze],
    [-8.3,-1.82,0,.54,.48,dark],[-8.08,-1.79,0,.56,.49,joint],
    [-6.21,-1.54,0,.62,.54,dark],[-6,-1.48,0,.64,.54,joint],
    [-4,-.94,0,.71,.62,dark],[-3.75,-.85,0,.71,.6,joint],
    [-1.29,-.36,0,.68,.59,bronze],[-.8,-.16,0,.5,.46,dark]],n);
  fly.oval(0,0,0,1.94,1.52,1.23,(j,v)=>v>.21?bronze:dark,.24,n,5);
  fly.oval(2,.04,0,.92,.93,1.09,0x302320,0,n,4);
  const film=fly.mesh.material.clone();
  film.transparent=!software;film.opacity=software?1:.55;
  for(const s of sides){
    const horn=[2.43,.34,.5*s],tip=[4.67,2.65,1.58*s];
    fly.rod(horn,tip,.16,.055,dark,3);
    if(!software){
      fly.oval(2.27,.26,.72*s,.67,.66,.59,0x191613,0,5,4);
      for(let j=1;j<=5;j++){
        const p=j/6,x=2.43+2.24*p,y=.34+2.31*p,z=(.5+1.08*p)*s;
        fly.triangle([x,y,z],[x+.15,y+.18,z+.08*s],[x-.64,y+.7,z+.36*s],bronze);
        fly.triangle([x,y,z],[x+.15,y+.18,z+.08*s],[x+.78,y-.41,z+.36*s],bronze);
      }
    }
    // Long front tarsi reach ahead of the antennae. The other two
    // pairs trail aft at different angles beneath the abdomen.
    for(const [x,kx,ky,kz,tx,ty,tz] of [
      [.87,4.6,-.89,2.1,11.9,-2.12,3.18],
      [.22,-1.92,-2.95,3.6,-6.4,-6.31,4.3],
      [-.74,-5.23,-1.26,3.28,-11.8,-4.17,3.08],
    ]){
      const knee=[kx,ky,s*kz];
      fly.rod([x,-.7,s*.79],knee,.21,.142,dark,3);
      fly.rod(knee,[tx,ty,s*tz],.149,.071,dark,3);
    }
    const wing=model.part(model.group,.33,.97,s*.82);
    wing.mesh.material=film;
    wing.sheet(software?4:9,3,(u,v)=>{
      const arc=Math.sin(Math.PI*u),edge=v<.1;
      const width=.12+3.24*arc**.61*(.47+.96*u);
      return [-4.34*u+(.29-v)*width+.48*arc,.39*arc-.61*u*v,10.72*s*u,
        edge?0x745639:v<.67?0xffffe3:0xb0c4be];
    });
  }
  return model.finish().group;
}

export function beatMidge(insect,t,reduced,held){
  const stroke=held?.11:reduced?.38:.38+.53*Math.sin(33*t);
  // The shafts run along local ±Z, so a positive X rotation lifts
  // the left wing and a negative one lifts the right.
  insect.children[1].rotation.x=stroke;
  insect.children[2].rotation.x=-stroke;
}

// The reed stretches in Y when cut. Keep a unit-height mesh so the
// original bank and regrowth transforms also move its torn crown.
export function reedTip(){
  const reed=rig('Reed perch'),stalk=reed.part();
  const nodes=[[-.5,5,.41],[-.32,4.66,.51],[-.14,4.31,.58],[.04,3.97,.67],[.20,3.66,.73],
    [.31,3.45,.78],[.42,3.17,.79],[.422,3.37,.54],
    [.425,3.27,.91],[.428,3.05,1],[.48,2.63,1],[.496,2.57,.87],
    [.4998,2.56,.74],[.5,2.31,1],[.499,1.86,.43],[.497,.22,.34]];
  const tint=new THREE.Color();
  stalk.shell(nodes.length,18,(j,a,n)=>{
    const [y,r,v]=nodes[j],edge=j===nodes.length-4||j===nodes.length-3;
    const x=(r+.067*Math.sin(n*6.93))*.001;
    const depth=edge?.00053*Math.sin(5*n+1):0;
    tint.set(j>=nodes.length-3?0xf6cc81:0xb1ab59).multiplyScalar(v*(.93+.18*Math.sin(n*4.6)));
    return [x*Math.sin(a),y-depth,x*Math.cos(a),tint];
  });
  const stem=reed.finish().group;
  const g=stalk.mesh.geometry,p=g.attributes.position;
  // Cantilever with the force near the tip. The first two targets bend
  // the centreline. The next two tip each circular section with the stalk.
  // The last shortens the vertical span by the arc length taken up in lean.
  // Keeping the targets on the mesh lets Canvas see the same curved stem.
  const terms=Array.from({length:5},()=>new THREE.BufferAttribute(new Float32Array(p.count*3),3));
  for(let i=0;i<p.count;i++){
    const u=p.getY(i)+.5,offset=u*u*(1.5-.5*u),slope=u*(3-1.5*u);
    terms[0].setX(i,offset);
    terms[1].setZ(i,offset);
    terms[2].setY(i,-slope*p.getX(i));
    terms[3].setY(i,-slope*p.getZ(i));
    terms[4].setY(i,-(u**3)*(1.5-1.125*u+.225*u*u));
  }
  g.morphTargetsRelative=true;
  g.morphAttributes.position=terms;
  stalk.mesh.updateMorphTargets();
  g.computeBoundingSphere();
  return stem;
}

// The stem has a normalised height of one. In its frame, express both
// the amount of lean and the tangent at the cut face used by the feet.
export function bendReed(stem,x,z,tip,axis){
  const h=Math.max(.01,stem.scale.y);
  const w=stem.children[0].morphTargetInfluences;
  w[0]=x;w[1]=z;
  w[2]=x/(h*h);w[3]=z/(h*h);
  const bend=w[4]=(x*x+z*z)/(h*h);
  tip.set(x,-.6*bend*h,z);
  axis.set(1.5*x/h,1-1.125*bend,1.5*z/h).normalize();
}
