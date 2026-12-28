// BEGIN generated stream courses
export const soldadosCourse = [
  {"index":288,"anchor":[299.1,9498.8],"entry":0,"end":[593.01,9713.69],"bands":[[0.0,57.09,"meadow",0.37,1.01,4.8],[57.09,114.18,"run",5.81,1.67],[114.18,171.26,"run",4.78,5.25],[171.26,228.35,"review",-0.33,2.2],[228.35,285.44,"run",5.58,8.47],[285.44,342.53,"cascade",10.43,12.07],[342.53,399.61,"cascade",13.88,17.19],[399.61,456.7,"cascade",17.83,26.72]]},
  {"index":48,"anchor":[-16.5,9016.4],"entry":1006.32,"end":[675.4,9940],"bands":[[1006.32,1061.47,"cascade",13.86,20.15],[1061.47,1116.63,"run",9.86,6.73],[1116.63,1171.78,"run",10.65,0.43],[1171.78,1226.94,"run",4.84,1.51],[1226.94,1282.09,"run",3.68,2.21]]}
];
export const rioCajasCourse = [
  {"index":16,"anchor":[4.7,-3336.3],"entry":0,"end":[-3196.4,-190.2],"bands":[[0.0,60.33,"cascade",19.4,27.84],[60.33,120.66,"cascade",24.26,22.4],[120.66,180.99,"cascade",24.13,24.67],[180.99,241.32,"review",25.1,24.44],[241.32,301.65,"cascade",24.87,21.16],[301.65,361.98,"cascade",18.42,19.24],[361.98,422.31,"run",8.44,9.21],[422.31,482.64,"run",2.12,3.67],[482.64,542.96,"run",2.91,2.2],[542.96,603.29,"meadow",2.4,2.23]]}
];
export const colesSurcuCourse = [
  {"index":62,"anchor":[7397.3,9301.7],"entry":0,"end":[7431.91,9209.84],"bands":[[0.0,60.0,"cascade",9.0,22.17],[60.0,119.99,"run",12.62,3.67]]},
  {"index":19,"anchor":[7045.7,9940],"entry":943.44,"end":[7683.4,8552.7],"bands":[[905.34,965.7,"run",16.36,1.04],[965.7,1026.06,"run",13.89,3.03,3.6],[1026.06,1086.41,"run",6.65,17.35],[1086.41,1146.77,"cascade",12.69,25.88],[1146.77,1207.12,"run",13.93,37.43],[1207.12,1267.48,"run",6.2,6.6,4.9],[1267.48,1327.84,"run",4.53,-0.19],[1327.84,1388.19,"run",8.24,1.33],[1388.19,1448.55,"run",14.19,3.34,5.0],[1448.55,1508.91,"run",9.77,3.96],[1508.91,1569.26,"run",10.75,3.78],[1569.26,1629.62,"run",6.41,0.03],[1629.62,1689.97,"run",5.27,2.4],[1689.97,1750.33,"run",3.28,2.8],[1750.33,1810.69,"meadow",1.56,0.07]]}
];
// END generated stream courses

const downstreamViews=['cascades','transition','meadow'];
const courses={
  'soldados':{legs:soldadosCourse,views:['headwater','cascades','junction']},
  'rio-cajas':{legs:rioCajasCourse,views:downstreamViews},
  'coles-surcu':{legs:colesSurcuCourse,views:downstreamViews},
};

export function courseForWalk(watch) {
  return Object.keys(courses).find(name=>courses[name].views.some(view=>watch===name+'-'+view));
}

// Fit the Taller del Páramo lab/stream-reaches longitudinal profile to a prepared
// downstream polyline. Geometry, walking terrain and rock placement share metres.
const sites = [
  {key:'toreadora-staircase', index:235, start:352, anchor:[2273.5,-2739.1], stairs:true},
  {key:'taitachugo-meadow', index:14, start:308, anchor:null, stairs:false},
];
const referenceLips = [[6,.22,.72],[12,.31,.50],[18,.18,.40],[22,.29,.65]];
const mix = (a,b,t) => a+(b-a)*t;
function smooth(lo,hi,x) {
  const t=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));
  return t*t*(3-2*t);
}
function fit(site,line,ground) {
  const length=site.length ?? 32, lips=site.lips ?? referenceLips;
  const legs=[];
  let along=0;
  for(let i=1;i<line.length;i++) {
    const [ax,az]=line[i-1], [bx,bz]=line[i];
    const span=Math.hypot(bx-ax,bz-az);
    if(span && along+span>site.start && along<site.start+length) {
      const tx=(bx-ax)/span,tz=(bz-az)/span;
      const begin=Math.max(0,site.start-along),end=Math.min(span,site.start+length-along);
      legs.push({s:along+begin-site.start,x:ax+begin*tx,z:az+begin*tz,tx,tz,span:end-begin});
    }
    along+=span;
    if(along>=site.start+length)break;
  }
  if(!legs.length || along+.015<site.start+length)return null;
  function at(s,cross=0) {
    const leg=legs.find(p=>s<=p.s+p.span) ?? legs.at(-1);
    return [leg.x+(s-leg.s)*leg.tx+cross*leg.tz,leg.z+(s-leg.s)*leg.tz-cross*leg.tx];
  }
  function project(x,z) {
    let best=Infinity, station=0, cross=0;
    for(const leg of legs) {
      const dx=x-leg.x,dz=z-leg.z;
      const t=Math.max(0,Math.min(leg.span,dx*leg.tx+dz*leg.tz));
      const dist=(dx-t*leg.tx)**2+(dz-t*leg.tz)**2;
      if(dist>=best)continue;
      best=dist; station=leg.s+t; cross=dx*leg.tz-dz*leg.tx;
    }
    return {station,cross};
  }
  const {stairs}=site, clearance=stairs ? .085 : .035;
  const top=ground(...at(0))+clearance,bottom=ground(...at(length))+clearance;
  function level(s) {
    const slope=s/length;
    const stepped=stairs ? lips.reduce((sum,[pos,share,span])=>sum+share*smooth(pos-span,pos+span,s),0) : slope;
    return mix(top,bottom,mix(slope,stepped,.66));
  }
  const fade=s=>smooth(0,3,s)*(1-smooth(length-3,length,s));
  const width=s=>(site.widthScale ?? 1)*(stairs ? 1.75*(1+.21*Math.sin(s*.5+2.18)+.11*Math.sin(s*.94-.2)) : 3.25+.38*Math.sin(s*.21));
  // Oblique lips spill first on one side, then on the other. Use the same
  // offset for the floor and the water sheet so a lip cannot cut through it.
  function surface(s,u) {
    const shift=stairs ? .58*u*Math.sin(s*.23+.4)+.16*Math.sin(u*3)*Math.abs(u) : 0;
    return level(s+shift*fade(s));
  }
  // Mean change of bearing fixes the inside of each mapped bend.
  const first=legs[0],last=legs.at(-1);
  const turn=last.tx*first.tz-last.tz*first.tx;
  const barScale=site.course ? Math.max(-.55,Math.min(.55,1.4*turn)) : .52;
  const bar=s=>stairs ? 0 : barScale*Math.sin(Math.PI*s/length)**2;
  function foam(s) {
    if(!stairs)return .015;
    const slope=(level(s-.20)-level(s+.20))/.40;
    const impact=lips.reduce((sum,[pos])=>sum+.4*Math.exp(-((s-pos-1.05)**2)/.90),0);
    return Math.min(1,Math.max(0,slope-.09)*1.65+impact);
  }
  function terrain(s,cross,original) {
    const w=width(s),u=Math.abs(cross)/w;
    const bank=smooth(.77,1.22,u);
    const water=surface(s,Math.max(-1,Math.min(1,cross/w)));
    let bed=water-(.21+.11*Math.sin(s*.44+2.18)**2)*(1-bank)+bank*(stairs ? .24 : .19);
    if(!stairs && cross*barScale>0) {
      const shelf=smooth(1-Math.abs(bar(s))-.10,1-Math.abs(bar(s))+.18,u)*(1-smooth(.98,1.35,u));
      bed=mix(bed,water+.10+.065*u,shelf);
    }
    const interior=stairs ? 1-smooth(w+.55,w+3.8,Math.abs(cross)) :
      1-smooth(w-.15,w+1.25,Math.abs(cross));
    // The wider outside toe of the existing meadow bend stays open.
    const floor=!stairs && cross*barScale<0 ? Math.min(original,bed) : bed;
    return mix(original,floor,fade(s)*interior);
  }
  // Positive values expose bedrock, negative values expose gravel. Sample this
  // on the same local triangles as the bank so the material follows the shelf.
  function substrate(s,cross) {
    if(stairs)return fade(s)*(1-smooth(width(s)+.38,width(s)+1.70,Math.abs(cross)));
    const u=Math.sign(barScale)*cross/width(s);
    return -fade(s)*smooth(1-Math.abs(bar(s))-.12,1-Math.abs(bar(s))+.08,u)*(1-smooth(.94,1.15,u));
  }
  const bounds=legs.flatMap(p=>[[p.x,p.z],[p.x+p.span*p.tx,p.z+p.span*p.tz]]);
  const bank=site.course ? at(stairs ? length*.88 : length*.12,stairs ? -4.5 : 4.3) : stairs ? at(30,-5.3) : at(23,-13.5);
  const example=site.course ? at(length*.52) : stairs ? at(16) : at(13,1.7);
  const d=Math.hypot(example[0]-bank[0],example[1]-bank[1]);
  return {...site,length,at,project,level,surface,fade,width,bar,foam,terrain,substrate,lips:stairs?lips:[],
    bounds:[Math.min(...bounds.map(p=>p[0]))-7,Math.max(...bounds.map(p=>p[0]))+7,
      Math.min(...bounds.map(p=>p[1]))-7,Math.max(...bounds.map(p=>p[1]))+7],
    view:{bank,example,direction:[(example[0]-bank[0])/d,(example[1]-bank[1])/d]}};
}
export function mappedStreamReaches(lines,ground,connected=false) {
  const reaches=new Map();
  for(const site of sites) {
    const line=lines?.[site.index];
    if(!line || (site.anchor && Math.hypot(line[0][0]-site.anchor[0],line[0][1]-site.anchor[1])>1))continue;
    if(!site.stairs && !line.some(([x,z])=>Math.hypot(x-5860.30,z-2905.04)<.2))continue;
    const reach=fit(site,line,ground);
    if(reach)reaches.set(site.index,reach);
  }
  // The normal player can visit all three watersheds without rebuilding the
  // landscape. Dedicated comparisons still fit their one named course.
  const selected=connected==='all' ? Object.keys(courses) : [connected===true?'soldados':connected];
  for(const courseName of selected) {
    if(!lines || !Object.hasOwn(courses,courseName))continue;
    for(const leg of courses[courseName].legs) {
      const line=lines[leg.index];
      if(!line || [0,1].some(k=>line[0][k]!==leg.anchor[k] || line.at(-1)[k]!==leg.end[k]))continue;
      for(const [lo,hi,kind] of leg.bands) {
        if(kind!=='meadow' && kind!=='cascade')continue;
        // Leave the head and confluence on their original shared terrain.
        const begin=Math.max(lo,leg.entry+7), end=Math.min(hi,leg.bands.at(-1)[1]-7);
        const count=Math.max(1,Math.round((end-begin)/30));
        for(let i=0;i<count;i++) {
          const start=begin+(end-begin)*i/count, length=(end-begin)/count;
          const stairs=kind==='cascade',phase=.5+.5*Math.sin(start);
          const lips=[[length*(.22+.06*phase),.40,.75],[length*(.62+.10*phase),.60,1.05]];
          const key=courseName+'-'+leg.index+'-'+Math.round(start);
          const site={key,index:leg.index,start,length,stairs,lips,course:leg,courseName,widthScale:leg.index===288 || leg.index===62 ? .64 : .93};
          const reach=fit(site,line,ground);
          // Short playable crests can still run uphill inside a descending 60 m window.
          if(reach && reach.level(0)>=reach.level(length))reaches.set(key,reach);
        }
      }
    }
  }
  return reaches;
}

export function streamWalkViews(reaches) {
  const views={};
  for(const reach of reaches.values()) {
    if(!reach.course)views[reach.key]=reach.view;
    else if(reach.courseName!=='soldados') {
      // Keep the two Coles Surcu falls visible from their sloping banks.
      const colesFall=reach.courseName==='coles-surcu' && reach.stairs;
      const bank=colesFall ? reach.at(6,reach.index===62 ? 3.1 : -8) : reach.at(2,5.4);
      const example=reach.at(Math.min(colesFall ? 15 : 17,reach.length-1));
      const dx=example[0]-bank[0],dz=example[1]-bank[1],d=Math.hypot(dx,dz);
      const view={bank,example,direction:[dx/d,dz/d]};
      if(reach.stairs) {
        views[reach.courseName+'-cascades']??=view;
        views[reach.courseName+'-transition']=view;
      } else views[reach.courseName+'-meadow']??=view;
    } else if(reach.index===soldadosCourse[0].index) {
      const key=reach.stairs ? 'soldados-cascades' : 'soldados-headwater';
      views[key]??=reach.view;
    } else {
      const point=soldadosCourse[0].end;
      views['soldados-junction']={example:point,direction:[-.45,-.89],bank:[point[0]+8,point[1]+9]};
    }
  }
  return views;
}
