import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createOperator, createFirstPersonArms } from '../src/human.js';
import { makeWeapon } from '../src/weapons.js';
import { createMagazineAnimation, poseViewWeapon } from '../src/combat-view.js';
import garmentFit from '../src/assets/viper/garment-fit.json' with { type:'json' };

const canvasContext=new Proxy({}, {get:(obj,key)=>obj[key]||(()=>{})});
globalThis.document={createElement:()=>({getContext:()=>canvasContext})};

const tipOf=(digit,target=new THREE.Vector3())=>
  digit.getVertexPosition(digit.geometry.getAttribute('position').count-1,target);

test('iron sights and magnified optics contain no red-dot reticle', () => {
  const reticle = (id, optic) => {
    const names = [];
    makeWeapon(id,{optic}).traverse(object => {
      const name = object.material?.name;
      if (['Red-dot reticle','Scope crosshair','Holographic ring'].includes(name)) names.push(name);
    });
    return names;
  };
  assert.deepEqual(reticle('m4a1',0), []);
  assert.deepEqual(reticle('m1911',0), []);
  assert.deepEqual(reticle('m4a1',1), ['Red-dot reticle']);
  assert.deepEqual(reticle('m4a1',2), ['Scope crosshair']);
  assert.deepEqual(reticle('mk14',0), ['Scope crosshair']);
  assert.deepEqual(reticle('m4a1',3), ['Holographic ring']);
});

test('the fitted combat sleeves stay tucked into both gloves throughout a reload', () => {
  const root = new THREE.Group(), arms = new THREE.Group(), gun = makeWeapon('m4a1');
  gun.scale.setScalar(.79);
  root.add(arms, gun);
  const rig = createFirstPersonArms(arms);
  const magazine = createMagazineAnimation(gun);
  const point = new THREE.Vector3();
  for (const reload of [0,.33,.48,.62,.76,.93,1]) {
    poseViewWeapon(gun,{aim:0,bob:0,bobScale:0,turnX:0,turnY:0,kick:0,reload,switching:0,aspect:16/9});
    rig.update(gun, undefined, {reloadHand:magazine(reload)});
    root.updateMatrixWorld(true);
    for (const side of ['Left', 'Right']) {
      const sleeve = arms.getObjectByName(side + ' combat sleeve');
      const palm = arms.getObjectByName(side + ' palm');
      const positions = sleeve.geometry.getAttribute('position');
      const uv = sleeve.geometry.getAttribute('uv');
      assert.ok(sleeve.geometry.getAttribute('normal').array.every(Number.isFinite));
      for (let i = 0; i < positions.count; i++) {
        if (uv.getY(i) !== 1) continue;
        palm.worldToLocal(sleeve.localToWorld(point.fromBufferAttribute(positions, i)));
        assert.ok(Math.abs(point.y - .035) < .00001);
        assert.ok(Math.abs(point.x) < .028 && Math.abs(point.z) < .025);
      }
    }
  }
});

test('lobby cuffs stay inside the glove shells through the radio gesture', () => {
  const random = Math.random;
  let actor;
  Math.random = () => .8;
  try { actor = createOperator(); }
  finally { Math.random = random; }

  const {root} = actor;
  const ray = new THREE.Raycaster();
  const edge = new THREE.Vector3(), center = new THREE.Vector3(), outside = new THREE.Vector3();
  const wrist = new THREE.Vector3(), elbow = new THREE.Vector3(), wristAxis = new THREE.Vector3();
  let elapsed = 0;
  for (const frame of [0, 151, 196, 268, 315]) {
    while (elapsed < frame) actor.animate(1 / 60, ++elapsed / 60);
    root.updateMatrixWorld(true);
    for (const side of ['Left', 'Right']) {
      const sleeve = root.getObjectByName(side + ' uniform sleeve');
      const palm = root.getObjectByName(side + ' palm');
      const shell = palm.getObjectByName('Glove shell');
      const positions = sleeve.geometry.getAttribute('position');
      const uv = sleeve.geometry.getAttribute('uv');
      assert.ok(shell?.visible && shell.geometry.index, side + ' glove uses its own intact shell');
      assert.ok(sleeve.geometry.getAttribute('normal').array.every(Number.isFinite));
      for (let i = 0; i < positions.count; i++) {
        if (uv.getY(i) !== 1) continue;
        sleeve.localToWorld(edge.fromBufferAttribute(positions, i));
        const localY = palm.worldToLocal(center.copy(edge)).y;
        assert.ok(Math.abs(localY - .035) < .00001);
        palm.localToWorld(center.set(0, localY, 0));
        outside.copy(edge).lerp(center, -3);
        ray.set(outside, center.sub(outside).normalize());
        const hit = ray.intersectObject(shell, false)[0];
        assert.ok(hit && hit.distance <= outside.distanceTo(edge) + .0001, side + ' cuff edge is covered by the glove');
      }
    }
    const palm = root.getObjectByName('Right palm');
    palm.localToWorld(wrist.set(0, .043, .002));
    root.getObjectByName('Right forearm').getWorldPosition(elbow);
    wristAxis.set(0, 1, 0).transformDirection(palm.matrixWorld);
    assert.ok(elbow.sub(wrist).normalize().dot(wristAxis) > .42, 'dominant wrist follows the forearm');
  }
});

test('the VIPER shirt stays sewn at the shoulders and the trousers tuck into both boots during movement', () => {
  const {armholes,ankleCuffs}=garmentFit;
  const outfit={
    uniform:new THREE.MeshStandardMaterial({normalMap:new THREE.DataTexture()}),
    armholes,
    attach(slot,parent){
      const anchor=new THREE.Group();
      anchor.name=slot;
      parent.add(anchor);
      return anchor;
    },
  };
  const lobby=createOperator({outfit}),field=createOperator({outfit,combat:true});
  const p=new THREE.Vector3(),edge=new THREE.Vector3();
  function checkFit(actor){
    actor.root.updateMatrixWorld(true);
    for(const [name,seam] of [['Right',armholes.negative],['Left',armholes.positive]]){
      const sleeve=actor.root.getObjectByName(name+' uniform sleeve');
      const positions=sleeve.geometry.getAttribute('position');
      for(let i=0;i<=seam.length;i++){
        edge.fromArray(seam[i%seam.length]).applyMatrix4(actor.body.matrix);
        assert.ok(edge.distanceTo(p.fromBufferAttribute(positions,i))<1e-6,'sewn shoulder stays pinned to jacket');
      }
    }
    const trouser=actor.root.getObjectByName('VIPER contoured combat trousers');
    const rest=trouser.geometry.getAttribute('clothPosition'),positions=trouser.geometry.getAttribute('position');
    const cuffEnd=ankleCuffs.at(-1)[0],seen=new Set();
    for(let i=0;i<rest.count;i++){
      if(Math.abs(rest.getY(i)-(.015+cuffEnd))>.0013)continue;
      const side=rest.getX(i)<0?'l':'r';
      const boot=actor.root.getObjectByName('boot_'+side);
      boot.worldToLocal(trouser.localToWorld(p.fromBufferAttribute(positions,i)));
      assert.ok(Math.abs(p.x)<.042&&Math.abs(p.z)<.044&&Math.abs(p.y-cuffEnd)<.0013,'cuff hides under boot lining');
      seen.add(side);
    }
    assert.equal(seen.size,2);
  }
  for(let i=1;i<=600;i++){
    lobby.animate(1/60,i/60);
    field.animate(1/60,i/60,i<=300,i>300,{aim:.8,pitch:-.3});
    if(i%25===0){checkFit(lobby);checkFit(field);}
  }
});

function surface(gun,object,start,direction){
  const ray=new THREE.Raycaster(new THREE.Vector3(...start).applyMatrix4(gun.matrixWorld),
    new THREE.Vector3(...direction).transformDirection(gun.matrixWorld));
  const hit=ray.intersectObject(object,true)[0];
  assert.ok(hit,'expected to intersect the visible surface of '+object.name);
  return gun.worldToLocal(hit.point);
}

test('the support hand releases the fore-end, touches the ear with the elbow in front, and returns',()=>{
  const actor=createOperator(), root=actor.root;
  const head=root.getObjectByName('Head'), palm=root.getObjectByName('Left palm');
  const index=root.getObjectByName('Left index'), middle=root.getObjectByName('Left middle');
  const elbow=root.getObjectByName('Left forearm'), shoulder=root.getObjectByName('Left upper arm');
  const socket=new THREE.Vector3(), tip=new THREE.Vector3(), inverseHead=new THREE.Matrix4();
  const curled=tipOf(index),dt=1/60, wrist=new THREE.Vector3(),toElbow=new THREE.Vector3();
  const prevRotation=palm.quaternion.clone();
  let opening=false,contact=false,returned=false,left=0,right=0,descending=0,previousGap=0;
  // The first action and the first direction are random. This covers either ordering.
  for(let frame=0;frame<60*22;frame++){
    actor.animate(dt,frame*dt);
    root.updateMatrixWorld(true);
    const gap=palm.position.distanceTo(socket.copy(actor.gun.userData.leftGrip).applyMatrix4(actor.gun.matrix));
    const uncurl=tipOf(index,tip).distanceTo(curled);
    if(gap<.012&&uncurl>.004)opening=true;
    if(palm.position.y>1.565 && Math.abs(head.rotation.y-.035)<.00015){
      inverseHead.copy(head.children[0].matrixWorld).invert();
      tipOf(middle,tip).applyMatrix4(middle.matrixWorld).applyMatrix4(inverseHead);
      // Outer face of the left ear cushion, in the unposed head's coordinates.
      assert.ok(tip.x>.129 && tip.x<.149 && Math.abs(tip.y-1.701)<.033 && Math.abs(tip.z+.016)<.030);
      assert.ok(elbow.position.z>shoulder.position.z+.14,'elbow stays on the front side of the shoulder');
      assert.ok(elbow.position.y<palm.position.y-.055,'forearm rises from elbow to hand');
      contact=true;
    }
    if(contact&&gap<previousGap&&gap>.15&&gap<.46){
      // The hand travels down the chest, with its fingertips towards the body.
      tipOf(index,tip).applyMatrix4(index.matrixWorld);
      assert.ok(tip.x<palm.position.x+.012,'returning fingertips must not flare outwards');
      wrist.set(0,1,0).applyQuaternion(palm.quaternion);
      toElbow.subVectors(elbow.position,palm.position).normalize();
      assert.ok(wrist.dot(toElbow)>.85,'wrist follows the forearm through the middle of the return');
      assert.ok(elbow.position.x-shoulder.position.x<.20,'elbow stays close to the body');
      descending++;
    }
    assert.ok(prevRotation.angleTo(palm.quaternion)<.14,'no frame-to-frame wrist flip');
    prevRotation.copy(palm.quaternion);previousGap=gap;
    if(contact&&gap<.0001&&uncurl<.0004)returned=true;
    if(Math.abs(head.rotation.y)>.74) {
      assert.ok(gap<.0001,'support hand stays attached throughout a look to either side');
      if(head.rotation.y>0)left++;else right++;
    }
    assert.ok(elbow.scale.y<1.035&&shoulder.scale.y<1.035,'gesture stays within reach');
  }
  assert.ok(opening&&contact&&descending>15&&returned,'release, contact, return path, and regrip all occurred');
  assert.ok(left>20&&right>20,'both directions have a visible dwell');
});

test('the M4 magazine has a vertical upper section, a shallow forward curve, and a seated floorplate',()=>{
  const gun=makeWeapon('m4a1');
  gun.updateMatrixWorld(true);
  const centers=[-.105,-.136,-.161,-.184,-.212].map(y=>{
    const front=surface(gun,gun,[0,y,-.28],[0,0,1]).z;
    const rear=surface(gun,gun,[0,y,-.024],[0,0,-1]).z;
    assert.ok(rear-front>.077&&rear-front<.084);
    return (front+rear)/2;
  });
  assert.ok(Math.abs(centers[0]-centers[1])<.0015);
  for(let i=2;i<centers.length;i++)assert.ok(centers[i]<centers[i-1]);
  const bend=centers[0]-centers.at(-1);
  assert.ok(bend>.012&&bend<.020);
  const floor=z=>surface(gun,gun,[0,-.28,z],[0,1,0]).y;
  assert.ok(Math.abs(floor(-.13)-floor(-.078))<.0025);
});

test('the rendered M4 gloves meet the actual grip, trigger and handguard in both camera rigs',()=>{
  const actor=createOperator({combat:true});
  const fpRoot=new THREE.Group(),fpArms=new THREE.Group(),fpGun=makeWeapon('m4a1');
  fpRoot.add(fpGun,fpArms);fpGun.scale.setScalar(.79);
  fpGun.position.set(.13,-.18,-.42);fpGun.rotation.set(.12,-.16,-.06);
  createFirstPersonArms(fpArms).update(fpGun);
  for(const [root,gun] of [[actor.root,actor.gun],[fpRoot,fpGun]]){
    root.updateMatrixWorld(true);
    const right=root.getObjectByName('Right palm'),left=root.getObjectByName('Left palm');
    for(const [y,z] of [[-.101,.082],[-.109,.087],[-.077,.085]]){
      const grip=surface(gun,gun,[.15,y,z],[-1,0,0]);
      const palm=surface(gun,right,[0,y,z],[1,0,0]);
      assert.ok(Math.abs(grip.x-palm.x)<.007,'broad contact on the rear grip');
    }
    const trigger=surface(gun,gun,[0,-.067,-.018],[0,0,1]);
    const pad=surface(gun,root.getObjectByName('Right index'),[0,-.067,.016],[0,0,-1]);
    assert.ok(Math.abs(pad.z-trigger.z)<.0025,'the index pad touches the trigger face');
    for(const name of ['middle','ring','little']){
      const digit=root.getObjectByName('Right '+name);
      const end=gun.worldToLocal(digit.localToWorld(tipOf(digit)));
      const side=surface(gun,gun,[-.12,end.y,end.z],[1,0,0]);
      assert.ok(end.x<0&&Math.abs(end.x-side.x)<.007,name+' wraps the opposite face of the grip');
    }
    for(const [x,z] of [[-.008,-.260],[.004,-.275],[-.008,-.288]]){
      const guard=surface(gun,gun,[x,-.09,z],[0,1,0]),palm=surface(gun,left,[x,.008,z],[0,-1,0]);
      assert.ok(Math.abs(guard.y-palm.y)<.008,'palm supports the front half from below');
    }
    if (root === actor.root) {
      const maxSide=surface(gun,gun,[.14,.016,-.262],[-1,0,0]).x;
      for(const name of ['index','middle','ring','little']){
        const digit=root.getObjectByName('Left '+name), point=new THREE.Vector3();
        let outer=-Infinity;
        for(let i=0;i<digit.geometry.attributes.position.count;i++){
          gun.worldToLocal(digit.localToWorld(digit.getVertexPosition(i,point)));
          outer=Math.max(outer,point.x);
        }
        assert.ok(outer<maxSide+.007,'third-person fingertips hug the lower edge');
      }
    }
  }
});

test('the first-person support hand wraps the M4 handguard through aim and after reload', () => {
  const root = new THREE.Group(), arms = new THREE.Group(), gun = makeWeapon('m4a1');
  gun.scale.setScalar(.79);
  root.add(arms, gun);
  const rig = createFirstPersonArms(arms), magazine = createMagazineAnimation(gun);
  const hands = ['Left','Right'].map((side, i) => ({
    side,
    palm: arms.getObjectByName(side + ' palm'),
    positions: arms.getObjectByName(side + ' combat sleeve').geometry.getAttribute('position'),
    alignment: i === 0 ? .82 : .69,
  }));
  const point = new THREE.Vector3(), direction = new THREE.Vector3();
  function forearmRing(positions, row, center = new THREE.Vector3()) {
    for (let side = 0; side < 20; side++) center.add(point.fromBufferAttribute(positions, row * 21 + side));
    return center.multiplyScalar(1 / 20);
  }

  function pose(aim, reload = 0, aspect = 16 / 9) {
    poseViewWeapon(gun,{aim,bob:0,bobScale:0,turnX:0,turnY:0,kick:0,reload,switching:0,aspect});
    rig.update(gun, undefined, {reloadHand:magazine(reload)});
    root.updateMatrixWorld(true);
  }

  function checkFingertips() {
    for (const name of ['index','middle','ring','little','thumb']) {
      const digit = arms.getObjectByName('Left ' + name);
      const tip = gun.worldToLocal(digit.localToWorld(tipOf(digit, point)));
      const wraps = name === 'thumb' ? tip.x < -.025 && tip.z < -.295 : tip.x > .019 && tip.y > .019;
      assert.ok(wraps, name + ' wraps its side');
      const center = new THREE.Vector3(0, .016, tip.z);
      const outward = direction.subVectors(tip, center).normalize();
      const outer = center.clone().addScaledVector(outward, .14);
      const guard = surface(gun, gun, outer.toArray(), outward.clone().negate().toArray());
      assert.ok(tip.distanceTo(guard) < .005, name + ' tip lies against the guard');
    }
  }

  for (const aspect of [1.15, 16 / 9, 21 / 9]) {
    const previous = new Map();
    for (let i = 0; i <= 20; i++) {
      pose(i / 20, 0, aspect);
      for (const {side, palm, positions, alignment} of hands) {
        const nearElbow = forearmRing(positions, 9), nearWrist = forearmRing(positions, 11);
        const wristAxis = direction.set(0,1,0).applyQuaternion(palm.quaternion);
        const forearm = nearElbow.clone().sub(nearWrist).normalize();
        assert.ok(wristAxis.dot(forearm) > alignment, side + ' wrist stays in line with the forearm');
        const past = previous.get(side);
        if (past) assert.ok(nearElbow.distanceTo(past) < .024, side + ' elbow stays steady during aim');
        previous.set(side, nearElbow);
      }
      if (i === 0 || i === 20) checkFingertips();
    }
  }
  const ray = new THREE.Raycaster();
  for (const reload of [.28, .61, .93, 1]) {
    pose(0, reload);
    for (const {side, palm} of hands) {
      const shell = palm.getObjectByName('Glove shell');
      assert.ok(shell.material.map && shell.material.bumpMap, side + ' glove has fabric and relief maps');
      for (const name of ['index','middle','ring','little','thumb']) {
        const digit = arms.getObjectByName(side + ' ' + name);
        const uv = digit.geometry.getAttribute('uv');
        const rootRing = new THREE.Vector3();
        let i = 0;
        while (uv.getY(i) === 0 && uv.getX(i) < 1) rootRing.add(digit.getVertexPosition(i++, point));
        rootRing.multiplyScalar(1 / i);
        for (const facing of [-1,1]) {
          const start = rootRing.clone().addScaledVector(direction.set(0,0,facing), .070);
          ray.set(shell.localToWorld(start), direction.negate().transformDirection(shell.matrixWorld));
          const hit = ray.intersectObject(shell, false)[0];
          assert.ok(hit && hit.distance < .070 * gun.scale.x, side + ' ' + name + ' starts inside the palm');
        }
      }
    }
  }
  checkFingertips();
});

test('the shouldered M4 stays within the support arm’s reach while standing, crouching, and aiming',()=>{
  const actor=createOperator({combat:true}), root=actor.root;
  const hand=root.getObjectByName('Left palm'), upper=root.getObjectByName('Left upper arm');
  const lower=root.getObjectByName('Left forearm'), grip=new THREE.Vector3();
  for(const crouch of [false,true])for(const aim of [0,1])for(const pitch of [-.62,0,.62]){
    for(let frame=0;frame<64;frame++){
      actor.animate(1/60,frame/60,false,crouch,{aim,pitch});
      grip.copy(actor.gun.userData.leftGrip).applyMatrix4(actor.gun.matrix);
      assert.ok(grip.distanceTo(hand.position)<.0001);
      assert.ok(Math.abs(upper.scale.y-1)<.013 && Math.abs(lower.scale.y-1)<.013);
    }
  }
});
