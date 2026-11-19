import { THREE, mat, box, cylinder, mergeMeshes, clamp } from './rendering.js';

const down = new THREE.Vector3(0,-1,0);

export function shape(rings,segments=16,folds=0) {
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
const sleeveGeo=shape([[.036,.047,.054],[.016,.070,.068],[-.038,.078,.073],[-.109,.074,.071],[-.16,.07,.065],[-.212,.062,.060],[-.243,.064,.064],[-.271,.057,.056],[-.298,.054,.052]],18,.025);
const forearmGeo=shape([[.025,.051,.05],[-.009,.057,.052],[-.046,.064,.057],[-.107,.056,.052],[-.149,.049,.045],[-.204,.044,.042],[-.232,.047,.044],[-.251,.038,.038],[-.273,.037,.036]],16,.033);
const wristOffset=new THREE.Vector3(0,.043,.002);

function glove(parent,side,cloth,guard,view) {
  const hand=new THREE.Group();parent.add(hand);
  const liner=mat('#181e1a',.94), panel=mat('#383c30',.93), knuckle=mat('#44473c',.69), stitch=mat('#666753',1);
  piece(hand,shape([[.046,.021,.017],[.031,.028,.019],[.014,.036,.018],[0,.039,.019],[-.024,.034,.018],[-.037,.029,.016]],16,.02),cloth);
  piece(hand,shape([[.051,.022,.019],[.037,.025,.021],[.026,.027,.020]],12,.02),guard);
  const split=box(hand,panel,0,.018,.020,.051,.016,.006);split.rotation.z=side*.13;
  for(let finger=0;finger<4;finger++) {
    const length=[.029,.036,.035,.027][finger], x=side*(-.025+finger*.0165);
    const curl=finger===0?.34:.59;
    const base=cylinder(hand,panel,x,-.026-length*.15,.003,.008,length,9,.009);
    base.rotation.x=curl;
    const tip=cylinder(hand,liner,x,-.034-length*.54,-.013,.0073,.018,9,.0078);
    tip.rotation.x=1.10;
    const cap=piece(hand,new THREE.SphereGeometry(.008,10,6),knuckle,x,-.022,.013);
    cap.scale.set(.95,1,.57);
    if(view)box(hand,stitch,x,-.037,.001,.010,.003,.004);
  }
  const thumb=cylinder(hand,panel,-side*.037,-.004,-.006,.010,.036,9,.012);
  thumb.rotation.set(.62,0,-side*.58);
  const tip=cylinder(hand,liner,-side*.039,-.018,-.021,.009,.018,9,.010);
  tip.rotation.set(1.1,0,side*.6);
  mergeMeshes(hand);
  return hand;
}

function gripRotation(side, sidearm=false) {
  const wrist=new THREE.Vector3(side*.17,side===1?.35:sidearm?.07:-.56,.91).normalize();
  const right=new THREE.Vector3().crossVectors(wrist,new THREE.Vector3(side,0,0)).normalize();
  const outward=new THREE.Vector3().crossVectors(right,wrist);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,wrist,outward));
}

const rightGrip=gripRotation(1),leftGrip=gripRotation(-1),leftPistolGrip=gripRotation(-1,true);
const upPalm=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.86,-1.66,-.16));
const reloadPalm=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.55,-1.5,-1.7));
const restPalm=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.18,1.22,-.09));

export function createArmRig(parent, {uniform,webbing,vest}, view=false) {
  const arms=[1,-1].map(side=>{
    const upper=segment(parent,sleeveGeo,uniform),fore=segment(parent,forearmGeo,uniform);
    const hand=glove(parent,side,webbing,vest,view);
    return {side,upper,fore,hand};
  });
  if(view) parent.traverse(mesh=>{if(mesh.isMesh){mesh.castShadow=false;mesh.receiveShadow=false;}});
  const shoulder=new THREE.Vector3(), wrist=new THREE.Vector3(), palm=new THREE.Vector3(), elbow=new THREE.Vector3();
  const direction=new THREE.Vector3(), pole=new THREE.Vector3(), handRotation=new THREE.Quaternion(), extra=new THREE.Vector3();
  return {
    update(gun,body,{free=0,radio=0,reload=0}={}) {
      gun.updateMatrix();
      for(const {side,upper,fore,hand} of arms) {
        const dominant=side===1;
        palm.copy(dominant?gun.userData.rightGrip:gun.userData.leftGrip).applyMatrix4(gun.matrix);
        handRotation.copy(gun.quaternion).multiply(dominant?rightGrip:gun.userData.sidearm?leftPistolGrip:leftGrip);
        if(view) {
          if(dominant) shoulder.set(.211,-.320,-.16);
          else shoulder.set(-.232,-.323,gun.userData.sidearm?-.19:-.365);
          if(!dominant && reload>0) {
            extra.set(-.071,-.159,gun.userData.sidearm?.043:-.06).applyMatrix4(gun.matrix);
            extra.y-=Math.sin(reload*Math.PI)*.052;
            palm.lerp(extra,reload);
            handRotation.slerp(reloadPalm,reload);
          }
          pole.set(side*.45,-1,.06);
        } else {
          shoulder.set(-side*.215,1.427,dominant?-.004:.053).applyMatrix4(body.matrix);
          if(!dominant && free>0) {
            const arc=Math.sin(radio*Math.PI);
            extra.set(.306+arc*.14-.174*radio,.936+radio*.767,.086-.061*radio+arc*.083).applyMatrix4(body.matrix);
            palm.lerp(extra,free);
            handRotation.slerp(restPalm,free).slerp(upPalm,radio);
          }
          pole.set(-side*.51,-.81,-.16);
        }
        wrist.copy(wristOffset).applyQuaternion(handRotation).add(palm);
        direction.subVectors(wrist,shoulder);
        const distance=Math.max(.001,direction.length());
        direction.multiplyScalar(1/distance);
        const reach=clamp(distance,.05,upperLength+lowerLength-.002);
        const stretch=Math.max(1,distance/reach);
        const pivot=(upperLength**2-lowerLength**2+reach**2)/(2*reach);
        pole.addScaledVector(direction,-pole.dot(direction)).normalize();
        elbow.copy(shoulder).addScaledVector(direction,pivot*stretch).addScaledVector(pole,Math.sqrt(Math.max(0,upperLength**2-pivot**2)));
        upper.set(shoulder,elbow);upper.mesh.scale.y=elbow.distanceTo(shoulder)/upperLength;
        fore.set(elbow,wrist);fore.mesh.scale.y=wrist.distanceTo(elbow)/lowerLength;
        hand.position.copy(palm);hand.quaternion.copy(handRotation);
      }
    },
  };
}
