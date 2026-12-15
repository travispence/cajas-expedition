import * as T from '../vendor/three.module.js';

// The colours are a landscape game, not species identifications.
export const patterns = [
  {id:'amber', name:'Amber', place:'open grass', colour:'#ffb435', edge:'#dc5e11', light:'#fff3a1'},
  {id:'blue', name:'Lagoon blue', place:'a lakeshore or stream', colour:'#40e3ff', edge:'#1964df', light:'#d3fff9'},
  {id:'red', name:'Vermilion', place:'a boulder bank', colour:'#ff583b', edge:'#b31942', light:'#ffd688'},
  {id:'pearl', name:'Pearl', place:'high ground above 4,100 m', colour:'#fffde6', edge:'#85bdab', light:'#fee476'},
];
const ink='#1a1d31', ivory='#fff8dc';
const material=new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide, toneMapped:false});

function wingGeometry(pattern, detail) {
  const positions=[], colours=[], tint=new T.Color();
  function point([x,z],hue,lift){
    positions.push(.001*x,.001*(lift+Math.sin(x*.034)*6),.001*z);
    tint.set(hue).toArray(colours,colours.length);
  }
  function triangle(a,b,c,colour,lift=0){
    point(a,colour,lift);point(b,colour,lift);point(c,colour,lift);
  }
  function spot(x,z,r,colour,lift) {
    const at=a=>[x+r*Math.cos(a),z+.85*r*Math.sin(a)];
    for(let i=0;i<8;i++)triangle([x,z],at(i*Math.PI/4),at((i+1)*Math.PI/4),colour,lift);
  }
  // Each cell is drawn between neighbouring veins. Dark margins and paired
  // cream marks remain legible as the two halves fold against one another.
  function fan(root, outline, fore) {
    const at=([x,z],t)=>[root[0]*(1-t)+x*t,root[1]*(1-t)+z*t];
    for(let i=1;i<outline.length;i++){
      const a=outline[i-1], b=outline[i];
      if(!detail){
        triangle(root,a,b,ink);
        triangle(root,at(a,.81),at(b,.81),i===1?pattern.light:pattern.colour,1);
        continue;
      }
      const p=(t,s)=>at([a[0]*(1-s)+b[0]*s,a[1]*(1-s)+b[1]*s],t);
      function strip(inner,outer,colour,side=0,end=1){
        triangle(p(inner,side),p(outer,side),p(outer,end),colour);
        triangle(p(inner,side),p(outer,end),p(inner,end),colour);
      }
      const rim=fore && i>=3 && i<=6 ? .66 : .81;
      strip(0,.16,ink);
      strip(.16,.38,pattern.edge);
      strip(.38,rim,i===1?pattern.light:pattern.colour);
      strip(rim,1,ink);
      const vein=p(.94,.01);
      triangle(root,p(.81,.09),vein,ink,.45);
      triangle(root,p(.81,.09),p(.78,0),ink,.45);
      if(i>1 && i<outline.length-1){
        const [x,z]=p(.9,.5);
        spot(x,z,fore?1.85:1.55,ivory,.5);
        if(rim<.7){
          const [u,v]=p(.75,.52);
          spot(u,v,3.1,pattern.light,.6);
        }
      }
    }
  }
  fan([1,-11],[[6,-19],[27,-39],[52,-55],[70,-59],[79,-55],[82,-44],[80,-28],[75,-15],[63,-6],[43,-2],[20,4],[2,5]],true);
  const tail=pattern.id==='red' || pattern.id==='blue';
  fan([1,4],[[19,3],[43,-2],[62,-5],[65,10],[60,24],[51,34],[43,36],[35,42],[29,41],[21,tail?55:43],[16,40],[9,34],[2,19]],false);
  if(detail){
    spot(37,22,6.8,ink,1);spot(37,22,4,pattern.light,1.4);spot(38,21,2,ink,1.8);
    spot(18,19,2.4,pattern.light,1);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  return geo;
}

function butterflyBody(){
  const body=new T.Group();
  const jewel=new T.SphereGeometry(1,8,6);
  const dark=new T.MeshBasicMaterial({color:ink});
  const gold=new T.MeshBasicMaterial({color:'#f7bc68'});
  function bead(x,y,z,w,h,d,mat=dark){
    const bead=new T.Mesh(jewel,mat);
    bead.position.set(x,y,z);bead.scale.set(w,h,d);body.add(bead);
  }
  bead(0,0,.011,.004,.004,.025);
  bead(0,0,-.008,.006,.006,.013);
  bead(0,0,-.021,.005,.005,.005);
  for(const side of [-1,1]){
    bead(.004*side,.003,-.019,.0018,.0018,.002,gold);
    const feeler=new T.Mesh(new T.CylinderGeometry(.0007,.00055,.029,5),dark);
    feeler.position.set(side*.008,.009,-.031);
    feeler.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(side*.47,.55,-.69).normalize());
    body.add(feeler);
    bead(side*.015,.017,-.041,.0014,.0014,.0017,gold);
    for(const z of [-.01,.002]){
      const leg=new T.Mesh(new T.CylinderGeometry(.0007,.0005,.015,4),dark);
      leg.position.set(side*.005,-.006,z);leg.rotation.z=side*.78;
      body.add(leg);
    }
  }
  return body;
}

export function makeButterflies(count) {
  const shapes=patterns.map(pattern=>[wingGeometry(pattern,false),wingGeometry(pattern,true)]);
  return Array.from({length:count},(_,i)=>{
    const group=new T.Group();
    const body=i===0 ? butterflyBody() : null;
    if(body)group.add(body);
    const wings=[-1,1].map(side=>{
      const mesh=new T.Mesh(shapes[0][0],material);
      mesh.scale.x=side;group.add(mesh);
      return mesh;
    });
    function fold(angle,pattern,close){
      if(body)body.visible=close;
      for(const wing of wings){
        wing.geometry=shapes[pattern][close?1:0];
        wing.rotation.z=wing.scale.x*angle;
      }
    }
    return {group, fold};
  });
}

// A gloved right hand viewed from the hiker's eyes. Sections share the same
// tapered axis, so the cuff, knuckles and finger never slide apart in the pose.
export function makeGlove(cupped=false){
  const group=new T.Group();
  const fabric=new T.MeshStandardMaterial({roughness:1,flatShading:true,vertexColors:true,side:T.DoubleSide});
  const positions=[],colours=[],tint=new T.Color();
  const coat='#28625e', shade='#1b4140', seam='#87a99a', leather='#bb7437', palm='#693a2b', trim='#ffb54e';
  function tube(rows,sides=12) {
    let previous;
    for(const [x,y,z,w,h,colour] of rows) {
      const row=Array.from({length:sides},(_,i)=>{
        const a=i*2*Math.PI/sides;
        return [x+w*Math.cos(a),y+h*Math.sin(a),z];
      });
      if(previous){
        for(let i=0;i<sides;i++){
          const j=(i+1)%sides;
          for(const pt of [previous[i],previous[j],row[j],previous[i],row[j],row[i]]){
            positions.push(...pt);
            tint.set(Array.isArray(colour)?colour[i]:colour).toArray(colours,colours.length);
          }
        }
      }
      previous=row;
    }
  }
  const suede=Array.from({length:12},(_,i)=>i<6?leather:palm);
  tube([[.095,-.225,.32,.099,.102],[.033,-.046,.107,.066,.07,coat],
    [.03,-.036,.092,.068,.068,shade],[.029,-.03,.084,.068,.069,seam],
    [.026,-.025,.074,.065,.065,coat],[.019,-.015,.059,.055,.052,shade],
    [.017,-.012,.052,.056,.053,trim],[.014,-.01,.045,.055,.05,palm],
    [.008,-.004,.021,.052,.035,suede],[0,0,-.018,.057,.032,suede],
    [-.002,.002,-.036,.053,.03,suede],[-.003,.002,-.049,.038,.018,palm],
    [-.003,.002,-.057,0,0,palm]]);
  for(let i=0;i<4;i++){
    const x=-.039+i*.026, end=(cupped?[-.112,-.113,-.101,-.091]:[-.13,-.102,-.088,-.076])[i];
    const y=cupped?.043-i*.005:i===0?.022:-.009-i*.005;
    tube([[x,0,-.026,.014,.019],[x,.002,-.046,.014,.018,leather],
      [x,y*.5,end*.68,.013,.015,leather],[x,y*.62,end*.72,.0135,.015,palm],
      [x,y,end+.01,.012,.013,suede],[x,y,end+.003,.009,.009,leather],
      [x,y,end,0,0,leather]]);
  }
  if(cupped){
    tube([[-.024,-.015,.035,.02,.02],[-.051,.013,.008,.02,.023,suede],
      [-.056,.04,-.018,.018,.02,leather],[-.049,.058,-.039,.016,.015,leather],
      [-.041,.062,-.054,0,0,palm]]);
  }else{
    tube([[-.024,-.015,.035,.02,.02],[-.054,-.019,.003,.021,.022,suede],
      [-.068,-.014,-.031,.017,.018,leather],[-.067,-.014,-.046,.016,.014,leather],
      [-.065,-.012,-.057,0,0,palm]]);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  geo.computeVertexNormals();
  const glove=new T.Mesh(geo,fabric);
  group.add(glove);
  group.name='Trail glove';
  return {group,tip:new T.Vector3(-.039,.045,-.101)};
}
