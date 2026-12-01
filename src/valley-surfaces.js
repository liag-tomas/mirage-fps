import * as THREE from 'three';

const scanRoot = (import.meta.env?.BASE_URL || '/') + 'assets/valley/surfaces/';
const tileSize = 64;
const tau = Math.PI * 2;

// Repeatable patterns also give the first rendered frame a complete set of surfaces.
function grain(x, y) {
  let n = Math.imul(x + 1, 198491317) ^ Math.imul(y + 7, 6542989);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function pattern(kind, x, y) {
  const u = tau * x / tileSize, v = tau * y / tileSize;
  const grit = grain(x, y) - .5;
  const cloud = Math.sin(u + Math.cos(v * 2)) + .5 * Math.cos(3 * u - 2 * v);
  switch (kind) {
    case 'ground': return grit * 33 + cloud * 6 + (grit > .44 ? 19 : 0);
    case 'rock': return grit * 14 + 12 * Math.sin(v * 5 + cloud) + 6 * cloud;
    case 'wood': return grit * 8 + 13 * Math.sin(v * 7 + Math.sin(u) + cloud * .4);
    case 'canvas': return grit * 7 + 3 * Math.cos(v * 16) * Math.cos(u * 16);
    case 'concrete': return grit * 14 + cloud * 5;
    default: return grit * 8 + cloud * 3;
  }
}

function tile(kind, rgb, channel = 'color') {
  const size = channel === 'color' ? tileSize : 2;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4, delta = channel === 'color' ? pattern(kind, x, y) : 0;
    for (let c = 0; c < 3; c++) data[i + c] = rgb[c] + delta;
    data[i + 3] = 255;
  }

  // Node's headless geometry checks have no Image or HTML canvas implementation.
  const canvas = typeof Image !== 'undefined' && typeof globalThis.document?.createElementNS === 'function'
    ? document.createElement('canvas') : null;
  let texture;
  if (canvas) {
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const pixels = ctx.createImageData(size, size);
    pixels.data.set(data);
    ctx.putImageData(pixels, 0, 0);
    texture = new THREE.CanvasTexture(canvas);
  } else {
    texture = new THREE.DataTexture(new Uint8Array(data.buffer), size, size);
    texture.flipY = true;
  }
  texture.colorSpace = channel === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function scanned(kind, rgb, normalStrength) {
  const map = tile(kind, rgb);
  const normalMap = tile(kind, [128, 128, 255], 'normal');
  const roughnessMap = tile(kind, [216, 216, 216], 'roughness');
  if (!map.isDataTexture) {
    const loader = new THREE.ImageLoader();
    for (const [texture, filename] of [[map, 'color.webp'], [normalMap, 'normal.jpg'], [roughnessMap, 'roughness.webp']]) {
      loader.load(scanRoot + kind + '-' + filename, image => {
        // WebGL texture storage has a fixed size. Release the placeholder's
        // allocation while preserving the object shared by material clones.
        texture.dispose();
        texture.image = image;
        texture.needsUpdate = true;
      });
    }
  }
  return new THREE.MeshStandardMaterial({
    map, normalMap, roughnessMap, normalScale: new THREE.Vector2(normalStrength, normalStrength),
    color: 0xffffff, roughness: 1, metalness: 0, vertexColors: kind !== 'concrete',
  });
}

export function createValleyMaterials() {
  const ground = scanned('ground', [149, 116, 78], .80);
  const rock = scanned('rock', [128, 90, 58], .80);
  const concrete = scanned('concrete', [111, 98, 84], .56);
  const paint = tile('paint', [237, 237, 236]);
  const cloth = tile('canvas', [234, 233, 228]);
  const timber = tile('wood', [225, 215, 198]);
  function finish(color, roughness, metalness = 0, map = paint) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness, map });
  }

  const plaster = finish('#c2b9a1', .98, 0, tile('concrete', [234, 231, 224]));
  plaster.normalMap = concrete.normalMap;
  plaster.normalScale.set(.21, .21);
  plaster.roughnessMap = concrete.roughnessMap;
  const materials = {
    ground, rock, concrete, plaster,
    steel: finish('#929a96', .53, .60),
    darkMetal: finish('#414849', .60, .48),
    roof: finish('#7d8984', .69, .42),
    glass: finish('#436174', .23, .30, null),
    trim: finish('#d3c7ac', .62, .22),
    blue: finish('#5a7889', .68, .30),
    ochre: finish('#c7a05b', .71, .15),
    rust: finish('#985e40', .92, .12),
    wood: finish('#947257', .91, 0, timber),
    canvas: finish('#84856a', .98, 0, cloth),
    rubber: finish('#3c403d', .93, 0),
    sand: finish('#b5a17c', .98, 0, cloth),
  };
  for (const [name, material] of Object.entries(materials)) material.name = 'Bash valley ' + name;
  return materials;
}
