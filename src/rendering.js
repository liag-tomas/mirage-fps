import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export { THREE };
export const clamp = THREE.MathUtils.clamp;
export const damp = (a, b, speed, dt) => THREE.MathUtils.lerp(a, b, 1 - Math.exp(-speed * dt));

export function makeRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

export const mat = (color, roughness = .8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const cylinderCache = new Map();
export function box(parent, material, x, y, z, w, h, d, cast = true) {
  const m = new THREE.Mesh(boxGeo, material);
  m.position.set(x, y, z); m.scale.set(w, h, d);
  m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m;
}
export function cylinder(parent, material, x, y, z, radius, height, sides = 12, top = radius) {
  const key = `${radius}:${height}:${sides}:${top}`;
  if (!cylinderCache.has(key)) cylinderCache.set(key, new THREE.CylinderGeometry(top, radius, height, sides));
  const m = new THREE.Mesh(cylinderCache.get(key), material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
export function between(parent, material, a, b, radius, top = radius) {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = cylinder(parent, material, ...new THREE.Vector3().addVectors(a, b).multiplyScalar(.5).toArray(), radius, d.length(), 8, top);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
}

export function mergeMeshes(group, recursive = true) {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert(), batches = new Map(), originals = [];
  const collect = mesh => {
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const key = mesh.material.uuid;
    if (!batches.has(key)) batches.set(key, {material: mesh.material, geometries: []});
    let geo = mesh.geometry.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
    if (geo.index) geo = geo.toNonIndexed();
    batches.get(key).geometries.push(geo); originals.push(mesh);
  };
  if (recursive) group.traverse(collect); else [...group.children].forEach(collect);
  originals.forEach(mesh => mesh.removeFromParent());
  for (const batch of batches.values()) {
    const geometry = mergeGeometries(batch.geometries, false);
    if (geometry) {const mesh = new THREE.Mesh(geometry, batch.material); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);}
    batch.geometries.forEach(geo => geo.dispose());
  }
}

export function disposeWeapon(group) {
  const geometries=new Set(),materials=new Set(),maps=new Set();
  group.traverse(o=>{if(o.isMesh){geometries.add(o.geometry);for(const m of(Array.isArray(o.material)?o.material:[o.material])){materials.add(m);if(m.map)maps.add(m.map);}}});
  geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());maps.forEach(m=>m.dispose());
}

export function textTexture(text, foreground = '#dddcc9', background = '#26312a', w = 512, h = 160) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); ctx.fillStyle = background; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = foreground; ctx.font = `bold ${h * .55}px "Arial Narrow", Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function sky(scene, dusk = false) {
  const geometry = new THREE.SphereGeometry(1500, 32, 20);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color(dusk ? '#344a4c' : '#607f8b') }, horizon: { value: new THREE.Color(dusk ? '#e6c999' : '#d0c9ad') } },
    vertexShader: 'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top;uniform vec3 horizon;varying vec3 v;void main(){float h=normalize(v).y;vec3 c=mix(horizon,top,smoothstep(0.,.8,max(h,0.)));float cloud=sin(v.x*.012+sin(v.z*.008))*sin(v.z*.014);c+=smoothstep(.5,.95,cloud)*.045*smoothstep(.06,.3,h);gl_FragColor=vec4(c,1.);}'
  });
  scene.add(new THREE.Mesh(geometry, material));
  const sun = new THREE.Mesh(new THREE.SphereGeometry(18, 16, 16), new THREE.MeshBasicMaterial({ color: '#ffe0a0', fog: false }));
  sun.position.set(-750, 195, -850); scene.add(sun);
}

export function lighting(scene, lobby = false) {
  scene.add(new THREE.HemisphereLight(lobby ? '#c9d6d4' : '#c7dbe3', '#736347', lobby ? 2.1 : 2.5));
  const sun = new THREE.DirectionalLight('#ffe0ad', lobby ? 3.8 : 3.1);
  sun.position.set(-65, 95, -45); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const range = lobby ? 15 : 85;
  Object.assign(sun.shadow.camera, { left: -range, right: range, top: range, bottom: -range, near: 1, far: 250 });
  sun.shadow.normalBias = .035; sun.shadow.bias = -.00015; scene.add(sun);
  sun.target.position.set(0,0,lobby?35:-25);scene.add(sun.target);
  return sun;
}

export function makeWeapon(id = 'm4a1', attachments = {}, firstPerson = false) {
  const g = new THREE.Group(); g.name = id;
  const dark = mat('#1d2423', .47, .65), steel = mat('#424947', .33, .8), rubber = mat('#101713', .93), sand = mat(id === 'scar' ? '#a18a5a' : '#585f49', .72, .25);
  const grip = mat('#33392d', .84), brass = mat('#c0a154', .3, .75);
  if (id === 'm1911') {
    box(g, steel, 0, .025, -.05, .062, .085, .23);
    box(g, dark, 0, -.022, -.025, .058, .045, .23);
    const h = box(g, grip, 0, -.13, .055, .055, .17, .08); h.rotation.x = -.25;
    for (let i = 0; i < 6; i++) box(g, dark, .032, .038, .01 + i * .009, .003, .04, .003);
    box(g, dark, 0, .08, -.14, .018, .025, .018);
    box(g, steel, 0, -.09, -.026, .05, .05, .025);
    g.userData.muzzle = new THREE.Vector3(0, .02, -.175);
  } else if (id === 'vector') {
    box(g, dark, 0, .02, -.08, .10, .12, .33);
    box(g, sand, 0, -.08, -.10, .115, .18, .27);
    box(g, dark, 0, -.20, -.14, .067, .29, .09);
    box(g, grip, 0, -.15, .075, .065, .18, .075).rotation.x = -.2;
    box(g, dark, 0, .01, .29, .045, .045, .29);
    box(g, sand, 0, -.035, .42, .065, .14, .10);
    for(let i=0;i<13;i++)box(g,steel,0,.09,-.24+i*.024,.075,.012,.012);
    const barrel=cylinder(g,steel,0,.015,-.30,.016,.16);barrel.rotation.x=Math.PI/2;
    const tip=cylinder(g,dark,0,.015,-.39,.025,.06);tip.rotation.x=Math.PI/2;
    box(g,steel,0,.125,.03,.025,.06,.02);box(g,steel,0,.125,-.23,.025,.06,.02);
    if(attachments.muzzle>0){const s=cylinder(g,dark,0,.015,-.47,.03,.16);s.rotation.x=Math.PI/2;}
    if(attachments.optic>0){const frame=new THREE.Mesh(new THREE.TorusGeometry(.038,.007,6,16),steel);frame.position.set(0,.17,-.06);g.add(frame);}
    if(attachments.grip>0)box(g,grip,0,-.15,-.24,.045,.12,.055);
    g.userData.muzzle=new THREE.Vector3(0,.015,attachments.muzzle?-.55:-.43);
  } else {
    const scar = id === 'scar', long = id === 'mk14';
    box(g, scar ? sand : dark, 0, 0, 0, .09, .13, .33);
    box(g, steel, 0, .064, -.025, .075, .025, .4);
    box(g, dark, 0, -.055, .05, .08, .055, .28);
    const hg = box(g, sand, 0, .013, -.31, .105, .105, .32); hg.rotation.z = 0;
    for (let i = 0; i < 10; i++) {
      box(g, dark, -.056, .018, -.18 - i * .027, .004, .045, .013);
      box(g, dark, .056, .018, -.18 - i * .027, .004, .045, .013);
    }
    for (let i = 0; i < 21; i++) box(g, steel, 0, .084, -.45 + i * .028, .078, .014, .012);
    const barrel = cylinder(g, steel, 0, .015, long ? -.66 : -.55, .015, long ? .45 : .26); barrel.rotation.x = Math.PI / 2;
    const muzzleZ = long ? -.91 : -.72;
    const muzzle = cylinder(g, dark, 0, .015, muzzleZ + .018, .023, .07); muzzle.rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) { const ring = cylinder(g, rubber, 0, .015, muzzleZ + i * .015, .024, .005); ring.rotation.x = Math.PI / 2; }
    const stockTube = cylinder(g, steel, 0, -.006, .25, .025, .23); stockTube.rotation.x = Math.PI / 2;
    box(g, sand, 0, -.026, .34, .072, .135, .24);
    box(g, rubber, 0, -.027, .466, .079, .16, .025);
    box(g, dark, 0, .04, .33, .075, .027, .23);
    const handgrip = box(g, grip, 0, -.145, .105, .065, .19, .08); handgrip.rotation.x = -.27;
    const mag = box(g, dark, 0, -.19, -.065, .067, .25, .105); mag.rotation.x = -.16;
    for (let i = 0; i < 3; i++) box(g, steel, .035, -.19, -.09 + i * .025, .004, .18, .007).rotation.x = -.16;
    box(g, steel, .049, .015, .065, .006, .045, .105);
    box(g, dark, .06, .012, .017, .018, .017, .04);
    box(g, dark, 0, -.12, .01, .07, .015, .08);
    box(g, steel, 0, .118, .105, .038, .065, .025);
    box(g, dark, 0, .12, -.41, .027, .065, .027);
    if (attachments.optic > 0) {
      box(g, dark, 0, .117, -.02, .08, .045, .12);
      const frame = new THREE.Mesh(new THREE.TorusGeometry(.04, .008, 6, 16), steel); frame.position.set(0, .175, -.035); g.add(frame);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(.033, 16), new THREE.MeshBasicMaterial({ color: '#5da999', transparent: true, opacity: .24, side: THREE.DoubleSide })); lens.position.set(0, .175, -.033); g.add(lens);
    }
    if (attachments.muzzle > 0) { const s = cylinder(g, dark, 0, .015, muzzleZ - .06, .031, .17); s.rotation.x = Math.PI / 2; }
    if (attachments.grip > 0) { box(g, grip, 0, -.12, -.30, .045, .16, .065); }
    if (attachments.stock > 0) box(g, sand, 0, .055, .34, .09, .045, .18);
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(.10, .028), new THREE.MeshBasicMaterial({ map: textTexture(id.toUpperCase(), '#b8baaa', '#222925', 256, 64) }));
    decal.position.set(.046, -.009, .045); decal.rotation.y = Math.PI / 2; g.add(decal);
    g.userData.muzzle = new THREE.Vector3(0, .015, muzzleZ - (attachments.muzzle ? .15 : .025));
  }
  if (firstPerson) {
    const sleeve = mat('#6b7056', .97), glove = mat('#252d22', .9), skin = mat('#947b5c', 1);
    between(g, sleeve, new THREE.Vector3(.20, -.32, .34), new THREE.Vector3(.075, -.22, .12), .075, .052);
    between(g, glove, new THREE.Vector3(.075, -.22, .12), new THREE.Vector3(0, -.13, .105), .047, .04);
    box(g, glove, .008, -.13, .12, .095, .083, .11);
    if (id !== 'm1911') {
      between(g, sleeve, new THREE.Vector3(-.27, -.36, .27), new THREE.Vector3(-.13, -.18, -.22), .075, .052);
      between(g, skin, new THREE.Vector3(-.13, -.18, -.22), new THREE.Vector3(-.06, -.08, -.31), .046, .038);
      box(g, glove, -.043, -.055, -.315, .08, .09, .105);
      for (let i = 0; i < 3; i++) box(g, glove, .027, -.02 - i * .021, -.332, .025, .018, .055);
    }
    g.traverse(m => { if (m.isMesh) {m.castShadow = false; m.frustumCulled = false;} });
  }
  mergeMeshes(g);
  if(firstPerson)g.traverse(m=>{if(m.isMesh)m.castShadow=false;});
  const flash = new THREE.Mesh(new THREE.ConeGeometry(.07, .21, 6), new THREE.MeshBasicMaterial({ color: '#fff1a0', transparent: true, opacity: .88, depthWrite: false }));
  flash.rotation.x = -Math.PI / 2; flash.position.copy(g.userData.muzzle); flash.visible = false; g.add(flash);
  const light = new THREE.PointLight('#ffc56b', 0, 5); light.position.copy(flash.position); g.add(light);
  g.userData.flash = flash; g.userData.flashLight = light;
  return g;
}

export async function makeSoldier(options = {}) {
  const { createOperator } = await import('./human.js');
  return createOperator(options);
}

export class AudioEngine {
  constructor() { this.enabled = true; this.ctx = null; }
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = this.ctx.createGain(); this.master.gain.value = .34; this.master.connect(this.ctx.destination);
    const length = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, length, this.ctx.sampleRate), data = b.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = b;
  }
  volume(on) {this.enabled = on; if (this.master) this.master.gain.value = on ? .34 : 0;}
  tone(frequency, duration = .08, type = 'sine', volume = .1, end = frequency) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(frequency, now); o.frequency.exponentialRampToValueAtTime(Math.max(end, 10), now + duration);
    g.gain.setValueAtTime(volume, now); g.gain.exponentialRampToValueAtTime(.0001, now + duration);
    o.connect(g); g.connect(this.master); o.start(now); o.stop(now + duration);
  }
  shot(suppressed = false) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime, s = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise; filter.type = 'lowpass'; filter.frequency.value = suppressed ? 1100 : 5400;
    g.gain.setValueAtTime(suppressed ? .4 : .85, now); g.gain.exponentialRampToValueAtTime(.001, now + .16);
    s.connect(filter); filter.connect(g); g.connect(this.master); s.start(now, Math.random() * .5); s.stop(now + .18);
    this.tone(suppressed ? 140 : 95, .12, 'triangle', .6, 28);
  }
  hit(head = false) {this.tone(head ? 1450 : 900, .055, 'sine', .17, head ? 2100 : 500);}
  click() {this.tone(500, .025, 'triangle', .06, 200);}
  step() {this.tone(65 + Math.random() * 25, .08, 'triangle', .08, 25);}
  objective() {this.tone(520, .14, 'sine', .2, 780); setTimeout(() => this.tone(1040, .25, 'sine', .2), 120);}
}
