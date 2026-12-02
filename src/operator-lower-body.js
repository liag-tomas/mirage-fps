import { THREE, mat } from './rendering.js';
import { piece } from './arms.js';
import garmentFit from './assets/viper/garment-fit.json' with { type:'json' };

const sides = [-1, 1];
const down = new THREE.Vector3(0, -1, 0);
const smooth = THREE.MathUtils.smoothstep;
const trouserSegments = 28;

// Height, half-width, half-depth, fore-aft offset, torso influence, side drop.
const waistProfile = [
  [.992, .154, .113, .003, 1, 0],
  [.966, .165, .120, .003, .95, 0],
  [.943, .173, .123, .002, .83, .002],
  [.915, .185, .125, -.003, .59, .005],
  [.880, .195, .129, -.008, .34, .010],
  [.845, .203, .130, -.011, .13, .016],
  [.810, .205, .120, -.010, 0, .023],
];

// Position along the limb, width, depth, and fullness of the cloth folds.
const thighs = [
  [.40, .103, .102, .023],
  [.57, .095, .094, .028],
  [.74, .084, .085, .026],
  [.89, .078, .079, .038],
];
const knees = [[1, .075, .075, .026]];
const calves = [
  [.19, .075, .073, .032],
  [.43, .071, .069, .024],
  [.67, .063, .061, .030],
  [.86, .055, .053, .035],
];
const tailoredThighs = [
  [.36,.103,.103,.021],[.47,.101,.097,.023],[.58,.094,.093,.029],
  [.70,.088,.088,.021],[.79,.083,.086,.046],[.85,.081,.080,.053],[.94,.078,.079,.038],
];
const tailoredCalves = [
  [.11,.071,.075,.047],[.23,.078,.075,.036],[.34,.071,.072,.049],
  [.46,.071,.067,.020],[.58,.065,.065,.037],[.73,.061,.054,.032],[.89,.056,.053,.035],
];
// Cuff heights are relative to the boot so the cloth follows the collar.
const cuffs = [
  [.199, .054, .052, .040],
  [.179, .055, .053, .044],
  [.149, .044, .044, .025],
];

function stitch(indices, top, bottom, { reverse = false, closed = false } = {}) {
  const edges = closed ? top.length : top.length - 1;
  for (let i = 0; i < edges; i++) {
    const next = (i + 1) % top.length;
    const a = top[i], b = top[next], c = bottom[next], d = bottom[i];
    if (reverse) indices.push(a, b, c, a, c, d);
    else indices.push(a, c, b, a, d, c);
  }
}

function trouserMaterial(uniform) {
  const material = uniform.clone();
  material.onBeforeCompile = shader => {
    // Blend the cloth pattern in rest space so it follows the bend of each leg.
    const varyings = 'varying vec3 vClothPosition;\nvarying vec3 vClothNormal;';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${varyings}\nattribute vec3 clothPosition;\nattribute vec3 clothNormal;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClothPosition = clothPosition;\nvClothNormal = clothNormal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${varyings}`)
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec3 weight = pow(abs(normalize(vClothNormal)), vec3(4.0));
          weight /= dot(weight, vec3(1.0));
          vec3 cloth = vClothPosition * 2.0;
          vec4 sidePattern = texture2D(map, cloth.zy + vec2(0.3, 0.15));
          vec4 foldPattern = texture2D(map, cloth.xz + vec2(0.5, 0.35));
          vec4 frontPattern = texture2D(map, cloth.xy + vec2(0.5, 0.15));
          diffuseColor *= sidePattern * weight.x + foldPattern * weight.y + frontPattern * weight.z;
        #endif
      `);
  };
  return material;
}

export function createLobbyTrousers(parent, material, tailored=false) {
  const positions = [], uvs = [], indices = [], waist = [], shade=[];
  const half = trouserSegments / 2;
  const cuffProfile=tailored?garmentFit.ankleCuffs:cuffs;
  function addVertex(x, y, z, tone=1) {
    const index = positions.length / 3;
    positions.push(x, y, z);
    uvs.push(x * 2 + .5, y * 2);
    if(tailored)shade.push(tone,tone,tone);
    return index;
  }
  function waistVertex(x, y, z, followsTorso) {
    const index = addVertex(x, y, z);
    waist.push({ index, rest: new THREE.Vector3(x, y, z), followsTorso });
    return index;
  }
  const hips = waistProfile.map(([y, width, depth, z, followsTorso, sideDrop]) => {
    const front = waistVertex(0, y, z + depth, followsTorso);
    const back = waistVertex(0, y, z - depth, followsTorso);
    return sides.map(side => {
      const outer = [front];
      for (let i = 1; i < half; i++) {
        const angle = i * Math.PI / half;
        const lateral = Math.sin(angle);
        outer.push(waistVertex(side * width * lateral, y - sideDrop * lateral ** 2,
          z + depth * Math.cos(angle), followsTorso));
      }
      outer.push(back);
      return outer;
    });
  });

  // The inner edges of both thigh openings share the same curved crotch.
  const [hipY, , hipDepth, hipZ] = waistProfile.at(-1);
  const crotch = [];
  for (let i = 1; i < half; i++) {
    const angle = Math.PI + i * Math.PI / half;
    const y = hipY - .057 * Math.sin(angle) ** 2;
    crotch.push(waistVertex(0, y, hipZ + hipDepth * Math.cos(angle), 0));
  }

  const legs = sides.map((side, sideIndex) => {
    const reverse = side < 0;
    for (let row = 1; row < hips.length; row++) {
      stitch(indices, hips[row - 1][sideIndex], hips[row][sideIndex], { reverse });
    }
    let previous = hips.at(-1)[sideIndex].concat(crotch);
    function makeBands(profiles, from, to, atBoot=false) {
      return profiles.map(([height,width,depth,fold,foreAft=0], row) => {
        const restY = THREE.MathUtils.lerp(from, to, height);
        const restX = side * (.112 + (.88 - restY) * .062);
        const phase = row * 1.8 + restY * 19 + side * .8;
        const vertices = [];
        for (let j = 0; j < trouserSegments; j++) {
          const angle = j / trouserSegments * Math.PI * 2;
          const wave=tailored
            ? Math.sin(2*angle+phase) + .48*Math.sin(5*angle-phase*.8) + .24*Math.sin(9*angle+phase*.6)
            : Math.sin(3 * angle + phase) + .40 * Math.sin(7 * angle - phase);
          const radius=1+fold*wave*(tailored?1.24:1);
          const front=Math.cos(angle), lateral=Math.sin(angle);
          const gather=atBoot?(Math.max(0,front)*.005+Math.max(0,-front)*.003-lateral*lateral*.003)
            *smooth(height,.151,.205):0;
          const offset=new THREE.Vector3(side*lateral*width*radius,
            width*fold*wave+gather,front*depth*radius+foreAft);
          const seam=(angle-1.57)/.105;
          const outside=tailored?Math.exp(-seam*seam):0;
          const index=addVertex(restX+offset.x,restY+offset.y,offset.z,1+fold*Math.min(0,wave)*1.4-.078*outside);
          vertices.push({ index, offset });
        }
        const ring = vertices.map(({ index }) => index);
        stitch(indices, previous, ring, { reverse, closed: true });
        previous = ring;
        return { height, vertices };
      });
    }
    return {
      thighBands: makeBands(tailored?tailoredThighs:thighs, .88, .453),
      kneeBands: makeBands(knees, .88, .453),
      calfBands: makeBands(tailored?tailoredCalves:calves,.453,.015+cuffProfile[0][0]),
      cuffBands: makeBands(cuffProfile,.015,1.015,tailored),
      thighRotation: new THREE.Quaternion(),
      calfRotation: new THREE.Quaternion(),
      kneeRotation: new THREE.Quaternion(),
    };
  });

  const geometry = new THREE.BufferGeometry();
  const coordinates = new THREE.Float32BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', coordinates);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute('normal');
  geometry.setAttribute('clothPosition', coordinates.clone().setUsage(THREE.StaticDrawUsage));
  geometry.setAttribute('clothNormal', normals.clone());
  normals.setUsage(THREE.DynamicDrawUsage);
  const fabric=trouserMaterial(material);
  if(tailored){
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(shade,3));
    fabric.vertexColors=true;
  }
  const mesh=piece(parent,geometry,fabric);
  mesh.name=tailored?'VIPER contoured combat trousers':'Lobby trousers';

  const center = new THREE.Vector3(), point = new THREE.Vector3(), axis = new THREE.Vector3();
  const torsoPoint = new THREE.Vector3(), hipOffset = new THREE.Vector3(), collar = new THREE.Vector3();
  const calfBandRotation = new THREE.Quaternion();
  function placeBand(band, rotation) {
    for (const { index, offset } of band.vertices) {
      point.copy(offset).applyQuaternion(rotation).add(center);
      coordinates.setXYZ(index, point.x, point.y, point.z);
    }
  }
  function bendBands(bands, from, to, rotation) {
    for (const band of bands) {
      center.lerpVectors(from, to, band.height);
      placeBand(band, rotation);
    }
  }

  return {
    poseLeg(side, hip, knee, boot) {
      const leg = legs[side < 0 ? 0 : 1];
      leg.thighRotation.setFromUnitVectors(down, axis.subVectors(knee, hip).normalize());
      collar.set(0,cuffProfile[0][0],0).applyQuaternion(boot.quaternion).add(boot.position);
      axis.subVectors(collar, knee).normalize();
      leg.calfRotation.setFromUnitVectors(down, axis);
      const calfBend = smooth(1 + axis.y, .20, .88) * .045;
      leg.kneeRotation.copy(leg.thighRotation).slerp(leg.calfRotation,.5);
      bendBands(leg.thighBands, hip, knee, leg.thighRotation);
      bendBands(leg.kneeBands,hip,knee,leg.kneeRotation);
      for (const band of leg.calfBands) {
        center.lerpVectors(knee, collar, band.height);
        center.y += Math.sin(Math.PI * band.height) * calfBend;
        calfBandRotation.copy(leg.calfRotation).slerp(boot.quaternion, smooth(band.height, .42, 1));
        placeBand(band, calfBandRotation);
      }
      for (const band of leg.cuffBands) {
        center.set(0, band.height, 0).applyQuaternion(boot.quaternion).add(boot.position);
        placeBand(band, boot.quaternion);
      }
      return leg;
    },
    poseWaist(torsoMatrix, x, y, z) {
      hipOffset.set(x, y, z);
      for (const { index, rest, followsTorso } of waist) {
        torsoPoint.copy(rest).applyMatrix4(torsoMatrix);
        point.copy(rest).add(hipOffset).lerp(torsoPoint, followsTorso);
        coordinates.setXYZ(index, point.x, point.y, point.z);
      }
      coordinates.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    },
  };
}

// Horizontal sections carry the ankle into the instep and then the toe.
// Each section gives height, half-width, toe, heel, and amount of foot curvature.
const bootUpper = [
  [.170, .052, .054, -.053, 0],
  [.172, .059, .062, -.059, 0],
  [.160, .059, .064, -.061, 0],
  [.144, .056, .068, -.063, .05],
  [.124, .055, .077, -.064, .12],
  [.104, .053, .092, -.065, .23],
  [.084, .053, .111, -.069, .41],
  [.065, .055, .137, -.072, .65],
  [.050, .058, .164, -.076, .88],
  [.035, .059, .187, -.080, 1],
  [.021, .057, .190, -.081, 1],
];
const midsole = [
  [.025, .058, .191, -.082, 1],
  [.017, .062, .199, -.086, 1],
  [.008, .063, .198, -.085, 1],
];
const outsole = [
  [.010, .062, .198, -.084, 1],
  [.003, .064, .201, -.087, 1],
  [-.010, .063, .200, -.087, 1],
  [-.015, .057, .193, -.082, 1],
];

function bootPoint([height, width, toe, heel, footCurve], angle, side) {
  const forward = Math.cos(angle), lateral = Math.sin(angle);
  const forefoot = smooth(forward, .12, .98);
  const arch = Math.exp(-(((forward + .23) / .37) ** 2));
  const archDepth = lateral * side < 0 ? .23 : .135;
  const taper = .14 * smooth(-forward, .22, .94) + archDepth * arch - .058 * forefoot;
  const x = lateral * width * (1 - footCurve * taper) - side * footCurve * .010 * forefoot;
  const profile = THREE.MathUtils.lerp(forward, Math.sign(forward) * Math.abs(forward) ** .80, footCurve);
  const z = (toe + heel) / 2 + (toe - heel) / 2 * profile;
  return new THREE.Vector3(x, height + footCurve * .006 * smooth(forward, .55, 1), z);
}

function bootShell(profile, side, closeSole = false) {
  const positions = [], uvs = [], indices = [];
  const sections = 36;
  const rings = profile.map((section, row) => Array.from({ length: sections }, (_, i) => {
    const point = bootPoint(section, i / sections * Math.PI * 2, side);
    const index = positions.length / 3;
    positions.push(point.x, point.y, point.z);
    uvs.push(i / sections, row / (profile.length - 1));
    return index;
  }));
  for (let i = 1; i < rings.length; i++) stitch(indices, rings[i - 1], rings[i], { closed: true });
  if (closeSole) {
    const center = positions.length / 3;
    const ring = rings.at(-1);
    const [y, , toe, heel] = profile.at(-1);
    positions.push(0, y, (toe + heel) * .5);
    uvs.push(.5, .5);
    for (let i = 0; i < ring.length; i++) indices.push(center, ring[(i + 1) % ring.length], ring[i]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function bootCord(boot, material, points, radius) {
  const path = new THREE.CatmullRomCurve3(points);
  piece(boot, new THREE.TubeGeometry(path, points.length * 4, radius, 6, false), material);
}

export function dressLobbyBoot(boot, side) {
  boot.name = side < 0 ? 'Right lobby boot' : 'Left lobby boot';
  const leather = mat('#494638', .84);
  const soleWall = mat('#3b3a2f', .92);
  const tread = mat('#25271f', .97);
  const stitching = mat('#38362b', .95);
  const laces = mat('#6a6350', .95);
  piece(boot, bootShell(bootUpper, side), leather);
  piece(boot, bootShell(midsole, side), soleWall);
  piece(boot, bootShell(outsole, side, true), tread);

  const eyeRows = bootUpper.slice(3, 8).reverse();
  const eyelets = sides.map(edge => eyeRows.map(section => {
    const point = bootPoint(section, edge * .43, side);
    point.x += edge * .002;
    point.z += .003;
    return point;
  }));
  for (const row of eyelets) bootCord(boot, stitching, row, .002);
  for (let i = 1; i < eyeRows.length; i++) {
    for (const lane of [0, 1]) {
      const start = eyelets[lane][i - 1], end = eyelets[1 - lane][i];
      const bridge = start.clone().lerp(end, .5);
      bridge.z += lane === 0 ? .009 : .011;
      bootCord(boot, laces, [start, bridge, end], .0018);
    }
  }
  const toeSeam = [-1.16, -.84, -.43, 0, .43, .84, 1.16].map(angle => {
    const point = bootPoint(bootUpper[8], angle, side);
    point.y += .0015;
    point.z += .002;
    return point;
  });
  bootCord(boot, stitching, toeSeam, .0014);
}
