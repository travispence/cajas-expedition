const el=id=>document.getElementById(id);
const svgNS='http://www.w3.org/2000/svg';
function svg(tag,attrs={},text){
  const n=document.createElementNS(svgNS,tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  if(text!==undefined)n.textContent=text;
  return n;
}
function path(points){return points.map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' ');}
function link(id,label){
  const a=document.createElement('a');a.href='#'+id;a.textContent=label;return a;
}
const m=n=>n.toLocaleString('en',{maximumFractionDigits:1})+' m';
const km=n=>(n/1000).toFixed(2)+' km';
const isOSM=r=>r.source==='OSM';
const fmt=r=>r.name+' · '+r.id;
async function start(){
  const [response,screen]=await Promise.all([fetch('atlas.json'),fetch('stream-candidates.json')]);
  if(!screen.ok)throw Error('Could not open the stream classification.');
  const bands=await screen.json(),colors={cascade:'#713d83',meadow:'#00796b'};
  if(!response.ok)throw Error('Could not open the profile data.');
  const a=await response.json(), recs=a.records, byID=new Map(recs.map(r=>[r.id,r]));
  const osm=recs.filter(isOSM);
  el('stats').textContent=new Set(osm.map(r=>r.way)).size+' OSM ways · '+osm.length+' mapped reaches · '+(recs.length-osm.length)+' explorer reaches · '+a.inFrameParkKm2.toFixed(1)+' km² of the park inside the terrain';
  let selected=byID.get(location.hash.slice(1))??byID.get('o390489753-9'),close=true,visible=[],station=0;
  function options(){
    const query=el('search').value.trim().toLocaleLowerCase();
    const filter={all:()=>true,osm:isOSM,game:r=>!isOSM(r),trials:r=>r.trial,rises:r=>isOSM(r)&&r.dem.rise>1,
      cascade:r=>bands[r.id]?.some(b=>b[2]==='cascade'),meadow:r=>bands[r.id]?.some(b=>b[2]==='meadow'),
      open:r=>r.outlet==='unresolved',leads:r=>r.outletLeads?.length}[el('source').value];
    visible=recs.filter(r=>filter(r) && fmt(r).toLocaleLowerCase().includes(query));
    el('reach').replaceChildren(...visible.map(r=>new Option(fmt(r),r.id)));
    el('count').textContent='('+visible.length+')';
    if(!visible.length){el('reach').disabled=true;el('detail').hidden=true;drawMap();return;}
    el('reach').disabled=false;el('detail').hidden=false;
    if(!visible.includes(selected))selected=visible[0];
    el('reach').value=selected.id;show();
  }
  function jump(id){
    const r=byID.get(id);if(!r)return;
    if(!visible.includes(r)){el('source').value='all';el('search').value='';}
    selected=r;close=true;options();
  }
  function navigate(id){
    if(location.hash.slice(1)===id)jump(id);else location.hash=id;
  }
  function positionProbe(){
    const marker=document.getElementById('mapProbe');if(!marker)return;
    const r=selected,s=r.line;
    // Map display lines are simplified to 1.5 m. Use fractional arc length to register the cursor.
    const legs=s.slice(1).map(([x,z],i)=>Math.hypot(x-s[i][0],z-s[i][1]));
    let left=legs.reduce((sum,x)=>sum+x,0)*r.profile[Math.max(0,station)][0]/r.profile.at(-1)[0];
    let i=0;while(i<legs.length-1 && left>legs[i])left-=legs[i++];
    const f=Math.min(1,left/(legs[i]||1));
    marker.setAttribute('cx',s[i][0]+f*(s[i+1][0]-s[i][0]));
    marker.setAttribute('cy',s[i][1]+f*(s[i+1][1]-s[i][1]));
  }
  function layer(points,stroke,w,extra={}){
    return svg('path',{d:path(points),stroke,'stroke-width':w,...extra});
  }
  // The atlas stores simplified display lines. Register the band limits by the
  // same fractional arc length as the elevation cursor, and cache the paths.
  const overlays=new Map();
  function bandPaths(record) {
    if(overlays.has(record.id))return overlays.get(record.id);
    const points=record.line,distances=[0],paths={cascade:'',meadow:''};
    for(let i=1;i<points.length;i++)distances.push(distances[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
    const scale=distances.at(-1)/record.profile.at(-1)[0];
    for(const [start,end,kind] of bands[record.id]??[]) {
      if(!colors[kind])continue;
      const clipped=[];
      for(let i=1;i<points.length;i++) {
        const a=distances[i-1],b=distances[i];
        if(b<=start*scale || a>=end*scale || b===a)continue;
        const point=d=>points[i-1].map((v,k)=>v+(points[i][k]-v)*(d-a)/(b-a));
        if(!clipped.length)clipped.push(point(Math.max(a,start*scale)));
        clipped.push(point(Math.min(b,end*scale)));
      }
      if(clipped.length>1)paths[kind]+=path(clipped);
    }
    overlays.set(record.id,paths);return paths;
  }
  function drawMap(){
    const map=el('map'),r=selected,active=visible.length>0;
    const [w,h]=a.size,whole=[-w/2,-h/2,w,h];
    let bounds=whole;
    if(close && active){
      const xs=r.line.map(p=>p[0]),ys=r.line.map(p=>p[1]);
      const cx=(Math.max(...xs)+Math.min(...xs))/2,cy=(Math.max(...ys)+Math.min(...ys))/2;
      const width=Math.max(380,Math.max(...xs)-Math.min(...xs))*1.6+150;
      const height=Math.max(380,Math.max(...ys)-Math.min(...ys))*1.6+150;
      bounds=[cx-width/2,cy-height/2,width,height];
    }
    map.setAttribute('viewBox',bounds.join(' '));
    const unitsPerPixel=Math.max(bounds[2]/Math.max(1,map.clientWidth),bounds[3]/Math.max(1,map.clientHeight));
    const bar=[10,20,50,100,200,500,1000,2000,5000].filter(n=>n<=unitsPerPixel*100).at(-1)??10;
    el('scaleBar').textContent=bar>=1000?(bar/1000)+' km':bar+' m';
    el('scaleBar').style.width=bar/unitsPerPixel+'px';
    const base=svg('image',{href:a.relief,x:-w/2,y:-h/2,width:w,height:h,preserveAspectRatio:'none'});
    const content=[base];
    for(const ring of a.park)content.push(layer(ring,'#657347',1.6,{'stroke-dasharray':'6 3'}));
    for(const lake of a.lakes){
      const n=layer(lake.line,'#6699a4',.65);n.style.fill='#bdd6d7';content.push(n);
    }
    function selectLine(n,id){n.style.cursor='pointer';n.addEventListener('click',()=>navigate(id));}
    for(const x of visible){
      const n=layer(x.line,isOSM(x)?'#185c91':'#ae653b',isOSM(x)?1.65:1.25);
      selectLine(n,x.id);content.push(n);
    }
    const style=el('source').value;
    if(colors[style])for(const record of visible){
      const n=svg('path',{d:bandPaths(record)[style],stroke:colors[style],'stroke-width':3});
      selectLine(n,record.id);content.push(n);
    }
    if(active){
      for(const lead of r.outletLeads??[])for(const id of lead.osm){
        const n=layer(byID.get(id).line,'#185c91',3.2,{'stroke-dasharray':'5 3'});selectLine(n,id);content.push(n);
      }
      if(isOSM(r) && close)for(const [id] of r.links){
        content.push(layer(byID.get(id).mapped,'#c48832',1.6,{'stroke-dasharray':'4 3','pointer-events':'none'}));
      }
      if(r.mapped)content.push(layer(r.mapped,'#dd9a3e',3.2,{'stroke-dasharray':'7 3'}));
      content.push(layer(r.line,'#fff5b1',7),layer(r.line,isOSM(r)?'#124977':'#96411f',3));
      for(const [kind,d] of Object.entries(bandPaths(r)))if(d)content.push(svg('path',{d,stroke:colors[kind],'stroke-width':3.2,'pointer-events':'none'}));
      if(el('showD8').checked && r.d8)content.push(layer(r.d8.trace,'#604792',2,{'stroke-dasharray':'3 3'}));
      if(el('showTrial').checked && r.trial)content.push(layer(r.trial.line,'#af2560',2.4,{'stroke-dasharray':'6 3'}));
      const radius=Math.max(bounds[2]/Math.max(1,map.clientWidth),bounds[3]/Math.max(1,map.clientHeight))*4;
      for(const [i,fill] of [[0,'white'],[r.line.length-1,'#273f32']]){
        const [x,y]=r.line[i];content.push(svg('circle',{cx:x,cy:y,r:radius,fill,stroke:'#243b30','stroke-width':1,'vector-effect':'non-scaling-stroke'}));
      }
      content.push(svg('circle',{id:'mapProbe',r:radius*1.05,fill:'#773753',stroke:'white','stroke-width':1.5,'vector-effect':'non-scaling-stroke','pointer-events':'none'}));
    }
    map.replaceChildren(...content);positionProbe();
  }
  function row(target,label,body){
    const p=document.createElement('p'),b=document.createElement('strong');b.textContent=label+' ';p.append(b);
    if(typeof body==='string')p.append(body);else for(const n of body)p.append(n,' ');
    target.append(p);
  }
  function terminal(r){
    const done=new Set(),active=new Set(),out=new Set();
    function walk(x){
      if(active.has(x.id)){out.add('cycle');return;}
      if(done.has(x.id))return;active.add(x.id);
      if(!x.down.length)out.add(x.outlet+(x.endLake?' · '+x.endLake.name:'')+' ('+x.id+')');
      for(const id of x.down)walk(byID.get(id));
      done.add(x.id);active.delete(x.id);
    }
    walk(r);return [...out].join(', ');
  }
  function evidence(){
    const r=selected,rel=el('relations'),ev=el('evidence');rel.replaceChildren();ev.replaceChildren();
    const conflicts=bands[r.id]?.filter(b=>b.length>5);
    if(conflicts?.length)row(ev,'Check contours',conflicts.map(b=>m(b[0])+'–'+m(b[1])).join(', ')+'. The contour estimate conflicts with the terrain screen.');
    row(rel,isOSM(r)?'Mapped upstream':'Feeding reaches',r.up.length?r.up.map(id=>link(id,fmt(byID.get(id)))):'No upstream link in this extract.');
    row(rel,isOSM(r)?'Mapped downstream':'Receiver',r.down.length?r.down.map(id=>link(id,fmt(byID.get(id)))):r.outlet);
    for(const lead of r.outletLeads??[]){
      row(rel,'Possible OSM continuation',[...lead.osm.map(id=>link(id,id)),m(lead.gap)+' gap; mapped course continues '+m(lead.run)+' and loses '+m(lead.drop)+' on the DEM.']);
    }
    if(r.extension)row(rel,'Inferred connector',m(r.extension));
    if(r.down.length)row(rel,'Downstream chain ends at',terminal(r));
    for(const [k,label,opposite] of [['startLake','Head near','endLake'],['endLake','Tail near','startLake']]){
      const lake=r[k];if(!lake)continue;
      row(rel,label,lake.name+' · '+m(lake.distance)+' from the mapped polygon.');
      const peers=osm.filter(x=>x!==r && x[opposite]?.id===lake.id);
      if(peers.length)row(rel,'Other ends on or near this lake',peers.map(x=>link(x.id,x.id)));
    }
    if(isOSM(r)){
      row(ev,'Raw D8',r.d8?r.d8.near+' of '+r.d8.count+' stations lie within 40 m of the downhill trace. It ends at a '+r.d8.end+'.':'The mapped reach crosses only lake cells.');
      if(r.dem.drop<0)row(ev,'Direction check','The mapped end is '+m(-r.dem.drop)+' higher than its start on this DEM.');
      const t=r.trial;
      row(ev,'Lateral trial',t?'A shift of up to '+m(t.shift)+' takes the largest DEM rise from '+m(t.before)+' to '+m(t.after)+' at 2 m spacing.':'No accepted alternative in the bounded trial, or the reach did not qualify.');
    }
    const low=r.profile.find(p=>p[0]===r.dem.lowM),high=r.profile.find(p=>p[0]===r.dem.crestM);
    if(r.dem.rise>0 && low?.[3]!=null && high?.[3]!=null){
      const delta=high[3]-low[3];row(ev,'Contour comparison','Between the DEM low and crest, the contour estimate '+(delta<0?'falls ':delta>0?'rises ':'changes by ')+m(Math.abs(delta))+'.');
    }
    row(ev,'Playable ground','Largest rise along this line is '+m(r.game.rise)+'.');
    const ov=el('overlap');ov.replaceChildren();
    for(const [label,list] of [['Original course',r.links],['Fitted course',r.fittedLinks]])
      row(ov,label,list.length?list.map(([id,len])=>link(id,fmt(byID.get(id))+' · '+m(len))):'No sampled overlap.');
    row(ev,'Alignment comparison',r.nearPct+'% of the original-course comparison is within 40 m, versus '+r.fittedNearPct+'% with the explorer’s fitted course.');
    el('showD8').disabled=!r.d8;el('showTrial').disabled=!r.trial;
  }
  const X0=53,X1=573,Y0=16,Y1=164;
  function chart(){
    const r=selected,s=r.profile,t=el('showTrial').checked?r.trial:null;
    el('trialKey').hidden=!t;
    const values=s.flatMap(p=>p.slice(1).filter(n=>n!==null)).concat(t?.profile??[]);
    const lo=Math.floor(Math.min(...values)),hi=Math.max(lo+1,Math.ceil(Math.max(...values)));
    const x=d=>X0+(X1-X0)*d/s.at(-1)[0],y=v=>Y1-(Y1-Y0)*(v-lo)/(hi-lo);
    const children=[];
    for(let i=0;i<=3;i++){
      const value=lo+(hi-lo)*i/3,yy=y(value);
      children.push(svg('line',{x1:X0,x2:X1,y1:yy,y2:yy,stroke:'#d8dcd1'}),svg('text',{x:X0-6,y:yy+4,'text-anchor':'end'},Math.round(value)));
    }
    children.push(svg('rect',{x:x(r.dem.lowM),y:Y0,width:Math.max(0,x(r.dem.crestM)-x(r.dem.lowM)),height:Y1-Y0,fill:'#b56538',opacity:.10}));
    function stroke(pairs,color,dash){
      let fresh=true,d='';
      for(const [xx,yy] of pairs){if(yy==null){fresh=true;continue;}d+=(fresh?'M':'L')+x(xx)+' '+y(yy);fresh=false;}
      children.push(svg('path',{d,fill:'none',stroke:color,'stroke-width':2,'stroke-dasharray':dash??''}));
    }
    stroke(s.map(p=>[p[0],p[2]]),'#a45224');stroke(s.map(p=>[p[0],p[1]]),'#315840');
    stroke(s.map(p=>[p[0],p[3]]),'#4974a1','4 2');
    if(t)stroke(t.profile.map((v,i)=>[i/(t.profile.length-1)*s.at(-1)[0],v]),'#af2560','5 3');
    children.push(svg('text',{x:X0,y:188},'0 m'),svg('text',{x:X1,y:188,'text-anchor':'end'},m(r.length)),svg('text',{x:3,y:11},'m'));
    for(const [lo,hi,kind] of bands[r.id]??[])if(colors[kind])
      children.push(svg('line',{x1:x(lo),x2:x(hi),y1:Y1+5,y2:Y1+5,stroke:colors[kind],'stroke-width':5}));
    const cursor=svg('line',{id:'cursor',x1:0,x2:0,y1:Y0,y2:Y1,stroke:'#5c6156','stroke-dasharray':'2 3'});children.push(cursor);
    el('profile').replaceChildren(...children);
    function probe(i){
      station=Math.max(0,Math.min(s.length-1,i));positionProbe();const p=s[station],xx=x(p[0]);cursor.setAttribute('x1',xx);cursor.setAttribute('x2',xx);
      el('probe').textContent=m(p[0])+' along · DEM '+m(p[1])+' · playable '+m(p[2])+' · contour '+(p[3]==null?'unavailable':m(p[3]));
      const band=bands[r.id]?.find(([lo,hi])=>lo<=p[0] && p[0]<=hi+.05);
      if(band){
        el('probe').append(' · '+band[2]+' ('+m(band[0])+'–'+m(band[1])+')');
        if(band.length>5)el('probe').append(' · contour conflict ('+(band[5]>0?'+':'')+m(band[5])+')');
      }
    }
    el('profile').onpointermove=e=>{
      const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(el('profile').getScreenCTM().inverse());
      probe(Math.round((pt.x-X0)/(X1-X0)*(s.length-1)));
    };
    el('profile').onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();probe(station+(e.key==='ArrowRight'?1:-1));}};
    probe(station);
  }
  function show(){
    const r=selected;station=r.profile.findIndex(p=>p[0]===r.dem.crestM);
    el('identity').textContent=r.source+' · '+r.id;el('name').textContent=r.name;
    const geo=r.line[0];const lon=a.origin[0]+(geo[0]+a.size[0]/2)/a.scale[0],lat=a.origin[1]+(a.size[1]/2-geo[1])/a.scale[1];
    el('where').textContent=(r.parkM>=r.length-.15?'Inside the park':r.parkM<=.05?'Outside the park boundary':km(r.parkM)+' inside the park')+' · start '+lat.toFixed(4)+', '+lon.toFixed(4);
    if(isOSM(r)){const l=document.createElement('a');l.href='https://www.openstreetmap.org/way/'+r.way;l.textContent='OSM way v'+r.version;el('where').append(' · ',l);}
    const walks={
      g62:'coles-surcu-cascades',g19:'coles-surcu-transition',g16:'rio-cajas-cascades',g288:'soldados-headwater',g48:'soldados-junction',
      g235:'toreadora-stream','o515704116-1':'toreadora-stream',
      g21:'osohuaycu','o390489753-9':'osohuaycu',
    };
    if(walks[r.id]){
      const visit=document.createElement('a');
      const walkUrl = new URL('../../experiments/flight/', import.meta.url);
      walkUrl.searchParams.set('walkView', 'first');
      walkUrl.searchParams.set('watch', walks[r.id]);
      visit.href = walkUrl.href;
      visit.textContent=walks[r.id].startsWith('coles-surcu-')?'Walk Coles Surcu downstream':r.id==='g16'?'Walk Río Cajas downstream':walks[r.id].startsWith('soldados-')?'Walk the connected Soldados course':'Walk this pilot in Cajas Expedition';
      el('where').append(' · ',visit);
    }
    for(const [k,v] of Object.entries({length:km(r.length),drop:m(r.dem.drop),rise:m(r.dem.rise),near:r.nearPct+'%'}))el(k).textContent=v;
    evidence();chart();drawMap();
  }
  const initialStyle=new URLSearchParams(location.search).get('style');
  if(colors[initialStyle]){el('source').value=initialStyle;close=false;}
  el('search').oninput=options;el('source').onchange=options;
  el('reach').onchange=()=>navigate(el('reach').value);
  window.onhashchange=()=>jump(location.hash.slice(1));
  el('focus').onclick=()=>{close=true;drawMap();};el('overview').onclick=()=>{close=false;drawMap();};
  el('showD8').onchange=drawMap;el('showTrial').onchange=()=>{chart();drawMap();};
  options();new ResizeObserver(drawMap).observe(el('map'));
}
start().catch(e=>{el('stats').textContent='';el('error').textContent='Waterway data could not load. Open this study from the local server. '+e.message;console.error(e);});
