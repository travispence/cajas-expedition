// Called inside the isolated browser after the last camera frame. Read
// texels back through the actual world-to-atlas mapping, including both
// sides of the eastern extension, rather than just checking CPU arrays.
export async function readLand(){
  const T=await import('./vendor/three.module.js');
  const {landLightGLSL}=await import('./js/terrain/daylight.js');
  const {renderer}=window.tripod;
  const {uHabitat,uHabitatSize,uLedgeField,uGroundGrid}=window.fieldLand;
  const {width,height,data}=uHabitat.value.image;
  const {x:nx,y:ny}=uHabitatSize.value;
  const {x:cx,y:cz,z:scale,w:radius}=uLedgeField.value;
  const grid=uGroundGrid.value;
  const samples=[];
  function sample(i,j,kind){
    const x=grid.z+((i+.5)/(kind?width:nx)-.5)/grid.x;
    const z=((j+.5)/(kind?height-ny:ny)-.5)/grid.y;
    const k=(i+(j+(kind?ny:0))*width)*4;
    samples.push({p:new T.Vector3(x,z,kind),expected:[...data.slice(k,k+4)]});
  }
  // Include the corners, the seam and the strongest shelf. A constant or
  // clamped result should fail even when a site is very sparsely wooded.
  for(const v of [0,.36,.71,1])for(const u of [0,.4,1]){
    sample(Math.floor(u*(nx-1)),Math.floor(v*(ny-1)),0);
    if(height>ny)sample(Math.floor(u*(width-1)),Math.floor(v*(height-ny-1)),1);
  }
  if(height>ny){
    let best=width*ny;
    for(let i=best;i<width*height;i++)if(data[4*i+2]>data[4*best+2])best=i;
    sample(best%width,Math.floor(best/width)-ny,1);
  }
  let ledge=0;
  if(radius>0){
    let best=0;
    for(let j=0;j<ny;j++)for(let i=nx;i<2*nx;i++){
      const k=(j*width+i)*4;
      if(data[k+1]>ledge){ledge=data[k+1];best=k/4;}
    }
    if(ledge>0){
      const x=cx+(best%width-nx-Math.floor(nx/2))/scale;
      const z=cz+(Math.floor(best/width)-Math.floor(ny/2))/scale;
      const f=Math.max(0,Math.min(1,(ledge/255-.015)/.565));
      samples.push({p:new T.Vector3(x,z,2),expected:[Math.round(255*.86*Math.max(f*f*(3-2*f),data[4*best+2]/255)),0,0,255]});
    }
  }
  const target=new T.WebGLRenderTarget(samples.length,1,{depthBuffer:false});
  const material=new T.ShaderMaterial({
    uniforms:{uHabitat,uHabitatSize,uLedgeField,uGroundGrid,checks:{value:samples.map(s=>s.p)}},
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform sampler2D uHabitat;
      uniform vec3 uGroundGrid,checks[${samples.length}];
      ${landLightGLSL}
      void main(){
        vec3 p=checks[int(gl_FragCoord.x)];
        vec2 uv=(p.xy-vec2(uGroundGrid.z,0.))*uGroundGrid.xy+.5;
        if(p.z<.5)gl_FragColor=terrainCover(uv);
        else if(p.z<1.5)gl_FragColor=landLight(uv);
        else gl_FragColor=vec4(ledgeShade(p.xy,vec3(0.,1.,0.),0.,0.).x,0.,0.,1.);
      }`
  });
  const scene=new T.Scene(),plane=new T.PlaneGeometry(2,2),quad=new T.Mesh(plane,material);
  quad.frustumCulled=false;
  scene.add(quad);
  const bytes=new Uint8Array(samples.length*4),previous=renderer.getRenderTarget();
  try{
    renderer.setRenderTarget(target);
    renderer.render(scene,new T.Camera());
    renderer.readRenderTargetPixels(target,0,0,samples.length,1,bytes);
  }finally{
    renderer.setRenderTarget(previous);
    target.dispose();
    plane.dispose();
    material.dispose();
  }
  const errors=samples.flatMap(({expected},i)=>expected.map((v,c)=>Math.abs(v-bytes[i*4+c])));
  const worst=Math.max(...errors);
  if(worst>1)throw Error('Land atlas readback at '+Math.floor(errors.indexOf(worst)/4)+' differed by '+worst);
  return {width,height,nx,ny,worst,checks:samples.length,radius,ledge};
}
