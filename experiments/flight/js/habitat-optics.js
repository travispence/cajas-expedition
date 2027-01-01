import * as T from '../vendor/three.module.js';

// A small depth-aware lens, allocated only while studying a patch. Blur the
// background at half resolution, then composite at native resolution so a
// bill or a reed stays sharp right up to its silhouette. Inverse view depth
// is affine in depth-buffer space, including an off-axis phone composition.
export function createHabitatOptics(renderer){
  if(renderer.isSoftwareRenderer || !renderer.extensions?.has('EXT_color_buffer_float'))return;
  const opts={type:T.HalfFloatType};
  const view=new T.WebGLRenderTarget(1,1,opts);
  // Thin filaments and leading edges need coverage samples in the offscreen
  // target too. Bound the extra storage on large, high-density screens.
  view.samples=renderer.domElement.width*renderer.domElement.height<=1850000?Math.min(renderer.capabilities.maxSamples,4):0;
  view.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
  const soft=new T.WebGLRenderTarget(1,1,{...opts,depthBuffer:false});
  const size=new T.Vector2();
  const uniforms={
    pixels:{value:view.texture},depthMap:{value:view.depthTexture},line:{value:soft.texture},
    aperture:{value:1},optical:{value:new T.Vector3()},stepSize:{value:new T.Vector2()},
  };
  const screen=new T.Scene(), flat=new T.OrthographicCamera(-1,1,1,-1,0,1);
  function pass(final){
    return new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms,
      vertexShader:`varying vec2 coord;
        void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`
        uniform sampler2D pixels, depthMap, line;
        uniform float aperture;
        uniform vec3 optical;
        uniform vec2 stepSize;
        varying vec2 coord;
        float blur(vec2 point){
          float relative=optical.x*(1.-texture2D(depthMap,point).x)+optical.y;
          return smoothstep(optical.z*.52,optical.z,abs(relative-1.));
        }
        void main(){
          float amount=blur(coord);
          vec3 sum=vec3(0.);
          float weight=0.;
          for(int i=-6;i<=6;i++){
            float k=float(i)/6.;
            vec2 p=coord+stepSize*k;
            float a=(1.-.78*k*k)*mix(.012,1.,blur(p));
            sum+=texture2D(${final?'line':'pixels'},p).rgb*a;
            weight+=a;
          }
          gl_FragColor=vec4(sum/weight,1.);
          ${final?`
          gl_FragColor.rgb=mix(texture2D(pixels,coord).rgb,gl_FragColor.rgb,amount*aperture);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>`:''}
        }`,
    });
  }
  const across=pass(false), down=pass(true);
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),across);
  quad.frustumCulled=false;
  screen.add(quad);
  // The first render into the linear colour target needs its own shader
  // variants. Start just the visible set while Auto still has headroom.
  // The 1 × 1 target selects the right variants without drawing the view.
  let prepared=false;
  const started=new WeakSet();
  function prepare(scene,camera){
    if(prepared || !renderer.compile || !renderer.extensions.has('KHR_parallel_shader_compile'))return;
    const list=renderer.renderLists?.get(scene,0);
    if(!list)return;
    const batch=new T.Group();
    // Borrow the last frame's drawables for compilation only. Calling
    // add() would take them away from their actual scene parents.
    const visible=new Set();
    for(const pass of [list.opaque,list.transmissive,list.transparent]){
      for(const item of pass)visible.add(item.object);
    }
    // Auto samples about five more times before promotion. Spread the
    // queue over three readings so a whole lake needn't link at once.
    const limit=Math.ceil(visible.size/3);
    for(const object of visible){
      if(started.has(object))continue;
      batch.children.push(object);
      if(batch.children.length>=limit)break;
    }
    if(!batch.children.length)return;
    const previous=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(view);
      renderer.compile(batch,camera,scene);
      for(const object of batch.children)started.add(object);
    }finally{
      renderer.setRenderTarget(previous);
    }
  }
  function draw(scene,camera,focus,band,aperture=1){
    prepared=true;
    uniforms.aperture.value=aperture;
    renderer.getDrawingBufferSize(size);
    const w=size.x,h=size.y;
    view.setSize(w,h);
    soft.setSize(Math.ceil(w/2),Math.ceil(h/2));
    const radius=Math.min(13,Math.max(5,h*.013));
    uniforms.optical.value.set(focus*(1/camera.near-1/camera.far),focus/camera.far,band);
    const previous=renderer.getRenderTarget();
    const info=renderer.info;
    const reset=info.autoReset;
    try{
      renderer.setRenderTarget(view);
      renderer.render(scene,camera);
      info.autoReset=false;
      renderer.setRenderTarget(soft);
      uniforms.stepSize.value.set(radius/w,0);
      quad.material=across;
      renderer.render(screen,flat);
      renderer.setRenderTarget(previous);
      uniforms.stepSize.value.set(0,radius/h);
      quad.material=down;
      renderer.render(screen,flat);
    }finally{
      info.autoReset=reset;
      renderer.setRenderTarget(previous);
    }
  }
  function dispose(){
    view.dispose();soft.dispose();quad.geometry.dispose();across.dispose();down.dispose();
  }
  return {draw,prepare,dispose};
}
