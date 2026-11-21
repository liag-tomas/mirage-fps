import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { THREE, mat, box } from './rendering.js';
import { piece, shape } from './arms.js';

const tau=Math.PI*2;
const lerp=THREE.MathUtils.lerp;
let maskFabric;

function wovenMask() {
  if(maskFabric)return maskFabric;
  const w=384,h=160, color=new Uint8Array(w*h*4), height=new Uint8Array(w*h*4);
  let seed=9127;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w, v=y/h, a=(u-.5)*tau, cheek=Math.abs(Math.sin(a)), front=Math.max(0,Math.cos(a));
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const yarn=Math.sin(x*Math.PI*.67+Math.sin(y*1.31)) * 3.8 + Math.cos(y*2.17)*3.4;
    const grain=(seed>>>25)/19-3.3;
    const fold=(center,width)=>Math.exp(-((v-center)**2)/(width**2));
    const crease=fold(.40+.24*cheek,.028)-.64*fold(.434+.24*cheek,.037)
      +.76*fold(.22+.22*cheek,.025)-.51*fold(.254+.22*cheek,.035);
    const seam=Math.exp(-(((u-.5)/.0019)**2));
    const needle=Math.exp(-(((Math.abs(u-.5)-.005)/.0013)**2))*(Math.sin(y*.76)>.1?1:.15);
    const shade=grain+yarn+front*(-15*crease-14*seam+9*needle+3.4*Math.cos(a*5))
      -7*THREE.MathUtils.smoothstep(cheek,.53,.81);
    const i=(y*w+x)*4;
    color[i]=126+shade;color[i+1]=130+shade;color[i+2]=106+shade;color[i+3]=255;
    height[i]=height[i+1]=height[i+2]=137+yarn*4.1+grain*1.8-front*14*crease;
    height[i+3]=255;
  }
  function texture(data) {
    const map=new THREE.DataTexture(data,w,h);
    map.wrapS=THREE.RepeatWrapping;map.minFilter=THREE.LinearMipmapLinearFilter;
    map.magFilter=THREE.LinearFilter;map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true;
    return map;
  }
  const map=texture(color);map.colorSpace=THREE.SRGBColorSpace;
  maskFabric=new THREE.MeshStandardMaterial({map,bumpMap:texture(height),bumpScale:.00075,roughness:.97});
  return maskFabric;
}

function padded(parent, material, location, size, radius) {
  return piece(parent,new RoundedBoxGeometry(...size,2,radius),material,...location);
}

function surface(parent, material, columns, rows, point) {
  const xyz=[],uv=[],triangles=[];
  for(let j=0;j<=rows;j++) for(let i=0;i<=columns;i++){
    xyz.push(...point(i/columns,j/rows)); uv.push(i/columns,j/rows);
    if(i===columns||j===rows)continue;
    const a=j*(columns+1)+i, b=a+columns+1;
    triangles.push(a,a+1,b, a+1,b+1,b);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return piece(parent,geometry,material);
}

function cord(parent, material, points, radius) {
  const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  return piece(parent,new THREE.TubeGeometry(path,Math.max(12,points.length*4),radius,6,false),material);
}

function mask(parent) {
  const cloth=wovenMask(), binding=mat('#59614e',.95), stitching=mat('#999b80',.95);
  // The upper hem climbs over the nose and dips below the lenses at the cheeks.
  const rings=[
    [1.563,.060,.064,.079], [1.589,.068,.078,.090], [1.610,.077,.098,.100],
    [1.631,.082,.099,.109], [1.648,.085,.100,.115], [1.669,.090,.098,.119],
    [1.690,.094,.092,.121], [1.702,.095,.090,.120],
  ];
  function point(u,v,offset=0) {
    const a=(u-.5)*tau, s=Math.sin(a), c=Math.cos(a), f=Math.max(0,c);
    const k=v*(rings.length-1), index=Math.min(Math.floor(k),rings.length-2), mix=k-index;
    const row=rings[index],next=rings[index+1];
    const y=lerp(row[0],next[0],mix), w=lerp(row[1],next[1],mix), front=lerp(row[2],next[2],mix), back=lerp(row[3],next[3],mix);
    const nose=.020*Math.pow(f,15)*THREE.MathUtils.smoothstep(v,.39,.85);
    const folds=.0021*Math.sin(21*v-5*Math.abs(s)+.65*Math.cos(a*2))*Math.sin(Math.PI*v);
    return [s*(w+offset+folds),y+(Math.pow(f,12)*.010-Math.abs(s)*.006)*v*v,
      c*(c>0?front:back)+nose+c*(offset+folds)-.003];
  }
  surface(parent,cloth,56,22,point);
  const band=(v1,v2)=>surface(parent,binding,56,2,(u,v)=>point(u,lerp(v1,v2,v),.0012));
  band(.965,1);band(.035,.050);
  cord(parent,cloth,Array.from({length:14},(_,i)=>point(.5,.065+i*.068,.0008)),.0013);
  for(const sign of [-1,1]){
    const seam=(v)=>.5+sign*(.046+.145*v);
    cord(parent,binding,Array.from({length:8},(_,i)=>{const v=.12+i*.114;return point(seam(v),v,.0014);}),.00115);
    for(let i=0;i<9;i++){
      const v=.20+i*.080;
      cord(parent,stitching,[point(seam(v)+sign*.004,v,.0018),point(seam(v+.027)+sign*.004,v+.027,.0018)],.00048);
    }
  }
}

function goggles(parent, rubber, frame, metal) {
  const glass=mat('#364344',.20,.38), seal=mat('#222723',.89);
  function point(u,v,out=0) {
    const a=lerp(-1.23,1.23,u), c=Math.cos(a), s=Math.sin(a), t=Math.abs(s);
    const upper=1.746-.013*t*t, lower=1.692+.017*Math.exp(-a*a/.030)+.012*Math.pow(t,3);
    return [s*(.105+out),lerp(lower,upper,v),(.109+out)*c-.006+.002*Math.sin(Math.PI*v)];
  }
  surface(parent,seal,42,6,(u,v)=>point(u,v,.001));
  surface(parent,glass,42,7,(u,v)=>point(.020+u*.96,.105+v*.76,.0038));
  const rim=[];
  for(let i=0;i<=16;i++)rim.push(point(i/16,.93,.003));
  cord(parent,frame,rim,.0026);
  for(const side of [-1,1]){
    const tab=padded(parent,rubber,[side*.099,1.717,.027],[.014,.028,.054],.005);
    tab.rotation.y=-side*.41;
    const adjust=box(parent,metal,side*.104,1.718,.037,.013,.016,.008);
    adjust.rotation.y=-side*.41;
  }
}

function helmet(parent, shell, webbing, black, metal, fabric) {
  const cover=mat('#71765c',.93);cover.map=fabric;
  function point(u,v,out=0){
    const a=(u-.5)*tau, c=Math.cos(a), s=Math.sin(a), front=Math.max(0,c);
    const bottom=1.718+.031*front+.044*Math.pow(Math.abs(s),5);
    const arc=v*Math.PI*.5, radius=Math.cos(arc);
    return [s*(.115+out)*radius,lerp(bottom,1.867+out,Math.sin(arc)),
      -.018+c*(.127+out)*radius+front*.008*(1-v)];
  }
  surface(parent,shell,48,14,point);
  surface(parent,webbing,48,3,(u,v)=>point(u,lerp(.0,.044,v),.003));
  // Cloth cover panels overlap the rim. Narrow gaps reveal the darker shell.
  for(const [start,end] of [[.085,.275],[.310,.470],[.530,.690],[.725,.915]]){
    surface(parent,cover,11,9,(u,v)=>point(lerp(start,end,u),lerp(.16,.80,v),.0016));
    cord(parent,webbing,Array.from({length:8},(_,i)=>point(start+.004,.18+i*.084,.0021)),.00125);
  }
  for(const side of [-1,1]){
    const rail=padded(parent,webbing,[side*.111,1.766,-.016],[.020,.026,.115],.006);
    rail.rotation.x=-.09;
    for(let notch=0;notch<5;notch++)
      padded(parent,black,[side*.122,1.768,-.058+notch*.020],[.003,.007,.012],.0015);
    for(const z of [-.066,.032]) padded(parent,metal,[side*.122,1.764,z],[.004,.008,.008],.002);
    const patch=padded(parent,webbing,[side*.106,1.800,-.034],[.008,.033,.052],.004);
    patch.rotation.z=side*.39;
  }
  // Recessed rectangular mount on the forehead, with a central latch and three studs.
  const mount=new THREE.Group();mount.position.set(0,1.791,.104);mount.rotation.x=-.37;parent.add(mount);
  padded(mount,webbing,[0,0,0],[.068,.059,.009],.008);
  padded(mount,black,[0,.005,.006],[.045,.039,.009],.004);
  padded(mount,metal,[0,.006,.011],[.027,.019,.005],.003);
  box(mount,black,0,.004,.015,.018,.009,.005);
  for(const [x,y] of [[-.025,-.017],[.025,-.017],[0,.023]])
    padded(mount,metal,[x,y,.006],[.005,.005,.005],.0015);
  const beacon=padded(parent,webbing,[0,1.863,-.030],[.042,.016,.066],.006);
  beacon.rotation.x=.11;
}

export function dressHead(parent, face, {uniform,webbing,black,metal,skin,fabric}) {
  if(!face) piece(parent,shape([[1.575,.056,.070,-.013],[1.64,.084,.088,-.012],[1.70,.091,.091,-.01],
    [1.75,.093,.086,-.01],[1.81,.054,.064,-.015]],28),skin);
  mask(parent);
  piece(parent,shape([[1.732,.099,.116,-.017],[1.748,.101,.118,-.017],
    [1.774,.103,.119,-.018],[1.798,.093,.107,-.020]],36,.006),webbing);
  goggles(parent,black,webbing,metal);
  helmet(parent,uniform,webbing,black,metal,fabric);
  for(const side of [-1,1]){
    padded(parent,black,[side*.105,1.698,-.017],[.033,.091,.071],.013);
    padded(parent,webbing,[side*.123,1.700,-.018],[.029,.080,.064],.012);
    padded(parent,metal,[side*.137,1.701,-.024],[.005,.029,.031],.004);
    cord(parent,metal,[[side*.116,1.763,-.053],[side*.134,1.746,-.040],[side*.129,1.724,.000]],.0031);
    cord(parent,webbing,[[side*.103,1.727,.012],[side*.097,1.664,.025],[side*.064,1.612,.061],[side*.027,1.592,.061]],.0034);
  }
  cord(parent,black,[[.133,1.688,.004],[.126,1.673,.038],[.099,1.660,.080],[.044,1.656,.110]],.0031);
  padded(parent,black,[.041,1.656,.110],[.021,.010,.013],.004);
}

export function dressCarrier(torso,{vest,webbing,edge,black,fabric},detailed) {
  const scarf=mat('#989276',.97);scarf.map=fabric;
  piece(torso,shape([[1.450,.147,.117,.006],[1.476,.143,.119,-.012],[1.487,.123,.110,-.017],[1.508,.125,.097,-.024],
    [1.524,.094,.081,-.018],[1.540,.088,.079,-.022],[1.552,.080,.076,-.022]],36,.035),scarf);
  for(let i=0;i<3;i++){
    const y=1.481+i*.015;
    cord(torso,scarf,[[-.111+i*.009,y+.006,.048],[-.068,y-.010,.090],[0,y-.018,.099],
      [.070,y+.005,.078],[.108-i*.008,y+.014,.031]],.0037);
  }
  padded(torso,vest,[0,1.286,.148],[.327,.179,.048],.018);
  for(let row=0;row<3;row++)for(let col=0;col<4;col++){
    const x=(col-1.5)*.072, y=1.234+row*.030;
    padded(torso,webbing,[x,y,.174],[.063,.013,.009],.003);
    for(const side of [-1,1])box(torso,edge,x+side*.026,y,.179,.002,.009,.002);
  }
  for(const side of [-1,1]){
    const pad=padded(torso,vest,[side*.155,1.467,.021],[.099,.044,.198],.012);
    pad.rotation.set(.10,side*.20,-side*.16);
    const shoulder=padded(torso,webbing,[side*.136,1.42,.132],[.062,.13,.025],.008);
    shoulder.rotation.z=-side*.17;
  }
  for(const x of [-.12,-.04,.04,.12]){
    padded(torso,vest,[x,1.136,.197],[.074,.156,.067],.010);
    const flap=padded(torso,webbing,[x,1.191,.218],[.069,.056,.035],.008);
    flap.rotation.x=.12;
    box(torso,edge,x,1.159,.238,.017,.042,.004);
    padded(torso,black,[x,1.152,.239],[.020,.014,.006],.002);
  }
  piece(torso,shape([[.946,.166,.126,.004],[.955,.180,.136,.004],
    [.990,.180,.136,.004],[1.001,.170,.130,.004]],30,.008),webbing);
  padded(torso,black,[0,.975,.143],[.062,.044,.014],.005);
  padded(torso,edge,[0,.975,.151],[.031,.024,.006],.003);
  for(const side of [-1,1]){
    padded(torso,vest,[side*.199,.964,-.012],[.093,.130,.118],.014);
    padded(torso,webbing,[side*.201,.997,.038],[.096,.055,.027],.007);
    padded(torso,edge,[side*.201,.967,.056],[.022,.032,.006],.002);
  }
  if(!detailed)return;
  padded(torso,vest,[0,1.275,-.182],[.312,.396,.157],.038);
  padded(torso,webbing,[0,1.232,-.258],[.244,.230,.054],.019);
  for(const side of [-1,1]){
    padded(torso,vest,[side*.146,1.239,-.204],[.055,.163,.090],.014);
    for(let i=0;i<3;i++)box(torso,edge,side*.075,1.187+i*.041,-.283,.097,.010,.004);
    cord(torso,webbing,[[side*.196,1.139,.109],[side*.205,1.166,.058],[side*.188,1.176,-.080]],.007);
  }
}
