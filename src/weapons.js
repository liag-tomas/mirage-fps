import { THREE, mat, box, cylinder, mergeMeshes, textTexture } from './rendering.js';

function profile(parent, material, width, points, bevel = .0025, offset = 0) {
  const outline = new THREE.Shape(points.map(([z,y]) => new THREE.Vector2(z,y)));
  const depth = Math.max(.001, width - bevel * 2);
  const geometry = new THREE.ExtrudeGeometry(outline, { depth, steps:1, bevelEnabled:bevel>0, bevelSize:bevel, bevelThickness:bevel, bevelSegments:2 });
  geometry.translate(0,0,-depth/2).rotateY(-Math.PI/2).translate(offset,0,0);
  const mesh = new THREE.Mesh(geometry,material);
  parent.add(mesh);
  return mesh;
}

function bevelBox(parent, material, x, y, z, width, height, length, bevel = .003) {
  const halfY = height/2-bevel, halfZ = length/2-bevel;
  return profile(parent,material,width,[[z-halfZ,y-halfY],[z+halfZ,y-halfY],[z+halfZ,y+halfY],[z-halfZ,y+halfY]],bevel,x);
}

function axial(parent, material, y, z, radius, length, sides = 16, tip = radius) {
  const mesh = cylinder(parent,material,0,y,z,radius,length,sides,tip);
  mesh.rotation.x = -Math.PI/2;
  return mesh;
}

function ring(parent, material, y, z, radius, length, wall = .005, sides = 24) {
  const inner = radius-wall, end = length/2;
  const outline = [[inner,-end],[radius-.001,-end],[radius,-end+.001],[radius,end-.001],[radius-.001,end],[inner,end],[inner,-end]];
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(outline.map(([x,y])=>new THREE.Vector2(x,y)),sides),material);
  mesh.rotation.x = Math.PI/2;
  mesh.position.set(0,y,z);
  parent.add(mesh);
}

function rail(parent, material, start, end, y = .061, width = .036) {
  bevelBox(parent,material,0,y,(start+end)/2,width*.82,.01,Math.abs(end-start),.0015);
  for(let z=start+.009; z<end-.004; z+=.016) box(parent,material,0,y+.007,z,width,.007,.008);
}

function fastener(parent, material, x, y, z, radius = .006) {
  cylinder(parent,material,x,y,z,radius,.002,12).rotation.z = Math.PI/2;
}

function pistolGrip(parent, materials, z) {
  const {polymer,grip,steel} = materials;
  profile(parent,polymer,.039,[[z-.026,-.062],[z+.017,-.067],[z+.047,-.184],[z+.006,-.193],[z-.033,-.104]],.004);
  for(const side of [-1,1]) {
    profile(parent,grip,.003,[[z-.018,-.089],[z+.014,-.085],[z+.04,-.173],[z+.01,-.18]],.001,side*.019);
    for(let rib=0;rib<6;rib++) box(parent,polymer,side*.021,-.105-rib*.011,z+.005+rib*.003,.002,.002,.025);
    fastener(parent,steel,side*.022,-.163,z+.019,.003);
    profile(parent,polymer,.007,[[z-.033,-.07],[z-.086,-.07],[z-.1,-.086],[z-.091,-.118],[z-.047,-.123],[z-.04,-.113],[z-.084,-.107],[z-.089,-.087],[z-.031,-.084]],.001,side*.018);
  }
  const trigger = box(parent,steel,0,-.089,z-.06,.009,.025,.007);
  trigger.rotation.x=.4;
}

function magazine(parent, materials, z, top, length, width, curve) {
  const {polymer,steel} = materials;
  const upper = .043, half = .036, bottom = top-length;
  profile(parent,polymer,width,[[z-upper,top],[z+upper,top],[z+half,bottom+length*.54],[z+half+curve*.42,bottom+length*.26],[z+half+curve,bottom],[z-half+curve,bottom-.007],[z-half+curve*.4,bottom+length*.3],[z-upper,bottom+length*.58]],.003);
  profile(parent,steel,width+.006,[[z-half+curve-.002,bottom-.008],[z+half+curve+.003,bottom],[z+half+curve+.001,bottom-.012],[z-half+curve-.002,bottom-.019]],.0015);
  for(const side of [-1,1]) for(let rib=-1;rib<=1;rib++) {
    const ridge = z+rib*.02;
    profile(parent,steel,.002,[[ridge-.003,top-.019],[ridge+.003,top-.019],[ridge+.004+curve*.32,bottom+length*.33],[ridge+.004+curve,bottom+.009],[ridge-.002+curve,bottom+.007],[ridge-.004+curve*.29,bottom+length*.32]],.0008,side*(width*.5+.001));
  }
}

function stock(parent, materials, rear, style, variant) {
  const {polymer,body,steel,grip} = materials;
  const end = rear-.006, base = rear-.174;
  if(style==='m4a1') axial(parent,steel,.022,base-.008,.021,.137,16);
  else bevelBox(parent,steel,0,.01,base-.012,.047,.046,.094,.004);
  if(style==='m4a1' && variant!==2 && variant!==3) {
    profile(parent,polymer,.055,[[base,.027],[end,.03],[end,-.01],[base+.018,-.017],[base,-.001]],.004);
    profile(parent,body,.044,[[base+.014,-.019],[base+.04,-.024],[end-.012,-.089],[end-.015,-.104],[base+.012,-.046]],.003);
    bevelBox(parent,polymer,0,-.054,end-.008,.064,.127,.022);
  } else if(style==='vector' && variant < 2) {
    profile(parent,polymer,.046,[[base-.023,.02],[end,.032],[end,.006],[end-.061,-.002],[base-.026,-.022]],.004);
    profile(parent,body,.042,[[end-.014,.009],[end-.006,-.002],[end-.055,-.099],[end-.075,-.099]],.002);
    bevelBox(parent,polymer,0,-.039,end-.003,.05,.114,.02);
  } else if(style==='mk14' && variant < 2) {
    for(const side of [-1,1]) bevelBox(parent,steel,side*.025,-.01,base+.07,.017,.017,.18,.003);
    bevelBox(parent,polymer,0,.028,base+.106,.067,.021,.11);
    bevelBox(parent,body,0,-.039,end-.013,.059,.119,.036);
  } else {
    profile(parent,body,variant===3?.075:.067,[[base,.022],[base+.048,.04],[end,.034],[end,-.094],[end-.033,-.099],[base+.04,-.054],[base,-.032]],.004);
    bevelBox(parent,polymer,0,.041,base+.11,variant===3?.078:.06,.022,.119,.004);
    for(const side of [-1,1]) bevelBox(parent,polymer,side*.035,-.022,end-.065,.006,.042,.053,.002);
  }
  bevelBox(parent,grip,0,-.042,rear,.071,.123,.016,.004);
  for(let line=0;line<8;line++) box(parent,polymer,0,-.096+line*.014,rear+.008,.06,.002,.002);
}

function ironSights(parent, materials, rear, front, railY, height) {
  const {polymer,steel,edge} = materials;
  const baseY = railY+.02;
  bevelBox(parent,polymer,0,baseY,rear,.042,.023,.036);
  ring(parent,steel,height,rear,.014,.013,.005);
  for(const side of [-1,1]) {
    profile(parent,polymer,.007,[[rear-.018,baseY],[rear-.013,height+.015],[rear+.016,height+.015],[rear+.02,baseY]],.0015,side*.018);
    profile(parent,steel,.007,[[front-.021,railY-.027],[front-.016,height+.005],[front+.004,height+.005],[front+.035,railY-.027]],.002,side*.015);
  }
  box(parent,polymer,0,(height+baseY)/2,front,.006,height-baseY,.008);
  box(parent,edge,0,height-.002,front+.005,.006,.004,.002);
}

function optic(parent, materials, rear, railY, mode, long) {
  const {polymer,steel,edge} = materials;
  const center = rear-.075, y = railY+.057;
  bevelBox(parent,polymer,0,railY+.016,center,.056,.022,mode===2?.113:.080);
  const glass = new THREE.MeshBasicMaterial({ color:mode===3?'#a7d7b9':'#679b99', transparent:true,opacity:.14,depthWrite:false,side:THREE.DoubleSide });
  if(mode===2 || (long && !mode)) {
    ring(parent,polymer,y,center,.026,.145,.006);
    ring(parent,steel,y,center-.083,.034,.042,.006);
    ring(parent,steel,y,center+.065,.028,.038,.005);
    axial(parent,steel,y+.027,center,.013,.025,12);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(.022,24),glass);
    lens.position.set(0,y,center+.084);
    parent.add(lens);
  } else if(mode===3) {
    const height=.045, depth=.057;
    bevelBox(parent,steel,0,y+height*.54,center,.063,.010,depth,.003);
    bevelBox(parent,polymer,0,y-height*.54,center,.063,.014,depth,.003);
    for(const side of [-1,1]) bevelBox(parent,steel,side*.028,y,center,.008,height,depth,.002);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(.047,.041),glass);
    lens.position.set(0,y,center+.01);
    parent.add(lens);
  } else {
    ring(parent,polymer,y,center,.025,.060,.006);
    ring(parent,steel,y,center+.027,.026,.009,.004);
    fastener(parent,edge,.026,y+.004,center,.007);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(.019,24),glass);
    lens.position.set(0,y,center+.028);
    parent.add(lens);
  }
  const reticle = new THREE.Mesh(new THREE.CircleGeometry(.0018,10),new THREE.MeshBasicMaterial({color:mode===3?'#ffd278':'#ff8460',side:THREE.DoubleSide,toneMapped:false}));
  reticle.position.set(0,y,center+(mode===2||long&&!mode?.085:mode===3?.011:.029));
  parent.add(reticle);
  return y;
}

function muzzle(parent, materials, front, mode) {
  const {polymer,steel,body} = materials;
  const y = .018, length = mode===3?.184:mode===2?.149:mode===1?.044:.035;
  const radius = mode>=2?.026:mode===1?.018:.014;
  ring(parent,mode>=2?polymer:steel,y,front-length/2,radius,length,.006,mode===1?8:24);
  for(const edge of mode>=2?[.007,length-.008]:[.006,.014]) ring(parent,body,y,front-edge,radius+.002,.004,.004);
  if(mode<2) for(const side of [-1,1]) for(let slot=0;slot<3;slot++) {
    box(parent,polymer,side*(radius-.0004),y+.002,front-.014-slot*.008,.003,.006,.004);
  }
  return [0,y,front-length-.003];
}

function foregrip(parent, materials, z, y, variant) {
  const {polymer,steel,grip} = materials;
  bevelBox(parent,steel,0,y+.011,z,.043,.022,.069);
  if(variant===2) profile(parent,polymer,.034,[[z-.024,y],[z+.044,y],[z+.032,y-.067],[z+.004,y-.067]],.004);
  else profile(parent,polymer,variant===3?.045:.036,[[z-.024,y],[z+.018,y],[z+.028,y-.084],[z-.021,y-.084]],.004);
  for(let strip=0;strip<5;strip++) box(parent,grip,0,y-.022-strip*.01,z+.027,.026,.004,.006);
}

function m4Model(parent, materials) {
  const {body,polymer,steel,edge} = materials;
  profile(parent,body,.060,[[-.126,.044],[.131,.044],[.152,.027],[.149,-.018],[-.110,-.023],[-.133,-.006]],.004);
  profile(parent,steel,.059,[[-.135,-.023],[.151,-.023],[.139,-.064],[.072,-.073],[.023,-.058],[-.035,-.057],[-.044,-.097],[-.128,-.098]],.003);
  profile(parent,body,.069,[[-.131,-.049],[-.041,-.047],[-.043,-.091],[-.134,-.095]],.0025);
  axial(parent,steel,.017,-.154,.035,.034,16);
  axial(parent,polymer,.012,-.270,.038,.219,12);
  for(const side of [-1,1]) {
    bevelBox(parent,body,side*.035,.006,-.272,.018,.037,.216,.0025);
    for(let cut=0;cut<8;cut++) {
      bevelBox(parent,polymer,side*.045,.004,-.359+cut*.024,.003,.013,.014,.0012);
      box(parent,steel,side*.046,.023,-.355+cut*.024,.005,.007,.012);
    }
    fastener(parent,edge,side*.033,-.035,.103,.005);
    fastener(parent,edge,side*.037,-.043,-.095,.005);
  }
  bevelBox(parent,polymer,.032,.022,-.036,.005,.029,.136,.002);
  bevelBox(parent,steel,.036,.019,-.043,.006,.020,.113,.002);
  box(parent,edge,.04,.025,-.025,.004,.008,.025);
  bevelBox(parent,body,.041,.003,.075,.020,.025,.061,.003);
  bevelBox(parent,polymer,0,.035,-.273,.075,.018,.215,.002);
  rail(parent,steel,-.378,.134);
  axial(parent,steel,.018,-.425,.014,.144,14,.011);
  axial(parent,body,.018,-.533,.011,.074,14);
  axial(parent,steel,.018,-.376,.022,.036,16);
  magazine(parent,materials,-.084,-.079,.142,.053,.033);
  return { rear:.119, front:-.378, nose:-.569, stockAt:.329, gripAt:.097, supportAt:-.265, supportY:-.017, railY:.061 };
}

function scarModel(parent, materials) {
  const {body,polymer,steel,edge} = materials;
  profile(parent,body,.073,[[-.375,.055],[.14,.055],[.156,.031],[.147,-.026],[-.339,-.026],[-.383,-.008]],.005);
  profile(parent,polymer,.076,[[-.141,-.021],[.141,-.021],[.118,-.069],[.06,-.072],[.007,-.055],[-.022,-.105],[-.137,-.104]],.004);
  bevelBox(parent,polymer,0,-.024,.167,.081,.116,.047,.006);
  for(const side of [-1,1]) {
    bevelBox(parent,polymer,side*.035,.028,-.021,.006,.016,.264,.002);
    bevelBox(parent,steel,side*.039,.027,.003,.008,.009,.073,.0015);
    for(let cut=0;cut<7;cut++) bevelBox(parent,polymer,side*.037,.002,-.348+cut*.029,.004,.018,.019,.002);
    fastener(parent,edge,side*.041,-.038,.086);
  }
  rail(parent,steel,-.384,.153,.067,.045);
  axial(parent,steel,.018,-.467,.015,.223,16);
  magazine(parent,materials,-.074,-.087,.132,.065,.012);
  return { rear:.129, front:-.349, nose:-.575, stockAt:.37, gripAt:.088, supportAt:-.257, supportY:-.021, railY:.067 };
}

function vectorModel(parent, materials) {
  const {body,polymer,steel,edge} = materials;
  profile(parent,body,.076,[[-.29,.056],[.162,.056],[.174,.023],[.138,-.061],[-.114,-.046],[-.233,-.078],[-.291,-.023]],.006);
  profile(parent,polymer,.087,[[-.255,.003],[-.118,-.018],[-.004,-.065],[-.008,-.18],[-.099,-.157],[-.145,-.207],[-.221,-.188]],.005);
  for(const side of [-1,1]) {
    bevelBox(parent,steel,side*.044,-.013,-.088,.005,.020,.131,.002);
    bevelBox(parent,body,side*.047,-.098,-.158,.008,.05,.113,.003);
    for(let cut=0;cut<4;cut++) bevelBox(parent,polymer,side*.05,-.078-cut*.013,-.15,.003,.005,.09,.001);
    fastener(parent,edge,side*.041,.024,.10);
  }
  rail(parent,steel,-.285,.14,.067);
  axial(parent,steel,.018,-.299,.019,.088,16);
  profile(parent,polymer,.052,[[-.231,-.128],[-.171,-.124],[-.157,-.245],[-.219,-.255]],.003);
  bevelBox(parent,steel,0,-.247,-.19,.057,.015,.072,.002);
  return { rear:.121, front:-.257, nose:-.337, stockAt:.337, gripAt:.084, supportAt:-.226, supportY:-.065, railY:.067 };
}

function marksmanModel(parent, materials) {
  const {body,polymer,steel,edge} = materials;
  profile(parent,steel,.066,[[-.448,.035],[.129,.046],[.156,.022],[.145,-.043],[.085,-.059],[-.035,-.068],[-.436,-.045],[-.458,-.018]],.004);
  bevelBox(parent,body,0,.044,-.108,.068,.037,.641,.005);
  bevelBox(parent,polymer,0,-.038,-.303,.080,.037,.312,.005);
  for(const side of [-1,1]) {
    bevelBox(parent,body,side*.036,.004,-.269,.012,.037,.337,.002);
    for(let cut=0;cut<9;cut++) bevelBox(parent,polymer,side*.043,.003,-.414+cut*.034,.003,.016,.024,.001);
    fastener(parent,edge,side*.036,-.022,.107);
  }
  rail(parent,steel,-.43,.102,.070,.043);
  axial(parent,steel,.018,-.555,.014,.221,16,.012);
  axial(parent,body,.018,-.595,.019,.042,16);
  magazine(parent,materials,-.066,-.061,.102,.055,.012);
  return { rear:.096, front:-.438, nose:-.662, stockAt:.372, gripAt:.085, supportAt:-.258, supportY:-.037, railY:.070 };
}

function sidearmModel(parent, materials) {
  const {body,polymer,steel,edge} = materials;
  profile(parent,body,.044,[[-.137,.052],[.105,.052],[.114,.037],[.088,.005],[-.13,.006]],.004);
  profile(parent,steel,.041,[[-.138,.013],[.098,.014],[.106,-.029],[.069,-.068],[.041,-.159],[-.010,-.155],[.009,-.058],[-.044,-.056],[-.068,-.009],[-.134,-.005]],.003);
  for(const side of [-1,1]) {
    profile(parent,polymer,.006,[[.024,-.048],[.075,-.047],[.047,-.135],[.009,-.137]],.0015,side*.022);
    for(let cut=0;cut<7;cut++) {
      const serration = box(parent,polymer,side*.023,.032,.036+cut*.008,.003,.035,.003);
      serration.rotation.x=.22;
    }
    fastener(parent,edge,side*.027,-.083,.048,.004);
    fastener(parent,edge,side*.027,-.121,.035,.004);
    profile(parent,steel,.006,[[.009,-.026],[-.053,-.019],[-.058,-.05],[-.045,-.068],[.018,-.074],[.015,-.063],[-.043,-.057],[-.046,-.036],[.011,-.037]],.0015,side*.014);
  }
  box(parent,polymer,0,.06,.098,.035,.018,.018);
  box(parent,edge,0,.063,-.109,.008,.014,.012);
  ring(parent,steel,.029,-.137,.011,.009,.004);
  return { sight:.071, muzzle:[0,.029,-.143], right:[.027,-.087,.041], left:[-.024,-.093,.012], stock:[0,-.022,.104] };
}

const rifleModels = { m4a1:m4Model,scar:scarModel,vector:vectorModel,mk14:marksmanModel };

export function makeWeapon(id = 'm4a1', attachments = {}) {
  const gun = new THREE.Group();
  gun.name = id;
  const materials = {
    body:mat(id==='scar'?'#8e7951':id==='mk14'?'#686d62':'#484e4a',.48,.63),
    steel:mat('#4f5752',.38,.78),
    edge:mat('#848779',.34,.6),
    polymer:mat('#242b26',.81,.13),
    grip:mat('#151a16',.94),
  };
  let sockets;
  if(id==='m1911') sockets=sidearmModel(gun,materials);
  else {
    const parts = (rifleModels[id] || m4Model)(gun,materials);
    const {rear,front,nose,stockAt,gripAt,supportAt,supportY,railY} = parts;
    const sight = attachments.optic || id==='mk14' ? optic(gun,materials,rear,railY,attachments.optic,id==='mk14') : railY+.058;
    if(!attachments.optic && id!=='mk14') ironSights(gun,materials,rear,front,railY,sight);
    pistolGrip(gun,materials,gripAt);
    stock(gun,materials,stockAt,id,attachments.stock||0);
    const gripMode = attachments.grip||0;
    if(gripMode) foregrip(gun,materials,supportAt,supportY-.012,gripMode);
    sockets = {
      sight, muzzle:muzzle(gun,materials,nose,attachments.muzzle||0), stock:[0,-.032,stockAt+.007],
      right:[.031,-.122,gripAt+.009],left:[-.045,gripMode?supportY-.051:supportY,supportAt],
    };
  }
  const nameplate = new THREE.Mesh(new THREE.PlaneGeometry(id==='m1911'?.048:.064,.011),new THREE.MeshBasicMaterial({map:textTexture(id==='mk14'?'MK14 / EBR':id.toUpperCase(),'#969c8d','#424844',256,48)}));
  nameplate.position.set(id==='m1911'?.023:id==='scar'?.038:.033,id==='m1911'?.036:-.034,id==='m1911'?-.047:.022);
  nameplate.rotation.y=Math.PI/2;
  gun.add(nameplate);
  mergeMeshes(gun);
  const center = new THREE.Box3().setFromObject(gun).getCenter(new THREE.Vector3());
  const tip = new THREE.Vector3(...sockets.muzzle);
  const flash = new THREE.Mesh(new THREE.ConeGeometry(.043,.13,5),new THREE.MeshBasicMaterial({color:'#fff1a0',transparent:true,opacity:.88,depthWrite:false}));
  flash.rotation.x=-Math.PI/2;
  flash.position.copy(tip).z-=.032;
  flash.visible=false;
  const light=new THREE.PointLight('#ffc56b',0,5);
  light.position.copy(tip);
  gun.add(flash,light);
  Object.assign(gun.userData,{
    center,muzzle:tip,flash,flashLight:light,sightHeight:sockets.sight,stock:new THREE.Vector3(...sockets.stock),
    rightGrip:new THREE.Vector3(...sockets.right),leftGrip:new THREE.Vector3(...sockets.left),
    sidearm:id==='m1911', foregrip:attachments.grip||0,
  });
  return gun;
}
