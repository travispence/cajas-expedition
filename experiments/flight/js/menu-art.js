// Small original panoramas for the game guide. Each is a woodcut-style
// view of the same valley with a different subject in the foreground.
const colours = {
  hike:['#f2bd6f','#c6764c','#955240','#34584d','#3a857c','#102e2c'],
  condor:['#f5cf82','#cf7e55','#955243','#26564e','#38766f','#142f30'],
  metaltail:['#f5c476','#c47b53','#985454','#315950','#3b887a','#0d302e'],
  camera:['#f5d196','#c08459','#836451','#3f6856','#4c9186','#173938'],
  atlas:['#efd88e','#cc844e','#804244','#26574d','#26837e','#102f31'],
  wildlife:['#f19b70','#bf6759','#744550','#355a52','#52867b','#162f32'],
  river:['#accfc5','#6e9796','#345e68','#314d42','#428f94','#0e2e35'],
  sky:['#103340','#4c7376','#2d565e','#173b3e','#214c58','#0a252c'],
};
const paper='#fff0c6',gold='#f3c565',red='#c55430';
const path=(d,fill,more='')=>'<path d="'+d+'" fill="'+fill+'" '+more+'/>';
const line=(d,stroke,width=2,more='')=>path(d,'none','stroke="'+stroke+'" stroke-width="'+width+'" '+more);
const circle=(x,y,r,fill)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"/>';
const group=(transform,content,cls='')=>'<g transform="'+transform+'" class="'+cls+'">'+content+'</g>';
const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const sin=Math.sin, round=Math.round;

function condor(ink) {
  const wing=path('M0 12Q-37-2-93 9L-150 2 -197 -6 -211 -18 -207 -22 -165 -17 -219 -35 -214 -40 -164 -29 -213 -54 -208 -58 -156 -40 -198 -68 -192 -71 -145 -49 -173 -75 -166 -76 -130 -54 -100 -45 -64 -42Q-26-41 0-22Z',ink)
    +path('M-23-24Q-51-37-96-35L-139-49 -129-34 -110-24 -74-18 -35-13Z',paper)
    +repeat(11,i=>line('M'+(-42-i*10)+' '+(-12-i*1.2)+'l-9 22','#4a5b50',1.2));
  return group('translate(380 125) rotate(-8)',wing+group('scale(-1 1)',wing)+
    path('M-9 14 -23 38 -9 39 0 36 11 39 24 37 9 12Z',ink)+
    path('M-18-9Q-14-35 0-35T18-9Q14 21 1 27Q-14 21-18-9',ink)+
    path('M-17-19Q-13-39 0-37L15-30 17-18Q0-25-17-19',paper)+
    path('M-9-34Q-7-47 5-44L15-36 11-32 -6-31',red)+
    path('M10-40Q23-39 18-29L8-35',paper)+circle(5,-39,2,ink));
}
function windRose(ink) {
  const points=repeat(8,i=>group('rotate('+i*45+')',path('M0 0 L-13 -14 0 '+(i%2?-42:-69)+'Z',i%2?'#5fbbac':paper)+
    path('M0 0 12-14 0 '+(i%2?-42:-69)+'Z',i%2?'#27807c':red)));
  return group('translate(437 133) rotate(8)',
    line('M0 0V136',ink,13)+line('M-3 0V133',gold,3)+
    path('M-8 28Q-68 88 -110 57L-99 79 -121 86Q-60 118 -4 47',red)+
    path('M-9 28Q-41 97-85 97L-71 107 -79 120Q-22 110 0 45',gold)+
    circle(0,0,57,ink)+circle(0,0,54,gold)+circle(0,0,50,ink)+points+circle(0,0,10,gold)+circle(0,0,6,ink));
}
function hiker(ink) {
  return group('translate(369 187) scale(1.04)',
    path('M-17 9 -22 37 -38 67 -28 69 -8 43 3 27 19 66 35 66 19 60 16 35 13 6Z',ink)+
    path('M-18 18 -23 0 -17 -33 -4 -48 14 -38 22 -5 35 -9 38-4 19 6 12-6 13 16Z',red)+
    path('M5-40 17-43 21-52 30-53 21-58Q20-70 8-70L-2-66 -3-57 -9-53 -1-52',ink)+
    path('M-8-55 26-56 19-61 -3-60',gold)+path('M-2-43 13-33 19-39 13-45',paper)+
    path('M-14-43 -22-38 -30-7 -29 8 -4 12 3-14 3-35 -4-42',ink)+
    path('M-19-33 -25-13 -10-9 -5-29',gold)+line('M-24-3 -5 1',paper,2)+
    line('M37-15 47 65',ink,3)+circle(37,-6,4,ink)+path('M-38 64 -40 72 -19 72 -29 65',ink));
}
function teal(ink){
  const body=path('M-84 9 -59 7Q-30 -21 15 -6L31 -5Q23-17 28-36Q38-60 60-47L70-37 93-31 90-27 68-26Q61-16 58-14Q83 9 49 23L-30 23Z',ink);
  return group('translate(378 193)',line('M-135 27h198m-175 7h97m36-3h95',paper,2)+body+
    path('M-57 5Q-19-14 27 3L4 14 -25 17Z','#82b4a0')+
    path('M-30 2 15 4 -1 10 -26 9',paper)+path('M25-5Q57 0 52-22L64-26Q59-10 70-4L68 10Q42 21 25-5','#d39a56')+
    path('M32-41Q47-57 66-39L54-40 36-32',paper)+circle(54,-37,2.4,gold)+line('M70-32l19 2',gold,3));
}
function butterfly(ink) {
  const wing=path('M0-5Q-24-55-73-55Q-93-52-65-12L-39 9Q-65 24-44 44Q-19 53 0 12Z',ink)+
    path('M-8-6Q-35-41-67-46L-53-23 -21 1 -52-12 -42 1 -13 8Z','#f19734')+
    path('M-13 12 -34 15Q-53 26-34 34Q-23 34-13 12','#da6024')+
    circle(-35,24,4,paper)+circle(-68,-35,3,paper)+circle(-63,-26,2.8,paper)+line('M0 0Q-6-22-16-27',ink);
  return group('translate(400 126) rotate(-14)',wing+group('scale(-1 1)',wing)+line('M0-10V26',ink,6),'guide-butterfly');
}
// Fixed seed keeps the grain and individual reed blades still as pages turn.
export function landscape(kind) {
  const [sky,far,mid,bank,water,ink]=colours[kind];
  let seed=214;
  const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  const night=kind==='sky',stream=kind==='river';
  function ridge(n,y,amp,fill){
    const pts=[];
    for(let x=-20;x<750;x+=10)pts.push([x,round(y+amp*(.64*sin(x*.017+n)+.34*sin(x*.045-n)+rnd()*.16)
      +Math.max(0,1-Math.abs(x-390)/155)*25)]);
    const edges=pts.map(p=>p.join(' ')).join('L');
    return path('M'+edges+'V321H-20Z',fill)+pts.map(([x,y],i)=>i&&y<pts[i-1][1]?
      path('M'+x+' '+(y+2)+'l-'+round(5+rnd()*36)+' '+round(9+rnd()*36)+' 9 -5',paper,'opacity=".17"'):'').join('');
  }
  function tuft(x,y,s){
    return group('translate('+x+' '+y+') scale('+s+')',
      repeat(12,i=>path('M0 0Q'+round((i-6)*2)+' -27 '+round((i-6)*7)+' -'+round(rnd()*46+18)+'L5 0',i%4?'#20483b':'#9c9b51')));
  }
  let drawing=path('M0 0H720V306H0Z',sky);
  if(night){
    drawing+=path('M80 199Q360 20 490-30H722Q356 59 194 251','#8dc5c2','opacity=".26"');
    drawing+=repeat(430,()=>circle(round(rnd()*720),round(rnd()*204),rnd()>.92?1.7:.78,paper));
    drawing+=path('M247 129 294 94 326 82 332 64 375 57 416 29 448 16 440 36 413 49 407 76 362 99 363 124 343 99 292 119 274 138',ink);
    drawing+=line('M249 118 313 90 346 70 396 62 419 37 439 28',gold,1.7,'stroke-dasharray="4 5"');
    drawing+=[[249,118],[313,90],[346,70],[396,62],[419,37],[439,28]].map(([x,y])=>circle(x,y,3,gold)).join('');
  }else{
    drawing+=circle(512,87,61,paper);
    drawing+=repeat(44,()=>path('M'+round(rnd()*720)+' '+round(rnd()*130)+'h'+round(24+rnd()*114)+'v2Z',paper,'opacity=".32"'));
  }
  drawing+=ridge(1,112,41,far)+ridge(4,140,39,mid)+ridge(2,169,26,bank);
  drawing+=path('M0 188L720 181V312H0Z',water);
  drawing+=repeat(98,()=>line('M'+round(rnd()*720)+' '+round(188+rnd()*108)+'h'+round(6+rnd()*77),paper,1,'opacity=".3"'));
  drawing+=path('M0 170 234 205 73 209 303 236 220 243 429 271 489 263 605 254 720 185V307H0Z',bank);
  if(kind==='hike'){
    drawing+=path('M0 185 250 209 365 211 420 224 644 235 720 221V314H0Z','#898b4e');
    drawing+=path('M210 205 415 222 337 230 456 251 309 261 386 311H522L376 266 508 255 371 230 447 223Z',paper);
    drawing+=hiker(ink);
  }else if(kind==='condor'){
    drawing+=line('M185 204C40 206 80 149 173 162S243 211 138 186 100 120 176 123 237 157 151 138 136 91 185 96',paper,2.5,'class="guide-wind" stroke-dasharray="9 8"');
    drawing+=condor(ink);
  }else if(kind==='river'){
    drawing+=path('M260 185H383L556 209 421 233 514 254 682 315H118L347 260 271 218 448 205Z',water);
    drawing+=repeat(31,i=>line('M'+round(230+rnd()*180)+' '+round(230+rnd()*85)+'q21 -10 52 -4',paper,1.6,'opacity=".64"'));
    drawing+=repeat(5,i=>group('translate('+(199+i*78)+' '+(270-6*i)+')',path('M-30 0 -24-19 3-25 21-21 32-4 21 4 -21 6',ink)+path('M-24-19 3-25 21-21 5-10 -13-11','#769483')));
    drawing+=path('M300 215Q304 194 347 201Q340 219 300 215',gold,'class="guide-leaf"');
    drawing+=repeat(56,()=>line('M'+round(rnd()*720)+' '+round(rnd()*155)+'l-8 16',paper,1.6,'opacity=".54"'));
  }else if(kind==='metaltail'){
    drawing+=path('M225 311Q233 206 239 142L258 139 262 311',ink);
    drawing+=repeat(6,j=>group('translate(247 '+(204-j*31)+') scale('+(1-j*.084)+')',
      path('M0 32Q-52 42-66 16L-37 20 -72 -6 -38 1 -42 -23 0 -12 38 -23 33 1 69 -6 47 18 58 14Q22 42 0 32',paper)+
      path('M-45 1Q-6 17 39 0L18 20 4 12 -7 24Z','#c89957')+
      (j%2===1?path('M21 17 49 -19 53 -8 76 -13 61 1 72 13 39 9','#137774'):'')));
    drawing+=path('M401 131Q429 83 537 30Q512 88 458 136L431 155',ink)+
      path('M365 128Q386 95 419 121L456 145 533 195 503 197 569 244 525 233 538 253 477 201Q390 197 375 143L289 128Z',ink)+
      path('M381 145 418 141 402 163 389 161','#b8656d')+circle(386,128,5,paper)+circle(385,128,2.8,ink)+
      path('M408 141Q456 109 577 106Q550 130 485 140L554 134Q504 170 421 160Z','#216459')+
      repeat(4,i=>line('M427 148L'+(554-19*i)+' '+(113+12*i),gold,1.7))+
      path('M406 166Q437 181 475 183L496 195Q438 192 406 166',paper);
  }else if(kind==='camera'){
    drawing+=teal(ink);
    drawing+=line('M272 146V117H308M449 117H486V146M272 203V234H308M449 234H486V203',paper,4);
    drawing+=circle(498,119,5,red);
  }else if(kind==='atlas')drawing+=windRose(ink);
  else if(kind==='wildlife')drawing+=butterfly(ink);
  drawing+=path('M0 238 66 245 161 273 214 314H0ZM534 313 627 272 720 224V314Z',ink);
  drawing+=repeat(22,i=>tuft(round(i%2?21+rnd()*148:720-rnd()*147),round(294+rnd()*38),.75+rnd()*1.13));
  return '<svg aria-hidden="true" viewBox="0 0 720 306" preserveAspectRatio="xMidYMid slice">'+drawing+'</svg>';
}
