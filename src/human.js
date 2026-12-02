import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { THREE, mat, box, cylinder, textTexture, mergeMeshes, disposeWeapon, damp } from './rendering.js';
import { makeWeapon, weaponAppearanceKey } from './weapons.js';
import { createArmRig, piece, segment, shape } from './arms.js';
import { loadOperatorHead } from './face.js';
import { dressHead, dressCarrier } from './operator-gear.js';
import { createLobbyTrousers, dressLobbyBoot } from './operator-lower-body.js';
import { createMagazineAnimation } from './combat-view.js';
import { loadViperArt, viperUniform } from './viper-art.js';

let textures, enemyHeadgear;
function clothTextures(){
  if(textures)return textures;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const c=canvas.getContext('2d');
  c.fillStyle='#898774';c.fillRect(0,0,512,512);
  const colors=['#586453','#a9a18b','#737860','#a3957b','#535b4e'];
  let seed=817;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<620;i++){
    c.fillStyle=colors[i%colors.length];
    const x=rand()*512, y=rand()*512, size=i<170?18:9;
    c.beginPath();c.moveTo(x+size,y);
    for(let k=1;k<=7;k++){
      const a=k/7*Math.PI*2, r=size*(.35+rand());
      c.quadraticCurveTo(x+Math.cos(a-.32)*r*1.6,y+Math.sin(a-.32)*r,
        x+Math.cos(a)*r*1.55,y+Math.sin(a)*r*.70);
    }
    c.fill();
  }
  for(let i=0;i<18000;i++){c.fillStyle=rand()>.5?'rgba(235,222,175,.05)':'rgba(10,20,12,.06)';c.fillRect(rand()*512,rand()*512,1,1);}
  const camo=new THREE.CanvasTexture(canvas);camo.colorSpace=THREE.SRGBColorSpace;camo.wrapS=camo.wrapT=THREE.RepeatWrapping;camo.anisotropy=4;
  const fabricCanvas=document.createElement('canvas');fabricCanvas.width=fabricCanvas.height=128;const f=fabricCanvas.getContext('2d');f.fillStyle='#ada080';f.fillRect(0,0,128,128);
  for(let i=0;i<128;i+=2){f.fillStyle='rgba(255,255,255,.05)';f.fillRect(i,0,1,128);f.fillStyle='rgba(0,0,0,.05)';f.fillRect(0,i,128,1);}
  const fabric=new THREE.CanvasTexture(fabricCanvas);fabric.colorSpace=THREE.SRGBColorSpace;fabric.wrapS=fabric.wrapT=THREE.RepeatWrapping;fabric.repeat.set(3,3);textures={camo,fabric};return textures;
}
export function createFirstPersonArms(parent) {
  const outfit=viperUniform();
  const uniform=outfit??mat('#b3ae90',.94);
  if(!outfit)uniform.map=clothTextures().camo;
  const webbing=mat(outfit?'#444841':'#645d49',.91),vest=mat(outfit?'#51594f':'#514e40',.85);
  return createArmRig(parent,{uniform,webbing,vest},true);
}

const smooth=THREE.MathUtils.smoothstep;

export async function makeSoldier(options={}) {
  if(options.enemy)return createOperator(options);
  const outfit=await loadViperArt();
  if(outfit)return createOperator({...options,outfit});
  return createOperator({...options,face:await loadOperatorHead()});
}

export function createOperator({weapon='m4a1',enemy=false,combat=enemy,attachments={},face=null,outfit=null}={}){
  const {camo,fabric}=clothTextures(),root=new THREE.Group(),torso=new THREE.Group(),headPivot=new THREE.Group(),headGroup=new THREE.Group();
  root.add(torso);torso.add(headPivot);headPivot.add(headGroup);
  headPivot.name='Head';headPivot.position.y=outfit?1.492:1.506;headGroup.position.y=-1.565;
  headGroup.updateMatrix();
  const uniform=outfit?.uniform??mat(enemy?'#a79e82':'#b9b9a6',.97);
  if(!outfit)uniform.map=camo;
  const vest=mat(enemy?'#807958':'#69715e',.96);vest.map=fabric;
  const webbing=mat('#424936',.98),edge=mat('#99936e',.94),black=mat('#242923',.83),skin=mat(enemy?'#916a51':'#b09076',.94),metal=mat('#52594b',.5,.45);
  if(outfit)outfit.attach('carrier',torso);
  else dressBasicUniform(torso,{enemy,uniform,vest,webbing,edge,black,metal,fabric});
  if(outfit)outfit.attach('head',headGroup);
  else if(enemy&&enemyHeadgear)headGroup.add(enemyHeadgear.clone());
  else {
    const gear=new THREE.Group();
    dressHead(gear,face,{uniform,webbing,black,metal,skin,fabric});
    mergeMeshes(gear);headGroup.add(gear);
    if(enemy)enemyHeadgear=gear;
  }
  if(face&&!outfit)piece(headGroup,face.geometry,face.material).receiveShadow=false;
  const trousers=(outfit||!combat&&!enemy)?createLobbyTrousers(root,uniform,Boolean(outfit)):null;
  const upperLegGeo=trousers?null:shape([[0,.102,.10],[-.08,.11,.103],[-.23,.096,.087],[-.34,.077,.077],[-.43,.072,.069]],14,.04);
  const lowerLegGeo=trousers?null:shape([[0,.073,.075],[-.07,.077,.075],[-.20,.069,.065],[-.31,.058,.057],[-.39,.055,.052]],14,.045);
  const cargoGeometry=trousers&&!outfit?new RoundedBoxGeometry(.069,.151,.116,2,.015):null;
  if(cargoGeometry){
    const uv=cargoGeometry.getAttribute('uv');
    for(let i=0;i<uv.count;i++)uv.setXY(i,.35+uv.getX(i)*.27,.24+uv.getY(i)*.29);
  }
  const legs=[];
  for(const side of [-1,1]){
    const suffix=side<0?'_l':'_r';
    const thigh=upperLegGeo&&segment(root,upperLegGeo,uniform),shin=lowerLegGeo&&segment(root,lowerLegGeo,uniform);
    const boot=new THREE.Group();root.add(boot);
    if(outfit)outfit.attach('boot'+suffix,boot);
    else if(trousers)dressLobbyBoot(boot,side);
    else{
      const foot=piece(boot,shape([[0,.065,.118,.026],[.035,.071,.13,.025],[.09,.064,.106,.005],[.16,.055,.06,-.022]],16,.025),black);foot.position.y=-.015;
      box(boot,webbing,0,.025,.028,.134,.025,.252);
      for(let n=0;n<4;n++)box(boot,edge,0,.099,-.006+n*.018,.052,.007,.006);
    }
    const cargo=outfit?outfit.attach('cargo'+suffix,root):cargoGeometry?piece(root,cargoGeometry,uniform):box(root,uniform,0,0,0,.075,.17,.13);
    const knee=outfit?outfit.attach('knee'+suffix,root):box(root,webbing,0,0,0,.12,.14,.032);
    const kneeInset=outfit?null:box(root,vest,0,0,0,.089,.10,.021);
    let holster=null;
    if(side===-1&&!enemy&&!outfit){
      holster=new THREE.Group();root.add(holster);
      box(holster,webbing,-.071,-.008,.024,.078,.124,.124);
      box(holster,black,-.104,.01,.032,.053,.154,.089);
      box(holster,metal,-.132,.038,.041,.008,.02,.038);
      mergeMeshes(holster);
    }
    if(!outfit)mergeMeshes(boot);
    legs.push({side,thigh,shin,boot,cargo,knee,kneeInset,holster});
  }
  const gloveFabric=mat(outfit?'#424843':enemy?'#49493b':'#716952',.93);
  const arms=createArmRig(root,{uniform,webbing:gloveFabric,vest,armholes:outfit?.armholes},false,!enemy);
  const headMatrix=new THREE.Matrix4();
  const support=new THREE.Vector3(),hip=new THREE.Vector3(),ankle=new THREE.Vector3(),kneePoint=new THREE.Vector3(),kneeOffset=new THREE.Vector3();
  let gun=makeWeapon(weapon,attachments);root.add(gun);
  let animateMagazine=combat&&!enemy?createMagazineAnimation(gun):null;
  let appearance=weaponAppearanceKey(weapon,attachments);
  let idleTime=0,idleStart=0,idleNext=1.65,idleAction=Math.random()<.5?'scan':'radio',idlePlaying=false;
  let scanDirection=Math.random()<.5?-1:1;
  let movement=0,gait=0,duck=0;
  const state={root,body:torso,gun,
    setWeapon(id,mods={}){
      const next=weaponAppearanceKey(id,mods);
      if(next===appearance)return;
      const replacement=makeWeapon(id,mods);
      root.remove(gun);disposeWeapon(gun);
      gun=replacement;root.add(gun);this.gun=gun;appearance=next;
      if(animateMagazine)animateMagazine=createMagazineAnimation(gun);
      this.animate(0,idleTime);
    },
    animate(dt,time,walk=false,crouch=false,{aim=0,pitch=0,kick=0,reload=0,reloadProgress=0}={}){
      duck=damp(duck,crouch?1:0,12,dt);
      movement=damp(movement,walk?1:0,11,dt);
      gait+=dt*(4+movement*5);
      const strideTime=gait, breath=Math.sin(time*1.7)*.004;
      let scan=0,radio=0,handTravel=0;
      if(!combat) {
        idleTime+=dt;
        if(!idlePlaying&&idleTime>=idleNext){idleStart=idleTime;idlePlaying=true;}
        if(idlePlaying){
          const elapsed=idleTime-idleStart, duration=idleAction==='scan'?4.75:3.78;
          if(idleAction==='scan'){
            const first=smooth(elapsed,0,.85);
            const across=smooth(elapsed,1.48,2.98);
            const settle=smooth(elapsed,3.69,duration);
            scan=scanDirection*(first-2*across+settle);
          } else {
            handTravel=THREE.MathUtils.clamp(Math.min(elapsed/1.32,(duration-elapsed)/1.56),0,1);
            radio=smooth(handTravel,0,1);
          }
          if(elapsed>=duration){
            if(idleAction==='scan')scanDirection*=-1;
            idlePlaying=false;idleAction=idleAction==='scan'?'radio':'scan';
            idleNext=idleTime+1.5+Math.random()*1.1;
          }
        }
      }
      const shift=combat?0:Math.sin(idleTime*.72)*.025+scan*.027+radio*.017;
      const drop=duck*.46, twist=combat?-.47+aim*.035:scan*.12+radio*.035;
      torso.rotation.set(duck*.18+movement*.07,twist,Math.sin(strideTime)*movement*.021-shift*.55,'YXZ');
      torso.position.set(shift,breath-drop+Math.abs(Math.sin(strideTime))*movement*.014,-.92*Math.sin(torso.rotation.x)-duck*.082);
      torso.updateMatrix();
      if(combat) {
        headPivot.rotation.set(-THREE.MathUtils.clamp(pitch,-.65,.65)*.59+aim*.11,-twist*.8,aim*-.075);
        const raise=gun.userData.sidearm?.92:.22+aim*.78;
        gun.rotation.set(THREE.MathUtils.clamp(pitch,-.62,.62)-.16*(1-raise)+kick*.85,Math.PI+(1-raise)*.065, -.065*(1-raise),'YXZ');
        // The rear shoulder sits behind the forward shoulder. Keep the stock on
        // that shoulder so the supporting arm can bend while holding the fore-end.
        support.set(gun.userData.sidearm?-.055:-.133+aim*.026,1.338+raise*.165,gun.userData.sidearm?.40:.014);
        support.applyMatrix4(torso.matrix);
        if(gun.userData.sidearm)gun.position.copy(support);
        else gun.position.copy(support).sub(kneePoint.copy(gun.userData.stock).applyQuaternion(gun.quaternion));
        gun.position.z-=kick*.55;
        gun.position.y-=reload*.16;
        gun.rotateZ(reload*.48);
      } else {
        headPivot.rotation.set(.015+radio*.045+Math.cos(idleTime*.5)*.012,scan*.78+radio*.035,radio*-.045,'YXZ');
        gun.rotation.set(-.67-radio*.06+Math.sin(idleTime*1.7)*.011,Math.PI+1.24+scan*.045,-.08+shift*.35,'YXZ');
        support.set(-.111,1.252-radio*.019,.228).applyMatrix4(torso.matrix);
        gun.position.copy(support).sub(kneePoint.copy(gun.userData.rightGrip).applyQuaternion(gun.quaternion));
      }
      for(const l of legs){
        const phase=strideTime+(l.side<0?Math.PI:0),stride=Math.sin(phase)*.23*movement,raise=Math.max(0,Math.cos(phase))*.10*movement;
        hip.set(l.side*.112+shift,.88+breath-drop,-duck*.14);
        ankle.set(l.side*(.162-.035*movement),.075+raise,stride+(l.side<0?-.05:.105));
        kneePoint.copy(hip).lerp(ankle,.53);kneePoint.z+=.054+duck*.26+Math.abs(stride)*.17;
        l.boot.position.copy(ankle);l.boot.position.y-=.06;l.boot.rotation.set(-stride*.48,l.side*.15,0);
        let thighRotation, kneeRotation;
        if (trousers) {
          ({thighRotation,kneeRotation}=trousers.poseLeg(l.side,hip,kneePoint,l.boot));
        } else {
          l.thigh.set(hip,kneePoint);l.thigh.mesh.scale.y=hip.distanceTo(kneePoint)/.42;
          l.shin.set(kneePoint,ankle);l.shin.mesh.scale.y=kneePoint.distanceTo(ankle)/.39;
          thighRotation = l.thigh.mesh.quaternion;
        }
        l.cargo.position.copy(hip).lerp(kneePoint,.43);l.cargo.position.x+=l.side*.092;l.cargo.quaternion.copy(thighRotation);
        if(l.holster){l.holster.position.copy(hip).lerp(kneePoint,.35);l.holster.quaternion.copy(thighRotation);}
        if(outfit){
          l.knee.quaternion.copy(kneeRotation);
          l.knee.position.copy(kneePoint).add(kneeOffset.set(0,.008,.062-.007*duck).applyQuaternion(kneeRotation));
        }else{
          l.knee.position.copy(kneePoint);l.knee.position.z+=.069;l.knee.position.y+=.015;
          l.kneeInset.position.copy(l.knee.position);l.kneeInset.position.z+=.018;
        }
      }
      trousers?.poseWaist(torso.matrix, shift, breath - drop, -duck * .14);
      headPivot.updateMatrix();
      headMatrix.multiplyMatrices(torso.matrix,headPivot.matrix).multiply(headGroup.matrix);
      arms.update(gun,torso,{radio:handTravel,headMatrix,shouldered:combat&&!gun.userData.sidearm,combat,
        reloadHand:animateMagazine?.(reloadProgress)});
    }
  };
  mergeMeshes(torso,false);
  state.animate(0,0,false);
  return state;
}

function dressBasicUniform(torso,{enemy,uniform,vest,webbing,edge,black,metal,fabric}){
  piece(torso,shape([[.88,.13,.10],[.98,.16,.115],[1.12,.18,.115],[1.32,.215,.125],[1.43,.24,.105],[1.49,.19,.085],[1.52,.08,.065]],20,.035),uniform);
  piece(torso,shape([[1.06,.17,.13],[1.12,.19,.15],[1.34,.205,.153],[1.42,.16,.125]],16,.01),vest);
  // Backpack, shoulder webbing and hydration tube.
  if(enemy)box(torso,vest,0,1.28,-.18,.32,.39,.15);
  for(const s of[-1,1]){
    box(torso,webbing,s*.139,1.40,.13,.055,.23,.025);
    box(torso,edge,s*.139,1.46,.143,.043,.014,.009);
    const strap=box(torso,vest,s*.14,1.49,-.025,.055,.035,.26);strap.rotation.z=s*.12;
    box(torso,black,s*.14,1.405,.15,.048,.038,.014);
    box(torso,vest,s*.193,1.16,.055,.065,.15,.17);
    box(torso,webbing,s*.205,1.2,.145,.07,.025,.023);
  }
  for(let row=0;row<5;row++)for(let i=0;i<5;i++)box(torso,edge,-.152+i*.075,1.115+row*.049,.164,.058,.008,.009);
  dressCarrier(torso,{vest,webbing,edge,black,fabric},!enemy);
  box(torso,vest,.105,1.346,.182,.15,.09,.045);
  box(torso,webbing,.105,1.348,.207,.15,.014,.007);
  const patch=new THREE.Mesh(new THREE.PlaneGeometry(.115,.042),new THREE.MeshStandardMaterial({map:textTexture(enemy?'ATLAS':'GPE','#d6dbb9','#3d4a32',256,96),roughness:1}));patch.position.set(-.10,1.353,.181);torso.add(patch);
  box(torso,black,-.155,1.395,.197,.057,.11,.044);cylinder(torso,black,-.16,1.50,.197,.004,.12,6);
  box(torso,mat('#718251',.6),-.155,1.415,.221,.032,.017,.004);
  for(let rib=0;rib<4;rib++) box(torso,metal,-.155,1.384+rib*.006,.221,.029,.002,.004);
  const radioCable=new THREE.CatmullRomCurve3([[-.165,1.448,.211],[-.189,1.489,.155],[-.204,1.483,.087],[-.171,1.484,-.04],[-.111,1.554,-.082]].map(point=>new THREE.Vector3(...point)));
  piece(torso,new THREE.TubeGeometry(radioCable,24,.004,6,false),black);
}
