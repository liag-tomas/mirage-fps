import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Game } from '../src/game.js';
import { LOCATIONS, TRAIL, WAYPOINTS, terrainHeight } from '../src/valley-layout.js';

// Exercise the actual game rules with a lightweight DOM adapter. No mocked
// damage, movement, inventory, ray intersection or mission logic is used.
class Element {
  constructor(){this.style={setProperty(){}};this.children=[];this.textContent='';this.classList={add(){},remove(){},toggle(){}};this.dataset={};}
  append(e){this.children.push(e);} prepend(e){this.children.unshift(e);} remove(){}
  get lastChild(){return this.children.at(-1);}
  set innerHTML(value){this.html=value;this.children=[];}
  get innerHTML(){return this.html||'';}
}
const elements=new Map();
const context=new Proxy({createRadialGradient(){return {addColorStop(){}};}}, {get:(obj,key)=>obj[key]||(()=>{})});
globalThis.document={
  addEventListener(){},exitPointerLock(){},querySelectorAll(){return[];},
  getElementById(id){if(id==='minimap')return {width:240,height:240,getContext:()=>context};if(!elements.has(id))elements.set(id,new Element());return elements.get(id);},
  createElement(type){return type==='canvas'?{width:0,height:0,getContext:()=>context}:new Element();},
};
globalThis.window={addEventListener(){}};
globalThis.innerWidth=1440;globalThis.innerHeight=900;
const timeout=globalThis.setTimeout;
globalThis.setTimeout=(fn,delay)=>{const timer=timeout(fn,delay);timer.unref();return timer;};

function setup(equipped='m4a1',layout={}){
 const scene=new THREE.Scene();
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(800,800).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial());floor.position.y=-.04;scene.add(floor);scene.updateMatrixWorld(true);
 const world={scene,colliders:[],solids:[floor],mapObjects:[],interactables:[],heightAt:()=>0,
   locations:{...LOCATIONS,spawn:{x:0,z:48}},...layout};
 let result,pauseCount=0;
 const audio={init(){},volume(){},click(){},shot(){},hit(){},step(){},objective(){},tone(){}};
 const game=new Game(world,{domElement:{requestPointerLock(){}}},audio,{notify(){},pause(){pauseCount++;},finish:r=>result=r});
 game.avatar={root:new THREE.Group(),setWeapon(){},animate(){}};game.dynamic.add(game.avatar.root);
 scene.fog=new THREE.FogExp2('#fff',.01);
 game.start({equipped,mods:{}},{sound:false,sensitivity:1,fov:76});
 return {game,world,get result(){return result;},get pauseCount(){return pauseCount;}};
}
function step(game,seconds,fps=60){for(let i=0;i<Math.round(seconds*fps);i++)game.update(1/fps,(i+1)/fps);}
function addEnemy(game,x=0,z=0){
 const root=new THREE.Group();root.position.set(x,0,z);game.dynamic.add(root);
 const e={root,hp:100,alive:true,alert:false,spawn:root.position.clone(),phase:0,fireTimer:999,soldier:{animate(){},gun:{userData:{flash:{visible:false}}}},corpseTimer:0,sightTimer:999,canSee:false};game.enemies.push(e);return e;
}
function addHostage(game, x, z, hp = 50) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  game.dynamic.add(root);
  const hostage = {root, hp, rescued:false, index:game.civilians.length};
  game.civilians.push(hostage);
  return hostage;
}

test('walking collides with a full-height obstacle; quiet movement is slower',()=>{
 const a=setup(),b=setup();a.game.keys.add('KeyW');b.game.keys.add('KeyW');b.game.keys.add('ShiftLeft');step(a.game,1);step(b.game,1);
 assert.ok(48-a.game.player.position.z>4.5);assert.ok(48-b.game.player.position.z<2.1);
 const c=setup();c.world.colliders.push({x:0,z:44,w:4,d:1,minY:0,maxY:2});c.game.keys.add('KeyW');step(c.game,2);
 assert.ok(c.game.player.position.z>=44.78,'player cannot pass through the barricade');
});

test('jump has gravity and lands; crouching lowers the eye and changes stance',()=>{
 const {game}=setup();game.keys.add('Space');game.update(1/60,0);game.keys.delete('Space');step(game,.25);assert.ok(game.player.position.y>.6);
 step(game,1);assert.equal(game.player.position.y,0);assert.equal(game.player.grounded,true);
 game.keys.add('KeyC');step(game,.7);assert.ok(game.player.height<1.04);assert.equal(game.stance,'蹲伏');
 game.keys.clear();step(game,.7);assert.ok(game.player.height>1.69);
});

test('a low ceiling prevents the player from standing through it',()=>{
 const {game,world}=setup();game.player.height=1.03;world.colliders.push({x:0,z:48,w:3,d:3,minY:1.15,maxY:1.5});step(game,.5);
 assert.ok(game.player.height<1.04);
});

test('reload conserves ammunition and changing weapon cancels a reload',()=>{
 const {game}=setup();game.ammo.m4a1={loaded:3,reserve:5};game.reload();step(game,2.2);
 assert.deepEqual(game.ammo.m4a1,{loaded:8,reserve:0});
 game.ammo.m4a1={loaded:3,reserve:20};game.reload();game.equip('m1911');step(game,2.2);
 assert.equal(game.reloadTimer,0);assert.deepEqual(game.ammo.m4a1,{loaded:3,reserve:20});assert.equal(game.weaponId,'m1911');
});

test('all player weapons show a detached outgoing magazine and a separate incoming magazine', () => {
  for (const id of ['m4a1', 'scar', 'vector', 'mk14', 'm1911']) {
    const {game} = setup(id);
    const oldMagazine = game.weapon.userData.magazine;
    const replacement = game.weapon.getObjectByName('Replacement magazine');
    const mount = oldMagazine.position.clone();
    const ammo = game.ammo[id];
    ammo.loaded -= 3;
    const before = {...ammo};
    game.reload();

    step(game, game.reloadLength * .33, 240);
    assert.ok(oldMagazine.visible && oldMagazine.position.y < mount.y - .085, id);
    assert.equal(replacement.visible, false, id);
    game.pause();
    const pausedPosition = oldMagazine.position.clone();
    step(game, .25);
    assert.ok(oldMagazine.position.equals(pausedPosition), id);
    game.resume();

    step(game, game.reloadLength * .29, 240);
    assert.equal(oldMagazine.visible, false, id);
    assert.ok(replacement.visible && replacement.position.distanceTo(mount) > .09, id);
    assert.deepEqual(ammo, before, id);
    step(game, game.reloadLength * .45, 240);
    assert.ok(oldMagazine.visible && oldMagazine.position.equals(mount), id);
    assert.equal(replacement.visible, false, id);
    assert.deepEqual(ammo, {loaded: before.loaded + 3, reserve: before.reserve - 3}, id);
  }
});

test('turning ignores lock transitions and pointer jumps while keeping normal input responsive', () => {
  const {game} = setup();
  const canvas = game.renderer.domElement;
  const unlocked = (x,y,target=canvas) => game.trackLook({target,clientX:x,clientY:y,movementX:999,movementY:999});
  const locked = (x,y) => game.trackLook({target:canvas,movementX:x,movementY:y});
  unlocked(820, 410);
  unlocked(840, 415);
  game.update(1/60, 0);
  assert.equal(game.yaw, -.032);
  assert.equal(game.pitch, -.008);
  unlocked(6, 0, {});
  unlocked(35, 55);
  game.update(1/60, 0);
  assert.equal(game.yaw, -.032);

  const previousLock = document.pointerLockElement;
  document.pointerLockElement = canvas;
  try {
    game.onLock();
    locked(120, 70);
    locked(820, -630);
    locked(-20, 5);
    game.update(1/60, 0);
    assert.equal(game.yaw, 0);
    assert.equal(game.pitch, -.016);
  } finally {
    document.pointerLockElement = previousLock;
    game.onLock();
  }
});

test('incoming body and head hits shake only the vertical projection and settle', () => {
  const {game} = setup();
  game.yaw = .8;
  game.pitch = -.2;
  game.update(0, 0);
  const before = game.camera.projectionMatrix.clone();
  const facing = game.camera.quaternion.clone();
  game.damage(6);
  game.update(0, 0);
  const bodyShake = Math.abs(game.camera.projectionMatrix.elements[9]);
  assert.ok(bodyShake > 0);
  assert.equal(game.viewCamera.projectionMatrix.elements[9], game.camera.projectionMatrix.elements[9]);
  assert.deepEqual(game.camera.projectionMatrix.elements.filter((_,i) => i !== 9),
    before.elements.filter((_,i) => i !== 9));
  assert.ok(game.camera.quaternion.equals(facing));

  game.damage(6, true);
  game.update(0, 0);
  assert.ok(Math.abs(game.camera.projectionMatrix.elements[9]) > 2 * bodyShake);
  assert.ok(game.camera.quaternion.equals(facing));
  assert.equal(game.yaw, .8);
  assert.equal(game.pitch, -.2);
  step(game, .46);
  assert.equal(game.camera.projectionMatrix.elements[9], before.elements[9]);
  assert.equal(game.viewCamera.projectionMatrix.elements[9], 0);
});

test('a bullet ray detects a headshot, kill score, distance and kill streak',()=>{
 const {game}=setup();game.player.position.set(0,0,10);game.ads=true;const first=addEnemy(game);
 const random=Math.random;Math.random=()=>.5;
 try{game.shoot();assert.equal(first.alive,false);assert.equal(game.stats.headshots,1);assert.equal(game.score,150);
  const second=addEnemy(game);game.shoot();assert.equal(second.alive,false);assert.equal(game.streak,2);assert.equal(game.score,350);
 }finally{Math.random=random;}
 assert.equal(game.ammo.m4a1.loaded,28);assert.equal(game.stats.hits,2);assert.match(elements.get('kill-toast').innerHTML,/爆头击杀/);assert.match(elements.get('kill-toast').innerHTML,/10 m/);
});

test('concrete cover stops a bullet before it reaches a hostile',()=>{
 const {game,world}=setup();game.player.position.set(0,0,10);const enemy=addEnemy(game);
 const wall=new THREE.Mesh(new THREE.BoxGeometry(4,3,.5),new THREE.MeshBasicMaterial());wall.position.set(0,1.5,5);world.scene.add(wall);world.scene.updateMatrixWorld(true);world.solids.push(wall);
 game.shoot();assert.equal(enemy.hp,100);assert.equal(game.stats.hits,0);assert.equal(game.ammo.m4a1.loaded,29);
});

test('a hostage takes the first actual hit and a fatal friendly shot fails the mission', () => {
  const run = setup();
  const {game,world} = run;
  game.player.position.set(0, 0, 10);
  game.pitch = -.12;
  const hostage = addHostage(game, 0, 5);
  const enemy = addEnemy(game, 0, 2);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(3, 3, .3), new THREE.MeshBasicMaterial());
  wall.position.set(0, 1.5, 7);
  world.scene.add(wall);
  world.scene.updateMatrixWorld(true);
  world.solids.push(wall);
  const random = Math.random;
  Math.random = () => .5;
  try {
    game.shoot();
    assert.equal(hostage.hp, 50);
    world.solids.pop();
    game.shoot();
    assert.ok(hostage.hp > 0 && hostage.hp < 50);
    assert.equal(run.result, undefined);
    assert.equal(enemy.hp, 100);
    game.shoot();
    assert.equal(hostage.hp, 0);
    assert.equal(run.result.success, false);
    assert.match(run.result.reason, /人质被己方误击/);
    assert.equal(run.result.kills, 0);
  } finally { Math.random = random; }
});

test('enemy crossfire follows the shot path on both sides of the player and stops at cover', () => {
  const run = setup();
  const {game,world} = run;
  game.player.position.set(0, 0, 10);
  const safeHostage = addHostage(game, .85, 5);
  const inFront = addHostage(game, 0, 5);
  const enemy = addEnemy(game, 0, 0);
  Object.assign(enemy, {alert:true, canSee:true, fireTimer:0});
  const random = Math.random;
  Math.random = () => .5;
  try {
    game.update(1/60, 0);
    assert.ok(inFront.hp < 50);
    assert.equal(safeHostage.hp, 50);
    assert.equal(game.player.hp, 100);
    inFront.root.visible = false;

    const behind = addHostage(game, 0, 12);
    const from = new THREE.Vector3(0, 1.5, 0);
    const eye = new THREE.Vector3(0, 1.7, 10);
    game.enemyShot(from, eye, .75);
    assert.equal(behind.hp, 50);
    const divider = new THREE.Mesh(new THREE.BoxGeometry(3, 3, .3), new THREE.MeshBasicMaterial());
    divider.position.set(0, 1.5, 11);
    world.scene.add(divider);
    world.scene.updateMatrixWorld(true);
    world.solids.push(divider);
    const miss = () => {
      const rolls = [.9,.5,.10];
      Math.random = () => rolls.shift() ?? .5;
      game.enemyShot(from, eye, .55);
    };
    miss();
    assert.equal(behind.hp, 50);
    assert.equal(run.result, undefined);
    world.solids.pop();
    miss();
    assert.ok(behind.hp < 50);
    miss();
    assert.equal(behind.hp, 0);
    assert.equal(run.result.success, false);
    assert.match(run.result.reason, /人质在敌方交火中身亡/);
  } finally { Math.random = random; }
});

test('automatic M4 cadence stays near 720 RPM and the pistol needs a new trigger pull',()=>{
 const {game}=setup();game.firing=true;game.triggerPressed=true;step(game,1);assert.ok(game.stats.shots>=12&&game.stats.shots<=13);
 game.firing=false;game.equip('m1911');step(game,.4);game.firing=true;game.triggerPressed=true;step(game,1);assert.equal(game.ammo.m1911.loaded,7);
 game.triggerPressed=true;step(game,.2);assert.equal(game.ammo.m1911.loaded,6);
});

test('mission rules enforce rescue → plant → extract and reject duplicate rescue',()=>{
 const state=setup(),{game}=state;
 game.performInteraction({type:'bomb'});assert.equal(game.bombPlanted,false);
 game.performInteraction({type:'exit'});assert.equal(game.running,true);
 const hostages=Array.from({length:3},(_,index)=>({root:new THREE.Group(),rescued:false,index}));game.civilians=hostages;
 for(const civilian of hostages)game.performInteraction({type:'hostage',civilian});
 game.performInteraction({type:'hostage',civilian:hostages[0]});assert.equal(game.stats.hostages,3);assert.equal(game.score,600);
 game.performInteraction({type:'bomb'});assert.equal(game.bombPlanted,true);assert.equal(game.score,950);
 game.performInteraction({type:'exit'});assert.equal(game.running,false);assert.equal(state.result.success,true);assert.equal(state.result.score,1450);
});

test('mission distance tracks a fixed objective from landing and switches after each completed stage',()=>{
 const {game}=setup('m4a1',{
  locations:LOCATIONS,route:TRAIL,waypoints:WAYPOINTS,heightAt:terrainHeight,
  insertion:{x:-109,z:202,drop:21,duration:4.3},
 });
 const reading=document.getElementById('mission-distance');
 const marker=document.getElementById('objective-marker');
 const expected=({x,z})=>`${Math.round(game.player.position.distanceTo(new THREE.Vector3(x,terrainHeight(x,z),z)))} m`;
 step(game,4.4);
 assert.equal(game.player.grounded,true);
 assert.match(document.getElementById('route-instruction').textContent,/观察点/);
 assert.equal(reading.textContent,'365 m');
 assert.match(marker.innerHTML,/<b>A<\/b><span>365 m<\/span>/);
 game.keys.add('KeyW');step(game,2);game.keys.clear();
 assert.equal(reading.textContent,expected(LOCATIONS.hostages));
 assert.ok(parseInt(reading.textContent)<365);

 game.yaw+=Math.PI;step(game,.1);
 assert.equal(marker.style.display,'none');
 assert.equal(reading.textContent,expected(LOCATIONS.hostages));

 for(let i=0;i<3;i++){
  game.performInteraction({type:'hostage',civilian:{index:i,rescued:false}});
  game.updateObjectiveMarkers();
  assert.equal(reading.textContent,expected(i===2?LOCATIONS.bomb:LOCATIONS.hostages));
 }
 game.performInteraction({type:'bomb'});game.updateObjectiveMarkers();
 assert.equal(reading.textContent,expected(LOCATIONS.exit));
});

test('changing interaction target resets the hold duration',()=>{
 const {game}=setup();game.civilians=[0,1].map(index=>{const root=new THREE.Group();root.position.set(index*5,0,10);return {root,index,rescued:false};});
 game.player.position.set(0,0,10);game.keys.add('KeyE');for(let i=0;i<10;i++)game.updateInteraction(.1);
 game.player.position.x=5;for(let i=0;i<6;i++)game.updateInteraction(.1);
 assert.equal(game.stats.hostages,0);assert.ok(game.interactProgress<.7);
});

test('pause freezes simulation; bomb expiry fails once without a success result',()=>{
 const a=setup();a.game.pause();const before=a.game.elapsed;step(a.game,1);assert.equal(a.game.elapsed,before);assert.equal(a.pauseCount,1);a.game.resume();step(a.game,.2);assert.ok(a.game.elapsed>before);
 const b=setup();b.game.bombPlanted=true;b.game.bombTimer=.03;step(b.game,.2);assert.equal(b.result.success,false);assert.equal(b.game.running,false);assert.match(b.result.reason,/爆破/);
});

test('medical supply restores health and reserve ammunition but has a cooldown',()=>{
 const {game}=setup();game.player.hp=30;game.ammo.m4a1.reserve=0;game.performInteraction({type:'supply'});
 assert.equal(game.player.hp,100);assert.equal(game.ammo.m4a1.reserve,180);assert.equal(game.supplyTimer,30);
});
