import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createOperator } from '../src/human.js';
import { makeWeapon } from '../src/weapons.js';

const canvasContext=new Proxy({}, {get:(obj,key)=>obj[key]||(()=>{})});
globalThis.document={createElement:()=>({getContext:()=>canvasContext})};

test('the support hand releases the fore-end, touches the ear with the elbow in front, and returns',()=>{
  const actor=createOperator(), root=actor.root;
  const head=root.getObjectByName('Head'), palm=root.getObjectByName('Left palm');
  const index=root.getObjectByName('Left index'), middle=root.getObjectByName('Left middle fingertip');
  const elbow=root.getObjectByName('Left forearm'), shoulder=root.getObjectByName('Left upper arm');
  const socket=new THREE.Vector3(), tip=new THREE.Vector3(), inverseHead=new THREE.Matrix4();
  const curled=index.rotation.x, dt=1/60;
  let opening=false, contact=false, returned=false, left=0, right=0;
  // The first action and the first direction are random. This covers either ordering.
  for(let frame=0;frame<60*22;frame++){
    actor.animate(dt,frame*dt);
    const gap=palm.position.distanceTo(socket.copy(actor.gun.userData.leftGrip).applyMatrix4(actor.gun.matrix));
    if(gap<.0003&&index.rotation.x<curled*.86)opening=true;
    if(palm.position.y>1.565 && Math.abs(head.rotation.y-.035)<.001){
      root.updateMatrixWorld(true);
      inverseHead.copy(head.children[0].matrixWorld).invert();
      tip.set(0,-.017,-.003).applyMatrix4(middle.matrixWorld).applyMatrix4(inverseHead);
      // Outer face of the left ear cushion, in the unposed head's coordinates.
      assert.ok(tip.x>.129 && tip.x<.149 && Math.abs(tip.y-1.701)<.033 && Math.abs(tip.z+.016)<.030);
      assert.ok(elbow.position.z>shoulder.position.z+.14,'elbow stays on the front side of the shoulder');
      assert.ok(elbow.position.y<palm.position.y-.055,'forearm rises from elbow to hand');
      contact=true;
    }
    if(contact && gap<.0001 && Math.abs(index.rotation.x-curled)<.004)returned=true;
    if(Math.abs(head.rotation.y)>.74) {
      assert.ok(gap<.0001,'support hand stays attached throughout a look to either side');
      if(head.rotation.y>0)left++;else right++;
    }
    assert.ok(elbow.scale.y<1.035&&shoulder.scale.y<1.035,'gesture stays within reach');
  }
  assert.ok(opening&&contact&&returned,'release, contact, and regrip all occurred');
  assert.ok(left>20&&right>20,'both directions have a visible dwell');
});

test('the lower M4 magazine silhouette curves toward the muzzle',()=>{
  const gun=makeWeapon('m4a1');
  const shoulder=new THREE.Box3(), toe=new THREE.Box3(), vertex=new THREE.Vector3();
  gun.updateMatrixWorld(true);
  // Compare the actual side silhouette above and below the bend, excluding the grip.
  gun.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const positions=mesh.geometry.getAttribute('position');
    for(let i=0;i<positions.count;i++){
      vertex.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld);
      if(vertex.z>=-.034||vertex.z<=-.19||Math.abs(vertex.x)>.029)continue;
      if(vertex.y>-.119&&vertex.y<-.093)shoulder.expandByPoint(vertex);
      if(vertex.y>-.215&&vertex.y<-.206)toe.expandByPoint(vertex);
    }
  });
  assert.ok(!shoulder.isEmpty()&&!toe.isEmpty());
  assert.ok(toe.min.z<shoulder.min.z-.014&&toe.max.z<shoulder.max.z-.014);
  assert.ok(gun.userData.muzzle.z<toe.min.z);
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
