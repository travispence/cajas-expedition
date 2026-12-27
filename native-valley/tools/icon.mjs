// Render the same twin-peak emblem as the player's HUD at each macOS size.
import {createCanvas} from '@napi-rs/canvas';
import {mkdir,writeFile} from 'node:fs/promises';
const dir='cache/Valley.iconset';
await mkdir(dir,{recursive:true});
for(const size of [16,32,128,256,512]){
  for(const density of [1,2]){
    const dim=size*density;
    const canvas=createCanvas(dim,dim),g=canvas.getContext('2d');
    g.scale(dim/512,dim/512);
    g.beginPath();g.roundRect(33,33,446,446,102);
    g.fillStyle='#0b2528';g.fill();g.clip();
    const sky=g.createLinearGradient(0,32,0,414);
    sky.addColorStop(0,'#234b4c');sky.addColorStop(1,'#071d24');
    g.fillStyle=sky;g.fillRect(0,0,512,512);
    g.beginPath();g.arc(331,178,46,0,Math.PI*2);g.fillStyle='#ffd084';g.fill();
    function fill(path,shade){
      g.beginPath();path.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
      g.closePath();g.fillStyle=shade;g.fill();
    }
    fill([[7,339],[211,131],[300,253],[335,193],[508,334],[512,457],[0,482]],'#133331');
    fill([[7,363],[154,303],[275,339],[385,272],[512,341],[512,496],[0,506]],'#2f6156');
    fill([[0,314],[157,355],[412,358],[356,374],[176,383],[270,398],[414,415],[448,444],[394,497],[121,495],[65,442],[102,407],[176,393],[83,378],[0,370]],'#8fceb7');
    fill([[0,320],[97,345],[160,365],[113,380],[266,398],[166,410],[56,431],[148,445],[334,487],[0,510]],'#0a292c');
    fill([[512,298],[420,341],[302,358],[439,357],[304,380],[259,386],[342,390],[456,413],[324,423],[247,445],[366,486],[512,510]],'#0b292b');
    g.beginPath();g.moveTo(83,323);g.lineTo(205,132);g.lineTo(331,323);
    g.moveTo(267,226);g.lineTo(311,173);g.lineTo(424,323);
    g.moveTo(153,323);g.lineTo(205,241);g.lineTo(262,323);
    g.lineJoin='round';g.lineCap='round';g.strokeStyle='#ffdc93';g.lineWidth=dim<40?22:15;g.stroke();
    const name='icon_'+size+'x'+size+(density===2?'@2x':'')+'.png';
    await writeFile(dir+'/'+name,canvas.toBuffer('image/png'));
  }
}
