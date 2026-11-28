import { THREE, WORLD_FAR, clamp, damp, disposeWeapon } from './rendering.js';
import { makeWeapon } from './weapons.js';
import { createFirstPersonArms, makeSoldier } from './human.js';
import { LOCATIONS, ENEMY_SPAWNS, terrainHeight, createCivilian } from './world.js';
import { createMagazineAnimation, poseViewWeapon, VIEW_WEAPON_FOV, VIEW_WEAPON_NEAR } from './combat-view.js';

export const WEAPON_DATA = {
  m4a1: { name:'M4A1', type:'突击步枪', damage:34, rpm:720, mag:30, reserve:180, recoil:.014, spread:.012, reload:2.05, range:180, price:0, color:'#8d987b' },
  scar: { name:'SCAR-H', type:'战斗步枪', damage:46, rpm:550, mag:20, reserve:140, recoil:.022, spread:.014, reload:2.4, range:230, price:2800, color:'#b79d67' },
  vector: { name:'VECTOR', type:'冲锋枪', damage:24, rpm:1050, mag:33, reserve:198, recoil:.01, spread:.018, reload:1.8, range:100, price:2200, color:'#8a9c95' },
  mk14: { name:'MK14 EBR', type:'精确射手步枪', damage:72, rpm:300, mag:12, reserve:84, recoil:.033, spread:.006, reload:2.65, range:320, price:3800, color:'#a7a78b',automatic:false },
  m1911: { name:'M1911', type:'手枪', damage:40, rpm:360, mag:8, reserve:64, recoil:.022, spread:.018, reload:1.55, range:80, price:0, color:'#87928a',automatic:false },
};
const tempV = new THREE.Vector3(), raycaster = new THREE.Raycaster();
const HIT_SHAKE_DURATION = .32;
const HOSTAGE_HEALTH = 50;
const ENEMY_SHOT_REACH = 72;
const clockText = t => `${Math.floor(t/60).toString().padStart(2,'0')}:${Math.floor(t%60).toString().padStart(2,'0')}`;
const setText = (id,v) => {const el=document.getElementById(id);if(el&&el.textContent!==String(v))el.textContent=v;};

export class Game {
  constructor(world, renderer, audio, callbacks) {
    this.world=world;this.scene=world.scene;this.renderer=renderer;this.audio=audio;this.callbacks=callbacks;
    this.camera=new THREE.PerspectiveCamera(76,innerWidth/innerHeight,.045,WORLD_FAR);this.camera.rotation.order='YXZ';this.scene.add(this.camera);
    this.viewScene = new THREE.Scene();
    this.viewScene.environment = this.scene.environment;
    this.viewScene.environmentIntensity = this.scene.environmentIntensity;
    this.viewCamera = new THREE.PerspectiveCamera(VIEW_WEAPON_FOV, this.camera.aspect, VIEW_WEAPON_NEAR, 8);
    const viewKey = new THREE.DirectionalLight('#ffe3b7', 3.0);
    viewKey.position.set(-3, 5, 1);
    this.viewScene.add(viewKey, new THREE.HemisphereLight('#d3dbd4', '#71634a', 2.0));
    this.viewArms = new THREE.Group();
    this.viewArms.name = 'FPV Arms';
    this.viewScene.add(this.viewArms);
    this.viewRig = createFirstPersonArms(this.viewArms);
    this.worldFlash = new THREE.PointLight('#ffc56b', 0, 5);
    this.scene.add(this.worldFlash);
    this.dynamic=new THREE.Group();this.scene.add(this.dynamic);this.dynamic.visible=false;
    this.keys=new Set();this.enemies=[];this.civilians=[];this.effects=[];this.running=false;this.paused=true;this.active=false;
    this.lookDelta = new THREE.Vector2();
    this.pointerSample = new THREE.Vector2();
    this.pointerLocked = false;
    this.resetLookInput();
    this.onKeyDown=e=>this.keyDown(e);this.onKeyUp=e=>this.keys.delete(e.code);
    this.onMouseMove=e=>this.trackLook(e);
    this.onMouseDown=e=>{if(!this.running||this.paused)return;if(e.button===0){this.firing=true;this.triggerPressed=true;}if(e.button===2)this.ads=true;};
    this.onMouseUp=e=>{if(e.button===0)this.firing=false;if(e.button===2)this.ads=false;};
    this.onLock = () => {
      const locked = document.pointerLockElement === this.renderer.domElement;
      const released = this.pointerLocked && !locked;
      this.pointerLocked = locked;
      this.resetLookInput();
      if (released && this.running && !this.paused && !this.ignoreUnlock) this.pause();
    };
    this.onBlur=()=>{if(this.running&&!this.paused)this.pause();};
    document.addEventListener('keydown',this.onKeyDown);document.addEventListener('keyup',this.onKeyUp);document.addEventListener('mousemove',this.onMouseMove);
    document.addEventListener('mousedown',this.onMouseDown);document.addEventListener('mouseup',this.onMouseUp);document.addEventListener('pointerlockchange',this.onLock);window.addEventListener('blur',this.onBlur);
    this.renderer.domElement.addEventListener?.('pointerleave', () => this.resetLookInput());
    document.addEventListener('contextmenu',e=>{if(this.running)e.preventDefault();});
  }
  async prepare() {
    const soldiers=await Promise.all(ENEMY_SPAWNS.map(()=>makeSoldier({enemy:true})));
    soldiers.forEach((soldier,i)=>{
      const [x,z]=ENEMY_SPAWNS[i];const root=soldier.root;root.position.set(x,0,z);root.rotation.y=i*.7;this.dynamic.add(root);
      this.enemies.push({soldier,root,spawn:new THREE.Vector3(x,0,z),hp:100,alive:true,alert:false,fireTimer:1+i*.18,phase:i*1.7,corpseTimer:0});
    });
    this.avatar=await makeSoldier({combat:true});this.dynamic.add(this.avatar.root);
    for(let i=0;i<3;i++){const c=createCivilian(-28+i*2.1,-35+(i%2)*1.2,i);this.civilians.push(c);this.dynamic.add(c.root);}
    return this;
  }
  start(profile,settings) {
    this.profile=profile;this.settings=settings;this.primary=profile.equipped;this.attachments=profile.mods[this.primary]||{};
    this.player={position:new THREE.Vector3(0,0,48),velocity:new THREE.Vector3(),height:1.7,hp:100,grounded:true,vertical:0};
    this.yaw=0;this.pitch=0;this.recoil=0;this.recoilSide=0;this.weaponKick=0;this.bob=0;this.viewStride=0;this.viewTurnX=0;this.viewTurnY=0;this.viewYaw=0;this.viewPitch=0;this.lastStep=0;this.stance='站立';this.ads=false;this.adsBlend=0;this.firing=false;this.triggerPressed=false;
    this.elapsed=0;this.shotTimer=0;this.reloadTimer=0;this.switchTimer=0;this.supplyTimer=0;this.lastDamage=-10;this.lastShot=-10;this.streak=0;this.lastKill=-10;this.score=0;
    this.hitShake = 0;
    this.worldFlash.intensity = 0;
    this.stats={kills:0,headshots:0,shots:0,hits:0,hostages:0};this.bombPlanted=false;this.bombTimer=110;this.interactProgress=0;this.interaction=null;this.thirdPerson=false;
    this.ammo={};for(const id of[this.primary,'m1911'])this.ammo[id]={loaded:WEAPON_DATA[id].mag,reserve:WEAPON_DATA[id].reserve};
    this.weaponId=this.primary;this.equip(this.primary,true);this.keys.clear();
    this.enemies.forEach((e,i)=>{e.hp=100;e.alive=true;e.alert=false;e.root.visible=true;e.root.position.copy(e.spawn);e.root.rotation.set(0,i*.7,0);e.corpseTimer=0;e.fireTimer=1+i*.18;});
    this.civilians.forEach((c,i)=>{c.hp=HOSTAGE_HEALTH;c.rescued=false;c.root.visible=true;c.root.position.set(-28+i*2.1,0,-35+(i%2)*1.2);c.root.rotation.set(0,0,0);});
    this.effects.forEach(e=>this.scene.remove(e.mesh));this.effects=[];
    this.dynamic.visible=true;this.avatar.root.visible=false;this.camera.visible=true;this.world.scene.fog.color.set('#c6c4ab');this.world.scene.fog.density=.0038;
    if(this.world.sun){const shadow=this.world.sun.shadow.camera;Object.assign(shadow,{left:-80,right:80,top:80,bottom:-80});shadow.updateProjectionMatrix();}
    this.running=true;this.active=true;this.paused=false;this.audio.init();this.audio.volume(settings.sound);this.requestLock();
    this.callbacks.notify('行动开始 · 向西侧拘留区推进');this.updateObjectives();this.updateHUD();
  }
  requestLock(){
    this.ignoreUnlock=false;
    this.resetLookInput();
    try{const p=this.renderer.domElement.requestPointerLock();if(p?.catch)p.catch(()=>{this.callbacks.notify('鼠标锁定受限：在画面内移动鼠标转向，方向键也可转向');});}catch{this.callbacks.notify('使用方向键转向，单击射击');}
  }
  stop(){this.running=false;this.active=false;this.paused=true;this.dynamic.visible=false;this.camera.visible=false;this.weapon&&(this.weapon.visible=false);this.worldFlash.intensity=0;this.keys.clear();this.resetLookInput();this.firing=false;this.ads=false;this.ignoreUnlock=true;for(const effect of this.effects){this.scene.remove(effect.mesh);effect.mesh.geometry.dispose();effect.mesh.material.dispose();}this.effects=[];document.exitPointerLock?.();}
  pause(){if(!this.running||this.paused)return;this.paused=true;this.firing=false;this.ads=false;this.keys.clear();this.resetLookInput();this.ignoreUnlock=true;document.exitPointerLock?.();this.callbacks.pause();}
  resume(){if(!this.running)return;this.paused=false;this.keys.clear();this.requestLock();}
  resetLookInput() {
    this.lookDelta.set(0, 0);
    this.hasPointerSample = false;
    this.skipLockedSample = true;
  }
  trackLook(e) {
    if (!this.running || this.paused) return;
    const canvas = this.renderer.domElement;
    let dx, dy;
    if (document.pointerLockElement === canvas) {
      if (this.skipLockedSample) {
        this.skipLockedSample = false;
        return;
      }
      dx = e.movementX;
      dy = e.movementY;
    } else {
      if (e.target !== canvas) {
        this.hasPointerSample = false;
        return;
      }
      if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
      dx = e.clientX - this.pointerSample.x;
      dy = e.clientY - this.pointerSample.y;
      this.pointerSample.set(e.clientX, e.clientY);
      if (!this.hasPointerSample) {
        this.hasPointerSample = true;
        return;
      }
    }
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.max(Math.abs(dx), Math.abs(dy)) > 160) return;
    this.lookDelta.x += dx;
    this.lookDelta.y += dy;
  }
  applyLookInput(dt) {
    const factor = this.settings.sensitivity * .0016 * (this.ads ? .62 : 1);
    const limit = Math.min(.20, dt * 13);
    this.yaw -= clamp(this.lookDelta.x * factor, -limit, limit);
    this.pitch = clamp(this.pitch - clamp(this.lookDelta.y * factor, -limit, limit), -1.42, 1.42);
    this.lookDelta.set(0, 0);
  }
  keyDown(e){
    if(!this.running||this.paused)return;
    if(['Space','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
    this.keys.add(e.code);if(e.repeat)return;
    if(e.code==='Escape')this.pause();
    if(e.code==='KeyR')this.reload();
    if(e.code==='Digit1')this.equip(this.primary);
    if(e.code==='Digit2')this.equip('m1911');
    if(e.code==='KeyV'){this.thirdPerson=!this.thirdPerson;this.callbacks.notify(this.thirdPerson?'战术观察视角 · V 返回第一人称':'第一人称视角');}
    if(e.code==='Tab'){document.getElementById('tactical-board')?.classList.toggle('visible');}
  }
  equip(id,instant=false){
    if(id===this.weaponId&&this.weapon&&!instant)return;
    if(this.weapon){this.viewScene.remove(this.weapon);disposeWeapon(this.weapon);}
    this.weaponId=id;this.data=WEAPON_DATA[id];this.weaponMods=id===this.primary?this.attachments:{};
    this.weapon=makeWeapon(id,this.weaponMods);this.viewScene.add(this.weapon);
    this.weapon.scale.setScalar(.79);
    this.animateMagazine = createMagazineAnimation(this.weapon);
    this.weapon.traverse(mesh=>{if(mesh.isMesh){mesh.castShadow=false;mesh.receiveShadow=false;}});
    this.switchTimer=instant?0:.35;this.reloadTimer=0;this.ads=false;this.avatar?.setWeapon(id,id===this.primary?this.attachments:{});
    poseViewWeapon(this.weapon, { aim: 0, bob: 0, bobScale: 0, turnX: 0, turnY: 0, kick: 0,
      reload: 0, switching: this.switchTimer, aspect: this.viewCamera.aspect });
    this.viewRig.update(this.weapon);
    this.updateHUD();
  }
  reload(){
    if(this.reloadTimer||this.switchTimer)return;const ammo=this.ammo[this.weaponId];if(ammo.loaded>=this.data.mag||ammo.reserve===0)return;
    this.reloadTimer=this.data.reload;this.reloadLength=this.data.reload;this.ads=false;this.audio.click();
  }
  clearPath(a,b){
    const delta=b.clone().sub(a),dist=delta.length();if(dist<.1)return true;
    const wall = this.coverImpact(a, delta.divideScalar(dist), dist);
    return !wall || wall.distance >= dist - .25;
  }
  coverImpact(origin, direction, distance) {
    raycaster.set(origin, direction);
    raycaster.far = distance;
    return raycaster.intersectObjects(this.world.solids, false).find(hit => hit.distance > .2);
  }
  firstHostageHit(ray, range) {
    let nearest;
    const head = new THREE.Sphere(new THREE.Vector3(), .145);
    const body = new THREE.Box3();
    for (const hostage of this.civilians) {
      if (hostage.hp <= 0 || !hostage.root.visible) continue;
      const center = hostage.root.position;
      head.center.copy(center).y += 1.65;
      body.min.copy(center).add(new THREE.Vector3(-.24, .07, -.15));
      body.max.copy(center).add(new THREE.Vector3(.24, 1.47, .22));
      const headPoint = ray.intersectSphere(head, new THREE.Vector3());
      const bodyPoint = ray.intersectBox(body, new THREE.Vector3());
      for (const [point, headshot] of [[headPoint, true], [bodyPoint, false]]) {
        if (!point) continue;
        const distance = point.distanceTo(ray.origin);
        if (distance >= range) continue;
        range = distance;
        nearest = { hostage, point, distance, headshot };
      }
    }
    return nearest;
  }
  hurtHostage(hit, damage, crossfire = false) {
    const { hostage, headshot } = hit;
    hostage.hp = Math.max(0, hostage.hp - damage * (headshot ? 3.5 : 1));
    if (hostage.hp > 0) {
      this.callbacks.notify('人质受伤 · 注意交火方向');
      return;
    }
    this.finish(false, crossfire ? '人质在敌方交火中身亡' : '人质被己方误击身亡');
  }
  blocked(x,z,bottom,height=.0){
    const r=.29;
    return this.world.colliders.some(c=>bottom<c.maxY-.06&&bottom+(height||this.player.height)>.0+c.minY+.05&&x+r>c.x-c.w/2&&x-r<c.x+c.w/2&&z+r>c.z-c.d/2&&z-r<c.z+c.d/2);
  }
  update(dt,time){
    if(!this.running||this.paused)return;
    dt=Math.min(dt,.04);this.elapsed+=dt;this.shotTimer-=dt;if(!this.firing)this.shotTimer=Math.max(0,this.shotTimer);this.switchTimer=Math.max(0,this.switchTimer-dt);this.supplyTimer=Math.max(0,this.supplyTimer-dt);
    this.applyLookInput(dt);
    const p=this.player,keys=this.keys,crouch=keys.has('KeyC')||keys.has('ControlLeft'),quiet=keys.has('ShiftLeft')||keys.has('ShiftRight');
    if(this.world.sun){this.world.sun.position.set(p.position.x-65,95,p.position.z-45);this.world.sun.target.position.set(p.position.x,0,p.position.z);}
    const desiredHeight=crouch?1.03:1.7;
    if(desiredHeight<p.height||!this.blocked(p.position.x,p.position.z,p.position.y,desiredHeight))p.height=damp(p.height,desiredHeight,12,dt);
    this.stance=crouch?'蹲伏':quiet?'静步':'站立';
    const speed=crouch?2.5:quiet?2.0:5.3;
    const forward=(keys.has('KeyW')?1:0)-(keys.has('KeyS')?1:0),right=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0);
    const wish=new THREE.Vector3(right,0,-forward);if(wish.lengthSq()>0)wish.normalize().multiplyScalar(speed*(this.ads?.72:1));
    wish.applyAxisAngle(new THREE.Vector3(0,1,0),this.yaw);
    p.velocity.x=damp(p.velocity.x,wish.x,16,dt);p.velocity.z=damp(p.velocity.z,wish.z,16,dt);
    const nx=clamp(p.position.x+p.velocity.x*dt,-300,300),nz=clamp(p.position.z+p.velocity.z*dt,-300,300);
    if(!this.blocked(nx,p.position.z,p.position.y))p.position.x=nx;
    if(!this.blocked(p.position.x,nz,p.position.y))p.position.z=nz;
    if(keys.has('Space')&&p.grounded&&!crouch){p.vertical=6.2;p.grounded=false;this.audio.step();}
    p.vertical-=18*dt;p.position.y+=p.vertical*dt;
    let floor=terrainHeight(p.position.x,p.position.z);
    for(const c of this.world.colliders)if(Math.abs(p.position.x-c.x)<c.w/2+.22&&Math.abs(p.position.z-c.z)<c.d/2+.22&&p.position.y>=c.maxY-.24&&p.vertical<0)floor=Math.max(floor,c.maxY);
    if(p.position.y<=floor){const was=p.grounded;p.position.y=floor;p.vertical=0;p.grounded=true;if(!was)this.weaponKick+=.035;}else p.grounded=false;
    if(keys.has('ArrowLeft'))this.yaw+=dt*1.5;if(keys.has('ArrowRight'))this.yaw-=dt*1.5;if(keys.has('ArrowUp'))this.pitch=clamp(this.pitch+dt,-1.42,1.42);if(keys.has('ArrowDown'))this.pitch=clamp(this.pitch-dt,-1.42,1.42);
    const moving=p.velocity.length()>.3;
    this.bob+=dt*(moving?(quiet?6:10):1.5);
    if(moving&&p.grounded&&Math.floor(this.bob/Math.PI)!==this.lastStep){this.lastStep=Math.floor(this.bob/Math.PI);this.audio.step();}
    const sightActive=this.ads&&!this.reloadTimer&&!this.switchTimer;
    this.adsBlend=damp(this.adsBlend,sightActive?1:0,14,dt);
    this.recoil=damp(this.recoil,0,11,dt);this.recoilSide=damp(this.recoilSide,0,13,dt);this.weaponKick=damp(this.weaponKick,0,18,dt);
    this.camera.fov=damp(this.camera.fov,sightActive?(this.weaponMods.optic>1||this.weaponId==='mk14'?40:52):this.settings.fov,12,dt);
    this.viewStride=damp(this.viewStride,moving&&p.grounded?(quiet?.42:1):0,9,dt);
    const bobScale=(.002+this.viewStride*.017)*(1-this.adsBlend*.8)*(1-(this.weaponMods.stock||0)*.08);
    this.camera.position.set(p.position.x,p.position.y+p.height+Math.sin(this.bob*2)*bobScale,p.position.z);
    this.camera.rotation.set(this.pitch+this.recoil,this.yaw+this.recoilSide,Math.sin(this.bob)*bobScale*.2,'YXZ');
    if(this.thirdPerson){
      const eye=this.camera.position.clone(),back=new THREE.Vector3(.62,1.03,3.34).applyAxisAngle(new THREE.Vector3(0,1,0),this.yaw);
      this.camera.position.add(back);this.camera.lookAt(eye.add(new THREE.Vector3(-Math.sin(this.yaw)*6,0,-Math.cos(this.yaw)*6)));
    }
    this.avatar.root.visible=this.thirdPerson;this.avatar.root.position.copy(p.position);this.avatar.root.rotation.y=this.yaw+Math.PI;
    this.weapon.visible=this.viewArms.visible=!this.thirdPerson;
    const aim=this.adsBlend>.997?1:this.adsBlend;
    this.viewTurnX=damp(this.viewTurnX,clamp(this.yaw-this.viewYaw,-.08,.08),12,dt);
    this.viewTurnY=damp(this.viewTurnY,clamp(this.pitch-this.viewPitch,-.08,.08),12,dt);
    this.viewYaw=this.yaw;this.viewPitch=this.pitch;
    let reloadProgress=0;
    if(this.reloadTimer>0){
      this.reloadTimer-=dt;reloadProgress=clamp(1-this.reloadTimer/this.reloadLength,0,1);
      if(this.reloadTimer<=0){const ammo=this.ammo[this.weaponId],transfer=Math.min(this.data.mag-ammo.loaded,ammo.reserve);ammo.loaded+=transfer;ammo.reserve-=transfer;this.reloadTimer=0;this.audio.click();}
    }
    poseViewWeapon(this.weapon, { aim, bob: this.bob, bobScale, turnX: this.viewTurnX, turnY: this.viewTurnY,
      kick: this.weaponKick, reload: reloadProgress, switching: this.switchTimer, aspect: this.viewCamera.aspect });
    this.viewRig.update(this.weapon, undefined, { reloadHand: this.animateMagazine(reloadProgress) });
    this.avatar.animate(dt,time,moving,crouch,{aim,pitch:this.pitch+this.recoil,kick:this.weaponKick,
      reload:Math.sin(reloadProgress*Math.PI),reloadProgress});
    if(this.firing&&(this.data.automatic!==false||this.triggerPressed)&&this.shotTimer<=0&&!this.reloadTimer&&!this.switchTimer)this.shoot();
    if (!this.running) return;
    const justFired=this.elapsed-this.lastShot<.045;
    for(const gun of [this.weapon,this.avatar.gun]) if(gun){
      const {flash,flashLight}=gun.userData;flash.visible=justFired;flash.rotation.z=Math.random()*6;
      if(flashLight)flashLight.intensity=justFired&&gun.visible&&gun.parent.visible?(this.weaponMods.muzzle>=2?.35:3):0;
    }
    this.worldFlash.intensity = justFired && !this.thirdPerson ? this.weapon.userData.flashLight.intensity : 0;
    if (this.worldFlash.intensity) this.visibleMuzzle(this.weapon, this.worldFlash.position);
    this.updateEnemies(dt,time);
    if (!this.running) return;
    this.updateCameraProjection();
    this.updateInteraction(dt);
    if(this.bombPlanted){this.bombTimer-=dt;setText('bomb-timer',clockText(this.bombTimer));if(this.bombTimer<=0){this.finish(false,'未能在爆破前撤离');return;}}
    if(p.hp<100&&this.elapsed-this.lastDamage>7)p.hp=Math.min(100,p.hp+dt*5);
    this.civilians.forEach(c=>{if(c.rescued){c.root.position.z+=dt*2.5;c.root.rotation.y=0;if(c.root.position.z>6)c.root.visible=false;}else c.root.rotation.z=Math.sin(time*1.2+c.index)*.015;});
    this.updateEffects(dt);
    this.updateHUD();
    this.minimapTimer=(this.minimapTimer||0)+dt;if(this.minimapTimer>.08){this.drawMinimap();this.minimapTimer=0;}
  }
  visibleMuzzle(weapon, target) {
    weapon.localToWorld(target.copy(weapon.userData.muzzle));
    if (weapon === this.weapon) {
      // Match the first-person muzzle's screen position in the world pass.
      const radians = Math.PI / 360;
      const lens = Math.tan(this.camera.fov * radians) / Math.tan(this.viewCamera.fov * radians);
      target.x *= lens;
      target.y *= lens;
      this.camera.localToWorld(target);
    }
    return target;
  }
  updateCameraProjection() {
    const age = this.elapsed - this.lastDamage;
    const shake = this.hitShake ? this.hitShake * clamp(1 - age / HIT_SHAKE_DURATION, 0, 1) ** 2 * Math.cos(age * 43) : 0;
    for (const camera of [this.camera, this.viewCamera]) {
      camera.updateProjectionMatrix();
      if (shake) {
        camera.projectionMatrix.elements[9] -= shake;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
    }
  }
  render() {
    this.renderer.render(this.scene, this.camera);
    if (!this.active || this.thirdPerson) return;
    const autoClear = this.renderer.autoClear;
    try {
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(this.viewScene, this.viewCamera);
    } finally {
      this.renderer.autoClear = autoClear;
    }
  }
  shoot(){
    const ammo=this.ammo[this.weaponId];
    if(ammo.loaded<=0){this.reload();this.shotTimer=.22;return;}
    ammo.loaded--;this.stats.shots++;this.lastShot=this.elapsed;this.shotTimer=Math.max(-.1,this.shotTimer)+60/this.data.rpm;this.triggerPressed=false;
    const mods=this.weaponId===this.primary?this.attachments:{};
    const recoilFactor=1-(mods.muzzle||0)*.075-(mods.stock||0)*.07;
    this.recoil=Math.min(.08,this.recoil+this.data.recoil*recoilFactor);this.recoilSide+=(Math.random()-.5)*.009*recoilFactor;this.weaponKick=Math.min(.13,this.weaponKick+.065);
    this.pitch=clamp(this.pitch+this.data.recoil*.12*recoilFactor,-1.42,1.42);
    this.audio.shot((mods.muzzle||0)>=2);
    const origin=this.player.position.clone().add(new THREE.Vector3(0,this.player.height,0));
    const spread=this.data.spread*(this.ads?.12:1)*(this.player.velocity.length()>.5?1.7:1)*(1-(mods.grip||0)*.12);
    const euler=new THREE.Euler(this.pitch+(Math.random()-.5)*spread,this.yaw+(Math.random()-.5)*spread,0,'YXZ');
    const direction=new THREE.Vector3(0,0,-1).applyEuler(euler).normalize();
    const ray=new THREE.Ray(origin,direction);
    const hitWorld=this.coverImpact(origin,direction,this.data.range);
    let closest=hitWorld?.distance||this.data.range,target=null,headshot=false,impact=origin.clone().addScaledVector(direction,closest);
    for(const enemy of this.enemies){
      if(!enemy.alive)continue;
      const center=enemy.root.position;
      const head=new THREE.Sphere(center.clone().add(new THREE.Vector3(0,1.67,0)),.18);
      const headHit=ray.intersectSphere(head,new THREE.Vector3());
      const bodyBox=new THREE.Box3(center.clone().add(new THREE.Vector3(-.3,.12,-.24)),center.clone().add(new THREE.Vector3(.3,1.52,.24)));
      const bodyHit=ray.intersectBox(bodyBox,new THREE.Vector3());
      for(const [point,isHead]of[[headHit,true],[bodyHit,false]])if(point){const distance=point.distanceTo(origin);if(distance<closest){closest=distance;target=enemy;headshot=isHead;impact.copy(point);}}
    }
    const hostage = this.firstHostageHit(ray, closest);
    const falloff = Math.max(.55, 1 - (hostage?.distance ?? closest) / (this.data.range * 1.8));
    if (hostage) {
      impact.copy(hostage.point);
      this.hurtHostage(hostage, this.data.damage * falloff);
      if (!this.running) return;
    } else if(target){
      this.stats.hits++;target.hp-=this.data.damage*(headshot?3.5:1)*falloff;target.alert=true;
      this.audio.hit(headshot);const hm=document.getElementById('hitmarker');if(hm){hm.className=`hitmarker ${headshot?'headshot':''} show`;clearTimeout(this.hitTimeout);this.hitTimeout=setTimeout(()=>hm.classList.remove('show'),180);}
      this.impact(impact,'#d6b47f',5);
      if(target.hp<=0)this.kill(target,headshot,closest);
    }else if(hitWorld)this.impact(impact,'#dfcba0',7);
    // A visible tracer is subtle and short lived; the hit itself uses a ray.
    const visibleGun=this.thirdPerson&&this.avatar.gun?this.avatar.gun:this.weapon;
    const muzzle=this.visibleMuzzle(visibleGun,new THREE.Vector3());
    const lineGeo=new THREE.BufferGeometry().setFromPoints([muzzle,impact]);const tracer=new THREE.Line(lineGeo,new THREE.LineBasicMaterial({color:'#e8cb81',transparent:true,opacity:.3}));this.scene.add(tracer);this.effects.push({mesh:tracer,life:.055,total:.055});
    const casing=new THREE.Mesh(new THREE.CylinderGeometry(.008,.008,.031,6),new THREE.MeshStandardMaterial({color:'#c9a763',metalness:.8,roughness:.35}));
    casing.position.copy(origin).add(new THREE.Vector3(.18,-.16,-.25).applyAxisAngle(new THREE.Vector3(0,1,0),this.yaw));this.scene.add(casing);
    this.effects.push({mesh:casing,life:1.7,total:1.7,velocity:new THREE.Vector3(2,.8,.5).applyAxisAngle(new THREE.Vector3(0,1,0),this.yaw),spin:true});
    for(const e of this.enemies)if(e.alive&&e.root.position.distanceTo(origin)<(mods.muzzle>=2?20:58))e.alert=true;
  }
  impact(point,color,count){
    const material=new THREE.MeshBasicMaterial({color,transparent:true});const geom=new THREE.BoxGeometry(.025,.025,.025);
    for(let i=0;i<count;i++){const m=new THREE.Mesh(geom,material.clone());m.position.copy(point);this.scene.add(m);this.effects.push({mesh:m,life:.35+Math.random()*.2,total:.6,velocity:new THREE.Vector3((Math.random()-.5)*2,Math.random()*1.5,(Math.random()-.5)*2)});}
  }
  kill(enemy,headshot,distance){
    enemy.alive=false;enemy.corpseTimer=0;this.stats.kills++;if(headshot)this.stats.headshots++;
    this.streak=this.elapsed-this.lastKill<7?this.streak+1:1;this.lastKill=this.elapsed;
    const bonus=this.streak>1?(this.streak-1)*50:0,points=(headshot?150:100)+bonus;this.score+=points;
    const labels=['','确认击杀','双杀','三连杀','四连杀','势不可挡'];
    const toast=document.getElementById('kill-toast');if(toast){toast.innerHTML=`<div class="kill-badge">${headshot?'⌖':'✕'}</div><div><strong>${headshot?'爆头击杀':'确认击杀'} <b>+${points}</b></strong><small>ATLAS 安保部队 <span>·</span> ${Math.round(distance)} m${bonus?` <span>·</span> 连杀 +${bonus}`:''}</small></div>`;toast.classList.add('show');clearTimeout(this.killToastTimeout);this.killToastTimeout=setTimeout(()=>toast.classList.remove('show'),2600);}
    const feed=document.getElementById('killfeed');if(feed){const row=document.createElement('div');row.innerHTML=`<span>GPE · 先锋</span><b>${headshot?'⌖':'—'}</b><em>ATLAS ${String(this.stats.kills).padStart(2,'0')}</em>`;feed.prepend(row);setTimeout(()=>row.remove(),5500);while(feed.children.length>4)feed.lastChild.remove();}
    if(this.streak>1){const streak=document.getElementById('streak-banner');if(streak){streak.innerHTML=`<span>${String(this.streak).padStart(2,'0')}</span><div>${labels[Math.min(this.streak,5)]}<small>KILL STREAK / +${bonus}</small></div>`;streak.classList.add('show');clearTimeout(this.streakTimeout);this.streakTimeout=setTimeout(()=>streak.classList.remove('show'),2400);}}
    setText('remaining-enemies',this.enemies.filter(e=>e.alive).length);
  }
  updateEnemies(dt,time){
    const p=this.player.position,eye=p.clone().add(new THREE.Vector3(0,this.player.height,0));
    for(const e of this.enemies){
      if(!e.alive){e.corpseTimer+=dt;e.root.rotation.z=damp(e.root.rotation.z,-Math.PI/2,6,dt);e.root.position.y=damp(e.root.position.y,.12,5,dt);if(e.corpseTimer>12)e.root.visible=false;continue;}
      const distance=e.root.position.distanceTo(p);if(distance>150)continue;
      const enemyEye=e.root.position.clone().add(new THREE.Vector3(0,1.5,0));
      e.sightTimer=(e.sightTimer||0)-dt;
      if(e.sightTimer<=0){
        const detection=this.stance==='静步'?23:this.stance==='蹲伏'?29:47;
        e.canSee=distance<62&&this.clearPath(enemyEye,eye);if(e.canSee&&distance<detection)e.alert=true;e.sightTimer=.28+Math.random()*.1;
      }
      let walking=false;
      if(e.alert&&distance<100){
        const angle=Math.atan2(p.x-e.root.position.x,p.z-e.root.position.z);e.root.rotation.y=damp(e.root.rotation.y,angle,7,dt);
        if(distance>23&&e.canSee){const dx=Math.sin(angle)*dt*1.5,dz=Math.cos(angle)*dt*1.5;if(!this.blocked(e.root.position.x+dx,e.root.position.z,0,1.8))e.root.position.x+=dx;if(!this.blocked(e.root.position.x,e.root.position.z+dz,0,1.8))e.root.position.z+=dz;walking=true;}
        e.fireTimer-=dt;
        if(e.canSee&&e.fireTimer<=0){
          e.fireTimer=1.3+Math.random()*.8;e.soldier.gun.userData.flash.visible=true;e.flashTimer=.07;
          const chance=clamp(.65-distance*.006,.12,.7)*(this.stance==='蹲伏'?.7:1);
          this.enemyShot(enemyEye, eye, chance);
          if (!this.running) return;
          if(distance<45)this.audio.tone(75,.055,'triangle',.05,30);
        }
      }else{
        const target=e.spawn.clone().add(new THREE.Vector3(Math.sin(time*.25+e.phase)*2,0,Math.cos(time*.25+e.phase)*2));
        const direction=target.sub(e.root.position);if(direction.length()>.15){direction.normalize();const nx=e.root.position.x+direction.x*dt*.65,nz=e.root.position.z+direction.z*dt*.65;if(!this.blocked(nx,nz,0,1.8)){e.root.position.set(nx,0,nz);walking=true;e.root.rotation.y=Math.atan2(direction.x,direction.z);}}
      }
      e.soldier.animate(dt,time+e.phase,walking,false,{aim:e.alert&&e.canSee?.8:0,kick:Math.max(0,e.flashTimer||0)*.7});if(e.flashTimer>0){e.flashTimer-=dt;e.soldier.gun.userData.flash.visible=e.flashTimer>0;}else e.soldier.gun.userData.flash.visible=false;
    }
  }
  enemyShot(enemyEye, eye, chance) {
    const roll = Math.random();
    const hitsPlayer = roll < chance;
    const headshot = roll < chance * .16;
    const damage = hitsPlayer ? 4 + Math.random() * 4 : 0;
    const start = enemyEye.clone().add(new THREE.Vector3(0, -.15, 0));
    const sideways = new THREE.Vector3(eye.z - start.z, 0, start.x - eye.x).normalize();
    const end = eye.clone().addScaledVector(sideways, (Math.random() - .5) * (hitsPlayer ? .18 : 1.6));
    end.y += hitsPlayer ? (headshot ? -.04 : -this.player.height * .26) : (Math.random() - .5) * .8;

    const direction = end.clone().sub(start);
    const travel = direction.length();
    direction.divideScalar(travel || 1);
    const reach = hitsPlayer ? travel : Math.max(travel, ENEMY_SHOT_REACH);
    const wall = this.coverImpact(start, direction, reach);
    const hostage = this.firstHostageHit(new THREE.Ray(start, direction), wall?.distance ?? reach);
    if (hostage) this.hurtHostage(hostage, WEAPON_DATA.m4a1.damage, true);
    else if (hitsPlayer && !wall) this.damage(damage, headshot);
    if (!this.running) return;

    const path = new THREE.BufferGeometry().setFromPoints([start, hostage?.point ?? wall?.point ?? end]);
    const material = new THREE.LineBasicMaterial({color:'#f0c48d',transparent:true,opacity:.35});
    const mesh = new THREE.Line(path, material);
    this.scene.add(mesh);
    this.effects.push({mesh,life:.08,total:.08});
  }
  damage(amount, headshot = false){
    if(!this.running)return;
    const remaining = clamp(1 - (this.elapsed - this.lastDamage) / HIT_SHAKE_DURATION, 0, 1);
    this.hitShake = Math.max(headshot ? .052 : .022, this.hitShake * remaining ** 2);
    this.player.hp-=amount;this.lastDamage=this.elapsed;
    const v=document.getElementById('damage-vignette');if(v){v.style.opacity='.7';clearTimeout(this.damageTimeout);this.damageTimeout=setTimeout(()=>v.style.opacity='0',250);}
    if(this.player.hp<=0){this.player.hp=0;this.finish(false,'干员失去战斗能力');}
  }
  updateInteraction(dt){
    const p=this.player.position;let nearest=null,best=3.3;
    const consider=(object)=>{const d=Math.hypot(p.x-object.x,p.z-object.z);if(d<best){nearest=object;best=d;}};
    for(const c of this.civilians)if(!c.rescued)consider({type:'hostage',x:c.root.position.x,z:c.root.position.z,civilian:c,label:'解开束缚 · 解救萨拉平民',duration:1.4});
    if(!this.bombPlanted&&this.stats.hostages===3)consider({type:'bomb',...LOCATIONS.bomb,label:'安放定时炸弹',duration:3});
    if(this.bombPlanted)consider({type:'exit',...LOCATIONS.exit,label:'呼叫撤离 · 完成行动',duration:1.5});
    if(this.supplyTimer<=0)for(const obj of this.world.interactables)if(obj.type==='supply')consider({...obj,label:'补充弹药与医疗',duration:.8});
    const targetKey=nearest?`${nearest.type}:${nearest.civilian?.index??nearest.x}:${nearest.z}`:null;
    if(targetKey!==this.interactionKey){this.interactProgress=0;this.interactionKey=targetKey;}
    this.interaction=nearest;const widget=document.getElementById('interaction');
    if(widget){widget.classList.toggle('visible',!!nearest);if(nearest){setText('interaction-label',nearest.label);if(this.keys.has('KeyE'))this.interactProgress+=dt;else this.interactProgress=0;document.getElementById('interaction-progress').style.width=`${this.interactProgress/nearest.duration*100}%`;if(this.interactProgress>=nearest.duration){this.performInteraction(nearest);this.interactProgress=0;}}else this.interactProgress=0;}
    this.updateObjectiveMarkers();
  }
  performInteraction(obj){
    if(obj.type==='hostage'&&obj.civilian.rescued)return;
    if(obj.type==='bomb'&&(this.bombPlanted||this.stats.hostages!==3))return;
    if(obj.type==='exit'&&!this.bombPlanted)return;
    this.audio.objective();
    if(obj.type==='hostage'){obj.civilian.rescued=true;this.stats.hostages++;this.score+=200;this.callbacks.notify(`已解救萨拉平民 ${this.stats.hostages}/3 · +200`);if(this.stats.hostages===3)this.callbacks.notify('拘留区已清空 · 前往通信中枢安放炸弹');}
    if(obj.type==='bomb'){this.bombPlanted=true;this.score+=350;this.callbacks.notify('炸弹已启动 · 110 秒内返回 GPE 撤离区');}
    if(obj.type==='exit'){this.score+=500;this.finish(true,'行动目标全部完成');}
    if(obj.type==='supply'){for(const[id,ammo]of Object.entries(this.ammo))ammo.reserve=WEAPON_DATA[id].reserve;this.player.hp=100;this.supplyTimer=30;this.callbacks.notify('补给完成 · 弹药与生命值已恢复');}
    this.updateObjectives();
  }
  updateObjectives(){
    const list=document.getElementById('mission-items');if(list)list.innerHTML=`<div class="${this.stats.hostages===3?'complete':'current'}"><span>01</span><p>解救萨拉平民 <b>${this.stats.hostages}/3</b></p><i>${this.stats.hostages===3?'✓':'○'}</i></div><div class="${this.bombPlanted?'complete':this.stats.hostages===3?'current':''}"><span>02</span><p>摧毁通信中枢</p><i>${this.bombPlanted?'✓':'○'}</i></div><div class="${this.bombPlanted?'current':''}"><span>03</span><p>返回 GPE 撤离点</p><i>○</i></div>`;
    document.getElementById('bomb-countdown')?.classList.toggle('visible',this.bombPlanted);
  }
  updateObjectiveMarkers(){
    const type=this.stats.hostages<3?'A':!this.bombPlanted?'B':'C',loc=type==='A'?LOCATIONS.hostages:type==='B'?LOCATIONS.bomb:LOCATIONS.exit;
    const v=new THREE.Vector3(loc.x,2.6,loc.z),distance=v.distanceTo(this.player.position);
    const direction=v.clone().sub(this.camera.position),forward=new THREE.Vector3();this.camera.getWorldDirection(forward);
    v.project(this.camera);const marker=document.getElementById('objective-marker');
    if(marker){const visible=direction.dot(forward)>0&&v.x>-.9&&v.x<.9&&v.y>-.8&&v.y<.8;marker.style.display=visible?'flex':'none';marker.style.left=`${(v.x*.5+.5)*100}%`;marker.style.top=`${(-v.y*.5+.5)*100}%`;marker.innerHTML=`<b>${type}</b><span>${Math.round(distance)} m</span>`;}
  }
  updateEffects(dt){
    for(let i=this.effects.length-1;i>=0;i--){const e=this.effects[i];e.life-=dt;if(e.life<=0){this.scene.remove(e.mesh);e.mesh.geometry.dispose();e.mesh.material.dispose();this.effects.splice(i,1);continue;}if(e.velocity){e.velocity.y-=9*dt;e.mesh.position.addScaledVector(e.velocity,dt);if(e.mesh.position.y<.02){e.mesh.position.y=.02;e.velocity.multiplyScalar(.25);e.velocity.y=Math.abs(e.velocity.y)*.5;}}if(e.spin)e.mesh.rotation.x+=dt*12;if(e.mesh.material.transparent)e.mesh.material.opacity=Math.min(.7,e.life/e.total);}
  }
  updateHUD(){
    if(!this.player)return;const ammo=this.ammo[this.weaponId];
    setText('health-value',Math.ceil(this.player.hp));const hb=document.getElementById('health-fill');if(hb){hb.style.width=`${this.player.hp}%`;hb.classList.toggle('low',this.player.hp<35);}
    setText('ammo-current',String(ammo.loaded).padStart(2,'0'));setText('ammo-reserve',ammo.reserve);setText('hud-weapon-name',this.data.name);setText('hud-weapon-type',this.data.type);setText('hud-score',this.score.toLocaleString());setText('hud-kills',this.stats.kills);
    setText('match-timer',clockText(this.elapsed));setText('stance',this.stance);setText('coordinates',`${Math.round(this.player.position.x)} / ${Math.round(-this.player.position.z)}`);
    setText('reload-label',this.reloadTimer?`换弹中 ${Math.max(0,this.reloadTimer).toFixed(1)}s`:`${this.data.automatic===false?'SEMI':'AUTO'} / ${this.data.rpm} RPM`);
    const cr=document.getElementById('crosshair');if(cr){cr.classList.toggle('aiming',!this.thirdPerson&&(this.ads||this.adsBlend>.45));cr.style.setProperty('--spread',`${this.weaponKick*160+(this.player.velocity.length()>.5?5:0)}px`);}
    const deg=((THREE.MathUtils.radToDeg(this.yaw)%360)+360)%360;
    setText('compass-heading',`${String(Math.round((360-deg)%360)).padStart(3,'0')}°`);
    setText('compass-direction',deg<45||deg>=315?'N':deg<135?'W':deg<225?'S':'E');
    document.getElementById('ammo-block')?.classList.toggle('low-ammo',ammo.loaded<6);
    document.querySelectorAll('.hud-weapon-slot').forEach(el=>el.classList.toggle('selected',el.dataset.weapon===this.weaponId));
  }
  drawMinimap(){
    const canvas=document.getElementById('minimap');if(!canvas)return;const ctx=canvas.getContext('2d'),size=240;canvas.width=canvas.height=size;
    const x=this.player.position.x,z=this.player.position.z,scale=1.65;
    ctx.fillStyle='#1f2d28';ctx.fillRect(0,0,size,size);ctx.save();ctx.translate(size/2,size/2);ctx.rotate(-this.yaw);ctx.translate(-x*scale,-z*scale);
    ctx.strokeStyle='rgba(164,185,151,.12)';ctx.lineWidth=.6;for(let a=-300;a<300;a+=15){ctx.beginPath();ctx.moveTo(a*scale,-300*scale);ctx.lineTo(a*scale,300*scale);ctx.stroke();ctx.beginPath();ctx.moveTo(-300*scale,a*scale);ctx.lineTo(300*scale,a*scale);ctx.stroke();}
    ctx.fillStyle='#52574a';ctx.fillRect(-4*scale,-100*scale,8*scale,180*scale);
    ctx.strokeStyle='#6d7d65';ctx.lineWidth=1;ctx.strokeRect(-56*scale,-96*scale,112*scale,112*scale);
    for(const o of this.world.mapObjects){ctx.fillStyle=o.type==='container'?'#7b8169':o.type==='vehicle'?'#93927a':o.type==='cover'?'#63725d':'#8a927e';ctx.fillRect((o.x-o.w/2)*scale,(o.z-o.d/2)*scale,o.w*scale,o.d*scale);ctx.strokeStyle='#b0b69a';ctx.lineWidth=.4;ctx.strokeRect((o.x-o.w/2)*scale,(o.z-o.d/2)*scale,o.w*scale,o.d*scale);}
    for(const e of this.enemies)if(e.alive&&e.root.position.distanceTo(this.player.position)<48){ctx.fillStyle=e.alert?'#ee8167':'#aa705d';ctx.beginPath();ctx.arc(e.root.position.x*scale,e.root.position.z*scale,2.5,0,Math.PI*2);ctx.fill();}
    for(const c of this.civilians)if(!c.rescued){ctx.fillStyle='#d9bc79';ctx.beginPath();ctx.arc(c.root.position.x*scale,c.root.position.z*scale,2.5,0,Math.PI*2);ctx.fill();}
    const loc=this.stats.hostages<3?LOCATIONS.hostages:!this.bombPlanted?LOCATIONS.bomb:LOCATIONS.exit;
    ctx.strokeStyle='#e4c87e';ctx.lineWidth=1.5;ctx.strokeRect(loc.x*scale-5,loc.z*scale-5,10,10);
    ctx.restore();ctx.save();ctx.translate(120,120);ctx.fillStyle='#dcebc7';ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(-4,5);ctx.lineTo(0,3);ctx.lineTo(4,5);ctx.closePath();ctx.fill();ctx.restore();
    const shade=ctx.createRadialGradient(120,120,65,120,120,125);shade.addColorStop(0,'transparent');shade.addColorStop(1,'rgba(9,19,14,.7)');ctx.fillStyle=shade;ctx.fillRect(0,0,240,240);
  }
  finish(success,reason){
    if(!this.running)return;
    const result={...this.stats,success,reason,score:this.score,elapsed:this.elapsed,weaponId:this.primary};this.stop();this.callbacks.finish(result);
  }
  resize(){
    this.camera.aspect = this.viewCamera.aspect = innerWidth / innerHeight;
    this.updateCameraProjection();
  }
}
