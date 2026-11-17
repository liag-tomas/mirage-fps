import { THREE, mat, box, cylinder, between, textTexture, sky, lighting } from './rendering.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let seed = 77129;
export function random() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const range = (a, b) => a + random() * (b - a);
export const LOCATIONS = { spawn: { x: 0, z: 48 }, hostages: { x: -25, z: -34 }, bomb: { x: 23, z: -67 }, exit: { x: 0, z: 48 } };
export const ENEMY_SPAWNS = [[-6, 10], [10, -3], [-20, -16], [-31, -26], [-16, -39], [10, -38], [29, -48], [18, -57], [-1, -56], [39, -20], [38, -76], [-30, -65]];

function surfaceTexture(kind, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const ctx = c.getContext('2d');
  const ground = kind === 'ground';
  ctx.fillStyle = ground ? '#a5956c' : kind === 'concrete' ? '#858173' : '#6f735c'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 19000; i++) {
    const a = random() * .18; ctx.fillStyle = random() > .5 ? `rgba(255,239,192,${a})` : `rgba(31,34,23,${a})`;
    const x = random() * 512, y = random() * 512;
    ctx.fillRect(x, y, ground ? range(1, 4) : range(.5, 2), range(.6, 2));
  }
  if (ground) {
    for (let i = 0; i < 90; i++) { ctx.strokeStyle = 'rgba(76,66,39,.07)'; ctx.beginPath(); const y = i * 8; ctx.moveTo(0, y); ctx.bezierCurveTo(120, y - 25, 320, y + 12, 512, y - 6); ctx.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function terrainHeight(x, z) {
  const dist = Math.max(Math.abs(x) - 66, Math.abs(z + 30) - 100, 0);
  return Math.min(dist / 40, 1) * (Math.sin(x * .025 + .9) * Math.cos(z * .03) * 3 + Math.sin(z * .052 + x * .017) * 2 + 3);
}

function optimize(group) {
  group.updateMatrixWorld(true);
  const batches = new Map();
  group.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    const key = `${o.material.uuid}:${o.castShadow}`;
    if (!batches.has(key)) batches.set(key, { material: o.material, cast: o.castShadow, geometries: [] });
    let geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
    geo.deleteAttribute('uv1'); geo.deleteAttribute('tangent');
    if (!geo.getAttribute('uv')) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    if (geo.index) geo = geo.toNonIndexed();
    batches.get(key).geometries.push(geo);
  });
  const output = new THREE.Group();
  for (const batch of batches.values()) {
    const geometry = mergeGeometries(batch.geometries, false);
    if (geometry) { const mesh = new THREE.Mesh(geometry, batch.material); mesh.castShadow = batch.cast; mesh.receiveShadow = true; output.add(mesh); }
    batch.geometries.forEach(g => g.dispose());
  }
  return output;
}

export function createWorld({ lobby = false } = {}) {
  seed = 77129;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#c6c4a7'); scene.fog = new THREE.FogExp2(lobby ? '#a39e82' : '#c6c4ab', lobby ? .012 : .0038);
  sky(scene, lobby); const sun = lighting(scene, lobby);
  const props = new THREE.Group(); scene.add(props);
  const colliders = [], mapObjects = [], interactables = [];
  const olive = mat('#687158'), dark = mat('#343e35'), sand = mat('#a59b77'), concrete = mat('#a19b86'), black = mat('#252b28', .85), metal = mat('#687273', .6, .6), rust = mat('#866d4e', .85, .2), paint = mat('#9d9c82');
  concrete.map = surfaceTexture('concrete', 2);
  const col = (x, z, w, d, height, bottom = 0) => {colliders.push({x, z, w, d, minY: bottom, maxY: bottom + height});};
  const mapObj = (x, z, w, d, type = 'building') => mapObjects.push({x,z,w,d,type});

  const groundGeo = new THREE.PlaneGeometry(1400, 1400, 120, 120); groundGeo.rotateX(-Math.PI / 2);
  const p = groundGeo.attributes.position;
  const colors = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i); p.setY(i, terrainHeight(x,z) - .04);
    const c = new THREE.Color().setHSL(.115 + random() * .018, .18 + random() * .11, .47 + random() * .08); colors.push(c.r,c.g,c.b);
  }
  groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); groundGeo.computeVertexNormals();
  const groundMat = mat('#e1d3ad'); groundMat.map = surfaceTexture('ground', 150); groundMat.vertexColors = true;
  const ground = new THREE.Mesh(groundGeo, groundMat); ground.receiveShadow = true; scene.add(ground);

  // The access road continues past the checkpoint into the extraction zone.
  const road = mat('#85816a', 1); box(props, road, 0, -.016, -8, 8, .035, 175, false);
  for (let z = -85; z < 75; z += 11) box(props, sand, 0, .008, z, .1, .012, 3.3, false);
  const tread = mat('#6b6a54', 1);
  for (const x of [-2.9,-2.5,2.5,2.9]) box(props, tread, x, .008, -7, .12, .012, 175, false);

  const sign = (text, x,y,z,w,h, color='#e3dac0', bg='#27382d', rot=0) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.MeshStandardMaterial({map:textTexture(text,color,bg,1024,256),roughness:.88,side:THREE.DoubleSide}));
    mesh.position.set(x,y,z); mesh.rotation.y=rot; props.add(mesh); return mesh;
  };

  function sandbags(x,z,length=6,rotation=0,layers=2) {
    const g = new THREE.Group(); g.position.set(x,0,z); g.rotation.y=rotation; props.add(g);
    for(let row=0;row<layers;row++) for(let i=0;i<Math.floor(length/.66);i++) {
      const b=box(g,sand,-length/2+i*.68+(row%2)*.28,.16+row*.27,0,.72,.29,.43); b.rotation.y=range(-.08,.08); b.rotation.z=range(-.03,.03);
    }
    if(Math.abs(rotation)<.1) col(x,z,length,.5,layers*.28); else col(x,z,.5,length,layers*.28);
    mapObj(x,z,Math.abs(rotation)<.1?length:.5,Math.abs(rotation)<.1?.5:length,'cover');
  }
  function container(x,z,color='#6b7563',rotation=0,stack=0) {
    const g = new THREE.Group(); g.position.set(x,stack,z); g.rotation.y=rotation; props.add(g);
    const material=mat(color,.82,.25);
    box(g,material,0,1.3,0,2.6,2.6,6.1);
    for(let i=0;i<19;i++) for(const side of[-1,1]) box(g,material,side*1.32,1.3,-2.9+i*.32,.055,2.5,.09);
    for(const side of[-1,1]) {box(g,metal,side*1.2,1.3,3.065,.035,2.45,.03); box(g,dark,side*.64,1.3,3.066,.035,2.42,.035);}
    box(g,metal,0,2.61,0,2.66,.05,6.15); box(g,dark,0,.05,0,2.65,.1,6.13);
    const plate=new THREE.Mesh(new THREE.PlaneGeometry(1.3,.4),new THREE.MeshStandardMaterial({map:textTexture('ATLAS / 047','#d6d6b7',color,512,128)}));plate.position.set(1.354,1.7,1);plate.rotation.y=Math.PI/2;g.add(plate);
    const swap=Math.abs(Math.sin(rotation))>.5; col(x,z,swap?6.2:2.7,swap?2.7:6.2,2.65,stack); mapObj(x,z,swap?6.2:2.7,swap?2.7:6.2,'container');
  }
  function crate(x,z,size=1.1) {
    const g=new THREE.Group();g.position.set(x,0,z);props.add(g);
    box(g,olive,0,size*.5,0,size,size,size*.85);
    for(const i of[-1,1]) {box(g,dark,i*size*.3,size*.5,size*.431,.06,size,.035);box(g,sand,0,size*.12,i*size*.44,size,.06,.04);box(g,sand,0,size*.88,i*size*.44,size,.06,.04);}
    col(x,z,size,size*.85,size);
  }
  function barrel(x,z) {
    cylinder(props,olive,x,.48,z,.33,.96,12);
    for(const y of[.08,.25,.74,.93]) cylinder(props,dark,x,y,z,.345,.032,12);
    col(x,z,.67,.67,.98);
  }
  function building(x,z,w=12,d=9,h=4) {
    box(props,concrete,x,h/2,z,w,h,d); box(props,dark,x,h+.12,z,w+.5,.24,d+.5);
    box(props,olive,x,h*.49,z+d/2+.025,1.25,h*.92,.08);
    sign('ATLAS',x+ w*.28,h*.75,z+d/2+.048,w*.24,.48,'#e8d9b8','#666b55');
    for(const side of[-1,1]) {box(props,dark,x+side*w*.3,h*.56,z+d/2+.06,1.7,1.2,.09);box(props,metal,x+side*w*.3,h*.56,z+d/2+.115,1.42,.95,.025);}
    for(let i=0;i<3;i++) box(props,concrete,x,.12+i*.18,z+d/2+.35+i*.18,2.1,.24,1.4-i*.35);
    col(x,z,w,d,h+.2);mapObj(x,z,w,d);
    cylinder(props,black,x+w*.2,h+.6,z-d*.2,.47,.9);
    return h;
  }
  function tower(x,z) {
    for(const a of[-1,1])for(const b of[-1,1]) {box(props,dark,x+a*1.25,2.7,z+b*1.25,.18,5.4,.18);}
    for(const side of[-1,1]) between(props,metal,new THREE.Vector3(x+side*1.25,.2,z-1.25),new THREE.Vector3(x+side*1.25,5,z+1.25),.045);
    box(props,olive,x,5.25,z,3,.25,3);box(props,sand,x,5.85,z-1.4,3,1.1,.18);
    for(const s of[-1,1])box(props,sand,x+s*1.4,5.85,z,.18,1.1,3);
    for(const a of[-1,1])for(const b of[-1,1])box(props,dark,x+a*1.35,6.9,z+b*1.35,.1,2,.1);
    box(props,olive,x,7.95,z,3.6,.15,3.6);
    const search=cylinder(props,metal,x,6.3,z+1.7,.22,.5);search.rotation.x=Math.PI/2;
    col(x,z,3,3,7.9);mapObj(x,z,3.2,3.2,'tower');
    for(let y=.2;y<5.3;y+=.35)box(props,metal,x+.7,y,z+1.5,.7,.045,.06);
  }
  function fence(x1,z1,x2,z2,wire=true) {
    const length=Math.hypot(x2-x1,z2-z1),segments=Math.ceil(length/4), g=new THREE.Group();props.add(g);
    for(let i=0;i<=segments;i++) {
      const x=x1+(x2-x1)*i/segments,z=z1+(z2-z1)*i/segments;
      cylinder(g,metal,x,1.3,z,.045,2.6,6);
      between(g,metal,new THREE.Vector3(x,2.55,z),new THREE.Vector3(x+.18,2.88,z),.025);
    }
    const direction=new THREE.Vector3(x2-x1,0,z2-z1).normalize(),perp=new THREE.Vector3(-direction.z,0,direction.x);
    const positions=[];
    for(let t=0;t<length;t+=.45) {
      for(let y=.15;y<2.4;y+=.65) {
        const a=new THREE.Vector3(x1,0,z1).addScaledVector(direction,t); const b=a.clone().addScaledVector(direction,.43);
        positions.push(a.x,y,a.z,b.x,y+.6,b.z,a.x,y+.6,a.z,b.x,y,b.z);
      }
    }
    if(wire) for(let t=0;t<length;t+=.1){const a=new THREE.Vector3(x1,2.7,z1).addScaledVector(direction,t).addScaledVector(perp,Math.sin(t*11)*.17);const b=new THREE.Vector3(x1,2.7,z1).addScaledVector(direction,t+.1).addScaledVector(perp,Math.sin((t+.1)*11)*.17);a.y+=Math.cos(t*11)*.17;b.y+=Math.cos((t+.1)*11)*.17;positions.push(...a.toArray(),...b.toArray());}
    const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));scene.add(new THREE.LineSegments(geom,new THREE.LineBasicMaterial({color:'#6d7162',transparent:true,opacity:.52})));
    col((x1+x2)/2,(z1+z2)/2,Math.max(Math.abs(x2-x1),.2),Math.max(Math.abs(z2-z1),.2),2.8);
  }
  function truck(x,z,rotation=0) {
    const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=rotation;props.add(g);
    box(g,dark,0,.7,0,2.15,.25,5.6); box(g,olive,0,1.05,-.25,2.2,.6,3.6);
    box(g,olive,0,1.4,1.75,2.15,1.4,1.7);box(g,olive,0,1.27,2.9,2.1,.6,.85);
    box(g,metal,0,1.83,2.63,1.9,.55,.035);for(const s of[-1,1])box(g,metal,s*1.09,1.85,1.72,.03,.65,1.2);
    box(g,sand,0,2.1,-.6,2.12,1.5,3.5);
    for(let z0=-2;z0<1;z0+=.7)for(const side of[-1,1])box(g,dark,side*1.08,2,z0,.035,1.4,.045);
    for(const side of[-1,1])for(const z0 of[-1.8,-.7,2]) {const tire=cylinder(g,black,side*1.12,.6,z0,.55,.3,16);tire.rotation.z=Math.PI/2;const hub=cylinder(g,olive,side*1.29,.6,z0,.26,.032,12);hub.rotation.z=Math.PI/2;}
    box(g,black,0,.9,3.35,2.3,.18,.15);for(const s of[-1,1])box(g,sand,s*.72,1.28,3.34,.32,.23,.03);
    const swap=Math.abs(Math.sin(rotation))>.5;col(x,z,swap?6.8:2.6,swap?2.6:6.8,3);mapObj(x,z,swap?6.8:2.6,swap?2.6:6.8,'vehicle');
  }
  function tank(x,z,rotation=0) {
    const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=rotation;props.add(g);
    box(g,sand,0,1.05,0,3.1,.7,5.7);box(g,olive,0,1.5,-.4,2.6,.55,3.6);
    for(const s of[-1,1]) {box(g,black,s*1.49,.62,0,.65,.9,5.8);for(let z0=-2.4;z0<=2.4;z0+=.7){const wheel=cylinder(g,dark,s*1.84,.64,z0,.39,.07,12);wheel.rotation.z=Math.PI/2;}for(let z0=-2.7;z0<=2.7;z0+=.26)box(g,metal,s*1.49,1.09,z0,.66,.08,.13);box(g,sand,s*1.62,1.23,0,.25,.42,5.8);}
    const turret=cylinder(g,sand,0,1.95,-.25,1.3,.65,6,1.1);turret.rotation.y=.3;
    box(g,sand,0,2.04,-1.55,.65,.45,.9);const gun=cylinder(g,olive,0,2.09,-3.32,.085,3.2,10);gun.rotation.x=Math.PI/2;
    const tip=cylinder(g,black,0,2.09,-4.95,.13,.28,10);tip.rotation.x=Math.PI/2;
    cylinder(g,dark,.45,2.34,-.12,.44,.12,12);box(g,black,-.38,2.62,-.1,.08,.11,1.05);
    cylinder(g,dark,-.85,3.1,.7,.015,1.6,6);
    const swap=Math.abs(Math.sin(rotation))>.5;col(x,z,swap?6:3.9,swap?3.9:6,2.4);mapObj(x,z,swap?6:3.9,swap?3.9:6,'vehicle');
  }

  // Perimeter, entrance, detention yard and communications centre.
  fence(-56,16,-8,16);fence(8,16,56,16);fence(-56,16,-56,-96);fence(56,16,56,-96);fence(-56,-96,56,-96);
  tower(-13,13);tower(13,13);tower(-53,-91);tower(53,-91);
  for(const s of[-1,1])box(props,concrete,s*6,1.05,17,2,2.1,1.1);
  sign('M I R A G E',0,5.3,16.7,9,1.2,'#e0dac5','#253a30');
  for(const s of[-1,1])box(props,dark,s*4.8,3.3,16.8,.15,5.8,.15);
  box(props,dark,0,6,16.8,10,.18,.18);
  sign('RESTRICTED AREA',0,4.47,16.72,5,.39,'#cdb379','#26372d');
  sandbags(-7,22,5);sandbags(8,23,6);sandbags(-20,-7,7);sandbags(15,-29,7);sandbags(5,-49,6);sandbags(37,-66,6);
  container(-19,1,'#61716b',Math.PI/2);container(-21,-4,'#81775b',Math.PI/2);container(30,-7,'#8d6b4c');container(34,-7,'#4f665d');container(30,-7,'#606f69',0,2.65);
  container(-42,-54,'#8b7051');container(-47,-54,'#657268');container(-18,-79,'#677862',Math.PI/2);
  building(27,-27,15,10,4);building(23,-67,15,11,5.2);building(-33,-76,17,12,5.5);
  building(-44,-16,9,10,3.2);building(44,-45,9,8,3.3);
  sign('COMMS / 02',23,3.5,-61.42,5,.62);
  // Objective B sits outside the communications building, with a readable bomb panel.
  box(props,dark,23,.8,-59.4,2.2,1.6,.8);box(props,metal,23,1.3,-58.97,1.75,.44,.04);
  sign('POWER RELAY',23,1.28,-58.93,1.65,.3,'#dfbb6c','#28382e');
  LOCATIONS.bomb.z=-57.8;
  col(23,-59.4,2.2,.8,1.6);interactables.push({type:'bomb',x:23,z:-57.8});
  fence(-37,-22,-12,-22);fence(-37,-22,-37,-47);fence(-37,-47,-12,-47);fence(-12,-47,-12,-30);
  sign('DETENTION / 01',-23,2.08,-21.85,7,.6,'#c8b895','#384235');
  for(const x of[-35,-14]) {box(props,dark,x,2.4,-35,.09,4.8,.09);box(props,sand,x,4.8,-35,1,.12,.5);}
  const canopyGeo=new THREE.PlaneGeometry(22,13,4,4);canopyGeo.rotateX(-Math.PI/2);
  const canopy=new THREE.Mesh(canopyGeo,new THREE.MeshStandardMaterial({color:'#7d7b5e',side:THREE.DoubleSide,roughness:1}));canopy.position.set(-25,3.8,-37);props.add(canopy);
  for(const x of[-35,-15])for(const z of[-31,-43])box(props,dark,x,1.9,z,.07,3.8,.07);
  truck(-34,4,Math.PI/2);truck(40,-84,Math.PI/2);truck(45,-4,-.4);
  tank(36,6,-.25);tank(-42,-86,Math.PI/2);
  for(let i=0;i<21;i++)crate(range(12,20),range(-17,-10),range(.7,1.1));
  for(const [x,z] of[[-30,21],[-31,20],[-33,21],[31,-52],[32,-53],[-8,-71],[-9,-72],[-10,-70]])barrel(x,z);
  for(const x of[38,43]) {const fuel=cylinder(props,paint,x,1.4,-57,.95,4.9,18);fuel.rotation.x=Math.PI/2;for(const z of[-59,-55])box(props,dark,x,.35,z,1.4,.7,.35);col(x,-57,2,5,2.5);}
  // Radar dish, comms mast, concrete barriers and small field equipment.
  const pole=cylinder(props,metal,25,8,-68,.12,7,10);
  for(let y=5;y<12;y+=1.2){between(props,metal,new THREE.Vector3(24.7,y,-68),new THREE.Vector3(25.3,y+1,-68),.024);}
  const dish=new THREE.Mesh(new THREE.SphereGeometry(1.8,20,12,0,Math.PI*2,0,Math.PI*.42),new THREE.MeshStandardMaterial({color:'#c5c5b1',side:THREE.DoubleSide,roughness:.7,metalness:.35}));dish.position.set(25,11,-68);dish.rotation.z=.7;props.add(dish);
  for(let i=0;i<5;i++) {box(props,concrete,-12+i*2.5,.45,31,1.8,.9,.65);}
  for(let i=0;i<7;i++) {const x=-51+i*16;box(props,dark,x,4.5,-8,.09,9,.09);box(props,metal,x,8.95,-7.75,.7,.13,.45);}
  // A low extraction light and supply cache are usable in-game.
  const beaconMat=new THREE.MeshStandardMaterial({color:'#8dd7c0',emissive:'#2a8f6c',emissiveIntensity:1.8});
  for(const x of[-3.7,3.7])cylinder(props,beaconMat,x,.15,48,.15,.28,10);
  const circle=new THREE.Mesh(new THREE.RingGeometry(4.8,4.9,64),new THREE.MeshBasicMaterial({color:'#bed2ae',side:THREE.DoubleSide,transparent:true,opacity:.5}));circle.rotation.x=-Math.PI/2;circle.position.set(0,.018,48);props.add(circle);
  crate(-6,44,.9);sign('GPE',-6,1.2,44.5,1.1,.37,'#d4e2bf','#3a5441');
  interactables.push({type:'supply',x:-6,z:44},{type:'supply',x:14,z:-13});

  // Dry savannah vegetation. Instancing keeps the open landscape inexpensive.
  const grassGeo=new THREE.ConeGeometry(.13,.8,3);grassGeo.translate(0,.4,0);
  const grass=new THREE.InstancedMesh(grassGeo,mat('#6c7551'),2800);const matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),pos=new THREE.Vector3(),scale=new THREE.Vector3();
  for(let i=0;i<2800;i++) {
    let x=range(-160,160),z=range(-170,140);
    if(Math.abs(x)<9 || (Math.abs(x)<55 && z<18 && z>-95))x+=x>0?60:-60;
    pos.set(x,terrainHeight(x,z),z);q.setFromAxisAngle(new THREE.Vector3(0,1,0),random()*Math.PI);scale.set(range(.7,2),range(.3,.95),range(.7,1.8));matrix.compose(pos,q,scale);grass.setMatrixAt(i,matrix);
  }
  scene.add(grass);
  const rockMat=mat('#837d65'); const rockGeo=new THREE.DodecahedronGeometry(1,0);
  for(let i=0;i<65;i++) {
    const angle=range(0,Math.PI*2),r=range(86,250),x=Math.cos(angle)*r,z=Math.sin(angle)*r-25;
    const rock=new THREE.Mesh(rockGeo,rockMat);rock.position.set(x,terrainHeight(x,z),z);rock.scale.set(range(1,5),range(1.5,5),range(1,4));rock.rotation.set(random(),random(),random());rock.castShadow=true;props.add(rock);
  }
  const leaf=mat('#515b3b');
  for(let i=0;i<38;i++) {
    const angle=range(0,Math.PI*2),r=range(75,260),x=Math.cos(angle)*r,z=Math.sin(angle)*r-28;
    const h=range(4.5,8),y=terrainHeight(x,z);
    cylinder(props,rust,x,y+h/2,z,.22,h,7,.1);
    for(let n=0;n<3;n++) {const bx=x+range(-2.5,2.5),bz=z+range(-2,2),by=y+h+range(-.5,.7);between(props,rust,new THREE.Vector3(x,y+h*.55,z),new THREE.Vector3(bx,by,bz),.1,.04);const canopy=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),leaf);canopy.position.set(bx,by,bz);canopy.scale.set(range(2.3,3.8),range(.6,1.2),range(2.2,3.4));props.add(canopy);}
  }
  // Far ridges frame the playable region without closing the horizon.
  for(let i=0;i<25;i++) {const a=i/25*Math.PI*2,r=range(470,650),x=Math.cos(a)*r,z=Math.sin(a)*r;const hill=new THREE.Mesh(new THREE.DodecahedronGeometry(1,1),mat(i%2?'#9b9479':'#a79d7c'));hill.position.set(x,8,z);hill.scale.set(range(65,120),range(25,60),range(60,115));hill.rotation.y=random()*6;props.add(hill);}
  const merged=optimize(props);scene.remove(props);scene.add(merged);
  const solids=[ground,...merged.children];
  // Slowly drifting motes catch the evening light in the lobby.
  const dustGeo=new THREE.BufferGeometry(),dustPoints=[];
  for(let i=0;i<220;i++)dustPoints.push(range(-35,35),range(.3,12),range(-25,35));
  dustGeo.setAttribute('position',new THREE.Float32BufferAttribute(dustPoints,3));
  const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:'#e6d4a9',size:.025,transparent:true,opacity:.4,depthWrite:false}));scene.add(dust);
  return {scene,colliders,mapObjects,solids,sun,dust,interactables};
}

export function createCivilian(x,z,index=0) {
  const root=new THREE.Group();root.position.set(x,0,z);
  const skin=mat(['#74503a','#5d402e','#835e40'][index%3],1),shirt=mat(['#ac9871','#728273','#b0a68d'][index%3],1),trousers=mat('#414e43'),boots=mat('#292c24'),hair=mat('#25251e');
  const torso=box(root,shirt,0,1.22,0,.36,.48,.24);torso.rotation.z=.06;
  box(root,trousers,0,.91,0,.34,.16,.24);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.125,16,12),skin);head.scale.set(.85,1.22,.9);head.position.set(0,1.65,.015);root.add(head);
  const top=new THREE.Mesh(new THREE.SphereGeometry(.119,12,8,0,Math.PI*2,0,Math.PI*.45),hair);top.position.set(0,1.70,.01);root.add(top);
  box(root,skin,0,1.63,.122,.04,.06,.045);
  for(const side of[-1,1]) {
    box(root,skin,side*.12,1.64,0,.035,.065,.05);
    box(root,hair,side*.046,1.677,.116,.025,.012,.006);
    between(root,trousers,new THREE.Vector3(side*.1,.93,0),new THREE.Vector3(side*.12,.5,.01),.095,.075);
    between(root,trousers,new THREE.Vector3(side*.12,.5,.01),new THREE.Vector3(side*.12,.1,.03),.075,.055);
    box(root,boots,side*.12,.065,.07,.14,.13,.25);
    between(root,shirt,new THREE.Vector3(side*.20,1.41,0),new THREE.Vector3(side*.26,1.10,.06),.073,.052);
    between(root,skin,new THREE.Vector3(side*.26,1.10,.06),new THREE.Vector3(side*.08,1.0,.24),.052,.04);
    box(root,skin,side*.055,1.0,.24,.075,.09,.10);
  }
  root.traverse(m=>{if(m.isMesh)m.castShadow=true;});
  return {root,rescued:false,index};
}
