import { THREE, disposeWeapon } from './rendering.js';
import { makeWeapon, weaponAppearanceKey } from './weapons.js';

// The equipment card is a photograph of the equipped mesh, including its attachments.
// A single offscreen target shares the game's WebGL context. Only a new loadout is drawn.
export function createWeaponPortraits(renderer, environment) {
  const width=544, height=206, aspect=width/height;
  const scene=new THREE.Scene();
  scene.environment=environment;scene.environmentIntensity=.95;
  scene.add(new THREE.HemisphereLight('#f0f3ff','#74786f',2.3));
  const key=new THREE.DirectionalLight('#f7f4ec',3);
  key.position.set(-3,4,-1);scene.add(key);
  const rim=new THREE.DirectionalLight('#cbddf3',4.2);
  rim.position.set(2,3,1);scene.add(rim);
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,10);
  camera.position.set(-3,.24,-.22);
  camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const target=new THREE.WebGLRenderTarget(width,height,{samples:Math.min(4,renderer.capabilities.maxSamples)});
  const pixels=new Uint8Array(width*height*4);
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const context=canvas.getContext('2d'), image=context.createImageData(width,height);
  const srgb=Uint8Array.from({length:256},(_,i)=>Math.round(255*THREE.ColorManagement.workingToColorSpace(
    new THREE.Color(i/255,0,0),THREE.SRGBColorSpace).r));
  const cache=new Map();
  return function portrait(id, mods={}) {
    const signature=weaponAppearanceKey(id,mods);
    if(cache.has(signature))return cache.get(signature);
    const gun=makeWeapon(id,mods);
    gun.position.copy(gun.userData.center).negate();
    scene.add(gun);
    gun.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(gun.children[0],true).applyMatrix4(camera.matrixWorldInverse);
    const half=Math.max((bounds.max.y-bounds.min.y)/2,(bounds.max.x-bounds.min.x)/(2*aspect))*1.075;
    const cx=(bounds.max.x+bounds.min.x)/2, cy=(bounds.max.y+bounds.min.y)/2;
    camera.left=cx-half*aspect;camera.right=cx+half*aspect;camera.bottom=cy-half;camera.top=cy+half;
    camera.updateProjectionMatrix();
    const previousTarget=renderer.getRenderTarget(), previousAlpha=renderer.getClearAlpha();
    const previousColor=renderer.getClearColor(new THREE.Color());
    try {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0,0);
      renderer.render(scene,camera);
      renderer.readRenderTargetPixels(target,0,0,width,height,pixels);
    } finally {
      renderer.setRenderTarget(previousTarget);renderer.setClearColor(previousColor,previousAlpha);
      scene.remove(gun);disposeWeapon(gun);
    }
    for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
      const src=((height-y-1)*width+x)*4, dst=(y*width+x)*4, alpha=pixels[src+3];
      for(let c=0;c<3;c++) image.data[dst+c]=alpha?srgb[Math.min(255,Math.round(pixels[src+c]*255/alpha))]:0;
      image.data[dst+3]=alpha;
    }
    context.putImageData(image,0,0);
    const url=canvas.toDataURL('image/png');
    if(cache.size>=20)cache.delete(cache.keys().next().value);
    cache.set(signature,url);
    return url;
  };
}
