// Neutral in linear light at field distance. One mipmapped tile is shared by
// all mantles. R carries fine barb relief, G an optional subterminal spot
// and B a broader highlight from flattened tips on hummingbirds.
import * as T from '../../vendor/three.module.js';
import {NearSkin} from './anatomy.js';
import {hoverFeathers} from './hummingbird-wing.js';

const tau=2*Math.PI, smooth=T.MathUtils.smoothstep;
function mantleTile(){
  const size=256,data=new Uint16Array(size*size*4);
  const {toHalfFloat,fromHalfFloat}=T.DataUtils;
  let lightSum=0;
  const bell=x=>Math.exp(-x*x);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size;
    const a=4*u+.094*Math.sin(tau*(u+2*v))+.045*Math.cos(tau*(3*u-2*v));
    const b=4*v+.081*Math.sin(tau*(3*u+v))+.11*Math.sin(tau*(u-v));
    let light=1.032,spot=0,sheen=0,streak=0;
    for(let j=Math.floor(b)-1;j<=Math.floor(b);j++){
      const column=Math.round(a+.5*j), d=a+.5*j-column;
      const tip=b-j-.90+.98*d*d+.017*Math.sin(29*d+4*b);
      const fade=bell((tip+.29)*2.2)*(1-3.9*d*d);
      const shaft=.27*bell(d*35)*fade;
      const rim=(.134*bell((tip+.067)*18)-.422*bell((tip-.022)*11))*(1-3.8*d*d);
      const grain=Math.cos(107*(Math.abs(d)+.54*tip)+2.6*Math.sin(18*d+3*tip));
      const parity=Math.sin(tau*(.25*column+.375*j));
      light+=rim+shaft+fade*(.18*grain+.117*parity);
      spot+=1-smooth((d/.26)**2+((tip+.26)/.24)**2,.64,1.36);
      streak+=1-smooth((d/.16)**2+((tip+.35)/.39)**2,.56,1.4);
      sheen+=bell((tip+.2)*4)*(1-3.8*d*d)*(.76+.23*parity);
    }
    const i=(x+y*size)*4;
    lightSum+=light;
    data[i]=toHalfFloat(light);
    data[i+1]=toHalfFloat(Math.min(1,spot));
    data[i+2]=toHalfFloat(Math.min(1,sheen));
    data[i+3]=toHalfFloat(Math.min(1,streak));
  }
  const balance=size*size/lightSum;
  for(let i=0;i<data.length;i+=4)data[i]=toHalfFloat(fromHalfFloat(data[i])*balance);
  const map=new T.DataTexture(data,size,size,T.RGBAFormat,T.HalfFloatType);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

// The folded wings and specialist faces only need neutral grain. They
// share the same allocation as the marked breast and hummingbird throat.
export function featherMaterial(base){
  const mat=base.clone();
  mat.map=mantleTile();
  mat.customProgramCacheKey=()=>'cajas-coverts';
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor.rgb *= texture2D(map, vMapUv).r;');
  };
  return mat;
}

export function mantleMaterial(coat){
  const mat=coat.clone();
  mat.customProgramCacheKey=()=>'cajas-tracts-5';
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 tract; attribute vec4 pattern; varying vec4 vTract; varying vec4 vPattern;\n'+shader.vertexShader.replace(
      '#include <color_vertex>','#include <color_vertex>\nvTract=tract; vPattern=pattern;');
    shader.fragmentShader='varying vec4 vTract; varying vec4 vPattern;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>','').replace('#include <color_fragment>',`
      #include <color_fragment>
      vec4 vane = texture2D(map, vMapUv);
      vec2 cap = (vPattern.yz - 128.) / 98.;
      vec2 nape = vec2(cap.x * (1.39 - .23*cap.y), .62 + 1.51*cap.y + .38*cap.x*cap.x);
      vane = mix(vane,texture2D(map,nape),vPattern.w/255.);
      bool hummingbird=vPattern.x>7.5;
      vec3 skyFlash=vec3(0.);
      float mark = vPattern.x < .5 || hummingbird ? vane.g : vane.a;
      if(hummingbird){
        // Smaller coverts lie between the longer throat and breast rows.
        // Leave the maculation independent of the change in grain size.
        vec2 mapUV=vMapUv*vec2(2.,1.74);
        mapUV.y+=.127*sin(6.283185*mapUV.x+.54*vMapUv.y);
        vec4 down=texture2D(map,mapUV);
        down=mix(down,texture2D(map,nape*vec2(1.89,1.81)),vPattern.w/255.);
        vane.r=-.37+.71*vane.r+.66*down.r;
        vane.b=mix(vane.b,down.b,.51);
      }else if(vPattern.x>1.5){
        float cells = vMapUv.x * 17.;
        float rows = vMapUv.y*2.3 + .097*sin(cells);
        float width = .16;
        if(vPattern.x>2.5) {
          width = .24;
          rows = vMapUv.y*2.84 + .05*sin(cells) + .036*sin(2.7*cells+vMapUv.y*7.);
          width += .033*sin(cells*.81+vMapUv.y*12.);
          if(vPattern.x>3.5) {
            float edgeVane = cos(cells*1.38+1.36*floor(rows));
            rows += .156*edgeVane;
            width = .143 + .046*edgeVane;
          }
        }
        float edge = min(.39, .04+fwidth(rows)*.49);
        mark = 1.-smoothstep(width-edge, width+edge, abs(fract(rows)-.5));
      }
      diffuseColor.rgb = mix(diffuseColor.rgb, vTract.rgb, mark*max(0.,vTract.a));
      diffuseColor.rgb *= vane.r;
      // Narrow angle-dependent flash. Preserve the diagnostic vertex colour
      // even outside the highlight and in silhouette.
      if(hummingbird){
        vec3 feather=normalize(vNormal);
        vec3 eye=normalize(vViewPosition);
        vec3 halfAngle=eye;
        #if NUM_DIR_LIGHTS > 0
          halfAngle+=directionalLights[0].direction;
          halfAngle*=inversesqrt(max(dot(halfAngle,halfAngle),.0001));
        #endif
        float align=abs(dot(feather,halfAngle));
        float flash=smoothstep(.826,.994,align+.048*(vane.b-.3));
        float hue=max(0.,-vTract.a);
        float sheen=(.162*abs(dot(feather,eye))+.86*flash)*(.19+.92*vane.b)*hue;
        diffuseColor.rgb*=vec3(1.)+sheen*vec3(.48,1.13,1.07);
        diffuseColor.rgb+=sheen*vec3(.013,.018,.016);
        #if NUM_HEMI_LIGHTS > 0
          // The broad patch of sky above a forest gap is still visible
          // in the mantle after a cloud has cut out the narrow sun flash.
          vec3 up=hemisphereLights[0].direction;
          float canopy=smoothstep(-.28,.91,dot(reflect(-eye,feather),up));
          float broad=hue*(.38+.62*canopy)*(.36+.92*vane.b);
          // Keep the reflected sky separate from the diffuse lighting.
          // It is strongest on the outer tips. Use the local barb colour
          // so a bronze cap and a green throat can turn independently.
          vec3 pigment=diffuseColor.rgb;
          float peak=max(max(pigment.r,pigment.g),max(.048,pigment.b));
          vec3 tint=mix(vec3(.74,.83,.87),pigment/peak,.79);
          vec3 sky=hemisphereLights[0].skyColor;
          skyFlash=sky*tint*broad*(.026+.019*canopy+.016*flash);
          diffuseColor.rgb+=broad*(.52*diffuseColor.rgb+vec3(.008,.013,.012));
        #endif
      }
      `).replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        reflectedLight.indirectSpecular+=skyFlash;
      `);
  };
  return mat;
}

// One indexed draw per wing. The underwing closes gaps at grazing angles.
// Vanes have separate tips, an off-centre ridge and lighter outer edges.
// Sweep in (u,v) space keeps species-specific wing bars across the tracts.
export function tuckedWing(sp,side){
  const [w,h,l]=sp.body;
  // Baird's long primaries project beyond the tail. The night-heron
  // tucks them beneath its scapulars. Antpittas have very short wings.
  const reach=sp.halfSpan*(sp.blurWings ? .59 : .53);
  const end=sp.primaryReach?l*sp.primaryReach:sp.grebe ? l*.965 : sp.guide===20 ? l*1.85 : sp.guide===5 ? l*1.57
    : sp.paramoForm==='antpitta' ? l*.99 : T.MathUtils.clamp(reach,l*1.15,l*1.72);
  const points=[],colors=[],indices=[];
  function patch(nx,ny,place){
    const start=points.length/3;
    for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){
      const [u,v,loft,light,rank=-1]=place(i/nx,j/ny);
      const z=T.MathUtils.lerp(-.645*l,end,u);
      const extent=Math.sqrt(Math.max(.003,1-((u-.41)/.59)**2));
      const chord=(.012+extent*(1-.52*u))*Math.sqrt(Math.min(1,6*u));
      const y=h*(.22-.194*u+(.5-v)*1.53*chord);
      const flank=Math.sqrt(Math.max(0,1-(y/h)**2-(z/l/1.19)**2));
      const ridge=Math.max(flank,.98-.74*u);
      const inset=.77+.23*Math.min(1,u/.265,(1-u)/.14)-.16*(1-smooth(v,.0,.21));
      const tuck=sp.grebe?1-.38*smooth(u,.43,1):1;
      const x=w*(ridge+.102*chord*Math.sin(v*Math.PI)+loft)*inset*tuck;
      points.push(x*side,y,z);
      (sp.tuckedColor??sp.wingColor)(u,v,rank,i/nx,j/ny).clone().multiplyScalar(light).toArray(colors,colors.length);
      if(i&&j){
        const a=start+i*(ny+1)+j,b=a-ny-1;
        indices.push(a-1,b-1,b, a-1,b,a);
      }
    }
  }
  patch(7,6,(u,v)=>[u*.96,v,.02,.64+.15*Math.sin(v*Math.PI)]);
  // Primaries, shorter secondaries, two rows of coverts.
  for(const [row,n,base,length,loft] of [
    [0,8,.18,.82,.049],[1,7,.105,.61,.093],[2,6,.045,.46,.135],[3,5,.008,.282,.18],
  ]){
    for(let i=0;i<n;i++){
      const center=(i+.5)/n;
      const tip=base+length*(1-.22*(center-.24)**2-.025*Math.cos(3*i));
      patch(row<2?5:4,2,(s,r)=>{
        const vane=r-.5;
        const root=base*(.67+.45*center)+.35*(center-.5)**2;
        const sweep=.108*Math.sin(s*Math.PI)**2*(1-row*.19);
        const v=T.MathUtils.clamp(center+sweep*(1.12-center)+vane*(1.39-.55*s*s*s)/n,0,1);
        // Tip scallops must scale with the free length of each vane.
        // A fixed notch reversed the last station on the short coverts
        // and left a dark V where their normals flipped.
        const t=row<2?s:[0,.34,.67,.84,1][Math.round(s*4)];
        const scallop=(row===0 ? 0 : row===1 ? .049 : .126)*Math.abs(vane)*t**3;
        const u=T.MathUtils.lerp(root,Math.min(.998,tip),t-scallop);
        const lip=.026*(1-2*Math.abs(vane))+.025*vane;
        const rise=Math.min(1,u/.19)*Math.min(1,(1-u)/.175);
        const pigment=(.84+.063*row-.061*center+.08*Math.cos(i*7+side))*
          (r===0 ? .75:r===1 ? .97:1.3)*(s===1?1.14:1);
        return [u,v,(loft+lip)*rise,pigment,row];
      });
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.computeVertexNormals();g.computeBoundingSphere();
  return g;
}

// Rectrices overlap towards the axis. Five pairs on the hummingbirds and
// toucan. The central bar, fork and rounded tips remain attached to the
// same tail root when the fan opens to brake.
export function fan(sp){
  const t=sp.tail,toucan=sp.woodlandForm==='toucan',spiny=sp.paramoForm==='spinetail';
  const arched=sp.featheredFace||sp.stiffTail||sp.guide===3;
  const pairs=sp.blurWings||toucan?5:6;
  const points=[],colors=[],indices=[];
  const stations=sp.tailBand ? [0,.35,.45,.61,.691,.9,1] : sp.fineTail ? [0,.19,.32,.395,.502,.57,.69,.75,.85,.917,1] : [0,.25,.65,.75,.958,1];
  for(const side of [-1,1])for(let i=0;i<pairs;i++){
    const across=i/(pairs-1);
    const a=(i+.49)/pairs;
    const wear=sp.stiffTail?.021*Math.cos(i*4.08+side):spiny?.016*across*Math.sin(i*2.194+side):0;
    const length=t.length*(1+t.curve*(1-across**2)-.5*Math.max(0,t.curve)+wear);
    const start=points.length/3;
    for(const [j,u] of stations.entries()){
      const width=T.MathUtils.lerp(t.root,t.tip,u);
      for(const vane of [-1,0,1]){
        const edge=sp.stiffTail?.92-.36*u**5:spiny ? .92-.78*u**6 : u===1 ? .32:.81;
        const x=a+vane*edge/pairs;
        // A narrow graduated fan needs camber to read in profile.
        // Longer central rectrices lie above the shorter outer vanes.
        const arch=arched ? width*(.078-(.11+(spiny ? .107 : .067)*u)*Math.abs(x)**1.32-.018*Math.abs(vane)):
          width*(.023-.015*Math.abs(vane)-.098*Math.abs(x)+.009*(1-across));
        // Outer feathers bow less than the central pair. The tips keep
        // their measured endpoints when the fan opens.
        const bow=spiny ? Math.sin(Math.PI*u)*length*.021*(1-.6*across):0;
        const y=arch-u*t.length*.12+bow+(sp.stiffTail?(.024-.058*across)*u**2*t.length:0);
        const spread=spiny ? .69+.31*smooth(u,.05,.56):1;
        points.push(side*x*width*.5*spread,y,length*u*(1-.017*Math.abs(vane)));
        const pigment=sp.tailColor(u,.5+.5*side*a).clone();
        const tint=arched?(.86+.06*Math.cos(4*i)+.14*u)*(vane===0 ? 1.11 : vane<0 ? .72 : .95):
          vane===0 ? 1.08 : vane<0 ? .61 : 1.31;
        pigment.multiplyScalar(tint).toArray(colors,colors.length);
        if(j&&vane>-1){
          const k=start+j*3+vane+1;
          indices.push(k-4,k-1,k,k-4,k,k-3);
        }
      }
    }
  }
  if(spiny||sp.undertail){
    // The vent merges into a short row of soft undertail coverts.
    const [w,h,l]=sp.body,belly=sp.bodyColor(0,-.66,.48);
    const warm=sp.undertail?new T.Color(sp.undertail):sp.tailColor(.17,.5);
    for(let i=-2;i<=2;i++){
      const start=points.length/3;
      for(let j=0;j<4;j++)for(let k=-1;k<=1;k++){
        const u=j/3, x=(i+.71*k*(1-u**3))*(sp.undertail?.137-.052*u:.21-.085*u);
        const depth=(sp.undertail?.316-.172*u:.18-.09*u)+.074*Math.sin(Math.PI*u)-.049*x*x;
        const reach=(sp.undertail?.878:.72)-.054*Math.abs(i);
        points.push(w*x,-h*(depth-.027*k*k),l*(-.31+u*reach));
        belly.clone().lerp(warm,sp.undertail?.74+.23*u:.21+.55*u).multiplyScalar(.71+.19*k+.065*i).toArray(colors,colors.length);
        if(!j||k===-1)continue;
        const m=start+j*3+k+1;
        indices.push(m-4,m,m-1,m-4,m-3,m);
      }
    }
  }
  if(toucan){
    // Red undertail coverts above the proximal rectrices, visible especially
    // from the forest floor. The rounded edges overlap across the midline.
    for(let i=-2;i<=2;i++){
      const start=points.length/3;
      const pigment=new T.Color(0xda342b);
      for(let j=0;j<5;j++)for(let k=-1;k<=1;k++){
        const u=j*.25;
        const x=(i+k*(1-u**4)*.76)*(.31-.10*u);
        points.push(x*t.root, -sp.body[1]*(.54+.25*Math.cos(x*3)-.399*u+.102*Math.sin(u*Math.PI)),
          (.55-.037*Math.abs(i))*u*t.length-.32*sp.body[2]);
        pigment.clone().multiplyScalar(.93+.16*k+.11*i).toArray(colors,colors.length);
        if(j&&k>-1){
          const m=start+j*3+k+1;
          indices.push(m-4,m,m-1,m-4,m-3,m);
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.computeVertexNormals();g.computeBoundingSphere();
  return g;
}

// These wings carry distinct dorsal and ventral field marks. A single
// double-sided surface avoids extra submissions and edge-on z-fighting.
export function flightMaterial(base,train=false) {
  const material = base.clone();
  material.customProgramCacheKey = () => train?'train-vanes':'dorsal-ventral';
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec3 underwing; varying vec3 vUnderwing;\n' +
      shader.vertexShader.replace('#include <color_vertex>',
        '#include <color_vertex>\nvUnderwing = underwing;');
    shader.fragmentShader = 'varying vec3 vUnderwing;\n' +
      shader.fragmentShader.replace('#include <color_fragment>',
        'diffuseColor.rgb *= gl_FrontFacing ? vColor.rgb : vUnderwing;');
    if(train){
      // Signed distance across the feather and millimetres along its
      // shaft stay attached through both morphs. Suppress closely spaced
      // barb marks when a camera pixel covers several of them.
      shader.vertexShader='varying vec2 vPen;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n vPen=uv;');
      shader.fragmentShader='varying vec2 vPen;\n'+shader.fragmentShader.replace(
        '#include <alphatest_fragment>',`
          #include <alphatest_fragment>
          float d=abs(vPen.x), h=vPen.y;
          float u=h-(vPen.x>0.?1.9:3.2)*d+.37*d*d+.021*sin(5.65*h);
          float sharp=1.-smoothstep(.035,.27,fwidth(u));
          float shaft=(1.-smoothstep(.017,.086,d))*(1.-smoothstep(.045,.45,fwidth(d)));
          float line=.12*cos(u*17.)+.066*sin(41.*u+1.3*h);
          float lift=dot(normalize(vNormal),normalize(vViewPosition));
          diffuseColor.rgb*=.88+.16*d+.13*sin(2.7*d+.18*h)+sharp*line;
          diffuseColor.rgb+=vec3(.029,.026,.022)*shaft+
             vec3(.014,.023,.021)*smoothstep(.8,.97,abs(lift))*(1.-d);
        `);
    }
  };
  return material;
}

// In the spread bind pose, +Y is dorsal. Mirroring a wing and drawing
// individual vanes across a lengthwise grid both reverse the winding.
// Establish the upper face once, before skinning or banking.
export function faceUp(points, indices) {
  for (let i=0; i<indices.length; i+=3) {
    const a=3*indices[i], b=3*indices[i+1], c=3*indices[i+2];
    const y=(points[b+2]-points[a+2])*(points[c]-points[a]) -
      (points[c+2]-points[a+2])*(points[b]-points[a]);
    if (y<0) [indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
  }
}

// Primaries anchor to the moving hand. Secondaries follow the forearm and
// blend into that same hand at their outer edge to close the joint through
// sweep, twist and folding. The leading band covers the roots of the vanes.
export function remiges(sp,side,outline,outer){
  if(sp.blurWings)return hoverFeathers(sp,side,outline,outer);
  const {inner,camber}=sp.wing, span=sp.halfSpan;
  const from=outer?inner:0,to=outer?1:inner;
  const points=[],colors=[],indices=[],joints=[],weights=[];
  const under=sp.underwingColor?[]:null;
  function patch(nx,ny,place){
    const start=points.length/3;
    for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){
      const [u,v,level,tone,bar=0]=place(i/nx,j/ny);
      const a=T.MathUtils.lerp(from,to,u);
      const [lead,trail]=outline(a);
      const rise=Math.sin(Math.PI*v)*(1-.6*a);
      points.push(side*(a-from)*span,camber*(rise+level),T.MathUtils.lerp(lead,trail,v));
      const pigment=sp.wingColor(a,v).clone();
      if(bar) pigment.lerp(tip,bar*(1-smooth(a,.39,.64))*smooth(a,.14,.29));
      pigment.multiplyScalar(tone).toArray(colors,colors.length);
      if(under)sp.underwingColor(a,v).multiplyScalar(tone).toArray(under,under.length);
      if(!outer){
        const flex=smooth(u,.39,1);
        joints.push(0,1,0,0);
        weights.push(1-flex,flex,0,0);
      }
      if(i&&j){
        const k=start+i*(ny+1)+j,l=k-ny-1;
        // The notebook illuminates only the front normals. Keep the
        // exposed surface dorsal when mirroring the jay's broad wing.
        if(sp.openRemiges&&side>0)indices.push(l-1,k,k-1,l-1,l,k);
        else indices.push(l-1,k-1,k,l-1,k,l);
      }
    }
  }
  const tip=sp.covertTips?new T.Color(sp.covertTips):null;
  const rows=[0,.148,.208,.239,.298,.352,.409,.444,.481,.651,1];
  patch(7,tip?10:4,(u,v)=>{
    // Matching chord stations both sides of the wrist. Also used by
    // the custom slotted hand of vultures, eagles and broad-winged hawks.
    const margin=sp.openRemiges ? .54 : outer ? .25 : .21;
    const reach=outer?1-margin*smooth(u,0,.24)*(1-smooth(u,.72,1)):1-margin*(1-smooth(u,.69,1));
    if(tip){
      const j=Math.round(v*10);
      const offset=(.012*Math.cos(u*11)+.037*(outer?u:u-1))*Math.sin(Math.PI*v);
      return [u,rows[j]*Math.max(.756,reach)+offset,.087*Math.sin(v*Math.PI),1+.126*Math.sin(48*u),j===2||j===3?.76:j===6||j===7?.94:0];
    }
    return [u,v*reach,0,v===1 ? .83:1.08];
  });
  const count=outer?10:7;
  if(sp.openRemiges){
    // One row of short coverts breaks up the leading edge in the
    // software study. The shoulders still share all five wrist samples.
    for(let i=0;i<count;i++)patch(4,2,(s,v)=>{
      const edge=v-.5;
      const u=T.MathUtils.clamp((i+.5+edge*(1.57-.78*s**4))/count,0,1);
      const chord=.225+s*(.274+.062*Math.cos(i*.93)-.098*Math.abs(edge)*s**4);
      return [u,chord,.089+.013*s-.027*Math.abs(edge),1.18-.26*Math.abs(edge)+.062*Math.sin(i*5)];
    });
  }
  for(let i=0;i<count;i++){
    const mid=(i+.5)/count;
    patch(outer?5:4,2,(s,v)=>{
      const edge=v-.5;
      const extension=outer ? .27*(1-smooth(mid,.81,1)):.11;
      const station=mid+edge*(1.61-.42*s**3)/count;
      const u=T.MathUtils.clamp(station*(1-extension*(1-s)),0,1);
      const chord=.17+(.83-.108*Math.abs(edge)*s**3)*s;
      const ridge=(1-Math.abs(edge)*2)*.079+.04*edge;
      // A high-camber wing needs more clearance below the leading row
      // for the shafts to pass beneath it cleanly at a grazing angle.
      const offset=sp.openRemiges ? .184 : .066;
      const height=(ridge+.029*Math.sin(i*8)-offset)*(1-.37*u);
      const light=(.95+.08*Math.cos(i*5.1))*(v===0 ? .71:v===1 ? .85:1.19);
      return [u,chord,height,light];
    });
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  if(under){
    faceUp(points,indices);
    g.setAttribute('underwing',new T.Float32BufferAttribute(under,3));
  }
  if(!outer){
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  }
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
  return g;
}

export function forearm(group,shoulder,wrist,geometry,material){
  const rest=new T.Matrix4().makeTranslation(-wrist.position.x,0,0);
  const mesh=new NearSkin(geometry,material,[shoulder,wrist],[new T.Matrix4(),rest]);
  mesh.name='Inner wing';
  mesh.boundingSphere=geometry.boundingSphere.clone();
  mesh.boundingSphere.radius*=1.82;
  shoulder.add(mesh);
  group.addEventListener('removed',()=>mesh.skeleton.dispose());
  return mesh;
}
