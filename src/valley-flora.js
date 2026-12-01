import * as THREE from 'three';
import { BOUNDS, TRAIL } from './valley-layout.js';

// The local atlas contains original acacia sprays, date-palm fronds, grass and bark.
const atlasPath = (import.meta.env?.BASE_URL || '/') + 'assets/valley/foliage/savanna-botanical-atlas.webp';
const circle = Math.PI * 2;
const up = new THREE.Vector3(0, 1, 0);
const point = (x, y, z) => new THREE.Vector3(x, y, z);
const range = (random, a, b) => a + random() * (b - a);
const along = (base, angle, run, rise) =>
  point(base.x + Math.cos(angle) * run, base.y + rise, base.z + Math.sin(angle) * run);

function generator(seed) {
  return () => {
    seed |= 0;
    seed = seed + 0x6d2b79f5 | 0;
    let n = Math.imul(seed ^ seed >>> 15, 1 | seed);
    n = n + Math.imul(n ^ n >>> 7, 61 | n) ^ n;
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}

function foliageMaterial() {
  let map = null;
  if (typeof document !== 'undefined' && typeof document.createElementNS === 'function') {
    map = new THREE.TextureLoader().load(atlasPath);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
  }
  const material = new THREE.MeshStandardMaterial({
    name: 'Savanna leaves and bark',
    map, color: 0xffffff, vertexColors: true, roughness: .91,
    side: THREE.DoubleSide, alphaTest: .23, alphaToCoverage: true,
  });
  // A spray contains hundreds of differently oriented leaflets. Lighting both sides
  // of its cutout with the crown normal avoids alternating black and bright sheets.
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `
      #include <normal_fragment_begin>
      #if defined(DOUBLE_SIDED) && defined(USE_MAP)
        bool isLeaf = vMapUv.x < .66667 || vMapUv.y > .5;
        if (isLeaf && !gl_FrontFacing) normal = -normal;
      #endif
    `);
  };
  return material;
}

function geometryBuilder() {
  const positions = [], colors = [], uvs = [], indices = [], leaves = [];
  function vertex(p, tile, u, v, color) {
    const index = positions.length / 3;
    positions.push(p.x, p.y, p.z);
    colors.push(...color);
    // TextureLoader flips the two image rows. A small inset protects the seams at distance.
    uvs.push((tile % 3 + .012 + u * .976) / 3,
      (1 - Math.floor(tile / 3) + .012 + v * .976) / 2);
    if (tile < 5) leaves.push(index);
    return index;
  }
  function quad(a, b, c, d) {
    indices.push(a, b, c, a, c, d);
  }
  function finish() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const normals = geometry.attributes.normal, n = new THREE.Vector3();
    for (const index of leaves) {
      n.fromBufferAttribute(normals, index);
      n.set(n.x * .64, .74 + Math.abs(n.y) * .35, n.z * .64).normalize();
      normals.setXYZ(index, n.x, n.y, n.z);
    }
    geometry.computeBoundingSphere();
    return geometry;
  }
  return { vertex, quad, indices, finish };
}

function barkTube(mesh, path, radii, sides, shade = .78) {
  let previous = [];
  for (let i = 0; i < path.length; i++) {
    const next = Math.min(path.length - 1, i + 1), last = Math.max(0, i - 1);
    const dir = path[next].clone().sub(path[last]).normalize();
    const guide = Math.abs(dir.z) > .93 ? up : point(0, 0, 1);
    const axis = dir.clone().cross(guide).normalize(), across = dir.clone().cross(axis);
    const ring = [];
    for (let s = 0; s <= sides; s++) {
      const t = s / sides, angle = t * circle;
      const p = path[i].clone().addScaledVector(axis, Math.cos(angle) * radii[i])
        .addScaledVector(across, Math.sin(angle) * radii[i]);
      const light = shade * (.84 + .13 * i / (path.length - 1) + .03 * Math.cos(angle * 3));
      ring.push(mesh.vertex(p, 5, t, i / (path.length - 1), [light, light, light * .97]));
      if (i && s) mesh.quad(previous[s - 1], previous[s], ring[s], ring[s - 1]);
    }
    previous = ring;
  }
}

// Each bent strip follows a growing stem. Alpha cutouts expose the interior of the crown.
function leafStrip(mesh, base, azimuth, reach, rise, width, arch, tile,
  tint = [1, 1, 1], steps = 2, twist = 0) {
  let left, right;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, bend = Math.sin(t * Math.PI);
    const angle = azimuth + twist * t;
    const center = along(base, azimuth, reach * t, rise * t + arch * bend);
    const side = point(-Math.sin(angle), .10 * bend, Math.cos(angle)).multiplyScalar(width / 2);
    const light = .76 + .24 * t;
    const color = tint.map(channel => channel * light);
    const a = mesh.vertex(center.clone().sub(side), tile, 0, t, color);
    const b = mesh.vertex(center.clone().add(side), tile, 1, t, color);
    if (i) mesh.quad(left, right, b, a);
    left = a;
    right = b;
  }
}

function acacia(seed) {
  const random = generator(seed), mesh = geometryBuilder();
  const root = point(0, -.12, 0);
  const lean = range(random, 0, circle);
  const fork = along(root, lean, range(random, .14, .46), range(random, 1.65, 2.30));
  const mid = along(root, lean - .38, .16, fork.y * .52);
  const shoulder = along(mid, lean + .55, .07, (fork.y - mid.y) * .58);
  barkTube(mesh, [root, mid, shoulder, fork], [.30, .20, .17, .15], 8);
  const count = 5 + Math.floor(random() * 2);
  for (let j = 0; j < count; j++) {
    const az = j / count * circle + lean + range(random, -.22, .22);
    const branchBase = fork.clone().lerp(mid, random() * .5);
    const span = range(random, 1.5, 2.45);
    const elbow = along(branchBase, az - .18, span * .43, range(random, .68, 1.18));
    const joint = along(elbow, az + .14, span * .49, range(random, .30, .95));
    const bend = branchBase.clone().lerp(elbow, .42);
    bend.add(point(Math.sin(az) * .095, -.06, -Math.cos(az) * .095));
    barkTube(mesh, [branchBase, bend, elbow, joint], [.13, .108, .088, .057], 6);
    for (const sign of [-1, 1]) {
      const forkAz = az + sign * range(random, .32, .81);
      const knuckle = along(joint, forkAz, range(random, .37, .66), range(random, .26, .64));
      const tip = along(knuckle, forkAz + .12 * sign, range(random, .38, .72), range(random, .12, .54));
      barkTube(mesh, [joint, knuckle, tip], [.057, .037, .015], 5);
      const twig = along(knuckle, forkAz - sign * .82, .61, .32);
      barkTube(mesh, [knuckle, twig], [.032, .008], 4);
      for (let k = 0; k < 4; k++) {
        const direction = forkAz + k * 1.79 + range(random, -.23, .23);
        const base = k === 0 ? twig : tip;
        leafStrip(mesh, base, direction, range(random, .49, 1.08), range(random, .27, .66),
          range(random, 1.24, 1.9), .12, random() < .75 ? 0 : 1);
      }
      // Lower shoots hang from outer branch tips while the next tier grows upward.
      leafStrip(mesh, tip, forkAz, range(random, .75, 1.11), range(random, -.34, -.12),
        range(random, 1.22, 1.6), .19, 0);
      leafStrip(mesh, knuckle, forkAz + .5, .72, .94, 1.38, .16, 1);
    }
    // A second, higher tier breaks up the outline of the flat, wide outer crown.
    const central = along(elbow, az + 1.66, range(random, .3, .8), range(random, 1.0, 1.65));
    barkTube(mesh, [elbow, central], [.071, .022], 5);
    for (let i = 0; i < 3; i++) {
      leafStrip(mesh, central, az + i * 2.1, .78, range(random, .24, .71), 1.62, .15, i % 2);
    }
  }
  return mesh.finish();
}

function datePalm() {
  const random = generator(9921), mesh = geometryBuilder();
  const top = point(.59, 6.05, -.2);
  const path = [point(0, -.12, 0), point(.04, 1.6, 0), point(.16, 3.1, -.04),
    point(.39, 4.9, -.16), top];
  barkTube(mesh, path, [.27, .22, .19, .19, .25], 9, 1.04);
  // Short leaf bases form the diamond scars that thicken the crown shaft.
  for (let i = 0; i < 39; i++) {
    const fraction = i / 39, angle = i * 2.39996;
    const base = along(top, angle, .19, -.17 - fraction * 1.48);
    const end = along(base, angle, .095 * (1 - .43 * fraction), .16);
    barkTube(mesh, [base, end], [.069, .017], 4, range(random, .93, 1.18));
  }
  for (let i = 0; i < 30; i++) {
    const az = i * 2.39996 + random() * .20;
    let reach, rise, arch, width, tint;
    if (i < 6) {
      reach = range(random, .73, 1.45); rise = range(random, -1.7, -.91);
      arch = .21; width = .8; tint = [1.6, .93, .50];
    } else if (i < 20) {
      reach = range(random, 2.3, 3.09); rise = range(random, -.8, .21);
      arch = range(random, .68, .94); width = range(random, .9, 1.19); tint = [1.13, 1.10, .92];
    } else {
      reach = range(random, 1.1, 2.15); rise = range(random, .78, 1.61);
      arch = .59; width = .83; tint = [1.22, 1.2, 1.0];
    }
    leafStrip(mesh, top, az, reach, rise, width, arch, 2, tint, 5, range(random, -.31, .28));
  }
  return mesh.finish();
}

function shrub() {
  const mesh = geometryBuilder(), random = generator(77427), base = point(0, -.025, 0);
  for (let i = 0; i < 8; i++) {
    const az = i * 2.4 + random() * .32;
    const tip = along(base, az, range(random, .19, .56), range(random, .22, .58));
    barkTube(mesh, [base, tip], [.024, .008], 4);
    leafStrip(mesh, tip, az, .37, range(random, .31, .56), .94, .055, i % 2);
  }
  return mesh.finish();
}

function grass(tile) {
  const mesh = geometryBuilder();
  const turns = [0, 2.07, 4.38];
  turns.forEach((az, i) => {
    const root = along(point(0, -.03, 0), az, i * .05, 0);
    leafStrip(mesh, root, az, .23 + .05 * i, .62 - .07 * i, .88, .026, tile);
  });
  return mesh.finish();
}

function scree() {
  const mesh = geometryBuilder(), random = generator(17423);
  for (let n = 0; n < 7; n++) {
    const az = range(random, 0, circle), offset = n ? range(random, .19, .91) : 0;
    const center = along(point(0, 0, 0), az, offset, 0);
    const size = n ? range(random, .048, .16) : .23;
    const width = size * range(random, .54, .94), height = size * range(random, .43, .75);
    const sides = 5 + Math.floor(random() * 3), lower = [], upper = [];
    const tint = range(random, .65, 1.03), stone = [tint, tint * .95, tint * .88];
    const peak = mesh.vertex(center.clone().add(point(size * .09, height, -width * .08)), 5, .5, .5, stone);
    for (let i = 0; i < sides; i++) {
      const angle = i / sides * circle + range(random, -.14, .14), len = range(random, .84, 1.1);
      const x = Math.cos(angle) * size * len, z = Math.sin(angle) * width * len;
      lower.push(mesh.vertex(center.clone().add(point(x, -.025, z)), 5, .5 + .41 * x / size,
        .5 + .41 * z / width, stone.map(c => c * .70)));
      upper.push(mesh.vertex(center.clone().add(point(x * .80, height * range(random, .48, .77), z * .71)),
        5, .5 + .33 * x / size, .5 + .33 * z / width, stone));
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      mesh.quad(lower[j], lower[i], upper[i], upper[j]);
      mesh.indices.push(upper[j], upper[i], peak);
    }
  }
  return mesh.finish();
}

export function addValleyFlora(scene, { heightAt, trailDistance, isClear, materials = {} }) {
  const random = generator(0x5a7a11a), foliage = foliageMaterial();
  const stone = materials.rock || new THREE.MeshStandardMaterial({
    name: 'Weathered scree', color: 0xaba08b, vertexColors: true, roughness: 1,
  });
  const templates = {
    acaciaA: acacia(1391), acaciaB: acacia(8422), acaciaC: acacia(7120),
    palm: datePalm(), shrub: shrub(), straw: grass(3), tussock: grass(4), scree: scree(),
  };
  const group = new THREE.Group(), buckets = new Map(), large = [];
  const acacias = ['acaciaA', 'acaciaB', 'acaciaC'];
  group.name = 'Bash valley vegetation';

  function place(kind, x, z, size, shade, followSlope = false) {
    const h = heightAt(x, z), turn = range(random, 0, circle);
    const rotation = new THREE.Quaternion().setFromAxisAngle(up, turn);
    if (followSlope) {
      const normal = point(h - heightAt(x + .7, z), .7, h - heightAt(x, z + .7)).normalize();
      rotation.premultiply(new THREE.Quaternion().setFromUnitVectors(up, normal));
    }
    const dimensions = point(size, size * range(random, .89, 1.11), size * range(random, .93, 1.07));
    const transform = new THREE.Matrix4().compose(point(x, h, z), rotation, dimensions);
    const warmth = range(random, .92, 1.06);
    const color = new THREE.Color().setRGB(shade * warmth, shade, shade / warmth);
    const key = kind + '/' + Math.floor(x / 105) + '/' + Math.floor(z / 105);
    if (!buckets.has(key)) buckets.set(key, { kind, transforms: [], colors: [] });
    const bucket = buckets.get(key);
    bucket.transforms.push(transform);
    bucket.colors.push(color);
  }
  const xMin = BOUNDS.minX + 8, xMax = BOUNDS.maxX - 8;
  const zMin = BOUNDS.minZ + 8, zMax = BOUNDS.maxZ - 8;
  function available(x, z) {
    return x > xMin && x < xMax && z > zMin && z < zMax && !isClear(x, z);
  }
  function tree(x, z, palm = false, scale) {
    if (!available(x, z) || trailDistance(x, z) < 7.1) return;
    const h = heightAt(x, z);
    if (h > 55 || Math.abs(heightAt(x + 2, z) - h) + Math.abs(heightAt(x, z + 2) - h) > 2.55) return;
    if (large.some(t => (x - t[0]) ** 2 + (z - t[1]) ** 2 < (palm && t[2] ? 13 : 40))) return;
    large.push([x, z, palm]);
    const kind = palm ? 'palm' : acacias[Math.floor(random() * acacias.length)];
    place(kind, x, z, scale ?? range(random, .70, 1.22), range(random, .78, 1.14));
  }

  // The descent is framed by individual old trees; the cultivated date groves occupy lower ground.
  const landmarks = [[-114,179],[-86,191],[-110,159],[-69,157],[-66,122],[-40,111],[-69,97],
    [-42,80],[-93,55],[-115,39],[-111,-4],[-57,-11],[-28,21],[-15,-19],[67,-48],
    [63,-19],[53,-83],[91,-102],[2,-119],[14,-173],[110,-143]];
  for (const [x,z] of landmarks) tree(x, z, false, range(random, .94, 1.22));
  const groves = [[-111,14],[-30,-25],[63,-38],[10,17],[-142,79],[99,39]];
  for (const [cx,cz] of groves) {
    for (let i = 0; i < 11; i++) {
      const x = cx + range(random, -11, 11), z = cz + range(random, -10, 10);
      if (heightAt(x, z) < 19) tree(x, z, true, range(random, .66, 1.06));
    }
  }
  for (let i = 0; i < 235; i++) tree(range(random, xMin, xMax), range(random, zMin, zMax));

  // Most ground cover grows in islands. Concentrate some islands along the travelled terrain.
  for (let patch = 0; patch < 750; patch++) {
    let x, z;
    if (patch % 3 === 0) {
      const anchor = TRAIL[Math.floor(random() * TRAIL.length)], az = random() * circle;
      const distance = range(random, 6, 27);
      x = anchor.x + distance * Math.cos(az); z = anchor.z + distance * Math.sin(az);
    } else {
      x = range(random, xMin, xMax); z = range(random, zMin, zMax);
    }
    if (!available(x, z)) continue;
    const h = heightAt(x, z), radius = range(random, 2.5, 10);
    const millet = (random() + (h > 26 ? .22 : 0)) > .47 ? 'straw' : 'tussock';
    const count = h > 46 ? 7 : 20;
    for (let i = 0; i < count; i++) {
      const angle = random() * circle, r = Math.sqrt(random()) * radius;
      const gx = x + Math.cos(angle) * r, gz = z + Math.sin(angle) * r;
      if (!available(gx, gz)) continue;
      const kind = random() < .13 ? (millet === 'straw' ? 'tussock' : 'straw') : millet;
      place(kind, gx, gz, range(random, .54, 1.48), range(random, .81, 1.24), true);
    }
    if (random() < .47 && h < 48) place('shrub', x, z, range(random, .48, 1.5), range(random, .78, 1.18));
  }
  for (let i = 0; i < 1150; i++) {
    let x, z;
    if (i % 2) {
      const anchor = TRAIL[Math.floor(random() * TRAIL.length)], az = random() * circle;
      const distance = range(random, 4.6, 19);
      x = anchor.x + Math.cos(az) * distance; z = anchor.z + Math.sin(az) * distance;
    } else {
      x = range(random, xMin, xMax); z = range(random, zMin, zMax);
    }
    if (available(x, z)) place('scree', x, z, range(random, .55, 1.7), range(random, .83, 1.15), true);
  }

  for (const { kind, transforms, colors } of buckets.values()) {
    const mesh = new THREE.InstancedMesh(templates[kind], kind === 'scree' ? stone : foliage, transforms.length);
    mesh.name = 'Valley ' + kind;
    transforms.forEach((matrix, index) => {
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, colors[index]);
    });
    mesh.castShadow = kind.startsWith('acacia') || kind === 'palm';
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  scene.add(group);
  return group;
}
