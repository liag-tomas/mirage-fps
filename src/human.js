import { THREE, mat, box, cylinder, textTexture, makeWeapon, mergeMeshes, disposeWeapon, damp } from './rendering.js';

// A purpose-built human rig: cloth silhouettes, a shaped face, individual fingers,
// articulated elbows/knees and field equipment. No capsule limbs or robot shell.
const down=new THREE.Vector3(0,-1,0);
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
function shape(rings,segments=16,folds=0){
  const positions=[],uvs=[],indices=[];
  for(let y=0;y<rings.length;y++){
    const [height,width,depth,offset=0]=rings[y];
    for(let j=0;j<=segments;j++){const a=j/segments*Math.PI*2,r=1+Math.sin(j*3.2+y*2)*folds;positions.push(Math.cos(a)*width*r,height,Math.sin(a)*depth*r+offset);uvs.push(j/segments,y/(rings.length-1));}
  }
  const ascending=rings.at(-1)[0]>rings[0][0];
  for(let y=0;y<rings.length-1;y++)for(let j=0;j<segments;j++){const i=y*(segments+1)+j;if(ascending)indices.push(i,i+segments+2,i+1,i,i+segments+1,i+segments+2);else indices.push(i,i+1,i+segments+2,i,i+segments+2,i+segments+1);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);g.computeVertexNormals();return g;
}
function piece(parent,geometry,material,x=0,y=0,z=0){const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
function ellipsoid(parent,material,x,y,z,w,h,d){const mesh=piece(parent,new THREE.SphereGeometry(1,16,12),material,x,y,z);mesh.scale.set(w,h,d);return mesh;}
function segment(parent,geometry,material){const mesh=piece(parent,geometry,material);return {mesh,set(a,b){mesh.position.copy(a);mesh.quaternion.setFromUnitVectors(down,b.clone().sub(a).normalize());}};}

export function createOperator({weapon='m4a1',enemy=false,attachments={}}={}){
  const {camo,fabric}=clothTextures(),root=new THREE.Group(),torso=new THREE.Group(),headGroup=new THREE.Group();root.add(torso);torso.add(headGroup);
  const uniform=mat(enemy?'#a79e82':'#c8c4a3',.97);uniform.map=camo;
  const vest=mat(enemy?'#807958':'#777d58',.96);vest.map=fabric;
  const webbing=mat('#555e40',.98),edge=mat('#a6a07a',.94),black=mat('#282d24',.83),skin=mat(enemy?'#956f4f':'#b38a66',.94),beard=mat('#3d372a',1),eyes=mat('#2e3027',.42),white=mat('#b7b29b',.9),metal=mat('#52594b',.5,.45);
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
  }
  box(torso,vest,.105,1.346,.182,.15,.09,.045);
  box(torso,webbing,.105,1.348,.207,.15,.014,.007);
  const patch=new THREE.Mesh(new THREE.PlaneGeometry(.115,.042),new THREE.MeshStandardMaterial({map:textTexture(enemy?'ATLAS':'GPE','#d6dbb9','#3d4a32',256,96),roughness:1}));patch.position.set(-.10,1.353,.181);torso.add(patch);
  const radio=box(torso,black,-.155,1.395,.197,.057,.11,.044);cylinder(torso,black,-.16,1.50,.197,.004,.12,6);
  // Belt, utility pouches and an actual pistol holster at the thigh.
  box(torso,webbing,0,.987,.014,.34,.065,.245);box(torso,metal,0,.987,.147,.048,.043,.012);
  box(torso,vest,-.225,.97,-.015,.10,.14,.12);box(torso,vest,.22,.98,-.04,.11,.12,.13);
  box(root,webbing,.201,.75,.027,.07,.21,.11);box(root,black,.212,.81,.025,.055,.17,.08);box(root,edge,.20,.71,.09,.06,.04,.018);
  // Neck, face and boonie-style ballistic helmet retain a visibly human head.
  cylinder(headGroup,skin,0,1.535,0,.052,.11,16);
  piece(headGroup,shape([[1.57,.046,.052,.015],[1.60,.073,.068,.012],[1.65,.092,.081,0],[1.72,.101,.085,-.003],[1.78,.092,.077,-.006],[1.805,.060,.054,-.007],[1.82,.005,.005]],28,.003),skin);
  for(const s of[-1,1]){
    ellipsoid(headGroup,skin,s*.1,1.697,-.005,.019,.035,.015);
    ellipsoid(headGroup,white,s*.04,1.710,.076,.024,.008,.008);
    ellipsoid(headGroup,eyes,s*.038,1.710,.083,.006,.007,.0035);
    const eyebrow=box(headGroup,beard,s*.039,1.726,.080,.052,.009,.008);eyebrow.rotation.z=s*.10;
    ellipsoid(headGroup,skin,s*.043,1.681,.072,.043,.025,.018);
  }
  ellipsoid(headGroup,skin,0,1.687,.088,.018,.034,.020);ellipsoid(headGroup,skin,0,1.669,.106,.024,.012,.014);
  box(headGroup,beard,0,1.625,.083,.055,.004,.006);
  // The beard follows the jaw rather than replacing it with a single primitive.
  const beardGeo=shape([[1.584,.047,.034,.052],[1.602,.067,.032,.052],[1.635,.073,.021,.059],[1.653,.063,.012,.070]],24,.05);
  piece(headGroup,beardGeo,beard);
  for(const s of[-1,1]){const moustache=ellipsoid(headGroup,beard,s*.022,1.648,.094,.027,.007,.009);moustache.rotation.z=-s*.14;}
  ellipsoid(headGroup,skin,0,1.627,.095,.020,.004,.005);
  const helmet=piece(headGroup,new THREE.SphereGeometry(.12,24,14,0,Math.PI*2,0,Math.PI*.52),uniform,0,1.765,-.008);helmet.scale.set(1.03,.75,1.07);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.122,.008,5,30),webbing);rim.rotation.x=Math.PI/2;rim.position.set(0,1.763,-.008);rim.scale.y=1.06;headGroup.add(rim);
  box(headGroup,webbing,0,1.774,.118,.073,.057,.012);box(headGroup,black,0,1.805,.133,.051,.053,.023);box(headGroup,metal,0,1.83,.132,.046,.017,.03);
  // Raised night vision, side headset and boom microphone.
  for(const s of[-1,1]){
    box(headGroup,black,s*.026,1.847,.113,.038,.04,.073);
    const lens=cylinder(headGroup,mat('#455f45',.24,.4),s*.026,1.87,.093,.013,.025,10);lens.rotation.x=Math.PI/2;
    box(headGroup,webbing,s*.116,1.77,-.016,.022,.025,.12);
    ellipsoid(headGroup,black,s*.116,1.704,-.012,.023,.048,.043);
    box(headGroup,vest,s*.135,1.713,-.011,.018,.059,.050);
    const chinstrap=box(headGroup,webbing,s*.09,1.651,.002,.012,.105,.012);chinstrap.rotation.z=-s*.25;
  }
  const mic=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-.12,1.69,.01),new THREE.Vector3(-.12,1.64,.09),new THREE.Vector3(-.049,1.635,.119)]),10,.004,5,false),black);headGroup.add(mic);ellipsoid(headGroup,black,-.045,1.635,.119,.014,.007,.007);
  const scarf=piece(headGroup,new THREE.TorusGeometry(.069,.018,6,20),vest,0,1.525,0);scarf.rotation.x=Math.PI/2;
  // Human legs are built with multiple shaped cross sections for fabric folds.
  const upperLegGeo=shape([[0,.102,.10],[-.08,.11,.103],[-.23,.096,.087],[-.34,.077,.077],[-.43,.072,.069]],14,.04);
  const lowerLegGeo=shape([[0,.073,.075],[-.07,.077,.075],[-.20,.069,.065],[-.31,.058,.057],[-.39,.055,.052]],14,.045);
  const legs=[];
  for(const side of[-1,1]){
    const thigh=segment(root,upperLegGeo,uniform),shin=segment(root,lowerLegGeo,uniform),boot=new THREE.Group();root.add(boot);
    const foot=piece(boot,shape([[0,.065,.118,.026],[.035,.071,.13,.025],[.09,.064,.106,.005],[.16,.055,.06,-.022]],16,.025),black);foot.position.y=-.015;
    box(boot,webbing,0,.025,.028,.134,.025,.252);for(let n=0;n<4;n++)box(boot,edge,0,.099,-.006+n*.018,.052,.007,.006);
    const cargo=box(root,uniform,0,0,0,.075,.17,.13),knee=box(root,webbing,0,0,0,.12,.14,.032),kneeInset=box(root,vest,0,0,0,.089,.10,.021);
    mergeMeshes(boot);legs.push({side,thigh,shin,boot,cargo,knee,kneeInset});
  }
  const sleeveGeo=shape([[0,.075,.073],[-.05,.084,.078],[-.15,.075,.07],[-.23,.065,.06],[-.29,.057,.055]],14,.035);
  const forearmGeo=shape([[0,.06,.056],[-.04,.066,.059],[-.14,.057,.052],[-.23,.043,.043],[-.265,.04,.04]],14,.035);
  const arms=[];
  for(const side of[-1,1]){
    const upper=segment(root,sleeveGeo,uniform),fore=segment(root,forearmGeo,uniform),hand=new THREE.Group();root.add(hand);
    box(hand,vest,0,-.025,0,.079,.085,.047);
    box(hand,black,0,-.025,.026,.061,.059,.009);
    for(let f=0;f<4;f++){
      const finger=new THREE.Group();finger.position.set(-.028+f*.018,-.066,.003);hand.add(finger);
      const p=piece(finger,new THREE.CylinderGeometry(.008,.008,.035,7),vest,0,-.014,.005);p.rotation.x=-.35;
      const tip=piece(finger,new THREE.CylinderGeometry(.007,.008,.024,7),vest,0,-.033,.023);tip.rotation.x=-1.1;
    }
    const thumb=box(hand,vest,side*.045,-.015,-.008,.024,.044,.025);thumb.rotation.z=side*.5;
    const elbowPad=box(root,webbing,0,0,0,.085,.09,.025);
    mergeMeshes(hand);arms.push({side,upper,fore,hand,elbowPad});
  }
  let gun=makeWeapon(weapon,attachments);root.add(gun);
  const configureGun=()=>{gun.position.set(enemy?.105:.13,enemy?1.34:1.18,enemy?.17:.30);gun.rotation.set(enemy?0:.06,enemy?Math.PI:Math.PI/2,enemy?0:-.15);};configureGun();
  const state={root,body:torso,gun,bones:{},idleVariant:0,
    setWeapon(id,mods={}){root.remove(gun);disposeWeapon(gun);gun=makeWeapon(id,mods);configureGun();root.add(gun);this.gun=gun;},
    animate(dt,time,walk=false,crouch=false){
      this.crouch=damp(this.crouch||0,crouch?1:0,12,dt);
      const drop=this.crouch*.32,movement=walk?1:0,breath=Math.sin(time*1.7)*.005;
      torso.position.y=breath-drop+(walk?Math.abs(Math.sin(time*5))*.009:0);
      torso.rotation.z=Math.sin(time*(walk?5:.65))*(walk?.018:.007);
      const check=this.idleVariant===1&&!walk&&!enemy?(Math.sin(time*.6)*.5+.5):0;
      headGroup.rotation.y=Math.sin(time*.35)*.045+check*.11;headGroup.rotation.x=check*.055;
      configureGun();gun.position.y+=breath-drop+check*.022;gun.rotation.z+=Math.sin(time*.7)*.009+check*.04;gun.updateMatrix();
      for(const l of legs){
        const phase=time*6+(l.side<0?Math.PI:0),stride=Math.sin(phase)*.25*movement,raise=Math.max(0,Math.cos(phase))*.11*movement;
        const hip=new THREE.Vector3(l.side*.112,.88+breath-drop,0),ankle=new THREE.Vector3(l.side*(walk?.12:.145),.075+raise,stride+(l.side<0?-.03:.04));
        const middle=hip.clone().add(ankle).multiplyScalar(.5);middle.z+=.045+this.crouch*.25+Math.abs(stride)*.25;middle.y+=.005;
        l.thigh.set(hip,middle);l.shin.set(middle,ankle);l.boot.position.copy(ankle);l.boot.position.y-=.06;l.boot.rotation.x=-stride*.5;
        l.cargo.position.copy(hip.clone().lerp(middle,.45)).add(new THREE.Vector3(l.side*.095,0,.005));l.cargo.quaternion.copy(l.thigh.mesh.quaternion);
        l.knee.position.copy(middle).add(new THREE.Vector3(0,.015,.071));l.kneeInset.position.copy(middle).add(new THREE.Vector3(0,.015,.091));
      }
      for(const arm of arms){
        const s=arm.side,start=new THREE.Vector3(s*.226,1.44+breath-drop,0);
        const target=s>0?new THREE.Vector3(0,-.12,.13):new THREE.Vector3(-.027,-.055,-.30);target.applyMatrix4(gun.matrix);
        const vector=target.clone().sub(start),length=Math.min(.54,vector.length()),dir=vector.normalize();
        const bend=new THREE.Vector3(s*.65,-.6,-.4);bend.addScaledVector(dir,-bend.dot(dir)).normalize();
        const along=(.29*.29-.265*.265+length*length)/(2*length),height=Math.sqrt(Math.max(0,.29*.29-along*along));
        const elbow=start.clone().addScaledVector(dir,along).addScaledVector(bend,height);
        arm.upper.set(start,elbow);arm.fore.set(elbow,target);arm.hand.position.copy(target);arm.hand.rotation.set(.35,enemy?Math.PI:s>0?-1.1:1.2,s>0?.4:-.5);
        arm.elbowPad.position.copy(elbow).add(new THREE.Vector3(0,0,-.053));
      }
    }
  };
  mergeMeshes(torso,false);mergeMeshes(headGroup);
  state.animate(0,0,false);
  return state;
}
