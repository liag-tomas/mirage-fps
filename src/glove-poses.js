import { THREE, smoothRingNormals } from './rendering.js';
import { gloveMaterial } from './glove-materials.js';

export function palmFrame(wrist, back) {
  const y=new THREE.Vector3(...wrist).normalize();
  const x=new THREE.Vector3().crossVectors(y,new THREE.Vector3(...back)).normalize();
  const z=new THREE.Vector3().crossVectors(x,y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
}

// The two palms and the seams running along each digit are sculpted in the
// M4 mesh's coordinate system. The final two points describe the fingertip pad.
export const m4Hands={
  right:{
    origin:[.033,-.099,.085],frame:palmFrame([.15,.16,.976],[1,0,0]),
    fingers:[
      [[.028,-.077,.069],[.033,-.069,.050],[.031,-.065,.031],[.024,-.064,.014],[.014,-.066,.004],[.003,-.067,.000],[-.005,-.067,.001]],
      [[.030,-.092,.063],[.029,-.092,.052],[.021,-.092,.040],[.008,-.093,.034],[-.007,-.093,.035],[-.017,-.094,.041],[-.020,-.094,.049]],
      [[.030,-.110,.066],[.029,-.110,.053],[.020,-.111,.040],[.007,-.112,.036],[-.007,-.112,.038],[-.016,-.112,.045],[-.020,-.112,.055]],
      [[.029,-.126,.073],[.028,-.128,.066],[.021,-.130,.055],[.010,-.131,.049],[-.003,-.132,.050],[-.013,-.132,.054],[-.018,-.131,.064]],
      [[.026,-.077,.097],[.016,-.071,.105],[.002,-.070,.104],[-.012,-.073,.100],[-.021,-.077,.091],[-.022,-.081,.080],[-.021,-.084,.069]],
    ],
  },
  left:{
    origin:[-.012,-.033,-.269],frame:palmFrame([-.90,-.20,.39],[0,-1,0]),
    fingers:[
      [[.010,-.030,-.256],[.017,-.024,-.251],[.023,-.018,-.246],[.027,-.010,-.244],[.029,-.004,-.244],[.029,.001,-.245]],
      [[.006,-.031,-.272],[.016,-.026,-.268],[.023,-.019,-.264],[.028,-.010,-.261],[.029,-.003,-.260],[.029,.003,-.261]],
      [[.000,-.033,-.286],[.011,-.027,-.284],[.021,-.022,-.281],[.026,-.013,-.278],[.028,-.007,-.277],[.029,-.002,-.278]],
      [[-.006,-.033,-.300],[.004,-.028,-.299],[.014,-.024,-.297],[.022,-.019,-.294],[.025,-.013,-.292],[.027,-.009,-.292]],
      [[-.019,-.029,-.249],[-.031,-.020,-.254],[-.038,-.008,-.264],[-.039,.002,-.277],[-.038,.008,-.288],[-.036,.011,-.298]],
    ],
  },
};

// First-person contact points on the rounded handguard. The index through
// little fingers curl up its far side while the thumb follows the near side.
export const m4ViewSupport = {
  origin: [-.0105, -.038, -.271],
  frame: palmFrame([-.67, -.52, .53], [.61, -.79, 0]),
  fingers: [
    [[.015,-.020,-.264],[.024,-.011,-.260],[.031,.001,-.257],[.037,.014,-.254],[.034,.028,-.254],[.027,.037,-.255],[.021,.041,-.258]],
    [[.009,-.023,-.278],[.020,-.015,-.275],[.028,-.003,-.272],[.034,.010,-.270],[.033,.023,-.270],[.028,.033,-.272],[.022,.038,-.274]],
    [[.002,-.026,-.292],[.015,-.017,-.290],[.024,-.008,-.288],[.031,.004,-.285],[.034,.016,-.285],[.031,.027,-.286],[.025,.032,-.288]],
    [[-.005,-.029,-.306],[.008,-.025,-.305],[.019,-.015,-.301],[.026,-.007,-.298],[.031,.004,-.298],[.033,.015,-.299],[.028,.022,-.301]],
    [[-.021,-.026,-.251],[-.030,-.015,-.256],[-.036,-.002,-.265],[-.037,.007,-.277],[-.035,.012,-.288],[-.033,.014,-.299],[-.030,.014,-.307]],
  ],
};

const digitNames=['index','middle','ring','little','thumb'];
const digitLengths=[.031,.035,.032,.026];
const radii=[.0082,.0086,.0083,.0072,.0096];
const geometryCache=new Map();
const vec=(x,y,z)=>new THREE.Vector3(x,y,z);

// Wrist is +Y, fingertips are -Y and the palm faces -Z in glove coordinates.
function freeFinger(side,i,pose) {
  if(i===4) {
    const fan=pose==='ear'?.014:pose==='carry'?.005:.008;
    return [[.025,.007,-.002],[.034,-.005,-.009],[.036+fan,-.015,-.018],
      [.039+fan,-.026,-.024],[.038+fan,-.035,-.028]].map(p=>vec(...p));
  }
  const base=vec(.025-i*.0165,-.026,-.001), length=digitLengths[i];
  let first=.65+i*.06, last=first+.94;
  if(pose==='carry'){first=.63+i*.12;last=first+.77;}
  if(pose==='ear'){
    first=i<2?.04:.55+(i-2)*.17;
    last=first+(i<2?.19:.81);
  }
  const fan=(1.5-i)*(pose==='ear'?.0009:.00045)*side;
  const joint=base.clone().add(vec(fan,-Math.cos(first)*length,-Math.sin(first)*length));
  const tip=joint.clone().add(vec(fan,-Math.cos(last)*.022,-Math.sin(last)*.022));
  return [base,base.clone().lerp(joint,.5),joint,joint.clone().lerp(tip,.46),tip];
}

// A continuous, rounded glove finger. All poses share ring topology so the
// renderer can blend the glove as the arm moves without changing meshes.
function digitSurface(points,i,detailed) {
  const rings = detailed ? 24 : 16, sides = detailed ? 16 : 12;
  const stride = detailed ? sides + 1 : sides;
  const curve=new THREE.CatmullRomCurve3(points), positions=[], colors=[], indices=[], uvs=[];
  let tangent=curve.getTangent(0), lateral=vec(1,0,0);
  lateral.addScaledVector(tangent,-tangent.x).normalize();
  const turn=new THREE.Quaternion(),depth=vec(),tint=new THREE.Color();
  for(let row=0;row<=rings;row++){
    const t=row/rings, center=curve.getPoint(t), next=curve.getTangent(t);
    lateral.applyQuaternion(turn.setFromUnitVectors(tangent,next));
    depth.crossVectors(next,lateral).normalize();tangent=next;
    const taper=1-.22*t,cap=t>.80?Math.sqrt(Math.max(.0004,1-((t-.80)/.20)**2)):1;
    const fold=Math.exp(-((t-.44)**2)/.0015)+Math.exp(-((t-.69)**2)/.0011);
    const crease=1-.075*fold;
    const thumbBase = detailed && i === 4 ? 1 + .16 * Math.exp(-(t * t) / .019) : 1;
    const r=radii[i]*taper*crease*cap*thumbBase;
    const shading=THREE.MathUtils.smoothstep(t,.02,.30);
    const knuckle = detailed ? Math.exp(-((t - .28) ** 2) / .032) * .085 - .06 * fold : 0;
    const fingerPad = detailed ? Math.exp(-((t - .73) ** 2) / .014) : 0;
    for(let j=0;j<stride;j++){
      const a=(j%sides)*2*Math.PI/sides, c=Math.cos(a),s=Math.sin(a);
      const padding = 1 + Math.max(0,s) * knuckle;
      const contact = 1 + Math.max(0,-s) * .13 * fingerPad;
      const w=r*Math.sign(c)*Math.abs(c)**.86,h=r*.86*Math.sign(s)*Math.abs(s)**.84*padding*contact;
      positions.push(center.x+lateral.x*w+depth.x*h,center.y+lateral.y*w+depth.y*h,center.z+lateral.z*w+depth.z*h);
      if (detailed) uvs.push(j / sides, t);
      tint.setRGB(.91,.87,.79).multiplyScalar((.89+.11*c)*(1-.21*fold-.23*THREE.MathUtils.smoothstep(t,.74,.98)));
      tint.r = THREE.MathUtils.lerp(1, tint.r, shading);
      tint.g = THREE.MathUtils.lerp(1, tint.g, shading);
      tint.b = THREE.MathUtils.lerp(1, tint.b, shading);
      colors.push(tint.r,tint.g,tint.b);
      if(row<rings&&j<sides){
        const p=row*stride+j, q=row*stride+(j+1)%stride;
        indices.push(p,q,p+stride,q,q+stride,p+stride);
      }
    }
  }
  for(let j=1;j<sides-1;j++)indices.push(0,j+1,j,rings*stride,rings*stride+j,rings*stride+j+1);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  if (detailed) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);g.computeVertexNormals();
  if (detailed) smoothRingNormals(g.getAttribute('normal'), rings + 1, sides);
  return g;
}

function fittedDigit(pose, i, detailed) {
  const origin = vec(...pose.origin), inverse = pose.frame.clone().invert();
  return digitSurface(pose.fingers[i].map(point => vec(...point).sub(origin).applyQuaternion(inverse)), i, detailed);
}

function digitGeometry(side,i,detailed,viewSupport) {
  const key=side+'-'+i+(viewSupport?'-view':detailed?'-detailed':'');
  if(geometryCache.has(key))return geometryCache.get(key);
  const fit=side===1?m4Hands.right:m4Hands.left;
  const base=digitSurface(freeFinger(side,i,'hold'),i,detailed);
  const poses=[fittedDigit(fit,i,detailed),digitSurface(freeFinger(side,i,'carry'),i,detailed),digitSurface(freeFinger(side,i,'ear'),i,detailed)];
  if(viewSupport)poses.push(fittedDigit(m4ViewSupport,i,detailed));
  for(const attribute of ['position','normal'])
    base.morphAttributes[attribute]=poses.map(geometry=>geometry.getAttribute(attribute));
  base.computeBoundingSphere();
  geometryCache.set(key,base);
  return base;
}

export function addGloveDigits(hand,side,fabric,detailed,viewSupport) {
  const material=detailed ? gloveMaterial(fabric, false) : fabric.clone();
  material.vertexColors=true;
  const digits=digitNames.map((name,i)=>{
    const mesh=new THREE.Mesh(digitGeometry(side,i,detailed,viewSupport),material);
    mesh.name=(side===1?'Right ':'Left ')+name;
    mesh.castShadow=mesh.receiveShadow=true;hand.add(mesh);return mesh;
  });
  return function setFingerPose(fitted,release,press,wrap){
    for(const mesh of digits) {
      const weights=mesh.morphTargetInfluences;
      weights[0]=fitted?1-release:0;
      weights[1]=release*(1-press);
      weights[2]=release*press;
      if(viewSupport)weights[3]=wrap?1-release:0;
    }
  };
}
