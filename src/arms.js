import { THREE, mat, box, mergeMeshes, clamp, smoothRingNormals } from './rendering.js';
import { addGloveDigits, m4Hands, m4ViewSupport, palmFrame } from './glove-poses.js';
import { gloveMaterial } from './glove-materials.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import garmentFit from './assets/viper/garment-fit.json' with { type:'json' };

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
  smoothRingNormals(geometry.getAttribute('normal'), rings.length, segments);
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
  const mesh=geometry ? piece(parent,geometry,material) : new THREE.Group();
  if (!geometry) parent.add(mesh);
  const axis=new THREE.Vector3();
  return {mesh,set(start,end){mesh.position.copy(start);mesh.quaternion.setFromUnitVectors(down,axis.subVectors(end,start).normalize());}};
}

const upperLength=.286,lowerLength=.266;
const sleeveGeo=shape([[.056,.028,.034],[.039,.053,.056],[.012,.071,.070],[-.038,.078,.073],[-.109,.074,.071],[-.16,.07,.065],[-.212,.062,.060],[-.243,.064,.064],[-.271,.057,.056],[-.287,.051,.049],[-.303,.035,.037]],20,.025,true);
const forearmGeo=shape([[.038,.033,.035],[.019,.054,.050],[-.009,.057,.052],[-.046,.064,.057],[-.107,.056,.052],[-.149,.049,.045],[-.204,.044,.042],[-.232,.045,.044],[-.249,.038,.038],[-.260,.035,.035]],20,.033,true);
const elbowGeo=shape([[.055,.038,.039],[.026,.054,.052],[.002,.060,.057],[-.024,.055,.053],[-.049,.036,.039]],20,.03,true);
const cuffGeo=shape([[.019,.039,.039],[.014,.042,.041],[-.010,.040,.038],[-.019,.036,.035]],18,.012,true);
const wristOffset=new THREE.Vector3(0,.043,.002);

const palmBands = [[.060,.019,.016],[.053,.021,.017],[.046,.023,.018],[.039,.026,.019],[.032,.029,.020],
  [.024,.032,.0205],[.014,.035,.020],[.005,.037,.0195],[-.005,.038,.019],[-.014,.0375,.0185],
  [-.022,.0355,.0175],[-.029,.033,.016],[-.036,.028,.014]];
const knuckles = [.024,.008,-.010,-.026];
const smooth = THREE.MathUtils.smoothstep;
const bell = (offset, width) => Math.exp(-((offset / width) ** 2));
let palmGeometry;

function detailedPalm(hand, cloth) {
  if (!palmGeometry) {
    const segments = 36;
    const geometry = shape(palmBands, segments, 0, true);
    const positions = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
    const colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
      const back = smooth(z, .001, .015), inside = smooth(-z, .001, .014);
      let ridge = 0;
      for (const knuckle of knuckles) ridge += bell(x - knuckle, .0075);
      const knucklePad = back * ridge * bell(y + .019, .012);
      const tendon = back * ridge * bell(y - .004, .019);
      const thumbBase = bell(x - .021, .014) * bell(y - .010, .024);
      const littleBase = bell(x + .024, .013) * bell(y + .002, .024);
      const web = smooth(x, .011, .033) * bell(y - .009, .017) * (1 - back * .75);
      const rim = smooth(-y, .016, .036);
      const arch = rim * (.004 * smooth(Math.abs(x), .012, .031) - .002 * ridge);
      positions.setXYZ(i, x + .003 * web, y + arch,
        z + .0026 * knucklePad + .0011 * tendon - inside * (.0041 * thumbBase + .0018 * littleBase));
      uv.setY(i, (.060 - y) / .096);
      const tone = 1 - .05 * knucklePad - .06 * inside * bell(x, .016) * bell(y - .001, .021);
      colors.set([tone, tone, tone], i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    smoothRingNormals(geometry.getAttribute('normal'), palmBands.length, segments);
    palmGeometry = geometry;
  }
  const palm = piece(hand, palmGeometry, gloveMaterial(cloth, true));
  palm.name = 'Glove shell';
}

function glove(parent, side, cloth, guard, fitted, viewSupport) {
  const hand=new THREE.Group();
  parent.add(hand);
  hand.name=side===1?'Right palm':'Left palm';
  if (fitted) {
    detailedPalm(hand, cloth);
  } else {
    const leather=mat('#5c584a',.90);
    piece(hand,shape([[.049,.022,.019],[.030,.030,.021],[.010,.038,.019],
      [-.019,.036,.019],[-.034,.030,.016]],18,.012,true),cloth);
    piece(hand,shape([[.051,.025,.020],[.042,.027,.022],[.029,.029,.021]],16,.014,true),guard);
    const cinch=piece(hand,new RoundedBoxGeometry(.040,.009,.004,2,.0018),leather,0,.034,.020);
    cinch.rotation.z=side*.12;
    const knuckle=mat('#59584b',.78);
    for(let i=0;i<4;i++) {
      const x=.025-i*.0165, surface=.019*Math.sqrt(1-(x/.036)**2);
      const pad=piece(hand,new RoundedBoxGeometry(.0135,.017,.0042,3,.002),knuckle,x,-.016,surface);
      pad.rotation.set(.10,x*13,-x*3);
    }
    if(side===-1)piece(hand,shape([[.031,.013,.003],[.021,.024,.008],[.006,.027,.008],
      [-.014,.024,.006],[-.025,.013,.002]],18,.009,true),leather,0,0,-.017);
    const thumbWeb=piece(hand,shape([[.022,.007,.005],[.015,.014,.011],[.002,.016,.013],
      [-.014,.013,.010],[-.023,.005,.004]],16,.009,true),cloth,.020,.007,-.006);
    thumbWeb.rotation.z=-.28;
    mergeMeshes(hand);
  }
  return {hand,setFingerPose:addGloveDigits(hand,side,cloth,fitted,viewSupport)};
}

const upperSleeveBands = [[0,.062,.059],[.22,.074,.068],[.50,.069,.064],[.65,.064,.059],[.76,.059,.056]];
const uniformShoulderBands = [[-.145,.022,.022],[-.079,.049,.047],[0,.065,.061],
  [.23,.074,.068],[.53,.069,.064],[.69,.064,.059],[.77,.060,.055]];
const elbowSleeveBands = [[.31,.058,.054],[.62,.060,.055],[.84,.059,.052]];
const forearmSleeveBands = [[.24,.057,.052],[.39,.054,.049],[.54,.047,.043],[.69,.039,.036]];
const uniformForearmBands = [[.24,.057,.052],[.39,.053,.048],[.54,.047,.043],[.68,.041,.037]];
const wristBands = [[.25,.038,.034],[.48,.034,.030],[.70,.031,.027],[.88,.028,.024],[1,.026,.022]];
// Coordinates on the glove's wrist, with the last ring tucked under its edge.
const cuffBands = [[.044,.025,.021],[.035,.023,.016]];

function fittedSleeve(parent, uniform, cuffMaterial, label, view, armhole) {
  const sides=armhole?.length??20;
  const textured=Boolean(uniform.normalMap);
  const shoulders=armhole?garmentFit.shoulderBands:view?upperSleeveBands:uniformShoulderBands;
  const elbowBands=textured?[[.22,.059,.054],[.39,.062,.056],[.56,.057,.050],[.71,.063,.055],[.87,.057,.052]]:elbowSleeveBands;
  const forearms=textured?[[.24,.057,.052],[.33,.059,.053],[.43,.050,.046],
    [.53,.052,.047],[.61,.042,.039],[.69,.040,.036]]:view?forearmSleeveBands:uniformForearmBands;
  const bands = [...shoulders, ...elbowBands, ...forearms, ...wristBands, ...cuffBands];
  const geometry = shape(bands.map(([,width,depth],i) => [-i,width,depth]), sides, .024);
  const position = geometry.getAttribute('position').setUsage(THREE.DynamicDrawUsage);
  const normal = geometry.getAttribute('normal').setUsage(THREE.DynamicDrawUsage);
  const profile = position.clone();
  if (view) {
    const cuffIndex = (bands.length - cuffBands.length - 1) * sides * 6;
    geometry.addGroup(0, cuffIndex, 0);
    geometry.addGroup(cuffIndex, geometry.index.count - cuffIndex, 1);
  }
  const mesh = piece(parent, geometry, view ? [uniform, cuffMaterial] : uniform);
  mesh.name = label + (view ? ' combat sleeve' : ' uniform sleeve');
  mesh.frustumCulled = false;

  const center = new THREE.Vector3(), point = new THREE.Vector3(), axis = new THREE.Vector3();
  const attachment = new THREE.Vector3();
  const bendStart = new THREE.Vector3(), bendEnd = new THREE.Vector3(), bendExit = new THREE.Vector3();
  const upper = new THREE.Quaternion(), lower = new THREE.Quaternion();
  const direction = new THREE.Quaternion(), curveTilt = new THREE.Quaternion();
  const wristCurve = new THREE.CubicBezierCurve3();
  const ringAxis = new THREE.Vector3(), upperAxis = new THREE.Vector3();
  let row;
  function placeRing(rotation, scale = 1, pin = 0, bodyMatrix) {
    const first = row++ * (sides + 1);
    for (let i = first; i <= first + sides; i++) {
      point.set(profile.getX(i) * scale, 0, profile.getZ(i) * scale).applyQuaternion(rotation).add(center);
      if(pin){
        attachment.fromArray(armhole[(i-first)%sides]).applyMatrix4(bodyMatrix);
        point.lerp(attachment,pin);
      }
      position.setXYZ(i, point.x, point.y, point.z);
    }
  }
  function alignRing(tangent) {
    ringAxis.copy(down).applyQuaternion(direction);
    curveTilt.setFromUnitVectors(ringAxis, tangent);
    direction.premultiply(curveTilt);
  }

  return (shoulder, elbow, wrist, palm, gloveRotation, handScale, bodyMatrix) => {
    row = 0;
    upper.setFromUnitVectors(down, upperAxis.subVectors(elbow, shoulder).normalize());
    lower.setFromUnitVectors(upperAxis, axis.subVectors(wrist, elbow).normalize()).multiply(upper);
    for (const [t,,,pin] of shoulders) {
      center.lerpVectors(shoulder, elbow, t);
      placeRing(upper,1,pin,bodyMatrix);
    }
    bendStart.copy(center);
    bendEnd.lerpVectors(elbow, wrist, forearms[0][0]);
    bendExit.subVectors(bendEnd, elbow);
    for (const [t] of elbowBands) {
      center.copy(bendStart).multiplyScalar((1-t)**2).addScaledVector(elbow, 2*t*(1-t)).addScaledVector(bendEnd, t*t);
      direction.slerpQuaternions(upper, lower, t);
      axis.subVectors(elbow, bendStart).multiplyScalar(1-t).addScaledVector(bendExit, t).normalize();
      alignRing(axis);
      placeRing(direction);
    }
    for (const [t] of forearms) {
      center.lerpVectors(elbow, wrist, t);
      placeRing(lower);
    }
    wristCurve.v0.copy(center);
    wristCurve.v1.set(0, -.035, 0).applyQuaternion(lower).add(center);
    wristCurve.v2.set(0, .077 * handScale, wristOffset.z * handScale).applyQuaternion(gloveRotation).add(palm);
    wristCurve.v3.set(0, .053 * handScale, wristOffset.z * handScale).applyQuaternion(gloveRotation).add(palm);
    for (const [t] of wristBands) {
      wristCurve.getPoint(t, center);
      wristCurve.getPoint(t - .001, axis).sub(center).negate().normalize();
      direction.slerpQuaternions(lower, gloveRotation, t);
      alignRing(axis);
      placeRing(direction, THREE.MathUtils.lerp(1, handScale, t));
    }
    for (const [y] of cuffBands) {
      center.set(0, y * handScale, wristOffset.z * handScale).applyQuaternion(gloveRotation).add(palm);
      placeRing(gloveRotation, handScale);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    smoothRingNormals(normal, bands.length, sides, point);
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
const viewSupportOrigin = new THREE.Vector3(...m4ViewSupport.origin);
const carryPalm=palmFrame([.64,-.69,-.33],[.78,.34,.36]);
const radioPalm=palmFrame([.24,-.63,.74],[1,0,0]);
const ease=THREE.MathUtils.smootherstep;

export function createArmRig(parent, {uniform,webbing,vest,armholes}, view=false, articulated=true) {
  const guardMaterial=mat('#514f40',.94);
  const detailed = view || articulated;
  const arms=[1,-1].map(side=>{
    const {hand,setFingerPose}=glove(parent,side,webbing,vest,detailed,view && side === -1);
    const label=side===1?'Right':'Left';
    const armhole=armholes?.[side===1?'negative':'positive'];
    const sleeve = detailed ? fittedSleeve(parent,uniform,guardMaterial,label,view,armhole) : null;
    if (view) return {side,hand,setFingerPose,sleeve};
    const upper=segment(parent,detailed ? null : sleeveGeo,uniform);
    const fore=segment(parent,detailed ? null : forearmGeo,uniform);
    const bendCover = detailed ? null : piece(parent,elbowGeo,uniform);
    const cuff = detailed ? null : piece(parent,cuffGeo,guardMaterial);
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
    return {side,upper,fore,bendCover,cuff,hand,setFingerPose,sleeve};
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
      const m4=gun.name==='m4a1';
      for(const {side,upper,fore,bendCover,cuff,hand,setFingerPose,sleeve} of arms) {
        const dominant=side===1;
        const wrap = view && !dominant && m4 && !gun.userData.foregrip;
        const gripPoint = dominant ? gun.userData.rightGrip : wrap ? viewSupportOrigin : gun.userData.leftGrip;
        palm.copy(gripPoint).applyMatrix4(gun.matrix);
        let grip=cradle;
        if(dominant)grip=m4?m4Hands.right.frame:rightGrip;
        else if(gun.userData.sidearm)grip=leftPistolGrip;
        else if(gun.userData.foregrip)grip=verticalGrip;
        else if(wrap)grip=m4ViewSupport.frame;
        handRotation.copy(gun.quaternion).multiply(grip);
        const fitted=grip===cradle||grip===m4Hands.right.frame;
        let release=0,press=0,wristFollow=0;
        if(view) {
          pole.set(side*.45,-1,.06);
          if(dominant && m4) {
            shoulder.set(.17,-.402,.16);
            pole.set(.88,.16,.44);
          } else if(dominant) shoulder.set(.211,-.320,-.16);
          else if(wrap) {
            // Keep the support elbow below and behind the wrist through ADS.
            shoulder.set(-.255,-.46,-.375);
            pole.set(-.40,-.50,.77);
          } else shoulder.set(-.232,-.408,gun.userData.sidearm?-.19:-.338);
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
          if (dominant && !combat && !gun.userData.sidearm) pole.set(-.63,-.54,.30);
          pole.applyQuaternion(body.quaternion);
        }
        if (!dominant && reloadHand) {
          extra.copy(reloadHand.position).applyMatrix4(gun.matrix);
          palm.lerp(extra, reloadHand.weight);
          contactRotation.copy(gun.quaternion).multiply(reloadHand.rotation);
          handRotation.slerp(contactRotation, reloadHand.weight);
          release = reloadHand.weight;
        }
        setFingerPose(fitted,release,press,wrap);
        hand.scale.setScalar(handScale);
        locateElbow(handScale,shouldered&&!dominant);
        if(wristFollow>0){
          wristAxis.set(0,1,0).applyQuaternion(handRotation);
          elbowAxis.subVectors(elbow,palm).normalize();
          wristSwing.setFromUnitVectors(wristAxis,elbowAxis).multiply(handRotation);
          handRotation.slerp(wristSwing,wristFollow);
          locateElbow(handScale,false);
        }
        if (upper) {
          upper.set(shoulder,elbow);upper.mesh.scale.y=elbow.distanceTo(shoulder)/upperLength;
          fore.set(elbow,wrist);fore.mesh.scale.y=wrist.distanceTo(elbow)/lowerLength;
        }
        if (sleeve) {
          if (parent.visible) sleeve(shoulder, elbow, wrist, palm, handRotation, handScale,body?.matrix);
        } else {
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
