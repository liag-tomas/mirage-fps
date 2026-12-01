import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorld } from '../src/world.js';
import { BOUNDS, CIVILIAN_SPAWNS, ENEMY_SPAWNS, LOCATIONS, SITES, TRAIL } from '../src/valley-layout.js';
import { createOperator } from '../src/human.js';

const gradient=()=>({addColorStop(){}});
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient}, {get:(obj,key)=>obj[key]||(()=>{})});
globalThis.document={createElement(){return {width:0,height:0,getContext:()=>context};}};
const world=createWorld();
const {heightAt}=world;
const bins=new Map();
const binKey=(x,z)=>Math.floor(x/8)*128+Math.floor(z/8);
for(const c of world.colliders){
 for(let x=Math.floor((c.x-c.w/2-.32)/8);x<=Math.floor((c.x+c.w/2+.32)/8);x++){
  for(let z=Math.floor((c.z-c.d/2-.32)/8);z<=Math.floor((c.z+c.d/2+.32)/8);z++){
   const key=x*128+z;
   if(!bins.has(key))bins.set(key,[]);
   bins.get(key).push(c);
  }
 }
}
const blocked=(x,z,y=heightAt(x,z))=>(bins.get(binKey(x,z))??[]).some(c=>
 c.minY+.05<y+1.7&&c.maxY-.06>y&&Math.abs(x-c.x)<c.w/2+.29&&Math.abs(z-c.z)<c.d/2+.29);
function reachable(from,to){
 const start=[Math.round(from.x),Math.round(from.z)],queue=[start],seen=new Set([start.join(',')]);
 const {minX,maxX,minZ,maxZ}=BOUNDS;
 for(let i=0;i<queue.length;i++){
  const [x,z]=queue[i],y=heightAt(x,z);if(Math.hypot(x-to.x,z-to.z)<1.45)return true;
  for(const [dx,dz]of[[1,0],[-1,0],[0,1],[0,-1]]){
   const nx=x+dx,nz=z+dz,key=`${nx},${nz}`;
   if(nx<minX||nx>maxX||nz<minZ||nz>maxZ||seen.has(key))continue;
   const ny=heightAt(nx,nz);
   if(Math.abs(ny-y)>.86||blocked(nx,nz,ny)||blocked((nx+x)/2,(nz+z)/2))continue;
   seen.add(key);queue.push([nx,nz]);
  }
 }
 return false;
}
test('all actors and interaction points start on walkable ground',()=>{
 assert.equal(ENEMY_SPAWNS.length,12);assert.ok(!blocked(LOCATIONS.spawn.x,LOCATIONS.spawn.z));
 ENEMY_SPAWNS.forEach(([x,z],i)=>assert.ok(!blocked(x,z),`hostile ${i+1} is accessible`));
 CIVILIAN_SPAWNS.forEach(([x,z],i)=>assert.ok(!blocked(x,z),`civilian ${i+1} is accessible`));
 for(const [name,{x,z}] of Object.entries(LOCATIONS))assert.ok(!blocked(x,z),`${name} is accessible`);
});
test('graded road links the valley, overlook, camp, station and spire objective on foot',()=>{
 const stops=[LOCATIONS.spawn,SITES.overlook,SITES.camp,SITES.station,world.waypoints.at(-1),LOCATIONS.hostages,LOCATIONS.bomb,LOCATIONS.exit];
 for(let i=1;i<stops.length;i++)assert.ok(reachable(stops[i-1],stops[i]),`walk from ${JSON.stringify(stops[i-1])} to ${JSON.stringify(stops[i])}`);
 assert.ok(heightAt(SITES.overlook.x,SITES.overlook.z)-heightAt(LOCATIONS.spawn.x,LOCATIONS.spawn.z)>25);
 assert.ok(heightAt(SITES.overlook.x,SITES.overlook.z)-heightAt(SITES.camp.x,SITES.camp.z)>20);
 assert.ok(Math.max(...TRAIL.slice(1).map((p,i)=>Math.abs(p.h-TRAIL[i].h)/Math.hypot(p.x-TRAIL[i].x,p.z-TRAIL[i].z)))<.85);
});
test('the spire crown rises into view from the overlook',()=>{
 const origin=new THREE.Vector3(SITES.overlook.x,SITES.overlook.h+1.7,SITES.overlook.z);
 const direction=new THREE.Vector3(71,SITES.outpost.h+49,-165).sub(origin);
 const limit=direction.length()-9;direction.normalize();
 assert.equal(new THREE.Raycaster(origin,direction,.2,limit).intersectObjects(world.solids,false).length,0);
});
test('the normal-proportion human has no capsule limbs and crouches through articulated joints',()=>{
 const human=createOperator();human.root.updateMatrixWorld(true);const standing=new THREE.Box3().setFromObject(human.root);let capsules=0;
 human.root.traverse(o=>{if(o.geometry?.type==='CapsuleGeometry')capsules++;});assert.equal(capsules,0);assert.ok(standing.max.y>1.8&&standing.max.y<2);
 for(let i=0;i<80;i++)human.animate(1/60,i/60,false,true);
 human.root.updateMatrixWorld(true);const crouched=new THREE.Box3().setFromObject(human.root);assert.ok(crouched.max.y<standing.max.y-.28);assert.equal(human.root.scale.y,1);
});
