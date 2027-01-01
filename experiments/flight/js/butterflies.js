import * as T from '../vendor/three.module.js';
import {rig,sides} from './llaviucu/fauna-shapes.js';
import {makeVisitorGlove} from './visitor-glove.js';

// The colours are a landscape game, not species identifications.
export const patterns = [
  {id:'amber', name:'Amber', place:'open grass', colour:'#ffb435', edge:'#dc5e11', light:'#fff3a1'},
  {id:'blue', name:'Lagoon blue', place:'a lakeshore or stream', colour:'#40e3ff', edge:'#1964df', light:'#d3fff9'},
  {id:'red', name:'Vermilion', place:'a boulder bank', colour:'#ff583b', edge:'#b31942', light:'#ffd688'},
  {id:'pearl', name:'Pearl', place:'high ground above 4,100 m', colour:'#fffde6', edge:'#85bdab', light:'#fee476'},
];
const ink='#1a1d31', ivory='#fff8dc';
// A small, shared tile of overlapping scales. Mipmaps keep it quiet
// in the distant swarm. Every primary marking remains in vertex colour.
function scales(){
  const size=128,rgba=new Uint8Array(size*size*4);
  let state=1734;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    const row=Math.floor(y/4);
    const rib=(x+(row%2)*1.5)%4;
    const edge=(y%4===3&&rib>1)||(y%4===2&&rib<1);
    const tone=158+73*(state/4294967296)+(edge?0:24);
    const i=4*(y*size+x);
    rgba[i]=rgba[i+1]=rgba[i+2]=tone;
    rgba[i+3]=255;
  }
  const map=new T.DataTexture(rgba,size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}
const material=new T.MeshBasicMaterial({map:scales(),vertexColors:true,side:T.DoubleSide,toneMapped:false});

// Moving a wing through the sky changes the angle of the scales to the
// sun and to the eye. Use a broad lobe over the curved surface, keeping
// the dark borders, veins and pale eyespots in the original pigment.
const wingMaterials=new WeakMap();
function wingMaterial(light){
  if(!light)return material;
  if(wingMaterials.has(light))return wingMaterials.get(light);
  const lit=material.clone();
  lit.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,light);
    shader.vertexShader=`
      uniform vec3 uWingSun;
      uniform float uWingPower,uWingNight,uWingMotion;
    `+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      // Differentiate the arc that both fans follow. Add a little of the
      // current flex, without creating a hard crease at a colour seam.
      float camber=.1672*cos(38.*position.x);
      camber+=(transformed.y-position.y)*1.27/max(.025,position.x);
      vec3 normalWing=normalize(mat3(modelMatrix)*vec3(-camber,1.,1.42*position.z));
      vec3 eye=normalize(cameraPosition-(modelMatrix*vec4(transformed,1.)).xyz);
      vec3 halfRay=eye+uWingSun;
      float alignment=abs(dot(halfRay,normalWing))/max(.001,length(halfRay));
      float facing=abs(dot(normalWing,eye));
      float power=clamp(uWingPower,0.,1.);
      float blue=smoothstep(.07,.48,vColor.b-vColor.r);
      float glint=smoothstep(.26,.99,alignment);
      float light=.41*facing+.59*glint;
      float strength=uWingMotion*(.42+.58*power);
      float angle=mix(.64,light,strength);
      vec3 sheen=vec3(.76+.41*angle,.27+.89*angle,.61+.57*angle);
      float sun=1.+strength*.24*(abs(dot(normalWing,uWingSun))-.56);
      float sky=(.72+.24*power)*(1.-.89*uWingNight);
      vColor.rgb*=sky*sun*mix(vec3(1.),sheen,blue);
    `);
  };
  wingMaterials.set(light,lit);
  return lit;
}

// The full and distant cells use the same veins and outer lobes.
// Each sheet carries its own pigment so a folded wing keeps its markings
// when seen from below. The forewing overlaps the base of the hindwing.
function wingGeometry(pattern,detail){
  const positions=[],colors=[],indices=[],uv=[];
  const edge=new T.Color(pattern.edge),base=new T.Color(pattern.colour);
  const pale=new T.Color(pattern.light),dark=new T.Color(ink),cream=new T.Color(ivory);
  const tint=new T.Color();
  const tail=pattern.id==='red'||pattern.id==='blue';
  function fan(root,outline,fore){
    for(let i=1;i<outline.length;i++){
      const a=outline[i-1],b=outline[i];
      const step=fore&&i>2&&i<7;
      const margin=step?.67:.81;
      const eye=detail&&!fore&&(i===5||i===6);
      const radial=eye?[0,.19,.42,.54,.562,.583,.598,.611,.628,.65,.676,.694,.715,.733,.754,.777,.81,.835,.91,.966,1]:
        detail?[0,.23,.42,margin-.018,margin+.022,step?.74:.865,.91,.966,1]:[0,.27,margin,1];
      const across=eye?[0,.075,.205,.32,.5,.68,.795,.925,1]:detail?[0,.067,.33,.50,.67,.933,1]:[0,1];
      const stride=across.length;
      for(let j=0;j<radial.length;j++){
        const t=radial[j];
        for(let k=0;k<stride;k++){
          const v=across[k],arc=Math.sin(v*Math.PI);
          const scale=t+(fore?.012:.028)*t**5*arc;
          const x=root[0]+((1-v)*a[0]+v*b[0]-root[0])*scale;
          const z=root[1]+((1-v)*a[1]+v*b[1]-root[1])*scale;
          const y=Math.sin(x*.038)*4.4+(fore?.69:-.69)+.94*arc*scale-.00071*z*z;
          const id=positions.length/3;
          positions.push(.001*x,.001*y,.001*z);
          uv.push((z+.3*x)/39,x/48);
          if(t<.14||t>margin)tint.copy(dark);
          else if(t<.46)tint.copy(edge).lerp(base,(t-.14)*2.25);
          else tint.copy(base).lerp(pale,.107*arc);
          if(detail&&(!k||k===stride-1))tint.lerp(dark,t>.55?.85:.995);
          if(detail&&i>1&&i<outline.length-1){
            if(t===.91&&v===.5)tint.copy(cream);
            if(step&&t===.91)tint.lerp(dark,.41);
            if(step&&t===.74&&v===.5)tint.copy(pale);
            if(eye){
              // Feather both edges of the ring across its two cells.
              // The pale crescent surrounds an off-centre ocellus.
              const d=(i+v-6)*1.24,u=(t-.65)*9.5;
              const r=Math.hypot(u,d),inner=Math.hypot(u-.074,d+.035);
              if(r<1.11){
                const fill=tint.clone();
                tint.copy(dark).lerp(pale,T.MathUtils.smoothstep(inner,.24,.4)*
                  (1-T.MathUtils.smoothstep(r,.55,.72)));
                if(inner<.23&&u>.09)tint.lerp(cream,.59);
                tint.lerp(fill,T.MathUtils.smoothstep(r,.86,1.11));
              }
            }
          }
          tint.toArray(colors,colors.length);
          if(j&&k){
            if(j>1)indices.push(id-stride-1,id-stride,id);
            indices.push(id-stride-1,id,id-1);
          }
        }
      }
    }
  }
  fan([1,4],[[18,1],[43,-5],[64,-8],[65,10],[60,23],[53,31],[46,35],
    [37,40],[29,41],[21,tail?55:41],[16,39],[9,33],[2,18]],false);
  fan([1,-11],[[5,-19],[27,-39],[51,-54],[69,-58],[78,-54],[82,-44],
    [80,-28],[74,-15],[65,-5],[43,2],[20,6],[2,6]],true);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  if(detail){
    // The leading margin changes direction before the free edge. Use
    // the same field across both fans so their overlap stays closed.
    const flex=new Float32Array(positions.length),cup=flex.slice();
    for(let i=0;i<positions.length;i+=3){
      const x=positions[i],z=positions[i+2];
      const span=T.MathUtils.smoothstep(x,.009,.081);
      flex[i+1]=span*span*(.0094+.14*z);
      // The costal margins converge first. Leave space between the
      // trailing lobes at the top of a full propulsive upstroke.
      const edge=T.MathUtils.smoothstep(-z,.018,.047);
      cup[i+1]=Math.min(.13*x-positions[i+1],span*(.019*edge-.006));
    }
    geo.morphTargetsRelative=true;
    geo.morphAttributes.position=[flex,cup].map(a=>new T.BufferAttribute(a,3));
    geo.computeBoundingSphere();
  }
  return geo;
}

// A relaxed foot, a trailing foot in flight and a loaded foot have the
// same sections. The lower leg ends in a long first tarsomere, four
// shorter sections and a narrow claw. Units here are millimetres.
const irisPads=[
  [4.34,-8.88,-5.27],[9.94,-11.04,-9.46],[25.74,-14.33,-7.03],
  [4.33,-8.97,5.27],[9.75,-10.29,9.46],[25.71,-14.52,7.03],
];
function butterflyLeg(i,s,pad,tuck=false){
  const x=8+5.53*i;
  const ankle=pad??[8+16.34*i-(tuck?7.2:0),-13.88-i*.91+(tuck?6.7:0),s*(tuck?5.5:8.2)];
  const toe=new T.Vector3(...ankle);
  const knee=new T.Vector3(x+i*4.5+(pad?1.42:-.07)-(tuck?2.9:0),-2.4+.59*i,s*(tuck?7.5:10.42));
  if(pad){
    knee.x+=.15*(toe.x-irisPads[i+1][0]);
    knee.y+=.17*(toe.y-irisPads[i+1][1]);
    knee.z+=.26*(toe.z-s*Math.abs(irisPads[i+1][2]));
  }
  const coxa=new T.Vector3(x,-2.1,s*3.24);
  const shin=knee.clone().lerp(toe,.63);
  shin.x+=tuck?-.26:.79*i;
  shin.z+=s*(tuck?.53:1.37);
  if(i===-1&&pad)shin.y+=.73;
  const claw=toe.clone().add(new T.Vector3(tuck?.5:-.35,tuck?.11:.94,.66*s));
  const rows=[];
  const umber=0x563725,ink=0x291f24,buff=0xc38750;
  function ring(p,r,color){rows.push([p.x,p.y,p.z,r,r*.91,color]);}
  function along(a,b,t,r,col){ring(a.clone().lerp(b,t),r,col);}
  ring(coxa,.586,ink);
  along(coxa,knee,.21,.49,umber);
  along(coxa,knee,.32,.38,ink);
  along(coxa,knee,.49,.42,0x82563a);
  along(coxa,knee,.89,.33,umber);
  along(coxa,knee,.965,.37,ink);
  ring(knee,.343,0xb36c36);
  along(knee,shin,.069,.295,ink);
  const arch=knee.clone().lerp(shin,.49);
  arch.y+=.35;arch.z+=.19*s;
  ring(arch,.242,umber);
  along(knee,shin,.91,.233,ink);
  ring(shin,.256,buff);
  along(shin,claw,.11,.168,ink);
  along(shin,claw,.44,.19,umber);
  along(shin,claw,.6,.162,ink);
  along(shin,claw,.73,.171,0x985633);
  along(shin,claw,.85,.154,ink);
  ring(claw,.145,0xb57840);
  ring(claw.clone().lerp(toe,.44).add(new T.Vector3(.21,.11,.14*s)),.126,ink);
  along(claw,toe,.8,.114,0x654432);
  ring(toe,.059,ink);
  return rows;
}

// Distal turns leave the coil last. Blending endpoint positions here
// would shorten the drinking tube and briefly reverse the inner loops.
// Instead each section keeps its length while its local bend relaxes.
function drinkingTube(model,face){
  const tube=model.part(face,23.13,-1.96,0),count=24,segments=[];
  const rows=Array.from({length:count+1},(_,i)=>{
    const r=.304-.145*i/count;
    return [0,0,0,r,r,i===count?0x422923:0x704128];
  });
  let lastRoll=0,lastOpen=0,lastX=0;
  for(let i=1;i<=count;i++){
    const t=i/count;
    const x=-2.73*t+1.93*Math.sin(Math.PI*t)*(1.25-.5*t);
    const roll=.28-6.08*t-2.66*t*t*t;
    const open=Math.atan2(-12.84/count,x-lastX);
    segments.push({length:Math.hypot(12.84/count,x-lastX),
      closed:roll-lastRoll,straight:open-lastOpen,delay:.56*t});
    lastRoll=roll;lastOpen=open;lastX=x;
  }
  function pose(amount,depth){
    let angle=0,base,turn;
    if(depth!=null){
      // The smaller bell visitor has a longer reach for its size. Two
      // fixed lengths meet at the bend. Open that bend to sample the
      // centre of the bell without stretching it or shifting any foot.
      const x=-2.73,y=-12.84-depth,d=Math.hypot(x,y);
      const a=7.5,b=10.5;
      base=Math.atan2(y,x)+Math.acos((d*d+a*a-b*b)/(2*d*a));
      turn=Math.atan2(y-a*Math.sin(base),x-a*Math.cos(base))-base;
    }
    for(let i=0;i<count;i++){
      const {closed,straight,length,delay}=segments[i];
      const k=T.MathUtils.smoothstep(amount,delay,delay+.44);
      const bend=depth==null?straight:i===0?base:i===10?turn:0;
      const span=depth==null?length:.75;
      angle+=T.MathUtils.lerp(closed,bend,k);
      rows[i+1][0]=rows[i][0]+span*Math.cos(angle);
      rows[i+1][1]=rows[i][1]+span*Math.sin(angle);
    }
  }
  pose(0);
  tube.sweep(rows,5,[0,0,1]);
  return ()=>{
    const mesh=tube.mesh,g=mesh.geometry,p=g.attributes.position;
    const base=p.array.slice(),delta=new Float32Array(base.length);
    // Preserve the single extension morph for the game and workshop.
    // Bend the centreline during unrolling or a deeper search.
    function surface(amount,goal,depth){
      pose(amount,depth);
      for(let j=0;j<rows.length;j++){
        const a=rows[Math.max(0,j-1)],b=rows[Math.min(count,j+1)];
        const dx=b[0]-a[0],dy=b[1]-a[1],r=rows[j][3]/Math.hypot(dx,dy);
        for(let i=0;i<5;i++){
          const spread=r*Math.sin(i*Math.PI*.4),n=(j*5+i)*3;
          const x=rows[j][0]+dy*spread,y=rows[j][1]-dx*spread;
          if(goal){delta[n]=x-base[n];delta[n+1]=y-base[n+1];}
          else{p.array[n]=x-amount*delta[n];p.array[n+1]=y-amount*delta[n+1];}
        }
      }
    }
    surface(1,true);
    g.morphTargetsRelative=true;
    g.morphAttributes.position=[new T.BufferAttribute(delta,3)];
    mesh.updateMorphTargets();g.computeBoundingSphere();
    let previous=0,oldDepth;
    return (amount,dip,depth)=>{
      if(previous!==amount||depth!==oldDepth){
        if(depth!=null||amount>0&&amount<1)surface(amount,false,depth);
        else p.array.set(base);
        p.needsUpdate=true;
        previous=amount;oldDepth=depth;
      }
      // The moving head never pulls the tip out of the opening.
      mesh.position.y=-1.96-.9*(amount+dip);
      mesh.scale.y=1-.9*dip/(12.84+(depth??0));
      mesh.morphTargetInfluences[0]=amount;
    };
  };
}

function butterflyBody(){
  const model=rig('Butterfly',.001);
  const body=model.part(),legs=[],heads=[],feelers=[];
  const dark=0x342937,earth=0x784d37,honey=0xc59352;
  const abdomen=[];
  for(let i=0;i<10;i++){
    const x=-36+3.56*i,h=1.52+1.83*Math.sin(Math.PI*i/12);
    const y=.25+.051*x;
    abdomen.push([x,y,h*.87,h*.79],[x+1.07,y,h,h*.89],[x+3.08,y,h*.98,h*.9]);
  }
  body.loft(abdomen,(j,c)=>j%3===0?0x2a2328:c>.66?dark:c<-.24?earth:0xb37f51,9);
  const breast=[[-3,.41,2.73,2.92],[1,.85,4.63,4.56],[7,.88,5.61,5.69],
    [13,1.14,5.47,5.27],[17,.42,4.34,4.26],[18.8,.29,3.11,3.8]];
  body.loft(breast,(k,c)=>c<-.54?0x704831:c>.94?0x422c2b:c>.67?0x55392f:
    c>-.44&&c<-.21&&k>0&&k<5?0x71412a:0x37262a,24);
  // Scale tufts trail away from the collar along the chest. Evaluate
  // both ends on the same contour so the tips follow the taper.
  function mantle(x,angle,lift){
    const k=breast.findIndex(p=>p[0]>=x);
    const a=breast[k-1],b=breast[k],t=(x-a[0])/(b[0]-a[0]);
    const value=i=>a[i]+(b[i]-a[i])*t;
    return [x,value(1)+(value(2)+lift)*Math.cos(angle),(value(3)+lift)*Math.sin(angle)];
  }
  for(const s of sides)for(let j=0;j<244;j++){
    const x=.34+17.7*((j*.61803+s*.079+1)%1);
    const u=((j*.271992+.5+s*.11)%1)*2.31,a=s*u;
    const l=.67+.33*Math.sin(2.41*j),w=.013+.007*Math.sin(5.4*j);
    const flank=u>1.51;
    const ink=flank?j%4?0x513227:0x755037:u<.35?0x644136:
      u>.68&&u<.92?0x876049:j%5?0x644337:0x976247;
    body.triangle(mantle(x,a-w,-.065),mantle(x,a+w,.015),
      mantle(x-l,a+s*.014,.092+.067*l),ink);
  }
  const headStart=body.vertexCount;
  body.oval(21.25,.64,0,4.03,4.01,4.64,dark,0,10,7);
  heads.push([headStart,body.vertexCount]);
  for(const s of sides){
    const side=body.vertexCount;
    // The compound eye shares a warm dorsal glint and dark ventral
    // surface on each side. The light spot sits on the convex cap.
    const eye=[[-.82,2.05,2.61],[-.24,2.63,3.01],[.22,2.72,3.13],[.68,2.61,3.05],
      [1.16,2.34,2.71],[1.54,1.96,2.26],[1.85,1.38,1.62],[2.01,.78,.9],[2.09,.28,.31]];
    const low=new T.Color(0x211a21),high=new T.Color(0x87634c),tint=new T.Color();
    body.shell(eye.length,21,(k,a,i)=>{
      const [d,w,h]=eye[k],x=w*Math.cos(a),y=h*Math.sin(a);
      // Grade by actual height on the cornea. A stripe keyed only to
      // angular indices would close to a sharp fold in the polar cap.
      const level=T.MathUtils.smoothstep(y+.13*x,-1.26,2.77);
      const colour=tint.lerpColors(low,high,level)
        .multiplyScalar((k<2?.47:1)*(.96+.066*Math.cos(3*i+7*k)));
      return [22.1+x-.09*y+.08*d,.89+y+.14*x,s*(3.71+d),colour];
    });
    body.oval(23.02,2.01,5.55*s,.284,.204,.125,0xffedc6,-.37,9,5);
    body.oval(22.56,2.22,5.53*s,.108,.085,.094,0xd3b495,-.33,7,4);
    // Paired labial palps cup the base of the drinking tube. Cream
    // scales continue along their lower face and behind the eyes.
    const fringe=(k,a)=>Math.sin(a)<-.18?0x9d693d:0xe2ba78;
    body.sweep([[20.26,-1.73,2.11*s,.72,.79,earth],[22.38,-2.57,2.12*s,.91,.86,fringe],
      [24.2,-2.13,1.68*s,.83,.84,fringe],[25.21,-1.12,1.51*s,.59,.53,fringe],
      [25.59,-.14,1.44*s,.32,.35,earth],[25.72,.42,1.44*s,.19,.17,dark]],7);
    for(let j=0;j<19;j++){
      const f=j/19,x=20.5+4.65*f,y=-2.06-1.09*Math.sin(2.81*f),z=(2.62-.73*f)*s;
      body.triangle([x,y,z],[x+.28,y,z+.09*s],[x+.66,y-.57+.81*f,z+.27*s],j%4?honey:0xeaca91);
    }
    for(let j=0;j<37;j++){
      const l=.4+Math.cos(7*j)*.14,x=16.4+j%11*.46;
      const y=3.26+Math.sin(j*2.4)*.46,z=s*(1.7+Math.cos(j*3.8)*.82);
      body.triangle([x,y,z],[x+.24,y,z+.14*s],[x-1.8*l,y+2.9*l,z+.37*s],j%3?0x745335:0x41282a);
    }
    const base=body.vertexCount;
    body.sweep([[22,2.7,1.8*s,.51,.56,earth],[24.45,4.91,3.27*s,.43,.41,dark],
      [26.21,6.2,4.12*s,.313,.31,0xa66f47],[29,8.35,6.31*s,.31,.3,dark],
      [32.11,10.23,8.62*s,.271,.275,dark],[35.94,12.14,11.17*s,.288,.29,earth],
      [39,13.19,13.21*s,.34,.35,dark],[41.23,13.84,14.54*s,.49,.51,earth],
      [42.46,14.12,15.21*s,.77,.68,honey],[44,14.34,15.9*s,.94,.79,honey],
      [45.22,14.37,16.32*s,.78,.65,earth],[45.67,14.29,16.45*s,.33,.25,dark]],6);
    feelers.push([base,body.vertexCount,s]);
    heads.push([side,body.vertexCount]);
    for(let i=-1;i<=1;i++){
      const neutral=butterflyLeg(i,s);
      const pad=irisPads[legs.length];
      legs.push({start:body.vertexCount,i,s,neutral,pad});
      body.sweep(neutral,5,[1,0,0]);
    }
  }
  const finishProbe=drinkingTube(model,body.mesh);
  const visitor=model.finish(),extend=finishProbe();
  // A perched insect extends its feet first. The legs tuck back under
  // the abdomen during transfer, then flex to fit the tepal cup. Every
  // pose uses the same six leg strips and one body mesh.
  const skin=body.mesh.geometry,p=skin.attributes.position;
  const tucked=new Float32Array(3*p.count),bow=tucked.slice(),cup=tucked.slice();
  for(const [begin,end] of heads)for(let k=begin;k<end;k++){
    const tilt=p.getX(k)-20;
    bow[3*k+1]=-.69-.086*tilt;
  }
  function offsets({start,neutral},target,source,output){
    for(let j=1;j<neutral.length;j++)for(let k=0;k<5;k++){
      const n=3*(start+j*5+k);
      for(let d=0;d<3;d++)output[n+d]=target[j][d]-source[j][d];
    }
  }
  for(const leg of legs){
    const {i,s,pad,neutral}=leg;
    leg.loaded=butterflyLeg(i,s,pad);
    offsets(leg,butterflyLeg(i,s,null,true),neutral,tucked);
    offsets(leg,leg.loaded,neutral,cup);
  }
  // A single specimen can change flowers. Update its six contact
  // corrections only during loading or release, keeping the other
  // butterflies and the wing buffers shared and untouched.
  const fit=new Float32Array(3*p.count),rest=p.array.slice();
  let lastPads,weight=0;
  function feet(pads,strength){
    if(pads===lastPads&&weight===strength)return;
    if(pads!==lastPads){
      for(const [k,leg] of legs.entries()){
        const contact=pads?.[k];
        const pad=typeof contact==='number'?[leg.pad[0],leg.pad[1]+.01*contact,leg.pad[2]]:contact;
        const target=pad?butterflyLeg(leg.i,leg.s,pad):leg.loaded;
        offsets(leg,target,leg.loaded,fit);
      }
      lastPads=pads;
    }
    if(!strength&&!weight)return;
    for(const {start,neutral} of legs){
      const end=3*(start+neutral.length*5);
      for(let i=3*start;i<end;i++)p.array[i]=rest[i]+strength*fit[i];
    }
    weight=strength;
    p.needsUpdate=true;
  }
  // A gentle independent arc on each feeler. The club follows its
  // shaft, rooted just above the eye rather than rotating with the wing.
  const antennae=feelers.map(([start,end,s])=>{
    const arc=new Float32Array(3*p.count);
    for(let n=start;n<end;n++){
      const w=T.MathUtils.clamp((p.getX(n)-22)/23,0,1);
      arc[3*n]=-.76*w*w;
      arc[3*n+1]=-1.71*w;
      arc[3*n+2]=s*(1.34*w*w+1.04*w);
    }
    return arc;
  });
  skin.morphTargetsRelative=true;
  skin.morphAttributes.position=[tucked,bow,cup,...antennae].map(a=>new T.BufferAttribute(a,3));
  body.mesh.updateMorphTargets();skin.computeBoundingSphere();
  visitor.group.rotation.y=Math.PI*.5;
  return {group:visitor.group,probe(t,flight,grip,dip,{pads,time=0,depth}={}){
    feet(pads,grip);
    const pose=body.mesh.morphTargetInfluences;
    pose[0]=flight;pose[1]=t+dip;pose[2]=grip;
    pose[3]=.64*Math.sin(4.75*time)+.28*Math.sin(8.17*time)+.36*dip;
    pose[4]=.61*Math.sin(4.03*time)+.29*Math.sin(7.21*time)-.37*dip;
    extend(t,dip,depth);
  }};
}

export function makeButterflies(count,light) {
  const pigment=wingMaterial(light);
  const shapes=patterns.map(pattern=>[wingGeometry(pattern,false),wingGeometry(pattern,true)]);
  // Only the visitor on the hand needs toes which conform to a
  // changing surface. Other airborne visitors share a tucked body.
  let trailing;
  function airborne(){
    if(!trailing){
      const rig=butterflyBody();
      rig.probe(0,1,0,0);
      trailing=rig.group;
    }
    return trailing.clone();
  }
  return Array.from({length:count},(_,i)=>{
    const group=new T.Group();
    const body=i===0 ? butterflyBody() : null;
    let companion;
    if(body)group.add(body.group);
    const wings=[-1,1].map(side=>{
      const mesh=new T.Mesh(shapes[0][0],pigment);
      mesh.scale.x=side;group.add(mesh);
      return mesh;
    });
    function fold(angle,pattern,close,feeding=0,flight=0,grip=0,flex=0,dip=0,cup=0,flower){
      if(body){
        body.group.visible=close;
        body.probe(feeding,flight,grip,dip,flower);
      }else if(close||companion){
        if(!companion)group.add(companion=airborne());
        companion.visible=close;
      }
      for(const wing of wings){
        wing.geometry=shapes[pattern][close?1:0];
        if(close){
          if(!wing.morphTargetInfluences)wing.updateMorphTargets();
          wing.morphTargetInfluences[0]=flex;
          wing.morphTargetInfluences[1]=cup;
        }
        wing.rotation.z=wing.scale.x*angle;
      }
    }
    return {group, fold};
  });
}

// Keep the cupped grip and its anchor for stones and walking tools.
// An offered finger has its own seats for the butterfly's feet.
export function makeGlove(cupped=false){
  if(!cupped)return makeVisitorGlove();
  const group=new T.Group();
  const fabric=new T.MeshStandardMaterial({roughness:1,flatShading:true,vertexColors:true,side:T.DoubleSide});
  const positions=[],colours=[],tint=new T.Color();
  const coat='#28625e', shade='#1b4140', seam='#87a99a', leather='#bb7437', palm='#693a2b', trim='#ffb54e';
  function tube(rows,sides=12) {
    let previous;
    for(const [x,y,z,w,h,colour] of rows) {
      const row=Array.from({length:sides},(_,i)=>{
        const a=i*2*Math.PI/sides;
        return [x+w*Math.cos(a),y+h*Math.sin(a),z];
      });
      if(previous){
        for(let i=0;i<sides;i++){
          const j=(i+1)%sides;
          for(const pt of [previous[i],previous[j],row[j],previous[i],row[j],row[i]]){
            positions.push(...pt);
            tint.set(Array.isArray(colour)?colour[i]:colour).toArray(colours,colours.length);
          }
        }
      }
      previous=row;
    }
  }
  const suede=Array.from({length:12},(_,i)=>i<6?leather:palm);
  tube([[.095,-.225,.32,.099,.102],[.033,-.046,.107,.066,.07,coat],
    [.03,-.036,.092,.068,.068,shade],[.029,-.03,.084,.068,.069,seam],
    [.026,-.025,.074,.065,.065,coat],[.019,-.015,.059,.055,.052,shade],
    [.017,-.012,.052,.056,.053,trim],[.014,-.01,.045,.055,.05,palm],
    [.008,-.004,.021,.052,.035,suede],[0,0,-.018,.057,.032,suede],
    [-.002,.002,-.036,.053,.03,suede],[-.003,.002,-.049,.038,.018,palm],
    [-.003,.002,-.057,0,0,palm]]);
  for(let i=0;i<4;i++){
    const x=-.039+i*.026, end=[-.112,-.113,-.101,-.091][i];
    const y=.043-i*.005;
    tube([[x,0,-.026,.014,.019],[x,.002,-.046,.014,.018,leather],
      [x,y*.5,end*.68,.013,.015,leather],[x,y*.62,end*.72,.0135,.015,palm],
      [x,y,end+.01,.012,.013,suede],[x,y,end+.003,.009,.009,leather],
      [x,y,end,0,0,leather]]);
  }
  tube([[-.024,-.015,.035,.02,.02],[-.051,.013,.008,.02,.023,suede],
    [-.056,.04,-.018,.018,.02,leather],[-.049,.058,-.039,.016,.015,leather],
    [-.041,.062,-.054,0,0,palm]]);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  geo.computeVertexNormals();
  const glove=new T.Mesh(geo,fabric);
  group.add(glove);
  group.name='Trail glove';
  return {group,tip:new T.Vector3(-.039,.045,-.101)};
}
