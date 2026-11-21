import { THREE, mat, box, cylinder, mergeMeshes, clamp } from './rendering.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const down = new THREE.Vector3(0,-1,0);

export function shape(rings,segments=16,folds=0,closed=false) {
  const positions=[],uvs=[],indices=[];
  for(let row=0;row<rings.length;row++) {
    const [height,width,depth,offset=0]=rings[row];
    for(let side=0;side<=segments;side++) {
      const index=side%segments, angle=index/segments*Math.PI*2;
      const wrinkle=1+Math.sin(index*3.2+row*2)*folds;
      positions.push(Math.cos(angle)*width*wrinkle,height,Math.sin(angle)*depth*wrinkle+offset);
      uvs.push(side/segments,row/(rings.length-1));
    }
  }
  const ascending=rings.at(-1)[0]>rings[0][0];
  for(let row=0;row<rings.length-1;row++) for(let side=0;side<segments;side++) {
    const index=row*(segments+1)+side;
    if(ascending)indices.push(index,index+segments+2,index+1,index,index+segments+1,index+segments+2);
    else indices.push(index,index+1,index+segments+2,index,index+segments+2,index+segments+1);
  }
  if(closed) for(const row of [0,rings.length-1]){
    const [y,,,z=0]=rings[row], center=positions.length/3, start=row*(segments+1);
    positions.push(0,y,z);uvs.push(.5,row===0?0:1);
    const top=(row===0)!==ascending;
    for(let side=0;side<segments;side++){
      const a=start+side,b=a+1;
      if(top)indices.push(center,b,a);else indices.push(center,a,b);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normals=geometry.getAttribute('normal');
  const seam=new THREE.Vector3();
  for(let row=0;row<rings.length;row++) {
    const start=row*(segments+1), end=start+segments;
    seam.set(normals.getX(start)+normals.getX(end),normals.getY(start)+normals.getY(end),normals.getZ(start)+normals.getZ(end)).normalize();
    normals.setXYZ(start,seam.x,seam.y,seam.z);
    normals.setXYZ(end,seam.x,seam.y,seam.z);
  }
  return geometry;
}

export function piece(parent,geometry,material,x=0,y=0,z=0) {
  const mesh=new THREE.Mesh(geometry,material);
  mesh.position.set(x,y,z);
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}

export function segment(parent,geometry,material) {
  const mesh=piece(parent,geometry,material), axis=new THREE.Vector3();
  return {mesh,set(start,end){mesh.position.copy(start);mesh.quaternion.setFromUnitVectors(down,axis.subVectors(end,start).normalize());}};
}

const upperLength=.286,lowerLength=.266;
const sleeveGeo=shape([[.056,.028,.034],[.039,.053,.056],[.012,.071,.070],[-.038,.078,.073],[-.109,.074,.071],[-.16,.07,.065],[-.212,.062,.060],[-.243,.064,.064],[-.271,.057,.056],[-.287,.051,.049],[-.303,.035,.037]],20,.025,true);
const forearmGeo=shape([[.038,.033,.035],[.019,.054,.050],[-.009,.057,.052],[-.046,.064,.057],[-.107,.056,.052],[-.149,.049,.045],[-.204,.044,.042],[-.232,.045,.044],[-.249,.038,.038],[-.260,.035,.035]],20,.033,true);
const elbowGeo=shape([[.055,.038,.039],[.026,.054,.052],[.002,.060,.057],[-.024,.055,.053],[-.049,.036,.039]],20,.03,true);
const cuffGeo=shape([[.019,.039,.039],[.014,.042,.041],[-.010,.040,.038],[-.019,.036,.035]],18,.012,true);
const wristOffset=new THREE.Vector3(0,.043,.002);

function glove(parent, side, cloth, guard, movable) {
  const hand=new THREE.Group();
  parent.add(hand);
  hand.name=side===1?'Right palm':'Left palm';
  const liner=mat('#383b32',.94), leather=mat('#5c584a',.85), knuckle=mat('#474941',.71);
  piece(hand,shape([[.049,.022,.019],[.030,.030,.021],[.010,.038,.019],
    [-.019,.036,.019],[-.034,.030,.016]],18,.012,true),cloth);
  piece(hand,shape([[.051,.025,.020],[.042,.027,.022],[.029,.029,.021]],16,.014,true),guard);
  const cinch=box(hand,leather,0,.033,.019,.046,.011,.005);
  cinch.rotation.z=side*.12;
  for(let i=0;i<4;i++) {
    const pad=piece(hand,new THREE.SphereGeometry(.0085,10,7),knuckle,side*(-.025+i*.0165),-.017,.014);
    pad.scale.set(.88,1.28,.57);
  }
  const thumb=new THREE.Group();
  thumb.position.set(-side*.031,-.001,-.003);
  const neutralThumb=thumb.position.clone();
  thumb.rotation.set(.64,0,-side*.74);
  cylinder(thumb,cloth,0,-.014,0,.009,.032,10,.010);
  const thumbTip=cylinder(thumb,leather,0,-.033,-.007,.008,.022,10);
  thumbTip.rotation.x=.78;
  mergeMeshes(thumb);
  mergeMeshes(hand);
  hand.add(thumb);

  const joints=[];
  for(let i=0;i<4;i++) {
    const length=[.031,.035,.032,.026][i];
    const base=new THREE.Group(), distal=new THREE.Group();
    base.name=(side===1?'Right ':'Left ')+['index','middle','ring','little'][i];
    distal.name=base.name+' fingertip';
    base.position.set(side*(-.025+i*.0165),-.029,-.001);
    cylinder(base,cloth,0,-length*.47,0,.0075,length,10,.0084);
    distal.position.set(0,-length*.91,0);
    cylinder(distal,leather,0,-.008,0,.0072,.018,10,.0075);
    const tip=piece(distal,new THREE.SphereGeometry(.0076,10,7),liner,0,-.017,-.003);
    tip.scale.set(.95,1.28,.89);
    mergeMeshes(distal);mergeMeshes(base);
    base.add(distal);hand.add(base);joints.push({base,distal});
  }
  let last=-1,lastCradle=-1;
  function openFingers(amount,underhand) {
    if(Math.abs(amount-last)<.002&&Math.abs(underhand-lastCradle)<.002)return;
    last=amount;lastCradle=underhand;
    for(const [i,{base,distal}] of joints.entries()){
      const reach=i<2?1:.47;
      base.rotation.x=(.64+i*.065)*(1-amount*reach);
      distal.rotation.x=(.93+i*.06)*(1-amount*reach);
      base.rotation.z=side*(i-1.5)*amount*.042;
    }
    thumb.position.copy(neutralThumb).lerp(cradleThumbPosition,underhand);
    thumb.rotation.set(.64,0,-side*(.74+amount*.34));
    thumb.quaternion.slerp(cradleThumbRotation,underhand);
  }
  openFingers(0,side===-1?1:0);
  if(!movable)mergeMeshes(hand);
  return {hand,openFingers:movable?openFingers:null};
}

function palmFrame(wrist, back) {
  const y=new THREE.Vector3(...wrist).normalize();
  const x=new THREE.Vector3().crossVectors(y,new THREE.Vector3(...back)).normalize();
  const z=new THREE.Vector3().crossVectors(x,y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
}

function gripRotation(side, sidearm=false) {
  const wrist=new THREE.Vector3(side*.17,side===1?.35:sidearm?.07:-.56,.91).normalize();
  const right=new THREE.Vector3().crossVectors(wrist,new THREE.Vector3(side,0,0)).normalize();
  const outward=new THREE.Vector3().crossVectors(right,wrist);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,wrist,outward));
}

const rightGrip=gripRotation(1),verticalGrip=gripRotation(-1),leftPistolGrip=gripRotation(-1,true);
const cradle=palmFrame([-.85,-.38,.40],[0,-1,0]);
const gunToPalm=cradle.clone().invert();
const cradleThumbPosition=new THREE.Vector3(-.021,.009,.013).applyQuaternion(gunToPalm);
const cradleThumbRotation=new THREE.Quaternion().setFromUnitVectors(down,
  new THREE.Vector3(-.035,.80,-.55).normalize().applyQuaternion(gunToPalm));
const radioPalm=palmFrame([.24,-.63,.74],[1,0,0]);
const reloadPalm=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.55,-1.5,-1.7));

export function createArmRig(parent, {uniform,webbing,vest}, view=false, articulated=true) {
  const guardMaterial=mat('#514f40',.94);
  const arms=[1,-1].map(side=>{
    const upper=segment(parent,sleeveGeo,uniform),fore=segment(parent,forearmGeo,uniform);
    const bendCover=piece(parent,elbowGeo,uniform), cuff=piece(parent,cuffGeo,guardMaterial);
    const {hand,openFingers}=glove(parent,side,webbing,vest,articulated&&side===-1);
    const label=side===1?'Right':'Left';
    upper.mesh.name=label+' upper arm';
    fore.mesh.name=label+' forearm';
    if(!view && articulated) {
      const outside=-side;
      const sleevePocket=piece(upper.mesh,new RoundedBoxGeometry(.024,.092,.084,2,.008),uniform,outside*.065,-.094,.007);
      const flap=box(sleevePocket,vest,outside*.015,.029,.001,.008,.024,.084);
      flap.rotation.z=-outside*.12;
      box(sleevePocket,guardMaterial,outside*.014,-.009,.009,.005,.038,.053);
      for(const y of [-.020,-.008,.004])box(sleevePocket,webbing,outside*.018,y,.007,.003,.002,.036);
      mergeMeshes(sleevePocket);
    }
    return {side,upper,fore,bendCover,cuff,hand,openFingers};
  });
  if(view) parent.traverse(mesh=>{if(mesh.isMesh){mesh.castShadow=false;mesh.receiveShadow=false;}});
  const shoulder=new THREE.Vector3(), wrist=new THREE.Vector3(), palm=new THREE.Vector3(), elbow=new THREE.Vector3();
  const direction=new THREE.Vector3(), pole=new THREE.Vector3(), handRotation=new THREE.Quaternion(), extra=new THREE.Vector3();
  const via=new THREE.Vector3(), contact=new THREE.Vector3(), contactRotation=new THREE.Quaternion();
  return {
    update(gun,body,{radio=0,headMatrix=null,reload=0,shouldered=false}={}) {
      gun.updateMatrix();
      for(const {side,upper,fore,bendCover,cuff,hand,openFingers} of arms) {
        const dominant=side===1;
        palm.copy(dominant?gun.userData.rightGrip:gun.userData.leftGrip).applyMatrix4(gun.matrix);
        let grip=cradle;
        if(dominant)grip=rightGrip;
        else if(gun.userData.sidearm)grip=leftPistolGrip;
        else if(gun.userData.foregrip)grip=verticalGrip;
        handRotation.copy(gun.quaternion).multiply(grip);
        if(view) {
          if(dominant) shoulder.set(.211,-.320,-.16);
          else shoulder.set(-.232,-.408,gun.userData.sidearm?-.19:-.338);
          if(!dominant && reload>0) {
            extra.set(-.071,-.159,gun.userData.sidearm?.043:-.06).applyMatrix4(gun.matrix);
            extra.y-=Math.sin(reload*Math.PI)*.052;
            palm.lerp(extra,reload);
            handRotation.slerp(reloadPalm,reload);
          }
          pole.set(side*.45,-1,.06);
        } else {
          shoulder.set(-side*.215,1.427,dominant?-.004:.047-radio*.055);
          if(!dominant&&shouldered)shoulder.set(.200,1.431,.073);
          shoulder.applyMatrix4(body.matrix);
          pole.set(-side*.35,-.92,.23);
          if(!dominant && radio>0 && headMatrix) {
            // First uncurl on the fore-end. Then travel up in front of the shoulder.
            // The moving head supplies the arrival point even when it tilts into the cup.
            const travel=THREE.MathUtils.smoothstep(radio,.09,1);
            via.set(.305,1.435,.402).applyMatrix4(body.matrix);
            contact.set(.160,1.657,.050).applyMatrix4(headMatrix);
            palm.lerp(via,travel);
            via.lerp(contact,travel);
            palm.lerp(via,travel);
            contactRotation.setFromRotationMatrix(headMatrix).multiply(radioPalm);
            handRotation.slerp(contactRotation,travel);
            pole.set(.48,-.89+.74*travel,.25+1.22*travel);
          }
          pole.applyQuaternion(body.quaternion);
        }
        if(openFingers){
          const amount=view?reload*.83:THREE.MathUtils.smoothstep(radio,0,.24);
          const underhand=grip===cradle?1-Math.max(reload,radio):0;
          openFingers(amount,underhand);
        }
        wrist.copy(wristOffset).applyQuaternion(handRotation).add(palm);
        direction.subVectors(wrist,shoulder);
        let distance=Math.max(.001,direction.length());
        direction.multiplyScalar(1/distance);
        if(shouldered&&!dominant) {
          const advance=clamp(distance-(upperLength+lowerLength-.006),0,.040);
          shoulder.addScaledVector(direction,advance);
          distance-=advance;
        }
        const reach=clamp(distance,.05,upperLength+lowerLength-.002);
        const stretch=Math.max(1,distance/reach);
        const pivot=(upperLength**2-lowerLength**2+reach**2)/(2*reach);
        pole.addScaledVector(direction,-pole.dot(direction)).normalize();
        elbow.copy(shoulder).addScaledVector(direction,pivot*stretch).addScaledVector(pole,Math.sqrt(Math.max(0,upperLength**2-pivot**2)));
        upper.set(shoulder,elbow);upper.mesh.scale.y=elbow.distanceTo(shoulder)/upperLength;
        fore.set(elbow,wrist);fore.mesh.scale.y=wrist.distanceTo(elbow)/lowerLength;
        bendCover.position.copy(elbow);
        bendCover.quaternion.copy(upper.mesh.quaternion).slerp(fore.mesh.quaternion,.5);
        cuff.position.copy(wrist).lerp(elbow,.048);
        cuff.quaternion.copy(fore.mesh.quaternion);
        hand.position.copy(palm);hand.quaternion.copy(handRotation);
      }
    },
  };
}
