// Fixed centre, moving scale. Keep off-screen targets on the nearest edge,
// including when the tracked bearing crosses north.
const points=['N','NE','E','SE','S','SW','W','NW'];
const pixelsPerDegree=2.45;
export function bearingOffset(heading, bearing) {
  return ((bearing-heading)%360+540)%360-180;
}

export function createCompass(canvas) {
  const wide=matchMedia('(min-width: 1100px)');
  const context=canvas.getContext('2d');
  let lastHeading,lastOffset,visible=false;
  function show(value) {
    if(value===visible)return;
    visible=value;
    canvas.hidden=!visible;
    canvas.parentElement.classList.toggle('with-scale',visible);
  }
  return function update(heading, target, enabled) {
    show(Boolean(enabled && wide.matches && context));
    if(!visible)return;
    const centre=Math.round(heading*4)/4;
    const offset=target==null ? null : Math.round(bearingOffset(centre,target)*pixelsPerDegree);
    if(centre===lastHeading && offset===lastOffset)return;
    lastHeading=centre;
    lastOffset=offset;
    const ctx=context;
    ctx.setTransform(2,0,0,2,360,0);
    ctx.clearRect(-180,0,360,44);
    ctx.textAlign='center';
    ctx.font='600 12px system-ui, sans-serif';
    for(let tick=Math.ceil((centre-74)/5)*5;tick<centre+74;tick+=5){
      const x=Math.round((tick-centre)*pixelsPerDegree);
      const long=tick%15===0, cardinal=tick%45===0;
      ctx.globalAlpha=Math.min(1,(180-Math.abs(x))/35);
      ctx.fillStyle=cardinal?'#fff6de':long?'#dfebdb':'#adc5b7';
      if(cardinal && Math.abs(x)>34)ctx.fillText(points[(tick/45+8)%8],x,17);
      ctx.fillRect(x,23,cardinal?2:1,cardinal?10:long?7:4);
    }
    ctx.globalAlpha=1;
    ctx.fillStyle='#f7d48c';
    ctx.beginPath();
    ctx.moveTo(0,30);ctx.lineTo(-5,22);ctx.lineTo(5,22);ctx.fill();
    if(offset===null)return;
    const edge=Math.abs(offset)>161;
    const x=Math.max(-167,Math.min(167,offset));
    ctx.beginPath();
    if(edge){
      const inward=x-Math.sign(x)*9;
      ctx.moveTo(x,29);ctx.lineTo(inward,22);ctx.lineTo(inward,36);
    }else{
      ctx.moveTo(x,24);ctx.lineTo(x+6,32);
      ctx.lineTo(x,40);ctx.lineTo(x-6,32);
    }
    ctx.closePath();
    ctx.lineWidth=1.6;
    ctx.strokeStyle='#19291f';
    ctx.fill();ctx.stroke();
  };
}
