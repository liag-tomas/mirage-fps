import * as THREE from 'three';

const size = 256;
const textureCache = new Map();
const smooth = THREE.MathUtils.smoothstep;
const softLine = (distance, width) => 1 - smooth(Math.abs(distance), width * .3, width);
const channel = value => Math.max(0, Math.min(255, value));

function makeTexture(data, format) {
  const texture = new THREE.DataTexture(data, size, size, format);
  texture.wrapS = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function gloveTextures(palm) {
  if (textureCache.has(palm)) return textureCache.get(palm);
  const color = new Uint8Array(size * size * 4), height = new Uint8Array(size * size);
  let noiseSeed = 2069;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, u = (x + .5) / size, v = (y + .5) / size;
    const back = ((u - .25) / (palm ? .198 : .22)) ** 2;
    const panel = back + ((v - (palm ? .688 : .49)) / (palm ? .244 : .335)) ** 4;
    const facingPalm = ((u - .75) / .203) ** 2 + ((v - .68) / .30) ** 4;
    const reinforcement = 1 - smooth(panel, .94, 1.03);
    const grip = 1 - smooth(facingPalm, .87, 1.06);
    const thumb = ((u - .89) / .105) ** 2 + ((v - .524) / .18) ** 2;
    const thumbPanel = palm ? 1 - smooth(thumb, .85, 1.08) : 0;
    const fingerFolds = palm ? 0 : softLine(v - .44, .018) + softLine(v - .69, .014);
    const edging = softLine(panel - 1, .041) + softLine(facingPalm - 1, .034) * .65
      + (palm ? softLine(thumb - 1, .079) * .59 : 0);
    const hem = palm ? softLine(v - .247, .009) : 0;
    const alongSeam = u * 88 + v * 36;
    const stitches = (edging + hem) * smooth(alongSeam % 1, .39, .64);

    noiseSeed = (Math.imul(noiseSeed, 1664525) + 1013904223) >>> 0;
    const noise = noiseSeed / 4294967296 - .5;
    const warp = Math.sin(u * Math.PI * 128), weft = Math.sin(v * Math.PI * 160);
    const weave = warp * weft * (1 - reinforcement * .65 - grip * .38);
    const grain = noise * (8 - reinforcement * 3);
    const tone = 239 + weave * 8 + grain - reinforcement * (palm ? 39 : 21)
      - grip * 20 - thumbPanel * 12 - fingerFolds * 9 - edging * 19 - hem * 13 + stitches * 21;
    color.set([channel(tone + grip * 3), channel(tone), channel(tone - grip * 3), 255], i * 4);
    height[i] = 122 + weave * 18 + noise * 13 + reinforcement * 13 + grip * 9
      + stitches * 19 - edging * 19 - fingerFolds * 13;
  }
  const map = makeTexture(color, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = makeTexture(height, THREE.RedFormat);
  const result = {map, bumpMap};
  textureCache.set(palm, result);
  return result;
}

export function gloveMaterial(fabric, palm) {
  const material = fabric.clone();
  const {map, bumpMap} = gloveTextures(palm);
  material.map = map;
  material.bumpMap = bumpMap;
  material.bumpScale = palm ? .00085 : .00055;
  material.vertexColors = true;
  return material;
}
