import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorld,ENEMY_SPAWNS,LOCATIONS } from '../src/world.js';
import { createOperator } from '../src/human.js';

const context=new Proxy({}, {get:(obj,key)=>obj[key]||(()=>{})});
globalThis.document={createElement(){return {width:0,height:0,getContext:()=>context};}};
const world=createWorld();
const blocked=(x,z)=>world.colliders.some(c=>c.minY<1.7&&c.maxY>.3&&Math.abs(x-c.x)<c.w/2+.32&&Math.abs(z-c.z)<c.d/2+.32);
function reachable(from,to){
 const start=[Math.round(from.x),Math.round(from.z)],end=[Math.round(to.x),Math.round(to.z)],queue=[start],seen=new Set([start.join(',')]);
 for(let i=0;i<queue.length;i++){
  const [x,z]=queue[i];if(Math.hypot(x-end[0],z-end[1])<1.5)return true;
  for(const [dx,dz]of[[1,0],[-1,0],[0,1],[0,-1]]){
   const nx=x+dx,nz=z+dz,key=`${nx},${nz}`;
   if(nx<-60||nx>60||nz<-100||nz>60||seen.has(key)||blocked(nx,nz))continue;
   seen.add(key);queue.push([nx,nz]);
  }
 }
 return false;
}
test('all 12 hostiles and the extraction spawn are outside solid geometry',()=>{
 assert.equal(ENEMY_SPAWNS.length,12);assert.ok(!blocked(LOCATIONS.spawn.x,LOCATIONS.spawn.z));
 ENEMY_SPAWNS.forEach(([x,z],i)=>assert.ok(!blocked(x,z),`hostile ${i+1} is accessible`));
});
test('rescue, bomb and extraction points have walkable routes through the actual level',()=>{
 assert.ok(reachable(LOCATIONS.spawn,LOCATIONS.hostages),'entry → detention');
 assert.ok(reachable(LOCATIONS.hostages,LOCATIONS.bomb),'detention → bomb panel');
 assert.ok(reachable(LOCATIONS.bomb,LOCATIONS.exit),'bomb panel → extraction');
});
test('the normal-proportion human has no capsule limbs and crouches through articulated joints',()=>{
 const human=createOperator();human.root.updateMatrixWorld(true);const standing=new THREE.Box3().setFromObject(human.root);let capsules=0;
 human.root.traverse(o=>{if(o.geometry?.type==='CapsuleGeometry')capsules++;});assert.equal(capsules,0);assert.ok(standing.max.y>1.8&&standing.max.y<2);
 for(let i=0;i<80;i++)human.animate(1/60,i/60,false,true);
 human.root.updateMatrixWorld(true);const crouched=new THREE.Box3().setFromObject(human.root);assert.ok(crouched.max.y<standing.max.y-.28);assert.equal(human.root.scale.y,1);
});
