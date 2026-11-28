import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export { THREE };
export const clamp = THREE.MathUtils.clamp;
export const damp = (a, b, speed, dt) => THREE.MathUtils.lerp(a, b, 1 - Math.exp(-speed * dt));

export function smoothRingNormals(normals, rows, segments, seam = new THREE.Vector3()) {
  for (let row = 0; row < rows; row++) {
    const start = row * (segments + 1), end = start + segments;
    seam.set(normals.getX(start) + normals.getX(end), normals.getY(start) + normals.getY(end),
      normals.getZ(start) + normals.getZ(end)).normalize();
    normals.setXYZ(start, seam.x, seam.y, seam.z);
    normals.setXYZ(end, seam.x, seam.y, seam.z);
  }
}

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
  group.traverse(o=>{if(o.isMesh&&!o.userData.sharedWeaponArt){geometries.add(o.geometry);for(const m of(Array.isArray(o.material)?o.material:[o.material])){materials.add(m);if(m.map)maps.add(m.map);}}});
  geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());maps.forEach(m=>m.dispose());
}

export function textTexture(text, foreground = '#dddcc9', background = '#26312a', w = 512, h = 160) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); ctx.fillStyle = background; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = foreground; ctx.font = `bold ${h * .55}px "Arial Narrow", Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export const WORLD_FAR=2050;

export function sky(scene, dusk = false) {
  const geometry = new THREE.SphereGeometry(1500, 32, 20);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color(dusk ? '#344a4c' : '#607f8b') }, horizon: { value: new THREE.Color(dusk ? '#e6c999' : '#d0c9ad') } },
    vertexShader: 'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top;uniform vec3 horizon;varying vec3 v;void main(){float h=normalize(v).y;vec3 c=mix(horizon,top,smoothstep(0.,.8,max(h,0.)));float cloud=sin(v.x*.012+sin(v.z*.008))*sin(v.z*.014);c+=smoothstep(.5,.95,cloud)*.045*smoothstep(.06,.3,h);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}'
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
