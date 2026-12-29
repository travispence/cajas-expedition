// Use the same south bank junction, parking approach, north path and
// Ruta 7 as the player. The names describe game walks, not access advice.
import {bearing,trailSegment} from '../expedition-route.js';
import {stops,viewpoint} from './site.js';
import {waterAim} from './birds.js';

const marks={
  flock:['A travelling flock','Watch the small branches ahead. Try to follow one bird as its neighbours change trees.'],
  twigs:['The eastern woods','A tiny bird forages along the low branches. Watch for a tail flick.'],
  nectar:['Hanging flowers','Look below the long pink tubes for a hovering visitor.'],
  brewery:['Antigua Cervecería','Face the walls with the camera and open Antigua Cervecería to read the story of the estate.'],
  litter:['South bank woods','Look into the grass between the ferns. Listen for a trill.'],
  ducks:['South bank','Watch the lake. A pair of divers sometimes feeds here.'],
  meadow:['Meadow flowers','Look closely at the flowers. Day and twilight bring different visitors.'],
  pasture:['Recovering pasture','Scan the low scrub for movement. Come back near sunset to listen for a bark.'],
  fruit:['Berry branches','Try 12× above the berries. Look for the outline of a large bill.'],
  epiphyte:['Branch garden','Examine the fork for flowers, moss, lichens and a rosette of long leaves.'],
};

export function valleyWalk(world,routes,id,onStop){
  const loop=id==='uku';
  const {lines:[south,north],approach}=routes.osm.find(t=>t.id==='llaviucu-loop');
  const ridge=routes.etapa.find(t=>t.number===7).lines[0];
  const junction=south.findIndex(([x,z])=>x===north.at(-1)[0] && z===north.at(-1)[1]);
  if(junction<0 || !approach?.length)throw Error('The Llaviucu walks need both banks and the parking track.');
  const line=loop?[...north,...south.slice(junction+1)]:[...ridge,...south,...approach].reverse();
  const path=trailSegment(line,0,loop?Infinity:2700);
  const title=loop?'Uku circuit':'San Antonio';
  const keys=loop?['flock','twigs','nectar','brewery','ducks','litter']:
    ['litter','ducks','brewery','meadow','pasture','fruit','epiphyte'];
  const stations=keys.map(key=>({key,s:path.nearest(stops[key]).s}));
  stations.push({s:path.end.s});
  const {x,z}=path.points[0];
  let last,target;
  const start={mode:'walk',x,z,y:world.sampleHeight(x,z)+1.85,
    heading:bearing({x,z},path.at(12)),pitch:-.12,
    hint:title+' · Choose Follow trail to walk to the next stop. You can steer or pause at any time.'};

  // Each leg is a prefix of the same path. A hiker who steps off the
  // trail can rejoin at the nearest bend without retracing previous legs.
  function next(along){
    const station=stations.find(stop=>stop.s>along+.25);
    if(!station)return;
    const {key,s}=station;
    const leg=key?trailSegment(line,0,s):path;
    const hour=world.livingSky?.hour??11;
    const alternate=key==='pasture' && hour>=8 && hour<17?'coati':
      key==='meadow' && (hour>=18 || hour<6)?'bat':key;
    const view=key?viewpoint(world,alternate,waterAim,{from:leg.end}):
      {heading:loop?-.55:bearing(path.at(s-15),path.end),pitch:-.08};
    const [label,hint]=marks[key]??[loop?'Uku circuit':'Bosque de San Antonio',loop?
      'Back at the south junction. Turn north to look below the lake surface at the outlet.':
      'The forest closes in here. Follow Ruta 7 farther west for the shaded canopy and the fallen trunk.'];
    target={...leg,view,key,label,hint,last:!key};
    last=null;
    return target;
  }
  function arrive(leg){
    last=leg;
    target=null;
    onStop?.(leg.hint);
    return leg.last;
  }
  function status(near,complete){
    const stopped=last && (complete||Math.abs(last.end.s-near.s)<4);
    return {walk:id,stage:stopped?last.label:target?.label??title,halt:!!stopped,
      remaining:complete?0:Math.max(0,path.end.s-near.s),
      nextStop:target && Math.max(0,target.end.s-near.s),stop:stopped?last.key:undefined};
  }
  return {path,start,next,arrive,status};
}
