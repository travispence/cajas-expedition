// Original block-print compositions. The small cartouche uses the actual
// fitted outline, including island rings. The scenery above it is illustrative.
const dark='#123634', pine='#24574c', paper='#f4e6bd', ochre='#eaaa48';
const palettes={
  mule:['#f5b763','#cc704a','#70483c','#356053','#418b81'],
  rain:['#93bfb1','#548780','#375b64','#233f43','#438989'],
  hummingbird:['#f3bba2','#bd7b83','#68536b','#324c55','#4b7e7e'],
  road:['#f5cb78','#cf884e','#975342','#385c53','#43948a'],
  shell:['#fac775','#db7754','#8a4b4d','#3d5853','#429989'],
  tambo:['#f2ac71','#c06848','#904f44','#364f47','#48766b'],
  river:['#fcdb96','#ad9f65','#56816d','#2d5852','#62a49a'],
  birds:['#e57f60','#a54d4c','#583c52','#323747','#687883'],
  ice:['#b4d7cb','#79abae','#527888','#254958','#499194'],
};

function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function tools(ctx) {
  function path(d, fill, stroke, width=2) {
    const p=new Path2D(d);
    if(fill){ctx.fillStyle=fill; ctx.fill(p);}
    if(stroke){ctx.strokeStyle=stroke; ctx.lineWidth=width; ctx.stroke(p);}
  }
  function circle(x,y,r,color) {
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();
  }
  function line(x,y,u,v,color,width=2) {
    ctx.strokeStyle=color;ctx.lineWidth=width;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
  }
  function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
  return {path,circle,line,rect};
}

export function lakeOutline(ctx,lake,x,y,w,h,color) {
  let lo=Infinity,top=Infinity,hi=-Infinity,bottom=-Infinity;
  for(const [u,v] of lake.outline){
    lo=Math.min(lo,u);hi=Math.max(hi,u);
    bottom=Math.max(bottom,v);top=Math.min(top,v);
  }
  const scale=Math.min(w/(hi-lo),h/(bottom-top));
  ctx.beginPath();
  for(const ring of [lake.outline,...(lake.islands??[])]){
    ring.forEach(([u,v],i)=>{
      const px=x+(u-(lo+hi)*.5)*scale,py=y-(v-(top+bottom)*.5)*scale;
      if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
    });
    ctx.closePath();
  }
  ctx.fillStyle=color;ctx.fill('evenodd');
}

function backdrop(ctx,site,rand) {
  const {circle,line,rect,path}=tools(ctx);
  const [sky,far,mid,front,water]=palettes[site.motif];
  const hill=site.motif==='ice';
  const sunset=site.motif==='birds';
  const sunX=({birds:485,mule:580,shell:160,ice:556,rain:590,tambo:250})[site.motif]??202;
  const sunY=sunset?324:site.motif==='ice'?162:193;
  rect(0,0,800,640,sky);
  circle(sunX,sunY,sunset?113:77,paper);
  for(let i=0;i<35;i++){
    const x=rand()*820, y=76+rand()*212;
    line(x,y,x+20+rand()*140,y,rand()>.45?'#fff7cf73':'#783f341e',rand()*3+1);
  }
  for (let j=0;j<3;j++) {
    const yBase=225+j*76, color=[far,mid,front][j];
    const phase=rand()*6;
    let y=yBase;
    const peaks=[];
    for(let x=-42;x<=860;x+=6) {
      y=yBase+Math.cos(x*.037+phase)*18+Math.sin(phase*2+x*.015)*44+
        Math.sin(phase*3+x*.071)*6+(rand()-.5)*10;
      if(j===2)y+=64*Math.sin(Math.PI*x/800);
      peaks.push([x,y]);
    }
    ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-42,550);
    for(const [x,h] of peaks)ctx.lineTo(x,h);
    ctx.lineTo(860,550);ctx.fill();
    for (let i=1;i<peaks.length;i++) {
      const [x,h]=peaks[i];
      if(h>peaks[i-1][1] || rand()<.2)continue;
      const len=rand()*(j===0?35:93)+10;
      line(x,h+4,x-len*.7,h+len,'#fff0ba45',rand()*3+.7);
      if(rand()<.24)line(x+3,h+11,x-len*.44,h+len*.69,'#0b342943',3);
    }
    if(j===0 && hill)glacier(ctx);
  }
  path('M0 473 Q134 453 251 462 T536 455 Q648 444 800 469 V650 H0Z',water);
  for (let i=0;i<195;i++) {
    const x=rand()*800,y=470+rand()*138;
    const reflection=Math.abs(x-sunX)<rand()*110;
    rect(x,y,9+rand()*57,rand()*2+.65,reflection?paper:rand()>.5?'#fff2bf66':'#132b3555');
  }
  path('M0 489L75 505 111 523 186 534 260 564 453 575 800 500V640H0Z',dark);
  for(let i=0;i<680;i++){
    const x=rand()*800, y=518+79*Math.sin(Math.PI*x/800)+rand()*60;
    const length=8+rand()*45;
    line(x,y,x+length*(.5+rand()*.38),y-length,i%6===0?ochre:i%3===1?pine:dark,rand()*4+.9);
  }
}

function glacier(ctx) {
  const {path,line}=tools(ctx);
  path('M26 312L109 247 240 119 268 142 311 126 377 179 400 172 437 224 488 240 629 358H0Z','#335965');
  path('M89 266L241 119 268 142 311 126 377 179 398 173 461 249 377 202 393 228 288 157 283 188 232 149 164 237 179 192Z',paper);
  path('M192 302L267 176 302 195 285 167 374 226 419 337Z','#a4d7d4');
  for(let i=0;i<8;i++)line(245-5*i,216+9*i,322+9*i,243+11*i,paper,3);
}
function packMule(ctx) {
  const {path,line,circle}=tools(ctx);
  path('M121 559L429 463 638 480 798 611H0Z','#183a36');
  path('M267 341Q342 317 435 334L480 336 525 272 543 237 566 223 556 174Q578 188 583 218L599 176Q608 188 595 223L620 254 657 276 648 305 618 310 570 286 552 325 532 389 503 411 494 448 513 557 475 558 479 544 452 446 456 416 328 420 302 477 316 542 290 546 266 471 272 438Q214 389 249 355Q193 373 193 451L166 479Q182 373 207 350Q232 332 267 341Z',dark);
  path('M248 386L316 410 272 449 215 527 181 525 188 516 240 436Z M477 398L531 377 551 428 592 497 582 512 554 505 503 445Z',dark);
  path('M495 329L533 270 555 236 548 270 516 336Z M600 247L619 263 607 279 577 259Z',pine);
  circle(599,251,4.5,paper);
  path('M567 229L549 282L617 295 635 270 M547 285 Q520 362 443 346',null,ochre,5);
  path('M295 279L451 267 473 346 448 399 294 390 274 337Z','#b64a2f',dark,8);
  path('M275 302L308 290 321 250 394 236 409 247 435 241 481 295 465 331 285 338Z',ochre,dark,8);
  for(let j=0;j<5;j++)line(303+j*34,305-j*2,319+j*32,323-j*2,paper,4);
  path('M313 290L335 390 M414 257L410 391 M294 357L450 364',null,paper,6);
}

function causeway(ctx) {
  const {path,line}=tools(ctx);
  function stone(t,across) {
    const x=410+115*Math.sin(t*6.1);
    return [x+across*(7+t*t*235),345+282*t*t+3*Math.cos(t*13+across)];
  }
  const rows=16;
  for(let i=0;i<rows;i++){
    const v=i/rows, u=(i+1)/rows;
    const seam=i%2?.18:0;
    const corners=[-1,-.85,-.46+seam,-.1+seam,.34+seam,.85,1];
    for(let j=1;j<corners.length;j++){
      const a=corners[j-1],b=corners[j];
      const points=[stone(v,a),stone(v,b),stone(u,b),stone(u,a)];
      path('M'+points.join('L')+'Z',j===1||j===6?ochre:(j+i)%4?paper:'#d5ae6b',dark,.9+u*2.6);
    }
  }
  path('M43 505L147 371 209 340 189 452 224 521ZM572 499L590 411 667 371 711 447 734 532Z',dark);
  path('M60 493L147 371 209 340 135 430ZM591 414L667 372 633 428 597 456Z',pine);
}
function shell(ctx) {
  const {path,line,circle}=tools(ctx);
  ctx.save();ctx.translate(392,493);ctx.rotate(-.18);
  path('M-95 3L-72 -52Q-241 -139 -162 -260 Q-50 -380 131 -294 Q282 -177 64 -53 L96 3Z','#bd482a',dark,11);
  for(let j=-8;j<=8;j++){
    const a=j*.151;
    const x=190*Math.sin(a), y=-75-235*Math.cos(a);
    const dx=27*Math.sin(a),dy=-45*Math.cos(a);
    const p='M0 -19 Q'+(x*1.1)+' '+(y*.48)+' '+x+' '+y;
    path(p,null,j%3?'#832f28':'#852f21',12);
    path(p,null,j%3?'#ed7838':ochre,6);
    for(let k=0;k<3;k++){
      const f=1-k*.205,u=x*f*(1+.15*k),v=y*f;
      if((j*k)%4===1)continue;
      line(u,v,u+dx*f,v+dy*f, dark,6);
      line(u+3,v-3,u+dx*f+3,v+dy*f-3, paper,3);
    }
  }
  path('M-71 -28Q-25 -6 67 -30L89 -1H-87Z',ochre);
  circle(-4,-31,10,paper);
  ctx.restore();
}

function wayStation(ctx) {
  const {path,line,rect}=tools(ctx);
  path('M0 575L215 425 564 410 800 536V617H0Z',pine);
  path('M132 471V333L248 245 366 338V492ZM366 338L635 328 629 470 366 492Z',ochre,dark,7);
  path('M366 338L635 328 629 470 366 492Z','#a74d30');
  for(let j=0;j<7;j++){
    line(134,338+j*20,364,355+j*20,'#814a2e',3);
    line(366,353+j*20,629,335+j*20,dark,3);
    for(let k=0;k<5;k++)line(147+k*44+(j%2)*23,340+j*20+k*3,145+k*44+(j%2)*23,360+j*20+k*3,'#814a2e',3);
    for(let k=0;k<5;k++)line(383+k*48+(j%2)*21,355+j*20-k*4,382+k*48+(j%2)*21,375+j*20-k*4,dark,3);
  }
  path('M81 354L228 204 516 195 697 339 373 359 236 239 117 359Z',dark);
  path('M246 217L516 205 664 327 387 341Z','#915131');
  for(let j=0;j<29;j++)line(251+j*9.1,217-j*.37,389+j*9.3,341-j*.48,j%2?ochre:dark,j%3===0?4:2);
  path('M201 484L213 369 281 374 292 494Z',dark);
  rect(467,378,48,57,dark);rect(560,368,40,58,dark);
  path('M230 492L285 493 423 600 41 609Z',ochre);
}

function storm(ctx,rand) {
  const {path,line,rect}=tools(ctx);
  path('M37 207Q38 123 135 139Q191 70 265 119Q377 41 435 133Q568 106 590 204Q660 192 680 241H36Z',dark);
  path('M76 180Q121 139 154 164Q227 97 288 135Q383 84 410 143Q316 121 284 159Q243 127 182 176Z',pine);
  for(let i=0;i<87;i++){
    const x=67+rand()*591,y=225+rand()*170;
    line(x,y,x-11,y+rand()*41+14,paper,rand()*2+1);
  }
  const layers=['#edd193','#863928','#c87342','#744d38',dark,'#eaaf62'];
  for(let i=0;i<21;i++){
    const y=486+i*7;
    path('M0 '+y+'q180 32 375 0t435 -5v17q-220 -27 -435 6t-375 0Z',layers[i%6]);
  }
  rect(20,473,760,3,paper);
}

function metaltail(ctx) {
  const {path,line,circle}=tools(ctx);
  path('M354 291Q225 245 158 98Q276 105 415 271Z','#295b56',dark,9);
  path('M440 313Q463 236 601 210 Q688 200 722 114Q676 273 477 348Z',dark);
  path('M381 309Q475 214 675 151Q549 289 458 326Z',pine);
  for(let i=0;i<7;i++)line(389+i*11,292+i*6,658-i*14,165+i*19,i%2?paper:'#71b798',4);
  path('M441 355L660 467 641 484 426 383 602 503 566 514 404 392Z',dark);
  path('M169 346L278 266C295 192 371 200 393 263L485 330 480 372 538 434Q331 410 303 300Z',dark);
  path('M287 260Q325 197 371 244L383 265 345 248Z','#6db197');
  path('M317 303Q375 305 393 265L475 366 496 408Q354 375 317 303Z','#66a98a');
  path('M315 267Q362 281 385 258Q396 334 367 343Q333 332 315 267Z','#a2639a');
  for(let i=0;i<9;i++)line(331+i*6,283,338+i*5,291+i%3*6,'#f4bcc2',4);
  circle(313,249,9,paper);circle(312,248,6,dark);
  for(let i=0;i<3;i++){
    const x=92+i*41,y=361+i*84;
    path('M'+(x-14)+' 620Q'+(x-37)+' '+(y+40)+' '+x+' '+y,null,pine,11);
    for(let j=0;j<10;j++){
      const a=j*.65;
      line(x,y,x+Math.cos(a)*39,y+Math.sin(a)*33,'#be4028',17);
      line(x,y,x+Math.cos(a)*33,y+Math.sin(a)*28,ochre,6);
    }
    circle(x,y,12,dark);
  }
}

function river(ctx) {
  const {path,line}=tools(ctx);
  path('M0 433L244 344 401 310 550 402 797 342 799 612H0Z',pine);
  path('M402 310C679 391 156 366 287 453C410 530 870 468 281 628H96C646 478 364 526 241 451C109 367 648 383 402 310Z',paper);
  path('M443 337C555 371 170 395 273 447C382 519 804 470 204 620H132C710 470 385 533 256 448C131 375 572 373 443 337Z','#58ada7');
  path('M0 360L53 269 154 352 207 341 279 367 99 435 99 566 0 604Z M800 336L665 354 464 459 586 485 698 601H800Z',dark);
  for(let i=0;i<46;i++)line(689-i*1.9,383+i*2,799,340+i*3,i%3?pine:ochre,2);
}

function flock(ctx) {
  const {path,line}=tools(ctx);
  for(const [x,y,s] of [[264,246,.95],[460,174,.34],[557,257,.46],[640,324,.23],[110,168,.21]]){
    ctx.save();ctx.translate(x,y);ctx.scale(s,s);
    path('M-158 -96Q-61 -76 -23 -15L4 -8 48 -29 83 -28 98 -21 63 -16 28 4 -34 19 -111 47 -78 11 -95 -3 -53 -8Q-82 -45 -158 -96Z',dark);
    path('M-48 5Q-101 41 -191 147Q-65 114 12 3Z',dark);
    path('M-126 -74L-55 -37 -20 -7 -43 -17Z M-145 117L-69 52 -44 50Z',paper);
    for(let j=0;j<7;j++)line(-131+j*7,108-j*3,-166+j*9,135-j*4,dark,6);
    ctx.restore();
  }
  path('M227 480L267 456 305 461 361 431 432 449 467 471 521 480Z',dark);
  line(231,490,518,490,paper,3);
}

function wornPaper(ctx,rand) {
  const image=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height),pixels=image.data;
  for(let i=0;i<pixels.length;i+=4) {
    const n=(rand()-.5)*21;
    pixels[i]+=n; pixels[i+1]+=n; pixels[i+2]+=n;
  }
  ctx.putImageData(image,0,0);
  const {rect}=tools(ctx);
  for(let i=0;i<3300;i++)rect(rand()*800,rand()*800,rand()*3+1,rand()*2,i%3?'#fff5d257':'#5336213f');
}

export function makePrint(site,number,lake) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1200;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const rand=randomSource(site.lakeId);
  const {rect,line,circle}=tools(ctx);
  ctx.scale(1.5,1.5);
  ctx.lineJoin='round';ctx.lineCap='round';
  rect(0,0,800,800,paper);
  ctx.strokeStyle=dark;ctx.lineWidth=3;ctx.strokeRect(22,22,756,756);
  ctx.save();
  ctx.beginPath();ctx.rect(36,36,728,564);ctx.clip();
  backdrop(ctx,site,rand);
  const subjects={mule:packMule, rain:storm, hummingbird:metaltail, road:causeway,
    shell, tambo:wayStation, river, birds:flock};
  subjects[site.motif]?.(ctx,rand);
  ctx.restore();
  ctx.fillStyle=dark;ctx.textAlign='center';
  ctx.font='bold 19px Georgia, serif';ctx.letterSpacing='4px';
  ctx.fillText('C A J A S    /    E C U A D O R',400,644,456);
  ctx.letterSpacing='0px';ctx.font='bold 50px Georgia, serif';
  ctx.fillText(site.name,400,705,462);
  ctx.font='20px Georgia, serif';
  ctx.fillText(site.title,400,743,456);
  circle(102,686,50,site.ink);circle(102,686,45,paper);circle(102,686,42,site.ink);
  ctx.fillStyle=paper;ctx.font='bold 42px Georgia, serif';
  ctx.fillText(String(number).padStart(2,'0'),102,699);
  line(652,625,748,625,dark);line(652,748,748,748,dark);
  lakeOutline(ctx,lake,700,686,98,96,site.ink);
  wornPaper(ctx,rand);
  return canvas;
}

export function savePrint(canvas,name){
  canvas.toBlob(blob=>{
    if(!blob)return;
    const link=document.createElement('a');
    const url=URL.createObjectURL(blob);
    link.href=url;link.download='Cajas-'+name+'.png';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  },'image/png');
}
