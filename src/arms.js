import { THREE, mat, box, mergeMeshes, clamp } from './rendering.js';
import { addGloveDigits, m4Hands, palmFrame } from './glove-poses.js';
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

function glove(parent, side, cloth, guard, view) {
  const hand=new THREE.Group();
  parent.add(hand);
  hand.name=side===1?'Right palm':'Left palm';
  const leather=mat('#5c584a',.85), knuckle=mat('#59584b',.78);
  piece(hand,shape([[.049,.022,.019],[.030,.030,.021],[.010,.038,.019],
    [-.019,.036,.019],[-.034,.030,.016]],18,.012,true),cloth);
  if (!view) piece(hand,shape([[.051,.025,.020],[.042,.027,.022],[.029,.029,.021]],16,.014,true),guard);
  const cinch=piece(hand,new RoundedBoxGeometry(.040,.009,.004,2,.0018),leather,0,.034,.020);
  cinch.rotation.z=side*.12;
  if(side===-1)piece(hand,shape([[.031,.013,.003],[.021,.024,.008],[.006,.027,.008],
    [-.014,.024,.006],[-.025,.013,.002]],18,.009,true),leather,0,0,-.017);
  const thumbWeb=piece(hand,shape([[.022,.007,.005],[.015,.014,.011],[.002,.016,.013],
    [-.014,.013,.010],[-.023,.005,.004]],16,.009,true),cloth,.020,.007,-.006);
  thumbWeb.rotation.z=-.28;
  for(let i=0;i<4;i++) {
    const x=.025-i*.0165, surface=.019*Math.sqrt(1-(x/.036)**2);
    const pad=piece(hand,new RoundedBoxGeometry(.0135,.017,.0042,3,.002),knuckle,x,-.016,surface);
    pad.rotation.set(.10,x*13,-x*3);
  }
  mergeMeshes(hand);
  return {hand,setFingerPose:addGloveDigits(hand,side,cloth)};
}

const upperSleeveBands = [[0,.062,.059],[.22,.074,.068],[.53,.069,.064],[.74,.063,.059],[.86,.059,.056]];
const elbowSleeveBands = [[.31,.058,.054],[.62,.060,.055],[.84,.059,.052]];
const forearmSleeveBands = [[.17,.057,.052],[.34,.054,.049],[.53,.047,.043],[.69,.039,.036],[.81,.032,.030],[.89,.028,.026]];
// Coordinates on the glove's wrist, with the last ring tucked under its edge.
const cuffBands = [[.065,.031,.028],[.054,.029,.025],[.044,.026,.022],[.035,.026,.021]];

function firstPersonSleeve(parent, uniform, cuffMaterial, label) {
  const sides = 20;
  const bands = [...upperSleeveBands, ...elbowSleeveBands, ...forearmSleeveBands, ...cuffBands];
  const geometry = shape(bands.map(([,width,depth],i) => [-i,width,depth]), sides, .024);
  const position = geometry.getAttribute('position').setUsage(THREE.DynamicDrawUsage);
  const normal = geometry.getAttribute('normal').setUsage(THREE.DynamicDrawUsage);
  const profile = position.clone();
  const cuffIndex = (bands.length - cuffBands.length) * sides * 6;
  geometry.addGroup(0, cuffIndex, 0);
  geometry.addGroup(cuffIndex, geometry.index.count - cuffIndex, 1);
  const mesh = piece(parent, geometry, [uniform, cuffMaterial]);
  mesh.name = label + ' combat sleeve';
  mesh.frustumCulled = false;

  const center = new THREE.Vector3(), point = new THREE.Vector3(), axis = new THREE.Vector3();
  const bendStart = new THREE.Vector3(), bendEnd = new THREE.Vector3();
  const upper = new THREE.Quaternion(), lower = new THREE.Quaternion(), bend = new THREE.Quaternion();
  const direction = new THREE.Quaternion();
  let row;
  function placeRing(rotation, scale = 1) {
    const first = row++ * (sides + 1);
    for (let i = first; i <= first + sides; i++) {
      point.set(profile.getX(i) * scale, 0, profile.getZ(i) * scale).applyQuaternion(rotation).add(center);
      position.setXYZ(i, point.x, point.y, point.z);
    }
  }

  return (shoulder, elbow, wrist, palm, gloveRotation, handScale) => {
    row = 0;
    upper.setFromUnitVectors(down, axis.subVectors(elbow, shoulder).normalize());
    lower.setFromUnitVectors(down, axis.subVectors(wrist, elbow).normalize());
    bend.slerpQuaternions(upper, lower, .5);
    for (const [t] of upperSleeveBands) {
      center.lerpVectors(shoulder, elbow, t);
      direction.slerpQuaternions(upper, bend, THREE.MathUtils.smoothstep(t, .60, 1));
      placeRing(direction);
    }
    bendStart.copy(center);
    bendEnd.lerpVectors(elbow, wrist, forearmSleeveBands[0][0]);
    for (const [t] of elbowSleeveBands) {
      center.copy(bendStart).multiplyScalar((1-t)**2).addScaledVector(elbow, 2*t*(1-t)).addScaledVector(bendEnd, t*t);
      direction.slerpQuaternions(upper, lower, t);
      placeRing(direction);
    }
    for (const [t] of forearmSleeveBands) {
      center.lerpVectors(elbow, wrist, t);
      direction.slerpQuaternions(bend, lower, THREE.MathUtils.smoothstep(t, 0, .38));
      direction.slerp(gloveRotation, THREE.MathUtils.smoothstep(t, .67, 1));
      placeRing(direction);
    }
    for (const [y] of cuffBands) {
      center.set(0, y * handScale, wristOffset.z * handScale).applyQuaternion(gloveRotation).add(palm);
      placeRing(gloveRotation, handScale);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    for (let i = 0; i < position.count; i += sides + 1) {
      const last = i + sides;
      point.set(normal.getX(i) + normal.getX(last), normal.getY(i) + normal.getY(last), normal.getZ(i) + normal.getZ(last)).normalize();
      normal.setXYZ(i, point.x, point.y, point.z);
      normal.setXYZ(last, point.x, point.y, point.z);
    }
  };
}

function gripRotation(side, sidearm=false) {
  const wrist=new THREE.Vector3(side*.17,side===1?.35:sidearm?.07:-.56,.91).normalize();
  const right=new THREE.Vector3().crossVectors(wrist,new THREE.Vector3(side,0,0)).normalize();
  const outward=new THREE.Vector3().crossVectors(right,wrist);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,wrist,outward));
}

const rightGrip=gripRotation(1),verticalGrip=gripRotation(-1),leftPistolGrip=gripRotation(-1,true);
const cradle=m4Hands.left.frame;
const carryPalm=palmFrame([.64,-.69,-.33],[.78,.34,.36]);
const radioPalm=palmFrame([.24,-.63,.74],[1,0,0]);
const ease=THREE.MathUtils.smootherstep;

export function createArmRig(parent, {uniform,webbing,vest}, view=false, articulated=true) {
  const guardMaterial=mat('#514f40',.94);
  const arms=[1,-1].map(side=>{
    const {hand,setFingerPose}=glove(parent,side,webbing,vest,view);
    const label=side===1?'Right':'Left';
    if (view) return {side,hand,setFingerPose,viewSleeve:firstPersonSleeve(parent,uniform,guardMaterial,label)};
    const upper=segment(parent,sleeveGeo,uniform),fore=segment(parent,forearmGeo,uniform);
    const bendCover=piece(parent,elbowGeo,uniform), cuff=piece(parent,cuffGeo,guardMaterial);
    upper.mesh.name=label+' upper arm';
    fore.mesh.name=label+' forearm';
    if(articulated) {
      const outside=-side;
      const sleevePocket=piece(upper.mesh,new RoundedBoxGeometry(.024,.092,.084,2,.008),uniform,outside*.065,-.094,.007);
      const flap=box(sleevePocket,vest,outside*.015,.029,.001,.008,.024,.084);
      flap.rotation.z=-outside*.12;
      box(sleevePocket,guardMaterial,outside*.014,-.009,.009,.005,.038,.053);
      for(const y of [-.020,-.008,.004])box(sleevePocket,webbing,outside*.018,y,.007,.003,.002,.036);
      mergeMeshes(sleevePocket);
    }
    return {side,upper,fore,bendCover,cuff,hand,setFingerPose};
  });
  if(view) parent.traverse(mesh=>{if(mesh.isMesh){mesh.castShadow=false;mesh.receiveShadow=false;}});
  const shoulder=new THREE.Vector3(), wrist=new THREE.Vector3(), palm=new THREE.Vector3(), elbow=new THREE.Vector3();
  const direction=new THREE.Vector3(), pole=new THREE.Vector3(), handRotation=new THREE.Quaternion(), extra=new THREE.Vector3();
  const contact=new THREE.Vector3(), contactRotation=new THREE.Quaternion();
  const carryRotation=new THREE.Quaternion(), approachOffset=new THREE.Vector3();
  const wristAxis=new THREE.Vector3(), elbowAxis=new THREE.Vector3(), wristSwing=new THREE.Quaternion();
  const elbowPlane=new THREE.Vector3();
  function locateElbow(scale,advanceShoulder){
    wrist.copy(wristOffset).multiplyScalar(scale).applyQuaternion(handRotation).add(palm);
    direction.subVectors(wrist,shoulder);
    let distance=Math.max(.001,direction.length());
    direction.multiplyScalar(1/distance);
    if(advanceShoulder){
      const advance=clamp(distance-(upperLength+lowerLength-.006),0,.040);
      shoulder.addScaledVector(direction,advance);distance-=advance;
    }
    const reach=clamp(distance,.05,upperLength+lowerLength-.002);
    const pivot=(upperLength**2-lowerLength**2+reach**2)/(2*reach);
    elbowPlane.copy(pole).addScaledVector(direction,-pole.dot(direction)).normalize();
    elbow.copy(shoulder).addScaledVector(direction,pivot*Math.max(1,distance/reach))
      .addScaledVector(elbowPlane,Math.sqrt(Math.max(0,upperLength**2-pivot**2)));
  }
  return {
    update(gun,body,{radio=0,headMatrix=null,reloadHand=null,shouldered=false,combat=false}={}) {
      gun.updateMatrix();
      const handScale=gun.scale.x;
      for(const {side,upper,fore,bendCover,cuff,hand,setFingerPose,viewSleeve} of arms) {
        const dominant=side===1;
        palm.copy(dominant?gun.userData.rightGrip:gun.userData.leftGrip).applyMatrix4(gun.matrix);
        let grip=cradle;
        if(dominant)grip=gun.name==='m4a1'?m4Hands.right.frame:rightGrip;
        else if(gun.userData.sidearm)grip=leftPistolGrip;
        else if(gun.userData.foregrip)grip=verticalGrip;
        handRotation.copy(gun.quaternion).multiply(grip);
        const fitted=grip===cradle||grip===m4Hands.right.frame;
        let release=0,press=0,wristFollow=0;
        if(view) {
          if(dominant) shoulder.set(.211,-.320,-.16);
          else shoulder.set(-.232,-.408,gun.userData.sidearm?-.19:-.338);
          pole.set(side*.45,-1,.06);
        } else {
          shoulder.set(-side*.215,1.427,dominant?-.004:.047-radio*.055);
          if(!dominant&&shouldered)shoulder.set(.200,1.431,.073);
          shoulder.applyMatrix4(body.matrix);
          pole.set(-side*.35,-.92,.23);
          if(!dominant && radio>0 && headMatrix) {
            // Leave the underside first. Between the chest and the ear the
            // fingers stay softly curled and point back towards the character.
            const travel=ease(radio,.09,1);
            const clearance=ease(radio,0,.20)*(1-ease(radio,.24,.63));
            approachOffset.set(-.008,-.019,.002).applyQuaternion(gun.quaternion);
            palm.addScaledVector(approachOffset,clearance);
            contact.set(.160,1.657,.050).applyMatrix4(headMatrix);
            palm.lerp(contact,travel);
            approachOffset.set(0,0,.042).applyQuaternion(body.quaternion);
            palm.addScaledVector(approachOffset,4*travel*(1-travel));
            carryRotation.copy(body.quaternion).multiply(carryPalm);
            contactRotation.setFromRotationMatrix(headMatrix).multiply(radioPalm);
            handRotation.slerp(carryRotation,ease(radio,.08,.68));
            handRotation.slerp(contactRotation,ease(radio,.51,.99));
            release=ease(radio,0,.27);
            press=ease(radio,.70,.97);
            wristFollow=.68*ease(radio,.045,.28)*(1-ease(radio,.74,.98));
            pole.set(.35-.11*travel,-.92+.10*travel,.23+.53*travel+.53*ease(travel,.48,1));
          }
          if (!dominant && !combat && !gun.userData.sidearm) {
            // Ease into the radio pose as the support hand lets go.
            const gripWeight = 1 - release;
            pole.x -= .06 * gripWeight;
            pole.z -= .20 * gripWeight;
          }
          pole.applyQuaternion(body.quaternion);
        }
        if (!dominant && reloadHand) {
          extra.copy(reloadHand.position).applyMatrix4(gun.matrix);
          palm.lerp(extra, reloadHand.weight);
          contactRotation.copy(gun.quaternion).multiply(reloadHand.rotation);
          handRotation.slerp(contactRotation, reloadHand.weight);
          release = reloadHand.weight;
        }
        setFingerPose(fitted,release,press);
        hand.scale.setScalar(handScale);
        locateElbow(handScale,shouldered&&!dominant);
        if(wristFollow>0){
          wristAxis.set(0,1,0).applyQuaternion(handRotation);
          elbowAxis.subVectors(elbow,palm).normalize();
          wristSwing.setFromUnitVectors(wristAxis,elbowAxis).multiply(handRotation);
          handRotation.slerp(wristSwing,wristFollow);
          locateElbow(handScale,false);
        }
        if (viewSleeve) {
          viewSleeve(shoulder, elbow, wrist, palm, handRotation, handScale);
        } else {
          upper.set(shoulder,elbow);upper.mesh.scale.y=elbow.distanceTo(shoulder)/upperLength;
          fore.set(elbow,wrist);fore.mesh.scale.y=wrist.distanceTo(elbow)/lowerLength;
          bendCover.position.copy(elbow);
          bendCover.quaternion.copy(upper.mesh.quaternion).slerp(fore.mesh.quaternion,.5);
          cuff.position.copy(wrist).lerp(elbow,.048);
          cuff.quaternion.copy(fore.mesh.quaternion);
        }
        hand.position.copy(palm);hand.quaternion.copy(handRotation);
      }
    },
  };
}
