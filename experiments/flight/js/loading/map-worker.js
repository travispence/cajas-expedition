// The page's own thread stops for seconds at a time while the terrain builds.
// Drawing from a worker keeps the loading map moving through those gaps.
import {createMapView} from './map-view.js';

let view;
self.onmessage=({data})=>{
  if (data.type==='start') {
    view=createMapView(data.canvas,{reduced:data.reduced,onDone:()=>postMessage('done')});
    view.resize(data.size);
    const face=new FontFace('Texturina',`url(${data.font})`,{weight:'100 900'});
    self.fonts?.add(face);
    face.load().then(()=>view.redraw(),()=>{});
    view.start().then(()=>postMessage('drawn'),error=>postMessage({error:error.message}));
  } else view?.[data.type]?.(data.value);
};
