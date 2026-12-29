// The field camera verifies sight by comparing two real exposures of
// one instant. For an already visible subject do the hidden exposure
// first and use the normal draw for the second. Both can stay on the GPU
// until a small pair of thumbnails is available. The shutter, deliberate
// angle selection and initial acquisition retain the full synchronous test.
import {
  FramebufferTexture, LinearFilter, Mesh, NoBlending, OrthographicCamera,
  PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget,
} from '../vendor/three.module.js';
import {hideSubject,visibleSubject} from './photo-wildlife.js';

export function finderCrop(canvas,frame){
  const left=Math.round(frame.x*canvas.width);
  const right=Math.round((frame.x+frame.width)*canvas.width);
  const top=Math.round(frame.y*canvas.height);
  const bottom=Math.round((frame.y+frame.height)*canvas.height);
  const width=right-left,height=bottom-top;
  if(!(left>=0&&top>=0&&right<=canvas.width&&bottom<=canvas.height&&width>=4&&height>=4))return;
  const scale=Math.min(1,240/Math.max(width,height));
  return {x:left,y:canvas.height-bottom,width,height,w:Math.max(1,Math.round(width*scale)),h:Math.max(1,Math.round(height*scale))};
}

export function meterReading(candidate,pixels,w,h){
  const preview={};
  const n=4*w*h;
  const ready=!!visibleSubject(pixels.subarray(n),pixels.subarray(0,n),w,h,candidate.area,preview);
  return preview.bounds?{...candidate,ready,...preview}:null;
}

export function createCameraMeter(renderer){
  if(!renderer.isWebGLRenderer||!renderer.readRenderTargetPixelsAsync)return;
  const target=new WebGLRenderTarget(1,1,{depthBuffer:false});
  const position=new Vector2();
  const stage=new Scene();
  const lens=new OrthographicCamera(-1,1,1,-1,0,1);
  const image={value:null};
  const material=new ShaderMaterial({
    uniforms:{image},depthTest:false,depthWrite:false,blending:NoBlending,toneMapped:false,
    vertexShader:`varying vec2 at;
      void main(){at=vec2(uv.x,1.-uv.y);gl_Position=vec4(position.xy,0.,1.);}`,
    // Framebuffer bytes have already passed through the display transform.
    fragmentShader:`uniform sampler2D image; varying vec2 at;
      void main(){gl_FragColor=texture2D(image,at);}`,
  });
  const plane=new PlaneGeometry(2,2);
  const mesh=new Mesh(plane,material);
  mesh.frustumCulled=false;
  stage.add(mesh);
  let busy=false,disposeAfterRead=false,pixels;
  function sample({w,h},second){
    const reset=renderer.info.autoReset,clear=renderer.autoClear;
    try{
      renderer.copyFramebufferToTexture(image.value,position);
      renderer.info.autoReset=false;
      renderer.autoClear=false;
      target.viewport.set(0,second?h:0,w,h);
      renderer.setRenderTarget(target);
      renderer.render(stage,lens);
    }finally{
      renderer.setRenderTarget(null);
      renderer.info.autoReset=reset;
      renderer.autoClear=clear;
    }
  }
  function start(candidate,frame,redraw){
    if(busy||renderer.getRenderTarget()||renderer.xr?.isPresenting)return;
    const crop=finderCrop(renderer.domElement,frame);
    // Leave large displays on the original path if the extra texture
    // would be bigger than the high-resolution optical colour buffer.
    if(!crop||crop.width*crop.height>2400000)return;
    const {x,y,width,height,w,h}=crop;
    const old=image.value;
    if(!old||old.image.width!==width||old.image.height!==height){
      old?.dispose();
      const texture=new FramebufferTexture(width,height);
      texture.magFilter=texture.minFilter=LinearFilter;
      image.value=texture;
      target.setSize(w,h*2);
      pixels=new Uint8Array(w*h*8);
    }
    position.set(x,y);
    const restore=hideSubject(candidate.subject);
    if(!restore)return;
    try{
      redraw();
      sample(crop,false);
    }finally{
      restore();
    }
    return async()=>{
      busy=true;
      try{
        sample(crop,true);
        await renderer.readRenderTargetPixelsAsync(target,0,0,w,h*2,pixels);
        return meterReading(candidate,pixels,w,h);
      }finally{
        busy=false;
        if(disposeAfterRead)dispose();
      }
    };
  }
  function dispose(){
    if(busy){disposeAfterRead=true;return;}
    target.dispose();image.value?.dispose();plane.dispose();material.dispose();
  }
  return {start,dispose};
}

