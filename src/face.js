import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { THREE } from './rendering.js';

const faceMesh = new URL('./assets/face/head.glb',import.meta.url).href;
const faceColor = new URL('./assets/face/skin.jpg',import.meta.url).href;
const faceNormal = new URL('./assets/face/skin-normal.jpg',import.meta.url).href;
let headAsset;

export function loadOperatorHead() {
  if(!headAsset) {
    const textures = new THREE.TextureLoader();
    headAsset = Promise.all([new GLTFLoader().loadAsync(faceMesh),textures.loadAsync(faceColor),textures.loadAsync(faceNormal)])
      .then(([gltf,albedo,normalMap])=>{
        const geometry = gltf.scene.getObjectByName('LeePerrySmith').geometry;
        const positions = geometry.getAttribute('position');
        const indices = geometry.index.array;
        const head = [];
        for(let triangle=0;triangle<indices.length;triangle+=3) {
          const vertices = indices.subarray(triangle,triangle+3);
          if(vertices.every(vertex=>positions.getY(vertex)>-1.24)) head.push(...vertices);
        }
        geometry.setIndex(new THREE.Uint16BufferAttribute(head,1));
        geometry.scale(.049,.051,.049).translate(.004,1.626,-.023);
        for(let i=0;i<positions.count;i++) {
          const taper=THREE.MathUtils.smoothstep(positions.getY(i),1.555,1.608);
          positions.setX(i,positions.getX(i)*(.76+.24*taper));
          const y=positions.getY(i),z=positions.getZ(i);
          const covered=THREE.MathUtils.smoothstep(y,1.646,1.678)*(1-THREE.MathUtils.smoothstep(y,1.702,1.732));
          positions.setZ(i,THREE.MathUtils.lerp(-.022,z,.69+.31*taper)-.012*covered*THREE.MathUtils.smoothstep(z,.062,.103));
        }
        positions.needsUpdate=true;
        albedo.colorSpace=THREE.SRGBColorSpace;
        albedo.anisotropy=4;
        normalMap.anisotropy=4;
        const material=new THREE.MeshStandardMaterial({color:'#ddcbb8',map:albedo,normalMap,normalScale:new THREE.Vector2(.57,.57),roughness:.83,envMapIntensity:.32});
        return {geometry,material};
      }).catch(error=>{console.warn('Operator head could not load',error);return null;});
  }
  return headAsset;
}
