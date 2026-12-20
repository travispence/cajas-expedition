import * as THREE from '../vendor/three.module.js';
import { ease } from './plant-cuts.js';
import { handleGrip } from './rock-effects.js';

// Handle space runs up +Y toward the point. Keep the rolled shoulders,
// sunken blade and sharpened edge in a single mesh for the Canvas renderer.
function spade(){
  const points=[],colors=[],ink=new THREE.Color();
  const tau=2*Math.PI;
  function quad(a,b,c,d,tone,light=1){
    points.push(...a,...b,...c,...a,...c,...d);
    ink.set(tone).multiplyScalar(light);
    for(let i=0;i<6;i++)colors.push(ink.r,ink.g,ink.b);
  }
  function shaft(rows,across=false){
    let last;
    for(const [y,r,tone,x=0] of rows){
      const ring=Array.from({length:10},(_,i)=>{
        const a=tau*i/10, dx=Math.cos(a)*r, z=Math.sin(a)*r;
        return across ? [y,dx-.4,z] : [dx+x,y,z];
      });
      if(last)for(let i=0;i<10;i++){
        const j=(i+1)%10;
        quad(last[i],last[j],ring[j],ring[i],tone,.67+.52*Math.sin((i+.5)*tau/10+.36));
      }
      last=ring;
    }
  }
  // D grip, varnished ash, leather wrap, brass retaining rings and socket.
  shaft([[-.131,0],[-.13,.033,0xe19c4c],[-.104,.036,0x354d54],[.104,.036,0x914d27],[.13,.033,0x354d54],[.131,0,0xe19c4c]],true);
  for(const s of [-1,1])shaft([[-.4,.025,0,s*.108],[-.333,.022,0x446171,s*.108],[-.24,.024,0x7b99a6,s*.07],[-.18,.026,0x364858,s*.014]]);
  shaft([[-.202,.035],[-.15,.041,0x374953],[-.132,.041,0xe7ac50],[-.12,.035,0xffdb84],
    [-.071,.033,0xbd7033],[.117,.036,0x215b55],[.133,.038,0xeabb67],[.149,.033,0x7e3b22],
    [.485,.031,0xd9944d],[.524,.033,0x994729],[.534,.039,0xffda81],[.56,.039,0xc88131],
    [.61,.04,0x304c5e],[.68,.048,0x97adbc],[.782,.054,0x4c6579]]);
  // Draw a wide, concave scoop with a turned lip and a narrow centre rib.
  const stations=[
    [.692,.192,.01,0xeaf9f4],[.714,.21,.001,0xadcbd6],[.74,.209,-.015,0x344958],
    [.81,.202,-.041,0x7e9fae],[.94,.181,-.052,0x5e8296],[1.01,.138,-.044,0x67899e],
    [1.075,.064,-.019,0x9ebcc9],[1.12,.003,.012,0xfdf6d3],
  ];
  const columns=[-1,-.92,-.46,-.18,0,.18,.46,.92,1];
  let last;
  for(const [y,w,z,tone] of stations){
    const row=columns.map(u=>[w*u,y,z+w*(.36*u*u+(u===0?.112:0))]);
    if(last)for(let i=0;i<8;i++){
      const edge=i===0 || i===7;
      quad(last[i],row[i],row[i+1],last[i+1],edge ? 0xe4edf0 : tone,
        [1.13,.8,.99,.68,1.29,1.09,.89,.79][i]);
    }
    last=row;
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));
  mesh.name='Field shovel';
  return mesh;
}

export function createShovel(parent){
  const mesh=spade();
  const soil=new THREE.Mesh(new THREE.IcosahedronGeometry(1,0),
    new THREE.MeshLambertMaterial({color:0x775033,flatShading:true}));
  soil.position.set(0,.875,.027);
  mesh.add(soil);
  parent.add(mesh);
  const glove=handleGrip(mesh,parent);
  const handle=new THREE.Vector3(), tip=new THREE.Vector3(), aim=new THREE.Vector3();
  const side=new THREE.Vector3(), shaft=new THREE.Vector3(), face=new THREE.Vector3();
  const turn=new THREE.Quaternion(), axes=new THREE.Matrix4();
  function hide(){mesh.visible=false;glove(false);}
  hide();
  function frame(t,site,pose,camera,hiker,first){
    if(t>=.98){hide();return;}
    const reach=ease((t-.14)/.25), lift=ease((t-.41)/.26), toss=ease((t-.60)/.25);
    const press=reach*(1-lift);
    const weight=ease(t/.12)*(1-ease((t-.75)/.23));
    mesh.visible=true;
    soil.visible=t>=.39 && t<.78;
    if(soil.visible){
      const load=ease((t-.39)/.078)*(1-ease((t-.61)/.17));
      soil.scale.set(.18*load,.154*load,.109*load);
    }
    if(first){
      aim.set(site.x,site.y,site.z).sub(camera.position).applyQuaternion(turn.copy(camera.quaternion).invert());
      const d=Math.max(-aim.z,.4);
      aim.set(THREE.MathUtils.clamp(aim.x/d,-.34,.34),THREE.MathUtils.clamp(aim.y/d,-.45,.17),-1).multiplyScalar(1.79);
      handle.set(.365+.082*toss,-.342-.10*press-.72*(1-weight),-.68-.15*press);
      tip.set(-.04,.376,-1.36).lerp(aim,reach);
      tip.x+=.35*lift+.68*toss;
      tip.y+=.74*lift-.45*toss-.94*(1-weight);
      tip.z+=.34*lift;
      face.set(-.5*toss,.94,.68);
    }else{
      const s=Math.sin(pose.heading), c=Math.cos(pose.heading);
      // Carry the blade outside the pack's silhouette, then bring the
      // point back to the centre of the actual patch on the downstroke.
      const across=.76*(1-reach)+.54*lift+.59*toss;
      tip.set(site.x,site.y-.075+1.26*(1-reach)+1.09*lift-.33*toss,site.z);
      tip.x+=across*c-.54*s*lift;
      tip.z+=across*s+.54*c*lift;
      hiker.digPose(weight,press,handle,tip);
      face.set(-s*.73,1,c*.73);
    }
    shaft.subVectors(tip,handle);
    const length=shaft.length();
    shaft.normalize();
    side.crossVectors(shaft,face).normalize();
    axes.makeBasis(side,shaft,face.crossVectors(side,shaft));
    mesh.quaternion.setFromRotationMatrix(axes);
    mesh.position.copy(handle);
    const size=THREE.MathUtils.clamp(length/(first?1.12:1.52),.84,1.26);
    mesh.scale.setScalar(weight*size);
    if(first){
      mesh.quaternion.premultiply(camera.quaternion);
      mesh.position.applyQuaternion(camera.quaternion).add(camera.position);
    }else mesh.position.addScaledVector(shaft,.4*size*weight);
    glove(first,camera);
  }
  return {frame,hide};
}
