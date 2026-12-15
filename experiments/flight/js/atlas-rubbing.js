// Rub away a sheet of tracing paper. Count swept cells instead of reading
// pixels back from the browser on each pointer move.
export function createRubbing(canvas, reduced, progress, complete) {
  const ctx=canvas.getContext('2d');
  const cover=document.createElement('canvas');
  const size=cover.width=cover.height=canvas.width=canvas.height=840;
  const top=cover.getContext('2d'), cells=new Uint8Array(24*24);
  let image, pointer, from, count, animation, busy=false;
  function draw() {
    ctx.drawImage(image,0,0,size,size);
    ctx.drawImage(cover,0,0);
  }
  function stop() {
    if(pointer!=null && canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
    pointer=from=null;
    cancelAnimationFrame(animation);
    image=null;
    busy=false;
    canvas.classList.remove('rub');
  }
  function begin(print,earned) {
    stop();
    ctx.drawImage(print,0,0,size,size);
    if(earned)return;
    image=print;
    top.globalCompositeOperation='source-over';
    top.fillStyle='#e9d7ae';top.fillRect(0,0,size,size);
    top.globalAlpha=.115;
    top.drawImage(image,0,0,size,size);
    top.globalAlpha=1;
    top.fillStyle='#80572d1a';
    for(let i=0;i<5200;i++)top.fillRect(Math.random()*size,Math.random()*size,3,1.5);
    top.strokeStyle='#84693788';top.setLineDash([7,7]);top.lineWidth=2;top.strokeRect(23,23,size-46,size-46);
    top.globalCompositeOperation='destination-out';
    cells.fill(0);count=0;
    canvas.classList.add('rub');
    draw();progress(0);
  }
  function stroke(x,y,r) {
    const grad=top.createRadialGradient(x,y,r*.66,x,y,r);
    grad.addColorStop(0,'black');grad.addColorStop(1,'transparent');
    top.fillStyle=grad;top.fillRect(x-r,y-r,r*2,r*2);
    for(let i=0;i<cells.length;i++){
      if(cells[i])continue;
      const dx=(i%24+.5)*size/24-x,dy=(Math.floor(i/24)+.5)*size/24-y;
      if(dx*dx+dy*dy < r*r*.68){cells[i]=1;count++;}
    }
  }
  function finish() {
    if(!image || busy)return;
    busy=true;
    const start=performance.now(), initial=count/(cells.length*.5);
    function sweep(time) {
      const t=reduced?1:Math.min(1,Math.max(0,(time-start)/(initial>=1?490:1350)));
      const x=t*size*1.33;
      top.beginPath();top.moveTo(0,0);top.lineTo(x,0);
      top.lineTo(x-size*.3,size);top.lineTo(0,size);top.fillStyle='black';top.fill();
      if(t<1){
        draw();
        progress(Math.min(99,Math.round(100*(initial+(1-initial)*t))));
        if(!reduced && initial<1){
          ctx.fillStyle='#fff5c48a';
          ctx.beginPath();ctx.moveTo(x-14,0);ctx.lineTo(x+2,0);ctx.lineTo(x-size*.3,size);ctx.lineTo(x-size*.3-28,size);ctx.fill();
        }
        animation=requestAnimationFrame(sweep);
      }else{
        ctx.drawImage(image,0,0,size,size);
        stop();complete();
      }
    }
    animation=requestAnimationFrame(sweep);
  }
  function paint(e) {
    if(!image || busy || pointer!==e.pointerId)return;
    const rect=canvas.getBoundingClientRect();
    const x=(e.clientX-rect.left)*size/rect.width, y=(e.clientY-rect.top)*size/rect.height;
    const dx=x-(from?.x??x),dy=y-(from?.y??y);
    const steps=Math.min(70,Math.max(1,Math.ceil(Math.hypot(dx,dy)/22)));
    for(let i=0;i<steps;i++)stroke(x-i*dx/steps,y-i*dy/steps,108);
    from={x,y};draw();
    progress(Math.min(100,Math.round(count*200/cells.length)));
    if(count*2>=cells.length)finish();
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!image || busy || pointer!=null || e.button!==0)return;
    e.preventDefault();
    pointer=e.pointerId;
    canvas.setPointerCapture(pointer);
    paint(e);
  });
  canvas.addEventListener('pointermove',paint);
  canvas.addEventListener('lostpointercapture',e=>{if(e.pointerId===pointer)pointer=from=null;});
  return {begin,finish,stop};
}
