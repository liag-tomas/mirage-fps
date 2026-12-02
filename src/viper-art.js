import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { THREE, mat } from './rendering.js';
import garmentFit from './assets/viper/garment-fit.json' with { type:'json' };

const assetPath=new URL('./assets/viper/outfit.glb',import.meta.url).href;
const uniformPath=new URL('./assets/viper/uniform.png',import.meta.url).href;
const normalPath=new URL('./assets/viper/uniform-normal.png',import.meta.url).href;
const slots=['head','carrier','boot_l','boot_r','knee_l','knee_r','cargo_l','cargo_r'];
let pending,active;

export function loadViperArt(){
  if(!pending){
    const loader=new THREE.TextureLoader();
    pending=Promise.all([new GLTFLoader().loadAsync(assetPath),loader.loadAsync(uniformPath),loader.loadAsync(normalPath)])
      .then(([{scene},color,normal])=>{
        const parts=new Map(slots.map(slot=>[slot,scene.getObjectByName('Viper_'+slot)]));
        for(const [slot,part] of parts){
          if(!part)throw new Error(`Missing VIPER mesh: ${slot}`);
          part.traverse(mesh=>{
            if(!mesh.isMesh)return;
            mesh.castShadow=!mesh.material.transparent;
            mesh.receiveShadow=true;
          });
        }
        color.colorSpace=THREE.SRGBColorSpace;
        for(const texture of [color,normal]){
          texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
          texture.anisotropy=4;
        }
        const uniform=mat('#ffffff',.89);
        uniform.map=color;
        uniform.normalMap=normal;
        uniform.normalScale.set(.68,.68);
        active={
          uniform,
          armholes:garmentFit.armholes,
          attach(slot,parent){
            const attachment=new THREE.Group();
            attachment.add(parts.get(slot).clone());
            parent.add(attachment);
            return attachment;
          },
        };
        return active;
      }).catch(error=>{
        console.warn('VIPER outfit could not load',error);
        return null;
      });
  }
  return pending;
}

export function viperUniform(){
  return active?.uniform;
}
