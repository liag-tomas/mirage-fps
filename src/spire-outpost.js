import { THREE, box, cylinder, between } from './rendering.js';

// Local coordinates are in metres. The southern access road enters at z = 28.
const labels = [
  ['MIRAGE', 'BASH  /  FIELD TELEMETRY', '#273b3c'],
  ['RELAY 07', 'TRANSMISSION  /  M-07', '#6a4931'],
  ['ASSAY HALL', 'WEST YARD  /  SECTION A', '#455449'],
  ['SERVICE', 'WORKSHOP  /  02', '#334851'],
  ['OBSERVATORY', 'MIRAGE  /  OPERATIONS', '#35494d'],
  ['M 07', 'BASH  /  NORTH RIDGE', '#374443'],
];
let signMaterial;
const signGeometry = new Map();

function signage() {
  if (signMaterial) return signMaterial;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  for (const [i, [title, subtitle, background]] of labels.entries()) {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 128;
    ctx.fillStyle = background;
    ctx.fillRect(x,y,512,128);
    ctx.fillStyle = '#e0d9bb';
    ctx.fillRect(x+13,y+15,5,96);
    ctx.font = 'bold 59px Arial, sans-serif';
    ctx.fillText(title,x+34,y+72,449);
    ctx.fillStyle = '#c1baa1';
    ctx.font = '18px monospace';
    ctx.fillText(subtitle,x+37,y+103,438);
    // Small chips break up the edge and the printed enamel at close range.
    let seed = 135 + i;
    const noise = () => ((seed=Math.imul(seed,1664525)+1013904223>>>0) / 4294967296);
    for (let n=0;n<340;n++) {
      const px=noise()*508, py=noise()*124;
      ctx.fillStyle = n%5===0?'rgba(178,164,136,.42)':'rgba(39,39,32,.30)';
      ctx.fillRect(x+px+2,y+py+2,noise()*3.1+.45,noise()*1.2+.4);
    }
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  signMaterial=new THREE.MeshStandardMaterial({map,roughness:.86,metalness:.12});
  return signMaterial;
}

function sign(k,id,x,y,z,width,height,yaw=0) {
  if (!signGeometry.has(id)) {
    const geo=new THREE.PlaneGeometry(1,1), uv=geo.attributes.uv;
    const col=id%2, row=Math.floor(id/2);
    for (let i=0;i<uv.count;i++) {
      uv.setXY(i,(col*512+2+uv.getX(i)*508)/1024,
        1-(row*128+126-uv.getY(i)*124)/512);
    }
    signGeometry.set(id,geo);
  }
  const mesh=new THREE.Mesh(signGeometry.get(id),signage());
  mesh.position.set(x,y,z);
  mesh.rotation.y=yaw;
  mesh.scale.set(width,height,1);
  mesh.receiveShadow=true;
  k.group.add(mesh);
}

function facade(k,x,z,bottom,width,height,bays,yaw,screened=false) {
  const m=k.materials, cs=Math.cos(yaw),sn=Math.sin(yaw);
  const panel=(material,u,v,n,w,h,d)=>{
    const obj=k.box(material,x+u*cs+n*sn,bottom+v,z-u*sn+n*cs,w,h,d);
    obj.rotation.y=yaw;
    return obj;
  };
  const pitch=width/bays;
  panel(m.concrete,0,.32,.13,width,.64,.38);
  panel(m.trim,0,height-.18,.16,width+.24,.36,.42);
  for (let i=0;i<bays;i++) {
    const u=-width/2+(i+.5)*pitch;
    panel(m.darkMetal,u,height*.52,.045,pitch-.29,height-.79,.11);
    panel(m.glass,u,height*.52,.122,pitch-.46,height-.99,.053);
    panel(m.steel,u,height*.52,.179,.09,height-.92,.09);
    panel(m.steel,u,height*.63,.181,pitch-.37,.075,.09);
    panel(m.plaster,u-pitch*.5+.071,height*.5,.245,.20,height,.44);
    if (screened && i%3!==1) {
      for (let j=0;j<5;j++) {
        const blade=panel(m.roof,u,.93+j*(height-1.1)/5,.365,pitch-.53,.09,.29);
        blade.rotateX(-.34);
      }
    }
  }
  panel(m.plaster,width*.5-.06,height*.5,.245,.19,height,.44);
}

function rooftopUnit(k,x,y,z,length,width) {
  const m=k.materials;
  k.box(m.darkMetal,x,y+.11,z,length+.25,.22,width+.21);
  k.box(m.steel,x,y+.66,z,length,1.02,width);
  k.box(m.roof,x,y+1.205,z,length+.12,.11,width+.12);
  const fans=Math.max(1,Math.floor(length/2.2));
  for(let i=0;i<fans;i++) {
    const fx=x+(i+.5-fans/2)*length/fans;
    cylinder(k.group,m.darkMetal,fx,y+1.29,z,width*.31,.13,16);
    cylinder(k.group,m.steel,fx,y+1.37,z,width*.076,.08,10);
    for(let n=0;n<4;n++){
      const grille=k.box(m.steel,fx,y+1.368,z,width*.57,.038,.045);
      grille.rotation.y=n*Math.PI*.25;
    }
  }
  for(let j=0;j<4;j++) k.box(m.darkMetal,x,y+.37+j*.18,z+width/2+.02,length-.32,.055,.055);
}

function conduit(k,points,radius) {
  for(let i=1;i<points.length;i++)
    between(k.group,k.materials.steel,new THREE.Vector3(...points[i-1]),new THREE.Vector3(...points[i]),radius);
}

function operationsBlock(k) {
  const m=k.materials;
  // The upper workroom projects over a shaded loading gallery. The set-back
  // lower core and separated roof slabs leave the underside of the projection open.
  k.solid(m.concrete,27,-15.2,17.0,14.2,4.05);
  k.footprint(27,-14,20,17.8);
  k.box(m.concrete,27,.25,-15.2,18,.50,14.8);
  k.box(m.concrete,26.5,4.24,-14.05,20.5,.46,18.1);
  k.collider(26.5,-14.05,20.5,18.1,.46,4.01);
  k.solid(m.plaster,26.5,-14.1,19.25,17.1,3.55,4.47);
  k.box(m.darkMetal,26.5,8.01,-14.1,20.15,.18,17.97);
  k.box(m.concrete,26.5,8.25,-14.1,20.45,.36,18.15);
  k.box(m.roof,26.5,8.45,-14.1,19.95,.095,17.63);
  for(const z of [-22.94,-5.26]) k.box(m.plaster,26.5,8.69,z,20.20,.50,.22);
  for(const x of [16.53,36.47]) k.box(m.plaster,x,8.69,-14.1,.22,.50,17.61);
  facade(k,26.55,-5.53,4.49,18.7,3.48,5,0,true);
  facade(k,16.81,-14.0,4.5,15.95,3.44,4,-Math.PI/2,true);
  facade(k,36.17,-14.2,4.5,15.95,3.44,4,Math.PI/2);
  facade(k,26.6,-22.7,4.5,18.67,3.44,5,Math.PI);
  for (const x of [18.2,27.1,35.3]) {
    k.solid(m.concrete,x,-5.72,.49,.48,4.07);
    k.box(m.blue,x,.48,-5.72,.53,.78,.52);
  }
  for (const x of [20.7,26,31.4]) {
    k.box(m.roof,x,1.64,-8.06,3.36,3.06,.09);
    for (let j=0;j<6;j++) k.box(m.steel,x,.51+j*.44,-7.98,3.04,.045,.04);
  }
  k.box(m.blue,26.9,.38,-8.02,16.8,.44,.19);
  k.box(m.steel,24.1,3.59,-7.75,3.1,.15,.36);
  sign(k,4,29.6,3.44,-7.932,5.2,1.02);
  rooftopUnit(k,28.1,8.52,-18.8,5.1,2.16);
  rooftopUnit(k,22.6,8.52,-17.6,2.3,1.74);
  k.box(m.roof,32.25,9.42,-15.5,4.02,1.84,3.45);
  k.box(m.trim,32.25,10.39,-15.5,4.36,.16,3.78);
  conduit(k,[[35.8,8.52,-9.6],[35.8,7.98,-9.6],[36.45,7.98,-9.6],
    [36.54,.65,-9.6],[37.1,.42,-9.6]],.10);
  conduit(k,[[17.71,.60,-17],[16.8,.60,-17],[16.8,3.45,-17],[16.8,3.45,-12.1]],.09);

  // A shorter power house with a genuinely open central work bay.
  const bx=27.7,bz=9.35;
  k.footprint(bx,bz,18.7,9.4);
  k.box(m.concrete,bx,.06,bz,19.1,.12,9.8);
  k.solid(m.plaster,bx,bz-4.55,18.5,.45,3.85);
  for(const x of [18.63,36.77]) k.solid(m.plaster,x,bz,.42,9.1,3.85);
  k.solid(m.concrete,22.02,bz+4.45,6.42,.36,3.72);
  k.solid(m.concrete,33.53,bz+4.45,5.82,.36,3.72);
  k.box(m.concrete,bx,3.95,bz,19.51,.36,10.1);
  k.collider(bx,bz,19.51,10.1,.36,3.77);
  k.box(m.darkMetal,bx,4.18,bz,19.30,.12,9.83);
  for(const x of [21.8,33.57]) {
    k.box(m.blue,x,1.45,bz+4.69,4.65,2.7,.12);
    for(let i=0;i<8;i++) k.box(m.steel,x,.37+i*.31,bz+4.77,4.4,.04,.07);
  }
  k.box(m.ochre,bx,3.53,bz+4.75,16.55,.19,.15);
  sign(k,3,21.7,3.14,bz+4.82,3.64,.65);
  for(const x of [25.55,29.93])k.solid(m.ochre,x,bz+4.98,.18,.18,.92);
  k.solid(m.wood,27.3,bz-2.25,4.5,.88,1.03);
  k.box(m.trim,27.3,1.08,bz-2.25,4.75,.12,1.02);
  for (const x of [28.12,29.14]) k.box(m.blue,x,1.46,bz-2.25,.73,.65,.58);
  rooftopUnit(k,33.4,4.28,8.35,3.7,1.53);
}

function intakeYard(k) {
  const m=k.materials, x=-22.6,z=-10.6,w=22.4,d=7.7;
  k.footprint(x,z,w,d);
  k.box(m.concrete,x,.065,z,w+.4,.13,d+.6);
  k.solid(m.plaster,x,z-d/2,w,.34,3.63);
  for (const side of [-1,1]) k.solid(m.plaster,x+side*(w/2-.18),z,.36,d,3.63);
  k.solid(m.plaster,-29.28,z+d/2,9.04,.35,3.53);
  k.solid(m.plaster,-15.5,z+d/2,8.20,.35,3.53);
  k.box(m.concrete,x,3.69,z,w+.48,.26,d+.45);
  k.collider(x,z,w+.48,d+.45,.26,3.56);
  k.box(m.roof,x,3.875,z,w+.69,.12,d+.63);
  for(const wx of [-30.5,-27.05,-16.74,-13.62]){
    k.box(m.darkMetal,wx,2.05,-6.522,2.57,1.6,.12);
    k.box(m.glass,wx,2.04,-6.44,2.35,1.40,.07);
    for(let j=0;j<3;j++) k.box(m.steel,wx,1.65+j*.35,-6.35,2.41,.055,.065);
    k.box(m.concrete,wx,1.22,-6.35,2.7,.13,.39);
  }
  sign(k,2,-22.3,3.16,-6.52,5.48,.87);
  for(const wx of [-30.9,-14.26]) {
    k.box(m.wood,wx,0.61,-13.65,3.41,.17,.66);
    for(const f of [-1.22,1.22])k.box(m.steel,wx+f,.31,-13.65,.13,.61,.50);
  }
  k.box(m.roof,-32.9,1.15,-12,1.12,2.22,.62);
  k.box(m.roof,-31.63,1.15,-12,1.12,2.22,.62);
  for(const wx of [-26.6,-17.58]) {
    k.box(m.darkMetal,wx,3.45,z,1.6,.08,.36);
    k.box(k.lamp,wx,3.38,z,1.44,.08,.23);
  }
  // Folded fabric sags between the cable edges, throwing readable shade over
  // the west yard without enclosing the people or their approach.
  const canopy=new THREE.PlaneGeometry(19.8,8,10,6);
  canopy.rotateX(-Math.PI/2);
  const a=canopy.attributes.position;
  for(let i=0;i<a.count;i++){
    const u=a.getX(i)/9.9,v=(a.getZ(i)+4)/8;
    const sag=.35*(1-u*u)*Math.sin(v*Math.PI);
    a.setY(i,3.38+v*.38-sag+.043*Math.cos(u*Math.PI*5)*Math.sin(v*Math.PI));
  }
  canopy.computeVertexNormals();
  const fabric=m.canvas.clone();
  fabric.side=THREE.DoubleSide;
  const awning=new THREE.Mesh(canopy,fabric);
  awning.position.set(x,0,-2.23);awning.castShadow=awning.receiveShadow=true;k.group.add(awning);
  for(const wx of [x-9.8,x+9.8]) {
    k.solid(m.steel,wx,1.70,.15,.15,3.78);
    k.beam(m.steel,[wx,3.77,1.70],[wx,3.47,-6.16],.11,.10);
  }
  k.beam(m.steel,[x-9.8,3.76,1.7],[x+9.8,3.76,1.7],.12,.12);
  // A west-side service spine and an open-front utility niche bracket the yard.
  k.solid(m.concrete,-37.1,3.5,5.05,18.15,3.36);
  k.footprint(-37.1,3.5,5.05,18.15);
  k.box(m.roof,-37.1,3.48,3.5,5.45,.26,18.52);
  facade(k,-34.55,3.0,.15,15.75,3.06,5,Math.PI/2,true);
  for(const z of [7.2,10.05]) {
    k.solid(m.steel,-31.6,z,1.18,1.30,1.64);
    k.box(m.trim,-31.6,1.69,z,1.29,.1,1.42);
  }
  k.solid(m.concrete,-25.8,10.35,10.8,.49,1.16);
  k.box(m.trim,-25.8,1.20,10.35,11.05,.10,.60);
  for(const wx of [-28.9,-24.4])k.box(m.steel,wx,.7,10.61,.08,.84,.06);
}

// A chamfered radial blade. Two broad side faces, narrowly bevelled leading
// edges and a varying cross-section give each fin a legible silhouette.
function blade(parent,material,angle,stations) {
  const cross=[[-1,0],[-.98,.59],[-.58,1],[.58,1],[.98,.59],[1,0]];
  const cs=Math.cos(angle),sn=Math.sin(angle),vertices=[],uv=[];
  const rings=stations.map(([y,inner,outer,half])=>cross.map(([t,s])=>{
    const r=inner+(outer-inner)*s, u=t*half;
    return [9+r*sn+u*cs,y,-18+r*cs-u*sn];
  }));
  const tri=(a,b,c)=>{
    vertices.push(...a,...b,...c);
    for(const p of [a,b,c])uv.push((p[0]*cs-p[2]*sn)*.24,p[1]*.20);
  };
  for(let row=0;row<rings.length-1;row++)for(let side=0;side<cross.length;side++) {
    const next=(side+1)%cross.length;
    tri(rings[row][side],rings[row][next],rings[row+1][next]);
    tri(rings[row][side],rings[row+1][next],rings[row+1][side]);
  }
  const top=rings.at(-1),base=rings[0];
  for(let i=1;i<cross.length-1;i++){tri(top[0],top[i],top[i+1]);tri(base[0],base[i+1],base[i]);}
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,material);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);
}

function spire(k) {
  const m=k.materials, x=9,z=-18;
  const drum=(material,y,bottom,top,h,sides=12)=>{
    const mesh=cylinder(k.group,material,x,y,z,bottom,h,sides,top);
    mesh.rotation.y=Math.PI/12;
    return mesh;
  };
  const radial=(angle,r,h)=>[x+Math.sin(angle)*r,h,z+Math.cos(angle)*r];
  drum(m.concrete,.17,5.00,4.94,.34);
  drum(m.concrete,1.10,3.85,3.56,1.55);
  drum(m.darkMetal,2.33,2.99,2.82,.94);
  drum(m.darkMetal,11.9,1.43,1.18,18.6,9);
  for(let h=5.1;h<21;h+=3.7)drum(m.steel,h,1.54,1.52,.22);
  k.collider(x,z,7.25,7.25,2.78);
  k.footprint(x,z,10.2,10.2);
  const legs=[.14,Math.PI*2/3+.14,Math.PI*4/3+.14];
  for(const angle of legs) {
    const [fx,,fz]=radial(angle,4.61,0);
    const footing=k.box(m.concrete,fx,.45,fz,2.05,.90,3.27);
    footing.rotation.y=angle;
    k.collider(fx,fz,1.85,2.05,.90);
    blade(k.group,m.plaster,angle,[[.6,3.65,6.01,.96],[2.30,3.63,5.72,.94],
      [6.30,3.55,5.04,.72],[13.8,3.41,4.37,.56],[21.85,2.66,3.61,.48],
      [25.16,2.50,3.24,.43],[27.92,2.54,3.06,.42]]);
    blade(k.group,m.ochre,angle,[[5.12,5.10,5.21,.56],[6.20,5.00,5.10,.47]]);
    blade(k.group,m.steel,angle,[[6.27,4.91,5.07,.19],[13.8,4.25,4.40,.155],[21.85,3.49,3.63,.13]]);
    for(let i=0;i<4;i++) {
      const h=5.53+i*4.34,r=3.64-i*.15;
      k.beam(m.steel,radial(angle,1.18,h-.24),radial(angle,r,h+2.63),.23,.28);
      k.beam(m.darkMetal,radial(angle,r,h+2.63),radial(angle,1.27,h+4.13),.16,.22);
    }
    k.beam(m.darkMetal,radial(angle,2.93,24.3),radial(angle,5.13,27.45),.38,.48);
  }
  drum(m.steel,22.32,3.44,3.44,.32);
  drum(m.darkMetal,24.26,1.40,2.00,3.65,9);
  drum(m.concrete,27.59,3.13,5.09,.86);
  drum(m.darkMetal,28.19,5.41,5.38,.43);
  drum(m.glass,29.45,4.66,4.98,2.13);
  for (let i=0;i<12;i++) {
    const a=i*Math.PI/6+Math.PI/12;
    k.beam(m.steel,radial(a,4.64,28.46),radial(a,5.01,30.55),.135,.19);
  }
  drum(m.trim,30.73,5.33,5.48,.48);
  drum(m.roof,31.06,5.48,4.89,.20);
  // The offset observation bay makes the rim and the shaded lower sill visible
  // from the western ridge. Its ribs continue the rhythm of the glazed crown.
  k.box(m.darkMetal,5.81,28.32,-15.74,5.50,.31,2.87);
  k.box(m.glass,5.70,29.41,-15.72,5.44,1.86,2.65);
  k.box(m.trim,5.63,30.52,-15.72,5.75,.37,2.96);
  for(let i=0;i<4;i++)k.box(m.steel,3.10+i*1.73,29.44,-14.35,.10,2.04,.13);
  drum(m.steel,32.12,2.41,1.63,2.05);
  drum(m.darkMetal,37.72,.77,.56,10.77,8);
  for(const [i,angle] of legs.entries()) {
    const tip=41.0+i*1.24;
    blade(k.group,m.plaster,angle,[[31.13,1.42,2.41,.62],
      [33.2,1.52,2.49,.54],[38.04,.99,1.62,.39],[tip,.64,.89,.11]]);
    k.beam(m.steel,radial(angle,.45,34.0),radial(angle,1.69,36.0),.14,.17);
  }
  drum(m.ochre,43.01,.65,.46,1.36,8);
  drum(m.trim,46.04,.51,.13,5.34,8);
  drum(m.steel,49.36,.14,.082,1.5,8);
  drum(k.signal,50.23,.19,.14,.24,12);
  drum(m.darkMetal,51,.065,.025,1.4,8);
  // Exterior relay cabinet faces the courtyard; its front leaves (6,-11) clear.
  k.solid(m.concrete,6,-13.38,3.18,.96,1.10);
  k.box(m.ochre,6,1.62,-13.34,2.51,1.62,.66);
  k.box(m.darkMetal,6,1.58,-12.98,2.12,1.16,.095);
  k.box(k.signal,5.41,1.66,-12.914,.16,.16,.045);
  sign(k,1,6.26,1.68,-12.915,1.40,.43);
}

function entry(k) {
  const m=k.materials;
  k.footprint(-10.8,21.1,7.3,5.1);
  k.solid(m.concrete,-10.8,21.1,6.58,4.76,1.18);
  k.solid(m.darkMetal,-10.8,21.1,6.50,4.71,1.77,1.18);
  facade(k,-10.8,23.45,1.02,6.53,2.07,3,0);
  facade(k,-7.52,21.09,1.02,4.45,2.07,2,Math.PI/2);
  k.box(m.roof,-10.7,3.18,21.1,7.58,.32,5.75);
  for (const [x,z,length] of [[-25.9,24.3,18.2],[20.8,24.45,22.2]]) {
    k.solid(m.concrete,x,z,length,.72,1.67);
    k.box(m.roof,x,1.76,z,length+.2,.14,.85);
    for(let sx=x-length/2+.3;sx<x+length/2;sx+=4.45)k.box(m.plaster,sx,.85,z+.40,.15,1.72,.16);
  }
  sign(k,0,17.9,1.02,24.854,6.6,1.16);
  sign(k,5,-10.8,.66,23.50,2.03,.52);
  for(const x of [-5.40,5.44]){
    k.solid(m.concrete,x,23.75,.76,.90,2.98);
    k.box(m.blue,x,1.18,23.75,.78,.47,.92);
    k.box(m.darkMetal,x,3.1,23.75,.92,.27,1.07);
    k.box(k.lamp,x,3.30,23.75,.45,.12,.54);
  }
}

export function buildSpireOutpost({group,materials,collider,footprint}) {
  const lamp=new THREE.MeshStandardMaterial({color:'#e1d8b6',emissive:'#f2bb75',emissiveIntensity:.37,roughness:.61});
  const signal=new THREE.MeshStandardMaterial({color:'#d78c57',emissive:'#f26c35',emissiveIntensity:.75,roughness:.43});
  const k={group,materials,collider,footprint,lamp,signal};
  k.box=(m,x,y,z,w,h,d)=>box(group,m,x,y,z,w,h,d);
  k.solid=(m,x,z,w,d,height,bottom=0)=>{
    collider(x,z,w,d,height,bottom);
    return box(group,m,x,bottom+height/2,z,w,height,d);
  };
  const up=new THREE.Vector3(0,1,0);
  k.beam=(m,a,b,w,d)=>{
    const start=new THREE.Vector3(...a), delta=new THREE.Vector3(...b).sub(start);
    const center=start.addScaledVector(delta,.5);
    const mesh=box(group,m,center.x,center.y,center.z,w,delta.length(),d);
    mesh.quaternion.setFromUnitVectors(up,delta.normalize());
    return mesh;
  };
  // Walkable, lightly crowned concrete around the buildings gives way to the
  // dirt access track at the gate and preserves the natural edge of the mesa.
  k.box(materials.concrete,0,-.055,-.8,76,.14,50.5);
  for(const x of [-12.2,12.1]){
    k.box(materials.steel,x,.026,-2,.15,.024,34.0);
    for(let z=-17;z<14;z+=3.1)k.box(materials.darkMetal,x,.042,z,.19,.016,.28);
  }
  operationsBlock(k);
  intakeYard(k);
  spire(k);
  entry(k);
}
