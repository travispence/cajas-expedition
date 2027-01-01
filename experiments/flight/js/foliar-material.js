// Shared by the two montane habitats and the local naturalist workshop.
import {DoubleSide, MeshBasicMaterial, Vector3} from '../vendor/three.module.js';
import {bladeNoiseGLSL} from './plant-cuticle.js';

// The bands match llaviucu/arbor-bark.js. Read the at-scale pattern and
// its neighbouring texel only on the three species with dedicated pigments.
const matureBark=`
  if(kind>.5&&kind<3.5){
    vec3 channel=kind<1.5?vec3(1.,0.,0.):kind<2.5?vec3(0.,1.,0.):vec3(0.,0.,1.);
    vec2 uv=stem*vec2(1.,kind<1.5?3.25:4.1);
    float pigment=dot(texture2D(valleyGrain,uv).rgb,channel);
    float relief=0.;
    float closeView=1.-smoothstep(.002,.018,max(fwidth(uv.x),fwidth(uv.y)));
    if(closeView>.001){
      float flank=dot(texture2D(valleyGrain,uv+vec2(.0024,-.0016)).rgb,channel);
      relief=clamp((pigment-flank)*1.76,-.47,.52)*closeView;
    }
    vec3 base=diffuseColor.rgb;
    if(kind<1.5){
      vec3 shed=base*vec3(1.29,2.07,2.59);
      bark=mix(base*.72,shed,smoothstep(.35,.83,pigment))*(.73+.52*pigment);
    }else if(kind<2.5){
      vec3 lip=base*vec3(1.51,1.72,1.67);
      bark=mix(base*.37,lip,smoothstep(.12,.87,pigment));
    }else{
      vec3 silver=vec3(.246,.267,.215);
      bark=mix(base*vec3(1.1,1.38,1.73)*(.41+1.92*pigment),silver,smoothstep(.58,.93,pigment));
    }
    bark*=.83+1.13*grain.g+relief*(kind<1.5?.65:1.);
    cover=.84*smoothstep(.22,.39,moss.g+.054*grain.g-.05*pigment);
  }
`;

// A triangular envelope represents a leafy shoot only a few pixels
// long in the field camera. The narrow axis meets the supporting stem
// at x=0, t=0. Keep a terminal leaf all the way to the actual tip, where
// a bead can sit. The small side leaves alternate as they climb the axis.
const mossLeaves=`
        }else if(vMapUv.x< -7.5){
          float skirt=step(vMapUv.x,-9.5);
          float x=2.*(vMapUv.x+(skirt>.5?10.5:8.5));
          float rank=floor((1.5-vMapUv.y)*.5);
          float t=vMapUv.y+rank*2.;
          float px=clamp(.53*fwidth(x)+.69*fwidth(t),.008,.56);
          float lean=.041*(rank-2.)*t*(1.-t);
          x-=lean;
          float centre=abs(x);
          float fold=1.-smoothstep(.014,.047+px,centre);
          float inside=(.064+.12*skirt)*(1.-.57*t)-centre;
          float gleam=.26*fold;
          for(int i=0;i<5;i++){
            float j=float(i);
            float side=mod(j+rank,2.)*2.-1.;
            float begin=.018+.133*j;
            float age=clamp((t-begin)/(.454-.031*j),0.,1.);
            float width=4.*age*(1.-age);
            float mid=side*(.51-.096*j+.046*skirt)*(1.36-.36*age)*age;
            float r=x-mid;
            float blade=(.273-.031*j)*width*(1.12-.34*age)-abs(r);
            if(age>0. && age<1. && blade>inside){
              inside=blade;
              float rib=1.-smoothstep(.011,.035+px,abs(r));
              gleam=.23*rib+.17*side*smoothstep(-.13,.13,r)+.13*age;
            }
          }
          float apex=clamp((t-.50)*2.,0.,1.);
          inside=max(inside,apex*(1.-apex)*.55-centre);
          float coverage=smoothstep(-.39*px,.61*px,inside);
          diffuseColor.a*=mix(coverage,.69,smoothstep(.33,.56,px));
          float back=gl_FrontFacing?organLight:-organLight;
          float gleamAtLens=gleam*(1.-smoothstep(.12,.47,px));
          diffuseColor.rgb*=.83+.061*rank+.25*valleyDay*abs(back)+gleamAtLens;
          diffuseColor.rgb+=vec3(.043,.063,.008)*fold*(.4+.6*t);
`;

// Vertex colours hold the large-scale leaf. Reserved portions of the
// existing UV channel describe cross sections of real blades.
// Follow their own curvature. Stop engraving veins when either axis
// becomes too small to resolve. No extra maps or draw passes.
const veins=`
  if(vMapUv.x< -3.5 && vMapUv.x> -7.5){
    bool bank=vMapUv.x< -5.5;
    float x=2.*(vMapUv.x+(bank?6.5:4.5));
    bool host=!bank && vMapUv.y>1.5;
    float variant=(bank||host)?floor((vMapUv.y+.5)*.5):0.;
    float t=vMapUv.y-variant*2.,u=abs(x),dx=fwidth(x),dt=fwidth(t);
    float readout=1.-smoothstep(.034,.115,max(.46*dx,dt));
    if(readout>.001){
      vec2 pt=vec2(x,t)+variant*vec2(.367,.731);
      float weathered=laminaNoise(pt*vec2(6.3,12.1)+1.32);
      float green=laminaNoise(pt*vec2(22.41,46.12)+.24*weathered);
      float cells=laminaNoise(pt*vec2(90.,128.8));
      float old=weathered*.65+.27*green+.08*cells;
      float margin=smoothstep(.83,.98,u);
      float inner=smoothstep(.01,.09,u)*(1.-margin);
      vec3 colour=diffuseColor.rgb;
      float edge=twigLine(1.-u,.02,dx);
      if(host){
        // The midrib feeds lateral veins that turn and join just
        // inside the margin. Keep the far side slightly out of step.
        float n=6.+mod(variant,3.);
        float lane=n*t-u*(.57+.32*t+.29*u)+.11*sin(7.*t+variant)+.15*sign(x)+.055*weathered;
        float arc=fract(lane+.5)-.5;
        float foot=n*dt+1.14*dx;
        float inside=.85+.064*sin(6.283185*arc)-u+.029*(weathered-.5);
        float curl=twigLine(abs(inside),.011,dx+.24*foot)*smoothstep(.68,.82,u);
        float spur=twigLine(abs(arc),.029-.012*u,foot)*smoothstep(-.02,.09,inside);
        float lateral=max(curl*.63,spur)*inner;
        float mesh=abs(fract(8.2*u+.45*abs(arc)+.38*green-.75*t)-.5);
        float fine=twigLine(mesh,.044,8.2*dx+.5*foot)*inner;
        float mid=twigLine(u,.036-.026*t,dx);
        float rib=twigLine(abs(arc+.084),.089,foot)-twigLine(abs(arc-.075),.068,foot);
        float raised=1.-smoothstep(.13,.54,foot);
        float nap=1.-smoothstep(.009,.048,max(.5*dx,dt));
        colour*=.71+.43*weathered+.19*green+.24*(cells-.5)*nap+.12*rib*inner*raised;
        colour+=vec3(.027,.018,.004)*old;
        colour+=vec3(.162,.179,.052)*(.91*mid+.58*lateral+.12*fine+.13*edge);
        float worn=smoothstep(.70,.86,old+.08*margin);
        colour=mix(colour,vec3(.16,.081,.016)*(.8+.4*green),.55*worn*(1.-mid));
      }else if(!bank){
        // One strong pair of longitudinal nerves, a reticulate ladder
        // of cross veins and a muted reddish underside to the ridges.
        float mid=twigLine(u,.036-.018*t,dx);
        float chord=abs(u-(.55+.018*sin(8.*t)-.076*pow(abs(2.*t-1.),3.)));
        float ridge=twigLine(chord,.024,dx+.24*dt);
        float secondary=abs(fract(13.2*t-.16*u+.13*sin(8.*u)+.15*old)-.5);
        float mesh=twigLine(secondary,.034,13.2*dt+1.18*dx)*inner;
        float light=mid+.8*ridge+.37*mesh+.17*edge;
        colour*=.8+.32*weathered+.09*green;
        vec3 nerve=gl_FrontFacing ? vec3(.23,.29,.083) : vec3(.38,.09,.041);
        colour=mix(colour,nerve,clamp(light*.57,0.,.77));
      }else{
        // The wide Piper grid follows twelve curved secondary veins.
        // Intercostal veins fork across the enclosed fields.
        float rib=fract(12.*t+.5)-.5;
        float secondary=twigLine(abs(rib),.019,12.*dt)*(1.-.71*u)*inner;
        // Recessed channels. Bias the highlight slightly towards the
        // tip instead of drawing the same bright stroke on both faces.
        float shelf=twigLine(abs(rib+.058),.046,12.*dt)*inner;
        float roll=twigLine(abs(rib-.086),.073,12.*dt)*inner;
        float mesh=17.2*u+.93*abs(rib)+.33*green+.46*weathered+1.37*t;
        float net=abs(fract(mesh)-.5);
        float web=abs(fract(68.*t+u*3.3-.87*green+.24*cells+.76*net)-.5);
        float fine=twigLine(net,.063,17.2*dx+12.*dt)*inner;
        float loop=twigLine(web,.077,68.*dt+5.*dx)*inner;
        float central=twigLine(u,.021-.013*t,dx);
        float vein=1.18*central+.85*secondary+.24*edge;
        float pores=1.-smoothstep(.001,.012,max(dt,.5*dx));
        float rough=cells+laminaNoise(pt*vec2(285.,410.))-.97;
        colour*=.83+.29*weathered+.22*(green-.48)+.145*roll-.17*shelf;
        colour+=vec3(.022,.007,.003)*(.25+weathered);
        colour+=vec3(.117,.138,.04)*vein+vec3(.027,.036,.015)*(.77*fine+.51*loop);
        colour+=pores*vec3(.026,.035,.028)*rough;
        float bruise=smoothstep(.689,.831,old+.047*margin);
        colour=mix(colour,vec3(.12,.052,.013)*(.56+.8*green),.67*bruise*(1.-.77*central));
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,max(colour,vec3(0.)),readout);
    }
  }
`;


// Thin a plant out between two detail levels, so every leaf keeps its place.
// With MSAA the plant dissolves in quarter steps of a pixel, and a little grain
// smooths those. By default the distance to the root drives it, through the
// four distances in span. With timed set, each instance carries its own share.
export function blendModels(material,sampleCoverage={value:0},timed=false){
  material.alphaToCoverage=true;
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+(timed?'-timed':'-bands');
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    shader.uniforms.uSampleCoverage=sampleCoverage;
    if(timed)shader.vertexShader='attribute float stand; varying float vStand;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvStand=stand;');
    else shader.vertexShader='attribute vec4 span; varying float vStand;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      vStand=1.;
      #ifdef USE_INSTANCING
        float away=distance(cameraPosition,(modelMatrix*instanceMatrix[3]).xyz);
        vStand=smoothstep(span.x,span.y,away)*(1.-smoothstep(span.z,span.w,away));
      #endif
      #include <project_vertex>
      if(vStand<=0.)gl_Position=vec4(2.,2.,2.,1.);
    `);
    shader.fragmentShader='varying float vStand; uniform float uSampleCoverage;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>',`
      #ifdef USE_ALPHATEST
        if(diffuseColor.a<alphaTest)discard;
      #endif
      diffuseColor.a=1.;
      if(vStand<.995){
        float grain=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
        if(uSampleCoverage>.5){
          diffuseColor.a=clamp(vStand+.25*(grain-.5),0.,1.);
          if(diffuseColor.a<.1)discard;
        }else if(grain>=vStand)discard;
      }
    `);
  };
}

export function forestMaterial(world,atlas,bindSway,blend=false) {
  // The shared sheet supplies the distant cut-out leaf clusters. Only
  // mature bark gets the existing repeating wood and lichen textures.
  // Modelled flowers and leaves keep their own pigment.
  const material=new MeshBasicMaterial({
    side:DoubleSide,vertexColors:true,toneMapped:false,
    map:atlas??null,alphaTest:atlas?.isTexture ? .26 : 0,
  });
  if(atlas){
    const maps=world.barkMaps;
    material.customProgramCacheKey=()=>'valley-vascular-'+Boolean(maps)+'-'+Boolean(maps?.leaves)+'-'+Boolean(maps?.arbor)+'-'+Boolean(maps?.grain)+'-'+Boolean(bindSway);
    material.onBeforeCompile=shader=>{
      if(bindSway){
        bindSway(shader);
        // The canopy, occupied forks and their shadows use the same bend.
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          #ifdef USE_INSTANCING
            if(uv.x< -5.5 && uv.y>1.5 && uCrownMotion>0.){
              // Short oscillation on unoccupied Piper blades only. Both
              // sides share one hinge. Negative V is reserved for the
              // frog's leaf, which remains registered with its toe pads.
              float order=floor((uv.y+.5)*.5);
              float along=uv.y-2.*order;
              vec2 anchor=(modelMatrix*instanceMatrix[3]).xz;
              float breeze=windGust(anchor,uCrownTime);
              vec2 tip=bendInWind(anchor,uCrownTime,breeze)*along*along;
              transformed.xz+=.004*tip;
              transformed.y+=.0054*length(tip)*sin(uCrownTime*3.67+order*1.957-.94*along);
            }
            vec3 crown=transformed;
            swayCrown(crown,(modelMatrix*instanceMatrix[3]).xyz);
            transformed=crown;
          #endif
        `);
      }
      // A single shared program shades distant cutouts and close botanical
      // organs. Negative U selects plain pigment (-1), blade (-2), or petal
      // (-3), local vein coordinates (-5 to -4 and -7 to -6), or
      // the leafy moss shoots (-9 to -8), trailing stems (-11 to -10)
      // and continuous felt beneath them (-13 to -12).
      // Tangent-aligned bark begins at .5, fine sprays at 2.
      shader.uniforms.valleySun=maps?.sun??{value:new Vector3(-.53,.69,-.49).normalize()};
      shader.uniforms.valleyDay=maps?.strength??{value:1};
      shader.vertexShader='varying float organLight; uniform vec3 valleySun;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
        #include <uv_vertex>
        organLight=0.;
        if(uv.x< -1.5 || (uv.x>.125 && uv.x<1.75)){
          vec3 n=normal;
          #ifdef USE_INSTANCING
            n=mat3(instanceMatrix)*n;
          #endif
          n=mat3(modelMatrix)*n;
          organLight=dot(n,valleySun)/max(.00001,length(n));
        }
      `).replace('#include <project_vertex>',`
        #include <project_vertex>
        // An almost edge-on spray samples adjacent atlas cells. Let it
        // yield to the other sprays before it becomes a line of ink.
        if((uv.x>=0. && uv.x<.125)||uv.x>1.75){
          vec3 face=normal;
          #ifdef USE_INSTANCING
            face=mat3(instanceMatrix)*face;
          #endif
          face=mat3(viewMatrix*modelMatrix)*face;
          float edge=abs(dot(face,mvPosition.xyz))/max(1e-6,length(face)*length(mvPosition.xyz));
          organLight=uv.x>3.75?smoothstep(.102,.379,edge):smoothstep(.025,.18,edge);
        }
      `);
      shader.fragmentShader=bladeNoiseGLSL+'varying float organLight; uniform float valleyDay;\n'+shader.fragmentShader;
      let bark='';
      if(maps?.grain){
        shader.uniforms.valleyGrain={value:maps.grain};
        shader.fragmentShader='uniform sampler2D valleyGrain;\n'+shader.fragmentShader;
      }
      if(maps){
        shader.uniforms.valleyBark={value:maps.bark};
        shader.uniforms.valleyMoss={value:maps.moss};
        shader.vertexShader='varying vec3 vTimber;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
          #include <uv_vertex>
          vTimber.xy=uv.x>.4 ? uv-vec2(.5,0.) : vec2(8.*uv.x-1.,position.y*1.37+position.x*.53+position.z*.61);
          vTimber.z=1.;
        `).replace('#include <project_vertex>',`
          #include <project_vertex>
          if(uv.y>56. && uv.y<248.){
            vec3 n=normal;
            #ifdef USE_INSTANCING
              n=mat3(instanceMatrix)*n;
            #endif
            n=mat3(modelViewMatrix)*n;
            vTimber.z=abs(dot(n,mvPosition.xyz))/max(1e-6,length(n)*length(mvPosition.xyz));
          }
        `);
        shader.fragmentShader='uniform sampler2D valleyBark,valleyMoss; varying vec3 vTimber;\n'+shader.fragmentShader;
        bark=`
          if(vMapUv.x>.125 && vMapUv.x<1.75){
            float kind=floor((vTimber.y+8.)/64.);
            vec2 stem=vTimber.xy-vec2(0.,64.*kind);
            vec3 grain=texture2D(valleyBark,stem).rgb;
            vec3 moss=texture2D(valleyMoss,stem*(kind>.5?vec2(2.,8.5):vec2(1.8,1.17))).rgb;
            vec3 bark=diffuseColor.rgb*(.44+3.4*grain.g)+.14*grain;
            float cover=smoothstep(.17,.32,moss.g+.09*grain.g);
            ${maps.grain ? matureBark : ''}
            if(kind>.5&&kind<3.5){
              // Reduce contrast along a grazing silhouette. Keep the body
              // of the limb brighter than the strip that turns away.
              float rim=1.-smoothstep(.09,.84,vTimber.z);
              bark=mix(bark,bark*vec3(.67,.72,.81),rim);
            }
            if(kind>3.5){
              // Recessed sapwood. Protect the fresh ridges from the
              // creeping moss used across the outer shell.
              cover=0.;
              bark=diffuseColor.rgb*(.61+2.56*grain.g)+.021*grain;
            }
            diffuseColor.rgb=mix(bark,moss,.73*cover)*(.96+.28*valleyDay*organLight);
          }
        `;
      }
      if(!maps){
        bark=`
          if(vMapUv.x>.125 && vMapUv.x<.25){
            vec3 grain=texture2D(map,vMapUv).rgb;
            diffuseColor.rgb*=mix(vec3(1.),grain*vec3(4.,7.,12.9),.63);
          }
        `;
      }
      if(maps?.arbor){
        shader.uniforms.valleyArbor={value:maps.arbor};
        shader.fragmentShader='uniform sampler2D valleyArbor;\n'+shader.fragmentShader;
      }
      if(maps?.leaves){
        shader.uniforms.valleyLeaves={value:maps.leaves};
        shader.fragmentShader='uniform sampler2D valleyLeaves;\n'+shader.fragmentShader;
      }
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        if(vMapUv.x>=0.&&vMapUv.x<.125){
          vec4 texel=texture2D(map,vMapUv);
          diffuseColor*=texel;
          diffuseColor.a*=organLight;
          diffuseColor.rgb*=1.+.55*(1.-texel.a)/max(.45,texel.a);
        }else if(vMapUv.x>3.75){
          vec2 growth=vMapUv-vec2(4.,0.);
          ${maps?.arbor ? 'vec4 texel=texture2D(valleyArbor,growth);'
            : 'vec4 texel=texture2D(map,vec2(.002,.003)+fract(growth*4.)*vec2(.121,.244));'}
          diffuseColor*=texel;
          diffuseColor.a*=organLight;
          diffuseColor.rgb*=1.+.62*(1.-texel.a)/max(.45,texel.a);
        }else if(vMapUv.x>1.75){
          ${maps?.leaves ? 'diffuseColor*=texture2D(valleyLeaves,vMapUv-vec2(2.,0.));'
            : 'diffuseColor*=texture2D(map,vec2(.002,.003)+fract((vMapUv-vec2(2.,0.))*vec2(12.,9.))*vec2(.121,.244));'}
          diffuseColor.a*=organLight;
        }else if(vMapUv.x< -11.5){
          ${maps?.moss ? `
            vec2 bed=vMapUv+vec2(12.5,0.);
            vec3 fibre=texture2D(valleyMoss,bed*vec2(2.87,3.19)).rgb;
            vec3 fleck=texture2D(valleyMoss,vec2(bed.y,-bed.x)*7.82).rgb;
            float cover=smoothstep(.074,.32,.39*fibre.g+.61*fleck.g);
            diffuseColor.rgb*=vec3(.48,.43,.37)+vec3(.76,.9,.81)*cover;
            diffuseColor.rgb+=.043*fibre+.016*fleck;
          ` : ''}
        ${mossLeaves}
        }else if(vMapUv.x< -1.5){
          // A leaf's matte underside reflects diffuse sky. A petal
          // transmits more of the sunlight reaching its far side.
          float incidence=gl_FrontFacing?organLight:-organLight;
          if(vMapUv.x> -2.5||vMapUv.x< -3.5){
            diffuseColor.rgb*=.92+valleyDay*(.29*max(0.,incidence)+.19*abs(incidence));
            if(!gl_FrontFacing)diffuseColor.rgb=diffuseColor.rgb*vec3(.93,1.03,1.19)+vec3(.033,.041,.025);
          }else{
            diffuseColor.rgb*=.93+valleyDay*(.19*incidence+.18*abs(incidence));
          }
        }
      `).replace('#include <color_fragment>','#include <color_fragment>\n'+bark+veins);
    };
  }
  if(blend)blendModels(material,world.sampleCoverage);
  world.lightPlants(material,{leaf:.69,facets:true,grove:Boolean(bindSway)});
  return material;
}

// Branch rings mirror the bark around the stem. On an odd-sided ring the
// two points opposite the seam have the same U, stretching one column of
// the bark map across an entire face. Give that face the unused end strip.
export function wrapBark(geometry) {
  const {uv,normal,position}=geometry.attributes;
  const n=new Vector3(),q=new Vector3();
  let start=-1;
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i);
    // Each complete sleeve has two UVs on the same point. Share the
    // normal there so the bark has no vertical lighting seam.
    if(uv.getY(i)>56&&uv.getY(i)<248){
      if(u===.5)start=i;
      if(u===1.5&&start>=0&&uv.getY(i)===uv.getY(start)){
        // A wide trunk has a second seam half way around the ring.
        // Its two vertices are neighbours, unlike the first and last.
        const middle=i+1<uv.count&&uv.getX(i+1)===.5&&
          q.fromBufferAttribute(position,i).equals(n.fromBufferAttribute(position,i+1));
        const mate=middle?i+1:start;
        n.fromBufferAttribute(normal,mate).add(q.fromBufferAttribute(normal,i)).normalize();
        normal.setXYZ(mate,n.x,n.y,n.z);
        normal.setXYZ(i,n.x,n.y,n.z);
        if(middle)i++;
        else start=-1;
      }
    }
    if(i&&u>.1875&&u<.25&&u===uv.getX(i-1)&&uv.getY(i)===uv.getY(i-1))uv.setX(i,1.988/8);
  }
}

// The legacy landscape material also serves high-páramo Polylepis.
// Only montane axes carry species bands on that shared timber.
export function mountainBark(shader,grain){
  if(!grain)return '';
  shader.uniforms.valleyGrain={value:grain};
  shader.fragmentShader='uniform sampler2D valleyGrain;\n'+shader.fragmentShader;
  return `
    if(vMapUv.y>56.){
      float kind=floor((vMapUv.y+8.)/64.);
      vec2 stem=(vMapUv-vec2(0.,64.*kind))*vec2(2.,.77);
      vec3 grain=texture2D(map,stem).rgb;
      vec3 moss=texture2D(mossMap,stem*vec2(2.,7.)).rgb;
      vec3 bark;
      float cover;
      diffuseColor.rgb*=kind<1.5?vec3(.33,.081,.026):vec3(.072,.053,.037);
      ${matureBark}
      float shade=smoothstep(.47,.89,vCover+(moss.g-.14)*.78);
      vec3 felt=mix(moss,vec3(dot(moss,vec3(.3,.58,.12))),.31);
      diffuseColor.rgb=mix(bark,felt,.76*max(.57*cover,shade))*vLight*1.37;
    }else{
  `;
}
