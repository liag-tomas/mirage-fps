import { THREE, mat, box, cylinder, mergeMeshes, textTexture } from './rendering.js';
import { m4Hands } from './glove-poses.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

function profile(parent, material, width, points, bevel = .0025, offset = 0, openings = []) {
  const outline = new THREE.Shape(points.map(([z,y]) => new THREE.Vector2(z,y)));
  for (const loop of openings) {
    outline.holes.push(new THREE.Path(loop.map(([z,y]) => new THREE.Vector2(z,y))));
  }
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
  bevelBox(parent,steel,0,.01,base-.012,.047,.046,.094,.004);
  if(style==='vector' && variant < 2) {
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
  const scope = mode === 2 || (long && !mode);
  bevelBox(parent,polymer,0,railY+.016,center,.056,.022,mode===2?.113:.080);
  const glass = new THREE.MeshBasicMaterial({ color:mode===3?'#a7d7b9':'#679b99', transparent:true,opacity:.14,depthWrite:false,side:THREE.DoubleSide });
  if(scope) {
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
  const reticleMaterial = new THREE.MeshBasicMaterial({
    color: scope ? '#242820' : mode === 3 ? '#ffd278' : '#ff6957',
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  reticleMaterial.name = scope ? 'Scope crosshair' : mode === 3 ? 'Holographic ring' : 'Red-dot reticle';
  const reticle = scope ? [new THREE.PlaneGeometry(.026,.0011), new THREE.PlaneGeometry(.0011,.026)]
    : [mode === 3 ? new THREE.RingGeometry(.0065,.0074,24) : new THREE.CircleGeometry(.0018,10)];
  for (const geometry of reticle) {
    const mesh = new THREE.Mesh(geometry, reticleMaterial);
    mesh.position.set(0, y, center + (scope ? .085 : mode === 3 ? .011 : .029));
    parent.add(mesh);
  }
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

// A lathed outline keeps the ribs round in first person and scalloped in profile.
function turnedShell(parent, material, stations, y, flatten = 1) {
  const points = stations.map(([z, radius]) => new THREE.Vector2(radius, z));
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(points, 32), material);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = y;
  mesh.scale.set(flatten, 1, 1);
  parent.add(mesh);
  return mesh;
}

// Rounded perimeter rings carry the pressed channels continuously around the
// magazine sides. The shallow lower bend is entirely in the silhouette.
function magazineSkin(parent, material, rows) {
  const vertices=[],uvs=[],indices=[];
  const columns=40, cornerSteps=4;
  let ringSize=0;
  for(const [rowIndex,[y,center,half,width,press]] of rows.entries()){
    const start=vertices.length/3, corner=.0034;
    const put=(x,z)=>{
      vertices.push(x,y+z*.017,center+z);
      uvs.push((vertices.length/3-start-1)/(2*columns+4*cornerSteps+4),rowIndex/(rows.length-1));
    };
    for(const side of [1,-1]){
      for(let j=0;j<=columns;j++){
        const t=j/columns, z=side*(t*2-1)*(half-corner);
        let relief=.00065*Math.sin(t*Math.PI);
        for(const u of [.20,.50,.80]){
          const d=(t-u)/(.065+.025*press);
          if(Math.abs(d)<1)relief-=.0024*press*(.5+.5*Math.cos(d*Math.PI));
        }
        put(side*(width+relief),z);
      }
      for(let j=1;j<=cornerSteps;j++){
        const angle=j*Math.PI/(2*cornerSteps);
        put(side*(width-corner+corner*Math.cos(angle)),side*(half-corner+corner*Math.sin(angle)));
      }
      for(let j=0;j<cornerSteps;j++){
        const angle=j*Math.PI/(2*cornerSteps);
        put(-side*(width-corner+corner*Math.sin(angle)),side*(half-corner+corner*Math.cos(angle)));
      }
    }
    ringSize=vertices.length/3-start;
    if(rowIndex>0)for(let j=0;j<ringSize;j++){
      const a=start-ringSize+j,b=start-ringSize+(j+1)%ringSize;
      indices.push(a,b,a+ringSize,b,b+ringSize,a+ringSize);
    }
  }
  const bottom=(rows.length-1)*ringSize;
  for(let j=1;j<ringSize-1;j++)indices.push(0,j+1,j,bottom,bottom+j,bottom+j+1);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  parent.add(new THREE.Mesh(geometry,material));
}

function m4Magazine(parent, {body,steel}) {
  // height, centerline, half depth, half width, stamping depth
  const rows=[
    [-.057,-.087,.0408,.0195,0],[-.080,-.087,.0408,.0195,0],
    [-.085,-.087,.0408,.0198,0],[-.090,-.087,.0408,.0200,.34],
    [-.096,-.087,.0408,.0200,.92],[-.104,-.087,.0408,.0200,1],
    [-.121,-.087,.0407,.0200,1],[-.137,-.0873,.0406,.0200,1],
    [-.150,-.0880,.0404,.0200,1],[-.164,-.0900,.0403,.0200,1],
    [-.180,-.0934,.0402,.0200,1],[-.195,-.0976,.0400,.0200,1],
    [-.206,-.1010,.0398,.0200,1],[-.210,-.1023,.0397,.0200,.67],
    [-.213,-.1033,.0397,.0200,.18],[-.215,-.1040,.0396,.0197,0],
  ];
  const stamped=body.clone();stamped.color.set('#525858');stamped.roughness=.60;stamped.metalness=.53;
  magazineSkin(parent,stamped,rows);
  const [y,z,d]=rows.at(-1);
  magazineSkin(parent,steel,[[y+.002,z,d+.0008,.0202,0],[y+.0008,z,d+.0026,.0218,0],
    [y-.0031,z-.0005,d+.0026,.0218,0],[y-.0046,z-.0005,d+.001,.0202,0]]);
}

function m4Sights(parent, {body, steel}, carryHandle) {
  const height=.115, front=-.365;
  // An open A-frame and a separate post keep the front sight readable through the rear aperture.
  profile(parent, steel, .017,
    [[front-.024,.020],[front-.017,.091],[front-.008,.105],[front+.004,.104],
     [front+.039,.043],[front+.046,.027],[front+.036,.019]], .0018, 0,
    [[[front-.010,.041],[front-.007,.085],[front+.020,.042]]]);
  axial(parent, steel, .016, front+.004, .026, .055, 20);
  box(parent, steel, 0,.105, front-.008,.0038,.019,.005);
  for (const side of [-1,1]) {
    profile(parent, body, .004, [[front-.018,.096],[front-.020,.116],[front-.017,.123],
      [front+.001,.119],[front+.004,.097]], .001, side*.013);
  }
  if (!carryHandle) return height;

  const handle=[[-.109,.048],[-.101,.063],[-.091,.081],[-.083,.099],
    [-.071,.103],[.069,.105],[.083,.098],[.115,.097],[.127,.085],[.126,.050]];
  const opening=[[-.081,.064],[-.074,.084],[-.066,.091],[.061,.094],
    [.074,.087],[.076,.067],[.061,.063],[-.068,.061]];
  profile(parent, body, .040, handle, .0028, 0, [opening]);
  return height;
}

function m4RearAperture(parent, {steel, polymer, edge}) {
  const z=.105, y=.115;
  ring(parent, steel, y, z, .0125, .008, .003);
  bevelBox(parent, polymer, 0,.098,z,.025,.010,.021,.001);
  for (const side of [-1,1]) {
    profile(parent, steel,.005,[[.078,.092],[.086,.119],[.097,.127],[.111,.127],
      [.122,.119],[.126,.092]],.0015,side*.019);
    fastener(parent, steel, side*.024,.095,.099,.008);
    fastener(parent, polymer, side*.0255,.095,.099,.0058);
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4;
      const ridge=box(parent,steel,side*.026,.095+Math.cos(a)*.0068,.099+Math.sin(a)*.0068,.003,.0023,.002);
      ridge.rotation.x=a;
    }
    for (const at of [-.073,.065]) fastener(parent, polymer,side*.023,.057,at,.007);
  }
}

function m4Stock(parent, {body, steel, polymer, grip}, end, variant) {
  axial(parent, steel, .016, .184, .0185, .130, 24);
  turnedShell(parent, body, [[.136,.019],[.139,.024],[.149,.024],[.152,.020]],.016);
  if (variant >= 2) {
    stock(parent, {body,steel,polymer,grip}, end, 'adjustable', variant);
    return;
  }
  const start=.194;
  turnedShell(parent, polymer, [[start,.016],[start+.006,.023],[end-.025,.024],[end-.010,.023]], .017, 1.04);
  const shape=[[start,-.002],[start+.044,.009],[end-.008,.025],[end+.002,.017],
    [end-.005,-.084],[end-.014,-.090],[end-.056,-.066],[start+.033,-.037],[start+.008,-.031]];
  const opening=[[start+.081,-.027],[end-.024,-.026],[end-.025,-.051],[end-.037,-.048]];
  profile(parent, polymer, .048, shape, .0026, 0, [opening]);
  for(const side of [-1,1]){
    profile(parent,polymer,.007,[[start+.008,.013],[end-.015,.019],[end-.012,-.005],
      [end-.030,-.014],[start+.027,-.013],[start+.010,-.008]],.002,side*.021);
    profile(parent,body,.003,[[end-.030,-.025],[end-.024,-.024],[end-.014,-.070],[end-.019,-.069]],.001,side*.025);
    bevelBox(parent,grip,side*.026,-.048,end-.010,.003,.020,.004,.0007);
  }
  profile(parent, body, .030, [[.198,-.018],[.242,-.018],[.263,-.030],[.254,-.038],[.216,-.032],[.201,-.026]], .002);
  bevelBox(parent,grip,0,-.033,end,.057,.122,.012,.004);
  for (let i=0;i<8;i++) box(parent,polymer,0,-.084+i*.014,end+.006,.051,.003,.003);
  for (const side of [-1,1]) {
    fastener(parent,steel,side*.025,-.027,end-.032,.005);
    bevelBox(parent,body,side*.025,-.048,end-.018,.003,.029,.006,.001);
  }
  if (variant===1) bevelBox(parent, grip, 0,.035,.270,.057,.014,.125,.003);
}

function m4Grip(parent, {polymer, grip, body, steel}, z) {
  profile(parent,polymer,.034,[[z-.011,-.041],[z+.029,-.049],[z+.039,-.071],
    [z+.033,-.083],[z+.070,-.160],[z+.063,-.170],[z+.023,-.177],
    [z-.007,-.116],[z-.016,-.110],[z-.019,-.103],[z-.013,-.096],[z-.025,-.073]],.0035);
  for(const side of [-1,1]){
    profile(parent,grip,.002,[[z-.006,-.084],[z+.024,-.083],[z+.055,-.152],
      [z+.027,-.158],[z+.002,-.107]],.001,side*.0175);
    for(let i=0;i<9;i++){
      const mark=box(parent,polymer,side*.019,-.093-i*.006,z+.008+i*.0028,.002,.0015,.023);
      mark.rotation.x=-.26;
    }
  }
  profile(parent,body,.010,[[-.047,-.059],[-.041,-.060],[-.037,-.084],[-.028,-.093],
    [.023,-.090],[.040,-.072],[.043,-.080],[.025,-.097],[-.031,-.100],[-.044,-.088]],.0015);
  profile(parent,steel,.008,[[.014,-.039],[.021,-.039],[.012,-.060],[.012,-.074],
    [.018,-.079],[.010,-.078],[.005,-.071],[.005,-.059]],.001);
}

function receiverStamp(parent) {
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=96;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#acafb0';ctx.font='bold 32px sans-serif';
  ctx.fillText('GPE   M4A1',6,40);
  ctx.fillStyle='#878c8d';ctx.font='20px monospace';ctx.fillText('GPE / 0417',8,71);
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  const ink=new THREE.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.78,opacity:.68});
  const stamp=new THREE.Mesh(new THREE.PlaneGeometry(.062,.023),ink);
  stamp.rotation.y=-Math.PI/2;stamp.position.set(-.0281,-.047,-.083);parent.add(stamp);
}

let surfaceFinish;
function brushedFinish() {
  if(surfaceFinish)return surfaceFinish;
  const n=128, bytes=new Uint8Array(n*n*4);
  let seed=1407;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const shade=198+(seed>>>27)+7*Math.sin(y*1.8)+4*Math.sin(x*.12+y*.8);
    const i=(y*n+x)*4;
    bytes[i]=bytes[i+1]=bytes[i+2]=shade;bytes[i+3]=255;
  }
  surfaceFinish=new THREE.DataTexture(bytes,n,n);
  surfaceFinish.wrapS=surfaceFinish.wrapT=THREE.RepeatWrapping;
  surfaceFinish.repeat.set(4,4);surfaceFinish.magFilter=THREE.LinearFilter;
  surfaceFinish.generateMipmaps=true;surfaceFinish.minFilter=THREE.LinearMipmapLinearFilter;
  surfaceFinish.needsUpdate=true;
  return surfaceFinish;
}

function m4Receiver(parent,{body,steel,polymer,grip}) {
  const casting=body.clone();casting.color.set('#41484b');casting.roughness=.64;
  const phosphate=steel.clone();phosphate.color.set('#4c5354');phosphate.roughness=.66;
  turnedShell(parent,body,[[-.135,.019],[-.128,.023],[-.121,.027],[-.101,.0275],
    [.098,.0265],[.123,.026],[.137,.023],[.145,.018]],.016);
  profile(parent,body,.045,[[-.128,.015],[-.115,.020],[.113,.020],[.136,.015],
    [.140,.005],[.129,-.010],[.111,-.015],[-.115,-.015],[-.130,-.006]],.0037);
  // The shallow parting line and stepped magwell lip catch light in side view.
  profile(parent,steel,.050,[[-.125,-.012],[.125,-.012],[.126,-.016],[-.123,-.017]],.001);
  profile(parent,body,.006,[[-.122,-.010],[-.114,-.005],[.082,-.006],[.115,-.002],
    [.124,.003],[.121,-.008],[.107,-.012],[-.114,-.013]],.0015,-.0225);
  profile(parent,casting,.050,[[-.130,-.016],[.120,-.015],[.132,-.022],[.118,-.029],
    [.102,-.033],[.094,-.045],[.082,-.054],[.067,-.057],[.051,-.049],
    [.036,-.040],[.023,-.037],[-.030,-.037],[-.042,-.047],[-.041,-.067],
    [-.126,-.070],[-.134,-.054]],.0037);
  profile(parent,casting,.055,[[-.128,-.024],[-.110,-.028],[-.048,-.028],[-.037,-.034],
    [-.042,-.069],[-.126,-.074],[-.132,-.060]],.0024);
  profile(parent,casting,.059,[[-.128,-.069],[-.044,-.065],[-.039,-.068],[-.039,-.074],
    [-.129,-.079],[-.134,-.075],[-.133,-.071]],.0015);
  rail(parent,steel,-.117,.131,.042,.036);
  bevelBox(parent,phosphate,0,.040,.132,.071,.010,.017,.0024);
  for(const side of [-1,1]){
    const ear=bevelBox(parent,body,side*.030,.039,.132,.018,.010,.023,.002);
    ear.rotation.x=side*.06;
    for(let j=0;j<3;j++)bevelBox(parent,grip,side*(.023+j*.004),.044,.133,.0015,.001,.012,.0004);
  }
  // Closed exterior cover, pressed center, rolled hinge and tapered rear boss.
  const cover=[[-.107,.012],[-.102,.025],[.004,.024],[.011,.018],[.009,.002],[-.098,.000],[-.105,.004]];
  profile(parent,polymer,.004,cover,.0017,.0267);
  profile(parent,phosphate,.003,[[-.102,.010],[-.098,.021],[.002,.021],[.006,.017],
    [.005,.005],[-.098,.005]],.0012,.0291);
  profile(parent,body,.0018,[[-.092,.009],[-.088,.017],[-.028,.017],[-.021,.014],
    [-.024,.009]],.0009,.031);
  bevelBox(parent,steel,.032,.014,-.005,.003,.009,.012,.0013);
  for(const [z,length] of [[-.094,.022],[-.063,.020],[-.029,.030],[.000,.013]])
    axial(parent,phosphate,.0005,z,.0027,length,14).position.x=.029;
  const facet=(points,material)=>{
    const geometry=new ConvexGeometry(points.map(p=>new THREE.Vector3(...p)));
    const positions=geometry.getAttribute('position'),uvs=[];
    for(let i=0;i<positions.count;i++)uvs.push(positions.getZ(i)*8,positions.getY(i)*8);
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    parent.add(new THREE.Mesh(geometry,material));
  };
  facet([[.022,-.002,.013],[.022,.023,.013],[.022,.025,.044],[.022,-.005,.052],
    [.034,.003,.020],[.039,.018,.031],[.037,.016,.042],[.033,.000,.044]],casting);
  facet([[.022,-.005,.057],[.021,.018,.052],[.020,.018,.095],[.023,-.007,.094],
    [.036,.001,.072],[.038,.012,.078],[.037,.005,.098]],casting);
  const axis=new THREE.Vector3(.49,.10,.87).normalize();
  const button=cylinder(parent,casting,.035,.009,.082,.010,.030,20,.012);
  button.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
  const cap=cylinder(parent,phosphate,0,0,0,.0098,.005,20,.0108);
  cap.quaternion.copy(button.quaternion);cap.position.copy(button.position).addScaledVector(axis,.016);
  for(const side of [-1,1]){
    // Raised pivot bosses stand proud of the lower's flat side panels.
    profile(parent,casting,.004,[[-.128,-.019],[-.118,-.012],[-.105,-.014],[-.103,-.022],
      [-.113,-.028],[-.125,-.026]],.0013,side*.025);
    fastener(parent,steel,side*.028,-.020,-.116,.0061);
    fastener(parent,phosphate,side*.026,-.021,.111,.0056);
    for(const z of [.020,.052])fastener(parent,steel,side*.0255,-.027,z,.0025);
  }
  const fence=[[-.081,-.025],[-.030,-.024],[-.023,-.029],[-.025,-.037],
    [-.030,-.039],[-.031,-.032],[-.076,-.031]];
  profile(parent,casting,.006,fence,.0014,.0266);
  bevelBox(parent,grip,.028,-.036,-.038,.004,.012,.014,.002);
  for(let j=0;j<3;j++)bevelBox(parent,phosphate,.0303,-.039+j*.003,-.038,.0013,.0011,.009,.0004);
  profile(parent,casting,.006,[[-.109,-.015],[-.103,-.023],[-.065,-.025],[-.048,-.020],
    [-.035,-.016],[-.048,-.011],[-.078,-.016]],.0018,-.026);
  profile(parent,phosphate,.005,[[-.060,-.030],[-.024,-.028],[-.017,-.024],[-.018,-.020],
    [-.024,-.018],[-.033,-.023],[-.059,-.024]],.0014,-.0288);
  profile(parent,steel,.006,[[-.028,-.025],[-.023,-.011],[-.022,.001],[-.018,.006],
    [-.011,.005],[-.009,-.002],[-.014,-.009],[-.018,-.026]],.0014,-.030);
  profile(parent,phosphate,.003,[[-.025,.001],[-.023,.008],[-.014,.011],[-.007,.007],
    [-.006,.001],[-.010,-.004],[-.019,-.006]],.0013,-.0337);
  for(let j=0;j<3;j++){
    const rib=bevelBox(parent,steel,-.0354,.000+j*.0027,-.016,.0014,.001,.012,.0004);
    rib.rotation.x=.16;
  }
  fastener(parent,steel,-.029,-.029,.062,.0082);
  profile(parent,steel,.005,[[.059,-.030],[.073,-.028],[.085,-.036],[.081,-.041],[.061,-.035]],.001,-.027);
  receiverStamp(parent);
}

function m4Model(parent, materials, magazineModel) {
  const {body,polymer,steel}=materials;
  const finish=brushedFinish();
  for(const material of [body,polymer,steel]){
    material.roughnessMap=finish;material.bumpMap=finish;
    material.bumpScale=material===polymer?.00048:.00023;
  }
  m4Receiver(parent,materials);

  // Twin moulded shells, separated by a fine seam and two retaining collars.
  const stations=[[-.346,.025],[-.343,.028]];
  for(let rib=0;rib<14;rib++){
    const z=-.341+rib*.0142, radius=.026+rib*.0007;
    stations.push([z,radius],[z+.0024,radius+.0028],[z+.0067,radius+.0028],[z+.0096,radius+.0004]);
  }
  stations.push([-.142,.035],[-.137,.030]);
  turnedShell(parent,polymer,stations,.016,.94);
  for(const side of [-1,1]) {
    profile(parent,polymer,.003,[[-.344,.016],[-.139,.014],[-.139,.018],[-.344,.018]],.0006,side*.028);
  }
  for(let vent=0;vent<7;vent++){
    const z=-.324+vent*.026, surface=.046+vent*.0014;
    bevelBox(parent,materials.grip,0,surface,z,.013,.002,.014,.0006);
  }
  turnedShell(parent,steel,[[-.367,.019],[-.350,.020],[-.347,.031],[-.342,.031],[-.341,.025]],.016);
  turnedShell(parent,body,[[-.143,.035],[-.137,.039],[-.126,.038],[-.117,.032],[-.115,.026]],.016);
  turnedShell(parent,steel,[[-.542,.010],[-.537,.011],[-.514,.011],[-.510,.013],
    [-.440,.013],[-.438,.010],[-.414,.010],[-.410,.013],[-.356,.013],[-.352,.018]],.018);
  m4Magazine(magazineModel,materials);
  return {rear:.105,front:-.365,nose:-.542,stockAt:.351,gripAt:.056,supportAt:m4Hands.left.origin[2],supportY:-.027,railY:.044};
}

function scarModel(parent, materials, magazineModel) {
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
  magazine(magazineModel,materials,-.074,-.087,.132,.065,.012);
  return { rear:.129, front:-.349, nose:-.575, stockAt:.37, gripAt:.088, supportAt:-.257, supportY:-.021, railY:.067 };
}

function vectorModel(parent, materials, magazineModel) {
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
  profile(magazineModel,polymer,.052,[[-.231,-.128],[-.171,-.124],[-.157,-.245],[-.219,-.255]],.003);
  bevelBox(magazineModel,steel,0,-.247,-.19,.057,.015,.072,.002);
  return { rear:.121, front:-.257, nose:-.337, stockAt:.337, gripAt:.084, supportAt:-.226, supportY:-.065, railY:.067 };
}

function marksmanModel(parent, materials, magazineModel) {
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
  magazine(magazineModel,materials,-.066,-.061,.102,.055,.012);
  return { rear:.096, front:-.438, nose:-.662, stockAt:.372, gripAt:.085, supportAt:-.258, supportY:-.037, railY:.070 };
}

function sidearmModel(parent, materials, magazineModel) {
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
  profile(magazineModel,steel,.025,[[.023,-.055],[.052,-.055],[.032,-.154],[-.003,-.154]],.0015);
  bevelBox(magazineModel,polymer,0,-.159,.017,.033,.008,.044,.0015);
  return { sight:.071, muzzle:[0,.029,-.143], right:[.027,-.087,.041], left:[-.024,-.093,.012], stock:[0,-.022,.104] };
}

const rifleModels = { m4a1:m4Model,scar:scarModel,vector:vectorModel,mk14:marksmanModel };

function buildWeaponModel(id, attachments) {
  const gun = new THREE.Group();
  const magazineModel = new THREE.Group();
  const stockModel = new THREE.Group();
  magazineModel.name = 'Seated magazine';
  const materials = {
    body:mat(id==='scar'?'#8e7951':id==='mk14'?'#686d62':id==='m4a1'?'#343a3e':'#484e4a',.54,.58),
    steel:mat('#373e45',.40,.70),
    edge:mat('#787d82',.42,.60),
    polymer:mat('#24272a',.79,.10),
    grip:mat('#171b1e',.92),
  };
  let sockets;
  if(id==='m1911') sockets=sidearmModel(gun,materials,magazineModel);
  else {
    const parts = (rifleModels[id] || m4Model)(gun,materials,magazineModel);
    const {rear,front,nose,stockAt,gripAt,supportAt,supportY,railY} = parts;
    let sight;
    if (id==='m4a1') {
      sight=m4Sights(gun,materials,!attachments.optic);
      if(attachments.optic) {
        bevelBox(gun,materials.steel,0,railY+.014,rear-.075,.035,.027,.081);
        sight=optic(gun,materials,rear,railY+.027,attachments.optic,false);
      } else m4RearAperture(gun,materials);
      m4Grip(gun,materials,gripAt);
      m4Stock(stockModel,materials,stockAt,attachments.stock||0);
    } else {
      sight=railY+.058;
      if(attachments.optic||id==='mk14') sight=optic(gun,materials,rear,railY,attachments.optic,id==='mk14');
      else ironSights(gun,materials,rear,front,railY,sight);
      pistolGrip(gun,materials,gripAt);
      stock(stockModel,materials,stockAt,id,attachments.stock||0);
    }
    const gripMode = attachments.grip||0;
    if(gripMode) foregrip(gun,materials,supportAt,supportY-.012,gripMode);
    sockets = {
      sight, muzzle:muzzle(gun,materials,nose,attachments.muzzle||0), stock:[0,-.032,stockAt+.007],
      right:id==='m4a1'?m4Hands.right.origin:[.031,-.122,gripAt+.009],
      left:gripMode?[-.026,supportY-.061,supportAt]:id==='m4a1'?m4Hands.left.origin:[-.015,supportY-.006,supportAt],
    };
  }
  if(id!=='m4a1'){
    const nameplate = new THREE.Mesh(new THREE.PlaneGeometry(id==='m1911'?.048:.064,.011),new THREE.MeshBasicMaterial({map:textTexture(id==='mk14'?'MK14 / EBR':id.toUpperCase(),'#969c8d','#424844',256,48)}));
    nameplate.position.set(id==='m1911'?.023:id==='scar'?.038:.033,id==='m1911'?.036:-.028,id==='m1911'?-.047:.058);
    nameplate.rotation.y=Math.PI/2;
    gun.add(nameplate);
  }
  const stockCrop = [];
  if (stockModel.children.length) {
    const {min,max} = new THREE.Box3().setFromObject(stockModel, true);
    const start = id === 'm4a1' && (attachments.stock || 0) < 2 ? .194 : min.z;
    const cutoff = THREE.MathUtils.lerp(start, max.z, 1 / 3);
    for (const x of [min.x,max.x]) for (const y of [min.y,max.y]) for (const z of [cutoff,max.z]) {
      stockCrop.push(new THREE.Vector3(x,y,z));
    }
    gun.add(stockModel);
  }
  mergeMeshes(gun);
  stockModel.removeFromParent();
  // Keep the magazine in the weapon's rest pose, with its pivot at the top.
  mergeMeshes(magazineModel);
  const bounds = new THREE.Box3().setFromObject(magazineModel, true);
  const magazineSize = bounds.getSize(new THREE.Vector3());
  const magazineMount = bounds.getCenter(new THREE.Vector3());
  magazineMount.y = bounds.max.y;
  for (const mesh of magazineModel.children) mesh.position.sub(magazineMount);
  magazineModel.position.copy(magazineMount);
  gun.add(magazineModel);
  const center = new THREE.Box3().setFromObject(gun).getCenter(new THREE.Vector3());
  return { model:gun, center, sockets, magazineSize, stockCrop };
}

const factoryModels = new Map();

export function weaponAppearanceKey(id,mods={}) {
  return [id,mods.muzzle||0,mods.optic||0,mods.grip||0,mods.stock||0].join('/');
}

export function makeWeapon(id='m4a1', attachments={}) {
  const factory = !attachments.optic && !attachments.muzzle && !attachments.grip && !attachments.stock;
  let art = factory && factoryModels.get(id);
  if (!art) {
    art=buildWeaponModel(id,attachments);
    if (factory) {
      art.model.traverse(mesh=>{if(mesh.isMesh)mesh.userData.sharedWeaponArt=true;});
      factoryModels.set(id,art);
    }
  }
  const {center,sockets,magazineSize,stockCrop}=art;
  const gun=new THREE.Group();
  gun.name=id;
  gun.add(factory?art.model.clone():art.model);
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
    magazine:gun.getObjectByName('Seated magazine'),magazineSize,stockCrop,
    sidearm:id==='m1911', foregrip:attachments.grip||0,
  });
  return gun;
}
