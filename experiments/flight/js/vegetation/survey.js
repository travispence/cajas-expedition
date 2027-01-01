// The survey reads the last draw, never a separately scattered approximation.
// On Canvas we can locate the stamps but there are no WebGL draw statistics.
import * as T from '../../vendor/three.module.js';
import {notebookPlant,plantSubject,showsFlowers} from '../../botanical/plants.js';
import {groundKinds,layers,rootRank} from './quality.js';
import {windAt,windShelter} from '../landscape-weather.js';

const plantNames=['Straw tussock','Green tussock','Cushion plant','Puya','Low shrub'];
const layerNames={meadow:'Fine grass',tussock:'Páramo tussock',wood:'Polylepis',shore:'Shore reed'};
const show=n=>Math.round(n).toLocaleString('en');
const pct=n=>Math.round(n*100)+'%';
const coord=n=>Math.round(Math.fround(n)*1000);
export const plantID=(x,z)=>coord(x)+'/'+coord(z);
export function triangles(g){
  const n=g.index?.count??g.attributes.position.count;
  return Math.max(0,Math.floor(Math.min(g.drawRange.count,n-g.drawRange.start)/3));
}
function family(mesh){
  if(mesh.userData.vegetationLayer)return mesh.userData.vegetationLayer;
  if(mesh.parent?.name==='Wild páramo flora')return 'flower';
  if(/woodland|polylepis|stump/i.test(mesh.name))return 'wood';
  if(/tussock|Páramo ground/i.test(mesh.name))return 'tussock';
  if(/reed|sedge|aquatic/i.test(mesh.name))return 'shore';
  if(/puya/i.test(mesh.name))return 'puya';
  return 'understory';
}
function batchName(mesh,layer){
  if(layer==='flower')return mesh.material.alphaTest?'Flower atlas':'Flower models';
  if(mesh.name==='Páramo ground plants')return mesh.parent.name==='Nearby vegetation'?'Ground cover · near':'Ground cover · far';
  return mesh.name||layers[layer];
}
function addBatch(map,key,layer,n,faces,level){
  let b=map.get(key);
  if(!b){
    b={key,layer,instances:0,faces:0,draws:0,level};
    map.set(key,b);
  }
  b.instances+=n;
  b.faces+=n*faces;
  b.draws++;
  return b;
}

// The plan aggregates rendered entries into real world squares. Keep separate
// totals for overlapping LODs rather than claiming every entry is a plant.
const step=5;
// Only the two cost views collect a per-batch breakdown. The ordinary
// inspector can choose an individual plant without sorting a ground plan.
const weighted=mode=>mode==='cost'||mode==='density';
function accumulate(plan,x,z,faces,level,batch,mode){
  const ix=Math.floor(x/step),iz=Math.floor(z/step);
  const key=iz*100000+ix;
  let cell=plan.get(key);
  if(!cell){
    cell={key:String(key),x:ix*step,z:iz*step,entries:0,faces:0,levels:[0,0,0]};
    plan.set(key,cell);
  }
  cell.entries++;
  cell.faces+=faces;
  cell.levels[level]++;
  if(!weighted(mode))return;
  const groups=cell.groups??=new Map();
  let item=groups.get(batch.key);
  if(!item){
    item={key:batch.key,entries:0,faces:0};
    groups.set(batch.key,item);
  }
  item.entries++;
  item.faces+=faces;
  return item;
}

// Ranking and hit testing share the drawing transform. The plan points up
// along the camera bearing, even when looking almost straight down a slope.
export function rankedSquares(tiles,mode,eye,angle,w,h,span,front){
  const key=mode==='cost'?'faces':'entries';
  const scale=w/span,sin=Math.sin(angle),cos=Math.cos(angle);
  const ranks=[];
  for(const tile of tiles.values()){
    const dx=tile.x+step/2-eye.x,dz=tile.z+step/2-eye.z;
    const px=w/2+(dx*cos+dz*sin)*scale,py=h*front+(-dx*sin+dz*cos)*scale;
    if(px<0||py<0||px>=w||py>=h)continue;
    let leader;
    for(const group of tile.groups?.values()??[]){
      if(!leader||group[key]>leader[key]||(group[key]===leader[key]&&group.pin&&!leader.pin))leader=group;
    }
    const distance=Math.hypot(dx,dz);
    ranks.push({tile,leader,key:tile.key,value:tile[key],px,py,distance});
  }
  return ranks.sort((a,b)=>b.value-a.value||a.distance-b.distance);
}
export function nearestSquare(ranks,x,y,radius){
  let pick;
  for(const cell of ranks){
    const delta=Math.hypot(x-cell.px,y-cell.py);
    if(delta<radius){pick=cell;radius=delta;}
  }
  return pick;
}
function tier(label,faces){
  if(/Distant|Hillside|Ground cover · far/.test(label))return 2;
  if(/silhouettes|canopy|atlas/.test(label)||faces<16)return 1;
  return 0;
}
export function surveyView(world,camera,{software=false,focus,batch='',plan=false}={}){
  const projection=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const frustum=new T.Frustum().setFromProjectionMatrix(projection);
  const point=new T.Vector3(),root=new T.Vector3(),origin=new T.Matrix4(),eye=camera.position;
  const batches=new Map(),spots=[],tiles=new Map(),flora=new Map(),seen=new Set();
  // Use the notebook identity for both models and atlas stamps. Only
  // named specimens with a reachable centre belong in the picker.
  const named=new Map();
  function offer(x,y,z,b,faces,kind,site,level){
    const d2=(x-eye.x)**2+(z-eye.z)**2;
    const group=plan&&d2<110**2?accumulate(tiles,x,z,faces,level,b,plan):null;
    if(!focus || d2>350**2 || !group&&batch&&batch!==b.key&&!site?.form)return;
    if(d2>135**2&&eye.y-y<36&&!batch)return;
    const layer=groundKinds[kind]??b.layer;
    const offset=site?.form ? site.form.side*site.scale*.32:
      layer==='wood'?1.8:layer==='understory'?.055:layer==='meadow'?.11:layer==='tussock'?.29:.42;
    point.set(x,y+offset,z).applyMatrix4(projection);
    if(point.z<0||point.z>=1)return;
    const px=(point.x+1)*.5*focus.width,py=(1-point.y)*.5*focus.height;
    if(px<12||py<34||px>focus.right-12||py>focus.bottom-12||px<focus.barX && py<focus.barY)return;
    if(group&&!group.pin)group.pin={x:px,y:py,root:plantID(x,z)};
    const subject=site?.form&&notebookPlant('plant:'+site.form.id);
    if(subject){
      const key='plant:'+subject.id;
      if(!named.has(key))named.set(key,{key,name:subject.name,mark:subject.mark,roots:0});
      named.get(key).roots++;
      if(batch && batch!==b.key && batch!==key)return;
    }else if(batch&&batch!==b.key)return;
    const distance=Math.sqrt(d2+(y-eye.y)**2);
    // Nearest projected plant centre, with a mild preference for the foreground.
    const score=focus.root&&focus.root===plantID(x,z)?-1:Math.hypot(px-focus.x,py-focus.y)+distance*.31;
    spots.push({x,y,z,batch:b,layer,kind,site,distance,score,px,py,faces,level});
  }
  const sites=world.wildFlora?.visible??[];
  if(software){
    const stamp=(s,name,layer,kind)=>{
      const b=addBatch(batches,name,layer,1,0,1);
      offer(s.x,s.y,s.z,b,0,kind,s,1);
    };
    for(const s of sites)stamp(s,'Plant artwork',s.landscape?(s.form.id==='polylepis-3d'?'wood':'shrub'):'flower');
    for(const tile of world.trailPlantTiles){
      if(Math.abs(eye.x-tile.x)>139||Math.abs(eye.z-tile.z)>139)continue;
      for(const s of tile.sites){
        if(Math.hypot(s.x-eye.x,s.z-eye.z)>(tile.meadow?49+16*s.seed:90) || rootRank(s.x,s.z)>=world.vegetation.current.ground[s.kind])continue;
        stamp(s,tile.meadow?'Meadow clumps':'Trail plants','tussock',s.kind);
      }
    }
    for(const patch of world.shoreHabitat.patchesNear(eye.x,eye.z,90)){
      if(Math.hypot(eye.x-patch.x,eye.z-patch.z)<26&&world.vegetation.current.density.shore>1)
        for(const s of world.wetlandFringe(patch))if(s.rank<world.vegetation.current.density.shore)stamp(s,'Aquatic shoots','shore');
      if(Math.hypot(eye.x-patch.x,eye.z-patch.z)>90)continue;
      for(const s of world.shoreReedSites(patch)){
        if(rootRank(s.x,s.z)<world.vegetation.current.share.shore)stamp(s,'Shore reeds','shore');
      }
    }
  }else{
    if(focus)for(const s of sites){
      if(!s.mesh)continue;
      if(!flora.has(s.mesh))flora.set(s.mesh,[]);
      flora.get(s.mesh)[s.instance]=s;
    }
    function visit(mesh){
      if(!mesh.isMesh||seen.has(mesh)||mesh.material.visible===false||!mesh.layers.test(camera.layers))return;
      if(mesh.frustumCulled&&!frustum.intersectsObject(mesh))return;
      if(/rain|dripping|drifting/i.test(mesh.name))return;
      seen.add(mesh);
      const packed=mesh.geometry.attributes.stemRoot;
      const instanced=packed||mesh.isInstancedMesh;
      const faces=triangles(mesh.geometry),n=instanced?mesh.count:1;
      if(!n||!faces)return;
      const layer=family(mesh),label=batchName(mesh,layer),level=tier(label,faces);
      const b=addBatch(batches,label,layer,n,faces,level);
      if(!instanced||!focus&&!plan)return;
      const m=(packed??mesh.instanceMatrix).array,kinds=mesh.geometry.attributes.plantKind?.array;
      const forms=flora.get(mesh);
      const local=!origin.equals(mesh.matrixWorld);
      for(let i=0;i<n;i++){
        if(packed){
          const k=4*i;
          if(m[k+3])offer(m[k],m[k+1],m[k+2],b,faces,kinds?.[i],null,level);
          continue;
        }
        const k=i*16;
        if(!m[k+5]&&!m[k+4]&&!m[k+6])continue;
        const s=forms?.[i];
        if(local&&!s){
          // On a rotated boulder the tuft coordinates are local to the rock.
          root.fromArray(m,k+12).applyMatrix4(mesh.matrixWorld);
          offer(root.x,root.y,root.z,b,faces,kinds?.[i],s,level);
        }else offer(s?.x??m[k+12],s?.y??m[k+13],s?.z??m[k+14],b,faces,kinds?.[i],s,level);
      }
    }
    world.vegetationGroup.traverseVisible(visit);
  }
  const sorted=[...batches.values()].sort((a,b)=>b.faces-a.faces||b.instances-a.instances);
  const picks=[],roots=new Set();
  if(focus){
    spots.sort((a,b)=>a.score-b.score);
    for(const p of spots){
      const id=plantID(p.x,p.z);
      if(roots.has(id))continue;
      roots.add(id);
      p.id=id;
      picks.push(p);
      if(picks.length===240)break;
    }
  }
  const subjects=Array.from(named.values()).sort((a,b)=>a.name.localeCompare(b.name,'es'));
  return {picks,tiles,batches:sorted,subjects,faces:sorted.reduce((n,b)=>n+b.faces,0),entries:sorted.reduce((n,b)=>n+b.instances,0)};
}

export function describePlant(world,p,software){
  const {site,kind,x,y,z,batch,layer}=p;
  const field=world.vegetation.habitat(x,z),cut=world.plantCuts.at(x,z);
  const plot=layer==='flower' && showsFlowers(site?.form?.id)?'flowers':layer==='shore'?'reeds':layer==='meadow'||layer==='tussock'?'grass':null;
  const activity=plot&&world.habitats?.reading(plot,x,z);
  const species=site?.form&&plantSubject(site.form.id);
  const name=(layer==='wood' && field.treeName) || species?.name||plantNames[kind]||
    (/ferns|rushes|Aquatic|Puya|seed heads|montane woodland|sedge/i.test(batch.key)?batch.key:layerNames[layer]??batch.key);
  let state=cut?(cut.felled?'Felled':cut.grazed?'Grazed':'Recovering')+' · '+pct(cut.scale):
    site?.shoot?'Young shoot':activity?.cover<1?'Grazed patch · '+pct(activity.cover):'Standing';
  if(activity?.transfers)state+=' · '+activity.transfers+' pollen transfers';
  const compression=world.brush?.compression(x,y,z)??1;
  const rows=[
    ['Growth',state],
    ['Site moisture',field.moisture<.25?'Dry':field.moisture<.65?'Damp':'Wet'],
    ['Wind shelter',field.canopy>.008?pct(windShelter(field.canopy))+' less sway':'Open ground'],
    ['Slope / exposure',Math.round(field.slope)+'° / '+pct(field.exposure)],
    ['Batch',batch.key],['Root ID',p.id],
  ];
  const wetness=world.livingSky?.wetness;
  if(Number.isFinite(wetness))rows.splice(2,0,['Rain wetness',pct(wetness)]);
  if(compression<.999)rows.splice(1,0,['Compressed',pct(1-compression)]);
  if(!software)rows.push(['Triangles',show(p.faces)+' here · '+show(batch.faces)+' in batch']);
  return {name,location:(field.cover||'Páramo')+' · '+show(field.elevation)+' m',rows};
}

export function drawPlan(canvas,world,camera,view,mode,grid,selected,squareKey){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const eye=camera.position,vector=camera.getWorldDirection(new T.Vector3());
  const angle=Math.atan2(vector.x,-vector.z);
  const span=mode==='wind'?17:mode==='cells'&&grid?Math.min(1450,grid.width*18):150;
  const scale=w/span,front=mode==='wind'?.61:.78;
  const matrix=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const frustum=new T.Frustum().setFromProjectionMatrix(matrix),bound=new T.Sphere();
  const colour=['#efca7c','#87bf99','#659baa'];
  let note='',peak=0;
  c.clearRect(0,0,w,h);
  c.save();c.translate(w/2,h*front);c.rotate(-angle);c.scale(scale,scale);c.translate(-eye.x,-eye.z);
  const tint=(x,z,d,ink)=>{
    c.fillStyle=ink;
    const gap=.65/scale;
    c.fillRect(x+gap,z+gap,d-2*gap,d-2*gap);
  };
  if(mode==='cells'&&grid){
    let count=0,visible=0,roots=0;
    world.vegetation.cells(grid.name,eye.x,eye.z,span*.65,(x,z,d,sites)=>{
      bound.center.set(x+d/2,sites[0]?.y??world.sampleBase(x+d/2,z+d/2),z+d/2);
      bound.radius=d*.94;
      const within=frustum.intersectsSphere(bound);
      count++;
      if(within)visible++;
      roots+=sites.length;
      const f=Math.min(1,sites.length*grid.spacing**2/d**2);
      tint(x,z,d,within?'rgba(159,211,151,'+(.24+.7*f)+')':'#29463f');
    });
    const skipped=world.vegetation.batches().reduce((sum,b)=>sum+b.skipped,0);
    note=visible+' of '+count+' cells in view · '+show(roots)+' sites. Across all layers, blocks skipped '+show(skipped)+' entries.';
    if(!count)note='No '+grid.name.toLowerCase()+' cached here. Choose another layer or a lower viewpoint.';
  }else if(mode==='wind'){
    c.strokeStyle='#c3dcba';c.lineWidth=1.9/scale;
    const t=world.windTime,gain=world.livingSky?.wind.gain??1;
    for(let iz=-10;iz<=10;iz++)for(let ix=-10;ix<=10;ix++){
      const x=Math.round(eye.x)+ix,z=Math.round(eye.z)+iz;
      const v=windAt(x,z,t,gain,world.vegetation.windCanopy(x,z),world.vegetation.windExposure?.(x,z));
      c.beginPath();c.moveTo(x,z);c.lineTo(x+v.x*.85,z+v.z*.85);c.stroke();
      c.fillStyle='#efca7c';c.beginPath();c.arc(x+v.x*.85,z+v.z*.85,.055,0,Math.PI*2);c.fill();
    }
    const contacts=[...world.brush.uniform.value,...world.brush.herd.value];
    let live=0;
    for(const p of contacts){
      if(!p.w||Math.hypot(p.x-eye.x,p.z-eye.z)>span/2)continue;
      c.fillStyle='rgba(252,159,88,.52)';c.beginPath();c.arc(p.x,p.z,.27+p.w*.38,0,Math.PI*2);c.fill();
      live++;
    }
    note='Gold tips point downwind. '+live+' nearby pressure marks in amber. The survey holds footsteps and animal movement.';
  }else{
    const key=mode==='cost'?'faces':'entries';
    if(weighted(mode)){
      view.squares=rankedSquares(view.tiles,mode,eye,angle,w,h,span,front);
      view.square=view.squares.find(r=>r.key===squareKey)??view.squares[0];
      view.squareSize=scale*step;
      peak=view.squares[0]?.value??0;
    }
    for(const t of view.tiles.values()){
      const dominant=t.levels.indexOf(Math.max(...t.levels));
      const a=Math.log1p(t[key])/Math.log1p(peak||1);
      tint(t.x,t.z,step,mode==='lod'?colour[dominant]:a>.85?'#e29a61':'rgba(167,212,151,'+(.18+.76*a)+')');
    }
    if(mode==='lod'){
      note='Dominant geometry in each 5 m square. Gold shows detail, green covers simplified models and blue marks distant plants.';
    }else if(view.square){
      const {tile,leader,distance}=view.square;
      const units=mode==='cost'?'triangles':'entries';
      c.lineWidth=4/scale;
      c.strokeStyle='#10261f';c.strokeRect(tile.x,tile.z,step,step);
      c.lineWidth=2/scale;
      c.strokeStyle='#fff2b3';c.strokeRect(tile.x,tile.z,step,step);
      note='5 m square · '+show(distance)+' m away. '+leader.key+' ('+show(leader[key])+' of '+show(tile[key])+' '+units+').';
      if(!leader.pin)note+=' Its roots are outside the open view.';
    }else note='No planted squares in this part of the view.';
  }
  if(selected){
    c.strokeStyle='#fff2ce';c.lineWidth=2/scale;
    c.beginPath();c.arc(selected.x,selected.z,10/scale,0,Math.PI*2);c.stroke();
  }
  c.restore();
  c.save();c.translate(w/2,h*front);
  const spread=camera.aspect*Math.tan(camera.fov*Math.PI/360)*h;
  c.beginPath();c.moveTo(-spread,-h);c.lineTo(0,0);c.lineTo(spread,-h);
  c.lineWidth=2;c.strokeStyle='#fff3cdad';c.stroke();
  c.fillStyle='#fff1cc';c.beginPath();c.moveTo(0,-11);c.lineTo(8,7);c.lineTo(-8,7);c.closePath();c.fill();
  c.restore();
  c.fillStyle='#0c211dea';c.fillRect(0,h-41,140,41);
  c.fillStyle='#fff2ce';c.font='500 23px sans-serif';c.fillText(show(span)+' m wide',12,h-13);
  canvas.setAttribute('aria-label','Ground plan looking ahead, '+show(span)+' metres wide');
  return note;
}
