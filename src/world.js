import { THREE, mat, box, cylinder, between, textTexture } from './rendering.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SITES, LOCATIONS, ENEMY_SPAWNS, CIVILIAN_SPAWNS, BOUNDS, TRAIL, WAYPOINTS, terrainHeight, trailDistance, inDistrict } from './valley-layout.js';
import { buildValleyTerrain, insideButte } from './valley-terrain.js';
import { valleyDaylight, applyValleyGI } from './valley-light.js';
import { createValleyMaterials } from './valley-surfaces.js';
import { addValleyFlora } from './valley-flora.js';
import { buildFieldCamp, buildRailStation } from './valley-depots.js';
import { buildSpireOutpost } from './spire-outpost.js';

export { LOCATIONS, ENEMY_SPAWNS, terrainHeight };

function batchDistrict(group,scene,solids){
  group.updateMatrixWorld(true);
  const batches=new Map();
  group.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material, key=m.uuid+':'+o.castShadow+':'+Object.keys(o.geometry.attributes).sort().join(',');
    if(!batches.has(key))batches.set(key,{m,cast:o.castShadow,list:[]});
    let g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrixWorld);
    if(!g.attributes.uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
    batches.get(key).list.push(g);
  });
  const grouped=new THREE.Group();grouped.name=group.name;
  for(const {m,cast,list} of batches.values()){
    const g=mergeGeometries(list,false);for(const part of list)part.dispose();
    if(!g)continue;
    const mesh=new THREE.Mesh(g,m);mesh.castShadow=cast;mesh.receiveShadow=true;g.computeBoundingSphere();
    grouped.add(mesh);if(!m.transparent||m.opacity>.70)solids.push(mesh);
  }
  scene.add(grouped);
}

function label(parent,text,x,y,z,w,h,rotation=0){
  const ink=new THREE.MeshStandardMaterial({map:textTexture(text,'#eee5c6','#37524b',512,128),roughness:.84});
  const face=new THREE.Mesh(new THREE.PlaneGeometry(w,h),ink);face.position.set(x,y,z);face.rotation.y=rotation;parent.add(face);
}

function roadside(group,materials){
  const {wood,steel,trim,canvas,ochre,concrete,darkMetal}=materials;
  for(const [x,z,txt,rot] of [[-95,184,'WIND GAP   /   01',-.30],[-54,103,'MIRAGE   /   N.E.',-.30],[-65,55,'FIELD CAMP',-.17],[-47,5,'BASH RAIL   /   EAST',-.75],[40,-66,'MIRAGE   /   ASCENT',-.55]]){
    const y=terrainHeight(x,z);
    const post=new THREE.Group();post.position.set(x,y,z);post.rotation.y=rot;group.add(post);
    box(post,steel,0,.84,0,.10,1.70,.11);box(post,darkMetal,0,1.6,0,1.8,.44,.09);
    label(post,txt,0,1.6,.052,1.72,.35);
  }
  // Timber trail edge on the exposed shoulder of the lookout.
  const pegs=[];
  for(const [x,z] of [[-63,108],[-65,104],[-65,100],[-63,96],[-60,93]]){
    const y=terrainHeight(x,z);cylinder(group,wood,x,y+.55,z,.11,1.1,10,.095);
    cylinder(group,ochre,x,y+.91,z,.115,.10,10);pegs.push(new THREE.Vector3(x,y+.75,z));
  }
  for(let i=1;i<pegs.length;i++)between(group,steel,pegs[i-1],pegs[i],.022);
  const s=SITES.landing;
  for(const [dx,dz] of [[-4,2],[3,4],[-4,-3],[4,-2]]){
    const y=terrainHeight(s.x+dx,s.z+dz);box(group,canvas,s.x+dx,y+.035,s.z+dz,.48,.06,1.12);
  }
  // Old concrete edging along the grade on the station's uphill side.
  for(let i=0;i<5;i++){
    const x=46+i*3.8,z=-67-i*1.9,y=terrainHeight(x,z);
    const curb=box(group,concrete,x,y+.29,z,2.6,.58,.62);curb.rotation.y=.43;
    const cap=box(group,trim,x,y+.63,z,2.5,.07,.41);cap.rotation.y=.43;
  }
}

function vehicleAndFreight(ctx){
  const {group,materials:m,collider,footprint}=ctx;
  const [x,z]=[-39,-21];
  const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=.19;group.add(g);
  box(g,m.sand,0,1.05,0,3.1,.7,5.7);box(g,m.canvas,0,1.5,-.4,2.6,.55,3.6);
  for(const side of [-1,1]){
    box(g,m.rubber,side*1.49,.62,0,.65,.9,5.8);
    for(let wheel=-2.4;wheel<=2.4;wheel+=.7)cylinder(g,m.darkMetal,side*1.84,.64,wheel,.39,.07,16).rotation.z=Math.PI/2;
    for(let tread=-2.7;tread<=2.7;tread+=.29)box(g,m.steel,side*1.49,1.09,tread,.66,.08,.13);
    box(g,m.sand,side*1.62,1.23,0,.25,.42,5.8);
  }
  const turret=cylinder(g,m.sand,0,1.95,-.25,1.3,.65,8,1.12);turret.rotation.y=.3;
  box(g,m.sand,0,2.04,-1.55,.65,.45,.9);cylinder(g,m.canvas,0,2.09,-3.32,.085,3.2,12).rotation.x=Math.PI/2;
  cylinder(g,m.darkMetal,.44,2.33,-.12,.4,.11,16);collider(x,z,4.6,6.3,2.5);footprint(x,z,4.6,6.3,'vehicle');
}

export function createWorld({lobby=false}={}){
  const scene=new THREE.Scene();scene.background=new THREE.Color('#c5beb0');
  scene.fog=new THREE.FogExp2('#c9bfa8',lobby?.006:.00215);
  const materials=createValleyMaterials(),colliders=[],mapObjects=[],solids=[],interactables=[];
  const {dome,sun,probe}=valleyDaylight(scene);
  buildValleyTerrain(scene,solids,colliders,materials);
  function district(site,build){
    const group=new THREE.Group();group.name=site.name;group.position.set(site.x,site.h,site.z);
    const collider=(x,z,w,d,height,bottom=0)=>colliders.push({x:site.x+x,z:site.z+z,w,d,minY:site.h+bottom,maxY:site.h+bottom+height});
    const footprint=(x,z,w,d,type='building')=>mapObjects.push({x:site.x+x,z:site.z+z,w,d,type});
    build({group,materials,collider,footprint});batchDistrict(group,scene,solids);
  }
  district(SITES.camp,buildFieldCamp);district(SITES.station,buildRailStation);
  district(SITES.outpost,ctx=>{buildSpireOutpost(ctx);vehicleAndFreight(ctx);});
  const fixtures=new THREE.Group();fixtures.name='Route furniture';roadside(fixtures,materials);
  const exit=LOCATIONS.exit,ey=terrainHeight(exit.x,exit.z);
  const marker=mat('#d3ab50');marker.emissive.set('#915823');marker.emissiveIntensity=.55;
  for(const s of [-1,1]){cylinder(fixtures,materials.rubber,exit.x+s*3.6,ey+.12,exit.z,.19,.24,14);
    cylinder(fixtures,marker,exit.x+s*3.6,ey+.31,exit.z,.14,.18,14);}
  const circle=new THREE.Mesh(new THREE.RingGeometry(3.1,3.20,56),new THREE.MeshBasicMaterial({color:'#d4be7d',side:THREE.DoubleSide,transparent:true,opacity:.52}));
  circle.position.set(exit.x,ey+.095,exit.z);circle.rotation.x=-Math.PI/2;fixtures.add(circle);
  for(const [x,z] of [[-88,18],[16,-13]]){
    const y=terrainHeight(x,z);box(fixtures,materials.canvas,x,y+.41,z,1.3,.82,.85);
    for(const a of [-.42,.42])box(fixtures,materials.darkMetal,x+a,y+.43,z,.05,.84,.89);
    label(fixtures,'GPE   /   SUPPLY',x,y+.47,z+.432,.75,.23);interactables.push({type:'supply',x,z});
    colliders.push({x,z,w:1.3,d:.85,minY:y,maxY:y+.82});
  }
  batchDistrict(fixtures,scene,solids);
  addValleyFlora(scene,{heightAt:terrainHeight,trailDistance,materials,isClear:(x,z)=>
    inDistrict(x,z,1.6)||insideButte(x,z)||trailDistance(x,z)<4.1||Math.hypot(x+54,z-99)<6.5||Math.hypot(x+100,z-190)<8});
  const gi=applyValleyGI(scene,colliders);scene.updateMatrixWorld(true);
  return {scene,sun,dome,probe,gi,colliders,solids,mapObjects,interactables,heightAt:terrainHeight,
    locations:LOCATIONS,civilianSpawns:CIVILIAN_SPAWNS,enemySpawns:ENEMY_SPAWNS,bounds:BOUNDS,route:TRAIL,waypoints:WAYPOINTS,
    insertion:{x:-109,z:202,drop:21,duration:4.3}};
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
