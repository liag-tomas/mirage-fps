import { THREE, box, cylinder, between } from './rendering.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const vector = (x, y, z) => new THREE.Vector3(x, y, z);
const up = vector(0, 1, 0);
const bagShape = new RoundedBoxGeometry(1, 1, 1, 2, .24);
const signage = new Map();

function at(parent, name, x, z, y = 0) {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

function mesh(parent, geometry, material) {
  const item = new THREE.Mesh(geometry, material);
  item.castShadow = item.receiveShadow = true;
  parent.add(item);
  return item;
}

function strut(parent, material, start, end, width = .10, depth = width) {
  const a = vector(...start), b = vector(...end);
  const axis = b.clone().sub(a);
  const item = box(parent, material, (a.x+b.x)/2, (a.y+b.y)/2, (a.z+b.z)/2, width, axis.length(), depth);
  item.quaternion.setFromUnitVectors(up, axis.normalize());
  return item;
}

function rod(parent, material, a, b, radius) {
  return between(parent, material, vector(...a), vector(...b), radius);
}

// Regular topology keeps the fabric folds, roof ridges and ballast shoulders
// continuous across each sheet. World scale UVs keep surface textures readable.
function surface(parent, material, across, along, point, uRepeat = 1, vRepeat = 1) {
  const vertices = [], uv = [], indices = [];
  for (let j = 0; j <= along; j++) for (let i = 0; i <= across; i++) {
    const u = i/across, v = j/along;
    vertices.push(...point(u, v)); uv.push(u*uRepeat, v*vRepeat);
    if (j < along && i < across) {
      const a = j*(across+1)+i, b = a+1, c = a+across+1;
      indices.push(a,c,b,b,c,c+1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return mesh(parent, geometry, material);
}

function sheetMaterial(original) {
  const copy = original.clone(); copy.side = THREE.DoubleSide;
  return copy;
}

function sign(parent, message, x, y, z, width, height, turn = 0, background = '#304a4b') {
  const key = message + background;
  let material = signage.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({color: '#ffffff', roughness: .86});
    const canvas = globalThis.document?.createElement('canvas');
    if (canvas) {
      canvas.width = 768;
      canvas.height = Math.max(96, Math.round(canvas.width*height/width));
      const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
      ctx.fillStyle = background; ctx.fillRect(0,0,w,h);
      ctx.strokeStyle = '#c8bf97'; ctx.lineWidth = Math.max(2, h*.018);
      ctx.strokeRect(w*.018,h*.08,w*.964,h*.84);
      ctx.fillStyle = '#ebe7cf'; ctx.font = 'bold '+Math.round(h*.52)+'px Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(message,w/2,h*.52,w*.86);
      // Small breaks in the enamel read only close to the actual sign.
      for (let n = 0; n < 52; n++) {
        const u = (n*.61803398875)%1, v = (n*.754877666)%1;
        ctx.fillStyle = n%3 ? 'rgba(64,53,41,.28)' : 'rgba(202,178,137,.54)';
        ctx.fillRect(u*w,v*h,n%7+1,1);
      }
      material.map = new THREE.CanvasTexture(canvas);
      material.map.colorSpace = THREE.SRGBColorSpace; material.map.anisotropy = 4;
    } else material.color.set(background);
    signage.set(key,material);
  }
  const item = mesh(parent, new THREE.PlaneGeometry(width,height), material);
  item.position.set(x,y,z); item.rotation.y = turn; item.castShadow = false;
}

function shippingChest(parent, m, x, y, z, w = 1.35, h = .86, d = .88) {
  box(parent,m.wood,x,y+h*.5,z,w,h,d);
  for (const end of [-1,1]) {
    box(parent,m.wood,x+end*w*.38,y+h+.025,z,.10,.06,d+.04);
    for (const face of [-1,1])
      box(parent,m.darkMetal,x+end*w*.38,y+h*.52,z+face*(d/2+.01),.065,h*.98,.025);
  }
  box(parent,m.trim,x,y+h*.58,z+d/2+.025,w*.20,h*.18,.012,false);
}

function bench(parent, m, x, z, turn = 0) {
  const seat = at(parent,'Platform bench',x,z);
  seat.rotation.y = turn;
  for (const side of [-.68,.68]) {
    box(seat,m.darkMetal,side,.23,0,.09,.46,.37);
    box(seat,m.steel,side,.60,-.17,.06,.67,.06);
  }
  for (const dz of [-.15,0,.15]) box(seat,m.wood,0,.47,dz,1.88,.066,.12);
  for (const h of [.70,.87]) box(seat,m.wood,0,h,-.18,1.88,.115,.055);
}

function corrugatedRoof(parent,material,x,z,width,depth,yFrom,yTo) {
  const waves = Math.max(6,Math.round(width/.24));
  return surface(parent,material,waves*3,1,(u,v) => [
    x+(u-.5)*width, THREE.MathUtils.lerp(yFrom,yTo,u)+.035*Math.cos(u*Math.PI*2*waves),
    z+(v-.5)*depth,
  ],width/3,depth/3);
}

function fieldTent(ctx,x,z,depth,tentCloth,closed = false) {
  const {group,materials:m,collider,footprint} = ctx;
  const tent = at(group,'Ridge tent',x,z), half = 3.75, length = depth/2;
  const eave = 2.02, ridge = 3.42, bays = 4;
  const roofY = (u,v) => eave+(ridge-eave)*(1-Math.abs(2*u-1))
    -.14*Math.sin(v*bays*Math.PI)**2-.07*Math.sin(u*2*Math.PI)**2;
  surface(tent,tentCloth,12,bays*6,(u,v)=>[(u*2-1)*half,roofY(u,v),(v*2-1)*length],3,4);
  // Split the walls into hanging panels so the tent can be entered at its
  // south end and from the side facing the camp path.
  for (let j = 0; j <= bays; j++) {
    const dz = -length+j*depth/bays;
    for (const side of [-1,1]) {
      rod(tent,m.steel,[side*(half-.14),.06,dz],[side*(half-.14),eave-.03,dz],.045);
      rod(tent,m.trim,[0,ridge+.015,dz],[side*half,eave+.015,dz],.023);
      if (!(j%2)) {
        rod(tent,m.wood,[side*half,eave-.10,dz],[side*(half+1.0),.13,dz+.35],.013);
        rod(tent,m.darkMetal,[side*(half+1.0),.02,dz+.35],[side*(half+.92),.29,dz+.32],.030);
      }
    }
    if (j === bays) continue;
    const end = dz+depth/bays;
    for (const side of [-1,1]) {
      const open = side===1 && (closed ? j===2 : (j===1 || j===2));
      if (open) {
        const roll=cylinder(tent,tentCloth,half-.04,eave-.12,(dz+end)/2,.12,end-dz-.05,12);
        roll.rotation.x=Math.PI/2;
        continue;
      }
      surface(tent,tentCloth,10,3,(u,v)=>[
        side*(half-.11+.055*Math.sin(u*Math.PI*4)*(1-v)),.10+v*(eave-.13),
        THREE.MathUtils.lerp(dz+.035,end-.035,u),
      ],1,1);
      collider(x+side*(half-.12),z+(dz+end)/2,.13,end-dz-.07,1.93);
    }
  }
  for(const side of [-1,1]) {
    const front = length-.04;
    surface(tent,tentCloth,4,6,(u,v)=>{
      const inner=1.02+.29*Math.sin(v*Math.PI);
      const dx=side*THREE.MathUtils.lerp(inner,half-.05,u);
      return [dx,.08+v*(roofY((dx/half+1)/2,1)-.11),front-.055*Math.sin(Math.PI*v)];
    });
    collider(x+side*2.36,z+front,2.48,.15,1.88);
  }
  surface(tent,tentCloth,12,3,(u,v)=>[(u*2-1)*(half-.06),
    .10+v*(roofY(u,0)-.13),-length+.05]);
  collider(x,z-length+.05,half*2-.1,.16,2.05);
  for (const dz of [-length*.48,length*.37]) {
    box(tent,m.wood,-1.92,.46,dz,.94,.14,2.04);
    box(tent,m.canvas,-1.92,.56,dz,.88,.11,1.94);
    box(tent,m.trim,-1.91,.65,dz-.62,.64,.105,.34);
    for(const leg of [-.78,.78])
      box(tent,m.darkMetal,-1.92,.225,dz+leg,.82,.42,.08);
    collider(x-1.92,z+dz,.94,2.04,.66);
  }
  footprint(x,z,half*2,depth,'building');
}

function sandbags(ctx,x,z,count,turn = false) {
  const {group,materials:m,collider,footprint}=ctx;
  const wall = at(group,'Sandbag revetment',x,z);
  if(turn)wall.rotation.y=Math.PI/2;
  for(let row=0;row<3;row++) for(let i=0;i<count-(row%2);i++){
    const bag=mesh(wall,bagShape,m.sand);
    bag.position.set((i-(count-1)/2+(row%2)*.5)*.66,.14+row*.225,Math.sin(i*3.2+row)*.035);
    bag.rotation.y=Math.sin(i*5+row)*.07;bag.scale.set(.72,.29,.47);
  }
  const w=turn?.48:count*.66,d=turn?count*.66:.48;
  collider(x,z,w,d,.73);footprint(x,z,w,d,'cover');
}

function fieldTruck(ctx,x,z,cloth) {
  const {group,materials:m,collider,footprint}=ctx;
  const truck=at(group,'Six-wheel field carrier',x,z);
  box(truck,m.darkMetal,0,.87,0,1.8,.30,6.95);
  for(const dz of [-2.23,-.88,2.08]) {
    rod(truck,m.darkMetal,[-1.05,.67,dz],[1.05,.67,dz],.12);
    for(const side of [-1,1]) {
      const tire=cylinder(truck,m.rubber,side*1.07,.65,dz,.635,.36,20);
      tire.rotation.z=Math.PI/2;
      const wheel=cylinder(truck,m.steel,side*1.27,.65,dz,.32,.04,14);
      wheel.rotation.z=Math.PI/2;
      const hub=cylinder(truck,m.darkMetal,side*1.30,.65,dz,.15,.055,12);
      hub.rotation.z=Math.PI/2;
    }
  }
  // Bonnet, raked windscreen and framed cab distinguish the front from the covered bed.
  box(truck,m.ochre,0,1.33,2.22,2.34,.61,1.51);
  box(truck,m.ochre,0,1.65,1.18,2.31,1.03,1.41);
  const windshield=box(truck,m.glass,0,2.39,1.80,2.04,.68,.078);
  windshield.rotation.x=-.16;
  box(truck,m.ochre,0,2.77,1.21,2.38,.15,1.40);
  for(const side of [-1,1]){
    box(truck,m.ochre,side*1.10,2.37,.60,.12,.77,.14);
    strut(truck,m.ochre,[side*1.09,2.03,1.87],[side*1.09,2.72,1.75],.115);
    box(truck,m.glass,side*1.106,2.40,1.17,.030,.64,.95);
    box(truck,m.darkMetal,side*1.18,1.92,.96,.055,.065,.22);
    rod(truck,m.darkMetal,[side*1.13,2.20,1.65],[side*1.48,2.39,1.70],.025);
    box(truck,m.darkMetal,side*1.48,2.42,1.70,.10,.27,.16);
    box(truck,m.ochre,side*.91,1.34,3.00,.37,.26,.055);
    box(truck,m.trim,side*.91,1.37,3.036,.26,.13,.026,false);
    box(truck,m.steel,side*1.15,.60,1.14,.34,.10,.89);
  }
  box(truck,m.darkMetal,0,1.29,3.003,1.24,.51,.05);
  for(let i=-4;i<=4;i++)box(truck,m.steel,i*.12,1.29,3.035,.048,.44,.04);
  box(truck,m.darkMetal,0,.95,3.16,2.51,.22,.27);
  box(truck,m.wood,0,1.17,-1.25,2.45,.22,3.86);
  for(const side of [-1,1]){
    for(let k=0;k<3;k++)box(truck,m.ochre,side*1.18,1.37+k*.20,-1.25,.11,.17,3.86);
    for(const dz of [-3.03,-2.08,-1.12,-.16,.57])box(truck,m.steel,side*1.25,1.57,dz,.07,.78,.07);
  }
  surface(truck,cloth,16,20,(u,v)=>{
    const angle=u*Math.PI;
    return [-1.22*Math.cos(angle),1.83+1.10*Math.sin(angle)-.065*Math.sin(v*4*Math.PI)**2,-3.19+v*3.98];
  },2,2);
  for (const side of [-1,1]) for (const dz of [-2.85,-2.0,-1.1,-.20,.48])
    rod(truck,m.wood,[side*1.19,1.86,dz],[side*1.24,1.58,dz+.08],.017);
  box(truck,m.ochre,0,1.54,-3.18,2.38,.62,.12);
  collider(x,z,2.57,6.57,2.78);footprint(x,z,2.57,6.57,'vehicle');
}

function workshop(ctx,x,z,sheet) {
  const {group,materials:m,collider,footprint}=ctx;
  const hut=at(group,'Open motor workshop',x,z);
  box(hut,m.concrete,0,.065,0,9.2,.13,12.6);
  box(hut,m.plaster,4.28,1.56,0,.27,3.12,12.2);
  box(hut,m.plaster,0,1.55,-5.98,8.7,3.10,.26);
  collider(x+4.28,z,.27,12.2,3.12);collider(x,z-5.98,8.7,.26,3.10);
  for(const dz of [-5.85,0,5.85]){
    for(const sx of [-4.1,4.1]) {
      box(hut,m.darkMetal,sx,1.73,dz,.15,3.46,.15);
      collider(x+sx,z+dz,.18,.18,3.46);
    }
    strut(hut,m.steel,[-4.55,3.46,dz],[4.55,3.96,dz],.16,.12);
    strut(hut,m.steel,[-4.07,2.74,dz],[-3.15,3.52,dz],.075);
  }
  corrugatedRoof(hut,sheet,0,0,10.2,13.5,3.45,4.03);
  box(hut,m.blue,4.12,.56,0,.07,.68,12.2);
  box(hut,m.blue,0,.56,-5.82,8.4,.68,.06);
  box(hut,m.darkMetal,1.5,1.03,-3.70,3.91,.18,1.0);
  for(const dx of [0,3.0])box(hut,m.steel,dx,.50,-3.70,.13,1.0,.70);
  collider(x+1.5,z-3.7,3.91,1,1.12);
  box(hut,m.ochre,1.1,.78,1.76,2.5,1.28,1.40);
  box(hut,m.darkMetal,1.1,.17,1.76,2.72,.22,1.56);
  for(let n=0;n<8;n++)box(hut,m.darkMetal,.18+n*.24,.78,2.47,.14,.63,.035);
  cylinder(hut,m.rust,1.91,1.59,1.28,.065,.48,12);
  collider(x+1.1,z+1.76,2.70,1.55,1.48);
  sign(hut,'ATELIER',-.30,2.65,-5.835,2.25,.60);
  footprint(x,z,9.2,12.6);
}

export function buildFieldCamp(ctx) {
  const {group,materials:m,collider,footprint}=ctx;
  const cloth=sheetMaterial(m.canvas),roof=sheetMaterial(m.roof);
  fieldTent(ctx,-13.1,8.5,10.6,cloth);
  fieldTent(ctx,-14.0,-7.8,12,cloth,true);
  workshop(ctx,15.1,-7.4,roof);
  fieldTruck(ctx,12.4,9.5,cloth);
  sandbags(ctx,-8.2,17.1,7);sandbags(ctx,7.1,17,5);
  sandbags(ctx,-6.2,-10.0,7,true);sandbags(ctx,7.5,-16.6,5);
  for(const [x,z,layers] of [[20.9,5.5,2],[22.3,5.5,1],[21.4,7.0,1],[-21.2,-6.2,2],[-21.2,-4.9,1]]){
    for(let i=0;i<layers;i++)shippingChest(group,m,x,i*.91,z);
    collider(x,z,1.36,.9,layers*.91);footprint(x,z,1.36,.9,'cover');
  }
  // The gate is high enough for the player and a truck to pass underneath.
  for(const x of [-5.45,5.45]) {
    box(group,m.concrete,x,.33,18.3,.54,.66,.54);
    box(group,m.darkMetal,x,2.51,18.3,.19,5.02,.19);
    collider(x,18.3,.54,.54,5.04);
  }
  box(group,m.darkMetal,0,4.96,18.3,11.22,.24,.22);
  box(group,m.wood,-.24,4.48,18.28,5.28,.87,.17);
  sign(group,'BASH  /  CAMP 04',-.24,4.48,18.38,5.17,.78);
  for(const x of [-22.8,22.5]) {
    cylinder(group,m.wood,x,3.55,-16,.13,7.10,10,.09);
    box(group,m.wood,x,6.80,-16,1.32,.13,.14);
    collider(x,-16,.3,.3,7.1);
  }
  for(const offset of [-.44,.44]){
    const curve=new THREE.QuadraticBezierCurve3(vector(-22.8+offset,6.94,-16),vector(0,4.77,-14.8),vector(22.5+offset,6.94,-16));
    mesh(group,new THREE.TubeGeometry(curve,20,.021,5,false),m.rubber);
  }
}

function stationArch(parent,m,z) {
  const radius=1.34,spring=2.03,rise=.81;
  const wall=new THREE.Shape();
  wall.moveTo(-2.18,.10);wall.lineTo(-radius,.10);wall.lineTo(-radius,spring);
  wall.absellipse(0,spring,radius,rise,Math.PI,0,true,0);
  wall.lineTo(radius,.10);wall.lineTo(2.18,.10);wall.lineTo(2.18,3.69);
  wall.lineTo(-2.18,3.69);wall.closePath();
  const panel=mesh(parent,new THREE.ExtrudeGeometry(wall,{depth:.20,bevelEnabled:false,curveSegments:14}),m.plaster);
  panel.position.z=z-.12;
  for(const side of [-1,1])
    box(parent,m.trim,side*(radius+.05),spring/2+.05,z+.11,.103,spring-.10,.12);
  const curve=new THREE.CurvePath();
  const points=[];
  for(let i=0;i<=20;i++){
    const a=Math.PI*i/20;
    points.push(vector(Math.cos(a)*(radius+.05),spring+Math.sin(a)*(rise+.06),z+.11));
  }
  for(let i=1;i<points.length;i++)curve.add(new THREE.LineCurve3(points[i-1],points[i]));
  mesh(parent,new THREE.TubeGeometry(curve,32,.060,6,false),m.trim);
}

function stationClock(parent,m,x,y,z) {
  const clock=at(parent,'Platform timepiece',x,z,y);
  const rim=cylinder(clock,m.darkMetal,0,0,0,.39,.14,32);rim.rotation.x=Math.PI/2;
  const dial=cylinder(clock,m.trim,0,0,.079,.347,.025,32);dial.rotation.x=Math.PI/2;
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    const tick=box(clock,m.darkMetal,.286*Math.sin(a),.286*Math.cos(a),.095,.017,i%3?.048:.078,.010,false);
    tick.rotation.z=-a;
  }
  strut(clock,m.darkMetal,[0,0,.110],[-.135,.092,.110],.033,.012);
  strut(clock,m.darkMetal,[0,0,.114],[.12,.21,.114],.020,.012);
  box(clock,m.darkMetal,0,.53,0,.05,.30,.06);
}

function stationHouse(ctx,roof) {
  const {group,materials:m,collider,footprint}=ctx;
  const x=-17.7,z=-.9,half=5.9,end=11.25;
  const hall=at(group,'Bash passenger hall',x,z);
  const solid=(material,dx,bottom,dz,w,h,d)=>{
    box(hall,material,dx,bottom+h/2,dz,w,h,d);
    collider(x+dx,z+dz,w,d,h,bottom);
  };
  // The platform facade has actual glazed bays interleaved with open doorways.
  box(hall,m.concrete,0,.05,0,12.35,.10,23.1);
  solid(m.plaster,-half,0,0,.30,3.76,end*2);
  solid(m.plaster,0,0,-end,half*2,3.72,.28);
  for(const side of [-1,1]){
    solid(m.plaster,side*4.06,0,end,3.68,.92,.27);
    solid(m.plaster,side*4.06,2.85,end,3.68,.92,.27);
    solid(m.plaster,side*5.66,.92,end,.60,1.93,.27);
    solid(m.glass,side*3.83,.96,end,3.10,1.83,.079);
    for(const dx of [-.74,.74])
      box(hall,m.darkMetal,side*3.83+dx,1.88,end+.053,.055,1.84,.058);
    box(hall,m.blue,side*4.06,.62,end+.14,3.65,.23,.037);
    collider(x+side*1.76,z+end,.83,.24,3.7);
  }
  stationArch(hall,m,end);
  for(let i=0;i<=6;i++){
    const dz=-end+i*end/3;
    solid(m.plaster,half,0,dz,.40,3.71,.43);
    box(hall,m.trim,half+.035,.42,dz,.47,.84,.53);
    if(i===6)continue;
    const bay=dz+end/6,span=end/3-.43;
    solid(m.plaster,half,2.91,bay,.30,.81,span);
    if(i===1||i===4)continue;
    solid(m.plaster,half,0,bay,.28,.86,span);
    solid(m.glass,half,.86,bay,.075,2.05,span);
    box(hall,m.blue,half+.16,.58,bay,.035,.25,span);
    box(hall,m.trim,half+.04,.87,bay,.44,.10,span+.13);
    box(hall,m.darkMetal,half+.06,1.89,bay,.068,2.02,.060);
    box(hall,m.darkMetal,half+.06,2.44,bay,.070,.054,span);
  }
  box(hall,m.concrete,0,3.85,0,12.5,.32,23.25);
  for(const side of [-1,1]){
    box(hall,m.plaster,side*6.03,4.20,0,.25,.45,23);
    box(hall,m.trim,side*6.03,4.45,0,.34,.09,23.2);
    box(hall,m.plaster,0,4.20,side*11.43,12.2,.45,.25);
    box(hall,m.trim,0,4.45,side*11.43,12.35,.09,.34);
  }
  // Ticket counter, waiting seats and a shuttered back office are visible
  // both from the junction and through the covered walkway.
  solid(m.wood,-3.33,0,-3.52,2.25,1.03,4.4);
  box(hall,m.darkMetal,-3.32,1.075,-3.52,2.42,.11,4.56);
  for(let n=0;n<10;n++)box(hall,m.steel,-5.73,1.28+n*.13,-3.54,.09,.080,3.69);
  sign(hall,'BILLETS',-5.70,2.86,-3.54,2.15,.49,Math.PI/2);
  for(const dz of [2.57,5.48]){
    bench(hall,m,-3.36,dz,Math.PI/2);
    collider(x-3.36,z+dz,.48,1.88,.91);
  }
  // Continuous galvanized awning with open steel knee brackets.
  corrugatedRoof(hall,roof,8.49,-.05,6.52,26.72,3.68,3.18);
  for(const dz of [-12.35,-6.28,0,6.28,12.35]){
    solid(m.darkMetal,11.31,0,dz,.13,3.18,.13);
    box(hall,m.concrete,11.31,.13,dz,.36,.26,.38);
    strut(hall,m.steel,[5.78,3.54,dz],[11.80,3.08,dz],.12,.14);
    strut(hall,m.steel,[11.31,2.45,dz],[10.17,3.18,dz],.078);
    strut(hall,m.steel,[11.31,2.72,dz],[11.31,3.13,dz+.82],.07);
  }
  box(hall,m.steel,11.75,3.14,-.05,.12,.19,26.73);
  for(const dz of [-11.95,11.95]){
    box(hall,m.steel,11.58,1.54,dz,.07,2.99,.07);
    box(hall,m.trim,11.59,.19,dz,.18,.29,.16);
  }
  box(hall,m.plaster,0,4.62,end,6.66,1.18,.36);
  box(hall,m.trim,0,5.27,end,6.93,.15,.50);
  sign(hall,'GARE DE BASH',0,4.66,end+.19,6.07,.83,0,'#314e52');
  sign(hall,'SARA RAIL',half+.17,3.32,.05,3.68,.46,Math.PI/2);
  stationClock(hall,m,9.05,2.48,11.29);
  footprint(x,z,half*2,end*2);

  // A smaller signal room breaks the roofline towards the north throat.
  const tx=-24.15,tz=-9.03,room=at(group,'Dispatch room',tx,tz);
  box(room,m.concrete,0,2.46,0,6.36,4.92,6.24);
  box(room,m.blue,0,3.88,0,6.43,.42,6.31);
  collider(tx,tz,6.43,6.30,7.94);footprint(tx,tz,6.43,6.30);
  box(room,m.plaster,0,5.25,0,6.72,.65,6.66);
  box(room,m.glass,0,6.45,0,6.52,1.82,6.43);
  for(const side of [-1,1]){
    for(const pos of [-3.18,-1.60,0,1.60,3.18]){
      box(room,m.trim,pos,6.44,side*3.24,.10,1.83,.10);
      box(room,m.trim,side*3.29,6.44,pos,.10,1.83,.10);
    }
    box(room,m.ochre,0,6.85,side*3.26,6.55,.075,.066);
  }
  box(room,m.roof,0,7.61,0,7.67,.50,7.57);
  box(room,m.trim,0,7.93,0,7.79,.16,7.67);
  cylinder(room,m.darkMetal,-2.48,8.93,-1.71,.075,1.90,12,.045);
  for(const height of [8.72,9.36])box(room,m.steel,-2.48,height,-1.71,1.25,.035,.04);
}

let ballast;
function ballastMaterial() {
  if(ballast)return ballast;
  // A repeatable crushed-stone aggregate, generated once, including a bump
  // response that remains legible between the ties at first-person distance.
  const size=160,n=32,pixels=new Uint8Array(size*size*4);
  const hash=(x,y,s)=>{
    let h=Math.imul((x+n)%n+17,374761393)^Math.imul((y+n)%n+13,668265263)^s;
    h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;
  };
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const fx=x*n/size,fz=y*n/size,ix=Math.floor(fx),iz=Math.floor(fz);
    let nearest=4,second=4,value=.5,height=0;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const cx=ix+i,cz=iz+j,dx=fx-(cx+.14+.72*hash(cx,cz,97)),dz=fz-(cz+.14+.72*hash(cx,cz,983));
      const dist=dx*dx+dz*dz;
      if(dist<nearest){second=nearest;nearest=dist;value=hash(cx,cz,1097);height=.55-.32*dx-.35*dz;}
      else second=Math.min(second,dist);
    }
    const edge=Math.min(1,Math.max(0,(second-nearest)*4.5));
    const tone=68+value*65+edge*23+(height-.5)*58,i=(y*size+x)*4;
    pixels[i]=tone+9;pixels[i+1]=tone+5;pixels[i+2]=tone;pixels[i+3]=255;
  }
  const texture=new THREE.DataTexture(pixels,size,size);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.colorSpace=THREE.SRGBColorSpace;
  texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
  texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;
  ballast=new THREE.MeshStandardMaterial({map:texture,bumpMap:texture,bumpScale:.063,roughness:.95,side:THREE.DoubleSide});
  return ballast;
}

function railway(ctx,axis,sleeperMat) {
  const {group,materials:m}=ctx;
  const start=-24.95,end=21.8,length=end-start,center=(start+end)/2;
  const offsets=[-1.83,-1.35,1.35,1.83],top=[.015,.225,.225,.015];
  surface(group,ballastMaterial(),3,1,(u,v)=>{
    const i=Math.round(u*3);return [axis+offsets[i],top[i],start+v*length];
  },2.2,26);
  for(let z=start+.28;z<end-.08;z+=.72)
    box(group,sleeperMat,axis,.257,z,2.48,.13,.235,false);
  for(const side of [-1,1]){
    const x=axis+side*.74;
    box(group,m.rust,x,.341,center,.17,.044,length);
    box(group,m.rust,x,.408,center,.068,.13,length);
    box(group,m.steel,x,.488,center,.10,.055,length);
    strut(group,m.rust,[x,.50,end-2.0],[x,1.27,end-.43],.14,.14);
    strut(group,m.rust,[x,.5,end-.2],[x,1.27,end-.43],.13,.13);
  }
  box(group,m.wood,axis,1.23,end-.43,2.49,.30,.22);
  box(group,m.trim,axis,1.26,end-.58,.69,.18,.045);
  ctx.collider(axis,end-.78,2.01,1.98,1.38);
}

function wagonFrame(parent,m,length) {
  const half=length/2;
  box(parent,m.darkMetal,0,1.19,0,2.75,.24,length);
  for(const side of [-1,1]){
    box(parent,m.rust,side*1.38,1.28,0,.12,.26,length-.14);
    for(const end of [-1,1]){
      const pivot=end*(half-1.77);
      box(parent,m.darkMetal,side*.98,.84,pivot,.19,.34,2.21);
      for(const axle of [-.70,.70]){
        const wheel=cylinder(parent,m.darkMetal,side*.75,.83,pivot+axle,.35,.15,16);
        wheel.rotation.z=Math.PI/2;
        const hub=cylinder(parent,m.steel,side*1.077,.83,pivot+axle,.105,.07,12);
        hub.rotation.z=Math.PI/2;
      }
      box(parent,m.steel,side*.89,1.08,end*(half+.145),.29,.21,.32);
    }
  }
  for(const end of [-1,1])box(parent,m.darkMetal,0,1.01,end*(half+.23),.32,.17,.49);
}

function oreWagon(ctx,x,z,steelSheet) {
  const {group,materials:m,collider,footprint}=ctx;
  const car=at(group,'Bash mineral wagon',x,z),half=5.64;
  wagonFrame(car,m,half*2+.48);
  for(const side of [-1,1]){
    surface(car,steelSheet,1,1,(u,v)=>[side*(1.04+.49*u),1.38+2.25*u,(v*2-1)*half],1.3,4);
    box(car,m.rust,side*1.52,3.65,0,.13,.13,half*2+.10);
    for(let i=0;i<=7;i++){
      const dz=THREE.MathUtils.lerp(-half+.06,half-.06,i/7);
      strut(car,m.rust,[side*1.07,1.39,dz],[side*1.54,3.63,dz],.11,.11);
    }
    for(const end of [-1,1]){
      box(car,m.steel,side*1.32,1.10,end*(half+.13),.42,.066,.48);
      rod(car,m.steel,[side*1.45,1.12,end*half],[side*1.45,2.33,end*half],.035);
    }
  }
  for(const end of [-1,1]){
    surface(car,steelSheet,1,1,(u,v)=>[(u*2-1)*(1.04+.49*v),1.38+2.25*v,end*half]);
    box(car,m.rust,0,3.65,end*half,3.1,.13,.13);
  }
  surface(car,ballastMaterial(),12,30,(u,v)=>{
    const width=Math.sin(Math.PI*u),length=Math.sin(Math.PI*v);
    const rough=.072*Math.sin(48*u+23*v)*Math.cos(31*v-6*u);
    return [(u*2-1)*1.39,3.18+width*length*(.40+.15*Math.cos(v*8))+rough,(v*2-1)*(half-.06)];
  },2.1,6);
  sign(car,'SR   3062',-1.58,3.12,2.16,1.31,.36,-Math.PI/2,'#713f2f');
  collider(x,z,3.15,half*2+.9,3.7);footprint(x,z,3.15,half*2+.9,'vehicle');
}

function freightContainer(parent,m,material) {
  const w=2.44,d=6.40,h=2.40,base=1.33;
  box(parent,m.darkMetal,0,base+h-.035,0,w,.08,d);
  for(const side of [-1,1]){
    surface(parent,material,26*3,1,(u,v)=>[side*(w/2+.036*Math.cos(u*26*Math.PI*2)),
      base+.075+v*(h-.13),(u-.5)*d],3,1.3);
    box(parent,m.blue,side*(w/2+.02),base+.1,0,.10,.15,d+.12);
    box(parent,m.blue,side*(w/2+.02),base+h,0,.10,.13,d+.12);
    for(const end of [-1,1])box(parent,m.darkMetal,side*w/2,base+h/2,end*d/2,.12,h,.14);
  }
  for(const end of [-1,1]){
    box(parent,m.blue,0,base+h/2,end*d/2,w-.06,h-.08,.105);
    for(const x of [-.84,-.26,.26,.84]){
      rod(parent,m.steel,[x,base+.15,end*(d/2+.077)],[x,base+h-.16,end*(d/2+.077)],.030);
      box(parent,m.darkMetal,x,base+.71,end*(d/2+.10),.23,.045,.07);
    }
  }
}

function freightPlatform(ctx,sheet) {
  const {group,materials:m,collider,footprint}=ctx;
  const x=8.59,z=-1.43,w=5.05,d=32.4,h=.46;
  box(group,m.concrete,x,h/2,z,w,h,d);
  collider(x,z,w,d,h);footprint(x,z,w,d,'cover');
  const toe=z+d/2+4.6;
  surface(group,m.concrete,1,8,(u,v)=>[x+(u-.5)*w,h*(1-v)+.008,z+d/2+v*4.6]);
  // Thin steps under the slope are also traversable with ground-level movement.
  for(let j=0;j<23;j++){
    const dz=toe-(j+.5)*.2;
    collider(x,dz,w,.20,(j+.5)*h/23);
  }
  box(group,m.ochre,x+w/2-.20,h+.013,z,.18,.018,d-.22,false);
  for(let i=0;i<7;i++)box(group,m.darkMetal,x,h+.009,z-d/2+1+i*4.55,w-.16,.014,.022,false);
  // Rainwater drains into the low central valley of the butterfly canopy.
  const cz=-2.8,roofWidth=6.48,roofDepth=28.9;
  corrugatedRoof(group,sheet,x-roofWidth/4,cz,roofWidth/2,roofDepth,4.35,3.82);
  corrugatedRoof(group,sheet,x+roofWidth/4,cz,roofWidth/2,roofDepth,3.82,4.35);
  for(const t of [-.46,-.23,0,.23,.46]){
    const dz=cz+t*roofDepth;
    box(group,m.steel,x,2.13,dz,.17,3.41,.20);
    box(group,m.concrete,x,.61,dz,.41,.27,.44);
    collider(x,dz,.24,.24,3.84,h);
    for(const side of [-1,1]){
      strut(group,m.darkMetal,[x,3.71,dz],[x+side*3.24,4.23,dz],.135,.11);
      strut(group,m.steel,[x,2.93,dz],[x+side*2.30,4.01,dz],.078);
    }
  }
  for(const side of [-1,1])box(group,m.darkMetal,x+side*3.24,4.30,cz,.09,.18,roofDepth+.04);
  for(const dz of [-5.0,3.5]){
    const support=at(group,'Platform seating',x,dz,h);bench(support,m,.68,0,Math.PI/2);
    collider(x+.68,dz,.49,1.9,.92,h);
  }
  box(group,m.darkMetal,x,3.34,11.65,2.82,.64,.12);
  sign(group,'QUAI  2',x,3.35,11.72,2.67,.52);
}

export function buildRailStation(ctx) {
  const {group,materials:m,collider,footprint}=ctx;
  const roof=sheetMaterial(m.roof);
  stationHouse(ctx,roof);freightPlatform(ctx,roof);
  railway(ctx,15.3,m.wood);railway(ctx,26.2,m.concrete);
  oreWagon(ctx,15.3,-4.3,sheetMaterial(m.rust));
  const flat=at(group,'Container siding',26.2,5.7);
  wagonFrame(flat,m,9.72);freightContainer(flat,m,sheetMaterial(m.blue));
  collider(26.2,5.7,2.91,10.20,3.83);footprint(26.2,5.7,2.91,10.20,'vehicle');
  for(const [dx,dz] of [[19.4,-18.0],[30.8,14.0]]){
    box(group,m.concrete,dx,.16,dz,.80,.32,.70);
    cylinder(group,m.steel,dx,1.83,dz,.088,3.4,12);
    box(group,m.darkMetal,dx,3.57,dz,.47,.91,.29);
    for(let i=0;i<2;i++){
      const hood=cylinder(group,m.darkMetal,dx,3.38+i*.35,dz+.17,.162,.18,16);
      hood.rotation.x=Math.PI/2;
      const lens=cylinder(group,i?m.rust:m.glass,dx,3.38+i*.35,dz+.27,.109,.025,16);
      lens.rotation.x=Math.PI/2;
    }
    collider(dx,dz,.44,.44,4.02);
  }
}
