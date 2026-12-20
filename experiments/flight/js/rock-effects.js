import * as THREE from '../vendor/three.module.js';

const tau=Math.PI*2;
const up=new THREE.Vector3(0,1,0);

// Put dark, branching seams and a narrow exposed edge directly on the
// walkable triangles. Stop a branch at an open cleft or at the buried rim.
function fractures({item,x,z,width,hits},surface,ground){
  const points=[], colors=[];
  const edge=new THREE.Color('#ffe1a0'), core=new THREE.Color('#302821');
  const radius=Math.min(.92,width*(hits===1 ? .235 : .33));
  function point(x,z){
    const y=surface.heightOn(item,x,z);
    return y>ground(x,z)+.01 ? [x,y+.009,z] : null;
  }
  function strip(a,b,c,d,color){
    points.push(...a,...b,...c,...b,...c,...d);
    for(let i=0;i<6;i++)colors.push(color.r,color.g,color.b);
  }
  const rays=hits===1 ? 5 : 8;
  for(let i=0;i<rays;i++){
    const angle=i*2.4+.21, dx=Math.sin(angle), dz=Math.cos(angle);
    let last;
    for(let j=0;j<=16;j++){
      const t=j/16, breadth=(1.09-t)*(.016+hits*.006);
      const length=t*radius*(.85+.14*Math.cos(i*3));
      const kink=Math.sin(1.75*j+i)*Math.min(.024,t*.16);
      const at=offset=>point(x+length*dx+(kink+offset)*dz,z+length*dz-(kink+offset)*dx);
      const row=[at(-breadth),at(.38*breadth),at(breadth)];
      if(row.some(p=>!p) || last && Math.abs(row[1][1]-last[1][1])>.16)break;
      if(last){
        strip(last[0],last[1],row[0],row[1],core);
        strip(last[1],last[2],row[1],row[2],edge);
      }
      last=row;
    }
  }
  return geometry(points,colors);
}

function geometry(points,colors){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  return g;
}

// Flat facets keep the broken stone readable in both drawing modes.
function chip(ink,seed){
  const points=[], colors=[], color=new THREE.Color(ink);
  const lower=[], upper=[];
  for(let i=0;i<5;i++){
    const angle=i*tau/5, r=.74+.24*Math.sin(i*5+seed);
    const x=Math.sin(angle)*r, z=Math.cos(angle)*r;
    lower.push([x,-.21+.18*Math.cos(i*4+seed),z]);
    upper.push([.13+x*.73,.41+.18*Math.sin(i+seed),z*.79-.08]);
  }
  function facet(a,b,c,shade){
    points.push(...a,...b,...c);
    for(let j=0;j<3;j++)colors.push(color.r*shade,color.g*shade,color.b*shade);
  }
  for(let i=0;i<5;i++){
    const j=(i+1)%5, shade=.72+.28*Math.sin(i+seed);
    facet(lower[i],lower[j],upper[i],shade);
    facet(upper[i],upper[j],lower[j],shade+.09);
    facet(upper[i],upper[j],[.21,.63,-.12],1.18+.19*Math.sin(i*3.4));
    facet(lower[i],lower[j],[.14,-.62,.02],.39);
  }
  return geometry(points,colors);
}

// A single non-solid patch marks the seat of each broken boulder. Sample
// the soil per chip so the scatter can follow the slope on a steep bank.
function gravel({item,width},chips,ground){
  const points=[],colors=[];
  const radius=Math.min(.84,width*.31);
  for(let i=0;i<12;i++){
    const angle=i*2.40+.38*Math.cos(i*3.5+item.x), r=radius*Math.sqrt((i+.5)/12);
    const x=item.x+Math.sin(angle)*r, z=item.z+Math.cos(angle)*r, y=ground(x,z);
    const size=Math.min(1,width*.72)*(.09+.059*Math.cos(i*4.16+item.z));
    const {position,color}=chips[i%chips.length].attributes;
    for(let j=0;j<position.count;j++){
      const h=position.getY(j);
      const light=.24+.72*THREE.MathUtils.smoothstep(h,-.21,.42);
      points.push(x+position.getX(j)*size,y+(.18+h*.74)*size,z+position.getZ(j)*size);
      colors.push(color.getX(j)*light,color.getY(j)*light,color.getZ(j)*light);
    }
  }
  return geometry(points,colors);
}

export function createRockEffects(parent,surface,ground){
  const group=new THREE.Group(), marks=new Map(), pieces=[];
  group.name='Rock chips and fracture lines';
  parent.add(group);
  const mineral=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true,toneMapped:false});
  const chips=['#928a72','#77746a','#b8b598','#777b75','#5e6352','#a39880'].map(chip);
  const spark=chip('#ffe897',2);

  function clear(stone){
    const mark=marks.get(stone);
    if(!mark)return;
    mark.removeFromParent();
    mark.geometry.dispose();
    marks.delete(stone);
  }
  function impact(hit){
    clear(hit.stone);
    const mark=new THREE.Mesh(hit.smashed ? gravel(hit,chips,ground) : fractures(hit,surface,ground),mineral);
    marks.set(hit.stone,mark);
    group.add(mark);
    if(hit.reduced)return;
    const radius=Math.min(.91,hit.width*.29);
    const count=hit.smashed ? 19 : 6;
    for(let i=0;i<count+10;i++){
      const flash=i>=count;
      const mesh=new THREE.Mesh(flash ? spark : chips[i%chips.length],mineral);
      const angle=i*2.40+Math.random()*.35;
      const dx=Math.sin(angle), dz=Math.cos(angle);
      const spread=flash || !hit.smashed ? .04 : radius*Math.random()*.86;
      const speed=flash ? 2+Math.random()*3 : .65+Math.random()*1.74;
      const size=flash ? .016 : hit.smashed ? (.05+.36*Math.random())*radius : .023+.037*Math.random();
      const v=new THREE.Vector3(dx*speed,1.1+Math.random()*(flash?3.9:2.2),dz*speed);
      mesh.position.set(hit.x+dx*spread,hit.y+.035-spread*.5,hit.z+dz*spread);
      const axis=new THREE.Vector3(dz,.32,-dx).normalize();
      mesh.rotation.set(angle,.6,angle*3);
      const life=flash ? .11+Math.random()*.16 : (hit.smashed ? 1.18 : .41)+Math.random()*.31;
      pieces.push({mesh,v,flash,size,life,axis,spin:(Math.random()-.5)*24,age:0});
      group.add(mesh);
    }
  }
  function update(dt){
    for(let i=pieces.length-1;i>=0;i--){
      const p=pieces[i];
      const {mesh,v,flash,size,life,axis}=p;
      p.age+=dt;
      if(p.age>=life){
        mesh.removeFromParent();
        pieces.splice(i,1);
        continue;
      }
      const pos=mesh.position;
      pos.addScaledVector(v,dt);
      pos.y-=6*dt*dt;
      v.y-=12*dt;
      const scale=size*(1-THREE.MathUtils.smoothstep(p.age/life,.62,1));
      if(flash){
        mesh.quaternion.setFromUnitVectors(up,axis.copy(v).normalize());
        mesh.scale.set(scale,scale*6,scale);
      }else{
        const floor=surface.heightAt(pos.x,pos.z,ground(pos.x,pos.z))+scale*.35;
        if(pos.y<floor && v.y<0){
          pos.y=floor;
          v.y*=-.32;v.x*=.53;v.z*=.53;p.spin*=.51;
        }
        mesh.rotateOnAxis(axis,p.spin*dt);
        mesh.scale.set(scale*1.16,scale*.84,scale);
      }
    }
  }
  function dispose(){
    for(const stone of marks.keys())clear(stone);
    for(const shape of [...chips,spark])shape.dispose();
    mineral.dispose();
    group.removeFromParent();
  }
  return {group,impact,update,clear,dispose};
}

// Finger arcs are in handle space, so the leather stays wrapped around the
// wood as the wrist turns. Aim the sleeve separately, from wrist to elbow.
export function handleGrip(tool,tools){
  const points=[],colors=[];
  const ink=new THREE.Color(), material=tool.material;
  function ring(start,end,tone){
    for(let i=0;i<start.length;i++){
      const j=(i+1)%start.length;
      points.push(...start[i],...start[j],...end[j],...start[i],...end[j],...end[i]);
      ink.set(tone).multiplyScalar(.81+.24*Math.cos(tau*i/start.length));
      for(let k=0;k<6;k++)colors.push(ink.r,ink.g,ink.b);
    }
  }
  function tube(path,n){
    let last;
    for(const [position,tone] of path){
      const row=Array.from({length:n},(_,i)=>position(Math.cos(tau*i/n),Math.sin(tau*i/n)));
      if(last)ring(last,row,tone);
      last=row;
    }
  }
  const suede='#bd7c41', shadow='#653b2d';
  tube([[-.075,0],[-.052,.05],[.075,.066],[.102,.043],[.114,0]].map(([y,r],i)=>
    [(c,s)=>[c*r,y,.053+s*r*.74],i===2 ? '#995637' : shadow]),10);
  for(let i=0;i<4;i++){
    const y=.075-i*.041;
    const rows=[];
    for(let j=0;j<=10;j++){
      const a=1.06+j*.45, r=j===10 ? .006 : .0235;
      rows.push([(c,s)=>[(.048+r*c)*Math.cos(a),y+r*s,(.048+r*c)*Math.sin(a)],
        j===4 || j===8 ? '#87502e' : suede]);
    }
    tube(rows,7);
  }
  tube([[.065,-.01,0],[.041,.04,.029],[-.022,.092,.028],[-.046,.083,.022],[-.058,.066,0]]
    .map(([z,y,r],i)=>[(c,s)=>[.05+r*c,y+r*s,z],i===2 ? '#9b5e32' : '#d19758']),9);
  const glove=new THREE.Mesh(geometry(points,colors),material);
  tool.add(glove);
  points.length=colors.length=0;
  tube([[0,.056,shadow],[.1,.086,shadow],[.12,.089,'#ffc764'],[.15,.093,'#1a3a39'],
    [.20,.103,'#356c62'],[.22,.102,'#7ea198'],[.25,.098,'#214948'],[1,.145,'#2c615d']]
    .map(([y,r,tone])=>[(c,s)=>[c*r,y,s*r],tone]),10);
  const sleeve=new THREE.Mesh(geometry(points,colors),material);
  sleeve.visible=false;
  tools.add(sleeve);
  const arm=new THREE.Vector3();
  return function grip(first,camera){
    glove.visible=sleeve.visible=first && tool.visible;
    if(!sleeve.visible)return;
    sleeve.position.set(.01,-.028,.074).multiply(tool.scale)
      .applyQuaternion(tool.quaternion).add(tool.position);
    arm.set(.73,-.87,-.38).applyQuaternion(camera.quaternion).add(camera.position).sub(sleeve.position);
    sleeve.scale.set(tool.scale.x,arm.length(),tool.scale.x);
    sleeve.quaternion.setFromUnitVectors(up,arm.normalize());
  };
}
