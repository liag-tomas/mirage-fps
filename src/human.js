import { THREE, mat, box, cylinder, textTexture, mergeMeshes, disposeWeapon, damp } from './rendering.js';
import { makeWeapon } from './weapons.js';
import { createArmRig, piece, segment, shape } from './arms.js';
import { loadOperatorHead } from './face.js';

let textures;
function clothTextures(){
  if(textures)return textures;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const c=canvas.getContext('2d');
  c.fillStyle='#717052';c.fillRect(0,0,512,512);
  const colors=['#4c553d','#95906a','#5d6446','#aea078','#393f30'];
  let seed=817;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<180;i++){c.fillStyle=colors[i%colors.length];const x=rand()*512,y=rand()*512;c.beginPath();c.moveTo(x,y);for(let k=0;k<9;k++){const a=k/9*Math.PI*2,r=8+rand()*28;c.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r*.6);}c.fill();}
  for(let i=0;i<18000;i++){c.fillStyle=rand()>.5?'rgba(235,222,175,.05)':'rgba(10,20,12,.06)';c.fillRect(rand()*512,rand()*512,1,1);}
  const camo=new THREE.CanvasTexture(canvas);camo.colorSpace=THREE.SRGBColorSpace;camo.wrapS=camo.wrapT=THREE.RepeatWrapping;camo.anisotropy=4;
  const fabricCanvas=document.createElement('canvas');fabricCanvas.width=fabricCanvas.height=128;const f=fabricCanvas.getContext('2d');f.fillStyle='#ada080';f.fillRect(0,0,128,128);
  for(let i=0;i<128;i+=2){f.fillStyle='rgba(255,255,255,.05)';f.fillRect(i,0,1,128);f.fillStyle='rgba(0,0,0,.05)';f.fillRect(0,i,128,1);}
  const fabric=new THREE.CanvasTexture(fabricCanvas);fabric.colorSpace=THREE.SRGBColorSpace;fabric.wrapS=fabric.wrapT=THREE.RepeatWrapping;fabric.repeat.set(3,3);textures={camo,fabric};return textures;
}
function ellipsoid(parent,material,x,y,z,w,h,d){const mesh=piece(parent,new THREE.SphereGeometry(1,16,12),material,x,y,z);mesh.scale.set(w,h,d);return mesh;}

export function createFirstPersonArms(parent) {
  const uniform=mat('#b3ae90',.94);uniform.map=clothTextures().camo;
  const webbing=mat('#30352b',.91),vest=mat('#4a4d3b',.82);
  return createArmRig(parent,{uniform,webbing,vest},true);
}

const smooth=THREE.MathUtils.smoothstep;
const envelope=(time,attack,release,end)=>smooth(time,0,attack)*(1-smooth(time,release,end));

export async function makeSoldier(options={}) {
  return createOperator({...options,face:options.enemy?null:await loadOperatorHead()});
}

export function createOperator({weapon='m4a1',enemy=false,combat=enemy,attachments={},face=null}={}){
  const {camo,fabric}=clothTextures(),root=new THREE.Group(),torso=new THREE.Group(),headPivot=new THREE.Group(),headGroup=new THREE.Group();
  root.add(torso);torso.add(headPivot);headPivot.add(headGroup);headPivot.position.y=1.542;headGroup.position.y=-1.542;
  const uniform=mat(enemy?'#a79e82':'#c8c4a3',.97);uniform.map=camo;
  const vest=mat(enemy?'#807958':'#777d58',.96);vest.map=fabric;
  const webbing=mat('#424936',.98),edge=mat('#99936e',.94),black=mat('#242923',.83),skin=mat(enemy?'#916a51':'#b09076',.94),metal=mat('#52594b',.5,.45);
  // Anatomical torso under the plate carrier, with a narrower waist.
  piece(torso,shape([[.88,.13,.10],[.98,.16,.115],[1.12,.18,.115],[1.32,.215,.125],[1.43,.24,.105],[1.49,.19,.085],[1.52,.08,.065]],20,.035),uniform);
  piece(torso,shape([[1.06,.17,.13],[1.12,.19,.15],[1.34,.205,.153],[1.42,.16,.125]],16,.01),vest);
  // Backpack, shoulder webbing and hydration tube.
  box(torso,vest,0,1.28,-.18,.32,.39,.15);
  for(const s of[-1,1]){
    box(torso,webbing,s*.139,1.40,.13,.055,.23,.025);
    box(torso,edge,s*.139,1.46,.143,.043,.014,.009);
    const strap=box(torso,vest,s*.14,1.49,-.025,.055,.035,.26);strap.rotation.z=s*.12;
    box(torso,black,s*.14,1.405,.15,.048,.038,.014);
    box(torso,vest,s*.193,1.16,.055,.065,.15,.17);
    box(torso,webbing,s*.205,1.2,.145,.07,.025,.023);
  }
  for(let row=0;row<5;row++)for(let i=0;i<5;i++)box(torso,edge,-.152+i*.075,1.115+row*.049,.164,.058,.008,.009);
  for(const x of[-.12,-.04,.04,.12]){
    box(torso,vest,x,1.135,.196,.067,.16,.061);
    box(torso,webbing,x,1.219,.206,.069,.025,.068);
    box(torso,edge,x,1.16,.230,.042,.008,.004);
    for(const side of[-1,1]) for(let stitch=0;stitch<5;stitch++) box(torso,webbing,x+side*.028,1.081+stitch*.025,.228,.003,.013,.003);
    box(torso,webbing,x,1.11,.23,.016,.061,.005);
    box(torso,metal,x,1.167,.233,.024,.019,.007);
  }
  box(torso,vest,.105,1.346,.182,.15,.09,.045);
  box(torso,webbing,.105,1.348,.207,.15,.014,.007);
  const patch=new THREE.Mesh(new THREE.PlaneGeometry(.115,.042),new THREE.MeshStandardMaterial({map:textTexture(enemy?'ATLAS':'GPE','#d6dbb9','#3d4a32',256,96),roughness:1}));patch.position.set(-.10,1.353,.181);torso.add(patch);
  box(torso,black,-.155,1.395,.197,.057,.11,.044);cylinder(torso,black,-.16,1.50,.197,.004,.12,6);
  box(torso,mat('#718251',.6),-.155,1.415,.221,.032,.017,.004);
  for(let rib=0;rib<4;rib++) box(torso,metal,-.155,1.384+rib*.006,.221,.029,.002,.004);
  const radioCable=new THREE.CatmullRomCurve3([[-.165,1.448,.211],[-.189,1.489,.155],[-.204,1.483,.087],[-.171,1.484,-.04],[-.111,1.554,-.082]].map(point=>new THREE.Vector3(...point)));
  piece(torso,new THREE.TubeGeometry(radioCable,24,.004,6,false),black);
  // Belt, utility pouches and an actual pistol holster at the thigh.
  box(torso,webbing,0,.987,.014,.34,.065,.245);box(torso,metal,0,.987,.147,.048,.043,.012);
  box(torso,vest,-.225,.97,-.015,.10,.14,.12);box(torso,vest,.22,.98,-.04,.11,.12,.13);
  cylinder(headGroup,skin,0,1.544,-.014,.058,.122,16);
  if(!face) {
    piece(headGroup,shape([[1.567,.051,.059,-.011],[1.61,.078,.075,-.016],[1.67,.092,.091,-.009],[1.72,.101,.088,-.015],[1.78,.083,.078,-.013],[1.823,.01,.016,-.014]],26,.01),skin);
    piece(headGroup,shape([[1.547,.053,.058,-.009],[1.586,.077,.082,-.006],[1.626,.09,.094,-.009],[1.65,.095,.088,-.013],[1.669,.091,.085,-.014]],23,.021),webbing);
  }
  // Tinted lenses and temples wrap around the face and pass under the ear cups.
  const smokedGlass=mat('#28352e',.30,.24);
  for(const side of[-1,1]) {
    const lensFrame=ellipsoid(headGroup,black,.043*side,1.720,.076,.043,.021,.011);
    lensFrame.rotation.set(.035,side*.43,side*.11);
    const lens=ellipsoid(headGroup,smokedGlass,.043*side,1.720,.081,.039,.017,.010);
    lens.rotation.copy(lensFrame.rotation);
    const temple=box(headGroup,black,.087*side,1.722,.025,.009,.009,.074);
    temple.rotation.y=-side*.35;
  }
  box(headGroup,black,0,1.727,.091,.034,.007,.012);
  piece(headGroup,shape([[1.748,.101,.105,-.013],[1.765,.113,.121,-.015],[1.797,.105,.111,-.016],[1.829,.081,.091,-.019],[1.852,.043,.060,-.021],[1.859,.002,.004,-.022]],32,.012),uniform);
  piece(headGroup,shape([[1.751,.103,.110,-.015],[1.756,.114,.12,-.015],[1.768,.116,.123,-.015],[1.772,.112,.12,-.015]],32,.009),webbing);
  box(headGroup,webbing,0,1.789,.105,.071,.052,.018);box(headGroup,black,0,1.818,.122,.049,.04,.025);box(headGroup,metal,0,1.835,.119,.039,.017,.028);
  for(const s of[-1,1]){
    const nvg=cylinder(headGroup,black,s*.025,1.851,.112,.018,.066,14);nvg.rotation.x=1.18;
    const lens=cylinder(headGroup,mat('#48665a',.26,.4),s*.025,1.837,.143,.012,.009,12);lens.rotation.x=1.18;
    box(headGroup,webbing,s*.109,1.772,-.016,.026,.023,.116);
    for(let groove=0;groove<4;groove++)box(headGroup,metal,s*.123,1.773,-.047+groove*.019,.005,.012,.004);
    ellipsoid(headGroup,black,s*.106,1.706,-.018,.024,.049,.041);
    ellipsoid(headGroup,vest,s*.128,1.71,-.018,.014,.037,.034);
    box(headGroup,metal,s*.134,1.70,-.025,.013,.018,.024);
    const chinstrap=new THREE.CatmullRomCurve3([[s*.102,1.744,-.015],[s*.086,1.669,-.004],[s*.058,1.614,.041],[s*.029,1.595,.048]].map(point=>new THREE.Vector3(...point)));
    piece(headGroup,new THREE.TubeGeometry(chinstrap,14,.0044,5,false),webbing);
  }
  const mic=new THREE.CatmullRomCurve3([[.122,1.694,.011],[.103,1.656,.06],[.051,1.644,.104]].map(point=>new THREE.Vector3(...point)));
  piece(headGroup,new THREE.TubeGeometry(mic,14,.0033,6,false),black);ellipsoid(headGroup,black,.047,1.644,.105,.011,.006,.007);
  piece(headGroup,shape([[1.484,.088,.084,-.013],[1.514,.083,.083,-.014],[1.527,.077,.075,-.019],[1.544,.079,.082,-.020],[1.573,.073,.078,-.025],[1.584,.061,.071,-.023]],24,.055),vest);
  mergeMeshes(headGroup);
  if(face)piece(headGroup,face.geometry,face.material).receiveShadow=false;
  // Human legs are built with multiple shaped cross sections for fabric folds.
  const upperLegGeo=shape([[0,.102,.10],[-.08,.11,.103],[-.23,.096,.087],[-.34,.077,.077],[-.43,.072,.069]],14,.04);
  const lowerLegGeo=shape([[0,.073,.075],[-.07,.077,.075],[-.20,.069,.065],[-.31,.058,.057],[-.39,.055,.052]],14,.045);
  const legs=[];
  for(const side of[-1,1]){
    const thigh=segment(root,upperLegGeo,uniform),shin=segment(root,lowerLegGeo,uniform),boot=new THREE.Group();root.add(boot);
    const foot=piece(boot,shape([[0,.065,.118,.026],[.035,.071,.13,.025],[.09,.064,.106,.005],[.16,.055,.06,-.022]],16,.025),black);foot.position.y=-.015;
    box(boot,webbing,0,.025,.028,.134,.025,.252);for(let n=0;n<4;n++)box(boot,edge,0,.099,-.006+n*.018,.052,.007,.006);
    const cargo=box(root,uniform,0,0,0,.075,.17,.13),knee=box(root,webbing,0,0,0,.12,.14,.032),kneeInset=box(root,vest,0,0,0,.089,.10,.021);
    const holster=new THREE.Group();root.add(holster);
    if(side===-1&&!enemy){
      box(holster,webbing,-.071,-.008,.024,.078,.124,.124);
      box(holster,black,-.104,.01,.032,.053,.154,.089);
      box(holster,metal,-.132,.038,.041,.008,.02,.038);
      mergeMeshes(holster);
    }
    mergeMeshes(boot);legs.push({side,thigh,shin,boot,cargo,knee,kneeInset,holster});
  }
  const arms=createArmRig(root,{uniform,webbing:black,vest});
  const support=new THREE.Vector3(), hip=new THREE.Vector3(), ankle=new THREE.Vector3(), kneePoint=new THREE.Vector3();
  let gun=makeWeapon(weapon,attachments);root.add(gun);
  let idleTime=0,idleStart=0,idleNext=1.9,idleAction=Math.random()<.5?'scan':'radio',idlePlaying=false;
  let movement=0, gait=0, duck=0;
  const state={root,body:torso,gun,
    setWeapon(id,mods={}){root.remove(gun);disposeWeapon(gun);gun=makeWeapon(id,mods);root.add(gun);this.gun=gun;this.animate(0,idleTime);},
    animate(dt,time,walk=false,crouch=false,{aim=0,pitch=0,kick=0,reload=0}={}){
      duck=damp(duck,crouch?1:0,12,dt);
      movement=damp(movement,walk?1:0,11,dt);
      gait+=dt*(4+movement*5);
      const strideTime=gait, breath=Math.sin(time*1.7)*.004;
      let scan=0,radio=0;
      if(!combat) {
        idleTime+=dt;
        if(!idlePlaying&&idleTime>=idleNext){idleStart=idleTime;idlePlaying=true;}
        if(idlePlaying){
          const elapsed=idleTime-idleStart, duration=idleAction==='scan'?3.2:2.8;
          if(idleAction==='scan')scan=envelope(elapsed,.73,1.18,1.86)*-.81+envelope(elapsed-1.07,.82,1.31,2.12)*.66;
          else radio=envelope(elapsed,.78,1.82,duration);
          if(elapsed>=duration){idlePlaying=false;idleAction=idleAction==='scan'?'radio':'scan';idleNext=idleTime+2.2+Math.random()*1.8;}
        }
      }
      const shift=combat?0:Math.sin(idleTime*.72)*.025+scan*.027+radio*.017;
      const drop=duck*.46, twist=combat?-.11+aim*.07:scan*.19+radio*.065-.035;
      torso.rotation.set(duck*.18+movement*.07,twist,Math.sin(strideTime)*movement*.021-shift*.55,'YXZ');
      torso.position.set(shift,breath-drop+Math.abs(Math.sin(strideTime))*movement*.014,-.92*Math.sin(torso.rotation.x)-duck*.082);
      torso.updateMatrix();
      if(combat) {
        headPivot.rotation.set(-THREE.MathUtils.clamp(pitch,-.65,.65)*.59+aim*.11,-twist*.8,aim*-.075);
        const raise=gun.userData.sidearm?.92:.22+aim*.78;
        gun.rotation.set(THREE.MathUtils.clamp(pitch,-.62,.62)-.16*(1-raise)+kick*.85,Math.PI+(1-raise)*.065, -.065*(1-raise),'YXZ');
        support.set(gun.userData.sidearm?-.07:-.136+aim*.040,1.327+raise*.182,gun.userData.sidearm?.417:.121);
        support.applyMatrix4(torso.matrix);
        if(gun.userData.sidearm)gun.position.copy(support);
        else gun.position.copy(support).sub(kneePoint.copy(gun.userData.stock).applyQuaternion(gun.quaternion));
        gun.position.z-=kick*.55;
        gun.position.y-=reload*.16;
        gun.rotateZ(reload*.48);
      } else {
        headPivot.rotation.set(.025+radio*.081+Math.cos(idleTime*.5)*.015,scan*.58+radio*.15-.09,radio*.10);
        gun.rotation.set(-.50+radio*.05+Math.sin(idleTime*1.7)*.014,Math.PI+1.16+scan*.08,-.13+shift*.6,'YXZ');
        support.set(-.126,1.153+radio*.027,.274).applyMatrix4(torso.matrix);
        gun.position.copy(support).sub(kneePoint.copy(gun.userData.rightGrip).applyQuaternion(gun.quaternion));
      }
      for(const l of legs){
        const phase=strideTime+(l.side<0?Math.PI:0),stride=Math.sin(phase)*.23*movement,raise=Math.max(0,Math.cos(phase))*.10*movement;
        hip.set(l.side*.112+shift,.88+breath-drop,-duck*.14);
        ankle.set(l.side*(.162-.035*movement),.075+raise,stride+(l.side<0?-.05:.105));
        kneePoint.copy(hip).lerp(ankle,.53);kneePoint.z+=.054+duck*.26+Math.abs(stride)*.17;
        l.thigh.set(hip,kneePoint);l.thigh.mesh.scale.y=hip.distanceTo(kneePoint)/.42;
        l.shin.set(kneePoint,ankle);l.shin.mesh.scale.y=kneePoint.distanceTo(ankle)/.39;
        l.boot.position.copy(ankle);l.boot.position.y-=.06;l.boot.rotation.set(-stride*.48,l.side*.15,0);
        l.cargo.position.copy(hip).lerp(kneePoint,.43);l.cargo.position.x+=l.side*.092;l.cargo.quaternion.copy(l.thigh.mesh.quaternion);
        l.holster.position.copy(hip).lerp(kneePoint,.35);l.holster.quaternion.copy(l.thigh.mesh.quaternion);
        l.knee.position.copy(kneePoint);l.knee.position.z+=.069;l.knee.position.y+=.015;
        l.kneeInset.position.copy(l.knee.position);l.kneeInset.position.z+=.018;
      }
      arms.update(gun,torso,{free:combat?0:1,radio});
    }
  };
  mergeMeshes(torso,false);
  state.animate(0,0,false);
  return state;
}
